#!/usr/bin/env python3
"""
BTCC Calendar Scraper — race schedule from btcc.net/calendar/.
Parses round order, venue names, and date ranges, then merges them into the
calendar file for whichever season the page is showing (updating only dates and
venues; keeps track guides, images, etc.): data/calendar.json for its own
`season`, or data/calendar{YEAR}.json for the next one.

btcc.net shows dates as "10 Apr" with no year and switches to next season's
calendar soon after a finale. Stamping the clock's year onto those dates is how
the 2027 calendar ended up in the 2026 calendar.json on 2026-11-23 (every date
and the round 7/8 venues overwritten). The year is now detected from the dates
themselves - see detect_season_year().

Usage:
    python scrape_calendar.py [--season YEAR] [--dry-run]
"""

from __future__ import annotations

import argparse
import importlib.util
import json
import re
import sys
from datetime import date
from pathlib import Path

from scrapfly_fallback import fetch_via_scrapfly

CALENDAR_URL = "https://btcc.net/calendar/"
DATA_DIR = Path(__file__).resolve().parent.parent.parent / "data"
CALENDAR_JSON = DATA_DIR / "calendar.json"
SCHEDULE_JSON = DATA_DIR / "calendar_schedule.json"

MONTH = {
    "jan": "01", "feb": "02", "mar": "03", "apr": "04", "may": "05", "jun": "06",
    "jul": "07", "aug": "08", "sep": "09", "oct": "10", "nov": "11", "dec": "12",
}


def parse_date_range(text: str, year: int) -> tuple[str, str] | None:
    """Parse e.g. "18 Apr-19 Apr" or "18 Apr - 19 Apr" into (startDate, endDate) as ISO."""
    text = text.strip()
    m = re.match(r"(\d{1,2})\s*([A-Za-z]{3,4})\s*[-–]\s*(\d{1,2})\s*([A-Za-z]{3,4})", text)
    if not m:
        return None
    d1, mon1, d2, mon2 = m.groups()
    mon1 = mon1.lower()[:3]
    mon2 = mon2.lower()[:3]
    m1 = MONTH.get(mon1)
    m2 = MONTH.get(mon2)
    if not m1 or not m2:
        return None
    return (
        f"{year}-{m1}-{int(d1):02d}",
        f"{year}-{m2}-{int(d2):02d}",
    )


def scrape_calendar(year: int) -> list[dict] | None:
    """Fetch btcc.net/calendar/ and return list of {round, venue, startDate, endDate}, or None on fetch failure."""
    print(f"Fetching {CALENDAR_URL} …")
    html = fetch_via_scrapfly(CALENDAR_URL, render_js=True, label="calendar")
    if html is None:
        print("ERROR: could not fetch calendar (Scrapfly fetch failed)", file=sys.stderr)
        return None

    events = []
    # Each round is an <a href="/circuit/{slug}/"> card. Dates live in two
    # bare <span> elements inside calendar-date; venue is the card's <h2>.
    # NOTE: card order in the HTML is NOT chronological (a grid/layout
    # artifact, confirmed against the live page) - sort by date below
    # rather than trusting encounter order for round numbers.
    for block_m in re.finditer(
        r'<a\b[^>]*href="/circuit/[^"]+/"[^>]*>(.*?)</a>',
        html, re.DOTALL
    ):
        content = block_m.group(1)

        # btcc.net abbreviates most months to 3 letters but September to 4 ("SEPT") - allow both.
        date_spans = re.findall(r'<span>(\d{1,2}\s+[A-Za-z]{3,4})</span>', content)
        venue_m = re.search(r'<h2>([^<]+)</h2>', content)

        if len(date_spans) >= 2 and venue_m:
            d1, d2 = date_spans[0].strip(), date_spans[1].strip()
            venue = venue_m.group(1).strip()
            parsed = parse_date_range(f"{d1}-{d2}", year)
            if parsed:
                events.append({"venue": venue, "startDate": parsed[0], "endDate": parsed[1]})

    # btcc.net can render each event's card twice (confirmed live 2026-08-24 -
    # a responsive layout puts the same card in two DOM sections, one hidden
    # by CSS depending on viewport) - collapse duplicates by (venue,
    # startDate, endDate) before assigning round numbers. Two genuinely
    # different rounds never share both the same venue and the same date
    # range, so this can't merge two real events. Without this, every round
    # doubled and merge_into_calendar() (which writes by index into a
    # fixed-length rounds list) silently overwrote rounds 2-10 with an
    # earlier round's venue/dates and dropped every later real round as
    # "no existing slot, skipped".
    seen = set()
    deduped = []
    for e in events:
        key = (e["venue"], e["startDate"], e["endDate"])
        if key in seen:
            continue
        seen.add(key)
        deduped.append(e)
    events = deduped

    events.sort(key=lambda e: e["startDate"])
    for i, e in enumerate(events, start=1):
        e["round"] = i

    return events


def with_year(schedule: list[dict], year: int) -> list[dict]:
    """Returns schedule with every date re-stamped to year."""
    return [
        {**s, "startDate": f"{year}{s['startDate'][4:]}", "endDate": f"{year}{s['endDate'][4:]}"}
        for s in schedule
    ]


def sunday_share(schedule: list[dict], year: int) -> float:
    """Fraction of rounds whose end day-month falls on a Sunday in year."""
    ends = [date(year, int(s["endDate"][5:7]), int(s["endDate"][8:10])) for s in schedule]
    return sum(d.weekday() == 6 for d in ends) / len(ends)


def detect_season_year(schedule: list[dict], candidates: list[int]) -> int | None:
    """Which candidate year the scraped (yearless) dates belong to.

    Every BTCC race weekend is Saturday-Sunday, so each round ends on a
    Sunday, and the same day-month lands on a different weekday from one
    year to the next (2027's "11 Apr" is a Sunday, 2026's a Saturday). The
    candidate that puts the end dates on Sundays is the season the page is
    showing. Allows one odd round in five; None when no candidate fits, so
    the run fails loudly for a human look instead of guessing.
    """
    best = max(candidates, key=lambda y: sunday_share(schedule, y))
    return best if sunday_share(schedule, best) >= 0.8 else None


def merge_into_calendar(schedule: list[dict], dry_run: bool, path: Path | None = None) -> None:
    """Update a calendar file's rounds with schedule (dates + venue).
    path defaults to data/calendar.json (the current season)."""
    path = path or CALENDAR_JSON
    if not path.exists():
        print(f"{path} not found — write schedule only to {SCHEDULE_JSON}", file=sys.stderr)
        DATA_DIR.mkdir(parents=True, exist_ok=True)
        with open(SCHEDULE_JSON, "w") as f:
            json.dump({"season": schedule[0]["startDate"][:4], "rounds": schedule}, f, indent=2)
        print(f"Wrote {SCHEDULE_JSON}")
        return

    with open(path) as f:
        data = json.load(f)

    rounds = data.get("rounds", [])
    if len(schedule) != len(rounds):
        # Updating by index when the counts disagree silently misassigns
        # every round from here on (confirmed live 2026-08-24: a duplicate-
        # card page bug made this scrape 20 "rounds" for a 10-round season -
        # this warning printed, the run still exited 0, and the by-index
        # merge below wrote 5 real rounds' venue/dates into the wrong slots
        # and dropped the other 5 real rounds entirely, straight to
        # production, with nobody alerted). Fail loudly instead so
        # reportScraperFailure actually fires (it's only wired to `if:
        # failure()` in scrape-calendar.yml) and no partial data gets
        # committed - a real round count change needs a human/AI look either
        # way, not a silent by-index guess.
        print(
            f"ERROR: scraped {len(schedule)} rounds, calendar has {len(rounds)} - "
            "refusing to merge by index (mismatched counts silently misassign "
            "every subsequent round). Investigate before re-running.",
            file=sys.stderr,
        )
        sys.exit(1)

    # Counts are guaranteed equal at this point (mismatch exits above), so
    # every schedule entry has a real slot in rounds - no "skipped" case.
    for i, s in enumerate(schedule):
        rounds[i]["startDate"] = s["startDate"]
        rounds[i]["endDate"] = s["endDate"]
        rounds[i]["venue"] = s["venue"]
        if "fullTimetable" in s:
            rounds[i]["fullTimetable"] = s["fullTimetable"]
        if not dry_run:
            ft_count = len(s.get("fullTimetable") or [])
            ft_str = f"  ({ft_count} timetable entries)" if ft_count else ""
            print(f"  Round {s['round']}: {s['venue']}  {s['startDate']} → {s['endDate']}{ft_str}")

    if dry_run:
        print("Dry run — no file written.")
        return

    with open(path, "w") as f:
        json.dump(data, f, indent=2)
    print(f"\nUpdated {min(len(schedule), len(rounds))} rounds in {path}")


def main():
    ap = argparse.ArgumentParser(description="Scrape the BTCC calendar into the calendar file for the season it shows")
    ap.add_argument(
        "--season", type=int, default=None,
        help="An extra candidate season. The season is always detected from the dates, "
             "out of calendar.json's season, the next one and this (the admin panel always sends one)",
    )
    ap.add_argument("--dry-run", action="store_true", help="Print updates only, do not write")
    args = ap.parse_args()

    with open(CALENDAR_JSON) as f:
        current_season = int(json.load(f)["season"])
    candidates = [current_season, current_season + 1]
    if args.season and args.season not in candidates:
        candidates.append(args.season)

    _spec = importlib.util.spec_from_file_location(
        "scrape_full_timetable",
        Path(__file__).parent / "scrape_full_timetable.py",
    )
    _ft = importlib.util.module_from_spec(_spec)
    _spec.loader.exec_module(_ft)

    # Dates are stamped with a provisional year here, then corrected below
    # once the real season is known (round order is the same either way).
    schedule = scrape_calendar(candidates[0])
    if schedule is None:
        sys.exit(1)
    if not schedule:
        print("ERROR: no calendar events parsed - page structure may have changed", file=sys.stderr)
        sys.exit(1)

    season = detect_season_year(schedule, candidates)
    if season is None:
        print(
            f"ERROR: the scraped end dates don't fall on Sundays in any of {candidates} - "
            "can't tell which season btcc.net is showing. Investigate before re-running.",
            file=sys.stderr,
        )
        sys.exit(1)
    schedule = with_year(schedule, season)
    target = CALENDAR_JSON if season == current_season else DATA_DIR / f"calendar{season}.json"
    if not target.exists():
        print(f"ERROR: btcc.net shows the {season} calendar but {target} doesn't exist - create it first.", file=sys.stderr)
        sys.exit(1)

    print(f"\nScraped {len(schedule)} rounds for {season} -> {target.name}")
    for s in schedule:
        print(f"  {s['round']}. {s['venue']}  {s['startDate']} – {s['endDate']}")

    # Circuit pages carry no year either, and they can still show last
    # season's timetable after the calendar page has moved on (2027 also
    # changes the weekend format), so timetables are only merged for the
    # current season's calendar.json.
    if target == CALENDAR_JSON:
        print("\nScraping full weekend timetables …")
        for s in schedule:
            slug = _ft.VENUE_SLUG.get(s["venue"])
            if not slug:
                continue
            entries = _ft.scrape_circuit_timetable(slug, referer=CALENDAR_URL)
            if entries:
                s["fullTimetable"] = entries
    else:
        print(f"\nSkipping weekend timetables for next season's {target.name}.")

    merge_into_calendar(schedule, args.dry_run, target)


if __name__ == "__main__":
    main()
