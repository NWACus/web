# PROTOTYPE: 24-hour weather station summary ("Big Sheet")

Throwaway code. It answers one question and is not meant to be merged: **what should a BTAC-style [24-hour summary of weather station data](https://bridgertetonavalanchecenter.org/24-hour-summary-of-weather-station-data/) look like on AvyWeb, and can SnowObs produce it for every center with no per-center code?**

Three variants of the page, switchable via `?variant=`, on the throwaway route `/weather/stations/summary-prototype`.

## Run it

`pnpm dev`, then open `http://nwac.localhost:<PORT>/weather/stations/summary-prototype` (any seeded tenant works). Nothing links to the route, and it writes nothing: no schema, migration, seed or collection change.

| Param     | Values                                                                          | Default                                            |
| --------- | ------------------------------------------------------------------------------- | -------------------------------------------------- |
| `variant` | `A` Big Sheet, `B` Zone briefing, `C` Three questions                           | `A`                                                |
| `as`      | any AvyWeb center slug, to borrow that center's data inside this tenant's shell | the route's center                                 |
| `window`  | `now` for a trailing 24 hours; omitted for 5 AM to 5 AM                         | 5 AM to 5 AM                                       |
| `date`    | `yyyy-MM-dd`, the center-local day the 5 AM window ends on                      | the newest finished day                            |
| `network` | `all`, or a SnowObs source (`nwac`, `snotel`, `mesowest`)                       | the center's own loggers if it has any, else `all` |
| `view`    | variant A only: `tracker`; omitted for the sheet                                | the sheet                                          |
| `track`   | variant A only: up to 6 `source:stid` keys, comma separated; empty for none     | two wind and two snow stations, picked for you     |
| `range`   | Tracker tab: `48h`, `7d`; omitted for 30 days                                   | 30 days                                            |
| `obs`     | Tracker tab: the id of the avalanche observation to open                        | none                                               |

The floating bar and the left and right arrow keys cycle variants. The dashed strip at the top is prototype chrome: the data-center picker plus the state behind the page (stations reporting, grouping source, SnowObs time and payload, the window in UTC).

## The variants

- **A, Big Sheet, with Snowpack Tracker layered on.** See the next section. The sheet itself is the faithful port: one wide table, BTAC's column groups (Temperatures, Winds, Estimated Precipitation, RH), a header row per zone, grey blocks where a station has no sensor of that kind, sticky station column.
- **B, Zone briefing.** A card per zone: four headline extremes (temperature range, strongest wind, most new snow, most water), then stations down the elevation profile with a low-to-high temperature bar. No horizontal scroll, so it works on a phone.
- **C, Three questions.** Did it snow, did it blow, how warm was it: three ranked lists across the whole center, with zones as a filter instead of a grouping.

## Variant A's layer: snowpacktracker.com

BTAC's [Snowpack Tracker](https://www.snowpacktracker.com/btac/snowpacktracker) is three Bokeh server apps by Inversion Labs: Snowpack Tracker, Storm Tracker and Event Radial Plot. Here they are one **Tracker** tab beside the sheet. Clicking a row in the sheet tracks that station (up to 6), and the tracked stations feed the tab.

One range control drives everything on the tab:

| Range           | Weather panels (left)                                                                                                                                                                                                                                                                                           | Avalanches (right)                |
| --------------- | --------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------------- | --------------------------------- |
| 48 hours        | The reference's Storm Tracker: raw readings, every tracked station overlaid. Air temperature, humidity, wind speed and gust, wind direction, precipitation, snow depth, pressure; a panel appears only when a tracked station has that sensor.                                                                  | Observations from the last 2 days |
| 7 days, 30 days | The reference's Snowpack Tracker: the Big Sheet's daily row for one station per sensor. Danger by elevation band, avalanche events per day, wind speed and direction, new snow / water / depth / settlement, cumulative water over 1, 3, 5 and 10 days, new snow density, air temperature, 24-hour wind totals. | Observations from those days      |

The avalanche side is the reference's Event Radial Plot: observations on an aspect and elevation rose, sized and coloured by destructive size, over a list of the same records. **Clicking a dot opens that observation** in a card under the rose: photos, aspect, elevation, D and R size, trigger, type, problem, crown depth, weak layer, bed surface, slope angle, the observer's comments and who reported it, with a link to its full page. Dots that sit on top of each other open a short chooser first. A list row opens the same card. While a card is open on a daily range, a dark rule marks that avalanche's day on every chart, so the slide can be read against the wind and loading before it. The open observation is in the URL (`obs=`), so a link lands on it.

What the reference has that this does not: seasons back to 1974-75 (30 days ending on the sheet's date instead), sky condition and surface hoar codes (forecaster-entered), the Storm Tracker's zone and elevation filters over every station (tracked stations instead), snow interval boards, and the rose's zone, trigger, type and location filters.

## What the reference is

BTAC's page is an iframe of `view.btjhwxavyproject.com`, a small Vue app over a private JSON feed (`php-api/am_wx.php?action=getday&day=`). It shows 32 hand-picked stations in 4 forecast areas, 5 AM to 5 AM, with a date picker and Previous / Next. The rows are compiled once each morning by BTAC's own pipeline (each carries a `created_at` a few minutes after 5 AM and a hand-set `display_order`).

## Findings

1. **Wind and temperature reproduce from SnowObs almost exactly.** Same day (5 AM Dec 2 to 5 AM Dec 3, 2026), BTAC's sheet against this prototype: Jackson Hole Summit 21/33/21 °F, avg 7 mph SW, 159 mi, peak hour 12 mph at 22:00, gust 17 on BTAC; 20/34/20, 7 SW, 160 mi, 12 at 10 PM, gust 17 here. Mt. Coffin, Deadman, Relay Ridge, Lava and Grouse agree to within 1 unit on every wind and temperature column.
2. **Precipitation does not, and can't be trusted unattended.** Snow depth matches BTAC's. BTAC's new snow, SWE and density do not come from the sensors SnowObs carries (Chief Joseph: 1.0 in / 0.10 in / 10% on BTAC; 1.0 in / 0.00 in here, because a SNOTEL gauge resolves 0.1 in). NWAC's `snow_depth_24h` boards read nonsense early season (Mt. Hood Meadows Base at -148 in, Alpental Mid-Mountain at 33 in on a 14 in snowpack), so the prototype ignores boards and differences total depth.
3. **Unchecked sensors are loudest in the ranked variant.** C puts a faulty reading at the top of a list (a 62 °F spike at Purple Pass, a 215 in depth at Raymer); A and B bury the same value in a row. Whichever variant wins, a ranked view needs plausibility limits first.
4. **A center's tracking list is not a Big Sheet.** BTAC tracks 234 stations in SnowObs and shows 32. NWAC tracks 213, 52 of them its own. About a quarter of any list is silent on a given day. Curation is the missing piece, not data.
5. **Cost is fine.** One center's whole list for 24 hours is 4 batched SnowObs requests, up to 0.6 MB, about a second uncached (BTAC: 549 KB in 1.1 s).
6. **Zone grouping comes free.** BTAC's `alternate_zones` KML yields Tetons, Togwotee, Salt River and Wyoming Ranges and Snake River Range, the same areas its sheet uses. 84 of BTAC's 182 reporting stations fall outside every zone ("Other").

7. **The tracker's wind panels reproduce exactly; its snow panels do not.** Jackson Hole Summit for Dec 1, 2 and 3: average 18 / 15 / 7 mph, gust 42 / 32 / 17, wind run 429 / 357 / 160 mi here against 18 / 15 / 7, 42 / 32 / 17 and 429 / 356 / 159 on snowpacktracker.com. Mid Mountain for the same days: 2 / 3 / 0 in of new snow and 0.2 / 0.4 / 0 in of water there, 0 / 0 / 0 and 0.30 / 0.10 / 0.00 here, and a 165 in depth spike on Dec 1. Their numbers are BTAC's hand-entered study-plot observations.
8. **Danger and avalanche events come from NAC as-is.** The danger grid shows the same pattern as the reference's (the product archive already carries upper / middle / lower per day). The avalanche list returns the slides the reference plots (Greysalt Mountain, Poudre Peak, No Name Face): 12 in the week against their 8. Their default view is backcountry only, which probably accounts for the difference; not checked record by record.
9. **A bad sensor poisons a 30-day chart more than a one-day sheet.** One 180 in spike sets the axis for the month. The suggested stations skip any whose depth is over three times the center's median, which only protects the default.

## Coverage

Checked 2026-12-03 against each center's AFP config and `station/tracking/`. 20 of the 27 AvyWeb centers have a SnowObs token and so get the page with no setup: BTAC 234 tracked stations, NWAC 213, CNFAIC 205, SAC 139, SNFAC 119, FAC 86, WCMAC 68, ESAC 62, PAC 59, WAC 44, CAAC 43, IPAC 43, EWYAIX 38, CBAC 36, COAA 29, SOAIX 25, TAC 24, MWAC 18, MSAC 15, NYSAC 14. Seven have no token and would 404: BAC, DVAC, GNFAC, HAC, HPAC, KPAC, VAC.

## Assumptions

**Which stations**

- The page shows every station on the center's SnowObs tracking list that sent at least one reading in the window. No AvyWeb config, which is what makes it work for every center on day one.
- The network filter stands in for curation. It defaults to the center's own loggers when any reported (only NWAC's do today), otherwise all networks.
- Stations with no reading in the window are listed by name under the table instead of as empty rows.
- A station's zone is the polygon it sits in: the center's alternate zones KML when it has one, otherwise its forecast zones, otherwise "Other". This is the station map's rule, reused.
- Within a zone, stations sort highest first. BTAC's order is hand-set.

**The window**

- The day runs 5 AM to 5 AM in the center's own timezone (ADR 020), as BTAC's does. The hour is a constant; a real version would likely make it a per-center setting.
- Before 5 AM the default is the day that ended yesterday morning. Future dates fall back to the newest finished day.
- "Last 24 hours" is a second mode ending at the top of the current hour, because a reader at 3 PM probably wants that. Which should be the default is open.
- Any past date is offered. SnowObs's retention was not probed.

**The columns**

- Cur: the latest reading in the window's final 3 hours, so a station that died at noon shows no current value.
- Max / Min: over every `air_temp` reading in the window.
- Readings are filed under the hour they end, as the station tables do (13:53 counts as 14:00). 24H Avg Spd is the mean of the hourly means.
- 24H Avg Dir and HHr Dir are speed-weighted vector means. BTAC's method is unknown; the results agree with theirs.
- Total is wind run: the sum of hourly mean speeds, so miles when the center's unit is mph. It is not scaled up when hours are missing; the cell's tooltip says how many of 24 reported.
- HHr is the hour with the highest mean speed; ties go to the earliest hour. It is the column that agrees least with BTAC's (Glory: 9 mph at 2 AM here, 8 mph at 20:00 there), so their hour boundaries probably differ.
- Max Gust is the highest `wind_gust` reading.
- New Snow is the change in total `snow_depth` across the window, floored at zero, each end the median of three readings. Settlement hides some of it and a melt-then-snow day reads low. It is marked with an asterisk everywhere.
- SWE is, in order of preference: the sum of `precip_accum_one_hour` (an hour's highest reading), the change in `precip_accum`, the change in `snow_water_equiv`. It measures water that fell, rain included.
- % is water over new snow, shown only up to 40%, since anything above is rain or noise.
- Depth is the latest `snow_depth`. RH is the latest `relative_humidity` under the Cur rule.
- BTAC's season-total snowfall column is dropped. SnowObs has no such series.
- Units and rounding are whatever the center configured in SnowObs (`units=default`). There is no metric toggle. Elevation is feet.
- Nothing is quality controlled beyond SnowObs's -7999 no-reading code and dropping negative snow depths.

**The Snowpack Tracker layer**

- Tracking is the sheet's row selection. With no `track` in the URL the page suggests two anemometers and two snow stations: the highest in any zone that reported most of the day, and the highest with a snow depth and a gauge.
- A day in the tracker is the same 5 AM to 5 AM window as the sheet, 30 of them ending on the sheet's date. The Storm Tracker's 48 hours end now when the sheet is on its newest day, otherwise at the sheet's 5 AM.
- Settlement is a day's fall in total depth and new snow a day's rise, so a day with both shows only the net. The reference subtracts measured new snow.
- Density is water over new snow as on the sheet, capped at 40%.
- A danger cell for day D is the forecast valid on D, beside the weather for the 24 hours ending 5 AM on D.
- Avalanche events are coloured by destructive size (under D2, D2 to D2.5, D3 and up) instead of crown depth, which most NAC records lack. A record counts its `number` of avalanches. Crown depth is shown as centimetres: Poudre Peak is 60 here and 24 in on the reference, Greysalt Mountain 12 and 5 in.
- Rose dots are spread within their aspect's sector so they don't stack; the spread carries no meaning. A record with no aspect or elevation is only in the list.
- A click opens every dot whose center is within 14 drawing units of the one clicked: one opens directly, several offer a chooser.
- The observation card is built from the list response already on the page, with no second request. Trigger, type, weak layer and bed surface codes are decoded as SWAG codes; an unknown code is shown as it came. The observer's name shows only when the record's `show_name` is set.
- "Open the full observation" goes to the site's own `/observations/avalanches/<id>` page. Under `?as=` the record belongs to another center's site, so the card says so instead of linking.
- Range and open observation are written to the URL in the browser without a server round trip, since their data is already loaded.
- Storm Tracker times are the center's clock. One wind arrow per hour per station.
- Up to 5 pages of 100 avalanche records are read; a busier month would be cut off.

**Scope**

- The page renders per request and caches SnowObs for an hour (a finished day) or a minute (the trailing window).
- `?as=` exists so every center can be judged from one local tenant. It is not a feature. Station links are off when it is in use, since they would point at the wrong site.
- No tests, no error states beyond "no data for this center", no drift links, no nav entry, no print or PDF view (BTAC's app loads pdfmake but exposes no export).

## Open questions for the real thing

1. Curation: a `stationsField()` list like the Precipitation Table block (an editor picks and orders stations), or the tracking list with filters? Finding 4 says a list. A block would also settle where the page lives and what it is called.
2. Should the summary be compiled once at 5 AM and stored, as BTAC's is, or computed on request as here? On request means a past day can change if SnowObs backfills.
3. Is sensor-derived new snow and SWE good enough to publish under a center's name, or should those columns wait for forecaster-entered values?
4. One window for everyone, or a per-center day-end hour?

## Files

- `summary.ts`: pure reduction of one station's timeseries to the columns.
- `loadSummary.ts`: tracking list, batched timeseries fetch, zone classification.
- `SummaryPrototype.client.tsx`: shared controls and the variant switch.
- `LayeredVariantA.tsx`: variant A's two tabs and tracked-station chips.
- `TrackerView.tsx`: the combined Tracker tab: the range, the open observation, and the two columns.
- `tracker.ts`, `tracking.ts`: the layer's data (30 days of daily rows, 48 hours of readings, danger, avalanches) and the suggested stations.
- `SnowpackTrackerView.tsx`, `StormTrackerView.tsx`: the daily and hourly weather panels.
- `AvalanchePanel.tsx`: the rose, the observation card, the pile chooser and the list.
- `chartKit.tsx`: what the charts share.
- `VariantA.tsx`, `VariantB.tsx`, `VariantC.tsx`: the variants. They share formatters (`shared.tsx`), not layout.
- `src/components/PrototypeSwitcher.tsx`: the floating variant bar, hidden in production builds.
- `src/app/(frontend)/[center]/weather/stations/summary-prototype/page.tsx`: the route.
