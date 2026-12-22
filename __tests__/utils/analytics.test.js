import {logEvent, setUserProperty, setUserId} from '@react-native-firebase/analytics';
import {Analytics} from '../../src/utils/analytics';

describe('Analytics', () => {
  describe('screen', () => {
    it('logs screen_view with screen_name and firebase_screen_class', () => {
      Analytics.screen('news');
      expect(logEvent).toHaveBeenCalledWith(
        expect.anything(),
        'screen_view',
        {screen_name: 'news', firebase_screen_class: 'news'},
      );
    });

    it('strips colon suffix for firebase_screen_class on parametrised screens', () => {
      Analytics.screen('driver_detail:Tom Ingram');
      expect(logEvent).toHaveBeenCalledWith(
        expect.anything(),
        'screen_view',
        {screen_name: 'driver_detail:Tom Ingram', firebase_screen_class: 'driver_detail'},
      );
    });
  });

  describe('article events', () => {
    it('articleClicked logs select_content with title, position and organic traffic_source by default', () => {
      Analytics.articleClicked('BTCC opener', 2);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'select_content', {
        content_type: 'article',
        item_id: 'BTCC opener',
        position: 2,
        traffic_source: 'organic',
      });
    });

    it('articleClicked logs traffic_source: notification when specified', () => {
      Analytics.articleClicked('ingram-wins-race-3', 'notification', undefined, 'notification');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'select_content', {
        content_type: 'article',
        item_id: 'ingram-wins-race-3',
        position: 'notification',
        traffic_source: 'notification',
      });
    });

    it('articleClicked includes publish_date when provided', () => {
      Analytics.articleClicked('BTCC opener', 2, undefined, undefined, '2026-07-20T10:00:00Z');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'select_content', {
        content_type: 'article',
        item_id: 'BTCC opener',
        position: 2,
        traffic_source: 'organic',
        publish_date: '2026-07-20T10:00:00Z',
      });
    });

    it('articleClicked omits publish_date when not provided', () => {
      Analytics.articleClicked('BTCC opener', 2);
      const call = logEvent.mock.calls[0][2];
      expect(call).not.toHaveProperty('publish_date');
    });

    it('articleClicked truncates title to 100 chars', () => {
      const longTitle = 'A'.repeat(150);
      Analytics.articleClicked(longTitle, 0);
      const call = logEvent.mock.calls[0][2];
      expect(call.item_id.length).toBeLessThanOrEqual(100);
    });

    it('articleShared logs share event', () => {
      Analytics.articleShared('Title');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'share', {
        content_type: 'article',
        item_id: 'Title',
      });
    });

    it('articleScrollDepth logs depth_percent', () => {
      Analytics.articleScrollDepth('Title', 75);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'article_scroll_depth', {
        item_name: 'Title',
        depth_percent: 75,
      });
    });

    it('articleExternalLinkClicked logs url truncated to 100 chars', () => {
      const url = 'https://example.com/' + 'x'.repeat(200);
      Analytics.articleExternalLinkClicked('Title', url);
      const call = logEvent.mock.calls[0][2];
      expect(call.url.length).toBeLessThanOrEqual(100);
    });

    it('articleImageOpened logs index and total image count', () => {
      Analytics.articleImageOpened('Title', 2, 5);
      expect(logEvent.mock.calls[0][1]).toBe('article_image_opened');
      expect(logEvent.mock.calls[0][2]).toEqual({item_name: 'Title', photo_index: 2, photo_count: 5});
    });

    it('articleImageClosed logs the index the user left on', () => {
      Analytics.articleImageClosed('Title', 3);
      expect(logEvent.mock.calls[0][1]).toBe('article_image_closed');
      expect(logEvent.mock.calls[0][2]).toEqual({item_name: 'Title', photo_index: 3});
    });

    it('handles null title gracefully', () => {
      expect(() => Analytics.articleClicked(null, 0)).not.toThrow();
      const call = logEvent.mock.calls[0][2];
      expect(call.item_id).toBe('');
      expect(call.traffic_source).toBe('organic');
    });
  });

  describe('contentShared', () => {
    it('logs a share event with the given content_type and item_id', () => {
      Analytics.contentShared('driver', 'Tom Ingram');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'share', {
        content_type: 'driver',
        item_id: 'Tom Ingram',
      });
    });

    it('stringifies a non-string itemId', () => {
      Analytics.contentShared('standings', 2026);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'share', {
        content_type: 'standings',
        item_id: '2026',
      });
    });

    it('handles a missing itemId gracefully', () => {
      expect(() => Analytics.contentShared('app', undefined)).not.toThrow();
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'share', {
        content_type: 'app',
        item_id: '',
      });
    });
  });

  describe('calendar events', () => {
    it('trackDetailViewed logs with round and venue', () => {
      Analytics.trackDetailViewed(3, 'Snetterton');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'track_detail_viewed', {round: 3, venue: 'Snetterton'});
    });

    it('raceClicked logs with round and venue', () => {
      Analytics.raceClicked(1, 'Donington Park');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'race_clicked', {round: 1, venue: 'Donington Park'});
    });

    it('liveTimingOpened logs with venue', () => {
      Analytics.liveTimingOpened('Brands Hatch');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'live_timing_opened', {venue: 'Brands Hatch'});
    });

    it('raceVideoOpened logs with round and video_label', () => {
      Analytics.raceVideoOpened(10, 'Lap Preview');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'race_video_opened', {round: 10, video_label: 'Lap Preview'});
    });

    it('weatherDetailExpanded logs with venue', () => {
      Analytics.weatherDetailExpanded('Knockhill');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'weather_detail_expanded', {venue: 'Knockhill'});
    });

    it('weatherDetailCollapsed logs with venue', () => {
      Analytics.weatherDetailCollapsed('Knockhill');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'weather_detail_collapsed', {venue: 'Knockhill'});
    });
  });

  describe('results events', () => {
    it('resultsYearChanged logs year', () => {
      Analytics.resultsYearChanged(2025);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'results_year_changed', {year: 2025});
    });

    it('roundResultsViewed logs year and round', () => {
      Analytics.roundResultsViewed(2026, 4);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'round_results_viewed', {year: 2026, round: 4});
    });
  });

  describe('driver & team events', () => {
    it('driverClicked logs driver_name', () => {
      Analytics.driverClicked('Tom Ingram');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'driver_clicked', {driver_name: 'Tom Ingram'});
    });

    it('driverClicked adds source and driver_type when given', () => {
      Analytics.driverClicked('Jason Plato', 'records', 'former');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'driver_clicked', {
        driver_name: 'Jason Plato',
        source: 'records',
        driver_type: 'former',
      });
    });

    it('driverProfileNotFound logs the slug with error_code no_match', () => {
      Analytics.driverProfileNotFound('no-such-driver');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'driver_profile_not_found', {
        item_id: 'no-such-driver',
        error_code: 'no_match',
      });
    });

    it('driverProfileClosed logs driver, type and seconds on screen', () => {
      Analytics.driverProfileClosed('Jason Plato', 'former', 12);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'driver_profile_closed', {
        driver_name: 'Jason Plato',
        driver_type: 'former',
        engagement_seconds: 12,
      });
    });

    it('teamClicked logs team_name', () => {
      Analytics.teamClicked('Team Vertu');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'team_clicked', {team_name: 'Team Vertu'});
    });

    it('favouriteToggled with added=true logs action "added"', () => {
      Analytics.favouriteToggled('Tom Ingram', true);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'favourite_toggled', {
        driver_name: 'Tom Ingram',
        action: 'added',
      });
    });

    it('favouriteToggled with added=false logs action "removed"', () => {
      Analytics.favouriteToggled('Tom Ingram', false);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'favourite_toggled', {
        driver_name: 'Tom Ingram',
        action: 'removed',
      });
    });

    it('setFavouriteDriverProperty calls setUserProperty truncated to 36 chars', () => {
      const longName = 'A'.repeat(50);
      Analytics.setFavouriteDriverProperty(longName);
      const call = setUserProperty.mock.calls[0];
      expect(call[2].length).toBeLessThanOrEqual(36);
    });
  });

  describe('notification events', () => {
    it('notificationTypeToggled with enabled=true passes "true" string', () => {
      Analytics.notificationTypeToggled('race', true);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'notification_type_toggled', {
        type: 'race',
        enabled: 'true',
      });
    });

    it('notificationTypeToggled with enabled=false passes "false" string', () => {
      Analytics.notificationTypeToggled('news', false);
      const call = logEvent.mock.calls[0][2];
      expect(call.enabled).toBe('false');
    });

    it('notificationDelivered logs type (and optional venue)', () => {
      Analytics.notificationDelivered('race', 'Donington Park');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'notification_delivered', {
        type: 'race',
        venue: 'Donington Park',
      });
    });

    it('notificationDelivered without venue omits venue key', () => {
      Analytics.notificationDelivered('news');
      const call = logEvent.mock.calls[0][2];
      expect(call).not.toHaveProperty('venue');
    });

    it('notificationOpened logs type', () => {
      Analytics.notificationOpened('results');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'notification_opened', {type: 'results'});
    });

    it('notificationOpened falls back to "unknown" when type is undefined', () => {
      Analytics.notificationOpened(undefined);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'notification_opened', {type: 'unknown'});
    });
  });

  describe('chat events', () => {
    it('chatMessageSent logs chat_message_sent', () => {
      Analytics.chatMessageSent();
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'chat_message_sent');
    });

    it('chatMessageFlagged logs chat_message_flagged', () => {
      Analytics.chatMessageFlagged();
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'chat_message_flagged');
    });
  });

  describe('ad events', () => {
    it('adImpression logs placement', () => {
      Analytics.adImpression('news_feed');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'ad_impression', {placement: 'news_feed'});
    });

    it('adClicked logs placement', () => {
      Analytics.adClicked('track_detail');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'ad_clicked', {placement: 'track_detail'});
    });
  });

  describe('search events', () => {
    it('newsSearched truncates query to 100 chars', () => {
      const query = 'q'.repeat(120);
      Analytics.newsSearched(query);
      const call = logEvent.mock.calls[0][2];
      expect(call.search_term.length).toBeLessThanOrEqual(100);
    });
  });

  describe('misc events', () => {
    it('pullToRefresh logs screen', () => {
      Analytics.pullToRefresh('News');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'pull_to_refresh', {screen: 'News'});
    });

    it('bugReportSubmitted logs category and whether diagnostics were attached', () => {
      Analytics.bugReportSubmitted('crash');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'bug_report_submitted', {category: 'crash', included_diagnostics: 'false'});
      Analytics.bugReportSubmitted('Bug', true);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'bug_report_submitted', {category: 'Bug', included_diagnostics: 'true'});
    });

    // Spoiler mode diagnostics (2026-10-10)
    it('spoilerModeAutoCleared logs whether it had already expired', () => {
      Analytics.spoilerModeAutoCleared(false);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'spoiler_mode_auto_cleared', {was_expired: 'false'});
    });

    it('notificationSuppressed logs the reason and channel', () => {
      Analytics.notificationSuppressed('news');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'notification_suppressed', {reason: 'spoiler_mode', channel: 'news'});
      Analytics.notificationSuppressed(undefined);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'notification_suppressed', {reason: 'spoiler_mode', channel: 'unknown'});
    });

    it('notificationLogCopied logs the entry count', () => {
      Analytics.notificationLogCopied(12);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'notification_log_copied', {entries: 12});
    });

    it('unitSystemChanged logs unit', () => {
      Analytics.unitSystemChanged('km');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'unit_system_changed', {unit: 'km'});
    });
  });

  describe('setAuthUser', () => {
    it('sets user ID and auth_provider property', () => {
      Analytics.setAuthUser('uid-abc', 'google.com');
      expect(setUserId).toHaveBeenCalledWith(expect.anything(), 'uid-abc');
      expect(setUserProperty).toHaveBeenCalledWith(expect.anything(), 'auth_provider', 'google.com');
    });

    it('sets auth_provider to anonymous for anonymous users', () => {
      Analytics.setAuthUser('uid-anon', 'anonymous');
      expect(setUserProperty).toHaveBeenCalledWith(expect.anything(), 'auth_provider', 'anonymous');
    });
  });

  describe('magic link failure events (2026-12-22)', () => {
    it('magicLinkErrorShown logs the error code', () => {
      Analytics.magicLinkErrorShown('auth/invalid-action-code');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'magic_link_error_shown', {error_code: 'auth/invalid-action-code'});
    });

    it('magicLinkErrorShown falls back to unknown when there is no code', () => {
      Analytics.magicLinkErrorShown(undefined);
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'magic_link_error_shown', {error_code: 'unknown'});
    });

    it('signInFailed logs method and error code', () => {
      Analytics.signInFailed('email_link', 'TypeError');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'sign_in_failed', {method: 'email_link', error_code: 'TypeError'});
    });
  });

  describe('growth/re-engagement events (2026-08-25)', () => {
    it('onboardingChoiceMade logs the choice', () => {
      Analytics.onboardingChoiceMade('learn_basics');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'onboarding_choice_made', {choice: 'learn_basics'});
    });

    it('shareNudgeShown/shareNudgeDismissed log with no params', () => {
      Analytics.shareNudgeShown();
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'share_nudge_shown');
      Analytics.shareNudgeDismissed();
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'share_nudge_dismissed');
    });

    it('donorGateShown/donorGateSkipped log with no params', () => {
      Analytics.donorGateShown();
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'donor_gate_shown');
      Analytics.donorGateSkipped();
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'donor_gate_skipped');
    });

    it('donorGateNameSaveResult logs the save status', () => {
      Analytics.donorGateNameSaveResult('taken');
      expect(logEvent).toHaveBeenCalledWith(expect.anything(), 'donor_gate_name_save_result', {status: 'taken'});
    });
  });
});
