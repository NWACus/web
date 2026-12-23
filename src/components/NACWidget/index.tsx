'use client'

import { useNACWidgetsConfig } from '@/providers/NACWidgetsConfigProvider'
import { nacCenterId } from '@/services/nac/centerSlug'
import { createWidgetPostHogClient } from '@/utilities/widgetPostHogClient'
import posthog from 'posthog-js'
import { useEffect, useState } from 'react'
import { preconnect, preload, preloadModule } from 'react-dom'

export type Widget = 'map' | 'forecast' | 'warnings' | 'stations' | 'observations' | 'media'

export const loadersByWidget: Record<
  Widget,
  {
    scriptName: string
    widgetDataKey:
      | 'mapWidgetData'
      | 'forecastWidgetData'
      | 'warningWidgetData'
      | 'stationWidgetData'
      | 'obsWidgetData'
      | 'mediaWidgetData'
    widgetControllerKey:
      | 'mapWidget'
      | 'forecastWidget'
      | 'warningsWidget'
      | 'stationWidget'
      | 'obsWidget'
      | 'mediaWidget'
  }
> = {
  map: {
    scriptName: 'danger-map',
    widgetDataKey: 'mapWidgetData',
    widgetControllerKey: 'mapWidget',
  },
  forecast: {
    scriptName: 'forecasts',
    widgetDataKey: 'forecastWidgetData',
    widgetControllerKey: 'forecastWidget',
  },
  warnings: {
    scriptName: 'warnings',
    widgetDataKey: 'warningWidgetData',
    widgetControllerKey: 'warningsWidget',
  },
  stations: {
    scriptName: 'stations',
    widgetDataKey: 'stationWidgetData',
    widgetControllerKey: 'stationWidget',
  },
  observations: {
    scriptName: 'observations',
    widgetDataKey: 'obsWidgetData',
    widgetControllerKey: 'obsWidget',
  },
  media: {
    scriptName: 'media',
    widgetDataKey: 'mediaWidgetData',
    widgetControllerKey: 'mediaWidget',
  },
}

const widgetPostHogClient = createWidgetPostHogClient(posthog)
const NAC_API_ORIGIN = 'https://api.avalanche.org'
const NAC_STAGING_API_ORIGIN = 'https://staging-api.avalanche.org'
const loadedModuleScripts = new Set<string>()
const inflightModuleScripts = new Map<string, Promise<void>>()

const loadModuleScript = (src: string): Promise<void> => {
  if (loadedModuleScripts.has(src)) {
    return Promise.resolve()
  }

  const inflight = inflightModuleScripts.get(src)
  if (inflight) {
    return inflight
  }

  const promise = new Promise<void>((resolve, reject) => {
    const script = document.createElement('script')
    script.type = 'module'
    script.crossOrigin = 'anonymous'
    script.async = true
    script.src = src
    script.addEventListener('load', () => {
      loadedModuleScripts.add(src)
      inflightModuleScripts.delete(src)
      resolve()
    })
    script.addEventListener('error', (err) => {
      inflightModuleScripts.delete(src)
      script.remove()
      reject(err)
    })
    document.body.appendChild(script)
  })

  inflightModuleScripts.set(src, promise)
  return promise
}

const loadCSS = (url: string): Promise<string> => {
  return new Promise((resolve, reject) => {
    const existingLink = document.querySelector(`link[rel="stylesheet"][href="${url}"]`)
    if (existingLink) {
      resolve(url)
      return
    }

    const link = document.createElement('link')
    link.type = 'text/css'
    link.rel = 'stylesheet'
    link.onload = () => resolve(url)
    link.onerror = () => reject(url)
    link.href = url

    // Insert before the first stylesheet so other styles take precedence
    const firstStyle = document.head.querySelector('link[rel="stylesheet"], style')
    if (firstStyle) {
      document.head.insertBefore(link, firstStyle)
    } else {
      document.head.prepend(link)
    }
  })
}

export function NACWidget({
  center,
  widget,
  mediaMode,
  mapHeight,
  observationsMapZoom,
}: {
  center: string
  widget: Widget
  mediaMode?: 'carousel' | 'grid'
  /** Pixel height of the danger map, passed as `mapWidgetData.height`. Only used when `widget` is `'map'`. */
  mapHeight?: number
  /** Starting map zoom, passed as `obsWidgetData.zoom` in place of the center's AFP setting. Only used when `widget` is `'observations'`. */
  observationsMapZoom?: number
}) {
  const { version, baseUrl, devMode } = useNACWidgetsConfig()
  const widgetId = `nac-widget-${widget}`

  // Removes any trailing slashes
  const safeBaseUrl = baseUrl.replace(/\/+$/, '')

  const scriptUrl = `${safeBaseUrl}/${version}`

  const { scriptName, widgetDataKey, widgetControllerKey } = loadersByWidget[widget]
  const scriptSrc = `${scriptUrl}/${scriptName}.js`
  const cssHref = `${scriptUrl}/${scriptName}.css`

  // React 19 hoists and deduplicates these during SSR so module scripts use rel="modulepreload"
  // instead of next/script's incompatible classic rel="preload" as="script".
  preloadModule(scriptSrc, { as: 'script', crossOrigin: 'anonymous' })
  preload(cssHref, { as: 'style' })
  preconnect(devMode ? NAC_STAGING_API_ORIGIN : NAC_API_ORIGIN, { crossOrigin: 'anonymous' })

  useEffect(
    function loadWidgetCss() {
      loadCSS(cssHref).catch((err) =>
        console.error(`Failed to load style for ${widget} widget:`, err),
      )
    },
    [cssHref, widget],
  )

  useEffect(function initializeWidgetData() {
    // Base URL (used for Google Analytics)
    const baseUrl = window.location.pathname
    const widgetData = {
      googleMapsApiKey: process.env.NEXT_PUBLIC_GOOGLE_MAPS_API_KEY || '',
      centerId: nacCenterId(center),
      devMode,
      mountId: `#${widgetId}`,
      baseUrl: baseUrl,
      controlledMount: true,
      // Hand the widget our PostHog client so it doesn't init a second one and double-count.
      // PostHogProvider inits the singleton no later than the commit that appends the script.
      ...(process.env.NEXT_PUBLIC_POSTHOG_KEY && { posthog: widgetPostHogClient }),
      ...(widget === 'media' && { mode: mediaMode }),
      ...(widget === 'map' && { height: mapHeight }),
      ...(widget === 'observations' &&
        observationsMapZoom !== undefined && { zoom: observationsMapZoom }),
    }

    window[widgetDataKey] = widgetData
  })

  const [loadedScriptSrc, setLoadedScriptSrc] = useState<string | null>(null)
  const widgetScriptReady = loadedScriptSrc === scriptSrc

  useEffect(
    function loadWidgetScript() {
      let cancelled = false
      loadModuleScript(scriptSrc)
        .then(() => {
          if (!cancelled) {
            setLoadedScriptSrc(scriptSrc)
          }
        })
        .catch((err) => {
          console.error(`Failed to load script for ${widget} widget:`, err)
        })

      return () => {
        cancelled = true
      }
    },
    [scriptSrc, widget],
  )

  useEffect(
    function handleWidgetMounting() {
      if (
        widgetScriptReady &&
        window[widgetControllerKey] &&
        !window[widgetControllerKey]._mounted
      ) {
        window[widgetControllerKey].mount()
      }

      return () => {
        if (window[widgetControllerKey] && window[widgetControllerKey]._mounted) {
          window[widgetControllerKey].unmount()
        }
      }
    },
    [widgetControllerKey, widgetScriptReady],
  )

  return (
    /* container used for css selectors in src/app/(frontend)/[center]/nac-widgets.css */
    <div id="widget-container" data-widget={widget}>
      <div id={widgetId} />
    </div>
  )
}
