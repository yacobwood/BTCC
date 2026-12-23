// The single driver stats table (data/driver_stats.json, built by
// tools/scraper/build_driver_stats.py after every results scrape): one entry
// per person with their seasons, career totals, btcc.net's official all-time
// figures and the Records screen block. Profiles, the All drivers list,
// Records and the Results Stats tab all read it through the helpers below,
// so these screens can no longer disagree.
//
// The `driver_stats_legacy` feature flag switches the app back to the files
// it read before (drivers.json history, driver_careers.json, records.json and
// the season files' driverStats) without a release.

export const BUNDLED_DRIVER_STATS = require('../../data/driver_stats.json');

// The window the Records screen's rates and streaks count over, when a
// payload doesn't say (records.json never carried it).
export const DEFAULT_RATES_FROM = 2004;

export function isDriverStats(data) {
  return Array.isArray(data?.drivers) && data.drivers.length > 0;
}

// Official all-time figures headline only where btcc.net counts more than the
// seasons add up to; null otherwise. Same shape the careers file's allTime
// had, so the profile screen reads both the same way.
export function allTimeOf(entry) {
  const off = entry?.official;
  if (!off) return null;
  const career = entry.career || {};
  const wins = Math.max(off.wins || 0, career.wins || 0);
  const championships = Math.max(off.titles || 0, career.titles || 0);
  if (wins === (career.wins || 0) && championships === (career.titles || 0)) return null;
  return {wins, championships};
}

const ZERO_RECORDS = {
  starts: 0, wins: 0, podiums: 0, poles: 0, fastestLaps: 0, dnfs: 0, points: 0, seasons: 0,
  championships: 0, bestSeasonWins: 0, bestSeasonPodiums: 0, bestSeasonPoles: 0, winStreak: 0,
  podiumStreak: 0, poleStreak: 0, consecutive: 0, consecutivePoints: 0, racesLed: 0, hatTricks: 0,
  winPct: 0, podiumPct: 0, pointsPerStart: 0, dnfPct: 0,
};

// Records screen rows, one a person. Every figure is counted over the
// seasons held race by race (ratesFrom on), except winsAll and titlesAll:
// btcc.net's official all-time count, or the race count where that is
// higher. A person with official figures and no start in the window is
// `historical` and only shows on the Totals tab.
const rowsCache = new WeakMap();
export function recordsRows(stats) {
  if (!isDriverStats(stats)) return [];
  let rows = rowsCache.get(stats);
  if (!rows) {
    rows = [];
    for (const d of stats.drivers) {
      const rec = d.records || null;
      const off = d.official || {};
      if (!rec && !off.wins && !off.titles) continue;
      const r = {...ZERO_RECORDS, ...(rec || {})};
      rows.push({
        ...r,
        key: d.slug || d.name,
        driver: d.name,
        winsAll: Math.max(off.wins || 0, r.wins),
        titlesAll: Math.max(off.titles || 0, r.championships),
        historical: !rec || !r.starts,
      });
    }
    rowsCache.set(stats, rows);
  }
  return rows;
}

// records.json rows in the same shape, for the legacy flag: their wins and
// championships already hold the official figures.
export function legacyRecordsRows(drivers) {
  return (drivers || []).map(r => ({
    ...r,
    key: r.driver + (r.historical ? '_h' : ''),
    winsAll: r.wins || 0,
    titlesAll: r.championships || 0,
  }));
}

// One season's Stats tab: every driver who started a race that year (or took
// a pole), in the official table's order (a starter with no table row comes
// last). An entrant who never started keeps their Standings row and profile
// season but has nothing to count here. Empty when the payload doesn't hold
// the year, so the caller can fall back.
export function seasonStatsSlice(stats, year) {
  if (!isDriverStats(stats)) return [];
  const rows = [];
  for (const d of stats.drivers) {
    const s = (d.seasons || []).find(x => x.year === year);
    if (!s || s.source === 'pre-archive' || s.source === 'standings') continue;
    if (!s.starts && !s.poles) continue;
    rows.push({
      name: d.name,
      team: s.team || '',
      pos: s.pos || 0,
      starts: s.starts || 0,
      wins: s.wins || 0,
      podiums: s.podiums || 0,
      poles: s.poles || 0,
      fastestLaps: s.fastestLaps || 0,
      dnfs: s.dnfs || 0,
      points: s.points || 0,
    });
  }
  const place = r => (r.pos > 0 ? r.pos : Infinity);
  return rows.sort((a, b) => place(a) - place(b) || b.points - a.points || (a.name < b.name ? -1 : 1));
}
