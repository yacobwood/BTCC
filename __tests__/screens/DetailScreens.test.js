import React from 'react';
import {act, fireEvent, waitFor, within} from '@testing-library/react-native';
import DriverDetailScreen from '../../src/screens/DriverDetailScreen';
import TeamDetailScreen from '../../src/screens/TeamDetailScreen';
import {renderWithProviders, makeNav, makeRoute} from './testUtils';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('@react-navigation/native', () => ({
  useFocusEffect: cb => { require('react').useEffect(cb, []); },
}));

jest.mock('../../src/utils/analytics', () => ({
  Analytics: {screen: jest.fn(), favouriteToggled: jest.fn(), driverProfileClosed: jest.fn(), driverProfileNotFound: jest.fn(), setDriverStatsSource: jest.fn(), driverStatsFallback: jest.fn()},
}));

jest.mock('../../src/api/client', () => ({
  fetchResults: jest.fn(),
  fetchStandings: jest.fn(),
  fetchDrivers: jest.fn(),
  fetchDriverCareers: jest.fn(),
}));

jest.mock('../../src/utils/appShare', () => ({shareContent: jest.fn()}));

const {fetchResults, fetchStandings, fetchDrivers, fetchDriverCareers} = require('../../src/api/client');
const {shareContent} = require('../../src/utils/appShare');
const {Analytics} = require('../../src/utils/analytics');
const {resolveDriverProfile, findProfileBySlug} = require('../../src/utils/driverProfiles');
const REAL_CAREERS = require('../../data/driver_careers.json').drivers;
const REAL_DRIVERS = require('../../data/drivers.json').drivers;
const {FeatureFlagsContext} = require('../../src/store/featureFlags');

// The driver_stats_legacy flag on: the screen reads the old files and counts
// the live season from standings and results itself.
const renderLegacy = ui => renderWithProviders(
  <FeatureFlagsContext.Provider value={{driver_stats_legacy: true}}>{ui}</FeatureFlagsContext.Provider>,
);

const nav = makeNav();

// ─── DriverDetailScreen ───────────────────────────────────────────────────────

const DRIVER = {
  name: 'Tom Ingram',
  number: 80,
  team: 'Team Ingram',
  nationality: 'British',
  dob: '1994-06-26',
  bio: 'Tom Ingram is a multiple BTCC champion.',
  history: [
    {year: 2024, team: 'Team Ingram', wins: 3, podiums: 8, points: 250},
    {year: 2023, team: 'Team Ingram', wins: 2, podiums: 6, points: 200},
  ],
  imageUrl: null,
  cardBgUrl: null,
};

const DRIVER_NO_TEAM = {
  ...DRIVER,
  team: null,
  history: [],
};

const EMPTY_RESULTS = {rounds: []};

describe('DriverDetailScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    AsyncStorage.getItem.mockResolvedValue(null);
    fetchResults.mockResolvedValue(EMPTY_RESULTS);
    fetchStandings.mockResolvedValue({standings: []});
  });

  it('displays the driver name', async () => {
    const route = makeRoute({driver: DRIVER});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText(/Tom Ingram/)).toBeTruthy());
  });

  it('displays the driver bio', async () => {
    const route = makeRoute({driver: DRIVER});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('Tom Ingram is a multiple BTCC champion.')).toBeTruthy());
  });

  it('displays the team name', async () => {
    const route = makeRoute({driver: DRIVER});
    const {getAllByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getAllByText('Team Ingram').length).toBeGreaterThan(0));
  });

  it('shows nationality, team, car and class as labelled key-fact tiles (same style as TeamDetailScreen)', async () => {
    const driver = {...DRIVER, car: 'Toyota GR Yaris', cls: 'I'};
    const route = makeRoute({driver});
    const {getByText, getAllByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      expect(getByText('Nationality')).toBeTruthy();
      expect(getByText('British')).toBeTruthy();
      expect(getByText('Team')).toBeTruthy();
      expect(getAllByText('Team Ingram').length).toBeGreaterThan(0);
      expect(getByText('Car')).toBeTruthy();
      expect(getAllByText('Toyota GR Yaris').length).toBeGreaterThan(0);
      expect(getByText('Class')).toBeTruthy();
      expect(getByText('Independents')).toBeTruthy();
    });
  });

  // Regression: StatBox's value Text had no numberOfLines/adjustsFontSizeToFit,
  // so a long single-token value like 'Filipino-British' or 'Main Championship'
  // forced a mid-character line break ('Britis'/'h') at large accessibility
  // font sizes instead of shrinking to fit (confirmed live on a Pixel 10a with
  // system font size increased).
  it('shrinks a long key-fact value to fit instead of letting it wrap mid-word', async () => {
    const driver = {...DRIVER, nationality: 'Filipino-British'};
    const route = makeRoute({driver});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      const value = getByText('Filipino-British');
      expect(value.props.numberOfLines).toBe(2);
      expect(value.props.adjustsFontSizeToFit).toBe(true);
    });
  });

  it('hides the Car/Class tile row entirely when the driver has neither', async () => {
    // DRIVER has no car/cls set - the second key-facts row must not render
    // (previously the chip row simply omitted whichever chips were absent;
    // an empty tile row would look broken rather than just being absent).
    const route = makeRoute({driver: DRIVER});
    const {queryByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      expect(queryByText('Car')).toBeNull();
      expect(queryByText('Class')).toBeNull();
    });
  });

  it('displays the Lives in row when livesIn is set', async () => {
    const route = makeRoute({driver: {...DRIVER, livesIn: 'Coventry'}});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      expect(getByText('Lives in')).toBeTruthy();
      expect(getByText('Coventry')).toBeTruthy();
    });
  });

  it('does not render the Lives in row when livesIn is absent', async () => {
    const route = makeRoute({driver: DRIVER});
    const {queryByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(queryByText('Lives in')).toBeNull());
  });

  it('shows career history year entries', async () => {
    const route = makeRoute({driver: DRIVER});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      expect(getByText('2024')).toBeTruthy();
      expect(getByText('2023')).toBeTruthy();
    });
  });

  it('extends the career chart Y-axis past P20 when a season position is worse', async () => {
    // Regression: the chart's gridlines/labels used to be a hardcoded
    // [1, 5, 10, 15, 20] array that could only be filtered down, never
    // extended - a driver with a season finish worse than P20 (e.g. a
    // backmarker season) plotted correctly but with no nearby gridline.
    // A name driver_stats.json doesn't hold, so the fixture history stands.
    const driver = {
      ...DRIVER,
      name: 'Test Driver',
      history: [
        {year: 2019, team: 'X', pos: 19},
        {year: 2020, team: 'X', pos: 12},
        {year: 2021, team: 'X', pos: 33},
      ],
    };
    const route = makeRoute({driver});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('P30')).toBeTruthy());
  });

  // Regression: the season-history badge row (pts/W/P/PL/FL/DNF) had no
  // flexWrap, so at large accessibility font sizes the combined badge width
  // exceeded the card and the trailing badges overran its right edge instead
  // of wrapping to a second line (confirmed live on a Pixel 10a with system
  // font size increased).
  it('wraps the season-history badge row instead of letting it overrun the card', async () => {
    const {View} = require('react-native');
    const driver = {
      ...DRIVER,
      name: 'Test Driver',
      history: [{year: 2024, team: 'Team Ingram', wins: 3, podiums: 8, poles: 2, fastestLaps: 4, dnfs: 1, points: 250}],
    };
    const route = makeRoute({driver});
    const {getByText, UNSAFE_root} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      expect(getByText('3 W')).toBeTruthy(); // badge row has actually rendered
      const badgeRows = UNSAFE_root.findAll(
        node => node.type === View && node.props.style?.flexWrap === 'wrap',
      );
      expect(badgeRows.length).toBeGreaterThan(0);
    });
  });

  it('toggles favourite when star button is pressed', async () => {
    AsyncStorage.getItem.mockImplementation(key => {
      if (key === 'favourite_drivers') return Promise.resolve(JSON.stringify([]));
      return Promise.resolve(null);
    });
    const route = makeRoute({driver: DRIVER});
    const {getByLabelText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => getByLabelText(/favourite/i));
    fireEvent.press(getByLabelText(/favourite/i));
    await waitFor(() => {
      expect(AsyncStorage.setItem).toHaveBeenCalled();
    });
  });

  it('does not crash when history is empty and no team', async () => {
    const route = makeRoute({driver: DRIVER_NO_TEAM});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText(/Tom Ingram/)).toBeTruthy());
  });

  // Regression: a driver reached via slug (deep link / share link) used to read
  // raw, unparsed JSON directly (no cls/cardBgUrl/lightCardBg, champion instead
  // of isChampion), silently losing the class chip, champion gold styling and
  // header background - while the exact same driver reached by tapping a card
  // (the `driver` param path, tested throughout this file) rendered correctly.
  it('deep-link (slug) navigation shows the same class chip as the normal navigation path', async () => {
    const rawTeams = [{name: 'WSR', cardBgUrl: 'https://example.com/wsr.png', lightCardBg: true}];
    const rawDriver = {
      name: 'A Driver', number: 29, team: 'WSR', class: 'I',
      history: [{year: 2020, team: 'WSR', champion: true}],
    };
    fetchDrivers.mockResolvedValue({drivers: [rawDriver], teams: rawTeams});

    const route = makeRoute({slug: 'a-driver'});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('Independents')).toBeTruthy());
  });

  // Rookie driver - the bug: history.length === 0 used to hide the entire SEASON HISTORY section
  // Not in driver_stats.json: a signing with no season yet.
  const ROOKIE = {
    name: 'Rookie Driver',
    number: 11,
    team: 'NAPA Racing UK',
    nationality: 'British',
    history: [],
    imageUrl: null,
    cardBgUrl: null,
  };

  it('shows SEASON HISTORY heading for a rookie driver (no prior history)', async () => {
    const route = makeRoute({driver: ROOKIE});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('SEASON HISTORY')).toBeTruthy());
  });

  it('shows 2026 IN PROGRESS card for a rookie driver', async () => {
    const route = makeRoute({driver: ROOKIE});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      expect(getByText('2026')).toBeTruthy();
      expect(getByText('IN PROGRESS')).toBeTruthy();
    });
  });

  it('legacy flag: shows stats badges using standings for pts/wins/podiums and results for FL', async () => {
    fetchStandings.mockResolvedValue({
      standings: [{driver: 'Rookie DRIVER', points: 43, wins: 1, seconds: 1, thirds: 0, team: 'NAPA Racing UK'}],
    });
    fetchResults.mockResolvedValue({rounds: [{races: [
      {label: 'Race 1', results: [
        {driver: 'Rookie DRIVER', pos: 1, points: 25, pole: true, fastestLap: true},
      ]},
      {label: 'Race 2', results: [
        {driver: 'Rookie DRIVER', pos: 2, points: 18, pole: false, fastestLap: false},
      ]},
    ]}]});
    const route = makeRoute({driver: ROOKIE});
    const {getByText} = renderLegacy(<DriverDetailScreen route={route} navigation={nav} />);
    await waitFor(() => {
      expect(getByText('43 pts')).toBeTruthy();  // from standings
      expect(getByText('1 W')).toBeTruthy();     // from standings
      expect(getByText('2 P')).toBeTruthy();     // from standings (wins + seconds)
      expect(getByText('1 FL')).toBeTruthy();    // from results
    });
  });

  it('does NOT show BTCC CAREER section for a rookie driver (no history)', async () => {
    const route = makeRoute({driver: ROOKIE});
    const {queryByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(queryByText('BTCC CAREER')).toBeNull());
  });

  it('reads the live season from driver_stats.json, not from standings and results', async () => {
    const route = makeRoute({driver: DRIVER});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    // Tom Ingram's 2026 season is a row of the bundled table.
    await waitFor(() => expect(getByText('2026')).toBeTruthy());
    expect(fetchStandings).not.toHaveBeenCalled();
    expect(fetchResults).not.toHaveBeenCalled();
  });

  it('badges a season still running as IN PROGRESS', async () => {
    const driver = {...DRIVER, name: 'Test Driver', history: [
      {year: 2026, team: 'X', pos: 3, points: 40, wins: 1, inProgress: true},
      {year: 2025, team: 'X', pos: 5, points: 300},
    ]};
    const {getByText, getAllByText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('40 pts')).toBeTruthy());
    expect(getAllByText('IN PROGRESS')).toHaveLength(1);
  });

  it('shows both BTCC CAREER and SEASON HISTORY for a veteran driver', async () => {
    const route = makeRoute({driver: DRIVER});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      expect(getByText('BTCC CAREER')).toBeTruthy();
      expect(getByText('SEASON HISTORY')).toBeTruthy();
    });
  });

  it('legacy flag: shows standings pts/wins/podiums for a veteran driver', async () => {
    fetchStandings.mockResolvedValue({
      standings: [{driver: 'Tom INGRAM', points: 87, wins: 4, seconds: 1, thirds: 2, team: 'Team Ingram'}],
    });
    const route = makeRoute({driver: DRIVER});
    const {getByText} = renderLegacy(<DriverDetailScreen route={route} navigation={nav} />);
    await waitFor(() => {
      expect(getByText('87 pts')).toBeTruthy(); // unique: historical rows show 250/200 pts
      expect(getByText('4 W')).toBeTruthy();    // unique: historical rows show 3W and 2W
      expect(getByText('7 P')).toBeTruthy();    // wins(4) + seconds(1) + thirds(2)
    });
  });

  it('legacy flag: shows 0 pts badge when driver has a team but is not in standings', async () => {
    fetchStandings.mockResolvedValue({standings: []});
    const route = makeRoute({driver: ROOKIE});
    const {getByText} = renderLegacy(<DriverDetailScreen route={route} navigation={nav} />);
    await waitFor(() => expect(getByText('0 pts')).toBeTruthy());
  });

  it('legacy flag: shows standings pts even when fetchResults fails', async () => {
    fetchStandings.mockResolvedValue({
      standings: [{driver: 'Rookie DRIVER', points: 30, wins: 1, seconds: 0, thirds: 1, team: 'NAPA Racing UK'}],
    });
    fetchResults.mockRejectedValue(new Error('network error'));
    const route = makeRoute({driver: ROOKIE});
    const {getByText} = renderLegacy(<DriverDetailScreen route={route} navigation={nav} />);
    await waitFor(() => {
      expect(getByText('30 pts')).toBeTruthy();
      expect(getByText('1 W')).toBeTruthy();
    });
  });

  it('legacy flag: shows 0 pts when both fetches fail', async () => {
    fetchStandings.mockRejectedValue(new Error('network error'));
    fetchResults.mockRejectedValue(new Error('network error'));
    const route = makeRoute({driver: ROOKIE});
    const {getByText} = renderLegacy(<DriverDetailScreen route={route} navigation={nav} />);
    await waitFor(() => expect(getByText('0 pts')).toBeTruthy());
  });

  it('header number graphic uses CachedImage when numberImageUrl is set', async () => {
    const route = makeRoute({driver: {...DRIVER, numberImageUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/numberImages/80.png'}});
    const {getAllByTestId} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getAllByTestId('cached-image').length).toBeGreaterThanOrEqual(1));
  });

  it('falls back to the plain-text number when numberImageUrl is absent', async () => {
    const route = makeRoute({driver: DRIVER});
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('80')).toBeTruthy());
  });

  // Root-caused live 2026-08-28: a driver with no bundled header photo yet
  // falls through to a network CachedImage on their imageUrl - if that URL
  // is dead (James Dorlin/Max Buxton's stale btcc.net hotlink, now
  // permanently blocked by Vercel bot mitigation) CachedImage's own default
  // fallback is a "broken image" icon glyph, which reads as a real bug on
  // the profile's biggest, most prominent element. A driver photo slot
  // deserves to just quietly disappear instead, same as a driver with no
  // photo at all - see driverImages.js's own test for the bundled-photo half
  // of this fix.
  it('header photo has a graceful fallback so a dead imageUrl never shows a broken-image icon', async () => {
    const route = makeRoute({driver: {...DRIVER, imageUrl: 'https://btcc.net/wp-content/uploads/driver.jpg'}});
    const {getAllByTestId} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      const headerPhoto = getAllByTestId('cached-image').find(img => img.props.source.uri?.includes('driver.jpg'));
      expect(headerPhoto).toBeTruthy();
      expect(headerPhoto.props.fallback).toBeTruthy();
    });
  });

  // Full-width banner below the name row (see DriversScreen's history for
  // why the car renders per-driver rather than a shared team image at all).
  // Requests the -thumb-crop variant, not the plain -thumb TeamDetailScreen
  // uses - this banner has no logo overlay to keep clear of, so it can crop
  // out the padding TeamDetailScreen's cars deliberately keep.
  it("shows the driver's own car via CachedImage, requesting the -thumb-crop variant", async () => {
    const route = makeRoute({driver: {
      ...DRIVER,
      carImageUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/ingram.webp',
    }});
    const {getAllByTestId} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      const carImage = getAllByTestId('cached-image').find(img => img.props.source.uri?.includes('carImages'));
      expect(carImage).toBeTruthy();
      expect(carImage.props.source.uri).toBe(
        'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/ingram-thumb-crop.webp',
      );
    });
  });

  it('shows no car image when carImageUrl is absent', async () => {
    const route = makeRoute({driver: DRIVER});
    const {queryAllByTestId, getByText} = renderWithProviders(
      <DriverDetailScreen route={route} navigation={nav} />,
    );
    // Wait for the screen to actually finish rendering before asserting an
    // absence, or this could pass vacuously before data even loads.
    await waitFor(() => expect(getByText(/Tom Ingram/)).toBeTruthy());
    const carImages = queryAllByTestId('cached-image').filter(img => img.props.source.uri?.includes('carImages'));
    expect(carImages.length).toBe(0);
  });
});

// ─── All real drivers smoke test ──────────────────────────────────────────────

describe('DriverDetailScreen - all real drivers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    AsyncStorage.getItem.mockResolvedValue(null);
    fetchResults.mockResolvedValue(EMPTY_RESULTS);
    fetchStandings.mockResolvedValue({standings: []});
  });

  const navSmoke = makeNav();

  REAL_DRIVERS.forEach(driver => {
    it(`renders without crashing: ${driver.name} (history years: ${(driver.history || []).map(h => h.year).join(', ') || 'none'})`, async () => {
      const route = makeRoute({driver});
      const {getByText, getAllByText} = renderWithProviders(
        <DriverDetailScreen route={route} navigation={navSmoke} />,
      );
      await waitFor(() => expect(getAllByText(new RegExp(driver.name.split(' ')[0])).length).toBeGreaterThan(0));
      // Active drivers must show SEASON HISTORY
      if (driver.team) {
        await waitFor(() => expect(getByText('SEASON HISTORY')).toBeTruthy());
      }
    });
  });
});

// ─── Former drivers (data/driver_careers.json) ───────────────────────────────

describe('DriverDetailScreen - former drivers', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    AsyncStorage.getItem.mockResolvedValue(null);
    fetchResults.mockResolvedValue(EMPTY_RESULTS);
    fetchStandings.mockResolvedValue({standings: []});
  });

  const PLATO = resolveDriverProfile('Jason Plato');
  const HILL = resolveDriverProfile('Jake Hill');
  // The career tile (a View holding value and label) around a label Text, so
  // a value is checked in its own tile: the same number can also appear in
  // the season list.
  const statTile = label => {
    let node = label;
    while (node && node.type !== 'View') node = node.parent;
    return node;
  };

  it('shows the former-driver header with last season and last team', async () => {
    const {getByText, getAllByText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: PLATO})} navigation={nav} />,
    );
    await waitFor(() => {
      expect(getByText('FORMER BTCC DRIVER')).toBeTruthy();
      expect(getByText('Jason PLATO')).toBeTruthy();
      expect(getByText('Last season')).toBeTruthy();
      expect(getByText('Last team')).toBeTruthy();
    });
    // Also in the season list below, so at least two of each.
    expect(getAllByText(String(PLATO.lastYear)).length).toBeGreaterThan(1);
    expect(getAllByText(PLATO.lastTeam).length).toBeGreaterThan(1);
  });

  it('has no favourite star and no photo, even when given an old car number', async () => {
    const withNumber = {...PLATO, number: 80};  // 80 is a current-grid photo
    const {getByText, queryByLabelText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: withNumber})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('FORMER BTCC DRIVER')).toBeTruthy());
    expect(queryByLabelText(/favourites/)).toBeNull();
    expect(queryByLabelText(/Photo of/)).toBeNull();
  });

  it('shows career totals summed from the archive seasons', async () => {
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: HILL})} navigation={nav} />,
    );
    const wins = HILL.history.reduce((n, h) => n + h.wins, 0);
    await waitFor(() => {
      expect(getByText('BTCC CAREER')).toBeTruthy();
      expect(getByText(String(wins))).toBeTruthy();
      expect(getByText('Poles*')).toBeTruthy();
    });
  });

  // Plato's history covers 1997-2022 (seasons before the 2004 archive come
  // from tools/scraper/pre_archive_seasons.json) and adds up to btcc.net's
  // 97 wins and 2 titles, so the tiles are plain sums with no footnote.
  it('sums the whole career, seasons before the archive included', async () => {
    const {getByText, getAllByText, queryByText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: PLATO})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('BTCC CAREER')).toBeTruthy());
    expect(PLATO.allTime).toBeNull();
    expect(within(statTile(getAllByText('Wins')[0])).getByText('97')).toBeTruthy();
    expect(within(statTile(getAllByText('Titles')[0])).getByText('2')).toBeTruthy();
    expect(within(statTile(getAllByText('Seasons')[0])).getByText(String(PLATO.history.length))).toBeTruthy();
    expect(getByText('2001')).toBeTruthy();
    expect(queryByText(/official all-time count/)).toBeNull();
    expect(queryByText(/figures start/)).toBeNull();
  });

  it("explains an official count above the seasons' sums with what they add up to", async () => {
    // Renamed so the table doesn't replace the fixture's allTime.
    const official = {...PLATO, name: 'Test Former', allTime: {wins: 100, championships: 2}};
    const {getByText, getAllByText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: official})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText("Wins are btcc.net's official all-time count. The seasons below add up to 97 wins.")).toBeTruthy());
    expect(within(statTile(getAllByText('Wins')[0])).getByText('100')).toBeTruthy();
  });

  it('names both figures when wins and titles are both above the sums', async () => {
    const official = {...PLATO, name: 'Test Former', allTime: {wins: 100, championships: 3}};
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: official})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText("Wins and titles are btcc.net's official all-time count. The seasons below add up to 97 wins and 2 titles.")).toBeTruthy());
  });

  it('shows a Production class season by its class position, not an overall place', async () => {
    const HINES = resolveDriverProfile('Luke Hines');
    const {getByText, queryByText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: HINES})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('PRODUCTION')).toBeTruthy());
    // 2003 Production class champion: class P1, no overall title.
    expect(HINES.history.find(h => h.year === 2003)).toMatchObject({pos: 0, classPos: 1, className: 'Production', isChampion: false});
    expect(queryByText('P0')).toBeNull();
    expect(queryByText('Title')).toBeNull();
  });

  it('shows only the poles note for a driver whose whole career is in the archive', async () => {
    const {getByText, queryByText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: HILL})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText(/poles are a minimum/)).toBeTruthy());
    expect(queryByText(/official all-time count/)).toBeNull();
    expect(queryByText(/Season figures start/)).toBeNull();
  });

  it('shows no footnotes for a current driver', async () => {
    const {getByText, queryByText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: DRIVER})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('BTCC CAREER')).toBeTruthy());
    expect(queryByText(/poles are a minimum/)).toBeNull();
    expect(queryByText('Poles*')).toBeNull();
  });

  it('lists every archived season and no IN PROGRESS card', async () => {
    const {getByText, queryByText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: PLATO})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('SEASON HISTORY')).toBeTruthy());
    expect(getByText('2010')).toBeTruthy();
    expect(queryByText('IN PROGRESS')).toBeNull();
    expect(fetchStandings).not.toHaveBeenCalled();
  });

  it("shares a link to the website's drivers/ page for a former driver", async () => {
    const {getByLabelText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: PLATO})} navigation={nav} />,
    );
    await waitFor(() => getByLabelText('Share driver'));
    fireEvent.press(getByLabelText('Share driver'));
    const [type, id, message] = shareContent.mock.calls[0];
    expect(type).toBe('driver');
    expect(id).toBe('Jason Plato');
    expect(message).toContain('Jason Plato - BTCC career');
    expect(message).toContain('https://btcchub.vercel.app/drivers/jason-plato?src=driver_detail');
  });

  it('shares the URL-clean slug for a name with punctuation', async () => {
    const oneill = findProfileBySlug('paul-oneill');
    const {getByLabelText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: oneill})} navigation={nav} />,
    );
    await waitFor(() => getByLabelText('Share driver'));
    fireEvent.press(getByLabelText('Share driver'));
    expect(shareContent.mock.calls[0][2]).toContain('https://btcchub.vercel.app/drivers/paul-oneill?src=driver_detail');
  });

  it('still shares a current driver to their drivers/ page', async () => {
    const {getByLabelText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: DRIVER})} navigation={nav} />,
    );
    await waitFor(() => getByLabelText('Share driver'));
    fireEvent.press(getByLabelText('Share driver'));
    expect(shareContent.mock.calls[0][2]).toContain('https://btcchub.vercel.app/drivers/tom-ingram?src=driver_detail');
  });

  it('logs the screen view with driver_type and the exit with time on screen', async () => {
    const {getByText, unmount} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({driver: PLATO})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('FORMER BTCC DRIVER')).toBeTruthy());
    expect(Analytics.screen).toHaveBeenCalledWith('driver_detail:Jason Plato', {driver_type: 'former'});
    unmount();
    expect(Analytics.driverProfileClosed).toHaveBeenCalledWith('Jason Plato', 'former', expect.any(Number));
  });

  it('opens a former driver from a drivers/:slug deep link', async () => {
    fetchDrivers.mockResolvedValue(undefined);
    fetchDriverCareers.mockResolvedValue(undefined);
    const {getByText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({slug: 'jason-plato'})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('FORMER BTCC DRIVER')).toBeTruthy());
    expect(Analytics.driverProfileNotFound).not.toHaveBeenCalled();
  });

  it('shows Driver not found and logs the failure for an unknown slug', async () => {
    fetchDrivers.mockResolvedValue({drivers: [], teams: []});
    fetchDriverCareers.mockResolvedValue({years: [2004, 2025], drivers: []});
    const {getByText, getByLabelText} = renderWithProviders(
      <DriverDetailScreen route={makeRoute({slug: 'no-such-driver'})} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('Driver not found')).toBeTruthy());
    expect(Analytics.driverProfileNotFound).toHaveBeenCalledWith('no-such-driver');
    fireEvent.press(getByLabelText('Go back'));
    expect(nav.goBack).toHaveBeenCalled();
  });

  // Every former driver in the shipped file renders. Current-grid drivers are
  // covered by the all-real-drivers block above.
  const CURRENT = new Set(REAL_DRIVERS.map(d => d.name));
  REAL_CAREERS.filter(c => !CURRENT.has(c.name)).forEach(career => {
    it(`renders without crashing: ${career.name}`, async () => {
      const driver = resolveDriverProfile(career.name);
      const {getByText} = renderWithProviders(
        <DriverDetailScreen route={makeRoute({driver})} navigation={nav} />,
      );
      await waitFor(() => expect(getByText('SEASON HISTORY')).toBeTruthy());
    });
  });
});

// ─── TeamDetailScreen ─────────────────────────────────────────────────────────

const TEAM = {
  name: 'Team Ingram',
  car: 'Toyota GR Yaris',
  founded: 2015,
  base: 'Northampton',
  entries: 2,
  bio: 'A leading BTCC outfit.',
  cardBgUrl: null,
  carImageUrl: null,
  drivers: [
    {name: 'Tom Ingram',  number: 80, imageUrl: null},
    {name: 'Dan Lloyd',   number: 81, imageUrl: null},
  ],
};

describe('TeamDetailScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    AsyncStorage.getItem.mockResolvedValue(null);
  });

  it('displays the team name', async () => {
    const route = makeRoute({team: TEAM});
    const {getByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('Team Ingram')).toBeTruthy());
  });

  it('displays the car name', async () => {
    const route = makeRoute({team: TEAM});
    const {getByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('Toyota GR Yaris')).toBeTruthy());
  });

  it('displays team bio', async () => {
    const route = makeRoute({team: TEAM});
    const {getByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('A leading BTCC outfit.')).toBeTruthy());
  });

  it('lists each driver by name', async () => {
    const route = makeRoute({team: TEAM});
    const {getByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    // formatDriverName uppercases the surname: "Tom Ingram" → "Tom INGRAM"
    await waitFor(() => {
      expect(getByText('Tom INGRAM')).toBeTruthy();
      expect(getByText('Dan LLOYD')).toBeTruthy();
    });
  });

  it('navigates to DriverDetail when a driver card is pressed', async () => {
    const route = makeRoute({team: TEAM});
    const {getByLabelText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => getByLabelText('Tom Ingram'));
    fireEvent.press(getByLabelText('Tom Ingram'));
    expect(nav.navigate).toHaveBeenCalledWith('DriverDetail', {
      driver: expect.objectContaining({name: 'Tom Ingram'}),
    });
  });

  // Regression (2026-08-24): same fix as DriversScreen's driver grid tiles -
  // TouchableOpacity's built-in fade dims the whole card via per-layer paint
  // compositing on Android (no offscreen buffer by default), briefly letting
  // the opaque number graphic behind the driver photo show through it on
  // press. Fixed by disabling the built-in fade and using a scrim overlay
  // instead (see TeamDriverCard in TeamDetailScreen.js).
  it('does not use a whole-tile opacity fade on a driver card press, and pressing in/out does not interfere with navigation', async () => {
    const route = makeRoute({team: TEAM});
    const {getByLabelText, UNSAFE_getAllByType} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => getByLabelText('Tom Ingram'));
    const {TouchableOpacity} = require('react-native');
    // getByLabelText resolves to the underlying host view - activeOpacity/
    // onPressIn/onPressOut are JS-level TouchableOpacity props that never
    // reach it, so query the composite element itself.
    const card = UNSAFE_getAllByType(TouchableOpacity).find(c => c.props.accessibilityLabel === 'Tom Ingram');
    expect(card.props.activeOpacity).toBe(1);
    expect(typeof card.props.onPressIn).toBe('function');
    expect(typeof card.props.onPressOut).toBe('function');

    card.props.onPressIn();
    card.props.onPressOut();
    fireEvent.press(getByLabelText('Tom Ingram'));
    expect(nav.navigate).toHaveBeenCalledWith('DriverDetail', {
      driver: expect.objectContaining({name: 'Tom Ingram'}),
    });
  });

  it('shows founded year in stats', async () => {
    const route = makeRoute({team: TEAM});
    const {getByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('2015')).toBeTruthy());
  });

  it('shows base location in stats', async () => {
    const route = makeRoute({team: TEAM});
    const {getByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('Northampton')).toBeTruthy());
  });

  it('shows the Cars tile on its own second row, even when the team has no race results yet', async () => {
    // Cars moved off the Founded/Base row (which now only fits those two) onto
    // the same row as Races/Wins - but Cars must still render when a brand new
    // team hasn't raced yet and Races/Wins are hidden.
    const newTeam = {...TEAM, totalRaces: 0, totalWins: 0};
    const route = makeRoute({team: newTeam});
    const {getByText, queryByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getByText('Cars')).toBeTruthy());
    expect(queryByText('Races')).toBeNull();
    expect(queryByText('Wins')).toBeNull();
  });

  it('gives the Base stat tile extra width so long "Town, County" values don\'t wrap mid-word', async () => {
    // Regression test: "Wellingborough, Northamptonshire" (CPRL) was wrapping
    // across 3 lines and breaking "Northamptonshire" mid-word because the Base
    // tile shared equal flex with the much shorter Founded/Cars tiles.
    const teamWithLongBase = {...TEAM, base: 'Wellingborough, Northamptonshire'};
    const route = makeRoute({team: teamWithLongBase});
    const {UNSAFE_getAllByType} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    const {View} = require('react-native');
    await waitFor(() => {
      const baseBox = UNSAFE_getAllByType(View).find(v =>
        [].concat(v.props.children || []).some(
          c => c?.props?.children === 'Wellingborough, Northamptonshire',
        ),
      );
      expect(baseBox).toBeTruthy();
      const flatStyle = [].concat(baseBox.props.style || []);
      expect(flatStyle.some(s => (s?.flex || 0) >= 2)).toBe(true);
    });
  });

  it('renders CAR SPECS section when carSpecs are present', async () => {
    const teamWithSpecs = {
      ...TEAM,
      carSpecs: {
        Engine: '350+bhp 2-litre turbo direct-injection',
        Gearbox: 'Xtrac 6-speed sequential',
        Drive: 'Front-wheel drive',
      },
    };
    const route = makeRoute({team: teamWithSpecs});
    const {getByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      expect(getByText('CAR SPECS')).toBeTruthy();
      expect(getByText('Engine')).toBeTruthy();
      expect(getByText('350+bhp 2-litre turbo direct-injection')).toBeTruthy();
      expect(getByText('Front-wheel drive')).toBeTruthy();
    });
  });

  it('does not render CAR SPECS section when carSpecs is absent', async () => {
    const route = makeRoute({team: TEAM});
    const {queryByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(queryByText('CAR SPECS')).toBeNull());
  });

  it('renders SPONSORS section grouped by tier when sponsors are present', async () => {
    const teamWithSponsors = {
      ...TEAM,
      sponsors: [
        {name: 'Acme Racing', tier: 'principal'},
        {name: 'Widgets Co', tier: 'technical'},
        {name: 'Tiny Decal Ltd', tier: 'decal'},
      ],
    };
    const route = makeRoute({team: teamWithSponsors});
    const {getByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      expect(getByText('SPONSORS')).toBeTruthy();
      expect(getByText('PRINCIPAL PARTNERS')).toBeTruthy();
      expect(getByText('Acme Racing')).toBeTruthy();
      expect(getByText('TECHNICAL PARTNERS')).toBeTruthy();
      expect(getByText('Widgets Co')).toBeTruthy();
      expect(getByText('ALSO ON THE CAR')).toBeTruthy();
      expect(getByText('Tiny Decal Ltd')).toBeTruthy();
    });
    // A tier with no sponsors in this team shouldn't get an empty group heading.
    expect(getByText('SPONSORS')).toBeTruthy();
  });

  it('does not render an ASSOCIATE PARTNERS heading when no sponsor has that tier', async () => {
    const teamWithSponsors = {...TEAM, sponsors: [{name: 'Acme Racing', tier: 'principal'}]};
    const route = makeRoute({team: teamWithSponsors});
    const {queryByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(queryByText('ASSOCIATE PARTNERS')).toBeNull());
  });

  it('renders the sponsorsNote caveat text when present, even with an empty sponsors list', async () => {
    // e.g. CPRL post-restructuring: livery in flux, nothing confirmed yet to list.
    const teamInFlux = {...TEAM, sponsors: [], sponsorsNote: "Livery in flux, check back soon."};
    const route = makeRoute({team: teamInFlux});
    const {getByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      expect(getByText('SPONSORS')).toBeTruthy();
      expect(getByText('Livery in flux, check back soon.')).toBeTruthy();
    });
  });

  it('does not render SPONSORS section when sponsors is empty and there is no sponsorsNote', async () => {
    const route = makeRoute({team: TEAM});
    const {queryByText} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(queryByText('SPONSORS')).toBeNull());
  });

  it('driver photo uses CachedImage when imageUrl is set and no bundled image exists', async () => {
    // getDriverImage is mocked to return null (jest.setup.js), so imageUrl triggers CachedImage.
    // Regression: this used to be a raw <Image> requesting a hardcoded "-300x300" WordPress
    // thumbnail suffix with no fallback - a 404 on that specific size (as happened for Ryan
    // Bensley's photo) silently rendered nothing. CachedImage retries the full-size original.
    const teamWithPhoto = {
      ...TEAM,
      drivers: [{name: 'Tom Ingram', number: 80, imageUrl: 'https://btcc.net/wp-content/uploads/driver.jpg'}],
    };
    const route = makeRoute({team: teamWithPhoto});
    const {getAllByTestId} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getAllByTestId('cached-image').length).toBeGreaterThanOrEqual(1));
  });

  it('driver number graphic uses CachedImage when numberImageUrl is set', async () => {
    const teamWithNumberImage = {
      ...TEAM,
      drivers: [{name: 'Tom Ingram', number: 80, numberImageUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/numberImages/80.png'}],
    };
    const route = makeRoute({team: teamWithNumberImage});
    const {getAllByTestId} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getAllByTestId('cached-image').length).toBeGreaterThanOrEqual(1));
  });

  it('team sponsor logo renders on the hero, centered above the car grid, when logoUrl is set', async () => {
    // The hero mounts whenever there's a logo or at least one driver car to show
    // (see TeamDetailScreen.js) - logoUrl alone is enough here, no car needed.
    const teamWithLogo = {
      ...TEAM,
      logoUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/logoImages/team-ingram.png',
    };
    const route = makeRoute({team: teamWithLogo});
    const {getAllByTestId} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => expect(getAllByTestId('cached-image').length).toBeGreaterThanOrEqual(1));
  });

  it('no logo image renders on the hero when logoUrl is absent', async () => {
    const teamWithCarOnly = {
      ...TEAM,
      drivers: [{name: 'Tom Ingram', number: 80, imageUrl: null, carImageUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/ingram.png'}],
    };
    const route = makeRoute({team: teamWithCarOnly});
    const {getAllByTestId} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    // Just the driver's car image - no separate logo CachedImage without logoUrl.
    await waitFor(() => {
      const images = getAllByTestId('cached-image');
      expect(images.some(img => img.props.source.uri?.includes('logoImages'))).toBe(false);
      expect(images.some(img => img.props.source.uri?.includes('carImages'))).toBe(true);
    });
  });

  // A team's hero used to show one carImageUrl representing the whole team;
  // it now shows one card per active driver's OWN car (team.drivers, already
  // filtered to the current non-reserve roster by parseGrid) - accurate for
  // a team fielding more than one livery, e.g. Steel Seal with Power Maxed
  // Racing's Dexter Patterson vs. Nick Halstead's separately-liveried "Ask GVT" car.
  describe('hero shows each driver\'s own car', () => {
    it("renders one car image per driver, using each driver's own carImageUrl", async () => {
      const teamWithTwoCars = {
        ...TEAM,
        drivers: [
          {name: 'Dexter Patterson', number: 17, imageUrl: null, carImageUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/patterson.png'},
          {name: 'Nick Halstead',    number: 55, imageUrl: null, carImageUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/halstead.webp'},
        ],
      };
      const route = makeRoute({team: teamWithTwoCars});
      const {getAllByTestId} = renderWithProviders(
        <TeamDetailScreen route={route} navigation={nav} />,
      );
      await waitFor(() => {
        const carUris = getAllByTestId('cached-image')
          .map(img => img.props.source.uri)
          .filter(uri => uri?.includes('carImages'));
        // Rewritten to the -thumb variant (see TeamDetailScreen.js's
        // carThumbUrl) - a car card here only ever renders at a couple
        // hundred px, not the full-size original's 1536x1024.
        expect(carUris.sort()).toEqual([
          'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/halstead-thumb.webp',
          'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/patterson-thumb.png',
        ]);
      });
    });

    // Regression guard: a driver-name caption used to sit under each car
    // cutout, but it read poorly against some teams' hero backgrounds (e.g.
    // NAPA Racing UK's gold) and was removed 2026-08-22, by request. Each
    // driver's name still appears once, in the DRIVERS grid further down -
    // just not duplicated here.
    it('does not show a driver-name caption under each car', async () => {
      const teamWithTwoCars = {
        ...TEAM,
        drivers: [
          {name: 'Dexter Patterson', number: 17, imageUrl: null, carImageUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/patterson.png'},
          {name: 'Nick Halstead',    number: 55, imageUrl: null, carImageUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/halstead.webp'},
        ],
      };
      const route = makeRoute({team: teamWithTwoCars});
      const {getAllByText} = renderWithProviders(
        <TeamDetailScreen route={route} navigation={nav} />,
      );
      // formatDriverName uppercases the surname - each name should appear
      // exactly once (the DRIVERS grid entry), not twice (grid + caption).
      await waitFor(() => {
        expect(getAllByText('Dexter PATTERSON').length).toBe(1);
        expect(getAllByText('Nick HALSTEAD').length).toBe(1);
      });
    });

    it('skips a driver with no carImageUrl of their own (e.g. a reserve with no car cutout yet)', async () => {
      const teamWithOneCarMissing = {
        ...TEAM,
        drivers: [
          {name: 'Tom Ingram', number: 80, imageUrl: null, carImageUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/ingram.png'},
          {name: 'Max Buxton', number: 19, imageUrl: null, carImageUrl: ''},
        ],
      };
      const route = makeRoute({team: teamWithOneCarMissing});
      const {getAllByTestId} = renderWithProviders(
        <TeamDetailScreen route={route} navigation={nav} />,
      );
      await waitFor(() => {
        const carUris = getAllByTestId('cached-image')
          .map(img => img.props.source.uri)
          .filter(uri => uri?.includes('carImages'));
        expect(carUris).toEqual(['https://raw.githubusercontent.com/yacobwood/BTCC/main/data/carImages/ingram-thumb.png']);
      });
    });

    it('shows the hero with no car cards when no driver has a carImageUrl and there is no logo either', async () => {
      const teamWithNeither = {...TEAM, drivers: [{name: 'Max Buxton', number: 19, imageUrl: null, carImageUrl: ''}]};
      const route = makeRoute({team: teamWithNeither});
      const {queryAllByTestId} = renderWithProviders(
        <TeamDetailScreen route={route} navigation={nav} />,
      );
      await waitFor(() => {
        const carUris = queryAllByTestId('cached-image')
          .map(img => img.props.source.uri)
          .filter(uri => uri?.includes('carImages'));
        expect(carUris).toEqual([]);
      });
    });
  });

  it('uses the standard, larger logo box on the hero when team.smallLogo is not set', async () => {
    const teamWithLogo = {
      ...TEAM,
      logoUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/logoImages/team-ingram.png',
    };
    const route = makeRoute({team: teamWithLogo});
    const {getAllByTestId} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      const logoImg = getAllByTestId('cached-image').find(img => img.props.source.uri.includes('logoImages'));
      expect(logoImg.props.style.width).toBe('55%');
    });
  });

  it('uses the smaller logo box on the hero when team.smallLogo is set (e.g. Steel Seal)', async () => {
    // Regression test: shrinking teamLogoImg directly (instead of adding this
    // dedicated smallLogo-only override) shrank every other team's hero logo
    // too - reported live after the first attempt at this fix.
    const teamWithSmallLogo = {
      ...TEAM,
      logoUrl: 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/logoImages/team-ingram.png',
      smallLogo: true,
    };
    const route = makeRoute({team: teamWithSmallLogo});
    const {getAllByTestId} = renderWithProviders(
      <TeamDetailScreen route={route} navigation={nav} />,
    );
    await waitFor(() => {
      const logoImg = getAllByTestId('cached-image').find(img => img.props.source.uri.includes('logoImages'));
      expect(logoImg.props.style.width).toBe('45%');
    });
  });
});
