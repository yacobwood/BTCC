import {parseArticle, formatDate, formatFullDate, decodeEntities, stripHtml, parseCalendar, parseGrid, parseStandings, parseResults, parsePenalties, parseDriverHistory, attachTeamDisplayFields, carThumbUrl, carThumbCropUrl, mapSessionAnalysis, mapAnalysisKeys} from '../../src/api/parsers';

// Must be declared before any import so Jest hoists it above the require()
// inside parsers.js. Venue names are synthetic to prevent tests passing by
// coincidence against real track data.
jest.mock('../../data/tracks.json', () => ({
  'Test Track': {
    location: 'Testville, England',
    country: 'England',
    lat: 51.5,
    lng: -1.2,
    lengthMiles: '2.000 mi',
    lengthKm: '3.219 km',
    corners: 12,
    cornersLeft: 5,
    cornersRight: 7,
    about: 'A test circuit.',
    btccFact: 'First BTCC race in 2000.',
    imageUrl: 'https://example.com/track.jpg',
    layoutImageUrl: 'https://example.com/layout.jpg',
    raceImages: ['https://example.com/race.jpg'],
    firstBtccYear: 2000,
    trackGuide: [
      {
        sector: 'Sector 1',
        corners: [
          {number: 'T1', name: 'The Hairpin', overtaking: true, description: 'Tight corner.'},
        ],
      },
    ],
    lapPreviewUrl: 'https://www.youtube.com/watch?v=preview123',
  },
  'No Preview Track': {
    location: 'Somewhere, England',
    country: 'England',
    lat: 52.0,
    lng: -1.0,
    lengthMiles: '1.500 mi',
    lengthKm: '2.414 km',
    corners: 8,
    cornersLeft: 4,
    cornersRight: 4,
    about: 'Another circuit.',
    btccFact: '',
    imageUrl: null,
    layoutImageUrl: null,
    raceImages: [],
    firstBtccYear: null,
    trackGuide: [],
    lapPreviewUrl: null,
  },
}));

describe('decodeEntities', () => {
  test('decodes HTML entities', () => {
    expect(decodeEntities('&amp; &lt; &gt; &quot;')).toBe('& < > "');
    expect(decodeEntities('&#039;')).toBe("'");
    expect(decodeEntities('&#8217;')).toBe('\u2019');
    expect(decodeEntities('&hellip;')).toBe('\u2026');
    expect(decodeEntities('&nbsp;')).toBe(' ');
  });
});

describe('stripHtml', () => {
  test('removes HTML tags and decodes entities', () => {
    expect(stripHtml('<p>Hello &amp; world</p>')).toBe('Hello & world');
    expect(stripHtml('<b>Bold</b> <i>italic</i>')).toBe('Bold italic');
  });
});

describe('formatDate', () => {
  test('formats ISO date to readable format', () => {
    const result = formatDate('2026-04-03T10:00:00');
    expect(result).toMatch(/3 Apr 2026/);
  });

  test('returns empty string on invalid date', () => {
    expect(formatDate('not-a-date')).toBe('');
  });

  test('returns empty string for empty input', () => {
    expect(formatDate('')).toBe('');
  });

  test('returns empty string for null/undefined', () => {
    expect(formatDate(null)).toBe('');
    expect(formatDate(undefined)).toBe('');
  });
});

describe('formatFullDate', () => {
  test('formats to ordinal-day, full-month, date-only', () => {
    expect(formatFullDate('2026-07-20T08:00:00')).toBe('20th July 2026');
  });

  test('uses st/nd/rd/th suffixes correctly, including the 11th-13th exception', () => {
    expect(formatFullDate('2026-07-01')).toBe('1st July 2026');
    expect(formatFullDate('2026-07-02')).toBe('2nd July 2026');
    expect(formatFullDate('2026-07-03')).toBe('3rd July 2026');
    expect(formatFullDate('2026-07-11')).toBe('11th July 2026');
    expect(formatFullDate('2026-07-12')).toBe('12th July 2026');
    expect(formatFullDate('2026-07-13')).toBe('13th July 2026');
    expect(formatFullDate('2026-07-21')).toBe('21st July 2026');
  });

  test('drops the time component entirely', () => {
    expect(formatFullDate('2026-07-20T23:45:00')).not.toMatch(/\d{2}:\d{2}/);
  });

  test('returns empty string on invalid or missing input', () => {
    expect(formatFullDate('not-a-date')).toBe('');
    expect(formatFullDate('')).toBe('');
    expect(formatFullDate(null)).toBe('');
    expect(formatFullDate(undefined)).toBe('');
  });
});

describe('parseArticle', () => {
  test('parses WordPress post object', () => {
    const post = {
      id: 123,
      title: {rendered: 'Test &amp; Title'},
      link: 'https://btcc.net/test',
      excerpt: {rendered: '<p>Excerpt text</p>'},
      content: {rendered: '<p>Content</p>'},
      date: '2026-04-01T12:00:00',
      _embedded: {
        'wp:featuredmedia': [{source_url: 'https://img.jpg'}],
        'wp:term': [[{name: 'News'}]],
      },
    };
    const article = parseArticle(post);
    expect(article.id).toBe(123);
    expect(article.title).toBe('Test & Title');
    expect(article.imageUrl).toBe('https://img.jpg');
    expect(article.category).toBe('News');
    expect(article.description).toBe('Excerpt text');
  });

  // Regression coverage for 2026-08-24: btcc.net's `date` field has no
  // time-of-day, so same-day articles used to tie in NewsScreen's feed sort -
  // and always lost that tie to same-day hub posts (whose pubDate does carry
  // real time-of-day). orderDate exists purely to fix that ordering; sortDate/
  // pubDate must keep meaning "official publish date" since ArticleScreen's
  // header date and GA4 publish_date param both read sortDate directly.
  test('orderDate prefers firstSeenAt over the date-only field, for ordering only', () => {
    const post = {id: 1, title: {rendered: 'T'}, date: '2026-08-23T00:00:00', firstSeenAt: '2026-08-23T20:16:22.795437+00:00'};
    const article = parseArticle(post);
    expect(article.orderDate).toBe('2026-08-23T20:16:22.795437+00:00');
    expect(article.sortDate).toBe('2026-08-23T00:00:00'); // unaffected - still the official date
    expect(article.pubDate).toBe(formatDate('2026-08-23T00:00:00')); // unaffected
  });

  test('orderDate falls back to sortDate when firstSeenAt is absent (older archived articles)', () => {
    const post = {id: 2, title: {rendered: 'T'}, date: '2026-08-23T00:00:00'};
    const article = parseArticle(post);
    expect(article.orderDate).toBe('2026-08-23T00:00:00');
  });
});

describe('parseCalendar', () => {
  // ── Season-level fields ───────────────────────────────────────────────────────

  test('passes seasonStartDate and liveTimingEnabled through', () => {
    const json = {seasonStartDate: '2027-04-10', liveTimingEnabled: false, rounds: []};
    const cal = parseCalendar(json);
    expect(cal.seasonStartDate).toBe('2027-04-10');
    expect(cal.liveTimingEnabled).toBe(false);
  });

  test('defaults liveTimingEnabled to true when absent', () => {
    const json = {rounds: []};
    expect(parseCalendar(json).liveTimingEnabled).toBe(true);
  });

  test('defaults seasonStartDate when absent', () => {
    const json = {rounds: []};
    expect(typeof parseCalendar(json).seasonStartDate).toBe('string');
  });

  // ── Static venue fields come from tracks.json, not round data ─────────────────

  test('merges static venue fields from tracks.json by venue name', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track', startDate: '2027-04-10', endDate: '2027-04-11'}]};
    const r = parseCalendar(json).rounds[0];
    expect(r.location).toBe('Testville, England');
    expect(r.country).toBe('England');
    expect(r.lat).toBe(51.5);
    expect(r.lng).toBe(-1.2);
    expect(r.lengthMiles).toBe('2.000 mi');
    expect(r.lengthKm).toBe('3.219 km');
    expect(r.corners).toBe(12);
    expect(r.cornersLeft).toBe(5);
    expect(r.cornersRight).toBe(7);
    expect(r.about).toBe('A test circuit.');
    expect(r.btccFact).toBe('First BTCC race in 2000.');
    expect(r.imageUrl).toBe('https://example.com/track.jpg');
    expect(r.layoutImageUrl).toBe('https://example.com/layout.jpg');
    expect(r.raceImages).toEqual(['https://example.com/race.jpg']);
    expect(r.firstBtccYear).toBe(2000);
  });

  test('does not use any static fields from round data (they are ignored)', () => {
    // Even if these keys appear in the calendar JSON they must be ignored -
    // tracks.json is the single source of truth for venue-invariant data.
    const json = {rounds: [{
      round: 1,
      venue: 'Test Track',
      location: 'WRONG VALUE',
      corners: 999,
      about: 'WRONG VALUE',
    }]};
    const r = parseCalendar(json).rounds[0];
    expect(r.location).toBe('Testville, England');
    expect(r.corners).toBe(12);
    expect(r.about).toBe('A test circuit.');
  });

  test('unknown venue produces empty/zero defaults for all static fields', () => {
    const json = {rounds: [{round: 1, venue: 'Unknown Venue'}]};
    const r = parseCalendar(json).rounds[0];
    expect(r.location).toBe('');
    expect(r.country).toBe('');
    expect(r.lat).toBe(0);
    expect(r.lng).toBe(0);
    expect(r.lengthMiles).toBe('');
    expect(r.corners).toBe(0);
    expect(r.cornersLeft).toBeNull();
    expect(r.cornersRight).toBeNull();
    expect(r.about).toBe('');
    expect(r.btccFact).toBe('');
    expect(r.imageUrl).toBe('');
    expect(r.layoutImageUrl).toBe('');
    expect(r.raceImages).toEqual([]);
    expect(r.firstBtccYear).toBeNull();
    expect(r.trackGuide).toEqual([]);
    expect(r.lapPreviewUrl).toBeNull();
  });

  // ── lapPreviewUrl ─────────────────────────────────────────────────────────────

  test('lapPreviewUrl is populated from tracks.json when present', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track'}]};
    expect(parseCalendar(json).rounds[0].lapPreviewUrl).toBe('https://www.youtube.com/watch?v=preview123');
  });

  test('lapPreviewUrl is null when tracks.json has no preview for the venue', () => {
    const json = {rounds: [{round: 1, venue: 'No Preview Track'}]};
    expect(parseCalendar(json).rounds[0].lapPreviewUrl).toBeNull();
  });

  test('lapPreviewUrl is null for unknown venues', () => {
    const json = {rounds: [{round: 1, venue: 'Unknown Venue'}]};
    expect(parseCalendar(json).rounds[0].lapPreviewUrl).toBeNull();
  });

  // ── trackGuide mapping ────────────────────────────────────────────────────────

  test('maps trackGuide sector field to name', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track'}]};
    const guide = parseCalendar(json).rounds[0].trackGuide;
    expect(guide).toHaveLength(1);
    expect(guide[0].name).toBe('Sector 1');
    expect(guide[0].corners).toHaveLength(1);
    expect(guide[0].corners[0].name).toBe('The Hairpin');
    expect(guide[0].corners[0].overtaking).toBe(true);
    expect(guide[0].corners[0].description).toBe('Tight corner.');
  });

  test('produces empty trackGuide array for venues with no guide', () => {
    const json = {rounds: [{round: 1, venue: 'No Preview Track'}]};
    expect(parseCalendar(json).rounds[0].trackGuide).toEqual([]);
  });

  // ── Year-specific fields come from round data ─────────────────────────────────

  test('startDate and endDate come from round data', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track', startDate: '2027-04-10', endDate: '2027-04-11'}]};
    const r = parseCalendar(json).rounds[0];
    expect(r.startDate).toBe('2027-04-10');
    expect(r.endDate).toBe('2027-04-11');
  });

  test('qualifyingRecord and raceRecord come from round data', () => {
    const qualRec = {driver: 'Ash Sutton', time: '1:07.570', year: 2023};
    const raceRec = {driver: 'Ash Sutton', time: '1:08.011', year: 2025};
    const json = {rounds: [{round: 1, venue: 'Test Track', qualifyingRecord: qualRec, raceRecord: raceRec}]};
    const r = parseCalendar(json).rounds[0];
    expect(r.qualifyingRecord).toEqual(qualRec);
    expect(r.raceRecord).toEqual(raceRec);
  });

  test('qualifyingRecord and raceRecord are null when absent', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track'}]};
    const r = parseCalendar(json).rounds[0];
    expect(r.qualifyingRecord).toBeNull();
    expect(r.raceRecord).toBeNull();
  });

  test('youtubeUrls comes from round data (race highlights only, no lap preview)', () => {
    const urls = ['https://youtu.be/r1', 'https://youtu.be/r2', 'https://youtu.be/r3'];
    const json = {rounds: [{round: 1, venue: 'Test Track', youtubeUrls: urls}]};
    expect(parseCalendar(json).rounds[0].youtubeUrls).toEqual(urls);
  });

  test('youtubeUrls defaults to empty array when absent', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track'}]};
    expect(parseCalendar(json).rounds[0].youtubeUrls).toEqual([]);
  });

  test('sessions are mapped from round data', () => {
    const json = {rounds: [{
      round: 1,
      venue: 'Test Track',
      sessions: [
        {name: 'Free Practice', day: 'SAT', time: '09:15'},
        {name: 'Qualifying', day: 'SAT', time: '11:30'},
        {name: 'Race 1', day: 'SUN', time: '11:05'},
      ],
    }]};
    const sessions = parseCalendar(json).rounds[0].sessions;
    expect(sessions).toHaveLength(3);
    expect(sessions[0]).toEqual({name: 'Free Practice', day: 'SAT', time: '09:15'});
    expect(sessions[2]).toEqual({name: 'Race 1', day: 'SUN', time: '11:05'});
  });

  test('sessions defaults to empty array when absent', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track'}]};
    expect(parseCalendar(json).rounds[0].sessions).toEqual([]);
  });

  test('round defaults to index + 1 when not specified', () => {
    const json = {rounds: [{venue: 'Test Track'}, {venue: 'No Preview Track'}]};
    const rounds = parseCalendar(json).rounds;
    expect(rounds[0].round).toBe(1);
    expect(rounds[1].round).toBe(2);
  });

  test('tslEventId defaults to 0 when absent', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track'}]};
    expect(parseCalendar(json).rounds[0].tslEventId).toBe(0);
  });

  // ── fullTimetable ──────────────────────────────────────────────────────────────

  test('parses fullTimetable entries preserving all fields', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track', fullTimetable: [
      {day: 'SAT', time: '09:00', endTime: '09:30', series: 'Mini Challenge', session: 'Qualifying', laps: null},
      {day: 'SAT', time: '11:40', series: 'Scottish Legends Championship', session: 'Race', laps: '6'},
      {day: 'SUN', time: '12:25', series: 'Kwik Fit British Touring Car Championship', session: 'Race 1', laps: '15'},
    ]}]};
    const ft = parseCalendar(json).rounds[0].fullTimetable;
    expect(ft).toHaveLength(3);
    expect(ft[0]).toEqual({day: 'SAT', time: '09:00', endTime: '09:30', series: 'Mini Challenge', session: 'Qualifying', laps: null});
    expect(ft[1]).toEqual({day: 'SAT', time: '11:40', endTime: null, series: 'Scottish Legends Championship', session: 'Race', laps: '6'});
    expect(ft[2]).toEqual({day: 'SUN', time: '12:25', endTime: null, series: 'Kwik Fit British Touring Car Championship', session: 'Race 1', laps: '15'});
  });

  test('parses fullTimetable null-series event rows', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track', fullTimetable: [
      {day: 'SUN', time: '10:30', endTime: '11:05', series: null, session: 'Pit Lane Walkabout', laps: null},
    ]}]};
    const ft = parseCalendar(json).rounds[0].fullTimetable;
    expect(ft[0].series).toBeNull();
    expect(ft[0].session).toBe('Pit Lane Walkabout');
  });

  test('fullTimetable defaults to empty array when absent', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track'}]};
    expect(parseCalendar(json).rounds[0].fullTimetable).toEqual([]);
  });

  test('fullTimetable endTime defaults to null when absent from entry', () => {
    const json = {rounds: [{round: 1, venue: 'Test Track', fullTimetable: [
      {day: 'SAT', time: '11:40', series: 'Scottish Legends Championship', session: 'Race', laps: '6'},
    ]}]};
    expect(parseCalendar(json).rounds[0].fullTimetable[0].endTime).toBeNull();
  });

  test('parses multiple rounds independently', () => {
    const json = {rounds: [
      {round: 1, venue: 'Test Track',      startDate: '2027-04-10', endDate: '2027-04-11'},
      {round: 2, venue: 'No Preview Track', startDate: '2027-05-08', endDate: '2027-05-09'},
    ]};
    const rounds = parseCalendar(json).rounds;
    expect(rounds).toHaveLength(2);
    expect(rounds[0].corners).toBe(12);
    expect(rounds[1].corners).toBe(8);
    expect(rounds[0].lapPreviewUrl).toBe('https://www.youtube.com/watch?v=preview123');
    expect(rounds[1].lapPreviewUrl).toBeNull();
  });
});

describe('parseGrid', () => {
  test('nextSeason passes through as an integer, null when absent or invalid', () => {
    expect(parseGrid({drivers: [], teams: [], nextSeason: 2027}).nextSeason).toBe(2027);
    expect(parseGrid({drivers: [], teams: []}).nextSeason).toBeNull();
    expect(parseGrid({drivers: [], teams: [], nextSeason: '2027'}).nextSeason).toBeNull();
  });

  test('nextSeasonStatus keeps confirmed/leaving and defaults everything else to unconfirmed', () => {
    const json = {
      drivers: [
        {number: 1, name: 'A', team: 'T', nextSeasonStatus: 'confirmed'},
        {number: 2, name: 'B', team: 'T', nextSeasonStatus: 'leaving'},
        {number: 3, name: 'C', team: 'T'},
        {number: 4, name: 'D', team: 'T', nextSeasonStatus: 'confimred'},
      ],
      teams: [{name: 'T'}],
    };
    expect(parseGrid(json).drivers.map(d => d.nextSeasonStatus))
      .toEqual(['confirmed', 'leaving', 'unconfirmed', 'unconfirmed']);
  });

  test('nextSeasonSignings parse as confirmed signings with their team card background', () => {
    const json = {
      drivers: [],
      teams: [{name: 'Team VERTU', cardBgUrl: 'https://x/vertu.webp'}],
      nextSeasonSignings: [
        {name: 'Noah Young', number: 95, team: 'Team VERTU', car: 'Hyundai i30N'},
        {name: 'Tom Ovenden', team: 'Team VERTU'},
        {name: 'No Team'},
        {team: 'Team VERTU'},
      ],
    };
    const {nextSeasonSignings} = parseGrid(json);
    expect(nextSeasonSignings).toHaveLength(2);
    expect(nextSeasonSignings[0]).toMatchObject({
      name: 'Noah Young', number: 95, team: 'Team VERTU', car: 'Hyundai i30N',
      cardBgUrl: 'https://x/vertu.webp', nextSeasonStatus: 'confirmed', signing: true,
    });
    expect(nextSeasonSignings[1].number).toBeNull();
  });

  test('nextSeasonSignings is an empty list when absent', () => {
    expect(parseGrid({drivers: [], teams: []}).nextSeasonSignings).toEqual([]);
  });

  test('a signing with a full roster entry shows once, as the roster driver marked confirmed', () => {
    const json = {
      drivers: [
        {number: 95, name: 'Noah Young', team: 'Team VERTU'},
        // a scrape_driver_roster.py stub with no team yet is not a roster entry
        {number: 0, name: 'Tom Ovenden', team: ''},
      ],
      teams: [{name: 'Team VERTU'}],
      nextSeasonSignings: [
        {name: 'Noah Young', number: 95, team: 'Team VERTU'},
        {name: 'Tom Ovenden', team: 'Team VERTU'},
      ],
    };
    const grid = parseGrid(json);
    expect(grid.drivers.map(d => [d.name, d.nextSeasonStatus])).toEqual([['Noah Young', 'confirmed']]);
    expect(grid.nextSeasonSignings.map(s => s.name)).toEqual(['Tom Ovenden']);
  });

  test('parses drivers and teams', () => {
    const json = {
      drivers: [
        {number: 80, name: 'Tom Ingram', team: 'Team Vertu', car: 'Hyundai', imageUrl: '', nationality: 'British'},
      ],
      teams: [
        {name: 'Team Vertu', car: 'Hyundai', entries: 2},
      ],
    };
    const grid = parseGrid(json);
    expect(grid.drivers).toHaveLength(1);
    expect(grid.drivers[0].name).toBe('Tom Ingram');
    expect(grid.teams).toHaveLength(1);
    expect(grid.teams[0].drivers).toHaveLength(1);
  });

  test('passes through a driver-level cardBgUrl, overriding the team-derived one', () => {
    const json = {
      drivers: [
        {number: 55, name: 'Nick Halstead', team: 'Speedworks', car: 'Toyota', cardBgUrl: 'https://example.com/own.png'},
      ],
      teams: [{name: 'Speedworks', car: 'Toyota', entries: 1, cardBgUrl: 'https://example.com/team.png'}],
    };
    const grid = parseGrid(json);
    expect(grid.drivers[0].cardBgUrl).toBe('https://example.com/own.png');
  });

  test('passes through a driver-level carImageUrl, overriding the team-derived one', () => {
    const json = {
      drivers: [
        {number: 55, name: 'Nick Halstead', team: 'Speedworks', car: 'Toyota', carImageUrl: 'https://example.com/own-car.png'},
      ],
      teams: [{name: 'Speedworks', car: 'Toyota', entries: 1, carImageUrl: 'https://example.com/team-car.png'}],
    };
    const grid = parseGrid(json);
    expect(grid.drivers[0].carImageUrl).toBe('https://example.com/own-car.png');
  });

  test('passes through numberImageUrl, defaults to empty string when absent', () => {
    const json = {
      drivers: [
        {number: 55, name: 'Nick Halstead', team: 'Speedworks', car: 'Toyota', numberImageUrl: 'https://example.com/55.png'},
        {number: 18, name: 'No Number Image', team: 'Speedworks', car: 'Toyota'},
      ],
      teams: [{name: 'Speedworks', car: 'Toyota', entries: 2}],
    };
    const grid = parseGrid(json);
    expect(grid.drivers.find(d => d.name === 'Nick Halstead').numberImageUrl).toBe('https://example.com/55.png');
    expect(grid.drivers.find(d => d.name === 'No Number Image').numberImageUrl).toBe('');
  });

  test('passes through livesIn, defaults to empty string when absent', () => {
    const json = {
      drivers: [
        {number: 54, name: 'Ryan Bensley', team: 'Speedworks', car: 'Toyota', livesIn: 'Kings Lynn'},
        {number: 2, name: 'No Lives In', team: 'Speedworks', car: 'Toyota'},
      ],
      teams: [{name: 'Speedworks', car: 'Toyota', entries: 2}],
    };
    const grid = parseGrid(json);
    expect(grid.drivers.find(d => d.name === 'Ryan Bensley').livesIn).toBe('Kings Lynn');
    expect(grid.drivers.find(d => d.name === 'No Lives In').livesIn).toBe('');
  });

  test('passes through reserveOnly, defaults to false when absent', () => {
    const json = {
      drivers: [
        {number: 18, name: 'Senna Proctor', team: 'NAPA Racing UK', car: 'Ford Focus', reserveOnly: true},
        {number: 2, name: 'No Flag', team: 'NAPA Racing UK', car: 'Ford Focus'},
      ],
      teams: [{name: 'NAPA Racing UK', car: 'Ford Focus', entries: 4}],
    };
    const grid = parseGrid(json);
    expect(grid.drivers.find(d => d.name === 'Senna Proctor').reserveOnly).toBe(true);
    expect(grid.drivers.find(d => d.name === 'No Flag').reserveOnly).toBe(false);
  });

  test('a reserveOnly driver is excluded from their team roster even though currentlyRacing defaults true', () => {
    // Senna Proctor covered one round of Sam Osborne's seat at NAPA Racing UK -
    // he never held a grid spot there, so the 4-entry team's roster should
    // still list only its 4 confirmed drivers, not a 5th stand-in.
    const json = {
      drivers: [
        {number: 18, name: 'Senna Proctor', team: 'NAPA Racing UK', car: 'Ford Focus', reserveOnly: true},
        {number: 77, name: 'Sam Osborne', team: 'NAPA Racing UK', car: 'Ford Focus'},
      ],
      teams: [{name: 'NAPA Racing UK', car: 'Ford Focus', entries: 4}],
    };
    const grid = parseGrid(json);
    expect(grid.teams[0].drivers.map(d => d.name)).toEqual(['Sam Osborne']);
  });

  test('filters drivers without team', () => {
    const json = {
      drivers: [
        {number: 1, name: 'No Team', team: '', car: ''},
        {number: 2, name: 'Has Team', team: 'Racing', car: 'Car'},
      ],
      teams: [],
    };
    const grid = parseGrid(json);
    expect(grid.drivers).toHaveLength(1);
    expect(grid.drivers[0].name).toBe('Has Team');
  });

  test('passes through totalRaces, totalWins, history and carSpecs', () => {
    const specs = {Engine: '350+bhp', Drive: 'FWD'};
    const json = {
      drivers: [],
      teams: [
        {name: 'Team A', car: 'Car', entries: 1, totalRaces: 81, totalWins: 12, history: [{year: 2024, pos: 1}], carSpecs: specs},
      ],
    };
    const grid = parseGrid(json);
    expect(grid.teams[0].totalRaces).toBe(81);
    expect(grid.teams[0].totalWins).toBe(12);
    expect(grid.teams[0].history).toEqual([{year: 2024, pos: 1}]);
    expect(grid.teams[0].carSpecs).toEqual(specs);
  });

  test('defaults totalRaces and totalWins to 0 when absent', () => {
    const json = {
      drivers: [],
      teams: [{name: 'Team B', car: 'Car', entries: 1}],
    };
    const grid = parseGrid(json);
    expect(grid.teams[0].totalRaces).toBe(0);
    expect(grid.teams[0].totalWins).toBe(0);
    expect(grid.teams[0].carSpecs).toBeNull();
  });

  test('passes through sponsors and sponsorsNote', () => {
    const sponsors = [{name: 'Acme', tier: 'principal'}, {name: 'Widgets Co', tier: 'decal'}];
    const json = {
      drivers: [],
      teams: [{name: 'Team A', car: 'Car', entries: 1, sponsors, sponsorsNote: 'Livery in flux'}],
    };
    const grid = parseGrid(json);
    expect(grid.teams[0].sponsors).toEqual(sponsors);
    expect(grid.teams[0].sponsorsNote).toBe('Livery in flux');
  });

  test('defaults sponsors to an empty array and sponsorsNote to empty string when absent', () => {
    const json = {
      drivers: [],
      teams: [{name: 'Team B', car: 'Car', entries: 1}],
    };
    const grid = parseGrid(json);
    expect(grid.teams[0].sponsors).toEqual([]);
    expect(grid.teams[0].sponsorsNote).toBe('');
  });

  test('shapes driver history: champion renamed to isChampion, numeric fields defaulted', () => {
    const json = {
      drivers: [{
        number: 1, name: 'A Driver', team: 'Team A', car: 'Car',
        history: [
          {year: 2016, team: 'Old Team', car: 'Old Car', pos: 1, points: 308, wins: 4, podiums: 10, poles: 4, fastestLaps: 3, champion: true},
          {year: 2017, team: 'Old Team', car: 'Old Car'}, // no stats at all - must default, not crash
        ],
      }],
      teams: [{name: 'Team A', car: 'Car', entries: 1}],
    };
    const [driver] = parseGrid(json).drivers;
    expect(driver.history[0]).toEqual({
      year: 2016, team: 'Old Team', car: 'Old Car', pos: 1, points: 308,
      wins: 4, podiums: 10, poles: 4, fastestLaps: 3, dnfs: 0, isChampion: true,
      className: '', classPos: 0,
    });
    expect(driver.history[1]).toEqual({
      year: 2017, team: 'Old Team', car: 'Old Car', pos: 0, points: 0,
      wins: 0, podiums: 0, poles: 0, fastestLaps: 0, dnfs: 0, isChampion: false,
      className: '', classPos: 0,
    });
  });
});

describe('parseDriverHistory', () => {
  test('renames champion to isChampion and defaults every numeric field', () => {
    const shaped = parseDriverHistory([{year: 2020, champion: true}]);
    expect(shaped).toEqual([{
      year: 2020, team: '', car: '', pos: 0, points: 0, wins: 0,
      podiums: 0, poles: 0, fastestLaps: 0, dnfs: 0, isChampion: true,
      className: '', classPos: 0,
    }]);
  });

  test('keeps a class season as className and classPos (Production, pos 0)', () => {
    const [h] = parseDriverHistory([{year: 2003, class: 'Production', pos: 0, classPos: 1, points: 243}]);
    expect(h).toMatchObject({pos: 0, className: 'Production', classPos: 1, points: 243, isChampion: false});
  });

  test('returns an empty array for null/undefined input', () => {
    expect(parseDriverHistory(null)).toEqual([]);
    expect(parseDriverHistory(undefined)).toEqual([]);
  });
});

describe('carThumbUrl', () => {
  test('inserts -thumb before the extension', () => {
    expect(carThumbUrl('https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/halstead.webp'))
      .toBe('https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/halstead-thumb.webp');
  });

  test('works regardless of the original file extension', () => {
    // A few carImages/ entries predate the 2026-08-21 WebP conversion pass
    // and haven't necessarily all been touched since - the thumb-generation
    // script re-encodes to WebP either way, but this rewrite itself just
    // swaps in "-thumb" ahead of whatever extension the URL already has.
    expect(carThumbUrl('https://example.com/patterson.png')).toBe('https://example.com/patterson-thumb.png');
  });

  test('returns falsy input unchanged', () => {
    expect(carThumbUrl('')).toBe('');
    expect(carThumbUrl(null)).toBeNull();
    expect(carThumbUrl(undefined)).toBeUndefined();
  });
});

describe('carThumbCropUrl', () => {
  test('inserts -thumb-crop before the extension', () => {
    expect(carThumbCropUrl('https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/halstead.webp'))
      .toBe('https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/halstead-thumb-crop.webp');
  });

  test('works regardless of the original file extension', () => {
    expect(carThumbCropUrl('https://example.com/patterson.png')).toBe('https://example.com/patterson-thumb-crop.png');
  });

  test('returns falsy input unchanged', () => {
    expect(carThumbCropUrl('')).toBe('');
    expect(carThumbCropUrl(null)).toBeNull();
    expect(carThumbCropUrl(undefined)).toBeUndefined();
  });
});

describe('attachTeamDisplayFields', () => {
  const rawTeams = [
    {name: 'WSR', cardBgUrl: 'https://example.com/wsr.png', carImageUrl: 'https://example.com/wsr-car.png', lightCardBg: true},
    {name: 'Restart Racing', cardBgUrl: 'https://example.com/restart.png', lightCardBg: false},
  ];

  test('attaches cls from raw `class`, and cardBgUrl/lightCardBg from the matching team', () => {
    const raw = {name: 'A Driver', team: 'WSR', class: 'I'};
    const shaped = attachTeamDisplayFields(raw, rawTeams);
    expect(shaped.cls).toBe('I');
    expect(shaped.cardBgUrl).toBe('https://example.com/wsr.png');
    expect(shaped.lightCardBg).toBe(true);
  });

  test('preserves an already-shaped `cls` field rather than requiring raw `class`', () => {
    const shaped = attachTeamDisplayFields({name: 'A Driver', team: 'Restart Racing', cls: 'M'}, rawTeams);
    expect(shaped.cls).toBe('M');
    expect(shaped.lightCardBg).toBe(false);
  });

  test('defaults to empty/false when the driver has no matching team', () => {
    const shaped = attachTeamDisplayFields({name: 'A Driver', team: 'Unknown Team'}, rawTeams);
    expect(shaped.cls).toBe('');
    expect(shaped.cardBgUrl).toBe('');
    expect(shaped.lightCardBg).toBe(false);
  });

  // Regression: a team page on btcc.net can be shared by multiple sub-liveries
  // with different card colours (e.g. "Steel Seal with Power Maxed Racing"),
  // so team-only lookup got those specific drivers' cards wrong. A driver's
  // own cardBgUrl (scraped from btcc.net's /drivers/ listing) must win.
  test('prefers the driver\'s own cardBgUrl over the team-derived one', () => {
    const raw = {name: 'A Driver', team: 'WSR', cardBgUrl: 'https://example.com/own.png'};
    const shaped = attachTeamDisplayFields(raw, rawTeams);
    expect(shaped.cardBgUrl).toBe('https://example.com/own.png');
  });

  test('falls back to the team cardBgUrl when the driver has none of their own', () => {
    const raw = {name: 'A Driver', team: 'WSR', cardBgUrl: ''};
    const shaped = attachTeamDisplayFields(raw, rawTeams);
    expect(shaped.cardBgUrl).toBe('https://example.com/wsr.png');
  });

  // carImageUrl mirrors cardBgUrl's precedence: every driver has their own car
  // cutout on disk, but only a representative driver's file is set at team
  // level today - a driver-level override must still win once a screen reads it.
  test('prefers the driver\'s own carImageUrl over the team-derived one', () => {
    const raw = {name: 'A Driver', team: 'WSR', carImageUrl: 'https://example.com/own-car.png'};
    const shaped = attachTeamDisplayFields(raw, rawTeams);
    expect(shaped.carImageUrl).toBe('https://example.com/own-car.png');
  });

  test('falls back to the team carImageUrl when the driver has none of their own', () => {
    const raw = {name: 'A Driver', team: 'WSR', carImageUrl: ''};
    const shaped = attachTeamDisplayFields(raw, rawTeams);
    expect(shaped.carImageUrl).toBe('https://example.com/wsr-car.png');
  });

  // Root-caused live 2026-08-28: unlike cardBgUrl (a generic team-branded
  // background, true of any driver on the team), team.carImageUrl is one
  // specific active teammate's own numbered/liveried car - James Dorlin's
  // profile (departed from Restart Racing, no carImageUrl of his own) showed
  // Chris Smiley's own car, "22 Smiley" printed on the bodywork, mislabelled
  // as Dorlin's. Fine as a placeholder for a driver awaiting their own
  // cutout (currentlyRacing left at its true default); wrong for a driver
  // who has left and will never get one.
  test('does not fall back to the team carImageUrl for a departed driver (currentlyRacing: false)', () => {
    const raw = {name: 'A Driver', team: 'WSR', carImageUrl: '', currentlyRacing: false};
    const shaped = attachTeamDisplayFields(raw, rawTeams);
    expect(shaped.carImageUrl).toBe('');
  });

  test('is what closes the deep-link dual-shape bug: raw driver + raw teams produces the same display fields parseGrid() would', () => {
    const json = {
      drivers: [{number: 1, name: 'A Driver', team: 'WSR', car: 'Car', class: 'I'}],
      teams: rawTeams,
    };
    const viaParseGrid = parseGrid(json).drivers[0];
    const viaDeepLink = attachTeamDisplayFields(json.drivers[0], json.teams);
    expect(viaDeepLink.cls).toBe(viaParseGrid.cls);
    expect(viaDeepLink.cardBgUrl).toBe(viaParseGrid.cardBgUrl);
    expect(viaDeepLink.lightCardBg).toBe(viaParseGrid.lightCardBg);
  });
});

describe('parseStandings', () => {
  test('parses standings JSON', () => {
    const json = {
      season: '2026',
      round: 3,
      standings: [{pos: 1, driver: 'Ingram', team: 'Vertu', points: 100}],
      teams: [{pos: 1, team: 'Vertu', points: 150}],
    };
    const s = parseStandings(json);
    expect(s.round).toBe(3);
    expect(s.drivers).toHaveLength(1);
    expect(s.drivers[0].points).toBe(100);
    expect(s.teams).toHaveLength(1);
  });
});

describe('parseResults', () => {
  test('passes scraper-provided points through unchanged', () => {
    // The scraper bakes FL/leadLap bonuses into points before writing the JSON.
    // parsers.js must not add them again — just pass rawPts through.
    const json = {
      rounds: [{
        round: 1,
        venue: 'Donington',
        date: '18 Apr 2026',
        races: [{
          label: 'Race 1',
          results: [
            // 22 = scraper-provided total (20 base + FL + leadLap already included)
            {pos: 1, no: 80, driver: 'Ingram', team: 'Vertu', laps: 20, time: '30:00', points: 22, fastestLap: true, leadLap: true},
            {pos: 2, no: 3, driver: 'Chilton', team: 'Vertu', laps: 20, time: '', gap: '+1.5', points: 17},
          ],
        }],
      }],
    };
    const rounds = parseResults(json);
    expect(rounds).toHaveLength(1);
    expect(rounds[0].races[0].results[0].points).toBe(22); // passed through as-is
    expect(rounds[0].races[0].results[0].fastestLap).toBe(true);
    expect(rounds[0].races[0].results[1].points).toBe(17);
  });

  test('maps bestSpeeds when present', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{
          label: 'Race 1',
          results: [],
          bestSpeeds: {
            intermediate1: null,
            intermediate2: [{pos: 1, no: 3, driver: 'Tom CHILTON', team: 'Team VERTU', mph: 143.3}],
            finish: [
              {pos: 1, no: 52, driver: 'Gordon SHEDDEN', team: 'LTR', mph: 128.9},
              {pos: 2, no: 3, driver: 'Tom CHILTON', team: 'Team VERTU', mph: 128.9},
            ],
          },
        }],
      }],
    };
    const bestSpeeds = parseResults(json)[0].races[0].bestSpeeds;
    expect(bestSpeeds.intermediate1).toBeNull();
    expect(bestSpeeds.intermediate2).toEqual([{pos: 1, no: 3, driver: 'Tom CHILTON', team: 'Team VERTU', mph: 143.3}]);
    expect(bestSpeeds.finish).toHaveLength(2);
    expect(bestSpeeds.finish[1].driver).toBe('Tom CHILTON');
  });

  test('bestSpeeds is null when not yet scraped', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{label: 'Race 1', results: []}],
      }],
    };
    expect(parseResults(json)[0].races[0].bestSpeeds).toBeNull();
  });

  test('maps weather, flagStats and bestSectors when present', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{
          label: 'Race 3',
          results: [],
          weather: {condition: 'Rain', track: 'Wet'},
          flagStats: {green: 1, red: 0, safetyCar: 1, fcy: 0},
          bestSectors: [
            {no: 3, driver: 'Tom CHILTON', team: 'Team VERTU', ideal: 56.887, best: 56.956, diff: 0.069},
          ],
        }],
      }],
    };
    const race = parseResults(json)[0].races[0];
    expect(race.weather).toEqual({condition: 'Rain', track: 'Wet'});
    expect(race.flagStats).toEqual({green: 1, red: 0, safetyCar: 1, fcy: 0});
    expect(race.bestSectors).toEqual([
      {no: 3, driver: 'Tom CHILTON', team: 'Team VERTU', ideal: 56.887, best: 56.956, diff: 0.069},
    ]);
  });

  test('weather, flagStats and bestSectors are null when not yet scraped', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{label: 'Race 1', results: []}],
      }],
    };
    const race = parseResults(json)[0].races[0];
    expect(race.weather).toBeNull();
    expect(race.flagStats).toBeNull();
    expect(race.bestSectors).toBeNull();
  });

  test('maps lapChart when present, preserving running order and lapped/gap fields', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{
          label: 'Race 1',
          results: [],
          lapChart: [
            {
              lap: 1,
              timeOfDay: '15:14:06.496',
              order: [
                {no: 33, driver: 'Ashley SUTTON', team: 'Team VERTU', gapSeconds: null, lapsDown: null, lapTimeSeconds: 99.094},
                {no: 32, driver: 'Tom CHILTON', team: 'Team VERTU', gapSeconds: 0.409, lapsDown: null, lapTimeSeconds: 99.503},
                {no: 2, driver: 'Josh COOK', team: 'NAPA Racing', gapSeconds: null, lapsDown: 2, lapTimeSeconds: 354.668},
              ],
            },
          ],
        }],
      }],
    };
    const race = parseResults(json)[0].races[0];
    expect(race.lapChart).toEqual([
      {
        lap: 1,
        timeOfDay: '15:14:06.496',
        order: [
          {no: 33, driver: 'Ashley SUTTON', team: 'Team VERTU', gapSeconds: null, lapsDown: null, lapTimeSeconds: 99.094},
          {no: 32, driver: 'Tom CHILTON', team: 'Team VERTU', gapSeconds: 0.409, lapsDown: null, lapTimeSeconds: 99.503},
          {no: 2, driver: 'Josh COOK', team: 'NAPA Racing', gapSeconds: null, lapsDown: 2, lapTimeSeconds: 354.668},
        ],
      },
    ]);
  });

  test('lapChart is null when not yet scraped', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{label: 'Race 1', results: []}],
      }],
    };
    expect(parseResults(json)[0].races[0].lapChart).toBeNull();
  });

  test('passes the class code through', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{
          label: 'Race 1',
          results: [
            {pos: 1, no: 88, cl: 'I', driver: 'Doble', team: 'Power Maxed', laps: 21, time: '26:01'},
          ],
        }],
      }],
    };
    const rounds = parseResults(json);
    expect(rounds[0].races[0].results[0].cl).toBe('I');
  });

  test('defaults the class code to an empty string when absent', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{label: 'Race 1', results: [{pos: 1, no: 1, driver: 'A', team: 'T', laps: 10, time: '20:00'}]}],
      }],
    };
    const rounds = parseResults(json);
    expect(rounds[0].races[0].results[0].cl).toBe('');
  });

  test('computes points when not provided', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{
          label: 'Race 1',
          results: [
            {pos: 1, no: 1, driver: 'A', team: 'T', laps: 10, time: '20:00'},
          ],
        }],
      }],
    };
    const rounds = parseResults(json);
    // P1 = 20 points base
    expect(rounds[0].races[0].results[0].points).toBe(20);
  });

  test('computes qualifying race points', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{
          label: 'Qualifying Race',
          results: [
            {pos: 1, no: 1, driver: 'A', team: 'T', laps: 10, time: '20:00'},
          ],
        }],
      }],
    };
    const rounds = parseResults(json);
    // QR P1 = 10 points
    expect(rounds[0].races[0].results[0].points).toBe(10);
  });

  test('QR results have fastestLap, leadLap and pole stripped (reg 1.6.2.a)', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{
          label: 'Qualifying Race',
          results: [{
            pos: 1, no: 1, driver: 'A', team: 'T', laps: 10, time: '20:00',
            fastestLap: true, leadLap: true, pole: true,
          }],
        }],
      }],
    };
    const result = parseResults(json)[0].races[0].results[0];
    expect(result.fastestLap).toBe(false);
    expect(result.leadLap).toBe(false);
    expect(result.pole).toBe(false);
  });

  test('pole flag is informational only and does not add championship points', () => {
    // Verified against official TSL standings: pole bonus is not a separate
    // points addition in the results data - standings match without it.
    const mkRace = (label) => ({
      label,
      results: [{pos: 1, no: 1, driver: 'A', team: 'T', laps: 10, time: '20:00', pole: true}],
    });
    const json = {rounds: [{round: 1, venue: 'Test', races: [mkRace('Race 1'), mkRace('Race 2'), mkRace('Race 3')]}]};
    const [round] = parseResults(json);
    expect(round.races[0].results[0].points).toBe(20); // P1 base only, no pole bonus
    expect(round.races[1].results[0].points).toBe(20);
    expect(round.races[2].results[0].points).toBe(20);
    expect(round.races[0].results[0].pole).toBe(true); // flag preserved for display
  });

  test('DNF driver with pole and leadLap flags scores 0 points', () => {
    // Regression: Tom Ingram R1 Race 1 DNF had leadLap:true causing a phantom +1
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{
          label: 'Race 1',
          results: [{pos: 0, no: 80, driver: 'Ingram', team: 'Vertu', laps: 0, time: '', points: 0, pole: true, leadLap: true}],
        }],
      }],
    };
    const result = parseResults(json)[0].races[0].results[0];
    expect(result.points).toBe(0);
    expect(result.pole).toBe(true);   // flag preserved for display
    expect(result.leadLap).toBe(true);
  });

  test('reverseGridDraw is passed through when set and defaults to null', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [
          {label: 'Race 3', reverseGridDraw: 11, results: [], grid: []},
          {label: 'Race 2', results: [], grid: []},
        ],
      }],
    };
    const [round] = parseResults(json);
    const r3 = round.races.find(r => r.label === 'Race 3');
    const r2 = round.races.find(r => r.label === 'Race 2');
    expect(r3.reverseGridDraw).toBe(11);
    expect(r2.reverseGridDraw).toBeNull();
  });

  test('DQ status field is passed through from raw result', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{
          label: 'Race 1',
          results: [{pos: 0, no: 80, driver: 'Ingram', team: 'Vertu', laps: 0, time: '', points: 0, status: 'DQ'}],
        }],
      }],
    };
    const result = parseResults(json)[0].races[0].results[0];
    expect(result.status).toBe('DQ');
    expect(result.points).toBe(0);
  });

  test('regular race results preserve fastestLap, leadLap and pole flags', () => {
    const json = {
      rounds: [{
        round: 1,
        venue: 'Test',
        races: [{
          label: 'Race 1',
          results: [{
            pos: 1, no: 1, driver: 'A', team: 'T', laps: 10, time: '20:00',
            fastestLap: true, leadLap: true, pole: true,
          }],
        }],
      }],
    };
    const result = parseResults(json)[0].races[0].results[0];
    expect(result.fastestLap).toBe(true);
    expect(result.leadLap).toBe(true);
    expect(result.pole).toBe(true);
  });
});

describe('parseStandings', () => {
  test('returns jst and independentsTeams arrays', () => {
    const json = {
      season: '2026',
      round: 3,
      standings: [],
      teams: [],
      jst: [{pos: 1, driver: 'Dexter PATTERSON', team: 'Steel Seal', points: 60, wins: 0, seconds: 1, thirds: 0}],
      independentsTeams: [{pos: 1, team: 'LKQ Euro Car Parts', points: 57}],
    };
    const s = parseStandings(json);
    expect(s.jst).toHaveLength(1);
    expect(s.jst[0].name).toBe('Dexter PATTERSON');
    expect(s.jst[0].points).toBe(60);
    expect(s.independentsTeams).toHaveLength(1);
    expect(s.independentsTeams[0].name).toBe('LKQ Euro Car Parts');
  });

  test('driver entries include nat field', () => {
    const json = {
      season: '2026',
      round: 1,
      standings: [{pos: 1, driver: 'Ashley SUTTON', team: 'NAPA Racing UK', points: 71, nat: 'GBR'}],
      teams: [],
    };
    const s = parseStandings(json);
    expect(s.drivers[0].nat).toBe('GBR');
  });

  test('returns empty jst and independentsTeams when absent', () => {
    const json = {season: '2026', round: 0, standings: [], teams: []};
    const s = parseStandings(json);
    expect(s.jst).toEqual([]);
    expect(s.independentsTeams).toEqual([]);
  });

  // Independents' Trophy for Drivers (Sporting Regs 1.6.2.b) is a separately
  // scored table - the scraper detected its PDF section but dropped it before
  // writing standings.json, so the app had nothing real to show. See also the
  // Manufacturers/Constructors Championship, which was scraped but never parsed.
  test('returns independents (drivers) and manufacturers arrays', () => {
    const json = {
      season: '2026',
      round: 5,
      standings: [],
      teams: [],
      independents: [{pos: 1, driver: 'Mikey DOBLE', team: 'LKQ Euro Car Parts', class: 'I', points: 264, wins: 5, seconds: 2, thirds: 3}],
      manufacturers: [{pos: 1, manufacturer: 'Ford', points: 564}],
    };
    const s = parseStandings(json);
    expect(s.independents).toHaveLength(1);
    expect(s.independents[0].name).toBe('Mikey DOBLE');
    expect(s.independents[0].points).toBe(264);
    expect(s.independents[0].wins).toBe(5);
    expect(s.manufacturers).toHaveLength(1);
    expect(s.manufacturers[0].name).toBe('Ford');
    expect(s.manufacturers[0].points).toBe(564);
  });

  test('independents points are not just the overall standings filtered by class', () => {
    // Same driver, two different tables: the Drivers' Championship credits
    // outright finishing position (with bonus points); the Independents' Trophy
    // credits the same base points table but with no bonus points - so the two
    // totals for one driver are expected to differ, not mirror each other.
    const json = {
      season: '2026',
      round: 8,
      standings: [{pos: 5, driver: 'Charles RAINFORD', team: 'WSR', class: 'I', points: 169, wins: 2}],
      teams: [],
      independents: [{pos: 3, driver: 'Charles RAINFORD', team: 'WSR', class: 'I', points: 227, wins: 2}],
    };
    const s = parseStandings(json);
    const overall = s.drivers.find(d => d.name === 'Charles RAINFORD');
    const independent = s.independents.find(d => d.name === 'Charles RAINFORD');
    expect(overall.points).toBe(169);
    expect(independent.points).toBe(227);
    expect(independent.points).not.toBe(overall.points);
  });

  test('returns empty independents and manufacturers when absent', () => {
    const json = {season: '2026', round: 0, standings: [], teams: []};
    const s = parseStandings(json);
    expect(s.independents).toEqual([]);
    expect(s.manufacturers).toEqual([]);
  });
});

describe('parsePenalties', () => {
  test('maps a round\'s penalties through with defaults filled in', () => {
    const json = {
      season: '2026',
      rounds: [{
        round: 3,
        penalties: [{
          session: 'Qualifying Race', driver: 'Charles Rainford', carNo: 99,
          ruleRef: 'NCR 12.7.1.8',
          facts: 'contact was made with car 3 at the entry of turn 6',
          offence: 'NCR 12.7.1.8 Causing a collision, repetition of serious mistakes or the appearance of a lack of control over the car',
          decision: 'Be verbally warned',
          sanction: 'Verbal warning', oneLiner: 'Charles Rainford (No. 99): Verbal warning - contact at Turn 6',
          pdfUrl: 'https://www.barc.net/wp-content/uploads/decision.pdf',
        }],
      }],
    };
    const rounds = parsePenalties(json);
    expect(rounds).toHaveLength(1);
    expect(rounds[0].round).toBe(3);
    expect(rounds[0].penalties[0]).toEqual({
      session: 'Qualifying Race', driver: 'Charles Rainford', carNo: 99,
      ruleRef: 'NCR 12.7.1.8',
      facts: 'contact was made with car 3 at the entry of turn 6',
      offence: 'NCR 12.7.1.8 Causing a collision, repetition of serious mistakes or the appearance of a lack of control over the car',
      decision: 'Be verbally warned',
      sanction: 'Verbal warning', oneLiner: 'Charles Rainford (No. 99): Verbal warning - contact at Turn 6',
      pdfUrl: 'https://www.barc.net/wp-content/uploads/decision.pdf',
    });
  });

  test('a minimal-confidence entry (no facts/offence/decision) still comes through with nulls, not a crash', () => {
    const json = {season: '2026', rounds: [{round: 2, penalties: [{driver: 'NAPA Racing', oneLiner: 'NAPA Racing: judicial decision issued - view document for details', pdfUrl: 'https://example.com/x.pdf'}]}]};
    const rounds = parsePenalties(json);
    expect(rounds[0].penalties[0].session).toBeNull();
    expect(rounds[0].penalties[0].carNo).toBeNull();
    expect(rounds[0].penalties[0].ruleRef).toBeNull();
    expect(rounds[0].penalties[0].facts).toBeNull();
    expect(rounds[0].penalties[0].offence).toBeNull();
    expect(rounds[0].penalties[0].decision).toBeNull();
    expect(rounds[0].penalties[0].sanction).toBeNull();
  });

  test('missing/empty input returns an empty array rather than throwing', () => {
    expect(parsePenalties(null)).toEqual([]);
    expect(parsePenalties(undefined)).toEqual([]);
    expect(parsePenalties({})).toEqual([]);
  });

  test('a round with no penalties yet returns an empty penalties array', () => {
    const rounds = parsePenalties({season: '2026', rounds: [{round: 8}]});
    expect(rounds[0].penalties).toEqual([]);
  });
});

describe('mapAnalysisKeys', () => {
  it('keeps known report keys and drops unknown ones', () => {
    expect(mapAnalysisKeys(['laps', 'tyres', 'somethingNew', 'sessionStats'])).toEqual(['laps', 'tyres', 'sessionStats']);
  });
  it('returns an empty list for a race with no analysis', () => {
    expect(mapAnalysisKeys(undefined)).toEqual([]);
  });
  it('is carried onto each race by parseResults', () => {
    const [round] = parseResults({rounds: [{round: 1, races: [{label: 'Race 1', results: [], analysis: ['laps']}]}]});
    expect(round.races[0].analysis).toEqual(['laps']);
  });
});

describe('mapSessionAnalysis', () => {
  const RAW = {
    year: 2026, round: 10, session: 'Qualifying Race',
    laps: [{no: 16, driver: 'Aiden MOFFAT', team: 'LKQ', ideal: 89.791, best: 89.94, laps: [
      {lap: 1, t: 97.529, s: [null, 16.742, 23.664, 21.561], v: [106.3, 140.1, 96.5, 132.8], tod: '15:11:25'},
      {lap: 2, t: 219.174, s: [null, 19.999, 30.569, null], v: [91.3, 99.5, 69.5, null], out: true, in: true, pit: true},
      {lap: 3, t: 90.485, s: [29.067, 16.346, 23.655, 21.417], v: [], deleted: true},
    ]}],
    tyres: [{no: 11, driver: 'Ricky COLLARD', team: 'Team VERTU', compounds: ['Medium', 'Soft']}],
    topSpeeds: [{pos: 1, no: 11, driver: 'Ricky COLLARD', team: 'Team VERTU', speeds: [146.8, 146.5], avg: 146.2, best: 146.8}],
    topSpeedsTrap: 'Intermediate 1',
    sessionStats: {
      competitors: 23, plannedStart: '2026-10-10T14:50:00', actualStart: '2026-10-10T15:09:48', startDelayMins: 20,
      totalLaps: 230, totalDistance: 559.6566, trackLength: 2.4332,
      fastestLapHistory: [{no: 16, driver: 'Aiden MOFFAT', time: '1:29.940', secs: 89.94, lap: 3, timeOfDay: '15:14:25'}],
      classes: {IND: {starters: 11, fastestLap: {no: 16, driver: 'Aiden MOFFAT', time: '1:29.940', secs: 89.94, lap: 3}}, M: {starters: 12, fastestLap: null}},
    },
  };

  it('maps laps with readable flag names', () => {
    const {laps} = mapSessionAnalysis(RAW);
    expect(laps[0].best).toBe(89.94);
    expect(laps[0].laps[0]).toEqual({lap: 1, time: 97.529, sectors: [null, 16.742, 23.664, 21.561], speeds: [106.3, 140.1, 96.5, 132.8], timeOfDay: '15:11:25', pit: false, deleted: false, outLap: false, inLap: false});
    expect(laps[0].laps[1]).toMatchObject({outLap: true, inLap: true, pit: true});
    expect(laps[0].laps[2].deleted).toBe(true);
  });

  it('maps tyres, top speeds and session stats', () => {
    const a = mapSessionAnalysis(RAW);
    expect(a.tyres[0].compounds).toEqual(['Medium', 'Soft']);
    expect(a.topSpeeds[0]).toMatchObject({avg: 146.2, best: 146.8});
    expect(a.topSpeedsTrap).toBe('Intermediate 1');
    expect(a.sessionStats.startDelayMins).toBe(20);
    expect(a.sessionStats.fastestLapHistory[0]).toMatchObject({driver: 'Aiden MOFFAT', lap: 3, group: null});
    expect(a.sessionStats.classes.IND.fastestLap.time).toBe('1:29.940');
    expect(a.sessionStats.classes.M.fastestLap).toBeNull();
  });

  it('fills missing reports with empty values', () => {
    expect(mapSessionAnalysis({session: 'Race 1'})).toEqual({laps: [], tyres: [], topSpeeds: [], topSpeedsTrap: 'Intermediate 2', sessionStats: null});
    expect(mapSessionAnalysis(null)).toBeNull();
  });
});
