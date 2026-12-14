import { Navigation } from '@/payload-types'
import { getAvalancheCenterPlatforms } from '@/services/nac/nac'
import { AvalancheCenterPlatforms } from '@/services/nac/types/schemas'
import { NotFoundError } from '@/utilities/notFoundError'
import { rebuildSoon } from '@/utilities/rebuildSoon'
import configPromise from '@payload-config'
import { unstable_cache } from 'next/cache'
import { getPayload } from 'payload'
import { cache } from 'react'
import { extractAllInternalUrls, findNavigationItemBySlug, topLevelNavItem } from './utils-pure'

export {
  convertToNavLink,
  extractAllInternalUrls,
  findNavigationItemBySlug,
  getCanonicalUrlsFromNavigation,
  getNavigationPathForSlug,
  topLevelNavItem,
} from './utils-pure'

export type NavLink =
  | {
      type: 'internal'
      label: string
      url: string
    }
  | {
      type: 'external'
      label: string
      url: string
      newTab: boolean
    }

export type NavItem = {
  id: string
  label?: string
  link?: NavLink
  items?: NavItem[]
}

export type DisplayMode = 'dropdown' | 'link' | 'button'

export type TopLevelNavItem =
  | {
      displayMode?: DisplayMode
      link: NavLink
      label?: string
      items?: NavItem[]
    }
  | {
      displayMode?: DisplayMode
      label: string
      link?: NavLink
      items?: NavItem[]
    }

export const getTopLevelNavItems = async ({
  navigation,
  avalancheCenterPlatforms,
}: {
  navigation: Navigation
  avalancheCenterPlatforms: AvalancheCenterPlatforms
}): Promise<{ topLevelNavItems: TopLevelNavItem[] }> => {
  const topLevelNavItems: TopLevelNavItem[] = [
    ...(avalancheCenterPlatforms.forecasts
      ? topLevelNavItem({ tab: navigation.forecasts, label: 'Forecasts' })
      : []),
    ...topLevelNavItem({ tab: navigation.weather, label: 'Weather' }),
    ...(avalancheCenterPlatforms.obs
      ? topLevelNavItem({ tab: navigation.observations, label: 'Observations' })
      : []),
    ...topLevelNavItem({ tab: navigation.education, label: 'Education' }),
    ...topLevelNavItem({ tab: navigation.accidents, label: 'Accidents' }),
    ...topLevelNavItem({ tab: navigation.blog, label: 'Blog' }),
    ...topLevelNavItem({ tab: navigation.events, label: 'Events' }),
    ...topLevelNavItem({ tab: navigation.about, label: 'About' }),
    ...topLevelNavItem({ tab: navigation.support, label: 'Support' }),
    ...topLevelNavItem({ tab: navigation.donate, label: 'Donate' }),
  ]

  // For button-mode internal links, resolve the canonical (navigation-nested) URL
  // to avoid a redirect from e.g. /donate -> /support/donate which Safari mishandles
  // see https://github.com/NWACus/web/pull/981 for more context
  for (const item of topLevelNavItems) {
    if (item.displayMode !== 'button' || item.link?.type !== 'internal') continue
    const slug = item.link.url.split('/').filter(Boolean).pop()
    if (!slug) continue
    const matchedNavItem = findNavigationItemBySlug(topLevelNavItems, slug)
    if (matchedNavItem?.link?.type === 'internal') {
      item.link.url = matchedNavItem.link.url
    }
  }

  return { topLevelNavItems }
}

// `cache` so a miss is read once per render, not once each by the page, its metadata and the header
const loadTopLevelNavItems = cache((center: string, draft: boolean) =>
  unstable_cache(
    async (): Promise<{ topLevelNavItems: TopLevelNavItem[] }> => {
      const payload = await getPayload({ config: configPromise })

      const navigationRes = await payload.find({
        collection: 'navigations',
        depth: 99,
        draft,
        limit: 1,
        pagination: false,
        where: {
          'tenant.slug': {
            equals: center,
          },
        },
      })

      const navigation = navigationRes.docs[0]

      if (!navigation) {
        // Returning an empty nav would cache the miss for a year. See getCachedHomePage.
        throw new NotFoundError(
          `Navigation for tenant "${center}" missing. Refusing to cache the miss.`,
        )
      }

      const avalancheCenterPlatforms = await getAvalancheCenterPlatforms(center)

      return await getTopLevelNavItems({
        navigation,
        avalancheCenterPlatforms,
      })
    },
    [`top-level-nav-items-${center}`],
    {
      tags: ['navigation', `navigation-${center}`],
    },
  )(),
)

export const getCachedTopLevelNavItems =
  (center: string, draft: boolean = false) =>
  () =>
    loadTopLevelNavItems(center, draft)

export async function getCanonicalUrlForSlug(center: string, slug: string): Promise<string | null> {
  try {
    const { topLevelNavItems } = await getCachedTopLevelNavItems(center)()
    const navigationItem = findNavigationItemBySlug(topLevelNavItems, slug)

    if (navigationItem?.link?.type === 'internal') {
      return navigationItem.link.url
    }

    return null
  } catch (error) {
    console.warn(
      `Error in getCanonicalUrlForSlug for center ${center} and slug ${slug}. Returning null as a fallback. Error: `,
      error,
    )
    // A null here renders a 404 or drops a canonical URL, which must not be cached for a day
    await rebuildSoon(error)
    return null
  }
}

export async function getCanonicalUrlForPath(center: string, path: string): Promise<string | null> {
  try {
    const { topLevelNavItems } = await getCachedTopLevelNavItems(center)()
    const navigationUrls = extractAllInternalUrls(topLevelNavItems)

    // Check if this exact path exists in navigation
    if (navigationUrls.includes(path)) {
      return path
    }

    return null
  } catch (error) {
    console.warn(
      `Error in getCanonicalUrlForPath for center ${center} and path ${path}. Returning null as a fallback. Error: `,
      error,
    )
    // A null here renders a 404 or drops a canonical URL, which must not be cached for a day
    await rebuildSoon(error)
    return null
  }
}
