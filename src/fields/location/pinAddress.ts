import type { AddressParts } from '@/services/geocodio'

/** The address as `coordinates.pinAddress` stores it, to tell when a pin was placed for another one. */
export function pinAddressOf({ address, city, state, zip }: AddressParts): string | null {
  // Trim each part and collapse inner runs of whitespace, so spacing alone isn't a new address.
  const parts = [address, city, state, zip].map((part) => (part ?? '').trim().replace(/\s+/g, ' '))
  return parts.filter(Boolean).join(', ') || null
}
