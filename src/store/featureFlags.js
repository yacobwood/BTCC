import React, {createContext, useContext, useState, useEffect} from 'react';

import AsyncStorage from '@react-native-async-storage/async-storage';
import auth from '@react-native-firebase/auth';

const FLAGS_URL = 'https://raw.githubusercontent.com/yacobwood/BTCC/main/data/flags.json';
const FLAGS_CACHE_KEY = 'feature_flags_cache';

const defaults = {
  radio_tab: false,
  podcasts_enabled: false,
  debug_mode: false,
  hub_news_enabled: true,
  live_timing_in_app: false,
  live_chat: false,
  live_updates: true,
  track_weather: true,
  update_available: false,
  update_min_version_ios: 0,
  update_min_version_android: 0,
  broadcaster_override: null,
  // On: every driver stats screen reads the old files (drivers.json history,
  // driver_careers.json, records.json and season driverStats) instead of
  // data/driver_stats.json. A safety switch for the single stats table.
  driver_stats_legacy: false,
};

export const FeatureFlagsContext = createContext(defaults);

export function FeatureFlagsProvider({children}) {
  const [flags, setFlags] = useState(defaults);

  useEffect(() => {
    (async () => {
      // Phase 1: apply last-known flags instantly so the app never blocks on network
      try {
        const cached = await AsyncStorage.getItem(FLAGS_CACHE_KEY);
        if (cached) setFlags(prev => ({...prev, ...JSON.parse(cached)}));
      } catch {}

      // Phase 2: fetch fresh flags with a hard timeout
      // AbortSignal.timeout() is not supported on all Hermes/Android versions  - 
      // use a manual AbortController instead.
      try {
        const controller = new AbortController();
        const timeoutId = setTimeout(() => controller.abort(), 8000);
        // unref so the timer doesn't keep the process alive in test environments
        if (timeoutId?.unref) timeoutId.unref();
        const data = await fetch(FLAGS_URL, {signal: controller.signal})
          .then(r => { clearTimeout(timeoutId); return r.json(); });
        const {overrides = {}, ...globalFlags} = data;

        // Apply global flags immediately  -  don't block on token lookup
        setFlags(prev => ({...prev, ...globalFlags}));

        // Apply per-user overrides keyed by Firebase Auth UID
        try {
          const uid = auth().currentUser?.uid;
          if (uid && overrides[uid]) setFlags(prev => ({...prev, ...overrides[uid]}));
        } catch {}
        // Cache global flags only (device overrides are ephemeral)
        AsyncStorage.setItem(FLAGS_CACHE_KEY, JSON.stringify(globalFlags)).catch(() => {});
      } catch {}
    })();
  }, []);

  return (
    <FeatureFlagsContext.Provider value={flags}>
      {children}
    </FeatureFlagsContext.Provider>
  );
}

export function useFeatureFlags() {
  return useContext(FeatureFlagsContext);
}
