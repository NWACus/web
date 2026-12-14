# Center report queries

HogQL recipes for the PostHog MCP's `execute-sql` tool, in the "Avy" project. Each was checked against NWAC homepage data in December 2026. Substitute:

- `<FILTER>`: the center filter below.
- `<START>` and `<END>`: UTC timestamps, as `'2026-11-14 00:00:00'`.
- `<PAGE>`: the landing page's path, as `'/'`.
- `<POPUP_START>` and `<POPUP_END>`: the days a popup ran, in the popup recipe.

## The center filter

Match one center exactly as the admin Web Analytics page does: `CENTER_FILTER` and `centerHosts()` in `src/services/posthog/centerAnalyticsQueries.ts` are the source of truth. Written out for NWAC:

```sql
(properties.center = 'NWAC' OR properties.$host IN ('nwac.us', 'www.nwac.us', 'nwac.avy-fx.org'))
AND coalesce(properties.environment, '') NOT IN ('preview', 'development')
AND NOT startsWith(coalesce(properties.$pathname, ''), '/admin')
AND NOT coalesce(properties.$virt_is_bot, false)
```

`center` is the slug in capitals. The hosts are the center's `customDomain` from `src/utilities/tenancy/avalancheCenters.ts`, bare and with `www.`, plus `<slug>.avy-fx.org`. Add `AND coalesce($session_id, '') != ''` to every query that groups by session.

## Definitions

- **Visit**: a PostHog session. It ends after 30 minutes without activity, and every tab open in that time shares it.
- **Landing on a page**: the visit's first `$pageview` has that `$pathname`.
- **Next pages**: the visit's later page views, with repeat loads of the same path skipped.
- **Route**: the last click recorded on the landing page from 30 seconds before to 2 seconds after the next page loaded. A custom event beats the autocapture of the same click.

## Event sources

Custom events come from two places; find the current list with `grep -rn "capture(" src`.

- **This repo**, through `useAnalytics()` in `src/utilities/useAnalytics.ts`: `navigation_click` (header menus, `RenderNavLink`), `home_page_quick_links` (`QuickLinkButton`), `button_click`, `sponsor_click`, `breadcrumb_click` and others.
- **The NAC widgets**, forwarded by `src/utilities/widgetPostHogClient.ts`: `forecast_zone_clicked` and `forecast_zone_hovered` (the danger map), `widget_loaded`, `map_load_timed_out`, `forecast_viewed`.

Everything else is PostHog autocapture: `$autocapture` clicks with an `elements_chain`, `$dead_click`, and the scroll properties on `$pageview` and `$pageleave`. Some recipes find an element by its Tailwind classes in `elements_chain`. Before using one, confirm the classes still exist in the file named beside it, since a restyle silently breaks the match.

## Recipes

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

### Next pages

The second and third page of every visit that landed on `<PAGE>`, for the flow diagram and the top-pages list. Group the paths into the page names the center uses (zone forecasts, the stations list, single stations) in a final `multiIf`.

```sql
WITH per_visit AS (
    SELECT
        $session_id AS sid,
        arrayMap(x -> x.2, arraySort(x -> x.1, groupArray(tuple(timestamp, coalesce(properties.$pathname, ''))))) AS paths
    FROM events
    WHERE event = '$pageview'
        AND timestamp >= toDateTime(<START>) AND timestamp < toDateTime(<END>)
        AND <FILTER>
        AND coalesce($session_id, '') != ''
    GROUP BY sid
),
-- Drop repeat loads of the same path
deduped AS (
    SELECT arrayFilter((p, i) -> i = 1 OR p != paths[i - 1], paths, arrayEnumerate(paths)) AS seq
    FROM per_visit
)
SELECT
    if(length(seq) >= 2, seq[2], '(left the site)') AS second_page,
    if(length(seq) >= 3, seq[3], '(left the site)') AS third_page,
    count() AS visits
FROM deduped
WHERE seq[1] = <PAGE>
GROUP BY second_page, third_page
ORDER BY visits DESC
LIMIT 300
```

### Route to the next page

How visitors left the homepage: the danger map, the site menu, a quick link, another link, or no recorded click. The event list fits the homepage; adapt it to the page's own clicks.

```sql
WITH per_visit AS (
    SELECT
        $session_id AS sid,
        any(properties.$device_type) AS device,
        argMinIf(properties.$pathname, timestamp, event = '$pageview') AS landing,
        minIf(timestamp, event = '$pageview' AND properties.$pathname != <PAGE>) AS second_at,
        coalesce(argMinIf(properties.$pathname, timestamp, event = '$pageview' AND properties.$pathname != <PAGE>), '') AS second_path,
        groupArrayIf(
            tuple(
                timestamp,
                multiIf(
                    event = 'forecast_zone_clicked', 'map',
                    event = 'navigation_click', 'menu',
                    event = 'home_page_quick_links', 'quick links',
                    event != '$autocapture', 'other link',
                    elements_chain ILIKE '%mapboxgl-canvas%', 'map',
                    -- an autocaptured click on, or inside, an <a>
                    match(elements_chain, '(^|;)a[.:]'), 'other link',
                    ''),
                if(event = '$autocapture', 0, 1)),
            properties.$pathname = <PAGE> AND event != '$pageview'
        ) AS clicks
    FROM events
    WHERE timestamp >= toDateTime(<START>) AND timestamp < toDateTime(<END>)
        AND event IN ('$pageview', '$autocapture', 'forecast_zone_clicked', 'navigation_click', 'home_page_quick_links', 'button_click', 'sponsor_click', 'breadcrumb_click')
        AND <FILTER>
        AND coalesce($session_id, '') != ''
    GROUP BY sid
    HAVING landing = <PAGE>
),
routed AS (
    SELECT device, second_path,
        arrayFilter(c -> c.2 != '' AND dateDiff('second', c.1, second_at) BETWEEN -2 AND 30, clicks) AS recent
    FROM per_visit
)
SELECT
    multiIf(second_path = '', 'no second page', length(recent) = 0, 'no click recorded',
        -- latest click wins; within 3 s a custom event beats autocapture of the same click
        arraySort(c -> tuple(intDiv(toUnixTimestamp(c.1), 3), c.3), recent)[-1].2) AS route,
    count() AS visits,
    countIf(device = 'Mobile') AS mobile,
    countIf(device = 'Desktop') AS desktop
FROM routed
GROUP BY route
ORDER BY visits DESC
```

Add `second_path` to the `GROUP BY` for the route-by-destination table.

### Scroll depth

posthog-js puts the previous page view's scroll on the next `$pageview` or `$pageleave`. `max_content_percentage` counts the screen itself, so a tall desktop screen "reaches" 25% without scrolling. Pair this with the route recipe split by `$prev_pageview_max_scroll = 0` to show how scrolling changes the route.

```sql
SELECT
    properties.$device_type AS device,
    count() AS views,
    round(countIf(toFloat(properties.$prev_pageview_max_scroll) = 0) / count() * 100, 1) AS never_scrolled_pct,
    round(quantile(0.5)(toFloat(properties.$prev_pageview_max_content_percentage)), 2) AS median_content_seen,
    round(countIf(toFloat(properties.$prev_pageview_max_content_percentage) >= 0.5) / count() * 100, 1) AS reached_half_pct,
    round(countIf(toFloat(properties.$prev_pageview_max_content_percentage) >= 0.98) / count() * 100, 1) AS reached_bottom_pct
FROM events
WHERE event IN ('$pageview', '$pageleave')
    AND timestamp >= toDateTime(<START>) AND timestamp < toDateTime(<END>)
    AND properties.$prev_pageview_pathname = <PAGE>
    AND properties.$device_type IN ('Mobile', 'Desktop')
    AND <FILTER>
GROUP BY device
```

### Phone menu effort

Time and section expands from opening the phone menu to choosing a page. The menu button is the `DialogTrigger` in `src/components/Header/MobileNav.client.tsx`; section headings are the accordion triggers in `src/components/ui/accordion.tsx`, whose `aria-expanded` records the state before the tap.

```sql
WITH per_visit AS (
    SELECT
        $session_id AS sid,
        argMinIf(properties.$pathname, timestamp, event = '$pageview') AS landing,
        minIf(timestamp, event = '$pageview' AND properties.$pathname != <PAGE>) AS second_at,
        coalesce(argMinIf(properties.$pathname, timestamp, event = '$pageview' AND properties.$pathname != <PAGE>), '') AS second_path,
        maxIf(timestamp, event = 'navigation_click' AND properties.$pathname = <PAGE>) AS nav_click_at,
        groupArrayIf(timestamp, event = '$autocapture' AND properties.$pathname = <PAGE> AND elements_chain ILIKE '%button.col-start-1.justify-self-start.p-2%') AS menu_button_taps,
        groupArrayIf(timestamp, event = '$autocapture' AND properties.$pathname = <PAGE> AND elements_chain ILIKE '%[&[data-state=open]>svg]:rotate-180%' AND elements_chain ILIKE '%aria-expanded="false"%') AS expand_taps
    FROM events
    WHERE timestamp >= toDateTime(<START>) AND timestamp < toDateTime(<END>)
        AND event IN ('$pageview', '$autocapture', 'navigation_click')
        AND properties.$device_type = 'Mobile'
        AND <FILTER>
        AND coalesce($session_id, '') != ''
    GROUP BY sid
    HAVING landing = <PAGE> AND second_path != ''
),
trips AS (
    SELECT second_path, nav_click_at,
        arrayMax(arrayFilter(t -> t <= nav_click_at, menu_button_taps)) AS opened_at,
        length(arrayFilter(t -> t >= opened_at AND t <= nav_click_at, expand_taps)) AS expands
    FROM per_visit
    WHERE dateDiff('second', nav_click_at, second_at) BETWEEN -2 AND 30
        AND length(arrayFilter(t -> t <= nav_click_at, menu_button_taps)) > 0
)
SELECT second_path, count() AS trips,
    quantile(0.5)(dateDiff('second', opened_at, nav_click_at)) AS median_s,
    quantile(0.75)(dateDiff('second', opened_at, nav_click_at)) AS p75_s,
    countIf(expands = 1) AS one_expand,
    countIf(expands = 2) AS two_expands,
    countIf(expands >= 3) AS three_plus
FROM trips
GROUP BY second_path
ORDER BY trips DESC
```

### Popups

If `announcement_popup_shown` and `announcement_popup_dismissed` appear in the event inventory, use them: they record every popup and how it was closed. Until then, the only trace is a click on the dialog's close button, the `DialogPrimitive.Close` in `src/components/ui/dialog.tsx`. Closing by tapping outside or pressing Escape isn't recorded, so treat these counts as a floor.

Find the days a popup ran (cross-check the announcement's `startDate` and `endDate` in the CMS), then compare visits that closed it with those that didn't, on those days only:

```sql
WITH per_visit AS (
    SELECT
        $session_id AS sid,
        any(properties.$device_type) AS device,
        minIf(timestamp, event = '$pageview') AS start_at,
        argMinIf(properties.$pathname, timestamp, event = '$pageview') AS landing,
        minIf(timestamp, event = '$pageview' AND properties.$pathname != <PAGE>) AS second_at,
        coalesce(argMinIf(properties.$pathname, timestamp, event = '$pageview' AND properties.$pathname != <PAGE>), '') AS second_path,
        countIf(event = '$autocapture' AND properties.$pathname = <PAGE> AND elements_chain ILIKE '%right-4.ring-offset-background.rounded-sm.top-4%') AS closes,
        minIf(timestamp, event = '$autocapture' AND properties.$pathname = <PAGE> AND elements_chain ILIKE '%right-4.ring-offset-background.rounded-sm.top-4%') AS close_at
    FROM events
    WHERE timestamp >= toDateTime(<POPUP_START>) AND timestamp < toDateTime(<POPUP_END>)
        AND event IN ('$pageview', '$autocapture')
        AND <FILTER>
        AND coalesce($session_id, '') != ''
    GROUP BY sid
    HAVING landing = <PAGE>
)
SELECT
    device,
    closes > 0 AND (second_path = '' OR close_at <= second_at) AS closed_popup,
    count() AS visits,
    round(countIf(second_path = '') / count() * 100, 1) AS no_second_page_pct,
    quantileIf(0.5)(dateDiff('second', start_at, second_at), second_path != '') AS median_s_to_next_page
FROM per_visit
WHERE device IN ('Mobile', 'Desktop')
GROUP BY device, closed_popup
ORDER BY device, closed_popup
```

Who sees a popup depends on its display frequency, so the two groups differ before the popup appears. Report the time difference as the popup's likely cost, and any difference in destination as association.

### Outside links

```sql
SELECT domain(properties.$external_click_url) AS site, count(DISTINCT $session_id) AS visits
FROM events
WHERE event = '$autocapture'
    AND timestamp >= toDateTime(<START>) AND timestamp < toDateTime(<END>)
    AND properties.$pathname = <PAGE>
    AND coalesce(properties.$external_click_url, '') != ''
    AND <FILTER>
GROUP BY site
ORDER BY visits DESC
LIMIT 15
```

## Gotchas

- **`argMinIf`, `minIf` and `maxIf` return NULL when nothing matches**, and a NULL slips past `!= ''`. Wrap them in `coalesce` before comparing.
- **Queries stop at 10 seconds.** Scanning `events` costs about 1.5 seconds per 10 days of range, so keep windows near 30 days, select only the columns you need, and aggregate in SQL.
- **`properties` as a whole column can't be filtered or selected in a calculation**; name the property, as `properties.$current_url`.
- **Several tabs share one visit**, so a visit's "second page" can come from another tab. It shows up as a few impossible routes, such as a map click leading to a weather page.
- **The `query-paths` tool's conversion times are inflated** by open tabs and reloads; use its paths, not its times.
- **Tablets are under 2% of visits**; leave them out of device comparisons and say so in the method section.
