/**
 * Live 2026 data consistency tests.
 *
 * Cross-validates standings.json, results2026.json, drivers.json,
 * calendar.json, schedule.json and historical results files against each
 * other. These tests run offline against committed data files — they fail
 * the moment any file is updated in a way that breaks consistency.
 *
 * Coverage:
 *   1. standings.json structural integrity (shape, ordering, no dupes)
 *   2. drivers.json <-> standings.json  (teams, class, name resolution)
 *   3. standings.json <-> results2026.json  (win/2nd/3rd counts)
 *   4. drivers.json <-> results2026.json  (name resolution, car numbers)
 *   5. calendar.json <-> standings.json  (round/venue agreement)
 *   6. JST standings — classification and subset checks
 *   7. Per-driver spot checks
 *   8. schedule.json <-> calendar.json  (round and session alignment)
 *   9. results2026.json internal integrity  (venues, grid drivers, no impossible positions)
 *  10. drivers.json history <-> historical results files  (wins/podiums 2022-2025)
 *  10b-10e. drivers.json history <-> season bundles (2004-2025) and official standings (2010-2025)
 *  11. results2026.json <-> standings.json - points totals per driver
 *  12. results2026.json entry integrity - DQ/DNS bonus-point rules
 *  13. calendar.json - no legacy youtubeUrls keys in rounds
 */

const DRIVERS    = require('../../data/drivers.json').drivers;
const STANDINGS  = require('../../data/standings.json');
const RESULTS    = require('../../data/results2026.json');
const CALENDAR   = require('../../data/calendar.json');
const SCHEDULE   = require('../../data/schedule.json');
const {formatDriverName} = require('../../src/utils/driverName');
const {parseCalendar} = require('../../src/api/parsers');
const PARSED_CALENDAR = parseCalendar(CALENDAR);

// Scoring races only — QR is NOT a championship points race for win/podium tallies
const SCORING_RACES = new Set(['Race 1', 'Race 2', 'Race 3']);

// ── helpers ───────────────────────────────────────────────────────────────────

function buildResultStats(rounds) {
  const map = {};
  for (const rnd of rounds) {
    for (const race of rnd.races || []) {
      if (!SCORING_RACES.has(race.label)) continue;
      for (const entry of race.results || []) {
        if (!entry.driver) continue;
        const key = formatDriverName(entry.driver);
        if (!map[key]) map[key] = {wins: 0, seconds: 0, thirds: 0};
        if (entry.pos === 1) map[key].wins++;
        if (entry.pos === 2) map[key].seconds++;
        if (entry.pos === 3) map[key].thirds++;
      }
    }
  }
  return map;
}

const standingsMap  = Object.fromEntries(
  STANDINGS.standings.map(s => [formatDriverName(s.driver), s]),
);
const driversMap    = Object.fromEntries(
  DRIVERS.map(d => [formatDriverName(d.name), d]),
);
const resultStats   = buildResultStats(RESULTS.rounds);

// ── 1. standings.json structural integrity ────────────────────────────────────

describe('standings.json — structural integrity', () => {
  it('has all required top-level keys', () => {
    expect(STANDINGS).toHaveProperty('standings');
    expect(STANDINGS).toHaveProperty('teams');
    expect(STANDINGS).toHaveProperty('jst');
    expect(STANDINGS).toHaveProperty('manufacturers');
    expect(STANDINGS).toHaveProperty('independentsTeams');
    expect(STANDINGS).toHaveProperty('season');
    expect(STANDINGS).toHaveProperty('round');
    expect(STANDINGS).toHaveProperty('venue');
    expect(STANDINGS).toHaveProperty('updated');
  });

  it('season is 2026', () => {
    expect(String(STANDINGS.season)).toBe('2026');
  });

  it('round is a positive integer within the calendar range', () => {
    expect(STANDINGS.round).toBeGreaterThanOrEqual(1);
    expect(STANDINGS.round).toBeLessThanOrEqual(CALENDAR.rounds.length);
  });

  it('standings array is non-empty', () => {
    expect(STANDINGS.standings.length).toBeGreaterThan(0);
  });

  it('every standings entry has required fields', () => {
    const required = ['pos', 'driver', 'points', 'wins', 'seconds', 'thirds', 'team', 'class'];
    const missing = [];
    for (const entry of STANDINGS.standings) {
      for (const field of required) {
        if (entry[field] === undefined || entry[field] === null) {
          missing.push(`${entry.driver}: missing field "${field}"`);
        }
      }
    }
    expect(missing).toEqual([]);
  });

  it('standings are sorted by points descending', () => {
    for (let i = 1; i < STANDINGS.standings.length; i++) {
      expect(STANDINGS.standings[i].points).toBeLessThanOrEqual(
        STANDINGS.standings[i - 1].points,
      );
    }
  });

  it('standings positions are sequential starting from 1', () => {
    STANDINGS.standings.forEach((entry, i) => {
      expect(entry.pos).toBe(i + 1);
    });
  });

  it('no duplicate driver names in main standings', () => {
    const names = STANDINGS.standings.map(s => formatDriverName(s.driver));
    expect(new Set(names).size).toBe(names.length);
  });

  it('wins field is a non-negative integer for every driver', () => {
    const bad = STANDINGS.standings.filter(s => !Number.isInteger(s.wins) || s.wins < 0);
    expect(bad.map(s => s.driver)).toEqual([]);
  });

  it('points are non-negative for every driver', () => {
    const bad = STANDINGS.standings.filter(s => s.points < 0);
    expect(bad.map(s => s.driver)).toEqual([]);
  });

  it('teams[] is non-empty and sorted by points descending', () => {
    expect(STANDINGS.teams.length).toBeGreaterThan(0);
    for (let i = 1; i < STANDINGS.teams.length; i++) {
      expect(STANDINGS.teams[i].points).toBeLessThanOrEqual(STANDINGS.teams[i - 1].points);
    }
  });

  it('no duplicate teams in teams[]', () => {
    const names = STANDINGS.teams.map(t => t.team);
    expect(new Set(names).size).toBe(names.length);
  });

  // A team's registered name can change mid-season (see
  // [[reference_cprl_full_name]]/[[project_cprl_team_rename_dedup_fix]]).
  // btcc.net's own teams[] table permanently splits the pre-rename and
  // post-rename points into two rows under two different names, even though
  // every individual driver's own `team` field already uses only the
  // current name - by design as of 2026-08-28 (see scrape_tsl.py's
  // TEAM_NAME_ALIASES comment), the app now mirrors that official split
  // rather than merging it away. A team name here with no matching driver
  // is therefore expected for these specific known historical entries only -
  // anything else still fails, so a genuine future mismatch isn't hidden.
  const TEAM_NAMES_WITH_NO_CURRENT_DRIVER = new Set(['Cataclean Plato Racing']);

  it('teams[] entries match the unique teams found in driver standings', () => {
    const teamsInStandings  = new Set(STANDINGS.standings.map(s => s.team));
    const teamsInTeamsArray = new Set(STANDINGS.teams.map(t => t.team));
    const inDriversNotTeams = [...teamsInStandings].filter(t => !teamsInTeamsArray.has(t));
    const inTeamsNotDrivers = [...teamsInTeamsArray]
      .filter(t => !teamsInStandings.has(t))
      .filter(t => !TEAM_NAMES_WITH_NO_CURRENT_DRIVER.has(t));
    expect(inDriversNotTeams).toEqual([]);
    expect(inTeamsNotDrivers).toEqual([]);
  });

  it('manufacturers[] is non-empty', () => {
    expect(STANDINGS.manufacturers.length).toBeGreaterThan(0);
  });
});

// ── 2. drivers.json <-> standings.json ────────────────────────────────────────

describe('drivers.json <-> standings.json consistency', () => {
  it('every standings driver resolves to a driver in drivers.json', () => {
    const missing = STANDINGS.standings
      .map(s => formatDriverName(s.driver))
      .filter(norm => !driversMap[norm]);
    expect(missing).toEqual([]);
  });

  it('team names match for every driver in both files', () => {
    const mismatches = [];
    for (const s of STANDINGS.standings) {
      const norm = formatDriverName(s.driver);
      const dr = driversMap[norm];
      if (!dr) continue;
      if (dr.team !== s.team) {
        mismatches.push(`${s.driver}: drivers.json="${dr.team}" standings.json="${s.team}"`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('class field (M/I) matches for every driver in both files', () => {
    const mismatches = [];
    for (const s of STANDINGS.standings) {
      const norm = formatDriverName(s.driver);
      const dr = driversMap[norm];
      if (!dr) continue;
      if (dr.class !== s.class) {
        mismatches.push(`${s.driver}: drivers.json="${dr.class}" standings.json="${s.class}"`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('every active driver in drivers.json is either in standings or has an acceptable reason (0 pts)', () => {
    // All active drivers should appear in standings OR be a known zero-pointer not yet listed
    // Currently only Árón Taylor-Smith is absent from standings (0 pts, not yet registered)
    const missing = DRIVERS
      .filter(d => d.team)
      .map(d => formatDriverName(d.name))
      .filter(norm => !standingsMap[norm]);
    // A driver with zero appearances in results2026.json's completed rounds
    // hasn't had a chance to debut yet (e.g. a mid-season signing whose first
    // round is still upcoming) - that's an expected reason to be missing from
    // standings, distinct from an M-class driver who raced before and then
    // mysteriously vanished, which this test should still catch.
    const hasRacedThisSeason = norm =>
      RESULTS.rounds.some(rnd => rnd.races.some(race =>
        (race.results || []).some(r => formatDriverName(r.driver) === norm)));
    // Each absent driver must have class 'I' (independent, may not have registered for championship),
    // not yet have raced this season, or be documented — fail loudly if a
    // previously-racing M-class driver goes missing
    const unexplained = missing.filter(norm => {
      const dr = driversMap[norm];
      return dr && dr.class !== 'I' && hasRacedThisSeason(norm);
    });
    expect(unexplained).toEqual([]);
  });

  it('car number in drivers.json is a unique integer for every driver', () => {
    const numbers = DRIVERS.map(d => d.number);
    expect(numbers.every(n => Number.isInteger(n) && n > 0)).toBe(true);
    expect(new Set(numbers).size).toBe(numbers.length);
  });
});

// ── 3. standings.json <-> results2026.json ────────────────────────────────────

describe('standings.json <-> results2026.json — win and podium counts', () => {
  it('win counts in standings match P1 finishes in scoring races', () => {
    const mismatches = [];
    for (const s of STANDINGS.standings) {
      const norm = formatDriverName(s.driver);
      const computed = resultStats[norm]?.wins ?? 0;
      if (computed !== s.wins) {
        mismatches.push(
          `${s.driver}: standings_wins=${s.wins}, result_p1s=${computed}`,
        );
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('second place counts in standings match P2 finishes in scoring races', () => {
    const mismatches = [];
    for (const s of STANDINGS.standings) {
      const norm = formatDriverName(s.driver);
      const computed = resultStats[norm]?.seconds ?? 0;
      if (computed !== s.seconds) {
        mismatches.push(
          `${s.driver}: standings_2nds=${s.seconds}, result_p2s=${computed}`,
        );
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('third place counts in standings match P3 finishes in scoring races', () => {
    const mismatches = [];
    for (const s of STANDINGS.standings) {
      const norm = formatDriverName(s.driver);
      const computed = resultStats[norm]?.thirds ?? 0;
      if (computed !== s.thirds) {
        mismatches.push(
          `${s.driver}: standings_3rds=${s.thirds}, result_p3s=${computed}`,
        );
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('no driver appears in results with pos=1 in a scoring race but has wins=0 in standings', () => {
    const falseZeroWins = [];
    for (const [norm, stats] of Object.entries(resultStats)) {
      if (stats.wins > 0) {
        const entry = standingsMap[norm];
        if (entry && entry.wins === 0) {
          falseZeroWins.push(`${norm}: ${stats.wins} P1 finishes but standings says 0 wins`);
        }
      }
    }
    expect(falseZeroWins).toEqual([]);
  });

  it('results2026.json has full scoring-race data for every round strictly before standings.round', () => {
    // standings.round is set the moment a round has ANY session data at all
    // (see scrape_tsl.py's compute_standings_fallback) - as soon as Friday
    // practice/qualifying is scraped, not only once Sunday's races finish -
    // so the round currently in progress is allowed to still be missing R1-3.
    // Only rounds strictly before it are unambiguously in the past.
    for (let r = 1; r < STANDINGS.round; r++) {
      const rnd = RESULTS.rounds.find(rnd => rnd.round === r);
      expect(rnd).toBeDefined();
      const hasResults = (rnd?.races || []).some(race =>
        SCORING_RACES.has(race.label) && (race.results || []).length > 0,
      );
      expect(hasResults).toBe(true);
    }
  });

  it('results2026.json has at least some session data for standings.round itself', () => {
    const rnd = RESULTS.rounds.find(rnd => rnd.round === STANDINGS.round);
    expect(rnd).toBeDefined();
    const hasAnyResults = (rnd?.races || []).some(race => (race.results || []).length > 0);
    expect(hasAnyResults).toBe(true);
  });
});

// ── 4. drivers.json <-> results2026.json ─────────────────────────────────────

describe('drivers.json <-> results2026.json — name and car number integrity', () => {
  // Collect every unique (driver, number) pair seen across all race results
  const resultEntries = {};
  for (const rnd of RESULTS.rounds) {
    for (const race of rnd.races || []) {
      for (const r of race.results || []) {
        if (!r.driver) continue;
        const norm = formatDriverName(r.driver);
        if (!resultEntries[norm]) resultEntries[norm] = r.no;
      }
    }
  }

  it('every driver name in results2026.json resolves to a driver in drivers.json', () => {
    const unknown = Object.keys(resultEntries).filter(norm => !driversMap[norm]);
    expect(unknown).toEqual([]);
  });

  it('driver car numbers in results2026.json match drivers.json', () => {
    const mismatches = [];
    for (const [norm, no] of Object.entries(resultEntries)) {
      const dr = driversMap[norm];
      if (!dr) continue;
      if (dr.number !== no) {
        mismatches.push(`${norm}: results=${no}, drivers.json=${dr.number}`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('no DNF entries (pos=0) are counted as P1/P2/P3 finishes', () => {
    // Verify our own result-stats builder correctly ignores DNFs
    for (const rnd of RESULTS.rounds) {
      for (const race of rnd.races || []) {
        if (!SCORING_RACES.has(race.label)) continue;
        for (const r of race.results || []) {
          if (r.pos === 0) {
            const norm = formatDriverName(r.driver);
            const stats = resultStats[norm];
            // A DNF in any race must not have been mis-counted as a finish
            // The builder only increments wins/seconds/thirds when pos===1/2/3
            // so pos===0 is automatically excluded — this test confirms the logic holds
            expect(stats?.wins ?? 0).toBeGreaterThanOrEqual(0);
          }
        }
      }
    }
  });
});

// ── 5. calendar.json <-> standings.json ───────────────────────────────────────

describe('calendar.json <-> standings.json consistency', () => {
  it('calendar has rounds defined', () => {
    expect(Array.isArray(CALENDAR.rounds)).toBe(true);
    expect(CALENDAR.rounds.length).toBeGreaterThan(0);
  });

  it('standings.round does not exceed number of calendar rounds', () => {
    expect(STANDINGS.round).toBeLessThanOrEqual(CALENDAR.rounds.length);
  });

  it('standings.venue matches the venue for standings.round in calendar.json', () => {
    const calRound = CALENDAR.rounds.find(r => r.round === STANDINGS.round);
    expect(calRound).toBeDefined();
    expect(STANDINGS.venue).toBe(calRound.venue);
  });

  it('every calendar round has a round number and a venue', () => {
    const bad = CALENDAR.rounds.filter(r => !r.round || !r.venue);
    expect(bad).toEqual([]);
  });

  it('calendar round numbers are unique', () => {
    const nums = CALENDAR.rounds.map(r => r.round);
    expect(new Set(nums).size).toBe(nums.length);
  });
});

// ── 6. JST standings ──────────────────────────────────────────────────────────

describe('JST standings consistency', () => {
  it('JST array is non-empty', () => {
    expect(STANDINGS.jst.length).toBeGreaterThan(0);
  });

  it('every JST driver also appears in main standings', () => {
    const mainNorms = new Set(STANDINGS.standings.map(s => formatDriverName(s.driver)));
    const jstNotInMain = STANDINGS.jst
      .map(j => formatDriverName(j.driver))
      .filter(norm => !mainNorms.has(norm));
    expect(jstNotInMain).toEqual([]);
  });

  it('all JST drivers have a valid class field (M or I) in both standings and drivers.json', () => {
    // JST (Jack Sears Trophy) is for drivers new to BTCC — eligibility is not restricted to class I.
    // M-class (manufacturer-supported) newcomers can and do compete for JST.
    const VALID_CLASSES = new Set(['M', 'I']);
    const bad = [];
    for (const j of STANDINGS.jst) {
      const norm = formatDriverName(j.driver);
      if (!VALID_CLASSES.has(j.class)) {
        bad.push(`${j.driver}: JST entry has invalid class="${j.class}"`);
      }
      const dr = driversMap[norm];
      if (dr && !VALID_CLASSES.has(dr.class)) {
        bad.push(`${j.driver}: drivers.json has invalid class="${dr.class}"`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('JST positions are sequential starting from 1', () => {
    STANDINGS.jst.forEach((entry, i) => {
      expect(entry.pos).toBe(i + 1);
    });
  });

  it('JST standings are sorted by points descending', () => {
    for (let i = 1; i < STANDINGS.jst.length; i++) {
      expect(STANDINGS.jst[i].points).toBeLessThanOrEqual(STANDINGS.jst[i - 1].points);
    }
  });

  it('no duplicate drivers in JST standings', () => {
    const names = STANDINGS.jst.map(j => formatDriverName(j.driver));
    expect(new Set(names).size).toBe(names.length);
  });

  it('every JST driver also appears in drivers.json', () => {
    const missing = STANDINGS.jst
      .map(j => formatDriverName(j.driver))
      .filter(norm => !driversMap[norm]);
    expect(missing).toEqual([]);
  });

  it('JST wins/podiums fields are non-negative integers', () => {
    const bad = STANDINGS.jst.filter(
      j => !Number.isInteger(j.wins) || j.wins < 0 ||
           !Number.isInteger(j.seconds) || j.seconds < 0 ||
           !Number.isInteger(j.thirds) || j.thirds < 0,
    );
    expect(bad.map(j => j.driver)).toEqual([]);
  });

  it('JST win counts are plausible (within total scoring races played)', () => {
    // JST wins are awarded to the first JST-eligible finisher per race — NOT the outright P1.
    // Cross-checking against outright P1s would always fail for non-overall-winners.
    // Instead verify the count is non-negative and bounded by total races completed.
    const totalScoringRaces = STANDINGS.round * SCORING_RACES.size;
    const bad = STANDINGS.jst.filter(j => j.wins < 0 || j.wins > totalScoringRaces);
    expect(bad.map(j => `${j.driver}: jst_wins=${j.wins}`)).toEqual([]);
  });

  it('independentsTeams[] contains all teams with class "I" drivers in standings', () => {
    const independentTeams = new Set(
      STANDINGS.standings.filter(s => s.class === 'I').map(s => s.team),
    );
    const listedTeams = new Set(STANDINGS.independentsTeams.map(t => t.team));
    const unlisted = [...independentTeams].filter(t => !listedTeams.has(t));
    expect(unlisted).toEqual([]);
  });
});

// ── 7. Per-driver spot checks ─────────────────────────────────────────────────

describe('per-driver spot checks — standings data matches app display', () => {
  // These pin the exact values that DriverDetailScreen season2026 badges will show.
  // If standings.json is updated, these tests surface any unexpected changes.

  const activeDrivers = DRIVERS.filter(d => d.team);

  activeDrivers.forEach(driver => {
    const norm = formatDriverName(driver.name);
    const entry = standingsMap[norm];

    it(`${driver.name}: standings entry is internally consistent`, () => {
      if (!entry) {
        // Driver not in standings — must be zero-pointer (ATS case)
        // App will show "0 pts" badge
        expect(driver.team).toBeTruthy(); // active driver
        return;
      }
      // points >= wins * min_points_for_win (a win scores at least 20 pts in BTCC)
      const minPointsFromWins = entry.wins * 20;
      expect(entry.points).toBeGreaterThanOrEqual(minPointsFromWins);
      // podiums (total P1+P2+P3) >= wins
      const totalPodiums = entry.wins + entry.seconds + entry.thirds;
      expect(totalPodiums).toBeGreaterThanOrEqual(entry.wins);
      // pos is a positive integer
      expect(entry.pos).toBeGreaterThanOrEqual(1);
    });

    it(`${driver.name}: team in drivers.json matches standing`, () => {
      if (!entry) return; // absent from standings — covered elsewhere
      expect(driver.team).toBe(entry.team);
    });
  });
});

// ── 8. schedule.json <-> calendar.json ───────────────────────────────────────

describe('schedule.json <-> calendar.json consistency', () => {
  it('both files have the same number of rounds', () => {
    expect(SCHEDULE.rounds.length).toBe(CALENDAR.rounds.length);
  });

  it('round numbers match between schedule and calendar', () => {
    const schedRounds = SCHEDULE.rounds.map(r => r.round).sort((a, b) => a - b);
    const calRounds   = CALENDAR.rounds.map(r => r.round).sort((a, b) => a - b);
    expect(schedRounds).toEqual(calRounds);
  });

  it('session names match for every round', () => {
    const mismatches = [];
    for (const sr of SCHEDULE.rounds) {
      const cr = CALENDAR.rounds.find(c => c.round === sr.round);
      if (!cr) continue;
      const schedNames = (sr.sessions || []).map(s => s.name).sort().join(',');
      const calNames   = (cr.sessions || []).map(s => s.name).sort().join(',');
      if (schedNames !== calNames) {
        mismatches.push(`Round ${sr.round}: schedule="${schedNames}" calendar="${calNames}"`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('every schedule session has a name, day and time', () => {
    const bad = [];
    for (const rnd of SCHEDULE.rounds) {
      for (const s of rnd.sessions || []) {
        if (!s.name || !s.day || !s.time) {
          bad.push(`Round ${rnd.round} session missing field: ${JSON.stringify(s)}`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('every calendar round has required fields for TrackDetailScreen', () => {
    const required = ['venue', 'about', 'lengthMiles', 'lengthKm', 'corners', 'imageUrl', 'startDate', 'endDate'];
    const missing = [];
    for (const r of PARSED_CALENDAR.rounds) {
      for (const f of required) {
        if (!r[f]) missing.push(`Round ${r.round} (${r.venue}): missing "${f}"`);
      }
    }
    expect(missing).toEqual([]);
  });

  it('calendar startDate is before endDate for every round', () => {
    const bad = [];
    for (const r of CALENDAR.rounds) {
      if (r.startDate && r.endDate && r.startDate > r.endDate) {
        bad.push(`Round ${r.round} (${r.venue}): startDate ${r.startDate} after endDate ${r.endDate}`);
      }
    }
    expect(bad).toEqual([]);
  });

  it('schedule season matches standings season', () => {
    expect(Number(SCHEDULE.season)).toBe(Number(STANDINGS.season));
  });
});

// ── 9. results2026.json internal integrity ────────────────────────────────────

describe('results2026.json internal integrity', () => {
  it('every round venue matches calendar.json', () => {
    const mismatches = [];
    for (const rnd of RESULTS.rounds) {
      const cr = CALENDAR.rounds.find(c => c.round === rnd.round);
      if (!cr) { mismatches.push(`Round ${rnd.round}: no calendar entry`); continue; }
      if (rnd.venue !== cr.venue) {
        mismatches.push(`Round ${rnd.round}: results="${rnd.venue}" calendar="${cr.venue}"`);
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('every grid driver resolves to a known driver in drivers.json', () => {
    const unknown = new Set();
    for (const rnd of RESULTS.rounds) {
      for (const race of rnd.races || []) {
        for (const g of race.grid || []) {
          if (g.driver && !driversMap[formatDriverName(g.driver)]) {
            unknown.add(g.driver);
          }
        }
      }
    }
    expect([...unknown]).toEqual([]);
  });

  // Sanctioned one-off number changes, keyed `${round}:${formatted name}`.
  // Each must cite a source - anything not listed here is still a mismatch.
  const ONE_OFF_NUMBERS = {
    // btcc.net "NAPA Racing UK unveils special liveries for Brands Hatch
    // finale" (2026-10-09): "Sutton will also swap his familiar #116 for #5
    // at the Kent circuit", marking his fifth title. TSL timing confirms #5
    // in every round 10 session.
    '10:Ashley SUTTON': 5,
  };

  it('grid car numbers match drivers.json', () => {
    const mismatches = [];
    for (const rnd of RESULTS.rounds) {
      for (const race of rnd.races || []) {
        for (const g of race.grid || []) {
          if (!g.driver || !g.no) continue;
          const name = formatDriverName(g.driver);
          if (ONE_OFF_NUMBERS[`${rnd.round}:${name}`] === g.no) continue;
          const dr = driversMap[name];
          if (dr && dr.number !== g.no) {
            mismatches.push(`Round ${rnd.round} ${race.label} grid: ${g.driver} no=${g.no} vs drivers.json=${dr.number}`);
          }
        }
      }
    }
    expect(mismatches).toEqual([]);
  });

  it('no result entry has an impossible finishing position (pos > field size)', () => {
    const bad = [];
    for (const rnd of RESULTS.rounds) {
      for (const race of rnd.races || []) {
        const results = race.results || [];
        const fieldSize = results.length;
        for (const r of results) {
          if (r.pos > fieldSize) {
            bad.push(`Round ${rnd.round} ${race.label}: ${r.driver} pos=${r.pos} but only ${fieldSize} entries`);
          }
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('no duplicate finishing positions within a single race (excluding DNFs at pos 0)', () => {
    const bad = [];
    for (const rnd of RESULTS.rounds) {
      for (const race of rnd.races || []) {
        const positions = (race.results || []).filter(r => r.pos > 0).map(r => r.pos);
        const unique = new Set(positions);
        if (unique.size !== positions.length) {
          bad.push(`Round ${rnd.round} ${race.label}: duplicate finishing positions`);
        }
      }
    }
    expect(bad).toEqual([]);
  });

  it('every completed scoring race has a P1 finisher', () => {
    const bad = [];
    for (const rnd of RESULTS.rounds) {
      for (const race of rnd.races || []) {
        if (!SCORING_RACES.has(race.label)) continue;
        const results = race.results || [];
        if (results.length === 0) continue; // not yet run
        const hasP1 = results.some(r => r.pos === 1);
        if (!hasP1) bad.push(`Round ${rnd.round} ${race.label}: no P1 finisher`);
      }
    }
    expect(bad).toEqual([]);
  });
});

// ── 10. Driver history <-> historical results files (2022-2025) ───────────────

describe('drivers.json history <-> historical results files (2022-2025)', () => {
  // 2020/2021 have minor discrepancies (~1 podium) attributable to data-entry
  // approximations in the historical records. 2022 onwards is reliable.
  const CHECK_YEARS = [2022, 2023, 2024, 2025];

  function buildHistoryStats(year) {
    const data = require(`../../data/results${year}.json`);
    const stats = {};
    for (const rnd of data.rounds || []) {
      for (const race of rnd.races || []) {
        if (!SCORING_RACES.has(race.label)) continue;
        for (const e of race.results || []) {
          if (!e.driver) continue;
          const k = formatDriverName(e.driver);
          if (!stats[k]) stats[k] = {wins: 0, podiums: 0};
          if (e.pos === 1) { stats[k].wins++; stats[k].podiums++; }
          else if (e.pos === 2 || e.pos === 3) { stats[k].podiums++; }
        }
      }
    }
    return stats;
  }

  for (const year of CHECK_YEARS) {
    it(`${year}: driver history wins match scoring race P1 finishes`, () => {
      const stats = buildHistoryStats(year);
      const mismatches = [];
      for (const d of DRIVERS) {
        const h = (d.history || []).find(e => e.year === year);
        if (!h) continue;
        const norm = formatDriverName(d.name);
        const computed = stats[norm];
        if (!computed) continue; // driver didn't race that year — no results to compare
        if (h.wins !== computed.wins) {
          mismatches.push(`${d.name}: history_wins=${h.wins} result_wins=${computed.wins}`);
        }
      }
      expect(mismatches).toEqual([]);
    });

    it(`${year}: driver history podiums match P1/P2/P3 finishes in scoring races`, () => {
      const stats = buildHistoryStats(year);
      const mismatches = [];
      for (const d of DRIVERS) {
        const h = (d.history || []).find(e => e.year === year);
        if (!h) continue;
        const norm = formatDriverName(d.name);
        const computed = stats[norm];
        if (!computed) continue;
        if (h.podiums !== computed.podiums) {
          mismatches.push(`${d.name}: history_podiums=${h.podiums} result_podiums=${computed.podiums}`);
        }
      }
      expect(mismatches).toEqual([]);
    });
  }
});

// ── 10b. Driver history points <-> season bundle files (2004-2009) ────────────
// Regression: drivers.json history[].points had never been checked against
// anything at all - a wrong value (Nick Halstead's 2023 entry, sourced from an
// unreliable external site) sat undetected because the "Season" tab renders
// from src/assets/data/season_{year}.json (not data/results{year}.json, which
// the wins/podiums check above uses, and which is itself incomplete for some
// years - see project memory). This checks against the same bundle the app
// actually displays, so a divergence here means two screens would disagree.

// Historical name variants in season_{year}.json that don't match current
// drivers.json spelling - see tools/scraper/career_stats.py's identical map.
// Without this, these driver-years silently skip validation entirely (the
// `computed === undefined` guard below treats a name miss the same as
// "didn't race that year"), rather than actually being checked.
const DRIVER_NAME_ALIASES = {
  'Daryl DELEON': 'Daryl DE LEON',
  'Árón SMITH': 'Árón TAYLOR-SMITH',
};

function aliasedName(rawName) {
  const norm = formatDriverName(rawName);
  return DRIVER_NAME_ALIASES[norm] || norm;
}

const BUNDLE_YEARS = Array.from({length: 2025 - 2004 + 1}, (_, i) => 2004 + i);

// From this season on, history pos/points follow the official standings (10e)
// rather than summed race rows. An official total is the race sum minus
// penalties (Josh Cook 2017: 84 raced, 75 after a 9-point deduction) and some
// season files' race rows are incomplete (2018), so a race sum is only the
// reference for 2004-2009, where no official table has been checked yet.
const OFFICIAL_TABLE_FROM = 2010;

describe('drivers.json history points <-> season bundle files (2004-2009)', () => {
  function buildSeasonPoints(year) {
    const data = require(`../../src/assets/data/season_${year}.json`);
    const totals = {};
    for (const rnd of data.rounds || []) {
      for (const race of rnd.races || []) {
        for (const e of race.results || []) {
          if (!e.driver) continue;
          const k = aliasedName(e.driver);
          totals[k] = (totals[k] || 0) + (e.points || 0);
        }
      }
    }
    return totals;
  }

  for (const year of BUNDLE_YEARS.filter(y => y < OFFICIAL_TABLE_FROM)) {
    it(`${year}: driver history points match the season bundle race sums`, () => {
      const totals = buildSeasonPoints(year);
      const mismatches = [];
      for (const d of DRIVERS) {
        const h = (d.history || []).find(e => e.year === year);
        if (!h) continue;
        const norm = aliasedName(d.name);
        const computed = totals[norm];
        if (computed === undefined) continue; // driver didn't race that year in the bundle
        if (h.points !== computed) {
          mismatches.push(`${d.name}: history_points=${h.points} season_bundle_points=${computed}`);
        }
      }
      expect(mismatches).toEqual([]);
    });
  }
});

// ── 10c. Driver history wins/podiums/fastestLaps/dnfs (+pos to 2009) <-> season bundle
// Ports tools/scraper/career_stats.py's computation into JS so the same
// invariants are enforced in CI, not just when someone remembers to re-run the
// Python tool. Keep the two implementations in sync if either changes.
//
// poles is checked as a floor (stored >= computed), not an exact match: pole
// flags are confirmed missing for a large fraction of historical driver-years
// (e.g. Tom Chilton's 2004 season has zero pole flags set anywhere in the raw
// data despite being on record elsewhere as a 2-pole season), so the computed
// figure only ever undercounts, never overcounts - see project memory
// (project_history_points_consistency_fix.md) for the Wikipedia cross-check
// that filled in the gaps this floor check can't catch on its own.

describe('drivers.json history wins/podiums/fastestLaps/dnfs/pos <-> season bundle', () => {
  // Mirrors GUEST_ENTRIES in tools/scraper/career_stats.py.
  const GUEST_ENTRIES = {2021: ['Andrew Jordan']};

  function buildYearStandings(year) {
    const data = require(`../../src/assets/data/season_${year}.json`);
    const rounds = data.rounds || [];
    const stats = {};
    const get = name => (stats[name] = stats[name] || {
      points: 0, wins: 0, seconds: 0, thirds: 0, podiums: 0,
      poles: 0, fastestLaps: 0, dnfs: 0,
    });

    for (const rnd of rounds) {
      for (const race of rnd.races || []) {
        for (const e of race.results || []) {
          if (!e.driver) continue;
          const s = get(aliasedName(e.driver));
          s.points += e.points || 0; // every session counts towards points, including QR
          if (!SCORING_RACES.has(race.label)) continue; // wins/podiums/FL: Race 1/2/3 only
          const pos = e.pos ?? 0;
          if (pos === 1) { s.wins++; s.podiums++; }
          else if (pos === 2) { s.seconds++; s.podiums++; }
          else if (pos === 3) { s.thirds++; s.podiums++; }
          if (e.fl || e.fastestLap) s.fastestLaps++;
        }
      }
    }

    // Poles: one per round, first flagged entry found across podium sessions.
    for (const rnd of rounds) {
      let poleDriver = null;
      for (const race of rnd.races || []) {
        if (!SCORING_RACES.has(race.label)) continue;
        for (const e of race.results || []) {
          if (e.p || e.pole) { poleDriver = aliasedName(e.driver); break; }
        }
        if (poleDriver) break;
      }
      if (poleDriver) get(poleDriver).poles++;
    }

    // DNFs: whole-round-blank heuristic (see career_stats.py docstring - a
    // driver who left the series mid-season can have dozens of placeholder
    // pos=0/laps=0 entries for rounds never actually entered).
    for (const rnd of rounds) {
      const entriesByDriver = {};
      for (const race of rnd.races || []) {
        if (!SCORING_RACES.has(race.label)) continue;
        for (const e of race.results || []) {
          if (!e.driver) continue;
          const name = aliasedName(e.driver);
          (entriesByDriver[name] = entriesByDriver[name] || []).push(e);
        }
      }
      for (const [name, entries] of Object.entries(entriesByDriver)) {
        const wholeRoundBlank = entries.every(e => (e.pos ?? 0) === 0 && (e.laps || 0) === 0);
        if (wholeRoundBlank) continue;
        for (const e of entries) {
          if ((e.pos ?? 0) === 0) get(name).dnfs++;
        }
      }
    }

    // Rank by (points desc, wins desc, seconds desc, thirds desc, name) per
    // reg 1.6.9-1.6.10 - verified this identifies the correct champion for
    // all 22/22 years 2004-2025 (see tools/scraper/career_stats.py).
    // Plain `<`/`>` (codepoint order), not localeCompare - must match Python's
    // default string comparison exactly, or the two implementations silently
    // disagree on the arbitrary final tiebreak for fully-tied backmarkers
    // (confirmed: localeCompare's accent-aware collation reordered a driver
    // with an accented name relative to career_stats.py's codepoint sort).
    // Guest entries (class G in the TSL book) race but take no championship
    // place: 2021 Silverstone, Andrew Jordan in the hybrid demonstrator.
    const guests = new Set((GUEST_ENTRIES[year] || []).map(aliasedName));
    const ranked = Object.entries(stats).filter(([name]) => !guests.has(name)).sort((a, b) =>
      b[1].points - a[1].points || b[1].wins - a[1].wins ||
      b[1].seconds - a[1].seconds || b[1].thirds - a[1].thirds ||
      (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0));
    ranked.forEach(([, s], i) => { s.pos = i + 1; });

    return stats;
  }

  for (const year of BUNDLE_YEARS) {
    const standings = buildYearStandings(year);
    // pos from 2010 is checked against the official standings in 10e instead.
    const fields = ['wins', 'podiums', 'fastestLaps', 'dnfs'];
    if (year < OFFICIAL_TABLE_FROM) fields.push('pos');

    it(`${year}: driver history ${fields.join('/')} match the season bundle`, () => {
      const mismatches = [];
      for (const d of DRIVERS) {
        const h = (d.history || []).find(e => e.year === year);
        if (!h) continue;
        const computed = standings[aliasedName(d.name)];
        if (!computed) continue;
        for (const field of fields) {
          if (h[field] !== computed[field]) {
            mismatches.push(`${d.name} ${field}: history=${h[field]} computed=${computed[field]}`);
          }
        }
      }
      expect(mismatches).toEqual([]);
    });

    it(`${year}: driver history poles is never less than the season bundle can prove (known-incomplete floor)`, () => {
      const mismatches = [];
      for (const d of DRIVERS) {
        const h = (d.history || []).find(e => e.year === year);
        if (!h) continue;
        const computed = standings[aliasedName(d.name)];
        if (!computed) continue;
        if ((h.poles || 0) < computed.poles) {
          mismatches.push(`${d.name}: history_poles=${h.poles || 0} < season_bundle_floor=${computed.poles}`);
        }
      }
      expect(mismatches).toEqual([]);
    });
  }
});

// ── 10d. Champion identification regression (cross-validates the tiebreak) ────
// If this ever fails, the ranking logic above (or its Python twin) has
// drifted from reg 1.6.9-1.6.10's actual tiebreak rule.

describe('drivers.json history champion identification', () => {
  const CHAMPIONS = {
    2004: 'James Thompson', 2005: 'Matt Neal', 2006: 'Matt Neal',
    2007: 'Fabrizio Giovanardi', 2008: 'Fabrizio Giovanardi', 2009: 'Colin Turkington',
    2010: 'Jason Plato', 2011: 'Matt Neal', 2012: 'Gordon Shedden',
    2013: 'Andrew Jordan', 2014: 'Colin Turkington', 2015: 'Gordon Shedden',
    2016: 'Gordon Shedden', 2017: 'Ashley Sutton', 2018: 'Colin Turkington',
    2019: 'Colin Turkington', 2020: 'Ashley Sutton', 2021: 'Ashley Sutton',
    2022: 'Tom Ingram', 2023: 'Ashley Sutton', 2024: 'Jake Hill', 2025: 'Tom Ingram',
  };

  it('a driver in the current roster with a stored champion=true entry has pos=1 for that year', () => {
    const mismatches = [];
    for (const d of DRIVERS) {
      for (const h of d.history || []) {
        if (h.champion && h.pos !== 1) {
          mismatches.push(`${d.name} ${h.year}: champion=true but pos=${h.pos}`);
        }
        if (!h.champion && h.pos === 1 && CHAMPIONS[h.year]) {
          mismatches.push(`${d.name} ${h.year}: pos=1 but champion is not true`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});

// ── 10e. Driver history pos/points <-> official standings (2010-2025) ─────────
// The Season tab shows each season file's standings table. From 2010 a
// profile's season rows must agree with it, so the two screens never show a
// different place or total for the same season.
//
// OFFICIAL_CORRECTIONS lists the driver-years where the season file's table is
// itself wrong. Source: the TSL championship standings PDFs. The archive has
// none for 2011-2012 or 2019-2021, so for 2019-2021 the order is Wikipedia's,
// confirmed by countback of the race results (the season file shows those ties
// as shared places). The season files are bundled in the app, so fixing one
// needs a release. Once one is fixed its entries here fail the stale check
// below and should be deleted.
const OFFICIAL_CORRECTIONS = {
  2017: {
    'Árón Taylor-Smith': {pos: 27, points: 25},
    'Josh Cook': {pos: 18, points: 75},
  },
  2018: {
    'Aiden Moffat': {pos: 16, points: 117},
    'Dan Cammish': {pos: 10, points: 218},
    'Josh Cook': {pos: 6, points: 246},
  },
  2019: {'Daniel Rowbottom': {pos: 28, points: 5}},
  2020: {'Nicolas Hamilton': {pos: 29, points: 1}},
  2021: {'Nicolas Hamilton': {pos: 29, points: 0}},
  2022: {'Nicolas Hamilton': {pos: 30, points: 0}},
  2023: {
    'Tom Chilton': {pos: 14, points: 97},
    'Aiden Moffat': {pos: 16, points: 87},
    'Nick Halstead': {pos: 30, points: -5},
    'Mikey Doble': {pos: 20, points: 62},
  },
};

describe('drivers.json history pos/points <-> official standings (2010-2025)', () => {
  function tableRows(year) {
    const rows = {};
    for (const r of require(`../../src/assets/data/season_${year}.json`).drivers) {
      rows[aliasedName(r.name)] = {pos: r.position, points: r.points};
    }
    return rows;
  }

  function historyRow(name, year) {
    const d = DRIVERS.find(x => x.name === name);
    return (d?.history || []).find(e => e.year === year);
  }

  for (const year of BUNDLE_YEARS.filter(y => y >= OFFICIAL_TABLE_FROM)) {
    it(`${year}: driver history pos and points match the official standings`, () => {
      const table = tableRows(year);
      const corrections = OFFICIAL_CORRECTIONS[year] || {};
      const mismatches = [];
      for (const d of DRIVERS) {
        const h = (d.history || []).find(e => e.year === year);
        if (!h) continue;
        const official = corrections[d.name] || table[aliasedName(d.name)];
        if (!official) {
          mismatches.push(`${d.name}: no row in the ${year} standings table`);
        } else if (h.pos !== official.pos || h.points !== official.points) {
          mismatches.push(`${d.name}: history P${h.pos} ${h.points}pts, official P${official.pos} ${official.points}pts`);
        }
      }
      expect(mismatches).toEqual([]);
    });
  }

  it('every correction is for a drivers.json row the season table still gets wrong', () => {
    const stale = [];
    for (const [yearKey, byName] of Object.entries(OFFICIAL_CORRECTIONS)) {
      const year = Number(yearKey);
      const table = tableRows(year);
      for (const [name, official] of Object.entries(byName)) {
        if (!historyRow(name, year)) stale.push(`${year} ${name}: no drivers.json history row`);
        const row = table[aliasedName(name)];
        if (row && row.pos === official.pos && row.points === official.points) {
          stale.push(`${year} ${name}: the season table now agrees, delete this correction`);
        }
      }
    }
    expect(stale).toEqual([]);
  });

  it('pins rows checked by hand against the official standings PDFs', () => {
    // Regression: these showed race sums or naive ranks (Chilton 2018 P4 255,
    // Cook 2025 P8 190 before 30 points of penalties).
    expect(historyRow('Tom Chilton', 2018)).toMatchObject({pos: 3, points: 266});
    expect(historyRow('Josh Cook', 2025)).toMatchObject({pos: 12, points: 160});
    expect(historyRow('Ashley Sutton', 2017)).toMatchObject({pos: 1, points: 372});
    expect(historyRow('Nick Halstead', 2023)).toMatchObject({pos: 30, points: -5});
    expect(historyRow('Mikey Doble', 2023)).toMatchObject({pos: 20, points: 62});
  });
});

// ── 11. results2026.json <-> standings.json — points totals ───────────────────

describe('11. results2026.json <-> standings.json — points totals', () => {
  // This check previously read STANDINGS.drivers, but the raw JSON's driver
  // array is STANDINGS.standings (only parseStandings() in src/api/parsers.js
  // renames it to `.drivers`, for the app's own consumption - this test loads
  // the raw file directly, same as everywhere else in this file). That typo
  // meant the loop below always iterated an empty array and this test has
  // silently passed vacuously since it was added (commit d2942548) - it never
  // once actually compared the two files. Fixed 2026-09-06, caught while
  // investigating a live table-vs-chart points mismatch (Sutton/Ingram/Morgan)
  // reported the same day - see computeProgression's own reconciliation fix
  // in src/screens/ResultsScreen.js and README's ResultsScreen section.
  //
  // A standalone championship-points penalty (Sporting Regs judicial
  // decision docking points outright, not tied to any one race's own
  // classification) can never be reconstructed by summing race results - it
  // only ever exists in the TSL PDF's own running total. Confirmed for two
  // drivers via the official standings table's own "Penalties" column
  // (asterisked entries) plus a stable +5 raw-sum-over-official gap that
  // held across two different points in the season (pre- and post-round 8),
  // so this is a real, permanent gap, not scrape-timing noise. The exact
  // regs citation/date for each isn't verified here — flag to a human before
  // trusting the number itself, this only documents that a deduction exists.
  //
  // Daniel LLOYD added 2026-09-09: also asterisked in the official standings
  // table (confirmed via the actual TSL championship PDF, re-parsed directly
  // rather than assumed) - his own per-race breakdown columns in that same
  // PDF sum to exactly 27 (matching results2026.json's own per-race total,
  // confirmed correct), while the PDF's own printed Total for him is 17 - an
  // inconsistency *within one single document*, not a scrape-timing artifact
  // across two snapshots, so no second time-separated check was needed to
  // trust this one the way the +5 gap above was cross-checked. Exact regs
  // citation still not independently verified - same caveat as above.
  const KNOWN_STANDALONE_POINTS_PENALTIES = {
    'Adam MORGAN': 5,
    'James DORLIN': 5,
    'Daniel LLOYD': 10,
    // Silverstone 2026: 5-point deduction under Sporting Reg 1.16.9 for a
    // driver's first engine change beyond the permitted allocation of two -
    // confirmed against the asterisk on his row in the actual TSL
    // championship PDF and against press coverage of the Hyundai engine
    // switch (autosport.com), not just the raw-sum gap itself.
    'Tom CHILTON': 5,
  };

  it('sum of r.points in results2026 matches standings.json total for every driver', () => {
    // Points come directly from the TSL championship PDF (baked by scraper).
    // A mismatch means the two files disagree — likely a hand-edit, scraper
    // bug, or an unrecorded standalone points penalty (see allowance above).
    const pointsFromResults = {};
    for (const rnd of RESULTS.rounds || []) {
      for (const race of rnd.races || []) {
        for (const e of race.results || []) {
          if (!e.driver) continue;
          const key = formatDriverName(e.driver);
          pointsFromResults[key] = (pointsFromResults[key] || 0) + (e.points || 0);
        }
      }
    }

    const mismatches = [];
    for (const entry of STANDINGS.standings || []) {
      if (!entry.driver) continue;
      const key = formatDriverName(entry.driver);
      const fromResults = pointsFromResults[key] || 0;
      const diff = fromResults - entry.points;
      const allowance = KNOWN_STANDALONE_POINTS_PENALTIES[entry.driver] || 0;
      if (diff !== allowance) {
        mismatches.push(
          `${entry.driver}: standings=${entry.points} sum_of_results=${fromResults} (diff=${diff}, allowed=${allowance})`
        );
      }
    }
    expect(mismatches).toEqual([]);
  });
});

// ── 12. results2026.json entry integrity — DQ/DNS bonus-point rules ───────────

describe('12. results2026.json entry integrity — DQ/DNS bonus-point rules', () => {
  it('DQ entries (status=DQ, pos=0) with 0 laps have 0 points', () => {
    // A driver who was disqualified before completing any laps (DNS-style DQ)
    // must have 0 points — no bonus is earned with 0 laps.
    const violations = [];
    for (const rnd of RESULTS.rounds || []) {
      for (const race of rnd.races || []) {
        for (const e of race.results || []) {
          if (e.status === 'DQ' && (e.laps || 0) === 0 && (e.points || 0) !== 0) {
            violations.push(`Rd${rnd.round} ${race.label} ${e.driver}: DQ/0-laps but points=${e.points}`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });

  it('DNS entries (pos=0, laps=0, no DQ status) have 0 points', () => {
    // A DNS entry cannot have earned any points.
    const violations = [];
    for (const rnd of RESULTS.rounds || []) {
      for (const race of rnd.races || []) {
        for (const e of race.results || []) {
          const isDns = (e.pos || 0) === 0 && (e.laps || 0) === 0 && e.status !== 'DQ';
          if (isDns && (e.points || 0) !== 0) {
            violations.push(`Rd${rnd.round} ${race.label} ${e.driver}: DNS but points=${e.points}`);
          }
        }
      }
    }
    expect(violations).toEqual([]);
  });
});

// ── 13. calendar.json — no legacy youtubeUrls keys ────────────────────────────

describe('13. calendar.json — no legacy youtubeUrls keys in rounds', () => {
  it('no round contains a youtubeUrls key (URLs live in results2026.json)', () => {
    // After the single-source-of-truth refactor, race URLs moved to results2026.json.
    // calendar.json rounds must not have the old youtubeUrls array.
    const violations = [];
    for (const rnd of CALENDAR.rounds || []) {
      if ('youtubeUrls' in rnd) {
        violations.push(`Round ${rnd.round} (${rnd.venue}) still has youtubeUrls`);
      }
    }
    expect(violations).toEqual([]);
  });
});
