#!/usr/bin/env python3
"""Tests for scrape_btcc_stats.py: the two table parsers, the official
snapshot it keeps in data/stats_overrides.json, its rebuild call and the
isolation of its two fetches (a wins-fetch failure used to sys.exit(1)
before titles was even tried, so a good titles update was thrown away too).
The stale-win corrections are applied by build_driver_stats.py and tested
there."""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest.mock import patch

import scrape_btcc_stats as s
from scrape_btcc_stats import parse_titles, parse_wins, update_snapshot

# Table-based markup (btcc.net moved off <p> tags before 2026-09-28) -
# Pos/Driver/Wins columns, ties included since the Pos column is discarded
# entirely by parse_wins() and can't affect the parsed result either way.
WINS_HTML = (
    "<html><body><table class=\"btcc-stats-table\"><thead>"
    "<tr><th>Pos</th><th>Driver</th><th>Wins</th></tr></thead><tbody>"
    "<tr><td>1</td><td>Jason Plato</td><td>97</td></tr>"
    "<tr><td>=8</td><td>Alain Menu</td><td>36</td></tr>"
    "</tbody></table></body></html>"
)
TITLES_HTML = (
    "<html><body><table>"
    "<tr><th>Driver</th><th>Years</th><th>Titles</th></tr>"
    "<tr><td>Jason Plato</td><td>2001</td><td>3</td></tr>"
    "</table></body></html>"
)


class TestParseWins(unittest.TestCase):
    def test_parses_table_rows_skipping_header(self):
        self.assertEqual(parse_wins(WINS_HTML), {"Jason Plato": 97, "Alain Menu": 36})


class TestParseTitles(unittest.TestCase):
    def test_parses_row_skipping_header(self):
        self.assertEqual(parse_titles(TITLES_HTML), {"Jason Plato": 3})


def overrides(wins=None, titles=None):
    return {
        "aliases": [{"name": "Daniel Rowbottom", "variants": ["Dan Rowbottom"], "source": "x"},
                    {"name": "Laurent Aïello", "variants": ["Laurent AÃ¯ello"], "source": "x"}],
        "official": {"source": {}, "retrieved": "2026-12-01",
                     "wins": dict(wins or {}), "titles": dict(titles or {}), "staleWins": []},
    }


class TestUpdateSnapshot(unittest.TestCase):
    def test_updates_wins_and_titles_and_dates_the_change(self):
        ov, changes = update_snapshot(overrides({"Jason Plato": 90}, {"Jason Plato": 2}),
                                      {"Jason Plato": 97}, {"Jason Plato": 3}, "2026-12-28")
        self.assertEqual(ov["official"]["wins"], {"Jason Plato": 97})
        self.assertEqual(ov["official"]["titles"], {"Jason Plato": 3})
        self.assertEqual(ov["official"]["retrieved"], "2026-12-28")
        self.assertEqual(len(changes), 2)

    def test_a_quiet_week_changes_nothing(self):
        ov, changes = update_snapshot(overrides({"Jason Plato": 97}, {"Jason Plato": 2}),
                                      {"Jason Plato": 97}, {"Jason Plato": 2}, "2026-12-28")
        self.assertEqual(changes, [])
        self.assertEqual(ov["official"]["retrieved"], "2026-12-01")

    def test_btcc_net_spellings_are_stored_in_the_generators_spelling(self):
        ov, _ = update_snapshot(overrides(), {"Dan Rowbottom": 5}, {"Laurent AÃ¯ello": 1}, "2026-12-28")
        self.assertEqual(ov["official"]["wins"], {"Daniel Rowbottom": 5})
        self.assertEqual(ov["official"]["titles"], {"Laurent Aïello": 1})

    def test_a_driver_missing_from_the_page_keeps_their_figure(self):
        ov, _ = update_snapshot(overrides({"Jason Plato": 97, "Andy Rouse": 60}), {"Jason Plato": 97}, {},
                                "2026-12-28")
        self.assertEqual(ov["official"]["wins"], {"Jason Plato": 97, "Andy Rouse": 60})

    def test_sorted_by_count_then_name(self):
        ov, _ = update_snapshot(overrides(), {"Yvan Muller": 36, "Alain Menu": 36, "Jason Plato": 97}, {},
                                "2026-12-28")
        self.assertEqual(list(ov["official"]["wins"]), ["Jason Plato", "Alain Menu", "Yvan Muller"])

    def test_stale_values_are_stored_as_btcc_net_shows_them(self):
        # The generator corrects them (staleWins); the snapshot stays btcc.net's.
        ov, _ = update_snapshot(overrides(), {"Dan Cammish": 18}, {}, "2026-12-28")
        self.assertEqual(ov["official"]["wins"], {"Dan Cammish": 18})


class TestMainIsolation(unittest.TestCase):
    """Regression coverage for the isolation fix itself - previously a
    wins-fetch failure prevented titles from ever being attempted at all."""

    def _run_main_with(self, wins_return=None, titles_return=None):
        with tempfile.TemporaryDirectory() as tmp:
            path = Path(tmp) / "stats_overrides.json"
            path.write_text(json.dumps(overrides({"Jason Plato": 90}, {"Jason Plato": 2})))

            def fake_fetch(url, **kwargs):
                return wins_return if url == s.WINS_URL else titles_return

            with patch.object(s, "OVERRIDES", path), \
                 patch.object(sys, "argv", ["scrape_btcc_stats.py"]), \
                 patch.object(s.build_driver_stats, "main", return_value=0) as build, \
                 patch("scrape_btcc_stats.fetch_via_scrapfly", side_effect=fake_fetch) as mock_fetch:
                with self.assertRaises(SystemExit) as done:
                    s.main()
            self.assertEqual(done.exception.code, 0)
            build.assert_called_once_with([])
            return json.loads(path.read_text())["official"], mock_fetch

    def test_titles_still_applied_when_wins_fetch_fails(self):
        official, _ = self._run_main_with(wins_return=None, titles_return=TITLES_HTML)
        self.assertEqual(official["titles"]["Jason Plato"], 3)   # titles update landed
        self.assertEqual(official["wins"]["Jason Plato"], 90)    # wins untouched, not zeroed

    def test_both_fetches_attempted_even_if_first_fails(self):
        # Confirms titles is still fetched (not skipped) after a wins failure.
        _, mock_fetch = self._run_main_with(wins_return=None, titles_return=TITLES_HTML)
        self.assertEqual([c.args[0] for c in mock_fetch.call_args_list], [s.WINS_URL, s.TITLES_URL])

    def test_exits_nonzero_when_both_fetches_fail(self):
        with patch("scrape_btcc_stats.fetch_via_scrapfly", return_value=None), \
             patch.object(sys, "argv", ["scrape_btcc_stats.py"]):
            with self.assertRaises(SystemExit) as ctx:
                s.main()
        self.assertNotEqual(ctx.exception.code, 0)

    def test_titles_referer_is_the_wins_url(self):
        _, mock_fetch = self._run_main_with(wins_return=WINS_HTML, titles_return=TITLES_HTML)
        titles_call = next(c for c in mock_fetch.call_args_list if c.args[0] == s.TITLES_URL)
        self.assertEqual(titles_call.kwargs.get("referer"), s.WINS_URL)


if __name__ == "__main__":
    unittest.main()
