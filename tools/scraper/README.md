# BTCC data scrapers

Scripts that populate **drivers**, **teams**, **circuits**, **calendar**, **news/articles**,
**results/standings**, and **race records** from external sources. Outputs go into `data/`
(plus a few images into `data/media/` and `src/assets/driver_images/`) and are served to the
app via GitHub raw, so the app itself never fetches btcc.net directly.

This file was stale for a long time - it used to document a WordPress-era generation of
scripts (`scrape_standings.py`, `scrape_grid.py`, `scrape_results.py`, `compute_standings.py`,
`update_standings.sh`) that no longer exist. Everything below reflects the actual current
suite, which predates that rewrite by a fair margin (btcc.net's move to Vercel, 2026-07-31).

## btcc.net access model - read this before adding a new scraper

**Superseded 2026-09-01 - this section describes the dormant Playwright/self-hosted-runner
path, kept intact in case Scrapfly ever needs to be swapped back out, not what actually runs
today.** Every btcc.net-facing scraper now fetches via Scrapfly's paid Scrape API
(`scrapfly_fallback.py`) on GitHub-hosted `ubuntu-latest` - see the main
[README §20](../../README.md#20-python-scrapers) for the current, accurate writeup (cost
model, cadence, what's still dormant vs. active). `runner-heartbeat.yml`, referenced several
times below as the thing watching `btcc-mac`, was retired 2026-09-02 - no scheduled workflow
has used that runner since the migration, so there was nothing left for it to watch, and its
cadence-mismatched threshold had been firing false "btcc-mac may be offline" alerts every
overnight run since the migration (see main README's "Overnight cron gaps" note in §20).

**2026-10-16 - news temporarily back on this path.** The Scrapfly Discovery quota ran out on
10-15 (no top-up possible until the 11-01 reset). `FETCH_BACKEND=playwright` makes
`fetch_via_scrapfly` / `fetch_image_via_scrapfly` use `RenderedFetcher` instead, with no
caller changes. `scrape-news.yml` turns it on (and moves to `btcc-mac`, using
`~/.btcc-scraper-venv`) when the `NEWS_FETCH_BACKEND` repo variable is `playwright`. Undo with
`gh variable delete NEWS_FETCH_BACKEND -R yacobwood/BTCC`. Needs the Mac on and awake. Other
Scrapfly scrapers are not switched.

btcc.net is a Vercel-hosted React app protected by Vercel BotID (Kasada-powered): every
request that can't execute JavaScript gets a proof-of-work challenge and a 429, and the
challenge also factors in network/IP reputation on top of the JS check - confirmed by testing
identical Playwright code from both a residential IP (clean) and a GitHub-hosted Actions
runner (still 429'd). No TLS-impersonation trick or IP-relay approach can pass this, since the
block isn't about network identity, it's about being unable to execute JavaScript. So, **when
this dormant path was last active:**

- **Every btcc.net-facing scraper renders pages with headless Chromium via `btcc_playwright.py`**
  (`RenderedFetcher`, or `fetch_rendered()` for a genuine one-off single fetch) instead of a
  direct HTTP request.
- **Every btcc.net-facing workflow runs on the self-hosted runner** (label `btcc-mac`, a
  `launchd` service on the maintainer's own Mac - see `~/actions-runner-btcc`), not
  `ubuntu-latest` - an interim fix until btcc.net's dev allowlists this project's traffic.
  `scrape_tsl.py` (TSL Timing PDFs) and `scrape_youtube.py` (YouTube) never touch btcc.net and
  stay on `ubuntu-latest`.
- ~~**`runner-heartbeat.yml`** (GitHub-hosted, hourly) is the only thing that can notice
  `btcc-mac` itself going unreachable~~ - retired 2026-09-02, see note above.
- **`cf-worker/`'s Cloudflare Worker relay is dead code, do not reuse it here.** It solved a
  *different*, now-obsolete problem: the old WordPress origin's IP-reputation WAF block
  (pre-dates the Vercel migration). A Worker can't execute a JS challenge either, so it can't
  help against BotID - `btcc_relay.py`, the Python side of that relay, has already been
  removed; `cf-worker/` itself is still on disk but unreferenced by anything.

Three real incidents have hit this since the Vercel migration, each root-caused and fixed -
see the git history around 2026-08-13/14 and 2026-08-17 (`btcc_playwright.py`'s own comments
cite the specifics) if you're debugging a new one and want the prior art.

## Resilience checklist for any new btcc.net-facing scraper

`RenderedFetcher` bakes in the three defenses proven necessary so far - **you get them for
free just by using the class normally**, nothing extra to opt into:

- **Retry with backoff** (`retries=`/`retry_backoff=` on the constructor, or a per-call
  `retries=` override) - even a persisted session and the correct hostname don't make every
  individual fetch fully reliable; Vercel's BotID occasionally 429s a fraction of "gray area"
  requests.
- **A wall-clock fetch budget** (`budget_seconds=` on the constructor, checked via
  `fetcher.over_budget()` before starting your next item) - `btcc-mac` is the *one* self-hosted
  runner shared by every btcc.net-facing workflow, so an unbounded per-item retry loop can
  starve every other queued workflow of the only runner. Check it before each item in any loop
  over more than one fetch; a script that makes a single fetch doesn't need to.
- **`referer=`** on `get()`/`get_with_media()` when your fetch follows a real link relationship
  (e.g. a driver detail page reached from the `/drivers/` listing) - a bare `page.goto()` never
  sets one on its own, unlike a real in-page navigation. Confirmed via live A/B testing
  (2026-08-14) as the one lever that actually reduced 429s on a listing→detail fetch pattern.

Beyond that: **share one `RenderedFetcher` across every fetch in a run** rather than opening a
fresh one per item - each `__enter__` launches a new browser plus its own startup jitter, which
is itself a bot signal when repeated (root-caused 2026-08-13/14), and wastes shared-runner time
on top of it. If your script loops over more than one URL, open `with RenderedFetcher() as
fetcher:` once, outside the loop, and pass `fetcher` down.

## Self-hosted runner reliability

**Dormant-path history - `btcc-mac` hasn't run any scheduled workflow since the 2026-09-01
Scrapfly migration, and `runner-heartbeat.yml` (the workflow this section is about) was
retired 2026-09-02.** Kept below in case the Playwright path is ever reactivated.

**2026-08-19 incident:** `btcc-mac` (a laptop, not a server) dropped onto battery power
overnight and macOS suspended it into idle/maintenance sleep repeatedly for ~5 hours;
`actions-runner`'s long-poll connection to GitHub froze mid-request each time and didn't error
out until the machine woke back up, by which point `scrape-news.yml`'s `cancel-in-progress`
concurrency group had already killed the stale queued run and queued a fresh one behind it - so
every 5-minute tick queued, sat, and got cancelled without ever executing, for ~5 hours straight,
and no news.json commit landed in that window.

`runner-heartbeat.yml` (the workflow that exists specifically to catch `btcc-mac` going
unreachable) **stayed "healthy" the entire outage**: its check only confirmed a `scrape-news`
run had been *created* recently, and GitHub's own cron scheduler kept creating one every 5
minutes regardless of whether any runner ever picked it up. Fixed by also checking whether the
most recent run's job actually reached a runner (`jobs[0].started_at`) and whether the last 3
runs were all cancelled before starting - either is now sufficient to alert on its own, since a
single cancelled run (a slow-but-real scrape superseded by the next tick) is expected and
benign, but three or more in a row queued-then-cancelled is not.

This doesn't prevent the underlying outage (that's a physical "keep the laptop plugged in /
awake" problem, not a code one) - it only closes the alerting blind spot so a recurrence gets
reported instead of silently self-resolving hours later.

## Setup

```bash
cd tools/scraper
pip install -r requirements.txt
playwright install chromium
```

`requirements.txt` has no version pins today - see its own comment for why (mainly: nobody
running this from a fresh checkout has access to the self-hosted runner's actual
`~/.btcc-scraper-venv` to pin against). The production runner reuses that persistent venv
across runs instead of reinstalling every time.

## Network scrapers (hit an external site)

| Script | Target | Output | Schedule / workflow |
|---|---|---|---|
| `scrape_news.py` | btcc.net/news/ (latest card only) | `data/news.json` + `data/media/news/` | Every 5 min - `scrape-news.yml` |
| `scrape_articles.py` | btcc.net/news/ + each article page | `data/articles/*.json` + `data/media/news/` | Every 5 min, same run as above - `scrape-news.yml` |
| `scrape_calendar.py` (+ `scrape_full_timetable.py`) | btcc.net/calendar/ + each circuit page | `data/calendar.json` | Weekly, Mon 09:06 UTC - `scrape-calendar.yml` |
| `scrape_btcc_stats.py` | btcc.net/history/statistics/drivers/ + /history/champions/btcc-titles/ | `data/records.json` | Weekly, Mon 06:04 UTC - `scrape-btcc-stats.yml` |
| `scrape_team_stats.py` | btcc.net/teams/ + each team page | `data/drivers.json` (`teams[].totalRaces`/`totalWins`) | Weekly, Mon 06:34 UTC - `scrape-team-stats.yml` |
| `scrape_tsl.py` | tsl-timing.com PDFs (not btcc.net) | `data/results{year}.json`, `data/standings.json`, `data/calendar.json` (records), plus per-session Best Speeds (speed-trap leaderboards), weather/track condition, flag-incident counts, Best Sectors (Perfect Lap - theoretical best lap vs actual best) and Lap Charts; plus `data/analysis/{year}/round{N}/{session}.json` (lap-by-lap sector analysis, tyre compounds, top-5 speed average, session stats - parsed positionally by `book_tables.py`) | Every 2 min on race weekends - `scrape-results.yml` (GitHub-hosted) |
| `scrape_youtube.py` | youtube.com (ITV Sport Extra, not btcc.net) | `data/results2026.json`, `data/calendar.json` | Mon+Tue 10:07 UTC - `scrape-youtube.yml` (GitHub-hosted) |
| `scrape_driver_media.py` | btcc.net/driver/\<slug\>/ (one driver at a time) | `data/driverImages/`, `data/carImages/`, `data/numberImages/` (+ bundled `src/assets/driver_images*/` for the first two) | On-demand only, no schedule - `scrape-driver-media.yml`, triggered from the admin panel's DRIVER MEDIA card |
| `scrape_driver_roster.py` | btcc.net/drivers/ (listing) + btcc.net/driver/\<slug\>/ for every driver | Same as `scrape_driver_media.py` above, plus new-driver stub entries in `data/drivers.json` and change-detection state in `data/driver_media_state.json` | Weekly, Thu 09:15 UTC - `scrape-driver-roster.yml`, triggered from the admin panel's DRIVER ROSTER SWEEP card |
| `scrape_circuit_images.py` | btcc.net/circuit/\<slug\>/ per track | `data/tracks.json` (`imageUrl`) + `data/media/tracks/` | On-demand only, no schedule - `scrape-circuit-images.yml`, triggered from the admin panel's CIRCUIT IMAGES card |
| `scrape_gallery.py` | btcc.net/gallery/\<year\>/ + per-album pages (both paginated) | `data/gallery{year}.json` + `data/gallery/{year}/*.json` (no image bytes - photos are hotlinked directly, see below) | Weekly, Wed 09:05 UTC - `scrape-gallery.yml` |
| `scrape_shorts.py` | btcc.net/ (bare homepage - the first scraper to fetch it; every other one targets a specific subpath) | `data/shorts.json` (video IDs + `i.ytimg.com` thumbnail URLs, no image bytes mirrored - same "it's already a public, non-expiring URL" reasoning as `scrape_gallery.py`'s own hotlinked photos) | Weekly, Wed 09:33 UTC - `scrape-shorts.yml`, triggered from the admin panel's SHORTS card |

**`scrape_gallery.py` is the one exception to "every btcc.net image must be mirrored"** - confirmed live 2026-08-28 (direct `curl`, no browser/auth/special headers): gallery photos are served as direct, PUBLIC (non-signed, non-expiring) Supabase Storage URLs on a completely different host than btcc.net. Vercel's bot-challenge protects btcc.net's own Vercel deployment specifically - it has no reach over a different origin, unlike article/driver/circuit images which route through btcc.net's own `/api/media/<uuid>` redirector (same origin as the challenge, confirmed blocked - see `scrape_articles.py`'s own docstring). So this scraper stores the real photo URLs directly (`{thumbUrl, viewUrl}` per photo, the large "display" variant derived from the small "thumb" one via a simple URL-suffix swap - same idea as this codebase's own `wpThumb()`/`carThumbUrl()`, just a different naming convention) and never downloads/mirrors any image bytes at all - no `data/media/gallery/`. Both the year-listing page and each album's own photo grid paginate independently (`?page=N` - a single album can span many pages, e.g. Donington Park's 2026 album alone is 9), so the scraper tracks `lastPageScraped`/`totalPages`/`complete` per album and resumes any incomplete album's next unscraped page before starting a new one - a routine run's cost is bounded by page loads, not photo downloads. A round can have more than one published album (e.g. a main "2026 - Donington Park GP" album and a separately-published "The Captured Moments: Donington Park GP" one) - `match_round()` resolves each independently, preferring the longest/most-specific venue-name match when one venue name is a literal prefix of another (e.g. "Donington Park" vs "Donington Park GP") rather than treating that as ambiguous.

Driver headshots, per-driver car cutouts, number graphics and driver/team card
backgrounds used to be live-scraped too (`scrape_driver_images.py`,
`scrape_driver_cutouts.py`, `scrape_driver_backgrounds.py`, plus an image-mirroring
step inside `scrape_team_stats.py`) - archived 2026-08-18 in favour of a
hand-curated set committed straight into the repo. `scrape_driver_media.py`
(added 2026-09-08) is a narrower, on-demand-only replacement for the headshot
car-image and car-number-graphic half of that: it refreshes ONE named
driver's photo when someone notices btcc.net has published an updated one,
rather than live-scraping the whole roster on a schedule - the hand-curated
set is still the source of truth day-to-day. Extended 2026-09-08 to also
cover `numberImageUrl` (a real gap - an earlier version of this note wrongly
assumed nothing consumed that field, having misread a different field's "no
UI consumer yet" note; `numberImageUrl` is genuinely rendered in
`DriversScreen`/`DriverDetailScreen`/`TeamDetailScreen`). See "Hardcoded
driver/team images" below and `tools/scraper/archive/README.md`.

**`scrape_driver_roster.py`** (added 2026-09-09) is the weekly, unattended
counterpart: it calls `scrape_driver_media.py`'s own `refresh_driver_media()`
(extracted so both share the exact same per-image fetch/decode/bundle-regen
logic) for every driver already in `drivers.json`, and separately discovers
any driver on the `/drivers/` listing who isn't in `drivers.json` yet (a
mid-season signing) and adds them automatically.

Deliberately NOT a blind weekly resweep of all three images for all ~27
drivers - that would cost real, if small, Scrapfly credits (an image fetch
is ~225 credits vs. ~30 for a page) and touch ~81 image files in the commit
diff regardless of whether anything actually changed. Instead it fetches
each driver's profile page (cheap, needed anyway) and compares the three
images' current btcc.net-side `/api/media/<uuid>` source URLs against
`data/driver_media_state.json` - a new cache distinct from `drivers.json`'s
own `imageUrl`/`carImageUrl`/`numberImageUrl` fields (which deliberately
keep a STABLE `raw.githubusercontent.com` URL forever) - only paying for the
expensive per-image fetch on a slot whose source URL genuinely changed since
the last run.

A newly-discovered driver only gets `name`, `number` (read from the car
number graphic's own `alt` attribute - the one place this repo has confirmed
the number as text, not just an image) and their three images auto-added.
`team`/`car`/`class`/`nationality`/`bio`/`dateOfBirth`/`birthplace`/`livesIn`/
`cardBgUrl` are left blank rather than guessed - none of these have ever been
confirmed scrapable from btcc.net's markup by any script in this repo
(archived or current), and `project_new_driver_workflow`'s own established
process needs WebSearch cross-referencing for bio/DOB facts, not mechanical
extraction. The new entry is marked `"needsReview": true` so it's easy to
find and finish by hand (see that same 3-file checklist for what's still
needed) - it still renders correctly in the app immediately with a real
photo via the live-`imageUrl` fallback (see "Hardcoded driver/team images"
below), just without a bio, until it's completed and a future release adds
its `src/assets/driverImages.js` bundle entry.

## Hardcoded driver/team images (not scraped)

`data/driverImages/`, `data/carImages/`, `data/numberImages/` and
`data/backgroundImages/` hold official team/driver graphics (naming
convention varies by folder and has changed over time - see the root
`README.md`'s "Hardcoded driver/team images" entry for the current state
of each one), referenced by `raw.githubusercontent.com` URL from
`data/drivers.json` -
`imageUrl`, `carImageUrl`, `numberImageUrl` (driver-level) and
`cardBgUrl`/`carImageUrl` (team-level). Replacing one by hand means dropping
in a new file under the same name (or updating `drivers.json`'s URL if the
name changes) and committing - no code change, no app release.
`scrape_driver_media.py` (see above) can now do the driver `imageUrl`/
`carImageUrl`/`numberImageUrl` trio of this on demand instead, for one driver
at a time - it still overwrites the same existing filename in place, it
just fetches the replacement from btcc.net instead of a human downloading
it. Both `cardBgUrl` fields remain hand-curated only, no scraper for either.
See `tools/scraper/archive/README.md` for the full mapping and what each
field replaced.

## Local-only utilities (no network fetch)

| Script | What it does | Output |
|---|---|---|
| `scrape_schedule.py` | Pure local transform of `calendar.json`'s already-scraped `fullTimetable` into the app's session-schedule shape | `data/schedule.json` |
| `merge_schedule.py` | Merges `schedule.json` sessions into `data/calendar.json` | `data/calendar.json` |
| `build_driver_stats.py` | The single driver stats generator (see below). Counts every season from the race rows and official tables with one set of rules; `--check` exits 1 if an output is stale | `data/driver_stats.json`, `data/records.json`, `data/driver_careers.json`, `drivers.json` history, `driverStats` in the season files |
| `compute_awards.py` | BTCC Hub end-of-season awards. Championship awards from official `standings.json`; win/podium/fastest-lap/DNF counts use Races 1-3 only (matching official figures, fastest lap from the results `fastestLap` flag); Perfect Lap uses the season median; lap-by-lap awards read `data/analysis/{year}`. Run manually after the final race (`--provisional` to run earlier, `--out` to write elsewhere). Writes `published: false` | `data/awards{year}.json` |
| `career_stats.py` | Computes per-driver per-year career stats from the same local archives; has a `--verify-champions` self-check mode | stdout only |

`scrape_schedule.py`/`merge_schedule.py` run as later steps in `scrape-calendar.yml`, right
after `scrape_calendar.py` in the same job, so they see the freshly-written `fullTimetable`.

`backfill_team_names.py` and `build_team_map.py` already did their one-off job and have been
moved to `archive/` - see `archive/README.md` for what they did.
The rest are manual/ad-hoc maintenance scripts, not wired into any workflow.

## Driver stats audit (`audit/`, one-off research)

Grades every driver stat in the app against the TSL books and standings, btcc.net, Wikipedia
and DriverDB. The report and its machine-readable findings live in `docs/driver-stats-audit/`
(start with its `README.md`). Nothing here writes to `data/` or `src/`. Not wired into any
workflow.

| Script | What it does | Output |
|---|---|---|
| `subjects.py` | Who is audited: every driver in the app with all name variants | `sources/subjects.json` |
| `tsl_standings.py` | Final standings PDFs 2003-2026 (local `Post Race Docs`, TSL for the misfiled years) | `sources/tsl_standings.json` |
| `tsl_books.py` | Every race status, qualifying pole and fastest lap from the round books 2004-2026 | `sources/tsl_books.json` |
| `btccnet.py` | btcc.net all-time tables and current-driver profiles (headless Chromium, throttled) | `sources/btccnet.json` |
| `wikipedia.py` | Wikipedia results tables through the MediaWiki API | `sources/wikipedia.json` |
| `driverdb.py` | DriverDB season standings | `sources/driverdb.json` |
| `compare.py` | Grades every field and writes the findings (race-level detail goes to `race_level.json`) | `findings.json` and `status.json` |
| `race_votes.py` | Settles fastest-lap disagreements race by race | `sources/race_votes.json` |
| `render_report.py` | Applies the hand research in `sources/research.json` and writes the report | `README.md`, `findings.json` |

Order after any change: `compare.py`, then `race_votes.py`, then `compare.py` again (it reads
the votes), then `render_report.py` last (`compare.py` rewrites `findings.json` without the
hand research). Network pages are cached in `audit/cache/` (gitignored) so a rerun fetches
nothing. Parser tests: `python -m pytest audit/test_audit_parsers.py`.

## Race-row corrections (`apply_book_corrections.py`, one-off)

Phases 1 and 2 of the single driver stats table. It writes the audit's book findings into the
race rows: fastest-lap flags as settled in `sources/race_votes.json`, places from the amended
classification, a `status` of DNS or DQ on rows the app showed as plain retirements and the 17
rows the books print but the app lacked (`ADDED_ROWS`). `NOT_STARTED` marks DNS on cars the book
leaves out of a race altogether. `TABLE_FIXES` corrects class letters and team names in the
official tables where the TSL standings print otherwise. It then moves the website copies
(`data/results{year}.json`) by exactly what changed. Run `build_driver_stats.py` after it, which
rebuilds every derived count from the corrected rows.

- A dry run prints every change. `--write` writes the files and
  `docs/driver-stats-audit/corrections_log.json`, each change with its source PDF. A second run
  finds nothing to change and keeps the log.
- Edits go through `json_splice.py`, which changes values in place and checks the result
  parses to the intended data, so a diff shows only the changed rows. Re-indenting with
  `json.dump` would add 17 MB to the season files.

## Stats overrides (`data/stats_overrides.json`)

The hand-curated input of the driver stats generator (phase 2 of the single stats table).
Every entry cites its source.

- `aliases`: one canonical spelling a person with every variant seen in the books, the
  standings, the race results and on btcc.net. The generator and `scrape_btcc_stats.py` read
  it. `career_stats.py` and `audit/resolve.py` still keep maps of their own.
- `official`: btcc.net's all-time wins and titles as shown, plus `staleWins` (an amended
  result btcc.net hasn't caught up with, applied only while it still shows the stale figure).
- `guestEntries`: seasons raced as a guest, with no championship place.
- `extraSeasons`: official seasons with no race rows held yet (Danny Buxton 2003).
- `seasonDetails`: the car and team names typed by hand that profiles show, by driver and year
  (153 seasons for 23 drivers). A team is kept only where the official table's name is wrong
  for that car. `corrections` records each value changed on the way in from the old
  `drivers.json` history (Gordon Shedden's 2009 car had been copied from another season).

`test_stats_overrides.py` holds its rules: every entry cites a source, a variant belongs to
one person only, official names use the canonical spelling and each guest season has race
rows but no standings row. A split season's car names one car per team.

## Driver stats generator (`build_driver_stats.py`)

Phase 2 of the single driver stats table. One run reads the season files, the live results,
`pre_archive_seasons.json` and `stats_overrides.json`, then writes `data/driver_stats.json` plus
the four files installed builds read today. Its counting rules and the Records split are in the
root README's §20. It runs in two places:

- `scrape-results.yml`, as the step "Rebuild driver stats" after the pull, with its outputs in
  the commit's `file_pattern`. The step continues on error so the scraped results are still
  committed, then a later step fails the job.
- `scrape_btcc_stats.py`, which ends by calling it, so a new btcc.net figure reaches
  `records.json` in the same commit.

`python build_driver_stats.py --check` exits 1 when a committed output differs from a fresh
build; `test_build_driver_stats.py` runs the same check.

Since phase 3 (2026-12-23) the app reads `data/driver_stats.json` itself, through
`src/utils/driverStats.js`. A season still running carries `inProgress: true` there (never in
the legacy files), which the profile shows as an IN PROGRESS badge. The legacy files stay for
builds before phase 3 and for the app's `driver_stats_legacy` flag until phase 4 retires them.
Jest `__tests__/data/driverStats.test.js` fails if `driver_stats.json` and a legacy file disagree.

## Testing

```bash
cd tools/scraper
python -m pytest .
```

Every network scraper above has a `test_*.py` file using a duck-typed `FakeFetcher`
(`.get()`/`.get_with_media()`/`.over_budget()`) instead of a real Playwright browser - see
`test_btcc_playwright.py` for the one file that does test `RenderedFetcher`'s own retry/budget
logic directly, with stubbed Playwright `Page`/`Context` objects.
