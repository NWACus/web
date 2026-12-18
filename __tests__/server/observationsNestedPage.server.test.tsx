const mockNestedMetadata = jest.fn()
jest.mock('../../src/app/(frontend)/[center]/[...segments]/page', () => ({
  __esModule: true,
  default: () => null,
  generateMetadata: (...args: unknown[]) => mockNestedMetadata(...args),
}))
jest.mock('../../src/app/(frontend)/[center]/observations/SingleObservationPage', () => ({
  __esModule: true,
  default: () => null,
}))
jest.mock('../../src/components/Breadcrumbs/Breadcrumbs', () => ({ Breadcrumbs: () => null }))
jest.mock('../../src/components/NACWidget/WidgetRouterHandler.client', () => ({
  WidgetRouterHandler: () => null,
}))
const mockPlatforms = jest.fn()
jest.mock('../../src/services/nac/nac', () => ({
  getAvalancheCenterPlatforms: (...args: unknown[]) => mockPlatforms(...args),
}))

import NestedPage from '@/app/(frontend)/[center]/[...segments]/page'
import Page, { generateMetadata } from '@/app/(frontend)/[center]/observations/[id]/page'

const OBSERVATION_ID = '0622587d-9aa4-4558-a8d0-c951f34c7774'
const paramsFor = (id: string) => Promise.resolve({ center: 'sac', id })
// @ts-expect-error Only the title matters here, not the full resolved metadata
const parent: Parameters<typeof generateMetadata>[1] = Promise.resolve({ title: 'SAC' })

beforeEach(() => {
  jest.clearAllMocks()
  mockPlatforms.mockResolvedValue({ obs: true })
})

describe('/observations/[id]', () => {
  it.each(['state-of-the-snowpack', `report-${OBSERVATION_ID}`, `${OBSERVATION_ID}-report`])(
    'serves the page %s nested under the Observations nav tab',
    async (slug) => {
      const element = await Page({ params: paramsFor(slug) })

      expect(element.type).toBe(NestedPage)
      expect(await element.props.params).toEqual({
        center: 'sac',
        segments: ['observations', slug],
      })
    },
  )

  it("uses the nested page's metadata", async () => {
    mockNestedMetadata.mockResolvedValue({ title: 'State of the Snowpack | SAC' })

    const metadata = await generateMetadata({ params: paramsFor('state-of-the-snowpack') }, parent)

    expect(metadata.title).toBe('State of the Snowpack | SAC')
    expect(await mockNestedMetadata.mock.calls[0][0].params).toEqual({
      center: 'sac',
      segments: ['observations', 'state-of-the-snowpack'],
    })
  })

  it.each([OBSERVATION_ID, OBSERVATION_ID.toUpperCase()])(
    'still serves the observation %s',
    async (id) => {
      const element = await Page({ params: paramsFor(id) })
      const metadata = await generateMetadata({ params: paramsFor(id) }, parent)

      expect(element.type).not.toBe(NestedPage)
      expect(metadata.title).toBe('Field Observation | SAC')
      expect(metadata.alternates?.canonical).toBe(`/observations/${id}`)
      expect(mockNestedMetadata).not.toHaveBeenCalled()
    },
  )
})
