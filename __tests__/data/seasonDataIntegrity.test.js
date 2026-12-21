/**
 * Season data integrity tests.
 *
 * Cross-validates that the standings data (Drivers tab) and race results
 * (Table tab) are internally consistent for every bundled season 2004–2025.
 *
 * Checks:
 *   - Win counts in standings === P1 finishes in race results
 *   - 2nd place counts in standings === P2 finishes in race results
 *   - 3rd place counts in standings === P3 finishes in race results
 *   - Points totals match within a known tolerance (bonus points FL/lead/pole
 *     may not be captured in old results data; DSQs cause post-race reductions)
 *
 * Known legitimate deviations are listed in KNOWN_POINTS_GAPS.
 */

const SEASONS = [
  2004, 2005, 2006, 2007, 2008, 2009, 2010, 2011, 2012, 2013,
  2014, 2015, 2016, 2017, 2018, 2019, 2020, 2021, 2022, 2023,
  2024, 2025,
];

// Races that score championship points
const RACE_LABELS = new Set(['Qualifying Race', 'Race 1', 'Race 2', 'Race 3']);

// Known legitimate gaps between standings points and results points:
//   Positive diff = standings > results (bonus points not in results JSON)
//   Negative diff = standings < results (DSQ/penalty applied post-race)
// Format: { year_driverNorm: allowedDiff }
const KNOWN_POINTS_GAPS = {
  // 2018: race results data under-counts bonus points (FL/lead/pole) for several drivers
  // Official standings figures are correct; results JSON is missing some bonus-point entries
  '2018_colin turkington': 10,   // 304 standings vs 294 results
  '2018_tom ingram': 15,         // 292 standings vs 277 results
  '2018_tom chilton': 11,        // 266 standings vs 255 results
  '2018_josh cook': 11,          // 246 standings vs 235 results
  '2018_daniel lloyd': 7,        // 87 standings vs 80 results
  '2018_bobby thompson': 6,      // 23 standings vs 17 results
  // 2023: Tom Chilton had post-race DSQ that reduced his official points below results total
  '2023_tom chilton': -5,        // 97 standings vs 102 results
  // 2024: Aiden Moffat had post-race penalty reducing official points below results total
  '2024_aiden moffat': -5,       // 138 standings vs 143 results
  // 2025 post-race penalties
  '2025_josh cook': -30,
  '2025_árón taylor-smith': -15,
  '2025_mikey doble': -5,
  // Since 2026-12-20 the 2010-2025 standings tables are the official TSL
  // championship standings (Post Race Docs/Chapionship points + TSL ptstrg
  // PDFs). Each official total equals its PDF race cells minus penalties.
  // Post-race penalties (PDF marks each with *):
  '2014_daniel welch': -40,     // -40 standings vs 0 results
  '2016_matt simpson': -6,      // 1 standings vs 7 results
  '2017_josh cook': -9,         // 75 standings vs 84 results
  '2023_bobby thompson': -30,   // 74 standings vs 104 results
  '2023_george gamble': -15,    // 50 standings vs 65 results
  '2023_nick halstead': -15,    // -5 standings vs 10 results
  '2023_jade edwards': -5,      // -5 standings vs 0 results
  // 2018: the PDF's race cells add up to the official total but the results
  // JSON is short (same fault as the 2018 entries above)
  '2018_andrew jordan': 13,     // 247 standings vs 234 results
  '2018_jack goff': 20,         // 228 standings vs 208 results
  '2018_matt neal': 22,         // 223 standings vs 201 results
  '2018_matt simpson': 8,       // 120 standings vs 112 results
  '2018_ollie jackson': 5,      // 59 standings vs 54 results
  // Small bonus-point rounding in older seasons — allow ±3
};
const POINTS_TOLERANCE = 3; // FL+lead+pole = max 3 bonus pts per race

function normName(s) {
  return (s || '').toLowerCase().trim().replace(/\s+/g, ' ');
}

// Build per-driver stats by summing across all scoring race results
function buildFromResults(rounds) {
  const map = {};
  for (const round of rounds) {
    for (const race of round.races || []) {
      if (!RACE_LABELS.has(race.label)) continue;
      for (const d of race.results || []) {
        if (!d.driver) continue;
        const key = normName(d.driver);
        if (!map[key]) map[key] = {points: 0, wins: 0, seconds: 0, thirds: 0};
        map[key].points += d.points || 0;
        if (d.pos === 1) map[key].wins++;
        if (d.pos === 2) map[key].seconds++;
        if (d.pos === 3) map[key].thirds++;
      }
    }
  }
  return map;
}

describe('Season data integrity', () => {
  for (const year of SEASONS) {
    describe(`${year} season`, () => {
      let season;
      let fromResults;

      beforeAll(() => {
        season = require(`../../src/assets/data/season_${year}.json`);
        fromResults = buildFromResults(season.rounds);
      });

      it('has standings and rounds data', () => {
        expect(season.drivers).toBeDefined();
        expect(season.drivers.length).toBeGreaterThan(0);
        expect(season.rounds).toBeDefined();
        expect(season.rounds.length).toBeGreaterThan(0);
      });

      it('win counts in standings match P1 finishes in race results', () => {
        const mismatches = [];
        for (const driver of season.drivers) {
          if (driver.wins === undefined) continue;
          const key = normName(driver.name);
          const computed = fromResults[key]?.wins ?? 0;
          if (computed !== driver.wins) {
            mismatches.push(
              `${driver.name}: standings_wins=${driver.wins}, result_p1s=${computed}`,
            );
          }
        }
        expect(mismatches).toEqual([]);
      });

      it('2nd place counts in standings match P2 finishes in race results', () => {
        const mismatches = [];
        for (const driver of season.drivers) {
          if (driver.seconds === undefined) continue;
          const key = normName(driver.name);
          const computed = fromResults[key]?.seconds ?? 0;
          if (computed !== driver.seconds) {
            mismatches.push(
              `${driver.name}: standings_2nds=${driver.seconds}, result_p2s=${computed}`,
            );
          }
        }
        expect(mismatches).toEqual([]);
      });

      it('3rd place counts in standings match P3 finishes in race results', () => {
        const mismatches = [];
        for (const driver of season.drivers) {
          if (driver.thirds === undefined) continue;
          const key = normName(driver.name);
          const computed = fromResults[key]?.thirds ?? 0;
          if (computed !== driver.thirds) {
            mismatches.push(
              `${driver.name}: standings_3rds=${driver.thirds}, result_p3s=${computed}`,
            );
          }
        }
        expect(mismatches).toEqual([]);
      });

      it('points totals are within tolerance (accounting for bonus pts and known DSQ gaps)', () => {
        const unexplained = [];
        for (const driver of season.drivers) {
          const key = normName(driver.name);
          const computed = fromResults[key]?.points ?? 0;
          const diff = driver.points - computed; // positive = standings higher
          const knownGap = KNOWN_POINTS_GAPS[`${year}_${key}`];

          if (knownGap !== undefined) {
            // Known deviation — must match exactly
            if (diff !== knownGap) {
              unexplained.push(
                `${driver.name}: expected known gap of ${knownGap} but got ${diff}`,
              );
            }
          } else if (Math.abs(diff) > POINTS_TOLERANCE) {
            // Unexplained gap — real data inconsistency
            unexplained.push(
              `${driver.name}: standings=${driver.points}, results=${computed} (diff ${diff}, exceeds tolerance ±${POINTS_TOLERANCE})`,
            );
          }
        }
        expect(unexplained).toEqual([]);
      });
    });
  }

  // The 2004-2025 standings tables are the official championship standings,
  // fixed 2026-12-20 from the PDFs (local Post Race Docs/Chapionship points,
  // plus TSL's own ptstrg files for 2011-2012 and 2019-2021, where the local
  // copies are other series). Before that several seasons ranked by summed
  // race points (no penalties), shared tied places, skipped 0-point entrants
  // or listed two drivers TSL leaves out.
  describe('official standings tables (2004-2025)', () => {
    const OFFICIAL_ROWS = {
      2004: 27, 2005: 18, 2006: 29, 2007: 33, 2008: 26, 2009: 28,
      2010: 29, 2011: 34, 2012: 28, 2013: 40, 2014: 32, 2015: 38, 2016: 35, 2017: 37,
      2018: 41, 2019: 32, 2020: 36, 2021: 35, 2022: 32, 2023: 31, 2024: 22, 2025: 29,
    };
    const row = (year, name) =>
      require(`../../src/assets/data/season_${year}.json`).drivers.find(d => d.name === name);

    for (const [yearKey, count] of Object.entries(OFFICIAL_ROWS)) {
      it(`${yearKey}: ${count} rows, places 1-${count} with no shared place, totals in order`, () => {
        const drivers = require(`../../src/assets/data/season_${yearKey}.json`).drivers;
        expect(drivers.map(d => d.position)).toEqual(Array.from({length: count}, (_, i) => i + 1));
        for (let i = 1; i < drivers.length; i++) {
          expect({driver: drivers[i].name, ok: drivers[i].points <= drivers[i - 1].points})
            .toEqual({driver: drivers[i].name, ok: true});
        }
      });
    }

    it('pins rows checked by hand against the PDFs', () => {
      expect(row(2018, 'Andrew Jordan')).toMatchObject({position: 5, points: 247});
      expect(row(2018, 'Matt Neal')).toMatchObject({position: 9, points: 223});
      expect(row(2018, 'Dan Cammish')).toMatchObject({position: 10, points: 218});
      expect(row(2014, 'Daniel Welch')).toMatchObject({position: 32, points: -40});
      expect(row(2023, 'Bobby Thompson')).toMatchObject({position: 17, points: 74});
      expect(row(2021, 'Nicolas Hamilton')).toMatchObject({position: 30, points: 0});
      expect(row(2011, 'David Pinkney')).toMatchObject({position: 26, team: 'Rob Austin Racing'});
      expect(row(2009, 'Tom Chilton')).toMatchObject({position: 13, points: 55});
      expect(row(2007, 'Alan Taylor')).toMatchObject({cls: 'I'});
      expect(row(2008, 'Erkut Kizilirmak')).toMatchObject({cls: 'I'});
      expect(row(2004, 'Farique Hairuman')).toMatchObject({position: 23, points: 0, team: 'Team PSP'});
      // Raced but not classified by TSL, so no place in the table
      expect(row(2015, 'Jake Hill')).toBeUndefined();
      expect(row(2016, 'Andy Neate')).toBeUndefined();
    });
  });

  // Team names come from the entrant column of the TSL timing book for each
  // round (local archive, Post Race Docs/Full timings). Before 2026-12-17 the
  // 2014-2023 archives carried the car model in the team field and most
  // seasons carried shortened or wrong-year names. 2004-2009 books are MST
  // timing and print no entrant, so those seasons are not covered here.
  describe('team names', () => {
    const CAR_MODELS = new Set([
      'Alfa Romeo Giulietta', 'Audi A4', 'Audi S3 Saloon', 'BMW 125i M Sport',
      'BMW 330e M Sport', 'BMW 330i M Sport', 'Chevrolet Cruze 4dr',
      'Chevrolet Cruze 5dr', 'Cupra Leon', 'Ford Focus RS', 'Ford Focus ST MK.III',
      'Ford Focus ST Mk 4', 'Honda Civic', 'Honda Civic Tourer', 'Honda Civic Type R',
      'Hyundai i30N', 'Infiniti Q50', 'Mercedes-Benz A-Class', 'Proton Persona',
      'Subaru Levorg GT', 'Toyota Avensis', 'Toyota Corolla GR Sport',
      'Vauxhall Astra', 'Vauxhall Insignia', 'Volkswagen CC',
    ]);
    const TSL_SEASONS = SEASONS.filter(y => y >= 2010);

    // Every {team} value in a document, with the driver it belongs to.
    function teamValues(doc) {
      const out = [];
      const walk = o => {
        if (Array.isArray(o)) {
          o.forEach(walk);
        } else if (o && typeof o === 'object') {
          for (const [k, v] of Object.entries(o)) {
            if (k === 'team') out.push({team: v, driver: o.driver || o.name});
            else walk(v);
          }
        }
      };
      walk(doc);
      return out;
    }

    for (const year of TSL_SEASONS) {
      it(`${year}: no car model stands in for a team name (bundled + GitHub copy)`, () => {
        const docs = [
          require(`../../src/assets/data/season_${year}.json`),
          require(`../../data/results${year}.json`),
        ];
        const bad = docs.flatMap(teamValues).filter(v => CAR_MODELS.has(v.team));
        expect(bad).toEqual([]);
      });

      it(`${year}: every driver in the standings has a team`, () => {
        const season = require(`../../src/assets/data/season_${year}.json`);
        expect(season.drivers.filter(d => !d.team).map(d => d.name)).toEqual([]);
      });
    }

    it('no team name contains a line break (any season)', () => {
      for (const year of SEASONS) {
        const season = require(`../../src/assets/data/season_${year}.json`);
        const names = [
          ...teamValues(season).map(v => v.team),
          ...(season.teams || []).map(t => t.name),
        ];
        expect(names.filter(n => /[\r\n]/.test(n || ''))).toEqual([]);
      }
    });

    it('2025: Nicolas Hamilton is "Powder Monkey Brewing Co with Esidock" everywhere', () => {
      for (const doc of [
        require('../../src/assets/data/season_2025.json'),
        require('../../data/results2025.json'),
      ]) {
        const teams = new Set(teamValues(doc)
          .filter(v => normName(v.driver) === 'nicolas hamilton')
          .map(v => v.team));
        expect([...teams]).toEqual(['Powder Monkey Brewing Co with Esidock']);
      }
    });

    it('drivers.json career history: every team is set, single-line, plain-spaced', () => {
      const {drivers} = require('../../data/drivers.json');
      const bad = drivers.flatMap(d => (d.history || [])
        .filter(h => !(h.team || '').trim() || /[ \r\n\t]/.test(h.team))
        .map(h => `${d.name} ${h.year}: ${JSON.stringify(h.team)}`));
      expect(bad).toEqual([]);
    });

    it('drivers.json career history: Nicolas Hamilton 2025 matches the season archive', () => {
      const {drivers} = require('../../data/drivers.json');
      const h = drivers.find(d => normName(d.name) === 'nicolas hamilton')
        .history.find(e => e.year === 2025);
      expect(h.team).toBe('Powder Monkey Brewing Co with Esidock');
    });

    it('2018: Colin Turkington is "Team BMW", not a car model or another year\'s team', () => {
      const season = require('../../src/assets/data/season_2018.json');
      expect(season.drivers.find(d => normName(d.name) === 'colin turkington').team).toBe('Team BMW');
    });

    it('2025: Josh Cook keeps his mid-season move (One Motorsport, then Toyota from round 8)', () => {
      const season = require('../../src/assets/data/season_2025.json');
      const teamIn = n => season.rounds.find(r => r.round === n).races[0].results
        .find(x => normName(x.driver) === 'josh cook').team;
      expect(teamIn(1)).toBe('One Motorsport');
      expect(teamIn(8)).toBe('Toyota Gazoo Racing UK with IAA');
      expect(season.drivers.find(d => normName(d.name) === 'josh cook').team)
        .toBe('Toyota Gazoo Racing UK with IAA');
    });
  });

  // The archives used to list every driver of the season in every race, with
  // a `pos: 0` row for anyone not entered that weekend, which the app drew as
  // a DNF and counted as a start. Since 2026-12-20 a race only lists drivers
  // printed in its TSL book classification (2010-2025, see
  // tools/scraper/archive/padding_rows/). 2004-2009 are left as they were.
  describe('race entries', () => {
    const raceRows = season => season.rounds.flatMap(r => r.races
      .filter(race => ['Race 1', 'Race 2', 'Race 3'].includes(race.label))
      .map(race => ({round: r.round, label: race.label, results: race.results})));

    it('no race lists every driver who raced that season (the padding signature)', () => {
      const padded = [];
      for (const year of SEASONS) {
        const races = raceRows(require(`../../src/assets/data/season_${year}.json`));
        const everyone = new Set(races.flatMap(r => r.results.map(x => x.driver)));
        for (const r of races) {
          if (new Set(r.results.map(x => x.driver)).size === everyone.size) {
            padded.push(`${year} R${r.round} ${r.label}`);
          }
        }
      }
      expect(padded).toEqual([]);
    });

    it('2013-2025: classified rows come first in finishing order with no shared place', () => {
      // the Leaderboard tab draws rows in array order
      const bad = [];
      for (const year of SEASONS.filter(y => y >= 2013)) {
        for (const r of raceRows(require(`../../src/assets/data/season_${year}.json`))) {
          const pos = r.results.map(x => x.pos || 0);
          const firstOut = pos.indexOf(0);
          const placed = firstOut === -1 ? pos : pos.slice(0, firstOut);
          const sorted = placed.every((p, i) => i === 0 || p > placed[i - 1]);
          const tailClean = firstOut === -1 || pos.slice(firstOut).every(p => p === 0);
          if (!sorted || !tailClean) bad.push(`${year} R${r.round} ${r.label}`);
        }
      }
      expect(bad).toEqual([]);
    });

    it('2025 Brands Hatch GP Race 1: 21 finishers plus Daryl DeLeon, no absent drivers', () => {
      const season = require('../../src/assets/data/season_2025.json');
      const race = season.rounds.find(r => r.round === 10).races.find(x => x.label === 'Race 1');
      expect(race.results).toHaveLength(22);
      expect(race.results.filter(x => !x.pos).map(x => x.driver)).toEqual(['Daryl DeLeon']);
      const names = race.results.map(x => normName(x.driver));
      expect(names).not.toContain('stephen jelley');
      expect(names).not.toContain('finn leslie');
    });

    it('driverStats no longer counts weekends a driver missed as DNFs', () => {
      const stat = (year, name) => require(`../../src/assets/data/season_${year}.json`)
        .driverStats.find(s => normName(s.driver) === name);
      expect(stat(2025, 'finn leslie')).toMatchObject({races: 3, dnfs: 0});
      expect(stat(2025, 'ryan bensley')).toMatchObject({races: 3, dnfs: 0});
      expect(stat(2015, 'andy wilmot')).toMatchObject({races: 10, dnfs: 5});
    });

    it('driverStats never has more DNFs than races', () => {
      const bad = [];
      for (const year of SEASONS) {
        for (const s of require(`../../src/assets/data/season_${year}.json`).driverStats) {
          if (s.dnfs > s.races) bad.push(`${year} ${s.driver}: ${s.dnfs}/${s.races}`);
        }
      }
      expect(bad).toEqual([]);
    });

    it('finishers the archive had lost keep their book place (2013 Donington Race 1)', () => {
      const season = require('../../src/assets/data/season_2013.json');
      const race = season.rounds.find(r => r.round === 2).races.find(x => x.label === 'Race 1');
      const girling = race.results.find(x => normName(x.driver) === 'joe girling');
      expect(girling.pos).toBe(21);
    });

    // Fake finishes: rows that gave a place to a driver the book has as not
    // classified, with the cars behind one place too low (fixed 2026-12-20 by
    // tools/scraper/archive/padding_rows/fake_finishes.py, outside the points only)
    describe('fake finishes', () => {
      const raceOf = (file, round, label) => require(file).rounds
        .find(r => r.round === round).races.find(x => x.label === label).results;
      const posOf = (results, name) => results.find(x => normName(x.driver) === name).pos;

      it('2018 Silverstone Race 3 duplicate P23: Ollie Jackson retired, Sam Smelt keeps P23', () => {
        const race = raceOf('../../src/assets/data/season_2018.json', 9, 'Race 3');
        expect(posOf(race, 'ollie jackson')).toBe(0);
        expect(posOf(race, 'sam smelt')).toBe(23);
      });

      it('2018 R4 Race 2: Bobby Thompson retired, Josh Cook moves up to P26', () => {
        const race = raceOf('../../src/assets/data/season_2018.json', 4, 'Race 2');
        expect(posOf(race, 'bobby thompson')).toBe(0);
        expect(posOf(race, 'josh cook')).toBe(26);
      });

      it('2021 R9 Race 3: Senna Proctor retired, Parfitt ahead of Mitchell (both copies)', () => {
        for (const file of ['../../src/assets/data/season_2021.json', '../../data/results2021.json']) {
          const race = raceOf(file, 9, 'Race 3');
          expect(posOf(race, 'senna proctor')).toBe(0);
        }
        const race = raceOf('../../src/assets/data/season_2021.json', 9, 'Race 3');
        expect(posOf(race, 'rick parfitt jr.')).toBe(21);
        expect(posOf(race, 'jack mitchell')).toBe(22);
      });

      it('2025 website copy: excluded or unclassified drivers have no place', () => {
        expect(posOf(raceOf('../../data/results2025.json', 5, 'Race 2'), 'charles rainford')).toBe(0);
        const r7 = raceOf('../../data/results2025.json', 7, 'Race 1');
        expect(posOf(r7, 'nicolas hamilton')).toBe(0);
        expect(posOf(r7, 'nick halstead')).toBe(0);
      });
    });
  });

  // data/results{year}.json is what the website reads for past seasons. Its
  // race rows had lost most non-finishers and the bonus points. Since
  // 2026-12-20 (tools/scraper/archive/padding_rows/website_copies.py) every
  // 2013-2025 race matches the bundled season on places and points. The
  // website keeps its own spelling ("Nic Hamilton").
  describe('website copies', () => {
    const WEB_YEARS = SEASONS.filter(y => y >= 2013);
    const ALIASES = {arontaylorsmith: ['aronsmith'], olliejackson: ['oliverjackson']};
    const flat = s => (s || '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
      .toLowerCase().replace(/\s+jr\.?$/, '');
    const key = s => flat(s).replace(/[^a-z]/g, '');
    const split = s => {
      const parts = flat(s).trim().split(/\s+/);
      return [key(parts[0]), key(parts.slice(1).join(' '))];
    };
    const sameDriver = (a, b) => {
      const [ka, kb] = [key(a), key(b)];
      if (ka === kb || (ALIASES[ka] || []).includes(kb) || (ALIASES[kb] || []).includes(ka)) return true;
      const [fa, sa] = split(a);
      const [fb, sb] = split(b);
      return !!sa && sa === sb && (fa.startsWith(fb) || fb.startsWith(fa));
    };
    const racesOf = doc => doc.rounds.flatMap(r => r.races
      .filter(x => ['Race 1', 'Race 2', 'Race 3'].includes(x.label))
      .map(x => ({id: `${r.round} ${x.label}`, rows: x.results})));

    for (const year of WEB_YEARS) {
      it(`${year}: every race matches the bundled season on places and points`, () => {
        const web = new Map(racesOf(require(`../../data/results${year}.json`)).map(r => [r.id, r.rows]));
        const bad = [];
        for (const race of racesOf(require(`../../src/assets/data/season_${year}.json`))) {
          const rows = web.get(race.id) || [];
          for (const s of race.rows) {
            const w = rows.find(x => sameDriver(x.driver, s.driver));
            if (!w || w.pos !== s.pos || w.points !== s.points) {
              bad.push(`${race.id} ${s.driver}: ${w ? `P${w.pos} ${w.points}pts` : 'missing'} vs P${s.pos} ${s.points}pts`);
            }
          }
          for (const w of rows) {
            if (!race.rows.some(s => sameDriver(s.driver, w.driver))) {
              bad.push(`${race.id} ${w.driver}: not in the bundled season`);
            }
          }
        }
        expect(bad).toEqual([]);
      });

      it(`${year}: no race repeats a driver or a place and car numbers stay unique`, () => {
        const bad = [];
        for (const race of racesOf(require(`../../data/results${year}.json`))) {
          const places = race.rows.filter(x => x.pos).map(x => x.pos);
          const nos = race.rows.map(x => x.no);
          const drivers = race.rows.map(x => x.driver);
          if (new Set(places).size !== places.length) bad.push(`${race.id}: place`);
          if (nos.some(n => !n) || new Set(nos).size !== nos.length) bad.push(`${race.id}: car number`);
          if (drivers.some((d, i) => drivers.slice(0, i).some(e => sameDriver(d, e)))) bad.push(`${race.id}: driver`);
        }
        expect(bad).toEqual([]);
      });
    }

    it('2021 Croft Race 1: Rory Butcher is P19 with no points (was a copy of P9)', () => {
      const race = require('../../data/results2021.json').rounds.find(r => r.round === 7)
        .races.find(x => x.label === 'Race 1').results;
      expect(race.find(x => x.driver === 'Rory Butcher')).toMatchObject({pos: 19, points: 0});
    });

    it('2025: race points add up to the official totals (no 25-20-16 scale)', () => {
      const total = name => require('../../data/results2025.json').rounds
        .flatMap(r => r.races).flatMap(x => x.results)
        .filter(x => x.driver === name).reduce((a, x) => a + x.points, 0);
      expect(total('Tom Ingram')).toBe(462);
    });

    // 2009-2012 can't follow the bundled seasons (they mix class results and
    // class points into the races), so the rows the website copies lacked were
    // filled from the TSL books on 2026-12-20
    // (tools/scraper/archive/padding_rows/website_copies_fill.py).
    describe('2009-2012 (filled from the TSL books)', () => {
      const BOOK_YEARS = [2009, 2010, 2011, 2012];
      const raceOf = (year, round, label) => require(`../../data/results${year}.json`).rounds
        .find(r => r.round === round).races.find(x => x.label === label).results;
      const rowOf = (year, round, label, name) => raceOf(year, round, label).find(x => sameDriver(x.driver, name));

      for (const year of BOOK_YEARS) {
        it(`${year}: race points add up to every driver's official total`, () => {
          const totals = {};
          for (const race of racesOf(require(`../../data/results${year}.json`))) {
            for (const x of race.rows) totals[key(x.driver)] = (totals[key(x.driver)] || 0) + (x.points || 0);
          }
          const standings = require(`../../src/assets/data/season_${year}.json`).drivers;
          const bad = standings
            .map(d => [d.name, d.points, Object.entries(totals)
              .filter(([k]) => k === key(d.name) || sameDriver(k, d.name)).reduce((a, [, v]) => a + v, 0)])
            .filter(([, official, got]) => official !== got)
            .map(([name, official, got]) => `${name}: ${got} vs ${official}`);
          expect(bad).toEqual([]);
        });

        it(`${year}: places run 1 to N with no gap, then the non-finishers`, () => {
          const bad = [];
          for (const race of racesOf(require(`../../data/results${year}.json`))) {
            const pos = race.rows.map(x => x.pos || 0);
            const firstOut = pos.indexOf(0) === -1 ? pos.length : pos.indexOf(0);
            const placed = pos.slice(0, firstOut);
            if (placed.some((p, i) => p !== i + 1) || pos.slice(firstOut).some(p => p)) bad.push(race.id);
          }
          expect(bad).toEqual([]);
        });

        it(`${year}: no race repeats a driver or a place and every row has a number and a team`, () => {
          const bad = [];
          for (const race of racesOf(require(`../../data/results${year}.json`))) {
            const nos = race.rows.map(x => x.no);
            const drivers = race.rows.map(x => x.driver);
            if (nos.some(n => !n) || new Set(nos).size !== nos.length) bad.push(`${race.id}: car number`);
            if (drivers.some((d, i) => drivers.slice(0, i).some(e => sameDriver(d, e)))) bad.push(`${race.id}: driver`);
            if (race.rows.some(x => !x.team)) bad.push(`${race.id}: team`);
          }
          expect(bad).toEqual([]);
        });
      }

      it('2010 Brands Hatch Race 1: the privateers outside the points are back', () => {
        expect(raceOf(2010, 3, 'Race 1')).toHaveLength(22);
        expect(rowOf(2010, 3, 'Race 1', 'Matthew Hamilton')).toMatchObject({pos: 12, no: 98, points: 0});
        expect(rowOf(2010, 3, 'Race 1', 'Lea Wood')).toMatchObject({pos: 13, no: 43, gap: '+46.011'});
        expect(rowOf(2010, 3, 'Race 1', 'Martin Depper')).toMatchObject({pos: 15, no: 30, gap: '+105.748'});
        expect(rowOf(2010, 3, 'Race 1', 'Arthur Forster')).toMatchObject({pos: 0, laps: 15, gap: '+3 Laps'});
      });

      it('2009 Thruxton Race 3 follows the amended classification: Johnson P13, Bell P14', () => {
        expect(rowOf(2009, 2, 'Race 3', 'Martin Johnson')).toMatchObject({pos: 13, no: 63, points: 0});
        expect(rowOf(2009, 2, 'Race 3', 'Martyn Bell')).toMatchObject({pos: 14, gap: '+28.918', points: 0});
      });

      it('2011 Brands Hatch Race 3: Newsham P11, no empty place', () => {
        expect(rowOf(2011, 9, 'Race 3', 'Dave Newsham')).toMatchObject({pos: 11, points: 0});
        expect(rowOf(2011, 9, 'Race 3', 'Liam Griffin')).toMatchObject({pos: 15, points: 0});
      });

      it('2009 Brands Hatch Race 3: Matt Hamilton P13 and John George retired, with their book teams', () => {
        // the book's entrant column cuts this to "TH Motorsport with Inten"
        expect(rowOf(2009, 10, 'Race 3', 'Matt Hamilton'))
          .toMatchObject({pos: 13, no: 98, team: 'TH Motorsport'});
        expect(rowOf(2009, 10, 'Race 3', 'John George'))
          .toMatchObject({pos: 0, no: 50, team: 'TH Motorsport Racing with JAG', laps: 0});
      });

      it('2012 Brands Hatch Race 1: P16-P18 and the non-finishers are back', () => {
        expect(rowOf(2012, 1, 'Race 1', 'Tony Hughes')).toMatchObject({pos: 16, no: 50, points: 0});
        expect(rowOf(2012, 1, 'Race 1', 'Tony Gilham')).toMatchObject({pos: 18, laps: 25, gap: '+2 Laps'});
        expect(rowOf(2012, 1, 'Race 1', 'Aron Taylor-Smith')).toMatchObject({pos: 0, no: 5, laps: 14, gap: '+13 Laps'});
      });

      // Rows that read as a retirement on 0 laps for drivers who never started:
      // the book's classification doesn't print them and the car is on no lap
      // of the lap chart. Removed from both copies on 2026-12-20
      // (tools/scraper/archive/padding_rows/non_starters.py).
      describe('non-starters', () => {
        const BOTH = y => [`../../src/assets/data/season_${y}.json`, `../../data/results${y}.json`];
        const rowIn = (file, round, label, name) => require(file).rounds.find(r => r.round === round)
          .races.find(x => x.label === label).results.find(x => sameDriver(x.driver, name));
        const GONE = [
          [2009, 3, 'Race 2', 'Stephen Jelley'], // Donington: not on the grid after his Race 1 retirement
          [2009, 5, 'Race 2', 'Tom Chilton'], // Croft: on the grid (row 9), never started
          [2009, 5, 'Race 2', 'Dan Eaves'],
          [2009, 5, 'Race 3', 'Mat Jackson'], // Croft: "Cars 2 & 17 withdrawn"
          [2009, 5, 'Race 3', 'Harry Vaulkhard'],
          [2009, 7, 'Race 1', 'James Nash'], // Knockhill: not at the round
          [2009, 10, 'Race 3', 'Martin Johnson'],
          [2010, 10, 'Race 2', 'Martin Johnson'],
        ];
        for (const [year, round, label, name] of GONE) {
          it(`${year} R${round} ${label}: ${name} has no row in either copy`, () => {
            for (const file of BOTH(year)) expect(rowIn(file, round, label, name)).toBeUndefined();
          });
        }

        it('2012 Brands Hatch Race 3: Nick Foster retired on 0 laps before the red flag (both copies)', () => {
          for (const file of BOTH(2012)) {
            expect(rowIn(file, 1, 'Race 3', 'Nick Foster')).toMatchObject({pos: 0, no: 18, laps: 0, gap: '+20 Laps', bestLap: ''});
          }
        });
      });
    });

    // The bundled 2009-2011 races mixed in another classification. In 2009
    // 11th-15th scored 5-4-3-2-1 (the 2012+ scale) and in 2010-2011 the
    // part-season drivers' rows sat in the wrong rounds with points the
    // standings never gave them. 2012 kept its points but held other races'
    // laps in the red-flagged Brands Hatch Indy Race 3. On 2026-12-20 they
    // took the book-checked website copies' rows
    // (tools/scraper/archive/padding_rows/season_rows_from_web.py).
    describe('2009-2012 bundled races (from the book-checked website copies)', () => {
      const FIELDS = ['driver', 'pos', 'no', 'team', 'laps', 'time', 'gap', 'bestLap', 'points', 'fl', 'p'];
      const YEARS = [2009, 2010, 2011, 2012];
      const SCORED = {2009: 10, 2010: 10, 2011: 10, 2012: 15}; // places that score
      const bundledOf = y => require(`../../src/assets/data/season_${y}.json`);
      const bundled = () => bundledOf(2009);
      const rowIn = (doc, round, label, name) => doc.rounds.find(r => r.round === round)
        .races.find(x => x.label === label).results.find(x => x.driver === name);
      const rowOf = (round, label, name) => rowIn(bundled(), round, label, name);

      for (const year of YEARS) {
        it(`${year}: every race equals the website copy row for row`, () => {
          const web = new Map(racesOf(require(`../../data/results${year}.json`)).map(r => [r.id, r.rows]));
          const pick = rows => rows.map(x => FIELDS.map(f => x[f]));
          const bad = racesOf(bundledOf(year))
            .filter(race => JSON.stringify(pick(race.rows)) !== JSON.stringify(pick(web.get(race.id) || [])))
            .map(race => race.id);
          expect(bad).toEqual([]);
        });

        it(`${year}: race points add up to every driver's official total and nobody outside the scoring places scores on place`, () => {
          const totals = {};
          const bad = [];
          for (const race of racesOf(bundledOf(year))) {
            for (const x of race.rows) {
              totals[x.driver] = (totals[x.driver] || 0) + (x.points || 0);
              // outside the scoring places a row can only hold bonus points (3 at most)
              if (!(x.pos >= 1 && x.pos <= SCORED[year]) && x.points > 3) bad.push(`${race.id} ${x.driver}: P${x.pos} ${x.points}pts`);
            }
          }
          for (const d of bundledOf(year).drivers) {
            if ((totals[d.name] || 0) !== d.points) bad.push(`${d.name}: ${totals[d.name] || 0} vs ${d.points}`);
          }
          expect(bad).toEqual([]);
        });
      }

      it('2009: pins rows checked by hand against the book and the PDF', () => {
        expect(rowOf(1, 'Race 1', 'Martin Johnson')).toMatchObject({laps: 27, gap: '+24.779', points: 0});
        expect(rowOf(5, 'Race 2', 'James Nash')).toMatchObject({pos: 15, laps: 15, gap: '+51.543', points: 0});
        expect(rowOf(9, 'Race 3', 'Anthony Reid')).toMatchObject({pos: 0, laps: 16, points: 0});
        expect(rowOf(10, 'Race 3', 'Tom Chilton')).toMatchObject({pos: 3, points: 10});
        // the book's fastest lap lines: Collard in Race 1, Adam in Race 3
        expect(rowOf(1, 'Race 1', 'Rob Collard')).toMatchObject({fl: true, bestLap: '0:49.433'});
        expect(rowOf(1, 'Race 1', 'Jason Plato')).toMatchObject({fl: false, time: ''});
        expect(rowOf(1, 'Race 3', 'Jonathan Adam')).toMatchObject({fl: true});
        expect(rowOf(1, 'Race 3', 'Gordon Shedden')).toMatchObject({fl: false});
        // not at Knockhill in the book
        for (const [label, name] of [['Race 1', 'Johnny Herbert'], ['Race 2', 'Johnny Herbert'], ['Race 2', 'Anthony Reid'],
          ['Race 3', 'James Nash'], ['Race 3', 'Anthony Reid']]) {
          expect(rowOf(7, label, name)).toBeUndefined();
        }
        expect(bundled().drivers.find(d => d.name === 'Nick Leason')).toMatchObject({team: 'Team AFM'});
      });

      it('2010-2011: part-season drivers race in the rounds the books print', () => {
        const b10 = bundledOf(2010);
        const b11 = bundledOf(2011);
        // 2010 Lea Wood raced rounds 9-10 (Silverstone, Brands Hatch Indy), not 1-2
        expect(rowIn(b10, 1, 'Race 1', 'Lea Wood')).toBeUndefined();
        expect(rowIn(b10, 9, 'Race 1', 'Lea Wood')).toMatchObject({pos: 13, no: 43, points: 0});
        expect(rowIn(b10, 10, 'Race 2', 'Ben Collins')).toMatchObject({pos: 12, points: 0});
        // 2011 Martin Byford's first round is 6, Ollie Jackson's is 9
        expect(rowIn(b11, 1, 'Race 1', 'Martin Byford')).toBeUndefined();
        expect(rowIn(b11, 6, 'Race 1', 'Martin Byford')).toMatchObject({pos: 14, points: 0});
        expect(rowIn(b11, 1, 'Race 1', 'Ollie Jackson')).toBeUndefined();
        expect(rowIn(b11, 9, 'Race 1', 'Ollie Jackson')).toMatchObject({pos: 11, points: 0});
        expect(rowIn(b11, 1, 'Race 1', 'Andy Neate')).toMatchObject({pos: 11, laps: 24, points: 0});
      });

      it('2010-2011: fastest laps and the exclusion follow the books', () => {
        const b10 = bundledOf(2010);
        const b11 = bundledOf(2011);
        // 2010 Brands Hatch GP: Chilton's fastest lap in Race 1; excluded from Race 2 (Neal's fastest lap)
        expect(rowIn(b10, 3, 'Race 1', 'Tom Chilton')).toMatchObject({fl: true, bestLap: '1:41.919'});
        expect(rowIn(b10, 3, 'Race 2', 'Tom Chilton')).toMatchObject({pos: 0, laps: 18, points: 0});
        expect(rowIn(b10, 3, 'Race 2', 'Matt Neal')).toMatchObject({fl: true, points: 1});
        expect(rowIn(b11, 1, 'Race 1', 'James Nash')).toMatchObject({fl: true});
        expect(rowIn(b11, 1, 'Race 1', 'Jason Plato')).toMatchObject({fl: false});
      });

      it('2012 Brands Hatch Indy: the book\'s results, Race 3 from the second part after the red flag', () => {
        const b12 = bundledOf(2012);
        expect(rowIn(b12, 1, 'Race 1', 'Árón Taylor-Smith')).toMatchObject({pos: 0, laps: 14, gap: '+13 Laps'});
        expect(rowIn(b12, 1, 'Race 2', 'Árón Taylor-Smith')).toMatchObject({pos: 0, laps: 3});
        expect(rowIn(b12, 1, 'Race 1', 'Daniel Welch')).toMatchObject({pos: 17, laps: 27, gap: '+27.661'});
        expect(rowIn(b12, 1, 'Race 1', 'Matt Neal')).toMatchObject({pos: 2, time: '', fl: false});
        expect(rowIn(b12, 1, 'Race 1', 'Tom Onslow-Cole')).toMatchObject({fl: true});
        expect(rowIn(b12, 1, 'Race 2', 'Jason Plato')).toMatchObject({fl: true});
        expect(rowIn(b12, 1, 'Race 2', 'Gordon Shedden')).toMatchObject({fl: false});
        // Shedden excluded: not running at the time of the red flag
        expect(rowIn(b12, 1, 'Race 3', 'Gordon Shedden')).toMatchObject({pos: 0, laps: 0, points: 0});
        expect(rowIn(b12, 1, 'Race 3', 'Árón Taylor-Smith')).toMatchObject({pos: 8, laps: 20, gap: '+22.056', bestLap: '0:49.833'});
        expect(rowIn(b12, 1, 'Race 3', 'Jason Plato')).toMatchObject({pos: 1, fl: true});
      });

      it('2011 Brands Hatch Indy Race 1: John Thorne retired on lap 0 (both copies)', () => {
        for (const doc of [bundledOf(2011), require('../../data/results2011.json')]) {
          expect(rowIn(doc, 10, 'Race 1', 'John Thorne'))
            .toMatchObject({pos: 0, no: 67, team: 'Thorney Motorsport', laps: 0, points: 0});
        }
      });
    });

    // Bundled season faults found by the website rebuild, fixed 2026-12-20 by
    // tools/scraper/archive/padding_rows/season_fixes.py with the TSL books.
    describe('bundled season fixes', () => {
      const rowOf = (file, round, label, name) => require(file).rounds.find(r => r.round === round)
        .races.find(x => x.label === label).results.find(x => sameDriver(x.driver, name));

      for (const year of WEB_YEARS) {
        it(`${year}: both copies give every driver the same car number`, () => {
          const web = new Map(racesOf(require(`../../data/results${year}.json`)).map(r => [r.id, r.rows]));
          const bad = [];
          for (const race of racesOf(require(`../../src/assets/data/season_${year}.json`))) {
            const nos = race.rows.map(x => x.no);
            if (new Set(nos).size !== nos.length) bad.push(`${race.id}: repeated number`);
            for (const s of race.rows) {
              const w = (web.get(race.id) || []).find(x => sameDriver(x.driver, s.driver));
              if (w && w.no !== s.no) bad.push(`${race.id} ${s.driver}: #${s.no} vs #${w.no}`);
            }
          }
          expect(bad).toEqual([]);
        });
      }

      it('2015: Nic Hamilton results the book prints are in the bundled season', () => {
        const file = '../../src/assets/data/season_2015.json';
        expect(rowOf(file, 5, 'Race 1', 'Nicolas Hamilton')).toMatchObject({pos: 25, no: 28});
        expect(rowOf(file, 6, 'Race 1', 'Nicolas Hamilton')).toMatchObject({pos: 0, laps: 9});
      });

      it('2021 Silverstone: Andrew Jordan guest entries (car 2022) in both copies', () => {
        for (const file of ['../../src/assets/data/season_2021.json', '../../data/results2021.json']) {
          expect(rowOf(file, 8, 'Race 1', 'Andrew Jordan')).toMatchObject({pos: 25, no: 2022, points: 0});
          expect(rowOf(file, 8, 'Race 2', 'Andrew Jordan')).toMatchObject({pos: 20, no: 2022, points: 0});
          expect(rowOf(file, 8, 'Race 3', 'Andrew Jordan')).toMatchObject({pos: 0, no: 2022});
        }
      });

      it('timings follow the book: other venues\' laps and a winner with a gap are gone', () => {
        // 2011 Brands Hatch Indy: the bundled row had a 1:33 lap (another venue)
        expect(rowOf('../../src/assets/data/season_2011.json', 1, 'Race 1', 'James Nash'))
          .toMatchObject({bestLap: '0:48.683', laps: 24});
        // 2019 Thruxton Race 1 winner had another car's gap
        expect(rowOf('../../src/assets/data/season_2019.json', 3, 'Race 1', 'Andrew Jordan'))
          .toMatchObject({gap: '', bestLap: '1:16.634'});
        // 2020: here the website copy had the wrong best lap
        expect(rowOf('../../data/results2020.json', 2, 'Race 1', 'Nicolas Hamilton').bestLap).toBe('1:34.091');
      });

      it('2013 Brands Hatch Indy Race 1: Shedden and Neal finished (P19, P21)', () => {
        const file = '../../src/assets/data/season_2013.json';
        expect(rowOf(file, 1, 'Race 1', 'Gordon Shedden').pos).toBe(19);
        expect(rowOf(file, 1, 'Race 1', 'Matt Neal').pos).toBe(21);
      });
    });

    // 2004-2012 numbers come from the round's book (car_numbers.py). The lap
    // charts and best sector tables name cars by number, so they follow too.
    describe('pre-2013 car numbers', () => {
      const OLD_YEARS = SEASONS.filter(y => y < 2013);
      const FILES = y => [`../../src/assets/data/season_${y}.json`, `../../data/results${y}.json`];
      const raceOf = (file, round, label) => require(file).rounds.find(r => r.round === round)
        .races.find(x => x.label === label);
      const lapCar = (race, no) => race.lapChart.flatMap(l => l.order).find(o => o.no === no);

      for (const year of OLD_YEARS) {
        it(`${year}: every result row has its own number and both copies agree`, () => {
          const web = new Map(racesOf(require(`../../data/results${year}.json`)).map(r => [r.id, r.rows]));
          const bad = [];
          for (const race of racesOf(require(`../../src/assets/data/season_${year}.json`))) {
            const nos = race.rows.map(x => x.no);
            if (nos.some(n => !n)) bad.push(`${race.id}: row without a number`);
            if (new Set(nos).size !== nos.length) bad.push(`${race.id}: repeated number`);
            for (const s of race.rows) {
              const w = (web.get(race.id) || []).find(x => sameDriver(x.driver, s.driver));
              if (w && w.no !== s.no) bad.push(`${race.id} ${s.driver}: #${s.no} vs #${w.no}`);
            }
          }
          expect(bad).toEqual([]);
        });

        it(`${year}: no lap chart shows one driver under two numbers`, () => {
          const bad = [];
          for (const file of FILES(year)) {
            for (const r of require(file).rounds) {
              for (const race of r.races) {
                const byName = {};
                for (const o of (race.lapChart || []).flatMap(l => l.order)) {
                  if (/^Car \d+$/.test(o.driver)) continue;
                  (byName[o.driver] = byName[o.driver] || new Set()).add(o.no);
                }
                for (const [name, nos] of Object.entries(byName)) {
                  if (nos.size > 1) bad.push(`${file} R${r.round} ${race.label} ${name}: ${[...nos]}`);
                }
              }
            }
          }
          expect(bad).toEqual([]);
        });
      }

      it('2011: John George, Chris James and Tony Hughes carry their book numbers', () => {
        const season = require('../../src/assets/data/season_2011.json');
        const nos = name => new Set(season.rounds.flatMap(r => r.races.flatMap(x => x.results))
          .filter(x => x.driver === name).map(x => x.no));
        expect([...nos('John George')]).toEqual([28]);
        expect([...nos('Chris James')]).toEqual([78]);
        expect([...nos('Tony Hughes')]).toEqual([50]);
      });

      it('2011: car 99 changed hands at AmD and the lap charts follow it', () => {
        for (const file of FILES(2011)) {
          expect(lapCar(raceOf(file, 4, 'Race 1'), 99).driver).toBe('Tom Onslow-Cole');
          expect(lapCar(raceOf(file, 5, 'Race 1'), 4).driver).toBe('Tom Onslow-Cole');
          expect(lapCar(raceOf(file, 5, 'Race 1'), 99).driver).toBe('Shaun Hollamby');
          expect(lapCar(raceOf(file, 6, 'Race 1'), 99).driver).toBe('Martin Byford');
          expect(lapCar(raceOf(file, 1, 'Race 1'), 28)).toMatchObject({driver: 'John George', team: 'GoMobileUK.com tech-speed'});
        }
      });

      it('2010 Brands Hatch: car 16 is Sam Tordoff, not Andrew Jordan (77)', () => {
        for (const file of FILES(2010)) {
          expect(lapCar(raceOf(file, 10, 'Race 1'), 16).driver).toBe('Sam Tordoff');
        }
        const rows = raceOf('../../src/assets/data/season_2010.json', 1, 'Race 1').results;
        expect(rows.find(x => x.driver === 'Andrew Jordan').no).toBe(77);
      });

      it('numbers the archive had wrong now match the book', () => {
        const row = (y, round, label, name) => raceOf(`../../src/assets/data/season_${y}.json`, round, label)
          .results.find(x => x.driver === name);
        expect(row(2005, 3, 'Race 1', 'James Kaye').no).toBe(10);
        expect(row(2009, 8, 'Race 1', 'Anthony Reid').no).toBe(14); // had Turkington's 4
        expect(row(2009, 1, 'Race 1', 'Adam Jones').no).toBe(9); // had 0
        expect(row(2012, 1, 'Race 3', 'John Thorne').no).toBe(66);
      });
    });

    // 2004-2009 races the archive cut short, completed from the books by
    // missing_rows.py: finishers below the points and the cars that retired.
    describe('missing drivers (2004-2009)', () => {
      const FULL_YEARS = [2004, 2005, 2006, 2007, 2008];
      const FILES = y => [`../../src/assets/data/season_${y}.json`, `../../data/results${y}.json`];
      const raceOf = (file, round, label) => require(file).rounds.find(r => r.round === round)
        .races.find(x => x.label === label);

      for (const year of FULL_YEARS) {
        it(`${year}: no race repeats a place or a driver and no lap chart car is unnamed`, () => {
          const bad = [];
          for (const file of FILES(year)) {
            for (const r of require(file).rounds) {
              for (const race of r.races) {
                const places = race.results.filter(x => x.pos > 0).map(x => x.pos);
                const names = race.results.map(x => x.driver);
                if (new Set(places).size !== places.length) bad.push(`${file} R${r.round} ${race.label}: place twice`);
                if (new Set(names).size !== names.length) bad.push(`${file} R${r.round} ${race.label}: driver twice`);
                const unnamed = (race.lapChart || []).flatMap(l => l.order).filter(o => /^Car \d+$/.test(o.driver));
                if (unnamed.length) bad.push(`${file} R${r.round} ${race.label}: ${unnamed[0].driver}`);
              }
            }
          }
          expect(bad).toEqual([]);
        });
      }

      it('2004 Thruxton Race 1 runs past the points: John George P15, Farique Hairuman out on lap 1', () => {
        for (const file of FILES(2004)) {
          const rows = raceOf(file, 1, 'Race 1').results;
          expect(rows.filter(x => x.pos > 0).map(x => x.pos)).toEqual([...Array(15)].map((_, i) => i + 1));
          expect(rows.find(x => x.driver === 'John George')).toMatchObject({pos: 15, no: 17, laps: 15, gap: '+1 Lap', points: 0});
          expect(rows.find(x => x.driver === 'Farique Hairuman')).toMatchObject({pos: 0, no: 15, laps: 0, points: 0});
        }
      });

      it('drivers missing from whole seasons now have their races and stats', () => {
        const season = y => require(`../../src/assets/data/season_${y}.json`);
        const rowsOf = (y, name) => season(y).rounds.flatMap(r => r.races.flatMap(x => x.results))
          .filter(x => x.driver === name);
        expect(rowsOf(2008, 'Martyn Bell')).toHaveLength(30);
        expect(season(2008).driverStats.find(s => s.driver === 'Martyn Bell')).toMatchObject({races: 30, wins: 0});
        expect(new Set(rowsOf(2007, 'Fiona Leggate').map(x => x.team))).toEqual(new Set(['Boston Bowl/Kartworld']));
        expect(rowsOf(2004, 'John George').every(x => x.points === 0)).toBe(true);
      });

      it('drivers new to a season score nothing in it (all their places are below the points)', () => {
        const NEW = {
          2004: ['John George', 'Farique Hairuman', 'Richard Marsh', 'Gavin Pyper', 'Jay Wheals'],
          2006: ['Mark Smith', 'Erkut Kizilirmak', 'Richard Marsh', 'Chris Stockton', 'Nick Leason', 'Darren Dowling', 'Mark Jones'],
          2007: ['Nick Leason', 'Rick Kerry', 'Jim Pocklington', 'Richard Marsh', 'Fiona Leggate', "Paul O'Neill"],
          2008: ['Alan Taylor', 'Martyn Bell', 'Stuart Oliver', 'Gareth Howell'],
        };
        const bad = [];
        for (const [year, names] of Object.entries(NEW)) {
          for (const file of FILES(year)) {
            const rows = require(file).rounds.flatMap(r => r.races.flatMap(x => x.results));
            for (const name of names) {
              const mine = rows.filter(x => x.driver === name);
              if (!mine.length) bad.push(`${file} ${name}: no rows`);
              if (mine.some(x => x.points || (x.pos > 0 && x.pos <= 10))) bad.push(`${file} ${name}: scored`);
            }
          }
        }
        expect(bad).toEqual([]);
      });
    });

    // driverStats feeds the Results screen's Stats tab. Rebuilt 2026-12-21 by
    // tools/scraper/archive/padding_rows/driver_stats.py: before that no entry
    // had fastestLaps (the column read 0 for every past season), poles followed
    // no rule and some drivers had two entries or none.
    describe('driverStats (the Stats tab)', () => {
      const STATS_RACES = new Set(['Race 1', 'Race 2', 'Race 3']);
      const season = y => require(`../../src/assets/data/season_${y}.json`);
      function fromRows(y) {
        const rows = {};
        const get = d => (rows[d] = rows[d] || {races: 0, wins: 0, podiums: 0, poles: 0, fastestLaps: 0, dnfs: 0});
        for (const r of season(y).rounds) {
          let pole = null;
          for (const race of r.races) {
            if (!STATS_RACES.has(race.label)) continue;
            for (const x of race.results) {
              const s = get(x.driver);
              s.races++;
              if (x.pos === 1) s.wins++;
              if (x.pos >= 1 && x.pos <= 3) s.podiums++;
              if (x.fl) s.fastestLaps++;
              if (!x.pos) s.dnfs++;
              if (x.p && !pole) pole = x.driver;
            }
          }
          if (pole) get(pole).poles++;
        }
        return rows;
      }

      it('one entry per driver with a race row: standings drivers first, in table order', () => {
        const bad = [];
        for (const y of SEASONS) {
          const names = season(y).driverStats.map(e => e.driver);
          const rows = Object.keys(fromRows(y));
          const table = season(y).drivers.map(d => d.name).filter(n => rows.includes(n));
          if (new Set(names).size !== names.length) bad.push(`${y}: a driver has two entries`);
          if ([...names].sort().join() !== [...rows].sort().join()) bad.push(`${y}: entries differ from the race rows' drivers`);
          if (names.slice(0, table.length).join() !== table.join()) bad.push(`${y}: not in standings order`);
        }
        expect(bad).toEqual([]);
      });

      it('every entry carries the fields the Stats tab draws, fastest laps included', () => {
        for (const y of SEASONS) {
          for (const e of season(y).driverStats) {
            expect(Object.keys(e)).toEqual(['driver', 'team', 'races', 'wins', 'podiums', 'poles', 'fastestLaps', 'dnfs']);
          }
        }
      });

      it('wins, podiums, fastest laps and poles (one a round) follow the race rows', () => {
        const bad = [];
        for (const y of SEASONS) {
          const rows = fromRows(y);
          for (const e of season(y).driverStats) {
            for (const k of ['wins', 'podiums', 'poles', 'fastestLaps']) {
              if (e[k] !== rows[e.driver][k]) bad.push(`${y} ${e.driver} ${k}: ${e[k]} vs rows ${rows[e.driver][k]}`);
            }
          }
          const poles = season(y).driverStats.reduce((n, e) => n + e.poles, 0);
          if (poles !== season(y).rounds.length) bad.push(`${y}: ${poles} poles for ${season(y).rounds.length} rounds`);
        }
        expect(bad).toEqual([]);
      });

      it('2009-2012 races and DNFs follow the book-checked race rows', () => {
        const bad = [];
        for (const y of [2009, 2010, 2011, 2012]) {
          const rows = fromRows(y);
          for (const e of season(y).driverStats) {
            if (e.races !== rows[e.driver].races || e.dnfs !== rows[e.driver].dnfs) bad.push(`${y} ${e.driver}`);
          }
        }
        expect(bad).toEqual([]);
        const stat = (y, name) => season(y).driverStats.find(e => e.driver === name);
        expect(stat(2009, 'Jason Plato')).toMatchObject({races: 30, wins: 7, poles: 4, fastestLaps: 8});
        expect(stat(2009, 'John George')).toMatchObject({races: 29, dnfs: 6});
        expect(stat(2011, 'Árón Taylor-Smith')).toMatchObject({races: 3, dnfs: 1});
      });

      // 2013 Will Bratt (WIX Racing then Rob Austin Racing) had 26 races in
      // each of his two entries until 2026-12-20, then 9 and 17: now one entry.
      it('a driver who changed team keeps one entry for the whole season', () => {
        expect(season(2013).driverStats.filter(e => e.driver === 'Will Bratt')
          .map(e => [e.team, e.races, e.dnfs])).toEqual([['Rob Austin Racing', 26, 8]]);
      });

      // The pole flags agree with the books' qualifying classification in 215
      // of 219 rounds. Three were wrong: the official championship table gives
      // the pole sitter's bonus point in Race 1.
      it('pole flags and Race 1 points follow the books where the archive had them wrong', () => {
        const race1 = (file, round) => require(file).rounds.find(r => r.round === round)
          .races.find(x => x.label === 'Race 1').results;
        const CASES = [
          [2014, 7, 'Colin Turkington', {'Colin Turkington': 1, 'Sam Tordoff': 2}],
          [2016, 9, 'Ashley Sutton', {'Ashley Sutton': 1, 'Tom Ingram': 21}],
          [2017, 1, 'Jeff Smith', {'Jeff Smith': 1}],
        ];
        for (const [y, round, pole, points] of CASES) {
          const bundled = race1(`../../src/assets/data/season_${y}.json`, round);
          expect(bundled.filter(x => x.p).map(x => x.driver)).toEqual([pole]);
          for (const file of [`../../src/assets/data/season_${y}.json`, `../../data/results${y}.json`]) {
            for (const [name, pts] of Object.entries(points)) {
              expect([name, race1(file, round).find(x => x.driver === name).points]).toEqual([name, pts]);
            }
          }
        }
      });
    });

    // 2004-2009 fake DNF rows (pos 0 for a driver who did not take part) cut
    // against the books by old_padding_rows.py, as padding_rows.py did for 2010+.
    describe('pre-2010 fake DNF rows', () => {
      const FILES = y => [`../../src/assets/data/season_${y}.json`, `../../data/results${y}.json`];
      const rowOf = (file, round, label, name) => require(file).rounds.find(r => r.round === round)
        .races.find(x => x.label === label).results.find(x => x.driver === name);

      it('2004 Brands Hatch Race 2: front-runners who did not start have no row', () => {
        for (const file of FILES(2004)) {
          for (const name of ['Jason Plato', 'Matt Neal', 'Michael Bentwood']) {
            expect(rowOf(file, 2, 'Race 2', name)).toBeUndefined();
          }
        }
      });

      it('2009: Dan Eaves has no rows at round 3, where the book never lists him', () => {
        for (const file of FILES(2009)) {
          const r3 = require(file).rounds.find(r => r.round === 3);
          expect(r3.races.flatMap(x => x.results).filter(x => x.driver === 'Dan Eaves')).toEqual([]);
        }
      });

      it('cars the race pages show keep their row even when the classification leaves them out', () => {
        // excluded after the race but present in the race's own timing pages
        expect(rowOf('../../src/assets/data/season_2006.json', 2, 'Race 2', 'Gordon Shedden')).toMatchObject({pos: 0, laps: 17});
        expect(rowOf('../../src/assets/data/season_2007.json', 1, 'Race 3', 'Darren Turner')).toMatchObject({pos: 0});
      });
    });
  });

  // Regression anchors — pin known correct values
  describe('spot checks', () => {
    it('2025: Tom Ingram — 462 points, 7 wins, 8 seconds, 3 thirds', () => {
      const season = require('../../src/assets/data/season_2025.json');
      const ingram = season.drivers.find(d => normName(d.name) === 'tom ingram');
      expect(ingram).toBeDefined();
      expect(ingram.points).toBe(462);
      expect(ingram.wins).toBe(7);
      expect(ingram.seconds).toBe(8);
      expect(ingram.thirds).toBe(3);
    });

    it('2025: Ashley Sutton — 428 points', () => {
      const season = require('../../src/assets/data/season_2025.json');
      const sutton = season.drivers.find(d => normName(d.name) === 'ashley sutton');
      expect(sutton).toBeDefined();
      expect(sutton.points).toBe(428);
    });

    it('2025: championship leader is Tom Ingram (first in standings array)', () => {
      const season = require('../../src/assets/data/season_2025.json');
      expect(normName(season.drivers[0].name)).toBe('tom ingram');
    });

    it('standings are sorted by points descending', () => {
      for (const year of SEASONS) {
        const season = require(`../../src/assets/data/season_${year}.json`);
        for (let i = 1; i < season.drivers.length; i++) {
          expect(season.drivers[i].points).toBeLessThanOrEqual(season.drivers[i - 1].points);
        }
      }
    });

    it('no driver appears twice in standings for any season', () => {
      for (const year of SEASONS) {
        const season = require(`../../src/assets/data/season_${year}.json`);
        const names = season.drivers.map(d => normName(d.name));
        const unique = new Set(names);
        expect(unique.size).toBe(names.length);
      }
    });
  });
});
