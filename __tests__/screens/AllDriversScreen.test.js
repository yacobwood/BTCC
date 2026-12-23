import React from 'react';
import {act, fireEvent} from '@testing-library/react-native';
import AllDriversScreen from '../../src/screens/AllDriversScreen';
import {renderWithProviders, makeNav, makeRoute} from './testUtils';

jest.mock('../../src/utils/analytics', () => ({
  Analytics: {
    screen: jest.fn(),
    setDriverStatsSource: jest.fn(),
    driverStatsFallback: jest.fn(),
    driverClicked: jest.fn(),
    driverSearched: jest.fn(),
    driverSearchNoResults: jest.fn(),
    allDriversClosed: jest.fn(),
    favouriteToggled: jest.fn(),
    setFavouriteDriverProperty: jest.fn(),
  },
}));

// The screen reads the bundled drivers.json and driver_stats.json; the
// network copies never arrive here unless a test says so.
jest.mock('../../src/api/client', () => ({
  fetchDrivers: jest.fn(() => new Promise(() => {})),
  fetchDriverCareers: jest.fn(() => new Promise(() => {})),
  fetchDriverStats: jest.fn(() => new Promise(() => {})),
}));

const {Analytics} = require('../../src/utils/analytics');
const DRIVERS = require('../../data/drivers.json');
const {buildDriverDirectory} = require('../../src/utils/driverProfiles');
const TOTAL = buildDriverDirectory().length;

// Awaits the favourites provider's storage read so its update lands in act().
async function renderScreen(nav = makeNav()) {
  const utils = renderWithProviders(<AllDriversScreen navigation={nav} route={makeRoute({source: 'grid'})} />);
  await act(async () => {});
  return {...utils, nav};
}

function search(utils, text) {
  fireEvent.changeText(utils.getByLabelText('Search drivers'), text);
}

describe('AllDriversScreen', () => {
  beforeEach(() => jest.clearAllMocks());
  afterEach(() => jest.useRealTimers());

  it('lists every driver with a count', async () => {
    // The archive's first season, though Gordon Shedden's history starts in 2001.
    const {getByText} = await renderScreen();
    expect(getByText(`${TOTAL} DRIVERS SINCE 2004`)).toBeTruthy();
    expect(getByText('A')).toBeTruthy();
  });

  it("dates the count from the table's first race-by-race season", async () => {
    const {fetchDrivers, fetchDriverStats} = require('../../src/api/client');
    const table = {ratesFrom: 2001, drivers: [{name: 'Early Driver', seasons: [{year: 2001, team: 'T', pos: 4}]}]};
    // Both answers are awaited together; a null drivers file keeps the bundled grid.
    fetchDrivers.mockResolvedValueOnce(null);
    fetchDriverStats.mockResolvedValueOnce(table);
    const {findByText} = await renderScreen();
    const count = buildDriverDirectory({stats: table}).length;
    expect(await findByText(`${count} DRIVERS SINCE 2001`)).toBeTruthy();
  });

  it('logs the screen view with where it was opened from', async () => {
    await renderScreen();
    expect(Analytics.screen).toHaveBeenCalledWith('all_drivers', {source: 'grid'});
  });

  it('a search narrows the list to matching drivers, accents and punctuation ignored', async () => {
    const utils = await renderScreen();
    search(utils, 'aron taylor');
    expect(utils.getByText('1 MATCH')).toBeTruthy();
    expect(utils.getByText('Árón TAYLOR-SMITH')).toBeTruthy();
    expect(utils.queryByText('Jason PLATO')).toBeNull();
  });

  it('opens a former driver\'s profile from the list', async () => {
    const utils = await renderScreen();
    search(utils, 'plato');
    fireEvent.press(utils.getByText('Jason PLATO'));
    expect(utils.nav.navigate).toHaveBeenCalledWith('DriverDetail', {driver: expect.objectContaining({name: 'Jason Plato', isFormer: true})});
    expect(Analytics.driverClicked).toHaveBeenCalledWith('Jason Plato', 'all_drivers', 'former');
  });

  it('opens a current driver\'s grid profile and marks them with the season', async () => {
    const current = DRIVERS.drivers[0];
    const utils = await renderScreen();
    search(utils, current.name);
    expect(utils.getAllByText(String(DRIVERS.season)).length).toBeGreaterThan(0);
    fireEvent.press(utils.getByLabelText(new RegExp(`^${current.name},`)));
    const opened = utils.nav.navigate.mock.calls[0][1].driver;
    expect(opened).toMatchObject({name: current.name, team: current.team});
    expect(opened.isFormer).toBeFalsy();
    expect(Analytics.driverClicked).toHaveBeenCalledWith(current.name, 'all_drivers', 'current');
  });

  it('shows an empty state when nothing matches', async () => {
    const utils = await renderScreen();
    search(utils, 'zzzz');
    expect(utils.getByText('0 MATCHES')).toBeTruthy();
    expect(utils.getByText('No driver matches "zzzz". The list covers every driver from 2004 onwards.')).toBeTruthy();
  });

  it('clearing the search brings the whole list back', async () => {
    const utils = await renderScreen();
    search(utils, 'plato');
    fireEvent.press(utils.getByLabelText('Clear search'));
    expect(utils.getByLabelText('Search drivers').props.value).toBe('');
    expect(utils.getByText(new RegExp(`^${TOTAL} DRIVERS`))).toBeTruthy();
  });

  it('logs a search once typing pauses, with the result count', async () => {
    jest.useFakeTimers();
    const utils = await renderScreen();
    search(utils, 'pl');
    search(utils, 'plato');
    act(() => { jest.advanceTimersByTime(1000); });
    expect(Analytics.driverSearched).toHaveBeenCalledTimes(1);
    expect(Analytics.driverSearched).toHaveBeenCalledWith('plato', 1);
  });

  it('logs a search with no results as a failure', async () => {
    jest.useFakeTimers();
    const utils = await renderScreen();
    search(utils, 'zzzz');
    act(() => { jest.advanceTimersByTime(1000); });
    expect(Analytics.driverSearchNoResults).toHaveBeenCalledWith('zzzz');
    expect(Analytics.driverSearched).not.toHaveBeenCalled();
  });

  it('does not log a one-letter search', async () => {
    jest.useFakeTimers();
    const utils = await renderScreen();
    search(utils, 'p');
    act(() => { jest.advanceTimersByTime(1000); });
    expect(Analytics.driverSearched).not.toHaveBeenCalled();
    expect(Analytics.driverSearchNoResults).not.toHaveBeenCalled();
  });

  it('logs the exit with whether the user searched and how many profiles they opened', async () => {
    jest.useFakeTimers();
    const utils = await renderScreen();
    search(utils, 'plato');
    act(() => { jest.advanceTimersByTime(1000); });
    fireEvent.press(utils.getByText('Jason PLATO'));
    utils.unmount();
    expect(Analytics.allDriversClosed).toHaveBeenCalledWith(expect.any(Number), true, 1);
  });

  it('the back arrow returns to the grid', async () => {
    const utils = await renderScreen();
    fireEvent.press(utils.getByLabelText('Go back'));
    expect(utils.nav.goBack).toHaveBeenCalled();
  });
});
