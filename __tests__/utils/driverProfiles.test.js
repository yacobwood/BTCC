import {renderHook, waitFor} from '@testing-library/react-native';
import {
  driverKey,
  driverSlug,
  shapeFormerDriver,
  resolveDriverProfile,
  findProfileBySlug,
  useDriverProfileResolver,
} from '../../src/utils/driverProfiles';

jest.mock('../../src/api/client', () => ({
  fetchDrivers: jest.fn(),
  fetchDriverCareers: jest.fn(),
}));

const {fetchDrivers, fetchDriverCareers} = require('../../src/api/client');
const CAREERS = require('../../data/driver_careers.json');

describe('driverKey', () => {
  it('ignores case and spacing, so every source spelling matches', () => {
    expect(driverKey('Ashley SUTTON')).toBe(driverKey('Ashley Sutton'));
    expect(driverKey('Daryl DeLeon')).toBe(driverKey('Daryl De Leon'));
  });

  it('drops accents and punctuation', () => {
    expect(driverKey('Árón Taylor-smith')).toBe('arontaylorsmith');
    expect(driverKey('Laurent Aïello')).toBe('laurentaiello');
  });

  it("folds the curly apostrophe in O’Neill into the plain one", () => {
    expect(driverKey('Paul O’Neill')).toBe(driverKey("Paul O'Neill"));
  });

  it('returns an empty key for a missing name', () => {
    expect(driverKey(undefined)).toBe('');
  });
});

describe('driverSlug', () => {
  it('matches the slug the share links have always used', () => {
    expect(driverSlug('Jason Plato')).toBe('jason-plato');
    expect(driverSlug('Árón Taylor-Smith')).toBe('árón-taylor-smith');
  });
});

describe('resolveDriverProfile (bundled data)', () => {
  it('returns the current-grid entry for a driver on the grid', () => {
    const p = resolveDriverProfile('Tom Ingram');
    expect(p.isFormer).toBeFalsy();
    expect(p.team).toBeTruthy();
    expect(p.number).toBeGreaterThan(0);
  });

  it('prefers the current grid over the careers file for a driver in both', () => {
    expect(CAREERS.drivers.some(d => d.name === 'Tom Ingram')).toBe(true);
    expect(resolveDriverProfile('Tom INGRAM').isFormer).toBeFalsy();
  });

  it('resolves a records.json spelling to the current driver', () => {
    expect(resolveDriverProfile('Daryl DeLeon').name).toBe('Daryl De Leon');
  });

  it('returns a former-driver profile for a driver no longer on the grid', () => {
    const p = resolveDriverProfile('Jason Plato');
    expect(p.isFormer).toBe(true);
    expect(p.history).toHaveLength(18);
    expect(p.firstYear).toBe(2004);
    expect(p.lastYear).toBe(2022);
    expect(p.archiveFirstYear).toBe(2004);
    expect(p.allTime).toEqual({wins: 97, championships: 2});
    // parseDriverHistory shape (isChampion, not champion)
    expect(p.history.find(h => h.year === 2010).isChampion).toBe(true);
  });

  it('never gives a former driver a number, team, car or photo', () => {
    const p = resolveDriverProfile('Colin Turkington');
    expect(p.number).toBeUndefined();
    expect(p.team).toBeUndefined();
    expect(p.car).toBeUndefined();
    expect(p.imageUrl).toBeUndefined();
    expect(p.lastTeam).toBeTruthy();
  });

  it('resolves both spellings of a renamed driver to one career', () => {
    expect(resolveDriverProfile('Rob Huff').name).toBe('Robert Huff');
    expect(resolveDriverProfile('Dan Welch').name).toBe('Daniel Welch');
  });

  it('returns null for a pre-2004 driver with no season archive', () => {
    expect(resolveDriverProfile('Andy Rouse')).toBeNull();
  });

  it('returns null for an empty name', () => {
    expect(resolveDriverProfile('')).toBeNull();
  });

  it('uses supplied sources instead of the bundled ones', () => {
    const careers = {years: [2004, 2026], drivers: [{name: 'New Former', slug: 'new-former', history: [{year: 2026, team: 'T', pos: 5}]}]};
    const p = resolveDriverProfile('New FORMER', {drivers: {drivers: []}, careers});
    expect(p.name).toBe('New Former');
    expect(p.lastTeam).toBe('T');
  });
});

describe('findProfileBySlug', () => {
  it('finds a current driver by slug', () => {
    expect(findProfileBySlug('tom-ingram').isFormer).toBeFalsy();
  });

  it('finds a former driver by slug', () => {
    const p = findProfileBySlug('jason-plato');
    expect(p.isFormer).toBe(true);
    expect(p.name).toBe('Jason Plato');
  });

  it('returns null for an unknown slug', () => {
    expect(findProfileBySlug('no-such-driver')).toBeNull();
    expect(findProfileBySlug(undefined)).toBeNull();
  });
});

describe('shapeFormerDriver', () => {
  it('takes the last team from the latest season and leaves allTime null when absent', () => {
    const p = shapeFormerDriver({
      name: 'A Driver',
      history: [{year: 2012, team: 'Old'}, {year: 2015, team: 'Newest'}, {year: 2013, team: 'Mid'}],
    });
    expect(p.lastTeam).toBe('Newest');
    expect(p.firstYear).toBe(2012);
    expect(p.lastYear).toBe(2015);
    expect(p.slug).toBe('a-driver');
    expect(p.allTime).toBeNull();
    expect(p.archiveFirstYear).toBeNull();
  });
});

describe('useDriverProfileResolver', () => {
  beforeEach(() => jest.clearAllMocks());

  it('resolves from the bundled files before the network answers', () => {
    fetchDrivers.mockReturnValue(new Promise(() => {}));
    fetchDriverCareers.mockReturnValue(new Promise(() => {}));
    const {result} = renderHook(() => useDriverProfileResolver());
    expect(result.current('Jason Plato').isFormer).toBe(true);
  });

  it('switches to the network copies once they load', async () => {
    fetchDrivers.mockResolvedValue({drivers: [], teams: []});
    fetchDriverCareers.mockResolvedValue({
      years: [2004, 2026],
      drivers: [{name: 'Network Only', slug: 'network-only', history: [{year: 2026, team: 'T', pos: 3}]}],
    });
    const {result} = renderHook(() => useDriverProfileResolver());
    await waitFor(() => expect(result.current('Network Only')?.isFormer).toBe(true));
    expect(result.current('Jason Plato')).toBeNull();
  });

  it('keeps the bundled files when the network calls fail', async () => {
    fetchDrivers.mockRejectedValue(new Error('offline'));
    fetchDriverCareers.mockRejectedValue(new Error('offline'));
    const {result} = renderHook(() => useDriverProfileResolver());
    await waitFor(() => expect(fetchDriverCareers).toHaveBeenCalled());
    expect(result.current('Jason Plato').isFormer).toBe(true);
    expect(result.current('Tom Ingram').isFormer).toBeFalsy();
  });
});
