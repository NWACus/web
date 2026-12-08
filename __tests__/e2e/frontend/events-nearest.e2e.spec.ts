import { expect, test, type Page } from '@playwright/test'
import { tenantBaseUrl } from '../helpers/tenant-url'

const TENANT_BASE_URL = tenantBaseUrl('nwac')

const SEATTLE = { latitude: 47.6062, longitude: -122.3321 }
const LEAVENWORTH = { latitude: 47.5951, longitude: -120.6624 }

type Point = { latitude: number; longitude: number }

/** The listed events' slugs, in order, from their title links. */
async function listedSlugs(page: Page): Promise<string[]> {
  const hrefs = await page
    .locator('main article a[href^="/events/"]')
    .evaluateAll((links) => links.map((link) => link.getAttribute('href') ?? ''))
  return [...new Set(hrefs.map((href) => href.replace('/events/', '')))]
}

/** Each placed event's point, by slug, from the same API the page reads. */
async function pointsBySlug(page: Page, types?: string): Promise<Map<string, Point>> {
  const query = new URLSearchParams({ limit: '200', ...(types ? { types } : {}) })
  const response = await page.request.get(`${TENANT_BASE_URL}/api/nwac/events?${query}`)
  const { events } = await response.json()
  const points = new Map<string, Point>()
  for (const event of events) {
    const { latitude, longitude } = event.location?.coordinates ?? {}
    if (!event.location?.isVirtual && typeof latitude === 'number' && typeof longitude === 'number')
      points.set(event.slug, { latitude, longitude })
  }
  return points
}

/** Haversine; only the order matters here. */
function distance(a: Point, b: Point): number {
  const rad = (deg: number) => (deg * Math.PI) / 180
  const dLat = rad(b.latitude - a.latitude)
  const dLng = rad(b.longitude - a.longitude)
  const h =
    Math.sin(dLat / 2) ** 2 +
    Math.cos(rad(a.latitude)) * Math.cos(rad(b.latitude)) * Math.sin(dLng / 2) ** 2
  return 2 * Math.asin(Math.sqrt(h))
}

/** The listed placed events' distances from `origin`, in list order. */
async function listedDistances(page: Page, origin: Point, types?: string): Promise<number[]> {
  const points = await pointsBySlug(page, types)
  return (await listedSlugs(page)).flatMap((slug) => {
    const point = points.get(slug)
    return point ? [distance(origin, point)] : []
  })
}

/** At least two distances, nearest first. */
const isAscending = (distances: number[]) =>
  distances.length > 1 &&
  distances.every((value, index) => index === 0 || (distances[index - 1] ?? -Infinity) <= value)

/** The menu has closed and its trigger reads "Soonest first". */
async function expectSoonestFirstTrigger(page: Page) {
  // The closing menu's own "Soonest first" option stays in the DOM until it has animated out.
  await expect(page.getByRole('heading', { name: 'Sort events' })).toBeHidden()
  await expect(page.getByRole('main').getByRole('button', { name: 'Soonest first' })).toBeVisible()
}

test.describe('Events sorted by distance', () => {
  test.describe.configure({ timeout: 60000 })

  test('"Use my location" sorts nearest first without putting the location in the URL', async ({
    page,
    context,
  }) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation(SEATTLE)
    await page.goto(`${TENANT_BASE_URL}/events`)

    await page.getByRole('button', { name: 'Soonest first' }).click()
    await page.getByRole('button', { name: 'Use my location' }).click()

    await expect(page.getByRole('button', { name: 'Nearest to you' })).toBeVisible()
    await expect(page).toHaveURL(/[?&]near=me(&|$)/)
    expect(page.url()).not.toContain('47.6')

    await page.getByRole('button', { name: 'Nearest to you' }).click()
    await expect(page.getByRole('button', { name: 'Using your location' })).toHaveAttribute(
      'aria-pressed',
      'true',
    )
    await page.keyboard.press('Escape')

    // The list refetches sorted from that point once the location is read.
    await expect.poll(async () => isAscending(await listedDistances(page, SEATTLE))).toBe(true)
  })

  test('a "near=me" link reads an allowed location without asking', async ({ page, context }) => {
    await context.grantPermissions(['geolocation'])
    await context.setGeolocation(SEATTLE)
    await page.goto(`${TENANT_BASE_URL}/events?near=me`)

    await expect(page.getByRole('button', { name: 'Nearest to you' })).toBeVisible()
    await expect(page.getByRole('heading', { name: 'Sort events' })).toBeHidden()
    await expect.poll(async () => isAscending(await listedDistances(page, SEATTLE))).toBe(true)
  })

  test('a "near=me" link without permission asks, and falls back when refused', async ({
    page,
  }) => {
    // No permission granted: the browser refuses, and the open menu says why.
    await page.goto(`${TENANT_BASE_URL}/events?near=me`)

    await expect(page.getByRole('heading', { name: 'Sort events' })).toBeVisible()
    await expect(page.getByText('Location access is blocked')).toBeVisible()

    // Dismissed without an answer, the link falls back to soonest first.
    await page.keyboard.press('Escape')
    await expect(page).not.toHaveURL(/near=/)
    await expectSoonestFirstTrigger(page)
  })

  test('a typed place in the URL sorts on the server, with online events last', async ({
    page,
  }) => {
    // Only the "event" type, whose seed includes an online event that's always upcoming (the
    // "Hydration Test Event"), so there's an online event to find at the end of the list.
    await page.goto(
      `${TENANT_BASE_URL}/events?types=event&near=47.5951,-120.6624&nearLabel=Leavenworth`,
    )

    await expect(page.getByRole('button', { name: 'Nearest to Leavenworth' })).toBeVisible()
    expect(isAscending(await listedDistances(page, LEAVENWORTH, 'event'))).toBe(true)

    await page.getByRole('button', { name: 'Nearest to Leavenworth' }).click()
    await expect(page.getByRole('button', { name: 'Use my location' })).toHaveAttribute(
      'aria-pressed',
      'false',
    )
    // The place box only renders with a Mapbox token, which CI's e2e build doesn't have.
    const placeBox = page.getByRole('combobox', { name: 'Town, trailhead or ZIP' })
    if ((await placeBox.count()) > 0) await expect(placeBox).toHaveValue('Leavenworth')
    await page.keyboard.press('Escape')

    // Online events sort after every placed one, so scroll until more loads bring them in. Not
    // `mouse.wheel`, whose scroll can land after the menu below reopens and carry it off-screen.
    const onlineHeading = page.getByRole('heading', { name: 'Online & no location' })
    await expect(async () => {
      await page.evaluate(() => window.scrollTo(0, document.body.scrollHeight))
      await expect(onlineHeading).toBeVisible({ timeout: 1_000 })
    }).toPass()
    const afterHeading = page.locator('h3:has-text("Online & no location") ~ div')
    await expect(afterHeading.filter({ hasText: 'Hydration Test Event' })).toHaveCount(1)

    await page.getByRole('button', { name: 'Nearest to Leavenworth' }).click()
    await page.getByRole('button', { name: 'Soonest first' }).click()
    await expect(page).not.toHaveURL(/near=/)
    await expectSoonestFirstTrigger(page)
  })
})
