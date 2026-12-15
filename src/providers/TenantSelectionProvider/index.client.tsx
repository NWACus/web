'use client'

import type { OptionObject } from 'payload'

import { toast, useAuth, useConfig } from '@payloadcms/ui'
import { useRouter } from 'next/navigation.js'
import React, { createContext, use, useCallback, useEffect, useMemo, useRef, useState } from 'react'

import { generateCookie } from '@/utilities/tenancy/generateCookie'

// The id lets a document's saved tenant be matched to its slug without a request
export type TenantOption = OptionObject & { id: number | string }

type ContextType = {
  /**
   * What is the context of the selector? It is either 'document' | 'global' | undefined.
   *
   * - 'document' means you are viewing a document in the context of a tenant
   * - 'global' means you are viewing a "global" (globals are collection documents but prevent you from viewing the list view) document in the context of a tenant
   * - undefined means you are not viewing a document at all
   */
  entityType?: 'document' | 'global'
  /**
   * Hoists the forms modified state
   */
  modified?: boolean
  /**
   * Array of options to select from (value is tenant slug)
   */
  options: TenantOption[]
  /**
   * The currently selected tenant slug
   */
  selectedTenantSlug: string | undefined
  /**
   * Sets the entityType when a document is loaded and sets it to undefined when the document unmounts.
   */
  setEntityType: React.Dispatch<React.SetStateAction<'document' | 'global' | undefined>>
  /**
   * Sets the modified state
   */
  setModified: React.Dispatch<React.SetStateAction<boolean>>
  /**
   * Sets the selected tenant by slug
   *
   * @param args.slug - The slug of the tenant to select
   * @param args.refresh - Whether to refresh the page after changing the tenant
   */
  setTenant: (args: { slug: string | undefined; refresh?: boolean }) => void
  /**
   * Used to sync tenants displayed in the tenant selector when updates are made to the tenants collection.
   */
  syncTenants: () => Promise<void>
  /**
   * Updates a tenant's label in the local options
   */
  updateTenants: (args: { slug: string; label: string }) => void
}

const Context = createContext<ContextType>({
  entityType: undefined,
  options: [],
  selectedTenantSlug: undefined,
  setEntityType: () => undefined,
  setModified: () => undefined,
  setTenant: () => null,
  syncTenants: () => Promise.resolve(),
  updateTenants: () => null,
})

const DEFAULT_COOKIE_NAME = 'payload-tenant'

const setTenantCookie = (args: { cookieName?: string; value: string }) => {
  const { cookieName = DEFAULT_COOKIE_NAME, value } = args
  document.cookie = generateCookie({
    name: cookieName,
    maxAge: 60 * 60 * 24 * 365, // 1 year in seconds
    path: '/',
    returnCookieAsObject: false,
    value: value || '',
  })
}

const deleteTenantCookie = (args: { cookieName?: string } = {}) => {
  const { cookieName = DEFAULT_COOKIE_NAME } = args
  document.cookie = generateCookie({
    name: cookieName,
    maxAge: -1,
    path: '/',
    returnCookieAsObject: false,
    value: '',
  })
}

// Copies set with a different Path or Domain each appear in document.cookie.
const getTenantCookies = (): string[] =>
  document.cookie
    .split('; ')
    .filter((pair) => pair.startsWith(`${DEFAULT_COOKIE_NAME}=`))
    .map((pair) => pair.slice(DEFAULT_COOKIE_NAME.length + 1))

// Matches the server, which keeps the last copy; the Cookie header lists them in this same order.
const getTenantCookie = (): string | undefined => getTenantCookies().at(-1)

/**
 * The browser hides each copy's Path and Domain, so expire every one this page can see: each
 * prefix of the pathname, host-only, and each parent domain.
 */
const expireEveryTenantCookie = () => {
  const segments = window.location.pathname.split('/').filter(Boolean)
  const paths = ['/', ...segments.map((_, i) => `/${segments.slice(0, i + 1).join('/')}`)]
  const labels = window.location.hostname.split('.')
  // Stops short of the bare top-level domain, which browsers refuse as a cookie Domain.
  const domains = [undefined, ...labels.slice(0, -1).map((_, i) => labels.slice(i).join('.'))]

  for (const path of paths) {
    for (const domain of domains) {
      document.cookie = generateCookie({
        name: DEFAULT_COOKIE_NAME,
        domain,
        maxAge: -1,
        path,
        returnCookieAsObject: false,
        value: '',
      })
    }
  }
}

/**
 * Leaves a single copy at Path=/, since a stray one shadows setTenantCookie. Keeps the server's
 * value; with none to keep, the server filtered by a copy now gone, so `onNoneKept` should refresh.
 */
const dedupeTenantCookies = (args: { keep: string | undefined; onNoneKept: () => void }) => {
  if (getTenantCookies().length < 2) return

  expireEveryTenantCookie()
  if (args.keep) {
    setTenantCookie({ value: args.keep })
  } else {
    args.onNoneKept()
  }
}

export const TenantSelectionProviderClient = ({
  children,
  initialTenantOptions,
  initialValue,
  tenantsCollectionSlug,
}: {
  children: React.ReactNode
  initialTenantOptions: TenantOption[]
  initialValue?: string
  tenantsCollectionSlug: string
}) => {
  const [selectedTenantSlug, setSelectedTenantSlug] = useState<string | undefined>(initialValue)
  const [modified, setModified] = useState<boolean>(false)
  const [entityType, setEntityType] = useState<'document' | 'global' | undefined>(undefined)
  const { user } = useAuth()
  const { config } = useConfig()
  const router = useRouter()
  const userID = useMemo(() => user?.id, [user?.id])
  const prevUserID = useRef(userID)
  const [tenantOptions, setTenantOptions] = useState<TenantOption[]>(() => initialTenantOptions)
  const selectedTenantLabel = useMemo(
    () => tenantOptions.find((option) => option.value === selectedTenantSlug)?.label,
    [selectedTenantSlug, tenantOptions],
  )

  const setTenantAndCookie = useCallback(
    ({ slug, refresh }: { slug: string | undefined; refresh?: boolean }) => {
      setSelectedTenantSlug(slug)
      if (slug !== undefined) {
        setTenantCookie({ value: slug })
      } else {
        deleteTenantCookie()
      }
      if (refresh) {
        router.refresh()
      }
    },
    [router],
  )

  const setTenant = useCallback<ContextType['setTenant']>(
    ({ slug, refresh }) => {
      if (slug === undefined) {
        if (tenantOptions.length > 1 || tenantOptions.length === 0) {
          // users with multiple tenants can clear the tenant selection
          setTenantAndCookie({ slug: undefined, refresh })
        } else if (tenantOptions[0]) {
          // if there is only one tenant, auto-select that tenant
          setTenantAndCookie({ slug: tenantOptions[0].value, refresh: true })
        }
      } else if (!tenantOptions.find((option) => option.value === slug)) {
        // if the tenant is invalid, set the first tenant as selected
        setTenantAndCookie({
          slug: tenantOptions[0]?.value ? tenantOptions[0].value : undefined,
          refresh,
        })
      } else {
        // if the tenant is in the options, set it as selected
        setTenantAndCookie({ slug, refresh })
      }
    },
    [tenantOptions, setTenantAndCookie],
  )

  const syncTenants = useCallback(async () => {
    try {
      const req = await fetch(
        `${config.serverURL}${config.routes.api}/${tenantsCollectionSlug}/?select[slug]=true&select[name]=true&limit=0&depth=0&sort=name`,
        {
          credentials: 'include',
          method: 'GET',
        },
      )

      const result = await req.json()

      if (result.docs && userID) {
        setTenantOptions(
          result.docs.map((doc: { id: number | string; name: string; slug: string }) => ({
            id: doc.id,
            label: doc.name,
            value: doc.slug,
          })),
        )

        if (result.docs.length === 1) {
          const firstSlug = result.docs[0].slug
          setSelectedTenantSlug(firstSlug)
          setTenantCookie({ value: firstSlug })
        }
      }
    } catch (e) {
      toast.error(e instanceof Error ? e.message : 'Error fetching tenants')
    }
  }, [config.serverURL, config.routes.api, tenantsCollectionSlug, userID])

  const updateTenants = useCallback<ContextType['updateTenants']>(
    ({ slug, label }) => {
      setTenantOptions((prev) => {
        return prev.map((currentTenant) => {
          if (slug === currentTenant.value) {
            return { ...currentTenant, label }
          }
          return currentTenant
        })
      })

      void syncTenants()
    },
    [syncTenants],
  )

  // Must not depend on tenantOptions: syncTenants replaces it, so a lasting cookie mismatch would
  // refetch forever.
  useEffect(() => {
    dedupeTenantCookies({ keep: initialValue, onNoneKept: router.refresh })
    const userChanged = userID !== prevUserID.current

    if (userChanged || (initialValue && initialValue !== getTenantCookie())) {
      if (userID) {
        // user logging in
        void syncTenants()
      } else {
        // user logging out
        setSelectedTenantSlug(undefined)
        deleteTenantCookie()
        setTenantOptions((prev) => (prev.length > 0 ? [] : prev))
        router.refresh()
      }
      prevUserID.current = userID
    }
  }, [userID, syncTenants, initialValue, router])

  /**
   * A cookie with no matching initial value is stale (unknown slug, or one this
   * user can't access): clear it and refresh. With no cookie there is nothing to
   * clear, and the refresh would re-render the edit view's server state and wipe
   * whatever the user has typed in the meantime.
   */
  useEffect(() => {
    if (!initialValue && getTenantCookie()) {
      setTenant({ slug: undefined, refresh: true })
    }
  }, [initialValue, setTenant])

  /**
   * If there is no selected tenant slug and the entity type is 'global', set the first tenant as selected.
   * This ensures that the global tenant is always set when the component mounts.
   */
  useEffect(() => {
    if (!selectedTenantSlug && tenantOptions.length > 0 && entityType === 'global') {
      setTenant({
        slug: tenantOptions[0]?.value ? tenantOptions[0].value : undefined,
        refresh: true,
      })
    }
  }, [selectedTenantSlug, tenantOptions, entityType, setTenant])

  return (
    <span
      data-selected-tenant-slug={selectedTenantSlug}
      data-selected-tenant-title={selectedTenantLabel}
    >
      <Context
        value={{
          entityType,
          modified,
          options: tenantOptions,
          selectedTenantSlug,
          setEntityType,
          setModified,
          setTenant,
          syncTenants,
          updateTenants,
        }}
      >
        {children}
      </Context>
    </span>
  )
}

export const useTenantSelection = () => use(Context)
