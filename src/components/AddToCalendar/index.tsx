'use client'

import { CalendarPlus, ChevronDown } from 'lucide-react'
import { useRef, useState } from 'react'

import {
  DropdownMenu,
  DropdownMenuContent,
  DropdownMenuItem,
  DropdownMenuTrigger,
} from '@/components/ui/dropdown-menu'
import type { CalendarEntry } from '@/utilities/calendar/calendarEntry'
import { googleCalendarUrl } from '@/utilities/calendar/googleCalendarUrl'
import { cn } from '@/utilities/ui'
import { useAnalytics } from '@/utilities/useAnalytics'
import { useHasPassed } from '@/utilities/useHasPassed'

type CalendarTarget = 'google' | 'ics'

type AddToCalendarProps = {
  /** Hidden from this time on, by the reader's clock, so a cached page drops it once the item starts */
  hideAfter: string | null | undefined
  entry: CalendarEntry
  /** Site-relative URL of the .ics route */
  icsHref: string
  kind: 'event' | 'course'
  placement: 'detail' | 'card' | 'row'
  /** Embeds must open everything in a new tab to escape the iframe */
  openInNewTab?: boolean
  className?: string
}

/** A link-styled menu trigger meant to sit beside an item's date. */
export const AddToCalendar = ({ hideAfter, ...menuProps }: AddToCalendarProps) => {
  const hasPassed = useHasPassed(hideAfter)
  if (!hideAfter || hasPassed) return null
  return <AddToCalendarMenu {...menuProps} />
}

const AddToCalendarMenu = ({
  entry,
  icsHref,
  kind,
  placement,
  openInNewTab = false,
  className,
}: Omit<AddToCalendarProps, 'hideAfter'>) => {
  const { capture } = useAnalytics()
  const track = (calendar: CalendarTarget) =>
    capture('add_to_calendar', { calendar, kind, placement })

  // Radix opens the menu on pointerdown, so a finger that starts a scroll on the trigger would open
  // it. Touch and pen open it on click instead.
  const [open, setOpen] = useState(false)
  const lastPointerType = useRef('')

  return (
    <DropdownMenu open={open} onOpenChange={setOpen}>
      <DropdownMenuTrigger
        onPointerDown={(event) => {
          lastPointerType.current = event.pointerType
          if (event.pointerType !== 'mouse') event.preventDefault()
        }}
        onClick={() => {
          if (lastPointerType.current !== 'mouse') setOpen((wasOpen) => !wasOpen)
          lastPointerType.current = ''
        }}
        className={cn(
          'inline-flex items-center gap-1 rounded-sm py-1 text-sm font-medium text-primary hover:underline underline-offset-4 focus-visible:outline-none focus-visible:ring-2 focus-visible:ring-ring',
          className,
        )}
        aria-label={`Add to calendar: ${entry.title}`}
      >
        <CalendarPlus className="h-3.5 w-3.5 flex-shrink-0" />
        Add to calendar
        <ChevronDown className="h-3.5 w-3.5 flex-shrink-0" />
      </DropdownMenuTrigger>
      <DropdownMenuContent align="start">
        <CalendarMenuItems
          entry={entry}
          icsHref={icsHref}
          openInNewTab={openInNewTab}
          onPick={track}
        />
      </DropdownMenuContent>
    </DropdownMenu>
  )
}

// Rendered only while the menu is open, so reading window.location never runs during SSR.
const CalendarMenuItems = ({
  entry,
  icsHref,
  openInNewTab,
  onPick,
}: {
  entry: CalendarEntry
  icsHref: string
  openInNewTab: boolean
  onPick: (calendar: CalendarTarget) => void
}) => (
  <>
    <DropdownMenuItem asChild>
      <a
        href={googleCalendarUrl(entry, window.location.origin)}
        target="_blank"
        rel="noopener noreferrer"
        onClick={() => onPick('google')}
      >
        Google Calendar
      </a>
    </DropdownMenuItem>
    <DropdownMenuItem asChild>
      <a
        href={icsHref}
        {...(openInNewTab ? { target: '_blank', rel: 'noopener' } : {})}
        onClick={() => onPick('ics')}
      >
        Apple, Outlook &amp; others
      </a>
    </DropdownMenuItem>
  </>
)
