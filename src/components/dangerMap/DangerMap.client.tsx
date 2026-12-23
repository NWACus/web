'use client'

/**
 * The native avalanche danger map.
 *
 * Mapbox GL only runs in a browser, so this is a client component and it fetches its zones on
 * mount rather than receiving them from the (statically generated) home page. That matches the
 * legacy widget, which refetched on every page load — a map is worth having only if the ratings on
 * it are current.
 *
 * The imperative work lives in `./useDangerMap` (construction, data, layers, flash, pointer) and
 * the source and paint definitions in `./zoneLayers`; what's left here is layout.
 */
import type { RefObject } from 'react'
import { useCallback, useMemo, useRef } from 'react'

import type { DangerMapSettings } from '@/services/nac/dangerMap/dangerMapSettings'
import { featuresToFit, zoneBounds } from '@/services/nac/dangerMap/dangerMapZones'
import { cn } from '@/utilities/ui'

import { DangerMapControls } from './DangerMapControls'
import { ZoneList } from './ZoneList'
import { ZonePopupCard } from './ZonePopupCard'
import {
  useMapInstance,
  useWarningFlash,
  useZoneData,
  useZoneInteractions,
  useZoneLayers,
  type HoveredZone,
  type ZoneCollection,
} from './useDangerMap'

const POPUP_WIDTH = 300

/**
 * Re-positions Mapbox's top-left control corner so the search box sits centered over the map, as
 * it does in the widget, rather than stacked in the corner where it would collide with the
 * avalanche.org link. Insets of 60px clear that link on the left and the zoom controls on the
 * right; `float-none` undoes the corner's own left-float so `mx-auto` can take effect.
 */
const SEARCH_BOX_LAYOUT = [
  '[&_.mapboxgl-ctrl-top-left]:left-[60px]',
  '[&_.mapboxgl-ctrl-top-left]:right-[60px]',
  // `!` is needed on these two: mapbox-gl.css sets `float: left` and a left margin on its corner
  // children at equal specificity, and it wins on load order.
  '[&_.mapboxgl-ctrl-top-left_>_*]:!float-none',
  '[&_.mapboxgl-ctrl-top-left_>_*]:!mx-auto',
  '[&_.mapboxgl-ctrl-top-left_>_*]:block',
  '[&_.mapboxgl-ctrl-top-left_>_*]:max-w-[400px]',
  // The search box pins itself to 300px; the widget lets it fill the slot up to 400px.
  '[&_.mapboxgl-ctrl-top-left_>_*]:!w-full',
  '[&_.mapboxgl-ctrl-top-left_[class$="--SearchBox"]]:!w-full',
].join(' ')

/** Padding for fitBounds — extra on top so the search box doesn't cover the northernmost zone. */
const FIT_PADDING = { top: 60, bottom: 20, left: 20, right: 20 }

export interface DangerMapProps {
  centerSlug: string
  /** The center's upstream id (e.g. `NWAC`), used to decide which links stay in this tab. */
  centerId: string
  settings: DangerMapSettings
  /** Set by the root landing page's directory, which shows the map regardless of the center's rollout flag. */
  directory?: boolean
}

export function DangerMap({ centerSlug, centerId, settings, directory = false }: DangerMapProps) {
  const containerRef = useRef<HTMLDivElement>(null)
  // Mounted into Mapbox's top-right control stack.
  const recenterRef = useRef<HTMLDivElement>(null)

  const token = process.env.NEXT_PUBLIC_MAPBOX_TOKEN
  const { zones, failed } = useZoneData(centerSlug, settings.allCenters, directory)
  const { mapRef, unsupported } = useMapInstance(containerRef, recenterRef, token)

  /** Fit the center's own zones, as the widget does on AvyWeb, where its embed sets no viewport. */
  const recenter = useCallback(
    (animate: boolean) => {
      const bounds = zoneBounds(featuresToFit(zones, centerId))
      if (bounds) mapRef.current?.fitBounds(bounds, { padding: FIT_PADDING, animate })
    },
    [mapRef, centerId, zones],
  )

  useZoneLayers(mapRef, zones, () => recenter(false))
  useWarningFlash(mapRef, zones)
  // `centerId` rides along in the popup settings so the link rule lives in one place.
  const popupSettings = useMemo(() => ({ ...settings, centerId }), [settings, centerId])
  const hovered = useZoneInteractions(mapRef, zones, popupSettings)

  if (!token) {
    // Without a token Mapbox renders a blank grey box and logs an auth error; say so instead.
    return (
      <div className="flex h-full w-full items-center justify-center rounded border text-sm text-muted-foreground">
        The danger map is not configured for this site.
      </div>
    )
  }

  return (
    // Fills the height its server-rendered parent already reserved, so there is nothing to shift.
    <div className={cn('relative isolate h-full w-full overflow-hidden', SEARCH_BOX_LAYOUT)}>
      <div ref={containerRef} className="h-full w-full" />

      {!unsupported && (
        <DangerMapControls recenterRef={recenterRef} onRecenter={() => recenter(true)} />
      )}

      <HoverCard hovered={hovered} containerRef={containerRef} />

      <MapStatus zones={zones} failed={failed} unsupported={unsupported} />

      {/* The map itself is a canvas, so its content is unreachable by keyboard or screen reader.
          This is the same information as a list of links — visually hidden unless WebGL is
          unavailable, and focusable. */}
      <ZoneList zones={zones} settings={popupSettings} visible={unsupported} />
    </div>
  )
}

/** The popup card, positioned to follow the cursor without leaving the map. */
function HoverCard({
  hovered,
  containerRef,
}: {
  hovered: HoveredZone | null
  containerRef: RefObject<HTMLDivElement | null>
}) {
  if (!hovered) return null

  return (
    <div
      className="pointer-events-none absolute z-20"
      style={{
        // Keep the card inside the map when the cursor is near the right-hand edge.
        left: Math.min(hovered.x, (containerRef.current?.offsetWidth ?? 0) - POPUP_WIDTH),
        top: hovered.y,
      }}
    >
      <ZonePopupCard popup={hovered.popup} />
    </div>
  )
}

/** Covers the map while the zones load, if they never arrive, or when WebGL is unavailable. */
function MapStatus({
  zones,
  failed,
  unsupported,
}: {
  zones: ZoneCollection | null
  failed: boolean
  unsupported: boolean
}) {
  if (failed) {
    return (
      <MapOverlay>
        <span role="alert">Avalanche danger is unavailable right now.</span>
      </MapOverlay>
    )
  }
  if (unsupported) {
    if (!zones) {
      return (
        <MapOverlay>
          <span role="alert">This browser can&apos;t display the map. Loading forecast zones…</span>
        </MapOverlay>
      )
    }
    if (zones.features.length === 0) {
      return (
        <MapOverlay>
          <span role="alert">This browser can&apos;t display the map.</span>
        </MapOverlay>
      )
    }
    return (
      <div className="absolute inset-x-0 top-0 z-30 flex h-14 items-center justify-center bg-background/90 px-4 text-center text-sm text-muted-foreground">
        <span role="alert">
          This browser can&apos;t display the map. Forecast zones are listed below.
        </span>
      </div>
    )
  }
  if (!zones) {
    return (
      <MapOverlay>
        <span>Loading avalanche danger…</span>
      </MapOverlay>
    )
  }
  return null
}

function MapOverlay({ children }: { children: React.ReactNode }) {
  return (
    <div className="absolute inset-0 z-30 flex items-center justify-center bg-background/80 text-sm text-muted-foreground">
      {children}
    </div>
  )
}
