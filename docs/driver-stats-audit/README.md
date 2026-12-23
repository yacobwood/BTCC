# Driver stats audit

Generated 2026-12-23 from the app data at `4b0eba01`, the last commit to change `data/` or `src/assets/data/`. The first run read origin/main as of `f23a3bfa` and raised 849 findings. Since then the race rows, official tables and bio facts were corrected (every change is in `corrections_log.json`) and one generator, `tools/scraper/build_driver_stats.py`, rebuilt every derived copy from them (phases 1 and 2 of the single stats table). This run records what is left. Every finding below is also in `findings.json` with the app file and field it concerns. `status.json` records the grade of every value that was checked.

## 1. Summary

- Drivers audited in full: **192**. Older drivers on the Records screen checked for wins and titles: **102**.
- Values graded: **14009**. Confirmed by the primary source and at least one other: **12891**. Confirmed by one source only: **904**. No source covers them: **197**.
- Findings: **48** (849 at the first run). In derived files (the Records screen and the Stats tab): 0. build_driver_stats.py rebuilds those from the race rows, so they are never edited by hand.

| Verdict | Findings |
|---|---|
| Missing | 5 |
| Disputed | 31 |
| Counting rules | 10 |
| No source | 2 |

Findings by field:

| Field | Missing | Disputed | Counting rules | No source |
|---|---|---|---|---|
| Fastest laps |  | 14 |  |  |
| Poles |  | 1 | 6 |  |
| Podiums |  | 4 | 2 |  |
| Starts |  | 5 |  |  |
| Wins |  | 2 | 1 |  |
| Position |  | 2 | 1 |  |
| Season | 3 |  |  |  |
| Records row | 2 |  |  |  |
| btcc.net profile |  |  |  | 2 |
| Class |  | 1 |  |  |
| Team |  | 1 |  |  |
| Points |  | 1 |  |  |

Grades: **confirmed** means the primary document and an independent source agree. **estimate** means one source or a reasoned reading. **needs verification** means the sources split and someone should look.

### Fixed in phases 1 and 2

- **Race rows and official tables follow the TSL documents.** 136 corrections, each logged with its source in corrections_log.json. Most are fastest-lap flags settled race by race (57) and statuses such as DNS or an exclusion (40). The rest are places from amended results and rows the app lacked (Charlie Butler-Henderson at Brands Hatch Indy 2004 among them). Seven Independent class letters and two team names in the official tables now match the TSL standings.
- **One generator builds every stats file.** tools/scraper/build_driver_stats.py counts each season from the race rows and the official table with one set of rules (section 2). It writes data/driver_stats.json for the app to read from phase 3, plus the four copies installed builds read today: records.json, driver_careers.json, the history in drivers.json and driverStats in the season files. The career file's whole-round DNF rule is gone, so the retirements it hid now count.
- **Profiles are complete.** The poles typed by hand into drivers.json (41 seasons) now come from the books. Senna Proctor's six seasons and Daryl De Leon's 2023 and 2024 are filled in. Every current driver also has a 2026 row.
- **Records has one row per person.** Thompson, Muller, Reid and Menu no longer appear twice, nor do spelling pairs such as Aiello and Aïello. The Totals tab shows btcc.net's official wins and titles (Plato 97 and 2) while win rates count only the seasons held race by race (Plato 83 wins from 533 starts since 2004).
- **Bio facts.** Four birthplaces now follow btcc.net and Wikipedia. Taylor-Smith is listed as Irish and Nicolas Hamilton's debut as 2015.

### Still open

- **btcc.net's own counters.** 29 career figures on btcc.net differ from the TSL recount (section 3). Eight are fastest-lap counts that stopped at the end of 2024 and six are 2026 pole counts that credit the Qualifying Race winner. The app keeps the book figure in each case.
- **Seasons before 2004.** Four values from 1995 to 2001 differ between Wikipedia and DriverDB. Phase 5 reads the 2001 to 2003 TSL books, which settles the two in 2001. James Kaye's lower-class seasons of 1988 and 1989 also wait for the phase 5 archive.
- **Entrants with no starts.** Jason Hughes is in the 2009 standings (29th on 0 points) without a start. Danny Buxton and Jac Constable have no start in the seasons held race by race and no official win, so the split-by-tab rule gives them no Records row.
- **Small items for a person to check.** Josh Cook's 2025 class splits the two TSL tables. Stefan Hodgetts' 2004 team and the guest-season places of Jake Hill (2015) and Andy Neate (2016) come from Wikipedia alone, so the app keeps the official table.

## 2. Method

**Who.** Every driver with a career in the app was audited season by season, along with the 2026 grid and the two 2027 signings. The older names on the Records screen were checked for wins and titles against btcc.net.

**Definitions.** Wins and podiums count Race 1 to Race 3 only; the 2026 Qualifying Race scores points but no podium (Sporting Regulations 1.6). A pole is one per round: the qualifying P1 from 2004 and before that the first race's grid (2003) or a marked race (earlier years). A fastest lap counts per championship race. A DNF is a starter not classified as a finisher, which includes exclusions; a car printed DNS is not a starter. Starts are races started.

**Authority.** The TSL round books decide race-level facts and the TSL final standings decide places and points. btcc.net decides the official all-time figures and bio facts. It is the default wherever it publishes a figure. It is challenged only where a TSL document contradicts it or where its counter is visibly out of date. Wikipedia and DriverDB are independent checks; DriverDB pole counts are ignored in years where it counts race poles and for 2026 (it counts the Qualifying Race).

**Coverage.** TSL books cover 2004 to 2026 (all 690 championship races read, 2026 Brands Hatch GP fetched from TSL). TSL standings cover 2003 to 2025. Before 2004 the app's seasons come from Wikipedia, so DriverDB is the only independent check there and most of those values are graded "one source".

**Reader fixes made for this audit.** The older book readers dropped some rows: excluded cars and lines printed in layouts they did not expect. A plain line reader and the "Car N Excluded from Results" notes now fill those gaps (21 rows across 2004 to 2010) and read 2005 Donington Park round 1 in full. Nick Foster retired before the red flag in Race 3 at Brands Hatch Indy 2012 and is listed only on the first-part information sheet, so that sheet is read as well. A first name printed as a lone initial ("C BUTLER-HENDERSON" in two 2004 races) is read too. Every year's classified places run 1 to n with one exception that is in the official document itself (2016 Silverstone Race 1 has no 21st after two exclusions).

**Fastest laps.** Where the app's flag and the book's FASTEST LAP line differ (or Wikipedia's italics name another car) the race is settled by vote: the book line, the book's best-lap column, Wikipedia and the official points cell (a classified driver with no bonus point over their place points cannot hold the fastest lap). The printed line is sometimes wrong: in five 2008 races it names a different car from the book's own best-lap column and Wikipedia. Season fastest-lap counts in this report use the settled answer.

**Ties.** Fifteen season places differ from Wikipedia or DriverDB only because the drivers finished level on points. For thirteen of them the official standings apply the countback, so the app's place is confirmed; the other two sit inside a place DriverDB shares between tied drivers. They are listed in status.json under pointsTies.

**Causes.** Each finding carries a cause where one is known: grid (drivers.json typed by hand), derived (a figure not rebuilt from race rows that already match the book), rows (the race rows differ from the book) or records (records.json differs from the recount). Since phase 2 build_driver_stats.py rebuilds every derived copy from the corrected rows. One finding still carries a cause: Mike Jordan's 2007 fastest laps, where the app matches the book and two other sources give one more.

**Hand check.** On 23 December ten findings and ten confirmed values drawn at random were checked by hand against the cited PDF or page. Nine of the findings held. The tenth (Nick Foster 2012 races and DNFs) came from the red-flag gap described above; the reader now covers it and the finding is gone. All ten confirmed values held, though seven of them are zeros, which are the easiest values to get right.

## 3. Where btcc.net looks wrong

- **Wins: Dan Cammish 18 and Ricky Collard 1.** btcc.net shows the provisional Brands Hatch GP 2026 Race 3 result. The amended TSL classification gives the win to Cammish, so the app's 19 and 0 stand.
- **Fastest laps look frozen at the end of 2024.** For eight current drivers btcc.net's figure equals the TSL count to the end of 2024 exactly (Sutton 47 against 67 now, Rainford 0 against 4). A few others fit no cut-off (Ingram 35 against 52, Morgan 17 against 16).
- **Poles count the 2026 Qualifying Race winner.** For 2026 btcc.net credits the Race 1 pole, which goes to whoever wins the Qualifying Race, where the book and the app count qualifying P1. That explains the gap for six drivers exactly, Sutton and Cammish among them. Ingram 13 against 14 is the one pole count it does not explain.
- **Starts.** Max Buxton shows 12 starts where the books hold 27 (the 2025 season is left out). Shedden, Lloyd, Morgan and Osborne differ from the book count by one or two.

Every career figure where btcc.net and the TSL recount differ:

| Driver | Field | btcc.net | TSL recount | App | Note |
|---|---|---|---|---|---|
| Adam Morgan | Fastest laps | 17 | 16 | 16 | App and the TSL book recount agree on 16; btcc.net shows 17. Keep the app value. |
| Adam Morgan | Starts | 440 | 441 | - | btcc.net 440 starts vs 441 counted from the books |
| Ashley Sutton | Fastest laps | 47 | 67 | 67 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| Ashley Sutton | Poles | 15 | 14 | 14 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |
| Charles Rainford | Fastest laps | 0 | 4 | 4 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| Charles Rainford | Poles | 2 | 1 | 1 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |
| Chris Smiley | Fastest laps | 1 | 2 | 2 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| Dan Cammish | Fastest laps | 9 | 13 | 13 | App and the TSL book recount agree on 13; btcc.net shows 9. Keep the app value. |
| Dan Cammish | Poles | 9 | 8 | 8 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |
| Dan Cammish | Wins | 18 | 19 | 19 | Brands Hatch GP 2026 Race 3: the amended TSL classification gives Cammish the win after a 5 second penalty dropped Ricky Collard. btcc.net's all-time table still shows the provisional result (Cammish 18, Collard 1). The app already follows the amended result through staleWins in data/stats_overrides.json. Keep 19. |
| Daniel Lloyd | Starts | 175 | 174 | - | btcc.net 175 starts vs 174 counted from the books |
| Daniel Rowbottom | Fastest laps | 4 | 7 | 7 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| Daniel Rowbottom | Poles | 4 | 3 | 3 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |
| Gordon Shedden | Fastest laps | 57 | 58 | 58 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| Gordon Shedden | Podiums | 146 | 147 | 147 | App and the TSL book recount agree on 147; btcc.net shows 146. Keep the app value. |
| Gordon Shedden | Starts | 467 | 465 | - | btcc.net 467 starts vs 465 counted from the books |
| Josh Cook | Fastest laps | 26 | 31 | 31 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| Max Buxton | Starts | 12 | 27 | - | btcc.net's 12 starts are the 2026 races only. The TSL books also hold 15 starts in 2025. |
| Mikey Doble | Podiums | 5 | 6 | 6 | App and the TSL book recount agree on 6; btcc.net shows 5. Keep the app value. |
| Ricky Collard | Wins | 1 | 0 | 0 | The one btcc.net win is the provisional Brands Hatch GP 2026 Race 3 result. The amended TSL classification moved it to Cammish. Keep 0. |
| Sam Osborne | Starts | 230 | 231 | - | btcc.net 230 starts vs 231 counted from the books |
| Senna Proctor | Fastest laps | 2 | 3 | 3 | App and the TSL book recount agree on 3; btcc.net shows 2. Keep the app value. |
| Tom Chilton | Fastest laps | 16 | 19 | 19 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| Tom Chilton | Podiums | 73 | 74 | 74 | App and the TSL book recount agree on 74; btcc.net shows 73. Keep the app value. |
| Tom Chilton | Poles | 11 | 12 | 12 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (0 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (1 in 2026). Keep the app value. |
| Tom Ingram | Fastest laps | 35 | 52 | 52 | App and the TSL book recount agree on 52; btcc.net shows 35. Keep the app value. |
| Tom Ingram | Poles | 13 | 14 | 14 | App and the TSL book recount agree on 14; btcc.net shows 13. Keep the app value. |
| Árón Taylor-Smith | Fastest laps | 5 | 6 | 6 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| Árón Taylor-Smith | Poles | 1 | 2 | 2 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (0 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (1 in 2026). Keep the app value. |

## 4. App files that disagree with each other

Where drivers.json and driver_careers.json split and the career file holds the right value, the finding sits with the profile value in section 6 and names drivers.json as the copy to fix.

## 5. Fastest laps race by race

Each race where the app's fastest-lap flag differs from the TSL book's FASTEST LAP line (or Wikipedia names another car) settled by vote. The book's best-lap column and Wikipedia's italics each count once. So does the official points cell: a classified driver whose cell holds no bonus point over their place points cannot have set the fastest lap. From 2024 the standings print only non-zero cells, so that check is not available.

| Year | Round | Race | Why checked | App flag | Book line | Book best lap | Wikipedia | Result |
|---|---|---|---|---|---|---|---|---|
| 2007 | 1 | Race 2 | app vs book | Darren Turner | Colin Turkington | Darren Turner | Darren Turner | App right |
| 2007 | 4 | Race 1 | app vs book | Colin Turkington | Matt Neal | Colin Turkington | Colin Turkington | App right |
| 2007 | 5 | Race 1 | app vs book | Colin Turkington | Matt Neal | Colin Turkington | Colin Turkington | App right |
| 2007 | 8 | Race 1 | app vs book | Darren Turner | Tom Onslow-Cole | Darren Turner | Darren Turner, Tom Onslow-Cole | App right |
| 2007 | 10 | Race 3 | app vs book | Mike Jordan | Matt Neal | Mike Jordan | Mike Jordan | App right |
| 2008 | 1 | Race 1 | app vs book | Colin Turkington | Fabrizio Giovanardi | Colin Turkington | Colin Turkington | App right |
| 2008 | 1 | Race 3 | app vs book | Mat Jackson | Matt Neal | Mat Jackson | Mat Jackson | App right |
| 2008 | 5 | Race 2 | app vs book | Steven Kane | Jason Plato | Steven Kane | Steven Kane | App right |
| 2008 | 7 | Race 2 | app vs book | Colin Turkington | Tom Onslow-Cole | Colin Turkington | Colin Turkington | App right |
| 2008 | 9 | Race 1 | app vs book | Mat Jackson | Jason Plato | Mat Jackson | Mat Jackson | App right |
| 2008 | 10 | Race 1 | app vs book | Steven Kane | Darren Turner | Steven Kane | Steven Kane | App right |
| 2008 | 10 | Race 2 | app vs book | Mat Jackson | Matt Neal | Mat Jackson | Mat Jackson | App right |
| 2010 | 1 | Race 3 | app vs book | Rob Collard | Gordon Shedden | Rob Collard | Rob Collard | App right |
| 2021 | 8 | Race 2 | app vs book | Senna Proctor | Andrew Jordan |  | Senna Proctor | App right |
| 2004 | 8 | Race 3 | Wikipedia vs book | Shaun Watson-Smith | Shaun Watson-Smith | Robert Huff, Shaun Watson-Smith | Robert Huff, Shaun Watson-Smith | App right |
| 2005 | 9 | Race 3 | Wikipedia vs book | Gareth Howell | Gareth Howell | Gareth Howell | Gareth Howell, Jason Plato | App right |
| 2007 | 5 | Race 2 | Wikipedia vs book | Fabrizio Giovanardi | Fabrizio Giovanardi | Fabrizio Giovanardi, Mike Jordan | Fabrizio Giovanardi, Mike Jordan | App right |
| 2013 | 2 | Race 2 | Wikipedia vs book | Jeff Smith | Jeff Smith |  | Jeff Smith, Matt Neal | App right |
| 2014 | 2 | Race 1 | Wikipedia vs book | Rob Austin | Rob Austin |  | Jason Plato, Rob Austin | App right |
| 2016 | 9 | Race 1 | Wikipedia vs book | Adam Morgan | Adam Morgan |  | Adam Morgan, Tom Ingram | App right |
| 2024 | 3 | Race 1 | Wikipedia vs book | Tom Ingram | Tom Ingram |  | Jake Hill, Tom Ingram | App right |
| 2024 | 3 | Race 2 | Wikipedia vs book | Árón Taylor-Smith | Árón Taylor-Smith |  | Jake Hill, Árón Taylor-Smith | App right |

Pole flags in the race rows agree with the book's qualifying P1 in every round but these:

- 2017 round 2: app Rob Austin, book Ashley SUTTON (resolved: Book P1 Ashley Sutton had the qualifying times disallowed for track limits; the official standings give Austin the pole point (Race 4 cell).)

## 6. Drivers A-Z

Each driver's table lists the findings on what the profile shows. Figures in the derived files (Records screen and Stats tab) follow on one line per file.

### Hunter Abbott

Seasons in the app: 2014-2016 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Hunter_Abbott)

Confirmed: 54 · one source: 2 · no source: 0 · findings: 0

### Jonathan Adam

Seasons in the app: 2009-2009 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Jonny_Adam)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Matt Allison

Seasons in the app: 2007-2008 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Matt_Allison)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Rob Austin

Seasons in the app: 2011-2020 (9) · [Wikipedia](https://en.wikipedia.org/wiki/Rob_Austin)

Confirmed: 144 · one source: 2 · no source: 0 · findings: 0

### Tom Barley

Seasons in the app: 2013-2013 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Barley)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Simon Belcher

Seasons in the app: 2014-2015 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Simon_Belcher)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Martyn Bell

Seasons in the app: 2006-2009 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Martyn_Bell)

Confirmed: 68 · one source: 3 · no source: 0 · findings: 0

### Ryan Bensley

Seasons in the app: 2025-2026 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Ryan_Bensley) · [btcc.net](https://btcc.net/driver/ryan-bensley/): 21 races, 0 wins, 0 podiums, 0 poles, 0 fastest laps

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Michael Bentwood

Seasons in the app: 2003-2004 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Michael_Bentwood)

Confirmed: 25 · one source: 4 · no source: 5 · findings: 0

### Simon Blanckley

Seasons in the app: 2007-2007 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Simon_Blanckley)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Mark Blundell

Seasons in the app: 2019-2019 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Mark_Blundell)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Carl Boardley

Seasons in the app: 2018-2022 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Carl_Boardley)

Confirmed: 83 · one source: 3 · no source: 0 · findings: 0

### Tom Boardman

Seasons in the app: 2001-2018 (6) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Boardman_%28racing_driver%29)

Confirmed: 57 · one source: 4 · no source: 19 · findings: 0

### Will Bratt

Seasons in the app: 2012-2013 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Will_Bratt)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Carl Breeze

Seasons in the app: 2002-2004 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Carl_Breeze)

Confirmed: 36 · one source: 6 · no source: 0 · findings: 0

### Ollie Brown

Seasons in the app: 2020-2020 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Ollie_Brown_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Will Burns

Seasons in the app: 2017-2017 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Will_Burns_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Kelvin Burt

Seasons in the app: 1990-2004 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Kelvin_Burt)

Confirmed: 52 · one source: 10 · no source: 10 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 1990 | Podiums | Counting rules | 0 | - | confirmed | - | [Wikipedia](https://en.wikipedia.org/wiki/Kelvin_Burt): -<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1990/standings): 2 | A class B season: DriverDB counts class results, btcc.net's all-time wins count none of them and the app follows btcc.net |
| 1990 | Wins | Counting rules | 0 | - | confirmed | - | [Wikipedia](https://en.wikipedia.org/wiki/Kelvin_Burt): -<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1990/standings): 1 | A class B season: DriverDB counts class results, btcc.net's all-time wins count none of them and the app follows btcc.net |

### Mike Bushell

Seasons in the app: 2013-2020 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Mike_Bushell_%28racing_driver%29)

Confirmed: 83 · one source: 3 · no source: 0 · findings: 0

### Rory Butcher

Seasons in the app: 2017-2023 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Rory_Butcher)

Confirmed: 113 · one source: 3 · no source: 0 · findings: 0

### Jack Butel

Seasons in the app: 2020-2023 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Jack_Butel)

Confirmed: 69 · one source: 2 · no source: 0 · findings: 0

### Charlie Butler-Henderson

Seasons in the app: 2004-2004 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Charlie_Butler-Henderson)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Danny Buxton

Seasons in the app: 2003-2003 (1) · no Wikipedia article

Confirmed: 2 · one source: 2 · no source: 5 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | Missing | - | Danny Buxton | confirmed | - | driver_careers.json: 1 (data/driver_careers.json) | No Records screen row for this driver |

### Max Buxton

Seasons in the app: 2025-2026 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Max_Buxton) · [btcc.net](https://btcc.net/driver/max-buxton/): 12 races, 0 wins, 0 podiums, 0 poles, 0 fastest laps

Confirmed: 39 · one source: 2 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Starts | Disputed | - | 27 | needs verification | - | [btcc.net profile](https://btcc.net/driver/max-buxton/): 12<br>TSL books 2004-2026 + earlier seasons: 27<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Max_Buxton): 27 [15 to the end of 2025, 12 in 2026 from the book] | btcc.net's 12 starts are the 2026 races only. The TSL books also hold 15 starts in 2025. |

### Martin Byford

Seasons in the app: 2011-2011 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Martin_Byford)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### Michael Caine

Seasons in the app: 2011-2019 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Michael_Caine_%28racing_driver%29)

Confirmed: 84 · one source: 2 · no source: 0 · findings: 0

### Dan Cammish

Seasons in the app: 2018-2026 (9) · [Wikipedia](https://en.wikipedia.org/wiki/Dan_Cammish) · [btcc.net](https://btcc.net/driver/dan-cammish/): 237 races, 19 wins, 69 podiums, 9 poles, 9 fastest laps

Confirmed: 141 · one source: 3 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 13 | 13 | needs verification | - | [btcc.net profile](https://btcc.net/driver/dan-cammish/): 9<br>TSL books 2004-2026 + earlier seasons: 13<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Dan_Cammish): 13 [12 to the end of 2025, 1 in 2026 from the book] | App and the TSL book recount agree on 13; btcc.net shows 9. Keep the app value. |
| career | Poles | Counting rules | 8 | 8 | confirmed | - | [btcc.net profile](https://btcc.net/driver/dan-cammish/): 9<br>TSL books 2004-2026 + earlier seasons: 8<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Dan_Cammish): 8 [8 to the end of 2025] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |
| career | Wins | Disputed | 19 | 19 | confirmed | - | [btcc.net all-time wins](https://btcc.net/history/statistics/drivers/): 18<br>TSL books + pre-2004 seasons: 19 [TSL amended 2026 Brands Hatch GP Race 3 classification (tsl-timing.com TOCA/2026/264103trg.pdf): Ricky Collard given a 5 s penalty, Cammish classified first. bt]<br>[TSL amended classification](https://www.tsl-timing.com/file/?f=TOCA/2026/264103trg.pdf): Cammish first, Collard penalised<br>[TSL amended classification](https://www.tsl-timing.com/file/?f=TOCA/2026/264103trg.pdf): Cammish first, Collard penalised | Brands Hatch GP 2026 Race 3: the amended TSL classification gives Cammish the win after a 5 second penalty dropped Ricky Collard. btcc.net's all-time table still shows the provisional result (Cammish 18, Collard 1). The app already follows the amended result through staleWins in data/stats_overrides.json. Keep 19. |

### Josh Caygill

Seasons in the app: 2018-2018 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Josh_Caygill)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Tom Chilton

Seasons in the app: 2002-2026 (20) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Chilton) · [btcc.net](https://btcc.net/driver/tom-chilton/): 562 races, 19 wins, 73 podiums, 11 poles, 16 fastest laps

Confirmed: 286 · one source: 8 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 19 | 19 | confirmed | - | [btcc.net profile](https://btcc.net/driver/tom-chilton/): 16<br>TSL books 2004-2026 + earlier seasons: 19<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Tom_Chilton): 19 [19 to the end of 2025] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| career | Podiums | Disputed | 74 | 74 | needs verification | - | [btcc.net profile](https://btcc.net/driver/tom-chilton/): 73<br>TSL books 2004-2026 + earlier seasons: 74<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Tom_Chilton): 74 [70 to the end of 2025, 4 in 2026 from the book] | App and the TSL book recount agree on 74; btcc.net shows 73. Keep the app value. |
| career | Poles | Counting rules | 12 | 12 | confirmed | - | [btcc.net profile](https://btcc.net/driver/tom-chilton/): 11<br>TSL books 2004-2026 + earlier seasons: 12<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Tom_Chilton): 12 [11 to the end of 2025, 1 in 2026 from the book] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (0 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (1 in 2026). Keep the app value. |

### Jack Clarke

Seasons in the app: 2014-2014 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Jack_Clarke_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Max Coates

Seasons in the app: 2015-2015 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Max_Coates)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### James Cole

Seasons in the app: 2013-2018 (6) · [Wikipedia](https://en.wikipedia.org/wiki/James_Cole_%28racing_driver%29)

Confirmed: 98 · one source: 3 · no source: 0 · findings: 0

### Ricky Collard

Seasons in the app: 2018-2026 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Ricky_Collard) · [btcc.net](https://btcc.net/driver/ricky-collard/): 99 races, 0 wins, 10 podiums, 0 poles, 1 fastest laps

Confirmed: 67 · one source: 3 · no source: 1 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Wins | Disputed | 0 | 0 | confirmed | - | [btcc.net all-time wins](https://btcc.net/history/statistics/drivers/): 1<br>TSL books + pre-2004 seasons: 0 [Same amended 2026 Brands Hatch GP Race 3 result: Collard dropped from first after a 5 s penalty, so Collard has no BTCC win.]<br>[TSL amended classification](https://www.tsl-timing.com/file/?f=TOCA/2026/264103trg.pdf): Cammish first, Collard penalised<br>[TSL amended classification](https://www.tsl-timing.com/file/?f=TOCA/2026/264103trg.pdf): Cammish first, Collard penalised | The one btcc.net win is the provisional Brands Hatch GP 2026 Race 3 result. The amended TSL classification moved it to Cammish. Keep 0. |

### Rob Collard

Seasons in the app: 2000-2019 (20) · [Wikipedia](https://en.wikipedia.org/wiki/Rob_Collard)

Confirmed: 256 · one source: 6 · no source: 21 · findings: 0

### Ben Collins

Seasons in the app: 2010-2010 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Ben_Collins_%28racing_driver%29)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### Jac Constable

Seasons in the app: 2020-2020 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Jac_Constable)

Confirmed: 16 · one source: 1 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | Missing | - | Jac Constable | confirmed | - | driver_careers.json: 1 (data/driver_careers.json) | No Records screen row for this driver |

### Josh Cook

Seasons in the app: 2015-2026 (12) · [Wikipedia](https://en.wikipedia.org/wiki/Josh_Cook) · [btcc.net](https://btcc.net/driver/josh-cook/): 350 races, 23 wins, 61 podiums, 6 poles, 26 fastest laps

Confirmed: 186 · one source: 3 · no source: 0 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2025 | Class | Disputed | I | - | needs verification | - | TSL standings: M (Post Race Docs/Chapionship points/2025.pdf (Cl column))<br>TSL Independents Trophy table: listed (Post Race Docs/Chapionship points/2025.pdf) | The TSL drivers table and Independents Trophy table disagree with each other |
| career | Fastest laps | Disputed | 31 | 31 | confirmed | - | [btcc.net profile](https://btcc.net/driver/josh-cook/): 26<br>TSL books 2004-2026 + earlier seasons: 31<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Josh_Cook): 31 [27 to the end of 2025, 4 in 2026 from the book] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |

### Tom Coronel

Seasons in the app: 2007-2007 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Coronel)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Michael Crees

Seasons in the app: 2019-2025 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Michael_Crees)

Confirmed: 84 · one source: 2 · no source: 0 · findings: 0

### Ian Curley

Seasons in the app: 2005-2005 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Ian_Curley)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Luke Davenport

Seasons in the app: 2017-2017 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Luke_Davenport)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Martin Depper

Seasons in the app: 2010-2017 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Martin_Depper)

Confirmed: 82 · one source: 4 · no source: 0 · findings: 0

### Mikey Doble

Seasons in the app: 2023-2026 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Mikey_Doble) · [btcc.net](https://btcc.net/driver/mikey-doble/): 119 races, 3 wins, 5 podiums, 2 poles, 0 fastest laps

Confirmed: 67 · one source: 3 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Podiums | Disputed | 6 | 6 | needs verification | - | [btcc.net profile](https://btcc.net/driver/mikey-doble/): 5<br>TSL books 2004-2026 + earlier seasons: 6<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Mikey_Doble): 6 [2 to the end of 2025, 4 in 2026 from the book] | App and the TSL book recount agree on 6; btcc.net shows 5. Keep the app value. |

### Martin Donnelly

Seasons in the app: 2015-2015 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Martin_Donnelly_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### James Dorlin

Seasons in the app: 2025-2026 (2) · [Wikipedia](https://en.wikipedia.org/wiki/James_Dorlin) · [btcc.net](https://btcc.net/driver/james-dorlin/): 39 races, 0 wins, 0 podiums, 0 poles, 0 fastest laps

Confirmed: 38 · one source: 3 · no source: 0 · findings: 0

### Darren Dowling

Seasons in the app: 2006-2006 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Darren_Dowling)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### Michael Doyle

Seasons in the app: 2008-2008 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Michael_Doyle_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Dan Eaves

Seasons in the app: 2000-2009 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Dan_Eaves)

Confirmed: 73 · one source: 8 · no source: 7 · findings: 0

### Jade Edwards

Seasons in the app: 2020-2023 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Jade_Edwards)

Confirmed: 68 · one source: 3 · no source: 0 · findings: 0

### Michael Epps

Seasons in the app: 2016-2017 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Michael_Epps)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Tom Ferrier

Seasons in the app: 2000-2007 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Ferrier)

Confirmed: 45 · one source: 5 · no source: 7 · findings: 0

### Kelvin Fletcher

Seasons in the app: 2016-2016 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Kelvin_Fletcher)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Arthur Forster

Seasons in the app: 2010-2010 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Arthur_Forster)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Nick Foster

Seasons in the app: 2011-2015 (5) · no Wikipedia article

Confirmed: 70 · one source: 15 · no source: 1 · findings: 0

### Howard Fuller

Seasons in the app: 2012-2013 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Howard_Fuller_%28racing_driver%29)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Kieran Gallagher

Seasons in the app: 2013-2015 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Kieran_Gallagher)

Confirmed: 38 · one source: 3 · no source: 0 · findings: 0

### George Gamble

Seasons in the app: 2022-2023 (2) · [Wikipedia](https://en.wikipedia.org/wiki/George_Gamble_%28racing_driver%29)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Glynn Geddie

Seasons in the app: 2014-2021 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Glynn_Geddie)

Confirmed: 69 · one source: 2 · no source: 0 · findings: 0

### John George

Seasons in the app: 2004-2011 (6) · [Wikipedia](https://en.wikipedia.org/wiki/John_George_%28racing_driver%29)

Confirmed: 98 · one source: 3 · no source: 0 · findings: 0

### Lewis Gilbert

Seasons in the app: 2026-2026 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Lewis_Gilbert_%28racing_driver%29) · [btcc.net](https://btcc.net/driver/lewis-gilbert/): 16 races, 0 wins, 0 podiums, 0 poles, 0 fastest laps

Confirmed: 23 · one source: 2 · no source: 1 · findings: 0

### Tony Gilham

Seasons in the app: 2011-2016 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Tony_Gilham)

Confirmed: 69 · one source: 2 · no source: 0 · findings: 0

### Fabrizio Giovanardi

Seasons in the app: 2006-2014 (6) · [Wikipedia](https://en.wikipedia.org/wiki/Fabrizio_Giovanardi)

Confirmed: 99 · one source: 2 · no source: 0 · findings: 0

### Joe Girling

Seasons in the app: 2013-2013 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Joe_Girling)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### Philip Glew

Seasons in the app: 2010-2010 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Phil_Glew)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Jack Goff

Seasons in the app: 2013-2021 (9) · [Wikipedia](https://en.wikipedia.org/wiki/Jack_Goff)

Confirmed: 142 · one source: 4 · no source: 0 · findings: 0

### James Gornall

Seasons in the app: 2020-2023 (3) · [Wikipedia](https://en.wikipedia.org/wiki/James_Gornall_%28racing_driver%29)

Confirmed: 54 · one source: 2 · no source: 0 · findings: 0

### Liam Griffin

Seasons in the app: 2011-2013 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Liam_Griffin_%28racing_driver%29)

Confirmed: 54 · one source: 2 · no source: 0 · findings: 0

### Farique Hairuman

Seasons in the app: 2004-2004 (1) · no Wikipedia article

Confirmed: 21 · one source: 4 · no source: 1 · findings: 0

### Max Hall

Seasons in the app: 2025-2025 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Max_Hall_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Nick Halstead

Seasons in the app: 2021-2026 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Nick_Halstead) · [btcc.net](https://btcc.net/driver/nick-halstead/): 99 races, 0 wins, 0 podiums, 0 poles, 0 fastest laps

Confirmed: 84 · one source: 2 · no source: 0 · findings: 0

### Matthew Hamilton

Seasons in the app: 2009-2010 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Matt_Hamilton_%28racing_driver%29)

Confirmed: 38 · one source: 3 · no source: 0 · findings: 0

### Nicolas Hamilton

Seasons in the app: 2015-2026 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Nicolas_Hamilton)

Confirmed: 127 · one source: 3 · no source: 0 · findings: 0

### Ethan Hammerton

Seasons in the app: 2018-2020 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Ethan_Hammerton)

Confirmed: 38 · one source: 3 · no source: 0 · findings: 0

### Ash Hand

Seasons in the app: 2022-2022 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Ash_Hand)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Richard Hawken

Seasons in the app: 2015-2015 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Richard_Hawken)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Jessica Hawkins

Seasons in the app: 2020-2021 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Jessica_Hawkins)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Johnny Herbert

Seasons in the app: 2009-2009 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Johnny_Herbert)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Jake Hill

Seasons in the app: 2013-2025 (12) · [Wikipedia](https://en.wikipedia.org/wiki/Jake_Hill_%28racing_driver%29)

Confirmed: 187 · one source: 2 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2015 | Position | Disputed | 0 | 38 | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/Jake_Hill_%28racing_driver%29): 38<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2015/standings): - |  |

### Luke Hines

Seasons in the app: 2003-2014 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Luke_Hines)

Confirmed: 55 · one source: 4 · no source: 5 · findings: 0

### Stefan Hodgetts

Seasons in the app: 2004-2004 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Stefan_Hodgetts)

Confirmed: 23 · one source: 2 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2004 | Team | Disputed | Team Sureterm | GA Motorsports | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/Stefan_Hodgetts): GA Motorsports | Team name does not match the sources (sponsor names change; check) |

### Shaun Hollamby

Seasons in the app: 2010-2013 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Shaun_Hollamby)

Confirmed: 52 · one source: 4 · no source: 0 · findings: 0

### Robb Holland

Seasons in the app: 2012-2015 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Robb_Holland)

Confirmed: 69 · one source: 2 · no source: 0 · findings: 0

### Barry Horne

Seasons in the app: 2015-2015 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Barry_Horne_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Mark Howard

Seasons in the app: 2016-2016 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Mark_Howard_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Gareth Howell

Seasons in the app: 2000-2008 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Gareth_Howell)

Confirmed: 82 · one source: 7 · no source: 14 · findings: 0

### Robert Huff

Seasons in the app: 2004-2024 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Rob_Huff)

Confirmed: 69 · one source: 2 · no source: 0 · findings: 0

### Jason Hughes

Seasons in the app: 2003-2008 (6) · no Wikipedia article

Confirmed: 70 · one source: 16 · no source: 8 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2009 | Season | Missing | - | pos 29, points 0, team KWR Spo, cls I | estimate | - | TSL standings: P29 0 pts (Post Race Docs/Chapionship points/2009.pdf) | Listed in the official standings with no starts; add only if the app lists entrants who never started |

### Tony Hughes

Seasons in the app: 2011-2012 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Tony_Hughes_%28racing_driver%29)

Confirmed: 38 · one source: 3 · no source: 0 · findings: 0

### Marc Hynes

Seasons in the app: 2014-2014 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Marc_Hynes)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Tom Ingram

Seasons in the app: 2014-2026 (13) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Ingram) · [btcc.net](https://btcc.net/driver/tom-ingram/): 387 races, 45 wins, 125 podiums, 13 poles, 35 fastest laps

Confirmed: 200 · one source: 4 · no source: 0 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 52 | 52 | needs verification | - | [btcc.net profile](https://btcc.net/driver/tom-ingram/): 35<br>TSL books 2004-2026 + earlier seasons: 52<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Tom_Ingram): 52 [47 to the end of 2025, 5 in 2026 from the book] | App and the TSL book recount agree on 52; btcc.net shows 35. Keep the app value. |
| career | Poles | Disputed | 14 | 14 | needs verification | - | [btcc.net profile](https://btcc.net/driver/tom-ingram/): 13<br>TSL books 2004-2026 + earlier seasons: 14<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Tom_Ingram): 14 [12 to the end of 2025, 2 in 2026 from the book] | App and the TSL book recount agree on 14; btcc.net shows 13. Keep the app value. |

### Mat Jackson

Seasons in the app: 2001-2017 (12) · [Wikipedia](https://en.wikipedia.org/wiki/Mat_Jackson)

Confirmed: 174 · one source: 3 · no source: 7 · findings: 0

### Ollie Jackson

Seasons in the app: 2011-2022 (11) · [Wikipedia](https://en.wikipedia.org/wiki/Ollie_Jackson)

Confirmed: 172 · one source: 4 · no source: 0 · findings: 0

### Chris James

Seasons in the app: 2011-2012 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Chris_James_%28racing_driver%29)

Confirmed: 38 · one source: 3 · no source: 0 · findings: 0

### Stephen Jelley

Seasons in the app: 2008-2025 (10) · [Wikipedia](https://en.wikipedia.org/wiki/Stephen_Jelley)

Confirmed: 158 · one source: 3 · no source: 0 · findings: 0

### Martin Johnson

Seasons in the app: 2009-2010 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Martin_Johnson_%28racing_driver%29)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Adam Jones

Seasons in the app: 2006-2009 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Adam_Jones_%28racing_driver%29)

Confirmed: 69 · one source: 2 · no source: 0 · findings: 0

### Mark Jones

Seasons in the app: 2006-2006 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Mark_Jones_%28racing_driver%29)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### Andrew Jordan

Seasons in the app: 2008-2021 (13) · [Wikipedia](https://en.wikipedia.org/wiki/Andrew_Jordan_%28racing_driver%29)

Confirmed: 203 · one source: 2 · no source: 0 · findings: 0

### Mike Jordan

Seasons in the app: 1989-2008 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Mike_Jordan_%28racing_driver%29)

Confirmed: 58 · one source: 2 · no source: 2 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 1989 | Podiums | Counting rules | 0 | - | confirmed | - | [Wikipedia](https://en.wikipedia.org/wiki/Mike_Jordan_%28racing_driver%29): -<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1989/standings): 2 | A class C season: DriverDB counts class results, btcc.net's all-time wins count none of them and the app follows btcc.net |
| 2007 | Fastest laps | Disputed | 2 | 2 | needs verification | not rebuilt | TSL books: 2 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R8 Race 3, R10 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Mike_Jordan_%28racing_driver%29): 3<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2007/standings): 3<br>App race rows (season file recount): 2 (src/assets/data/season_2007.json) | The race-by-race vote moved the app's race rows to the book's 2 fastest laps. Wikipedia and DriverDB give 3; the one race behind their higher figure is not settled. |

### Derek Palmer Jr.

Seasons in the app: 2015-2015 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Derek_Palmer_Jr.)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Rick Parfitt Jr.

Seasons in the app: 2021-2022 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Rick_Parfitt_Jr.)

Confirmed: 37 · one source: 4 · no source: 0 · findings: 0

### Steven Kane

Seasons in the app: 2008-2010 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Steven_Kane)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Osamu Kawashima

Seasons in the app: 2026-2026 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Osamu_Kawashima) · [btcc.net](https://btcc.net/driver/osamu-kawashima/): 2 races, 0 wins, 0 podiums, 0 poles, 0 fastest laps

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### James Kaye

Seasons in the app: 1992-2013 (14) · [Wikipedia](https://en.wikipedia.org/wiki/James_Kaye)

Confirmed: 119 · one source: 17 · no source: 21 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 1988 | Season | Missing | - | pos 58, points 1, team Demon Tweeks, cls C, note lower class: no wins, podiums, poles or fastest laps counted (btcc.net rule) | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/James_Kaye): 58th 1 pts (Demon Tweeks)<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1988/standings): P54 1 pts, 2 events |  |
| 1989 | Season | Missing | - | pos 51, points 2, team Demon Tweeks, cls B, note lower class: no wins, podiums, poles or fastest laps counted (btcc.net rule) | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/James_Kaye): 51st 2 pts (Demon Tweeks)<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1989/standings): P50 2 pts, 1 events |  |
| 1995 | Points | Disputed | 26 | 25 | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/James_Kaye): 25<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1995/standings): 26 | Sources split |

### Justin Keen

Seasons in the app: 2004-2004 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Justin_Keen_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Rick Kerry

Seasons in the app: 2007-2007 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Rick_Kerry)

Confirmed: 22 · one source: 4 · no source: 0 · findings: 0

### Erkut Kizilirmak

Seasons in the app: 2006-2008 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Erkut_K%C4%B1z%C4%B1l%C4%B1rmak)

Confirmed: 53 · one source: 3 · no source: 0 · findings: 0

### Nick Leason

Seasons in the app: 2006-2009 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Nick_Leason)

Confirmed: 51 · one source: 5 · no source: 0 · findings: 0

### Fiona Leggate

Seasons in the app: 2005-2007 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Fiona_Leggate)

Confirmed: 52 · one source: 4 · no source: 0 · findings: 0

### Daryl De Leon

Seasons in the app: 2023-2026 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Daryl_De_Leon)

Confirmed: 68 · one source: 3 · no source: 0 · findings: 0

### Finn Leslie

Seasons in the app: 2025-2025 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Finn_Leslie)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Stewart Lines

Seasons in the app: 2015-2017 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Stewart_Lines)

Confirmed: 54 · one source: 2 · no source: 0 · findings: 0

### Daniel Lloyd

Seasons in the app: 2010-2026 (9) · [Wikipedia](https://en.wikipedia.org/wiki/Daniel_Lloyd_%28racing_driver%29) · [btcc.net](https://btcc.net/driver/daniel-lloyd/): 175 races, 5 wins, 9 podiums, 0 poles, 4 fastest laps

Confirmed: 143 · one source: 3 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Starts | Disputed | - | 174 | needs verification | - | [btcc.net profile](https://btcc.net/driver/daniel-lloyd/): 175<br>TSL books 2004-2026 + earlier seasons: 174<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Daniel_Lloyd_%28racing_driver%29): 175 [165 to the end of 2025, 10 in 2026 from the book] | btcc.net 175 starts vs 174 counted from the books |

### Alex MacDowall

Seasons in the app: 2010-2011 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Alex_MacDowall)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Richard Marsh

Seasons in the app: 2003-2007 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Richard_Marsh_%28racing_driver%29)

Confirmed: 52 · one source: 7 · no source: 5 · findings: 0

### Alex Martin

Seasons in the app: 2015-2016 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Alex_Martin_%28racing_driver%29)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Aaron Mason

Seasons in the app: 2013-2013 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Aaron_Mason)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Liam McMillan

Seasons in the app: 2009-2009 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Liam_McMillan)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### Alain Menu

Seasons in the app: 1992-2015 (12) · [Wikipedia](https://en.wikipedia.org/wiki/Alain_Menu)

Confirmed: 108 · one source: 20 · no source: 0 · findings: 0

### Jack Mitchell

Seasons in the app: 2021-2021 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Jack_Mitchell_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Aiden Moffat

Seasons in the app: 2013-2026 (14) · [Wikipedia](https://en.wikipedia.org/wiki/Aiden_Moffat) · [btcc.net](https://btcc.net/driver/aiden-moffat/): 390 races, 6 wins, 19 podiums, 2 poles, 2 fastest laps

Confirmed: 217 · one source: 4 · no source: 0 · findings: 0

### Adam Morgan

Seasons in the app: 2012-2026 (15) · [Wikipedia](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29) · [btcc.net](https://btcc.net/driver/adam-morgan/): 440 races, 14 wins, 52 podiums, 3 poles, 17 fastest laps

Confirmed: 232 · one source: 3 · no source: 0 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 16 | 16 | needs verification | - | [btcc.net profile](https://btcc.net/driver/adam-morgan/): 17<br>TSL books 2004-2026 + earlier seasons: 16<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 16 [14 to the end of 2025, 2 in 2026 from the book] | App and the TSL book recount agree on 16; btcc.net shows 17. Keep the app value. |
| career | Starts | Disputed | - | 441 | needs verification | - | [btcc.net profile](https://btcc.net/driver/adam-morgan/): 440<br>TSL books 2004-2026 + earlier seasons: 441<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 440 [410 to the end of 2025, 30 in 2026 from the book] | btcc.net 440 starts vs 441 counted from the books |

### Alan Morrison

Seasons in the app: 2000-2009 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Alan_Morrison_%28racing_driver%29)

Confirmed: 37 · one source: 6 · no source: 7 · findings: 0

### Yvan Muller

Seasons in the app: 1998-2005 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Yvan_Muller)

Confirmed: 74 · one source: 14 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2001 | Fastest laps | Disputed | 11 | 10 | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/Yvan_Muller): 11<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2001/standings): 10 | Sources split |

### Eoin Murray

Seasons in the app: 2006-2007 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Eoin_Murray)

Confirmed: 38 · one source: 3 · no source: 0 · findings: 0

### James Nash

Seasons in the app: 2009-2018 (4) · [Wikipedia](https://en.wikipedia.org/wiki/James_Nash_%28racing_driver%29)

Confirmed: 69 · one source: 2 · no source: 0 · findings: 0

### Matt Neal

Seasons in the app: 1991-2020 (30) · [Wikipedia](https://en.wikipedia.org/wiki/Matt_Neal)

Confirmed: 337 · one source: 32 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2000 | Podiums | Disputed | 5 | 4 | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/Matt_Neal): 5<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2000/standings): 4 | Wikipedia's race cells show five top-three finishes, a Brands Hatch win among them. DriverDB's 4 looks like a miss. Keep 5 unless the 2000 results say otherwise. |

### Andy Neate

Seasons in the app: 2001-2021 (9) · [Wikipedia](https://en.wikipedia.org/wiki/Andy_Neate)

Confirmed: 128 · one source: 2 · no source: 7 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2016 | Position | Disputed | 0 | 34 | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/Andy_Neate): 34<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2016/standings): - |  |

### Dave Newsham

Seasons in the app: 2011-2017 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Dave_Newsham)

Confirmed: 113 · one source: 3 · no source: 0 · findings: 0

### David Nye

Seasons in the app: 2013-2013 (1) · [Wikipedia](https://en.wikipedia.org/wiki/David_Nye_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Tom Oliphant

Seasons in the app: 2018-2022 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Oliphant_%28racing_driver%29)

Confirmed: 84 · one source: 2 · no source: 0 · findings: 0

### Stuart Oliver

Seasons in the app: 2008-2008 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Stuart_Oliver_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Paul O'Neill

Seasons in the app: 2001-2013 (10) · [Wikipedia](https://en.wikipedia.org/wiki/Paul_O%27Neill_%28racing_driver%29)

Confirmed: 126 · one source: 7 · no source: 7 · findings: 0

### Tom Onslow-Cole

Seasons in the app: 2007-2020 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Onslow-Cole)

Confirmed: 129 · one source: 2 · no source: 0 · findings: 0

### Sam Osborne

Seasons in the app: 2019-2026 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Sam_Osborne_%28racing_driver%29) · [btcc.net](https://btcc.net/driver/sam-osborne/): 230 races, 1 wins, 2 podiums, 0 poles, 0 fastest laps

Confirmed: 128 · one source: 3 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Starts | Disputed | - | 231 | needs verification | - | [btcc.net profile](https://btcc.net/driver/sam-osborne/): 230<br>TSL books 2004-2026 + earlier seasons: 231<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Sam_Osborne_%28racing_driver%29): 231 [205 to the end of 2025, 26 in 2026 from the book] | btcc.net 230 starts vs 231 counted from the books |

### Tom Ovenden

[Wikipedia](https://en.wikipedia.org/wiki/Tom_Ovenden)

Confirmed: 2 · one source: 0 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| bio | btcc.net profile | No source | - | - | - | - | [btcc.net profile](https://btcc.net/driver/tom-ovenden/): 404 | 2027 signing: btcc.net has no profile yet |

### Dexter Patterson

Seasons in the app: 2022-2026 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Dexter_Patterson) · [btcc.net](https://btcc.net/driver/dexter-patterson/): 120 races, 0 wins, 1 podiums, 0 poles, 0 fastest laps

Confirmed: 69 · one source: 2 · no source: 0 · findings: 0

### Ronan Pearson

Seasons in the app: 2023-2025 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Ronan_Pearson)

Confirmed: 54 · one source: 2 · no source: 0 · findings: 0

### Bradley Philpot

Seasons in the app: 2020-2020 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Bradley_Philpot)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### James Pickford

Seasons in the app: 2005-2005 (1) · [Wikipedia](https://en.wikipedia.org/wiki/James_Pickford)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Ollie Pidgley

Seasons in the app: 2018-2018 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Ollie_Pidgley)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### David Pinkney

Seasons in the app: 1989-2011 (8) · [Wikipedia](https://en.wikipedia.org/wiki/David_Pinkney)

Confirmed: 92 · one source: 12 · no source: 0 · findings: 0

### Jason Plato

Seasons in the app: 1997-2022 (23) · [Wikipedia](https://en.wikipedia.org/wiki/Jason_Plato)

Confirmed: 309 · one source: 12 · no source: 0 · findings: 0

### Jim Pocklington

Seasons in the app: 2007-2007 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Jim_Pocklington)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### Will Powell

Seasons in the app: 2022-2023 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Will_Powell_%28racing_driver%29)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Andy Priaulx

Seasons in the app: 2001-2015 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Andy_Priaulx)

Confirmed: 35 · one source: 6 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2001 | Position | Counting rules | 11 | 12 | estimate | - | [Wikipedia](https://en.wikipedia.org/wiki/Andy_Priaulx): 11<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2001/standings): 12 | Priaulx and Mark Blair finished level on 15 points. Wikipedia (the driver page and the 2001 season article) puts Priaulx 11th and DriverDB puts Priaulx 12th. Only the tie-break differs and no official 2001 standings PDF is on hand. Keep 11. |

### Josh Price

Seasons in the app: 2017-2018 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Josh_Price)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Mark Proctor

Seasons in the app: 2005-2006 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Mark_Proctor_%28racing_driver%29)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Senna Proctor

Seasons in the app: 2017-2026 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Senna_Proctor) · [btcc.net](https://btcc.net/driver/senna-proctor/): 167 races, 2 wins, 13 podiums, 2 poles, 2 fastest laps

Confirmed: 112 · one source: 3 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 3 | 3 | needs verification | - | [btcc.net profile](https://btcc.net/driver/senna-proctor/): 2<br>TSL books 2004-2026 + earlier seasons: 3<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Senna_Proctor): 3 [3 to the end of 2025] | App and the TSL book recount agree on 3; btcc.net shows 2. Keep the app value. |

### Gavin Pyper

Seasons in the app: 2000-2004 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Gavin_Pyper)

Confirmed: 32 · one source: 5 · no source: 21 · findings: 0

### Charles Rainford

Seasons in the app: 2025-2026 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Charles_Rainford) · [btcc.net](https://btcc.net/driver/charles-rainford/): 60 races, 3 wins, 7 podiums, 2 poles, 0 fastest laps

Confirmed: 35 · one source: 3 · no source: 1 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 4 | 4 | confirmed | - | [btcc.net profile](https://btcc.net/driver/charles-rainford/): 0<br>TSL books 2004-2026 + earlier seasons: 4<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Charles_Rainford): 4 [3 to the end of 2025, 1 in 2026 from the book] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| career | Poles | Counting rules | 1 | 1 | confirmed | - | [btcc.net profile](https://btcc.net/driver/charles-rainford/): 2<br>TSL books 2004-2026 + earlier seasons: 1<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Charles_Rainford): 1 [1 to the end of 2025] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |

### Anthony Reid

Seasons in the app: 1997-2009 (9) · [Wikipedia](https://en.wikipedia.org/wiki/Anthony_Reid)

Confirmed: 80 · one source: 17 · no source: 0 · findings: 0

### Paul Rivett

Seasons in the app: 2020-2021 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Paul_Rivett)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Daniel Rowbottom

Seasons in the app: 2019-2026 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Daniel_Rowbottom) · [btcc.net](https://btcc.net/driver/daniel-rowbottom/): 210 races, 5 wins, 24 podiums, 4 poles, 4 fastest laps

Confirmed: 110 · one source: 4 · no source: 0 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 7 | 7 | confirmed | - | [btcc.net profile](https://btcc.net/driver/daniel-rowbottom/): 4<br>TSL books 2004-2026 + earlier seasons: 7<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Daniel_Rowbottom): 7 [5 to the end of 2025, 2 in 2026 from the book] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| career | Poles | Counting rules | 3 | 3 | confirmed | - | [btcc.net profile](https://btcc.net/driver/daniel-rowbottom/): 4<br>TSL books 2004-2026 + earlier seasons: 3<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Daniel_Rowbottom): 3 [3 to the end of 2025] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |

### Warren Scott

Seasons in the app: 2013-2016 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Warren_Scott)

Confirmed: 68 · one source: 3 · no source: 0 · findings: 0

### Lewis Selby

Seasons in the app: 2026-2026 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Lewis_Selby) · [btcc.net](https://btcc.net/driver/lewis-selby/): 30 races, 0 wins, 0 podiums, 0 poles, 0 fastest laps

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Gordon Shedden

Seasons in the app: 2001-2026 (17) · [Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden) · [btcc.net](https://btcc.net/driver/gordon-shedden/): 467 races, 54 wins, 146 podiums, 12 poles, 57 fastest laps

Confirmed: 245 · one source: 4 · no source: 8 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 58 | 58 | confirmed | - | [btcc.net profile](https://btcc.net/driver/gordon-shedden/): 57<br>TSL books 2004-2026 + earlier seasons: 58 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| career | Podiums | Disputed | 147 | 147 | needs verification | - | [btcc.net profile](https://btcc.net/driver/gordon-shedden/): 146<br>TSL books 2004-2026 + earlier seasons: 147 | App and the TSL book recount agree on 147; btcc.net shows 146. Keep the app value. |
| career | Starts | Disputed | - | 465 | needs verification | - | [btcc.net profile](https://btcc.net/driver/gordon-shedden/): 467<br>TSL books 2004-2026 + earlier seasons: 465 | btcc.net 467 starts vs 465 counted from the books |

### Matt Simpson

Seasons in the app: 2016-2019 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Matt_Simpson_%28racing_driver%29)

Confirmed: 69 · one source: 2 · no source: 0 · findings: 0

### Sam Smelt

Seasons in the app: 2018-2021 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Sam_Smelt)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Chris Smiley

Seasons in the app: 2016-2026 (9) · [Wikipedia](https://en.wikipedia.org/wiki/Chris_Smiley) · [btcc.net](https://btcc.net/driver/chris-smiley/): 252 races, 1 wins, 7 podiums, 0 poles, 1 fastest laps

Confirmed: 142 · one source: 3 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 2 | 2 | confirmed | - | [btcc.net profile](https://btcc.net/driver/chris-smiley/): 1<br>TSL books 2004-2026 + earlier seasons: 2<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Chris_Smiley): 2 [2 to the end of 2025] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |

### Brett Smith

Seasons in the app: 2017-2018 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Brett_Smith_%28racing_driver%29)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Gavin Smith

Seasons in the app: 2004-2007 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Gavin_Smith_%28racing_driver%29)

Confirmed: 69 · one source: 2 · no source: 0 · findings: 0

### Jeff Smith

Seasons in the app: 2010-2017 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Jeff_Smith_%28British_racing_driver%29)

Confirmed: 113 · one source: 3 · no source: 0 · findings: 0

### Mark Smith

Seasons in the app: 2006-2006 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Mark_Smith_%28British_racing_driver%29)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### Rob Smith

Seasons in the app: 2019-2019 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Rob_Smith_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Chris Stockton

Seasons in the app: 2006-2014 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Chris_Stockton)

Confirmed: 67 · one source: 4 · no source: 0 · findings: 0

### Dennis Strandberg

Seasons in the app: 2017-2017 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Dennis_Strandberg)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Scott Sumpton

Seasons in the app: 2024-2024 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Scott_Sumpton)

Confirmed: 21 · one source: 4 · no source: 1 · findings: 0

### Ashley Sutton

Seasons in the app: 2016-2026 (11) · [Wikipedia](https://en.wikipedia.org/wiki/Ashley_Sutton) · [btcc.net](https://btcc.net/driver/ashley-sutton/): 327 races, 56 wins, 134 podiums, 15 poles, 47 fastest laps

Confirmed: 171 · one source: 3 · no source: 0 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 67 | 67 | confirmed | - | [btcc.net profile](https://btcc.net/driver/ashley-sutton/): 47<br>TSL books 2004-2026 + earlier seasons: 67<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Ashley_Sutton): 67 [54 to the end of 2025, 13 in 2026 from the book] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| career | Poles | Counting rules | 14 | 14 | confirmed | - | [btcc.net profile](https://btcc.net/driver/ashley-sutton/): 15<br>TSL books 2004-2026 + earlier seasons: 14<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Ashley_Sutton): 14 [14 to the end of 2025] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |

### Chris Swanwick

Seasons in the app: 2011-2011 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Chris_Swanwick)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### Alan Taylor

Seasons in the app: 2007-2008 (2) · no Wikipedia article

Confirmed: 33 · one source: 8 · no source: 0 · findings: 0

### Árón Taylor-Smith

Seasons in the app: 2011-2026 (13) · [Wikipedia](https://en.wikipedia.org/wiki/%C3%81r%C3%B3n_Taylor-Smith) · [btcc.net](https://btcc.net/driver/aron-taylor-smith/): 356 races, 5 wins, 23 podiums, 1 poles, 5 fastest laps

Confirmed: 201 · one source: 3 · no source: 0 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 6 | 6 | confirmed | - | [btcc.net profile](https://btcc.net/driver/aron-taylor-smith/): 5<br>TSL books 2004-2026 + earlier seasons: 6<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/%C3%81r%C3%B3n_Taylor-Smith): 6 [6 to the end of 2025] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| career | Poles | Counting rules | 2 | 2 | confirmed | - | [btcc.net profile](https://btcc.net/driver/aron-taylor-smith/): 1<br>TSL books 2004-2026 + earlier seasons: 2<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/%C3%81r%C3%B3n_Taylor-Smith): 2 [1 to the end of 2025, 1 in 2026 from the book] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (0 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (1 in 2026). Keep the app value. |

### Bobby Thompson

Seasons in the app: 2018-2024 (6) · [Wikipedia](https://en.wikipedia.org/wiki/Bobby_Thompson_%28racing_driver%29)

Confirmed: 98 · one source: 3 · no source: 0 · findings: 0

### James Thompson

Seasons in the app: 1994-2011 (14) · [Wikipedia](https://en.wikipedia.org/wiki/James_Thompson_%28racing_driver%29)

Confirmed: 128 · one source: 23 · no source: 0 · findings: 0

### John Thorne

Seasons in the app: 2011-2012 (2) · [Wikipedia](https://en.wikipedia.org/wiki/John_Thorne_%28racing_driver%29)

Confirmed: 38 · one source: 3 · no source: 0 · findings: 0

### Sam Tordoff

Seasons in the app: 2010-2019 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Sam_Tordoff)

Confirmed: 112 · one source: 4 · no source: 0 · findings: 0

### Colin Turkington

Seasons in the app: 2002-2024 (20) · [Wikipedia](https://en.wikipedia.org/wiki/Colin_Turkington)

Confirmed: 290 · one source: 7 · no source: 0 · findings: 0

### Darren Turner

Seasons in the app: 2006-2008 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Darren_Turner)

Confirmed: 54 · one source: 2 · no source: 0 · findings: 0

### Harry Vaulkhard

Seasons in the app: 2008-2009 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Harry_Vaulkhard)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Paul Wallace

Seasons in the app: 2003-2004 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Paul_Wallace_%28racing_driver%29)

Confirmed: 29 · one source: 5 · no source: 0 · findings: 0

### Andrew Watson

Seasons in the app: 2023-2024 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Andrew_Watson_%28racing_driver%29)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Shaun Watson-Smith

Seasons in the app: 2004-2004 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Shaun_Watson-Smith)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### Daniel Welch

Seasons in the app: 2011-2018 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Daniel_Welch_%28racing_driver%29)

Confirmed: 113 · one source: 3 · no source: 0 · findings: 0

### Jay Wheals

Seasons in the app: 2003-2004 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Jay_Wheals)

Confirmed: 24 · one source: 5 · no source: 5 · findings: 0

### Ant Whorton-Eales

Seasons in the app: 2017-2018 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Ant_Whorton-Eales)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Richard Williams

Seasons in the app: 2005-2005 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Richard_Williams_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Aaron Williamson

Seasons in the app: 2012-2012 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Aaron_Williamson)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Andy Wilmot

Seasons in the app: 2013-2021 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Andy_Wilmot)

Confirmed: 53 · one source: 3 · no source: 0 · findings: 0

### Lea Wood

Seasons in the app: 2010-2014 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Lea_Wood)

Confirmed: 83 · one source: 3 · no source: 0 · findings: 0

### Frank Wrathall

Seasons in the app: 2011-2013 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Frank_Wrathall)

Confirmed: 54 · one source: 2 · no source: 0 · findings: 0

### Noah Young

[Wikipedia](https://en.wikipedia.org/wiki/Noah_Young)

Confirmed: 2 · one source: 0 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| bio | btcc.net profile | No source | - | - | - | - | [btcc.net profile](https://btcc.net/driver/noah-young/): 404 | 2027 signing: btcc.net has no profile yet |

### Dan Zelos

Seasons in the app: 2024-2024 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Dan_Zelos)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

## 7. Older drivers on the Records screen

102 of 102 match btcc.net on wins and titles.

## 8. Stats other sites publish that the app does not store

- Independents Trophy and Jack Sears Trophy titles (btcc.net lists both champions by year)
- Career starts on a profile (btcc.net shows races for current drivers)
- Laps led and lead points per race
- Date of birth for most former drivers (Wikipedia has it for almost all)

