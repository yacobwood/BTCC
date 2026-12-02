// Season helpers for screens that need to know which BTCC season the app is
// facing, or which race weekend format a season's results follow.

// Today as YYYY-MM-DD (UTC), the same shape as calendar startDate/endDate.
// Its own export so tests can pin the date.
export function todayIso() {
  return new Date().toISOString().split('T')[0];
}

// True once every round of a season's calendar has finished (the offseason).
// An empty calendar is never "over", so a missing file can't skip a season.
export function isSeasonOver(calendar, today = todayIso()) {
  const rounds = calendar?.rounds || [];
  return rounds.length > 0 && rounds.every(r => r.endDate && r.endDate < today);
}

// The season the Calendar tab opens on: the current one while it runs, then
// the next one from the day after its final round, so the offseason shows
// the new season's dates and countdown rather than a finished year.
export function defaultCalendarYear(calendar, today = todayIso()) {
  return isSeasonOver(calendar, today) ? calendar.season + 1 : calendar.season;
}

// Race weekend format facts the results UI depends on.
// 2027 comes from the official btcc.net "Format changes for 2027 BTCC"
// announcement (2026-11-09): the Race 3 reverse-grid draw covers 10th to
// 16th (2026: 6th to 12th) and qualifying is one all-cars session, so there
// are no qualifying groups to preview. The 2027 Sporting Regulations were not
// published at the time of writing - re-check both against them once out.
// reversalInitial is where the Predicted R3 Grid explorer's stepper starts.
export function seasonFormat(year) {
  if (year >= 2027) {
    return {reversalMin: 10, reversalMax: 16, reversalInitial: 13, qualifyingGroups: false};
  }
  return {reversalMin: 6, reversalMax: 12, reversalInitial: 8, qualifyingGroups: true};
}
