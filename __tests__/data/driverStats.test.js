// data/driver_stats.json, the single table profiles, Records and the Results
// Stats tab read, against the legacy files the same run of
// tools/scraper/build_driver_stats.py writes for older app builds. They can
// only disagree if one of them was edited by hand or not rebuilt: rerun
//   python tools/scraper/build_driver_stats.py
// The Python tests (test_build_driver_stats.py) cover each counting rule;
// these run in the Gradle build's jest step.
import {driverSlug} from '../../src/utils/driverProfiles';
import {recordsRows, seasonStatsSlice} from '../../src/utils/driverStats';

jest.mock('../../src/api/client', () => ({fetchDrivers: jest.fn(), fetchDriverCareers: jest.fn(), fetchDriverStats: jest.fn()}));

const STATS = require('../../data/driver_stats.json');
const CAREERS = require('../../data/driver_careers.json');
const RECORDS = require('../../data/records.json');
const DRIVERS = require('../../data/drivers.json');
// Read directly: jest.setup.js mocks src/assets/seasonData for every suite.
const fs = require('fs');
const path = require('path');
const seasonPath = y => path.join(__dirname, '../../src/assets/data', `season_${y}.json`);

const SOURCES = new Set(['archive', 'live', 'pre-archive', 'standings']);
const COUNTS = ['wins', 'podiums', 'poles', 'fastestLaps', 'dnfs', 'points'];
const BY_NAME = new Map(STATS.drivers.map(d => [d.name, d]));
// Every spelling a person was recorded under -> their entry.
const BY_SPELLING = new Map();
for (const d of STATS.drivers) for (const n of [d.name, ...(d.aliases || [])]) BY_SPELLING.set(n, d);

describe('driver_stats.json shape', () => {
  it('says how far it runs and where the rates window opens', () => {
    expect(STATS.through.year).toBeGreaterThanOrEqual(2025);
    expect(STATS.through.round).toBeGreaterThan(0);
    expect(STATS.ratesFrom).toBe(2004);
  });

  it('holds each person once, under the app slug', () => {
    const slugs = STATS.drivers.map(d => d.slug);
    expect(new Set(slugs).size).toBe(slugs.length);
    expect(BY_SPELLING.size).toBe(STATS.drivers.reduce((n, d) => n + 1 + (d.aliases || []).length, 0));
    for (const d of STATS.drivers) expect(d.slug).toBe(driverSlug(d.name));
  });

  it('lists seasons oldest first, one a year, each with a known source', () => {
    for (const d of STATS.drivers) {
      const years = d.seasons.map(s => s.year);
      expect(years).toEqual([...new Set(years)].sort((a, b) => a - b));
      for (const s of d.seasons) expect(SOURCES.has(s.source)).toBe(true);
    }
  });

  it('adds the seasons up to the career totals', () => {
    for (const d of STATS.drivers) {
      const sum = k => d.seasons.reduce((n, s) => n + (s[k] || 0), 0);
      for (const k of COUNTS) expect([d.name, k, d.career[k] || 0]).toEqual([d.name, k, sum(k)]);
      expect(d.career.seasons).toBe(d.seasons.length);
      expect(d.career.titles).toBe(d.seasons.filter(s => s.champion).length);
    }
  });

  it('never counts a race-by-race figure for a pre-archive summary', () => {
    for (const d of STATS.drivers) {
      for (const s of d.seasons) {
        if (s.source === 'pre-archive') expect(s.starts).toBeUndefined();
        else if (s.source !== 'standings') expect(typeof s.starts).toBe('number');
      }
    }
  });

  it('gives Plato the official 97 wins and 2 titles', () => {
    const plato = BY_NAME.get('Jason Plato');
    expect(plato.official).toMatchObject({wins: 97, titles: 2});
    expect(plato.career).toMatchObject({wins: 97, titles: 2});
  });
});

describe('driver_stats.json vs the legacy files', () => {
  it('holds every driver_careers.json season with the same figures', () => {
    for (const c of CAREERS.drivers) {
      const d = BY_NAME.get(c.name);
      expect(d).toBeTruthy();
      expect(d.seasons.map(s => s.year)).toEqual(c.history.map(h => h.year));
      c.history.forEach((h, i) => expect(d.seasons[i]).toMatchObject(h));
    }
  });

  it('holds every data/drivers.json history row with the same figures', () => {
    for (const g of DRIVERS.drivers) {
      const d = BY_NAME.get(g.name);
      for (const h of g.history || []) {
        expect(d.seasons.find(s => s.year === h.year)).toMatchObject(h);
      }
    }
  });

  it('gives records.json the same row for every person', () => {
    const rows = new Map(recordsRows(STATS).map(r => [r.driver, r]));
    for (const r of RECORDS.drivers) {
      const row = rows.get(r.driver);
      expect(row).toBeTruthy();
      // records.json's wins and titles are the official all-time figures.
      expect([r.driver, r.wins, r.championships]).toEqual([r.driver, row.winsAll, row.titlesAll]);
      for (const k of ['starts', 'podiums', 'poles', 'winStreak', 'consecutive', 'winPct', 'dnfPct']) {
        expect([r.driver, k, r[k]]).toEqual([r.driver, k, row[k]]);
      }
    }
  });

  it("gives every bundled season's Stats tab the same counts as its driverStats", () => {
    for (let y = 2004; fs.existsSync(seasonPath(y)); y++) {
      const legacy = JSON.parse(fs.readFileSync(seasonPath(y), 'utf8')).driverStats || [];
      const slice = new Map(seasonStatsSlice(STATS, y).map(r => [r.name, r]));
      for (const e of legacy) {
        const row = slice.get(BY_SPELLING.get(e.driver)?.name);
        // A 0-race entry (an entrant who never started) has nothing to count.
        if (!e.races) { expect(row).toBeUndefined(); continue; }
        expect(row).toBeTruthy();
        for (const k of ['wins', 'podiums', 'poles', 'fastestLaps', 'dnfs']) {
          expect([y, e.driver, k, e[k]]).toEqual([y, e.driver, k, row[k]]);
        }
        expect(row.starts).toBe(e.races);
      }
      expect(slice.size).toBe(legacy.filter(e => e.races).length);
    }
  });
});
