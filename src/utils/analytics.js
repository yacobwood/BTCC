import {getAnalytics, logEvent, setUserId, setUserProperty} from '@react-native-firebase/analytics';

let _fa = null;
const fa = () => { if (!_fa) _fa = getAnalytics(); return _fa; };

export const Analytics = {
  screen: (name, extra) => logEvent(fa(), 'screen_view', {screen_name: name, firebase_screen_class: name.split(':')[0], ...extra}),

  articleClicked: (title, position, source, trafficSource = 'organic', publishDate) => logEvent(fa(),'select_content', {content_type: 'article', item_id: title?.substring(0, 100) || '', position, ...(source ? {source} : {}), traffic_source: trafficSource, ...(publishDate ? {publish_date: publishDate} : {})}),
  articleShared: (title) => logEvent(fa(),'share', {content_type: 'article', item_id: title?.substring(0, 100) || ''}),
  // Generic share event for any new share call site - keeps every future
  // "share" firing under the same GA4 standard event name/shape articleShared
  // already established, instead of each screen improvising its own (which is
  // how driver/track sharing drifted - see 2026-08-25 growth report).
  contentShared: (contentType, itemId) => logEvent(fa(),'share', {content_type: contentType, item_id: (itemId ?? '').toString().substring(0, 100)}),
  shareNudgeShown: () => logEvent(fa(),'share_nudge_shown'),
  shareNudgeDismissed: () => logEvent(fa(),'share_nudge_dismissed'),
  articleScrollDepth: (title, depth) => logEvent(fa(),'article_scroll_depth', {item_name: title?.substring(0, 100), depth_percent: depth}),
  articleExternalLinkClicked: (title, url) => logEvent(fa(),'article_external_link_clicked', {item_name: title?.substring(0, 100), url: url?.substring(0, 100)}),
  // Tapping an inline body image (e.g. a btcc-gallery thumbnail) opens it
  // full-screen in PhotoLightbox. photo_count is how many images the article
  // body holds in total, so "opened 1 of 5" can be told apart from a
  // single-image article.
  articleImageOpened: (title, photoIndex, photoCount) => logEvent(fa(),'article_image_opened', {item_name: title?.substring(0, 100), photo_index: photoIndex, photo_count: photoCount}),
  articleImageClosed: (title, photoIndex) => logEvent(fa(),'article_image_closed', {item_name: title?.substring(0, 100), photo_index: photoIndex}),
  // error_code is coarse by necessity: fetchArticleBySlug's own internal try/catch
  // (and fetchArticlesIndex/fetchArticlesPage/fetchJson beneath it) always resolves
  // to null rather than rethrowing, so "not yet mirrored" and "network/DNS failure"
  // are indistinguishable by the time this fires - see the 2026-08-13 cold-start
  // investigation. Good enough to tell how often/which slugs fail without needing
  // an adb logcat session to even notice; a real error_code would need that whole
  // chain to stop swallowing its underlying error first.
  articleLoadFailed: (slug, errorCode) => logEvent(fa(),'article_load_failed', {item_id: slug?.substring(0, 100) || '', error_code: errorCode || 'unknown'}),

  // Read-aloud (entry/action/success/failure/exit): Started on first tap,
  // Paused/Resumed for the toggle mid-playback, Completed when every chunk
  // finishes naturally, Stopped for a manual stop or leaving the screen
  // before it finished, Failed if the native TTS engine itself errors.
  articleListenStarted: (title) => logEvent(fa(),'article_listen_started', {item_name: title?.substring(0, 100)}),
  articleListenPaused: (title) => logEvent(fa(),'article_listen_paused', {item_name: title?.substring(0, 100)}),
  articleListenResumed: (title) => logEvent(fa(),'article_listen_resumed', {item_name: title?.substring(0, 100)}),
  articleListenCompleted: (title) => logEvent(fa(),'article_listen_completed', {item_name: title?.substring(0, 100)}),
  articleListenStopped: (title) => logEvent(fa(),'article_listen_stopped', {item_name: title?.substring(0, 100)}),
  articleListenFailed: (title) => logEvent(fa(),'article_listen_failed', {item_name: title?.substring(0, 100)}),

  trackDetailViewed: (round, venue) => logEvent(fa(),'track_detail_viewed', {round, venue}),
  raceClicked: (round, venue) => logEvent(fa(),'race_clicked', {round, venue}),
  liveTimingOpened: (venue) => logEvent(fa(),'live_timing_opened', {venue}),
  raceVideoOpened: (round, label) => logEvent(fa(),'race_video_opened', {round, video_label: label}),
  fullTimetableExpanded: (venue) => logEvent(fa(),'full_timetable_expanded', {venue}),
  fullTimetableCollapsed: (venue) => logEvent(fa(),'full_timetable_collapsed', {venue}),
  weatherDetailExpanded: (venue) => logEvent(fa(),'weather_detail_expanded', {venue}),
  weatherDetailCollapsed: (venue) => logEvent(fa(),'weather_detail_collapsed', {venue}),

  resultsYearChanged: (year) => logEvent(fa(),'results_year_changed', {year}),
  resultsTabChanged: (year, tab) => logEvent(fa(),'results_tab_changed', {year, tab}),
  resultsChampionshipChanged: (year, championship) => logEvent(fa(), 'results_championship_changed', {year, championship}),
  roundResultsViewed: (year, round) => logEvent(fa(),'round_results_viewed', {year, round}),

  galleryAlbumOpen: (year, albumSlug) => logEvent(fa(),'gallery_album_open', {year, album_slug: albumSlug}),
  galleryAlbumViewed: (year, albumSlug) => logEvent(fa(),'gallery_album_viewed', {year, album_slug: albumSlug}),
  galleryIndexLoadFailed: (year, errorCode) => logEvent(fa(),'gallery_index_load_failed', {year, error_code: errorCode || 'unknown'}),
  galleryAlbumLoadFailed: (year, albumSlug, errorCode) => logEvent(fa(),'gallery_album_load_failed', {year, album_slug: albumSlug, error_code: errorCode || 'unknown'}),
  galleryPhotoView: (year, albumSlug, photoIndex) => logEvent(fa(),'gallery_photo_view', {year, album_slug: albumSlug, photo_index: photoIndex}),
  galleryLightboxClosed: (year, albumSlug, photoIndex) => logEvent(fa(),'gallery_lightbox_closed', {year, album_slug: albumSlug, photo_index: photoIndex}),

  shortsViewed: (count) => logEvent(fa(),'shorts_viewed', {count}),
  shortOpened: (videoId) => logEvent(fa(),'short_opened', {video_id: videoId}),
  shortsLoadFailed: (errorCode) => logEvent(fa(),'shorts_load_failed', {error_code: errorCode || 'unknown'}),

  // source/driverType are optional so the Grid tab's original call keeps its
  // payload: source = where the tap came from (records, standings, stats),
  // driverType = 'current' or 'former' (former = driver_careers.json profile).
  driverClicked: (name, source, driverType) => logEvent(fa(),'driver_clicked', {driver_name: name, ...(source ? {source} : {}), ...(driverType ? {driver_type: driverType} : {})}),
  // A drivers/:slug deep link that matches neither the current grid nor any
  // former driver (bad or out-of-date share link).
  driverProfileNotFound: (slug) => logEvent(fa(),'driver_profile_not_found', {item_id: (slug ?? '').toString().substring(0, 100), error_code: 'no_match'}),
  // Exit from a driver profile, with time spent on it.
  driverProfileClosed: (name, driverType, seconds) => logEvent(fa(),'driver_profile_closed', {driver_name: name, driver_type: driverType, engagement_seconds: seconds}),
  // All drivers screen (Grid header). A search logs once typing pauses: GA4's
  // standard search event with the result count. driver_search_no_results
  // replaces it when nothing matches. The exit carries time on screen, whether the user
  // searched and how many profiles they opened from the list.
  driverSearched: (query, resultCount) => logEvent(fa(),'search', {search_term: query?.substring(0, 100), content_type: 'driver', result_count: resultCount}),
  driverSearchNoResults: (query) => logEvent(fa(),'driver_search_no_results', {search_term: query?.substring(0, 100), error_code: 'no_match'}),
  allDriversClosed: (seconds, searched, profilesOpened) => logEvent(fa(),'all_drivers_closed', {engagement_seconds: seconds, searched: searched ? 'true' : 'false', profiles_opened: profilesOpened}),
  teamClicked: (name) => logEvent(fa(),'team_clicked', {team_name: name}),
  favouriteToggled: (name, added) => logEvent(fa(),'favourite_toggled', {driver_name: name, action: added ? 'added' : 'removed'}),
  setFavouriteDriverProperty: (name) => setUserProperty(fa(),'favourite_driver', name?.substring(0, 36)),
  // Which driver stats source the app reads: 'single' (driver_stats.json) or
  // 'legacy' (the driver_stats_legacy flag is on).
  setDriverStatsSource: (source) => setUserProperty(fa(),'driver_stats_source', source),
  // driver_stats.json could not be fetched (or came back without drivers), so
  // the copy bundled with the build is showing. Logged once a session.
  driverStatsFallback: (errorCode) => logEvent(fa(),'driver_stats_fallback', {error_code: errorCode || 'unknown'}),
  setAuthUser: (uid, provider) => {
    setUserId(fa(), uid).catch(() => {});
    setUserProperty(fa(), 'auth_provider', provider).catch(() => {});
  },

  gridTabSwitched: (tab) => logEvent(fa(),'grid_tab_switched', {tab}),
  penaltiesShown: (round, session, count) => logEvent(fa(),'penalties_shown', {round, session, count}),
  penaltyDocumentOpened: (round, session) => logEvent(fa(),'penalty_document_opened', {round, session}),
  penaltyDocumentOpenFailed: (round, session, errorCode) => logEvent(fa(),'penalty_document_open_failed', {round, session, error_code: errorCode || 'unknown'}),
  speedTrapShown: (round, session, trapLabel, driverCount) => logEvent(fa(),'speed_trap_shown', {round, session, trap: trapLabel, driver_count: driverCount}),
  perfectLapShown: (round, session, driverCount) => logEvent(fa(),'perfect_lap_shown', {round, session, driver_count: driverCount}),
  lapChartShown: (round, session, driverCount, lapCount) => logEvent(fa(),'lap_chart_shown', {round, session, driver_count: driverCount, lap_count: lapCount}),
  conditionsShown: (round, session) => logEvent(fa(),'conditions_shown', {round, session}),
  // Session analysis file (data/analysis/...): lap times, tyres, top speeds, session stats
  sessionAnalysisLoaded: (round, session) => logEvent(fa(),'session_analysis_loaded', {round, session}),
  sessionAnalysisLoadFailed: (round, session, errorCode) => logEvent(fa(),'session_analysis_load_failed', {round, session, error_code: errorCode || 'unknown'}),
  sessionAnalysisRetried: (round, session) => logEvent(fa(),'session_analysis_retried', {round, session}),
  lapTimesShown: (round, session, driverCount, lapCount) => logEvent(fa(),'lap_times_shown', {round, session, driver_count: driverCount, lap_count: lapCount}),
  lapTimesDriverToggled: (round, session, driver, visible) => logEvent(fa(),'lap_times_driver_toggled', {round, session, driver_name: driver, visible: visible ? 'true' : 'false'}),
  lapTimesDriverExpanded: (round, session, driver) => logEvent(fa(),'lap_times_driver_expanded', {round, session, driver_name: driver}),
  lapTimesDriverCollapsed: (round, session, driver) => logEvent(fa(),'lap_times_driver_collapsed', {round, session, driver_name: driver}),
  tyresShown: (round, session, driverCount) => logEvent(fa(),'tyres_shown', {round, session, driver_count: driverCount}),
  topSpeedsShown: (round, session, trapLabel, driverCount) => logEvent(fa(),'top_speeds_shown', {round, session, trap: trapLabel, driver_count: driverCount}),
  sessionStatsShown: (round, session) => logEvent(fa(),'session_stats_shown', {round, session}),
  leaderboardShown: (round, session, driverCount) => logEvent(fa(),'leaderboard_shown', {round, session, driver_count: driverCount}),
  sessionAnalysisTabChanged: (round, session, tabKey, source = 'arrow') => logEvent(fa(),'session_analysis_tab_changed', {round, session, tab: tabKey, source}),
  sessionAnalysisMenuOpened: (round, session, tabCount) => logEvent(fa(),'session_analysis_menu_opened', {round, session, tab_count: tabCount}),
  newsSearched: (query) => logEvent(fa(),'search', {search_term: query?.substring(0, 100)}),
  searchOpened: () => logEvent(fa(),'search_opened'),
  searchClosed: () => logEvent(fa(),'search_closed'),

  infoPageViewed: (pageId) => logEvent(fa(),'info_page_viewed', {page_id: pageId}),
  moreItemClicked: (item) => logEvent(fa(),'more_item_clicked', {item}),
  merchStoreClicked: (teamName, storeName) => logEvent(fa(),'merch_store_clicked', {team_name: teamName, ...(storeName ? {store_name: storeName} : {})}),

  // choice: 'allow' | 'skip' | 'learn_basics' - the first-launch onboarding dialog's outcome
  onboardingChoiceMade: (choice) => logEvent(fa(),'onboarding_choice_made', {choice}),
  notificationTypeToggled: (type, enabled) => logEvent(fa(),'notification_type_toggled', {type, enabled: enabled ? 'true' : 'false'}),
  // Spoiler mode diagnostics (2026-10-10). Manual on/off is already
  // notification_type_toggled {type: 'spoilerFree'} above. These cover the
  // automatic clear on app open and every push the display gate drops, so
  // aggregate counts confirm spoiler mode is actually blocking pushes without
  // any per-user data.
  spoilerModeAutoCleared: (wasExpired) => logEvent(fa(),'spoiler_mode_auto_cleared', {was_expired: wasExpired ? 'true' : 'false'}),
  notificationSuppressed: (channel) => logEvent(fa(),'notification_suppressed', {reason: 'spoiler_mode', channel: channel || 'unknown'}),
  notificationLogCopied: (entries) => logEvent(fa(),'notification_log_copied', {entries}),
  unitSystemChanged: (unit) => logEvent(fa(),'unit_system_changed', {unit}),
  timeFormatChanged: (format) => logEvent(fa(),'time_format_changed', {format}),

  signInModalOpened: () => logEvent(fa(), 'sign_in_modal_opened'),
  magicLinkRequested: () => logEvent(fa(), 'magic_link_requested'),
  magicLinkSent: () => logEvent(fa(), 'magic_link_sent'),
  magicLinkFailed: (errorCode) => logEvent(fa(), 'magic_link_failed', {error_code: errorCode || 'unknown'}),
  // A tapped link failed to complete and Settings showed the reason (sign_in_failed has the raw failure).
  magicLinkErrorShown: (errorCode) => logEvent(fa(), 'magic_link_error_shown', {error_code: errorCode || 'unknown'}),
  signInCompleted: (method) => logEvent(fa(), 'login', {method}),
  signInFailed: (method, errorCode) => logEvent(fa(), 'sign_in_failed', {method, error_code: errorCode || 'unknown'}),
  signedOut: () => logEvent(fa(), 'sign_out'),

  bugReportSubmitted: (category, includedDiagnostics = false) => logEvent(fa(),'bug_report_submitted', {category, included_diagnostics: includedDiagnostics ? 'true' : 'false'}),

  roadmapVoted: (itemId) => logEvent(fa(),'roadmap_voted', {item_id: itemId}),
  roadmapIdeaSubmitted: () => logEvent(fa(),'roadmap_idea_submitted'),

  pullToRefresh: (screen) => logEvent(fa(),'pull_to_refresh', {screen}),
  retryClicked: (screen) => logEvent(fa(),'retry_clicked', {screen}),
  scrollToTop: (screen) => logEvent(fa(),'scroll_to_top', {screen}),
  navItemClicked: (label) => logEvent(fa(),'nav_item_clicked', {label}),

  notificationDelivered: (type, venue) => logEvent(fa(),'notification_delivered', {type, ...(venue ? {venue} : {})}),
  notificationOpened: (type) => logEvent(fa(),'notification_opened', {type: type || 'unknown'}),

  chatMessageSent: () => logEvent(fa(),'chat_message_sent'),
  chatMessageFlagged: () => logEvent(fa(),'chat_message_flagged'),
  chatMentionSuggestionSelected: () => logEvent(fa(),'chat_mention_suggestion_selected'),

  donorGateShown: () => logEvent(fa(),'donor_gate_shown'),
  // status: 'ok' | 'invalid' | 'taken' | 'error' - saveChatDisplayName's own result
  donorGateNameSaveResult: (status) => logEvent(fa(),'donor_gate_name_save_result', {status}),
  donorGateSkipped: () => logEvent(fa(),'donor_gate_skipped'),

  adImpression: (placement) => logEvent(fa(),'ad_impression', {placement}),
  adClicked: (placement) => logEvent(fa(),'ad_clicked', {placement}),
};
