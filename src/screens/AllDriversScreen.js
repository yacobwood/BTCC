import React, {useEffect, useMemo, useRef, useState} from 'react';
import {View, Text, TextInput, TouchableOpacity, SectionList, StyleSheet} from 'react-native';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {Colors} from '../theme/colors';
import {Analytics} from '../utils/analytics';
import {formatDriverName} from '../utils/driverName';
import {useFavouriteDriver} from '../store/favouriteDriver';
import {buildDriverDirectory, filterDriverDirectory, useDriverSources} from '../utils/driverProfiles';
import {CHAT_FAB_CLEARANCE} from '../utils/chatFabLayout';

// How long typing has to pause before a search counts for analytics, so one
// search logs once rather than once per letter.
const SEARCH_LOG_DELAY_MS = 1000;

function yearSpan(first, last) {
  if (!first) return '';
  return first === last ? String(first) : `${first}-${last}`;
}

// Groups the sorted directory under each surname's first letter.
function toSections(entries) {
  const sections = [];
  for (const e of entries) {
    const last = sections[sections.length - 1];
    if (last && last.title === e.letter) last.data.push(e);
    else sections.push({title: e.letter, data: [e]});
  }
  return sections;
}

// Every driver with a profile (current grid and every former driver back to
// 2004) on one searchable A-Z list, so a driver can be found without knowing
// which season they raced in.
export default function AllDriversScreen({navigation, route}) {
  const sources = useDriverSources();
  const directory = useMemo(() => buildDriverDirectory(sources), [sources]);
  const [query, setQuery] = useState('');
  const results = useMemo(() => filterDriverDirectory(directory, query), [directory, query]);
  const sections = useMemo(() => toSections(results), [results]);
  const {isFavourite} = useFavouriteDriver();
  const searched = useRef(false);
  const profilesOpened = useRef(0);
  const resultCount = useRef(results.length);
  resultCount.current = results.length;

  useEffect(() => {
    Analytics.screen('all_drivers', {source: route?.params?.source || 'unknown'});
    const openedAt = Date.now();
    return () => Analytics.allDriversClosed(
      Math.round((Date.now() - openedAt) / 1000), searched.current, profilesOpened.current,
    );
  }, [route?.params?.source]);

  useEffect(() => {
    const term = query.trim();
    if (term.length < 2) return undefined;
    const timer = setTimeout(() => {
      searched.current = true;
      if (resultCount.current) Analytics.driverSearched(term, resultCount.current);
      else Analytics.driverSearchNoResults(term);
    }, SEARCH_LOG_DELAY_MS);
    return () => clearTimeout(timer);
  }, [query]);

  const openProfile = entry => {
    profilesOpened.current += 1;
    Analytics.driverClicked(entry.name, 'all_drivers', entry.isCurrent ? 'current' : 'former');
    navigation.navigate('DriverDetail', {driver: entry.profile});
  };

  const renderItem = ({item}) => {
    const fav = isFavourite(item.name);
    const span = yearSpan(item.firstYear, item.lastYear);
    return (
      <TouchableOpacity
        style={styles.row}
        activeOpacity={0.7}
        onPress={() => openProfile(item)}
        accessibilityRole="button"
        accessibilityLabel={`${item.name}${span ? `, ${span}` : ''}${item.team ? `, ${item.team}` : ''}`}>
        <View style={{flex: 1}}>
          <Text style={[styles.name, fav && {color: Colors.yellow}]} numberOfLines={1}>{formatDriverName(item.name)}</Text>
          <Text style={styles.detail} numberOfLines={1}>
            {[span, item.team].filter(Boolean).join(' · ')}
          </Text>
        </View>
        {item.isCurrent ? <Text style={styles.currentChip}>{sources.drivers?.season || 'CURRENT'}</Text> : null}
        <Icon name="chevron-right" size={20} color={Colors.textSecondary} />
      </TouchableOpacity>
    );
  };

  // The archive's first season, not the earliest year anyone raced: a current
  // driver's history can go back further (Gordon Shedden 2001), but the list
  // only holds everyone from the archive's start. driver_stats.json names it
  // ratesFrom (the first season held race by race); the careers file, read
  // under the legacy flag, as its first year.
  const firstYear = (sources.legacy ? sources.careers?.years?.[0] : sources.stats?.ratesFrom) ?? null;
  const countLabel = query.trim()
    ? `${results.length} ${results.length === 1 ? 'MATCH' : 'MATCHES'}`
    : `${directory.length} DRIVERS${firstYear ? ` SINCE ${firstYear}` : ''}`;

  return (
    <View style={styles.container}>
      <View style={styles.header}>
        <TouchableOpacity onPress={() => navigation.goBack()} style={{padding: 4}} accessibilityLabel="Go back" accessibilityRole="button">
          <Icon name="arrow-back" size={24} color="#fff" />
        </TouchableOpacity>
        <Text style={styles.headerTitle}>ALL DRIVERS</Text>
      </View>
      <View style={styles.searchBar}>
        <Icon name="search" size={20} color={Colors.textSecondary} />
        <TextInput
          style={styles.searchInput}
          placeholder="Search by name"
          placeholderTextColor={Colors.textSecondary}
          value={query}
          onChangeText={setQuery}
          autoCorrect={false}
          autoCapitalize="words"
          returnKeyType="search"
          accessibilityLabel="Search drivers"
        />
        {query ? (
          <TouchableOpacity onPress={() => setQuery('')} accessibilityLabel="Clear search" accessibilityRole="button" style={{padding: 4}}>
            <Icon name="close" size={20} color={Colors.textSecondary} />
          </TouchableOpacity>
        ) : null}
      </View>
      <SectionList
        sections={sections}
        keyExtractor={item => item.key}
        renderItem={renderItem}
        renderSectionHeader={({section}) => <Text style={styles.letter}>{section.title}</Text>}
        ListHeaderComponent={<Text style={styles.countLabel}>{countLabel}</Text>}
        ListEmptyComponent={
          <Text style={styles.empty}>
            {`No driver matches "${query.trim()}". The list covers every driver${firstYear ? ` from ${firstYear}` : ''} onwards.`}
          </Text>
        }
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        initialNumToRender={20}
        contentContainerStyle={{paddingHorizontal: 16, paddingBottom: 20 + CHAT_FAB_CLEARANCE}}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  container: {flex: 1, backgroundColor: Colors.background},
  header: {flexDirection: 'row', alignItems: 'center', paddingTop: 54, paddingHorizontal: 16, paddingBottom: 12, gap: 12},
  headerTitle: {color: '#fff', fontSize: 18, fontWeight: '900', letterSpacing: 1, flex: 1},
  searchBar: {
    flexDirection: 'row', alignItems: 'center', gap: 8, marginHorizontal: 16, marginBottom: 8,
    paddingHorizontal: 12, borderRadius: 10, backgroundColor: Colors.card,
  },
  searchInput: {flex: 1, color: '#fff', fontSize: 15, paddingVertical: 10},
  countLabel: {color: Colors.textSecondary, fontSize: 11, fontWeight: '800', letterSpacing: 2, marginTop: 8, marginBottom: 4},
  letter: {
    color: Colors.yellow, fontSize: 13, fontWeight: '900', letterSpacing: 1,
    paddingTop: 12, paddingBottom: 6, backgroundColor: Colors.background,
  },
  row: {
    flexDirection: 'row', alignItems: 'center', gap: 8, paddingVertical: 10, paddingHorizontal: 12,
    marginBottom: 6, borderRadius: 10, backgroundColor: Colors.card,
  },
  name: {color: '#fff', fontSize: 14, fontWeight: '800'},
  detail: {color: Colors.textSecondary, fontSize: 12, marginTop: 2},
  currentChip: {
    color: Colors.yellow, fontSize: 10, fontWeight: '900', letterSpacing: 1,
    borderWidth: 1, borderColor: 'rgba(254,189,2,0.5)', borderRadius: 6, paddingHorizontal: 6, paddingVertical: 2,
  },
  empty: {color: Colors.textSecondary, fontSize: 13, textAlign: 'center', marginTop: 32, paddingHorizontal: 24},
});
