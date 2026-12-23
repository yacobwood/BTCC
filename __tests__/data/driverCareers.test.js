// data/driver_careers.json against the files it is built from. It is one of
// the outputs of tools/scraper/build_driver_stats.py: if a season file or
// data/drivers.json is corrected and the outputs aren't rebuilt, these fail:
// rerun
//   python tools/scraper/build_driver_stats.py
// The Python tests (test_build_driver_stats.py) cover each counting rule;
// these run in the Gradle build's jest step.
import {driverSlug} from '../../src/utils/driverProfiles';

jest.mock('../../src/api/client', () => ({fetchDrivers: jest.fn(), fetchDriverCareers: jest.fn()}));

const CAREERS = require('../../data/driver_careers.json');
const DRIVERS = require('../../data/drivers.json').drivers;
// Read directly: jest.setup.js mocks src/assets/seasonData for every suite.
const fs = require('fs');
const path = require('path');
const SEASON_DIR = path.join(__dirname, '../../src/assets/data');
const seasonPath = y => path.join(SEASON_DIR, `season_${y}.json`);
const getSeasonData = y => (fs.existsSync(seasonPath(y)) ? JSON.parse(fs.readFileSync(seasonPath(y), 'utf8')) : null);

const [FIRST, LAST] = CAREERS.years;
const YEARS = [];
for (let y = FIRST; y <= LAST; y++) YEARS.push(y);
// Seasons held in the bundle; any later year is a live season
// (data/results{year}.json and data/standings.json).
const BUNDLED = YEARS.filter(y => getSeasonData(y));
// Car and team names kept by hand, which the generator puts on a season row.
const DETAILS = require('../../data/stats_overrides.json').seasonDetails.drivers;

// Every spelling a career was recorded under -> that career.
const BY_NAME = new Map();
for (const c of CAREERS.drivers) {
  for (const n of [c.name, ...(c.aliases || [])]) BY_NAME.set(n, c);
}

describe('driver_careers.json shape', () => {
  it('covers every bundled season and the live seasons after them', () => {
    expect(FIRST).toBe(2004);
    expect(BUNDLED).toEqual(YEARS.slice(0, BUNDLED.length));
    for (const y of YEARS.slice(BUNDLED.length)) {
      expect(fs.existsSync(path.join(__dirname, `../../data/results${y}.json`))).toBe(true);
    }
    expect(getSeasonData(LAST + 1)).toBeNull();
  });

  it('gives every driver a unique slug matching the app slug', () => {
    const slugs = CAREERS.drivers.map(c => c.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    for (const c of CAREERS.drivers) {
      expect(c.slug).toBe(driverSlug(c.name));
      // The website serves /drivers/<slug> from this field, so no accents,
      // apostrophes or dots that a URL would have to encode.
      expect(c.slug).toMatch(/^[a-z0-9]+(-[a-z0-9]+)*$/);
    }
  });

  it('lists each driver once per season, oldest first, with a team', () => {
    for (const c of CAREERS.drivers) {
      expect(c.history.length).toBeGreaterThan(0);
      const years = c.history.map(h => h.year);
      expect(years).toEqual([...years].sort((a, b) => a - b));
      expect(new Set(years).size).toBe(years.length);
      // A season before the archive can come from a standings line alone,
      // which prints no team (Danny Buxton 2003).
      for (const h of c.history.filter(e => e.year >= FIRST)) expect(h.team.trim()).not.toBe('');
    }
  });
});

describe('driver_careers.json vs the season standings', () => {
  BUNDLED.forEach(year => {
    it(`${year}: matches the official standings row for every driver`, () => {
      const season = getSeasonData(year);
      const held = new Set();
      for (const row of season.drivers) {
        const career = BY_NAME.get(row.name.trim());
        expect({year, name: row.name, found: !!career}).toEqual({year, name: row.name, found: true});
        const h = career.history.find(e => e.year === year);
        const team = DETAILS[career.name]?.[year]?.team || row.team.trim();
        expect({name: row.name, pos: h.pos, points: h.points, wins: h.wins, team: h.team})
          .toEqual({name: row.name, pos: row.position, points: row.points, wins: row.wins || 0, team});
        expect(!!h.champion).toBe(row.position === 1);
        held.add(career.name);
      }
      // Anyone else that season raced without a table row (a guest or an
      // unclassified starter): no place and no points.
      for (const c of CAREERS.drivers.filter(d => !held.has(d.name))) {
        const h = c.history.find(e => e.year === year);
        if (h) expect({name: c.name, pos: h.pos, points: h.points}).toEqual({name: c.name, pos: 0, points: 0});
      }
    });
  });
});

describe('driver_careers.json vs data/drivers.json history', () => {
  // Both are written by tools/scraper/build_driver_stats.py from the same
  // season rows, so every figure must agree.
  it('agrees on every figure for current drivers', () => {
    const mismatches = [];
    for (const d of DRIVERS) {
      for (const h of d.history || []) {
        if (h.year < FIRST || h.year > LAST) continue;
        const career = BY_NAME.get(d.name);
        const c = career?.history.find(e => e.year === h.year);
        if (!c) { mismatches.push(`${d.name} ${h.year}: missing`); continue; }
        const fields = ['wins', 'podiums', 'poles', 'fastestLaps', 'dnfs', 'pos', 'points'];
        for (const k of fields) {
          if ((h[k] || 0) !== c[k]) mismatches.push(`${d.name} ${h.year} ${k}: drivers.json ${h[k]} vs careers ${c[k]}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});

describe('driver_careers.json seasons before the archive', () => {
  // tools/scraper/pre_archive_seasons.json, merged in first by the generator.
  it('labels a class season instead of giving it an overall place', () => {
    for (const c of CAREERS.drivers) {
      for (const h of c.history.filter(e => e.year < FIRST)) {
        if (h.class) {
          expect({name: c.name, year: h.year, pos: h.pos, wins: h.wins, champion: !!h.champion})
            .toEqual({name: c.name, year: h.year, pos: 0, wins: 0, champion: false});
        }
      }
    }
  });

  it('agrees with data/drivers.json history for current drivers (Tom Chilton, Gordon Shedden)', () => {
    const fields = ['pos', 'points', 'wins', 'podiums', 'poles', 'fastestLaps', 'dnfs', 'class', 'classPos'];
    const pick = h => Object.fromEntries(fields.map(k => [k, h[k] ?? null]));
    let compared = 0;
    for (const d of DRIVERS) {
      const career = BY_NAME.get(d.name);
      for (const h of (d.history || []).filter(e => e.year < FIRST)) {
        const c = career.history.find(e => e.year === h.year);
        expect({name: d.name, year: h.year, ...pick(c || {})}).toEqual({name: d.name, year: h.year, ...pick(h)});
        compared++;
      }
    }
    expect(compared).toBe(3);
  });
});

describe('driver_careers.json allTime', () => {
  it('only appears for careers starting in the first archived season and never below the whole career', () => {
    for (const c of CAREERS.drivers.filter(d => d.allTime)) {
      expect(c.history.find(h => h.year >= FIRST).year).toBe(FIRST);
      expect(c.allTime.wins).toBeGreaterThanOrEqual(c.history.reduce((n, h) => n + h.wins, 0));
      expect(c.allTime.championships).toBeGreaterThanOrEqual(c.history.filter(h => h.champion).length);
    }
  });

  // With the seasons before 2004 merged in, Plato's history adds up to
  // btcc.net's count, so the profile needs no official override.
  it("sums a pre-2004 winner's whole career to btcc.net's count", () => {
    const plato = BY_NAME.get('Jason Plato');
    expect(plato.allTime).toBeUndefined();
    expect(plato.history[0].year).toBe(1997);
    expect(plato.history.reduce((n, h) => n + h.wins, 0)).toBe(97);
    expect(plato.history.filter(h => h.champion).map(h => h.year)).toEqual([2001, 2010]);
  });
});
