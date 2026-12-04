'use client'

import { ButtonLink } from '@/components/ButtonLink'
import type { Event } from '@/payload-types'
import { useEventTiming } from '@/utilities/useEventTiming'
import { ExternalLink } from 'lucide-react'

type Props = Pick<Event, 'startDate' | 'registrationDeadline'> & {
  registrationUrl: string
}

export function EventRegistration({ registrationUrl, ...dates }: Props) {
  const { isPastEvent, isRegistrationClosed } = useEventTiming(dates)

  if (isPastEvent || isRegistrationClosed) {
    return (
      <p className="text-destructive font-medium">
        {isPastEvent ? 'This event has passed' : 'Registration is closed'}
      </p>
    )
  }

  return (
    <ButtonLink href={registrationUrl} size="lg" className="w-full md:w-auto" newTab>
      Register for Event
      <ExternalLink className="w-4 h-4 flex-shrink-0 ml-2 -mt-1.5 lg:-mt-0.5 text-muted" />
    </ButtonLink>
  )
}
