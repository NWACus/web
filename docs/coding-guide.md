# Coding Guide

This guide documents coding patterns and conventions for `nwacus/web` (AvyWeb). It's designed to help both team members and future open source contributors write consistent, safe code.

This document should be updated periodically as we agree on additional patterns/practices.

Review our decision docs to understand the context of important architectural decisions for this repo: `/docs/decisions`

## Logging

Prefer Payload's logger over console.log.

```typescript
if (typeof biography !== 'object') {
  payload.logger.error(
    `BiographyBlock got an unresolved biography reference: ${JSON.stringify(biography)}`
  )
  return null
}
```

## TypeScript

### Avoid Casting

Only use TypeScript casting when absolutely necessary. Prefer using correct types and type guards:

```typescript
// ❌ - Casting masks potential runtime errors
const sponsors = (props.sponsors as Sponsor[]).map(...)

// ✅ - Type guard ensures runtime safety
const sponsors = filterValidRelationships(props.sponsors).map(...)
```

### Type Guards

Use type guards like `isValidRelationship()` or `invariant()` instead of manual type checks. They provide both runtime safety and TypeScript type narrowing.

## Code Comments

- Comments explaining hard-to-understand code are encouraged but if the code is easily understood on it's own, please omit unnecessary comments.
- Always leave a comment for RegEx expressions

## Testing

Our testing is lightweight at the moment. Including tests with PRs is always encouraged. We would like to build out a more thorough testing suite as this repo matures.

## Adding New Collections

Start by copying `src/collections/collection-template.ts` into a new file in `src/collections/`. The template includes the basic structure with access control options, tenant field configurations, and common built-in fields.

### Checklist

1. **Configure the collection** — Choose the appropriate access control pattern and fields from the template
2. **Register it** — Import and add the collection to your Payload config
3. **Consider revalidation** — If the collection is referenced as a relationship in a block, you need to write revalidation hooks. See `/docs/revalidation.md`
   - **Intermediate collections**: If your collection is **not routable** (has no frontend URL) but has `upload` or `relationship` fields pointing to other collections, AND it is itself referenced by routable collections through blocks or relationships, add `documentReferencesField()` to its `fields` and `populateDocumentReferences` to its `beforeChange` hooks. This enables the recursive revalidation system to follow changes through intermediate collections (e.g., a media image change propagates through a sponsor to the pages displaying that sponsor). See Sponsors, Biographies, or Teams for examples.
4. **Decide on MCP exposure** — `pnpm tsc` fails until every collection has an entry in `MCP_COLLECTIONS` (`src/constants/mcp.ts`). Content collections are exposed to AI tools by default (`'find'`); only leave one out for sensitive data (users, permissions, form submissions), as `{ excluded: '<reason>' }`. Do this before generating the migration, since each exposed collection adds a column to the MCP API keys table. If the collection has no `tenant` field, add an exception line to the MCP server instructions. See `/docs/mcp-server.md#adding-a-collection-to-mcp`
5. **Generate types** — Run `pnpm generate:types` to update TypeScript types
6. **Add seed data** — Add representative test data to the seed script once the schema is finalized
7. **Run the seed script** — Verify `pnpm seed` completes without errors
8. **Generate a migration** — Run `pnpm payload migrate:create <descriptive_name>` and review the output. See `/docs/migration-safety.md` and the [Migrations](#migrations) section below

## Migrations

### Naming Migrations

When generating a migration with `pnpm payload migrate:create`, **always provide a descriptive custom name** that summarizes the schema change. For example:

```bash
pnpm payload migrate:create add_sponsors_block
pnpm payload migrate:create remove_embed_block_height
```

Descriptive names make it easy to understand what each migration does when scanning `src/migrations/index.ts` or the migration files on disk.

### Merging `main` When There Are New Migrations

When you merge `main` into your feature branch and `main` has new migrations, you **must recreate your branch's migrations** — even if there is no merge conflict. The critical reason: each migration's `.json` snapshot must reflect the full schema state at that point, including migrations from `main`. If you skip this step, the snapshot will be missing `main`'s migrations and won't accurately represent the database state.

If there **is** a conflict in `src/migrations/index.ts`, resolve it by accepting all incoming changes before proceeding.

Follow this process:

1. **Merge `main` into your branch** and resolve any other conflicts
2. **Delete your branch's migration files** — remove the migration `.ts` file(s) and their corresponding `.json` snapshot(s) that your branch added
3. **Remove your migration imports** from `src/migrations/index.ts` — keep only the migrations that came from `main`
4. **Recreate your migrations** — run `pnpm payload migrate:create <descriptive_name>` again. This generates new migration files with timestamps that are ordered **after** the ones from `main`, and a snapshot that reflects the current schema state (including `main`'s migrations)
5. **Verify** — check that `src/migrations/index.ts` has all migrations in correct chronological order and that your new `.json` snapshot includes `main`'s migrations

The most important output of the recreation is the `.json` snapshot file. The `.ts` migration file will typically be identical to the original, but it's simplest to regenerate both.

## Safely handling relationship fields

Relationship fields in Payload can be in three states:
- **Resolved object** (when populated) - `{ id: '123', name: 'Example', ... }`
- **Unresolved ID** (when not populated) - `123`
- **Deleted reference** (when related document was deleted) - `null` or `undefined`

If you don't handle all three cases, your code can break when a related document gets deleted.

### Solution

Use the relationship helper utilities from `src/utilities/relationships.ts`:

```typescript
import {
  isValidRelationship,
  filterValidRelationships,
  isValidPublishedRelationship,
  filterValidPublishedRelationships,
  relationshipID
} from '@/utilities/relationships'
```

**Examples:**

Single relationships:
```typescript
export const FormBlock = (props: FormBlockProps) => {
  if (!isValidRelationship(props.form)) return null
  return <div>{props.form.fields.map(...)}</div>
}
```

Array relationships:
```typescript
export const SponsorsBlock = ({ sponsors }: Props) => {
  const validSponsors = filterValidRelationships(sponsors)
  return validSponsors.map(sponsor => <Sponsor data={sponsor} />)
}
```

Draft-enabled collections:
```typescript
const publishedPosts = filterValidPublishedRelationships(relatedPosts)
```

Relationship values of unknown shape (e.g. hook `data`), where you only need the ID:
```typescript
const providerId = relationshipID(data?.provider) // bare ID or populated doc → ID; otherwise undefined
```

Combine with additional filters:
```typescript
filterValidRelationships(sponsors).filter(s => !s.endDate || new Date(s.endDate) >= now)
```

## Error Handling

### Graceful Degradation

Components should degrade gracefully when data is missing:

```typescript
// ✅ - Returns null instead of crashing
if (!document || !isValidRelationship(document)) {
  return null
}
```

**What happens when a component returns `null`?**

React natively handles `null` returns - the component simply renders nothing in the DOM without throwing an error. This allows the rest of the page to render normally even when individual components encounter missing data.

**When to use error boundaries instead:**

You typically don't need error boundaries for missing data - returning `null` is sufficient. However, you could add error boundaries when:
- You have complex nested component trees where you want to isolate failures
- You need to show a fallback UI instead of nothing (e.g., "Content unavailable") -- although you can usually just use conditionals for this instead of an error boundary.
- You want to capture unexpected runtime errors (not just missing data)

We have `ErrorBoundary` components available at `/src/components/ErrorBoundary/` for these cases. Next.js also provides `error.tsx` and `global-error.tsx` for route-level error handling.

## Server Actions

Server actions (`'use server'`) compile to POST endpoints reachable by anyone with the action ID — they are **not** automatically scoped to the caller. Always gate access at the top of every action: authenticate the user via `payload.auth({ headers: await headers() })` and apply the appropriate role/permission check (e.g. `hasSuperAdminPermissions`) before touching any data. Don't rely on the client-side admin context for authorization.

## Styling

Prefer using Tailwind utility classes over adding `.(s)css` files.

Use the `cn()` utility for conditional class names.

## Blocks

### Naming and Folder Structure

Follow this example when creating new block `SingleButton`:
| | |
|---|---|
| Block folder name | `SingleButton` |
| Block config name | `SingleButtonBlock` |
| Block slug | `singleButton` |
| Block interface name | `SingleButtonBlock` |
| Associated UI component(s) for the block | `SingleButtonBlockComponent` |
| Config with `wrapInContainer` | `SingleBlogPostLexicalBlock` |


> [!NOTE]
> If a block is going to be allowed to be embedded in a `blocks` type field and in a `richText` Lexical `BlocksFeature` than you will typically want to use the `____Block` + `____LexicalBlock` naming. This is to allow having slightly different configs. See `Header` config

**Simple**
```md
blocks
├── SingleButton
│   ├── Component.ts
    └── config.ts
```

**Complex**

  i.e. has multiple components, has hooks, or has custom access functions, fields that make sense to be in their own file, etc.
```md
blocks
├── SingleButton
│   ├── access
│   │   └── ...
│   ├── components
│   │   ├── index.ts
│   │   └── ...
│   └── hooks
│   │   └── ...
    └── config.ts
```

### Adding New Blocks Checklist

When creating a new block, you must register it in the following locations:

1. **`src/blocks/RenderBlocks.tsx`** - For standalone page blocks
   - Set `isLayoutBlock={true}` so the block gets its own `container` wrapper
   - If the block has appearance options (background color, alignment and the like), start its fields with `layoutField([...])` so editors find them in one Layout group

2. **`src/components/RichText/index.tsx`** - For blocks used inline within rich text editors
   - Set `isLayoutBlock={false}` to avoid double-wrapping (the RichText component already provides a container)
   - Only add blocks that should be available in Lexical editors

3. **`src/constants/defaults.ts`** - Add the block to the defaults configuration

4. **Type Generation** - automatically done but be sure to include the block in at least one of these:
   - A field with `type: 'blocks'`
   - A `richText` field's `BlocksFeature` configuration
   - This ensures Payload generates TypeScript types for your block

**Why the different `isLayoutBlock` values?**
- Standalone blocks (`RenderBlocks.tsx`) are top-level page layout blocks that need their own container → `isLayoutBlock={true}`
- Inline Lexical blocks (`RichText/index.tsx`) are embedded inside a rich text field that already provides a container → `isLayoutBlock={false}`

### Wide blocks in posts (`breakout`)

A post's text column is capped at `48rem`, which is too narrow for wide blocks like the Observations Widget. Add the `breakout` class (defined in `src/app/(frontend)/globals.css`) to the block's outer element when `isLayoutBlock` is `false` and it widens to the page's `.container`, centered on the text column. It does nothing when the column is already that wide, e.g. on mobile.

`breakout` measures against the nearest ancestor with `@container` (it uses `cqw` units), so the page that renders the rich text has to mark its `.container` with `@container`; the post page does. Without one, `cqw` falls back to the viewport and the block runs edge to edge. Only use it in a column that is centered in its container, not in a half-width column.


### BackgroundColorWrapper

A reusable layout component that wraps content with configurable background colors and container styles. Use this component to maintain consistent spacing and background color application across blocks.

**Props:**
- `backgroundColor` - Tailwind background color class name
- `isLayoutBlock` - Whether the block is a standalone page layout block that needs its own container (`default: false`)
- `containerClassName` - Optional - additional classes for the inner container div
- `outerClassName` - Optional - additional classes for the outer wrapper div

**Spacing:** `blockSpacing(backgroundColor, isLayoutBlock)`, exported beside the wrapper, is the one rule. A layout block with no background color (`hasBackgroundColor` is false for `transparent` and for anything outside the picker's palette) carries `BLOCK_MARGIN` (`my-3 md:my-5`) on its outer div; those margins collapse, so two plain neighbors sit 12px apart on phones and 20px from `md`. A block with any other color, `white` included, carries no margin and instead pads its inner container with `BLOCK_PADDING` (`py-6 md:py-8`), so two colored blocks touch. Inline Lexical blocks get neither (an inline Header keeps its own `py-4`). Blocks that don't use the wrapper call `blockSpacing` themselves, or use `BLOCK_MARGIN` when they never take a background.

**Layout group:** a block with appearance options starts with `layoutField([...])` from `src/fields/layout.ts`, a collapsed "Layout" group at the top of the block that holds the block's appearance options (background color, content alignment, full-width color and the like) and a summary header that lists each setting in field order. Options about what the block shows, such as Media's image size or NAC Media's carousel/grid, stay with the block's other fields. Blocks with no appearance options (Document, Form, Image Link Grid, Observations Widget, Precip Table, Team) don't take one, and neither do Button and Inline Media, which are inline elements. Payload doesn't mount a closed group's fields, so don't rely on an effect inside one; Content's `ColumnLayoutManager` sits outside it to keep the layout matching the column count.

**Usage:**
```tsx
<BackgroundColorWrapper
  backgroundColor={backgroundColor} // Intended for prop from colorPickerField prop
  isLayoutBlock={isLayoutBlock} // Intended for prop from standalone or lexical block declaration
  containerClassName="py-8"
>
  <YourContent />
  ...
</BackgroundColorWrapper>
```

Use this instead of manually creating nested divs with background colors and container classes to ensure consistency across block components.

Not using `BackgroundColorWrapper`
- `DocumentComponent`
- `EmbedLayout`, `HeaderComponent`, `LinkPreview`, `NACMedia`, `Team`, `Document`, `Form`, `Gallery`, `ImageLinkGrid` — same rule via `blockSpacing` / `BLOCK_MARGIN`.


## Theme Preview

A dev-only page at `/{center}/theme-preview` that renders all UI components and semantic colors for a given tenant. Use this to visually verify theme changes across tenants.

- **Not available in production** — gated by `disallowedEnvironments`
- **Location:** `src/app/(frontend)/[center]/theme-preview/page.tsx`

When adding a new shadcn UI component to `src/components/ui/`, add a demo section to the theme preview page to test styling across all tenant themes.

## ButtonLink
Links styled as buttons with built-in analytics tracking. Supports both direct URLs and CMS-driven references.

**Key features:**
- Works with both simple `href` prop and CMS references (pages, posts, built-in pages)
- Automatically resolves internal/external URLs from CMS data
- Built-in Posthog analytics with `button_click` event tracking
- Intended for blocks, rich text editors, or any CMS-driven navigation
- Supports all Button styling options

**Props:**
- `href` - Direct URL (use this OR reference - not both)
- `reference` - CMS reference object (use this OR href - not both)
- `type` - `'internal'` or `'external'` (required if using `reference`)
- `label` - Button text (falls back to reference title or children)
- `newTab` - Opens in new tab
- `url` - CMS custom URL option

**Style props**
- Size: (`sm`, `default`, `lg`, `icon`, `clear`)
- Variants: (`default`, `secondary`, `ghost`, `outline`, `callout`)

**Examples:**
```tsx
// Simple link with direct href
<ButtonLink href="/about" variant="default">
  Learn More
</ButtonLink>

// External link in new tab and external link icon
<ButtonLink href="https://nwac.us" newTab>
  Visit NWAC
  <ExternalLink className="h-3.5 w-3.5 flex-shrink-0 mt-0.5" />
</ButtonLink>

// CMS-driven link (internal page reference)
<ButtonLink
  reference={{ relationTo: 'pages', value: pageData }}
  variant="outline"
  size="lg"
>
  Read More
</ButtonLink>
```

## Testing with Payload Configs

### ESM Transform Support

Payload and its dependencies (`@payloadcms/*`, `@lexical/*`, etc.) ship as ESM, which Jest can't handle by default. `next/jest` hardcodes `/node_modules/` in `transformIgnorePatterns`, preventing ESM packages from being transformed.

Our `jest.config.mjs` overrides this with `addEsmTransformSupport()`, which removes the node_modules ignore pattern so SWC transforms all dependencies. This allows tests to import real block configs, collection fields, and other Payload modules directly.

See [vercel/next.js#35634](https://github.com/vercel/next.js/issues/35634) for background on this issue.

### Raw text imports

`import text from './file.css?raw'` gives the file's contents as a string, bundled at build time so server code needn't read `src/` from disk (it isn't deployed). A rule in `next.config.ts` handles it for webpack; `jest.config.mjs` maps the import to the real file and `__tests__/helpers/rawTextTransform.cjs` turns it into a string, so tests see the same text.

### Prefer real configs over synthetic mocks

When testing functions that depend on block or collection configs, **import the real configs** rather than creating synthetic mock versions. Synthetic configs can silently drift from reality — if a relationship field is renamed or a block's structure changes, tests using mocks will keep passing while the real code breaks. Using real configs means you don't have to remember to update a second copy.

```typescript
// Prefer: import real block configs
import { ContentBlock } from '@/blocks/Content/config'
import { TeamBlock } from '@/blocks/Team/config'

// Avoid: synthetic configs that can drift from reality
const TeamBlock = { slug: 'team', fields: [{ type: 'relationship', name: 'team', relationTo: 'teams' }] }
```

### When you still need mocks

Some modules need mocking because they require a running Payload instance or external services:

- **`payload`** — mock `getPayload` when tests don't need a real database
- **`@payload-config`** — mock with `{}` when module initialization tries to load the config
- **`@payloadcms/richtext-lexical`** — mock `lexicalEditor` and feature functions when the import chain calls them at module scope and they require Payload's runtime context

```typescript
// Mock lexical editor functions that execute at import time
jest.mock('@payloadcms/richtext-lexical', () => ({
  lexicalEditor: () => ({}),
  BlocksFeature: () => ({ key: 'blocks' }),
  // ... other features as needed
}))
```

Only mock what's necessary. If the ESM transform support lets you use the real module, prefer that.
