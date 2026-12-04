'use client'

import { cn } from '@/utilities/ui'
import Link from 'next/link'

import type { Event } from '@/payload-types'

import { StartAndEndDateDisplay } from '@/components/StartAndEndDateDisplay'
import { eventTypesData } from '@/constants/eventTypes'
import { useEventTiming } from '@/utilities/useEventTiming'
import { Calendar, MapPin } from 'lucide-react'
import { ImageMedia } from './Media/ImageMedia'
import { Badge } from './ui/badge'

export const EventPreviewSmallRow = (props: { className?: string; doc?: Event }) => {
  const { className, doc } = props
  const { isPastEvent } = useEventTiming(doc ?? {})

  if (!doc) return null

  const {
    thumbnailImage,
    startDate,
    startDate_tz,
    endDate,
    slug,
    title,
    location,
    externalEventUrl,
    type,
  } = doc

  const eventUrl = externalEventUrl || `/events/${slug}`
  const isExternal = !!externalEventUrl

  const eventTypeDisplay = type ? eventTypesData.find((et) => et.value === type)?.label : null

  // Build location display text with fallbacks
  const getLocationText = () => {
    if (!location) return null
    if (location.isVirtual) return 'Virtual'
    if (location.placeName) return location.placeName
    if (location.city && location.state) return `${location.city}, ${location.state}`
    if (location.city) return location.city
    if (location.state) return location.state
    return 'Location'
  }

  const locationText = getLocationText()

  return (
    <Link
      href={eventUrl}
      className={cn('group', className)}
      target={isExternal ? '_blank' : undefined}
      rel={isExternal ? 'noopener noreferrer' : undefined}
    >
      <article className={cn('flex gap-3', className)}>
        <div className="flex-shrink-0 overflow-hidden">
          {thumbnailImage && typeof thumbnailImage !== 'number' ? (
            <ImageMedia
              imgClassName="w-28 max-h-28 object-cover transition-all duration-200"
              resource={thumbnailImage}
              pictureClassName="w-28 max-h-28 overflow-hidden rounded aspect-square"
              sizes="112px"
            />
          ) : (
            <div className="w-28 h-20 bg-muted text-muted-foreground flex justify-center items-center rounded">
              <Calendar className="h-8 w-8" />
            </div>
          )}
        </div>
        <div className="flex flex-col gap-1 flex-1">
          {eventTypeDisplay && (
            <div className="text-xs text-muted-foreground">{eventTypeDisplay}</div>
          )}
          <h3 className="text-lg leading-tight group-hover:underline">{title}</h3>
          <div className="flex flex-col">
            {startDate && (
              <div className="flex items-start flex-wrap gap-0.5 text-sm text-muted-foreground">
                <Calendar className="h-3.5 w-3.5 mt-[3px] flex-shrink-0" />
                <StartAndEndDateDisplay
                  startDate={startDate}
                  startDate_tz={startDate_tz}
                  endDate={endDate}
                />
              </div>
            )}
            {locationText && (
              <div className="flex items-center gap-0.5 text-sm text-muted-foreground">
                <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
                <span>{locationText}</span>
              </div>
            )}
          </div>
          <div>
            {isPastEvent && (
              <Badge variant="outline" className="text-xs">
                Past Event
              </Badge>
            )}
          </div>
        </div>
      </article>
    </Link>
  )
}
