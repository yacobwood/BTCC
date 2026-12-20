// data/driver_careers.json (tools/scraper/build_driver_careers.py) against the
// files it is built from. If a season file or data/drivers.json is corrected
// and the careers file isn't rebuilt, these fail: rerun
//   python tools/scraper/build_driver_careers.py
// The Python tests (test_build_driver_careers.py) cover the computed fields
// row by row; these run in the Gradle build's jest step.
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

// Every spelling a career was recorded under -> that career.
const BY_NAME = new Map();
for (const c of CAREERS.drivers) {
  for (const n of [c.name, ...(c.aliases || [])]) BY_NAME.set(n, c);
}

describe('driver_careers.json shape', () => {
  it('covers every bundled season', () => {
    expect(FIRST).toBe(2004);
    for (const y of YEARS) expect(getSeasonData(y)).toBeTruthy();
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
      for (const h of c.history) expect(h.team.trim()).not.toBe('');
    }
  });
});

describe('driver_careers.json vs the season standings', () => {
  YEARS.forEach(year => {
    it(`${year}: matches the official standings row for every driver`, () => {
      const season = getSeasonData(year);
      for (const row of season.drivers) {
        const career = BY_NAME.get(row.name.trim());
        expect({year, name: row.name, found: !!career}).toEqual({year, name: row.name, found: true});
        const h = career.history.find(e => e.year === year);
        expect({name: row.name, pos: h.pos, points: h.points, wins: h.wins, team: h.team})
          .toEqual({name: row.name, pos: row.position, points: row.points, wins: row.wins || 0, team: row.team.trim()});
        expect(!!h.champion).toBe(row.position === 1);
      }
      const rows = CAREERS.drivers.filter(c => c.history.some(e => e.year === year)).length;
      expect(rows).toBe(season.drivers.length);
    });
  });
});

describe('driver_careers.json vs data/drivers.json history', () => {
  // Both come from tools/scraper/career_stats.py, so wins, podiums, fastest
  // laps and DNFs must agree. From 2010 both take place and points from the
  // official standings table too. Before 2010 drivers.json still uses race
  // sums, so those years skip pos/points. Its poles were corrected by hand.
  it('agrees on wins, podiums, fastest laps, DNFs (and pos/points from 2010) for current drivers', () => {
    const mismatches = [];
    for (const d of DRIVERS) {
      for (const h of d.history || []) {
        if (h.year < FIRST || h.year > LAST) continue;
        const career = BY_NAME.get(d.name);
        const c = career?.history.find(e => e.year === h.year);
        if (!c) { mismatches.push(`${d.name} ${h.year}: missing`); continue; }
        const fields = ['wins', 'podiums', 'fastestLaps', 'dnfs'];
        if (h.year >= 2010) fields.push('pos', 'points');
        for (const k of fields) {
          if ((h[k] || 0) !== c[k]) mismatches.push(`${d.name} ${h.year} ${k}: drivers.json ${h[k]} vs careers ${c[k]}`);
        }
      }
    }
    expect(mismatches).toEqual([]);
  });
});

describe('driver_careers.json allTime', () => {
  it('only appears for careers starting in the first archived season, and never below the archive', () => {
    for (const c of CAREERS.drivers.filter(d => d.allTime)) {
      expect(c.history[0].year).toBe(FIRST);
      expect(c.allTime.wins).toBeGreaterThanOrEqual(c.history.reduce((n, h) => n + h.wins, 0));
      expect(c.allTime.championships).toBeGreaterThanOrEqual(c.history.filter(h => h.champion).length);
    }
  });

  it("carries btcc.net's all-time count for a pre-2004 winner", () => {
    expect(BY_NAME.get('Jason Plato').allTime).toEqual({wins: 97, championships: 2});
  });
});
