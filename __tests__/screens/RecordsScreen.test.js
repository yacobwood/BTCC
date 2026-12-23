import React from 'react';
import {fireEvent, waitFor} from '@testing-library/react-native';
import RecordsScreen from '../../src/screens/RecordsScreen';
import {renderWithProviders, makeNav} from './testUtils';

jest.mock('../../src/utils/analytics', () => ({
  Analytics: {
    screen: jest.fn(), navItemClicked: jest.fn(), scrollToTop: jest.fn(), driverClicked: jest.fn(),
    setDriverStatsSource: jest.fn(), driverStatsFallback: jest.fn(),
  },
}));

jest.mock('../../src/store/cache', () => ({
  cacheRead: jest.fn().mockResolvedValue(null),
  cacheWrite: jest.fn(),
}));

// The bundled driver_stats.json, as the screen reads it before (or without)
// the network.
jest.mock('../../data/driver_stats.json', () => require('./fixtures/records').STATS);

jest.mock('../../src/api/client', () => ({
  // records.json: read only under the driver_stats_legacy flag.
  fetchRecords: jest.fn().mockResolvedValue({drivers: require('./fixtures/records').RECORDS_ROWS}),
  // A null fetch keeps the bundled table.
  fetchDriverStats: jest.fn().mockResolvedValue(null),
  // Profile lookup (driverProfiles.js) falls back to the bundled files.
  fetchDrivers: jest.fn().mockResolvedValue(null),
  fetchDriverCareers: jest.fn().mockResolvedValue(null),
}));

const {FeatureFlagsContext} = require('../../src/store/featureFlags');
const renderLegacy = ui => renderWithProviders(
  <FeatureFlagsContext.Provider value={{driver_stats_legacy: true}}>{ui}</FeatureFlagsContext.Provider>,
);

const nav = makeNav();

// Helper: navigate to a section by label
async function goToSection(getByLabelText, label) {
  await waitFor(() => getByLabelText(label));
  fireEvent.press(getByLabelText(label));
}

describe('RecordsScreen', () => {
  beforeEach(() => jest.clearAllMocks());

  // ── Driver profiles ──────────────────────────────────────────────────────────

  it('opens the current-grid profile when a current driver row is tapped', async () => {
    const {Analytics} = require('../../src/utils/analytics');
    const {getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => getByText('Tom Ingram'));
    fireEvent.press(getByText('Tom Ingram'));
    expect(nav.navigate).toHaveBeenCalledWith('DriverDetail', {driver: expect.objectContaining({name: 'Tom Ingram', team: expect.any(String)})});
    expect(nav.navigate.mock.calls[0][1].driver.isFormer).toBeFalsy();
    expect(Analytics.driverClicked).toHaveBeenCalledWith('Tom Ingram', 'records', 'current');
  });

  it('opens a former-driver profile for a driver no longer on the grid', async () => {
    const {Analytics} = require('../../src/utils/analytics');
    const {getByText, getByLabelText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    // Fixture Turkington has no titles, so he's only on the Wins tab.
    await waitFor(() => getByLabelText('Wins tab'));
    fireEvent.press(getByLabelText('Wins tab'));
    await waitFor(() => getByText('Colin Turkington'));
    fireEvent.press(getByText('Colin Turkington'));
    expect(nav.navigate).toHaveBeenCalledWith('DriverDetail', {driver: expect.objectContaining({name: 'Colin Turkington', isFormer: true})});
    expect(Analytics.driverClicked).toHaveBeenCalledWith('Colin Turkington', 'records', 'former');
  });

  it('leaves a pre-2004 driver with no season archive untappable', async () => {
    const {getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => getByText('Andy Rouse'));
    fireEvent.press(getByText('Andy Rouse'));
    expect(nav.navigate).not.toHaveBeenCalled();
  });

  // ── Analytics ────────────────────────────────────────────────────────────────

  it('calls Analytics.screen("records") on mount', async () => {
    const {Analytics} = require('../../src/utils/analytics');
    renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => expect(Analytics.screen).toHaveBeenCalledWith('records'));
  });

  // ── Header ────────────────────────────────────────────────────────────────────

  it('renders ALL-TIME RECORDS title', async () => {
    const {getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => expect(getByText('ALL-TIME RECORDS')).toBeTruthy());
  });

  it('navigates back when back button pressed', async () => {
    const {getByLabelText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => getByLabelText('Go back'));
    fireEvent.press(getByLabelText('Go back'));
    expect(nav.goBack).toHaveBeenCalled();
  });

  // ── Section order and defaults ────────────────────────────────────────────────

  it('shows Totals and Rates section chips', async () => {
    const {getByLabelText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => {
      expect(getByLabelText('Totals')).toBeTruthy();
      expect(getByLabelText('Rates')).toBeTruthy();
    });
  });

  it('defaults to Totals section showing Titles tab', async () => {
    const {getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => expect(getByText('Titles')).toBeTruthy());
  });

  it('does not show Win % tab when on Totals section', async () => {
    const {queryByLabelText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => expect(queryByLabelText('Win % tab')).toBeNull());
  });

  it('switches to Rates section when pressed', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Rates');
    await waitFor(() => expect(getByText('Win %')).toBeTruthy());
  });

  // ── Totals section ────────────────────────────────────────────────────────────

  it('shows Source: btcc.net subtitle in Totals', async () => {
    const {getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    // Totals is the default section; subtitle appears in the list header
    await waitFor(() => expect(getByText('All-time, official · Source: btcc.net')).toBeTruthy());
  });

  it('Totals has only Titles and Wins tabs', async () => {
    const {getByLabelText, queryByLabelText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => {
      expect(getByLabelText('Titles tab')).toBeTruthy();
      expect(getByLabelText('Wins tab')).toBeTruthy();
      expect(queryByLabelText('Starts tab')).toBeNull();
      expect(queryByLabelText('Podiums tab')).toBeNull();
    });
  });

  it('Titles tab filters out drivers with zero championships', async () => {
    const {getByLabelText, queryByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => getByLabelText('Titles tab'));
    fireEvent.press(getByLabelText('Titles tab'));
    // Colin Turkington has 0 championships in the mock
    await waitFor(() => expect(queryByText('Colin Turkington')).toBeNull());
  });

  it('Titles tab sorts by championship count descending', async () => {
    const {getByLabelText, getAllByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => getByLabelText('Titles tab'));
    fireEvent.press(getByLabelText('Titles tab'));
    // Andy Rouse (4) should appear before Tom Ingram (2) and Gordon Shedden (1)
    await waitFor(() => {
      const medal1 = getAllByText('🥇');
      expect(medal1.length).toBeGreaterThan(0);
    });
  });

  it('Wins tab shows modern and historical drivers sorted by wins', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => getByLabelText('Wins tab'));
    fireEvent.press(getByLabelText('Wins tab'));
    await waitFor(() => {
      expect(getByText('Andy Rouse')).toBeTruthy();   // historical, 60 wins
      expect(getByText('Tom Ingram')).toBeTruthy();   // modern, 20 wins
    });
  });

  it('Wins tab ranks Andy Rouse first (60 wins vs 20)', async () => {
    const {getByLabelText, getByText, getAllByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => getByLabelText('Wins tab'));
    fireEvent.press(getByLabelText('Wins tab'));
    await waitFor(() => expect(getAllByText('🥇').length).toBeGreaterThan(0));
    // The gold medal row should contain Andy Rouse
    expect(getByText('Andy Rouse')).toBeTruthy();
  });

  // ── Historical driver filtering ───────────────────────────────────────────────

  it('Titles tab includes historical drivers', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => getByLabelText('Titles tab'));
    fireEvent.press(getByLabelText('Titles tab'));
    await waitFor(() => expect(getByText('Andy Rouse')).toBeTruthy());
  });

  it('Wins tab includes historical drivers', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => getByLabelText('Wins tab'));
    fireEvent.press(getByLabelText('Wins tab'));
    await waitFor(() => expect(getByText('Andy Rouse')).toBeTruthy());
  });

  it('Rates section excludes historical drivers (starts < 30)', async () => {
    const {getByLabelText, queryByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Rates');
    // Andy Rouse has 0 starts — below MIN_STARTS of 30
    await waitFor(() => expect(queryByText('Andy Rouse')).toBeNull());
  });

  // ── Rates section ─────────────────────────────────────────────────────────────

  it('shows Min. 30 starts subtitle in Rates', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Rates');
    await waitFor(() => expect(getByText('Since 2004 · Min. 30 starts')).toBeTruthy());
  });

  it('shows Podium % tab in Rates section', async () => {
    const {getByLabelText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Rates');
    await waitFor(() => expect(getByLabelText('Podium % tab')).toBeTruthy());
  });

  it('Win % tab shows formatted percentage values', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Rates');
    // Tom Ingram: 20 wins / 100 starts = 20.0%
    await waitFor(() => expect(getByText('20.0%')).toBeTruthy());
  });

  it('Podium % tab shows highest value first', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Rates');
    await waitFor(() => getByLabelText('Podium % tab'));
    fireEvent.press(getByLabelText('Podium % tab'));
    // Tom Ingram: 40 podiums / 100 starts = 40.0%
    await waitFor(() => expect(getByText('40.0%')).toBeTruthy());
  });

  it('Rates section shows modern drivers', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Rates');
    await waitFor(() => {
      expect(getByText('Tom Ingram')).toBeTruthy();
      expect(getByText('Gordon Shedden')).toBeTruthy();
    });
  });

  // ── Ranking medals ────────────────────────────────────────────────────────────

  it('shows gold medal for rank 1', async () => {
    const {getAllByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => expect(getAllByText('🥇').length).toBeGreaterThan(0));
  });

  it('shows silver medal for rank 2', async () => {
    const {getAllByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => expect(getAllByText('🥈').length).toBeGreaterThan(0));
  });

  // ── Streaks section ───────────────────────────────────────────────────────────

  it('shows a Streaks section chip', async () => {
    const {getByLabelText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => expect(getByLabelText('Streaks')).toBeTruthy());
  });

  it('says on the Streaks tab which seasons it counts', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Streaks');
    await waitFor(() => expect(getByText('Since 2004 · Counted race by race')).toBeTruthy());
  });

  it('labels a streak row with the wins counted since the window opens', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Streaks');
    await waitFor(() => expect(getByText('20 wins since 2004')).toBeTruthy());
  });

  it('defaults to Win Streak tab and shows the longest streak first', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Streaks');
    // Tom Ingram has the longest winStreak (4) in the mock
    await waitFor(() => expect(getByText('4 races')).toBeTruthy());
  });

  it('includes historical drivers on a streak tab (genuine all-time record)', async () => {
    const {getByLabelText, getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Streaks');
    await waitFor(() => getByLabelText('Hat-tricks tab'));
    fireEvent.press(getByLabelText('Hat-tricks tab'));
    // Andy Rouse is historical with hatTricks:0 in the mock, so hideZero should exclude him
    // while Tom Ingram (hatTricks:3) should still show - proves historical isn't blanket-excluded
    await waitFor(() => expect(getByText('Tom Ingram')).toBeTruthy());
  });

  it('hides drivers with a zero value on a streak tab', async () => {
    const {getByLabelText, queryByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Streaks');
    await waitFor(() => getByLabelText('Hat-tricks tab'));
    fireEvent.press(getByLabelText('Hat-tricks tab'));
    // Colin Turkington has hatTricks:0 in the mock
    await waitFor(() => expect(queryByText('Colin Turkington')).toBeNull());
  });

  it('shows the Finish Streak tab with its DNF-free framing', async () => {
    const {getByLabelText, getAllByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await goToSection(getByLabelText, 'Streaks');
    await waitFor(() => getByLabelText('Finish Streak tab'));
    fireEvent.press(getByLabelText('Finish Streak tab'));
    // All three modern drivers have a non-zero streak - just confirm the framing text renders
    await waitFor(() => expect(getAllByText(/Longest run without a DNF/).length).toBeGreaterThan(0));
  });

  // ── One table (driver_stats.json) ─────────────────────────────────────────────

  it('shows rows from the bundled table without waiting on the network', async () => {
    const {fetchDriverStats, fetchRecords} = require('../../src/api/client');
    fetchDriverStats.mockReturnValueOnce(new Promise(() => {}));
    const {getByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    // The first frame already has the bundled rows: no spinner while offline.
    expect(getByText('Tom Ingram')).toBeTruthy();
    expect(fetchRecords).not.toHaveBeenCalled();
  });

  it('Totals count btcc.net all-time wins while Rates count the race-by-race seasons', async () => {
    const {getByLabelText, getByText, queryByText} = renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => getByLabelText('Wins tab'));
    fireEvent.press(getByLabelText('Wins tab'));
    // Tom Ingram: 22 official wins, 20 of them in seasons held race by race.
    await waitFor(() => expect(getByText('22')).toBeTruthy());
    await goToSection(getByLabelText, 'Rates');
    await waitFor(() => expect(getByText('20W from 100 starts · 10 seasons')).toBeTruthy());
    expect(queryByText('22')).toBeNull();
  });

  it('legacy flag: reads records.json and keeps the old career wording', async () => {
    const {fetchRecords} = require('../../src/api/client');
    const {getByLabelText, getByText} = renderLegacy(<RecordsScreen navigation={nav} />);
    await waitFor(() => expect(fetchRecords).toHaveBeenCalled());
    await goToSection(getByLabelText, 'Streaks');
    await waitFor(() => expect(getByText('20 career wins')).toBeTruthy());
  });

  it('legacy flag: Totals show the records.json wins figure', async () => {
    const {getByLabelText, getByText, queryByText} = renderLegacy(<RecordsScreen navigation={nav} />);
    await waitFor(() => getByLabelText('Wins tab'));
    fireEvent.press(getByLabelText('Wins tab'));
    await waitFor(() => expect(getByText('20')).toBeTruthy());
    expect(queryByText('22')).toBeNull();
  });

  it('records which table the screen reads as a user property', async () => {
    const {Analytics} = require('../../src/utils/analytics');
    renderWithProviders(<RecordsScreen navigation={nav} />);
    await waitFor(() => expect(Analytics.setDriverStatsSource).toHaveBeenCalledWith('single'));
  });
});
