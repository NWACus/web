# Traffic recipes

How many visits a center's site or a page gets, when, and where they come from. Use the placeholders and center filter from [QUERIES.md](../QUERIES.md), plus `<TZ>`: the center's `timezone` from `src/utilities/tenancy/avalancheCenters.ts`, as `'America/Los_Angeles'`.

## The admin page comes first

The admin Web Analytics page (`/admin/analytics`, described in `docs/admin-analytics.md`) already answers the standard traffic questions for one center and any date range: visitors, visits and page views against a baseline, a trend, top pages, entry and exit pages, referrers, channels, locations, devices, sponsors, 404s and dead clicks.

- **When the question is one of those panels**, tell the user the page answers it, with the range to pick. Build a report only if they still want one, for example to add context or for a reader without admin access.
- **When a report needs one of those numbers**, start from the panel's query in `src/services/posthog/centerAnalyticsQueries.ts` (`overviewCountsQuery`, `overviewVisitsQuery`, `timeseriesQuery`, `breakdownQuery` with its `BREAKDOWNS` map, `sponsorsQuery`, `notFoundQuery`, `deadClicksQuery`), so the report agrees with the page. Fill its `{center}`, `{hosts}`, `{timezone}`, `{start}` and `{end}` placeholders by hand.

The admin page counts days in the center's timezone, and PostHog in UTC, so a single day's total can differ between the two; whole ranges match.

## A page over time

Visits and page views for one page by week, Monday to Sunday in the center's timezone. Use `toDate(...)` for days or `toStartOfMonth(...)` for months.

```sql
SELECT
    toString(toStartOfWeek(toTimeZone(timestamp, <TZ>), 1)) AS week,
    uniq($session_id) AS visits,
    count() AS pageviews
FROM events
WHERE event = '$pageview'
    AND timestamp >= toDateTime(<START>) AND timestamp < toDateTime(<END>)
    AND properties.$pathname = <PAGE>
    AND <FILTER>
GROUP BY week
ORDER BY week
```

The first and last weeks are partial unless the window starts on a Monday and ends on a Sunday. Draw them grey in the template's trend chart, or trim the window to whole weeks.

## How visitors arrived at a page

Visits that started on `<PAGE>`, by PostHog's channel: Direct, Organic Search, Referral, Organic Social, AI, Email and others. For the sites behind Referral, replace the label with `properties.$referring_domain` and add `AND coalesce(properties.$referring_domain, '') NOT IN (<the center's hosts>)`.

```sql
SELECT coalesce(nullIf(session.$channel_type, ''), 'Unknown') AS channel, uniq($session_id) AS visits
FROM events
WHERE event = '$pageview'
    AND timestamp >= toDateTime(<START>) AND timestamp < toDateTime(<END>)
    AND session.$entry_pathname = <PAGE>
    AND properties.$pathname = <PAGE>
    AND <FILTER>
GROUP BY channel
ORDER BY visits DESC
```

## Before and after a change

Whether a change, such as a new quick link or a moved menu item, changed how many visits reach a page. Traffic swings with the season and the weather far more than with any change to the site, so compare the page's **share** of all visits, not its count. Set `<CHANGE>` to the change's UTC timestamp, taken from the CMS (the document's versions or `updatedAt`), and use whole weeks on each side so both have the same weekdays.

```sql
SELECT
    if(timestamp < toDateTime(<CHANGE>), 'before', 'after') AS period,
    uniq($session_id) AS visits,
    uniqIf($session_id, properties.$pathname = <PAGE>) AS page_visits,
    round(page_visits / visits * 100, 1) AS page_share_pct
FROM events
WHERE event = '$pageview'
    AND timestamp >= toDateTime(<START>) AND timestamp < toDateTime(<END>)
    AND <FILTER>
GROUP BY period
ORDER BY period DESC
```

A storm or the season opening inside either window can still move the share, since what visitors come for changes with conditions. Name any such event in the report.
