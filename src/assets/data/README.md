# src/assets/data/

Two different kinds of file live here side by side, on purpose:

- **`season_2004.json` … `season_2025.json`** - finalized historical archives.
  Each has 6 top-level keys (`season`, `drivers`, `teams`, `rounds`,
  `driverStats`, …), built once a season closes and never touched again.
- **`results2026.json`** - the live current-season mirror. Only 2 top-level
  keys (`season`, `rounds`) - same shape as `data/results2026.json` at the
  repo root, bundled into the app so a fresh install has current-season data
  without a network fetch. This file gets replaced wholesale as the season
  progresses; it is not a smaller/broken version of the `season_*.json`
  format, it's a different pipeline's output.

Team names (2026-12-17): for 2010-2025 every `team` value is the entrant
printed in that round's TSL timing book (corrected in bulk on that date,
see the "Historical team names" entry in the root README). 2004-2009 are
unverified. The `season_*.json` archives are "never touched again" except
for corrections like this one.

Race entries (2026-12-20): for 2010-2025 a race only lists drivers printed
in its TSL book classification. The archives had a `pos: 0` row for every
season driver in every race, which the app showed as DNFs (see the
"Past-season race entries" entry in the root README).

When 2026 ends, expect `results2026.json` to be promoted into a
`season_2026.json` in the richer format, and a fresh `results2027.json` to
take its place as the live mirror.

Correction (2026-08-28): an earlier version of this note pointed at
`tools/scraper/compute_records.py` and `tools/scripts/` as "the
archive-generation scripts" for that promotion. Neither actually does this -
`compute_records.py` only *reads* already-existing `season_*.json` files to
compute all-time records into `data/records.json`, it never writes a new
one; `tools/scripts/` (`excel_to_season_json.py` and siblings) turned out to
be dead code targeting a Kotlin app directory removed 2026-04-09, and has
been deleted. As of this date there is no known live script that performs
the results→season promotion - whoever closes out the 2026 archive will
need to write one or do it by hand. Flagging this plainly rather than
leaving the wrong pointer in place.

Update (2026-12-23): `compute_records.py` is gone. Its replacement,
`tools/scraper/build_driver_stats.py`, edits only the `driverStats` block
of existing `season_*.json` files and still never creates one. Once a
`season_2026.json` exists the generator reads it in place of
`results2026.json`, since it treats only years after the last season file
as live.
