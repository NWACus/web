# Events & Courses

The Events system allows avalanche centers to create and manage events such as classes, workshops, and community events. Events can be displayed on tenant websites and embedded in pages using blocks.

Events and Courses are very similar but Courses are for A3-accredited courses and for use by external providers.

## Events

### Collections

#### Events
Slug: `events`

Main collection for all events. Tenant-scoped with draft/publish workflow.

**Location coordinates.** In-person events store `location.coordinates.latitude` / `longitude` as two indexed number columns, not Payload's `point` field: the SQLite adapter can't query `point`, but it can range-query numbers (see `src/utilities/geo/`). The events page uses two of them: `withinBoxWhere` (`src/utilities/geo/where.ts`) narrows a query to a lat/lng box for "Search this area", and `nearestFirst` (`src/utilities/geo/distance.ts`) sorts loaded events by distance for the Nearest sort. `findNear` (radius, nearest first), `findWithinBox` and `findWithinArea` (a GeoJSON polygon: the database narrows to its bounding box, then Turf's point-in-polygon test runs in JS) have no callers in the app yet; only the `geo:near-poc` script (`src/scripts/geo-near-poc.ts`) exercises `findNear`. `geocodeStatus` records where the point came from: `geocoded`, `approximate` (street, city or ZIP centroid), `manual` or `failed`.

- On save, the `location` group's `beforeChange` hook (`src/fields/location/hooks/geocodeLocation.ts`) only fills in a missing pin: it geocodes the address with Geocodio (`GEOCODIO_API_KEY`) when an in-person event has no point, including one whose coordinates the editor just cleared. An existing pin never moves on save, even when the address changes; editors move it by dragging or with "Find from address". The hidden `pinAddress` records the address each pin was placed for, so whenever the address no longer matches it, across saves and duplicates, the picker shows a warning with "Move pin to the address" (the same lookup as "Find from address") and "Keep pin here" (records the current address without moving the pin). Pins saved before `pinAddress` existed count as placed for the address they're next saved with. A `failed` address is retried only once it changes. Coordinates typed in or sent through the API count as `manual`. Saving an event as virtual clears its point and status, so switching it back to in person geocodes it afresh. If the key is unset or Geocodio is down, the save still goes through with no point and no status, so the next save tries again.
- Geocodio results may be stored; Mapbox's default (temporary) geocoding and Search Box results may not, which is why Mapbox is only the map here.
- The admin's "Map location" picker (`src/fields/location/components/CoordinatesPicker.tsx`) shows the point on a map. Clicking or dragging the pin sets it as `manual`. "Find from address" calls `GET /api/events/geocode`, a proxy for signed-in admin users who can edit events (not MCP API keys) that keeps the key on the server. Trailheads and ski areas often have no street address, so the pin is the way to place them.

#### Event Groups
**Slug:** `eventGroups`

Tenant-scoped collection for organizing events into groups (e.g., "Meet Your Forecaster Series").

#### Event Tags
**Slug:** `eventTags`

Tenant-scoped collection for tagging events with attributes (e.g., "Women Only", "21+").

## Frontend Pages

### Events List
**Path:** `/{center}/events`

Main events listing page with:
- Free-text search box at the top of the filters (`q` param), see [Free-text search](#free-text-search)
- Filtering by event type, date range, groups, tags
- Quick date filters (this week, next week, this month, etc.)
- Custom date range pickers that run from the month of the center's earliest published event to the month of its latest (always including the current month), via `getEventsStartDateBounds` (`src/utilities/queries/getStartDateBounds.ts`)
- Sorting by start date or registration deadline
- Pagination support
- A List/Map toggle (`?view=map`). The map view fetches every event matching the filters (up to 200, with a notice when more match) and shows them in a compact list beside a map. Each card has compact Register/Learn More buttons (`EventActions`, shared with the list view's `EventPreview`) and a Details toggle that expands the subtitle, description, full dates, skill level, and the address with Copy and Open in Maps (`LocationAddress`, shared with the list view's location popover). Like the list view's cards, past events get a "Past Event" badge and virtual ones a "Virtual Event" badge. From `md` up the list sits beside the map, and the page scrolls the list while the List/Map buttons and the map stay pinned. The selected List/Map button and the active filter buttons use the primary color, like the sidebar's selected date button, rather than the center's accent color (orange on Sierra). On phones the List/Map buttons drop their text for icons, leaving the sort button room for its place name, and the sort menu spans the screen. On phones (below `md`) the map view fills the screen under the site header instead (`PhoneMapView`, after Airbnb's mobile web): floating List, Filters and sort buttons along the top (Filters opens the page's drawer through `MobileFiltersDrawerContext`), and the same list scrolling up over the map from 60% down ("Search this area" searches only the part of the map above it), with a "Map" button to scroll back once it covers the map. The map pans with one finger there, since there's no page scroll to share gestures with, and its zoom buttons, logo and attribution sit just above the list. A pin opens a card of its place's events docked at the bottom in place of the popup, and clicking a list card opens the same card and moves focus into it. Switching views and opening a card each add a history entry, so Back closes the card, then the map. Research behind the layout: the throwaway branch `busbyk/events-mobile-map-prototype` holds the variants it was picked from. The filters sidebar stays pinned in the list view, with its search box centered on the List/Map buttons. In the map view (`md` and up) the sidebar steps aside so the map gets its width: the same filters become dropdown buttons in the sticky bar beside the sort button (`EventsFilterBar.tsx`). Each button shows what's in effect (the date range's name, or a count of checked options) and its menu has a Clear; the date menu closes on a pick, the checkbox menus stay open for several. There's no row of applied-filter chips: the buttons already say what's applied, and a second row would change the bar's height under a pinned map. A shadow appears under the bar, over the list only, once cards have scrolled beneath it. The bar sticks within a track that ends one map height above the results' end, so at the bottom of the page the bar and map scroll away together instead of the map sliding under the bar. The throwaway branch `busbyk/events-desktop-map-prototype` holds the layouts this was picked from. Events at the same point share one pin, and zoomed out, pins that would overlap merge into a cluster showing their event count (`clusters.ts`, using `supercluster`); clicking one zooms in until it splits. The selected place always keeps its own pin so its popup can open. Clicking a pin highlights its events in the list; clicking a card (anywhere but its links and buttons) flies to its pin and opens its popup. Keyboard users get the same from a "Show on map" button that appears on keyboard focus (`focus-visible`, so focus returned to it after a tap stays hidden). The list is the accessible equivalent of the map: pins stay hidden from screen readers, each card's buttons name their event, a status region announces the event count after filtering or searching an area, and Escape closes a popup. Virtual and unplaced events are listed under "Not on the map". Panning or zooming the map (not a window resize, which Mapbox reports the same way) offers "Search this area", which narrows the events to the visible area via a `bbox=west,south,east,north` param (`src/utilities/geo/boxParam.ts`) that the events API passes to `getEvents` as a box filter (virtual events are always left out); the map holds that view instead of refitting to the results, and switching back to the list clears it. Components live in `src/components/EventsMap/`.
- A Soonest/Nearest sort beside the List/Map buttons (`EventsSort`). Nearest sorts every matching event by straight-line distance, with virtual and unplaced events last under "Online & no location". There's no radius: the events are few enough that sorting serves better than cutting off. `getEvents` loads every matching event's location, sorts them in JS (SQLite can't sort by distance), then fully loads only the page shown. The origin is either a place typed into a Mapbox Search Box combobox (`PlaceSearch`; Mapbox bills per search session, and the results are only used to sort, never stored), written to the URL as `near=lat,lng&nearLabel=…` and sorted on the server, or "Use my location". The device location is asked for only on that click, rounded to about 1 km and kept in `sessionStorage`, or in memory until reload where storage is off (`deviceLocation.ts`); the URL only says `near=me`, so shared links and history never carry it. A `near=me` link opened without a saved location (a shared link, or a new session) asks for it as "Use my location" would. If the site already has permission (Permissions API), that's silent; otherwise the sort menu opens showing "Finding your location…" while the browser asks. A refusal or failure leaves the menu open with the reason, and closing it without an answer drops `near` and sorts soonest first. There's no clear (×) button beside the sort; "Soonest first" in the menu does that. Once it's read, the list and map refetch from the events API with that rounded point as `near`. The sort button's icon and the open menu show which origin is in use: the place box holds the typed place, or "Using your location" is checked. The map marks the origin with a dot. The sort carries across List/Map; it composes with "Search this area", which filters.
- Respects `navigation.events.enabled` setting

### Event Detail
**Path:** `/{center}/events/{slug}`

Individual event page showing:
- Event metadata (date, location, cost, capacity, skill level)
- Registration button with deadline awareness, decided in the browser (`EventRegistration`) because the page is cached for a day
- "Add to calendar" menu (see [Add to Calendar](#add-to-calendar))
- Rich text content
- Redirects to `externalEventUrl` if set

### Dates and Timezones

Event times render in the event's own timezone (`startDate_tz`, defaulted to the center's) with the zone abbreviation, e.g. `Sep 28, 2026, 11:00 AM - 1:00 PM PDT`. They go through `ZonedDateTime` (`src/components/ZonedDateTime.tsx`), which follows the time with the viewer's local equivalent in parentheses when their browser is in a zone that disagrees, e.g. `1:00 PM PDT (2:00 PM MDT)`. A multi-day range gets one parenthetical beside each day's time, e.g. `Oct 19, 5:00 PM (6:00 PM MDT) - Oct 20, 2026, 1:00 PM PDT (2:00 PM MDT)`. A parenthetical adds a date only where the viewer's clock lands on a different day than the reader would assume from the event text. It is added after hydration, so server markup never depends on the viewer's timezone, and it fades in unless the viewer has asked for reduced motion (`prefers-reduced-motion`). Because it is plain text rather than a button or popover, it is safe inside links and clickable rows.

Course listings show **dates only**, e.g. `Jan 6 - Jan 8, 2026` or `Jan 6, 2026` for a single day, because courses usually have several sessions at different times. `CoursePreviewSmallRow` passes `showTime={false}` to `StartAndEndDateDisplay`, which formats with `formatDateRange` (`src/utilities/formatDateTime.ts`). The course's timezone still decides which calendar day each instant lands on; the stored start and end keep their times.

### Add to Calendar

Upcoming events and courses get an "Add to calendar" link (`src/components/AddToCalendar`) next to their date (under it on event pages, cards and rows; beside it on course rows), which opens a menu with two items: **Google Calendar** and **Apple, Outlook & others**. It appears on the event detail page and event cards (through `EventInfo`'s `dateAction` slot), compact event rows (`EventPreviewSmallRow`) and course rows (`CoursePreviewSmallRow`), and is hidden once the item has started (or, for courses, ended). That is decided in the browser through its `hideAfter` prop (`useHasPassed`, on `useNow`'s clock), because event pages are cached for a day: the cached HTML shows the menu as built, and it drops out after hydration once the start has passed. The course row's Past Course badge uses the same clock.

- **Google Calendar** opens Google's prefilled event editor (`calendar.google.com/calendar/render?action=TEMPLATE`). Google doesn't document this URL format, but it has been stable for over a decade. Google's mobile apps can't import `.ics` files, so this link is the only route for them.
- **Apple, Outlook & others** links to a server-generated `.ics` file: `/events/{slug}/event.ics` for events (a `force-static` route that `revalidateEvent` purges on edit) and `/api/courses/{id}/course.ics` for courses (cached at the CDN for 5 minutes, with no purge). The label names Apple and Outlook because most people don't recognize ".ics". Files are served `inline` because iOS Safari only hands inline calendar files to its Calendar preview sheet.
- One mapping (`src/utilities/calendar/calendarEntry.ts`) feeds both the Google link and the `.ics` builder (`buildIcs.ts`, using `ical-generator`). Timed items are written in UTC, so no `VTIMEZONE` is needed. A link containing `,` or `;` is left out of the file's `URL` field, because `ical-generator` backslash-escapes those characters there; the description still carries it.
- **Multi-day items keep the start and end the editor entered**, so a Thu 8 AM to Sun 4 PM course is one timed, busy entry, nights included. Some long items are really a series of sessions (weekly evening classes, or a classroom evening with field days days later), and a single entry can't show that. As a stand-in until courses and events can list their sessions, a range spanning `LONG_RANGE_DAYS` (8) or more calendar days becomes an all-day date range in its own timezone, with an exclusive end, shown as free (`TRANSP:TRANSPARENT`, plus Outlook's `X-MICROSOFT-CDO-BUSYSTATUS:FREE`), and its notes lead with the times it drops (`Starts Tue, Jan 12, 6:30 PM MST. Ends Sun, Mar 14, 4:30 PM MDT.`). A December 2026 survey of upcoming courses found every multi-session one ran 5 days or more, but so did 46 continuous ones (Pro 1 and 2, expeditions), so shorter multi-session items stay timed and busy. The Google link can't set availability, so Google applies its own default. A long range that ends at exactly local midnight closes on the previous day.
- An item that starts and ends at local midnight is a date-only listing (providers enter many courses this way). It becomes an all-day range whose last day counts, matching the listing's `Jan 6 - Jan 8`, busy unless it spans 8 or more days.
- An item with no end time (or an end at or before its start) gets a 2-hour default and a note in the description saying the end time isn't listed (pointing at the event page, or for a course the provider's page). The exception is a start at exactly local midnight, which is a date-only listing: it becomes a one-day all-day entry with no note.
- Location follows `location.isVirtual` the same way `EventInfo` does, so a stale address on a virtual event, or a stale meeting link on an in-person one, never reaches the calendar. Additional information (`extraInfo`) goes in the notes either way, as it shows on the event page.
- Each pick fires a PostHog `add_to_calendar` event with `calendar` (`google`, `ics`), `kind` (`event`, `course`) and `placement` (`detail`, `card`, `row`).
- The compact rows used to be one big link. Now the title link stretches over the row (`after:absolute after:inset-0`) and the "Add to calendar" trigger sits above it, because a button can't be nested inside a link.
- In the course embeds every item opens in a new tab to escape the iframe. Our embed snippet doesn't sandbox the iframe, but a host page that adds `sandbox` without `allow-popups` will make the menu items do nothing.

## Blocks

### SingleEvent Block
Display a single featured event anywhere on a page.

**Configuration:**
- Event selection (tenant-filtered)
- Background color

### EventList Block
Display multiple events in a list/grid format.

**Modes:**
- **Dynamic:** Auto-populate with filters (type, date range, max count, sort order)
- **Static:** Manually select specific events

**Configuration:**
- Heading and description
- Background color
- "View all" link to events page

### EventTable Block
Display events in a tabular format with columns for date, title, location, etc. Very similar to EventList but with a different UI.

## API

### Events API
**Endpoint:** `GET /api/{center}/events`

Returns paginated events for a tenant. Used by the EventsList page and EventList and EventTable blocks when mode=dynamic.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `offset` | number | Pagination offset |
| `limit` | number | Results per page (at most 200) |
| `types` | string | Comma-separated event types |
| `startDate` | string | Earliest start day, `MM-dd-yyyy`, from midnight in the center's timezone (default: today there) |
| `endDate` | string | Latest start day, `MM-dd-yyyy`, through the end of that day in the center's timezone |
| `groups` | string | Comma-separated event group IDs |
| `tags` | string | Comma-separated event tag IDs |
| `modesOfTravel` | string | Comma-separated travel modes |
| `q` | string | Free-text search; ranks results by relevance instead of date |

**Response:**
```json
{
  "events": [...],
  "hasMore": boolean,
  "total": number
}
```

## Event Types

| Value | Label | Description |
|-------|-------|-------------|
| `event` | Event | General community events |
| `awareness` | Awareness Class | Introductory avalanche awareness sessions |
| `field-class` | Field Class | Hands-on field-based instruction |

These event types might change in the future based on avalanche center usage.

## Courses

Courses are A3-accredited avalanche education classes managed by external education providers. Unlike Events (which are tenant-scoped), Courses are global and managed by Providers who create and maintain their own course listings.

For avalanche centers that are also course providers, we will create a matching provider for that avalanche center and associate users to that provider as needed. The avalanche center will use the embeds like providers do.

### Collections

#### Courses
**Slug:** `courses`

Individual course instances with dates, location, and registration details. Each course is linked to a Provider.

Key fields:
- Title, subtitle, description
- Start/end dates with timezone support
- Location (place name, address, city, state, zip)
- Course URL (external registration link)
- Registration deadline
- Course type (see below)
- Mode of travel, affinity groups
- Provider relationship (required to publish)

Course slugs must be unique across every provider, since courses have no tenant. Left blank, the slug auto-generates as `{provider-slug}-{title}-{YYYY-MM-DD}`, dated by the start date's day in the course's own timezone (`startDate_tz`), and a collision (generated or typed) gets a `-2`, `-3`, … suffix instead of an error. Nothing public reads the slug today; courses link out to `courseUrl`.

#### Providers
**Slug:** `providers`

Avalanche education organizations that can create and manage courses.

Key fields:
- Name and details
- Contact information (email, phone, website)
- Business location
- States serviced (for filtering by region)
- Approved course types (controls which course types they can create)
- Curriculum (optional, multi-select: AIARE, AAI, SAS, MTC, Provider Developed; editable only by provider managers and super admins)
- Notification email

### Course Types

| Value | Label | Description |
|-------|-------|-------------|
| `rec-1` | Rec 1 | Recreational Level 1: Introduction to avalanche safety |
| `rec-2` | Rec 2 | Recreational Level 2: Advanced recreational course |
| `pro-1` | Pro 1 | Professional Level 1: Entry-level professional training |
| `pro-2` | Pro 2 | Professional Level 2: Advanced professional course |
| `rescue` | Rescue | Avalanche rescue courses |
| `awareness-external` | Awareness | Introductory avalanche awareness sessions |

### API

#### Courses API
**Endpoint:** `GET /api/courses`

Returns paginated courses with filtering support.

**Query Parameters:**
| Parameter | Type | Description |
|-----------|------|-------------|
| `offset` | number | Pagination offset |
| `limit` | number | Results per page |
| `types` | string | Comma-separated course types |
| `providers` | string | Comma-separated provider slugs |
| `states` | string | Comma-separated state codes |
| `affinityGroups` | string | Comma-separated affinity groups |
| `modesOfTravel` | string | Comma-separated travel modes |
| `startDate` | string | Earliest start day, `MM-dd-yyyy`, read in each course's own timezone (`startDate_tz`, else UTC) |
| `endDate` | string | Latest start day, `MM-dd-yyyy`, through the end of that day in each course's own timezone |
| `q` | string | Free-text search; ranks results by relevance instead of date |

### Access Control

Courses use a provider-based access model:
- Users with a `providers` relationship can only access their own provider's courses
- Provider managers can manage courses for their assigned providers
  - Provider managers are indicated by the role selected in the A3Management global
- Global roles (e.g., super admin) have full access

### Frontend Display

Courses are primarily displayed through embeddable widgets designed for external sites (like the A3 website). See the [A3 Embeds documentation](./a3-embeds.md) for details on:
- `/embeds/providers` - Provider directory by state
- `/embeds/courses` - Filterable course listing

There is an embed generator at `/admin/embed-generator`.

## Free-text search

The events page, the courses embed (with `showFilters=true`) and the Courses block with filters on have a search box at the top of their filters, in both the desktop sidebar and the mobile filters. It writes the `q` URL param, debounced while the reader types. `getEvents` and `getCourses` handle it through `searchPage` in `src/utilities/fuzzySearch.ts`:

1. Fetch every document the other filters allow, selecting only the searchable text: title, subtitle, description, location (place, city, state code and full state name), plus event group and tag titles for events or the provider name for courses.
2. Rank them in memory with Fuse.js. Every word in the query must match in either the title or the rest of the text, so words split across fields ("rescue bend" for a course titled Avalanche Rescue in Bend) work. Words of 5 or more characters match fuzzily, about one error per four letters, so typos ("avalanch rescu") work too. Words of 4 or fewer only match exactly, from the start of a word: one typo in "pass" would already reach "ass" in assessment, and "bend" would match weekend. Title matches weigh double, and case and accents are ignored.
3. Slice the ranked ids at `offset`/`limit`, clamped to a page of at most 50 (200 for events, so the map view gets every match in one load), and fetch only that page's full documents, with the other filters applied again in case one changed in between.

`normalizeSearchQuery` drops characters Fuse would read as search operators and words with no letter or digit (a lone `&` or `–` would have to match exactly), and caps the query at 8 words of 32 characters each. A query shorter than 2 characters counts as no search.
While a search applies, `SearchResultsSummary` sits above the list (on the events page, below the List/Map bar in the list view): "3 events match “rescue”, best matches first", with a Clear search button. It's there because the search box can be off-screen in the mobile filters. It reads the count from `FiltersTotalContext`, which also records the search that count belongs to (`totalCounts`). Until the list has refetched for the search in the URL, or while `isUpdating` is set, it keeps describing the results still on screen (the old search and its count), so a count is never paired with the wrong search; if the refetch fails it says the results couldn't load. Only if the refetch takes over 300 ms does it switch to "Searching for …" while `InfiniteList` fades the old results, both through `useSpinDelay` (`src/utilities/useSpinDelay.ts`), which also keeps that state up for at least 400 ms so it never flashes. A search also counts toward the mobile Filters button's active state.

Inside a `FilterParamsProvider` (`src/components/filters/FilterParamsContext.tsx`) the filters and the list read and write prefixed URL params, `courses2-q` rather than `q`, while the list still sends the API the plain names. A page's second filterable Courses block uses one, so it doesn't share params with the first.

Matching words are highlighted in each result's title, subtitle, description and location (and a course's provider name) by `Highlight` (`src/components/Highlight.tsx`), which `EventsList` and `CoursesList` feed the `q` param. `highlightSegments` in `src/utilities/highlightMatches.ts` marks whole words that start with a search word, by the same rules as the search (short words exactly, longer ones with its typo tolerance, though never in the first letter), and ignores case and accents. It works client-side, from the words, rather than from Fuse's match indices: those come back as scattered fragments for fuzzy matches, and they point into the joined search text rather than the fields on screen.

With a search term, results sort by relevance, and ties keep start-date order; a search also takes over from the Nearest sort, which applies again once the search is cleared. Without one, the lists keep their database query and date sort (or distance sort). The events map view applies `q` too: `useAllFilteredEvents` passes it to the events API with the other filters, so only matching events get pins, and the map's list is in relevance order. From `md` up the search box leads the map bar's filter dropdowns (`EventsFilterMenus`); on phones it's in the Filters drawer, so the list sheet's heading names the search ("3 events for “rescue”") beside a Clear search button, and the Filters button shows as active. The map's cards (and a phone's place card) highlight matches from the search their events were loaded for, not the URL's, so marks never land on results of a newer search still loading. Searching in memory works because the candidate sets are small: a few dozen upcoming events per center and about 1,200 upcoming courses as of November 2026. If that grows by an order of magnitude, look at SQLite FTS5 on Turso instead.

## Related Documentation

- [A3 Embeds](./a3-embeds.md) - For external course provider embeds
