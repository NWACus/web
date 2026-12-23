import {
  DEFAULT_OBSERVATIONS_TO_CENTER,
  defaultObservationsPath,
} from '@/app/(frontend)/[center]/observations/defaultObservationsPath'

describe('defaultObservationsPath', () => {
  it('defaults observations pages to center-only filtering', () => {
    expect(DEFAULT_OBSERVATIONS_TO_CENTER).toBe(true)
  })

  it('encodes the uppercase NAC center id as a JSON query parameter', () => {
    expect(defaultObservationsPath('ewyaix')).toBe('/view/observations?center=%22EWYAIX%22')
    expect(defaultObservationsPath('nwac')).toBe('/view/observations?center=%22NWAC%22')
  })

  it('maps the template tenant slug (dvac) to NWAC via nacCenterId', () => {
    expect(defaultObservationsPath('dvac')).toBe('/view/observations?center=%22NWAC%22')
  })

  it('returns the unfiltered observations path when disabled', () => {
    expect(defaultObservationsPath('ewyaix', false)).toBe('/view/observations')
  })
})
