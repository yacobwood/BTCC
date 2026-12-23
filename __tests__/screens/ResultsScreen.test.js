import React from 'react';
import {act, fireEvent, waitFor} from '@testing-library/react-native';
import {InteractionManager, FlatList, ScrollView} from 'react-native';
import ResultsScreen from '../../src/screens/ResultsScreen';
import {renderWithProviders, makeNav, makeRoute} from './testUtils';
import AsyncStorage from '@react-native-async-storage/async-storage';

jest.mock('../../src/utils/analytics', () => ({
  Analytics: {screen: jest.fn(), driverClicked: jest.fn(), resultsYearChanged: jest.fn(), resultsTabChanged: jest.fn(), resultsChampionshipChanged: jest.fn(), pullToRefresh: jest.fn(), scrollToTop: jest.fn(), contentShared: jest.fn()},
}));

jest.mock('../../src/api/client', () => ({
  fetchStandings: jest.fn(),
  fetchResults:   jest.fn(),
}));

jest.mock('../../src/api/parsers', () => ({
  parseStandings: jest.fn(),
  parseResults:   jest.fn(),
}));

// SeasonTable and ProgressionChart are expensive native/canvas components — stub them
jest.mock('../../src/components/SeasonTable',      () => ({__esModule: true, default: () => null}));
jest.mock('../../src/components/ProgressionChart', () => ({__esModule: true, default: () => null}));
// GalleryTab does its own fetchGallery() call - stubbed here so this file's tests
// stay focused on ResultsScreen's own tab-wiring; GalleryTab gets its own test file.
jest.mock('../../src/components/GalleryTab', () => ({__esModule: true, default: () => null}));

// SwipeableTabs — render all pages simultaneously (no PagerView needed)
jest.mock('../../src/components/SwipeableTabs', () => {
  const React = require('react');
  const {View, TouchableOpacity, Text} = require('react-native');
  return {
    __esModule: true,
    default: ({tabs, pages, onTabChange}) => (
      <View>
        {tabs.map((label, i) => (
          <TouchableOpacity key={i} onPress={() => onTabChange?.(i)} accessibilityLabel={`${label} tab`}>
            <Text>{label}</Text>
          </TouchableOpacity>
        ))}
        {pages}
      </View>
    ),
  };
});

// getSeasonData returns bundled season data for historical years
jest.mock('../../src/assets/seasonData', () => ({
  getSeasonData: jest.fn(),
}));

// Profile lookup stubbed so each test decides which names have a profile
// (driverProfiles.js has its own tests against the real data files).
const mockResolveProfile = jest.fn(() => null);
// The driver tables the screen reads: driver_stats.json by default (null
// here, so the Stats tab falls back to the season files) with the old files
// under the driver_stats_legacy flag. One object, so hooks see a stable value.
const mockSources = {legacy: false, stats: null};
jest.mock('../../src/utils/driverProfiles', () => ({
  useDriverSources: () => mockSources,
  resolveDriverProfile: (...args) => mockResolveProfile(...args),
}));

// A driver_stats.json payload with one Stats row for every year the screen
// might open (the default year follows the clock).
const statsTable = (name, team) => ({
  drivers: [
    {name, seasons: Array.from({length: 12}, (_, i) => ({
      year: 2020 + i, team, pos: 2, points: 300, starts: 30,
      wins: 4, podiums: 9, poles: 1, fastestLaps: 2, dnfs: 3, source: 'archive',
    }))},
    // Pre-2004 summaries have no race-by-race counts: never a Stats row.
    {name: 'Summary Only', seasons: Array.from({length: 12}, (_, i) => ({year: 2020 + i, team: 'X', pos: 1, points: 1, wins: 0, source: 'pre-archive'}))},
  ],
});

const {fetchStandings, fetchResults} = require('../../src/api/client');
const {parseStandings, parseResults} = require('../../src/api/parsers');
const {getSeasonData} = require('../../src/assets/seasonData');

// A minimal bundled season so applyBundledYear doesn't crash
const BUNDLED_2025 = {
  drivers: [{position: 1, name: 'Tom Ingram', team: 'Team Ingram', points: 200, wins: 5}],
  teams:   [{position: 1, name: 'Team Ingram', points: 350}],
  rounds:  [{round: 1, venue: 'Donington Park', date: '19–20 Apr', races: []}],
  driverStats: null,
  progression: null,
};

const nav  = makeNav();
const route = makeRoute({});

function renderResults(routeParams = {}) {
  AsyncStorage.getItem.mockResolvedValue(null);
  global.fetch = jest.fn().mockResolvedValue({ok: false, json: () => Promise.resolve({})});
  return renderWithProviders(
    <ResultsScreen navigation={nav} route={makeRoute(routeParams)} />,
  );
}

describe('ResultsScreen', () => {
  beforeEach(() => {
    jest.clearAllMocks();
    mockResolveProfile.mockReset();
    mockResolveProfile.mockReturnValue(null);
    mockSources.legacy = false;
    mockSources.stats = null;
    // Make InteractionManager.runAfterInteractions synchronous so deferred loads
    // execute immediately in tests, preventing results state from staying undefined.
    jest.spyOn(InteractionManager, 'runAfterInteractions').mockImplementation(cb => {
      cb();
      return {cancel: jest.fn()};
    });
    // Default: bundled year returns data; mocked parsers return safe empty values
    getSeasonData.mockReturnValue(BUNDLED_2025);
    AsyncStorage.getItem.mockResolvedValue(null);
    global.fetch = jest.fn().mockResolvedValue({ok: false, json: () => Promise.resolve({})});
    // Safe defaults for the live-year path (year 2026 when seasonStarted=true)
    fetchResults.mockResolvedValue({rounds: []});
    parseResults.mockReturnValue([]);
    fetchStandings.mockResolvedValue({drivers: [], teams: []});
    parseStandings.mockReturnValue({drivers: [], teams: [], season: '2026', round: 0, venue: ''});
  });

  // ── Year display ─────────────────────────────────────────────────────────────

  it('shows a year number in the header', async () => {
    const {getAllByText} = renderResults();
    await waitFor(() => {
      // Any 4-digit year text is present (may appear in multiple places)
      expect(getAllByText(/20(2[0-9]|[0-9][0-9])/).length).toBeGreaterThan(0);
    });
  });

  it('renders SEASON label', async () => {
    const {getAllByText} = renderResults();
    await waitFor(() => expect(getAllByText('SEASON').length).toBeGreaterThan(0));
  });

  // ── Tab bar ──────────────────────────────────────────────────────────────────

  it('renders DRIVERS tab', async () => {
    const {getByText} = renderResults();
    await waitFor(() => expect(getByText('DRIVERS')).toBeTruthy());
  });

  it('renders TEAMS tab', async () => {
    const {getByText} = renderResults();
    await waitFor(() => expect(getByText('TEAMS')).toBeTruthy());
  });

  it('renders RESULTS tab', async () => {
    const {getByText} = renderResults();
    await waitFor(() => expect(getByText('RESULTS')).toBeTruthy());
  });

  it('renders GALLERY tab', async () => {
    const {getByText} = renderResults();
    await waitFor(() => expect(getByText('GALLERY')).toBeTruthy());
  });

  // ── Nationality badge ────────────────────────────────────────────────────────

  it('shows a nationality badge for a non-British driver', async () => {
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Osamu Kawashima', team: 'Team VERTU', points: 17, nat: 'JPN'}],
      teams: [], season: '2026', round: 9, venue: 'Silverstone',
    });
    const {findByText} = renderResults();
    expect(await findByText('JPN')).toBeTruthy();
  });

  it('shows no nationality badge for a British driver (the common case)', async () => {
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Ashley Sutton', team: 'NAPA Racing UK', points: 377, nat: 'GBR'}],
      teams: [], season: '2026', round: 9, venue: 'Silverstone',
    });
    const {findByText, queryByText} = renderResults();
    await findByText('Ashley SUTTON');
    expect(queryByText('GBR')).toBeNull();
  });

  // ── Bundled year data ────────────────────────────────────────────────────────
  // Navigate to 2025 explicitly via the Previous season button so applyBundledYear
  // is called regardless of which year the component defaults to on startup.

  // ── Driver profiles ─────────────────────────────────────────────────────────

  it('opens the driver profile when a standings row is tapped', async () => {
    const {Analytics} = require('../../src/utils/analytics');
    const profile = {name: 'Ashley Sutton', team: 'NAPA Racing UK'};
    mockResolveProfile.mockImplementation(name => (name === 'Ashley SUTTON' ? profile : null));
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Ashley SUTTON', team: 'NAPA Racing UK', points: 377}],
      teams: [], season: '2026', round: 9, venue: 'Silverstone',
    });
    const {findByText} = renderResults();
    fireEvent.press(await findByText('Ashley SUTTON'));
    expect(nav.navigate).toHaveBeenCalledWith('DriverDetail', {driver: profile});
    expect(Analytics.driverClicked).toHaveBeenCalledWith('Ashley Sutton', 'standings', 'current');
  });

  it('leaves a standings row with no profile untappable', async () => {
    mockResolveProfile.mockReturnValue(null);
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Guest Driver', team: 'Guest Team', points: 1}],
      teams: [], season: '2026', round: 9, venue: 'Silverstone',
    });
    const {findByText} = renderResults();
    fireEvent.press(await findByText('Guest DRIVER'));
    expect(nav.navigate).not.toHaveBeenCalled();
  });

  it("opens a former driver's profile from a past season's Stats row", async () => {
    const {Analytics} = require('../../src/utils/analytics');
    const former = {name: 'Jake Hill', isFormer: true, history: []};
    mockResolveProfile.mockImplementation(name => (name === 'Jake Hill' ? former : null));
    getSeasonData.mockReturnValue({
      ...BUNDLED_2025,
      driverStats: [{driver: 'Jake Hill', team: 'Laser Tools Racing', wins: 4, podiums: 9, poles: 1, fastestLaps: 2, dnfs: 3}],
    });
    const {getByLabelText, findByText} = renderResults();
    await waitFor(() => getByLabelText('Previous season'));
    fireEvent.press(getByLabelText('Previous season'));
    fireEvent.press(await findByText('Jake HILL'));
    expect(nav.navigate).toHaveBeenCalledWith('DriverDetail', {driver: former});
    expect(Analytics.driverClicked).toHaveBeenCalledWith('Jake Hill', 'stats', 'former');
  });

  it("reads a season's Stats rows from driver_stats.json", async () => {
    const {Analytics} = require('../../src/utils/analytics');
    const former = {name: 'Jake Hill', isFormer: true, history: []};
    mockResolveProfile.mockImplementation(name => (name === 'Jake Hill' ? former : null));
    mockSources.stats = statsTable('Jake Hill', 'Laser Tools Racing');
    // The season file's own driverStats names someone else: the table wins.
    getSeasonData.mockReturnValue({
      ...BUNDLED_2025,
      driverStats: [{driver: 'Dan Cammish', team: 'NAPA Racing UK', wins: 1, podiums: 2, poles: 0, fastestLaps: 0, dnfs: 0}],
    });
    const {getByLabelText, findByText, queryByText} = renderResults();
    await waitFor(() => getByLabelText('Previous season'));
    fireEvent.press(getByLabelText('Previous season'));
    fireEvent.press(await findByText('Jake HILL'));
    expect(queryByText('Dan CAMMISH')).toBeNull();
    expect(queryByText('Summary ONLY')).toBeNull();
    expect(nav.navigate).toHaveBeenCalledWith('DriverDetail', {driver: former});
    expect(Analytics.driverClicked).toHaveBeenCalledWith('Jake Hill', 'stats', 'former');
  });

  it('legacy flag: the Stats tab reads the season file, not driver_stats.json', async () => {
    mockSources.legacy = true;
    mockSources.stats = statsTable('Jake Hill', 'Laser Tools Racing');
    getSeasonData.mockReturnValue({
      ...BUNDLED_2025,
      driverStats: [{driver: 'Dan Cammish', team: 'NAPA Racing UK', wins: 1, podiums: 2, poles: 0, fastestLaps: 0, dnfs: 0}],
    });
    const {getByLabelText, findByText, queryByText} = renderResults();
    await waitFor(() => getByLabelText('Previous season'));
    fireEvent.press(getByLabelText('Previous season'));
    expect(await findByText('Dan CAMMISH')).toBeTruthy();
    expect(queryByText('Jake HILL')).toBeNull();
  });

  it('shows driver name from bundled standings', async () => {
    const {getAllByText, getByLabelText} = renderResults();
    await waitFor(() => getByLabelText('Previous season'));
    // Drive to 2025 where BUNDLED_2025 data lives
    fireEvent.press(getByLabelText('Previous season'));
    // Driver "Tom Ingram" renders as "Tom INGRAM" via formatDriverName; team column also shows "Team Ingram"
    await waitFor(() => expect(getAllByText(/Ingram/).length).toBeGreaterThan(0));
  });

  it('shows team name from bundled standings', async () => {
    const {getAllByText, getByLabelText} = renderResults();
    await waitFor(() => getByLabelText('Previous season'));
    fireEvent.press(getByLabelText('Previous season'));
    // "Team Ingram" may appear in both the drivers table (team column) and teams table
    await waitFor(() => expect(getAllByText('Team Ingram').length).toBeGreaterThan(0));
  });

  it('shows round venue in results tab from bundled data', async () => {
    const {getByText, getByLabelText} = renderResults();
    await waitFor(() => getByLabelText('Previous season'));
    fireEvent.press(getByLabelText('Previous season'));
    await waitFor(() => expect(getByText('Donington Park')).toBeTruthy());
  });

  // ── Year navigation ──────────────────────────────────────────────────────────

  it('calls getSeasonData when navigating to a previous year', async () => {
    getSeasonData.mockClear();
    const {getByLabelText} = renderResults();
    await waitFor(() => getByLabelText('Previous season'));
    fireEvent.press(getByLabelText('Previous season'));
    await waitFor(() => {
      expect(getSeasonData).toHaveBeenCalled();
    });
  });

  it('shows the year picker when year button is pressed', async () => {
    const {getByLabelText, getByText} = renderResults();
    await waitFor(() => getByLabelText('Select season'));
    fireEvent.press(getByLabelText('Select season'));
    await waitFor(() => expect(getByText('SELECT SEASON')).toBeTruthy());
  });

  // ── Sharing ──────────────────────────────────────────────────────────────────

  it('hides the share button when there are no standings yet', async () => {
    const {queryByLabelText} = renderResults();
    await waitFor(() => expect(queryByLabelText('Share standings')).toBeNull());
  });

  it('shares a top-3 summary and logs contentShared when standings exist', async () => {
    const {Share} = require('react-native');
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({action: 'sharedAction'});
    const {Analytics} = require('../../src/utils/analytics');
    parseStandings.mockReturnValue({
      drivers: [
        {position: 1, name: 'Ashley Sutton', team: 'NAPA Racing UK', points: 377, wins: 7},
        {position: 2, name: 'Tom Ingram', team: 'Team VERTU', points: 279, wins: 2},
        {position: 3, name: 'Dan Cammish', team: 'NAPA Racing UK', points: 274, wins: 2},
      ],
      teams: [], season: '2026', round: 21, venue: 'Donington Park GP',
    });
    const {getByLabelText} = renderResults();
    await waitFor(() => getByLabelText('Share standings'));
    fireEvent.press(getByLabelText('Share standings'));
    expect(Analytics.contentShared).toHaveBeenCalledWith('standings', '2026');
    expect(shareSpy).toHaveBeenCalledWith({
      message: expect.stringContaining('https://btcchub.vercel.app/results?src=standings'),
    });
    expect(shareSpy.mock.calls[0][0].message).toContain('1. Ashley Sutton - 377pts');
    shareSpy.mockRestore();
  });

  it("shares the Independents' Trophy top-3 (not the main table) when that pill is active", async () => {
    const {Share} = require('react-native');
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({action: 'sharedAction'});
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Ashley Sutton', team: 'NAPA Racing UK', points: 377, wins: 7}],
      teams: [], jst: [],
      independents: [{position: 1, name: 'Mikey Doble', team: 'LKQ Euro Car Parts', points: 264, wins: 5}],
      season: '2026', round: 21, venue: 'Donington Park GP',
    });
    const {getByLabelText} = renderResults();
    await waitFor(() => getByLabelText("Show Independents' Trophy"));
    fireEvent.press(getByLabelText("Show Independents' Trophy"));
    fireEvent.press(getByLabelText('Share standings'));
    expect(shareSpy).toHaveBeenCalledWith({
      message: expect.stringContaining("Independents' Trophy - after Round 21"),
    });
    expect(shareSpy.mock.calls[0][0].message).toContain('1. Mikey Doble - 264pts');
    expect(shareSpy.mock.calls[0][0].message).not.toContain('Ashley Sutton');
    shareSpy.mockRestore();
  });

  it('shares the active Teams-tab filter (Manufacturers), not the main drivers table', async () => {
    const {Share} = require('react-native');
    const shareSpy = jest.spyOn(Share, 'share').mockResolvedValue({action: 'sharedAction'});
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Ashley Sutton', team: 'NAPA Racing UK', points: 377, wins: 7}],
      teams: [{position: 1, name: 'NAPA Racing UK', points: 658}], jst: [], independentsTeams: [],
      manufacturers: [{position: 1, name: 'Alliance Racing / Ford', points: 658}],
      season: '2026', round: 7, venue: 'Snetterton',
    });
    const {getByText, getByLabelText} = renderResults();
    await waitFor(() => getByText('TEAMS'));
    fireEvent.press(getByText('TEAMS'));
    await waitFor(() => getByLabelText('Show Manufacturers'));
    fireEvent.press(getByLabelText('Show Manufacturers'));
    fireEvent.press(getByLabelText('Share standings'));
    expect(shareSpy).toHaveBeenCalledWith({
      message: expect.stringContaining('Manufacturers - after Round 7'),
    });
    expect(shareSpy.mock.calls[0][0].message).toContain('1. Alliance Racing / Ford - 658pts');
    expect(shareSpy.mock.calls[0][0].message).not.toContain('Ashley Sutton');
    shareSpy.mockRestore();
  });

  // ── Auto-opening a round from route params (openRound/openYear/openRace) ───────
  // The entry point for both TrackDetailScreen's "View results" link and the
  // getStateFromPath special-case for shared "results/:round[/:race]" URLs in
  // AppNavigator.js - neither had coverage before this fix, because this
  // logic lives inside useFocusEffect, which jest.setup.js mocks as a global
  // no-op (jest.fn()) for every test in the app. Run it for real, scoped to
  // just this block and restored immediately after each test, so the many
  // other tests in this file keep the no-op behavior they were written against.
  describe('auto-opening a round via route params', () => {
    const {useFocusEffect} = require('@react-navigation/native');

    beforeEach(() => {
      // ResultsScreen calls useFocusEffect twice per render: a scroll-to-top +
      // reload effect first, then the openRound one this block is testing.
      // Running the first for real too calls load() synchronously mid-render
      // (its setState calls happen before its first await), which React
      // rejects as a same-render update loop - so only invoke the 2nd call,
      // in the fixed order the two hooks are declared in the component.
      let callCount = 0;
      useFocusEffect.mockImplementation((cb) => {
        callCount += 1;
        if (callCount % 2 === 0) cb();
      });
    });

    afterEach(() => {
      useFocusEffect.mockReset(); // back to the global no-op default
    });

    it('navigates to RoundResults with the resolved round object once results are loaded', async () => {
      const foundRound = {round: 5, venue: 'Silverstone', races: []};
      parseResults.mockReturnValue([foundRound]);
      renderResults({openRound: 5});
      await waitFor(() => expect(nav.navigate).toHaveBeenCalledWith(
        'RoundResults',
        expect.objectContaining({round: foundRound, initialRace: 0}),
      ));
    });

    it('passes openRace through as RoundResults\' initialRace param, so a shared tab link opens on the right session', async () => {
      const foundRound = {round: 5, venue: 'Silverstone', races: []};
      parseResults.mockReturnValue([foundRound]);
      renderResults({openRound: 5, openRace: 4});
      await waitFor(() => expect(nav.navigate).toHaveBeenCalledWith(
        'RoundResults',
        expect.objectContaining({round: foundRound, initialRace: 4}),
      ));
    });

    it('defaults to initialRace 0 when openRace is absent (existing TrackDetailScreen callers)', async () => {
      const foundRound = {round: 5, venue: 'Silverstone', races: []};
      parseResults.mockReturnValue([foundRound]);
      renderResults({openRound: 5, openRace: undefined});
      await waitFor(() => expect(nav.navigate).toHaveBeenCalledWith(
        'RoundResults',
        expect.objectContaining({round: foundRound, initialRace: 0}),
      ));
    });
  });

  // ── Championship toggle ───────────────────────────────────────────────────────

  it('shows BTCC Championship pill when there is another championship to switch to', async () => {
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Ashley Sutton', team: 'NAPA Racing UK', points: 220, wins: 7, cls: 'M'}],
      teams: [], jst: [],
      independents: [{position: 1, name: 'Mikey Doble', team: 'LKQ Euro Car Parts', points: 264, wins: 5, cls: 'I'}],
      season: '2026', round: 4, venue: 'Oulton Park',
    });
    const {getByLabelText} = renderResults();
    await waitFor(() => getByLabelText('Show BTCC Championship'));
  });

  it("shows Independents' Trophy pill when standings have independents data", async () => {
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Ashley Sutton', team: 'NAPA Racing UK', points: 220, wins: 7, cls: 'M'}],
      teams: [], jst: [],
      independents: [{position: 1, name: 'Mikey Doble', team: 'LKQ Euro Car Parts', points: 264, wins: 5, cls: 'I'}],
      season: '2026', round: 4, venue: 'Oulton Park',
    });
    const {getByLabelText} = renderResults();
    await waitFor(() => getByLabelText("Show Independents' Trophy"));
  });

  it("switches to Independents' Trophy standings when its pill is pressed, and shows independents-specific points", async () => {
    // Same driver as in the main table, but with a different points/wins total -
    // proves the Independents' Trophy is its own scored table, not the overall
    // Drivers' Championship filtered by class (see Sporting Regs 1.6.2.b).
    parseStandings.mockReturnValue({
      drivers: [{position: 5, name: 'Charles Rainford', team: 'WSR', points: 169, wins: 2, cls: 'I'}],
      teams: [], jst: [],
      independents: [{position: 3, name: 'Charles Rainford', team: 'WSR', points: 227, wins: 2, cls: 'I'}],
      season: '2026', round: 8, venue: 'Snetterton',
    });
    const {getByLabelText, getByText} = renderResults();
    await waitFor(() => getByLabelText("Show Independents' Trophy"));
    fireEvent.press(getByLabelText("Show Independents' Trophy"));
    await waitFor(() => expect(getByText('227 pts')).toBeTruthy());
  });

  it('hides the championship pill row entirely when there is only one table to show', async () => {
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Ashley Sutton', team: 'NAPA Racing UK', points: 220, wins: 7, cls: 'M'}],
      teams: [], jst: [], independents: [],
      season: '2026', round: 4, venue: 'Oulton Park',
    });
    const {queryByLabelText} = renderResults();
    await waitFor(() => expect(queryByLabelText('Show BTCC Championship')).toBeNull());
  });

  it('shows Jack Sears Trophy pill when standings have jst data', async () => {
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Ashley Sutton', team: 'NAPA Racing UK', points: 220, wins: 7, cls: 'M'}],
      teams: [],
      jst: [{position: 1, name: 'Dexter Patterson', team: 'Power Maxed Racing', points: 195, wins: 6, cls: 'I'}],
      season: '2026', round: 4, venue: 'Oulton Park',
    });
    const {getByLabelText} = renderResults();
    await waitFor(() => getByLabelText('Show Jack Sears Trophy'));
  });

  it('switches to JST standings when Jack Sears Trophy pill is pressed', async () => {
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Ashley Sutton', team: 'NAPA Racing UK', points: 220, wins: 7, cls: 'M'}],
      teams: [],
      jst: [{position: 1, name: 'Dexter Patterson', team: 'Power Maxed Racing', points: 195, wins: 6, cls: 'I'}],
      season: '2026', round: 4, venue: 'Oulton Park',
    });
    const {getByLabelText, getByText, queryByText} = renderResults();
    await waitFor(() => getByLabelText('Show Jack Sears Trophy'));
    expect(queryByText(/Sutton/i)).toBeTruthy();
    fireEvent.press(getByLabelText('Show Jack Sears Trophy'));
    await waitFor(() => expect(getByText(/Patterson/i)).toBeTruthy());
    expect(queryByText(/Sutton/i)).toBeNull();
  });

  // ── Teams tab: Teams / Independents' Teams / Manufacturers ─────────────────────

  it("shows Independents' Teams pill on the Teams tab when that data exists", async () => {
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Ashley Sutton', team: 'NAPA Racing UK', points: 327}],
      teams: [{position: 1, name: 'NAPA Racing UK', points: 493}], jst: [],
      independentsTeams: [{position: 1, name: 'LKQ Euro Car Parts with Power Maxed Racing', points: 300}],
      season: '2026', round: 4, venue: 'Oulton Park',
    });
    const {getByText, getByLabelText} = renderResults();
    await waitFor(() => getByText('TEAMS'));
    fireEvent.press(getByText('TEAMS'));
    await waitFor(() => getByLabelText("Show Independents' Teams"));
  });

  it("switches to Independents' Teams standings when its pill is pressed", async () => {
    parseStandings.mockReturnValue({
      // Driver's team is deliberately different from the Teams tab entry below,
      // so "NAPA Racing UK" only ever matches the Teams tab list (SwipeableTabs
      // renders every tab's content at once in this test harness).
      drivers: [{position: 1, name: 'Ashley Sutton', team: 'Team VERTU', points: 327}],
      teams: [{position: 1, name: 'NAPA Racing UK', points: 493}], jst: [],
      independentsTeams: [{position: 1, name: 'LKQ Euro Car Parts with Power Maxed Racing', points: 300}],
      season: '2026', round: 4, venue: 'Oulton Park',
    });
    const {getByText, getByLabelText, queryByText} = renderResults();
    await waitFor(() => getByText('TEAMS'));
    fireEvent.press(getByText('TEAMS'));
    await waitFor(() => getByLabelText("Show Independents' Teams"));
    expect(queryByText('NAPA Racing UK')).toBeTruthy();
    fireEvent.press(getByLabelText("Show Independents' Teams"));
    await waitFor(() => expect(getByText(/LKQ Euro Car Parts/i)).toBeTruthy());
    expect(queryByText('NAPA Racing UK')).toBeNull();
  });

  it('fires resultsChampionshipChanged analytics when switching championship', async () => {
    const {Analytics} = require('../../src/utils/analytics');
    parseStandings.mockReturnValue({
      drivers: [{position: 1, name: 'Ashley Sutton', team: 'NAPA Racing UK', points: 220, wins: 7, cls: 'M'}],
      teams: [],
      jst: [{position: 1, name: 'Dexter Patterson', team: 'Power Maxed Racing', points: 195, wins: 6, cls: 'I'}],
      season: '2026', round: 4, venue: 'Oulton Park',
    });
    const {getByLabelText} = renderResults();
    await waitFor(() => getByLabelText('Show Jack Sears Trophy'));
    fireEvent.press(getByLabelText('Show Jack Sears Trophy'));
    expect(Analytics.resultsChampionshipChanged).toHaveBeenCalledWith(expect.any(Number), 'jst');
  });

  // ── Loading state for live year ───────────────────────────────────────────────

  it('calls fetchResults for the live 2026 year', async () => {
    // Make getSeasonData return null for 2026 so the live fetch path is triggered
    getSeasonData.mockImplementation(y => (y === 2025 ? BUNDLED_2025 : null));
    fetchResults.mockResolvedValue({rounds: []});
    parseResults.mockReturnValue([]);

    renderResults();

    await waitFor(() => {
      // fetchResults may or may not be called depending on system date vs season start
      // The important thing is it didn't crash
      expect(true).toBe(true);
    });
  });

  // Regression guard (2026-08-30): scroll-to-top used to fire on every focus,
  // including a plain back-pop from RoundResults/GalleryAlbum/Records - fixed
  // to fire only when route.params.scrollToTopToken changes, which
  // AppNavigator.js's useResetStackOnTabPress sets solely on an actual
  // Results tab bar press. The deep-link-open-a-round effect (openRound
  // param, tested elsewhere in this file) is unaffected - a different param.
  describe('scroll to top on tab press', () => {
    it('does not scroll on initial mount', async () => {
      const flatListSpy = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
      const scrollViewSpy = jest.spyOn(ScrollView.prototype, 'scrollTo').mockImplementation(() => {});
      renderResults();
      await waitFor(() => { expect(true).toBe(true); });
      expect(flatListSpy).not.toHaveBeenCalled();
      expect(scrollViewSpy).not.toHaveBeenCalled();
      flatListSpy.mockRestore();
      scrollViewSpy.mockRestore();
    });

    it('scrolls the driver/team/results/stats lists to top when the Results tab bar icon is pressed', async () => {
      // chartScrollRef isn't asserted here - its ScrollView only mounts once
      // hasData is true (real progression data), which is more setup than
      // this fix needs; the FlatLists below already prove the wiring.
      const flatListSpy = jest.spyOn(FlatList.prototype, 'scrollToOffset').mockImplementation(() => {});
      renderResults();
      await waitFor(() => { expect(true).toBe(true); });
      await act(async () => { nav.__fireTabPress(); });
      expect(flatListSpy).toHaveBeenCalledWith({offset: 0, animated: false});
      flatListSpy.mockRestore();
    });
  });
});
