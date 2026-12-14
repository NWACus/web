---
name: center-analytics-report
description: Build a one-off PostHog report on how avalanche centers' visitors use their AvyWeb sites (traffic, where visitors go from a page, what helps or gets in their way, or a comparison across centers) and publish it as an Avy-branded Claude artifact opened from a link. Use when asked to analyze one or more centers' visitors or a page's usage in PostHog, to make a report for a center or the Avy team, or to revise a published report.
---

# Center analytics report

A **center report** answers one question about how visitors use a center's AvyWeb site, with PostHog data, as a page its readers open from a link. A **cross-center report** answers it for several centers side by side. Both are snapshots: fixed dates, no live data. Their readers are center staff or the Avy team, not engineers.

Keep each report's working files in `.context/reports/<center>-<topic>/`, which git ignores: reports hold center traffic data, and this repository is public.

- `index.html`: the report.
- `queries.sql`: the question, the window, and every query you ran with its result.
- `artifact.json`: the published artifact's `slug`, `version` and `url`.

Whoever revises the report later starts from these three files.

The work needs three sets of MCP tools: PostHog (the "Avy" project), `avyweb-payload-prod` (set up as in `CLAUDE.md`), and `claude-artifacts` (the Claude desktop app or claude.ai). If PostHog or Payload is missing, tell the user which one before starting. Without `claude-artifacts`, stop after step 6 and hand over `index.html`.

## Steps

### 1. Pin the question

Write at the top of `queries.sql`: the question in one sentence, the centers it covers, and the window as UTC timestamps (`2026-11-14 00:00:00` to `2026-12-15 00:00:00`). PostHog's project timezone is UTC. Default to the last 30 days.

- **Several centers:** read [CROSS-CENTER.md](CROSS-CENTER.md) now.
- **A standard traffic question** (how many visitors, top pages, referrers, devices for one center): the admin Web Analytics page may already answer it. See the top of [recipes/traffic.md](recipes/traffic.md) before building anything.

Done when the question, the centers and the window are written.

### 2. Learn what visitors saw

Read the pages the question covers as they were during the window, for each center:

- **The CMS**, through the `avyweb-payload-prod` MCP tools: the center's home page (quick links, highlighted content, layout blocks), its navigation, and its announcements. Popups and banners carry `startDate` and `endDate`.
- **The code** that renders those pages under `src/`: what sits above the fold on a phone versus a desktop, and which clicks send a custom event (`grep -rn "capture(" src`).

Done when you can list what a visitor could click on those pages, and every change inside the window, such as a popup starting or a quick link being swapped.

### 3. Check event coverage

Run the inventory and daily-coverage checks in [QUERIES.md](QUERIES.md). Done when every event you plan to use has counts on every day of the window, or you have narrowed that metric to the days it ran. A rate averaged over days when the thing being measured didn't exist is the most common wrong number in these reports.

### 4. Query

Use the filter and definitions in [QUERIES.md](QUERIES.md), and start from the recipe file that fits the question:

- [recipes/traffic.md](recipes/traffic.md): how many visits, when, from where, and before and after a change.
- [recipes/journeys.md](recipes/journeys.md): where visitors go from a page, how they get there, how far they scroll, and what gets in the way.
- [CROSS-CENTER.md](CROSS-CENTER.md): the same questions compared across centers.

For a question none of them covers, write the query from the definitions, and add it as a recipe as [QUERIES.md](QUERIES.md) describes. Map the center's URLs to the page groups its readers know, and append each query and its result to `queries.sql`. Done when every number you plan to show traces to a query in that file, along with the number it is a share of.

### 5. Write the report

Copy [template.html](template.html) to `index.html`, then inline the logo:

```bash
python3 -c "import base64,pathlib,sys; p=pathlib.Path(sys.argv[1]); icon=base64.b64encode(pathlib.Path('.agents/skills/center-analytics-report/avy-icon.png').read_bytes()).decode(); p.write_text(p.read_text().replace('__AVY_ICON__', icon))" .context/reports/<dir>/index.html
```

Fill it following "Writing the report" below, and delete the components the report doesn't use. Done when `grep -n "TODO\|__AVY_ICON__" index.html` prints nothing.

### 6. Look at it

Open `index.html` in a browser at a desktop width and a phone width, in light and dark mode. Done when no text overflows, wraps badly or overlaps a chart, and the console shows no errors apart from blocked font requests.

### 7. Publish

Publish `index.html` as `index.html` with the `claude-artifacts` MCP `publish_files` tool, with a title like "NWAC homepage journey" and the icon `chart`. Write the returned `slug`, `version` and `url` to `artifact.json`, and give the user the link.

The artifact starts private to whoever published it, and these tools can't change that. End by telling the user how to share it: open the link on claude.ai and use the artifact's share menu to either invite the readers by email, or turn on a link anyone can open. Inviting named people keeps the center's numbers off a forwardable link; a public link suits a report meant to be passed around. Either way works for people outside the Avy organization, once claude.ai has reviewed the published page for outside sharing. A cross-center report adds the caution in [CROSS-CENTER.md](CROSS-CENTER.md).

### Revising a published report

Re-query what the feedback needs, edit `index.html`, and repeat step 6. Then call `get_artifact` for the live `version` and its `read` mode, and republish to the same `slug` with that `base_version`. If `read` is `users`, `org` or `public`, the report is shared: pass it as `shared_live` (with `artifact_title` too when it's `public`). Save the new version to `artifact.json`.

The link stays the same, but people it was shared with keep seeing the version they were given. Tell the user to move the shared version forward from the share menu on claude.ai.

## Writing the report

- **Lead with the answer.** The headline states it and the key figures carry it; each section then answers the question a reader would ask next. A journey report follows the order in [recipes/journeys.md](recipes/journeys.md).
- **Each heading states its finding**: "The phone menu is quick", not "Phone menu".
- **Each section ends on one insight line** (`<p class="insight">`): what the numbers mean for the center, in one sentence. The key figures in the header carry them too, or a `.via` bar splitting the figure by route.
- **Every percentage names its base**: "of phone visits that scrolled", "of all homepage visits".
- **Where visitors chose their own group** (those who scrolled, those shown a popup), say once, in a `.small` line, that the comparison shows association, not cause.
- **Use the center's words**: "visits", not sessions; pages named as the center's menu names them; no PostHog or code terms outside the method section.
- **Explain odd small numbers** instead of hiding them. A handful of map clicks leading to a weather page is usually two tabs sharing one visit.
- **"Worth a look next"** holds two to four actions, each tied to a number above it.
- **The method `<details>`** lists the source, the dates, the filters, and every definition the report relies on.

The template carries the Avy brand (Lato, the navy and blue palette, the logo, dark mode), taken from `src/components/landing/`.
