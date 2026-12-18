# A3 Embeds

This document describes the embeddable widgets for American Avalanche Association (A3) course and provider data. These embeds allow external websites to display avalanche education providers and courses via iframes.

A center's own AvyWeb pages list courses with the native **A3 Courses** block (`src/blocks/Courses`) instead of embedding `/embeds/courses`: it uses the center's theme and the shared phone filters drawer, and needs no iframe. Its presets are a hard scope (readers narrow within them), and a second filterable block on a page gets its own URL param prefix (`courses2-`). See [revalidation.md](./revalidation.md#courses-block) for how its static render and URL filters fit together.

## Embed Generator

There is an embed generator at `/admin/embed-generator` that provides a friendly UI for generating embeds.

## Overview

Two embed routes are available:

| Endpoint | Description |
|----------|-------------|
| `/embeds/providers` | Displays all published providers organized by state |
| `/embeds/courses` | Displays a filterable list of published courses |

Both embeds:
- Use the `@open-iframe-resizer` library for automatic height adjustment
- Apply A3-specific styling (Fjalla One for headings, Libre Franklin for body text)
- Only show published content
- Work without cookies (localStorage-based analytics)

## Providers Embed

**Endpoint:** `/embeds/providers`

Displays all published avalanche education providers organized by state in a two-column accordion layout.

### Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `title` | string | none | Optional header title to display above the provider list |
| `states` | string | none | Pre-filter to only the given states (comma-separated state codes, e.g. `WA,OR`; case-insensitive). Uses `INTL` for International. When omitted, all states are shown. |
| `curriculum` | string | none | Pre-filter to providers teaching at least one of the given curricula (comma-separated values: `aiare`, `aai`, `sas`, `mtc`, `provider-developed`; case-insensitive). Combines with `states`. When omitted, all providers are shown. |

### Example Usage

```html
<iframe
  id="avy-web-embed-provider"
  src="https://yoursite.com/embeds/providers"
  height="0"
  scrolling="no"
  width="100%"
></iframe>
<script type="module">
  import { initialize } from "https://cdn.jsdelivr.net/npm/@open-iframe-resizer/core@v2.1.0/dist/index.min.js";
  initialize({}, "#avy-web-embed-provider");
</script>
```

The examples below omit the iframe-resizer script; include it as shown above whenever the iframe uses `height="0"`.

With a custom title:
```html
<iframe
  id="avy-web-embed-provider"
  src="https://yoursite.com/embeds/providers?title=Find%20a%20Provider"
  height="0"
  scrolling="no"
  width="100%"
></iframe>
```

Pre-filtered to show only Washington and Oregon providers:
```html
<iframe
  id="avy-web-embed-provider"
  src="https://yoursite.com/embeds/providers?states=WA,OR"
  height="0"
  scrolling="no"
  width="100%"
></iframe>
```

### Behavior

- Providers are grouped by their `statesServiced` field (a provider can appear under multiple states)
- When the `states` param is present, only the selected states' sections are rendered; a provider appears under a selected state if that state is among its `statesServiced`
- When the `curriculum` param is present, only providers with at least one of the selected curricula are shown
- If no providers match the selected filters, a "No providers found for the selected filters." message is shown instead of the accordion
- State sections start collapsed by default; when the `states` or `curriculum` param is present, the shown sections start expanded
- States are sorted alphabetically and split into two columns
- Clicking a provider opens a modal with details: name, course types offered, curricula, email, phone, and website

## Courses Embed

**Endpoint:** `/embeds/courses`

Displays a paginated, filterable list of upcoming avalanche courses with infinite scroll.

Each upcoming course has an "Add to calendar" link beside its dates, opening a menu (Google Calendar; Apple, Outlook & others); see [Add to Calendar](./events-and-courses.md#add-to-calendar). Its items open in a new tab, so a host page that sandboxes the iframe needs `allow-popups` (and `allow-popups-to-escape-sandbox`) for them to work. The snippets below don't use `sandbox`.

### Query Parameters

| Parameter | Type | Default | Description |
|-----------|------|---------|-------------|
| `title` | string | none | Optional header title |
| `showFilters` | boolean | `false` | Show/hide the filter sidebar (desktop) and filter panel that opens under the Filters button (mobile) |
| `types` | string | none | Filter by course types (comma-separated values) |
| `providers` | string | none | Filter by provider slugs (comma-separated) |
| `states` | string | none | Filter by location states (comma-separated state codes) |
| `affinityGroups` | string | none | Filter by affinity groups (comma-separated values) |
| `modesOfTravel` | string | none | Filter by travel modes (comma-separated values) |
| `startDate` | string | none | Filter start date (ISO format) |
| `endDate` | string | none | Filter end date (ISO format) |
| `q` | string | none | Free-text search, ranked by relevance, with matching words highlighted in course titles, subtitles, descriptions, locations and provider names. The search box only shows with `showFilters=true`, but the param and the results summary above the list work either way |

### Filter Values

#### Course Types (`types`)

| Value | Label | Description |
|-------|-------|-------------|
| `rec-1` | Rec 1 | Recreational Level 1: Introduction to avalanche safety |
| `rec-2` | Rec 2 | Recreational Level 2: Advanced recreational course |
| `pro-1` | Pro 1 | Professional Level 1: Entry-level professional training |
| `pro-2` | Pro 2 | Professional Level 2: Advanced professional course |
| `rescue` | Rescue | Avalanche rescue courses |
| `awareness-external` | Awareness | Introductory avalanche awareness sessions |

#### Affinity Groups (`affinityGroups`)

| Value | Label |
|-------|-------|
| `bipoc` | For BIPOC |
| `lgbtq` | For LGBTQ+ |
| `women` | For Women |
| `youth` | For Youth |

#### Modes of Travel (`modesOfTravel`)

| Value | Label |
|-------|-------|
| `ski` | Ski |
| `splitboard` | Splitboard |
| `motorized` | Motorized |
| `snowshoe` | Snowshoe |

### Example Usage

Basic embed showing all upcoming courses:
```html
<iframe
  src="https://yoursite.com/embeds/courses"
  height="800px"
  scrolling="auto"
  width="100%"
></iframe>
```

With filters enabled:
```html
<iframe
  src="https://yoursite.com/embeds/courses?showFilters=true"
  height="800px"
  scrolling="auto"
  width="100%"
></iframe>
```

Pre-filtered to show only Rec 1 courses in Washington:
```html
<iframe
  src="https://yoursite.com/embeds/courses?types=rec-1&states=WA"
  height="800px"
  scrolling="auto"
  width="100%"
></iframe>
```

Multiple filters (Rec 1 and Rec 2 courses for women):
```html
<iframe
  src="https://yoursite.com/embeds/courses?types=rec-1,rec-2&affinityGroups=women&showFilters=true"
  height="800px"
  scrolling="auto"
  width="100%"
></iframe>
```

### Behavior

- By default, only shows courses starting after today's date (upcoming courses)
- If `startDate` and/or `endDate` are provided, those override the default "upcoming only" behavior
- With `showFilters=true`, the custom date range pickers run from the month of the earliest published course to the month of the latest (always including the current month)
- Courses are paginated with 10 items per page
- Infinite scroll loads more courses as the user scrolls
- Past courses display a "Past Course" badge
- Each course links to its external registration URL
- The location line shows the place name (or city if there is no place name), followed by the state code when one is set (e.g. "Mountain Education Center, WA")

## Using with iframe-resizer

For automatic height adjustment, use the `@open-iframe-resizer` library. The embeds include the necessary child script automatically.

Parent page setup:
```html
<iframe id="my-embed" src="https://yoursite.com/embeds/providers"></iframe>
<script type="module">
  import { initialize } from "https://cdn.jsdelivr.net/npm/@open-iframe-resizer/core@v2.1.0/dist/index.min.js";
  initialize({}, "#my-embed");
</script>
```

Without iframe-resizer, set an appropriate fixed height:
```html
<iframe src="https://yoursite.com/embeds/courses?showFilters=true" height="800px" width="100%"></iframe>
```

## Styling

The embeds use A3-specific fonts and styling defined in `src/app/(embeds)/a3-globals.css`:
- Headings: Fjalla One
- Body text: Libre Franklin

The embeds have a white background by default and are designed to blend into most websites.

## Implementation Details

### File Structure

```
src/app/(embeds)/
├── layout.tsx                    # Embed layout with fonts and PostHog
├── a3-globals.css                # A3-specific styling
└── embeds/
    ├── providers/
    │   └── page.tsx              # Providers embed
    └── courses/
        ├── page.tsx              # Courses embed
        └── CoursesMobileFilters.tsx  # Phone filters, opening in place
```

### Related Components

- `src/components/ProviderPreview.tsx` - Provider detail modal
- `src/components/courses/CoursesList.tsx` - Courses list with infinite scroll, shared with the Courses block
- `src/components/courses/CoursesFilters.tsx` - Filter sidebar, shared with the Courses block
- `src/components/CoursePreviewSmallRow.tsx` - Individual course card
- `src/utilities/queries/getCourses.ts` - Course query logic
- `src/utilities/queries/getProviders.ts` - Provider query logic

### Collections

- **Providers**: Avalanche education providers with contact info, location, and course types offered
- **Courses**: Individual course instances with dates, location, provider reference, and registration details
