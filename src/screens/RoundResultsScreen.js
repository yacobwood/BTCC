import React, {useEffect, useState, useCallback} from 'react';
import {
  View,
  Text,
  FlatList,
  ScrollView,
  TouchableOpacity,
  StyleSheet,
  Linking,
  AppState,
  Alert,
} from 'react-native';
import SwipeableTabs from '../components/SwipeableTabs';
import SessionAnalysisTabs from '../components/SessionAnalysisTabs';
import LapChartCard from '../components/LapChartCard';
import {LapTimesCard, TyresCard, TopSpeedsCard, SessionStatsCard} from '../components/SessionAnalysisCards';
import {CHAT_FAB_CLEARANCE} from '../utils/chatFabLayout';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {Colors} from '../theme/colors';
import {useFavouriteDriver} from '../store/favouriteDriver';
import {useUnits} from '../store/units';
import {Analytics} from '../utils/analytics';
import {formatDriverName} from '../utils/driverName';
import {useDriverProfileResolver} from '../utils/driverProfiles';
import {fetchResults, fetchPenalties} from '../api/client';
import {parseResults, parsePenalties} from '../api/parsers';
import {maybeRequestReviewAfterResults} from '../utils/reviewPrompt';
import {maybeShowShareNudge, markShareNudgeShown} from '../utils/shareNudge';
import {shareApp, shareContent} from '../utils/appShare';
import {detectBroadcaster} from '../utils/broadcaster';
import {ttbPositionMapForRace, isTtbSeasonOpener, getTtbBadge} from '../utils/ttb';
import {seasonFormat} from '../utils/season';
import {
  TeamStripe, RankBadge, ValueBar, DriverName, closeness,
  favRowStyle, tableStyles, ColumnHeader,
} from '../components/analysisUi';

// The require() path itself must stay a static literal (Metro can't resolve a
// dynamic year here) - but every comparison below derives the current season
// from the bundle's own `season` field, so only this one line needs editing
// when a new season's results file is bundled, not every comparison site.
const BUNDLED_RESULTS = require('../../data/results2026.json');
const CURRENT_SEASON = Number(BUNDLED_RESULTS.season);
const BUNDLED_YOUTUBE_URLS = Object.fromEntries(
  (BUNDLED_RESULTS.rounds || []).map(r => [r.round, r.youtubeUrls || []])
);
const IS_UK = detectBroadcaster() === 'uk';

// Abbreviate session labels for tab display.
function shortLabel(label) {
  if (label === 'Free Practice') return 'FP';
  if (label === 'Qualifying') return 'QUAL';
  if (label === 'Qualifying Race') return 'Q RACE';
  const m = label.match(/^Race (\d)$/);
  if (m) return `R${m[1]}`;
  return label;
}

// Compute the predicted R3 grid per reg 3.4.1.b:
// - Top `reversalCount` classified R2 finishers are reversed (the draw's range
//   is per season, see seasonFormat(): 6-12 up to 2026, 10-16 from 2027)
// - Remaining classified finishers follow in R2 order
// - Non-classified (DNFs) start after the last classified, ordered by laps covered (desc)
export function buildReverseGrid(races, reversalCount) {
  const r2 = races.find(r => r.label === 'Race 2');
  if (!r2?.results?.length) return null;
  const classified = r2.results.filter(r => r.position > 0);
  const dnfs = r2.results
    .filter(r => r.position === 0)
    .sort((a, b) => (b.laps || 0) - (a.laps || 0));
  const reversed = classified.slice(0, reversalCount).reverse();
  const rest = classified.slice(reversalCount);
  return [...reversed, ...rest, ...dnfs].map((r, i) => ({...r, gridPos: i + 1, r2Pos: r.position}));
}

// Compute the predicted grid for Race 1/Race 2 straight from the previous
// session's finishing order, per reg 3.4.1.b, for use before TSL has published
// the official grid PDF. Classified finishers keep their finishing order;
// non-classified competitors follow, ordered by laps covered (descending).
export function buildStraightGrid(sourceRace) {
  if (!sourceRace?.results?.length) return null;
  const classified = sourceRace.results.filter(r => r.position > 0);
  if (!classified.length) return null;
  const dnfs = sourceRace.results
    .filter(r => r.position === 0)
    .sort((a, b) => (b.laps || 0) - (a.laps || 0));
  return [...classified, ...dnfs].map((r, i) => ({driver: r.driver, pos: i + 1}));
}

// Build a map of driver -> grid position for a given race.
// Prefers the actual TSL grid PDF data when available (covers all races incl. R3).
// Falls back to derivation from the previous session's finishing order.
export function buildGridMap(races, raceIndex) {
  const race = races[raceIndex];
  if (!race) return null;

  // Prefer actual TSL grid (populated by scraper from gqr/grd/gr2/gr3 PDFs)
  if (race.grid?.length) {
    const map = {};
    race.grid.forEach(g => { if (g.driver) map[g.driver] = g.pos; });
    return Object.keys(map).length ? map : null;
  }

  // Derive from previous session finishing order when TSL grid not yet available
  let sourceLabel;
  if (race.label === 'Qualifying Race') sourceLabel = 'Qualifying';
  else if (race.label === 'Race 1') sourceLabel = 'Qualifying Race';
  else if (race.label === 'Race 2') sourceLabel = 'Race 1';
  else return null;
  const sourceRace = races.find(r => r.label === sourceLabel);
  if (!sourceRace?.results?.length) return null;
  const map = {};
  sourceRace.results.forEach((r, i) => {
    if (r.driver && r.position > 0) map[r.driver] = i + 1;
  });
  return Object.keys(map).length ? map : null;
}

const POLL_INTERVAL_MS = 60 * 1000;

export default function RoundResultsScreen({route, navigation}) {
  const {round: initialRound, year, initialRace, origin} = route.params;
  const [round, setRound] = useState(initialRound);
  // Mirrors SwipeableTabs' own index so a share fired from e.g. the R2 tab can
  // link back to R2 specifically, not just the round overview.
  const [activeRace, setActiveRace] = useState(initialRace ?? 0);
  // Which SessionAnalysisTabs data type (Leaderboard/Speed Trap/Perfect
  // Lap/Conditions) is showing, shared across every race's own instance of
  // it rather than living locally inside each one - per the user's
  // explicit ask, switching from e.g. FP to R1 should stay on whichever
  // data type you were already viewing, not reset back to Leaderboard.
  const [activeDataKey, setActiveDataKey] = useState('leaderboard');
  // Full season's rounds, kept alongside `round` so Race 1's TTB allocation
  // (reg 1.11.1.a - Championship Order before this round) can be reconstructed
  // from cumulative points across earlier rounds. Seeded from the bundled
  // snapshot so it works offline; refreshed opportunistically below.
  const [allRounds, setAllRounds] = useState(BUNDLED_RESULTS.rounds || []);
  // Championship points deductions for TTB's Championship Order - see
  // championshipOrderBeforeRound in utils/ttb.js.
  const [pointsAdjustments, setPointsAdjustments] = useState(BUNDLED_RESULTS.pointsAdjustments || []);
  const handleBack = () => origin === 'calendar' ? navigation.navigate('ResultsList') : navigation.goBack();

  const {isFavourite} = useFavouriteDriver();
  const resolveProfile = useDriverProfileResolver();
  const {useKm} = useUnits();
  const races = round.races || [];

  // Shares whichever session tab is actually open (FP/QUAL/Q RACE/R1/R2/R3) -
  // previously this always linked to the round overview, so a link shared
  // from e.g. the R2 tab opened the recipient straight to FP instead.
  const onShareRound = async () => {
    const race = races[activeRace];
    const sessionSuffix = race ? `/${activeRace + 1}` : '';
    const sessionLabel = race ? `: ${race.label}` : '';
    await shareContent('round_result', round.round, `${round.venue} - Round ${round.round}${sessionLabel} results\n\nhttps://btcchub.vercel.app/results/${round.round}${sessionSuffix}?src=round_result`);
  };

  // Sync state when navigated to a different round (screen is reused in the stack)
  useEffect(() => {
    setRound(initialRound);
  }, [initialRound.round]);

  useEffect(() => {
    Analytics.screen('round_results');
    Analytics.roundResultsViewed(year, round.round);
    maybeRequestReviewAfterResults();
    // Independently gated from the review prompt above (different keys, a
    // later day-count) so the two don't compete for the same visit.
    maybeShowShareNudge().then(should => {
      if (!should) return;
      markShareNudgeShown();
      Analytics.shareNudgeShown();
      Alert.alert(
        'Enjoying BTCC Hub?',
        'Share it with a fellow fan.',
        [
          {text: 'Not now', style: 'cancel', onPress: () => Analytics.shareNudgeDismissed()},
          {text: 'Share', onPress: () => shareApp('share_nudge')},
        ],
      );
    });
  }, []);

  const refresh = useCallback(async () => {
    if (year < CURRENT_SEASON) return;
    try {
      const raw = await fetchResults(year, true);
      const parsed = parseResults(raw);
      setAllRounds(parsed);
      setPointsAdjustments(raw?.pointsAdjustments || []);
      const fresh = parsed.find(r => r.round === round.round);
      if (fresh) setRound(fresh);
    } catch (_) {}
  }, [year, round.round]);

  useEffect(() => {
    if (year < CURRENT_SEASON) return;
    refresh();
    const interval = setInterval(refresh, POLL_INTERVAL_MS);
    const appSub = AppState.addEventListener('change', state => {
      if (state === 'active') refresh();
    });
    return () => { clearInterval(interval); appSub.remove(); };
  }, [refresh, year]);

  // Judicial decisions (scrape_penalties.py, run the Monday after each round)
  // change far less often than results - fetched once per year/round rather
  // than on the same 60s poll as live results above.
  const [penalties, setPenalties] = useState([]);
  useEffect(() => {
    let cancelled = false;
    (async () => {
      const raw = await fetchPenalties(year);
      const parsed = parsePenalties(raw);
      const forThisRound = parsed.find(r => r.round === round.round)?.penalties || [];
      if (!cancelled) setPenalties(forThisRound);
    })();
    return () => { cancelled = true; };
  }, [year, round.round]);

  const rStart = (round.round - 1) * 3 + 1;
  const rEnd = rStart + 2;

  const makeRenderResult = (gridMap, ttbMap, race) => ({item}) => {
    const isDNF = item.position === 0 || item.time === 'DNF';
    const isDNS = isDNF && item.status === 'DNS';
    const posLabel = item.status === 'DQ' ? 'DQ' : isDNS ? 'DNS' : isDNF ? 'DNF' : item.position;
    const fav = isFavourite(item.driver);
    const posColor = item.position === 1 ? '#FFD700'
      : item.position === 2 ? '#C0C0C0'
      : item.position === 3 ? '#CD7F32'
      : '#fff';

    const gridPos = gridMap?.[item.driver];
    const delta = (gridPos != null && !isDNF) ? gridPos - item.position : null;
    // Same TOCA Turbo Boost allocation shown on the pre-race Starting Grid tab
    // (reg 1.11.1) - a fixed pre-race number, not a live "laps consumed"
    // counter (that would need per-lap deployment data this app doesn't have).
    // getTtbBadge picks laps-of-boost or secs/lap depending on race.label.
    const ttbBadge = getTtbBadge(race, ttbMap, item.driver, round.venue);

    // Current or former driver profile, same lookup as the Season tab's
    // standings rows. A name with no profile (a one-off guest entry) leaves
    // the row a plain View.
    const profile = resolveProfile(item.driver);
    const Row = profile ? TouchableOpacity : View;
    const rowProps = profile ? {
      activeOpacity: 0.8,
      onPress: () => {
        Analytics.driverClicked(profile.name, 'round_results', profile.isFormer ? 'former' : 'current');
        navigation.navigate('DriverDetail', {driver: profile});
      },
      accessibilityRole: 'button',
      accessibilityHint: 'Opens driver profile',
    } : {};

    return (
      <Row style={[styles.resultRow, isDNF && styles.resultRowDNF, fav && styles.resultRowFav]} accessibilityLabel={`Position ${posLabel}, ${item.driver}, ${item.points} points`} {...rowProps}>
        <Text
          style={[styles.pos, {color: isDNF ? Colors.textSecondary : posColor}]}
          numberOfLines={1}
          adjustsFontSizeToFit
          minimumFontScale={0.6}>
          {posLabel}
        </Text>
        <View style={{flex: 1, minWidth: 0}}>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
            {fav && <Icon name="star" size={11} color={Colors.yellow} />}
            <Text style={[styles.driverName, fav && {color: Colors.yellow}]}>
              {formatDriverName(item.driver)}
            </Text>
            {item.fastestLap && <Badge text="FL" color="#A855F7" />}
            {item.leadLap && <Badge text="L" color={Colors.yellow} />}
            {item.pole && <Badge text="P" color={Colors.yellow} />}
            {item.cl === 'I' && <Badge text="IND" color={Colors.textSecondary} />}
          </View>
          <View style={{flexDirection: 'row', alignItems: 'center', gap: 6}}>
            <Text style={styles.teamName} numberOfLines={1}>{item.team}</Text>
            {delta !== null && delta !== 0 && (
              <View style={styles.deltaRow}>
                <Icon
                  name={delta > 0 ? 'arrow-upward' : 'arrow-downward'}
                  size={10}
                  color={delta > 0 ? '#4ADE80' : '#F87171'}
                />
                <Text style={[styles.deltaText, {color: delta > 0 ? '#4ADE80' : '#F87171'}]}>
                  {Math.abs(delta)}
                </Text>
              </View>
            )}
            {ttbBadge && (
              <View style={styles.ttbBadge} accessibilityLabel={ttbBadge.a11y}>
                <Icon name="flash-on" size={10} color={Colors.yellow} />
                <Text style={styles.ttbBadgeText}>{ttbBadge.label}</Text>
              </View>
            )}
          </View>
        </View>
        <View style={styles.rightCol}>
          <Text style={[styles.timeText, item.position === 1 && {color: Colors.yellow}]}>
            {item.time
              ? (item.position === 1 ? item.time : (item.gap ? `+${item.gap.replace(/^\+/, '')}` : item.time))
              : item.bestLap || ''}
          </Text>
          {/* Practice and qualifying gaps come without a sign ("0.206"), past
              seasons' race gaps with one ("+0.267"), so strip it before adding
              ours or those rows read "++0.267". */}
          {!item.time && item.gap && item.position > 1 ? (
            <Text style={styles.detailText}>+{String(item.gap).replace(/^\+/, '')}</Text>
          ) : null}
          {item.avgLapSpeed ? (
            <Text style={styles.detailText}>
              Avg {useKm ? `${parseFloat(item.avgLapSpeed).toFixed(2)} km/h` : `${(parseFloat(item.avgLapSpeed) / 1.60934).toFixed(2)} mph`}
            </Text>
          ) : null}
          {(item.points || 0) > 0
            ? <Text style={styles.pointsText}>+{item.points} pts</Text>
            : null}
        </View>
      </Row>
    );
  };

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={handleBack} style={{padding: 4}} accessibilityLabel="Go back" accessibilityRole="button">
          <Icon name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <View style={{flex: 1, marginLeft: 12}}>
          <Text style={styles.headerTitle}>{round.venue}</Text>
          <Text style={styles.headerSub}>Rounds {rStart}–{rEnd} · {round.date}</Text>
        </View>
        <TouchableOpacity onPress={onShareRound} style={{padding: 4}} accessibilityLabel="Share round result" accessibilityRole="button">
          <Icon name="share" size={22} color="#fff" />
        </TouchableOpacity>
      </View>

      <SwipeableTabs
        tabs={races.map(r => shortLabel(r.label))}
        initialPage={initialRace ?? 0}
        onTabChange={setActiveRace}
        lazy={true}
        pages={races.map((race, i) => {
          const gridMap = buildGridMap(races, i);
          // Resolved once per race tab and reused by the post-race results
          // list below - ttbPositionMapForRace() covers Race 1/2/3 (laps) and
          // Qualifying/Qualifying Race (secs/lap), returning null for Free
          // Practice or any other label, so this is a cheap no-op there.
          const ttbMap = year === CURRENT_SEASON ? ttbPositionMapForRace(race, races, allRounds, round.round, pointsAdjustments) : null;
          const isR3 = race?.label === 'Race 3';
          const isQual = race.label === 'Qualifying';
          const hasResults = race?.results?.length > 0;
          if (!hasResults) {
            if (race.grid?.length) {
              return (
                <StartingGridTab
                  key={i}
                  race={race}
                  races={races}
                  isFavourite={isFavourite}
                  venue={round.venue}
                  roundNumber={round.round}
                  allRounds={allRounds}
                  pointsAdjustments={pointsAdjustments}
                  showTtb={year === CURRENT_SEASON}
                  year={year}
                />
              );
            }
            if (isR3) {
              return <ReverseGridTab key={i} races={races} isFavourite={isFavourite} year={year} />;
            }
            // Group preview only for seasons that split qualifying into
            // groups (2026 and earlier); 2027 runs one all-cars session.
            if (isQual && seasonFormat(year).qualifyingGroups) {
              const fp = races.find(r => r.label === 'Free Practice');
              if (fp?.results?.length) {
                return <QualGroupsTab key={i} races={races} isFavourite={isFavourite} />;
              }
            }
            if (race.label === 'Race 1' || race.label === 'Race 2') {
              const sourceLabel = race.label === 'Race 1' ? 'Qualifying Race' : 'Race 1';
              const predictedGrid = buildStraightGrid(races.find(r => r.label === sourceLabel));
              if (predictedGrid) {
                return (
                  <StartingGridTab
                    key={i}
                    race={{...race, grid: predictedGrid}}
                    races={races}
                    isFavourite={isFavourite}
                    predicted
                    sourceLabel={sourceLabel}
                    venue={round.venue}
                    roundNumber={round.round}
                    allRounds={allRounds}
                    pointsAdjustments={pointsAdjustments}
                    showTtb={year === CURRENT_SEASON}
                  />
                );
              }
            }
          }

          if (!race?.results?.length) {
            return <EmptyState icon="schedule" title="Nothing to see here. Literally." subtitle="Hang tight, results will appear when they're ready" />;
          }

          const hasAnalysis = (key) => (race.analysis || []).includes(key);

          // One paginator tab per active speed trap, not one "Speed Trap"
          // tab containing all of them stacked - per the user's explicit
          // ask, once they saw Intermediate 1 and Finish Line sharing a
          // single page: "seperate speedtrap onto seperate pages." Each
          // still carries `group: 'SPEED TRAP'` so its title reads as
          // "SPEED TRAP / Intermediate 2" rather than a bare "Intermediate
          // 2" with no indication which parent stat it belongs to.
          const speedTrapTabs = [
            {key: 'intermediate1', label: 'Intermediate 1'},
            {key: 'intermediate2', label: 'Intermediate 2'},
            {key: 'finish', label: 'Finish Line'},
          ]
            .filter(t => race.bestSpeeds?.[t.key]?.length)
            .map(t => ({
              key: `speedTrap_${t.key}`,
              label: t.label,
              group: 'SPEED TRAP',
              icon: 'speed',
              hasData: true,
              render: () => (
                <SpeedTrapCard
                  label={t.label}
                  entries={race.bestSpeeds[t.key]}
                  roundNumber={round.round}
                  session={race.label}
                  isFavourite={isFavourite}
                  useKm={useKm}
                />
              ),
            }));

          return (
            <View style={{flex: 1}}>
              {race?.date && race.date !== round.date && (
                <Text style={styles.raceDateLabel}>{race.date}</Text>
              )}
              <ScrollView contentContainerStyle={{padding: 16, paddingBottom: 20 + CHAT_FAB_CLEARANCE}}>
                {(() => {
                  const urls = round.youtubeUrls?.length ? round.youtubeUrls : (year === CURRENT_SEASON ? (BUNDLED_YOUTUBE_URLS[round.round] || []) : []);
                  const raceUrlMap = {'Free Practice': urls[0], 'Qualifying': urls[1], 'Qualifying Race': urls[2], 'Race 1': urls[3], 'Race 2': urls[4], 'Race 3': urls[5]};
                  const url = IS_UK ? raceUrlMap[race?.label] : null;
                  if (!url) return null;
                  return (
                    <TouchableOpacity
                      style={styles.youtubeBtn}
                      activeOpacity={0.8}
                      onPress={() => { Analytics.raceVideoOpened(round.round, race?.label || 'Full Race'); Linking.openURL(url); }}
                      accessibilityLabel="Watch full race on YouTube"
                      accessibilityRole="button">
                      <Icon name="play-circle-filled" size={16} color="#FF0000" style={{marginRight: 8}} />
                      <Text style={styles.youtubeBtnText}>Watch Full Race</Text>
                      <Icon name="open-in-new" size={14} color={Colors.textSecondary} />
                    </TouchableOpacity>
                  );
                })()}
                <SessionAnalysisTabs
                  roundNumber={round.round}
                  session={race.label}
                  activeKey={activeDataKey}
                  onActiveKeyChange={setActiveDataKey}
                  tabs={[
                    {
                      // First, so it's the default-active tab whenever more
                      // than one tab has data - this is now the screen's
                      // only rendering of the results list (the plain
                      // FlatList this replaced is gone), not a duplicate of
                      // something already shown above it.
                      key: 'leaderboard',
                      icon: 'format-list-numbered',
                      label: 'Leaderboard',
                      hasData: !!race.results?.length,
                      render: () => (
                        <LeaderboardTab
                          results={race.results}
                          renderResult={makeRenderResult(gridMap, ttbMap, race)}
                          roundNumber={round.round}
                          session={race.label}
                        />
                      ),
                    },
                    {
                      key: 'lapChart',
                      icon: 'show-chart',
                      label: 'Lap Chart',
                      hasData: !!race.lapChart?.length,
                      render: () => (
                        <LapChartCard
                          lapChart={race.lapChart}
                          results={race.results}
                          roundNumber={round.round}
                          session={race.label}
                          isFavourite={isFavourite}
                        />
                      ),
                    },
                    {
                      // Book Sector Analysis: every lap + sector for every
                      // driver, from this session's analysis file (loaded
                      // on demand - see SessionAnalysisCards). `analysis`
                      // lists which reports that file holds.
                      key: 'lapTimes',
                      icon: 'timer',
                      label: 'Lap Times',
                      hasData: hasAnalysis('laps'),
                      render: () => (
                        <LapTimesCard
                          year={year}
                          roundNumber={round.round}
                          session={race.label}
                          isFavourite={isFavourite}
                        />
                      ),
                    },
                    ...speedTrapTabs,
                    {
                      key: 'topSpeeds',
                      icon: 'av-timer',
                      label: 'Top 5 Average',
                      group: 'SPEED TRAP',
                      hasData: hasAnalysis('topSpeeds'),
                      render: () => (
                        <TopSpeedsCard
                          year={year}
                          roundNumber={round.round}
                          session={race.label}
                          isFavourite={isFavourite}
                          useKm={useKm}
                        />
                      ),
                    },
                    {
                      key: 'perfectLap',
                      icon: 'auto-awesome',
                      label: 'Perfect Lap',
                      hasData: !!race.bestSectors?.length,
                      render: () => (
                        <PerfectLapCard
                          bestSectors={race.bestSectors}
                          roundNumber={round.round}
                          session={race.label}
                          isFavourite={isFavourite}
                        />
                      ),
                    },
                    {
                      key: 'tyres',
                      icon: 'trip-origin',
                      label: 'Tyres',
                      hasData: hasAnalysis('tyres'),
                      render: () => (
                        <TyresCard
                          year={year}
                          roundNumber={round.round}
                          session={race.label}
                          isFavourite={isFavourite}
                          results={race.results}
                        />
                      ),
                    },
                    {
                      key: 'sessionStats',
                      icon: 'insights',
                      label: 'Session Stats',
                      hasData: hasAnalysis('sessionStats'),
                      render: () => (
                        <SessionStatsCard
                          year={year}
                          roundNumber={round.round}
                          session={race.label}
                          isFavourite={isFavourite}
                          useKm={useKm}
                          weather={race.weather}
                          flagStats={race.flagStats}
                        />
                      ),
                    },
                    {
                      key: 'conditions',
                      icon: 'wb-cloudy',
                      label: 'Conditions',
                      // Folded into Session Stats (weather + flag tiles at
                      // its top) whenever that tab exists - on its own it
                      // was a near-empty page. Kept for sessions with no
                      // analysis file (older rounds).
                      hasData: (!!race.weather || !!race.flagStats) && !hasAnalysis('sessionStats'),
                      render: () => (
                        <ConditionsCard
                          weather={race.weather}
                          flagStats={race.flagStats}
                          roundNumber={round.round}
                          session={race.label}
                        />
                      ),
                    },
                  ]}
                />
                <JudicialDecisionsCard
                  penalties={penalties.filter(p => p.session === race.label)}
                  roundNumber={round.round}
                  session={race.label}
                />
              </ScrollView>
            </View>
          );
        })}
      />
    </View>
  );
}

// The session's full classification, shown as the first (default-active)
// tab of SessionAnalysisTabs. This used to be a separate, always-visible
// FlatList above the tab switcher, with the switcher living in its
// ListFooterComponent - the user first asked for the leaderboard to also
// be reachable as one more tab (which briefly meant two copies on screen at
// once, the plain list above plus this one below), then asked for the
// plain list to go entirely: all session data, leaderboard included, now
// lives in one tabbed area, with Leaderboard first/default so opening a
// session tab still shows the results immediately, unchanged from before
// this ever became tabbed. Reuses `renderResult` (the exact same
// `makeRenderResult(gridMap, ttbMap, race)` closure the screen used to pass
// straight to a FlatList's own `renderItem`) row-for-row rather than
// re-implementing row rendering, so favourite highlighting/grid-delta
// arrows/TTB badges/fastest-lap-lead-lap-pole-IND badges all keep working
// unchanged. Rendered as a plain `.map()`, not a nested FlatList - the
// outer container is now a ScrollView, not a FlatList, so there's no
// virtualization to preserve. BTCC grids (~20-25 drivers) are small enough
// that unvirtualized rendering here costs nothing in practice (the other
// three tabs already render their own rows the same way).
//
// Deliberately NOT wrapped in the `bestSpeedsCard` container the other 3
// tabs use: that container and `resultRow` both use `Colors.card` as their
// background, so nesting rows inside it made every row's own background
// blend into its parent - the gap between rows (`resultRow`'s own
// `marginBottom`) just showed more of the same colour instead of a visible
// break, confirmed live (real device screenshot showed rows running
// together with no separation). Each row already carries its own
// background/border-radius/margin from `resultRow`, so it only needs to
// sit on the screen's own (different, darker) background to look right.
//
// No "Leaderboard" title of its own either, nor do the other 3 tabs carry
// their own title anymore - Leaderboard's `hasData` is unconditionally
// true whenever this whole render branch is reached (guarded by the
// `race.results.length` check above it), so any OTHER tab having data
// always means at least 2 tabs are available, which always shows the pill
// row with that same label already - a second, identical title directly
// underneath it (confirmed live, a real device screenshot) read as a
// literal duplicate, not reinforcement.
function LeaderboardTab({results, renderResult, roundNumber, session}) {
  useEffect(() => {
    if (results?.length) Analytics.leaderboardShown(roundNumber, session, results.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundNumber, session, results?.length]);

  if (!results?.length) return null;
  return (
    <View>
      {results.map((item, idx) => (
        <React.Fragment key={idx}>{renderResult({item})}</React.Fragment>
      ))}
    </View>
  );
}

// One speed trap's leaderboard (Intermediate 1/2 or Finish Line), each now
// its own page in the paginator rather than a sub-section sharing one
// combined "Speed Trap" page - per the user's explicit ask, once they saw
// multiple traps stacked together: "seperate speedtrap onto seperate
// pages." Shows every entry directly, no top-5 truncation - "no need to
// collapse" now that each trap has a whole dedicated page to itself
// instead of competing for space with the others. Renders nothing when
// this specific trap has no data, so RoundResultsScreen only builds a tab
// for it at all once there's something to show (see the trap tabs there).
function SpeedTrapCard({label, entries, roundNumber, session, isFavourite, useKm}) {
  useEffect(() => {
    if (entries?.length) Analytics.speedTrapShown(roundNumber, session, label, entries.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundNumber, session, label, entries?.length]);

  if (!entries?.length) return null;

  const fmt = (mph) => (useKm ? mph * 1.60934 : mph).toFixed(1);
  const unit = useKm ? 'km/h' : 'mph';
  const speeds = entries.map(e => e.mph);
  const best = Math.max(...speeds);
  const worst = Math.min(...speeds);

  return (
    <View>
      <View style={tableStyles.card}>
        {entries.map(row => {
          const fav = isFavourite(row.driver);
          return (
            <View key={row.pos} style={[tableStyles.row, fav && favRowStyle]}>
              <TeamStripe team={row.team} />
              <RankBadge pos={row.pos} />
              <View style={tableStyles.main}>
                <DriverName name={row.driver} fav={fav} />
                <ValueBar fraction={closeness(row.mph, best, worst)} fav={fav} />
              </View>
              <View style={styles.trapValueCol}>
                <Text style={tableStyles.value}>{fmt(row.mph)}</Text>
                <Text style={tableStyles.sub}>{row.mph === best ? unit : `-${fmt(best - row.mph)}`}</Text>
              </View>
            </View>
          );
        })}
      </View>
    </View>
  );
}

// "56.887" for a sub-minute lap, "1:01.112" for anything over a minute -
// mirrors TSL's own book-PDF formatting (see scrape_tsl.py's
// _collect_lap_time), so a value copied off this card matches the source.
function formatLapTime(secs) {
  if (secs < 60) return secs.toFixed(3);
  const m = Math.floor(secs / 60);
  const s = (secs - m * 60).toFixed(3).padStart(6, '0');
  return `${m}:${s}`;
}

// Perfect Lap (theoretical best lap) comparison table for this session
// (tools/scraper/scrape_tsl.py's parse_best_sectors(), sourced from TSL's
// book PDF): each driver's IDEAL lap (sum of their own best sectors) vs
// their actual BEST lap, and the gap between them - "what they left on the
// table". Already ranked by IDEAL ascending (TSL's own table order).
function PerfectLapCard({bestSectors, roundNumber, session, isFavourite}) {
  useEffect(() => {
    if (bestSectors?.length) Analytics.perfectLapShown(roundNumber, session, bestSectors.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundNumber, session, bestSectors?.length]);

  if (!bestSectors?.length) return null;

  const ideals = bestSectors.map(r => r.ideal);
  const best = Math.min(...ideals);
  const worst = Math.max(...ideals);

  return (
    <View>
      <View style={tableStyles.card}>
        <View style={tableStyles.headerRow}>
          <ColumnHeader style={styles.perfectLapDriverHeader}>DRIVER</ColumnHeader>
          <ColumnHeader style={styles.perfectLapColHeader}>IDEAL</ColumnHeader>
          <ColumnHeader style={styles.perfectLapDiffHeader}>LEFT</ColumnHeader>
        </View>
        {bestSectors.map((row, i) => {
          const fav = isFavourite(row.driver);
          return (
            <View key={row.no} style={[tableStyles.row, fav && favRowStyle]}>
              <TeamStripe team={row.team} />
              <RankBadge pos={i + 1} />
              <View style={tableStyles.main}>
                <DriverName name={row.driver} fav={fav} />
                <ValueBar fraction={closeness(row.ideal, best, worst)} fav={fav} />
              </View>
              <View style={styles.perfectLapValueCol}>
                <Text style={tableStyles.value}>{formatLapTime(row.ideal)}</Text>
                <Text style={tableStyles.sub}>best {formatLapTime(row.best)}</Text>
              </View>
              <View style={[styles.diffPill, row.diff <= 0.05 && styles.diffPillTight]}>
                <Text style={[styles.diffPillText, row.diff <= 0.05 && styles.diffPillTextTight]}>+{row.diff.toFixed(3)}</Text>
              </View>
            </View>
          );
        })}
        <Text style={tableStyles.footnote}>IDEAL adds up each driver's own best sectors. LEFT is how far their best lap fell short of it.</Text>
      </View>
    </View>
  );
}

// Green isn't itself an incident - every session that ran has at least one
// green-flag period, so it's the baseline, not something worth flagging.
// Only Red/Safety Car/FCY represent an actual on-track incident.
const FLAG_LABELS = [
  {key: 'red', label: 'Red'},
  {key: 'safetyCar', label: 'Safety Car'},
  {key: 'fcy', label: 'Full Course Yellow'},
];

// Weather/track condition + flag-incident counts for this session
// (tools/scraper/scrape_tsl.py's parse_weather()/parse_flag_stats()).
// Renders nothing until at least one is available. A small fixed-size
// summary, not a ranked list, so no expand/collapse interaction to track.
function ConditionsCard({weather, flagStats, roundNumber, session}) {
  useEffect(() => {
    if (weather || flagStats) Analytics.conditionsShown(roundNumber, session);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundNumber, session, !!weather, !!flagStats]);

  if (!weather && !flagStats) return null;

  const incidentFlags = flagStats ? FLAG_LABELS.filter(f => flagStats[f.key] > 0) : [];

  return (
    <View style={styles.bestSpeedsCard}>
      {weather && (
        <Text style={styles.conditionsWeather}>{weather.condition} / {weather.track}</Text>
      )}
      {flagStats && (
        incidentFlags.length ? (
          <View style={styles.conditionsFlagRow}>
            {incidentFlags.map(f => (
              <View key={f.key} style={styles.conditionsFlagChip}>
                <Text style={styles.conditionsFlagChipText}>{f.label}: {flagStats[f.key]}</Text>
              </View>
            ))}
          </View>
        ) : (
          <Text style={styles.conditionsClean}>No flag incidents</Text>
        )
      )}
    </View>
  );
}

// One row per BARC judicial decision naming a BTCC driver in this session
// (tools/scraper/scrape_penalties.py). oneLiner is pre-built by the scraper -
// it's already "Driver (No. N): sanction - what happened" - this just adds
// the link out to BARC's own PDF. Renders nothing when there's nothing to
// show, so it costs no space on the (typical) incident-free session tab.
function JudicialDecisionsCard({penalties, roundNumber, session}) {
  useEffect(() => {
    if (penalties.length) Analytics.penaltiesShown(roundNumber, session, penalties.length);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [roundNumber, session, penalties.length]);

  if (!penalties.length) return null;

  const openDecision = (p) => {
    if (!p.pdfUrl) return;
    Linking.openURL(p.pdfUrl)
      .then(() => Analytics.penaltyDocumentOpened(roundNumber, session))
      .catch((e) => Analytics.penaltyDocumentOpenFailed(roundNumber, session, e?.message));
  };

  return (
    <View style={styles.penaltyCard}>
      <View style={styles.penaltyCardHeader}>
        <Icon name="gavel" size={14} color={Colors.yellow} />
        <Text style={styles.penaltyCardTitle}>
          Judicial Decision{penalties.length > 1 ? 's' : ''} ({penalties.length})
        </Text>
      </View>
      {penalties.map((p, i) => {
        // facts/offence/decision are the PDF's own labelled fields, verbatim -
        // shown as-is rather than collapsed into oneLiner's condensed summary
        // (which stays as the fallback for a document the scraper couldn't
        // split into that level of detail - see confidence: "minimal").
        const hasDetail = p.facts || p.offence || p.decision;
        return (
          <View key={i} style={styles.penaltyRow}>
            <View style={{flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: 6}}>
              <Text style={styles.penaltyDriverLine}>
                {p.driver}{p.carNo ? ` (No. ${p.carNo})` : ''}
              </Text>
              {p.ruleRef && <Text style={styles.penaltyRuleRef}>{p.ruleRef}</Text>}
            </View>
            {hasDetail ? (
              <>
                {p.facts && <PenaltyField label="Facts" value={p.facts} />}
                {p.offence && <PenaltyField label="Offence" value={p.offence} />}
                {p.decision && <PenaltyField label="Decision" value={p.decision} />}
              </>
            ) : (
              <Text style={styles.penaltyOneLiner}>{p.oneLiner}</Text>
            )}
            {p.pdfUrl && (
              <TouchableOpacity
                onPress={() => openDecision(p)}
                accessibilityRole="button"
                accessibilityLabel={`View judicial decision document for ${p.driver}`}>
                <Text style={styles.penaltyLink}>View decision →</Text>
              </TouchableOpacity>
            )}
          </View>
        );
      })}
    </View>
  );
}

function PenaltyField({label, value}) {
  return (
    <View style={styles.penaltyField}>
      <Text style={styles.penaltyFieldLabel}>{label.toUpperCase()}</Text>
      <Text style={styles.penaltyFieldValue}>{value}</Text>
    </View>
  );
}

const GRID_CARD_HEIGHT = 52;
const GRID_GAP = 6;

// Infers the drawn number from how the R3 grid's front matches the R2 order,
// trying only that season's draw range (a 2027 draw of 13-16 would never be
// found by the 2026 range of 6-12). No year falls back to the 2026 range.
export function detectReversalCount(races, gridDrivers, year) {
  const r2 = races?.find(r => r.label === 'Race 2');
  if (!r2?.results?.length) return null;
  const {reversalMin, reversalMax} = seasonFormat(year);
  const r2Order = [...r2.results].filter(d => d.position > 0).sort((a, b) => a.position - b.position).map(d => d.driver);
  for (let n = reversalMax; n >= reversalMin; n--) {
    const reversed = r2Order.slice(0, n).reverse();
    if (reversed.length === n && reversed.every((driver, i) => gridDrivers[i] === driver)) return n;
  }
  return null;
}

function StartingGridTab({race, races, isFavourite, predicted, sourceLabel, venue, roundNumber, allRounds, pointsAdjustments, showTtb, year}) {
  const sorted = [...race.grid].sort((a, b) => a.pos - b.pos);
  const isR3 = race.label === 'Race 3';
  // Use explicit draw number if set (covers TSL grid PDF amendments caught after the window);
  // fall back to inferring from grid vs R2 order.
  const reversalCount = isR3
    ? (race.reverseGridDraw ?? detectReversalCount(races, sorted.map(g => g.driver), year))
    : null;
  const teamMap = {};
  races.forEach(r => (r.results || []).forEach(d => { if (d.driver && d.team) teamMap[d.driver] = d.team; }));
  // TOCA Turbo Boost allocation (reg 1.11.1) - null when the position source
  // isn't available at all (e.g. an archive season, or Race 2 before Race 1
  // has results). At the season opener every driver gets the max TTB tier
  // (see ttb.js header comment) rather than no badge. Race 1/2/3 get a laps
  // scale; Qualifying/Qualifying Race get a secs/lap scale - see getTtbBadge.
  const ttbMap = showTtb ? ttbPositionMapForRace(race, races, allRounds, roundNumber, pointsAdjustments) : null;
  const ttbSeasonOpener = showTtb && ttbMap && isTtbSeasonOpener(race, allRounds, roundNumber);
  const isQualifyingType = race.label === 'Qualifying' || race.label === 'Qualifying Race';
  const leftItems = sorted.filter(g => g.pos % 2 === 1);
  const rightItems = sorted.filter(g => g.pos % 2 === 0);
  const rightOffset = (GRID_CARD_HEIGHT + GRID_GAP) / 2;
  return (
    <View style={{flex: 1}}>
      <View style={styles.reverseHeader}>
        <Text style={styles.reverseTitle}>{predicted ? 'Predicted Starting Grid' : 'Official Starting Grid'}</Text>
        {predicted && <Text style={styles.reverseSubtitle}>Based on {sourceLabel} finishing order</Text>}
        {ttbMap && (
          <Text style={styles.reverseSubtitle}>
            {ttbSeasonOpener
              ? '⚡ Season opener - every driver gets max TOCA Turbo Boost'
              : isQualifyingType
                ? '⚡ Seconds of TOCA Turbo Boost available per lap'
                : '⚡ Laps of TOCA Turbo Boost available this race'}
          </Text>
        )}
      </View>
      <ScrollView contentContainerStyle={{paddingTop: 12, paddingHorizontal: 16, paddingBottom: 20 + CHAT_FAB_CLEARANCE}}>
        <View style={{flexDirection: 'row', gap: GRID_GAP}}>
          <View style={{flex: 1, gap: GRID_GAP}}>
            {leftItems.map(item => (
              <GridSlot key={item.pos} item={item} isFavourite={isFavourite} reversed={reversalCount != null && item.pos <= reversalCount} team={teamMap[item.driver] || ''} ttbBadge={getTtbBadge(race, ttbMap, item.driver, venue)} />
            ))}
          </View>
          <View style={{flex: 1, gap: GRID_GAP, marginTop: rightOffset}}>
            {rightItems.map(item => (
              <GridSlot key={item.pos} item={item} isFavourite={isFavourite} reversed={reversalCount != null && item.pos <= reversalCount} team={teamMap[item.driver] || ''} ttbBadge={getTtbBadge(race, ttbMap, item.driver, venue)} />
            ))}
          </View>
        </View>
        {reversalCount && (
          <View style={[styles.reversalBadge, {alignSelf: 'center', marginTop: 20}]}>
            <Icon name="shuffle" size={11} color={Colors.yellow} />
            <Text style={styles.reversalBadgeText}>Top {reversalCount} reversed (draw: {reversalCount})</Text>
          </View>
        )}
      </ScrollView>
    </View>
  );
}

function EmptyState({icon, title, subtitle}) {
  return (
    <View style={styles.emptyState}>
      <Icon name={icon} size={48} color="#fff" style={styles.emptyStateIcon} />
      <Text style={styles.emptyStateTitle}>{title}</Text>
      <Text style={styles.emptyStateSubtitle}>{subtitle}</Text>
    </View>
  );
}

function QualGroupsTab({races, isFavourite}) {
  const fp = races.find(r => r.label === 'Free Practice');
  if (!fp?.results?.length) {
    return <EmptyState icon="schedule" title="Nothing to see here. Literally." subtitle="Hang tight, results will appear when they're ready" />;
  }
  const classified = [...fp.results]
    .filter(r => r.position > 0)
    .sort((a, b) => a.position - b.position);
  const q1 = classified.filter(r => r.position % 2 === 1);
  const q2 = classified.filter(r => r.position % 2 === 0);
  return (
    <View style={{flex: 1}}>
      <View style={styles.reverseHeader}>
        <Text style={styles.reverseTitle}>Qualifying Groups</Text>
        <Text style={styles.reverseSubtitle}>Odd FP finishers → Q1 · Even FP finishers → Q2</Text>
      </View>
      <ScrollView contentContainerStyle={{paddingHorizontal: 16, paddingBottom: 20 + CHAT_FAB_CLEARANCE}}>
        <View style={{flexDirection: 'row', gap: GRID_GAP}}>
          <View style={{flex: 1, gap: GRID_GAP}}>
            <Text style={styles.qualGroupLabel}>Q1</Text>
            {q1.map(item => (
              <GridSlot key={item.position} item={{pos: item.position, driver: item.driver}} isFavourite={isFavourite} reversed={false} team={item.team || ''} />
            ))}
          </View>
          <View style={{flex: 1, gap: GRID_GAP}}>
            <Text style={styles.qualGroupLabel}>Q2</Text>
            {q2.map(item => (
              <GridSlot key={item.position} item={{pos: item.position, driver: item.driver}} isFavourite={isFavourite} reversed={false} team={item.team || ''} />
            ))}
          </View>
        </View>
      </ScrollView>
    </View>
  );
}

function GridSlot({item, isFavourite, reversed, team, ttbBadge}) {
  if (!item) return null;
  const fav = isFavourite(item.driver);
  return (
    <View style={[styles.gridSlot, fav && styles.resultRowFav]}>
      <Text style={styles.gridPos}>{item.pos}</Text>
      <View style={{flex: 1, minWidth: 0}}>
        <View style={{flexDirection: 'row', alignItems: 'center', gap: 3}}>
          {fav && <Icon name="star" size={10} color={Colors.yellow} />}
          <Text style={[styles.gridDriver, fav && {color: Colors.yellow}]} numberOfLines={1}>
            {formatDriverName(item.driver)}
          </Text>
        </View>
        {team ? <Text style={styles.gridCar} numberOfLines={1}>{team}</Text> : null}
      </View>
      {ttbBadge && (
        <View style={styles.ttbBadge} accessibilityLabel={ttbBadge.a11y}>
          <Icon name="flash-on" size={10} color={Colors.yellow} />
          <Text style={styles.ttbBadgeText}>{ttbBadge.label}</Text>
        </View>
      )}
      {reversed && <Icon name="shuffle" size={10} color={Colors.textSecondary} />}
    </View>
  );
}

function ReverseGridTab({races, isFavourite, year}) {
  const {reversalMin: REVERSAL_MIN, reversalMax: REVERSAL_MAX, reversalInitial} = seasonFormat(year);
  const [reversalCount, setReversalCount] = useState(reversalInitial);
  const grid = buildReverseGrid(races, reversalCount);

  if (!grid) {
    return <EmptyState icon="schedule" title="Nothing to see here. Literally." subtitle="Hang tight, results will appear when they're ready" />;
  }

  return (
    <View style={{flex: 1}}>
      <View style={styles.reverseHeader}>
        <Text style={styles.reverseTitle}>Predicted R3 Grid</Text>
        <Text style={styles.reverseSubtitle}>Draw picks {REVERSAL_MIN}–{REVERSAL_MAX} at random after R2  -  explore each scenario</Text>
        <View style={styles.reversalToggle}>
          <Text style={styles.reversalLabel}>Reverse top</Text>
          <TouchableOpacity
            style={[styles.stepperBtn, reversalCount <= REVERSAL_MIN && styles.stepperBtnDisabled]}
            onPress={() => setReversalCount(c => Math.max(REVERSAL_MIN, c - 1))}
            disabled={reversalCount <= REVERSAL_MIN}
            accessibilityRole="button"
            accessibilityLabel="Decrease reversal count">
            <Icon name="remove" size={16} color={reversalCount <= REVERSAL_MIN ? Colors.textSecondary : '#fff'} />
          </TouchableOpacity>
          <Text style={styles.stepperValue}>{reversalCount}</Text>
          <TouchableOpacity
            style={[styles.stepperBtn, reversalCount >= REVERSAL_MAX && styles.stepperBtnDisabled]}
            onPress={() => setReversalCount(c => Math.min(REVERSAL_MAX, c + 1))}
            disabled={reversalCount >= REVERSAL_MAX}
            accessibilityRole="button"
            accessibilityLabel="Increase reversal count">
            <Icon name="add" size={16} color={reversalCount >= REVERSAL_MAX ? Colors.textSecondary : '#fff'} />
          </TouchableOpacity>
        </View>
      </View>
      <FlatList
        data={grid}
        keyExtractor={(_, i) => String(i)}
        renderItem={({item, index}) => {
          const fav = isFavourite(item.driver);
          const isReversed = index < reversalCount && item.r2Pos > 0;
          return (
            <View style={[styles.resultRow, fav && styles.resultRowFav, isReversed && styles.reverseRow, fav && isReversed && styles.reverseRowFav]}>
              <Text style={[styles.pos, {color: '#fff'}]}>{item.gridPos}</Text>
              <View style={{flex: 1}}>
                <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
                  {fav && <Icon name="star" size={11} color={Colors.yellow} />}
                  <Text style={[styles.driverName, fav && {color: Colors.yellow}]}>
                    {formatDriverName(item.driver)}
                  </Text>
                  {isReversed && <Badge text="REV" color={Colors.yellow} />}
                </View>
                <Text style={styles.teamName}>{item.team}</Text>
              </View>
              {item.r2Pos > 0 && (
                <Text style={styles.r2PosText}>P{item.r2Pos} in R2</Text>
              )}
            </View>
          );
        }}
        contentContainerStyle={{padding: 16, paddingBottom: 20 + CHAT_FAB_CLEARANCE}}
      />
    </View>
  );
}

function Badge({text, color}) {
  return (
    <View style={[styles.badge, {backgroundColor: `${color}22`}]}>
      <Text style={[styles.badgeText, {color}]}>{text}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.background},
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: 54,
    paddingHorizontal: 16,
    paddingBottom: 12,
    backgroundColor: Colors.background,
  },
  headerTitle: {color: '#fff', fontSize: 18, fontWeight: '900'},
  headerSub: {color: Colors.textSecondary, fontSize: 12, marginTop: 2},
  raceTabRow: {
    flexDirection: 'row',
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline,
  },
  raceTab: {flex: 1, paddingVertical: 10, alignItems: 'center'},
  raceTabText: {color: Colors.textSecondary, fontSize: 12, fontWeight: '700'},
  raceTabTextActive: {color: Colors.yellow},
  raceDateLabel: {
    color: Colors.textSecondary,
    fontSize: 11,
    fontWeight: '700',
    letterSpacing: 1,
    paddingHorizontal: 16,
    paddingTop: 12,
    paddingBottom: 4,
  },
  resultRow: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: Colors.card,
    borderRadius: 10,
    padding: 12,
    marginBottom: 6,
  },
  resultRowDNF: {opacity: 0.5},
  resultRowFav: {borderWidth: 1, borderColor: 'rgba(254,189,2,0.5)'},
  pos: {fontSize: 18, fontWeight: '900', width: 36, textAlign: 'center', marginRight: 8},
  driverName: {color: '#fff', fontSize: 14, fontWeight: '700'},
  teamName: {color: Colors.textSecondary, fontSize: 11, flexShrink: 1},
  deltaRow: {flexDirection: 'row', alignItems: 'center', gap: 1},
  deltaText: {fontSize: 10, fontWeight: '800'},
  deltaFlat: {color: Colors.textSecondary, fontSize: 10, fontWeight: '700'},
  rightCol: {alignItems: 'flex-end', marginLeft: 8},
  timeText: {color: '#fff', fontSize: 13, fontWeight: '700'},
  detailText: {color: Colors.textSecondary, fontSize: 10, marginTop: 1},
  badges: {flexDirection: 'row', gap: 4, marginTop: 3},
  badge: {borderRadius: 4, paddingHorizontal: 5, paddingVertical: 1},
  badgeText: {fontSize: 10, fontWeight: '800'},
  pointsText: {color: Colors.textSecondary, fontSize: 11, fontWeight: '600', marginTop: 2},
  emptyText: {color: Colors.textSecondary, fontSize: 14, textAlign: 'center', marginTop: 40},
  emptyState: {flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32, gap: 10},
  emptyStateIcon: {opacity: 0.25, marginBottom: 4},
  emptyStateTitle: {color: '#fff', fontSize: 16, fontWeight: '800', textAlign: 'center'},
  emptyStateSubtitle: {color: Colors.textSecondary, fontSize: 13, textAlign: 'center', lineHeight: 18},
  reverseHeader: {padding: 16, paddingBottom: 12},
  reverseTitle: {color: '#fff', fontSize: 15, fontWeight: '800'},
  reverseSubtitle: {color: Colors.textSecondary, fontSize: 11, marginTop: 2, marginBottom: 10},
  reversalToggle: {flexDirection: 'row', alignItems: 'center', gap: 8},
  reversalLabel: {color: Colors.textSecondary, fontSize: 12, fontWeight: '600'},
  stepperBtn: {
    width: 28, height: 28, borderRadius: 14,
    backgroundColor: Colors.surface, borderWidth: 1, borderColor: Colors.outline,
    alignItems: 'center', justifyContent: 'center',
  },
  stepperBtnDisabled: {opacity: 0.4},
  stepperValue: {color: '#fff', fontSize: 16, fontWeight: '800', minWidth: 24, textAlign: 'center'},
  reverseRow: {borderLeftWidth: 3, borderLeftColor: `${Colors.yellow}60`},
  reverseRowFav: {borderLeftWidth: 3, borderLeftColor: Colors.yellow},
  r2PosText: {color: Colors.textSecondary, fontSize: 11, fontWeight: '600'},
  gridSlot: {
    height: GRID_CARD_HEIGHT, flexDirection: 'row', alignItems: 'center', gap: 8,
    backgroundColor: Colors.card, borderRadius: 8, paddingHorizontal: 10,
  },
  gridSlotReversed: {borderWidth: 1, borderColor: `${Colors.yellow}50`},
  reversalBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 6,
    alignSelf: 'flex-start', backgroundColor: `${Colors.yellow}18`,
    borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3,
  },
  reversalBadgeText: {color: Colors.yellow, fontSize: 11, fontWeight: '600'},
  ttbBadge: {
    flexDirection: 'row', alignItems: 'center', gap: 2,
    backgroundColor: `${Colors.yellow}18`, borderRadius: 6,
    paddingHorizontal: 5, paddingVertical: 2,
  },
  ttbBadgeText: {color: Colors.yellow, fontSize: 10, fontWeight: '700'},
  qualGroupLabel: {color: Colors.yellow, fontSize: 12, fontWeight: '800', letterSpacing: 1.5, textAlign: 'center', marginBottom: 2},
  gridPos: {color: '#fff', fontSize: 16, fontWeight: '900', width: 24, textAlign: 'center'},
  gridDriver: {color: '#fff', fontSize: 12, fontWeight: '700'},
  gridCar: {color: Colors.textSecondary, fontSize: 11},
  youtubeBtn: {
    flexDirection: 'row',
    alignItems: 'center',
    backgroundColor: 'rgba(255,0,0,0.07)',
    borderWidth: 1,
    borderColor: 'rgba(255,0,0,0.25)',
    borderRadius: 10,
    paddingHorizontal: 14,
    paddingVertical: 12,
    marginBottom: 12,
  },
  youtubeBtnText: {flex: 1, color: '#fff', fontSize: 13, fontWeight: '700'},
  bestSpeedsCard: {backgroundColor: Colors.card, borderRadius: 10, padding: 12, marginTop: 4, marginBottom: 6},
  perfectLapDriverHeader: {flex: 1, marginLeft: 36},
  perfectLapColHeader: {width: 76, textAlign: 'right'},
  perfectLapDiffHeader: {width: 58, textAlign: 'center'},
  perfectLapValueCol: {width: 76},
  trapValueCol: {width: 64},
  diffPill: {width: 58, borderRadius: 6, paddingVertical: 3, backgroundColor: 'rgba(255,255,255,0.06)', alignItems: 'center'},
  diffPillTight: {backgroundColor: 'rgba(76,208,125,0.16)'},
  diffPillText: {color: Colors.textSecondary, fontSize: 11, fontWeight: '800', fontVariant: ['tabular-nums']},
  diffPillTextTight: {color: '#4CD07D'},
  conditionsWeather: {color: '#fff', fontSize: 13, fontWeight: '600'},
  conditionsFlagRow: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 8},
  conditionsFlagChip: {
    backgroundColor: `${Colors.yellow}1A`,
    borderWidth: 1,
    borderColor: `${Colors.yellow}33`,
    borderRadius: 12,
    paddingHorizontal: 10,
    paddingVertical: 4,
  },
  conditionsFlagChipText: {color: Colors.yellow, fontSize: 11, fontWeight: '700'},
  conditionsClean: {color: Colors.textSecondary, fontSize: 12, fontWeight: '600', marginTop: 8},
  penaltyCard: {
    backgroundColor: `${Colors.yellow}0D`,
    borderWidth: 1,
    borderColor: `${Colors.yellow}33`,
    borderRadius: 10,
    padding: 12,
    marginTop: 4,
  },
  penaltyCardHeader: {flexDirection: 'row', alignItems: 'center', gap: 6, marginBottom: 8},
  penaltyCardTitle: {color: Colors.yellow, fontSize: 12, fontWeight: '800', letterSpacing: 0.5},
  penaltyRow: {
    borderTopWidth: 1,
    borderTopColor: `${Colors.yellow}1F`,
    paddingTop: 8,
    marginTop: 8,
  },
  penaltyDriverLine: {color: '#fff', fontSize: 13, fontWeight: '800'},
  penaltyRuleRef: {color: Colors.textSecondary, fontSize: 10, fontWeight: '800', letterSpacing: 0.5},
  penaltyOneLiner: {color: '#fff', fontSize: 12.5, lineHeight: 18},
  penaltyField: {marginTop: 6},
  penaltyFieldLabel: {color: Colors.textSecondary, fontSize: 10, fontWeight: '800', letterSpacing: 1},
  penaltyFieldValue: {color: '#fff', fontSize: 12.5, lineHeight: 18, marginTop: 2},
  penaltyLink: {color: Colors.yellow, fontSize: 12, fontWeight: '700', marginTop: 10},
});
