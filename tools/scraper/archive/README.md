# Archived scrapers

Scripts here are kept for reference but are no longer run - not on a
schedule, not called from another script, not wired into any GitHub
Actions workflow.

## scrape_driver_images.py, scrape_driver_cutouts.py, scrape_driver_backgrounds.py

Archived 2026-08-18. These three lived-scraped a driver's headshot
(`imageUrl`), their bundled `src/assets/driver_images/<number>.webp`
cutout, and their card-background graphic (`cardBgUrl`) from btcc.net.

**Not fully superseded by anything below - see `../scrape_driver_media.py`
(added 2026-09-08, extended the same day to cover `numberImageUrl` too) for
the headshot/car-image/car-number half.** That script is a narrower
replacement, not a revival of this one: on-demand only (triggered manually
from the admin panel, one named driver at a time), fetches via Scrapfly
rather than these three's Playwright/`RenderedFetcher` approach, and
additionally covers the car-livery photo (`carImageUrl`) and car-number
graphic (`numberImageUrl`), which these three never did. The card-background
graphics (`cardBgUrl`, both driver- and team-level) remain hand-curated
only - nothing scrapes those.

Replaced by a hand-curated set of official team/driver graphics dropped
directly into the repo:

| Old field                          | New source                              |
|-------------------------------------|------------------------------------------|
| driver `imageUrl`                   | `data/driverImages/<number>.png`         |
| driver `cardBgUrl` (per-driver override) | `data/backgroundImages/driver-<number>.png` |
| team `cardBgUrl`                    | `data/backgroundImages/<team-slug>.png`  |
| team `carImageUrl`                  | `data/carImages/<number>.png`            |
| driver `carImageUrl` (new, no UI consumer yet) | `data/carImages/<number>.png` |
| driver `numberImageUrl` (new)       | `data/numberImages/<number>.png`         |

All four are referenced from `data/drivers.json` by
`raw.githubusercontent.com` URL, the same way every other live-scraped
field already works - no app release needed to change one, just replace
the file and re-point the URL (or update the file's contents in place,
since the URL is stable).

`scrape_team_stats.py` (not archived - it also scrapes team
races/wins totals, which are still live) had its matching
`cardBgUrl`/`carImageUrl` team-image-mirroring code stripped out at the
same time; see its own docstring.

`driver-123.jpg` is Daniel Lloyd's own Restart Racing background override
(checkered/tyre-tread design, distinct from the team-generic diagonal-stripe
`restart-racing.png` his teammate Chris Smiley still uses) - confirmed by
the user 2026-08-18, same override mechanism as Nicolas Hamilton's
`driver-28.png`.

Two active drivers currently have no hardcoded car/number/headshot file
(Senna Proctor entirely; Nick Halstead's headshot) - once real ones are
provided, drop them in following the `<number>.png` convention above and
no code change is needed, `drivers.json`'s corresponding URL field just
needs setting.

Tests for these three scripts were removed rather than moved here
alongside them, since `python -m pytest .` (see ../README.md) discovers
`test_*.py` recursively and would otherwise keep "running" tests for code
that's deliberately no longer run. Their old content (TestScrapeDriverBackgrounds,
TestScrapeDriverCutouts, TestScrapeDriverImages, plus the driver-card-bg/
driver-profile-cutout cases of TestDualShapeMediaRegexes) is still in git
history in `tools/scraper/test_driver_media_scrapers.py` as of the commit
before this archive.

## build_team_map.py, backfill_team_names.py

Archived 2026-08-25. Both were one-off migration scripts, already run,
with no remaining caller (no workflow, no other script imports either
one - confirmed by grep). `build_team_map.py` generated
`team_name_map.json` once from `data/drivers.json`'s team-history
entries; `backfill_team_names.py` then consumed that map to rewrite the
`team` field across `data/results2014.json`-`results2023.json` for teams
that had since been renamed. `team_name_map.json` moved here with them,
since it only ever had these two scripts as producer/consumer. No test
files existed for either (neither had one before archiving).

Correction (2026-12-17): "already run" above did not hold for the files
the app ships. On that date every race row in 2014-2023 (bundled
`season_{year}.json` and `data/results{year}.json` alike) still carried
the car model in `team`. The map's approach was also too coarse to be
right: one team per car model per year, e.g. every 2014-2022 "Ford Focus
ST MK.III" became "Motorbase Performance". Superseded by
`entrant_names/` below.

## entrant_names/ (tsl_entrants.py, compare.py, apply.py)

One-off, run 2026-12-17 for 2010-2025 after a user reported wrong
historical team names in the app (Nicolas Hamilton's 2025 entry showed
"Powder Monkey Racing" instead of "Powder Monkey Brewing Co with
Esidock"). Reads the entrant printed under each driver in every race
classification of the local TSL book PDFs (`Post Race Docs/Full timings`,
gitignored) and rewrites only the `team` string values in
`src/assets/data/season_{year}.json` and `data/results{year}.json`. Every
other byte is left as is (a text splice, not a `json.dump` round trip).
Re-running it on the corrected files changes nothing.

How names are chosen:
- Per race: the entrant the book prints for that driver in that race,
  else the same weekend, else the nearest round the driver ran (the
  archives list some drivers as `pos: 0` in races they never entered).
- One spelling per team per season: the team-standings spelling when it
  is the same name ignoring case and punctuation, TSL's "Msport" written
  out as "Motorsport" and the 2010 misprint "Unique" read as "Uniq Racing
  with Triple Eight".
- Season-level lists (`drivers`, `driverStats`, `progression`): the
  driver's entrant at the last round they ran.

2004-2009 are not covered: those books are MST timing and print no
entrant column. Run from the main checkout (the only place the PDFs
are), steps in order: `tsl_entrants.py YEAR...`, then
`apply.py . YEAR...` (dry run) and `apply.py . --write YEAR...`.
