import { FOLDERS_SLUG } from '@/collections/Folders/constants'
import { resolveBuiltInPages } from '@/collections/Tenants/endpoints/provisionTenant'
import { page } from '@/endpoints/seed/pages/page'
import { upsert, upsertGlobals } from '@/endpoints/seed/upsert'
import { getPath, getSeedImageByFilename } from '@/endpoints/seed/utilities'
import { Form, Tenant } from '@/payload-types'
import { getUser } from '@/utilities/isUser'
import {
  AVALANCHE_CENTERS,
  getEmailDomain,
  isValidTenantSlug,
  VALID_TENANT_SLUGS,
} from '@/utilities/tenancy/avalancheCenters'
import fs from 'fs'
import { headers } from 'next/headers'
import type {
  CollectionSlug,
  File,
  Payload,
  PayloadRequest,
  RequiredDataFromCollectionSlug,
} from 'payload'
import invariant from 'tiny-invariant'

import { coursesByExternalProvidersPage } from '@/endpoints/seed/pages/courses-by-external-providers-page'
import { whoWeArePage } from '@/endpoints/seed/pages/who-we-are-page'
import { seedGlossaryTerms } from '@/services/glossary/seedGlossaryTerms'
import { zoneSlugFromUrl } from '@/services/nac/zoneSlug'
import { getAnnouncementsData } from './announcements'
import { seedStaff } from './biographies'
import { builtInPage } from './built-in-page'
import { contactForm as contactFormData } from './contact-form'
import { seedCourses, SeedProviders } from './courses'
import { getEventsData } from './events'
import {
  forecastZonesByTenant,
  nwacWeatherPlatformTenants,
  type SeedForecastZone,
  weatherPlatformTenants,
} from './forecast-zones'
import { getGalleriesData } from './galleries'
import { homePage } from './home-page'
import { image1 } from './image-1'
import { image2 } from './image-2'
import { imageMountain } from './image-mountain'
import { navigationSeed } from './navigation'
import { accumulatedPrecipPage } from './pages/accumulated-precip-page'
import { allBlocksPage } from './pages/all-blocks-page'
import { contact as contactPageData } from './pages/contact-page'
import { lexicalBlocksPage } from './pages/lexical-blocks-page'
import { seedNwacStationPages, weatherStationsPage } from './pages/weather-stations-page'
import { post1 } from './post-1'
import { post2 } from './post-2'
import { post3 } from './post-3'
import { seedProviders } from './providers'
import { DEFAULT_SEED_TENANTS, resolveSeedTenants } from './seedTenants'
import { sponsors } from './sponsors'

const collections: CollectionSlug[] = [
  'announcements',
  'settings',
  'biographies',
  'galleries',
  'homePages',
  'sponsors',
  'media',
  FOLDERS_SLUG,
  'pages',
  'posts',
  'forms',
  'form-submissions',
  'navigations',
  'roles',
  'globalRoles',
  'roleAssignments',
  'redirects',
  'tags',
  'teams',
  'builtInPages',
  'tenants',
  'events',
  'eventGroups',
  'eventTags',
  'sharedMedia',
  'glossaryTerms',
]
const defaultNacWidgetsConfig = {
  requiredFields: {
    version: '20261014',
    baseUrl: 'https://du6amfiq9m9h7.cloudfront.net/public/v2',
    devMode: false,
  },
}

/**
 * Control 1 (native product pages vs the embedded NAC widget), fixed per tenant so a seeded
 * database carries both branches at once. The E2E suite reads both without writing either — a test
 * that flipped a shared tenant's flag would race the other Playwright workers, and would not reach
 * an already-prerendered page anyway.
 *
 * A native tenant gets every native product its center publishes through the AFP, so seeded content
 * exercises the whole feature rather than the forecast alone. snfac is native because the AFP golden
 * corpus the E2E mocks are built from is SNFAC-centric. nwac's weather stays off: NWAC authors its
 * own Mountain Weather Forecast rather than the AFP weather product.
 *
 * dvac and nwac are the same upstream center — dvac is normalised to nwac at every NAC/AFP call
 * site — so whichever of the two is native, the pair is the proof that Control 1 is per tenant and
 * not per center. nwac holds the native side and dvac the widget side, which also puts the widget's
 * own dvac→nwac fallback under test. sac is the second widget tenant, on its own upstream center.
 * The station map is the exception: every tenant but dvac renders it natively, sac included, so the
 * one center whose alternate-zones KML the e2e mocks serve is on the native side.
 * Kept in step with `__tests__/e2e/mocks/scenarios.json` by __tests__/server/e2eMocks.server.test.ts.
 */
const nativeProductsByTenant: Record<
  string,
  {
    forecast: boolean
    warning: boolean
    dangerMap: boolean
    weather: boolean
    stationMap: boolean
  }
> = {
  snfac: { forecast: true, warning: true, dangerMap: true, weather: true, stationMap: true },
  nwac: { forecast: true, warning: true, dangerMap: true, weather: true, stationMap: true },
  sac: { forecast: false, warning: false, dangerMap: false, weather: false, stationMap: true },
}

const offlineFixtureSlugs: ReadonlySet<string> = new Set(DEFAULT_SEED_TENANTS)

async function resolveSeedBuiltInPages(
  tenant: Tenant,
  logger: Payload['logger'],
): Promise<{
  pages: RequiredDataFromCollectionSlug<'builtInPages'>[]
  zones: SeedForecastZone[]
}> {
  if (offlineFixtureSlugs.has(tenant.slug)) {
    const zones = forecastZonesByTenant[tenant.slug] ?? []
    const zonePages =
      zones.length === 1
        ? [builtInPage(tenant, 'Avalanche Forecast', `/forecasts/avalanche/${zones[0].slug}`)]
        : [
            builtInPage(tenant, 'All Forecasts', '/forecasts/avalanche'),
            ...zones.map(({ name, slug }) =>
              builtInPage(tenant, name, `/forecasts/avalanche/${slug}`),
            ),
          ]
    return {
      zones,
      pages: [
        ...zonePages,
        builtInPage(tenant, 'Forecast Archive', '/forecasts/avalanche/archive'),
        builtInPage(tenant, 'Danger Over Time', '/forecasts/avalanche/archive/danger-over-time'),
        // Matches provisioning, which creates these for `weather || nwac_weather`.
        ...(weatherPlatformTenants.has(tenant.slug) || nwacWeatherPlatformTenants.has(tenant.slug)
          ? [
              builtInPage(tenant, 'Mountain Weather', '/weather/forecast'),
              builtInPage(
                tenant,
                'Mountain Weather Archive',
                '/forecasts/avalanche/archive/mountain-weather',
              ),
            ]
          : []),
        builtInPage(tenant, 'Weather Stations', '/weather/stations/map'),
        builtInPage(tenant, 'Recent Observations', '/observations'),
        builtInPage(tenant, 'Submit Observations', '/observations/submit'),
        builtInPage(tenant, 'Blog', '/blog'),
        builtInPage(tenant, 'Events', '/events'),
        ...(tenant.slug === 'sac'
          ? [builtInPage(tenant, 'Observations Archive', '/observations-archive')]
          : []),
      ],
    }
  }

  // Non-fixture tenants reuse onboarding's resolver (with built-in offline fallback).
  const { forecastPages, archivePages, nonForecastPages } = await resolveBuiltInPages(
    tenant.slug,
    logger,
  )
  const zones: SeedForecastZone[] = forecastPages
    .filter((p) => p.url !== '/forecasts/avalanche')
    .map((p, idx) => ({
      slug: zoneSlugFromUrl(p.url) ?? p.url,
      name: p.title,
      rank: idx + 1,
    }))
  return {
    zones,
    pages: [...forecastPages, ...archivePages, ...nonForecastPages].map(({ title, url }) =>
      builtInPage(tenant, title, url),
    ),
  }
}

// Next.js revalidation errors are normal when seeding the database without a server running
// i.e. running `yarn seed` locally instead of using the admin UI within an active app
// The app is not running to revalidate the pages and so the API routes are not available
// These error messages can be ignored: `Error hitting revalidate route for...`
export const seed = async ({
  payload,
  req,
  incremental,
}: {
  payload: Payload
  req: PayloadRequest
  incremental: boolean
}): Promise<void> => {
  const selectedSlugs = incremental
    ? [...DEFAULT_SEED_TENANTS]
    : resolveSeedTenants(process.env.SEED_TENANTS)

  try {
    payload.logger.info(
      `Seeding database for ${selectedSlugs.length} tenant(s): ${selectedSlugs.join(', ')}...`,
    )
    if (!incremental) {
      payload.logger.info(`— Clearing collections and globals...`)

      // reset the nacWidgetsConfig global
      await payload.updateGlobal({
        slug: 'nacWidgetsConfig',
        data: defaultNacWidgetsConfig.requiredFields,
        depth: 0,
        context: {
          disableRevalidate: true,
        },
      })

      await Promise.all(
        collections.map((collection) => {
          payload.logger.info(`Deleting collection: ${collection}`)
          return payload.db.deleteMany({ collection, req, where: {} })
        }),
      )

      await Promise.all(
        collections
          .filter((collection) => Boolean(payload.collections[collection].config.versions))
          .map((collection) => payload.db.deleteVersions({ collection, req, where: {} })),
      )

      payload.logger.info(`— Clearing users...`)

      await payload.delete({
        collection: 'users',
        depth: 0,
        where: {
          or: [
            {
              email: {
                contains: 'avy.com',
              },
            },
            ...Array.from(new Set(VALID_TENANT_SLUGS.map(getEmailDomain))).map((domain) => ({
              email: {
                contains: domain,
              },
            })),
          ],
        },
        context: {
          disableRevalidate: true,
        },
      })

      for (const folder of ['public/media', 'public/shared-media']) {
        payload.logger.info(`- Deleting existing /${folder} folder...`)

        try {
          fs.rmSync(getPath(folder), { recursive: true, force: true })
        } catch (err) {
          payload.logger.error(
            `Failed to delete /${folder} folder: ${err instanceof Error ? err.message : 'Unknown error'}`,
          )
        }
      }
    } else {
      payload.logger.info(`— Skipping database cleanup for incremental seed...`)
    }

    // Create global roles first
    const globalRoles = await upsertGlobals(
      'globalRoles',
      payload,
      incremental,
      (obj) => obj.name,
      [
        {
          name: 'Super Admin',
          rules: [
            {
              collections: ['*'],
              actions: ['*'],
            },
          ],
        },
        {
          name: 'Provider Manager',
          rules: [
            {
              collections: ['providers'],
              actions: ['*'],
            },
          ],
        },
        {
          name: 'Shared Content Editor',
          rules: [
            {
              collections: ['sharedMedia', 'glossaryTerms'],
              actions: ['*'],
            },
          ],
        },
      ],
    )

    // Set up A3 Management global with Provider Manager role (notification receivers set later after users are created)
    await payload.updateGlobal({
      slug: 'a3Management',
      data: {
        providerManagerRole: globalRoles['Provider Manager'].id,
      },
      depth: 0,
      context: {
        disableRevalidate: true,
      },
    })

    // Seed tenants with provisioning status already 'complete' so the
    // onboarding checklist shows Complete without requiring a manual re-run.
    const seededAt = new Date().toISOString()
    const seededProvisioning = {
      status: 'complete' as const,
      lastRunAt: seededAt,
      failed: undefined,
    }
    const tenants = await upsertGlobals(
      'tenants',
      payload,
      incremental,
      (obj) => obj.slug,
      selectedSlugs.map((slug) => ({
        name: AVALANCHE_CENTERS[slug].name,
        slug,
        provisioning: seededProvisioning,
      })),
    )
    const tenantsById: Record<number, Tenant> = {}
    for (const tenant in tenants) {
      tenantsById[tenants[tenant].id] = tenants[tenant]
    }

    // Create global roles
    const roles = await upsertGlobals('roles', payload, incremental, (obj) => obj.name, [
      {
        name: 'Admin',
        rules: [
          {
            collections: [
              'announcements',
              'pages',
              'posts',
              'builtInPages',
              'tags',
              'roleAssignments',
              'settings',
              'media',
              'biographies',
              'galleries',
              'teams',
              'forms',
              'formSubmissions',
              'users',
              'redirects',
              'sponsors',
              'homePages',
              'events',
              'eventGroups',
              'eventTags',
              'stationPages',
            ],
            actions: ['*'],
          },
          {
            collections: ['navigations', 'tenants'],
            actions: ['read'],
          },
        ],
      },
      {
        name: 'Forecaster',
        rules: [
          {
            collections: [
              'announcements',
              'pages',
              'posts',
              'builtInPages',
              'tags',
              'media',
              'biographies',
              'galleries',
              'teams',
              'forms',
              'formSubmissions',
              'events',
            ],
            actions: ['*'],
          },
          {
            collections: ['eventGroups', 'eventTags'],
            actions: ['read'],
          },
        ],
      },
      {
        name: 'Non-Profit Staff',
        rules: [
          {
            collections: [
              'announcements',
              'pages',
              'posts',
              'builtInPages',
              'tags',
              'media',
              'biographies',
              'galleries',
              'teams',
              'forms',
              'formSubmissions',
              'sponsors',
              'events',
            ],
            actions: ['*'],
          },
          {
            collections: ['eventGroups', 'eventTags'],
            actions: ['read'],
          },
        ],
      },
    ])

    // Event tags
    await upsert(
      'eventTags',
      payload,
      incremental,
      tenantsById,
      (obj) => obj.slug,
      Object.values(tenants)
        .map((tenant): RequiredDataFromCollectionSlug<'eventTags'>[] => [
          {
            title: 'Women only',
            description:
              'Women-only events are gatherings designed to create a safe, supportive, and empowering space for women to connect, share experiences, and grow',
            slug: 'women-only',
            tenant: tenant.id,
          },
        ])
        .flat(),
    )

    payload.logger.info(`— Seeding brand media...`)

    const logoFiles: Record<string, string> = {
      dvac: 'DVAC.webp',
      nwac: 'NWAC.webp',
      sac: 'SAC.webp',
      snfac: 'SNFAC.webp',
    }
    const iconFiles: Record<string, string> = {
      dvac: 'dvac-icon.png',
      nwac: 'nwac-icon.png',
      sac: 'sac-icon.png',
      snfac: 'snfac-icon.png',
    }
    const bannerFiles: Record<string, string> = {
      dvac: 'dvac-icon.png',
      nwac: 'nwac-banner.webp',
      sac: 'sac-banner.webp',
      snfac: 'sac-usfs-logo.webp',
    }
    const usfsLogoFiles: Record<string, string> = {
      nwac: 'usfs-logo.webp',
      sac: 'usfs-logo.webp',
    }

    const logos: Record<string, File> = {}
    const icons: Record<string, File> = {}
    const banners: Record<string, File> = {}
    const usfsLogos: Record<string, File> = {}

    for (const tenantSlug in tenants) {
      logos[tenantSlug] = await getSeedImageByFilename(
        logoFiles[tenantSlug] ?? 'placeholder-logo.png',
        payload.logger,
      )
      icons[tenantSlug] = await getSeedImageByFilename(
        iconFiles[tenantSlug] ?? 'placeholder-icon.png',
        payload.logger,
      )
      banners[tenantSlug] = await getSeedImageByFilename(
        bannerFiles[tenantSlug] ?? 'placeholder-banner.png',
        payload.logger,
      )
      if (tenantSlug in usfsLogoFiles) {
        usfsLogos[tenantSlug] = await getSeedImageByFilename(
          usfsLogoFiles[tenantSlug],
          payload.logger,
        )
      }
    }

    const brandFolders = await upsert(
      FOLDERS_SLUG,
      payload,
      incremental,
      tenantsById,
      (obj) => obj.name,
      Object.values(tenants).map(
        (tenant): RequiredDataFromCollectionSlug<typeof FOLDERS_SLUG> => ({
          tenant: tenant.id,
          name: 'Brand',
          folderType: ['media'],
        }),
      ),
    )

    const brandImages = await upsert('media', payload, incremental, tenantsById, (obj) => obj.alt, [
      ...Object.values(tenants)
        .map((tenant): { data: RequiredDataFromCollectionSlug<'media'>; file: File }[] => [
          {
            data: {
              tenant: tenant.id,
              folder: brandFolders[tenant.slug]['Brand'].id,
              alt: 'logo',
            },
            file: logos[tenant.slug],
          },
          {
            data: {
              tenant: tenant.id,
              folder: brandFolders[tenant.slug]['Brand'].id,
              alt: 'icon',
            },
            file: icons[tenant.slug],
          },
          {
            data: {
              tenant: tenant.id,
              folder: brandFolders[tenant.slug]['Brand'].id,
              alt: 'banner',
            },
            file: banners[tenant.slug],
          },
          ...(usfsLogos[tenant.slug]
            ? [
                {
                  data: {
                    tenant: tenant.id,
                    folder: brandFolders[tenant.slug]['Brand'].id,
                    alt: 'usfs logo',
                  },
                  file: usfsLogos[tenant.slug],
                },
              ]
            : []),
        ])
        .flat(),
    ])

    // Settings - only define data for seeded tenants, not all possible slugs
    const settingsData: Partial<
      Record<Tenant['slug'], Partial<RequiredDataFromCollectionSlug<'settings'>>>
    > = {
      dvac: {
        description:
          'Death Valley Avalanche Center is our templated tenant where we can see and copy data from.',
        address: '123 Made Up Ave. S\nNowhere, WA 98045',
        phone: '(111)867-5309',
        email: 'info@dvac.us',
        socialMedia: {},
      },
      nwac: {
        description:
          'The Northwest Avalanche Center exists to increase avalanche awareness, reduce avalanche impacts, and equip the community with mountain weather and avalanche forecasts, education, and data.',

        address: '249 Main Ave. S, Suite 107-366\nNorth Bend, WA 98045',
        phone: '(206)909-0203',
        email: 'info@nwac.us',
        socialMedia: {
          instagram: 'https://www.instagram.com/nwacus',
          facebook: 'https://www.facebook.com/NWACUS/',
          twitter: 'https://x.com/nwacus',
          linkedin: 'https://www.linkedin.com/company/nw-avalanche-center',
          youtube: 'https://www.youtube.com/channel/UCXKN3Cu9rnnkukkiUUgjzFQ',
        },
      },
      sac: {
        description:
          'Backcountry Avalanche, Snow, and Weather Information for the greater Lake Tahoe area',

        address: '11260 Donner Pass Rd. Ste. C1 - PMB 401\nTruckee, CA 96161',
        phone: '(530)563-2257',
        email: 'info@sierraavalanchecenter.org',
        socialMedia: {
          instagram: 'https://www.instagram.com/savycenter/',
          facebook: 'https://www.facebook.com/sacnonprofit',
          youtube: 'https://www.youtube.com/channel/UCHdjQ0tSzYzzN0k29NaZJbQ',
        },
      },
      snfac: {
        description: 'Avalanche Safety Information for South Central Idaho',
        address: '249 Main Ave. S, Suite 107-366\nNorth Bend, WA 98045',
        phone: '(206)909-0203',
        email: 'info@nwac.us',
        socialMedia: {},
      },
    }

    await upsert(
      'settings',
      payload,
      incremental,
      tenantsById,
      (obj) => (typeof obj.tenant === 'object' ? obj.tenant.slug : 'UNKNOWN'),
      Object.values(tenants).map((tenant): RequiredDataFromCollectionSlug<'settings'> => {
        const data = settingsData[tenant.slug] ?? {
          description: tenant.name,
          address: '',
          phone: '',
          email: isValidTenantSlug(tenant.slug) ? `info@${getEmailDomain(tenant.slug)}` : '',
          socialMedia: {},
        }
        return {
          tenant: tenant.id,
          description: data.description,
          nativeProducts: nativeProductsByTenant[tenant.slug] ?? {
            forecast: false,
            warning: false,
            dangerMap: false,
            weather: false,
            stationMap: false,
          },
          footerForm: {
            type: 'none',
          },
          address: data.address,
          phone: data.phone,
          email: data.email,
          socialMedia: data.socialMedia,
          logo: brandImages[tenant.slug]['logo'].id,
          icon: brandImages[tenant.slug]['icon'].id,
          banner: brandImages[tenant.slug]['banner'].id,
          usfsLogo: brandImages[tenant.slug]['usfs logo']?.id,
        }
      }),
    )

    if (!process.env.PAYLOAD_SEED_PASSWORD && process.env.ALLOW_SIMPLE_PASSWORDS !== 'true') {
      payload.logger.fatal(
        "$PAYLOAD_SEED_PASSWORD missing and ALLOW_SIMPLE_PASSWORDS not set to 'true' - either opt into simple passwords or provide a seed password.",
      )
      throw new Error('Invalid request.')
    }
    const password = process.env.PAYLOAD_SEED_PASSWORD || 'localpass'
    payload.logger.info(`— Using password '${password}'...`)
    const tenantUserSpecs = Object.values(tenants).flatMap((tenant) =>
      isValidTenantSlug(tenant.slug)
        ? [{ slug: tenant.slug, emailDomain: getEmailDomain(tenant.slug) }]
        : [],
    )
    const emailDomainCounts = new Map<string, number>()
    for (const { emailDomain } of tenantUserSpecs) {
      emailDomainCounts.set(emailDomain, (emailDomainCounts.get(emailDomain) ?? 0) + 1)
    }
    const users = await upsertGlobals('users', payload, incremental, (obj) => obj.name, [
      {
        name: 'Super Admin',
        email: 'admin@avy.com',
        password: password,
      },
      ...tenantUserSpecs.flatMap(
        ({ slug, emailDomain }): RequiredDataFromCollectionSlug<'users'>[] => {
          // Disambiguate local part when multiple selected tenants share a domain (e.g. hac/vac -> alaskasnow.org).
          const suffix = (emailDomainCounts.get(emailDomain) ?? 0) > 1 ? `+${slug}` : ''
          const prefix = slug.toUpperCase()
          return [
            {
              name: `${prefix} Admin`,
              email: `admin${suffix}@${emailDomain}`,
              password: password,
            },
            {
              name: `${prefix} Forecaster`,
              email: `forecaster${suffix}@${emailDomain}`,
              password: password,
            },
            {
              name: `${prefix} Non-Profit Staff`,
              email: `staff${suffix}@${emailDomain}`,
              password: password,
            },
          ]
        },
      ),
      {
        name: 'Multi-center Admin',
        email: 'multicenter@avy.com',
        password: password,
      },
      {
        name: 'Provider Manager',
        email: 'provider-manager@avy.com',
        password: password,
      },
      {
        name: 'Shared Content Editor',
        email: 'shared-content@avy.com',
        password: password,
      },
      {
        name: 'Sarah Johnson',
        email: 'sarah@alpineskills.com',
        password: password,
      },
      {
        name: 'Mike Torres',
        email: 'mike@mountainedu.com',
        password: password,
      },
      {
        name: 'Emma Chen',
        email: 'emma@backcountryalliance.org',
        password: password,
      },
      {
        name: 'Alex Rivera',
        email: 'alex@proavatraining.com',
        password: password,
      },
    ])

    const { teams, bios } = await seedStaff(payload, incremental, tenants, tenantsById)

    // Assign global roles directly to users
    await payload.create({
      collection: 'globalRoleAssignments',
      data: {
        user: users['Super Admin'].id,
        globalRole: globalRoles['Super Admin'].id,
      },
      context: {
        disableRevalidate: true,
      },
    })

    await payload.create({
      collection: 'globalRoleAssignments',
      data: {
        user: users['Provider Manager'].id,
        globalRole: globalRoles['Provider Manager'].id,
      },
      context: {
        disableRevalidate: true,
      },
    })

    await payload.create({
      collection: 'globalRoleAssignments',
      data: {
        user: users['Shared Content Editor'].id,
        globalRole: globalRoles['Shared Content Editor'].id,
      },
      context: {
        disableRevalidate: true,
      },
    })

    try {
      const requestHeaders = await headers()
      const auth = await payload.auth({ headers: requestHeaders })
      const user = getUser(auth)

      if (user && user.email !== users['Super Admin'].email) {
        await payload.create({
          collection: 'globalRoleAssignments',
          data: {
            user: user.id,
            globalRole: globalRoles['Super Admin'].id,
          },
          context: {
            disableRevalidate: true,
          },
        })
      }
    } catch (err) {
      payload.logger.error(
        `Error authenticating current user. We may be running in standalone mode. Error: ${err instanceof Error ? err.message : err}`,
      )
    }

    // Roles
    await upsert(
      'roleAssignments',
      payload,
      incremental,
      tenantsById,
      (obj) => `${obj.user} ${obj.role}`,
      [
        ...Object.values(tenants)
          .map((tenant): RequiredDataFromCollectionSlug<'roleAssignments'>[] => [
            {
              tenant: tenant.id,
              role: roles['Admin'].id,
              user: users[tenant.slug.toUpperCase() + ' Admin'].id,
            },
            {
              tenant: tenant.id,
              role: roles['Forecaster'].id,
              user: users[tenant.slug.toUpperCase() + ' Forecaster'].id,
            },

            {
              tenant: tenant.id,
              role: roles['Non-Profit Staff'].id,
              user: users[tenant.slug.toUpperCase() + ' Non-Profit Staff'].id,
            },
          ])
          .flat(),
        ...(['snfac', 'nwac'] as const).flatMap((slug) =>
          tenants[slug]
            ? [
                {
                  tenant: tenants[slug].id,
                  role: roles['Admin'].id,
                  user: users['Multi-center Admin'].id,
                },
              ]
            : [],
        ),
      ],
    )

    payload.logger.info(`— Getting images...`)

    const [
      image1Buffer,
      image2Buffer,
      image3Buffer,
      imageMountainBuffer,
      imageAcmeBuffer,
      shared1Buffer,
      shared2Buffer,
      shared3Buffer,
      shared4Buffer,
    ] = await Promise.all([
      getSeedImageByFilename('image-post1.webp', payload.logger),
      getSeedImageByFilename('image-post2.webp', payload.logger),
      getSeedImageByFilename('image-post3.webp', payload.logger),
      getSeedImageByFilename('image-mountain.webp', payload.logger),
      getSeedImageByFilename('acme-corp.webp', payload.logger),
      getSeedImageByFilename('library-placeholder-1.webp', payload.logger),
      getSeedImageByFilename('library-placeholder-2.webp', payload.logger),
      getSeedImageByFilename('library-placeholder-3.webp', payload.logger),
      getSeedImageByFilename('library-placeholder-4.webp', payload.logger),
    ])

    const images = await upsert(
      'media',
      payload,
      incremental,
      tenantsById,
      (obj) => obj.alt,
      Object.values(tenants)
        .map((tenant): { data: RequiredDataFromCollectionSlug<'media'>; file: File }[] => [
          {
            data: image1(tenant),
            file: image1Buffer,
          },
          {
            data: image2(tenant),
            file: image2Buffer,
          },
          {
            data: (() => {
              const i = image2(tenant)
              i.alt = 'image3'
              return i
            })(),
            file: image3Buffer,
          },
          {
            data: imageMountain(tenant),
            file: imageMountainBuffer,
          },
          {
            data: {
              tenant: tenant.id,
              alt: 'acmeCorp',
            },
            file: imageAcmeBuffer,
          },
        ])
        .flat(),
    )

    // The migration seeds all 82 on a deployed environment; push mode never runs it locally.
    payload.logger.info(`— Seeding glossary terms...`)
    const glossary = await seedGlossaryTerms(payload)
    payload.logger.info(glossary, 'glossary terms seeded')

    payload.logger.info(`— Seeding the shared library...`)

    // Shared Content has no owning tenant: one document is used by every center. These are
    // obvious placeholders rather than the photos the tenant-scoped Media seed uses, so it is
    // never ambiguous on a seeded page which library an image came from. Between them they cover
    // every place a shared image can be used today, plus one that nothing references.
    const sharedImages = await upsertGlobals(
      'sharedMedia',
      payload,
      incremental,
      (obj) => obj.alt,
      [
        {
          data: {
            alt: 'Shared library placeholder 1, used in a page layout',
            credit: 'National Avalanche Center',
            keywords: 'placeholder page layout',
          },
          file: shared1Buffer,
        },
        {
          data: {
            alt: 'Shared library placeholder 2, used inside a post',
            credit: 'National Avalanche Center',
            keywords: 'placeholder post rich text lexical',
          },
          file: shared2Buffer,
        },
        {
          data: {
            alt: 'Shared library placeholder 3, used on a home page',
            credit: 'National Avalanche Center',
            keywords: 'placeholder home page',
          },
          file: shared3Buffer,
        },
        {
          data: {
            alt: 'Shared library placeholder 4, not used anywhere',
            credit: 'National Avalanche Center',
            keywords: 'placeholder unused empty state',
          },
          file: shared4Buffer,
        },
      ],
    )

    // Tags
    const tags = await upsert(
      'tags',
      payload,
      incremental,
      tenantsById,
      (obj) => obj.title,
      Object.values(tenants)
        .map((tenant): RequiredDataFromCollectionSlug<'tags'>[] => [
          {
            title: 'Education',
            slug: 'education',
            tenant: tenant.id,
          },
          {
            title: 'Gear',
            slug: 'gear',
            tenant: tenant.id,
          },
          {
            title: 'Volunteers',
            slug: 'volunteers',
            tenant: tenant.id,
          },
        ])
        .flat(),
    )

    const posts = await upsert(
      'posts',
      payload,
      incremental,
      tenantsById,
      (obj) => obj.slug,
      Object.values(tenants)
        .map((tenant): RequiredDataFromCollectionSlug<'posts'>[] => {
          const authors = Object.values(bios[tenant.slug])
          return [
            post1(tenant, images[tenant.slug]['image1'], images[tenant.slug]['image2'], [
              authors[0],
              authors[1],
            ]),
            post2(
              tenant,
              images[tenant.slug]['image2'],
              images[tenant.slug]['image3'],
              sharedImages['Shared library placeholder 2, used inside a post'],
              authors[2],
            ),
            post3(tenant, images[tenant.slug]['image3'], images[tenant.slug]['image1'], authors[3]),
          ]
        })
        .flat(),
    )

    payload.logger.info(`— Updating post relationships...`)
    for (const tenant in posts) {
      const postsArray = Object.values(posts[tenant])
      for (let index = 0; index < postsArray.length; index++) {
        const post = postsArray[index]
        payload.logger.info(
          `Updating posts['${tenantsById[typeof post.tenant === 'number' ? post.tenant : post.tenant.id].slug}']['${post.slug}']...`,
        )
        const randomTagId = Object.values(tags[tenant]).map((tag) => tag.id)[index]

        await payload.update({
          id: post.id,
          collection: 'posts',
          data: {
            relatedPosts: Object.values(posts[tenant])
              .filter((p) => p.id !== post.id)
              .map((p) => p.id),
            tags: [randomTagId],
          },
          context: {
            disableRevalidate: true,
          },
        })
      }
    }

    // Providers
    payload.logger.info(`— Seeding providers...`)
    await seedProviders(payload, incremental)

    // Get providers for relationship assignments
    const allProviders = await payload.find({
      collection: 'providers',
      limit: 100,
    })
    const findSeededProvider = (name: keyof SeedProviders) => {
      const provider = allProviders.docs.find((p) => p.name === name)
      invariant(provider, `Seeded provider "${name}" not found`)
      return provider
    }
    const providers: SeedProviders = {
      'Alpine Skills International': findSeededProvider('Alpine Skills International'),
      'Mountain Education Center': findSeededProvider('Mountain Education Center'),
      'Backcountry Alliance': findSeededProvider('Backcountry Alliance'),
      'Pro Avalanche Training': findSeededProvider('Pro Avalanche Training'),
    }

    // Courses
    payload.logger.info(`— Seeding courses...`)
    await seedCourses(payload, incremental, providers)

    // Assign provider relationships to users
    payload.logger.info(`— Assigning provider relationships to users...`)
    await payload.update({
      collection: 'users',
      id: users['Sarah Johnson'].id,
      data: {
        providers: [providers['Alpine Skills International']?.id],
      },
      context: {
        disableRevalidate: true,
      },
    })

    await payload.update({
      collection: 'users',
      id: users['Mike Torres'].id,
      data: {
        providers: [providers['Mountain Education Center']?.id],
      },
      context: {
        disableRevalidate: true,
      },
    })

    await payload.update({
      collection: 'users',
      id: users['Emma Chen'].id,
      data: {
        providers: [
          providers['Backcountry Alliance']?.id,
          providers['Mountain Education Center']?.id,
        ],
      },
      context: {
        disableRevalidate: true,
      },
    })

    await payload.update({
      collection: 'users',
      id: users['Alex Rivera'].id,
      data: {
        providers: [
          providers['Pro Avalanche Training']?.id,
          providers['Alpine Skills International']?.id,
        ],
      },
      context: {
        disableRevalidate: true,
      },
    })

    // Events
    const events = await upsert(
      'events',
      payload,
      incremental,
      tenantsById,
      (obj) => obj.slug ?? '',
      Object.values(tenants)
        .map((tenant): RequiredDataFromCollectionSlug<'events'>[] => {
          return getEventsData(
            tenant,
            images[tenant.slug]['image1'],
            images[tenant.slug]['imageMountain'],
          )
        })
        .flat(),
    )
    // Event groups
    await upsert(
      'eventGroups',
      payload,
      incremental,
      tenantsById,
      (obj) => obj.slug,
      Object.values(tenants)
        .map((tenant): RequiredDataFromCollectionSlug<'eventGroups'>[] => [
          {
            title: 'Meet Your Forecaster',
            description: 'Meet your local avalanche forecasters & learn more about your avy center',
            slug: 'meet-your-forecaster',
            tenant: tenant.id,
          },
        ])
        .flat(),
    )

    payload.logger.info(`— Seeding contact forms...`)

    const contactForms: Record<string, Form> = {}
    for (const tenant of Object.values(tenants)) {
      payload.logger.info(`Creating contact form for tenant ${tenant.name}...`)
      const contactForm = await payload.create({
        collection: 'forms',
        depth: 0,
        data: { ...contactFormData, tenant: tenant.id },
        context: {
          disableRevalidate: true,
        },
      })

      if (!contactForm) {
        throw new Error(`Creating contact form for tenant ${tenant.name} returned null...`)
      }
      contactForms[tenant.name] = contactForm
    }

    const homePages = await upsert(
      'homePages',
      payload,
      incremental,
      tenantsById,
      () => 'homepage',
      Object.values(tenants).map(
        (tenant): RequiredDataFromCollectionSlug<'homePages'> =>
          homePage(
            tenant,
            images[tenant.slug]['imageMountain'],
            sharedImages['Shared library placeholder 3, used on a home page'],
          ),
      ),
    )

    const resolvedBuiltInResults = await Promise.all(
      Object.values(tenants).map(async (tenant) => ({
        slug: tenant.slug,
        ...(await resolveSeedBuiltInPages(tenant, payload.logger)),
      })),
    )
    const resolvedZonesByTenant: Record<string, SeedForecastZone[]> = {}
    for (const result of resolvedBuiltInResults) {
      resolvedZonesByTenant[result.slug] = result.zones
    }

    const builtInPages = await upsert(
      'builtInPages',
      payload,
      incremental,
      tenantsById,
      (obj) => obj.url,
      resolvedBuiltInResults.flatMap((result) => result.pages),
    )

    payload.logger.info(`— Seeding sponsors...`)
    const seededSponsors = await upsert(
      'sponsors',
      payload,
      incremental,
      tenantsById,
      () => 'sponsors',
      Object.values(tenants).map(
        (tenant): RequiredDataFromCollectionSlug<'sponsors'> =>
          sponsors(tenant, images[tenant.slug]['acmeCorp']),
      ),
    )

    if (tenants['dvac']) {
      payload.logger.info(`— Seeding announcements...`)
      await upsert(
        'announcements',
        payload,
        incremental,
        tenantsById,
        (obj) => obj.title,
        getAnnouncementsData(tenants['dvac']),
      )
    }

    payload.logger.info(`— Seeding galleries...`)
    const galleries = await upsert(
      'galleries',
      payload,
      incremental,
      tenantsById,
      (obj) => obj.title,
      Object.values(tenants)
        .map((tenant): RequiredDataFromCollectionSlug<'galleries'>[] =>
          getGalleriesData(
            tenant,
            images[tenant.slug]['image1'],
            images[tenant.slug]['image2'],
            images[tenant.slug]['imageMountain'],
          ),
        )
        .flat(),
    )

    // Created ahead of the other pages so the Weather Stations page can link to them.
    const nwacStationPages = await seedNwacStationPages(
      payload,
      Object.values(tenants).find((tenant) => tenant.slug === 'nwac'),
    )
    const accumulatedPrecipPages = await upsert(
      'pages',
      payload,
      incremental,
      tenantsById,
      (obj) => obj.slug,
      Object.values(tenants)
        .filter((tenant) => tenant.slug === 'nwac')
        .map((tenant) =>
          accumulatedPrecipPage(tenant, images[tenant.slug]['image2'], nwacStationPages),
        ),
    )

    const pages = await upsert(
      'pages',
      payload,
      incremental,
      tenantsById,
      (obj) => obj.slug,
      Object.values(tenants)
        .map((tenant): RequiredDataFromCollectionSlug<'pages'>[] => [
          contactPageData(tenant, contactForms[tenant.name]),
          allBlocksPage({
            tenant,
            image1: images[tenant.slug]['imageMountain'],
            sharedImage: sharedImages['Shared library placeholder 1, used in a page layout'],
            posts: Object.values(posts[tenant.slug]),
            events: Object.values(events[tenant.slug]),
            contactForm: contactForms[tenant.name],
            teams: teams[tenant.slug] || [],
            sponsor: seededSponsors[tenant.slug]['sponsors'],
            galleryId: galleries[tenant.slug]['Season Highlights'].id,
          }),
          lexicalBlocksPage({
            tenant,
            image1: images[tenant.slug]['imageMountain'],
            posts: Object.values(posts[tenant.slug]),
            events: Object.values(events[tenant.slug]),
            sponsor: seededSponsors[tenant.slug]['sponsors'],
          }),
          whoWeArePage(tenant, teams, images[tenant.slug]['image2']),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Donate & Membership',
            'Support avalanche safety by becoming a member or donating to the avalanche center.',
            'donate-membership',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Workplace Giving',
            'Have you thought about donating to the center through work? Your employer may be able to help you support avalanche safety.',
            'workplace-giving',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Other Ways to Give',
            'Learn about alternative methods to support the avalanche center and its mission.',
            'other-ways-to-give',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Corporate Sponsorship',
            "The avalanche center's work is supported by the generosity of our industry partners.",
            'corporate-sponsorship',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Volunteer',
            'Interested in volunteering your time for the center? We are always looking for help at events and with various projects.',
            'volunteer',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'About Us',
            'The avalanche center exists to increase avalanche awareness, reduce avalanche impacts, and equip the community with mountain weather and avalanche forecasts, education, and data.',
            'about-us',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Agency Partners',
            'The avalanche center collaborates with various agencies to enhance avalanche safety and awareness.',
            'agency-partners',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Annual Report/Minutes',
            "Access the avalanche center's annual reports and meeting minutes.",
            'annual-report-minutes',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Employment',
            'Explore career opportunities with the avalanche center.',
            'employment',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Learn',
            'Discover resources and opportunities to learn about avalanche safety and awareness.',
            'learn',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Field Classes',
            'Participate in field-based avalanche education classes offered by the center.',
            'field-classes',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Avalanche Awareness Classes',
            'The avalanche center offers free avalanche classes to the public throughout our forecast area.',
            'avalanche-awareness-classes',
          ),
          coursesByExternalProvidersPage(tenant, images[tenant.slug]['image2']),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Workshops',
            'Join specialized avalanche safety workshops for skill development and knowledge enhancement.',
            'workshops',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Request a Class',
            'Request an avalanche awareness or safety class for your group or organization.',
            'request-a-class',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Scholarships',
            'Learn about scholarships available for avalanche education and training.',
            'scholarships',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Mentorship',
            'Connect with experienced backcountry travelers through our mentorship program.',
            'mentorship',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Beacon Parks',
            'Locate and use avalanche beacon practice parks in your area.',
            'beacon-parks',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Local Accident Reports',
            'Access reports of avalanche accidents in your local area.',
            'local-accident-reports',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Avalanche Accident Statistics',
            'Review statistical data on avalanche accidents and incidents.',
            'avalanche-accident-statistics',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'US Avalanche Accidents',
            'Information about avalanche accidents across the United States.',
            'us-avalanche-accidents',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Grief and Loss Resources',
            'Support resources for those affected by avalanche tragedies.',
            'grief-and-loss-resources',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Avalanche Accident Map',
            'Interactive map showing locations of avalanche accidents and incidents.',
            'avalanche-accident-map',
          ),
          page(
            tenant,
            images[tenant.slug]['image2'],
            'Weather Tools',
            'A list of weather links.',
            'weather-tools',
          ),
          // Only NWAC has station pages; this one fronts them at /weather/stations.
          ...(tenant.slug === 'nwac'
            ? [
                weatherStationsPage(
                  tenant,
                  images[tenant.slug]['image2'],
                  nwacStationPages,
                  builtInPages[tenant.slug]['/weather/stations/map'],
                  accumulatedPrecipPages[tenant.slug]['accumulated-precipitation'],
                ),
              ]
            : []),
        ])
        .flat(),
    )

    payload.logger.info(`— Updating home page quick links...`)
    for (const tenant of Object.values(tenants)) {
      const aboutUsPage = Object.values(pages[tenant.slug]).find((page) => page.slug === 'about-us')
      const donatePage = Object.values(pages[tenant.slug]).find(
        (page) => page.slug === 'donate-membership',
      )

      if (aboutUsPage && donatePage) {
        await payload.update({
          id: homePages[tenant.slug]['homepage'].id,
          collection: 'homePages',
          data: {
            quickLinks: [
              {
                type: 'internal',
                label: 'Learn More',
                reference: {
                  relationTo: 'pages',
                  value: aboutUsPage.id,
                },
              },
              {
                type: 'internal',
                label: 'Donate',
                reference: {
                  relationTo: 'pages',
                  value: donatePage.id,
                },
              },
            ],
          },
          context: {
            disableRevalidate: true,
          },
        })
      }
    }

    // Navigations
    await upsert(
      'navigations',
      payload,
      incremental,
      tenantsById,
      (_obj) => 'nav',
      Object.values(tenants).map(
        (tenant): RequiredDataFromCollectionSlug<'navigations'> =>
          navigationSeed(payload, pages, builtInPages, tenant, resolvedZonesByTenant),
      ),
    )

    payload.logger.info(`— Seeding redirects...`)
    for (const tenant of Object.values(tenants)) {
      const aboutPage = Object.values(pages[tenant.slug]).find((page) => page.slug === 'about-us')
      const donatePage = Object.values(pages[tenant.slug]).find(
        (page) => page.slug === 'donate-membership',
      )
      const firstPost = Object.values(posts[tenant.slug])[0]

      if (aboutPage) {
        await payload.create({
          collection: 'redirects',
          data: {
            tenant: tenant.id,
            from: '/redirect-to-about',
            to: {
              type: 'internal',
              reference: {
                relationTo: 'pages',
                value: aboutPage.id,
              },
            },
          },
          context: {
            disableRevalidate: true,
          },
        })
      }

      if (firstPost) {
        await payload.create({
          collection: 'redirects',
          data: {
            tenant: tenant.id,
            from: '/redirect-to-post',
            to: {
              type: 'internal',
              reference: {
                relationTo: 'posts',
                value: firstPost.id,
              },
            },
          },
          context: {
            disableRevalidate: true,
          },
        })
      }

      if (donatePage) {
        await payload.create({
          collection: 'redirects',
          data: {
            tenant: tenant.id,
            from: '/redirect/redirect-to-donate',
            to: {
              type: 'internal',
              reference: {
                relationTo: 'pages',
                value: donatePage.id,
              },
            },
          },
          context: {
            disableRevalidate: true,
          },
        })
      }

      await payload.create({
        collection: 'redirects',
        data: {
          tenant: tenant.id,
          from: '/redirect-to-external',
          to: {
            type: 'external',
            url: 'https://avalanche.org',
          },
        },
        context: {
          disableRevalidate: true,
        },
      })
    }

    payload.logger.info('Seeded database successfully!')
  } catch (err) {
    payload.logger.error(
      `Error occurred during seed: ${err instanceof Error ? err.message : 'Unknown error'}`,
    )
    payload.logger.error(err)
    throw err
  }
}
