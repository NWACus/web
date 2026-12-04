'use client'

import { cn } from '@/utilities/ui'
import Link from 'next/link'
import { useState } from 'react'

import type { Course } from '@/payload-types'

import { StartAndEndDateDisplay } from '@/components/StartAndEndDateDisplay'
import { courseTypesData } from '@/constants/courseTypes'
import { courseToCalendarEntry } from '@/utilities/calendar/calendarEntry'
import { formatDateTime } from '@/utilities/formatDateTime'
import { ChevronDown, ChevronUp, MapPin } from 'lucide-react'
import { AddToCalendar } from './AddToCalendar'
import { Highlight } from './Highlight'
import { Badge } from './ui/badge'

export const CoursePreviewSmallRow = (props: {
  className?: string
  titleClassName?: string
  doc?: Course
  /** A free-text search whose matching words are marked in the text the search reads. */
  highlight?: string | null
}) => {
  const { className, titleClassName, doc, highlight } = props
  const [isExpanded, setIsExpanded] = useState(false)

  if (!doc) return null

  const {
    startDate,
    startDate_tz,
    endDate,
    title,
    location,
    courseUrl,
    courseType,
    subtitle,
    description,
    registrationDeadline,
    registrationDeadline_tz,
    provider,
  } = doc

  // Check if course is past based on endDate (or startDate if no endDate)
  const isPastCourse = endDate
    ? new Date(endDate) < new Date()
    : startDate && new Date(startDate) < new Date()

  const courseTypeDisplay = courseType
    ? courseTypesData.find((ct) => ct.value === courseType)?.label
    : null

  // Build location display text with fallbacks, appending state when present
  const getLocationText = () => {
    if (!location) return null
    const place = location.placeName || location.city
    if (place) return location.state ? `${place}, ${location.state}` : place
    if (location.state) return location.state
    return 'Location'
  }

  const locationText = getLocationText()

  // Get provider name
  const providerName = provider && typeof provider !== 'number' ? provider.name : null

  // Determine if we should render as a link or expandable div
  const hasExternalUrl = !!courseUrl
  const isExpandable = !hasExternalUrl && (description || registrationDeadline)

  // When there's a course URL, the title link stretches over the whole row, so other
  // controls in the row can sit beside it instead of nesting inside a link.
  return (
    <article className={cn('group relative flex flex-col gap-1', className)}>
      <div className="flex items-start justify-between gap-2">
        <div className="flex flex-col gap-1 flex-1">
          {courseTypeDisplay && (
            <div className="text-xs text-muted-foreground">{courseTypeDisplay}</div>
          )}
          <h3
            className={cn(
              'text-lg leading-tight',
              hasExternalUrl && 'group-hover:underline',
              titleClassName,
            )}
          >
            {hasExternalUrl ? (
              <Link
                href={courseUrl}
                className="after:absolute after:inset-0"
                target="_blank"
                rel="noopener noreferrer"
              >
                <Highlight text={title} query={highlight} />
              </Link>
            ) : (
              <Highlight text={title} query={highlight} />
            )}
          </h3>
          {providerName && (
            <p className="text-sm text-muted-foreground">
              <span className="font-medium">Provided by:</span>{' '}
              <Highlight text={providerName} query={highlight} />
            </p>
          )}
          {subtitle && (
            <p className="text-sm text-muted-foreground">
              <Highlight text={subtitle} query={highlight} />
            </p>
          )}
          {startDate && (
            <div className="flex flex-wrap items-center gap-x-3 text-sm text-muted-foreground">
              <StartAndEndDateDisplay
                startDate={startDate}
                startDate_tz={startDate_tz}
                endDate={endDate}
                showTime={false}
              />
              {!isPastCourse && (
                <AddToCalendar
                  entry={courseToCalendarEntry(doc)}
                  icsHref={`/api/courses/${doc.id}/course.ics`}
                  kind="course"
                  placement="row"
                  openInNewTab
                  className="relative z-10"
                />
              )}
            </div>
          )}
          {locationText && (
            <div className="flex items-center gap-0.5 text-sm text-muted-foreground">
              <MapPin className="h-3.5 w-3.5 flex-shrink-0" />
              <span>
                <Highlight text={locationText} query={highlight} />
              </span>
            </div>
          )}
          <div className="flex gap-2 items-center">
            {isPastCourse && (
              <Badge variant="outline" className="text-xs">
                Past Course
              </Badge>
            )}
          </div>
        </div>
        {isExpandable && (
          <button
            onClick={() => setIsExpanded(!isExpanded)}
            className="text-muted-foreground hover:text-foreground transition-colors p-1"
            aria-label={isExpanded ? 'Collapse details' : 'Expand details'}
          >
            {isExpanded ? <ChevronUp className="h-5 w-5" /> : <ChevronDown className="h-5 w-5" />}
          </button>
        )}
      </div>

      {isExpanded && isExpandable && (
        <div className="mt-2 pt-2 border-t space-y-2 text-sm">
          {description && (
            <p className="text-muted-foreground">
              <Highlight text={description} query={highlight} />
            </p>
          )}
          {registrationDeadline && (
            <p className="text-sm">
              <span className="font-medium">Registration Deadline:</span>{' '}
              {formatDateTime(registrationDeadline, registrationDeadline_tz, 'MMM d, yyyy')}
            </p>
          )}
        </div>
      )}
    </article>
  )
}
