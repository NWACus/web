# Revalidation

Revalidating paths and tags after content changes in order to serve fresh content is a fundamental aspect of Next.js development. Static pages will show old content if we don't invalidate the cache and trigger a rebuild of that content using [ISR](https://nextjs.org/docs/app/guides/incremental-static-regeneration).

When we add new collections and website paths we need to consider the implications on revalidation. Look for "**🧑‍💻 Code to update**" to know where to update things when adding new collections/globals.

[Collection relationship blocks](./decisions/005-collection-relation-blocks.md) complicate revalidation for this codebase because a document may appear in a block embedded on many different paths. We have helpers to identify where a given document appears.

## Architecture Overview

The revalidation system operates on three main principles:

1. **Path-based revalidation** - Using Next.js `revalidatePath()` to invalidate specific routes
2. **Tag-based revalidation** - Using Next.js `revalidateTag()` to invalidate cached data with specific tags
3. **Reference tracking** - Finding all routable collections that reference a changed document through blocks or relationships

## Collection Types

Collections in this system fall into two main categories for revalidation purposes:

### Routable Collections
**Collections that generate frontend routes/paths** and require direct path revalidation:
- Currently: `pages`, `posts`, `homePages`, `events`
- Future: Any collection that will have dedicated frontend routes
- Characteristics: Generate URLs (may or may not have slugs), need comprehensive path + reference revalidation

### Reference Collections
**Collections that are referenced by routable collections** but don't have their own frontend routes:
- Examples: `media`, `sharedMedia`, `teams`, `biographies`, `tags`, `forms`
- Characteristics: Only need reference-based revalidation when changed
- When modified, trigger revalidation of routable collections that reference them

## Core Utilities

### `revalidateDocument.ts`
Central function for revalidating routable collections (defined by the `ROUTABLE_COLLECTIONS` array). Handles:
- Multi-tenant path resolution (`/slug` and `/tenant/slug`)
- Collection-specific URL patterns (e.g., pages use navigation paths, posts use `/blog/slug`, homePages use `/` and `/{center}/`)
- Navigation path discovery for collections that integrate with navigation

**🧑‍💻 Code to update**: This function must be updated when new routable collections are added. Each new routable collection needs its URL pattern logic added here.

### `revalidateDocumentReferences.ts`
Orchestrates the full reference revalidation flow:
- Uses `findDocumentsWithReferences()` to locate all documents that reference a given collection/ID
- Calls `revalidateDocument()` for each routable document it finds, and keeps walking through non-routable ones (a biography on a team on a page)
- Posts and events also appear inside other documents: the Single Blog Post, Blog List, Single Event, Event List and Event Table blocks (hand-picked items only, since automatic lists load in the browser) and related posts. A post's card shows its featured image and authors, and an event's shows its thumbnail, so after the walk it looks up the documents embedding every post and event it revalidated, in one query per collection, and revalidates those too. Editing a biography that authors an embedded post refreshes the post and the page embedding it
- That second step goes no further, because a page embedding post B doesn't show post B's related posts. Saving a page or home page skips it, because no card shows one. Saving a post or event skips it too: the saved document's own lookup already finds what embeds it, and pages embedding the posts that list it as related show those posts' cards, not its own
- It runs for any change to a post or event's references, not only its image and authors, so saving a tag, form or gallery also refreshes the pages embedding the posts that use it. Over-refreshing costs up to two extra lookups, run in parallel, plus a re-render of every page they find, while a list of card fields would go stale silently when a card changes
- Cycles stop at a document already looked up, and each routable document is revalidated once
- Replaces the old `revalidateBlockReferences` and `revalidateRelationshipReferences` utilities

**🧑‍💻 Code to update**: Add a new routable collection to `EMBEDDABLE_COLLECTIONS` if a block or relationship can show it inside another document.

### `findDocumentsWithReferences.ts`
Queries the `documentReferences` array field across all collections that have it:
- Finds those collections from the Payload config, so intermediate collections (Biographies, Teams, Sponsors, Galleries) are queried alongside the routable ones
- Returns published documents only. Pass `{ includeDrafts: true }` to see unpublished uses too — right for the "Where this is used" panel on a Shared Content document, where an editor is deciding whether a change is safe, and wrong for revalidation, which has no draft path to revalidate. With it set, draft-enabled collections are also queried with `draft: true`, because saving a draft of a published document writes only to the versions table and the main row never sees what that draft added
- Each result carries `title` and `status` where the collection has them, so a caller can list what it found without a second query per document
- Pass an array of ids to find the documents referencing any of them with one query per collection
- Pass `req` to run inside a caller's transaction. A hook counting references for the document it is currently saving has to see that save, which has not been committed yet. With `req`, a failed query rejects instead of being logged and skipped: Payload has already rolled back the caller's transaction, so carrying on would let their save look successful

## Collection Patterns

### Routable Collections
Collections that generate frontend routes implement comprehensive revalidation:

#### Pages (`src/collections/Pages/hooks/revalidatePage.ts`)
- **Path revalidation**: Base paths + navigation-discovered paths for both tenant-scoped and global routes
- **Tag revalidation**: `pages-sitemap-{center}`, `navigation-{center}`
- **Previous version handling**: Revalidates old paths when slug changes or status changes
- **Navigation integration**: Discovers additional paths through navigation structure

#### Posts (`src/collections/Posts/hooks/revalidatePost.ts`)
- **Path revalidation**: `/blog/{slug}` and `/{center}/blog/{slug}`
- **Tag revalidation**: `posts-sitemap-{center}`, `navigation-{center}`
- **Reference revalidation**: Awaits `revalidateDocumentReferences()`. On Vercel the function can stop once the hook returns, cutting off a walk that isn't awaited. Events (`src/collections/Events/hooks/revalidateEvent.ts`) do the same
- **Previous version handling**: Handles slug changes and status changes

#### HomePages (`src/collections/HomePages/hooks/revalidateHomePage.ts`)
- **Path revalidation**: `/` and `/{center}/` (affects home page routes)
- **Tag revalidation**: `navigation-{center}`
- **Reference revalidation**: Calls `revalidateDocumentReferences()`
- **Special considerations**: No slugs (affects root paths), no draft status handling needed

### Reference Collections (Media, Teams, Biographies, etc.)
Collections that are referenced by routable collections but don't have their own frontend routes:

#### Media (`src/collections/Media/hooks/revalidateMedia.ts`)
- Only calls `revalidateDocumentReferences()`
- No direct path revalidation (reference collections don't generate routes)

#### SharedMedia (`src/collections/SharedMedia/hooks/revalidateSharedMedia.ts`)
- Same shape as Media: only calls `revalidateDocumentReferences()`, with no direct path revalidation
- No tenant filter is needed or wanted. A shared document is referenced from every center, and `findDocumentsWithReferences` has no tenant filter, so one save revalidates every center's page that uses it
- **Known gap**: `findDocumentsWithReferences` drops a referencing document that has no tenant, so a Shared Content document referencing another Shared Content document stops the recursive walk. Nothing hits this today — Pages, HomePages and Posts reference shared photos directly — so it is left until the first such chain exists. See `docs/decisions/022-shared-content.md`

#### Teams, Biographies, Tags
Similar pattern to Media - only reference-based revalidation since they're reference collections.

#### GlossaryTerms (`src/collections/GlossaryTerms/hooks/revalidateGlossary.ts`)
- **Tag revalidation only**: `glossary`, which purges the cached read behind `GET /api/glossary` and nothing else
- Nothing references a term and no page carries the term list: native forecast pages fetch it from the endpoint in the browser, so a glossary edit never revalidates a forecast page. See `docs/decisions/018-forecast-glossary.md`

### Globals
#### NACWidgetsConfig (`src/globals/NACWidgetsConfig/hooks/revalidateWidgetPages.ts`)
- **Path revalidation**: Specific widget-using pages with Next.js page-level revalidation
- **Tag revalidation**: `global_nacWidgetsConfig` for cached global data

## Reference Tracking

The unified reference tracking system automatically discovers all relationship and block references in any collection's data at save time. This replaces the old per-collection tracking fields (`blocksInContent`, `blocksInHighlightedContent`) and per-collection finder utilities.

### How It Works

1. **`extractDocumentReferences`** (`src/utilities/extractDocumentReferences.ts`) — Config-driven extraction that walks all relationship fields, upload fields, and Lexical block references in a document. Uses the Payload collection config to discover fields automatically.
2. **`populateDocumentReferences`** (`src/hooks/populateDocumentReferences.ts`) — A `beforeChange` hook that calls `extractDocumentReferences` and stores references in the `documentReferences` array field (one row per referenced document, with `collection`, `docId` and `instances`), but only when the content hash changes.
3. **`findDocumentsWithReferences`** (`src/utilities/findDocumentsWithReferences.ts`) — Queries the `documentReferences` field across every collection that has it to find documents that reference a given collection/ID pair.
4. **`revalidateDocumentReferences`** (`src/utilities/revalidateDocumentReferences.ts`) — Orchestrates the full revalidation flow: clears the `settings-{center}` tag of any center whose settings reference the document, then finds referencing documents and calls `revalidatePath` for each routable one.

### Adding Reference Tracking to New Collections

Add three fields and one hook to any collection that needs reference tracking:

1. Add `documentReferencesField()` to the collection's fields
2. Add `contentHashField()` to the collection's fields
3. Add `populateDocumentReferences` to the `beforeChange` hooks

## Caching Integration

### `unstable_cache` Usage
- **Global data**: `getCachedGlobal()` with tags like `global_{slugName}`
- **Routable collection data**: `getCachedDocument()` with tags like `{collection}_{slug}` (this isn't currently used very much since we need to make query documents based on center + slug typically -- might be a good function to update as we go forward)
- **Navigation data**: Cached with tenant-specific tags
- **Center settings**: `getCenterSettings()` holds a center's settings and tenant for the layout, header, footer and native product flags. See [Center settings](#center-settings)

### Center settings

Every render needs the center's settings, so `getCenterSettings` serves them from one entry tagged `settings-{center}`. The entry embeds other documents, so more than a settings save has to clear it:

- **Settings and tenant saves** clear it from their own hooks.
- **Media, forms and pages** that settings point at (logo, icon, banner, USFS logo, footer form, terms, privacy) clear it through `revalidateDocumentReferences`, which looks up the settings using the document. A delete clears the document's own center instead, because the settings row no longer points at it by then.

The tag is also on every page rendered with the entry, so clearing it re-renders that center's pages. That is why unrelated media saves must not clear it.

The key includes the deployment, so a migration that changes settings takes effect on release without a save.

**🧑‍💻 Code to update**: a new relationship on Settings needs an entry in `SETTINGS_REFERENCE_FIELDS` in `revalidateCenterSettings.ts`.

Page, post and event bodies are deliberately not cached this way. Their daily regeneration is the fallback for references the tracking misses, and a tag-only entry would remove it.

### Never cache a miss

Most of our `unstable_cache` callers pass `tags` but no `revalidate`. Next stores those entries with its `CACHE_ONE_YEAR` default, so a tag invalidation is the only thing that ever clears them. That is what we want for a document we found, and it is a trap for a document we did not.

If a cached lookup returns `undefined` because the database was momentarily unreachable or mid-restore, that miss is pinned for a year. Nothing clears it, because the corresponding `revalidateTag` only fires when an editor saves the document. The page keeps regenerating on its ISR interval and keeps reading the same empty result, so it renders blank until someone re-saves or a new deployment replaces it.

**Throw instead of returning an empty result.** `unstable_cache` only writes an entry after the callback resolves, so a rejected callback leaves nothing behind and the next read retries against the database. `getCachedHomePage` and `getCachedTopLevelNavItems` both do this. Callers that can genuinely tolerate missing data catch the error themselves, as `getCanonicalUrlForSlug` does. Its null can render a 404 for a real nested page, so it calls `rebuildSoon` too.

**Catch at the call site, not inside the cached function.** The throw exists to keep the miss out of the cache, not to fail the page. `Header.tsx` and the tenant home page each catch, log at error level, and render their degraded version. Each also passes the error to `rebuildSoon`, which lowers that one render's window to 60 seconds, so the fallback is not cached for the route's day. A miss throws `NotFoundError`, which `rebuildSoon` skips: a missing home page or Navigation document is fixed only by a publish, and the publish purges the page through its `homePage-{center}` or `navigation-{center}` tag. Retrying each minute would hold every route of a half-provisioned center to a 60 second window. Because nothing was written to the data cache, that next regeneration retries the database and the page repairs itself with no deploy and no re-save. That self-healing is what makes a degraded render safe, and it is exactly what a pinned miss used to prevent. It also keeps ordinary content states out of the build: `generateStaticParams` prerenders every tenant row, so an unpublished home page or a half-provisioned tenant would otherwise fail the whole build rather than one route.

One exception: a cached function nested inside another cached function should let the error propagate. `pages-sitemap.xml` calls `getCachedTopLevelNavItems` from inside its own `unstable_cache`, so catching there would write a partial sitemap into the outer entry for a year. Failing the request leaves both entries unwritten.

### Tag Naming Conventions
- **Global data**: `global_{globalSlug}`
- **Routable collection data**: `{collection}_{slug}` (again, not used at the moment)
- **Sitemap data**: `{collection}-sitemap-{center}` (for routable collections)
- **Forecast glossary**: `glossary`
- **Courses block**: `courses`
- **Navigation data**: `navigation-{center}`
- **Center settings**: `settings-{center}`

## Context Controls

### `disableRevalidate` Context
All revalidation hooks respect the `context.disableRevalidate` flag to prevent revalidation during things like:
- Seed script
- Workflow scripts (like `update-media-prefix`)

We should always respect this in new revalidation hooks.

## Guidance for Writing Revalidation Functions

### Reference Collections
Collections that don't have frontend routes but are referenced by routable collections:

1. **Only implement reference-based revalidation**:
   ```typescript
   await revalidateDocumentReferences({ collection: 'collectionName', id: docId })
   ```

2. **No direct path revalidation** (they don't generate routes)

3. **Implement both `afterChange` and `afterDelete` hooks**

### Routable Collections
Collections that generate frontend routes (currently Pages, Posts, HomePages, future collections):

1. **Implement comprehensive path revalidation** for all possible routes
2. **Include tenant-scoped and global paths** in multi-tenant scenarios
3. **Handle collection-specific routing patterns** (e.g., navigation integration, URL prefixes)
4. **Revalidate relevant tags** (sitemaps, navigation, etc.)
5. **Include reference revalidation** if they can be referenced by other routable collections
6. **Handle previous version revalidation** when slugs or status change

### Adding New Routable Collections
When adding a new collection that will have frontend routes:

1. **Update `revalidateDocument.ts`** - Add the collection to `ROUTABLE_COLLECTIONS` and add URL pattern logic
2. **Add `documentReferencesField()`** and `populateDocumentReferences` hook to the collection
3. **Create collection-specific revalidation hooks** - Following the routable collection pattern
4. **Consider navigation integration** - If the collection uses navigation-based routing
5. **Add it to `EMBEDDABLE_COLLECTIONS`** in `revalidateDocumentReferences.ts` if other documents can embed it

### Multi-tenant Considerations
- Always resolve tenant information for proper path construction
- Include both global (`/slug`) and tenant-scoped (`/tenant/slug`) paths. We've experienced bugs related to the path rewriting that happens in `./middleware.ts` if the global path is not also revalidated even if is is not technically a valid path.
- Use tenant-specific cache tags where applicable
- **HomePages example**: Revalidates both `/` (global) and `/{center}/` (tenant-scoped) for home page routes

## Known Limitations

### Time-Based Revalidation Settings

On-demand revalidation handles most cache invalidation. Time-based revalidation (ISR) is the safety net for what no save announces. Current setting:

- **All routable pages**: 86400 seconds (24 hours) as declared in the route's `revalidate` export

What waits for that window:

- **Clock-driven state**: a future `publishedAt`, a sponsor's start and end dates. Nothing fires when the clock passes them, so the page changes at its next rebuild or when the document is re-saved.
- **References the tracking misses**: the SharedMedia known gap above, a referencing collection with no `documentReferences` field, and links in rich text, which are not recorded as references.
- **Saves made with `disableRevalidate`**.

The window is stale-while-revalidate: the first request after it still gets the old copy.

#### Reading the clock in a client component

A date that has to be prompt is read in the browser. `[center]/layout.tsx` wraps the page in `RenderedAtProvider` with the server's clock at render, and `useNow` returns that until the component mounts and the reader's clock after. The cached HTML is right as built, hydration matches it, and the browser then corrects it. `useEventTiming` and `eventTiming` (event started, registration closed), `useHasPassed` (the "Add to calendar" menu and the course row's Past Course badge) and the blog list's relative dates use it.

Never call `Date.now()` or `new Date()` while rendering a client component on these routes. The HTML can be a day old, so the two renders disagree and React discards the server's markup.

[ADR 011](./decisions/011-incremental-static-regeneration.md#amendment-2026-12-01-24-hour-window) records why the window is 24 hours.

Note that the declared value is a ceiling, not the effective one. Next takes the lowest `revalidate` of anything rendered on the page, including a `fetch` or `unstable_cache` read in a shared layout. `next build` prints the effective value per route in its Revalidate column, and `.next/prerender-manifest.json` records it as `initialRevalidateSeconds`. A center home page that renders native products is at 300 seconds for this reason, through their product fetch.

Keep short-window reads out of `[center]/layout.tsx` for that reason. Announcements are the worked example: see [Announcements](#announcements).

This interval only regenerates the HTML. It does not refresh anything behind `unstable_cache`, which is why a cached miss survives it indefinitely. See [Never cache a miss](#never-cache-a-miss).

### Courses block

The A3 Courses block lists courses, which have no tenant, on center pages, which are static. The server renders the block's scope alone (its preset course types, providers, states and so on) through `getCachedCourses`, tagged `courses`. Any course save or delete, and any provider change, calls `revalidateTag('courses')`, so every page with the block regenerates on its next request; nothing tracks which pages hold one.

A static render can't read the URL, where the reader's filters live: under `force-static`, Next renders `useSearchParams` as empty and then hydrates. So `CoursesBlockClient` renders the server's list (`CoursesFallback`) until hydration is over, and only then the list and filters that read the URL, so the two renders never disagree. The list gets the query the server rendered (`renderedQuery`): when the URL asks for other filters, as a shared link does, it shows its loading state rather than the unfiltered courses until the filtered page lands. Before scripts load, a small inline script in the fallback does the same, hiding the list when the URL holds that block's filter params.

### Announcements

Announcements start and end on `startDate` and `endDate`, and no hook fires when the clock crosses either, so the active list has to be re-read about once a minute. That read must stay out of `[center]/layout.tsx`: rendered there, its 60 second window became the window of every route under `/[center]`.

So the browser reads them. `Announcements.client.tsx` fetches `/api/[center]/announcements` on mount. The route is cached per center like a page (`force-static`, `revalidate = 60`).

- **Scheduled start or end**: shows within a minute. The browser also drops anything whose `endDate` has passed.
- **Editor save or delete**: `revalidateAnnouncement` calls `revalidatePath` on the route, so on Vercel a save shows on the next request, and it rebuilds no pages. Under `next start` the purge does nothing and a save waits out the minute, because Next's file-system cache checks tags for pages and not for route handlers.

The cost is that announcements need JavaScript and one extra request. A scheduler firing at each boundary would let the read move back to the server; #1125 — Scheduled publishing breaks on-demand revalidation: future-dated documents 404 until ISR fallback needs the same one.

### Best Practices

1. **Test revalidation behavior** - After adding new blocks or collections, verify that changes trigger proper revalidation
2. **Monitor cache behavior** - Use production builds locally (see README.md) to test ISR behavior

### Testing ISR Locally

To test ISR and caching behavior locally, you need to run a production build:

1. Set `LOCAL_FLAG_ENABLE_LOCAL_PRODUCTION_BUILDS=true` in `.env` to work around a [better-sqlite3 bug](https://github.com/WiseLibs/better-sqlite3/issues/1155)
2. Set an appropriate `NEXT_PUBLIC_ROOT_DOMAIN` value (e.g., `localhost:3000`)
3. Run `pnpm build` then `pnpm start`
4. Test content changes and verify revalidation behavior

**Note**: Local production builds may show inconsistent caching behavior (like 404s on `/`) that doesn't occur in actual production environments.

See `.env.example` for all "Local flags" available for debugging and local production builds.

## Misc. notes

Running a production build locally (see: ## Testing ISR / Caching & Production Builds in Local Environment in [README.md](/README.md)) can result in inconsistent caching behavior where revalidating some paths (namely the `/` path) causes 404s locally but works as expected in a production environment.
