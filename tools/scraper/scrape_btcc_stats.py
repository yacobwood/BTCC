#!/usr/bin/env python3
"""
BTCC Official Statistics Scraper

Fetches all-time wins and championship counts from btcc.net into the
"official" snapshot of data/stats_overrides.json, then runs
build_driver_stats.py so every stats file (records.json among them) picks
them up. Runs weekly via GitHub Actions: the Wins and Titles tabs on the
Records screen show these official numbers.

Sources:
  https://btcc.net/history/statistics/drivers/  (wins per driver)
  https://btcc.net/history/champions/btcc-titles/  (championship counts)

btcc.net spellings are stored in the generator's spelling (the aliases in
stats_overrides.json). Win counts btcc.net has not caught up with stay as
btcc.net shows them: the overrides' staleWins entries correct them at build
time, only while btcc.net still shows the stale value.

Usage:
    python scrape_btcc_stats.py [--dry-run]
"""

import argparse
import datetime
import json
import sys
from html.parser import HTMLParser
from pathlib import Path

from scrapfly_fallback import fetch_via_scrapfly

import build_driver_stats

WINS_URL   = "https://btcc.net/history/statistics/drivers/"
TITLES_URL = "https://btcc.net/history/champions/btcc-titles/"
DATA_DIR   = Path(__file__).resolve().parent.parent.parent / "data"
OVERRIDES  = DATA_DIR / "stats_overrides.json"

# ── HTML helpers ─────────────────────────────────────────────────────────────

class _TableParser(HTMLParser):
    """Minimal SAX-style parser that extracts rows from the first <table>."""

    def __init__(self):
        super().__init__()
        self.in_table = False
        self.in_cell  = False
        self.rows: list[list[str]] = []
        self._current_row: list[str] = []
        self._current_cell = ""

    def handle_starttag(self, tag, attrs):
        if tag == "table" and not self.in_table:
            self.in_table = True
        elif self.in_table and tag in ("td", "th"):
            self.in_cell = True
            self._current_cell = ""
        elif self.in_table and tag == "tr":
            self._current_row = []

    def handle_endtag(self, tag):
        if tag == "table":
            self.in_table = False
        elif self.in_table and tag in ("td", "th"):
            self.in_cell = False
            self._current_row.append(self._current_cell.strip())
        elif self.in_table and tag == "tr":
            if self._current_row:
                self.rows.append(self._current_row)
            self._current_row = []

    def handle_data(self, data):
        if self.in_cell:
            self._current_cell += data


# ── Parsers ───────────────────────────────────────────────────────────────────

def parse_wins(html: str) -> dict[str, int]:
    """Return {driver_name: win_count} from the drivers wins page.

    Was a <p>-tag/regex scrape ("1. Jason Plato, 97") until btcc.net moved
    this page to a real <table class="btcc-stats-table"> (Pos/Driver/Wins
    columns) sometime before 2026-09-28, which broke it outright (0 rows
    parsed - confirmed via a temporary CI debug dump, no <p> tags left in
    the fetched HTML at all). Now shares _TableParser with parse_titles()
    below - same "grab the first <table>" approach, already proven to work
    against this site's markup.
    """
    parser = _TableParser()
    parser.feed(html)
    wins = {}
    for row in parser.rows:
        if len(row) < 3:
            continue
        name = row[1].strip()
        try:
            count = int(row[2].strip())
        except ValueError:
            continue
        if name and name.lower() != "driver":
            wins[name] = count
    return wins


def parse_titles(html: str) -> dict[str, int]:
    """Return {driver_name: title_count} from the champions/btcc-titles page."""
    parser = _TableParser()
    parser.feed(html)
    titles = {}
    for row in parser.rows:
        if len(row) < 3:
            continue
        name = row[0].strip().replace("\xa0", "").strip()
        try:
            count = int(row[2].strip())
        except ValueError:
            continue
        if name and name.lower() != "driver":
            titles[name] = count
    return titles


# ── Snapshot update logic ─────────────────────────────────────────────────────

def canonical_names(aliases: list[dict]):
    """A function giving the generator's spelling of a btcc.net name."""
    canon = {}
    for a in aliases:
        for v in [a["name"], *a["variants"]]:
            canon[build_driver_stats.name_key(v)] = a["name"]
    return lambda name: canon.get(build_driver_stats.name_key(name), name.strip())


def merge_counts(current: dict[str, int], fetched: dict[str, int], canonical, label: str):
    """Fold one fetched btcc.net table into the snapshot. A driver missing
    from the page keeps the figure held, so a page that renders part of its
    table can never drop anyone. Sorted by count, then name.
    Returns (counts, change_log)."""
    merged = dict(current)
    changes = []
    for name, n in fetched.items():
        ours = canonical(name)
        if ours not in merged:
            changes.append(f"added ({label})  {ours}: {n}")
        elif merged[ours] != n:
            changes.append(f"{label}  {ours}: {merged[ours]} -> {n}")
        merged[ours] = n
    return dict(sorted(merged.items(), key=lambda kv: (-kv[1], kv[0]))), changes


def update_snapshot(overrides: dict, wins: dict[str, int], titles: dict[str, int], today: str):
    """Apply fetched wins and titles to overrides["official"]. retrieved
    moves to today only when a figure changed, so a quiet week writes
    nothing. Returns (overrides, change_log)."""
    official = overrides["official"]
    canonical = canonical_names(overrides.get("aliases", []))
    official["wins"], win_changes = merge_counts(official["wins"], wins, canonical, "wins")
    official["titles"], title_changes = merge_counts(official["titles"], titles, canonical, "titles")
    changes = win_changes + title_changes
    if changes:
        official["retrieved"] = today
    return overrides, changes


# ── Entry point ───────────────────────────────────────────────────────────────

def main():
    ap = argparse.ArgumentParser()
    ap.add_argument("--dry-run", action="store_true", help="Print changes without writing")
    args = ap.parse_args()

    # Each fetch isolated in its own check - previously a wins-fetch failure
    # sys.exit(1)'d before even attempting titles, so one side being briefly
    # blocked threw away an otherwise-successful update to the other.
    print("Fetching wins from btcc.net...")
    wins_html = fetch_via_scrapfly(WINS_URL, render_js=True, label="wins")
    if wins_html is None:
        print("ERROR: could not fetch wins (Scrapfly fetch failed)", file=sys.stderr)

    print("Fetching titles from btcc.net...")
    # referer=WINS_URL: less proven than scrape_articles.py's listing->article
    # referer fix (these are sibling /history/... pages, not a card-click
    # relationship) - included because it's cheap and plausible, not because
    # it's been confirmed to matter.
    titles_html = fetch_via_scrapfly(TITLES_URL, referer=WINS_URL, render_js=True, label="titles")
    if titles_html is None:
        print("ERROR: could not fetch titles (Scrapfly fetch failed)", file=sys.stderr)

    if wins_html is None and titles_html is None:
        sys.exit(1)  # both fetches failed outright - nothing to do

    wins   = parse_wins(wins_html) if wins_html else {}
    titles = parse_titles(titles_html) if titles_html else {}
    print(f"  Parsed {len(wins)} drivers with wins, {len(titles)} with titles")

    # A page that fetched successfully but parsed to zero rows usually means
    # its structure changed (still worth failing loudly on) - distinct from a
    # genuine fetch failure on the *other* side, which is no longer fatal by
    # itself now that the two fetches are isolated above.
    if (wins_html is not None and not wins) or (titles_html is not None and not titles):
        print("ERROR: fetched a page but parsed no rows - structure may have changed", file=sys.stderr)
        sys.exit(1)

    overrides = json.loads(OVERRIDES.read_text(encoding="utf-8"))
    today = datetime.date.today().isoformat()
    overrides, changes = update_snapshot(overrides, wins, titles, today)

    print(f"\n{len(changes)} change(s):" if changes else "No changes to the official figures.")
    for c in changes:
        print(" ", c)

    if args.dry_run:
        print("\n[dry-run] nothing written.")
        return

    if changes:
        OVERRIDES.write_text(json.dumps(overrides, indent=2, ensure_ascii=False) + "\n", encoding="utf-8")
        print(f"Wrote {OVERRIDES}")
    # Always rebuild: it also picks up any other input that changed since
    # the last build (a new driver on the grid, say).
    sys.exit(build_driver_stats.main([]))


if __name__ == "__main__":
    main()
