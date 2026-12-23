import {
  BUNDLED_DRIVER_STATS,
  DEFAULT_RATES_FROM,
  isDriverStats,
  allTimeOf,
  recordsRows,
  legacyRecordsRows,
  seasonStatsSlice,
} from '../../src/utils/driverStats';

const entry = (name, extra = {}) => ({name, slug: name.toLowerCase().replace(/ /g, '-'), seasons: [], ...extra});

describe('isDriverStats', () => {
  it('accepts a payload with a non-empty drivers list', () => {
    expect(isDriverStats({drivers: [entry('A')]})).toBe(true);
    expect(isDriverStats(BUNDLED_DRIVER_STATS)).toBe(true);
  });

  it('rejects anything else', () => {
    expect(isDriverStats(null)).toBe(false);
    expect(isDriverStats({drivers: []})).toBe(false);
    expect(isDriverStats({drivers: {}})).toBe(false);
  });
});

describe('allTimeOf', () => {
  it('is null where the seasons add up to the official count', () => {
    expect(allTimeOf(entry('A', {official: {wins: 5, titles: 1}, career: {wins: 5, titles: 1}}))).toBeNull();
  });

  it('is null with no official figures', () => {
    expect(allTimeOf(entry('A', {career: {wins: 5}}))).toBeNull();
  });

  it('takes the higher figure of each pair once either runs higher', () => {
    // Official wins above the seasons; the seasons hold a title btcc.net doesn't.
    expect(allTimeOf(entry('A', {official: {wins: 9, titles: 0}, career: {wins: 5, titles: 1}})))
      .toEqual({wins: 9, championships: 1});
  });

  it('gives Plato no override: 97 wins and 2 titles both ways', () => {
    const plato = BUNDLED_DRIVER_STATS.drivers.find(d => d.name === 'Jason Plato');
    expect(plato.official).toMatchObject({wins: 97, titles: 2});
    expect(allTimeOf(plato)).toBeNull();
  });
});

describe('recordsRows', () => {
  const stats = {drivers: [
    entry('Modern Driver', {
      official: {wins: 12, titles: 1},
      records: {starts: 90, wins: 10, championships: 1, winPct: 10 / 90},
    }),
    entry('Old Champion', {official: {wins: 40, titles: 3}}),
    entry('Never Won', {records: {starts: 5}}),
    entry('Summary Only'),
  ]};
  const rows = recordsRows(stats);
  const row = name => rows.find(r => r.driver === name);

  it('gives one row a person with records or official figures', () => {
    expect(rows.map(r => r.driver)).toEqual(['Modern Driver', 'Old Champion', 'Never Won']);
    expect(rows.map(r => r.key)).toEqual(['modern-driver', 'old-champion', 'never-won']);
  });

  it('keeps the window counts and adds the all-time figures beside them', () => {
    expect(row('Modern Driver')).toMatchObject({wins: 10, winsAll: 12, championships: 1, titlesAll: 1, starts: 90, historical: false});
  });

  it('marks a person with no start in the window as historical, zeroes filled in', () => {
    expect(row('Old Champion')).toMatchObject({historical: true, starts: 0, wins: 0, winStreak: 0, winsAll: 40, titlesAll: 3});
  });

  it('returns the same array for the same payload', () => {
    expect(recordsRows(stats)).toBe(rows);
  });

  it('returns no rows for a bad payload', () => {
    expect(recordsRows(null)).toEqual([]);
  });

  it('lists each person once in the bundled table', () => {
    const all = recordsRows(BUNDLED_DRIVER_STATS);
    const names = all.map(r => r.driver);
    expect(new Set(names).size).toBe(names.length);
    const plato = all.find(r => r.driver === 'Jason Plato');
    // Totals: btcc.net's 97. Rates: the race-by-race seasons since 2004.
    expect(plato.winsAll).toBe(97);
    expect(plato.wins).toBeLessThan(97);
    expect(plato.historical).toBe(false);
  });
});

describe('legacyRecordsRows', () => {
  it("keeps records.json's figures and its historical key suffix", () => {
    const rows = legacyRecordsRows([
      {driver: 'A', wins: 3, championships: 1},
      {driver: 'A', wins: 50, championships: 2, historical: true},
    ]);
    expect(rows.map(r => [r.key, r.winsAll, r.titlesAll])).toEqual([['A', 3, 1], ['A_h', 50, 2]]);
  });

  it('copes with a missing list', () => {
    expect(legacyRecordsRows(undefined)).toEqual([]);
  });
});

describe('seasonStatsSlice', () => {
  const season = (year, extra) => ({year, team: 'T', starts: 1, wins: 0, podiums: 0, poles: 0, fastestLaps: 0, dnfs: 0, source: 'archive', ...extra});
  const stats = {drivers: [
    entry('Third', {seasons: [season(2015, {pos: 3, points: 100})]}),
    entry('Unplaced', {seasons: [season(2015, {pos: 0, points: 0, starts: 2})]}),
    entry('Entered Only', {seasons: [season(2015, {pos: 30, points: 0, starts: 0})]}),
    entry('Pole Only', {seasons: [season(2015, {pos: 31, points: 0, starts: 0, poles: 1})]}),
    entry('Winner', {seasons: [season(2015, {pos: 1, points: 300, wins: 6, starts: 30}), season(2016, {pos: 2})]}),
    entry('Summary', {seasons: [season(2015, {pos: 2, source: 'pre-archive'})]}),
    entry('Standings', {seasons: [season(2015, {pos: 4, source: 'standings'})]}),
  ]};

  it("lists the year's race-by-race rows in the official table's order", () => {
    expect(seasonStatsSlice(stats, 2015).map(r => r.name)).toEqual(['Winner', 'Third', 'Pole Only', 'Unplaced']);
  });

  it('leaves out an entrant who never started, unless they took a pole', () => {
    const names = seasonStatsSlice(stats, 2015).map(r => r.name);
    expect(names).not.toContain('Entered Only');
    expect(names).toContain('Pole Only');
  });

  it('carries the counts the Stats tab shows', () => {
    expect(seasonStatsSlice(stats, 2015)[0]).toEqual({
      name: 'Winner', team: 'T', pos: 1, starts: 30, wins: 6, podiums: 0, poles: 0, fastestLaps: 0, dnfs: 0, points: 300,
    });
  });

  it('is empty for a year the table lacks, so the caller can fall back', () => {
    expect(seasonStatsSlice(stats, 1990)).toEqual([]);
    expect(seasonStatsSlice(null, 2015)).toEqual([]);
  });

  it('matches the official table for a bundled season', () => {
    const slice = seasonStatsSlice(BUNDLED_DRIVER_STATS, 2015);
    expect(slice[0].pos).toBe(1);
    const placed = slice.filter(r => r.pos > 0).map(r => r.pos);
    expect(placed).toEqual([...placed].sort((a, b) => a - b));
  });
});

it('defaults the rates window to 2004', () => {
  expect(DEFAULT_RATES_FROM).toBe(2004);
});
