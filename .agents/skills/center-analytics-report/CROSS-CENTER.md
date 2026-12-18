# Cross-center reports

Read this when the question covers more than one center. The steps in [SKILL.md](SKILL.md) still apply; this file adds which centers to include, the filter, how to compare fairly, and who the report is for. Keep the working files in `.context/reports/centers-<topic>/`.

## Which centers

Compare AvyWeb sites with each other. The PostHog project also receives page views from the NAC widgets on other centers' own websites (`source = 'nationalavalanchecenter/afp-public-widgets'`), but those cover only the pages with a widget, so they don't compare with a whole AvyWeb site. Compare widget sites only with each other, and only on their widget pages.

Find the centers with AvyWeb traffic in the window with the recipe below. Leave out a center with under about 100 visits in the window, since a handful of visits swings its percentages, and name it in the method section.

## The filter

```sql
properties.source = 'nwacus/web'
AND coalesce(properties.center, '') != ''
AND coalesce(properties.environment, '') NOT IN ('preview', 'development')
AND NOT startsWith(coalesce(properties.$pathname, ''), '/admin')
AND NOT coalesce(properties.$virt_is_bot, false)
```

The recipes below write it as `<CROSS_CENTER_FILTER>`. Label each event by `properties.center`. The few AvyWeb page views with no center, mostly the avy-fx.org landing site, drop out. AvyWeb events carry `source` from 2026-11-10. For an earlier window, label by host instead: a `multiIf` over each center's hosts, built as `centerHosts()` in `src/services/posthog/centerAnalyticsQueries.ts` builds them.

## Comparison recipe

Visits per center, with the share on phones and the share that landed on the homepage. Swap in the shares the question needs; the per-visit shape stays the same.

```sql
WITH per_visit AS (
    SELECT
        $session_id AS sid,
        any(properties.center) AS center,
        any(properties.$device_type) AS device,
        argMin(properties.$pathname, timestamp) AS landing
    FROM events
    WHERE event = '$pageview'
        AND timestamp >= toDateTime(<START>) AND timestamp < toDateTime(<END>)
        AND <CROSS_CENTER_FILTER>
        AND coalesce($session_id, '') != ''
    GROUP BY sid
)
SELECT
    center,
    count() AS visits,
    round(countIf(device = 'Mobile') / count() * 100, 1) AS phone_pct,
    round(countIf(landing = '/') / count() * 100, 1) AS landed_on_homepage_pct
FROM per_visit
GROUP BY center
HAVING visits >= 100
ORDER BY visits DESC
```

Any recipe in [recipes/](recipes/) runs across centers the same way: replace `<FILTER>` with the filter above and add `center` to the `SELECT` and `GROUP BY`.

## Comparing fairly

- **Compare percentages and medians, never counts.** Centers differ several times over in size, so counts only rank them by size.
- **Group pages the same way for every center.** Centers name and arrange their pages differently, so map each center's paths into shared groups (homepage, zone forecasts, weather, observations, events, donate) with one `multiIf`, and check each center's navigation in the CMS for paths the groups miss.
- **Note what differed between the sites in the window**: a popup running, a missing quick link, a different danger map. Step 2's CMS check covers each center.
- **Use whole weeks.** The window is in UTC, so a day covers different local hours for each center; whole weeks even that out.

## Who it is for

A cross-center report is for the Avy team. Showing one center's numbers to another center is the user's decision, so when giving the link, say which centers the report names and that sharing it outside the Avy team shows each of them the others' numbers. To give a center its own numbers, build a single-center report from the same queries.
