import React, {useState, useEffect, useCallback, useMemo, useRef, memo} from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  ActivityIndicator,
  RefreshControl,
  InteractionManager,
  Modal,
  StyleSheet,
} from 'react-native';
import SwipeableTabs from '../components/SwipeableTabs';
import {useFocusEffect} from '@react-navigation/native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {Colors} from '../theme/colors';
import {fetchStandings, fetchResults} from '../api/client';
import {parseStandings, parseResults, mapBestSpeeds, mapWeather, mapFlagStats, mapBestSectors, mapLapChart, mapAnalysisKeys} from '../api/parsers';
import styles from './ResultsScreen.styles';
import {useFavouriteDriver} from '../store/favouriteDriver';
import {getSeasonData} from '../assets/seasonData';
import ProgressionChart from '../components/ProgressionChart';
import SeasonTable from '../components/SeasonTable';
import GalleryTab from '../components/GalleryTab';
import {Analytics} from '../utils/analytics';
import {shareContent} from '../utils/appShare';
import {formatDriverName} from '../utils/driverName';
import {resolveDriverProfile, useDriverSources} from '../utils/driverProfiles';
import {seasonStatsSlice} from '../utils/driverStats';
import {cacheRead, cacheWrite, cacheReadTimestamp} from '../store/cache';
import {CHAT_FAB_CLEARANCE} from '../utils/chatFabLayout';
import {useTabPressReset} from '../navigation/useTabPressReset';

const BUNDLED_CALENDAR = require('../../data/calendar.json');
const CURRENT_SEASON = BUNDLED_CALENDAR.season;

export function computeSeasonStats(rounds) {
  const map = {};
  for (const round of rounds) {
    // One pole per round: the live data flags the pole sitter on both the
    // Qualifying session and Race 1. The first flagged row counts, so a pole
    // shows once qualifying is in (career_stats.py counts it the same way).
    let poleDriver = null;
    for (const race of round.races) {
      for (const r of race.results) {
        if (!r.driver) continue;
        if (!map[r.driver]) {
          map[r.driver] = {name: r.driver, team: r.team, wins: 0, podiums: 0, poles: 0, fastestLaps: 0, dnfs: 0, points: 0};
        }
        const s = map[r.driver];
        const isRace = race.label === 'Race 1' || race.label === 'Race 2' || race.label === 'Race 3';
        s.points += r.points;
        if (r.position === 1 && isRace) s.wins++;
        if (r.position >= 1 && r.position <= 3 && isRace) s.podiums++;
        if (r.pole && !poleDriver) poleDriver = r.driver;
        if (r.fastestLap && isRace) s.fastestLaps++;
        if (r.position === 0 && isRace) s.dnfs++;
      }
    }
    if (poleDriver) map[poleDriver].poles++;
  }
  return Object.values(map).sort((a, b) => b.points - a.points);
}

const SCORING_RACES = ['Qualifying Race', 'Race 1', 'Race 2', 'Race 3'];

export function computeProgression(rounds, standings) {
  const driverPoints = {};
  const firstPoint = {}; // point index when driver first appeared
  const series = {};
  const pointLabels = []; // label for each x-axis point
  const sortedRounds = [...rounds]
    .sort((a, b) => a.round - b.round)
    .filter(r => r.races.some(race => race.results.length > 0));
  sortedRounds.forEach((round, roundIdx) => {
    const scoringRaces = round.races.filter(race => SCORING_RACES.includes(race.label) && race.results.length > 0);
    scoringRaces.forEach((race, raceIdx) => {
      for (const r of race.results) {
        if (!r.driver) continue;
        driverPoints[r.driver] = (driverPoints[r.driver] || 0) + r.points;
        if (firstPoint[r.driver] === undefined) firstPoint[r.driver] = pointLabels.length;
        if (!series[r.driver]) series[r.driver] = {name: r.driver, points: [], start: pointLabels.length};
      }
      // Label: show round number on the last race of each round (marks the round boundary)
      const isLastRace = raceIdx === scoringRaces.length - 1;
      pointLabels.push(isLastRace ? `R${round.round}` : '');
      // Snapshot after each scoring race
      for (const name of Object.keys(series)) {
        series[name].points.push(pointLabels.length - 1 >= firstPoint[name] ? (driverPoints[name] || 0) : null);
      }
    });
  });
  // Reconcile the latest point with the official TSL-sourced standings total,
  // same override SeasonTable.js already applies to the table. Re-summing
  // per-race points can never see a standalone championship-points penalty
  // (e.g. a driver docked points outright rather than in any single race's
  // classification) - that deduction only ever appears in the TSL PDF's own
  // running total, so without this the chart silently drifts above the real
  // total for a penalised driver, forever. Only the final point is corrected;
  // earlier rounds are left alone since the PDF doesn't say which round a
  // standalone deduction applies against.
  if (standings?.drivers?.length) {
    const officialPts = {};
    standings.drivers.forEach(d => { officialPts[d.name] = d.points; });
    for (const name of Object.keys(series)) {
      if (officialPts[name] === undefined) continue;
      const pts = series[name].points;
      const lastIdx = pts.length - 1;
      if (lastIdx >= 0 && pts[lastIdx] !== null) pts[lastIdx] = officialPts[name];
    }
  }
  return {
    series: Object.values(series).sort((a, b) => (b.points[b.points.length - 1] || 0) - (a.points[a.points.length - 1] || 0)),
    pointLabels,
  };
}

// Re-rank driver stats by the official TSL standings when available. A raw
// per-race points sum can't see a standalone championship-points penalty
// (see computeProgression's own override, above) - so a penalised driver can
// end up outranking someone the official standings place below them. This
// only reorders the list; it doesn't touch any of the displayed W/POD/POL/
// FL/DNF counts, which come straight from race results and aren't affected.
export function reconcileStatsOrder(stats, standings) {
  if (!standings?.drivers?.length) return stats;
  const officialPts = {};
  standings.drivers.forEach(d => { officialPts[d.name] = d.points; });
  return [...stats].sort((a, b) => (officialPts[b.name] ?? b.points) - (officialPts[a.name] ?? a.points));
}

// Max points a single remaining race can swing between the leader and any
// rival, per championship. The main Drivers' Championship alone scores the
// Qualifying Race - every other championship is excluded from it entirely
// (reg 1.6.7), and none of them carry the Fastest Lap / Race Leader bonus
// points that only apply to the Drivers' Championship (reg 1.6.2.a).
const RACE_POINTS_MAX = {
  drivers: 22,           // 20 for the win + 1 fastest lap + 1 race leader (1.6.2.a)
  independents: 20,      // no bonus points (1.6.2.b)
  jst: 20,               // scored as the Independents' Trophy for Drivers (1.6.6)
  teams: 37,             // best two cars, base points only: 20 + 17 (1.6.4)
  independentsTeams: 20, // highest-placed car only (1.6.5)
  manufacturers: 37,     // best two cars, base points only (1.6.3)
};
const QUALIFYING_RACE_POINTS_MAX = 10; // Drivers' Championship only (1.6.2.a / 1.6.7)

// Points still in play for a championship: every scoring race with no result
// yet, valued at its per-race maximum. This is what "still catchable" means -
// not just who happens to be ahead today.
function remainingPoints(rounds, champKey) {
  if (!rounds || rounds.length === 0) return Infinity; // data not loaded - never claim clinched
  let total = 0;
  for (const round of rounds) {
    for (const race of round.races) {
      if (!SCORING_RACES.includes(race.label) || race.results.length > 0) continue;
      total += race.label === 'Qualifying Race'
        ? (champKey === 'drivers' ? QUALIFYING_RACE_POINTS_MAX : 0)
        : (RACE_POINTS_MAX[champKey] ?? RACE_POINTS_MAX.drivers);
    }
  }
  return total;
}

// True once 2nd place can no longer catch OR draw level with 1st. An exact
// tie isn't safe to call early: regs 1.6.9/1.6.10 settle it by countback on
// race wins, which could still favour the chaser.
export function isChampionClinched(list, rounds, champKey) {
  const leader = list?.find(i => i.position === 1);
  const runnerUp = list?.find(i => i.position === 2);
  if (!leader) return false;
  if (!runnerUp) return true; // sole classified entrant
  return (leader.points - runnerUp.points) > remainingPoints(rounds, champKey);
}

// Build a driver-name → team map from race results to fill gaps in standings
function buildTeamMap(rounds) {
  const map = {};
  for (const round of rounds) {
    for (const race of round.races || []) {
      for (const r of race.results || []) {
        if (r.driver && r.team && !map[r.driver]) map[r.driver] = r.team;
      }
    }
  }
  return map;
}

function formatAge(ms) {
  const mins = Math.floor((Date.now() - ms) / 60000);
  if (mins < 1) return 'just now';
  if (mins < 60) return `${mins}m ago`;
  return `${Math.floor(mins / 60)}h ago`;
}

const YEARS = Array.from({length: CURRENT_SEASON - 2004 + 1}, (_, i) => CURRENT_SEASON - i);
const ITEM_H = 52;
const VISIBLE = 5; // must be odd
const PICKER_H = ITEM_H * VISIBLE;

const YearWheelPicker = memo(({year, onChange}) => {
  const scrollRef = useRef(null);
  const [centred, setCentred] = useState(year);

  useEffect(() => {
    const idx = YEARS.indexOf(year);
    setTimeout(() => {
      scrollRef.current?.scrollTo({y: idx * ITEM_H, animated: false});
    }, 50);
  }, []);

  const onScroll = useCallback((e) => {
    const idx = Math.round(e.nativeEvent.contentOffset.y / ITEM_H);
    const y = YEARS[Math.max(0, Math.min(idx, YEARS.length - 1))];
    setCentred(y);
  }, []);

  return (
    <View style={styles.wheelBox}>
      <Text style={styles.yearPickerTitle}>SELECT SEASON</Text>
      <View pointerEvents="none" style={styles.wheelHighlight} />
      <ScrollView
        ref={scrollRef}
        showsVerticalScrollIndicator={false}
        snapToInterval={ITEM_H}
        decelerationRate="fast"
        scrollEventThrottle={16}
        onScroll={onScroll}
        contentContainerStyle={{paddingVertical: ITEM_H * Math.floor(VISIBLE / 2)}}>
        {YEARS.map(y => (
          <View key={y} style={{height: ITEM_H, justifyContent: 'center', alignItems: 'center'}}>
            <Text style={[styles.wheelItemText, y === centred && styles.wheelItemTextActive]}>{y}</Text>
          </View>
        ))}
      </ScrollView>
      <TouchableOpacity style={styles.wheelOkButton} onPress={() => onChange(centred)}>
        <Text style={styles.wheelOkText}>OK</Text>
      </TouchableOpacity>
    </View>
  );
});

export default function ResultsScreen({navigation, route}) {
  const today = new Date();
  today.setHours(0, 0, 0, 0);
  // Parsed as local-midnight components (not `new Date(isoString)`, which is UTC
  // midnight and could shift the day boundary depending on the user's timezone).
  const [startY, startM, startD] = BUNDLED_CALENDAR.seasonStartDate.split('-').map(Number);
  const seasonStart = new Date(startY, startM - 1, startD);
  const seasonStarted = today >= seasonStart;

  const [year, setYear] = useState(seasonStarted ? CURRENT_SEASON : CURRENT_SEASON - 1);
  const [championship, setChampionship] = useState('btcc'); // 'btcc' | 'independents' | 'jst'
  const [teamsChampionship, setTeamsChampionship] = useState('teams'); // 'teams' | 'independentsTeams' | 'manufacturers'
  const {isFavourite} = useFavouriteDriver();
  const driverSources = useDriverSources();
  const resolveProfile = useCallback(name => resolveDriverProfile(name, driverSources), [driverSources]);
  const [standings, setStandings] = useState(null);
  const [results, setResults] = useState([]);
  const [loading, setLoading] = useState(true);
  const [refreshing, setRefreshing] = useState(false);
  const [bundledStats, setBundledStats] = useState(null);
  const [showScrollTop, setShowScrollTop] = useState(false);
  const [showYearPicker, setShowYearPicker] = useState(false);
  const [dataFreshnessMs, setDataFreshnessMs] = useState(null);
  const [activeTab, setActiveTab] = useState(0); // tracks SwipeableTabs' index so share respects the visible tab/filter

  const progressionCache = useRef({});
  const driversListRef = useRef(null);
  const teamsListRef = useRef(null);
  const resultsListRef = useRef(null);
  const statsListRef = useRef(null);
  const chartScrollRef = useRef(null);

  // Synchronously apply all state for a bundled year in one batch  -  no flash
  const applyBundledYear = useCallback((y) => {
    const season = getSeasonData(y);
    if (season) {
      const drivers = (season.drivers || []).map((d, i) => ({
        position: d.position || i + 1,
        name: d.name || '',
        team: d.team || '',
        car: d.car || '',
        points: d.points || 0,
        wins: d.wins || 0,
        seconds: d.seconds || 0,
        thirds: d.thirds || 0,
        cls: d.cls || '',
      }));
      const teams = (season.teams || []).map((t, i) => ({
        position: t.position || i + 1,
        name: t.name || t.team || '',
        points: t.points || 0,
      }));
      setStandings({season: String(y), round: 0, venue: '', drivers, teams});
      setBundledStats(season.driverStats || null);
      setResults(season.rounds ? season.rounds.map((r, i) => ({
        round: r.round || i + 1,
        venue: r.venue || '',
        date: r.date || '',
        polePosition: r.polePosition || null,
        races: (r.races || []).map((race, j) => ({
          label: race.label || `Race ${j + 1}`,
          date: race.date || null,
          fullRaceUrl: race.fullRaceUrl || null,
          grid: (race.grid || []).map(g => ({
            pos: g.pos,
            no: g.no,
            cl: g.cl || '',
            driver: g.driver || '',
            team: g.team || '',
          })),
          bestSpeeds: mapBestSpeeds(race.bestSpeeds),
          weather: mapWeather(race.weather),
          flagStats: mapFlagStats(race.flagStats),
          bestSectors: mapBestSectors(race.bestSectors),
          lapChart: mapLapChart(race.lapChart),
          analysis: mapAnalysisKeys(race.analysis),
          results: (race.results || []).map(d => ({
            position: d.pos || 0,
            number: d.no || 0,
            driver: d.driver || '',
            team: d.team || '',
            laps: d.laps || 0,
            time: d.time || '',
            gap: d.gap || null,
            bestLap: d.bestLap || '',
            points: d.points || 0,
            fastestLap: d.fl || d.fastestLap || false,
            leadLap: d.l || d.leadLap || false,
            pole: d.p || d.pole || false,
            avgLapSpeed: d.avgLapSpeed || null,
          })),
        })),
      })) : []);
    } else {
      setStandings(null);
      setBundledStats(null);
      setResults([]);
    }
    setLoading(false);
    setRefreshing(false);
  }, []);

  const load = useCallback(async (y = year, forceRefresh = false) => {
    // Bundled years handled by applyBundledYear  -  called synchronously in button handlers
    if (y >= 2004 && y <= CURRENT_SEASON - 1) {
      applyBundledYear(y);
      return;
    }

    // Current season: stale-while-revalidate from cache, then fetch
    setBundledStats(null);
    setDataFreshnessMs(null);

      if (!forceRefresh) {
        const [cachedResults, cachedStandings] = await Promise.all([
          cacheRead(`results_${y}`),
          y === CURRENT_SEASON && seasonStarted ? cacheRead('standings') : Promise.resolve(null),
        ]);
        if (cachedResults) {
          const parsedResults = parseResults(cachedResults);
          setResults(parsedResults);
          if (cachedStandings) {
            const s = parseStandings(cachedStandings);
            const teamMap = buildTeamMap(parsedResults);
            s.drivers = s.drivers.map(d => ({...d, team: d.team || teamMap[d.name] || ''}));
            setStandings(s);
          }
          setLoading(false);
          const ts = await cacheReadTimestamp(`results_${y}`);
          if (ts) setDataFreshnessMs(ts);
        } else {
          setStandings(null);
          if (y === CURRENT_SEASON) setLoading(true);
        }
      } else {
        setStandings(null);
        if (y === CURRENT_SEASON) setLoading(true);
      }

      try {
        const resRaw = await fetchResults(y, forceRefresh);
        const parsedResults = parseResults(resRaw);
        setResults(parsedResults);
        cacheWrite(`results_${y}`, resRaw);

        if (y === CURRENT_SEASON && seasonStarted) {
          const raw = await fetchStandings(forceRefresh);
          const s = parseStandings(raw);
          const teamMap = buildTeamMap(parsedResults);
          s.drivers = s.drivers.map(d => ({...d, team: d.team || teamMap[d.name] || ''}));
          setStandings(s);
          cacheWrite('standings', raw);
        }
        setDataFreshnessMs(Date.now());
      } catch {}
    setLoading(false);
    setRefreshing(false);
  }, [year, seasonStarted]);

  useFocusEffect(useCallback(() => {
    if (year === CURRENT_SEASON) load(CURRENT_SEASON, true);
  }, [year]));

  // Scroll to top only when the Results tab bar icon is pressed (see
  // useTabPressReset in AppNavigator.js) - never on back navigation from
  // RoundResults/GalleryAlbum/Records, which should preserve scroll
  // position.
  useTabPressReset(navigation, useCallback(() => {
    driversListRef.current?.scrollToOffset({offset: 0, animated: false});
    teamsListRef.current?.scrollToOffset({offset: 0, animated: false});
    resultsListRef.current?.scrollToOffset({offset: 0, animated: false});
    statsListRef.current?.scrollToOffset({offset: 0, animated: false});
    chartScrollRef.current?.scrollTo({y: 0, animated: false});
  }, []));

  const changeYear = useCallback((newYear) => {
    Analytics.resultsYearChanged(newYear);
    if (newYear >= 2004 && newYear <= CURRENT_SEASON - 1) {
      applyBundledYear(newYear);
    } else {
      setLoading(true);
    }
    setYear(newYear);
    setShowYearPicker(false);
  }, [applyBundledYear]);

  const onListScroll = (e) => setShowScrollTop(e.nativeEvent.contentOffset.y > 400);

  const scrollToTop = () => {
    Analytics.scrollToTop('results');
    driversListRef.current?.scrollToOffset({offset: 0, animated: true});
    teamsListRef.current?.scrollToOffset({offset: 0, animated: true});
    resultsListRef.current?.scrollToOffset({offset: 0, animated: true});
    statsListRef.current?.scrollToOffset({offset: 0, animated: true});
    chartScrollRef.current?.scrollTo({y: 0, animated: true});
    setShowScrollTop(false);
  };

  useEffect(() => { Analytics.screen('results'); }, []);

  // Auto-open a specific round (and optionally a specific session tab) when
  // navigated here with openRound/openRace params - the getStateFromPath
  // special-case for shared "results/:round/:race" links in AppNavigator.js
  // lands here rather than directly on RoundResults, since this is where a
  // bare round number actually gets resolved into the full round object.
  useFocusEffect(useCallback(() => {
    const openRound = route?.params?.openRound;
    const openYear = route?.params?.openYear;
    const openRace = route?.params?.openRace;
    if (!openRound) return;
    // If the year doesn't match, switch it  -  the load useEffect will reload results
    if (openYear && openYear !== year) {
      navigation.setParams({openRound: undefined, openYear: undefined, openRace: undefined});
      setYear(openYear);
      return;
    }
    if (loading || results.length === 0) return;
    const found = results.find(r => r.round === openRound);
    if (found) {
      navigation.setParams({openRound: undefined, openYear: undefined, openRace: undefined});
      navigation.navigate('RoundResults', {round: found, year, initialRace: openRace ?? 0});
    }
  }, [route?.params?.openRound, route?.params?.openYear, route?.params?.openRace, loading, results, year]));
  useEffect(() => {
    if (year >= 2004 && year <= CURRENT_SEASON - 1) {
      load(year);
      return;
    }
    // Live year: defer until after navigation animation completes
    const task = InteractionManager.runAfterInteractions(() => { load(year); });
    return () => task.cancel();
  }, [year]);

  const onRefresh = useCallback(() => {
    Analytics.pullToRefresh('results');
    setRefreshing(true);
    load(year, true);
  }, [load, year]);

  const canGoOlder = year > 2004;
  const canGoNewer = year < CURRENT_SEASON;

  // Each of these is a genuinely separate scored championship (Sporting Regs
  // 1.6) with its own points/wins - not the main table filtered by class. See
  // project memory: independents_trophy_standings_fix.
  const driverStandings = useMemo(() => {
    if (championship === 'independents') return standings?.independents || [];
    if (championship === 'jst') return standings?.jst || [];
    return standings?.drivers || [];
  }, [standings, championship]);

  const teamStandings = useMemo(() => {
    if (teamsChampionship === 'independentsTeams') return standings?.independentsTeams || [];
    if (teamsChampionship === 'manufacturers') return standings?.manufacturers || [];
    return standings?.teams || [];
  }, [standings, teamsChampionship]);
  const liveRound = standings?.round || 0;

  const driverChampionClinched = useMemo(
    () => isChampionClinched(driverStandings, results, championship === 'btcc' ? 'drivers' : championship),
    [driverStandings, results, championship],
  );
  const teamChampionClinched = useMemo(
    () => isChampionClinched(teamStandings, results, teamsChampionship),
    [teamStandings, results, teamsChampionship],
  );

  const seasonStats = useMemo(() => {
    // driver_stats.json holds every season's counts (the live one rebuilt
    // after each scrape), in the official table's order, so the Stats tab
    // agrees with profiles and Records. The season files' driverStats and the
    // live recount below serve the legacy flag and any year the table lacks.
    if (!driverSources.legacy) {
      const slice = seasonStatsSlice(driverSources.stats, year);
      if (slice.length) return slice;
    }
    if (bundledStats) {
      return bundledStats.map(s => ({
        name: s.driver || '',
        team: s.team || '',
        wins: s.wins || 0,
        podiums: s.podiums || 0,
        poles: s.poles || 0,
        fastestLaps: s.fastestLaps || 0,
        dnfs: s.dnfs || 0,
        points: 0, // not in driverStats, but we don't show points on stats tab
      }));
    }
    return reconcileStatsOrder(computeSeasonStats(results), standings);
  }, [results, bundledStats, standings, driverSources, year]);

  const {progression, pointLabels} = useMemo(() => {
    // Cache by year  -  historical years never change so no need to recompute
    if (progressionCache.current[year]) return progressionCache.current[year];
    const {series, pointLabels: labels} = computeProgression(results, standings);
    const computed = {progression: series, pointLabels: labels};
    if (year !== CURRENT_SEASON) progressionCache.current[year] = computed; // don't cache live year
    return computed;
  }, [year, results, standings]);

  // Opens the driver's profile (current grid or former driver) from a
  // standings/stats row; null when the name has no profile, which leaves the
  // row a plain View.
  const profilePressProps = useCallback((name, source) => {
    const profile = resolveProfile(name);
    if (!profile) return null;
    return {
      activeOpacity: 0.8,
      onPress: () => {
        Analytics.driverClicked(profile.name, source, profile.isFormer ? 'former' : 'current');
        navigation.navigate('DriverDetail', {driver: profile});
      },
      accessibilityRole: 'button',
      accessibilityHint: 'Opens driver profile',
    };
  }, [resolveProfile, navigation]);

  const renderDriverStanding = useCallback(({item}) => {
    const fav = isFavourite(item.name);
    const isChampion = item.position === 1 && driverChampionClinched;
    const pressProps = profilePressProps(item.name, 'standings');
    const Row = pressProps ? TouchableOpacity : View;
    return (
      <Row style={[styles.standingRow, fav && {borderWidth: 1, borderColor: 'rgba(254,189,2,0.5)'}]} accessibilityLabel={`Position ${item.position}${isChampion ? ', Champion' : ''}, ${item.name}, ${item.points} points`} {...pressProps}>
        {isChampion ? (
          <Icon name="emoji-events" size={20} color="#FFD700" style={styles.posIcon} />
        ) : (
          <Text style={[styles.pos, item.position === 1 && {color: '#FFD700'}, item.position === 2 && {color: '#C0C0C0'}, item.position === 3 && {color: '#CD7F32'}]}>{item.position}</Text>
        )}
        <View style={{flex: 1}}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
            {fav && <Icon name="star" size={12} color={Colors.yellow} />}
            <Text style={[styles.driverName, fav && {color: Colors.yellow}]}>{formatDriverName(item.name)}</Text>
            {/* GBR is the vast majority of the grid - only the rare non-British
                driver (e.g. Kawashima, JPN) is worth a badge here. */}
            {item.nat && item.nat !== 'GBR' && (
              <Text style={{color: Colors.textSecondary, fontSize: 10, fontWeight: '800', letterSpacing: 0.5}}>{item.nat}</Text>
            )}
          </View>
          <Text style={styles.teamName}>{item.team}</Text>
        </View>
        <View style={{alignItems: 'flex-end', minWidth: 70}}>
          <Text style={{color: '#fff', fontSize: 15, fontWeight: '900'}}>{item.points} pts</Text>
          {(item.wins > 0 || item.seconds > 0 || item.thirds > 0) && (
            <View style={{flexDirection: 'row', gap: 6, marginTop: 3, alignItems: 'center'}}>
              {championship !== 'btcc' && (
                <Text style={{color: Colors.textSecondary, fontSize: 9, fontWeight: '800', letterSpacing: 0.5}}>
                  {championship === 'jst' ? 'JST' : 'IND'}
                </Text>
              )}
              {item.wins > 0 && (
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 2}}>
                  <Icon name="emoji-events" size={11} color="#FFD700" />
                  <Text style={{color: '#FFD700', fontSize: 11, fontWeight: '800'}}>{item.wins}</Text>
                </View>
              )}
              {item.seconds > 0 && (
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 2}}>
                  <Icon name="emoji-events" size={11} color="#C0C0C0" />
                  <Text style={{color: '#C0C0C0', fontSize: 11, fontWeight: '800'}}>{item.seconds}</Text>
                </View>
              )}
              {item.thirds > 0 && (
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 2}}>
                  <Icon name="emoji-events" size={11} color="#CD7F32" />
                  <Text style={{color: '#CD7F32', fontSize: 11, fontWeight: '800'}}>{item.thirds}</Text>
                </View>
              )}
            </View>
          )}
        </View>
      </Row>
    );
  }, [isFavourite, championship, driverChampionClinched, profilePressProps]);

  const renderTeamStanding = useCallback(({item}) => {
    const isChampion = item.position === 1 && teamChampionClinched;
    return (
      <View style={styles.standingRow} accessibilityLabel={`Position ${item.position}${isChampion ? ', Champion' : ''}, ${item.name}, ${item.points} points`}>
        {isChampion ? (
          <Icon name="emoji-events" size={20} color="#FFD700" style={styles.posIcon} />
        ) : (
          <Text style={[styles.pos, item.position === 1 && {color: '#FFD700'}, item.position === 2 && {color: '#C0C0C0'}, item.position === 3 && {color: '#CD7F32'}]}>{item.position}</Text>
        )}
        <Text style={[styles.driverName, {flex: 1}]}>{item.name}</Text>
        <View style={styles.pointsBox}>
          <Text style={styles.points}>{item.points}</Text>
          <Text style={styles.pointsLabel}>PTS</Text>
        </View>
      </View>
    );
  }, [teamChampionClinched]);

  const renderRound = useCallback(({item}) => {
    const hasResults = item.races.some(r => r.results.length > 0 || r.grid?.length > 0);
    const rStart = (item.round - 1) * 3 + 1;
    const rEnd = rStart + 2;
    return (
      <TouchableOpacity
        style={styles.roundCard}
        activeOpacity={0.8}
        disabled={!hasResults}
        onPress={() => navigation.navigate('RoundResults', {round: item, year})}
        accessibilityLabel={`Round ${rStart}–${rEnd}, ${item.venue}, ${item.date}${hasResults ? '' : ', results TBC'}`}
        accessibilityRole="button">
        <View style={{backgroundColor: 'rgba(254,189,2,0.12)', borderRadius: 8, paddingHorizontal: 10, paddingVertical: 6, marginRight: 12, borderWidth: 1, borderColor: 'rgba(254,189,2,0.3)'}}>
          <Text style={{color: Colors.yellow, fontSize: 12, fontWeight: '800'}}>R{rStart}-{rEnd}</Text>
        </View>
        <View style={{flex: 1}}>
          <Text style={styles.roundVenue}>{item.venue}</Text>
          <Text style={styles.roundDate}>{item.date}</Text>
        </View>
        {hasResults ? (
          <Icon name="chevron-right" size={20} color={Colors.textSecondary} />
        ) : (
          <Text style={styles.tbc}>TBC</Text>
        )}
      </TouchableOpacity>
    );
  }, [navigation, year]);

  const renderStat = useCallback(({item, index}) => {
    const fav = isFavourite(item.name);
    const pressProps = profilePressProps(item.name, 'stats');
    const Row = pressProps ? TouchableOpacity : View;
    return (
      <Row style={[styles.standingRow, fav && {borderWidth: 1, borderColor: 'rgba(254,189,2,0.5)'}]} accessibilityLabel={`Position ${index + 1}, ${item.name}, ${item.wins} wins`} {...pressProps}>
        <Text style={[styles.pos, {fontSize: 16}]}>{index + 1}</Text>
        <View style={{flex: 1}}>
          <Text style={[styles.driverName, fav && {color: Colors.yellow}]}>{formatDriverName(item.name)}</Text>
          <Text style={styles.teamName}>{item.team}</Text>
        </View>
        <Text style={[styles.statCol, {color: Colors.yellow}]}>{item.wins}</Text>
        <Text style={[styles.statCol, {color: '#fff'}]}>{item.podiums}</Text>
        <Text style={[styles.statCol, {color: '#fff'}]}>{item.poles}</Text>
        <Text style={[styles.statCol, {color: '#A855F7'}]}>{item.fastestLaps}</Text>
        <Text style={[styles.statCol, {color: '#EF4444'}]}>{item.dnfs}</Text>
      </Row>
    );
  }, [isFavourite, profilePressProps]);

  const statsHeader = () => (
    <View style={{flexDirection: 'row', paddingHorizontal: 16, paddingBottom: 8, alignItems: 'center'}}>
      <View style={{width: 40}} />
      <Text style={{flex: 1, color: Colors.textSecondary, fontSize: 10, fontWeight: '700', letterSpacing: 1}}>DRIVER</Text>
      <Text style={styles.statColHeader}>W</Text>
      <Text style={styles.statColHeader}>POD</Text>
      <Text style={styles.statColHeader}>POL</Text>
      <Text style={styles.statColHeader}>FL</Text>
      <Text style={styles.statColHeader}>DNF</Text>
    </View>
  );

  const tabs = ['DRIVERS', 'TEAMS', 'RESULTS', 'STATS', 'TABLE', 'CHART', 'GALLERY'];
  const hasData = results.some(r => r.races.some(race => race.results.length > 0));

  const renderTabContent = (t) => {
    // Show season not started OR no live data for the current season - t===2
    // (RESULTS) and t===6 (GALLERY) are deliberately excluded from this gate:
    // a fixture list or a season-launch photo album can both exist before
    // racing starts, unlike standings/stats/table/chart which need results.
    if (year === CURRENT_SEASON && (t === 0 || t === 1 || t === 3 || t === 4 || t === 5)) {
      if (!seasonStarted) {
        return (
          <View style={styles.center}>
            <Icon name="emoji-events" size={48} color={Colors.outline} />
            <Text style={[styles.emptyText, {marginTop: 16, fontSize: 16, fontWeight: '700'}]}>{CURRENT_SEASON} Season</Text>
            <Text style={[styles.emptyText, {marginTop: 8}]}>Starts {seasonStart.toLocaleDateString('en-GB', {day: 'numeric', month: 'long', year: 'numeric'})}</Text>
            <Text style={[styles.emptyText, {marginTop: 4}]}>
              {Math.ceil((seasonStart - today) / (1000 * 60 * 60 * 24))} days to go
            </Text>
          </View>
        );
      }
      if (!loading && driverStandings.length === 0) {
        return (
          <View style={styles.center}>
            <Icon name="emoji-events" size={48} color={Colors.outline} />
            <Text style={[styles.emptyText, {marginTop: 16, fontSize: 16, fontWeight: '700'}]}>{CURRENT_SEASON} Season</Text>
            <Text style={[styles.emptyText, {marginTop: 8}]}>Standings will appear once the season begins</Text>
          </View>
        );
      }
    }

    if (loading && t === 0) {
      return (
        <View style={styles.center}>
          <ActivityIndicator color={Colors.yellow} size="large" />
        </View>
      );
    }

    switch (t) {
      case 0:
        return (
          <>
            {(standings?.independents?.length > 0 || standings?.jst?.length > 0) && (
              <View style={styles.filterRow}>
                {[
                  ['btcc', 'BTCC Championship'],
                  ...(standings?.independents?.length ? [['independents', "Independents' Trophy"]] : []),
                  ...(standings?.jst?.length ? [['jst', 'Jack Sears Trophy']] : []),
                ].map(([val, label]) => (
                  <TouchableOpacity
                    key={val}
                    style={[styles.filterPill, championship === val && styles.filterPillActive]}
                    onPress={() => {
                      setChampionship(val);
                      Analytics.resultsChampionshipChanged(year, val);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Show ${label}`}>
                    <Text style={[styles.filterPillText, championship === val && styles.filterPillTextActive]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <FlatList
              ref={driversListRef}
              data={driverStandings}
              keyExtractor={(item) => item.name}
              renderItem={renderDriverStanding}
              contentContainerStyle={{padding: 16, paddingBottom: 20 + CHAT_FAB_CLEARANCE}}
              onScroll={onListScroll}
              scrollEventThrottle={100}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.yellow} />}
              ListHeaderComponent={null}
              ListEmptyComponent={<Text style={styles.emptyText}>No standings available for {year}</Text>}
            />
          </>
        );
      case 1:
        return (
          <>
            {(standings?.independentsTeams?.length > 0 || standings?.manufacturers?.length > 0) && (
              <View style={styles.filterRow}>
                {[
                  ['teams', 'Teams Championship'],
                  ...(standings?.independentsTeams?.length ? [['independentsTeams', "Independents' Teams"]] : []),
                  ...(standings?.manufacturers?.length ? [['manufacturers', 'Manufacturers']] : []),
                ].map(([val, label]) => (
                  <TouchableOpacity
                    key={val}
                    style={[styles.filterPill, teamsChampionship === val && styles.filterPillActive]}
                    onPress={() => {
                      setTeamsChampionship(val);
                      Analytics.resultsChampionshipChanged(year, val);
                    }}
                    accessibilityRole="button"
                    accessibilityLabel={`Show ${label}`}>
                    <Text style={[styles.filterPillText, teamsChampionship === val && styles.filterPillTextActive]}>
                      {label}
                    </Text>
                  </TouchableOpacity>
                ))}
              </View>
            )}
            <FlatList
              ref={teamsListRef}
              data={teamStandings}
              keyExtractor={(item) => item.name}
              renderItem={renderTeamStanding}
              contentContainerStyle={{padding: 16, paddingBottom: 20 + CHAT_FAB_CLEARANCE}}
              onScroll={onListScroll}
              scrollEventThrottle={100}
              refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.yellow} />}
              ListEmptyComponent={<Text style={styles.emptyText}>No team standings available for {year}</Text>}
            />
          </>
        );
      case 2:
        return (
          <FlatList
            ref={resultsListRef}
            data={results}
            keyExtractor={item => String(item.round)}
            renderItem={renderRound}
            contentContainerStyle={{padding: 16, paddingBottom: 20 + CHAT_FAB_CLEARANCE}}
            onScroll={onListScroll}
            scrollEventThrottle={100}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.yellow} />}
            ListEmptyComponent={<Text style={styles.emptyText}>No results available for {year}</Text>}
          />
        );
      case 3:
        return (
          <FlatList
            ref={statsListRef}
            data={seasonStats}
            keyExtractor={(item) => item.name}
            renderItem={renderStat}
            contentContainerStyle={{padding: 16, paddingBottom: 20 + CHAT_FAB_CLEARANCE}}
            onScroll={onListScroll}
            scrollEventThrottle={100}
            refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={Colors.yellow} />}
            ListHeaderComponent={statsHeader}
            ListEmptyComponent={<Text style={styles.emptyText}>No stats available for {year}</Text>}
          />
        );
      case 4:
        return <SeasonTable key={year} results={results} standings={standings} />;
      case 5:
        if (!hasData) {
          return (
            <View style={styles.center}>
              <Text style={styles.emptyText}>No chart data available for {year}</Text>
            </View>
          );
        }
        return (
          <ScrollView ref={chartScrollRef} contentContainerStyle={{padding: 16, paddingBottom: 20 + CHAT_FAB_CLEARANCE}} onScroll={onListScroll} scrollEventThrottle={100}>
            <ProgressionChart
              series={progression}
              pointLabels={pointLabels}
              isFavourite={isFavourite}
            />
          </ScrollView>
        );
      case 6:
        return <GalleryTab year={year} navigation={navigation} />;
      default:
        return null;
    }
  };

  // Mirrors whichever standings list + sub-filter is actually on screen (see
  // driverStandings/teamStandings above) - previously this always shared the
  // raw main BTCC drivers' top-3, ignoring both the active tab (Drivers vs
  // Teams) and the active filter pill within it (Independents' Trophy, Jack
  // Sears Trophy, Independents' Teams, Manufacturers).
  const onShareStandings = async () => {
    const isTeams = activeTab === 1;
    const top3 = (isTeams ? teamStandings : driverStandings).slice(0, 3);
    if (!top3.length) return;
    const heading = isTeams
      ? {teams: 'Teams Championship', independentsTeams: "Independents' Teams", manufacturers: 'Manufacturers'}[teamsChampionship]
      : {btcc: 'BTCC Championship', independents: "Independents' Trophy", jst: 'Jack Sears Trophy'}[championship];
    const lines = top3.map((d, i) => `${i + 1}. ${d.name} - ${d.points}pts`).join('\n');
    await shareContent('standings', standings.season, `${heading} - after Round ${standings.round}\n\n${lines}\n\nhttps://btcchub.vercel.app/results?src=standings`);
  };

  return (
    <View style={styles.container}>
      <View style={[styles.header, {flexDirection: 'row', alignItems: 'center'}]}>
        <Text style={[styles.headerTitle, {flex: 1}]}>SEASON</Text>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 12}}>
          {year === CURRENT_SEASON && dataFreshnessMs !== null && (
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 3}}>
              <Icon name="access-time" size={11} color={Colors.textSecondary} />
              <Text style={{color: Colors.textSecondary, fontSize: 11, fontWeight: '600'}}>
                {formatAge(dataFreshnessMs)}
              </Text>
            </View>
          )}
          {!!(activeTab === 1 ? teamStandings : driverStandings).length && (
            <TouchableOpacity
              onPress={onShareStandings}
              accessibilityLabel="Share standings"
              accessibilityRole="button"
              style={{width: 34, height: 34, borderRadius: 17, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.outline, justifyContent: 'center', alignItems: 'center'}}>
              <Icon name="share" size={16} color={Colors.yellow} />
            </TouchableOpacity>
          )}
          <TouchableOpacity
            onPress={() => navigation.navigate('Records')}
            accessibilityLabel="All-time records"
            accessibilityRole="button"
            style={{width: 34, height: 34, borderRadius: 17, backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.outline, justifyContent: 'center', alignItems: 'center'}}>
            <Icon name="emoji-events" size={18} color={Colors.yellow} />
          </TouchableOpacity>
        </View>
      </View>

      <View style={styles.yearRow}>
        <TouchableOpacity
          disabled={!canGoOlder}
          onPress={() => changeYear(year - 1)}
          accessibilityLabel="Previous season"
          accessibilityRole="button">
          <Icon name="chevron-left" size={28} color={canGoOlder ? '#fff' : Colors.outline} />
        </TouchableOpacity>
        <TouchableOpacity onPress={() => setShowYearPicker(true)} accessibilityRole="button" accessibilityLabel="Select season">
          <View style={{alignItems: 'center'}}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
              <Text style={styles.yearText}>{year}</Text>
              <Icon name="expand-more" size={18} color={Colors.yellow} />
            </View>
            <Text style={styles.yearLabel}>SEASON</Text>
          </View>
        </TouchableOpacity>
        <TouchableOpacity
          disabled={!canGoNewer}
          onPress={() => changeYear(year + 1)}
          accessibilityLabel="Next season"
          accessibilityRole="button">
          <Icon name="chevron-right" size={28} color={canGoNewer ? '#fff' : Colors.outline} />
        </TouchableOpacity>
      </View>

      {/* Year picker modal */}
      <Modal visible={showYearPicker} transparent animationType="fade" onRequestClose={() => setShowYearPicker(false)}>
        <View style={styles.yearPickerOverlay}>
          <TouchableOpacity style={{...StyleSheet.absoluteFillObject}} activeOpacity={1} onPress={() => setShowYearPicker(false)} />
          <YearWheelPicker year={year} onChange={changeYear} />
        </View>
      </Modal>

      <SwipeableTabs
        tabs={tabs}
        onTabChange={(i) => {
          setActiveTab(i);
          setShowScrollTop(false);
          Analytics.resultsTabChanged(year, tabs[i].toLowerCase());
        }}
        lazy={true}
        noSwipePages={[4]}
        pages={tabs.map((_, i) => renderTabContent(i))}
      />
      {showScrollTop && (
        <TouchableOpacity
          style={styles.scrollTopFab}
          onPress={scrollToTop}
          accessibilityLabel="Scroll to top"
          accessibilityRole="button">
          <Icon name="keyboard-arrow-up" size={24} color={Colors.navy} />
        </TouchableOpacity>
      )}
    </View>
  );
}
