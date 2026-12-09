import { coveredByList } from '@/components/observations/sideBySide'

function layout(sideBySide: boolean) {
  jest.spyOn(window, 'matchMedia').mockImplementation((query) =>
    Object.assign(new EventTarget(), {
      matches: sideBySide,
      media: query,
      onchange: null,
      addListener: jest.fn(),
      removeListener: jest.fn(),
    }),
  )
}

describe('coveredByList', () => {
  afterEach(() => jest.restoreAllMocks())

  it('is the part of the map under the phone layout’s resting list', () => {
    layout(false)
    // The list's top rests 60% of the way down, rounded as the layout rounds it.
    expect(coveredByList(600)).toBe(240)
    expect(coveredByList(655)).toBe(655 - 393)
  })

  it('is nothing side by side, where the list is beside the map', () => {
    layout(true)
    expect(coveredByList(600)).toBe(0)
  })
})
