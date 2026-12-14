# Architecture Decision Records

ADRs capture the context and rationale behind significant architectural choices for AvyWeb — the multi-tenant Next.js + Payload CMS platform that serves the NAC avalanche center websites (NWAC, DVAC, SAC, SNFAC) from a single codebase.

Each record loosely follows the [ADR format](https://adr.github.io/) (Context, Decision, Consequences). Start new records from [`000-template.md`](000-template.md) and give them the next sequential number.

## Index

| ADR                                            | Title                                               | Date       | Status                                              |
| ---------------------------------------------- | --------------------------------------------------- | ---------- | -------------------------------------------------- |
| [001](001-payload-cms.md)                      | Payload CMS                                         | 2025-03-18 | accepted                                           |
| [002](002-sqlite-turso.md)                     | SQLite and Turso                                    | 2025-03-18 | accepted                                           |
| [003](003-observability-tools.md)              | Observability Tools                                 | 2025-03-18 | accepted                                           |
| [004](004-rbac.md)                             | Approach to Role-Based Access Control (RBAC)        | 2025-03-18 | proposed                                           |
| [005](005-collection-relation-blocks.md)       | Collection-Relation Blocks                          | 2025-04-18 | accepted                                           |
| [006](006-semantic-class-names-for-themes.md)  | Using Semantic Class Names for Themes               | 2025-04-30 | accepted                                           |
| [007](007-dynamic-tenants-middleware.md)       | Dynamic Tenant Loading in Middleware                | 2025-07-23 | accepted                                           |
| [007](007-persistent-envs-and-file-storage.md) | Persistent Environments Setup and File Storage      | 2025-07-17 | proposed                                           |
| [008](008-edge-config-tenant-lookup.md)        | Edge Config Tenant Lookup                           | 2025-07-26 | superseded by [013](013-hardcoded-tenant-lookup.md) |
| [009](009-built-in-pages.md)                   | Truth behind Built-In Pages                         | 2025-09-20 | accepted                                           |
| [010](010-remove-multi-tenant-plugin.md)       | Removal of Multi-Tenant Plugin dependency           | 2025-10-06 | accepted                                           |
| [011](011-incremental-static-regeneration.md)  | ISR (Incremental Static Regeneration)               | 2025-10-09 | accepted (amended 2026-12-01)                      |
| [012](012-non-rbac-access-patterns.md)         | Moving from pure RBAC to a hybrid permission model  | 2025-11-02 | accepted                                           |
| [013](013-hardcoded-tenant-lookup.md)          | Hardcoded Tenant Lookup                             | 2026-01-22 | accepted                                           |
| [014](014-built-in-pages-drive-navigation.md)  | Built-in pages drive navigation (at provision-time) | 2026-05-04 | accepted                                           |
| [015](015-national-course-catalog.md)          | National course catalog                             | 2026-06-16 | accepted                                           |
| [016](016-per-tenant-globals-as-unique-tenant-collections.md) | Per-tenant "globals" are unique-tenant collections | 2026-06-16 | accepted                          |
| [017](017-form-embeds-in-page.md)              | Form embeds render in the page                      | 2026-09-01 | accepted                                           |
| [018](018-forecast-glossary.md)                | Forecast glossary (national collection, client-side marking) | 2026-06-22 | accepted (amended 2026-09-24)             |
| [019](019-native-product-page-architecture.md) | Native product page architecture (model + source adapters) | 2026-08-11 | accepted                                  |
| [020](020-center-timezone-is-a-hardcoded-fact.md) | Center timezone is a hardcoded fact; AvyWeb owns AFP-derived values | 2026-09-14 | accepted                          |
| [021](021-weather-station-pages.md) | Weather Station pages | 2026-09-18 | proposed                          |
| [022](022-shared-content.md)                   | Shared Content: no owning Tenant, written by Global Role, readable by every center | 2026-09-21 | accepted           |
| [023](023-document-upload-restrictions.md)      | Document upload restrictions and response headers   | 2026-10-15 | accepted                                           |
| [024](024-info-exchange-derived-from-nac-platforms.md) | Info exchanges are derived from NAC platforms, not stored on the tenant | 2026-09-29 | accepted |
| [025](025-admin-served-only-from-the-apex.md)  | Admin is served only from the apex                  | 2026-10-22 | accepted                                           |
| [026](026-tenant-scoped-media-folders.md)      | Tenant-scoped Media folders                         | 2026-10-19 | accepted                                           |
| [027](027-integrations.md) | Integrations: pull-only Syncs on Payload Jobs, with per-center credentials in the database | 2026-12-10 | accepted |

> **Note:** there are two ADRs numbered `007` ([dynamic tenant middleware](007-dynamic-tenants-middleware.md) and [persistent environments](007-persistent-envs-and-file-storage.md)). The number was reused by accident; both are kept as-is to preserve their stable filenames and any existing links. New ADRs should continue from `028`.

## Related reading

These decisions are expanded on in the topic docs:

- RBAC and the hybrid permission model → [004](004-rbac.md), [012](012-non-rbac-access-patterns.md), [022](022-shared-content.md), [026](026-tenant-scoped-media-folders.md)
- Tenant resolution → [007](007-dynamic-tenants-middleware.md), [008](008-edge-config-tenant-lookup.md), [013](013-hardcoded-tenant-lookup.md), [020](020-center-timezone-is-a-hardcoded-fact.md), [025](025-admin-served-only-from-the-apex.md)
- ISR / revalidation → [011](011-incremental-static-regeneration.md) and [`../revalidation.md`](../revalidation.md)
- Built-in pages & navigation → [009](009-built-in-pages.md), [014](014-built-in-pages-drive-navigation.md)
- Integrations with a center's own outside systems → [027](027-integrations.md)
- Upstream-owned data (AFP, NAC, SnowObs) → [014](014-built-in-pages-drive-navigation.md), [020](020-center-timezone-is-a-hardcoded-fact.md), [021](021-weather-station-pages.md), [024](024-info-exchange-derived-from-nac-platforms.md)
