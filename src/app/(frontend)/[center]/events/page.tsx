import { Breadcrumbs } from '@/components/Breadcrumbs/Breadcrumbs'
import configPromise from '@payload-config'
import type { Metadata, ResolvedMetadata } from 'next/types'
import { getPayload } from 'payload'

import { EventsResults } from '@/components/EventsMap/EventsResults'
import { SEARCH_PARAM } from '@/constants/search'
import { FiltersTotalProvider } from '@/contexts/FiltersTotalContext'
import { modeOfTravelOptions } from '@/fields/modeOfTravelField'
import { centerRouteMetadata } from '@/utilities/centerRoutePage'
import { normalizeSearchQuery } from '@/utilities/fuzzySearch'
import { parseNearParam } from '@/utilities/geo/nearParam'
import { getEventGroups } from '@/utilities/queries/getEventGroups'
import { getEvents } from '@/utilities/queries/getEvents'
import { getEventTags } from '@/utilities/queries/getEventTags'
import { getEventTypes } from '@/utilities/queries/getEventTypes'
import { getEventsStartDateBounds } from '@/utilities/queries/getStartDateBounds'
import { notFound } from 'next/navigation'
import { createLoader, parseAsArrayOf, parseAsString, SearchParams } from 'nuqs/server'
import { EventsFilterMenus } from './EventsFilterBar'
import { EventsFilters } from './EventsFilters'
import { EventsFiltersColumn } from './EventsFiltersColumn'
import { EventsMobileFilters } from './EventsMobileFilters'

const eventsSearchParams = {
  types: parseAsArrayOf(parseAsString),
  startDate: parseAsString.withDefault(''),
  endDate: parseAsString.withDefault(''),
  groups: parseAsArrayOf(parseAsString),
  tags: parseAsArrayOf(parseAsString),
  modesOfTravel: parseAsArrayOf(parseAsString),
  // A typed place sorts on the server; `me` (the device location) only sorts in the browser.
  near: parseAsString,
  [SEARCH_PARAM]: parseAsString.withDefault(''),
}

const loadEventsSearchParams = createLoader(eventsSearchParams)

type Args = {
  params: Promise<{
    center: string
  }>
  searchParams: Promise<SearchParams>
}

export default async function Page({ params, searchParams }: Args) {
  const { center } = await params
  const { types, startDate, endDate, groups, tags, modesOfTravel, near, q } =
    await loadEventsSearchParams(searchParams)

  const payload = await getPayload({ config: configPromise })

  const navigationRes = await payload.find({
    collection: 'navigations',
    depth: 0,
    where: {
      'tenant.slug': {
        equals: center,
      },
    },
  })

  const navigation = navigationRes.docs[0]

  if (navigation.events?.options?.enabled === false) {
    return notFound()
  }

  const filters = {
    types,
    startDate,
    endDate,
    groups,
    tags,
    modesOfTravel,
    near: parseNearParam(near),
    q,
    center,
  }

  const { events, hasMore, total, error } = await getEvents(filters)
  const { eventTypes } = await getEventTypes({ center })
  const { eventGroups } = await getEventGroups({ center })
  const { eventTags } = await getEventTags({ center })
  const dateBounds = await getEventsStartDateBounds({ center })

  const filterOptions = {
    types: eventTypes,
    modesOfTravel: modeOfTravelOptions,
    groups: eventGroups,
    tags: eventTags,
    dateBounds,
  }

  const search = normalizeSearchQuery(q)
  const hasActiveFilters = Boolean(
    types || groups || tags || modesOfTravel || startDate || endDate || search,
  )

  return (
    <FiltersTotalProvider initialTotal={total} initialSearch={search}>
      <Breadcrumbs center={center} path="/events" />
      <div className="pt-4">
        <div className="container md:max-xl:max-w-none mb-16 flex flex-col md:flex-row flex-1 gap-6">
          <div className="md:hidden">
            <EventsMobileFilters
              types={eventTypes}
              groups={eventGroups}
              tags={eventTags}
              hasActiveFilters={hasActiveFilters}
              startDate={startDate}
              endDate={endDate}
              dateBounds={dateBounds}
            />
          </div>

          <div className="grow min-w-0 order-2 md:order-1">
            <EventsResults
              initialEvents={events}
              initialHasMore={hasMore}
              initialError={error}
              center={center}
              filterMenus={<EventsFilterMenus options={filterOptions} />}
            />
          </div>

          <EventsFiltersColumn>
            {/* Stays in view as the page scrolls; the offsets center the first heading on the List/Map
                buttons. Filters taller than the window scroll on their own. */}
            <div className="-mt-1.5 sticky top-2.5 max-h-[calc(100dvh-1.25rem)] overflow-y-auto -mx-1 px-1">
              <EventsFilters
                startDate={startDate}
                endDate={endDate}
                dateBounds={dateBounds}
                types={eventTypes}
                groups={eventGroups}
                tags={eventTags}
              />
            </div>
          </EventsFiltersColumn>
        </div>
      </div>
    </FiltersTotalProvider>
  )
}

export async function generateMetadata(
  _props: Args,
  parent: Promise<ResolvedMetadata>,
): Promise<Metadata> {
  return centerRouteMetadata({
    parent,
    label: 'Events',
    path: '/events',
  })
}
