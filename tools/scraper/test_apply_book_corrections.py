"""
Tests for apply_book_corrections.py: the hand-read corrections stay in the
committed season files. A later scrape or hand edit that reverts one fails
here before the stats generator counts the old value again.

Run with:
    python -m pytest tools/scraper/test_apply_book_corrections.py -v
"""
import json
import pathlib
import sys
import unittest

sys.path.insert(0, str(pathlib.Path(__file__).parent))

import apply_book_corrections as abc  # noqa: E402

SEASONS = pathlib.Path(__file__).resolve().parents[2] / "src" / "assets" / "data"


def season(year):
    return json.loads((SEASONS / f"season_{year}.json").read_text(encoding="utf-8"))


def race_rows(year, rnd, label):
    d = season(year)
    rd = next(r for r in d["rounds"] if r["round"] == rnd)
    return next(x for x in rd["races"] if x["label"] == label)["results"]


def row_for(rows, name, year):
    who = abc.person(name, year)
    return next((x for x in rows if abc.person(x["driver"], year) == who), None)


class TestCommittedCorrections(unittest.TestCase):

    def test_added_rows_are_in_the_season_files(self):
        for (year, rnd, label), specs in abc.ADDED_ROWS.items():
            rows = race_rows(year, rnd, label)
            for spec in specs:
                with self.subTest(year=year, round=rnd, race=label, driver=spec["name"]):
                    x = row_for(rows, spec["name"], year)
                    self.assertIsNotNone(x)
                    self.assertEqual(x["pos"], spec["pos"])
                    self.assertEqual(x.get("status"), spec.get("status"))

    def test_cars_left_out_of_a_race_are_not_starters(self):
        for (year, rnd, label), names in abc.NOT_STARTED.items():
            rows = race_rows(year, rnd, label)
            for name in names:
                with self.subTest(year=year, round=rnd, race=label, driver=name):
                    x = row_for(rows, name, year)
                    self.assertIsNotNone(x)
                    self.assertEqual((x["pos"], x.get("status"), x["laps"]), (0, "DNS", 0))

    def test_table_fixes_are_in_the_official_tables(self):
        for year, who, field, value, _ in abc.TABLE_FIXES:
            with self.subTest(year=year, driver=who, field=field):
                d = next(x for x in season(year)["drivers"] if x["name"] == who)
                self.assertEqual(d.get(field), value)

    def test_every_table_fix_cites_a_source(self):
        for year, who, field, value, source in abc.TABLE_FIXES:
            with self.subTest(year=year, driver=who):
                self.assertTrue(source.startswith(("Post Race Docs/", "https://www.tsl-timing.com/")))


if __name__ == "__main__":
    unittest.main()
