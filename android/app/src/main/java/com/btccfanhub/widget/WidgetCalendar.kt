package com.btccfanhub.widget

import org.json.JSONObject
import java.time.LocalDate

/**
 * Calendar source for every widget. calendar.json holds the current season, so
 * once its final round ended each widget found no upcoming round and showed a
 * blank "--" for the whole offseason. When calendar.json has nothing left to
 * run, the next season's calendar{season+1}.json is used instead (e.g.
 * calendar2027.json after the 2026 finale), so the widgets count down to the
 * new season's opener. Mirrors defaultCalendarYear() in src/utils/season.js.
 */
object WidgetCalendar {
    private const val BASE = "https://raw.githubusercontent.com/yacobwood/BTCC/main/data/"

    // The next-season fetch only runs in the offseason, after calendar.json
    // already used up to FETCH_DEADLINE_MS, so it gets a shorter deadline to keep
    // both inside WidgetHttp.UPDATE_DEADLINE_MS.
    private const val NEXT_SEASON_DEADLINE_MS = 3_000L

    /**
     * Returns the calendar JSON text that still has a round to run. Throws like
     * WidgetHttp.fetchText when calendar.json itself can't be fetched, so each
     * caller keeps its own cached fallback. Any problem with the next-season
     * file just falls back to calendar.json.
     */
    suspend fun fetchUpcomingCalendarText(): String {
        val current = WidgetHttp.fetchText(BASE + "calendar.json")
        if (hasUpcomingRound(current)) return current
        val season = try { JSONObject(current).optInt("season", 0) } catch (_: Exception) { 0 }
        if (season == 0) return current
        val next = try {
            WidgetHttp.fetchText("${BASE}calendar${season + 1}.json", NEXT_SEASON_DEADLINE_MS)
        } catch (_: Exception) { null }
        return if (next != null && hasUpcomingRound(next)) next else current
    }

    fun hasUpcomingRound(json: String, today: LocalDate = LocalDate.now()): Boolean = try {
        val rounds = JSONObject(json).optJSONArray("rounds")
        rounds != null && (0 until rounds.length()).any {
            LocalDate.parse(rounds.getJSONObject(it).optString("endDate")) >= today
        }
    } catch (_: Exception) { false }
}
