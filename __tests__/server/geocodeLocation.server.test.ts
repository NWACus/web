import {
  coordinatesFromResult,
  planGeocode,
  withPinAddress,
} from '@/fields/location/hooks/geocodeLocation'
import { pinAddressOf } from '@/fields/location/pinAddress'
import { buildGeocodeQuery, geocodeAddress } from '@/services/geocodio'

const address = { address: '123 Alpine Way', city: 'North Bend', state: 'WA', zip: '98045' }
const geocodedPoint = { latitude: 47.49, longitude: -121.78, geocodeStatus: 'geocoded' as const }

describe('buildGeocodeQuery', () => {
  it('joins the parts into one line', () => {
    expect(buildGeocodeQuery(address)).toBe('123 Alpine Way, North Bend, WA 98045')
  })

  it('accepts a city and state, or a ZIP, without a street', () => {
    expect(buildGeocodeQuery({ city: 'Leavenworth', state: 'WA' })).toBe('Leavenworth, WA')
    expect(buildGeocodeQuery({ zip: '98826' })).toBe('98826')
  })

  it('refuses a street with no city/state or ZIP to anchor it', () => {
    expect(buildGeocodeQuery({ address: '123 Alpine Way', city: 'North Bend' })).toBeNull()
    expect(buildGeocodeQuery({})).toBeNull()
  })
})

describe('geocodeAddress', () => {
  const respond = (status: number, body: unknown) =>
    jest.spyOn(global, 'fetch').mockResolvedValue(new Response(JSON.stringify(body), { status }))

  afterEach(() => jest.restoreAllMocks())

  it('is unavailable without an API key', async () => {
    expect(await geocodeAddress(address, { apiKey: '' })).toMatchObject({ status: 'unavailable' })
  })

  it('reads the first result and grades it by match type', async () => {
    respond(200, {
      results: [{ location: { lat: 47.5, lng: -121.8 }, accuracy: 1, accuracy_type: 'rooftop' }],
    })
    expect(await geocodeAddress(address, { apiKey: 'k' })).toEqual({
      status: 'found',
      latitude: 47.5,
      longitude: -121.8,
      accuracyType: 'rooftop',
      precision: 'exact',
    })
  })

  it('calls a city centroid approximate even at accuracy 1', async () => {
    respond(200, {
      results: [{ location: { lat: 47.6, lng: -120.7 }, accuracy: 1, accuracy_type: 'place' }],
    })
    expect(
      await geocodeAddress({ city: 'Leavenworth', state: 'WA' }, { apiKey: 'k' }),
    ).toMatchObject({ status: 'found', precision: 'approximate' })
  })

  it('treats 422 and empty results as no match, and 5xx as unavailable', async () => {
    respond(422, { error: 'Could not parse address' })
    expect(await geocodeAddress(address, { apiKey: 'k' })).toEqual({ status: 'no-match' })
    respond(200, { results: [] })
    expect(await geocodeAddress(address, { apiKey: 'k' })).toEqual({ status: 'no-match' })
    respond(503, {})
    expect(await geocodeAddress(address, { apiKey: 'k' })).toMatchObject({ status: 'unavailable' })
  })
})

describe('planGeocode', () => {
  const saved = { ...address, coordinates: geocodedPoint }

  it('geocodes a new event with an address', () => {
    expect(planGeocode(address, null)).toBe('geocode')
  })

  it('leaves virtual events without a pin alone', () => {
    expect(planGeocode({ ...address, isVirtual: true }, null)).toBe('keep')
  })

  it('clears the pin when an event goes virtual, and geocodes it afresh when it comes back', () => {
    const virtual = { ...saved, isVirtual: true }
    expect(planGeocode(virtual, saved)).toBe('clear')
    const cleared = { ...address, isVirtual: true, coordinates: {} }
    expect(planGeocode({ ...cleared, isVirtual: false }, cleared)).toBe('geocode')
  })

  it('keeps the point when nothing relevant changed', () => {
    expect(planGeocode(saved, saved)).toBe('keep')
  })

  it('never moves an existing pin when the address changes', () => {
    expect(planGeocode({ ...saved, zip: '98065' }, saved)).toBe('keep')
    const manual = { ...saved, coordinates: { ...geocodedPoint, geocodeStatus: 'manual' as const } }
    expect(planGeocode({ ...manual, zip: '98065' }, manual)).toBe('keep')
  })

  it('fills the pin in again when the editor clears both coordinates', () => {
    const cleared = { ...saved, coordinates: { latitude: null, longitude: null } }
    expect(planGeocode(cleared, saved)).toBe('geocode')
  })

  it('fills in a pin left without coordinates under a stale status', () => {
    const stale = { ...address, coordinates: { geocodeStatus: 'manual' as const } }
    expect(planGeocode(stale, stale)).toBe('geocode')
  })

  it('marks typed coordinates as manual', () => {
    const typed = { ...saved, coordinates: { ...geocodedPoint, latitude: 47.6 } }
    expect(planGeocode(typed, saved)).toBe('mark-manual')
  })

  it('trusts the status the picker sent with a new point', () => {
    const picked = {
      ...saved,
      coordinates: { latitude: 47.6, longitude: -121.7, geocodeStatus: 'manual' as const },
    }
    expect(planGeocode(picked, saved)).toBe('keep')
  })

  it('keeps a "Find from address" result for a new address, not marking it manual', () => {
    const found = {
      ...saved,
      zip: '98065',
      coordinates: { ...geocodedPoint, latitude: 47.53, longitude: -121.82 },
    }
    expect(planGeocode(found, saved)).toBe('keep')
  })

  it('marks API-sent coordinates as manual, even when only one of them is sent', () => {
    const failed = { ...address, coordinates: { geocodeStatus: 'failed' as const } }
    expect(planGeocode({ coordinates: { latitude: 47.6, longitude: -121.7 } }, failed)).toBe(
      'mark-manual',
    )
    expect(planGeocode({ coordinates: { latitude: 47.6 } }, saved)).toBe('mark-manual')
  })

  it('reads a partial update against the saved location', () => {
    expect(planGeocode({ placeName: 'Community Hall' }, saved)).toBe('keep')
    const virtual = { ...address, isVirtual: true }
    expect(planGeocode({ extraInfo: 'Zoom link to follow' }, virtual)).toBe('keep')
  })

  it('backfills an old event that has never been geocoded, but not one that failed', () => {
    expect(planGeocode(address, address)).toBe('geocode')
    const failed = { ...address, coordinates: { geocodeStatus: 'failed' as const } }
    expect(planGeocode(failed, failed)).toBe('keep')
  })

  it('retries a failed address once it changes', () => {
    const failed = { ...address, coordinates: { geocodeStatus: 'failed' as const } }
    expect(planGeocode({ ...failed, zip: '98065' }, failed)).toBe('geocode')
  })
})

describe('coordinatesFromResult', () => {
  it('stores a found point with its precision', () => {
    expect(
      coordinatesFromResult({
        status: 'found',
        latitude: 1,
        longitude: 2,
        accuracyType: 'place',
        precision: 'approximate',
      }),
    ).toEqual({ latitude: 1, longitude: 2, geocodeStatus: 'approximate' })
  })

  it('records a failed match with no point', () => {
    expect(coordinatesFromResult({ status: 'no-match' })).toEqual({
      latitude: null,
      longitude: null,
      geocodeStatus: 'failed',
    })
  })

  it('leaves no status when the geocoder is unavailable, so the next save tries again', () => {
    expect(coordinatesFromResult({ status: 'unavailable', reason: 'x' })).toEqual({
      latitude: null,
      longitude: null,
      geocodeStatus: null,
    })
  })
})

describe('pinAddressOf', () => {
  it('joins the non-blank parts, ignoring spacing', () => {
    expect(pinAddressOf({ ...address, address: '  123  Alpine Way ' })).toBe(
      '123 Alpine Way, North Bend, WA, 98045',
    )
    expect(pinAddressOf({ city: 'Leavenworth', state: 'WA', zip: '' })).toBe('Leavenworth, WA')
    expect(pinAddressOf({})).toBeNull()
  })
})

describe('withPinAddress', () => {
  const placedFor = pinAddressOf(address)
  const saved = { ...address, coordinates: { ...geocodedPoint, pinAddress: placedFor } }
  const moved = { latitude: 47.53, longitude: -121.82, geocodeStatus: 'manual' as const }

  it('records the address a new pin was placed for', () => {
    expect(withPinAddress(geocodedPoint, address, null).pinAddress).toBe(placedFor)
  })

  it('keeps the old address when the address changes but the pin stays', () => {
    const changed = { ...saved, zip: '98065' }
    expect(withPinAddress(geocodedPoint, changed, saved).pinAddress).toBe(placedFor)
  })

  it('counts an untracked pin as placed for the address it was saved with', () => {
    const untracked = { ...address, coordinates: geocodedPoint }
    const changed = { ...untracked, zip: '98065' }
    expect(withPinAddress(geocodedPoint, changed, untracked).pinAddress).toBe(placedFor)
  })

  it('takes the current address for typed or geocoded coordinates', () => {
    const changed = { ...saved, zip: '98065', coordinates: { ...saved.coordinates, ...moved } }
    expect(withPinAddress(moved, changed, saved).pinAddress).toBe(pinAddressOf(changed))
  })

  it('trusts the address the picker recorded with a new pin', () => {
    const picked = { ...saved, zip: '98065', coordinates: { ...moved, pinAddress: 'Somewhere' } }
    expect(withPinAddress(moved, picked, saved).pinAddress).toBe('Somewhere')
  })

  it('keeps "Keep pin here", which records the new address without moving the pin', () => {
    const kept = { ...saved, zip: '98065', coordinates: { ...saved.coordinates } }
    kept.coordinates.pinAddress = pinAddressOf(kept)
    expect(withPinAddress(geocodedPoint, kept, saved).pinAddress).toBe(pinAddressOf(kept))
  })

  it('drops the address when there is no pin', () => {
    expect(withPinAddress({ latitude: null, longitude: null }, saved, saved).pinAddress).toBeNull()
  })
})
