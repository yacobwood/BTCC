import {renderHook, waitFor} from '@testing-library/react-native';
import {
  driverKey,
  driverSlug,
  shapeFormerDriver,
  resolveDriverProfile,
  findProfileBySlug,
  useDriverProfileResolver,
  buildDriverDirectory,
  filterDriverDirectory,
  useDriverSources,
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
  it('lowercases and hyphenates a plain name', () => {
    expect(driverSlug('Jason Plato')).toBe('jason-plato');
  });

  it('folds accents and drops punctuation so the slug is URL-clean', () => {
    expect(driverSlug('Árón Taylor-Smith')).toBe('aron-taylor-smith');
    expect(driverSlug("Paul O'Neill")).toBe('paul-oneill');
    expect(driverSlug('Derek Palmer Jr.')).toBe('derek-palmer-jr');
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
    // 1997-2001 from before the archive, then 18 archived seasons.
    expect(p.history).toHaveLength(23);
    expect(p.firstYear).toBe(1997);
    expect(p.lastYear).toBe(2022);
    expect(p.archiveFirstYear).toBe(2004);
    // The seasons add up to btcc.net's count, so no official override.
    expect(p.allTime).toBeNull();
    // parseDriverHistory shape (isChampion, not champion)
    expect(p.history.filter(h => h.isChampion).map(h => h.year)).toEqual([2001, 2010]);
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

  it("finds a driver from the website's URL-clean slug", () => {
    expect(findProfileBySlug('paul-oneill').name).toBe("Paul O'Neill");
    expect(findProfileBySlug('rick-parfitt-jr').name).toBe('Rick Parfitt Jr.');
  });

  it('still finds a driver from the slug older app share links used', () => {
    expect(findProfileBySlug("paul-o'neill").name).toBe("Paul O'Neill");
    expect(findProfileBySlug('rick-parfitt-jr.').name).toBe('Rick Parfitt Jr.');
  });

  it('opens a current driver with an accented name as current, not as their career entry', () => {
    for (const slug of ['aron-taylor-smith', 'árón-taylor-smith', '%C3%A1r%C3%B3n-taylor-smith']) {
      const p = findProfileBySlug(slug);
      expect(p.name).toBe('Árón Taylor-Smith');
      expect(p.isFormer).toBeFalsy();
    }
  });

  it('keeps a malformed percent-encoding instead of throwing', () => {
    // decodeURIComponent throws on a lone %, and the key drops it anyway.
    expect(findProfileBySlug('jason-plato%').name).toBe('Jason Plato');
  });
});

describe('results-file spellings', () => {
  it.each([
    ['Robert Collard', 'Rob Collard'],
    ['Nic Hamilton', 'Nicolas Hamilton'],
    ['Rick Parfitt', 'Rick Parfitt Jr.'],
    ['Derek Palmer', 'Derek Palmer Jr.'],
    ['Brad Philpot', 'Bradley Philpot'],
  ])('resolves %s to %s', (spelling, name) => {
    expect(resolveDriverProfile(spelling).name).toBe(name);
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

// ── All drivers screen ────────────────────────────────────────────────────────

describe('buildDriverDirectory', () => {
  const DRIVERS = require('../../data/drivers.json');
  const dir = buildDriverDirectory();

  it('lists every current driver and every former driver once', () => {
    const keys = dir.map(e => e.key);
    expect(new Set(keys).size).toBe(keys.length);
    for (const d of DRIVERS.drivers) expect(dir.find(e => e.name === d.name)?.isCurrent).toBe(true);
    // A current driver's careers entry is not listed again as former.
    const current = new Set(DRIVERS.drivers.map(d => driverKey(d.name)));
    const formerOnly = CAREERS.drivers.filter(c => !current.has(driverKey(c.name)));
    expect(dir.filter(e => !e.isCurrent)).toHaveLength(formerOnly.length);
    expect(dir).toHaveLength(DRIVERS.drivers.length + formerOnly.length);
  });

  it('a former driver opens the same profile the deep link resolves', () => {
    const plato = dir.find(e => e.name === 'Jason Plato');
    expect(plato).toMatchObject({isCurrent: false, firstYear: 1997});
    expect(plato.profile).toEqual(resolveDriverProfile('Jason Plato'));
  });

  it('a current driver spans their history to the current season', () => {
    const d = DRIVERS.drivers.find(x => (x.history || []).length);
    const e = dir.find(x => x.name === d.name);
    expect(e.lastYear).toBe(DRIVERS.season);
    expect(e.firstYear).toBe(Math.min(...d.history.map(h => h.year), DRIVERS.season));
    expect(e.profile).toEqual(resolveDriverProfile(d.name));
  });

  it('sorts by surname then first name, filed under the surname\'s letter', () => {
    const keys = dir.map(e => e.sortKey);
    expect(keys).toEqual([...keys].sort());
    expect(dir.find(e => e.name === 'Árón Taylor-Smith').letter).toBe('T');
    expect(dir.find(e => e.name === "Paul O'Neill").letter).toBe('O');
  });

  it('is built from whichever sources it is given', () => {
    const small = buildDriverDirectory({
      drivers: {season: 2026, drivers: [{name: 'Zed Current', team: 'Team Z', history: [{year: 2024}]}], teams: []},
      careers: {years: [2004, 2025], drivers: [
        {name: 'Zed Current', history: [{year: 2024, team: 'Old'}]},
        {name: 'Amy Former', aliases: ['Amelia Former'], history: [{year: 2010, team: 'T1'}, {year: 2012, team: 'T2'}]},
      ]},
    });
    // Surname order: Current before Former.
    expect(small.map(e => [e.name, e.firstYear, e.lastYear, e.team, e.isCurrent])).toEqual([
      ['Zed Current', 2024, 2026, 'Team Z', true],
      ['Amy Former', 2010, 2012, 'T2', false],
    ]);
    expect(filterDriverDirectory(small, 'amelia').map(e => e.name)).toEqual(['Amy Former']);
  });
});

describe('filterDriverDirectory', () => {
  const dir = buildDriverDirectory();
  const names = q => filterDriverDirectory(dir, q).map(e => e.name);

  it('returns everyone for an empty query', () => {
    expect(filterDriverDirectory(dir, '  ')).toBe(dir);
  });

  it('ignores case, accents, spaces and punctuation', () => {
    expect(names('aron taylor smith')).toEqual(['Árón Taylor-Smith']);
    expect(names('oneill')).toContain("Paul O'Neill");
    expect(names('PLATO')).toEqual(['Jason Plato']);
  });

  it('matches part of a name and an alias', () => {
    expect(names('turk')).toContain('Colin Turkington');
    const huff = CAREERS.drivers.find(c => (c.aliases || []).includes('Rob Huff'));
    expect(names('Rob Huff')).toEqual([huff.name]);
  });

  it('finds nothing for a name that never raced', () => {
    expect(names('zzzz')).toEqual([]);
  });
});

describe('useDriverSources', () => {
  beforeEach(() => jest.clearAllMocks());

  it('keeps the bundled files when the network fails', async () => {
    fetchDrivers.mockRejectedValue(new Error('offline'));
    fetchDriverCareers.mockRejectedValue(new Error('offline'));
    const {result} = renderHook(() => useDriverSources());
    await waitFor(() => expect(fetchDriverCareers).toHaveBeenCalled());
    expect(result.current.careers).toBe(CAREERS);
  });
});
