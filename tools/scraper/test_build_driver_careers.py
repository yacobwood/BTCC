"""
Tests for build_driver_careers.py: which source each field comes from, name
merging, the allTime rule, and that the committed data/driver_careers.json is
what the script builds today.

Run with:
    python -m pytest tools/scraper/test_build_driver_careers.py -v
    # or
    python tools/scraper/test_build_driver_careers.py
"""

import json
import sys
import tempfile
import unittest
from pathlib import Path
from unittest import mock

sys.path.insert(0, str(Path(__file__).parent))
import build_driver_careers as bdc
import career_stats as cs


def race(label, rows):
    return {"label": label, "results": rows}


def row(driver, pos, points=0, laps=10, fl=False, pole=False):
    return {"driver": driver, "pos": pos, "points": points, "laps": laps, "fl": fl, "p": pole}


class SeasonFixture:
    """Writes season_{year}.json files to a temp dir and points the module at it."""

    def __init__(self, seasons):
        self.tmp = tempfile.TemporaryDirectory()
        self.dir = Path(self.tmp.name)
        for year, season in seasons.items():
            (self.dir / f"season_{year}.json").write_text(json.dumps(season))
        self.patch = mock.patch.object(bdc, "SEASON_DIR", self.dir)

    def __enter__(self):
        self.patch.start()
        return self

    def __exit__(self, *exc):
        self.patch.stop()
        self.tmp.cleanup()


# Two drivers, one round. Race rows give Alpha 2 wins, but the official table
# (amended result) has Bravo champion with more points: the table must win.
SEASON_2004 = {
    "drivers": [
        {"position": 1, "name": "Bravo Driver", "team": "Team B", "points": 50, "wins": 1, "seconds": 1, "thirds": 0},
        {"position": 2, "name": "Alpha Driver", "team": "Team A ", "points": 40, "wins": 1, "seconds": 1, "thirds": 0},
    ],
    "rounds": [{"round": 1, "races": [
        race("Race 1", [row("Alpha Driver", 1, 20, fl=True, pole=True), row("Bravo Driver", 2, 17)]),
        race("Race 2", [row("Alpha Driver", 1, 20), row("Bravo Driver", 0, 0, laps=3)]),
        race("Race 3", [row("Bravo Driver", 1, 20), row("Alpha Driver", 2, 17)]),
    ]}],
}

# Alpha races on under a short form, which CAREER_NAME_ALIASES should merge.
SEASON_2005 = {
    "drivers": [{"position": 1, "name": "Al Driver", "team": "Team A2", "points": 30, "wins": 1, "seconds": 0, "thirds": 0}],
    "rounds": [{"round": 1, "races": [race("Race 1", [row("Al Driver", 1, 20)])]}],
}

RECORDS = [
    {"driver": "Bravo Driver", "wins": 9, "championships": 3},          # raced before the archive
    {"driver": "Alpha Driver", "wins": 1, "championships": 0},
    {"driver": "Bravo Driver", "wins": 30, "championships": 1, "historical": True},
]


class TestBuildCareers(unittest.TestCase):

    def build(self, seasons, records=RECORDS, aliases=None, pre_archive=None):
        with SeasonFixture(seasons), mock.patch.dict(bdc.CAREER_NAME_ALIASES, aliases or {}, clear=False):
            careers = bdc.build_careers(records=records, pre_archive=pre_archive or {})
            return {d["name"]: d for d in careers["drivers"]}

    def test_position_points_wins_and_team_come_from_the_official_table(self):
        careers = self.build({2004: SEASON_2004})
        alpha = careers["Alpha Driver"]["history"][0]
        bravo = careers["Bravo Driver"]["history"][0]
        # Race rows alone would make Alpha the champion on 57 points.
        self.assertEqual((alpha["pos"], alpha["points"], alpha["wins"]), (2, 40, 1))
        self.assertEqual((bravo["pos"], bravo["points"]), (1, 50))
        self.assertEqual(alpha["team"], "Team A")   # trimmed
        self.assertTrue(bravo["champion"])
        self.assertNotIn("champion", alpha)

    def test_podiums_poles_fastest_laps_and_dnfs_come_from_the_race_rows(self):
        careers = self.build({2004: SEASON_2004})
        alpha = careers["Alpha Driver"]["history"][0]
        bravo = careers["Bravo Driver"]["history"][0]
        self.assertEqual((alpha["podiums"], alpha["poles"], alpha["fastestLaps"], alpha["dnfs"]), (3, 1, 1, 0))
        self.assertEqual((bravo["podiums"], bravo["dnfs"]), (2, 1))

    def test_name_aliases_merge_seasons_into_one_career(self):
        careers = self.build({2004: SEASON_2004, 2005: SEASON_2005}, aliases={"Al Driver": "Alpha Driver"})
        self.assertNotIn("Al Driver", careers)
        alpha = careers["Alpha Driver"]
        self.assertEqual([h["year"] for h in alpha["history"]], [2004, 2005])
        self.assertEqual(alpha["aliases"], ["Al Driver"])

    def test_all_time_uses_the_highest_official_figure_for_a_career_starting_in_the_first_season(self):
        careers = self.build({2004: SEASON_2004})
        # Bravo: modern entry 9 wins/3 titles, historical entry 30 wins/1 title.
        self.assertEqual(careers["Bravo Driver"]["allTime"], {"wins": 30, "championships": 3})

    def test_no_all_time_when_official_figures_match_the_archive(self):
        careers = self.build({2004: SEASON_2004})
        self.assertNotIn("allTime", careers["Alpha Driver"])

    def test_no_all_time_for_a_career_starting_after_the_first_season(self):
        later = {"drivers": [{"position": 1, "name": "Charlie Driver", "team": "C", "points": 5, "wins": 0}],
                 "rounds": [{"round": 1, "races": [race("Race 1", [row("Charlie Driver", 4, 5)])]}]}
        records = RECORDS + [{"driver": "Charlie Driver", "wins": 6, "championships": 0}]
        careers = self.build({2004: SEASON_2004, 2005: later}, records=records)
        self.assertNotIn("allTime", careers["Charlie Driver"])

    def test_pre_archive_seasons_go_first_in_the_history(self):
        careers = self.build({2004: SEASON_2004}, pre_archive={"Alpha Driver": [
            {"year": 2002, "team": "Old A", "pos": 9, "points": 40, "wins": 0, "podiums": 1,
             "poles": 0, "fastestLaps": 1, "dnfs": 2},
            {"year": 2001, "team": "Older A", "pos": 12, "points": 20, "wins": 0, "podiums": 0,
             "poles": 0, "fastestLaps": 0, "dnfs": 4},
        ]})
        history = careers["Alpha Driver"]["history"]
        self.assertEqual([h["year"] for h in history], [2001, 2002, 2004])
        self.assertEqual(history[1]["team"], "Old A")

    def test_all_time_compares_official_figures_with_the_whole_career(self):
        # Bravo: official 30 wins and 3 titles, the archive 1 win and 1 title.
        earlier = [
            {"year": 2002, "team": "B", "pos": 1, "points": 200, "wins": 20, "podiums": 25,
             "poles": 5, "fastestLaps": 6, "dnfs": 1, "champion": True},
            {"year": 2003, "team": "B", "pos": 1, "points": 210, "wins": 9, "podiums": 20,
             "poles": 4, "fastestLaps": 5, "dnfs": 2, "champion": True},
        ]
        careers = self.build({2004: SEASON_2004}, pre_archive={"Bravo Driver": earlier})
        self.assertNotIn("allTime", careers["Bravo Driver"])
        # Two wins short of the official count: allTime stays, titles reconcile.
        short = [dict(earlier[0], wins=18), earlier[1]]
        careers = self.build({2004: SEASON_2004}, pre_archive={"Bravo Driver": short})
        self.assertEqual(careers["Bravo Driver"]["allTime"], {"wins": 30, "championships": 3})

    def test_a_class_season_keeps_its_class_and_class_position(self):
        careers = self.build({2004: SEASON_2004}, pre_archive={"Alpha Driver": [
            {"year": 2003, "team": "P Team", "class": "Production", "pos": 0, "classPos": 1,
             "points": 240, "wins": 0, "podiums": 0, "poles": 0, "fastestLaps": 0, "dnfs": 3},
        ]})
        first = careers["Alpha Driver"]["history"][0]
        self.assertEqual(list(first), ["year", "team", "class", "pos", "classPos", "points", "wins",
                                       "podiums", "poles", "fastestLaps", "dnfs"])
        self.assertNotIn("champion", first)

    def test_bad_pre_archive_entries_fail_the_build(self):
        row = {"year": 2003, "team": "X", "pos": 5, "points": 10, "wins": 0, "podiums": 0,
               "poles": 0, "fastestLaps": 0, "dnfs": 0}
        with self.assertRaisesRegex(ValueError, "no archive career"):
            self.build({2004: SEASON_2004}, pre_archive={"Nobody Driver": [row]})
        with self.assertRaisesRegex(ValueError, "inside the archive"):
            self.build({2004: SEASON_2004}, pre_archive={"Alpha Driver": [dict(row, year=2004)]})
        with self.assertRaisesRegex(ValueError, "unknown keys"):
            self.build({2004: SEASON_2004}, pre_archive={"Alpha Driver": [dict(row, poless=1)]})

    def test_slug_is_url_clean_and_matches_the_app(self):
        self.assertEqual(bdc.slugify("Jason Plato"), "jason-plato")
        self.assertEqual(bdc.slugify("Árón Taylor-Smith"), "aron-taylor-smith")
        self.assertEqual(bdc.slugify("Rick Parfitt Jr."), "rick-parfitt-jr")
        self.assertEqual(bdc.slugify("Paul O'Neill"), "paul-oneill")

    def test_result_spellings_become_aliases(self):
        season = {"drivers": [{"position": 1, "name": "Rob Collard", "team": "A", "points": 5, "wins": 0}],
                  "rounds": [{"round": 1, "races": [race("Race 1", [row("Rob Collard", 4, 5)])]}]}
        careers = self.build({2004: season})
        self.assertEqual(careers["Rob Collard"]["aliases"], ["Robert Collard"])

    def test_result_spellings_name_real_careers(self):
        names = {d["name"] for d in json.loads(bdc.OUT_PATH.read_text())["drivers"]}
        for name in bdc.RESULT_SPELLINGS:
            self.assertIn(name, names)

    def test_name_key_ignores_accents_case_and_spacing(self):
        self.assertEqual(bdc.name_key("Daryl DeLeon"), bdc.name_key("Daryl De Leon"))
        self.assertEqual(bdc.name_key("Árón Taylor-smith"), "arontaylorsmith")

    def test_render_is_one_driver_per_line_and_valid_json(self):
        data = {"years": [2004, 2005], "drivers": [{"name": "A", "history": []}, {"name": "B", "history": []}]}
        text = bdc.render(data)
        self.assertEqual(json.loads(text), data)
        self.assertEqual(len(text.strip().splitlines()), 4)


# BTCC champions in seasons before the archive whose driver also raced in it
# (season articles and btcc.net's title counts agree on each).
PRE_ARCHIVE_CHAMPIONS = {
    1997: "Alain Menu",
    2000: "Alain Menu",
    2001: "Jason Plato",
    2002: "James Thompson",
    2003: "Yvan Muller",
}

# btcc.net all-time wins and titles for drivers who raced before 2004.
OFFICIAL_CAREERS = {
    "Jason Plato": (97, 2),
    "Alain Menu": (36, 2),
    "James Thompson": (36, 2),
    "Yvan Muller": (36, 1),
    "Colin Turkington": (72, 4),
    "Matt Neal": (63, 3),
    "Anthony Reid": (15, 0),
    "Kelvin Burt": (2, 0),
}


class TestCommittedFile(unittest.TestCase):

    @classmethod
    def setUpClass(cls):
        cls.committed = json.loads(bdc.OUT_PATH.read_text())
        cls.built = bdc.build_careers()

    def test_committed_file_matches_a_fresh_build(self):
        # allTime follows records.json, which the daily btcc.net scrape
        # rewrites; it is checked separately below so routine scrapes don't
        # fail this test.
        strip = lambda data: [{k: v for k, v in d.items() if k != "allTime"} for d in data["drivers"]]
        self.assertEqual(self.committed["years"], self.built["years"])
        self.assertEqual(strip(self.committed), strip(self.built),
                         "data/driver_careers.json is out of date: run python tools/scraper/build_driver_careers.py")

    def test_champions_match_the_curated_list(self):
        first, last = self.committed["years"]
        champions = {h["year"]: d["name"] for d in self.committed["drivers"] for h in d["history"] if h.get("champion")}
        archive = {y: n for y, n in champions.items() if y >= first}
        self.assertEqual(archive, {y: n for y, n in cs.CHAMPIONS.items() if y <= last})
        # Before the archive only champions with a later career appear.
        self.assertEqual({y: n for y, n in champions.items() if y < first}, PRE_ARCHIVE_CHAMPIONS)

    def test_renamed_drivers_are_one_career(self):
        names = {d["name"] for d in self.committed["drivers"]}
        for merged, canonical in bdc.CAREER_NAME_ALIASES.items():
            self.assertNotIn(merged, names)
            self.assertIn(canonical, names)

    def test_careers_from_before_the_archive_add_up_to_the_official_counts(self):
        # btcc.net's all-time wins and titles (records.json). With the
        # earlier seasons merged in, each history sums to them, so no former
        # driver needs allTime.
        by_name = {d["name"]: d for d in self.committed["drivers"]}
        for name, (wins, titles) in OFFICIAL_CAREERS.items():
            history = by_name[name]["history"]
            self.assertEqual((sum(h["wins"] for h in history), sum(1 for h in history if h.get("champion"))),
                             (wins, titles), name)
            self.assertNotIn("allTime", by_name[name])
        # Plato's 2001 Silverstone Race 1 counts though Simon Harrison's
        # Production car crossed the line first: 83 since 2004 and 14 before.
        plato = by_name["Jason Plato"]["history"]
        self.assertEqual(sum(h["wins"] for h in plato if h["year"] >= 2004), 83)

    def test_pre_archive_file_is_sorted_and_only_before_the_archive(self):
        data = json.loads(bdc.PRE_ARCHIVE_PATH.read_text())
        self.assertTrue(data["source"])
        first = self.committed["years"][0]
        for name, rows in data["drivers"].items():
            years = [r["year"] for r in rows]
            self.assertEqual(years, sorted(set(years)), name)
            self.assertLess(max(years), first, name)
            for r in rows:
                if "class" in r:
                    # A class season is never an overall result.
                    self.assertEqual((r["pos"], r["wins"], r["podiums"], r.get("champion")), (0, 0, 0, None), name)


if __name__ == "__main__":
    unittest.main()
