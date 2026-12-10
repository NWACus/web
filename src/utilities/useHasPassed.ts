'use client'

import { useNow } from '@/providers/RenderedAtProvider'

/** Whether `date` is before `useNow`'s clock. False when there is no date or no clock yet. */
export function useHasPassed(date: string | null | undefined): boolean {
  const now = useNow()
  return !!date && now !== undefined && new Date(date).getTime() < now
}
