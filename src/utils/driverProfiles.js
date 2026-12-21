import {useCallback, useEffect, useState} from 'react';
import {parseGrid, parseDriverHistory} from '../api/parsers';
import {fetchDrivers, fetchDriverCareers} from '../api/client';

const BUNDLED_DRIVERS = require('../../data/drivers.json');
// Built by tools/scraper/build_driver_careers.py from the bundled season
// archives: every driver in a season's official standings, one row per
// season. data/drivers.json only carries the current grid, so this is what
// gives a former driver (Jason Plato, Jake Hill, ...) a profile at all.
const BUNDLED_CAREERS = require('../../data/driver_careers.json');

// The archives' only accented names are Árón Taylor-Smith and Laurent Aïello;
// the map covers the common Latin accents so a new signing doesn't silently
// lose a letter. Anything else outside a-z/0-9 is dropped, which also folds
// the curly apostrophe in "Paul O’Neill" into "O'Neill". Explicit rather than
// String.prototype.normalize, which Hermes doesn't guarantee.
const ACCENTS = {
  'á': 'a', 'à': 'a', 'â': 'a', 'ä': 'a', 'ã': 'a', 'å': 'a',
  'é': 'e', 'è': 'e', 'ê': 'e', 'ë': 'e',
  'í': 'i', 'ì': 'i', 'î': 'i', 'ï': 'i',
  'ó': 'o', 'ò': 'o', 'ô': 'o', 'ö': 'o', 'õ': 'o', 'ø': 'o',
  'ú': 'u', 'ù': 'u', 'û': 'u', 'ü': 'u',
  'ñ': 'n', 'ç': 'c', 'ý': 'y', 'ÿ': 'y',
};

// Spelling-insensitive identity for a driver name, so every source's spelling
// resolves to one person: "Ashley SUTTON" (standings feed), "Daryl DeLeon"
// (records.json) and "Árón Taylor-smith" all match their drivers.json entry.
export function driverKey(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^\x00-\x7f]/g, c => ACCENTS[c] || '')
    .replace(/[^a-z0-9]/g, '');
}

// URL slug for share links and the website's /drivers/<slug> pages:
// accents folded, punctuation dropped, spaces to hyphens ("Paul O'Neill" ->
// "paul-oneill"). build_driver_careers.py and the website's slugify() build
// the same slug. Lookups never compare slugs directly (see findProfileBySlug),
// so links shared before this was URL-clean still resolve.
export function driverSlug(name) {
  return String(name || '')
    .toLowerCase()
    .replace(/[^\x00-\x7f]/g, c => ACCENTS[c] || '')
    .replace(/[^a-z0-9\s-]/g, '')
    .trim()
    .replace(/\s+/g, '-');
}

// A former driver in the shape DriverDetailScreen renders. No number, photo,
// team or car on purpose: the photo lookup is keyed by car number, so an old
// number would show whoever races with it now.
// archiveFirstYear: the careers file's first season (years[0]); a career that
// starts there may have earlier seasons the archive doesn't hold.
export function shapeFormerDriver(career, archiveFirstYear = null) {
  const history = parseDriverHistory(career.history);
  const years = history.map(h => h.year);
  const latest = history.reduce((a, h) => (!a || h.year > a.year ? h : a), null);
  return {
    name: career.name,
    slug: career.slug || driverSlug(career.name),
    isFormer: true,
    history,
    firstYear: years.length ? Math.min(...years) : null,
    lastYear: years.length ? Math.max(...years) : null,
    lastTeam: latest?.team || '',
    allTime: career.allTime || null,
    archiveFirstYear,
  };
}

// WeakMap so each careers payload (bundled or fetched) is indexed once.
const careerIndexCache = new WeakMap();
function careerIndex(careers) {
  if (!careers || typeof careers !== 'object') return new Map();
  let index = careerIndexCache.get(careers);
  if (!index) {
    index = new Map();
    for (const c of careers.drivers || []) {
      for (const n of [c.name, ...(c.aliases || [])]) {
        const k = driverKey(n);
        if (k && !index.has(k)) index.set(k, c);
      }
    }
    careerIndexCache.set(careers, index);
  }
  return index;
}

// Current grid parsed once per drivers payload: list screens resolve a name
// on every row render. parseGrid gives the same object the Grid tab passes,
// so a profile opened from a list matches one opened from a driver tile.
const currentIndexCache = new WeakMap();
function currentIndex(drivers) {
  if (!drivers?.drivers) return {byKey: new Map()};
  let index = currentIndexCache.get(drivers);
  if (!index) {
    index = {byKey: new Map()};
    for (const d of parseGrid(drivers).drivers) {
      index.byKey.set(driverKey(d.name), d);
    }
    currentIndexCache.set(drivers, index);
  }
  return index;
}

// The profile a driver name from anywhere in the app should open: the current
// grid entry when they're on it, otherwise their former-driver career,
// otherwise null (no profile, so callers leave the row untappable).
export function resolveDriverProfile(name, {drivers = BUNDLED_DRIVERS, careers = BUNDLED_CAREERS} = {}) {
  const key = driverKey(name);
  if (!key) return null;
  const current = currentIndex(drivers).byKey.get(key);
  if (current) return current;
  const career = careerIndex(careers).get(key);
  return career ? shapeFormerDriver(career, careers.years?.[0] ?? null) : null;
}

// Same precedence for the drivers/:slug deep link. Matched on the name key,
// not the slug string: hyphens drop out of the key, so "paul-oneill" (the
// website's slug), "paul-o'neill" and "árón-taylor-smith" (older app share
// links) all find their driver.
export function findProfileBySlug(slug, sources) {
  if (!slug) return null;
  let decoded = String(slug);
  try { decoded = decodeURIComponent(decoded); } catch { /* keep as given */ }
  return resolveDriverProfile(decoded, sources);
}

// Everything after the first name, as formatDriverName splits it, so
// "Daryl De Leon" files under D and "Derek Palmer Jr." under P.
function surnameOf(name) {
  const parts = String(name || '').trim().split(/\s+/);
  return parts.length > 1 ? parts.slice(1).join(' ') : parts[0] || '';
}

// Every driver with a profile, for the All drivers screen: the current grid
// (drivers.json, stand-ins included) then each former driver in
// driver_careers.json, one entry per person. A current driver's career rows
// are already in their drivers.json history, so the careers file only adds
// people the grid doesn't have. Next-season rookies have no profile yet and
// are left out. Sorted by surname, then first name.
export function buildDriverDirectory({drivers = BUNDLED_DRIVERS, careers = BUNDLED_CAREERS} = {}) {
  const entries = [];
  const seen = new Set();
  const season = drivers?.season || null;
  for (const d of currentIndex(drivers).byKey.values()) {
    const years = d.history.map(h => h.year).concat(season ? [season] : []);
    entries.push({
      key: driverKey(d.name),
      name: d.name,
      team: d.team,
      firstYear: years.length ? Math.min(...years) : null,
      lastYear: years.length ? Math.max(...years) : null,
      isCurrent: true,
      searchKeys: [driverKey(d.name)],
      profile: d,
    });
    seen.add(driverKey(d.name));
  }
  const archiveFirstYear = careers?.years?.[0] ?? null;
  for (const c of careers?.drivers || []) {
    const keys = [c.name, ...(c.aliases || [])].map(driverKey).filter(Boolean);
    if (!keys.length || keys.some(k => seen.has(k))) continue;
    keys.forEach(k => seen.add(k));
    const profile = shapeFormerDriver(c, archiveFirstYear);
    entries.push({
      key: keys[0],
      name: c.name,
      team: profile.lastTeam,
      firstYear: profile.firstYear,
      lastYear: profile.lastYear,
      isCurrent: false,
      searchKeys: keys,
      profile,
    });
  }
  const sortKey = e => `${driverKey(surnameOf(e.name))} ${driverKey(e.name)}`;
  return entries
    .map(e => ({...e, letter: (driverKey(surnameOf(e.name))[0] || '#').toUpperCase(), sortKey: sortKey(e)}))
    .sort((a, b) => (a.sortKey < b.sortKey ? -1 : a.sortKey > b.sortKey ? 1 : 0));
}

// Search on the same spelling-insensitive key the profile lookup uses, so
// accents and punctuation are ignored ("aron taylor smith", "oneill"). An
// alias finds its driver too ("Rob Huff" finds Robert Huff).
export function filterDriverDirectory(entries, query) {
  const q = driverKey(query);
  if (!q) return entries;
  return entries.filter(e => e.searchKeys.some(k => k.includes(q)));
}

// The drivers.json and driver_careers.json payloads: the bundled files straight
// away, then the network copies once they arrive, so a data fix pushed to main
// reaches profiles without an app release.
export function useDriverSources() {
  const [sources, setSources] = useState({drivers: BUNDLED_DRIVERS, careers: BUNDLED_CAREERS});
  useEffect(() => {
    let alive = true;
    Promise.all([
      Promise.resolve().then(fetchDrivers).catch(() => null),
      Promise.resolve().then(fetchDriverCareers).catch(() => null),
    ]).then(([drivers, careers]) => {
      if (!alive) return;
      setSources(prev => ({
        drivers: drivers?.drivers ? drivers : prev.drivers,
        careers: careers?.drivers ? careers : prev.careers,
      }));
    });
    return () => { alive = false; };
  }, []);
  return sources;
}

// For list screens (Records, Results standings): name -> profile, from the
// sources above.
export function useDriverProfileResolver() {
  const sources = useDriverSources();
  return useCallback(name => resolveDriverProfile(name, sources), [sources]);
}
