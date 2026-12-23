"""
Tests for build_driver_stats.py: each counting rule on small fixtures, the
overrides it applies, the legacy files it writes and that every committed
output is what the script builds today.

Run with:
    python -m pytest tools/scraper/test_build_driver_stats.py -v
"""

import json
import sys
import unittest
from collections import Counter
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import build_driver_stats as b  # noqa: E402


# ------------------------------------------------------------------ fixtures

def row(driver, pos, points=0, fl=False, pole=False, led=False, status=None, team="Team", car=None):
    r = {"driver": driver, "pos": pos, "points": points, "team": team}
    if fl:
        r["fl"] = True
    if pole:
        r["p"] = True
    if led:
        r["l"] = True
    if status:
        r["status"] = status
    if car:
        r["car"] = car
    return r


def race(label, rows):
    return {"label": label, "results": rows}


def table(*entries):
    return [{"position": p, "name": n, "team": t, "points": pts} for p, n, t, pts in entries]


def inputs(archive=None, live=None, standings=None, calendars=None, pre=None, grid=None, **overrides):
    ov = {"aliases": [], "official": {"wins": {}, "titles": {}, "staleWins": []}, "guestEntries": [],
          "extraSeasons": [], "seasonDetails": {"drivers": {}}}
    ov.update(overrides)
    return {
        "archive": archive or {},
        "live": live or {},
        "standings": standings or {"season": "1900", "standings": []},
        "calendars": calendars or {},
        "preArchive": pre or {},
        "overrides": ov,
        "drivers": {"drivers": [{"name": n} for n in (grid or [])]},
    }


# Bravo is champion on the table (an amended result), though Alpha wins two
# of the three races on the road.
SEASON_2004 = {
    "drivers": table((1, "Bravo Driver", "Team B", 50), (2, "Alpha Driver", "Team A ", 40)),
    "rounds": [{"round": 1, "races": [
        race("Race 1", [row("Alpha Driver", 1, 20, fl=True, pole=True, led=True), row("Bravo Driver", 2, 17)]),
        race("Race 2", [row("Alpha Driver", 1, 20), row("Bravo Driver", 0, 0)]),
        race("Race 3", [row("Bravo Driver", 1, 20), row("Alpha Driver", 2, 17)]),
    ]}],
}


def build(**kw):
    kw.setdefault("archive", {2004: SEASON_2004})
    return b.build(inputs(**kw))


def person(result, name):
    return result["people"][result["names"].person(name)]


def season(result, name, year):
    return next(s for s in person(result, name)["seasons"] if s["year"] == year)


# ------------------------------------------------------------------ counting rules

class TestCounting(unittest.TestCase):
    def test_place_points_and_team_come_from_the_official_table(self):
        r = build()
        alpha, bravo = season(r, "Alpha Driver", 2004), season(r, "Bravo Driver", 2004)
        self.assertEqual((alpha["pos"], alpha["points"], alpha["team"]), (2, 40, "Team A"))
        self.assertEqual((bravo["pos"], bravo["points"]), (1, 50))
        self.assertTrue(bravo["champion"])
        self.assertNotIn("champion", alpha)

    def test_race_figures_come_from_the_race_rows(self):
        r = build()
        alpha, bravo = season(r, "Alpha Driver", 2004), season(r, "Bravo Driver", 2004)
        self.assertEqual({k: alpha[k] for k in ("starts", "wins", "podiums", "poles", "fastestLaps", "dnfs")},
                         {"starts": 3, "wins": 2, "podiums": 3, "poles": 1, "fastestLaps": 1, "dnfs": 0})
        self.assertEqual((bravo["wins"], bravo["podiums"], bravo["dnfs"]), (1, 2, 1))

    def test_a_non_starter_is_not_a_start_and_not_a_dnf(self):
        s = {"drivers": table((1, "Alpha Driver", "A", 10)), "rounds": [{"round": 1, "races": [
            race("Race 1", [row("Alpha Driver", 0, status="DNS")]),
            race("Race 2", [row("Alpha Driver", 0, status="WD")]),
            race("Race 3", [row("Alpha Driver", 3, 10)]),
        ]}]}
        alpha = season(build(archive={2004: s}), "Alpha Driver", 2004)
        self.assertEqual((alpha["starts"], alpha["dnfs"], alpha["podiums"]), (1, 0, 1))

    def test_a_non_classified_or_excluded_starter_is_a_dnf(self):
        s = {"drivers": table((1, "Alpha Driver", "A", 0)), "rounds": [{"round": 1, "races": [
            race("Race 1", [row("Alpha Driver", 0, status="NC")]),
            race("Race 2", [row("Alpha Driver", 0, status="DQ")]),
            race("Race 3", [row("Alpha Driver", 0)]),
        ]}]}
        alpha = season(build(archive={2004: s}), "Alpha Driver", 2004)
        self.assertEqual((alpha["starts"], alpha["dnfs"]), (3, 3))

    def test_the_qualifying_race_only_adds_points(self):
        rounds = [{"round": 1, "races": [
            race("Qualifying Race", [row("Alpha DRIVER", 1, 10, fl=True, led=True)]),
            race("Race 1", [row("Alpha DRIVER", 5, 11)]),
        ]}]
        r = build(live={2026: {"rounds": rounds, "pointsAdjustments": []}})
        alpha = season(r, "Alpha Driver", 2026)
        self.assertEqual((alpha["starts"], alpha["wins"], alpha["fastestLaps"], alpha["points"]), (1, 0, 0, 21))

    def test_one_pole_a_round_and_qualifying_comes_first(self):
        rounds = [{"round": 1, "races": [
            race("Qualifying", [row("Bravo DRIVER", 2), row("Alpha DRIVER", 1, pole=True)]),
            race("Race 1", [row("Bravo DRIVER", 1, pole=True), row("Alpha DRIVER", 2)]),
        ]}]
        r = build(live={2026: {"rounds": rounds}})
        self.assertEqual(season(r, "Alpha Driver", 2026)["poles"], 1)
        self.assertEqual(season(r, "Bravo Driver", 2026)["poles"], 0)

    def test_without_qualifying_the_first_flagged_race_row_takes_the_pole(self):
        s = {"drivers": table((1, "Alpha Driver", "A", 0), (2, "Bravo Driver", "B", 0)),
             "rounds": [{"round": 1, "races": [
                 race("Race 1", [row("Alpha Driver", 1), row("Bravo Driver", 2, pole=True)]),
                 race("Race 2", [row("Alpha Driver", 1, pole=True), row("Bravo Driver", 2)]),
             ]}]}
        r = build(archive={2004: s})
        self.assertEqual((season(r, "Alpha Driver", 2004)["poles"], season(r, "Bravo Driver", 2004)["poles"]), (0, 1))

    def test_a_starter_without_a_table_row_has_place_zero(self):
        s = dict(SEASON_2004, rounds=SEASON_2004["rounds"] + [{"round": 2, "races": [
            race("Race 1", [row("Guest Driver", 4, 13, team="G")])]}])
        r = build(archive={2004: s})
        guest = season(r, "Guest Driver", 2004)
        self.assertEqual((guest["pos"], guest["points"], guest["team"], guest["starts"]), (0, 0, "G", 1))
        self.assertEqual(r["startersWithoutRow"], [("Guest Driver", 2004)])

    def test_guest_entries_are_flagged_and_must_have_started(self):
        s = dict(SEASON_2004, rounds=SEASON_2004["rounds"] + [{"round": 2, "races": [
            race("Race 1", [row("Guest Driver", 4, 13)])]}])
        r = build(archive={2004: s}, guestEntries=[{"driver": "Guest Driver", "year": 2004, "source": "x"}])
        self.assertTrue(season(r, "Guest Driver", 2004)["guest"])
        self.assertEqual(r["startersWithoutRow"], [])
        with self.assertRaisesRegex(ValueError, "no starts"):
            build(guestEntries=[{"driver": "Nobody Driver", "year": 2004, "source": "x"}])


class TestNames(unittest.TestCase):
    def test_aliases_merge_seasons_into_one_person(self):
        s2005 = {"drivers": table((1, "Al Driver", "A2", 30)),
                 "rounds": [{"round": 1, "races": [race("Race 1", [row("Al Driver", 1, 20)])]}]}
        r = build(archive={2004: SEASON_2004, 2005: s2005},
                  aliases=[{"name": "Alpha Driver", "variants": ["Al Driver", "Alfa Driver"], "source": "x"}])
        alpha = person(r, "Al Driver")
        self.assertEqual(alpha["name"], "Alpha Driver")
        self.assertEqual([s["year"] for s in alpha["seasons"]], [2004, 2005])
        # Spellings seen in the inputs and the alias map's own variants.
        self.assertEqual(alpha["aliases"], ["Al Driver", "Alfa Driver"])

    def test_the_current_grid_spelling_wins(self):
        r = build(grid=["Alpha driver"])
        self.assertEqual(person(r, "Alpha Driver")["name"], "Alpha driver")
        self.assertTrue(person(r, "Alpha Driver")["current"])
        self.assertFalse(person(r, "Bravo Driver")["current"])

    def test_live_tsl_spellings_are_title_cased(self):
        rounds = [{"round": 1, "races": [race("Race 1", [row("Árón TAYLOR-SMITH", 1, 20)])]}]
        r = build(archive={}, live={2026: {"rounds": rounds}})
        self.assertEqual([p["name"] for p in r["people"].values()], ["Árón Taylor-Smith"])

    def test_title_case(self):
        self.assertEqual(b.title_case("TOM INGRAM"), "Tom Ingram")
        # .capitalize() gave "Taylor-smith" and split a career in two.
        self.assertEqual(b.title_case("ÁRON TAYLOR-SMITH"), "Áron Taylor-Smith")
        self.assertEqual(b.title_case("SENNA O'BRIEN"), "Senna O'Brien")
        self.assertEqual(b.title_case("Áron Taylor-Smith"), "Áron Taylor-Smith")
        self.assertEqual(b.title_case(""), "")
        self.assertIsNone(b.title_case(None))

    def test_slug_is_url_clean_and_matches_the_app(self):
        self.assertEqual(b.slugify("Jason Plato"), "jason-plato")
        self.assertEqual(b.slugify("Árón Taylor-Smith"), "aron-taylor-smith")
        self.assertEqual(b.slugify("Rick Parfitt Jr."), "rick-parfitt-jr")
        self.assertEqual(b.slugify("Paul O'Neill"), "paul-oneill")

    def test_name_key_ignores_accents_case_and_spacing(self):
        self.assertEqual(b.name_key("Daryl DeLeon"), b.name_key("Daryl De Leon"))
        self.assertEqual(b.name_key("Árón Taylor-smith"), "arontaylorsmith")


class TestLiveSeason(unittest.TestCase):
    ROUNDS = [{"round": 1, "races": [
        race("Race 1", [row("Alpha DRIVER", 1, 20, car="Car A"), row("Bravo DRIVER", 2, 17)]),
        race("Race 2", [row("Bravo DRIVER", 1, 20), row("Alpha DRIVER", 2, 17, car="Car A")]),
        race("Race 3", [row("Alpha DRIVER", 3, 15, car="Car B"), row("Bravo DRIVER", 4, 13)]),
    ]}]

    def test_the_official_standings_give_place_and_points(self):
        st = {"season": "2026", "standings": [
            {"pos": 1, "driver": "Bravo DRIVER", "points": 60, "team": "B Team"},
            {"pos": 2, "driver": "Alpha DRIVER", "points": 52, "team": "A Team"}]}
        r = build(live={2026: {"rounds": self.ROUNDS}}, standings=st, calendars={2026: 1})
        alpha, bravo = season(r, "Alpha Driver", 2026), season(r, "Bravo Driver", 2026)
        self.assertEqual((alpha["pos"], alpha["points"], alpha["team"], alpha["car"]), (2, 52, "A Team", "Car A"))
        self.assertTrue(bravo["champion"])
        self.assertEqual(r["through"], {"year": 2026, "round": 1})

    def test_without_its_standings_the_table_is_rebuilt_from_the_rows(self):
        adj = [{"driver": "Alpha DRIVER", "round": 1, "afterSession": "Race 3", "points": -5}]
        r = build(live={2026: {"rounds": self.ROUNDS, "pointsAdjustments": adj}})
        # Alpha 52 - 5 = 47 against Bravo 50.
        self.assertEqual((season(r, "Bravo Driver", 2026)["pos"], season(r, "Bravo Driver", 2026)["points"]), (1, 50))
        self.assertEqual((season(r, "Alpha Driver", 2026)["pos"], season(r, "Alpha Driver", 2026)["points"]), (2, 47))

    def test_a_tie_on_points_goes_to_the_most_wins(self):
        rounds = [{"round": 1, "races": [race("Race 1", [row("Alpha DRIVER", 2, 20), row("Bravo DRIVER", 1, 20)])]}]
        r = build(live={2026: {"rounds": rounds}})
        self.assertEqual(season(r, "Bravo Driver", 2026)["pos"], 1)

    def test_no_champion_until_the_season_is_over(self):
        st = {"season": "2026", "standings": [{"pos": 1, "driver": "Bravo DRIVER", "points": 60, "team": "B"}]}
        r = build(live={2026: {"rounds": self.ROUNDS}}, standings=st, calendars={2026: 10})
        self.assertNotIn("champion", season(r, "Bravo Driver", 2026))
        # A later season's calendar is out: this one is over.
        r = build(live={2026: {"rounds": self.ROUNDS}}, standings=st, calendars={2027: 10})
        self.assertTrue(season(r, "Bravo Driver", 2026)["champion"])

    def test_a_season_still_running_is_marked_in_progress(self):
        st = {"season": "2026", "standings": [{"pos": 1, "driver": "Bravo DRIVER", "points": 60, "team": "B"}]}
        r = build(live={2026: {"rounds": self.ROUNDS}}, standings=st, calendars={2026: 10})
        self.assertTrue(season(r, "Bravo Driver", 2026)["inProgress"])
        r = build(live={2026: {"rounds": self.ROUNDS}}, standings=st, calendars={2026: 1})
        self.assertNotIn("inProgress", season(r, "Bravo Driver", 2026))

    def test_season_complete(self):
        self.assertTrue(b.season_complete(2026, 10, {2026: 10}))
        self.assertFalse(b.season_complete(2026, 9, {2026: 10}))
        self.assertFalse(b.season_complete(2026, 10, {}))


class TestOverrides(unittest.TestCase):
    def test_stale_wins_are_corrected_only_while_btcc_net_shows_them(self):
        stale = [{"driver": "Alpha Driver", "shown": 1, "corrected": 2, "source": "x"}]
        for shown, want in ((1, 2), (2, 2), (5, 5)):
            r = build(official={"wins": {"Alpha Driver": shown}, "titles": {}, "staleWins": stale})
            self.assertEqual(person(r, "Alpha Driver")["official"]["wins"], want)

    def test_season_details_add_car_and_team(self):
        details = {"drivers": {"Alpha Driver": {"2004": {"car": "Car A", "team": "Long Name",
                                                         "teams": [{"name": "X", "car": "C", "races": 3}]}}}}
        alpha = season(build(seasonDetails=details), "Alpha Driver", 2004)
        self.assertEqual((alpha["car"], alpha["team"], alpha["teams"][0]["name"]), ("Car A", "Long Name", "X"))
        with self.assertRaisesRegex(ValueError, "has no season"):
            build(seasonDetails={"drivers": {"Alpha Driver": {"2001": {"car": "C"}}}})

    def test_extra_seasons_are_added_without_race_figures(self):
        extra = [{"driver": "Alpha Driver", "year": 2003, "pos": 18, "points": 1, "source": "x"}]
        first = person(build(extraSeasons=extra), "Alpha Driver")["seasons"][0]
        self.assertEqual(first, {"year": 2003, "team": "", "pos": 18, "points": 1, "source": "standings"})
        with self.assertRaisesRegex(ValueError, "already has a season"):
            build(extraSeasons=[dict(extra[0], year=2004)])


class TestPreArchive(unittest.TestCase):
    ROW = {"year": 2003, "team": "X", "pos": 5, "points": 10, "wins": 0, "podiums": 0, "poles": 0,
           "fastestLaps": 0, "dnfs": 0}

    def test_earlier_seasons_go_first(self):
        r = build(pre={"Alpha Driver": [dict(self.ROW, year=2002, team="Old A"), dict(self.ROW, year=2001)]})
        seasons = person(r, "Alpha Driver")["seasons"]
        self.assertEqual([s["year"] for s in seasons], [2001, 2002, 2004])
        self.assertEqual((seasons[1]["team"], seasons[1]["source"]), ("Old A", "pre-archive"))
        self.assertNotIn("starts", seasons[1])

    def test_a_class_season_keeps_its_class_and_class_position(self):
        cls = dict(self.ROW, **{"class": "Production", "pos": 0, "classPos": 1})
        r = build(pre={"Alpha Driver": [cls]})
        first = b.careers_data(r)["drivers"][0]["history"][0]
        self.assertEqual(list(first), ["year", "team", "class", "pos", "classPos", "points", "wins",
                                       "podiums", "poles", "fastestLaps", "dnfs"])

    def test_bad_entries_fail_the_build(self):
        with self.assertRaisesRegex(ValueError, "no archive career"):
            build(pre={"Nobody Driver": [self.ROW]})
        with self.assertRaisesRegex(ValueError, "inside the archive"):
            build(pre={"Alpha Driver": [dict(self.ROW, year=2004)]})
        with self.assertRaisesRegex(ValueError, "unknown keys"):
            build(pre={"Alpha Driver": [dict(self.ROW, poless=1)]})


class TestRecords(unittest.TestCase):
    def test_streaks_hat_tricks_and_races_led(self):
        rec = person(build(), "Alpha Driver")["records"]
        self.assertEqual((rec["winStreak"], rec["podiumStreak"], rec["consecutive"]), (2, 3, 3))
        self.assertEqual((rec["hatTricks"], rec["racesLed"], rec["poleStreak"]), (1, 1, 1))
        bravo = person(build(), "Bravo Driver")["records"]
        self.assertEqual((bravo["consecutive"], bravo["consecutivePoints"]), (1, 1))

    def test_a_non_start_does_not_break_a_streak(self):
        s = {"drivers": table((1, "Alpha Driver", "A", 40)), "rounds": [{"round": 1, "races": [
            race("Race 1", [row("Alpha Driver", 1, 20)]),
            race("Race 2", [row("Alpha Driver", 0, status="DNS")]),
            race("Race 3", [row("Alpha Driver", 1, 20)]),
        ]}]}
        rec = person(build(archive={2004: s}), "Alpha Driver")["records"]
        self.assertEqual((rec["winStreak"], rec["starts"]), (2, 2))

    def test_rates_use_the_seasons_held_race_by_race(self):
        r = build(pre={"Alpha Driver": [dict(TestPreArchive.ROW, wins=9)]},
                  official={"wins": {"Alpha Driver": 11}, "titles": {"Alpha Driver": 1}, "staleWins": []})
        rec = person(r, "Alpha Driver")["records"]
        self.assertEqual((rec["wins"], rec["starts"], rec["winPct"]), (2, 3, round(2 / 3, 6)))
        row = next(x for x in b.records_rows(r) if x["driver"] == "Alpha Driver")
        # Totals show btcc.net's figures, the rates stay on the window.
        self.assertEqual((row["wins"], row["championships"], row["winPct"]), (11, 1, round(2 / 3, 6)))

    def test_a_live_win_counts_before_btcc_net_catches_up(self):
        r = build(official={"wins": {"Alpha Driver": 1}, "titles": {}, "staleWins": []})
        row = next(x for x in b.records_rows(r) if x["driver"] == "Alpha Driver")
        self.assertEqual(row["wins"], 2)

    def test_one_row_a_person_and_historical_rows_only_hold_official_figures(self):
        r = build(official={"wins": {"Old Timer": 30, "Alpha Driver": 2}, "titles": {"Old Timer": 3},
                            "staleWins": []})
        rows = b.records_rows(r)
        self.assertEqual([x["driver"] for x in rows], ["Alpha Driver", "Bravo Driver", "Old Timer"])
        old = rows[-1]
        self.assertTrue(old["historical"])
        self.assertEqual((old["wins"], old["championships"], old["starts"], old["winStreak"]), (30, 3, 0, 0))
        self.assertEqual(list(rows[0]), ["driver", *b.RECORD_KEYS])


class TestLegacyOutputs(unittest.TestCase):
    OFFICIAL = {"wins": {"Bravo Driver": 30, "Alpha Driver": 2}, "titles": {"Bravo Driver": 3}, "staleWins": []}

    def test_all_time_follows_the_official_figures_for_a_career_from_the_first_season(self):
        careers = {d["name"]: d for d in b.careers_data(build(official=self.OFFICIAL))["drivers"]}
        self.assertEqual(careers["Bravo Driver"]["allTime"], {"wins": 30, "championships": 3})
        self.assertNotIn("allTime", careers["Alpha Driver"])

    def test_no_all_time_for_a_career_starting_later(self):
        s2005 = {"drivers": table((1, "Charlie Driver", "C", 5)),
                 "rounds": [{"round": 1, "races": [race("Race 1", [row("Charlie Driver", 4, 5)])]}]}
        r = build(archive={2004: SEASON_2004, 2005: s2005},
                  official={"wins": {"Charlie Driver": 6}, "titles": {}, "staleWins": []})
        careers = {d["name"]: d for d in b.careers_data(r)["drivers"]}
        self.assertNotIn("allTime", careers["Charlie Driver"])

    def test_no_all_time_once_earlier_seasons_add_up(self):
        earlier = [dict(TestPreArchive.ROW, year=2002, pos=1, wins=20, champion=True),
                   dict(TestPreArchive.ROW, year=2003, pos=1, wins=9, champion=True)]
        careers = {d["name"]: d for d in b.careers_data(build(official=self.OFFICIAL,
                                                              pre={"Bravo Driver": earlier}))["drivers"]}
        self.assertNotIn("allTime", careers["Bravo Driver"])

    def test_renders_are_one_driver_a_line_and_valid_json(self):
        r = build()
        for text in (b.render_stats(r), b.render_careers(r)):
            data = json.loads(text)
            self.assertEqual(len(data["drivers"]), 2)
            self.assertEqual(len(text.strip().splitlines()), 4)
        self.assertEqual(json.loads(b.render_stats(r))["ratesFrom"], b.RATES_FROM)

    def test_drivers_json_only_changes_history(self):
        r = build(grid=["Alpha Driver"])
        text = json.dumps({"season": 2026, "drivers": [{"name": "Alpha Driver", "number": 7, "history": [{}]}]})
        out = json.loads(b.render_drivers(r, text))
        self.assertEqual(out["season"], 2026)
        self.assertEqual(out["drivers"][0]["number"], 7)
        self.assertEqual([h["year"] for h in out["drivers"][0]["history"]], [2004])
        self.assertEqual(list(out["drivers"][0]["history"][0])[:4], ["year", "team", "pos", "points"])

    def test_stats_tab_entries_change_their_figures_in_place(self):
        r = build()
        text = ('{\n  "season": "2004",\n  "driverStats": [\n    {\n      "driver": "Alpha Driver",\n'
                '      "team": "Kept",\n      "races": 9,\n      "wins": 2,\n      "dnfs": 4\n    }\n  ]\n}')
        out = b.render_season(r, 2004, text)
        self.assertEqual(out, text.replace('"races": 9', '"races": 3').replace('"dnfs": 4', '"dnfs": 0'))


# ------------------------------------------------------------------ committed data

# BTCC champions (btcc.net titles table; 2026 is the season the live files hold).
CHAMPIONS = {
    2004: "James Thompson", 2005: "Matt Neal", 2006: "Matt Neal", 2007: "Fabrizio Giovanardi",
    2008: "Fabrizio Giovanardi", 2009: "Colin Turkington", 2010: "Jason Plato", 2011: "Matt Neal",
    2012: "Gordon Shedden", 2013: "Andrew Jordan", 2014: "Colin Turkington", 2015: "Gordon Shedden",
    2016: "Gordon Shedden", 2017: "Ashley Sutton", 2018: "Colin Turkington", 2019: "Colin Turkington",
    2020: "Ashley Sutton", 2021: "Ashley Sutton", 2022: "Tom Ingram", 2023: "Ashley Sutton",
    2024: "Jake Hill", 2025: "Tom Ingram", 2026: "Ashley Sutton",
}
# Champions before 2004 whose driver also raced from 2004.
PRE_ARCHIVE_CHAMPIONS = {1997: "Alain Menu", 2000: "Alain Menu", 2001: "Jason Plato", 2002: "James Thompson",
                         2003: "Yvan Muller"}
# btcc.net all-time wins and titles of drivers who raced before 2004.
OFFICIAL_CAREERS = {
    "Jason Plato": (97, 2), "Alain Menu": (36, 2), "James Thompson": (36, 2), "Yvan Muller": (36, 1),
    "Colin Turkington": (72, 4), "Matt Neal": (63, 3), "Anthony Reid": (15, 0), "Kelvin Burt": (2, 0),
}


class TestCommittedFiles(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.inputs = b.load_inputs()
        cls.result = b.build(cls.inputs)
        cls.stats = json.loads((b.DATA_DIR / "driver_stats.json").read_text(encoding="utf-8"))
        cls.people = {p["name"]: p for p in cls.stats["drivers"]}

    def test_every_output_matches_a_fresh_build(self):
        for path, text in b.outputs(self.result).items():
            self.assertEqual(path.read_text(encoding="utf-8"), text,
                             f"{path.name} is out of date: run python tools/scraper/build_driver_stats.py")

    def test_champions_match_the_titles_table(self):
        champions = {s["year"]: p["name"] for p in self.stats["drivers"] for s in p["seasons"] if s.get("champion")}
        self.assertEqual({y: n for y, n in champions.items() if y >= 2004}, CHAMPIONS)
        self.assertEqual({y: n for y, n in champions.items() if y < 2004}, PRE_ARCHIVE_CHAMPIONS)

    def test_careers_from_before_2004_add_up_to_the_official_counts(self):
        for name, (wins, titles) in OFFICIAL_CAREERS.items():
            career = self.people[name]["career"]
            self.assertEqual((career["wins"], career["titles"]), (wins, titles), name)
            self.assertEqual(self.people[name]["official"], {"wins": wins, "titles": titles}, name)
        # Plato's 2001 Silverstone Race 1 counts though Simon Harrison's
        # Production car crossed the line first: 83 since 2004 and 14 before.
        self.assertEqual(self.people["Jason Plato"]["records"]["wins"], 83)

    def test_race_rows_agree_with_the_official_tables(self):
        names = self.result["names"]
        for y, s in self.inputs["archive"].items():
            counts = self.result["seasonCounts"][y]
            for t in s["drivers"]:
                c = counts.get(names.person(t["name"]), Counter())
                self.assertEqual((c["wins"], c["seconds"], c["thirds"]),
                                 (t.get("wins") or 0, t.get("seconds") or 0, t.get("thirds") or 0), (y, t["name"]))
        live = self.stats["through"]["year"]
        if str(self.inputs["standings"].get("season")) == str(live):
            for t in self.inputs["standings"]["standings"]:
                p = next(p for p in self.stats["drivers"] if p["name"] == names.name(names.person(t["driver"], tsl=True)))
                s = next(s for s in p["seasons"] if s["year"] == live)
                self.assertEqual(s["wins"], t.get("wins") or 0, t["driver"])

    def test_only_known_starters_lack_a_table_row(self):
        # Neither is in the official standings PDF (Wikipedia appends them
        # 38th and 34th). The guest seasons are in stats_overrides.json.
        self.assertEqual(self.result["startersWithoutRow"], [("Jake Hill", 2015), ("Andy Neate", 2016)])

    def test_every_starter_has_a_stats_tab_entry(self):
        names = self.result["names"]
        for y, s in self.inputs["archive"].items():
            entries = {names.person(e["driver"]) for e in s.get("driverStats", [])}
            starters = {pk for pk, c in self.result["seasonCounts"][y].items() if c["starts"]}
            self.assertEqual(starters - entries, set(), y)

    def test_records_hold_one_row_a_person(self):
        rows = json.loads((b.DATA_DIR / "records.json").read_text(encoding="utf-8"))["drivers"]
        keys = [self.result["names"].person(r["driver"]) for r in rows]
        self.assertEqual(len(keys), len(set(keys)))
        plato = next(r for r in rows if r["driver"] == "Jason Plato")
        self.assertEqual((plato["wins"], plato["championships"]), (97, 2))
        self.assertAlmostEqual(plato["winPct"], 83 / plato["starts"], places=6)

    def test_pre_archive_file_is_sorted_and_only_before_2004(self):
        data = json.loads((b.HERE / "pre_archive_seasons.json").read_text(encoding="utf-8"))
        self.assertTrue(data["source"])
        for name, rows in data["drivers"].items():
            years = [r["year"] for r in rows]
            self.assertEqual(years, sorted(set(years)), name)
            self.assertLess(max(years), 2004, name)
            for r in rows:
                if "class" in r:
                    # A class season is never an overall result.
                    self.assertEqual((r["pos"], r["wins"], r["podiums"], r.get("champion")), (0, 0, 0, None), name)


if __name__ == "__main__":
    unittest.main()
