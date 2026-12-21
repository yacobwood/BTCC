import React from 'react';
import {View} from 'react-native';
import {useSafeAreaInsets} from 'react-native-safe-area-context';
import {NavigationContainer, getStateFromPath as defaultGetStateFromPath} from '@react-navigation/native';
import {createBottomTabNavigator} from '@react-navigation/bottom-tabs';
import {createNativeStackNavigator} from '@react-navigation/native-stack';
import Icon from 'react-native-vector-icons/MaterialIcons';
import {Colors} from '../theme/colors';

// useTabPressReset lives in its own file (./useTabPressReset.js), not here -
// screens that need it (DriversScreen, CalendarScreen, MoreScreen,
// ResultsScreen) import it from there directly, so they don't pull in this
// file's own imports of every other screen in the app.

import NewsScreen from '../screens/NewsScreen';
import ArticleScreen from '../screens/ArticleScreen';
import CalendarScreen from '../screens/CalendarScreen';
import TrackDetailScreen from '../screens/TrackDetailScreen';
import LiveTimingScreen from '../screens/LiveTimingScreen';
import DriversScreen from '../screens/DriversScreen';
import AllDriversScreen from '../screens/AllDriversScreen';
import DriverDetailScreen from '../screens/DriverDetailScreen';
import TeamDetailScreen from '../screens/TeamDetailScreen';
import ResultsScreen from '../screens/ResultsScreen';
import RoundResultsScreen from '../screens/RoundResultsScreen';
import GalleryAlbumScreen from '../screens/GalleryAlbumScreen';
import MoreScreen from '../screens/MoreScreen';
import SettingsScreen from '../screens/SettingsScreen';
import InfoPageScreen from '../screens/InfoPageScreen';
import BugReportScreen from '../screens/BugReportScreen';
import RadioScreen from '../screens/RadioScreen';
import TocaRadioScreen from '../screens/TocaRadioScreen';
import PodcastsScreen from '../screens/PodcastsScreen';
import ListenScreen from '../screens/ListenScreen';
import DigestsScreen from '../screens/DigestsScreen';
import ExplainerListScreen from '../screens/ExplainerListScreen';
import RecordsScreen from '../screens/RecordsScreen';
import PartnersScreen from '../screens/PartnersScreen';
import MerchScreen from '../screens/MerchScreen';
import RoadmapScreen from '../screens/RoadmapScreen';
import ChatFab from '../components/ChatFab';

const Tab = createBottomTabNavigator();
const Stack = createNativeStackNavigator();

const screenOptions = {
  headerShown: false,
  contentStyle: {backgroundColor: Colors.background},
  animation: 'none',
};

function NewsStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="NewsFeed" component={NewsScreen} />
      <Stack.Screen name="Article" component={ArticleScreen} />
      <Stack.Screen name="Digests" component={DigestsScreen} />
      <Stack.Screen name="ExplainerList" component={ExplainerListScreen} />
    </Stack.Navigator>
  );
}

function CalendarStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="CalendarList" component={CalendarScreen} />
      <Stack.Screen name="TrackDetail" component={TrackDetailScreen} />
      <Stack.Screen name="LiveTiming" component={LiveTimingScreen} />
    </Stack.Navigator>
  );
}

function DriversStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="DriversList" component={DriversScreen} />
      <Stack.Screen name="AllDrivers" component={AllDriversScreen} />
      <Stack.Screen name="DriverDetail" component={DriverDetailScreen} />
      <Stack.Screen name="TeamDetail" component={TeamDetailScreen} />
    </Stack.Navigator>
  );
}

function ResultsStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="ResultsList" component={ResultsScreen} />
      <Stack.Screen name="RoundResults" component={RoundResultsScreen} />
      <Stack.Screen name="GalleryAlbum" component={GalleryAlbumScreen} />
      <Stack.Screen name="Records" component={RecordsScreen} />
      {/* Standings, stats and Records rows open profiles in place, so back
          returns to the list rather than jumping to the Grid tab. The
          drivers/:slug deep link still targets the Grid tab's copy. */}
      <Stack.Screen name="DriverDetail" component={DriverDetailScreen} />
    </Stack.Navigator>
  );
}

function MoreStack() {
  return (
    <Stack.Navigator screenOptions={screenOptions}>
      <Stack.Screen name="MoreMenu" component={MoreScreen} />
      <Stack.Screen name="Settings" component={SettingsScreen} />
      <Stack.Screen name="InfoPage" component={InfoPageScreen} />
      <Stack.Screen name="BugReport" component={BugReportScreen} />
      <Stack.Screen name="Listen" component={ListenScreen} />
      <Stack.Screen name="Radio" component={RadioScreen} />
      <Stack.Screen name="Podcasts" component={PodcastsScreen} />
      <Stack.Screen name="Records" component={RecordsScreen} />
      {/* Records rows open profiles; see ResultsStack. */}
      <Stack.Screen name="DriverDetail" component={DriverDetailScreen} />
      <Stack.Screen name="Partners" component={PartnersScreen} />
      <Stack.Screen name="Merch" component={MerchScreen} />
      <Stack.Screen name="Roadmap" component={RoadmapScreen} />
      <Stack.Screen name="TocaRadio" component={TocaRadioScreen} />
    </Stack.Navigator>
  );
}

const tabIcons = {
  News: 'article',
  Calendar: 'date-range',
  Grid: 'groups',
  Results: 'emoji-events',
  More: 'more-horiz',
};

const TAB_BAR_HEIGHT = 56;

export const linking = {
  prefixes: ['btccfanhub://', 'https://btcchub.vercel.app'],
  config: {
    screens: {
      News: {
        screens: {
          Article: 'news/:slug',
        },
      },
      Calendar: {
        screens: {
          TrackDetail: 'round/:round',
          LiveTiming: 'live-timing/:eventId',
        },
      },
      Grid: {
        screens: {
          DriverDetail: 'drivers/:slug',
        },
      },
      Results: {
        screens: {
          ResultsList: 'results',
          RoundResults: 'results/:round',
          // No custom getStateFromPath needed here, unlike results/:round
          // below - GalleryAlbumScreen fetches its own data straight from
          // season/albumSlug (fetchGalleryAlbum), it doesn't need a
          // pre-resolved object handed to it by a parent screen's already-
          // loaded state the way RoundResultsScreen does. photoIndex is
          // optional (`?` suffix) - a shared album-only link (no index)
          // still lands correctly, it just opens the grid instead of a
          // specific photo.
          GalleryAlbum: 'gallery/:season/:albumSlug/:photoIndex?',
        },
      },
    },
  },
  // Ensure live-timing deep links always have CalendarList in the back stack so
  // the user can navigate back and Fabric has a consistent parent to render into.
  getStateFromPath(path, options) {
    const m = path.match(/^live-timing\/(.+)/);
    if (m) {
      return {
        routes: [{
          name: 'Calendar',
          state: {
            routes: [
              {name: 'CalendarList'},
              {name: 'LiveTiming', params: {eventId: m[1]}},
            ],
            index: 1,
          },
        }],
      };
    }
    // "results/:round" alone (the static config entry below) would land
    // directly on RoundResults with round as a raw string param - but
    // RoundResultsScreen needs the full round object (races/venue/date,
    // not just a number), so opening a shared results link always rendered
    // a broken, empty screen. Route through ResultsList instead, which
    // already resolves openRound/openYear into the real object once
    // results are loaded (see ResultsScreen.js) - an optional second
    // segment threads through which session tab to land on (1-indexed,
    // matching how RoundResultsScreen's onShareRound builds the link).
    const r = path.match(/^results\/(\d+)(?:\/(\d+))?/);
    if (r) {
      const [, round, race] = r;
      return {
        routes: [{
          name: 'Results',
          state: {
            routes: [
              {name: 'ResultsList', params: {
                openRound: parseInt(round, 10),
                ...(race ? {openRace: parseInt(race, 10) - 1} : {}),
              }},
            ],
            index: 0,
          },
        }],
      };
    }
    return defaultGetStateFromPath(path, options);
  },
};

function AppContent() {
  const {bottom: bottomInset} = useSafeAreaInsets();
  const [bottom] = React.useState(bottomInset);

  return (
    <View style={{flex: 1}}>
      <Tab.Navigator
          screenOptions={({route}) => ({
            headerShown: false,
            tabBarIcon: ({color, size}) => (
              <Icon name={tabIcons[route.name]} size={size} color={color} />
            ),
            tabBarActiveTintColor: Colors.yellow,
            tabBarInactiveTintColor: Colors.textSecondary,
            tabBarStyle: {
              backgroundColor: Colors.surface,
              borderTopColor: Colors.outline,
              borderTopWidth: 1,
              paddingBottom: bottom,
              height: TAB_BAR_HEIGHT + bottom,
            },
            tabBarLabelStyle: {
              fontSize: 11,
              fontWeight: '700',
            },
            unmountOnBlur: true,
          })}>
          <Tab.Screen name="News" component={NewsStack} />
          <Tab.Screen name="Calendar" component={CalendarStack} />
          <Tab.Screen name="Grid" component={DriversStack} />
          <Tab.Screen name="Results" component={ResultsStack} options={{unmountOnBlur: false, tabBarLabel: 'Season'}} />
          <Tab.Screen name="More" component={MoreStack} />
        </Tab.Navigator>
        <ChatFab bottomOffset={TAB_BAR_HEIGHT + bottom} />
      </View>
  );
}

export default function AppNavigator({navigationRef}) {
  return (
    <NavigationContainer ref={navigationRef} linking={linking}>
      <AppContent />
    </NavigationContainer>
  );
}
