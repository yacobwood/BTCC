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
entrant column. The PDFs live only in the main checkout. Run from there
(from a worktree, set `BTCC_BOOKS` to the main checkout's
`Post Race Docs/Full timings`). Steps in order: `tsl_entrants.py YEAR...`,
then `apply.py . YEAR...` (dry run) and `apply.py . --write YEAR...`.

## padding_rows/ (padding_rows.py)

One-off, run 2026-12-20 for 2010-2025 after the team-name work showed
drivers listed as DNF in races they never entered (Stephen Jelley and
Finn Leslie at 2025 Brands Hatch GP). The archives list every driver of
the season in every race, with a `pos: 0` row for anyone not there. The
app drew those rows as DNFs and the stats counted them.

Reuses the book reader and name matching from `entrant_names/` and reads
each race classification with every driver's status (a place or a
not-classified mark). For each archive race it then:
- Cuts a `pos: 0` row when the driver is not printed in that race's
  classification. The row is held back instead when an unprinted book
  name could be the same person. It is also held back when the driver's
  full name appears anywhere in the race's classification pages or
  red-flag sheet (the check that catches rows lost at a page break: it
  finds every kept 2014-2025 row).
- Gives a finisher stored as `pos: 0` the book's place when that place
  scores no points (below 15th) and is free, then puts the race's rows
  back in finishing order (the Leaderboard tab draws them in array order).

`driverStats` races/dnfs then take the book's own count, only when the
cleaned rows agree with the book on every race the driver took part in.
Seasons whose layout does not fully parse (2010-2012) keep their stored
values.

Rounds where the book is missing a race only lose rows for drivers the
book has nowhere that weekend. Some races print an older layout ("POS NO
CL PIC NAME NAT ENTRY", the nationality in its own column): read since a
second pass the same day, which lined up seven more rounds and cut 9 more
rows (63 places restored in all). Files are edited as text and re-parsed
against the expected data before writing. Re-running changes nothing.
Usage (dry run without `--write`):
`BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I padding_rows.py 2010 ... 2025 --write`.
2004-2009 were not covered here: 2004-2006 books use another layout and the
2007-2009 ones did not match the archive well enough to trust. They were cut
later with the reader from `missing_rows.py`, see `old_padding_rows.py`.

Left as found (reported 2026-12-20): in 2010 seven finishers stay at
`pos: 0` because their book place scored points. Some 2009-2012 races are
still out of finishing order.

## padding_rows/fake_finishes.py

One-off, run 2026-12-20 straight after `padding_rows.py`. Some rows gave a
place to a driver the book has as not classified (2018 R9 Race 3 had two
P23s: Sam Smelt and Ollie Jackson, who had retired). The cars behind sat
one place too low. For 2013-2025 it sets every row of such a race to its
book status: the book's place (or `pos: 0` when the book has the driver as
DNF, NC, DQ or EX). A race is only changed when every row has a parsed book status
and every changed row stays outside the points with 0 points, so the
standings are untouched. Same text edit and checks as `padding_rows.py`.
`driverStats` takes the book's count the same way.

Changed: 13 places in 7 races of the bundled seasons (2015-2023) plus 30 in
the website copies `data/results{year}.json` (2014-2025), where the rows
now agree with the bundled copy as well.

Left as found: places where points would move. 2020 Croft Race 2 (Cook
or Neal as winner) and 2024 R1 Race 1 (Adam Morgan P14 or P8) look like
amended results; the standings agree with the archive. 2010-2011 rows give
places and points to drivers the book has as DNF (likely class results
mixed into the overall order) and those races also hold unparsed book
lines. They were part-season drivers' results filed in the wrong rounds and
went with `season_rows_from_web.py`. The website copies had problems of their own, handled by
`website_copies.py` below.

## padding_rows/website_copies.py

One-off, run 2026-12-20 after `fake_finishes.py`. The website copies
`data/results{year}.json` had drifted from the bundled seasons. In
2014-2023 every non-finisher was gone (91 to 191 rows per season). Race
points left out the bonus points (2014-2024) or used another scale (2025
gave 25-20-16), so driver totals missed the standings by up to 534. A few
races repeated a driver (2016 R9 Race 2 and 2017 R6 Race 3) or copied the place of the car ahead (Rory Butcher P9 for P19 in 2021 R7
Race 1). 2020 R6 had no rows at all.

For 2013-2025 it rebuilds each race from the bundled season, which the
books back on who took part, places, teams and points. The book backs the
website copy on gaps and best laps where the two differ (2019 and 2021-2022
have dozens), so a paired row keeps its website text and spelling. Added
rows get the website's format with the book's car number (the bundled
non-finisher numbers were made up) and the book status as the gap. A
website row the bundled season lacks stays when the book confirms it: nine
2015 results of Nic Hamilton (added to the bundled season since, see
`season_fixes.py`).
Duplicates go. Website row order is kept for rows it already had.

Result: 10,691 race rows instead of 9,258 with every race in line with the
bundled season on places and points. No race repeats a driver or a place
and every row has its own car number. Nothing outside the race rows
changes. Re-running changes nothing. 2004-2012 are not rebuilt: the bundled
copy is not book-checked there on who took part. 2009-2012 were filled from
the books instead, see `website_copies_fill.py`.

## padding_rows/season_fixes.py

One-off, run 2026-12-20 after `website_copies.py`. Fixes the bundled seasons
`src/assets/data/season_{year}.json` where the rebuild showed they were
wrong, with the book as the judge.

- Bundled timings (2008-2024): where the two copies disagree on gap or
  best lap, the copy whose values the book prints on the driver's line
  wins. The other takes its gap, best lap, laps, race time and average
  speed. A winner's empty gap carries over. Formats that only differ in
  writing ("+1Lap" and "1 Lap", "0:49.023" and "49.023") count as equal.
  424 bundled rows lost another venue's or another car's timings (e.g.
  2011 R1 Race 1 James Nash at 1:33 round Brands Hatch Indy). About 40
  disagreements the book cannot settle stay.
- Website timings: seven website rows were wrong the other way (2020 Nic
  Hamilton at Brands Hatch GP) and take the bundled values.
- Car numbers (2013-2024): 1,426 bundled numbers take the website copy's
  (the book backed it in every case it could read). Most were made-up
  numbers on non-finishers; 2020 R6 used the finishing places.
- Missing results: 12 Nic Hamilton races in 2015 and Andrew Jordan's three
  guest races at Silverstone 2021 (car 2022, the hybrid demonstrator, class
  G). All outside the points. Jordan takes no championship place:
  `career_stats.py` and `liveDataConsistency.test.js` skip him in
  `GUEST_ENTRIES`. Neither driver is in the bundled standings, so the
  app's season table lists them at the bottom.

Run `website_copies.py` afterwards so the website copies pick up added
rows. Re-running both changes nothing.

## padding_rows/car_numbers.py

One-off, run 2026-12-20 after `season_fixes.py` for the seasons it left out
(2004-2012). The book prints a car's number straight before the driver's
name in the entry list, grid, classifications and speed traps. For each
round the number printed most often in front of a driver's name (at least 3
times and 3 times as often as the next) is the driver's number there. That
works on the older layouts the other tools cannot fully read. "C
BUTLER-HENDERSON" (2004) and "Aron SMITH" count as the archive's names.

- Result rows take the round's book number. A row for a driver the round's
  book never prints (the phantom rows below) takes the driver's number from
  the rest of the season when its own is 0 or wrong. 155 bundled rows held 0
  (111 in 2009) and 101 held another number. Most were in 2011, where John
  George ran all season on Gordon Shedden's #52 instead of #28. A number
  that changed hands stays per round: 2011's #99 at AmD was Tom
  Onslow-Cole's until Oulton Park. Shaun Hollamby drove it at Croft before
  Martin Byford took over.
- Lap chart and best sector entries are named from the round's book numbers
  with the team of the driver's nearest result row. 2,676 bundled entries
  and 4,063 website entries changed. Most were "Car N" placeholders left by
  the wrong result numbers; 2010 Brands Hatch car 16 showed Andrew Jordan
  (#77) instead of Sam Tordoff.

The website copies already held the book's number on every row they have
(they lack many 2009-2011 rows), so only their lap charts changed. Now no
2004-2012 race repeats a number or has a row without one. No lap chart shows
a driver under two numbers and both copies agree on every row they share.
Re-running changes nothing.

Left as found: 13 phantom rows of Shaun Hollamby and Martin Byford in 2011
keep a number the book never gives them, as their season number was another
car's in those rounds. Drivers missing from whole seasons of the archive
(e.g. John George in 2004 and Martyn Bell in 2008) left 800 to 950 lap chart
entries a season in 2004 and 2006-2008 as "Car N": `missing_rows.py` below
added their races and a second run named those cars.
Usage (dry run without `--write`):
`BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I car_numbers.py 2004 ... 2012 --write`.

## padding_rows/website_copies_fill.py

One-off, run 2026-12-20 after `car_numbers.py` for the 2009-2012 website
copies `data/results{year}.json`, which `website_copies.py` leaves out.
Their race points already add up to the official standings for every driver
but they lacked 434 rows next to the bundled seasons: most non-finishers and
many finishers outside the points (2009 R1 Race 1 had only the top ten). The
bundled seasons can't be the source here because they mix a class
classification into the races ("P11 5pts" for a driver the book doesn't list
in that race).

So the TSL book is the source. The script reads each race classification in
full: place or status (DNC counts as not classified), car number, laps, time,
gap and best lap. The name, place line and timing line of a driver are the
same line or next to each other in these books. On the rows the website
already held it agrees with every place and car number. A website row pairs
with its book entry by car number (already book-checked) else by name. The
books repeat an initial before some surnames ("Jeff J SMITH") and the script
drops it.

Per race it adds every driver the book classifies that the website lacks,
with 0 points and the book's place or status, number, laps, gap and best lap
(gaps over a minute in seconds like the website, sub-minute laps in the
race's own format). Name and team come from that driver's other rows in the
two copies. Four 2009 drivers have no team in either copy, so theirs comes
from the book's entry (John George "TH Motorsport Racing with JAG", Liam
McMillan "Maxtreme", Nick Leason "Team AFM", Matt Hamilton "TH Motorsport
with Inten", later "TH Motorsport" by `season_rows_from_web.py`). A book line whose name is misprinted ("Alex MacDOWELL" with no
nationality) takes the driver the car number belongs to that round. A
0-point website row whose place differs from the book moves to the book's
place when that place doesn't score: 2009 R2 Race 3 follows the AMENDED
classification (Martin Johnson P13, Martyn Bell P14) and 2011 R9 Race 3 had
skipped P11. Non-finishers follow the book's printed order. A website row
with no team or no timings (`missing_rows.py` adds 2009 rows without them)
takes them the same way. Run in either order the two scripts give the same
2009 copy.

Result: 423 rows added (119 in 2009, 119 in 2010, 170 in 2011, 15 in 2012)
and 6 places moved. Every 2009-2012 race now runs P1 to PN with no gap. It
checks before writing that every driver's race points still match the
standings and that no race repeats a driver or a place. Car numbers stay
unique and every row has a team. An added driver keeps the bundled season's
number. Re-running changes nothing. An older parser
(`padding_rows.parse_status`) agrees with every place it can read.

John Thorne's DNF in 2011 R10 Race 1 was left out at first because neither
copy had him that season. A rerun the same day added it once the reader also
took names and teams from the standings table, which gained him from the
official standings (standings names come after race-row names, so no earlier
match changes). The website's DNF rows on 0 laps that the
classification doesn't print were non-starters, see `non_starters.py`.
Usage (dry run without `--write`):
`BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I website_copies_fill.py 2009 2010 2011 2012 --write`.

## padding_rows/missing_rows.py

One-off, run 2026-12-20 after `car_numbers.py`. The 2004-2009 archives cut
many races short: 2004 Thruxton Race 1 stopped at 10th while the book has 15
classified cars and 5 retirements. Drivers who never scored were missing
from whole seasons (e.g. John George in 2004 and Martyn Bell in 2008).

It reads the older race classification pages, whose layout changed in 2007
and again in 2008 (from then the team sits on the line below the driver).
The column order comes from each block's own header and an AMENDED reprint
wins. On rows the archive already had, the reader agrees with the archive's
laps and timings 90-99% of the time; the rest are the archive's own timing
faults (e.g. 2007 Brands Hatch Indy Race 1 gives Jason Plato 22 laps and
another race's best lap).

- A book row the archive lacks is added in the archive's style with 0
  points. Rows only go in below the points (from 11th down plus the cars not
  classified) and never into a race whose places already disagree with the
  book. 461 bundled rows went in (295 finishers and 166 retirements) and 460
  in the 2004-2008 website copies. `website_copies_fill.py` above had already
  filled the 2009 website copy from the books, so nothing was left to add
  there.
- 22 driver seasons were missing entirely. The team is the driver's own in
  the archive or the one the book prints for them that season. The 2004-2006
  books print the car instead of the entrant, so the 12 drivers new to 2004
  and 2006 have no team.
- `driverStats` follows `padding_rows.py`: the book's count when the
  driver's rows now agree with the book on every race, else the stored value
  (22 entries changed, 22 new). Gordon Shedden's 2006 `drivers.json` DNFs
  went from 5 to 7 (two retirements at Brands Hatch the archive lacked).
- `car_numbers.py` run again named about 3,500 lap chart entries, so no
  2004-2008 lap chart has a "Car N" left. `build_driver_careers.py` rebuilt
  27 profiles. Drivers new to a season are not in its standings (they scored
  nothing), so they get no profile and the season table lists them at the
  bottom.

Points and standings stay as they were. Re-running changes nothing.

Left as found (reported 2026-12-20): 2006 Brands Hatch Race 3 in round 1
(Rob Collard still in a provisional P2 the amended result drops) and 2006
Silverstone Race 2 (Colin Turkington P11 where the book has him retiring)
keep their rows. Some 2009 rows sit in the wrong place or round (James Nash
at rounds 3-5 and Anthony Reid at rounds 8-9) and 60 rows below 10th carry
points. 2005 R1 has no race pages in its book. Archive rows for drivers a race's book does not print (the
pre-2010 padding rows) were cut afterwards by `old_padding_rows.py`.
Usage (dry run without `--write`):
`BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I missing_rows.py 2004 ... 2009 --write`.

## padding_rows/non_starters.py

One-off, run 2026-12-20 after `website_copies_fill.py`. Both copies of
2009-2012 (bundled seasons and website copies) held rows that read as a
retirement on 0 laps ("+19 Laps") for drivers the race classification
doesn't print. A 0-lap retirement is printed in these books (2010 Brands
Hatch Race 1: "DNF 14 James NASH ... 0"), so these drivers never started.
The car is on no lap of the race's lap chart either. Some were on the grid
but didn't take the start (2009 Croft Race 2: Tom Chilton from row 9, Dan
Eaves from row 10) or were withdrawn before it (Croft Race 3: "Cars 2 & 17
withdrawn"). Others weren't at that round (2009 Knockhill: James Nash and
Anthony Reid).

`padding_rows.py` set the rule for 2010-2025: a race a driver didn't start
has no row, so it doesn't count as a DNF. This applies it here. A row goes
only when it is a 0-point non-finisher on 0 laps that pairs with no
classification entry (car number then name). Its car must also be on no lap
of the copy's lap chart. A driver the race's red-flag sheet prints keeps the
row: 2012 Brands Hatch Race 3 Nick Foster retired on 0 laps before the
restart. The bundled copy of his row now carries those 0 laps instead of 15
laps and a "1:49.081" best lap.

Result: 23 bundled rows (22 in 2009) and 9 website rows removed. Career DNFs
in `data/driver_careers.json` drop for nine 2009 drivers (Mat Jackson 6 to
3, James Nash 9 to 6) and Martin Johnson in 2010. `data/drivers.json` Tom
Chilton 2009 DNFs go from 7 to 6, the bundled season's own count.
driverStats in 2009-2012 doesn't follow the rows and is left alone (rebuilt later by `driver_stats.py`). Rows with
a place or points the book doesn't print (class results in 2009-2011) are a
different fault and stay (2009-2011's went with `season_rows_from_web.py`). Re-running changes nothing.
Usage (dry run without `--write`):
`BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I non_starters.py 2009 2010 2011 2012 --write`.

## padding_rows/old_padding_rows.py

One-off, run 2026-12-20 after `missing_rows.py`. It does for 2004-2009 what
`padding_rows.py` did for 2010-2025: it cuts the rows that gave a driver a
DNF in a race they did not take part in. It reads the books with the reader
from `missing_rows.py`.

A pos 0 row with no points is cut when the race's classification does not
print the driver and nothing else shows the car in that race. The race's own
pages count (result, sector analysis, speed traps, best sectors and lap
chart, by name or as car number and surname), as do the lap chart and best
sectors in the data. The grid does not count: a car on the grid that never
started is not in the result. A row is also held back when an unprinted book
name could be the same person.

That keeps the drivers a classification leaves out who did race: Gordon
Shedden at Mondello Park in 2006 (17 laps, excluded) and Darren Turner at
Brands Hatch in 2007 (in the race's sector analysis and speed traps). 23 rows
were held back this way. Some cut rows held another race's figures: Jason
Plato and two other front-runners had 27 laps in the 24-lap 2004 Brands
Hatch Race 2, which none of them started.

- 53 rows went from each copy of 2004-2008 (5, 5, 13, 19 and 11 a season).
  In 2009 it picks exactly the rows `non_starters.py` above had already cut
  (22 bundled and 8 website), so it changes nothing there.
- `driverStats` follows `padding_rows.py` (29 entries changed). A driver
  with more than one entry in a season (2009 Mat Jackson, 2013 Will Bratt)
  keeps the stored values: `padding_rows.stats_changes` now skips them. The
  2010-2025 run had given both of Will Bratt's 2013 entries his whole
  season (26 races each); they are back to 9 and 17 races, his WIX Racing
  and Rob Austin Racing rows.

Only rows with pos 0 and no points go, so points and standings stay as they
were. Re-running changes nothing. Rows with a place for a driver the
book does not print (2006 Rob Collard and some 2009 rows such as James Nash
at round 7) are left as found. The 2009 ones went with `season_rows_from_web.py`.
Usage (dry run without `--write`):
`BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I old_padding_rows.py 2004 ... 2009 --write`.

## padding_rows/season_rows_from_web.py

One-off, run 2026-12-20 after `website_copies_fill.py`, first for 2009 (as
`season_2009_rows.py`) then for 2010-2011 and 2012. The bundled
`src/assets/data/season_2009.json` mixed another classification into its
races: rows placed 11th-15th scored 5-4-3-2-1 (the 2012+ scale) though 2009
scored only the top ten. Some rows held another race's result (Anthony Reid
P7 with 9 points at Rockingham Race 3, not classified after 16 laps in the
book) or a driver the book doesn't show at that round (James Nash at
Donington and Knockhill, Johnny Herbert and Anthony Reid at Knockhill).

The 2009 website copy is the source: `website_copies_fill.py` read it from
the books and its points equal the official championship PDF's cell for every
driver in every race. Each bundled race takes the website race's rows and
order with these fields: place, car number, team, laps, time, gap, best lap,
points, fastest lap and pole. A bundled row keeps its `avgLapSpeed`, which the
book check never read. A bundled row whose driver the website race lacks goes.
Matt Hamilton's team is "TH Motorsport" in both copies (the book's entrant
column stops at "TH Motorsport with Inten") and Nick Leason's standings team
follows his rows ("Team AFM").

Result: all 30 races rewritten, 7 rows dropped. 55 rows changed points and
15 moved place. Every driver's race points add up to the official total. The
fastest lap moves to Rob Collard in round 1 Race 1 and to Jonathan Adam in
Race 3, as the book's fastest lap lines print. driverStats is left alone
(see `non_starters.py`) until `driver_stats.py` below. The script checks the renderer reproduces every race
before it edits, then that the bundled races equal the website races and the
points add up. Re-running changes nothing.

2010-2011: the part-season drivers' rows sat in the wrong rounds. 2010 had
Lea Wood, Martin Depper, Arthur Forster and Ben Collins in rounds 1-2 where
the books have them in rounds 9-10. 2011 had Ollie Jackson, Chris Swanwick,
Martin Byford, Tony Hughes and Shaun Hollamby in its first rounds. Those
rows carried places and points the standings never gave them (Lea Wood 37
against an official 0). A website row the bundled race lacks comes in with
the season's most common row shape and an empty `avgLapSpeed`. The 2010
rows with an `l` flag (always false) keep it. Result: 2010 dropped 19 rows
and added 20, 2011 dropped 30 and added 37 (John Thorne's from the rerun of
`website_copies_fill.py`). Fastest laps follow the books: Tom Chilton and
Matt Neal at 2010 Brands Hatch GP (Chilton excluded from Race 2), James Nash
then Matt Neal at 2011 Brands Hatch Indy.
2012: the points were already right. The red-flagged Brands Hatch Indy Race 3
held other races' laps (Gordon Shedden on 15 laps with a 1:45 best lap). The
book's official result is the second part after the restart: Shedden
excluded for not running at the red flag and five drivers out on 0 laps.
Aron Taylor-Smith's two round 1 retirements come in. Round 1 fastest laps
follow the book (Onslow-Cole in Race 1, Plato in Races 2 and 3). 28 races
rewritten, most only to list the non-finishers in the book's order.
Usage (dry run without `--write`): `python3 -I season_rows_from_web.py [YEAR...] --write`.

## padding_rows/driver_stats.py

One-off, run 2026-12-21 after `season_rows_from_web.py`. Every bundled
season's `driverStats` (the Results screen's Stats tab) is rebuilt:
- One entry per driver who has a race row, in the standings table's order
  with its team. Drivers the table lacks come last with the team of their
  last row. Split entries are merged (2009 Jason Plato under "RML" and
  "Racing Silverline", 2013 Will Bratt) and missing ones added (John George
  in 2009-2011 and 2021 guest Andrew Jordan among them).
- New field `fastestLaps` (the column read 0 for every past season) from
  the rows' `fl` flags. The rows give wins and podiums too.
- Poles count one a round, the first flagged row of the round's races, as
  `career_stats.compute_year_standings` does. The stored totals ran from 6 to
  26 for 10 rounds.
- Races and DNFs come from the rows in 2009-2012 (equal to the book-checked
  website copies). Other seasons keep their stored counts summed over a
  driver's entries, since `padding_rows.py` and the scripts after it set them
  to the book's own count where the rows agreed with the book. A driver with
  no stored entry takes the rows' count.

The pole flags were read against each book's qualifying classification
(the combined classification when qualifying ran in parts). They agree in 215
of 219 rounds. At 2017 Donington the book's fastest qualifier (Ashley Sutton)
had times disallowed for track limits and the official championship table
gives the bonus point to Rob Austin, who has the flag. `POLE_FIXES` moves the
other three. The official table confirms each: the pole sitter's Race 1 cell
carries the bonus point. 2014 Knockhill goes to Colin Turkington (fastest
before an 8-place grid penalty) from Sam Tordoff. 2016 Silverstone goes to
Ashley Sutton from Tom Ingram. Jeff Smith gets 2017 Brands Hatch Indy, which
had no flag. Those rows' Race 1 points follow the official cells in both
copies (the website copies carry no flags). Fastest lap flags are missing
from 18 races (2015 has five) and 2005 Brands Hatch Race 3 has two, so the
column is a floor there. Same text edit and checks as the scripts above.
Re-running changes nothing.
Usage (dry run without `--write`): `python3 -I driver_stats.py [YEAR...] --write`.
