import {todayIso, isSeasonOver, defaultCalendarYear, seasonFormat} from '../../src/utils/season';

const CAL_2026 = {
  season: 2026,
  rounds: [
    {round: 1, startDate: '2026-04-18', endDate: '2026-04-19'},
    {round: 10, startDate: '2026-10-10', endDate: '2026-10-11'},
  ],
};

describe('todayIso', () => {
  it('returns a YYYY-MM-DD date', () => {
    expect(todayIso()).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});

describe('isSeasonOver', () => {
  it('is false before and during the season', () => {
    expect(isSeasonOver(CAL_2026, '2026-03-01')).toBe(false);
    expect(isSeasonOver(CAL_2026, '2026-07-01')).toBe(false);
  });

  it('is still false on the day of the final round', () => {
    expect(isSeasonOver(CAL_2026, '2026-10-11')).toBe(false);
  });

  it('is true from the day after the final round', () => {
    expect(isSeasonOver(CAL_2026, '2026-10-12')).toBe(true);
  });

  it('is never true for an empty or missing calendar', () => {
    expect(isSeasonOver({season: 2026, rounds: []}, '2030-01-01')).toBe(false);
    expect(isSeasonOver(null, '2030-01-01')).toBe(false);
  });
});

describe('defaultCalendarYear', () => {
  it('stays on the current season while it runs', () => {
    expect(defaultCalendarYear(CAL_2026, '2026-08-01')).toBe(2026);
  });

  it('moves to next season after the finale', () => {
    expect(defaultCalendarYear(CAL_2026, '2026-11-27')).toBe(2027);
  });
});

describe('seasonFormat', () => {
  it('keeps the 6-12 draw and qualifying groups up to 2026', () => {
    expect(seasonFormat(2026)).toEqual({reversalMin: 6, reversalMax: 12, reversalInitial: 8, qualifyingGroups: true});
    expect(seasonFormat(2024)).toEqual(seasonFormat(2026));
  });

  it('uses the 10-16 draw and no qualifying groups from 2027', () => {
    expect(seasonFormat(2027)).toEqual({reversalMin: 10, reversalMax: 16, reversalInitial: 13, qualifyingGroups: false});
  });

  it('treats a missing year as the 2026 format', () => {
    expect(seasonFormat(undefined)).toEqual(seasonFormat(2026));
  });
});
