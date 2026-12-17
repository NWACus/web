# ISR (Incremental Static Regeneration)

Date: 2025-10-09

Status: accepted (amended 2026-12-01 — content routes rebuild every 24 hours, not hourly)

## Context

There is an excellent [Next.js guide on ISR](https://nextjs.org/docs/app/guides/incremental-static-regeneration) in the Next.js docs but this decision doc will highlight a few key behaviors that the team had questions about and explain the time-based revalidations and other settings we've chosen.

A few notable behaviors:
- You can use on-demand revalidation using `revalidatePath`, `revalidateTag` and time-based revalidation using `export const revalidate = {seconds}`. These can and should be used together.
- Time-based revalidation uses the SWR (stale-while-revalidate) pattern. The next request after the timeout will serve the cached, stale/outdated page and generate a fresh server side rendered version of the page in the background and store this in the cache. The next request will serve the cached, fresh page.
- `revalidateTag` will only revalidate the data cache layer. If a page was statically generated based on data from the data cache that is then invalidated by `revalidateTag`, that page will be regenerated on the next visit. The granularity of this means that other data fetched by a given page might still use the cached version of it and using `revalidatePath` is easier to reason about from a high level.
- We use `export const dynamic = 'force-static'` on pages to explicitly ensure they remain statically generated. While `generateStaticParams` normally indicates static rendering intent, calling `draftMode()` in pages allows Next.js to intelligently switch between static and dynamic rendering: pages are statically built at build time, but when draft mode is enabled (via the `__prerender_bypass` cookie), Next.js bypasses `force-static` and renders dynamically at request time. The explicit `force-static` declaration prevents any edge cases where Next.js might incorrectly infer dynamic rendering when draft mode is disabled.

### Deeply nested relationships

We built a system to revalidate specific routes (pages, posts, home pages, other collection-based pages in the future) based on related data embedded on that page changing. See the `/docs/revalidation.md` to understand our approach.

Let's say there is a Biography embedded on a Page in it's `layout` field which is a `blocks` type. When that Biography is updated, our revalidation logic will find that specific Biography relationship in blocks and relationship fields throughout the CMS and revalidate the associated paths. This works for the `richText` type field on the Posts collection as well by using an associated field called `blocksInContent` that is updated using a Payload hook.

This system works quite well but there is a **significant limitation**: blocks with relationships in `richText` fields not in the Posts collection will not be detected by the current revalidation system.

Nested `blocks` type fields are also potentially problematic but we can easily solve for those with custom logic in the collection's revalidate hooks. Teams -> Biographies is the only current example of this. When a Biography is updated, we must also revalidate any associated Teams. See `/src/collections/Biographies/hooks/revalidateBiography.ts`.

A generic solution for all `richText` type fields used in other collections besides Posts and Home Pages and blocks that could be embedded in many places would require a solution where we keep track of the blocks in _every_ `richText` type field in an associated `blocksInContent` field and then use those fields to query for relationships using the Payload Local API like we do for the Posts collection.

Possible solutions:
- Every `richText` type field used in a block would have a `FieldHook` (probably `beforeChange`) that would look for a `blocksInContent` field on the document that it's embedded in. We would need to write this in a way where the block could be very deeply nested and still find the parent document. Hypothetically these parent documents would only be the Pages, Posts, and Home Pages collections (or any new collections we add that will need to be added to our revalidation utility functions). This would mean adding `blocksInContent` fields for `blocks` type fields too so that `richText` type fields nested in those blocks would be able to find a `blocksInContent` field to update.
- Start an async job on collections' revalidation hooks that runs in the background and let's the revalidation of `blocks` type fields, `relationship` type fields, and top-level `richText` type fields complete before it completes. This job would then perform a very expensive operation where it pulls down all Pages, Posts, Home Pages, etc. for the tenant and searches the Lexical nodes for the associated relationships. This wouldn't cost us performance but it would cost us in terms of resource usage. Although, that may be negligble.

Challenges:
- We might not be able to accomplish the same logic we have in `src/collections/Posts/hooks/populateBlocksInContent.ts` using `FieldHook`s because it seems that `FieldHook`s don't fire on blocks in Lexical's BlockFeatures. See issue: https://github.com/payloadcms/payload/issues/14156
- Performance concerns:
  - Lexical AST walking happening on every beforeChange (not the case for the async job approach, though)
  - 12+ fields × multiple nested levels × potentially large documents
  - Database queries to find references would expand significantly
  - Could impact editing experience, especially for large documents
- Significant changes required:
  At minimum:
  1. Create reusable field generator (new utility)
  2. Update 12 field definitions
  3. Extend getBlocksFromConfig.ts to discover all richText blocks
  4. Rewrite findDocumentsWithBlockReferences.ts query logic significantly
  5. Handle draft status checking differently
  6. Extensive testing across all affected collections/blocks

## Decision

- [x] Add special handling for home page `richText` field (highlightedContent)
- [x] Document how to handle specific `richText` fields like posts and home page
- [x] Document limitations of revalidations - in public docs too
- [x] Keep our time-based revalidations relatively low (superseded 2026-12-01, see [the amendment](#amendment-2026-12-01-24-hour-window))

## Consequences

The major downsides here are:
1. Relationships deeply nested in `richText` type fields (inside of `richText` type fields) will not be updated until the time-based revalidation for the page(s) they're embedded on trigger
1. We can't set our time-based revalidations (i.e. cache timeouts) to longer time periods because they need to be short enough that a user can reasonably wait that amount of time for pages with a given relationship embedded on them to revalidate

This means that we have more load on our serverless functions instead of on the Vercel CDN and will be less performant.

It would be great to resolve this issue in the future but we'd need https://github.com/payloadcms/payload/issues/14156 to be resolved.

## Amendment (2026-12-01): 24-hour window

_[#1281 — Lengthen time-based ISR revalidation now that reference-tracked revalidation is live](https://github.com/NWACus/web/issues/1281)._

### Decision

Content routes (pages, single-segment pages, home pages, blog posts and events) export `revalidate = 86400`, up from 3600. Forecast, weather and station routes keep their windows, which follow upstream data and not CMS edits.

- **The limitation above is closed.** Unified reference tracking ([#1026 — Unified Revalidation](https://github.com/NWACus/web/pull/1026), [#1037 — Recursive revalidation through intermediate collections](https://github.com/NWACus/web/pull/1037), v1.13.0) stores every relationship, upload and Lexical block reference in a `documentReferences` field at save time, at any `richText` nesting depth. It runs from a collection-level hook, so it never needed the `FieldHook` that payloadcms/payload#14156 blocks. See `/docs/revalidation.md`.
- **The cost figures predate the hourly window.** In the 30 days to 2026-09-10, rebuilds started by the clock served 365K requests against 53K started by an edit, and ISR writes were the largest infrastructure line. Announcements held every `/[center]` route to a 60 second window until v1.29.0 on 2026-11-24 ([#1292 — Announcements pins every /[center] route to a 60-second ISR window](https://github.com/NWACus/web/issues/1292)), so those figures measure 60 seconds. The saving from one hour to 24 has not been measured.
- **Not on-demand only.** `revalidate = false` would leave a save as the only thing that rebuilds a page, and the cases below have no save.

### Consequences

A save still shows on the next request. Everything below waits for the window. Rebuilds are stale-while-revalidate, so the first request after 24 hours still gets the old copy, and a rarely visited page can be older than a day.

- **Clock-driven state.** No hook fires when the clock passes a date, so the rebuild is what notices. Re-saving the document rebuilds its pages at once.
  - A page or post published with a future `publishedAt` returns a cached 404 until the next rebuild, and a home page in that state renders without its CMS content. [#1125 — Scheduled publishing breaks on-demand revalidation](https://github.com/NWACus/web/issues/1125) is the fix.
  - A Sponsors block keeps showing a sponsor past its end date, and holds back one whose start date has arrived.
  - Dates a reader acts on do not wait. Whether an event has started (which also hides its "Add to calendar" menu) or its registration has closed, and a blog list's "2 days ago", are read through `useNow`: the server's clock for the cached HTML, the reader's once mounted.
- **References the tracking misses.** The walk back to a page stops at a referencing document with no tenant, so Shared Content referencing Shared Content is not followed (see `/docs/revalidation.md`). It also stops at a collection that embeds other documents without a `documentReferences` field. Links in rich text are not recorded as references either. A link to a page or post still follows a slug change, because every page and post save purges `navigation-{center}`, which every page in the center carries.
- **Saves that skip revalidation.** A script that sets `disableRevalidate` leaves its changes to the window. The Diagnostics page's revalidate action clears everything at once.
- **NAC center data.** The layout reads a center's metadata and platforms through a 24-hour data cache. Under a 24-hour page that can stack to about two days before a change there reaches a content page.
- **Fallback renders are kept short.** A render that caught a failed read of the navigation or the home page (a header with no navigation, a home page with no CMS content, a 404 for a nested page whose navigation could not be read) calls `rebuildSoon`, which lowers that render's window to 60 seconds. Without it a moment's database trouble would be served for a day. A read that found no document throws `NotFoundError` instead, and keeps the day: a 60 second retry cannot fix it, and the publish that does purges the page on demand.

Anything clock-driven that looked prompt before v1.29.0 was riding the 60 second window.
