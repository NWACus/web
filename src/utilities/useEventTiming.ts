'use client'

import { useNow } from '@/providers/RenderedAtProvider'

type EventDates = {
  startDate?: string | null
  registrationDeadline?: string | null
}

const hasPassed = (date: string | null | undefined, now: number | undefined) =>
  date && now !== undefined ? new Date(date).getTime() < now : false

/** Whether an event has started and its registration has closed at `now`, from `useNow`. */
export function eventTiming(
  { startDate, registrationDeadline }: EventDates,
  now: number | undefined,
) {
  return {
    isPastEvent: hasPassed(startDate, now),
    isRegistrationClosed: hasPassed(registrationDeadline, now),
  }
}

/** Whether an event has started and its registration has closed, by `useNow`'s clock. */
export function useEventTiming(dates: EventDates) {
  return eventTiming(dates, useNow())
}
