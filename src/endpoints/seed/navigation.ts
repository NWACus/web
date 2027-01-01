import { BuiltInPage, Navigation, Page, Tenant } from '@/payload-types'
import { Payload, RequiredDataFromCollectionSlug } from 'payload'
import { nwacWeatherPlatformTenants, SeedForecastZone } from './forecast-zones'
import { DEFAULT_SEED_TENANTS } from './seedTenants'

const defaultSeedSet: ReadonlySet<string> = new Set(DEFAULT_SEED_TENANTS)

// Pre-existing size; this change only adds a nav item.
// fallow-ignore-next-line complexity
export const navigationSeed = (
  payload: Payload,
  pages: Record<string, Record<string, Page>>,
  builtInPages: Record<string, Record<string, BuiltInPage>>,
  tenant: Tenant,
  forecastZonesByTenant: Record<string, SeedForecastZone[]> = {},
): RequiredDataFromCollectionSlug<'navigations'> => {
  const pageLink = ({
    slug,
    url,
    label,
    newTab,
  }: { slug?: string; url?: string; label?: string; newTab?: boolean } & (
    | { slug: string }
    | { url: string }
  )): NonNullable<NonNullable<Navigation['donate']>['link']> => {
    if (url) {
      return {
        type: 'external',
        label: label || 'External Link',
        url,
        newTab,
      }
    }

    if (!pages[tenant.slug] || !slug || !pages[tenant.slug][slug]) {
      payload.logger.warn(`Page ${slug || 'undefined'} not found for tenant ${tenant.name}`)
      return {
        type: 'internal',
        label: 'Missing Page',
        url: '/',
        newTab,
      }
    }

    return {
      type: 'internal',
      reference: {
        value: pages[tenant.slug][slug].id,
        relationTo: 'pages',
      },
      label: label || pages[tenant.slug][slug].title,
      newTab,
    }
  }

  const builtInPageLink = ({
    url,
    label,
  }: {
    url: string
    label?: string
  }): NonNullable<Navigation['donate']>['link'] => {
    if (!builtInPages[tenant.slug] || !builtInPages[tenant.slug][url]) {
      payload.logger.warn(`BuiltInPage ${url} not found for tenant ${tenant.name}`)
      return {
        type: 'internal',
        label: label || 'Missing Page',
        url: '/',
      }
    }

    const builtInPage = builtInPages[tenant.slug][url]

    return {
      type: 'internal',
      reference: {
        value: builtInPage.id,
        relationTo: 'builtInPages',
      },
      label: label || builtInPage.title,
    }
  }

  const zones = [...(forecastZonesByTenant[tenant.slug] ?? [])].sort((a, b) => a.rank - b.rank)
  const hasAllForecasts = Boolean(builtInPages[tenant.slug]?.['/forecasts/avalanche'])
  const hasStationMap = Boolean(builtInPages[tenant.slug]?.['/weather/stations/map'])
  const hasMountainWeather = Boolean(builtInPages[tenant.slug]?.['/weather/forecast'])
  const includeMountainWeather =
    nwacWeatherPlatformTenants.has(tenant.slug) ||
    (!defaultSeedSet.has(tenant.slug) && hasMountainWeather)

  return {
    _status: 'published',
    tenant: tenant.id,
    forecasts:
      zones.length === 1
        ? {
            options: { displayMode: 'dropdown' },
            items: [
              {
                link: builtInPageLink({
                  url: `/forecasts/avalanche/${zones[0].slug}`,
                  label: 'Avalanche Forecast',
                }),
              },
              { link: builtInPageLink({ url: '/forecasts/avalanche/archive' }) },
            ],
          }
        : zones.length > 1
          ? {
              options: { displayMode: 'dropdown' },
              items: [
                {
                  link: builtInPageLink({
                    url: '/forecasts/avalanche',
                    label: 'All Forecasts',
                  }),
                },
                {
                  label: 'Zones',
                  items: zones.map(({ name, slug }) => ({
                    link: builtInPageLink({
                      url: `/forecasts/avalanche/${slug}`,
                      label: name,
                    }),
                  })),
                },
                { link: builtInPageLink({ url: '/forecasts/avalanche/archive' }) },
              ],
            }
          : hasAllForecasts
            ? {
                options: { displayMode: 'dropdown' },
                items: [
                  {
                    link: builtInPageLink({
                      url: '/forecasts/avalanche',
                      label: 'All Forecasts',
                    }),
                  },
                  { link: builtInPageLink({ url: '/forecasts/avalanche/archive' }) },
                ],
              }
            : {
                options: { displayMode: 'dropdown' },
                items: [],
              },
    observations: {
      options: { displayMode: 'dropdown' },
      items: [
        { link: builtInPageLink({ url: '/observations', label: 'Recent Observations' }) },
        { link: builtInPageLink({ url: '/observations/submit', label: 'Submit Observations' }) },
        ...(tenant.slug === 'sac'
          ? [
              {
                link: builtInPageLink({
                  url: '/observations-archive',
                  label: 'Observations Archive',
                }),
              },
            ]
          : []),
      ],
    },
    weather: {
      options: { displayMode: 'dropdown' },
      items: [
        // Core fixture centers only link Mountain Weather for nwac_weather; dynamically resolved
        // centers link it whenever /weather/forecast exists (matching provisionTenant.ts).
        ...(includeMountainWeather
          ? [{ link: builtInPageLink({ url: '/weather/forecast' }) }]
          : []),
        // NWAC fronts its station pages with a Weather Stations page; others link the map.
        ...(tenant.slug === 'nwac'
          ? [
              { link: pageLink({ slug: 'stations', label: 'Weather Stations' }) },
              {
                link: builtInPageLink({
                  url: '/weather/stations/map',
                  label: 'Weather Stations Map',
                }),
              },
            ]
          : hasStationMap
            ? [
                {
                  link: builtInPageLink({
                    url: '/weather/stations/map',
                    label: 'Weather Stations',
                  }),
                },
              ]
            : []),
        {
          link: pageLink({
            slug: 'weather-tools',
          }),
        },
      ],
    },
    education: {
      options: { displayMode: 'dropdown' },
      items: [
        {
          link: pageLink({ slug: 'learn' }),
        },
        {
          // Items with sub-items use standalone label (not link) - they render as accordions
          label: 'Classes',
          items: [
            {
              link: pageLink({
                slug: 'field-classes',
              }),
            },
            {
              link: pageLink({
                slug: 'avalanche-awareness-classes',
              }),
            },
            {
              link: pageLink({
                slug: 'courses-by-external-providers',
              }),
            },
            {
              link: pageLink({
                slug: 'workshops',
              }),
            },
            {
              link: pageLink({
                slug: 'request-a-class',
              }),
            },
          ],
        },
        {
          link: pageLink({ slug: 'scholarships' }),
        },
        {
          link: pageLink({ slug: 'mentorship' }),
        },
        {
          link: pageLink({ slug: 'beacon-parks' }),
        },
        {
          link: {
            type: 'external',
            label: 'Seguridad Básica de Avalanchas',
            url: 'https://www.sawtoothavalanche.com/seguridad-de-avalanchas-basica/',
            newTab: true,
          },
        },
      ],
    },
    about: {
      options: { displayMode: 'dropdown' },
      items: [
        {
          link: pageLink({ slug: 'about-us' }),
        },
        {
          link: pageLink({ slug: 'agency-partners' }),
        },
        {
          link: pageLink({ slug: 'who-we-are' }),
        },
        {
          link: pageLink({ slug: 'annual-report-minutes' }),
        },
        {
          link: pageLink({ slug: 'employment' }),
        },
      ],
    },
    support: {
      options: { displayMode: 'dropdown' },
      items: [
        {
          link: pageLink({ slug: 'donate-membership' }),
        },
        {
          link: pageLink({ slug: 'workplace-giving' }),
        },
        {
          link: pageLink({ slug: 'other-ways-to-give' }),
        },
        {
          link: pageLink({ slug: 'corporate-sponsorship' }),
        },
        {
          link: pageLink({ slug: 'volunteer' }),
        },
      ],
    },
    accidents: {
      options: { displayMode: 'dropdown' },
      items: [
        {
          link: pageLink({ slug: 'local-accident-reports' }),
        },
        {
          link: pageLink({ slug: 'avalanche-accident-statistics' }),
        },
        {
          link: pageLink({ slug: 'us-avalanche-accidents' }),
        },
        {
          link: pageLink({ slug: 'grief-and-loss-resources' }),
        },
        {
          link: pageLink({ slug: 'avalanche-accident-map' }),
        },
      ],
    },
    blog: {
      link: builtInPageLink({ url: '/blog', label: 'Blog' }),
      options: { displayMode: 'link', enabled: true },
    },
    events: {
      link: builtInPageLink({ url: '/events', label: 'Events' }),
      options: { displayMode: 'link', enabled: true },
    },
    donate: {
      link: pageLink({ slug: 'donate-membership', label: 'Donate' }),
      options: { displayMode: 'button' },
    },
  }
}
