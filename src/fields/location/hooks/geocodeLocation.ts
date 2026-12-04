import { geocodeAddress, type AddressParts, type GeocodeResult } from '@/services/geocodio'
import { isRecord } from '@/utilities/isRecord'
import type { FieldHook, PayloadRequest } from 'payload'
import type { GeocodeStatus } from '../coordinatesField'
import { pinAddressOf } from '../pinAddress'

type Pin = {
  latitude?: number | null
  longitude?: number | null
  geocodeStatus?: GeocodeStatus | null
}

type Coordinates = Pin & { pinAddress?: string | null }

/** A location group as saved, with every field present and strings trimmed. */
type Location = Required<{ [K in keyof AddressParts]: string }> & {
  isVirtual: boolean
  coordinates: Required<Coordinates>
}

export type GeocodePlan = 'keep' | 'mark-manual' | 'geocode' | 'clear'

const STATUSES: ReadonlySet<unknown> = new Set(['geocoded', 'approximate', 'manual', 'failed'])
const isStatus = (value: unknown): value is GeocodeStatus => STATUSES.has(value)
const asText = (value: unknown) => (typeof value === 'string' ? value.trim() : '')
const asNumber = (value: unknown) => (typeof value === 'number' ? value : null)

function readCoordinates(value: unknown): Required<Coordinates> {
  const group = isRecord(value) ? value : {}
  return {
    latitude: asNumber(group.latitude),
    longitude: asNumber(group.longitude),
    geocodeStatus: isStatus(group.geocodeStatus) ? group.geocodeStatus : null,
    pinAddress: asText(group.pinAddress) || null,
  }
}

function readLocation(value: unknown): Location {
  const group = isRecord(value) ? value : {}
  return {
    isVirtual: group.isVirtual === true,
    address: asText(group.address),
    city: asText(group.city),
    state: asText(group.state),
    zip: asText(group.zip),
    coordinates: readCoordinates(group.coordinates),
  }
}

const hasPoint = (c?: Pin | null) =>
  typeof c?.latitude === 'number' && typeof c?.longitude === 'number'

/** Neither a point nor a record of trying to place one. */
const isUnplaced = (c: Required<Coordinates>) => !hasPoint(c) && !c.geocodeStatus

const NO_PIN: Required<Pin> = { latitude: null, longitude: null, geocodeStatus: null }

/** A partial API update only sends the keys it changes; the rest keep their saved values. */
function withPrevious(value: unknown, previousValue: unknown) {
  if (!isRecord(previousValue) || !isRecord(value)) return value
  const merged = { ...previousValue, ...value }
  if (isRecord(previousValue.coordinates) && isRecord(value.coordinates)) {
    merged.coordinates = { ...previousValue.coordinates, ...value.coordinates }
  }
  return merged
}

const addressOf = ({ address, city, state, zip }: Location) => [address, city, state, zip].join('|')

/**
 * Decides what a save does to the point. Saving only fills in a missing pin: an existing one moves
 * only when the editor moves it, even after an address change. A virtual event has no pin.
 */
export function planGeocode(value: unknown, previousValue: unknown): GeocodePlan {
  const next = readLocation(withPrevious(value, previousValue))
  const previous = readLocation(previousValue)
  const now = next.coordinates
  if (next.isVirtual) return isUnplaced(now) ? 'keep' : 'clear'

  const before = previous.coordinates
  const addressChanged = addressOf(next) !== addressOf(previous)
  if (hasPoint(now)) {
    if (now.latitude === before.latitude && now.longitude === before.longitude) return 'keep'
    // The admin picker sets a status alongside the point; typed or API-sent coordinates don't.
    // After an address change, an unchanged status is the picker's "Find from address" result.
    const statusSet = now.geocodeStatus !== before.geocodeStatus
    return statusSet || addressChanged ? 'keep' : 'mark-manual'
  }

  // No pin: never placed, or cleared by the editor (whose old status lingers). A failed address
  // is only retried once it changes.
  if (now.geocodeStatus !== 'failed') return 'geocode'
  return addressChanged ? 'geocode' : 'keep'
}

/** The coordinates a geocode result leaves behind. Unavailable leaves no status, so the next save retries. */
export function coordinatesFromResult(result: GeocodeResult): Required<Pin> {
  if (result.status === 'unavailable') return NO_PIN
  if (result.status === 'found') {
    return {
      latitude: result.latitude,
      longitude: result.longitude,
      geocodeStatus: result.precision === 'exact' ? 'geocoded' : 'approximate',
    }
  }
  return { latitude: null, longitude: null, geocodeStatus: 'failed' }
}

/**
 * Records the address a pin was placed for. A pin saved before this was tracked counts as placed
 * for the address it was saved with.
 */
export function withPinAddress(pin: Pin, value: unknown, previousValue: unknown): Coordinates {
  if (!hasPoint(pin)) return { ...pin, pinAddress: null }
  const next = readLocation(withPrevious(value, previousValue))
  const previous = readLocation(previousValue)
  const before = previous.coordinates
  const sent = next.coordinates.pinAddress
  const moved = pin.latitude !== before.latitude || pin.longitude !== before.longitude
  // The picker records the address with each pin it places; typed coordinates are for this one.
  if (moved) return { ...pin, pinAddress: sent !== before.pinAddress ? sent : pinAddressOf(next) }
  return { ...pin, pinAddress: sent ?? pinAddressOf(previous) }
}

async function placePin(plan: GeocodePlan, next: Location, req: PayloadRequest): Promise<Pin> {
  if (plan === 'keep') return next.coordinates
  if (plan === 'clear') return NO_PIN
  if (plan === 'mark-manual') return { ...next.coordinates, geocodeStatus: 'manual' }

  const result = await geocodeAddress(next)
  if (result.status === 'unavailable') {
    req.payload.logger.warn(`Skipped geocoding an event location: ${result.reason}`)
  }
  return coordinatesFromResult(result)
}

export const geocodeLocation: FieldHook = async ({ value, previousValue, req }) => {
  if (!isRecord(value)) return value
  const next = readLocation(withPrevious(value, previousValue))
  const pin = await placePin(planGeocode(value, previousValue), next, req)
  return { ...value, coordinates: withPinAddress(pin, value, previousValue) }
}
