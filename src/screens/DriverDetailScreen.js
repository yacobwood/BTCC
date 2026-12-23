import React, {useCallback, useEffect, useMemo, useRef, useState} from 'react';
import {
  View,
  Text,
  ScrollView,
  Image,
  TouchableOpacity,
  StyleSheet,
} from 'react-native';

const BUNDLED_CALENDAR = require('../../data/calendar.json');
const CURRENT_SEASON = BUNDLED_CALENDAR.season;
import Icon from 'react-native-vector-icons/MaterialIcons';
import {Colors} from '../theme/colors';
import {getDriverImageLarge} from '../assets/driverImages';
import CachedImage from '../components/CachedImage';
import CareerTimeline from '../components/CareerTimeline';
import {useFavouriteDriver} from '../store/favouriteDriver';
import {Analytics} from '../utils/analytics';
import {formatDriverName} from '../utils/driverName';
import {findProfileBySlug, driverSlug, resolveDriverProfile, useDriverSources} from '../utils/driverProfiles';
import {isDriverStats} from '../utils/driverStats';
import {fetchResults, fetchStandings, fetchDrivers, fetchDriverCareers, fetchDriverStats} from '../api/client';
import {carThumbCropUrl, formatDate} from '../api/parsers';
import {CHAT_FAB_CLEARANCE} from '../utils/chatFabLayout';
import {shareContent} from '../utils/appShare';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {useFocusEffect} from '@react-navigation/native';

// This banner uses api/parsers.js's carThumbCropUrl (the cropped variant),
// deliberately NOT the same plain-thumb one TeamDetailScreen.js's carImage
// uses - that screen keeps its full ~40%/16% top/bottom padding on purpose,
// since its sponsor logo overlays the top of the car cards and relies on
// that padding being blank so it doesn't clash with the car artwork. This
// banner has no overlay to protect, so it uses the cropped variant instead -
// carStrip's aspectRatio below is tuned to that crop, not the padded
// original. Android decodes an image to a bitmap sized off pixel
// dimensions, not file size, so the full-size 1536x1024 original costs 6MB
// of decoded memory even though this screen only ever shows one at a time.

function calcAge(dateStr) {
  if (!dateStr) return null;
  const dob = new Date(dateStr);
  const now = new Date();
  let age = now.getFullYear() - dob.getFullYear();
  const m = now.getMonth() - dob.getMonth();
  if (m < 0 || (m === 0 && now.getDate() < dob.getDate())) age--;
  return age;
}

function plural(n, word) {
  return `${n} ${word}${n === 1 ? '' : 's'}`;
}

// "no wins" reads better than "0 wins" in a sentence (Kelvin Burt's two
// official wins both came before the archive).
function countOf(n, word) {
  return n === 0 ? `no ${word}s` : plural(n, word);
}

export default function DriverDetailScreen({route, navigation}) {
  const driverParam = route.params?.driver ?? null;
  const slugParam = route.params?.slug ?? null;
  // Deep links resolve through findProfileBySlug: the current grid first (via
  // parseGrid, so the class chip, champion styling and header background
  // match a profile opened from the Grid tab), then former drivers.
  const sources = useDriverSources();
  const legacyStats = sources.legacy;
  const [baseDriver, setDriver] = useState(driverParam ?? (slugParam ? findProfileBySlug(slugParam, {legacy: legacyStats}) : null));
  // Seasons always come from driver_stats.json (bundled, then the network
  // copy), whichever screen opened the profile: a Grid tab tile passes the
  // drivers.json entry, a list row a profile resolved earlier. The passed
  // entry keeps its own grid and bio fields.
  const driver = useMemo(() => {
    if (!baseDriver || legacyStats) return baseDriver;
    const resolved = resolveDriverProfile(baseDriver.name, sources);
    if (resolved?.statsSource !== 'single') return baseDriver;
    return {...baseDriver, history: resolved.history, allTime: resolved.allTime, statsSource: 'single'};
  }, [baseDriver, sources, legacyStats]);
  const [lookupDone, setLookupDone] = useState(!slugParam || !!driverParam);
  const driverRef = useRef(driver);
  driverRef.current = driver;

  // For deep-link navigation (slug only), refresh from the network so profile
  // corrections in drivers.json/driver_stats.json show without a rebuild.
  useEffect(() => {
    if (!slugParam || driverParam) return;
    let alive = true;
    Promise.all([
      Promise.resolve().then(fetchDrivers).catch(() => null),
      Promise.resolve().then(legacyStats ? fetchDriverCareers : fetchDriverStats).catch(() => null),
    ]).then(([drivers, table]) => {
      if (!alive) return;
      const found = findProfileBySlug(slugParam, {
        ...(drivers?.drivers ? {drivers} : {}),
        ...(legacyStats
          ? (table?.drivers ? {careers: table} : {})
          : (isDriverStats(table) ? {stats: table} : {})),
        legacy: legacyStats,
      });
      if (found) setDriver(found);
      else if (!driverRef.current) Analytics.driverProfileNotFound(slugParam);
      setLookupDone(true);
    });
    return () => { alive = false; };
  }, []);

  // Regression: this used to sit before the hooks below, so a deep-linked
  // driver (which starts null and populates async once fetchDrivers()
  // resolves) called a different number of hooks on its first render than on
  // every render after - a React rules-of-hooks violation that crashes the
  // screen. Every hook must run unconditionally on every render; only the
  // early return may depend on `driver`, and it must come after all of them.
  const {isFavourite, toggle: toggleFav} = useFavouriteDriver();
  const fav = driver ? isFavourite(driver.name) : false;
  const insets = useSafeAreaInsets();

  const [liveSeason, setLiveSeason] = useState(null);

  useEffect(() => {
    if (!driver) return;
    const driverType = driver.isFormer ? 'former' : 'current';
    Analytics.screen('driver_detail:' + driver.name, {driver_type: driverType});
    const openedAt = Date.now();
    return () => Analytics.driverProfileClosed(driver.name, driverType, Math.round((Date.now() - openedAt) / 1000));
  }, [driver?.name]);

  // Legacy flag only: drivers.json history had no live-season row, so the
  // live season was counted here from standings and results. That count
  // credited a pole on both Qualifying and Race 1; driver_stats.json counts
  // one a round and is rebuilt after every scrape, so it needs none of this.
  useFocusEffect(useCallback(() => {
    if (!legacyStats || !driver || !driver.team || (driver.history || []).some(h => h.year === CURRENT_SEASON)) return;
    fetchStandings(true).then(sData => {
      const entry = (sData.standings || []).find(
        s => formatDriverName(s.driver) === formatDriverName(driver.name),
      );
      const pts = entry ? (entry.points || 0) : 0;
      const w   = entry ? (entry.wins || 0) : 0;
      const p   = entry ? w + (entry.seconds || 0) + (entry.thirds || 0) : 0;
      fetchResults(CURRENT_SEASON).then(rData => {
        let fastestLaps = 0, poles = 0, dnfs = 0;
        for (const round of (rData.rounds || [])) {
          for (const race of (round.races || [])) {
            const e = (race.results || []).find(r => formatDriverName(r.driver) === formatDriverName(driver.name));
            if (!e) continue;
            const isRace = race.label === 'Race 1' || race.label === 'Race 2' || race.label === 'Race 3';
            if (e.pos === 0 && isRace) dnfs++;
            if (e.pole) poles++;
            if (e.fastestLap && isRace) fastestLaps++;
          }
        }
        setLiveSeason({wins: w, podiums: p, points: pts, fastestLaps, poles, dnfs});
      }).catch(() => setLiveSeason({wins: w, podiums: p, points: pts, fastestLaps: 0, poles: 0, dnfs: 0}));
    }).catch(() => setLiveSeason({wins: 0, podiums: 0, points: 0, fastestLaps: 0, poles: 0, dnfs: 0}));
  }, [driver?.name, driver?.team, legacyStats]));

  if (!driver) {
    // A slug matching nobody (a bad or out-of-date link). Blank until the
    // network lookup has also missed, so a fresh driver doesn't flash this.
    if (!lookupDone) return null;
    return (
      <View style={[styles.container, styles.notFound]}>
        <Text style={styles.notFoundText}>Driver not found</Text>
        <TouchableOpacity
          style={[styles.backBtn, {top: insets.top + 8}]}
          onPress={() => navigation.goBack()}
          accessibilityLabel="Go back"
          accessibilityRole="button">
          <Icon name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
      </View>
    );
  }

  const isFormer = !!driver.isFormer;
  const history = driver.history || [];
  // Whether the current season is a live season (not yet in history JSON)
  const hasCurrentSeasonInHistory = history.some(h => h.year === CURRENT_SEASON);
  const live = (!hasCurrentSeasonInHistory && liveSeason) ? liveSeason : null;

  // Career stats  -  merge the live current season on top of historical data
  const totalSeasons = history.length + (live ? 1 : 0);
  const seasonWins = history.reduce((s, h) => s + h.wins, 0) + (live?.wins || 0);
  const totalPodiums = history.reduce((s, h) => s + h.podiums, 0) + (live?.podiums || 0);
  const totalPoles = history.reduce((s, h) => s + h.poles, 0) + (live?.poles || 0);
  const totalFL = history.reduce((s, h) => s + h.fastestLaps, 0) + (live?.fastestLaps || 0);
  const totalPoints = history.reduce((s, h) => s + h.points, 0) + (live?.points || 0);
  const totalDNFs = history.reduce((s, h) => s + (h.dnfs || 0), 0) + (live?.dnfs || 0);
  const seasonTitles = history.filter(h => h.isChampion).length;
  // A career covers every season, those before the 2004 archive included, and
  // adds up to btcc.net's wins and titles (Plato 97 and 2). allTime is only
  // there if btcc.net's count ever runs higher than the seasons. It then
  // headlines the Wins and Title tiles, matching the Records screen. Read from
  // driver_stats.json for everyone; the legacy files had it for former drivers.
  const official = isFormer || driver.statsSource === 'single' ? driver.allTime : null;
  const totalWins = Math.max(seasonWins, official?.wins || 0);
  const championships = Math.max(seasonTitles, official?.championships || 0);
  const bestPos = history.filter(h => h.pos > 0).reduce((best, h) => Math.min(best, h.pos), 999);

  const age = calcAge(driver.dateOfBirth);
  const dobFormatted = formatDate(driver.dateOfBirth);

  // Large variant, not the small one DriversScreen's tile/TeamDetailScreen's
  // roster card use - see driverImages.js's own comment for why these need
  // to be two different bundled sizes now, not one.
  // Never for a former driver: photos are keyed by car number, and their old
  // number may belong to someone on the current grid.
  const bundledImg = isFormer ? null : getDriverImageLarge(driver.number);

  const onShare = async () => {
    // Both kinds link to the website's drivers/<slug> page (it renders former
    // drivers from driver_careers.json too), which opens here for app users.
    const url = `https://btcchub.vercel.app/drivers/${driver.slug || driverSlug(driver.name)}?src=driver_detail`;
    const message = isFormer
      ? `${driver.name} - BTCC career\n\n${url}`
      : `${driver.name} - ${CURRENT_SEASON} BTCC\n\n${url}`;
    await shareContent('driver', driver.name, message);
  };

  // Footnote under a former driver's career numbers, only when the official
  // count headlines Wins or Title: it gives what the seasons below add up to,
  // so the history still reconciles with the tiles.
  const careerNotes = [];
  const higherWins = totalWins > seasonWins;
  const higherTitles = championships > seasonTitles;
  if (official && (higherWins || higherTitles)) {
    const which = higherWins && higherTitles ? 'Wins and titles are' : higherWins ? 'Wins are' : 'Titles are';
    const sums = [];
    if (higherWins) sums.push(countOf(seasonWins, 'win'));
    if (higherTitles) sums.push(countOf(seasonTitles, 'title'));
    careerNotes.push(`${which} btcc.net's official all-time count. The seasons below add up to ${sums.join(' and ')}.`);
  }
  if (isFormer) {
    careerNotes.push('*Pole data for older seasons is incomplete, so poles are a minimum.');
  }

  return (
    <View style={styles.container}>
      <ScrollView contentContainerStyle={{paddingBottom: 30 + CHAT_FAB_CLEARANCE}}>
        {isFormer ? (
          // No photo, number, car or bio for a former driver, so a compact
          // name header instead of the square photo one.
          <View style={[styles.formerHeader, {paddingTop: insets.top + 64}]}>
            <Text style={styles.formerKicker}>FORMER BTCC DRIVER</Text>
            <Text style={styles.formerName}>{formatDriverName(driver.name)}</Text>
          </View>
        ) : (
        <>
        {/* Header */}
        <View style={styles.headerBg}>
          {driver.cardBgUrl ? (
            <CachedImage uri={driver.cardBgUrl} style={StyleSheet.absoluteFill} resizeMode="stretch" collapsable={false} />
          ) : null}
          {driver.numberImageUrl ? (
            <CachedImage uri={driver.numberImageUrl} style={styles.headerNumberImg} resizeMode="contain" />
          ) : (
            <Text style={[styles.headerNumber, driver.lightCardBg && {color: '#000'}]}>{driver.number}</Text>
          )}
          {bundledImg ? (
            <Image source={bundledImg} style={styles.headerPhoto} resizeMode="contain" accessibilityLabel={`Photo of ${driver.name}`} fadeDuration={150} />
          ) : driver.imageUrl ? (
            // fallback: a driver with no bundled photo yet (see the archived
            // scrape_driver_images.py's own doc comment - imageUrl only ever
            // covers the gap before one lands) still deserves the plain
            // number/background/livery shown either side of this slot, not
            // CachedImage's default broken-image icon, if this URL is dead -
            // root-caused live 2026-08-28 via James Dorlin/Max Buxton's stale
            // btcc.net hotlink, now permanently 429'd by Vercel bot mitigation.
            <CachedImage uri={driver.imageUrl} targetWidth={300} style={styles.headerPhoto} resizeMode="contain" accessibilityLabel={`Photo of ${driver.name}`} fallback={<View style={styles.headerPhoto} />} />
          ) : null}
        </View>
        <View style={styles.headerFooter}>
          <View style={{flex: 1}}>
            <Text style={styles.name}>{formatDriverName(driver.name)}</Text>
          </View>
          <TouchableOpacity
            onPress={() => { Analytics.favouriteToggled(driver.name, !fav); toggleFav(driver.name); }}
            accessibilityLabel={`${fav ? 'Remove from' : 'Add to'} favourites`}
            accessibilityRole="button">
            <Icon name={fav ? 'star' : 'star-outline'} size={28} color={fav ? Colors.yellow : Colors.textSecondary} />
          </TouchableOpacity>
        </View>
        {/* The driver's own car, not a shared team one, since a team can
            field more than one livery (see DriversScreen's comment for the
            full story). After four header arrangements that all fought the
            header's square shape (bottom-left/bottom-right badges, then
            rotated strips on the right and left), moved out of the header
            entirely into its own full-bleed banner - shown at its natural,
            unrotated landscape orientation, so there's no rotation math or
            competing-for-space problem left to solve. */}
        {driver.carImageUrl ? (
          <View style={styles.carStrip}>
            <CachedImage
              uri={carThumbCropUrl(driver.carImageUrl)}
              style={styles.carStripImg}
              resizeMode="contain"
              accessibilityLabel={`${driver.name}'s car`}
            />
          </View>
        ) : null}
        </>
        )}

        <View style={styles.content}>
          {/* Key facts */}
          {isFormer ? (
            <View style={styles.keyFacts}>
              <View style={styles.statsRow}>
                {driver.lastYear ? <StatBox label="Last season" value={String(driver.lastYear)} /> : null}
                {driver.lastTeam ? <StatBox label="Last team" value={driver.lastTeam} /> : null}
              </View>
            </View>
          ) : (
          <View style={styles.keyFacts}>
            <View style={styles.statsRow}>
              {driver.nationality ? <StatBox label="Nationality" value={driver.nationality} /> : null}
              {driver.team ? <StatBox label="Team" value={driver.team} /> : null}
            </View>
            {(driver.car || driver.cls === 'I' || driver.cls === 'M') && (
              <View style={styles.statsRow}>
                {driver.car ? <StatBox label="Car" value={driver.car} /> : null}
                {driver.cls === 'I' ? <StatBox label="Class" value="Independents" /> : null}
                {driver.cls === 'M' ? <StatBox label="Class" value="Main Championship" /> : null}
              </View>
            )}
          </View>
          )}

          {/* Bio */}
          {driver.bio ? (
            <View style={styles.card}>
              <Text style={styles.bioText}>{driver.bio}</Text>
            </View>
          ) : null}

          {/* Personal info */}
          {(age || driver.birthplace || driver.livesIn) ? (
            <View style={styles.card}>
              {age && dobFormatted ? (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Age</Text>
                  <Text style={styles.infoValue}>{age}  ·  {dobFormatted}</Text>
                </View>
              ) : null}
              {age && driver.birthplace ? <View style={styles.infoDivider} /> : null}
              {driver.birthplace ? (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Birthplace</Text>
                  <Text style={styles.infoValue}>{driver.birthplace}</Text>
                </View>
              ) : null}
              {(age || driver.birthplace) && driver.livesIn ? <View style={styles.infoDivider} /> : null}
              {driver.livesIn ? (
                <View style={styles.infoRow}>
                  <Text style={styles.infoLabel}>Lives in</Text>
                  <Text style={styles.infoValue}>{driver.livesIn}</Text>
                </View>
              ) : null}
            </View>
          ) : null}

          {/* Career stats - only shown for drivers with prior seasons */}
          {history.length > 0 && (
            <>
              <Text style={styles.sectionTitle}>BTCC CAREER</Text>
              <View style={styles.card}>
                <View style={styles.careerGrid}>
                  <CareerStat label="Wins" value={totalWins} highlight={totalWins > 0} />
                  <View style={styles.careerDivider} />
                  <CareerStat label="Podiums" value={totalPodiums} />
                  <View style={styles.careerDivider} />
                  <CareerStat label={isFormer ? 'Poles*' : 'Poles'} value={totalPoles} />
                  <View style={styles.careerDivider} />
                  <CareerStat label="Fastest Laps" value={totalFL} />
                </View>
                <View style={styles.careerSeparator} />
                <View style={styles.careerGrid}>
                  <CareerStat label="Seasons" value={totalSeasons} />
                  <View style={styles.careerDivider} />
                  <CareerStat label="Points" value={totalPoints} />
                  <View style={styles.careerDivider} />
                  {championships > 0 ? (
                    <View style={styles.careerStatBox}>
                      <View style={{flexDirection: 'row', alignItems: 'center', gap: 4}}>
                        <Icon name="emoji-events" size={16} color={Colors.yellow} />
                        <Text style={[styles.careerStatValue, {color: Colors.yellow}]}>{championships}</Text>
                      </View>
                      <Text style={styles.careerStatLabel}>{championships === 1 ? 'Title' : 'Titles'}</Text>
                    </View>
                  ) : bestPos < 999 ? (
                    <CareerStat label="Best Finish" value={`P${bestPos}`} />
                  ) : (
                    <View style={styles.careerStatBox} />
                  )}
                  <View style={styles.careerDivider} />
                  <CareerStat label="DNFs" value={totalDNFs} />
                </View>
                {careerNotes.length > 0 && (
                  <View style={styles.careerNotes}>
                    {careerNotes.map(note => <Text key={note} style={styles.careerNote}>{note}</Text>)}
                  </View>
                )}
              </View>

              <CareerTimeline history={history} />
            </>
          )}

          {/* Season history - shown for any active driver or driver with prior history */}
          {(driver.team || history.length > 0) && (
            <Text style={styles.sectionTitle}>SEASON HISTORY</Text>
          )}
          {driver.team && !history.some(h => h.year === CURRENT_SEASON) && (
            <View style={[styles.historyRow, {borderLeftWidth: 3, borderLeftColor: Colors.textSecondary}]}>
              <View style={styles.historyTopLine}>
                <View style={styles.historyYearCol}>
                  <Text style={styles.historyYear}>{CURRENT_SEASON}</Text>
                </View>
                <View style={styles.inProgressBadge}>
                  <Text style={styles.inProgressText}>IN PROGRESS</Text>
                </View>
              </View>
              <Text style={styles.historyTeam}>{driver.team}</Text>
              {driver.car ? <Text style={styles.historyCar}>{driver.car}</Text> : null}
              {liveSeason && (
                <View style={styles.historyBadges}>
                  <View style={styles.badgePts}><Text style={styles.badgePtsText}>{liveSeason.points} pts</Text></View>
                  {liveSeason.wins > 0 && <View style={styles.badgeWin}><Text style={styles.badgeWinText}>{liveSeason.wins} W</Text></View>}
                  {liveSeason.podiums > 0 && <View style={styles.badgePodium}><Text style={styles.badgePodiumText}>{liveSeason.podiums} P</Text></View>}
                  {liveSeason.fastestLaps > 0 && <View style={styles.badgeFL}><Text style={styles.badgeFLText}>{liveSeason.fastestLaps} FL</Text></View>}
                  {liveSeason.dnfs > 0 && <View style={styles.badgeDNF}><Text style={styles.badgeDNFText}>{liveSeason.dnfs} DNF</Text></View>}
                </View>
              )}
            </View>
          )}
          {[...history].sort((a, b) => b.year - a.year).map(h => {
            const posColor = h.isChampion || h.pos === 1 ? Colors.yellow
              : h.pos === 2 ? '#C0C0C0'
              : h.pos === 3 ? '#CD7F32'
              : h.pos <= 10 ? '#fff'
              : Colors.textSecondary;
            return (
              <View key={h.year} style={[
                styles.historyRow,
                h.isChampion && {borderLeftWidth: 3, borderLeftColor: Colors.yellow},
              ]}>
                <View style={styles.historyTopLine}>
                  <View style={styles.historyYearCol}>
                    <Text style={[styles.historyYear, h.isChampion && {color: Colors.yellow}]}>{h.year}</Text>
                    {h.isChampion && <Icon name="emoji-events" size={14} color={Colors.yellow} />}
                    {h.inProgress && (
                      <View style={styles.inProgressBadge}>
                        <Text style={styles.inProgressText}>IN PROGRESS</Text>
                      </View>
                    )}
                  </View>
                  {h.pos > 0 ? (
                    <Text style={[styles.historyPos, {color: posColor}]}>P{h.pos}</Text>
                  ) : h.classPos > 0 ? (
                    // A class championship (Production, 2000-2003), not the
                    // overall one, so labelled and never gold. Raw history
                    // (a test or an unparsed path) has `class`, not className.
                    <Text style={styles.historyPos}>P{h.classPos} <Text style={styles.historyClass}>{String(h.className || h.class || '').toUpperCase()}</Text></Text>
                  ) : null}
                </View>
                <Text style={styles.historyTeam}>{h.team}</Text>
                {h.car ? <Text style={styles.historyCar}>{h.car}</Text> : null}
                <View style={styles.historyBadges}>
                  <View style={styles.badgePts}><Text style={styles.badgePtsText}>{h.points} pts</Text></View>
                  {h.wins > 0 && <View style={styles.badgeWin}><Text style={styles.badgeWinText}>{h.wins} W</Text></View>}
                  {h.podiums > 0 && <View style={styles.badgePodium}><Text style={styles.badgePodiumText}>{h.podiums} P</Text></View>}
                  {h.poles > 0 && <View style={styles.badgePole}><Text style={styles.badgePoleText}>{h.poles} PL</Text></View>}
                  {h.fastestLaps > 0 && <View style={styles.badgeFL}><Text style={styles.badgeFLText}>{h.fastestLaps} FL</Text></View>}
                  {h.dnfs > 0 && <View style={styles.badgeDNF}><Text style={styles.badgeDNFText}>{h.dnfs} DNF</Text></View>}
                </View>
              </View>
            );
          })}
          {history.length > 0 && (
            <View style={styles.legend}>
              <Text style={styles.legendItem}>
                <Text style={{color: Colors.yellow}}>W</Text>
                <Text style={styles.legendLabel}> Wins  </Text>
                <Text style={{color: '#C0C0C0'}}>P</Text>
                <Text style={styles.legendLabel}> Podiums  </Text>
                <Text style={{color: '#5BA3FF'}}>PL</Text>
                <Text style={styles.legendLabel}> Poles  </Text>
                <Text style={{color: '#A855F7'}}>FL</Text>
                <Text style={styles.legendLabel}> Fastest Laps  </Text>
                <Text style={{color: '#ff4444'}}>DNF</Text>
                <Text style={styles.legendLabel}> Did Not Finish</Text>
              </Text>
            </View>
          )}
        </View>
      </ScrollView>

      <TouchableOpacity
        style={[styles.backBtn, {top: insets.top + 8}]}
        onPress={() => navigation.goBack()}
        accessibilityLabel="Go back"
        accessibilityRole="button">
        <Icon name="arrow-back" size={24} color="#fff" />
      </TouchableOpacity>
      <TouchableOpacity
        style={[styles.shareBtn, {top: insets.top + 8}]}
        onPress={onShare}
        accessibilityLabel="Share driver"
        accessibilityRole="button">
        <Icon name="share" size={22} color="#fff" />
      </TouchableOpacity>
    </View>
  );
}

function StatBox({label, value, flexGrow = 1}) {
  return (
    <View style={[styles.statBox, {flex: flexGrow}]}>
      <Text style={styles.statValue} numberOfLines={2} adjustsFontSizeToFit minimumFontScale={0.6}>
        {value}
      </Text>
      <Text style={styles.statLabel}>{label}</Text>
    </View>
  );
}

function CareerStat({label, value, highlight}) {
  return (
    <View style={styles.careerStatBox}>
      <Text style={[styles.careerStatValue, highlight && {color: Colors.yellow}]}>
        {value}
      </Text>
      <Text style={styles.careerStatLabel}>{label}</Text>
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.background},

  // Header
  // Back to the simple driver + number layout this had before the car ever
  // lived in this header (2026-08-21's various rotated-strip attempts all
  // eventually moved out to carStrip below instead) - centered photo,
  // number top-right, nothing else competing for the square's space.
  headerBg: {width: '100%', aspectRatio: 1, justifyContent: 'flex-end', alignItems: 'center'},
  // top lowered from -4 (by request) - was sitting right at/above the very
  // top edge of the header, crowding the status bar/back button row. First
  // pass (-4 -> 56) overshot; halved back to -4 -> 26 by request.
  headerNumber: {
    position: 'absolute',
    top: 26,
    right: 5,
    fontSize: 110,
    fontWeight: '900',
    color: '#fff',
    lineHeight: 128,
  },
  headerPhoto: {width: '100%', height: '90%'},
  // Branded number-graphic replacement for headerNumber above (used when the
  // driver has a numberImageUrl) - same top-right footprint, sized as a % of
  // the square headerBg. top lowered from 0 to match headerNumber above, by
  // the same request - same overshoot-then-halve as headerNumber (0 -> 60,
  // then 0 -> 30).
  headerNumberImg: {position: 'absolute', top: 30, right: 0, width: '45%', height: '36%'},
  // Full-bleed banner between the name row and the stat boxes - the car at
  // its natural, unrotated landscape orientation, on its own tinted band
  // rather than squeezed into the header.
  carStrip: {
    width: '100%',
    // 3.1 matches the -thumb files' own cropped aspect ratio (median 3.08,
    // mean 3.09 across all 23 drivers, checked directly rather than
    // assumed - see generate_car_thumb.py's crop step) so `contain` fills
    // nearly all of both axes instead of being capped on one. Two earlier
    // values got this wrong: 2.6 (an arbitrary banner shape, wider than
    // any car actually was) and 1536/1024 (the *uncropped* canvas's own
    // shape, before the crop step existed - the canvas was ~40% blank
    // space above the car and ~16% below, so matching it just meant the
    // padding rode along at full size instead of being removed).
    aspectRatio: 3.1,
    backgroundColor: Colors.surface,
    justifyContent: 'center',
    alignItems: 'center',
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline,
  },
  // Widened from 85% (by request, "almost full width") - now that
  // carStrip's own aspect ratio matches the image, this box is what
  // actually determines the car's rendered size, so widening it here
  // works as expected.
  carStripImg: {width: '94%', height: '94%'},
  headerFooter: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: 16,
    paddingVertical: 14,
    backgroundColor: Colors.background,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline,
  },
  name: {color: '#fff', fontSize: 20, fontWeight: '900'},
  // Former drivers: paddingTop is set inline (safe-area inset + room for the
  // floating back/share buttons).
  formerHeader: {
    paddingHorizontal: 16,
    paddingBottom: 18,
    backgroundColor: Colors.surface,
    borderBottomWidth: 1,
    borderBottomColor: Colors.outline,
  },
  formerKicker: {color: Colors.yellow, fontSize: 11, fontWeight: '800', letterSpacing: 2, marginBottom: 6},
  formerName: {color: '#fff', fontSize: 26, fontWeight: '900'},
  notFound: {justifyContent: 'center', alignItems: 'center'},
  notFoundText: {color: Colors.textSecondary, fontSize: 15, fontWeight: '700'},
  // Wraps the stat-tile rows so every gap in this section is the same 16px:
  // `content`'s own padding supplies the gap above the first row, `gap`
  // supplies the row-to-row gap, and marginBottom supplies the gap below -
  // `statsRow` itself carries no vertical margin, or the top row would get
  // double spacing (content padding + its own marginTop).
  keyFacts: {marginBottom: 16, gap: 16},
  statsRow: {flexDirection: 'row', gap: 8},
  statBox: {flex: 1, backgroundColor: Colors.card, borderRadius: 10, padding: 10, alignItems: 'center', justifyContent: 'center', borderWidth: 1, borderColor: Colors.outline},
  statValue: {color: Colors.yellow, fontSize: 15, fontWeight: '900', textAlign: 'center'},
  statLabel: {color: Colors.textSecondary, fontSize: 12, marginTop: 2, textAlign: 'center'},

  // Content
  content: {padding: 16},
  card: {backgroundColor: Colors.card, borderRadius: 10, padding: 14, marginBottom: 12},
  bioText: {color: Colors.textSecondary, fontSize: 14, lineHeight: 22},

  // Personal info
  infoRow: {flexDirection: 'row', justifyContent: 'space-between', paddingVertical: 4},
  infoLabel: {color: Colors.textSecondary, fontSize: 13},
  infoValue: {color: '#fff', fontSize: 13, fontWeight: '600'},
  infoDivider: {height: 1, backgroundColor: 'rgba(42,45,68,0.4)', marginVertical: 6},

  // Section titles
  sectionTitle: {color: Colors.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 2, marginTop: 12, marginBottom: 12},

  // Career stats
  careerGrid: {flexDirection: 'row', alignItems: 'center'},
  careerDivider: {width: 1, height: 36, backgroundColor: 'rgba(42,45,68,0.6)'},
  careerSeparator: {height: 1, backgroundColor: 'rgba(42,45,68,0.6)', marginVertical: 12},
  careerStatBox: {flex: 1, alignItems: 'center', paddingVertical: 4},
  careerStatValue: {color: '#fff', fontSize: 20, fontWeight: '900'},
  careerStatLabel: {color: Colors.textSecondary, fontSize: 10, fontWeight: '700', marginTop: 2},
  careerNotes: {marginTop: 12, paddingTop: 10, borderTopWidth: 1, borderTopColor: 'rgba(42,45,68,0.6)', gap: 4},
  careerNote: {color: Colors.textSecondary, fontSize: 11, lineHeight: 16},

  // Season history
  historyRow: {
    flexDirection: 'column',
    backgroundColor: Colors.card,
    borderRadius: 10,
    padding: 12,
    marginBottom: 6,
  },
  historyTopLine: {flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', marginBottom: 3},
  historyYearCol: {flexDirection: 'row', alignItems: 'center', gap: 4},
  historyYear: {color: '#fff', fontSize: 15, fontWeight: '900'},
  historyTeam: {color: '#fff', fontSize: 13, fontWeight: '600'},
  historyCar: {color: Colors.textSecondary, fontSize: 11, marginTop: 1},
  historyPos: {color: Colors.textSecondary, fontSize: 15, fontWeight: '900'},
  historyClass: {fontSize: 10, fontWeight: '800', letterSpacing: 0.5},
  historyBadges: {flexDirection: 'row', flexWrap: 'wrap', gap: 6, marginTop: 6, alignItems: 'center'},
  badgePts: {backgroundColor: 'rgba(0,200,83,0.12)', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3},
  badgePtsText: {color: '#00C853', fontSize: 11, fontWeight: '600'},
  badgeWin: {backgroundColor: 'rgba(254,189,2,0.15)', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3},
  badgeWinText: {color: Colors.yellow, fontSize: 11, fontWeight: '800'},
  badgePodium: {backgroundColor: 'rgba(192,192,192,0.12)', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3},
  badgePodiumText: {color: '#C0C0C0', fontSize: 11, fontWeight: '700'},
  badgePole: {backgroundColor: 'rgba(91,163,255,0.15)', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3},
  badgePoleText: {color: '#5BA3FF', fontSize: 11, fontWeight: '700'},
  badgeFL: {backgroundColor: 'rgba(168,85,247,0.15)', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3},
  badgeFLText: {color: '#A855F7', fontSize: 11, fontWeight: '800'},
  badgeDNF: {backgroundColor: 'rgba(255,68,68,0.15)', borderRadius: 6, paddingHorizontal: 7, paddingVertical: 3},
  badgeDNFText: {color: '#ff4444', fontSize: 11, fontWeight: '700'},

  // In progress badge
  inProgressBadge: {backgroundColor: 'rgba(255,255,255,0.08)', borderRadius: 6, paddingHorizontal: 8, paddingVertical: 3},
  inProgressText: {color: Colors.textSecondary, fontSize: 10, fontWeight: '800', letterSpacing: 0.5},

  // Legend
  legend: {marginTop: 8, alignItems: 'center'},
  legendItem: {fontSize: 11, fontWeight: '700'},
  legendLabel: {color: Colors.textSecondary, fontWeight: '500'},

  // Back button
  backBtn: {
    position: 'absolute',
    top: 50,
    left: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
  shareBtn: {
    position: 'absolute',
    top: 50,
    right: 12,
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: 'rgba(0,0,0,0.5)',
    justifyContent: 'center',
    alignItems: 'center',
  },
});
