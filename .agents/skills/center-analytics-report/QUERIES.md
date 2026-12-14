# Center report queries

The filter, definitions and checks every report needs, for the PostHog MCP's `execute-sql` tool in the "Avy" project. Recipes for particular questions are in their own files:

- [recipes/traffic.md](recipes/traffic.md): how many visits a site or page gets, when, and where they come from.
- [recipes/journeys.md](recipes/journeys.md): where visitors go from a page, how they get there, how far they scroll, and what gets in the way.
- [CROSS-CENTER.md](CROSS-CENTER.md): comparing centers.

Every recipe was checked against live data in December 2026. Substitute:

- `<FILTER>`: the center filter below.
- `<START>` and `<END>`: UTC timestamps, as `'2026-11-14 00:00:00'`.
- `<PAGE>`: a page's path, as `'/'`.

## The center filter

Match one center exactly as the admin Web Analytics page does: `CENTER_FILTER` and `centerHosts()` in `src/services/posthog/centerAnalyticsQueries.ts` are the source of truth. Written out for NWAC:

```sql
(properties.center = 'NWAC' OR properties.$host IN ('nwac.us', 'www.nwac.us', 'nwac.avy-fx.org'))
AND coalesce(properties.environment, '') NOT IN ('preview', 'development')
AND NOT startsWith(coalesce(properties.$pathname, ''), '/admin')
AND NOT coalesce(properties.$virt_is_bot, false)
```

`center` is the slug in capitals. The hosts are the center's `customDomain` from `src/utilities/tenancy/avalancheCenters.ts`, bare and with `www.`, plus `<slug>.avy-fx.org`. Add `AND coalesce($session_id, '') != ''` to every query that groups by session.

**Measure the AvyWeb site alone** by adding `AND properties.source = 'nwacus/web'`. The same PostHog project receives page views from the NAC widgets on centers' own websites, tagged `source = 'nationalavalanchecenter/afp-public-widgets'` with the same `center`, and `CENTER_FILTER` lets them through: for SAC that adds the forecast pages of its archive site. AvyWeb events carry `source` from 2026-11-10; for earlier dates, match the center's hosts alone instead of `center`. Say in the method section which you did, since the admin page's numbers include the widget pages.

## Definitions

- **Visit**: a PostHog session. It ends after 30 minutes without activity, and every tab open in that time shares it.
- **Page view**: a `$pageview` event. Reloads count again.
- **Landing page**: the visit's first page view, also on the session as `session.$entry_pathname`.

## Event sources

Custom events come from two places; find the current list with `grep -rn "capture(" src`.

- **This repo**, through `useAnalytics()` in `src/utilities/useAnalytics.ts`: `navigation_click` (header menus, `RenderNavLink`), `home_page_quick_links` (`QuickLinkButton`), `button_click`, `sponsor_click`, `breadcrumb_click` and others.
- **The NAC widgets** embedded in AvyWeb pages, forwarded by `src/utilities/widgetPostHogClient.ts` with `host_source = 'nwacus/web'`: `forecast_zone_clicked` and `forecast_zone_hovered` (the danger map), `widget_loaded`, `map_load_timed_out`, `forecast_viewed`.

Everything else is PostHog autocapture: `$autocapture` clicks with an `elements_chain`, `$dead_click`, and the scroll properties on `$pageview` and `$pageleave`.

## Checks before querying

### Event inventory

What fires on a page, so you know what you can measure.

```sql
SELECT event, count() AS events, count(DISTINCT $session_id) AS visits
FROM events
WHERE timestamp >= toDateTime(<START>) AND timestamp < toDateTime(<END>)
    AND properties.$pathname = <PAGE>
    AND <FILTER>
GROUP BY event
ORDER BY events DESC
```

### Daily coverage

Run this for every event a metric depends on. An event that started partway through the window, or a popup that ran on only some days, needs its own narrower window.

```sql
SELECT toDate(timestamp) AS day, count() AS events
FROM events
WHERE event = 'map_load_timed_out'
    AND timestamp >= toDateTime(<START>) AND timestamp < toDateTime(<END>)
    AND properties.$pathname = <PAGE>
    AND <FILTER>
GROUP BY day
ORDER BY day
```

## Adding a recipe

When you write a query the recipe files don't cover and a later report could reuse it, add it to the file it fits, or to a new file listed at the top of this one. Give it a heading, a line on what it measures and any traps, and the query with placeholders. Put the change in a pull request, so the next person's report starts from it.

## Gotchas

- **`argMinIf`, `minIf` and `maxIf` return NULL when nothing matches**, and a NULL slips past `!= ''`. Wrap them in `coalesce` before comparing.
- **Queries stop at 10 seconds.** Scanning `events` costs about 1.5 seconds per 10 days of range, so keep windows near 30 days, select only the columns you need, and aggregate in SQL. The `sessions` table answers in about a second at any range, but has no bot flag.
- **`properties` as a whole column can't be filtered or selected in a calculation**; name the property, as `properties.$current_url`.
- **Tablets are under 2% of visits**; leave them out of device comparisons and say so in the method section.
