// Records screen fixtures: the same four people as rows of the old
// records.json (RECORDS_ROWS, read under the driver_stats_legacy flag) and as
// a driver_stats.json payload (STATS, the default).
//
// In STATS, Tom Ingram's official all-time figures (22 wins) top his race
// count since 2004 (20), so the Totals tab and the Rates tab show different
// numbers for him. Andy Rouse has official figures and no seasons, like every
// pre-2004 champion today.

const RECORDS_ROWS = [
  {driver: 'Tom Ingram',       starts: 100, wins: 20, podiums: 40, poles: 15, fastestLaps: 12, dnfs: 5,  racesLed: 50, hatTricks: 3, winStreak: 4, bestSeasonWins: 8,  podiumStreak: 10, bestSeasonPodiums: 16, poleStreak: 3, bestSeasonPoles: 6, consecutive: 50, consecutivePoints: 80, points: 1250, seasons: 10, championships: 2, winPct: 0.20,   podiumPct: 0.40,   pointsPerStart: 12.5, dnfPct: 0.05},
  {driver: 'Gordon Shedden',   starts: 80,  wins: 15, podiums: 35, poles: 10, fastestLaps:  8, dnfs: 8,  racesLed: 40, hatTricks: 2, winStreak: 3, bestSeasonWins: 6,  podiumStreak: 8,  bestSeasonPodiums: 14, poleStreak: 2, bestSeasonPoles: 5, consecutive: 40, consecutivePoints: 70, points: 880,  seasons:  8, championships: 1, winPct: 0.1875, podiumPct: 0.4375, pointsPerStart: 11.0, dnfPct: 0.10},
  {driver: 'Colin Turkington', starts: 60,  wins: 10, podiums: 25, poles:  8, fastestLaps:  6, dnfs: 3,  racesLed: 20, hatTricks: 0, winStreak: 2, bestSeasonWins: 4,  podiumStreak: 0,  bestSeasonPodiums: 10, poleStreak: 0, bestSeasonPoles: 3, consecutive: 30, consecutivePoints: 50, points: 600,  seasons:  6, championships: 0, winPct: 0.1667, podiumPct: 0.4167, pointsPerStart: 10.0, dnfPct: 0.05},
  // historical=true, starts=0: appears on the Wins and Titles tabs only
  {driver: 'Andy Rouse',       starts: 0,   wins: 60, podiums: 0,  poles: 0,  fastestLaps:  0, dnfs: 0,  racesLed: 0,  hatTricks: 0, winStreak: 0, bestSeasonWins: 0,  podiumStreak: 0,  bestSeasonPodiums: 0,  poleStreak: 0, bestSeasonPoles: 0, consecutive: 0,  consecutivePoints: 0,  points: 0,    seasons:  0, championships: 4, winPct: 0.0,    podiumPct: 0.0,    pointsPerStart: 0.0,  dnfPct: 0.0,  historical: true},
];

const slugOf = name => name.toLowerCase().replace(/\s+/g, '-');

const OFFICIAL = {
  'Tom Ingram': {wins: 22, titles: 2},
  'Gordon Shedden': {wins: 15, titles: 1},
  'Colin Turkington': {wins: 10, titles: 0},
  'Andy Rouse': {wins: 60, titles: 4},
};

function statsEntry(row) {
  const {driver, historical, ...records} = row;
  const official = OFFICIAL[driver];
  if (historical) {
    return {
      name: driver,
      slug: slugOf(driver),
      current: false,
      official,
      career: {seasons: 0, titles: 0, wins: 0, podiums: 0, poles: 0, fastestLaps: 0, dnfs: 0, points: 0},
      seasons: [],
    };
  }
  return {
    name: driver,
    slug: slugOf(driver),
    current: driver === 'Tom Ingram',
    official,
    career: {
      seasons: records.seasons, titles: records.championships, wins: records.wins, podiums: records.podiums,
      poles: records.poles, fastestLaps: records.fastestLaps, dnfs: records.dnfs, points: records.points,
    },
    records,
    seasons: [{
      year: 2015, team: 'Fixture Racing', pos: 1, points: records.points, starts: records.starts,
      wins: records.wins, podiums: records.podiums, poles: records.poles, fastestLaps: records.fastestLaps,
      dnfs: records.dnfs, source: 'archive',
    }],
  };
}

const STATS = {
  through: {year: 2026, round: 10},
  ratesFrom: 2004,
  sources: {},
  drivers: RECORDS_ROWS.map(statsEntry),
};

module.exports = {RECORDS_ROWS, STATS};
