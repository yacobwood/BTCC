# Driver stats audit

Generated 2026-12-23 from the app data on origin/main (data unchanged since `f23a3bfa`). Nothing in the app was changed. This report is the input for the fix stage. Every finding below is also in `findings.json` with the app file and field to change. `status.json` records the grade of every value that was checked.

## 1. Summary

- Drivers audited in full: **191**. Older drivers on the Records screen checked for wins and titles: **108**.
- Values graded: **13833**. Confirmed by the primary source and at least one other: **12015**. Confirmed by one source only: **867**. No source covers them: **192**.
- Findings: **849**, of which 594 sit in derived files (the Records screen and the Stats tab) that the fix stage should rebuild rather than edit by hand.

| Verdict | Findings |
|---|---|
| Wrong | 768 |
| Missing | 23 |
| App files disagree | 24 |
| Disputed | 24 |
| Counting rules | 8 |
| No source | 2 |

Findings by field:

| Field | Wrong | Missing | App files disagree | Disputed | Counting rules | No source |
|---|---|---|---|---|---|---|
| Records starts | 143 |  |  |  |  |  |
| Records dnfs | 141 |  |  |  |  |  |
| Records points | 76 |  |  |  |  |  |
| Stats tab dnfs | 76 |  |  |  |  |  |
| DNFs | 59 |  |  | 3 |  |  |
| Fastest laps | 46 |  |  | 8 |  |  |
| Poles | 50 |  |  |  | 4 |  |
| Stats tab starts | 49 |  |  |  |  |  |
| Stats tab fastest laps | 38 |  |  |  |  |  |
| Records fastest laps | 27 |  |  |  |  |  |
| Records row |  | 10 | 16 |  |  |  |
| Records seasons | 18 |  |  |  |  |  |
| Season |  | 8 | 8 |  |  |  |
| Records podiums | 15 |  |  |  |  |  |
| Records poles | 9 |  |  |  |  |  |
| Class | 7 |  |  | 1 |  |  |
| Podiums | 3 |  |  | 3 | 2 |  |
| Starts |  |  |  | 5 |  |  |
| Birthplace | 4 | 1 |  |  |  |  |
| Wins | 1 |  |  | 2 | 1 |  |
| Team | 2 |  |  | 1 |  |  |
| Lives in |  | 3 |  |  |  |  |
| Stats tab podiums | 2 |  |  |  |  |  |
| btcc.net profile |  |  |  |  |  | 2 |
| BTCC debut | 1 |  |  |  |  |  |
| Points |  |  |  | 1 |  |  |
| Position |  |  |  |  | 1 |  |
| Date of birth |  | 1 |  |  |  |  |
| Nationality | 1 |  |  |  |  |  |

Grades: **confirmed** means the primary document and an independent source agree. **estimate** means one source or a reasoned reading. **needs verification** means the sources split and someone should look.

### Top issues

- **Current drivers' profiles show inflated poles.** drivers.json history was typed in by hand from Wikipedia, where bold marks the first car on every race grid. 41 season values are wrong (for example Josh Cook 17 career poles against 6 on btcc.net and in the TSL books, Gordon Shedden 24 against 12). The career file and race rows are already right.
- **Senna Proctor's profile is empty.** drivers.json has no history for this driver, so the profile shows 0 wins and 0 podiums where btcc.net and the books give 2 wins and 13 podiums. The bio facts are missing too. Daryl De Leon's profile lacks 2023 and 2024 for the same reason.
- **Former drivers' DNF counts are short.** career_stats.py skips every DNF in a round where all three races show position 0 and 0 laps. That guard predates the padding fix and now hides real retirements in 36 seasons (Warren Scott 2014 shows 6 against 13 in the book).
- **The Results > Stats tab is stale.** driverStats in the season files was not rebuilt after the padding fix in 70 cases where the race rows already match the book (Max Coates 2015 shows 30 races and 27 DNFs against 3 starts). Another 97 follow race-row differences.
- **The Records screen is stale.** records.json predates the padding fix and the end of 2026: 429 figures differ from the TSL recount, mostly starts and DNFs. Six drivers appear twice under two spellings and ten career drivers have no Records row. Do not regenerate it with compute_records.py as it stands: that drops curated wins (Plato 97 would fall to 83).
- **Race rows that differ from the official result.** 65 profile values trace back to the race rows themselves. Most are fastest-lap flags (38 races have the flag on the wrong car or none at all); the rest are status errors such as Rob Collard still classified second at Brands Hatch Indy 2006 after being excluded.
- **Missing seasons.** Nicolas Hamilton 2015, Jake Hill 2015, Andy Neate 2016 and Andrew Jordan 2021 (guest outings with starts in the books), plus Danny Buxton 2003 who has no career at all. James Kaye's lower-class seasons before 1990 are missing as well.
- **Bio facts.** Four birthplaces are wrong against btcc.net and Wikipedia (Cammish, Cook, Smiley and Taylor-Smith). Taylor-Smith is Irish rather than Northern Irish. Nicolas Hamilton's debut is 2015 rather than 2019.

## 2. Method

**Who.** Every driver with a career in the app was audited season by season, along with the 2026 grid and the two 2027 signings. The older names on the Records screen were checked for wins and titles against btcc.net.

**Definitions.** Wins and podiums count Race 1 to Race 3 only; the 2026 Qualifying Race scores points but no podium (Sporting Regulations 1.6). A pole is one per round: the qualifying P1 from 2004 and before that the first race's grid (2003) or a marked race (earlier years). A fastest lap counts per championship race. A DNF is a starter not classified as a finisher, which includes exclusions; a car printed DNS is not a starter. Starts are races started.

**Authority.** The TSL round books decide race-level facts and the TSL final standings decide places and points. btcc.net decides the official all-time figures and bio facts. It is the default wherever it publishes a figure. It is challenged only where a TSL document contradicts it or where its counter is visibly out of date. Wikipedia and DriverDB are independent checks; DriverDB pole counts are ignored in years where it counts race poles and for 2026 (it counts the Qualifying Race).

**Coverage.** TSL books cover 2004 to 2026 (all 690 championship races read, 2026 Brands Hatch GP fetched from TSL). TSL standings cover 2003 to 2025. Before 2004 the app's seasons come from Wikipedia, so DriverDB is the only independent check there and most of those values are graded "one source".

**Reader fixes made for this audit.** The older book readers dropped some rows: excluded cars and lines printed in layouts they did not expect. A plain line reader and the "Car N Excluded from Results" notes now fill those gaps (19 rows across 2004 to 2010) and read 2005 Donington Park round 1 in full. Nick Foster retired before the red flag in Race 3 at Brands Hatch Indy 2012 and is listed only on the first-part information sheet, so that sheet is read as well. Every year's classified places run 1 to n with one exception that is in the official document itself (2016 Silverstone Race 1 has no 21st after two exclusions).

**Fastest laps.** Where the app's flag and the book's FASTEST LAP line differ (or Wikipedia's italics name another car) the race is settled by vote: the book line, the book's best-lap column, Wikipedia and the official points cell (a classified driver with no bonus point over their place points cannot hold the fastest lap). The printed line is sometimes wrong: in five 2008 races it names a different car from the book's own best-lap column and Wikipedia. Season fastest-lap counts in this report use the settled answer.

**Ties.** Fifteen season places differ from Wikipedia or DriverDB only because the drivers finished level on points. For thirteen of them the official standings apply the countback, so the app's place is confirmed; the other two sit inside a place DriverDB shares between tied drivers. They are listed in status.json under pointsTies.

**Causes.** Each finding carries a cause where one is known: grid (hand-typed drivers.json), dnfs (the career file's whole-round DNF rule), derived (a figure not rebuilt from race rows that already match the book), rows (the race rows differ from the book) or records (records.json is stale). The fix stage can work through them by cause.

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
| Ashley Sutton | Fastest laps | 47 | 67 | 65 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since; the app total matches neither |
| Ashley Sutton | Poles | 15 | 14 | 14 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |
| Charles Rainford | Fastest laps | 0 | 4 | 4 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| Charles Rainford | Poles | 2 | 1 | 1 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |
| Chris Smiley | Fastest laps | 1 | 2 | 2 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| Dan Cammish | Fastest laps | 9 | 13 | 13 | App and the TSL book recount agree on 13; btcc.net shows 9. Keep the app value. |
| Dan Cammish | Poles | 9 | 8 | 8 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |
| Dan Cammish | Wins | 18 | 19 | 19 | Brands Hatch GP 2026 Race 3: the amended TSL classification gives Cammish the win after a 5 second penalty dropped Ricky Collard. btcc.net's all-time table still shows the provisional result (Cammish 18, Collard 1). The app already follows the amended result through STALE_OFFICIAL_WINS in scrape_btcc_stats.py. Keep 19. |
| Daniel Lloyd | Starts | 175 | 174 | - | btcc.net 175 starts vs 174 counted from the books |
| Daniel Rowbottom | Fastest laps | 4 | 7 | 6 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since; the app total matches neither |
| Daniel Rowbottom | Poles | 4 | 3 | 5 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026); the app total matches neither |
| Gordon Shedden | Fastest laps | 57 | 58 | 55 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since; the app total matches neither |
| Gordon Shedden | Podiums | 146 | 147 | 147 | App and the TSL book recount agree on 147; btcc.net shows 146. Keep the app value. |
| Gordon Shedden | Starts | 467 | 465 | - | btcc.net 467 starts vs 465 counted from the books |
| Josh Cook | Fastest laps | 26 | 31 | 29 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since; the app total matches neither |
| Max Buxton | Starts | 12 | 27 | - | btcc.net's 12 starts are the 2026 races only. The TSL books also hold 15 starts in 2025. |
| Mikey Doble | Podiums | 5 | 6 | 6 | App and the TSL book recount agree on 6; btcc.net shows 5. Keep the app value. |
| Ricky Collard | Wins | 1 | 0 | 0 | The one btcc.net win is the provisional Brands Hatch GP 2026 Race 3 result. The amended TSL classification moved it to Cammish. Keep 0. |
| Sam Osborne | Starts | 230 | 231 | - | btcc.net 230 starts vs 231 counted from the books |
| Senna Proctor | Fastest laps | 2 | 3 | 0 | The book recount and Wikipedia's season rows agree on 3 against btcc.net's 2; the app total matches neither |
| Tom Chilton | Fastest laps | 16 | 19 | 20 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since; the app total matches neither |
| Tom Chilton | Poles | 11 | 12 | 15 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (0 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (1 in 2026); the app total matches neither |
| Tom Ingram | Fastest laps | 35 | 52 | 52 | App and the TSL book recount agree on 52; btcc.net shows 35. Keep the app value. |
| Tom Ingram | Poles | 13 | 14 | 21 | The book recount and Wikipedia's season rows agree on 14 against btcc.net's 13; the app total matches neither |
| Árón Taylor-Smith | Fastest laps | 5 | 6 | 6 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| Árón Taylor-Smith | Poles | 1 | 2 | 2 | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (0 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (1 in 2026). Keep the app value. |

## 4. App files that disagree with each other

**data/drivers.json** (8)

| Driver | Year | Field | App | Should be | Note |
|---|---|---|---|---|---|
| Daryl De Leon | 2023 | Season | - | 2023 season (Re. Beverages and Bartercard with Team HARD) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| Daryl De Leon | 2024 | Season | - | 2024 season (Duckhams Racing with Un-Limited Motorsport) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| Senna Proctor | 2017 | Season | - | 2017 season (Power Maxed Racing) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| Senna Proctor | 2018 | Season | - | 2018 season (Power Maxed TAG Racing) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| Senna Proctor | 2019 | Season | - | 2019 season (Adrian Flux Subaru Racing) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| Senna Proctor | 2020 | Season | - | 2020 season (Excelr8 Motorsport) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| Senna Proctor | 2021 | Season | - | 2021 season (BTC Racing) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| Senna Proctor | 2025 | Season | - | 2025 season (Team VERTU) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |

**data/records.json** (16)

| Driver | Year | Field | App | Should be | Note |
|---|---|---|---|---|---|
| Alain Menu | career | Records row | Alain Menu, Alain Menu | Alain Menu | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |
| Anthony Reid | career | Records row | Anthony Reid, Anthony Reid | Anthony Reid | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |
| Daniel Welch | career | Records row | Daniel Welch, Dan Welch | Daniel Welch | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |
| Daryl De Leon | career | Records row | Daryl DeLeon, Daryl De Leon | Daryl De Leon | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |
| James Thompson | career | Records row | James Thompson, James Thompson | James Thompson | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |
| Kieth O'dor | career | Records row | driver Kieth Odor, wins 1, championships 0, driver Kieth O'dor, wins 1, championships 0 | keep Kieth O'dor, remove Kieth Odor | Same driver in 2 Records rows under different spellings; the rows add up to 2 wins and 0 titles against btcc.net's 1 and 0 |
| Laurent Aiello | career | Records row | driver Laurent Aiello, wins 10, championships 1, driver Laurent Aïello, wins 0, championships 1 | keep Laurent Aiello, remove Laurent Aïello | Same driver in 2 Records rows under different spellings; the rows add up to 10 wins and 2 titles against btcc.net's 10 and 1 |
| Matthew Hamilton | career | Records row | Matthew Hamilton, Matt Hamilton | Matthew Hamilton | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |
| Michael Parkes | career | Records row | driver Mike Parkes, wins 6, championships 0, driver Michael Parkes, wins 6, championships 0 | keep Michael Parkes, remove Mike Parkes | Same driver in 2 Records rows under different spellings; the rows add up to 12 wins and 0 titles against btcc.net's 6 and 0 |
| Mike O'Brien | career | Records row | driver Mike O’Brien, wins 1, championships 0, driver Mike O'Brien, wins 1, championships 0 | keep Mike O'Brien, remove Mike O’Brien | Same driver in 2 Records rows under different spellings; the rows add up to 2 wins and 0 titles against btcc.net's 1 and 0 |
| Paul O'Neill | career | Records row | Paul O'Neill, Paul O’Neill | Paul O'Neill | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |
| Pete Hall | career | Records row | driver Peter Hall, wins 2, championships 0, driver Pete Hall, wins 2, championships 0 | keep Pete Hall, remove Peter Hall | Same driver in 2 Records rows under different spellings; the rows add up to 4 wins and 0 titles against btcc.net's 2 and 0 |
| Rob Speak | career | Records row | driver Robert Speak, wins 1, championships 0, driver Rob Speak, wins 1, championships 0 | keep Rob Speak, remove Robert Speak | Same driver in 2 Records rows under different spellings; the rows add up to 2 wins and 0 titles against btcc.net's 1 and 0 |
| Robert Huff | career | Records row | Robert Huff, Rob Huff | Robert Huff | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |
| Yvan Muller | career | Records row | Yvan Muller, Yvan Muller | Yvan Muller | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |
| Árón Taylor-Smith | career | Records row | Árón Taylor-Smith, Árón Smith, Árón Taylor-smith | Árón Taylor-Smith | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |

Where drivers.json and driver_careers.json split and the career file holds the right value, the finding sits with the profile value in section 6 and names drivers.json as the copy to fix.

## 5. Fastest laps race by race

Each race where the app's fastest-lap flag differs from the TSL book's FASTEST LAP line (or Wikipedia names another car) settled by vote. The book's best-lap column and Wikipedia's italics each count once. So does the official points cell: a classified driver whose cell holds no bonus point over their place points cannot have set the fastest lap. From 2024 the standings print only non-zero cells, so that check is not available.

| Year | Round | Race | Why checked | App flag | Book line | Book best lap | Wikipedia | Result |
|---|---|---|---|---|---|---|---|---|
| 2004 | 2 | Race 1 | app vs book | Matt Neal | Anthony Reid | Anthony Reid | Anthony Reid | App wrong: Anthony Reid |
| 2004 | 2 | Race 2 | app vs book |  | Shaun Watson-Smith | Anthony Reid | Shaun Watson-Smith | App has no flag: Shaun Watson-Smith |
| 2004 | 2 | Race 3 | app vs book | Shaun Watson-Smith | Matt Neal | Matt Neal | Matt Neal | App wrong: Matt Neal |
| 2005 | 3 | Race 1 | app vs book | Dan Eaves | James Pickford | James Pickford | James Pickford | App wrong: James Pickford |
| 2005 | 3 | Race 2 | app vs book | Matt Neal | Dan Eaves | Dan Eaves | Dan Eaves | App wrong: Dan Eaves |
| 2005 | 3 | Race 3 | app vs book | Rob Collard, Tom Chilton | Tom Chilton | Tom Chilton | Tom Chilton | App wrong: Tom Chilton |
| 2006 | 1 | Race 1 | app vs book |  | Tom Chilton | Tom Chilton | Tom Chilton | App has no flag: Tom Chilton |
| 2006 | 1 | Race 3 | app vs book | Tom Chilton | Gordon Shedden | Gordon Shedden | Gordon Shedden | App wrong: Gordon Shedden |
| 2007 | 1 | Race 1 | app vs book |  | Jason Plato | Jason Plato | Jason Plato | App has no flag: Jason Plato |
| 2007 | 1 | Race 3 | app vs book | Mike Jordan | Mat Jackson | Mat Jackson | Mat Jackson | App wrong: Mat Jackson |
| 2007 | 3 | Race 2 | app vs book | Matt Neal | Fabrizio Giovanardi | Fabrizio Giovanardi | Fabrizio Giovanardi | App wrong: Fabrizio Giovanardi |
| 2007 | 3 | Race 3 | app vs book | Mike Jordan | Gordon Shedden | Gordon Shedden | Gordon Shedden | App wrong: Gordon Shedden |
| 2007 | 4 | Race 1 | app vs book | Colin Turkington | Matt Neal | Colin Turkington | Colin Turkington | App right |
| 2007 | 5 | Race 1 | app vs book | Colin Turkington | Matt Neal | Colin Turkington | Colin Turkington | App right |
| 2007 | 5 | Race 2 | app vs book | Mike Jordan | Fabrizio Giovanardi | Fabrizio Giovanardi, Mike Jordan | Fabrizio Giovanardi, Mike Jordan | App wrong: Fabrizio Giovanardi |
| 2007 | 8 | Race 1 | app vs book | Darren Turner | Tom Onslow-Cole | Darren Turner | Darren Turner, Tom Onslow-Cole | App right |
| 2007 | 10 | Race 3 | app vs book | Mike Jordan | Matt Neal | Mike Jordan | Mike Jordan | App right |
| 2008 | 1 | Race 1 | app vs book | Steven Kane | Fabrizio Giovanardi | Colin Turkington | Colin Turkington | App wrong: Colin Turkington |
| 2008 | 1 | Race 2 | app vs book | Mat Jackson | Darren Turner | Darren Turner | Darren Turner | App wrong: Darren Turner |
| 2008 | 1 | Race 3 | app vs book | Fabrizio Giovanardi | Matt Neal | Mat Jackson | Mat Jackson | App wrong: Mat Jackson |
| 2008 | 5 | Race 1 | app vs book | Colin Turkington | Gordon Shedden | Colin Turkington | Gordon Shedden | App wrong: Gordon Shedden |
| 2008 | 5 | Race 2 | app vs book | Steven Kane | Jason Plato | Steven Kane | Steven Kane | App right |
| 2008 | 7 | Race 2 | app vs book | Colin Turkington | Tom Onslow-Cole | Colin Turkington | Colin Turkington | App right |
| 2008 | 9 | Race 1 | app vs book | Mat Jackson | Jason Plato | Mat Jackson | Mat Jackson | App right |
| 2008 | 10 | Race 1 | app vs book | Steven Kane | Darren Turner | Steven Kane | Steven Kane | App right |
| 2008 | 10 | Race 2 | app vs book | Mat Jackson | Matt Neal | Mat Jackson | Mat Jackson | App right |
| 2010 | 1 | Race 3 | app vs book | Rob Collard | Gordon Shedden | Rob Collard | Rob Collard | App right |
| 2013 | 1 | Race 1 | app vs book | Jason Plato | Rob Austin |  | Rob Austin | App wrong: Rob Austin |
| 2013 | 1 | Race 3 | app vs book | Andrew Jordan | Sam Tordoff |  | Sam Tordoff | App wrong: Sam Tordoff |
| 2013 | 2 | Race 2 | app vs book | Matt Neal | Jeff Smith |  | Jeff Smith, Matt Neal | App wrong: Jeff Smith |
| 2014 | 7 | Race 1 | app vs book |  | Colin Turkington |  | Colin Turkington | App has no flag: Colin Turkington |
| 2015 | 1 | Race 3 | app vs book |  | Gordon Shedden |  | Gordon Shedden | App has no flag: Gordon Shedden |
| 2015 | 3 | Race 2 | app vs book |  | Matt Neal |  | Matt Neal | App has no flag: Matt Neal |
| 2015 | 4 | Race 3 | app vs book |  | Andy Priaulx |  | Andy Priaulx | App has no flag: Andy Priaulx |
| 2015 | 7 | Race 2 | app vs book |  | Sam Tordoff |  | Sam Tordoff | App has no flag: Sam Tordoff |
| 2015 | 7 | Race 3 | app vs book |  | Sam Tordoff |  | Sam Tordoff | App has no flag: Sam Tordoff |
| 2016 | 10 | Race 2 | app vs book |  | Matt Neal |  | Matt Neal | App has no flag: Matt Neal |
| 2017 | 2 | Race 3 | app vs book |  | Daniel Lloyd |  | Daniel Lloyd | App has no flag: Daniel Lloyd |
| 2018 | 1 | Race 1 | app vs book |  | Josh Cook |  | Josh Cook | App has no flag: Josh Cook |
| 2018 | 7 | Race 1 | app vs book |  | Josh Cook |  | Josh Cook | App has no flag: Josh Cook |
| 2018 | 10 | Race 2 | app vs book |  | Tom Oliphant |  | Tom Oliphant | App has no flag: Tom Oliphant |
| 2019 | 1 | Race 2 | app vs book |  | Andrew Jordan |  | Andrew Jordan | App has no flag: Andrew Jordan |
| 2019 | 8 | Race 2 | app vs book |  | Mike Bushell |  | Mike Bushell | App has no flag: Mike Bushell |
| 2020 | 7 | Race 3 | app vs book |  | Colin Turkington |  | Colin Turkington | App has no flag: Colin Turkington |
| 2021 | 4 | Race 1 | app vs book | Gordon Shedden | Daniel Rowbottom |  | Daniel Rowbottom | App wrong: Daniel Rowbottom |
| 2021 | 8 | Race 2 | app vs book | Senna Proctor | Andrew Jordan |  | Senna Proctor | App right |
| 2025 | 4 | Race 3 | app vs book |  | Ashley Sutton |  | Ashley Sutton | App has no flag: Ashley Sutton |
| 2026 | 8 | Race 3 | app vs book | Tom Chilton | Ashley Sutton |  | Ashley Sutton | App wrong: Ashley Sutton |
| 2004 | 8 | Race 3 | Wikipedia vs book | Shaun Watson-Smith | Shaun Watson-Smith | Robert Huff, Shaun Watson-Smith | Robert Huff, Shaun Watson-Smith | App right |
| 2005 | 9 | Race 3 | Wikipedia vs book | Gareth Howell | Gareth Howell | Gareth Howell | Gareth Howell, Jason Plato | App right |
| 2007 | 1 | Race 2 | Wikipedia vs book | Colin Turkington | Colin Turkington | Darren Turner | Darren Turner | App wrong: Darren Turner |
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

Confirmed: 51 · one source: 2 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2014 | DNFs | Wrong | 7 | 9 | confirmed | career DNF rule | TSL books: 9 (TSL books 2014 (Post Race Docs/Full timings/2014/)) [R2 Race 1 DNF, R2 Race 2 DNF, R3 Race 2 DNF, R4 Race 3 DNF, R5 Race 2 DNF, R8 Race 3 DNF, R9 Race 1 DNF, R10 Race 1 DNF, R10 Race 3 NC]<br>[Wikipedia](https://en.wikipedia.org/wiki/Hunter_Abbott): 9<br>App race rows (season file recount): 9 (src/assets/data/season_2014.json) |  |

*Records screen:* career dnfs 26 → 22; career starts 90 → 86

### Jonathan Adam

Seasons in the app: 2009-2009 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Jonny_Adam)

Confirmed: 23 · one source: 2 · no source: 0 · findings: 1

*Records screen:* career laps 0 → 1

### Matt Allison

Seasons in the app: 2007-2008 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Matt_Allison)

Confirmed: 37 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 14 → 12; career starts 32 → 33

### Rob Austin

Seasons in the app: 2011-2020 (9) · [Wikipedia](https://en.wikipedia.org/wiki/Rob_Austin)

Confirmed: 137 · one source: 2 · no source: 0 · findings: 7

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2011 | DNFs | Wrong | 11 | 12 | confirmed | career DNF rule | TSL books: 12 (TSL books 2011 (Post Race Docs/Full timings/2011/)) [R2 Race 1 DNF, R2 Race 2 DNF, R3 Race 1 DNF, R4 Race 1 DNF, R5 Race 1 DNF, R5 Race 2 NC, R5 Race 3 DNF, R6 Race 2 DNF, R7 Race 1 DNF, R7 Race 2 DNF, R7 Race 3 D]<br>[Wikipedia](https://en.wikipedia.org/wiki/Rob_Austin): 12<br>App race rows (season file recount): 12 (src/assets/data/season_2011.json) |  |
| 2013 | Fastest laps | Wrong | 1 | 2 | confirmed | race rows | TSL books: 2 (TSL books 2013 (Post Race Docs/Full timings/2013/)) [R1 Race 1, R8 Race 1]<br>[Wikipedia](https://en.wikipedia.org/wiki/Rob_Austin): 2<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2013/standings): 2<br>App race rows (season file recount): 1 (src/assets/data/season_2013.json) |  |

*Stats tab:* 2013 fastest laps 1 → 2

*Records screen:* career dnfs 85 → 56; career laps 3 → 4; career points 1019 → 1011; career starts 258 → 229

### Tom Barley

Seasons in the app: 2013-2013 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Barley)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2013 | Class | Wrong | M | I | confirmed | - | TSL standings: I (Post Race Docs/Chapionship points/2013.pdf (drivers table))<br>TSL Independents Trophy table: listed (Post Race Docs/Chapionship points/2013.pdf) | Both TSL tables give the other class |

*Records screen:* career dnfs 2 → 1

### Simon Belcher

Seasons in the app: 2014-2015 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Simon_Belcher)

Confirmed: 37 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 6 → 3; career starts 51 → 48

### Martyn Bell

Seasons in the app: 2006-2009 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Martyn_Bell)

Confirmed: 65 · one source: 3 · no source: 0 · findings: 3

*Records screen:* career dnfs 16 → 26; career seasons 3 → 4; career starts 67 → 110

### Ryan Bensley

Seasons in the app: 2025-2025 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Ryan_Bensley) · [btcc.net](https://btcc.net/driver/ryan-bensley/): 21 races, 0 wins, 0 podiums, 0 poles, 0 fastest laps

Confirmed: 36 · one source: 2 · no source: 0 · findings: 3

*Records screen:* career dnfs 29 → 1; career points 3 → 11; career starts 42 → 21

### Michael Bentwood

Seasons in the app: 2003-2004 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Michael_Bentwood)

Confirmed: 23 · one source: 4 · no source: 5 · findings: 2

*Records screen:* career dnfs 8 → 7; career starts 27 → 26

### Simon Blanckley

Seasons in the app: 2007-2007 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Simon_Blanckley)

Confirmed: 23 · one source: 2 · no source: 0 · findings: 1

*Records screen:* career starts 16 → 19

### Mark Blundell

Seasons in the app: 2019-2019 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Mark_Blundell)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Carl Boardley

Seasons in the app: 2018-2022 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Carl_Boardley)

Confirmed: 81 · one source: 2 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2022 | DNFs | Wrong | 0 | 3 | estimate | career DNF rule | TSL books: 3 (TSL books 2022 (Post Race Docs/Full timings/2022/)) [R10 Race 1 DNF, R10 Race 2 DNF, R10 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Carl_Boardley): 2<br>App race rows (season file recount): 3 (src/assets/data/season_2022.json) | Only TSL books covers this |

*Records screen:* career dnfs 81 → 26; career starts 147 → 92

### Tom Boardman

Seasons in the app: 2001-2018 (6) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Boardman_%28racing_driver%29)

Confirmed: 55 · one source: 4 · no source: 19 · findings: 2

*Records screen:* career dnfs 41 → 24; career starts 90 → 73

### Will Bratt

Seasons in the app: 2012-2013 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Will_Bratt)

Confirmed: 37 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 15 → 14; career starts 42 → 41

### Carl Breeze

Seasons in the app: 2002-2004 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Carl_Breeze)

Confirmed: 34 · one source: 6 · no source: 0 · findings: 2

*Records screen:* career dnfs 8 → 10; career starts 21 → 24

### Ollie Brown

Seasons in the app: 2020-2020 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Ollie_Brown_%28racing_driver%29)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 20 → 2; career starts 27 → 9

### Will Burns

Seasons in the app: 2017-2017 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Will_Burns_%28racing_driver%29)

Confirmed: 19 · one source: 2 · no source: 0 · findings: 5

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2017 | DNFs | Wrong | 5 | 6 | confirmed | race rows | TSL books: 6 (TSL books 2017 (Post Race Docs/Full timings/2017/)) [R2 Race 3 DNF, R5 Race 2 DNF, R5 Race 3 DNF, R7 Race 3 DNF, R8 Race 3 DNF, R9 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Will_Burns_%28racing_driver%29): 6<br>App race rows (season file recount): 5 (src/assets/data/season_2017.json) |  |

*Stats tab:* 2017 dnfs 5 → 6; 2017 starts 24 → 25

*Records screen:* career dnfs 11 → 6; career starts 30 → 25

### Kelvin Burt

Seasons in the app: 1990-2004 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Kelvin_Burt)

Confirmed: 52 · one source: 10 · no source: 10 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 1990 | Podiums | Counting rules | 0 | - | confirmed | - | [Wikipedia](https://en.wikipedia.org/wiki/Kelvin_Burt): -<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1990/standings): 2 | A class B season: DriverDB counts class results, btcc.net's all-time wins count none of them and the app follows btcc.net |
| 1990 | Wins | Counting rules | 0 | - | confirmed | - | [Wikipedia](https://en.wikipedia.org/wiki/Kelvin_Burt): -<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1990/standings): 1 | A class B season: DriverDB counts class results, btcc.net's all-time wins count none of them and the app follows btcc.net |

### Mike Bushell

Seasons in the app: 2013-2020 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Mike_Bushell_%28racing_driver%29)

Confirmed: 76 · one source: 2 · no source: 0 · findings: 8

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2015 | DNFs | Wrong | 4 | 7 | estimate | career DNF rule | TSL books: 7 (TSL books 2015 (Post Race Docs/Full timings/2015/)) [R2 Race 1 DNF, R2 Race 2 NC, R2 Race 3 DNF, R4 Race 3 DNF, R5 Race 1 DNF, R7 Race 2 DNF, R8 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Mike_Bushell_%28racing_driver%29): 6<br>App race rows (season file recount): 7 (src/assets/data/season_2015.json) | Only TSL books covers this |
| 2019 | DNFs | Wrong | 0 | 3 | confirmed | career DNF rule | TSL books: 3 (TSL books 2019 (Post Race Docs/Full timings/2019/)) [R8 Race 1 DNF, R8 Race 2 DNF, R8 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Mike_Bushell_%28racing_driver%29): 3<br>App race rows (season file recount): 3 (src/assets/data/season_2019.json) |  |
| 2019 | Fastest laps | Wrong | 0 | 1 | confirmed | race rows | TSL books: 1 (TSL books 2019 (Post Race Docs/Full timings/2019/)) [R8 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Mike_Bushell_%28racing_driver%29): 1<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2019/standings): 1<br>App race rows (season file recount): 0 (src/assets/data/season_2019.json) |  |

*Stats tab:* 2019 fastest laps 0 → 1

*Records screen:* career dnfs 63 → 18; career laps 0 → 1; career points 111 → 106; career starts 120 → 77

### Rory Butcher

Seasons in the app: 2017-2023 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Rory_Butcher)

Confirmed: 110 · one source: 3 · no source: 0 · findings: 3

*Records screen:* career dnfs 38 → 20; career points 1408 → 1409; career starts 207 → 189

### Jack Butel

Seasons in the app: 2020-2023 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Jack_Butel)

Confirmed: 67 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 23 → 13; career starts 117 → 107

### Charlie Butler-Henderson

Seasons in the app: 2004-2004 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Charlie_Butler-Henderson)

Confirmed: 19 · one source: 2 · no source: 0 · findings: 5

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2004 | DNFs | Wrong | 7 | 6 | estimate | race rows | TSL books: 6 (TSL books 2004 (Post Race Docs/Full timings/2004/)) [R1 Race 3 DNF, R3 Race 1 DNF, R3 Race 2 DNF, R4 Race 1 DNF, R4 Race 3 DNF, R6 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Charlie_Butler-Henderson): 8<br>App race rows (season file recount): 7 (src/assets/data/season_2004.json) | Only TSL books covers this |

*Stats tab:* 2004 dnfs 3 → 6; 2004 starts 5 → 13

*Records screen:* career dnfs 3 → 6; career starts 5 → 13

### Max Buxton

Seasons in the app: 2025-2025 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Max_Buxton) · [btcc.net](https://btcc.net/driver/max-buxton/): 12 races, 0 wins, 0 podiums, 0 poles, 0 fastest laps

Confirmed: 37 · one source: 2 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Starts | Disputed | - | 27 | needs verification | - | [btcc.net profile](https://btcc.net/driver/max-buxton/): 12<br>TSL books 2004-2026 + earlier seasons: 27<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Max_Buxton): 27 [15 to the end of 2025, 12 in 2026 from the book] | btcc.net's 12 starts are the 2026 races only. The TSL books also hold 15 starts in 2025. |

*Records screen:* career dnfs 19 → 4; career starts 45 → 27

### Martin Byford

Seasons in the app: 2011-2011 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Martin_Byford)

Confirmed: 22 · one source: 3 · no source: 0 · findings: 1

*Records screen:* career points 4 → 0

### Michael Caine

Seasons in the app: 2011-2019 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Michael_Caine_%28racing_driver%29)

Confirmed: 82 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 71 → 9; career starts 99 → 37

### Dan Cammish

Seasons in the app: 2018-2025 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Dan_Cammish) · [btcc.net](https://btcc.net/driver/dan-cammish/): 237 races, 19 wins, 69 podiums, 9 poles, 9 fastest laps

Confirmed: 136 · one source: 3 · no source: 0 · findings: 8

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| bio | Birthplace | Wrong | Harrogate, Yorkshire | Leeds, West Yorkshire | confirmed | - | [btcc.net profile](https://btcc.net/driver/dan-cammish/): Leeds, West Yorkshire<br>[Wikipedia](https://en.wikipedia.org/wiki/Dan_Cammish): Leeds, West Yorkshire, England<br>[DriverDB](https://www.driverdb.com/): Leeds | The sources agree with each other and not with the app |
| career | Fastest laps | Disputed | 13 | 13 | needs verification | - | [btcc.net profile](https://btcc.net/driver/dan-cammish/): 9<br>TSL books 2004-2026 + earlier seasons: 13<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Dan_Cammish): 13 [12 to the end of 2025, 1 in 2026 from the book] | App and the TSL book recount agree on 13; btcc.net shows 9. Keep the app value. |
| career | Poles | Counting rules | 8 | 8 | confirmed | - | [btcc.net profile](https://btcc.net/driver/dan-cammish/): 9<br>TSL books 2004-2026 + earlier seasons: 8<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Dan_Cammish): 8 [8 to the end of 2025] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |
| career | Wins | Disputed | 19 | 19 | confirmed | - | [btcc.net all-time wins](https://btcc.net/history/statistics/drivers/): 18<br>TSL books + pre-2004 seasons: 19 [TSL amended 2026 Brands Hatch GP Race 3 classification (tsl-timing.com TOCA/2026/264103trg.pdf): Ricky Collard given a 5 s penalty, Cammish classified first. bt]<br>[TSL amended classification](https://www.tsl-timing.com/file/?f=TOCA/2026/264103trg.pdf): Cammish first, Collard penalised<br>[TSL amended classification](https://www.tsl-timing.com/file/?f=TOCA/2026/264103trg.pdf): Cammish first, Collard penalised | Brands Hatch GP 2026 Race 3: the amended TSL classification gives Cammish the win after a 5 second penalty dropped Ricky Collard. btcc.net's all-time table still shows the provisional result (Cammish 18, Collard 1). The app already follows the amended result through STALE_OFFICIAL_WINS in scrape_btcc_stats.py. Keep 19. |

*Records screen:* career dnfs 41 → 11; career podiums 70 → 69; career points 2285 → 2385; career starts 265 → 237

### Josh Caygill

Seasons in the app: 2018-2018 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Josh_Caygill)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 27 → 3; career starts 30 → 6

### Tom Chilton

Seasons in the app: 2002-2025 (19) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Chilton) · [btcc.net](https://btcc.net/driver/tom-chilton/): 562 races, 19 wins, 73 podiums, 11 poles, 16 fastest laps

Confirmed: 271 · one source: 9 · no source: 0 · findings: 17

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2006 | Podiums | Wrong | 5 | 6 | confirmed | race rows | TSL books: 6 (TSL books 2006 (Post Race Docs/Full timings/2006/)) [R1 Race 1, R1 Race 3, R3 Race 3, R7 Race 3, R10 Race 1, R10 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Chilton): 6<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2006/standings): 5<br>App race rows (season file recount): 5 (src/assets/data/season_2006.json)<br>[crash.net](https://crash.net/btcc/news/9078/1/neal-angry-over-uncalled-for-incident): Collard excluded by the stewards; Team RAC appeal to the National Court<br>TSL final standings 2006: race 3 cells: Collard 0, Turkington 12, Chilton 11 (Post Race Docs/Chapionship points/2006.pdf)<br>[crash.net](https://crash.net/btcc/news/9078/1/neal-angry-over-uncalled-for-incident): Collard excluded by the stewards; Team RAC appeal to the National Court<br>TSL final standings 2006: race 3 cells: Collard 0, Turkington 12, Chilton 11 (Post Race Docs/Chapionship points/2006.pdf) | Brands Hatch Indy Race 3 (round 1): Rob Collard crossed the line second but the amended TSL classification excludes car 7 "pending appeal to MSA". The final 2006 standings give Collard 0 for that race while Turkington scores 12 (second place) and Chilton 11 (third place plus a lead point), so the exclusion stood after the appeal. crash.net reported the stewards upheld it before the case went to the National Court. The app still shows Collard second, which costs Chilton a podium. |
| 2019 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2019 (Post Race Docs/Full timings/2019/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Chilton): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2019/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2019.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2022 | DNFs | Wrong | 4 | 5 | confirmed | drivers.json typed by hand | TSL books: 5 (TSL books 2022 (Post Race Docs/Full timings/2022/)) [R1 Race 3 DNF, R2 Race 3 DNF, R4 Race 1 DNF, R4 Race 2 DNF, R7 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Chilton): 5<br>App race rows (season file recount): 5 (src/assets/data/season_2022.json) |  |
| 2022 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2022 (Post Race Docs/Full timings/2022/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Chilton): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2022/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2022.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2024 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2024 (Post Race Docs/Full timings/2024/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Chilton): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2024/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2024.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2026 | Fastest laps | Wrong | 1 | 0 | confirmed | race rows | TSL books: 0 (TSL books 2026 (Post Race Docs/Full timings/2026/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Chilton): 0<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2026/standings): 1 |  |
| career | Fastest laps | Wrong | 20 | 19 | confirmed | - | [btcc.net profile](https://btcc.net/driver/tom-chilton/): 16<br>TSL books 2004-2026 + earlier seasons: 19<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Tom_Chilton): 19 [19 to the end of 2025] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since; the app total matches neither |
| career | Poles | Wrong | 15 | 12 | confirmed | - | [btcc.net profile](https://btcc.net/driver/tom-chilton/): 11<br>TSL books 2004-2026 + earlier seasons: 12<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Tom_Chilton): 12 [11 to the end of 2025, 1 in 2026 from the book] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (0 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (1 in 2026); the app total matches neither |

*Stats tab:* 2005 dnfs 1 → 2; 2006 podiums 5 → 6; 2023 dnfs 3 → 4; 2025 dnfs 5 → 6

*Records screen:* career dnfs 74 → 68; career laps 18 → 19; career podiums 69 → 72; career points 2596 → 2654; career starts 529 → 525

### Jack Clarke

Seasons in the app: 2014-2014 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Jack_Clarke_%28racing_driver%29)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Max Coates

Seasons in the app: 2015-2015 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Max_Coates)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Stats tab:* 2015 dnfs 27 → 0; 2015 starts 30 → 3

### James Cole

Seasons in the app: 2013-2018 (6) · [Wikipedia](https://en.wikipedia.org/wiki/James_Cole_%28racing_driver%29)

Confirmed: 91 · one source: 3 · no source: 0 · findings: 7

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2016 | DNFs | Wrong | 6 | 7 | confirmed | career DNF rule | TSL books: 7 (TSL books 2016 (Post Race Docs/Full timings/2016/)) [R2 Race 1 DNF, R4 Race 2 DNF, R4 Race 3 DNF, R5 Race 1 DNF, R5 Race 2 DNF, R6 Race 2 DNF, R9 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/James_Cole_%28racing_driver%29): 7<br>App race rows (season file recount): 7 (src/assets/data/season_2016.json) |  |

*Stats tab:* 2013 dnfs 2 → 3; 2013 starts 14 → 15; 2015 dnfs 16 → 1; 2015 starts 30 → 15

*Records screen:* career dnfs 40 → 34; career starts 150 → 144

### Ricky Collard

Seasons in the app: 2018-2023 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Ricky_Collard) · [btcc.net](https://btcc.net/driver/ricky-collard/): 99 races, 0 wins, 10 podiums, 0 poles, 1 fastest laps

Confirmed: 63 · one source: 3 · no source: 1 · findings: 5

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Wins | Disputed | 0 | 0 | confirmed | - | [btcc.net all-time wins](https://btcc.net/history/statistics/drivers/): 1<br>TSL books + pre-2004 seasons: 0 [Same amended 2026 Brands Hatch GP Race 3 result: Collard dropped from first after a 5 s penalty, so Collard has no BTCC win.]<br>[TSL amended classification](https://www.tsl-timing.com/file/?f=TOCA/2026/264103trg.pdf): Cammish first, Collard penalised<br>[TSL amended classification](https://www.tsl-timing.com/file/?f=TOCA/2026/264103trg.pdf): Cammish first, Collard penalised | The one btcc.net win is the provisional Brands Hatch GP 2026 Race 3 result. The amended TSL classification moved it to Cammish. Keep 0. |

*Records screen:* career dnfs 29 → 11; career podiums 8 → 10; career points 546 → 617; career starts 118 → 99

### Rob Collard

Seasons in the app: 2000-2019 (20) · [Wikipedia](https://en.wikipedia.org/wiki/Rob_Collard)

Confirmed: 238 · one source: 6 · no source: 21 · findings: 18

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2005 | Fastest laps | Wrong | 3 | 2 | confirmed | race rows | TSL books: 2 (TSL books 2005 (Post Race Docs/Full timings/2005/)) [R1 Race 2, R10 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Rob_Collard): 2<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2005/standings): 2<br>App race rows (season file recount): 3 (src/assets/data/season_2005.json) |  |
| 2006 | DNFs | Wrong | 7 | 8 | confirmed | race rows | TSL books: 8 (TSL books 2006 (Post Race Docs/Full timings/2006/)) [R1 Race 3 EX, R2 Race 1 DNF, R2 Race 3 DNF, R5 Race 2 DNF, R6 Race 3 DNF, R7 Race 3 DNF, R8 Race 1 DNF, R8 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Rob_Collard): 8<br>App race rows (season file recount): 7 (src/assets/data/season_2006.json) |  |
| 2006 | Podiums | Wrong | 2 | 1 | confirmed | race rows | TSL books: 1 (TSL books 2006 (Post Race Docs/Full timings/2006/)) [R4 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Rob_Collard): 1<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2006/standings): 2<br>App race rows (season file recount): 2 (src/assets/data/season_2006.json) | The second place at Brands Hatch Indy Race 3 was taken away: the amended classification excludes car 7 and the final standings give car 7 no points for that race. See Tom Chilton 2006 podiums. |
| 2013 | DNFs | Wrong | 5 | 8 | confirmed | career DNF rule | TSL books: 8 (TSL books 2013 (Post Race Docs/Full timings/2013/)) [R1 Race 1 DNF, R1 Race 2 DNF, R1 Race 3 DNF, R4 Race 2 NC, R6 Race 2 DNF, R8 Race 2 DNF, R8 Race 3 DNF, R9 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Rob_Collard): 8<br>App race rows (season file recount): 8 (src/assets/data/season_2013.json) |  |
| 2017 | DNFs | Wrong | 1 | 2 | confirmed | race rows | TSL books: 2 (TSL books 2017 (Post Race Docs/Full timings/2017/)) [R8 Race 3 DNF, R9 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Rob_Collard): 2<br>App race rows (season file recount): 1 (src/assets/data/season_2017.json) |  |
| 2018 | DNFs | Wrong | 1 | 3 | confirmed | career DNF rule | TSL books: 3 (TSL books 2018 (Post Race Docs/Full timings/2018/)) [R1 Race 3 DNF, R6 Race 1 DNF, R6 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Rob_Collard): 3<br>App race rows (season file recount): 3 (src/assets/data/season_2018.json) |  |

*Stats tab:* 2005 fastest laps 3 → 2; 2006 dnfs 7 → 8; 2006 podiums 2 → 1; 2013 dnfs 5 → 8; 2013 starts 27 → 30; 2017 dnfs 1 → 2; 2017 starts 24 → 25

*Records screen:* career dnfs 86 → 68; career laps 18 → 17; career podiums 63 → 62; career points 2483 → 2480; career starts 445 → 432

### Ben Collins

Seasons in the app: 2010-2010 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Ben_Collins_%28racing_driver%29)

Confirmed: 22 · one source: 3 · no source: 0 · findings: 1

*Records screen:* career points 6 → 0

### Jac Constable

Seasons in the app: 2020-2020 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Jac_Constable)

Confirmed: 18 · one source: 3 · no source: 0 · findings: 5

*Stats tab:* 2020 dnfs 1 → 0; 2020 starts 1 → 0

*Records screen:* career dnfs 27 → 0; career seasons 1 → 0; career starts 27 → 0

### Josh Cook

Seasons in the app: 2015-2025 (11) · [Wikipedia](https://en.wikipedia.org/wiki/Josh_Cook) · [btcc.net](https://btcc.net/driver/josh-cook/): 350 races, 23 wins, 61 podiums, 6 poles, 26 fastest laps

Confirmed: 165 · one source: 3 · no source: 0 · findings: 23

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2017 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2017 (Post Race Docs/Full timings/2017/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Josh_Cook): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2017/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2017.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2018 | Fastest laps | Wrong | 2 | 4 | confirmed | race rows | TSL books: 4 (TSL books 2018 (Post Race Docs/Full timings/2018/)) [R1 Race 1, R3 Race 2, R7 Race 1, R8 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Josh_Cook): 4<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2018/standings): 4<br>App race rows (season file recount): 2 (src/assets/data/season_2018.json) |  |
| 2018 | Poles | Wrong | 3 | 1 | confirmed | drivers.json typed by hand | TSL books: 1 (TSL books 2018 (Post Race Docs/Full timings/2018/)) [R2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Josh_Cook): 1 [one a round from the race grids (3 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2018/standings): 1<br>App race rows (season file recount): 1 (src/assets/data/season_2018.json) | driver_careers.json already has 1, only drivers.json needs the fix |
| 2019 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2019 (Post Race Docs/Full timings/2019/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Josh_Cook): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2019/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2019.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2020 | Poles | Wrong | 2 | 1 | confirmed | drivers.json typed by hand | TSL books: 1 (TSL books 2020 (Post Race Docs/Full timings/2020/)) [R7]<br>[Wikipedia](https://en.wikipedia.org/wiki/Josh_Cook): 1 [one a round from the race grids (3 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2020/standings): 1<br>App race rows (season file recount): 1 (src/assets/data/season_2020.json) | driver_careers.json already has 1, only drivers.json needs the fix |
| 2021 | Poles | Wrong | 2 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2021 (Post Race Docs/Full timings/2021/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Josh_Cook): 0 [one a round from the race grids (3 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2021/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2021.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2022 | Poles | Wrong | 4 | 1 | confirmed | drivers.json typed by hand | TSL books: 1 (TSL books 2022 (Post Race Docs/Full timings/2022/)) [R3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Josh_Cook): 1 [one a round from the race grids (4 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2022/standings): 1<br>App race rows (season file recount): 1 (src/assets/data/season_2022.json) | driver_careers.json already has 1, only drivers.json needs the fix |
| 2024 | Poles | Wrong | 2 | 1 | confirmed | drivers.json typed by hand | TSL books: 1 (TSL books 2024 (Post Race Docs/Full timings/2024/)) [R8]<br>[Wikipedia](https://en.wikipedia.org/wiki/Josh_Cook): 1 [one a round from the race grids (2 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2024/standings): 1<br>App race rows (season file recount): 1 (src/assets/data/season_2024.json) | driver_careers.json already has 1, only drivers.json needs the fix |
| 2025 | Class | Disputed | I | - | needs verification | - | TSL standings: M (Post Race Docs/Chapionship points/2025.pdf (Cl column))<br>TSL Independents Trophy table: listed (Post Race Docs/Chapionship points/2025.pdf) | The TSL drivers table and Independents Trophy table disagree with each other |
| bio | Birthplace | Wrong | Shepton Mallet, Somerset | Bath, Somerset | confirmed | - | [btcc.net profile](https://btcc.net/driver/josh-cook/): Bath, Somerset<br>[Wikipedia](https://en.wikipedia.org/wiki/Josh_Cook): Bath, Somerset, United Kingdom | The sources agree with each other and not with the app |
| career | Fastest laps | Wrong | 29 | 31 | confirmed | - | [btcc.net profile](https://btcc.net/driver/josh-cook/): 26<br>TSL books 2004-2026 + earlier seasons: 31<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Josh_Cook): 31 [27 to the end of 2025, 4 in 2026 from the book] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since; the app total matches neither |
| career | Poles | Wrong | 17 | 6 | confirmed | - | [btcc.net profile](https://btcc.net/driver/josh-cook/): 6<br>TSL books 2004-2026 + earlier seasons: 6<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Josh_Cook): 6 [4 to the end of 2025, 2 in 2026 from the book] | btcc.net and the TSL book recount agree; the profile total is off |

*Stats tab:* 2016 dnfs 4 → 5; 2018 fastest laps 2 → 4; 2019 dnfs 1 → 2; 2020 dnfs 3 → 4; 2021 dnfs 2 → 3

*Records screen:* career dnfs 48 → 40; career laps 28 → 31; career podiums 63 → 61; career points 2629 → 2733; career poles 5 → 6; career starts 355 → 350

### Tom Coronel

Seasons in the app: 2007-2007 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Coronel)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Michael Crees

Seasons in the app: 2019-2025 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Michael_Crees)

Confirmed: 81 · one source: 2 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2020 | DNFs | Wrong | 4 | 7 | confirmed | career DNF rule | TSL books: 7 (TSL books 2020 (Post Race Docs/Full timings/2020/)) [R2 Race 2 DNF, R3 Race 3 DNF, R6 Race 1 DNF, R6 Race 2 DNF, R6 Race 3 DNF, R7 Race 2 DNF, R7 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Michael_Crees): 7<br>App race rows (season file recount): 7 (src/assets/data/season_2020.json) |  |

*Records screen:* career dnfs 63 → 22; career starts 147 → 106

### Ian Curley

Seasons in the app: 2005-2005 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Ian_Curley)

Confirmed: 20 · one source: 2 · no source: 0 · findings: 4

*Stats tab:* 2005 dnfs 7 → 5; 2005 starts 22 → 20

*Records screen:* career dnfs 7 → 5; career starts 22 → 20

### Luke Davenport

Seasons in the app: 2017-2017 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Luke_Davenport)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 21 → 3; career starts 30 → 12

### Martin Depper

Seasons in the app: 2010-2017 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Martin_Depper)

Confirmed: 78 · one source: 4 · no source: 0 · findings: 4

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2014 | DNFs | Wrong | 7 | 10 | confirmed | career DNF rule | TSL books: 10 (TSL books 2014 (Post Race Docs/Full timings/2014/)) [R1 Race 1 DQ, R1 Race 2 DNF, R1 Race 3 DNF, R3 Race 1 DNF, R4 Race 1 DNF, R4 Race 2 DNF, R6 Race 3 DNF, R7 Race 2 DNF, R9 Race 2 DNF, R10 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Martin_Depper): 10<br>App race rows (season file recount): 10 (src/assets/data/season_2014.json) |  |

*Records screen:* career dnfs 38 → 34; career points 135 → 117; career starts 141 → 137

### Mikey Doble

Seasons in the app: 2023-2025 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Mikey_Doble) · [btcc.net](https://btcc.net/driver/mikey-doble/): 119 races, 3 wins, 5 podiums, 2 poles, 0 fastest laps

Confirmed: 62 · one source: 3 · no source: 0 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Podiums | Disputed | 6 | 6 | needs verification | - | [btcc.net profile](https://btcc.net/driver/mikey-doble/): 5<br>TSL books 2004-2026 + earlier seasons: 6<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Mikey_Doble): 6 [2 to the end of 2025, 4 in 2026 from the book] | App and the TSL book recount agree on 6; btcc.net shows 5. Keep the app value. |

*Records screen:* career dnfs 8 → 7; career podiums 4 → 6; career points 495 → 586; career poles 1 → 2; career starts 118 → 119

### Martin Donnelly

Seasons in the app: 2015-2015 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Martin_Donnelly_%28racing_driver%29)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Stats tab:* 2015 dnfs 28 → 1; 2015 starts 30 → 3

### James Dorlin

Seasons in the app: 2025-2025 (1) · [Wikipedia](https://en.wikipedia.org/wiki/James_Dorlin) · [btcc.net](https://btcc.net/driver/james-dorlin/): 39 races, 0 wins, 0 podiums, 0 poles, 0 fastest laps

Confirmed: 35 · one source: 3 · no source: 0 · findings: 3

*Records screen:* career dnfs 13 → 4; career points 121 → 116; career starts 54 → 39

### Darren Dowling

Seasons in the app: 2006-2006 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Darren_Dowling)

Confirmed: 15 · one source: 1 · no source: 0 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | Missing | - | Darren Dowling | confirmed | - | driver_careers.json: 1 (data/driver_careers.json) | No Records screen row for this driver |

*Stats tab:* 2006 starts 5 → 6

### Michael Doyle

Seasons in the app: 2008-2008 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Michael_Doyle_%28racing_driver%29)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 10 → 13; career starts 18 → 26

### Dan Eaves

Seasons in the app: 2000-2009 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Dan_Eaves)

Confirmed: 71 · one source: 8 · no source: 7 · findings: 2

*Records screen:* career dnfs 17 → 12; career starts 75 → 70

### Jade Edwards

Seasons in the app: 2020-2023 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Jade_Edwards)

Confirmed: 65 · one source: 2 · no source: 0 · findings: 4

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2023 | DNFs | Wrong | 6 | 9 | estimate | career DNF rule | TSL books: 9 (TSL books 2023 (Post Race Docs/Full timings/2023/)) [R1 Race 1 DNF, R1 Race 2 NC, R1 Race 3 DNF, R2 Race 3 DNF, R4 Race 2 DNF, R4 Race 3 DNF, R5 Race 2 DNF, R7 Race 2 DNF, R10 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Jade_Edwards): 8<br>App race rows (season file recount): 9 (src/assets/data/season_2023.json) | Only TSL books covers this |

*Records screen:* career dnfs 44 → 19; career points 2 → -3; career starts 117 → 92

### Michael Epps

Seasons in the app: 2016-2017 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Michael_Epps)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Tom Ferrier

Seasons in the app: 2000-2007 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Ferrier)

Confirmed: 41 · one source: 5 · no source: 7 · findings: 4

*Stats tab:* 2007 dnfs 3 → 2; 2007 starts 7 → 6

*Records screen:* career dnfs 4 → 2; career starts 8 → 9

### Kelvin Fletcher

Seasons in the app: 2016-2016 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Kelvin_Fletcher)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 14 → 8; career starts 30 → 24

### Arthur Forster

Seasons in the app: 2010-2010 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Arthur_Forster)

Confirmed: 23 · one source: 2 · no source: 0 · findings: 1

*Records screen:* career points 13 → 0

### Nick Foster

Seasons in the app: 2011-2015 (5) · no Wikipedia article

Confirmed: 63 · one source: 15 · no source: 1 · findings: 7

*Stats tab:* 2013 dnfs 2 → 3; 2013 starts 29 → 30; 2015 dnfs 27 → 0; 2015 starts 30 → 3

*Records screen:* career dnfs 14 → 13; career points 426 → 414; career starts 123 → 122

### Howard Fuller

Seasons in the app: 2012-2013 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Howard_Fuller_%28racing_driver%29)

Confirmed: 38 · one source: 2 · no source: 0 · findings: 1

*Records screen:* career dnfs 5 → 2

### Kieran Gallagher

Seasons in the app: 2013-2015 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Kieran_Gallagher)

Confirmed: 36 · one source: 2 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2015 | DNFs | Wrong | 2 | 5 | estimate | career DNF rule | TSL books: 5 (TSL books 2015 (Post Race Docs/Full timings/2015/)) [R6 Race 2 DNF, R6 Race 3 DNF, R7 Race 1 DNF, R8 Race 1 DNF, R8 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Kieran_Gallagher): 4<br>App race rows (season file recount): 5 (src/assets/data/season_2015.json) | Only TSL books covers this |

*Records screen:* career dnfs 14 → 5; career starts 27 → 20

### George Gamble

Seasons in the app: 2022-2023 (2) · [Wikipedia](https://en.wikipedia.org/wiki/George_Gamble_%28racing_driver%29)

Confirmed: 38 · one source: 2 · no source: 0 · findings: 1

*Records screen:* career points 188 → 173

### Glynn Geddie

Seasons in the app: 2014-2021 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Glynn_Geddie)

Confirmed: 65 · one source: 2 · no source: 0 · findings: 4

*Stats tab:* 2014 dnfs 12 → 6; 2014 starts 30 → 24

*Records screen:* career dnfs 79 → 12; career starts 111 → 44

### John George

Seasons in the app: 2004-2011 (6) · [Wikipedia](https://en.wikipedia.org/wiki/John_George_%28racing_driver%29)

Confirmed: 90 · one source: 2 · no source: 0 · findings: 9

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2004 | DNFs | Wrong | 7 | 8 | confirmed | career DNF rule | TSL books: 8 (TSL books 2004 (Post Race Docs/Full timings/2004/)) [R1 Race 3 DNF, R2 Race 1 DNF, R3 Race 3 DNF, R6 Race 2 DNF, R8 Race 1 DNF, R8 Race 2 DNF, R8 Race 3 DNF, R10 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/John_George_%28racing_driver%29): 8<br>App race rows (season file recount): 8 (src/assets/data/season_2004.json) |  |
| 2007 | DNFs | Wrong | 9 | 8 | estimate | race rows | TSL books: 8 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R2 Race 3 NC, R3 Race 1 DNF, R4 Race 3 DNF, R5 Race 3 DNF, R6 Race 1 DNF, R6 Race 2 DNF, R8 Race 2 DNF, R9 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/John_George_%28racing_driver%29): 9<br>App race rows (season file recount): 9 (src/assets/data/season_2007.json) | Brands Hatch GP Race 1 (round 8) was restarted after a first-lap crash. The TSL classification prints nine cars as DNS with 0 laps: Neal, Murray, Kerry, Ferrier, Hughes, Mat Jackson, George, Pinkney and Leggate. The app has 0-lap retirement rows for all nine and Wikipedia shows them as retirements. The official classification decides race status, so all nine rows should read DNS. Some of the nine show no profile finding only because the career file's whole-round rule or another difference hides it; the Stats tab shows the extra DNF for each. |
| 2010 | DNFs | Wrong | 7 | 9 | confirmed | career DNF rule | TSL books: 9 (TSL books 2010 (Post Race Docs/Full timings/2010/)) [R1 Race 3 DNF, R2 Race 2 DNF, R3 Race 1 DNF, R3 Race 3 DNF, R4 Race 2 DNF, R5 Race 2 DNF, R6 Race 2 DNF, R7 Race 3 DNF, R8 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/John_George_%28racing_driver%29): 9<br>App race rows (season file recount): 9 (src/assets/data/season_2010.json) |  |

*Stats tab:* 2007 dnfs 9 → 8; 2007 starts 29 → 28

*Records screen:* career dnfs 41 → 48; career points 61 → 10; career seasons 5 → 6; career starts 129 → 163

### Lewis Gilbert

[Wikipedia](https://en.wikipedia.org/wiki/Lewis_Gilbert_%28racing_driver%29)

Confirmed: 20 · one source: 2 · no source: 1 · findings: 3

*Records screen:* career dnfs 4 → 3; career points 0 → 21; career starts 10 → 16

### Tony Gilham

Seasons in the app: 2011-2016 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Tony_Gilham)

Confirmed: 65 · one source: 2 · no source: 0 · findings: 4

*Stats tab:* 2015 dnfs 25 → 1; 2015 starts 30 → 6

*Records screen:* career dnfs 44 → 22; career starts 87 → 66

### Fabrizio Giovanardi

Seasons in the app: 2006-2014 (6) · [Wikipedia](https://en.wikipedia.org/wiki/Fabrizio_Giovanardi)

Confirmed: 93 · one source: 2 · no source: 0 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2007 | Fastest laps | Wrong | 2 | 4 | confirmed | race rows | TSL books: 4 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R2 Race 1, R3 Race 2, R4 Race 3, R5 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Fabrizio_Giovanardi): 4<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2007/standings): 3<br>App race rows (season file recount): 2 (src/assets/data/season_2007.json) |  |
| 2008 | Fastest laps | Wrong | 9 | 8 | confirmed | race rows | TSL books: 8 (TSL books 2008 (Post Race Docs/Full timings/2008/)) [R2 Race 2, R3 Race 2, R4 Race 2, R5 Race 3, R6 Race 2, R6 Race 3, R9 Race 2, R10 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Fabrizio_Giovanardi): 8<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2008/standings): 9<br>App race rows (season file recount): 9 (src/assets/data/season_2008.json) |  |

*Stats tab:* 2007 fastest laps 2 → 4; 2008 fastest laps 9 → 8

*Records screen:* career laps 16 → 17; career points 1170 → 1167

### Joe Girling

Seasons in the app: 2013-2013 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Joe_Girling)

Confirmed: 21 · one source: 3 · no source: 0 · findings: 2

*Records screen:* career dnfs 12 → 3; career starts 12 → 8

### Philip Glew

Seasons in the app: 2010-2010 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Phil_Glew)

Confirmed: 21 · one source: 2 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2010 | Class | Wrong | M | I | confirmed | - | TSL standings: I (Post Race Docs/Chapionship points/2010.pdf (drivers table))<br>TSL Independents Trophy table: listed (Post Race Docs/Chapionship points/2010.pdf) | Both TSL tables give the other class |

*Records screen:* career points 8 → 9; career starts 9 → 6

### Jack Goff

Seasons in the app: 2013-2021 (9) · [Wikipedia](https://en.wikipedia.org/wiki/Jack_Goff)

Confirmed: 139 · one source: 4 · no source: 0 · findings: 3

*Records screen:* career dnfs 41 → 39; career points 1222 → 1239; career starts 264 → 262

### James Gornall

Seasons in the app: 2020-2023 (3) · [Wikipedia](https://en.wikipedia.org/wiki/James_Gornall_%28racing_driver%29)

Confirmed: 52 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 72 → 7; career starts 87 → 22

### Liam Griffin

Seasons in the app: 2011-2013 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Liam_Griffin_%28racing_driver%29)

Confirmed: 51 · one source: 2 · no source: 0 · findings: 3

*Records screen:* career dnfs 32 → 29; career points 48 → 45; career starts 78 → 76

### Farique Hairuman

Seasons in the app: 2004-2004 (1) · no Wikipedia article

Confirmed: 14 · one source: 2 · no source: 1 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | Missing | - | Farique Hairuman | confirmed | - | driver_careers.json: 1 (data/driver_careers.json) | No Records screen row for this driver |

### Max Hall

Seasons in the app: 2025-2025 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Max_Hall_%28racing_driver%29)

Confirmed: 21 · one source: 2 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2025 | DNFs | Wrong | 5 | 6 | confirmed | career DNF rule | TSL books: 6 (TSL books 2025 (Post Race Docs/Full timings/2025/)) [R2 Race 2 DNF, R2 Race 3 DNF, R3 Race 1 DNF, R4 Race 1 DNF, R5 Race 1 DNF, R5 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Max_Hall_%28racing_driver%29): 6<br>App race rows (season file recount): 6 (src/assets/data/season_2025.json) |  |

*Records screen:* career dnfs 23 → 6; career starts 30 → 13

### Nick Halstead

Seasons in the app: 2021-2025 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Nick_Halstead) · [btcc.net](https://btcc.net/driver/nick-halstead/): 99 races, 0 wins, 0 podiums, 0 poles, 0 fastest laps

Confirmed: 81 · one source: 2 · no source: 0 · findings: 3

*Records screen:* career dnfs 47 → 13; career points 21 → 6; career starts 128 → 99

### Matthew Hamilton

Seasons in the app: 2009-2010 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Matt_Hamilton_%28racing_driver%29)

Confirmed: 33 · one source: 3 · no source: 0 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2010 | Class | Wrong | M | I | confirmed | - | TSL standings: I (Post Race Docs/Chapionship points/2010.pdf (drivers table))<br>TSL Independents Trophy table: listed (Post Race Docs/Chapionship points/2010.pdf) | Both TSL tables give the other class |
| career | Records row | App files disagree | Matthew Hamilton, Matt Hamilton | Matthew Hamilton | confirmed | - | records.json: 2 (data/records.json) | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |

*Records screen:* career dnfs 2 → 6; career points 0 → 2; career seasons 1 → 2; career starts 11 → 18

### Nicolas Hamilton

Seasons in the app: 2019-2025 (6) · [Wikipedia](https://en.wikipedia.org/wiki/Nicolas_Hamilton)

Confirmed: 109 · one source: 2 · no source: 0 · findings: 7

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2015 | Season | Missing | - | pos 0, points 0, team AmD Tuning, wins 0, podiums 0, poles 0, fastestLaps 0, dnfs 3 | confirmed | - | TSL books: 12 starts (TSL books 2015)<br>[Wikipedia](https://en.wikipedia.org/wiki/Nicolas_Hamilton): NC† 0† pts (AmD Tuning)<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2015/standings): PNone 0 pts, 12 events<br>[Autosport](https://www.autosport.com/btcc/news/nicolas-hamilton-secures-partial-btcc-campaign-for-2015-5009377/5009377/): partial 2015 campaign<br>[Autosport](https://www.autosport.com/btcc/news/nicolas-hamilton-secures-partial-btcc-campaign-for-2015-5009377/5009377/): partial 2015 campaign | Guest entry with AmD Tuning (Audi S3) from Croft onwards, not eligible for points. The TSL books hold 12 starts and DriverDB lists 12 events. |
| 2020 | DNFs | Wrong | 7 | 10 | confirmed | drivers.json typed by hand | TSL books: 10 (TSL books 2020 (Post Race Docs/Full timings/2020/)) [R1 Race 1 DNF, R1 Race 2 DNF, R3 Race 1 DNF, R3 Race 3 DNF, R5 Race 1 DNF, R5 Race 2 DNF, R5 Race 3 DNF, R7 Race 1 DNF, R8 Race 2 DNF, R9 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Nicolas_Hamilton): 10<br>App race rows (season file recount): 10 (src/assets/data/season_2020.json) |  |
| bio | BTCC debut | Wrong | 2019 | 2015 (Croft) | confirmed | - | [btcc.net profile](https://btcc.net/driver/nic-hamilton/): Croft, 2015<br>[btcc.net news](https://btcc.net/?p=9629): confirms 2015 programme with AmD Tuning<br>[RACER](https://racer.com/2015/03/24/hamilton-to-make-btcc-debut-at-croft/): to make BTCC debut at Croft<br>[Autosport](https://www.autosport.com/btcc/news/nicolas-hamilton-secures-partial-btcc-campaign-for-2015-5009377/5009377/): partial 2015 campaign<br>[Motorsport.com](https://www.motorsport.com/btcc/news/hamilton-really-happy-with-debut-btcc-weekend-at-croft/613398/): debut weekend at Croft<br>[btcc.net news](https://btcc.net/?p=9629): confirms 2015 programme with AmD Tuning<br>[RACER](https://racer.com/2015/03/24/hamilton-to-make-btcc-debut-at-croft/): to make BTCC debut at Croft<br>[Autosport](https://www.autosport.com/btcc/news/nicolas-hamilton-secures-partial-btcc-campaign-for-2015-5009377/5009377/): partial 2015 campaign<br>[Motorsport.com](https://www.motorsport.com/btcc/news/hamilton-really-happy-with-debut-btcc-weekend-at-croft/613398/): debut weekend at Croft | The BTCC debut was a guest entry at Croft in 2015 in an AmD Tuning Audi S3 (12 starts that year in the TSL books). The app's first season is 2019 because 2015 is missing. |

*Records screen:* career dnfs 73 → 44; career points 22 → 23; career seasons 7 → 8; career starts 205 → 190

### Ethan Hammerton

Seasons in the app: 2018-2020 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Ethan_Hammerton)

Confirmed: 36 · one source: 2 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2018 | DNFs | Wrong | 0 | 3 | estimate | career DNF rule | TSL books: 3 (TSL books 2018 (Post Race Docs/Full timings/2018/)) [R10 Race 1 DNF, R10 Race 2 DNF, R10 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Ethan_Hammerton): 2<br>App race rows (season file recount): 3 (src/assets/data/season_2018.json) | Only TSL books covers this |

*Records screen:* career dnfs 48 → 3; career starts 57 → 12

### Ash Hand

Seasons in the app: 2022-2022 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Ash_Hand)

Confirmed: 24 · one source: 2 · no source: 0 · findings: 0

### Richard Hawken

Seasons in the app: 2015-2015 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Richard_Hawken)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Stats tab:* 2015 dnfs 27 → 0; 2015 starts 30 → 3

### Jessica Hawkins

Seasons in the app: 2020-2021 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Jessica_Hawkins)

Confirmed: 37 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 51 → 0; career starts 57 → 6

### Johnny Herbert

Seasons in the app: 2009-2009 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Johnny_Herbert)

Confirmed: 21 · one source: 2 · no source: 0 · findings: 3

*Records screen:* career dnfs 6 → 4; career points 19 → 8; career starts 12 → 9

### Jake Hill

Seasons in the app: 2013-2025 (11) · [Wikipedia](https://en.wikipedia.org/wiki/Jake_Hill_%28racing_driver%29)

Confirmed: 168 · one source: 2 · no source: 0 · findings: 7

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2015 | Season | Missing | - | pos 38, points 0, team AmD Tuning, wins 0, podiums 0, poles 0, fastestLaps 0, dnfs 1 | confirmed | - | TSL books: 3 starts (TSL books 2015)<br>[Wikipedia](https://en.wikipedia.org/wiki/Jake_Hill_%28racing_driver%29): 38th 0 pts (AmD Tuning)<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2015/standings): PNone 0 pts, 3 events |  |
| 2020 | DNFs | Wrong | 2 | 5 | confirmed | career DNF rule | TSL books: 5 (TSL books 2020 (Post Race Docs/Full timings/2020/)) [R1 Race 1 DNF, R1 Race 2 DNF, R1 Race 3 NC, R2 Race 2 DNF, R2 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Jake_Hill_%28racing_driver%29): 5<br>App race rows (season file recount): 5 (src/assets/data/season_2020.json) |  |

*Stats tab:* 2017 dnfs 6 → 7; 2022 dnfs 0 → 1

*Records screen:* career dnfs 49 → 28; career points 2293 → 2290; career starts 306 → 287

### Luke Hines

Seasons in the app: 2003-2014 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Luke_Hines)

Confirmed: 51 · one source: 4 · no source: 5 · findings: 4

*Stats tab:* 2014 dnfs 27 → 3; 2014 starts 30 → 6

*Records screen:* career dnfs 15 → 16; career starts 65 → 66

### Stefan Hodgetts

Seasons in the app: 2004-2004 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Stefan_Hodgetts)

Confirmed: 18 · one source: 2 · no source: 0 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2004 | DNFs | Wrong | 11 | 10 | confirmed | race rows | TSL books: 10 (TSL books 2004 (Post Race Docs/Full timings/2004/)) [R5 Race 1 DNF, R5 Race 3 DNF, R6 Race 2 DNF, R6 Race 3 DNF, R8 Race 1 DNF, R8 Race 2 DNF, R8 Race 3 DNF, R9 Race 1 DNF, R10 Race 1 DNF, R10 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Stefan_Hodgetts): 10<br>App race rows (season file recount): 11 (src/assets/data/season_2004.json) |  |
| 2004 | Team | Disputed | Team Sureterm | GA Motorsports | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/Stefan_Hodgetts): GA Motorsports | Team name does not match the sources (sponsor names change; check) |

*Stats tab:* 2004 dnfs 9 → 10; 2004 starts 12 → 13

*Records screen:* career dnfs 9 → 10; career starts 12 → 13

### Shaun Hollamby

Seasons in the app: 2010-2013 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Shaun_Hollamby)

Confirmed: 49 · one source: 4 · no source: 0 · findings: 3

*Records screen:* career dnfs 15 → 11; career points 19 → 1; career starts 36 → 32

### Robb Holland

Seasons in the app: 2012-2015 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Robb_Holland)

Confirmed: 65 · one source: 2 · no source: 0 · findings: 4

*Stats tab:* 2015 dnfs 23 → 2; 2015 starts 30 → 9

*Records screen:* career dnfs 13 → 11; career starts 42 → 41

### Barry Horne

Seasons in the app: 2015-2015 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Barry_Horne_%28racing_driver%29)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Stats tab:* 2015 dnfs 28 → 1; 2015 starts 30 → 3

### Mark Howard

Seasons in the app: 2016-2016 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Mark_Howard_%28racing_driver%29)

Confirmed: 23 · one source: 2 · no source: 0 · findings: 1

*Records screen:* career points 0 → -3

### Gareth Howell

Seasons in the app: 2000-2008 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Gareth_Howell)

Confirmed: 79 · one source: 7 · no source: 14 · findings: 3

*Records screen:* career dnfs 11 → 13; career seasons 3 → 4; career starts 35 → 39

### Robert Huff

Seasons in the app: 2004-2024 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Rob_Huff)

Confirmed: 64 · one source: 2 · no source: 0 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | App files disagree | Robert Huff, Rob Huff | Robert Huff | confirmed | - | records.json: 2 (data/records.json) | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |

*Records screen:* career dnfs 62 → 11; career podiums 8 → 11; career points 179 → 374; career seasons 3 → 4; career starts 90 → 66

### Jason Hughes

Seasons in the app: 2003-2008 (6) · no Wikipedia article

Confirmed: 66 · one source: 15 · no source: 8 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2007 | DNFs | Wrong | 10 | 9 | estimate | race rows | TSL books: 9 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R1 Race 1 NC, R1 Race 2 NC, R2 Race 3 NC, R4 Race 1 DNF, R5 Race 2 DNF, R6 Race 1 DNF, R6 Race 2 DNF, R9 Race 1 DNF, R10 Race 2 DNF]<br>App race rows (season file recount): 10 (src/assets/data/season_2007.json) | Only TSL books covers this |
| 2009 | Season | Missing | - | pos 29, points 0, team KWR Spo, cls I | estimate | - | TSL standings: P29 0 pts (Post Race Docs/Chapionship points/2009.pdf) | Listed in the official standings with no starts; add only if the app lists entrants who never started |

*Stats tab:* 2007 dnfs 10 → 9; 2007 starts 29 → 28

*Records screen:* career dnfs 26 → 28; career starts 103 → 125

### Tony Hughes

Seasons in the app: 2011-2012 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Tony_Hughes_%28racing_driver%29)

Confirmed: 35 · one source: 3 · no source: 0 · findings: 3

*Records screen:* career dnfs 9 → 6; career points 16 → 14; career starts 42 → 41

### Marc Hynes

Seasons in the app: 2014-2014 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Marc_Hynes)

Confirmed: 23 · one source: 2 · no source: 0 · findings: 1

*Records screen:* career points 57 → 54

### Tom Ingram

Seasons in the app: 2014-2025 (12) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Ingram) · [btcc.net](https://btcc.net/driver/tom-ingram/): 387 races, 45 wins, 125 podiums, 13 poles, 35 fastest laps

Confirmed: 186 · one source: 4 · no source: 0 · findings: 16

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2015 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2015 (Post Race Docs/Full timings/2015/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Ingram): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2015/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2015.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2016 | Poles | Wrong | 3 | 2 | confirmed | drivers.json typed by hand | TSL books: 2 (TSL books 2016 (Post Race Docs/Full timings/2016/)) [R1, R3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Ingram): 2 [one a round from the race grids (4 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2016/standings): 2<br>App race rows (season file recount): 2 (src/assets/data/season_2016.json) | driver_careers.json already has 2, only drivers.json needs the fix |
| 2017 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2017 (Post Race Docs/Full timings/2017/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Ingram): 0 [one a round from the race grids (2 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2017/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2017.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2019 | Poles | Wrong | 2 | 1 | confirmed | drivers.json typed by hand | TSL books: 1 (TSL books 2019 (Post Race Docs/Full timings/2019/)) [R6]<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Ingram): 1 [one a round from the race grids (4 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2019/standings): 1<br>App race rows (season file recount): 1 (src/assets/data/season_2019.json) | driver_careers.json already has 1, only drivers.json needs the fix |
| 2022 | Poles | Wrong | 4 | 2 | confirmed | drivers.json typed by hand | TSL books: 2 (TSL books 2022 (Post Race Docs/Full timings/2022/)) [R4, R10]<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Ingram): 2 [one a round from the race grids (5 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2022/standings): 2<br>App race rows (season file recount): 2 (src/assets/data/season_2022.json) | driver_careers.json already has 2, only drivers.json needs the fix |
| 2025 | Poles | Wrong | 3 | 2 | confirmed | drivers.json typed by hand | TSL books: 2 (TSL books 2025 (Post Race Docs/Full timings/2025/)) [R5, R6]<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Ingram): 2 [one a round from the race grids (5 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2025/standings): 5<br>App race rows (season file recount): 2 (src/assets/data/season_2025.json) | driver_careers.json already has 2, only drivers.json needs the fix |
| career | Fastest laps | Disputed | 52 | 52 | needs verification | - | [btcc.net profile](https://btcc.net/driver/tom-ingram/): 35<br>TSL books 2004-2026 + earlier seasons: 52<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Tom_Ingram): 52 [47 to the end of 2025, 5 in 2026 from the book] | App and the TSL book recount agree on 52; btcc.net shows 35. Keep the app value. |
| career | Poles | Wrong | 21 | 14 | estimate | - | [btcc.net profile](https://btcc.net/driver/tom-ingram/): 13<br>TSL books 2004-2026 + earlier seasons: 14<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Tom_Ingram): 14 [12 to the end of 2025, 2 in 2026 from the book] | The book recount and Wikipedia's season rows agree on 14 against btcc.net's 13; the app total matches neither |

*Stats tab:* 2014 dnfs 7 → 8; 2018 dnfs 3 → 4; 2023 dnfs 0 → 1

*Records screen:* career dnfs 38 → 41; career podiums 124 → 125; career points 3924 → 4043; career poles 15 → 14; career starts 385 → 387

### Mat Jackson

Seasons in the app: 2001-2017 (12) · [Wikipedia](https://en.wikipedia.org/wiki/Mat_Jackson)

Confirmed: 168 · one source: 3 · no source: 7 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2007 | Fastest laps | Wrong | 0 | 1 | confirmed | race rows | TSL books: 1 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R1 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Mat_Jackson): 1<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2007/standings): 1<br>App race rows (season file recount): 0 (src/assets/data/season_2007.json) |  |

*Stats tab:* 2007 fastest laps 0 → 1; 2015 dnfs 15 → 0; 2015 starts 30 → 15

*Records screen:* career dnfs 38 → 33; career starts 311 → 307

### Ollie Jackson

Seasons in the app: 2011-2022 (11) · [Wikipedia](https://en.wikipedia.org/wiki/Ollie_Jackson)

Confirmed: 168 · one source: 4 · no source: 0 · findings: 4

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2014 | DNFs | Wrong | 4 | 7 | confirmed | career DNF rule | TSL books: 7 (TSL books 2014 (Post Race Docs/Full timings/2014/)) [R2 Race 2 DNF, R3 Race 3 DNF, R4 Race 1 DNF, R4 Race 2 DNF, R7 Race 1 DNF, R9 Race 1 DNF, R9 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Ollie_Jackson): 7<br>App race rows (season file recount): 7 (src/assets/data/season_2014.json) |  |

*Records screen:* career dnfs 70 → 64; career points 559 → 551; career starts 300 → 293

### Chris James

Seasons in the app: 2011-2012 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Chris_James_%28racing_driver%29)

Confirmed: 35 · one source: 3 · no source: 0 · findings: 3

*Records screen:* career dnfs 18 → 16; career points 33 → 26; career starts 60 → 58

### Stephen Jelley

Seasons in the app: 2008-2025 (10) · [Wikipedia](https://en.wikipedia.org/wiki/Stephen_Jelley)

Confirmed: 155 · one source: 3 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2018 | DNFs | Wrong | 8 | 11 | confirmed | career DNF rule | TSL books: 11 (TSL books 2018 (Post Race Docs/Full timings/2018/)) [R1 Race 2 DNF, R4 Race 2 DNF, R5 Race 1 DNF, R7 Race 2 DNF, R8 Race 1 DNF, R8 Race 2 DNF, R9 Race 1 DNF, R9 Race 2 DNF, R9 Race 3 DNF, R10 Race 2 DNF, R10 Race ]<br>[Wikipedia](https://en.wikipedia.org/wiki/Stephen_Jelley): 11<br>App race rows (season file recount): 11 (src/assets/data/season_2018.json) |  |

*Records screen:* career dnfs 63 → 47; career starts 295 → 281

### Martin Johnson

Seasons in the app: 2009-2010 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Martin_Johnson_%28racing_driver%29)

Confirmed: 36 · one source: 2 · no source: 0 · findings: 3

*Records screen:* career dnfs 19 → 12; career points 33 → 4; career starts 57 → 50

### Adam Jones

Seasons in the app: 2006-2009 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Adam_Jones_%28racing_driver%29)

Confirmed: 67 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 15 → 11; career starts 78 → 83

### Mark Jones

Seasons in the app: 2006-2006 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Mark_Jones_%28racing_driver%29)

Confirmed: 13 · one source: 1 · no source: 0 · findings: 4

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2006 | DNFs | Wrong | 3 | 4 | confirmed | race rows | TSL books: 4 (TSL books 2006 (Post Race Docs/Full timings/2006/)) [R9 Race 2 DNF, R10 Race 1 DNF, R10 Race 2 NC, R10 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Mark_Jones_%28racing_driver%29): 4<br>App race rows (season file recount): 3 (src/assets/data/season_2006.json) |  |
| career | Records row | Missing | - | Mark Jones | confirmed | - | driver_careers.json: 1 (data/driver_careers.json) | No Records screen row for this driver |

*Stats tab:* 2006 dnfs 3 → 4; 2006 starts 5 → 6

### Andrew Jordan

Seasons in the app: 2008-2019 (12) · [Wikipedia](https://en.wikipedia.org/wiki/Andrew_Jordan_%28racing_driver%29)

Confirmed: 179 · one source: 2 · no source: 0 · findings: 11

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2013 | Fastest laps | Wrong | 9 | 8 | confirmed | race rows | TSL books: 8 (TSL books 2013 (Post Race Docs/Full timings/2013/)) [R2 Race 3, R3 Race 1, R3 Race 2, R6 Race 2, R7 Race 3, R8 Race 3, R9 Race 2, R10 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Andrew_Jordan_%28racing_driver%29): 8<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2013/standings): 8<br>App race rows (season file recount): 9 (src/assets/data/season_2013.json) |  |
| 2015 | Team | Wrong | MG 888 Racing | MG Pirtek Racing | estimate | - | TSL standings: MG P (Post Race Docs/Chapionship points/2015.pdf) [TSL prints a shortened team name]<br>[Wikipedia](https://en.wikipedia.org/wiki/Andrew_Jordan_%28racing_driver%29): MG Pirtek Racing | TSL and Wikipedia agree with each other on another team name |
| 2016 | Team | Wrong | Motorbase Performance | Pirtek Racing | estimate | - | TSL standings: Pirtek Racing (Post Race Docs/Chapionship points/2016.pdf) [TSL prints a shortened team name]<br>[Wikipedia](https://en.wikipedia.org/wiki/Andrew_Jordan_%28racing_driver%29): Pirtek Racing | TSL and Wikipedia agree with each other on another team name |
| 2019 | DNFs | Wrong | 1 | 2 | confirmed | career DNF rule | TSL books: 2 (TSL books 2019 (Post Race Docs/Full timings/2019/)) [R2 Race 1 DNF, R8 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Andrew_Jordan_%28racing_driver%29): 2<br>App race rows (season file recount): 2 (src/assets/data/season_2019.json) |  |
| 2019 | Fastest laps | Wrong | 2 | 3 | confirmed | race rows | TSL books: 3 (TSL books 2019 (Post Race Docs/Full timings/2019/)) [R1 Race 2, R4 Race 1, R6 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Andrew_Jordan_%28racing_driver%29): 3<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2019/standings): 3<br>App race rows (season file recount): 2 (src/assets/data/season_2019.json) |  |
| 2021 | Season | Missing | - | pos 0, points 0, team TOCA / Cosworth / M-Sport, wins 0, podiums 0, poles 0, fastestLaps 0, dnfs 1 | confirmed | - | TSL books: 3 starts (TSL books 2021)<br>[Wikipedia](https://en.wikipedia.org/wiki/Andrew_Jordan_%28racing_driver%29): NC‡ 0 pts (TOCA / Cosworth / M-Sport)<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2021/standings): PNone 0 pts, 3 events |  |

*Stats tab:* 2013 fastest laps 9 → 8; 2019 fastest laps 2 → 3

*Records screen:* career dnfs 39 → 35; career points 2750 → 2764; career seasons 12 → 13

### Mike Jordan

Seasons in the app: 1989-2008 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Mike_Jordan_%28racing_driver%29)

Confirmed: 54 · one source: 2 · no source: 2 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 1989 | Podiums | Counting rules | 0 | - | confirmed | - | [Wikipedia](https://en.wikipedia.org/wiki/Mike_Jordan_%28racing_driver%29): -<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1989/standings): 2 | A class C season: DriverDB counts class results, btcc.net's all-time wins count none of them and the app follows btcc.net |
| 2007 | Fastest laps | Wrong | 5 | 2 | estimate | race rows | TSL books: 2 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R8 Race 3, R10 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Mike_Jordan_%28racing_driver%29): 3<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2007/standings): 3<br>App race rows (season file recount): 5 (src/assets/data/season_2007.json) | The app's race rows give 5 fastest laps against 2 in the book while Wikipedia and DriverDB give 3. The race-by-race vote settled the races where the app and the book disagree; the one race behind Wikipedia's higher figure is not settled. |

*Stats tab:* 2007 fastest laps 5 → 2

*Records screen:* career dnfs 25 → 22; career laps 5 → 2; career starts 87 → 85

### Derek Palmer Jr.

Seasons in the app: 2015-2015 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Derek_Palmer_Jr.)

Confirmed: 21 · one source: 2 · no source: 0 · findings: 3

*Records screen:* career dnfs 7 → 5; career points 1 → -2; career starts 30 → 28

### Rick Parfitt Jr.

Seasons in the app: 2021-2022 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Rick_Parfitt_Jr.)

Confirmed: 35 · one source: 4 · no source: 0 · findings: 2

*Records screen:* career dnfs 18 → 10; career starts 60 → 53

### Steven Kane

Seasons in the app: 2008-2010 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Steven_Kane)

Confirmed: 34 · one source: 2 · no source: 0 · findings: 5

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2008 | Fastest laps | Wrong | 3 | 2 | confirmed | race rows | TSL books: 2 (TSL books 2008 (Post Race Docs/Full timings/2008/)) [R5 Race 2, R10 Race 1]<br>[Wikipedia](https://en.wikipedia.org/wiki/Steven_Kane): 2<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2008/standings): 2<br>App race rows (season file recount): 3 (src/assets/data/season_2008.json) |  |

*Stats tab:* 2008 fastest laps 3 → 2

*Records screen:* career dnfs 9 → 8; career laps 3 → 2; career starts 60 → 59

### Osamu Kawashima

[Wikipedia](https://en.wikipedia.org/wiki/Osamu_Kawashima)

Confirmed: 16 · one source: 0 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| bio | Lives in | Missing | - | Tokyo, Japan | confirmed | - | [btcc.net profile](https://btcc.net/driver/osamu-kawashima/): Tokyo, Japan |  |

### James Kaye

Seasons in the app: 1992-2013 (14) · [Wikipedia](https://en.wikipedia.org/wiki/James_Kaye)

Confirmed: 114 · one source: 17 · no source: 21 · findings: 8

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 1988 | Season | Missing | - | pos 58, points 1, team Demon Tweeks, cls C, note lower class: no wins, podiums, poles or fastest laps counted (btcc.net rule) | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/James_Kaye): 58th 1 pts (Demon Tweeks)<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1988/standings): P54 1 pts, 2 events |  |
| 1989 | Season | Missing | - | pos 51, points 2, team Demon Tweeks, cls B, note lower class: no wins, podiums, poles or fastest laps counted (btcc.net rule) | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/James_Kaye): 51st 2 pts (Demon Tweeks)<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1989/standings): P50 2 pts, 1 events |  |
| 1995 | Points | Disputed | 26 | 25 | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/James_Kaye): 25<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/1995/standings): 26 | Sources split |
| 2005 | DNFs | Wrong | 9 | 11 | confirmed | race rows | TSL books: 11 (TSL books 2005 (Post Race Docs/Full timings/2005/)) [R1 Race 1 DNF, R1 Race 2 DNF, R1 Race 3 DNF, R2 Race 1 DNF, R3 Race 2 DNF, R4 Race 3 DNF, R5 Race 3 DNF, R6 Race 2 DNF, R8 Race 2 DNF, R8 Race 3 DNF, R9 Race 2 ]<br>[Wikipedia](https://en.wikipedia.org/wiki/James_Kaye): 11<br>App race rows (season file recount): 9 (src/assets/data/season_2005.json) |  |

*Stats tab:* 2005 dnfs 8 → 11; 2005 starts 26 → 29

*Records screen:* career dnfs 35 → 32; career starts 106 → 104

### Justin Keen

Seasons in the app: 2004-2004 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Justin_Keen_%28racing_driver%29)

Confirmed: 23 · one source: 2 · no source: 0 · findings: 1

*Records screen:* career starts 8 → 9

### Rick Kerry

Seasons in the app: 2007-2007 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Rick_Kerry)

Confirmed: 13 · one source: 1 · no source: 0 · findings: 4

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2007 | DNFs | Wrong | 5 | 4 | estimate | race rows | TSL books: 4 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R2 Race 1 NC, R3 Race 3 DNF, R7 Race 2 DNF, R10 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Rick_Kerry): 6<br>App race rows (season file recount): 5 (src/assets/data/season_2007.json) | Only TSL books covers this |
| career | Records row | Missing | - | Rick Kerry | confirmed | - | driver_careers.json: 1 (data/driver_careers.json) | No Records screen row for this driver |

*Stats tab:* 2007 dnfs 5 → 4; 2007 starts 17 → 16

### Erkut Kizilirmak

Seasons in the app: 2006-2008 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Erkut_K%C4%B1z%C4%B1l%C4%B1rmak)

Confirmed: 47 · one source: 3 · no source: 0 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2008 | DNFs | Wrong | 4 | 3 | confirmed | race rows | TSL books: 3 (TSL books 2008 (Post Race Docs/Full timings/2008/)) [R3 Race 2 DNF, R6 Race 2 DNF, R10 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Erkut_K%C4%B1z%C4%B1l%C4%B1rmak): 3<br>App race rows (season file recount): 4 (src/assets/data/season_2008.json) |  |

*Stats tab:* 2008 dnfs 4 → 3; 2008 starts 23 → 22

*Records screen:* career dnfs 7 → 12; career seasons 2 → 3; career starts 24 → 54

### Nick Leason

Seasons in the app: 2006-2009 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Nick_Leason)

Confirmed: 46 · one source: 5 · no source: 0 · findings: 5

*Stats tab:* 2006 starts 2 → 3

*Records screen:* career dnfs 4 → 7; career points 2 → 0; career seasons 1 → 3; career starts 9 → 17

### Fiona Leggate

Seasons in the app: 2005-2007 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Fiona_Leggate)

Confirmed: 47 · one source: 3 · no source: 0 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2007 | DNFs | Wrong | 9 | 10 | estimate | race rows | TSL books: 10 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R1 Race 1 NC, R2 Race 1 NC, R2 Race 3 NC, R3 Race 3 DNF, R4 Race 2 DNF, R5 Race 3 DNF, R6 Race 1 DNF, R7 Race 2 DNF, R8 Race 3 DNF, R9 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Fiona_Leggate): 11<br>App race rows (season file recount): 11 (src/assets/data/season_2007.json) | Only TSL books covers this |

*Stats tab:* 2007 dnfs 11 → 10; 2007 starts 25 → 24

*Records screen:* career dnfs 5 → 15; career seasons 2 → 3; career starts 31 → 58

### Daryl De Leon

Seasons in the app: 2023-2025 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Daryl_De_Leon)

Confirmed: 63 · one source: 3 · no source: 0 · findings: 8

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2023 | Season | App files disagree | - | 2023 season (Re. Beverages and Bartercard with Team HARD) | confirmed | - | driver_careers.json: 2023 (data/driver_careers.json) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| 2024 | Season | App files disagree | - | 2024 season (Duckhams Racing with Un-Limited Motorsport) | confirmed | - | driver_careers.json: 2024 (data/driver_careers.json) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| career | Records row | App files disagree | Daryl DeLeon, Daryl De Leon | Daryl De Leon | confirmed | - | records.json: 2 (data/records.json) | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |

*Records screen:* career dnfs 27 → 12; career podiums 2 → 5; career points 203 → 443; career seasons 3 → 4; career starts 90 → 105

### Finn Leslie

Seasons in the app: 2025-2025 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Finn_Leslie)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 27 → 0; career starts 30 → 3

### Stewart Lines

Seasons in the app: 2015-2017 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Stewart_Lines)

Confirmed: 52 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 29 → 14; career starts 90 → 75

### Daniel Lloyd

Seasons in the app: 2010-2025 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Daniel_Lloyd_%28racing_driver%29) · [btcc.net](https://btcc.net/driver/daniel-lloyd/): 175 races, 5 wins, 9 podiums, 0 poles, 4 fastest laps

Confirmed: 135 · one source: 3 · no source: 0 · findings: 9

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2017 | Fastest laps | Wrong | 0 | 1 | confirmed | race rows | TSL books: 1 (TSL books 2017 (Post Race Docs/Full timings/2017/)) [R2 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Daniel_Lloyd_%28racing_driver%29): 1<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2017/standings): 1<br>App race rows (season file recount): 0 (src/assets/data/season_2017.json) |  |
| bio | Lives in | Missing | - | Huddersfield | confirmed | - | [btcc.net profile](https://btcc.net/driver/daniel-lloyd/): Huddersfield |  |
| career | Fastest laps | Wrong | 3 | 4 | confirmed | - | [btcc.net profile](https://btcc.net/driver/daniel-lloyd/): 4<br>TSL books 2004-2026 + earlier seasons: 4<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Daniel_Lloyd_%28racing_driver%29): 4 [4 to the end of 2025] | btcc.net and the TSL book recount agree; the profile total is off |
| career | Starts | Disputed | - | 174 | needs verification | - | [btcc.net profile](https://btcc.net/driver/daniel-lloyd/): 175<br>TSL books 2004-2026 + earlier seasons: 174<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Daniel_Lloyd_%28racing_driver%29): 175 [165 to the end of 2025, 10 in 2026 from the book] | btcc.net 175 starts vs 174 counted from the books |

*Stats tab:* 2017 fastest laps 0 → 1

*Records screen:* career dnfs 67 → 18; career laps 3 → 4; career points 751 → 797; career starts 216 → 174

### Alex MacDowall

Seasons in the app: 2010-2011 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Alex_MacDowall)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Richard Marsh

Seasons in the app: 2003-2007 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Richard_Marsh_%28racing_driver%29)

Confirmed: 44 · one source: 5 · no source: 5 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | Missing | - | Richard Marsh | confirmed | - | driver_careers.json: 4 (data/driver_careers.json) | No Records screen row for this driver |

*Stats tab:* 2006 starts 6 → 7

### Alex Martin

Seasons in the app: 2015-2016 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Alex_Martin_%28racing_driver%29)

Confirmed: 36 · one source: 2 · no source: 0 · findings: 3

*Stats tab:* 2015 dnfs 10 → 4; 2015 starts 30 → 24

*Records screen:* career points 6 → 3

### Aaron Mason

Seasons in the app: 2013-2013 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Aaron_Mason)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 3 → 1; career starts 3 → 2

### Liam McMillan

Seasons in the app: 2009-2009 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Liam_McMillan)

Confirmed: 22 · one source: 3 · no source: 0 · findings: 1

*Records screen:* career points 7 → 0

### Alain Menu

Seasons in the app: 1992-2015 (12) · [Wikipedia](https://en.wikipedia.org/wiki/Alain_Menu)

Confirmed: 101 · one source: 20 · no source: 0 · findings: 8

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2014 | DNFs | Wrong | 3 | 4 | confirmed | race rows | TSL books: 4 (TSL books 2014 (Post Race Docs/Full timings/2014/)) [R2 Race 2 DNF, R5 Race 2 DNF, R6 Race 2 DNF, R10 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Alain_Menu): 4<br>App race rows (season file recount): 3 (src/assets/data/season_2014.json) |  |
| career | Records row | App files disagree | Alain Menu, Alain Menu | Alain Menu | confirmed | - | records.json: 2 (data/records.json) | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |

*Stats tab:* 2014 dnfs 3 → 4; 2014 starts 28 → 29; 2015 dnfs 28 → 1; 2015 starts 30 → 3

*Records screen:* career dnfs 6 → 5; career starts 36 → 35

### Jack Mitchell

Seasons in the app: 2021-2021 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Jack_Mitchell_%28racing_driver%29)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 15 → 6; career starts 30 → 21

### Aiden Moffat

Seasons in the app: 2013-2025 (13) · [Wikipedia](https://en.wikipedia.org/wiki/Aiden_Moffat) · [btcc.net](https://btcc.net/driver/aiden-moffat/): 390 races, 6 wins, 19 podiums, 2 poles, 2 fastest laps

Confirmed: 201 · one source: 4 · no source: 0 · findings: 16

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2014 | DNFs | Wrong | 3 | 4 | confirmed | drivers.json typed by hand | TSL books: 4 (TSL books 2014 (Post Race Docs/Full timings/2014/)) [R4 Race 1 DNF, R5 Race 2 DNF, R8 Race 2 DNF, R8 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Aiden_Moffat): 4<br>App race rows (season file recount): 4 (src/assets/data/season_2014.json) |  |
| 2017 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2017 (Post Race Docs/Full timings/2017/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Aiden_Moffat): 0 [one a round from the race grids (2 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2017/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2017.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2018 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2018 (Post Race Docs/Full timings/2018/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Aiden_Moffat): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2018/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2018.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2020 | Poles | Wrong | 2 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2020 (Post Race Docs/Full timings/2020/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Aiden_Moffat): 0 [one a round from the race grids (2 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2020/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2020.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2021 | Poles | Wrong | 2 | 1 | confirmed | drivers.json typed by hand | TSL books: 1 (TSL books 2021 (Post Race Docs/Full timings/2021/)) [R7]<br>[Wikipedia](https://en.wikipedia.org/wiki/Aiden_Moffat): 1 [one a round from the race grids (2 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2021/standings): 1<br>App race rows (season file recount): 1 (src/assets/data/season_2021.json) | driver_careers.json already has 1, only drivers.json needs the fix |
| 2025 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2025 (Post Race Docs/Full timings/2025/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Aiden_Moffat): 0 [one a round from the race grids (2 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2025/standings): 2<br>App race rows (season file recount): 0 (src/assets/data/season_2025.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| career | Poles | Wrong | 8 | 2 | confirmed | - | [btcc.net profile](https://btcc.net/driver/aiden-moffat/): 2<br>TSL books 2004-2026 + earlier seasons: 2<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Aiden_Moffat): 2 [1 to the end of 2025, 1 in 2026 from the book] | btcc.net and the TSL book recount agree; the profile total is off |

*Stats tab:* 2018 dnfs 3 → 4; 2019 dnfs 1 → 2; 2020 dnfs 1 → 2; 2025 dnfs 0 → 1

*Records screen:* career dnfs 54 → 45; career podiums 17 → 19; career points 1473 → 1600; career poles 1 → 2; career starts 394 → 390

### Adam Morgan

Seasons in the app: 2012-2025 (14) · [Wikipedia](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29) · [btcc.net](https://btcc.net/driver/adam-morgan/): 440 races, 14 wins, 52 podiums, 3 poles, 17 fastest laps

Confirmed: 217 · one source: 3 · no source: 0 · findings: 17

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2012 | DNFs | Wrong | 12 | 14 | confirmed | drivers.json typed by hand | TSL books: 14 (TSL books 2012 (Post Race Docs/Full timings/2012/)) [R1 Race 1 DNF, R1 Race 3 DNF, R2 Race 3 DNF, R3 Race 1 DNF, R3 Race 2 NC, R3 Race 3 DNF, R4 Race 1 DNF, R4 Race 2 DNF, R4 Race 3 DNF, R6 Race 1 DNF, R6 Race 2 D]<br>[Wikipedia](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 14<br>App race rows (season file recount): 14 (src/assets/data/season_2012.json) |  |
| 2015 | Poles | Wrong | 2 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2015 (Post Race Docs/Full timings/2015/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 0 [one a round from the race grids (3 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2015/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2015.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2016 | Poles | Wrong | 2 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2016 (Post Race Docs/Full timings/2016/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2016/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2016.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2018 | Poles | Wrong | 2 | 1 | confirmed | drivers.json typed by hand | TSL books: 1 (TSL books 2018 (Post Race Docs/Full timings/2018/)) [R7]<br>[Wikipedia](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 1 [one a round from the race grids (3 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2018/standings): 1<br>App race rows (season file recount): 1 (src/assets/data/season_2018.json) | driver_careers.json already has 1, only drivers.json needs the fix |
| 2021 | Poles | Wrong | 2 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2021 (Post Race Docs/Full timings/2021/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 0 [one a round from the race grids (2 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2021/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2021.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2023 | Poles | Wrong | 2 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2023 (Post Race Docs/Full timings/2023/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 0 [one a round from the race grids (2 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2023/standings): 2<br>App race rows (season file recount): 0 (src/assets/data/season_2023.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2024 | DNFs | Wrong | 3 | 2 | confirmed | race rows | TSL books: 2 (TSL books 2024 (Post Race Docs/Full timings/2024/)) [R7 Race 3 DNF, R10 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 2<br>App race rows (season file recount): 3 (src/assets/data/season_2024.json) |  |
| 2024 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2024 (Post Race Docs/Full timings/2024/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2024/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2024.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| career | Fastest laps | Disputed | 16 | 16 | needs verification | - | [btcc.net profile](https://btcc.net/driver/adam-morgan/): 17<br>TSL books 2004-2026 + earlier seasons: 16<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 16 [14 to the end of 2025, 2 in 2026 from the book] | App and the TSL book recount agree on 16; btcc.net shows 17. Keep the app value. |
| career | Poles | Wrong | 13 | 3 | confirmed | - | [btcc.net profile](https://btcc.net/driver/adam-morgan/): 3<br>TSL books 2004-2026 + earlier seasons: 3<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 3 [1 to the end of 2025, 2 in 2026 from the book] | btcc.net and the TSL book recount agree; the profile total is off |
| career | Starts | Disputed | - | 441 | needs verification | - | [btcc.net profile](https://btcc.net/driver/adam-morgan/): 440<br>TSL books 2004-2026 + earlier seasons: 441<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Adam_Morgan_%28racing_driver%29): 440 [410 to the end of 2025, 30 in 2026 from the book] | btcc.net 440 starts vs 441 counted from the books |

*Stats tab:* 2023 dnfs 2 → 3

*Records screen:* career dnfs 71 → 65; career laps 18 → 16; career podiums 53 → 52; career points 2973 → 3039; career starts 445 → 441

### Alan Morrison

Seasons in the app: 2000-2009 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Alan_Morrison_%28racing_driver%29)

Confirmed: 36 · one source: 6 · no source: 7 · findings: 1

*Records screen:* career points 16 → 2

### Yvan Muller

Seasons in the app: 1998-2005 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Yvan_Muller)

Confirmed: 74 · one source: 14 · no source: 0 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2001 | Fastest laps | Disputed | 11 | 10 | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/Yvan_Muller): 11<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2001/standings): 10 | Sources split |
| career | Records row | App files disagree | Yvan Muller, Yvan Muller | Yvan Muller | confirmed | - | records.json: 2 (data/records.json) | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |

### Eoin Murray

Seasons in the app: 2006-2007 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Eoin_Murray)

Confirmed: 34 · one source: 2 · no source: 0 · findings: 5

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2007 | DNFs | Wrong | 12 | 11 | estimate | race rows | TSL books: 11 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R2 Race 2 NC, R2 Race 3 NC, R3 Race 2 DNF, R4 Race 1 DNF, R4 Race 2 DNF, R6 Race 2 DNF, R6 Race 3 DNF, R7 Race 1 DNF, R8 Race 3 DNF, R10 Race 2 DNF, R10 Race 3 ]<br>[Wikipedia](https://en.wikipedia.org/wiki/Eoin_Murray): 12<br>App race rows (season file recount): 12 (src/assets/data/season_2007.json) | Brands Hatch GP Race 1 (round 8): the TSL classification prints car 14 as DNS with 0 laps after the restart. See John George 2007 DNFs for the nine rows involved. |

*Stats tab:* 2007 dnfs 12 → 11; 2007 starts 18 → 17

*Records screen:* career dnfs 20 → 15; career starts 33 → 28

### James Nash

Seasons in the app: 2009-2018 (4) · [Wikipedia](https://en.wikipedia.org/wiki/James_Nash_%28racing_driver%29)

Confirmed: 65 · one source: 2 · no source: 0 · findings: 4

*Records screen:* career dnfs 36 → 12; career laps 1 → 2; career points 298 → 273; career starts 107 → 81

### Matt Neal

Seasons in the app: 1991-2020 (30) · [Wikipedia](https://en.wikipedia.org/wiki/Matt_Neal)

Confirmed: 319 · one source: 31 · no source: 0 · findings: 20

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2000 | Podiums | Disputed | 5 | 4 | needs verification | - | [Wikipedia](https://en.wikipedia.org/wiki/Matt_Neal): 5<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2000/standings): 4 | Wikipedia's race cells show five top-three finishes, a Brands Hatch win among them. DriverDB's 4 looks like a miss. Keep 5 unless the 2000 results say otherwise. |
| 2005 | Fastest laps | Wrong | 10 | 9 | confirmed | race rows | TSL books: 9 (TSL books 2005 (Post Race Docs/Full timings/2005/)) [R4 Race 1, R4 Race 2, R6 Race 2, R7 Race 1, R7 Race 2, R8 Race 1, R8 Race 2, R8 Race 3, R10 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Matt_Neal): 9<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2005/standings): 9<br>App race rows (season file recount): 10 (src/assets/data/season_2005.json) |  |
| 2007 | Fastest laps | Wrong | 5 | 4 | confirmed | race rows | TSL books: 4 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R6 Race 1, R6 Race 3, R7 Race 2, R10 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Matt_Neal): 4<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2007/standings): 4<br>App race rows (season file recount): 5 (src/assets/data/season_2007.json) |  |
| 2013 | Fastest laps | Disputed | 1 | 0 | needs verification | race rows | TSL books: 0 (TSL books 2013 (Post Race Docs/Full timings/2013/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Matt_Neal): 1<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2013/standings): 1<br>App race rows (season file recount): 1 (src/assets/data/season_2013.json) | Donington Park Race 2 (round 2): the book's FASTEST LAP line names Jeff Smith while Wikipedia marks both Smith and Neal in italics. The app flags Neal. The book line is followed here. |
| 2014 | DNFs | Wrong | 3 | 4 | confirmed | race rows | TSL books: 4 (TSL books 2014 (Post Race Docs/Full timings/2014/)) [R4 Race 3 DNF, R5 Race 2 DQ, R5 Race 3 DNF, R10 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Matt_Neal): 4<br>App race rows (season file recount): 3 (src/assets/data/season_2014.json) |  |
| 2015 | Fastest laps | Wrong | 1 | 2 | confirmed | race rows | TSL books: 2 (TSL books 2015 (Post Race Docs/Full timings/2015/)) [R3 Race 2, R5 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Matt_Neal): 2<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2015/standings): 2<br>App race rows (season file recount): 1 (src/assets/data/season_2015.json) |  |
| 2016 | Fastest laps | Wrong | 0 | 1 | confirmed | race rows | TSL books: 1 (TSL books 2016 (Post Race Docs/Full timings/2016/)) [R10 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Matt_Neal): 1<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2016/standings): 1<br>App race rows (season file recount): 0 (src/assets/data/season_2016.json) |  |

*Stats tab:* 2005 fastest laps 10 → 9; 2007 dnfs 4 → 3; 2007 fastest laps 5 → 4; 2007 starts 28 → 27; 2013 fastest laps 1 → 0; 2014 dnfs 3 → 4; 2014 starts 27 → 28; 2015 fastest laps 1 → 2; 2016 fastest laps 0 → 1

*Records screen:* career dnfs 64 → 58; career laps 39 → 40; career points 4219 → 4243; career starts 505 → 500

### Andy Neate

Seasons in the app: 2001-2021 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Andy_Neate)

Confirmed: 110 · one source: 2 · no source: 7 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2013 | DNFs | Wrong | 1 | 2 | confirmed | career DNF rule | TSL books: 2 (TSL books 2013 (Post Race Docs/Full timings/2013/)) [R8 Race 1 DNF, R9 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Andy_Neate): 2<br>App race rows (season file recount): 2 (src/assets/data/season_2013.json) |  |
| 2016 | Season | Missing | - | pos 34, points 0, team Halfords Yuasa Racing, wins 0, podiums 0, poles 0, fastestLaps 0, dnfs 0 | confirmed | - | TSL books: 3 starts (TSL books 2016)<br>[Wikipedia](https://en.wikipedia.org/wiki/Andy_Neate): 34th 0 pts (Halfords Yuasa Racing)<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2016/standings): PNone 0 pts, 3 events |  |
| 2020 | DNFs | Wrong | 5 | 8 | confirmed | career DNF rule | TSL books: 8 (TSL books 2020 (Post Race Docs/Full timings/2020/)) [R4 Race 1 DNF, R4 Race 2 DNF, R5 Race 1 DQ, R5 Race 2 DQ, R5 Race 3 DQ, R6 Race 3 DNF, R8 Race 3 DNF, R9 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Andy_Neate): 8<br>App race rows (season file recount): 8 (src/assets/data/season_2020.json) |  |

*Records screen:* career dnfs 84 → 36; career points 128 → 104; career starts 188 → 146

### Dave Newsham

Seasons in the app: 2011-2017 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Dave_Newsham)

Confirmed: 109 · one source: 3 · no source: 0 · findings: 4

*Stats tab:* 2013 dnfs 5 → 6; 2013 starts 29 → 30

*Records screen:* career dnfs 63 → 37; career starts 207 → 181

### David Nye

Seasons in the app: 2013-2013 (1) · [Wikipedia](https://en.wikipedia.org/wiki/David_Nye_%28racing_driver%29)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 16 → 6; career starts 24 → 23

### Tom Oliphant

Seasons in the app: 2018-2022 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Oliphant_%28racing_driver%29)

Confirmed: 78 · one source: 2 · no source: 0 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2018 | Fastest laps | Wrong | 0 | 1 | confirmed | race rows | TSL books: 1 (TSL books 2018 (Post Race Docs/Full timings/2018/)) [R10 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Tom_Oliphant_%28racing_driver%29): 1<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2018/standings): 1<br>App race rows (season file recount): 0 (src/assets/data/season_2018.json) |  |

*Stats tab:* 2018 fastest laps 0 → 1

*Records screen:* career dnfs 41 → 13; career laps 3 → 4; career points 597 → 598; career starts 147 → 119

### Stuart Oliver

Seasons in the app: 2008-2008 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Stuart_Oliver_%28racing_driver%29)

Confirmed: 17 · one source: 0 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | Missing | - | Stuart Oliver | confirmed | - | driver_careers.json: 1 (data/driver_careers.json) | No Records screen row for this driver |

### Paul O'Neill

Seasons in the app: 2001-2013 (10) · [Wikipedia](https://en.wikipedia.org/wiki/Paul_O%27Neill_%28racing_driver%29)

Confirmed: 122 · one source: 7 · no source: 7 · findings: 5

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2013 | DNFs | Wrong | 0 | 2 | confirmed | career DNF rule | TSL books: 2 (TSL books 2013 (Post Race Docs/Full timings/2013/)) [R7 Race 1 DNF, R7 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Paul_O%27Neill_%28racing_driver%29): 2<br>App race rows (season file recount): 2 (src/assets/data/season_2013.json) |  |
| career | Records row | App files disagree | Paul O'Neill, Paul O’Neill | Paul O'Neill | confirmed | - | records.json: 2 (data/records.json) | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |

*Records screen:* career dnfs 25 → 23; career seasons 6 → 7; career starts 102 → 104

### Tom Onslow-Cole

Seasons in the app: 2007-2020 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Tom_Onslow-Cole)

Confirmed: 126 · one source: 2 · no source: 0 · findings: 3

*Records screen:* career dnfs 49 → 26; career points 996 → 977; career starts 219 → 196

### Sam Osborne

Seasons in the app: 2019-2025 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Sam_Osborne_%28racing_driver%29) · [btcc.net](https://btcc.net/driver/sam-osborne/): 230 races, 1 wins, 2 podiums, 0 poles, 0 fastest laps

Confirmed: 126 · one source: 3 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Starts | Disputed | - | 231 | needs verification | - | [btcc.net profile](https://btcc.net/driver/sam-osborne/): 230<br>TSL books 2004-2026 + earlier seasons: 231<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Sam_Osborne_%28racing_driver%29): 231 [205 to the end of 2025, 26 in 2026 from the book] | btcc.net 230 starts vs 231 counted from the books |

*Records screen:* career points 374 → 390; career starts 230 → 231

### Tom Ovenden

[Wikipedia](https://en.wikipedia.org/wiki/Tom_Ovenden)

Confirmed: 2 · one source: 0 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| bio | btcc.net profile | No source | - | - | - | - | [btcc.net profile](https://btcc.net/driver/tom-ovenden/): 404 | 2027 signing: btcc.net has no profile yet |

### Dexter Patterson

Seasons in the app: 2022-2025 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Dexter_Patterson) · [btcc.net](https://btcc.net/driver/dexter-patterson/): 120 races, 0 wins, 1 podiums, 0 poles, 0 fastest laps

Confirmed: 65 · one source: 2 · no source: 0 · findings: 4

*Stats tab:* 2025 dnfs 3 → 4

*Records screen:* career podiums 0 → 1; career points 231 → 281; career starts 118 → 120

### Ronan Pearson

Seasons in the app: 2023-2025 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Ronan_Pearson)

Confirmed: 52 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 35 → 8; career starts 90 → 63

### Bradley Philpot

Seasons in the app: 2020-2020 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Bradley_Philpot)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 24 → 0; career starts 27 → 3

### James Pickford

Seasons in the app: 2005-2005 (1) · [Wikipedia](https://en.wikipedia.org/wiki/James_Pickford)

Confirmed: 21 · one source: 2 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2005 | Fastest laps | Wrong | 0 | 1 | confirmed | race rows | TSL books: 1 (TSL books 2005 (Post Race Docs/Full timings/2005/)) [R3 Race 1]<br>[Wikipedia](https://en.wikipedia.org/wiki/James_Pickford): 1<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2005/standings): 1<br>App race rows (season file recount): 0 (src/assets/data/season_2005.json) |  |

*Stats tab:* 2005 fastest laps 0 → 1

*Records screen:* career laps 0 → 1

### Ollie Pidgley

Seasons in the app: 2018-2018 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Ollie_Pidgley)

Confirmed: 21 · one source: 3 · no source: 0 · findings: 2

*Records screen:* career dnfs 23 → 4; career starts 30 → 11

### David Pinkney

Seasons in the app: 1989-2011 (8) · [Wikipedia](https://en.wikipedia.org/wiki/David_Pinkney)

Confirmed: 86 · one source: 12 · no source: 0 · findings: 6

*Stats tab:* 2007 dnfs 11 → 10; 2007 starts 24 → 23

*Records screen:* career dnfs 43 → 37; career points 92 → 83; career seasons 5 → 4; career starts 112 → 109

### Jason Plato

Seasons in the app: 1997-2022 (23) · [Wikipedia](https://en.wikipedia.org/wiki/Jason_Plato)

Confirmed: 300 · one source: 12 · no source: 0 · findings: 9

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2007 | Fastest laps | Wrong | 2 | 3 | confirmed | race rows | TSL books: 3 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R1 Race 1, R2 Race 3, R6 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Jason_Plato): 3<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2007/standings): 3<br>App race rows (season file recount): 2 (src/assets/data/season_2007.json) |  |
| 2013 | Fastest laps | Wrong | 7 | 6 | confirmed | race rows | TSL books: 6 (TSL books 2013 (Post Race Docs/Full timings/2013/)) [R1 Race 2, R4 Race 1, R4 Race 2, R9 Race 1, R10 Race 1, R10 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Jason_Plato): 6<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2013/standings): 6<br>App race rows (season file recount): 7 (src/assets/data/season_2013.json) |  |
| 2018 | DNFs | Wrong | 4 | 6 | confirmed | career DNF rule | TSL books: 6 (TSL books 2018 (Post Race Docs/Full timings/2018/)) [R3 Race 1 DNF, R3 Race 2 DNF, R4 Race 3 DNF, R6 Race 2 DNF, R8 Race 2 DNF, R9 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Jason_Plato): 6<br>App race rows (season file recount): 6 (src/assets/data/season_2018.json) |  |

*Stats tab:* 2007 fastest laps 2 → 3; 2013 fastest laps 7 → 6

*Records screen:* career dnfs 60 → 54; career laps 70 → 67; career points 4358 → 4356; career starts 539 → 533

### Jim Pocklington

Seasons in the app: 2007-2007 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Jim_Pocklington)

Confirmed: 16 · one source: 1 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | Missing | - | Jim Pocklington | confirmed | - | driver_careers.json: 1 (data/driver_careers.json) | No Records screen row for this driver |

### Will Powell

Seasons in the app: 2022-2023 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Will_Powell_%28racing_driver%29)

Confirmed: 37 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 35 → 11; career starts 60 → 36

### Andy Priaulx

Seasons in the app: 2001-2015 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Andy_Priaulx)

Confirmed: 29 · one source: 6 · no source: 0 · findings: 7

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2001 | Position | Counting rules | 11 | 12 | estimate | - | [Wikipedia](https://en.wikipedia.org/wiki/Andy_Priaulx): 11<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2001/standings): 12 | Priaulx and Mark Blair finished level on 15 points. Wikipedia (the driver page and the 2001 season article) puts Priaulx 11th and DriverDB puts Priaulx 12th. Only the tie-break differs and no official 2001 standings PDF is on hand. Keep 11. |
| 2015 | Fastest laps | Wrong | 1 | 2 | confirmed | race rows | TSL books: 2 (TSL books 2015 (Post Race Docs/Full timings/2015/)) [R4 Race 3, R6 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Andy_Priaulx): 2<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2015/standings): 2<br>App race rows (season file recount): 1 (src/assets/data/season_2015.json) |  |

*Stats tab:* 2015 dnfs 6 → 3; 2015 fastest laps 1 → 2; 2015 starts 30 → 27

*Records screen:* career laps 1 → 2; career points 249 → 247

### Josh Price

Seasons in the app: 2017-2018 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Josh_Price)

Confirmed: 37 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 29 → 14; career starts 60 → 45

### Mark Proctor

Seasons in the app: 2005-2006 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Mark_Proctor_%28racing_driver%29)

Confirmed: 35 · one source: 2 · no source: 0 · findings: 4

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2005 | DNFs | Wrong | 10 | 9 | confirmed | race rows | TSL books: 9 (TSL books 2005 (Post Race Docs/Full timings/2005/)) [R1 Race 2 DNF, R3 Race 1 DNF, R4 Race 3 DNF, R5 Race 1 DNF, R6 Race 2 DNF, R7 Race 2 DNF, R9 Race 1 DNF, R10 Race 1 NC, R10 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Mark_Proctor_%28racing_driver%29): 9<br>App race rows (season file recount): 10 (src/assets/data/season_2005.json) |  |

*Stats tab:* 2005 dnfs 11 → 9; 2005 starts 26 → 24

*Records screen:* career dnfs 15 → 14

### Senna Proctor

Seasons in the app: 2017-2025 (6) · [Wikipedia](https://en.wikipedia.org/wiki/Senna_Proctor) · [btcc.net](https://btcc.net/driver/senna-proctor/): 167 races, 2 wins, 13 podiums, 2 poles, 2 fastest laps

Confirmed: 102 · one source: 3 · no source: 0 · findings: 17

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2017 | Season | App files disagree | - | 2017 season (Power Maxed Racing) | confirmed | - | driver_careers.json: 2017 (data/driver_careers.json) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| 2018 | Season | App files disagree | - | 2018 season (Power Maxed TAG Racing) | confirmed | - | driver_careers.json: 2018 (data/driver_careers.json) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| 2019 | Season | App files disagree | - | 2019 season (Adrian Flux Subaru Racing) | confirmed | - | driver_careers.json: 2019 (data/driver_careers.json) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| 2020 | DNFs | Wrong | 0 | 2 | confirmed | career DNF rule | TSL books: 2 (TSL books 2020 (Post Race Docs/Full timings/2020/)) [R1 Race 1 DNF, R1 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Senna_Proctor): 2<br>App race rows (season file recount): 2 (src/assets/data/season_2020.json) |  |
| 2020 | Season | App files disagree | - | 2020 season (Excelr8 Motorsport) | confirmed | - | driver_careers.json: 2020 (data/driver_careers.json) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| 2021 | Season | App files disagree | - | 2021 season (BTC Racing) | confirmed | - | driver_careers.json: 2021 (data/driver_careers.json) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| 2025 | Season | App files disagree | - | 2025 season (Team VERTU) | confirmed | - | driver_careers.json: 2025 (data/driver_careers.json) | Season is in the career file but missing from the current driver's profile (drivers.json history), so the profile does not show it |
| bio | Birthplace | Missing | - | Driffield | confirmed | - | [btcc.net profile](https://btcc.net/driver/senna-proctor/): Driffield<br>[Wikipedia](https://en.wikipedia.org/wiki/Senna_Proctor): Driffield, Yorkshire |  |
| bio | Date of birth | Missing | - | 1998-08-12 | confirmed | - | [btcc.net profile](https://btcc.net/driver/senna-proctor/): 1998-08-12<br>[Wikipedia](https://en.wikipedia.org/wiki/Senna_Proctor): 1998-08-12<br>[DriverDB](https://www.driverdb.com/): 1998-08-12 |  |
| bio | Lives in | Missing | - | Driffield | confirmed | - | [btcc.net profile](https://btcc.net/driver/senna-proctor/): Driffield |  |
| career | Fastest laps | Wrong | 0 | 3 | estimate | - | [btcc.net profile](https://btcc.net/driver/senna-proctor/): 2<br>TSL books 2004-2026 + earlier seasons: 3<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Senna_Proctor): 3 [3 to the end of 2025] | The book recount and Wikipedia's season rows agree on 3 against btcc.net's 2; the app total matches neither |
| career | Podiums | Wrong | 0 | 13 | confirmed | - | [btcc.net profile](https://btcc.net/driver/senna-proctor/): 13<br>TSL books 2004-2026 + earlier seasons: 13<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Senna_Proctor): 13 [13 to the end of 2025] | btcc.net and the TSL book recount agree; the profile total is off |
| career | Poles | Wrong | 0 | 2 | confirmed | - | [btcc.net profile](https://btcc.net/driver/senna-proctor/): 2<br>TSL books 2004-2026 + earlier seasons: 2<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Senna_Proctor): 2 [2 to the end of 2025] | btcc.net and the TSL book recount agree; the profile total is off |
| career | Wins | Wrong | 0 | 2 | confirmed | - | [btcc.net all-time wins](https://btcc.net/history/statistics/drivers/): 2<br>TSL books + pre-2004 seasons: 2<br>[btcc.net profile](https://btcc.net/driver/senna-proctor/): 2<br>TSL books 2004-2026 + earlier seasons: 2<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Senna_Proctor): 2 [2 to the end of 2025] | Career wins differ from btcc.net's all-time table |

*Records screen:* career dnfs 29 → 17; career points 826 → 827; career starts 181 → 167

### Gavin Pyper

Seasons in the app: 2000-2004 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Gavin_Pyper)

Confirmed: 25 · one source: 3 · no source: 21 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | Missing | - | Gavin Pyper | confirmed | - | driver_careers.json: 5 (data/driver_careers.json) | No Records screen row for this driver |

### Charles Rainford

Seasons in the app: 2025-2025 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Charles_Rainford) · [btcc.net](https://btcc.net/driver/charles-rainford/): 60 races, 3 wins, 7 podiums, 2 poles, 0 fastest laps

Confirmed: 31 · one source: 3 · no source: 1 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Fastest laps | Disputed | 4 | 4 | confirmed | - | [btcc.net profile](https://btcc.net/driver/charles-rainford/): 0<br>TSL books 2004-2026 + earlier seasons: 4<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Charles_Rainford): 4 [3 to the end of 2025, 1 in 2026 from the book] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| career | Poles | Counting rules | 1 | 1 | confirmed | - | [btcc.net profile](https://btcc.net/driver/charles-rainford/): 2<br>TSL books 2004-2026 + earlier seasons: 1<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Charles_Rainford): 1 [1 to the end of 2025] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |

*Records screen:* career dnfs 4 → 5; career laps 5 → 4; career points 368 → 430; career starts 58 → 60

### Anthony Reid

Seasons in the app: 1997-2009 (9) · [Wikipedia](https://en.wikipedia.org/wiki/Anthony_Reid)

Confirmed: 74 · one source: 17 · no source: 0 · findings: 7

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2004 | Fastest laps | Wrong | 7 | 8 | confirmed | race rows | TSL books: 8 (TSL books 2004 (Post Race Docs/Full timings/2004/)) [R2 Race 1, R3 Race 3, R5 Race 2, R5 Race 3, R6 Race 1, R6 Race 2, R6 Race 3, R7 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Anthony_Reid): 8<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2004/standings): 8<br>App race rows (season file recount): 7 (src/assets/data/season_2004.json) |  |
| career | Records row | App files disagree | Anthony Reid, Anthony Reid | Anthony Reid | confirmed | - | records.json: 2 (data/records.json) | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |

*Stats tab:* 2004 fastest laps 7 → 8

*Records screen:* career dnfs 7 → 6; career laps 7 → 8; career points 248 → 218; career starts 42 → 39

### Paul Rivett

Seasons in the app: 2020-2021 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Paul_Rivett)

Confirmed: 37 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 46 → 1; career starts 57 → 12

### Daniel Rowbottom

Seasons in the app: 2019-2025 (6) · [Wikipedia](https://en.wikipedia.org/wiki/Daniel_Rowbottom) · [btcc.net](https://btcc.net/driver/daniel-rowbottom/): 210 races, 5 wins, 24 podiums, 4 poles, 4 fastest laps

Confirmed: 100 · one source: 4 · no source: 0 · findings: 12

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2021 | Fastest laps | Wrong | 1 | 2 | confirmed | race rows | TSL books: 2 (TSL books 2021 (Post Race Docs/Full timings/2021/)) [R4 Race 1, R10 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Daniel_Rowbottom): 2<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2021/standings): 2<br>App race rows (season file recount): 1 (src/assets/data/season_2021.json) |  |
| 2021 | Poles | Wrong | 3 | 2 | confirmed | drivers.json typed by hand | TSL books: 2 (TSL books 2021 (Post Race Docs/Full timings/2021/)) [R3, R6]<br>[Wikipedia](https://en.wikipedia.org/wiki/Daniel_Rowbottom): 2 [one a round from the race grids (3 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2021/standings): 2<br>App race rows (season file recount): 2 (src/assets/data/season_2021.json) | driver_careers.json already has 2, only drivers.json needs the fix |
| 2025 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2025 (Post Race Docs/Full timings/2025/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Daniel_Rowbottom): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2025/standings): 1<br>App race rows (season file recount): 0 (src/assets/data/season_2025.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| career | Fastest laps | Wrong | 6 | 7 | confirmed | - | [btcc.net profile](https://btcc.net/driver/daniel-rowbottom/): 4<br>TSL books 2004-2026 + earlier seasons: 7<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Daniel_Rowbottom): 7 [5 to the end of 2025, 2 in 2026 from the book] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since; the app total matches neither |
| career | Poles | Wrong | 5 | 3 | confirmed | - | [btcc.net profile](https://btcc.net/driver/daniel-rowbottom/): 4<br>TSL books 2004-2026 + earlier seasons: 3<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Daniel_Rowbottom): 3 [3 to the end of 2025] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026); the app total matches neither |

*Stats tab:* 2021 fastest laps 1 → 2; 2025 dnfs 1 → 2

*Records screen:* career dnfs 23 → 24; career laps 6 → 7; career podiums 26 → 24; career points 1262 → 1335; career starts 208 → 210

### Warren Scott

Seasons in the app: 2013-2016 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Warren_Scott)

Confirmed: 64 · one source: 3 · no source: 0 · findings: 4

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2014 | DNFs | Wrong | 6 | 13 | confirmed | career DNF rule | TSL books: 13 (TSL books 2014 (Post Race Docs/Full timings/2014/)) [R2 Race 1 DNF, R2 Race 3 DNF, R3 Race 1 DNF, R3 Race 2 DNF, R3 Race 3 DNF, R5 Race 2 DNF, R6 Race 2 DNF, R6 Race 3 DNF, R7 Race 2 DNF, R8 Race 1 DNF, R8 Race 3 ]<br>[Wikipedia](https://en.wikipedia.org/wiki/Warren_Scott): 13<br>App race rows (season file recount): 13 (src/assets/data/season_2014.json) |  |

*Records screen:* career dnfs 63 → 45; career points 53 → 50; career starts 117 → 100

### Lewis Selby

[Wikipedia](https://en.wikipedia.org/wiki/Lewis_Selby)

Confirmed: 21 · one source: 2 · no source: 0 · findings: 3

*Records screen:* career dnfs 4 → 5; career points 34 → 46; career starts 28 → 30

### Gordon Shedden

Seasons in the app: 2001-2025 (16) · [Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden) · [btcc.net](https://btcc.net/driver/gordon-shedden/): 467 races, 54 wins, 146 podiums, 12 poles, 57 fastest laps

Confirmed: 218 · one source: 4 · no source: 8 · findings: 30

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2006 | Fastest laps | Wrong | 8 | 9 | confirmed | race rows | TSL books: 9 (TSL books 2006 (Post Race Docs/Full timings/2006/)) [R1 Race 3, R4 Race 1, R5 Race 2, R5 Race 3, R6 Race 1, R7 Race 3, R8 Race 1, R8 Race 3, R10 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 9<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2006/standings): 9<br>App race rows (season file recount): 8 (src/assets/data/season_2006.json) |  |
| 2006 | Poles | Wrong | 3 | 2 | confirmed | drivers.json typed by hand | TSL books: 2 (TSL books 2006 (Post Race Docs/Full timings/2006/)) [R4, R6]<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 2 [one a round from the race grids (5 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2006/standings): 2<br>App race rows (season file recount): 2 (src/assets/data/season_2006.json) | driver_careers.json already has 2, only drivers.json needs the fix |
| 2007 | Fastest laps | Wrong | 5 | 6 | confirmed | race rows | TSL books: 6 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R3 Race 3, R5 Race 3, R7 Race 3, R9 Race 1, R9 Race 2, R9 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 6<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2007/standings): 6<br>App race rows (season file recount): 5 (src/assets/data/season_2007.json) |  |
| 2008 | Fastest laps | Wrong | 0 | 1 | confirmed | race rows | TSL books: 1 (TSL books 2008 (Post Race Docs/Full timings/2008/)) [R5 Race 1]<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 1<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2008/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2008.json) |  |
| 2008 | Poles | Wrong | 2 | 1 | confirmed | drivers.json typed by hand | TSL books: 1 (TSL books 2008 (Post Race Docs/Full timings/2008/)) [R2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 1 [one a round from the race grids (4 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2008/standings): 4<br>App race rows (season file recount): 1 (src/assets/data/season_2008.json) | driver_careers.json already has 1, only drivers.json needs the fix |
| 2010 | Poles | Wrong | 2 | 1 | confirmed | drivers.json typed by hand | TSL books: 1 (TSL books 2010 (Post Race Docs/Full timings/2010/)) [R1]<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 1 [one a round from the race grids (4 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2010/standings): 1<br>App race rows (season file recount): 1 (src/assets/data/season_2010.json) | driver_careers.json already has 1, only drivers.json needs the fix |
| 2011 | Poles | Wrong | 3 | 2 | confirmed | drivers.json typed by hand | TSL books: 2 (TSL books 2011 (Post Race Docs/Full timings/2011/)) [R3, R4]<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 2 [one a round from the race grids (4 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2011/standings): 2<br>App race rows (season file recount): 2 (src/assets/data/season_2011.json) | driver_careers.json already has 2, only drivers.json needs the fix |
| 2012 | Poles | Wrong | 3 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2012 (Post Race Docs/Full timings/2012/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 0 [one a round from the race grids (0 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2012/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2012.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2015 | Fastest laps | Wrong | 5 | 6 | confirmed | race rows | TSL books: 6 (TSL books 2015 (Post Race Docs/Full timings/2015/)) [R1 Race 3, R2 Race 1, R5 Race 2, R6 Race 3, R8 Race 1, R8 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 6<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2015/standings): 7<br>App race rows (season file recount): 5 (src/assets/data/season_2015.json) |  |
| 2015 | Poles | Wrong | 2 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2015 (Post Race Docs/Full timings/2015/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 0 [one a round from the race grids (2 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2015/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2015.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2016 | Poles | Wrong | 3 | 2 | confirmed | drivers.json typed by hand | TSL books: 2 (TSL books 2016 (Post Race Docs/Full timings/2016/)) [R6, R8]<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 2 [one a round from the race grids (4 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2016/standings): 2<br>App race rows (season file recount): 2 (src/assets/data/season_2016.json) | driver_careers.json already has 2, only drivers.json needs the fix |
| 2021 | Fastest laps | Wrong | 4 | 3 | confirmed | race rows | TSL books: 3 (TSL books 2021 (Post Race Docs/Full timings/2021/)) [R2 Race 3, R3 Race 1, R10 Race 1]<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 3<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2021/standings): 3<br>App race rows (season file recount): 4 (src/assets/data/season_2021.json) |  |
| 2022 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2022 (Post Race Docs/Full timings/2022/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2022/standings): 1<br>App race rows (season file recount): 0 (src/assets/data/season_2022.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2025 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2025 (Post Race Docs/Full timings/2025/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Gordon_Shedden): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2025/standings): 1<br>App race rows (season file recount): 0 (src/assets/data/season_2025.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| career | Fastest laps | Wrong | 55 | 58 | confirmed | - | [btcc.net profile](https://btcc.net/driver/gordon-shedden/): 57<br>TSL books 2004-2026 + earlier seasons: 58 | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since; the app total matches neither |
| career | Podiums | Disputed | 147 | 147 | needs verification | - | [btcc.net profile](https://btcc.net/driver/gordon-shedden/): 146<br>TSL books 2004-2026 + earlier seasons: 147 | App and the TSL book recount agree on 147; btcc.net shows 146. Keep the app value. |
| career | Poles | Wrong | 24 | 12 | confirmed | - | [btcc.net profile](https://btcc.net/driver/gordon-shedden/): 12<br>TSL books 2004-2026 + earlier seasons: 12 | btcc.net and the TSL book recount agree; the profile total is off |
| career | Starts | Disputed | - | 465 | needs verification | - | [btcc.net profile](https://btcc.net/driver/gordon-shedden/): 467<br>TSL books 2004-2026 + earlier seasons: 465 | btcc.net 467 starts vs 465 counted from the books |

*Stats tab:* 2006 dnfs 6 → 7; 2006 fastest laps 8 → 9; 2007 fastest laps 5 → 6; 2008 fastest laps 0 → 1; 2015 fastest laps 5 → 6; 2017 dnfs 1 → 2; 2021 fastest laps 4 → 3; 2025 dnfs 1 → 2

*Records screen:* career dnfs 58 → 60; career laps 57 → 58; career points 4020 → 4086; career starts 461 → 465

### Matt Simpson

Seasons in the app: 2016-2019 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Matt_Simpson_%28racing_driver%29)

Confirmed: 65 · one source: 2 · no source: 0 · findings: 4

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2019 | DNFs | Wrong | 7 | 10 | confirmed | career DNF rule | TSL books: 10 (TSL books 2019 (Post Race Docs/Full timings/2019/)) [R1 Race 2 NC, R2 Race 1 DNF, R2 Race 2 DNF, R2 Race 3 DNF, R4 Race 1 NC, R5 Race 3 DNF, R8 Race 3 DNF, R9 Race 3 DNF, R10 Race 1 DNF, R10 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Matt_Simpson_%28racing_driver%29): 10<br>App race rows (season file recount): 10 (src/assets/data/season_2019.json) |  |

*Records screen:* career dnfs 31 → 28; career points 182 → 184; career starts 120 → 117

### Sam Smelt

Seasons in the app: 2018-2021 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Sam_Smelt)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Chris Smiley

Seasons in the app: 2016-2025 (8) · [Wikipedia](https://en.wikipedia.org/wiki/Chris_Smiley) · [btcc.net](https://btcc.net/driver/chris-smiley/): 252 races, 1 wins, 7 podiums, 0 poles, 1 fastest laps

Confirmed: 132 · one source: 3 · no source: 0 · findings: 11

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2019 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2019 (Post Race Docs/Full timings/2019/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Chris_Smiley): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2019/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2019.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2020 | Poles | Wrong | 2 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2020 (Post Race Docs/Full timings/2020/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Chris_Smiley): 0 [one a round from the race grids (2 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2020/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2020.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| 2024 | Poles | Wrong | 1 | 0 | confirmed | drivers.json typed by hand | TSL books: 0 (TSL books 2024 (Post Race Docs/Full timings/2024/))<br>[Wikipedia](https://en.wikipedia.org/wiki/Chris_Smiley): 0 [one a round from the race grids (1 bold cells in all)]<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2024/standings): 0<br>App race rows (season file recount): 0 (src/assets/data/season_2024.json) | driver_careers.json already has 0, only drivers.json needs the fix |
| bio | Birthplace | Wrong | Larne, Northern Ireland | Carrickfergus, Northern Ireland | confirmed | - | [btcc.net profile](https://btcc.net/driver/chris-smiley/): Carrickfergus, Northern Ireland<br>[Wikipedia](https://en.wikipedia.org/wiki/Chris_Smiley): Carrickfergus, Northern Ireland, UK<br>[DriverDB](https://www.driverdb.com/): Carrickfergus, Northern Ireland | The sources agree with each other and not with the app |
| career | Fastest laps | Disputed | 2 | 2 | confirmed | - | [btcc.net profile](https://btcc.net/driver/chris-smiley/): 1<br>TSL books 2004-2026 + earlier seasons: 2<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Chris_Smiley): 2 [2 to the end of 2025] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| career | Poles | Wrong | 4 | 0 | confirmed | - | [btcc.net profile](https://btcc.net/driver/chris-smiley/): 0<br>TSL books 2004-2026 + earlier seasons: 0<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Chris_Smiley): 0 [0 to the end of 2025] | btcc.net and the TSL book recount agree; the profile total is off |

*Stats tab:* 2018 dnfs 4 → 5; 2025 dnfs 4 → 6

*Records screen:* career dnfs 50 → 34; career points 888 → 910; career starts 265 → 252

### Brett Smith

Seasons in the app: 2017-2018 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Brett_Smith_%28racing_driver%29)

Confirmed: 37 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 24 → 9; career starts 60 → 45

### Gavin Smith

Seasons in the app: 2004-2007 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Gavin_Smith_%28racing_driver%29)

Confirmed: 67 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 12 → 13; career starts 68 → 69

### Jeff Smith

Seasons in the app: 2010-2017 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Jeff_Smith_%28British_racing_driver%29)

Confirmed: 106 · one source: 3 · no source: 0 · findings: 7

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2013 | Fastest laps | Wrong | 0 | 1 | confirmed | race rows | TSL books: 1 (TSL books 2013 (Post Race Docs/Full timings/2013/)) [R2 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Jeff_Smith_%28British_racing_driver%29): 1<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2013/standings): 1<br>App race rows (season file recount): 0 (src/assets/data/season_2013.json) |  |

*Stats tab:* 2013 fastest laps 0 → 1

*Records screen:* career dnfs 41 → 20; career laps 0 → 1; career points 426 → 419; career poles 0 → 1; career starts 177 → 156

### Mark Smith

Seasons in the app: 2006-2006 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Mark_Smith_%28British_racing_driver%29)

Confirmed: 15 · one source: 1 · no source: 0 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | Missing | - | Mark Smith | confirmed | - | driver_careers.json: 1 (data/driver_careers.json) | No Records screen row for this driver |

*Stats tab:* 2006 starts 22 → 23

### Rob Smith

Seasons in the app: 2019-2019 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Rob_Smith_%28racing_driver%29)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 4 → 3; career starts 30 → 29

### Chris Stockton

Seasons in the app: 2006-2014 (4) · [Wikipedia](https://en.wikipedia.org/wiki/Chris_Stockton)

Confirmed: 61 · one source: 4 · no source: 0 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2007 | DNFs | Wrong | 8 | 10 | confirmed | career DNF rule | TSL books: 10 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R1 Race 3 NC, R3 Race 1 DNF, R3 Race 3 DNF, R4 Race 3 DNF, R5 Race 1 DNF, R5 Race 3 DNF, R6 Race 1 DNF, R7 Race 1 DNF, R7 Race 2 DNF, R8 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Chris_Stockton): 10<br>App race rows (season file recount): 10 (src/assets/data/season_2007.json) |  |
| 2014 | DNFs | Wrong | 10 | 13 | confirmed | career DNF rule | TSL books: 13 (TSL books 2014 (Post Race Docs/Full timings/2014/)) [R1 Race 2 DNF, R1 Race 3 NC, R2 Race 2 DNF, R3 Race 1 DNF, R3 Race 2 DNF, R4 Race 1 DNF, R4 Race 2 NC, R4 Race 3 DNF, R6 Race 1 NC, R6 Race 3 DNF, R7 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Chris_Stockton): 13<br>App race rows (season file recount): 13 (src/assets/data/season_2014.json) |  |

*Stats tab:* 2006 starts 5 → 6

*Records screen:* career dnfs 43 → 35; career seasons 3 → 4; career starts 73 → 71

### Dennis Strandberg

Seasons in the app: 2017-2017 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Dennis_Strandberg)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 27 → 0; career starts 30 → 3

### Scott Sumpton

Seasons in the app: 2024-2024 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Scott_Sumpton)

Confirmed: 20 · one source: 4 · no source: 1 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2024 | Class | Wrong | M | I | confirmed | - | TSL standings: I (Post Race Docs/Chapionship points/2024.pdf (Cl column))<br>TSL Independents Trophy table: listed (Post Race Docs/Chapionship points/2024.pdf) | Both TSL tables give the other class |

### Ashley Sutton

Seasons in the app: 2016-2025 (10) · [Wikipedia](https://en.wikipedia.org/wiki/Ashley_Sutton) · [btcc.net](https://btcc.net/driver/ashley-sutton/): 327 races, 56 wins, 134 podiums, 15 poles, 47 fastest laps

Confirmed: 160 · one source: 3 · no source: 0 · findings: 13

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2025 | Fastest laps | Wrong | 6 | 7 | confirmed | race rows | TSL books: 7 (TSL books 2025 (Post Race Docs/Full timings/2025/)) [R1 Race 1, R3 Race 3, R4 Race 2, R4 Race 3, R5 Race 2, R9 Race 3, R10 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Ashley_Sutton): 7<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2025/standings): 6<br>App race rows (season file recount): 6 (src/assets/data/season_2025.json) |  |
| 2026 | Fastest laps | Wrong | 12 | 13 | confirmed | race rows | TSL books: 13 (TSL books 2026 (Post Race Docs/Full timings/2026/)) [R1 Race 1, R1 Race 2, R2 Race 1, R2 Race 3, R3 Race 2, R4 Race 2, R5 Race 2, R6 Race 1, R6 Race 2, R8 Race 3, R9 Race 2, R10 Race 2, R10 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Ashley_Sutton): 13<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2026/standings): 11 |  |
| career | Fastest laps | Wrong | 65 | 67 | confirmed | - | [btcc.net profile](https://btcc.net/driver/ashley-sutton/): 47<br>TSL books 2004-2026 + earlier seasons: 67<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Ashley_Sutton): 67 [54 to the end of 2025, 13 in 2026 from the book] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since; the app total matches neither |
| career | Poles | Counting rules | 14 | 14 | confirmed | - | [btcc.net profile](https://btcc.net/driver/ashley-sutton/): 15<br>TSL books 2004-2026 + earlier seasons: 14<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/Ashley_Sutton): 14 [14 to the end of 2025] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (1 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (0 in 2026). Keep the app value. |

*Stats tab:* 2016 dnfs 5 → 6; 2018 dnfs 1 → 2; 2025 fastest laps 6 → 7

*Records screen:* career dnfs 20 → 19; career laps 62 → 67; career podiums 131 → 134; career points 3728 → 3867; career poles 13 → 14; career starts 325 → 327

### Chris Swanwick

Seasons in the app: 2011-2011 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Chris_Swanwick)

Confirmed: 23 · one source: 3 · no source: 0 · findings: 0

### Alan Taylor

Seasons in the app: 2007-2008 (2) · no Wikipedia article

Confirmed: 28 · one source: 7 · no source: 0 · findings: 6

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2008 | DNFs | Wrong | 13 | 12 | estimate | race rows | TSL books: 12 (TSL books 2008 (Post Race Docs/Full timings/2008/)) [R1 Race 3 DNF, R3 Race 2 DNF, R4 Race 2 DNF, R4 Race 3 DNF, R5 Race 1 DNF, R6 Race 1 DNF, R6 Race 2 DNF, R6 Race 3 DNF, R7 Race 1 DNC, R7 Race 2 DNF, R7 Race 3 ]<br>App race rows (season file recount): 14 (src/assets/data/season_2008.json) | Only TSL books covers this |

*Stats tab:* 2008 dnfs 14 → 12; 2008 starts 26 → 24

*Records screen:* career dnfs 2 → 14; career seasons 1 → 2; career starts 6 → 30

### Árón Taylor-Smith

Seasons in the app: 2011-2025 (12) · [Wikipedia](https://en.wikipedia.org/wiki/%C3%81r%C3%B3n_Taylor-Smith) · [btcc.net](https://btcc.net/driver/aron-taylor-smith/): 356 races, 5 wins, 23 podiums, 1 poles, 5 fastest laps

Confirmed: 189 · one source: 3 · no source: 0 · findings: 15

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2011 | Class | Wrong | M | I | confirmed | - | [TSL standings](https://www.tsl-timing.com/file/?f=TOCA/2011/114103ptstrg.pdf (drivers table)): I<br>[TSL Independents Trophy table](https://www.tsl-timing.com/file/?f=TOCA/2011/114103ptstrg.pdf): listed | Both TSL tables give the other class |
| 2012 | Class | Wrong | M | I | confirmed | - | [TSL standings](https://www.tsl-timing.com/file/?f=TOCA/2012/124203ptstrg.pdf (drivers table)): I<br>[TSL Independents Trophy table](https://www.tsl-timing.com/file/?f=TOCA/2012/124203ptstrg.pdf): listed | Both TSL tables give the other class |
| 2013 | Class | Wrong | M | I | confirmed | - | TSL standings: I (Post Race Docs/Chapionship points/2013.pdf (drivers table))<br>TSL Independents Trophy table: listed (Post Race Docs/Chapionship points/2013.pdf) | Both TSL tables give the other class |
| bio | Birthplace | Wrong | Ballymena, Northern Ireland | Dublin, IRL | confirmed | - | [btcc.net profile](https://btcc.net/driver/aron-taylor-smith/): Dublin, IRL<br>[Wikipedia](https://en.wikipedia.org/wiki/%C3%81r%C3%B3n_Taylor-Smith): Dublin, Ireland<br>[DriverDB](https://www.driverdb.com/): Dublin | The sources agree with each other and not with the app |
| bio | Nationality | Wrong | Northern Irish | Irish | confirmed | - | [btcc.net profile](https://btcc.net/driver/aron-taylor-smith/): Irish<br>[Wikipedia (lead)](https://en.wikipedia.org/wiki/%C3%81r%C3%B3n_Taylor-Smith): an Irish racing driver, born Dublin<br>[Wikipedia (lead)](https://en.wikipedia.org/wiki/%C3%81r%C3%B3n_Taylor-Smith): an Irish racing driver, born Dublin | btcc.net gives the nationality as Irish and Wikipedia opens with "an Irish racing driver". Both give the birthplace as Dublin, which also makes the app's Ballymena birthplace wrong. |
| career | Fastest laps | Disputed | 6 | 6 | confirmed | - | [btcc.net profile](https://btcc.net/driver/aron-taylor-smith/): 5<br>TSL books 2004-2026 + earlier seasons: 6<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/%C3%81r%C3%B3n_Taylor-Smith): 6 [6 to the end of 2025] | btcc.net's figure equals the TSL count to the end of 2024; its counter has not been updated since. Keep the app value. |
| career | Poles | Counting rules | 2 | 2 | confirmed | - | [btcc.net profile](https://btcc.net/driver/aron-taylor-smith/): 1<br>TSL books 2004-2026 + earlier seasons: 2<br>[Wikipedia (season rows to 2025, plus the 2026 book)](https://en.wikipedia.org/wiki/%C3%81r%C3%B3n_Taylor-Smith): 2 [1 to the end of 2025, 1 in 2026 from the book] | btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner (0 in 2026 for this driver). The book and the app count qualifying P1, which sets the Qualifying Race grid (1 in 2026). Keep the app value. |
| career | Records row | App files disagree | Árón Taylor-Smith, Árón Smith, Árón Taylor-smith | Árón Taylor-Smith | confirmed | - | records.json: 3 (data/records.json) | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |

*Records screen:* career dnfs 33 → 46; career laps 3 → 6; career podiums 10 → 23; career points 1009 → 1710; career poles 0 → 2; career seasons 9 → 13; career starts 241 → 356

### Bobby Thompson

Seasons in the app: 2018-2024 (6) · [Wikipedia](https://en.wikipedia.org/wiki/Bobby_Thompson_%28racing_driver%29)

Confirmed: 95 · one source: 3 · no source: 0 · findings: 3

*Records screen:* career dnfs 69 → 26; career points 333 → 309; career starts 177 → 133

### James Thompson

Seasons in the app: 1994-2011 (14) · [Wikipedia](https://en.wikipedia.org/wiki/James_Thompson_%28racing_driver%29)

Confirmed: 127 · one source: 23 · no source: 0 · findings: 2

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | App files disagree | James Thompson, James Thompson | James Thompson | confirmed | - | records.json: 2 (data/records.json) | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |

*Records screen:* career points 556 → 551

### John Thorne

Seasons in the app: 2011-2012 (2) · [Wikipedia](https://en.wikipedia.org/wiki/John_Thorne_%28racing_driver%29)

Confirmed: 35 · one source: 3 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2011 | DNFs | Wrong | 0 | 1 | confirmed | career DNF rule | TSL books: 1 (TSL books 2011 (Post Race Docs/Full timings/2011/)) [R10 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/John_Thorne_%28racing_driver%29): 1<br>App race rows (season file recount): 1 (src/assets/data/season_2011.json) |  |

*Records screen:* career dnfs 7 → 2; career starts 9 → 4

### Sam Tordoff

Seasons in the app: 2010-2019 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Sam_Tordoff)

Confirmed: 103 · one source: 4 · no source: 0 · findings: 9

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2013 | Fastest laps | Wrong | 2 | 3 | confirmed | race rows | TSL books: 3 (TSL books 2013 (Post Race Docs/Full timings/2013/)) [R1 Race 3, R5 Race 3, R6 Race 1]<br>[Wikipedia](https://en.wikipedia.org/wiki/Sam_Tordoff): 3<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2013/standings): 3<br>App race rows (season file recount): 2 (src/assets/data/season_2013.json) |  |
| 2015 | Fastest laps | Wrong | 3 | 5 | confirmed | race rows | TSL books: 5 (TSL books 2015 (Post Race Docs/Full timings/2015/)) [R4 Race 2, R5 Race 1, R7 Race 2, R7 Race 3, R10 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Sam_Tordoff): 5<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2015/standings): 5<br>App race rows (season file recount): 3 (src/assets/data/season_2015.json) |  |

*Stats tab:* 2013 fastest laps 2 → 3; 2015 fastest laps 3 → 5

*Records screen:* career dnfs 24 → 14; career laps 10 → 13; career points 1465 → 1467; career poles 7 → 6; career starts 183 → 173

### Colin Turkington

Seasons in the app: 2002-2024 (20) · [Wikipedia](https://en.wikipedia.org/wiki/Colin_Turkington)

Confirmed: 274 · one source: 7 · no source: 0 · findings: 16

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2006 | DNFs | Wrong | 2 | 3 | confirmed | race rows | TSL books: 3 (TSL books 2006 (Post Race Docs/Full timings/2006/)) [R7 Race 1 DNF, R8 Race 3 DNF, R10 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Colin_Turkington): 3<br>App race rows (season file recount): 2 (src/assets/data/season_2006.json) |  |
| 2007 | Fastest laps | Wrong | 4 | 3 | confirmed | race rows | TSL books: 3 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R4 Race 1, R5 Race 1, R8 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Colin_Turkington): 3<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2007/standings): 3<br>App race rows (season file recount): 4 (src/assets/data/season_2007.json) |  |
| 2014 | Fastest laps | Wrong | 10 | 11 | confirmed | race rows | TSL books: 11 (TSL books 2014 (Post Race Docs/Full timings/2014/)) [R2 Race 3, R4 Race 1, R4 Race 2, R5 Race 1, R5 Race 2, R6 Race 2, R7 Race 1, R7 Race 2, R8 Race 1, R8 Race 2, R10 Race 1]<br>[Wikipedia](https://en.wikipedia.org/wiki/Colin_Turkington): 11<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2014/standings): 11<br>App race rows (season file recount): 10 (src/assets/data/season_2014.json) |  |
| 2020 | Fastest laps | Wrong | 3 | 4 | confirmed | race rows | TSL books: 4 (TSL books 2020 (Post Race Docs/Full timings/2020/)) [R3 Race 3, R7 Race 3, R8 Race 1, R8 Race 2]<br>[Wikipedia](https://en.wikipedia.org/wiki/Colin_Turkington): 4<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2020/standings): 4<br>App race rows (season file recount): 3 (src/assets/data/season_2020.json) |  |

*Stats tab:* 2006 dnfs 2 → 3; 2007 dnfs 5 → 6; 2007 fastest laps 4 → 3; 2013 dnfs 2 → 3; 2014 fastest laps 10 → 11; 2020 dnfs 2 → 3; 2020 fastest laps 3 → 4

*Records screen:* career dnfs 42 → 40; career laps 72 → 73; career points 5252 → 5261; career poles 31 → 32; career starts 536 → 534

### Darren Turner

Seasons in the app: 2006-2008 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Darren_Turner)

Confirmed: 45 · one source: 2 · no source: 0 · findings: 9

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2007 | Fastest laps | Wrong | 3 | 4 | confirmed | race rows | TSL books: 4 (TSL books 2007 (Post Race Docs/Full timings/2007/)) [R1 Race 2, R2 Race 2, R4 Race 2, R8 Race 1]<br>[Wikipedia](https://en.wikipedia.org/wiki/Darren_Turner): 4<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2007/standings): 4<br>App race rows (season file recount): 3 (src/assets/data/season_2007.json) |  |
| 2008 | Fastest laps | Wrong | 3 | 4 | confirmed | race rows | TSL books: 4 (TSL books 2008 (Post Race Docs/Full timings/2008/)) [R1 Race 2, R6 Race 1, R8 Race 2, R8 Race 3]<br>[Wikipedia](https://en.wikipedia.org/wiki/Darren_Turner): 4<br>[DriverDB](https://www.driverdb.com/championships/british-touring-car-championship/2008/standings): 4<br>App race rows (season file recount): 3 (src/assets/data/season_2008.json) |  |

*Stats tab:* 2006 dnfs 6 → 5; 2006 starts 15 → 14; 2007 dnfs 5 → 6; 2007 fastest laps 3 → 4; 2007 starts 29 → 30; 2008 fastest laps 3 → 4

*Records screen:* career laps 6 → 8

### Harry Vaulkhard

Seasons in the app: 2008-2009 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Harry_Vaulkhard)

Confirmed: 38 · one source: 2 · no source: 0 · findings: 1

*Records screen:* career starts 49 → 58

### Paul Wallace

Seasons in the app: 2003-2004 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Paul_Wallace_%28racing_driver%29)

Confirmed: 27 · one source: 5 · no source: 0 · findings: 2

*Records screen:* career dnfs 0 → 4; career starts 2 → 6

### Andrew Watson

Seasons in the app: 2023-2024 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Andrew_Watson_%28racing_driver%29)

Confirmed: 39 · one source: 2 · no source: 0 · findings: 0

### Shaun Watson-Smith

Seasons in the app: 2004-2004 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Shaun_Watson-Smith)

Confirmed: 19 · one source: 2 · no source: 0 · findings: 5

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2004 | DNFs | Disputed | 8 | 7 | needs verification | race rows | TSL books: 7 (TSL books 2004 (Post Race Docs/Full timings/2004/)) [R1 Race 3 DNF, R2 Race 2 DNF, R4 Race 1 DNF, R8 Race 2 DNF, R8 Race 3 DNF, R9 Race 1 EX, R10 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Shaun_Watson-Smith): 8<br>App race rows (season file recount): 8 (src/assets/data/season_2004.json) | Mondello Race 2 (round 5): car 20 is on the printed grid (row 6) but appears nowhere in the amended classification, not even under NOT CLASSIFIED. The app has a 0-lap retirement row. The book cannot settle whether the car started; keep the row until a race report says otherwise. |

*Stats tab:* 2004 dnfs 8 → 7; 2004 starts 30 → 29

*Records screen:* career dnfs 8 → 7; career starts 30 → 29

### Daniel Welch

Seasons in the app: 2011-2018 (7) · [Wikipedia](https://en.wikipedia.org/wiki/Daniel_Welch_%28racing_driver%29)

Confirmed: 103 · one source: 2 · no source: 0 · findings: 12

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2012 | DNFs | Disputed | 8 | 9 | needs verification | career DNF rule | TSL books: 9 (TSL books 2012 (Post Race Docs/Full timings/2012/)) [R1 Race 3 DNF, R2 Race 2 DNF, R3 Race 1 DNF, R4 Race 3 DNF, R5 Race 1 DNF, R7 Race 2 DNF, R9 Race 1 DNF, R10 Race 2 DNF, R10 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Daniel_Welch_%28racing_driver%29): 8<br>App race rows (season file recount): 9 (src/assets/data/season_2012.json) | TSL books gives 9; Wikipedia agree with the app |
| 2013 | DNFs | Wrong | 7 | 8 | confirmed | career DNF rule | TSL books: 8 (TSL books 2013 (Post Race Docs/Full timings/2013/)) [R2 Race 1 NC, R3 Race 2 DNF, R4 Race 3 DNF, R5 Race 3 DNF, R6 Race 2 DNF, R7 Race 1 DNF, R8 Race 1 DNF, R10 Race 2 NC]<br>[Wikipedia](https://en.wikipedia.org/wiki/Daniel_Welch_%28racing_driver%29): 8<br>App race rows (season file recount): 8 (src/assets/data/season_2013.json) |  |
| 2014 | DNFs | Wrong | 3 | 9 | confirmed | race rows | TSL books: 9 (TSL books 2014 (Post Race Docs/Full timings/2014/)) [R5 Race 3 DNF, R6 Race 1 DNF, R6 Race 2 DNF, R7 Race 1 DNF, R7 Race 2 DNF, R9 Race 1 DQ, R9 Race 2 DQ, R9 Race 3 DQ, R10 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Daniel_Welch_%28racing_driver%29): 9<br>App race rows (season file recount): 8 (src/assets/data/season_2014.json) |  |
| 2015 | DNFs | Wrong | 2 | 6 | confirmed | career DNF rule | TSL books: 6 (TSL books 2015 (Post Race Docs/Full timings/2015/)) [R2 Race 1 DNF, R2 Race 2 DNF, R8 Race 3 DNF, R9 Race 3 DNF, R10 Race 1 DNF, R10 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Daniel_Welch_%28racing_driver%29): 6<br>App race rows (season file recount): 6 (src/assets/data/season_2015.json) |  |
| 2016 | DNFs | Wrong | 7 | 10 | confirmed | career DNF rule | TSL books: 10 (TSL books 2016 (Post Race Docs/Full timings/2016/)) [R2 Race 1 DNF, R2 Race 2 DNF, R3 Race 3 DNF, R5 Race 1 DNF, R5 Race 2 DNF, R6 Race 2 DNF, R8 Race 1 DNF, R8 Race 2 DNF, R8 Race 3 DNF, R10 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Daniel_Welch_%28racing_driver%29): 10<br>App race rows (season file recount): 10 (src/assets/data/season_2016.json) |  |
| career | Records row | App files disagree | Daniel Welch, Dan Welch | Daniel Welch | confirmed | - | records.json: 2 (data/records.json) | Driver appears in more than one Records row (split by spelling or by the 2004 archive start) |

*Stats tab:* 2014 dnfs 8 → 9; 2014 starts 24 → 25

*Records screen:* career dnfs 78 → 49; career points 164 → 136; career seasons 6 → 7; career starts 153 → 144

### Jay Wheals

Seasons in the app: 2003-2004 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Jay_Wheals)

Confirmed: 17 · one source: 3 · no source: 5 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| career | Records row | Missing | - | Jay Wheals | confirmed | - | driver_careers.json: 2 (data/driver_careers.json) | No Records screen row for this driver |

### Ant Whorton-Eales

Seasons in the app: 2017-2018 (2) · [Wikipedia](https://en.wikipedia.org/wiki/Ant_Whorton-Eales)

Confirmed: 37 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 31 → 3; career starts 60 → 32

### Richard Williams

Seasons in the app: 2005-2005 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Richard_Williams_%28racing_driver%29)

Confirmed: 19 · one source: 2 · no source: 0 · findings: 5

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2005 | DNFs | Wrong | 8 | 7 | confirmed | race rows | TSL books: 7 (TSL books 2005 (Post Race Docs/Full timings/2005/)) [R1 Race 1 NC, R3 Race 1 DNF, R4 Race 3 DNF, R5 Race 3 DNF, R8 Race 2 DNF, R9 Race 3 DNF, R10 Race 2 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Richard_Williams_%28racing_driver%29): 7<br>App race rows (season file recount): 8 (src/assets/data/season_2005.json) |  |

*Stats tab:* 2005 dnfs 9 → 7; 2005 starts 26 → 24

*Records screen:* career dnfs 9 → 7; career starts 26 → 24

### Aaron Williamson

Seasons in the app: 2012-2012 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Aaron_Williamson)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 2 → 1; career starts 3 → 2

### Andy Wilmot

Seasons in the app: 2013-2021 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Andy_Wilmot)

Confirmed: 51 · one source: 2 · no source: 0 · findings: 3

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2015 | DNFs | Disputed | 4 | 5 | needs verification | career DNF rule | TSL books: 5 (TSL books 2015 (Post Race Docs/Full timings/2015/)) [R2 Race 1 DNF, R4 Race 1 DNF, R4 Race 3 DNF, R5 Race 1 DNF, R5 Race 3 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Andy_Wilmot): 4<br>App race rows (season file recount): 5 (src/assets/data/season_2015.json) | TSL books gives 5; Wikipedia agree with the app |

*Records screen:* career dnfs 39 → 5; career starts 48 → 16

### Lea Wood

Seasons in the app: 2010-2014 (5) · [Wikipedia](https://en.wikipedia.org/wiki/Lea_Wood)

Confirmed: 78 · one source: 3 · no source: 0 · findings: 5

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| 2014 | DNFs | Wrong | 4 | 5 | confirmed | career DNF rule | TSL books: 5 (TSL books 2014 (Post Race Docs/Full timings/2014/)) [R1 Race 2 DNF, R1 Race 3 DNF, R7 Race 2 DNF, R8 Race 1 DNF, R9 Race 1 DNF]<br>[Wikipedia](https://en.wikipedia.org/wiki/Lea_Wood): 5<br>App race rows (season file recount): 5 (src/assets/data/season_2014.json) |  |

*Stats tab:* 2013 dnfs 5 → 4

*Records screen:* career dnfs 39 → 22; career points 175 → 138; career starts 126 → 121

### Frank Wrathall

Seasons in the app: 2011-2013 (3) · [Wikipedia](https://en.wikipedia.org/wiki/Frank_Wrathall)

Confirmed: 52 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 36 → 28; career starts 90 → 82

### Noah Young

[Wikipedia](https://en.wikipedia.org/wiki/Noah_Young)

Confirmed: 2 · one source: 0 · no source: 0 · findings: 1

| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |
|---|---|---|---|---|---|---|---|---|
| bio | btcc.net profile | No source | - | - | - | - | [btcc.net profile](https://btcc.net/driver/noah-young/): 404 | 2027 signing: btcc.net has no profile yet |

### Dan Zelos

Seasons in the app: 2024-2024 (1) · [Wikipedia](https://en.wikipedia.org/wiki/Dan_Zelos)

Confirmed: 22 · one source: 2 · no source: 0 · findings: 2

*Records screen:* career dnfs 21 → 0; career starts 30 → 9

## 7. Older drivers on the Records screen

102 of 108 match btcc.net on wins and titles.

| Driver | Field | Verdict | App | Proposed | Note |
|---|---|---|---|---|---|
| Laurent Aiello | Records row | App files disagree | driver Laurent Aiello, wins 10, championships 1, driver Laurent Aïello, wins 0, championships 1 | keep Laurent Aiello, remove Laurent Aïello | Same driver in 2 Records rows under different spellings; the rows add up to 10 wins and 2 titles against btcc.net's 10 and 1 |
| Michael Parkes | Records row | App files disagree | driver Mike Parkes, wins 6, championships 0, driver Michael Parkes, wins 6, championships 0 | keep Michael Parkes, remove Mike Parkes | Same driver in 2 Records rows under different spellings; the rows add up to 12 wins and 0 titles against btcc.net's 6 and 0 |
| Pete Hall | Records row | App files disagree | driver Peter Hall, wins 2, championships 0, driver Pete Hall, wins 2, championships 0 | keep Pete Hall, remove Peter Hall | Same driver in 2 Records rows under different spellings; the rows add up to 4 wins and 0 titles against btcc.net's 2 and 0 |
| Kieth O'dor | Records row | App files disagree | driver Kieth Odor, wins 1, championships 0, driver Kieth O'dor, wins 1, championships 0 | keep Kieth O'dor, remove Kieth Odor | Same driver in 2 Records rows under different spellings; the rows add up to 2 wins and 0 titles against btcc.net's 1 and 0 |
| Mike O'Brien | Records row | App files disagree | driver Mike O’Brien, wins 1, championships 0, driver Mike O'Brien, wins 1, championships 0 | keep Mike O'Brien, remove Mike O’Brien | Same driver in 2 Records rows under different spellings; the rows add up to 2 wins and 0 titles against btcc.net's 1 and 0 |
| Rob Speak | Records row | App files disagree | driver Robert Speak, wins 1, championships 0, driver Rob Speak, wins 1, championships 0 | keep Rob Speak, remove Robert Speak | Same driver in 2 Records rows under different spellings; the rows add up to 2 wins and 0 titles against btcc.net's 1 and 0 |

Drivers in the official documents who are nowhere in the app:

- Danny Buxton 2003: pos 18, points 1, cls I, no 30 (Driver is in the official standings but has no career in the app)

## 8. Stats other sites publish that the app does not store

- Independents Trophy and Jack Sears Trophy titles (btcc.net lists both champions by year)
- Career starts on a profile (btcc.net shows races for current drivers)
- Laps led and lead points per race
- Date of birth for most former drivers (Wikipedia has it for almost all)

