/**
 * AppNavigator smoke tests.
 *
 * Verifies the navigation shell renders the correct tabs and can switch
 * between them. All screen components are stubbed to prevent API calls.
 *
 * The global jest.setup.js mocks Screen as () => null (needed for isolated
 * screen tests). This file overrides the tab and stack navigators with a
 * minimal stateful implementation that actually renders labels and content.
 */
import React, {useState} from 'react';
import {render, fireEvent, waitFor, act} from '@testing-library/react-native';
import {View, TouchableOpacity, Text, Platform} from 'react-native';
import DeviceInfo from 'react-native-device-info';
import {AllProviders} from '../screens/testUtils';

// ── Tab navigator — renders a fake tab bar and the active screen's content ────
jest.mock('@react-navigation/bottom-tabs', () => ({
  createBottomTabNavigator: () => {
    function Navigator({children, screenOptions}) {
      const React = require('react');
      const {useState} = require('react');
      const {View, TouchableOpacity, Text} = require('react-native');

      const screenList = React.Children.toArray(children).filter(Boolean);
      const [activeIdx, setActiveIdx] = useState(0);
      const active = screenList[activeIdx];

      const label = active
        ? (active.props.options?.tabBarLabel ?? active.props.name)
        : null;
      const Comp = active?.props?.component;
      const fakeNav = {
        navigate: jest.fn(), goBack: jest.fn(), dispatch: jest.fn(),
        addListener: jest.fn(() => jest.fn()),
        getParent: jest.fn(() => ({addListener: jest.fn(() => jest.fn())})),
        getState: jest.fn(() => ({routes: [{name: 'NewsFeed'}], index: 0})),
      };

      return (
        <View>
          <View testID="tab-bar">
            {screenList.map((s, i) => {
              const tabLabel = s.props.options?.tabBarLabel ?? s.props.name;
              return (
                <TouchableOpacity
                  key={s.props.name}
                  testID={`tab-${s.props.name}`}
                  accessibilityLabel={tabLabel}
                  onPress={() => setActiveIdx(i)}>
                  <Text>{tabLabel}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          {Comp ? <Comp navigation={fakeNav} route={{params: {}}} /> : null}
        </View>
      );
    }

    function Screen() { return null; }
    return {Navigator, Screen};
  },
}));

// ── Stack navigator — renders the first screen immediately ────────────────────
jest.mock('@react-navigation/native-stack', () => ({
  createNativeStackNavigator: () => {
    function Navigator({children}) {
      const React = require('react');
      const screenList = React.Children.toArray(children).filter(Boolean);
      const first = screenList[0];
      if (!first) return null;
      const Comp = first.props.component;
      const fakeNav = {
        navigate: jest.fn(), goBack: jest.fn(), dispatch: jest.fn(),
        addListener: jest.fn(() => jest.fn()),
        getParent: jest.fn(() => ({addListener: jest.fn(() => jest.fn())})),
        getState: jest.fn(() => ({routes: [{name: 'NewsFeed'}], index: 0})),
      };
      return Comp ? <Comp navigation={fakeNav} route={{params: {}}} /> : null;
    }
    function Screen() { return null; }
    return {Navigator, Screen};
  },
}));

// ── Stub every screen so no API calls happen ──────────────────────────────────
const makeScreen = name => () => <View testID={`screen-${name}`} />;

jest.mock('../../src/screens/NewsScreen',         () => ({__esModule: true, default: makeScreen('News')}));
jest.mock('../../src/screens/ArticleScreen',      () => ({__esModule: true, default: makeScreen('Article')}));
jest.mock('../../src/screens/CalendarScreen',     () => ({__esModule: true, default: makeScreen('Calendar')}));
jest.mock('../../src/screens/TrackDetailScreen',  () => ({__esModule: true, default: makeScreen('TrackDetail')}));
jest.mock('../../src/screens/LiveTimingScreen',   () => ({__esModule: true, default: makeScreen('LiveTiming')}));
jest.mock('../../src/screens/DriversScreen',      () => ({__esModule: true, default: makeScreen('Drivers')}));
jest.mock('../../src/screens/DriverDetailScreen', () => ({__esModule: true, default: makeScreen('DriverDetail')}));
jest.mock('../../src/screens/AllDriversScreen',   () => ({__esModule: true, default: makeScreen('AllDrivers')}));
jest.mock('../../src/screens/TeamDetailScreen',   () => ({__esModule: true, default: makeScreen('TeamDetail')}));
jest.mock('../../src/screens/ResultsScreen',      () => ({__esModule: true, default: makeScreen('Results')}));
jest.mock('../../src/screens/RoundResultsScreen', () => ({__esModule: true, default: makeScreen('RoundResults')}));
jest.mock('../../src/screens/MoreScreen',         () => ({__esModule: true, default: makeScreen('More')}));
jest.mock('../../src/screens/SettingsScreen',     () => ({__esModule: true, default: makeScreen('Settings')}));
jest.mock('../../src/screens/InfoPageScreen',     () => ({__esModule: true, default: makeScreen('InfoPage')}));
jest.mock('../../src/screens/BugReportScreen',    () => ({__esModule: true, default: makeScreen('BugReport')}));
jest.mock('../../src/screens/RadioScreen',        () => ({__esModule: true, default: makeScreen('Radio')}));
jest.mock('../../src/screens/TocaRadioScreen',    () => ({__esModule: true, default: makeScreen('TocaRadio')}));
jest.mock('../../src/screens/PodcastsScreen',     () => ({__esModule: true, default: makeScreen('Podcasts')}));
jest.mock('../../src/screens/RecordsScreen',      () => ({__esModule: true, default: makeScreen('Records')}));
jest.mock('../../src/screens/PartnersScreen',     () => ({__esModule: true, default: makeScreen('Partners')}));
jest.mock('../../src/screens/RoadmapScreen',      () => ({__esModule: true, default: makeScreen('Roadmap')}));
jest.mock('../../src/screens/ChatScreen',         () => ({__esModule: true, default: makeScreen('Chat')}));

jest.mock('../../src/components/ChatFab', () => ({
  __esModule: true,
  default: () => null,
}));


beforeEach(() => {
  global.fetch = jest.fn().mockResolvedValue({
    ok: false,
    json: () => Promise.resolve({}),
  });
});

function renderNav() {
  const AppNavigator = require('../../src/navigation/AppNavigator').default;
  return render(
    <AllProviders>
      <AppNavigator navigationRef={React.createRef()} />
    </AllProviders>,
  );
}

describe('AppNavigator', () => {
  beforeEach(() => jest.clearAllMocks());

  it('renders without crashing', async () => {
    const {toJSON} = renderNav();
    await waitFor(() => expect(toJSON()).toBeTruthy());
  });

  it('shows the News tab label', async () => {
    const {getByText} = renderNav();
    await waitFor(() => expect(getByText('News')).toBeTruthy());
  });

  it('shows the Calendar tab label', async () => {
    const {getByText} = renderNav();
    await waitFor(() => expect(getByText('Calendar')).toBeTruthy());
  });

  it('shows the Grid tab label', async () => {
    const {getByText} = renderNav();
    await waitFor(() => expect(getByText('Grid')).toBeTruthy());
  });

  it('shows the Season (Results) tab label', async () => {
    const {getByText} = renderNav();
    await waitFor(() => expect(getByText('Season')).toBeTruthy());
  });

  it('shows the More tab label', async () => {
    const {getByText} = renderNav();
    await waitFor(() => expect(getByText('More')).toBeTruthy());
  });

  it('does not show a Chat tab (chat is now a floating button)', async () => {
    const {queryByText} = renderNav();
    await waitFor(() => expect(queryByText('Chat')).toBeNull());
  });

  it('mounts the News screen initially', async () => {
    const {getByTestId} = renderNav();
    await waitFor(() => expect(getByTestId('screen-News')).toBeTruthy());
  });

  it('navigates to Calendar tab when pressed', async () => {
    const {getByText, getByTestId} = renderNav();
    await waitFor(() => getByText('Calendar'));
    fireEvent.press(getByText('Calendar'));
    await waitFor(() => expect(getByTestId('screen-Calendar')).toBeTruthy());
  });

  it('navigates to Grid tab when pressed', async () => {
    const {getByText, getByTestId} = renderNav();
    await waitFor(() => getByText('Grid'));
    fireEvent.press(getByText('Grid'));
    await waitFor(() => expect(getByTestId('screen-Drivers')).toBeTruthy());
  });

  it('navigates to More tab when pressed', async () => {
    const {getByText, getByTestId} = renderNav();
    await waitFor(() => getByText('More'));
    fireEvent.press(getByText('More'));
    await waitFor(() => expect(getByTestId('screen-More')).toBeTruthy());
  });
});

describe('linking config', () => {
  // Real getStateFromPath (jest.setup.js's @react-navigation/native mock
  // spreads the actual library first, only overriding specific exports) -
  // this resolves an actual URL against the real linking.config, not just
  // asserting the config object's shape.
  const {getStateFromPath} = require('@react-navigation/native');
  const {linking} = require('../../src/navigation/AppNavigator');

  // DriverDetail is also registered in the Results and More stacks (so
  // Records/standings rows open profiles in place); the share-link path must
  // still land on the Grid tab's copy, the only one with a configured path.
  it('resolves "drivers/:slug" to the Grid tab\'s DriverDetail, including a former driver\'s slug', () => {
    const state = linking.getStateFromPath('drivers/jason-plato', linking.config);
    expect(state.routes.map(r => r.name)).toEqual(['Grid']);
    const leaf = state.routes[0].state.routes[state.routes[0].state.routes.length - 1];
    expect(leaf.name).toBe('DriverDetail');
    expect(leaf.params).toEqual({slug: 'jason-plato'});
  });

  it('resolves a bare "results" path to the Results tab\'s list screen', () => {
    const state = getStateFromPath('results', linking.config);
    const resultsRoute = state.routes.find(r => r.name === 'Results');
    expect(resultsRoute).toBeTruthy();
    expect(resultsRoute.state.routes[0].name).toBe('ResultsList');
  });

  // Corrected 2026-08-26: this test used to call the generic library
  // getStateFromPath against the static `config` object alone, which never
  // exercises the custom getStateFromPath override below - the function
  // NavigationContainer actually calls at runtime (linking={linking}). That
  // gap is exactly why it asserted a broken production behavior as if it
  // were correct: RoundResultsScreen needs the full round object (races,
  // venue, date...), not a raw string, so landing directly on RoundResults
  // with {round: '5'} rendered an empty, broken screen for anyone who
  // actually opened a shared results link. Calling linking.getStateFromPath
  // itself (as below) is what the old test should have done from the start.
  it('resolves "results/5" through ResultsList\'s openRound param, not a raw string on RoundResults', () => {
    const state = linking.getStateFromPath('results/5', linking.config);
    const resultsRoute = state.routes.find(r => r.name === 'Results');
    const leaf = resultsRoute.state.routes[resultsRoute.state.routes.length - 1];
    expect(leaf.name).toBe('ResultsList');
    expect(leaf.params).toEqual({openRound: 5});
  });

  it('resolves "results/5/2" to ResultsList with a 0-indexed openRace param, so a shared tab link opens on the right session', () => {
    const state = linking.getStateFromPath('results/5/2', linking.config);
    const resultsRoute = state.routes.find(r => r.name === 'Results');
    const leaf = resultsRoute.state.routes[resultsRoute.state.routes.length - 1];
    expect(leaf.name).toBe('ResultsList');
    expect(leaf.params).toEqual({openRound: 5, openRace: 1});
  });

  // GalleryAlbum needs no custom getStateFromPath branch, unlike results/:round
  // above - GalleryAlbumScreen fetches its own data straight from
  // season/albumSlug (fetchGalleryAlbum), so the static config entry alone
  // (falling through to the library's own defaultGetStateFromPath) resolves
  // it correctly, same as the plain "results" case at the top of this
  // describe block.
  it('resolves a "gallery/:season/:albumSlug/:photoIndex" path straight to GalleryAlbum with all three params', () => {
    const state = linking.getStateFromPath('gallery/2026/donington-park-gallery/3', linking.config);
    const resultsRoute = state.routes.find(r => r.name === 'Results');
    const leaf = resultsRoute.state.routes[resultsRoute.state.routes.length - 1];
    expect(leaf.name).toBe('GalleryAlbum');
    expect(leaf.params.season).toBe('2026');
    expect(leaf.params.albumSlug).toBe('donington-park-gallery');
    expect(leaf.params.photoIndex).toBe('3');
  });

  it('resolves a "gallery/:season/:albumSlug" path (no photo index) to GalleryAlbum with photoIndex unset', () => {
    const state = linking.getStateFromPath('gallery/2026/donington-park-gallery', linking.config);
    const resultsRoute = state.routes.find(r => r.name === 'Results');
    const leaf = resultsRoute.state.routes[resultsRoute.state.routes.length - 1];
    expect(leaf.name).toBe('GalleryAlbum');
    expect(leaf.params.season).toBe('2026');
    expect(leaf.params.albumSlug).toBe('donington-park-gallery');
    expect(leaf.params.photoIndex).toBeUndefined();
  });
});

