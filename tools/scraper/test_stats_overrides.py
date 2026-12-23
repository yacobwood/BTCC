"""Checks data/stats_overrides.json, the hand-curated input of the driver
stats generator. The generator trusts this file, so its rules are held here:
one canonical spelling a person, a source on every entry, official names in
that spelling and guest seasons that really are guest seasons."""

import json
import re
import unicodedata
import unittest
from pathlib import Path

ROOT = Path(__file__).resolve().parents[2]
OVERRIDES = json.loads((ROOT / "data" / "stats_overrides.json").read_text(encoding="utf-8"))
SEASONS = ROOT / "src" / "assets" / "data"


def key(name):
    """Spelling-insensitive identity, as build_driver_stats.name_key."""
    folded = unicodedata.normalize("NFD", name or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", folded.lower())


def season(year):
    path = SEASONS / f"season_{year}.json" if year < 2026 else ROOT / "data" / f"results{year}.json"
    return json.loads(path.read_text(encoding="utf-8"))


class TestShape(unittest.TestCase):
    def test_top_level_keys(self):
        self.assertEqual(list(OVERRIDES), ["about", "aliases", "official", "guestEntries", "extraSeasons",
                                           "seasonDetails"])

    def test_every_entry_cites_a_source(self):
        entries = OVERRIDES["aliases"] + OVERRIDES["guestEntries"] + OVERRIDES["extraSeasons"] \
            + OVERRIDES["official"]["staleWins"] + OVERRIDES["seasonDetails"]["corrections"] \
            + [OVERRIDES["seasonDetails"]]
        for e in entries:
            self.assertTrue((e.get("source") or "").strip(), e)
        self.assertTrue(OVERRIDES["official"]["source"]["wins"].startswith("https://btcc.net/"))
        self.assertTrue(OVERRIDES["official"]["source"]["titles"].startswith("https://btcc.net/"))
        self.assertRegex(OVERRIDES["official"]["retrieved"], r"^\d{4}-\d{2}-\d{2}$")


class TestAliases(unittest.TestCase):
    def setUp(self):
        self.names = [a["name"] for a in OVERRIDES["aliases"]]
        self.variants = [v for a in OVERRIDES["aliases"] for v in a["variants"]]

    def test_one_entry_a_person(self):
        self.assertEqual(len(set(map(key, self.names))), len(self.names))

    def test_a_variant_belongs_to_one_person_only(self):
        self.assertEqual(len(set(self.variants)), len(self.variants))
        self.assertFalse(set(self.variants) & set(self.names))

    def test_no_variant_is_another_persons_spelling(self):
        names_by_key = {key(n): n for n in self.names}
        for a in OVERRIDES["aliases"]:
            for v in a["variants"]:
                other = names_by_key.get(key(v))
                self.assertIn(other, (None, a["name"]), f"{v} folds to {other}, not {a['name']}")

    def test_rob_and_ricky_collard_stay_apart(self):
        rob = next(a for a in OVERRIDES["aliases"] if a["name"] == "Rob Collard")
        self.assertNotIn("Ricky Collard", rob["variants"])


class TestOfficial(unittest.TestCase):
    def setUp(self):
        self.official = OVERRIDES["official"]
        self.variants = {v for a in OVERRIDES["aliases"] for v in a["variants"]}

    def test_counts_are_positive_whole_numbers(self):
        for table in ("wins", "titles"):
            for name, n in self.official[table].items():
                self.assertIsInstance(n, int, name)
                self.assertGreater(n, 0, name)

    def test_names_use_the_canonical_spelling(self):
        for table in ("wins", "titles"):
            self.assertFalse(set(self.official[table]) & self.variants, table)
            keys = [key(n) for n in self.official[table]]
            self.assertEqual(len(set(keys)), len(keys), f"{table}: one person listed twice")

    def test_headline_figures(self):
        self.assertEqual(self.official["wins"]["Jason Plato"], 97)
        self.assertEqual(self.official["titles"]["Jason Plato"], 2)
        self.assertEqual(self.official["titles"]["Laurent Aïello"], 1)

    def test_stale_wins_name_a_listed_driver_and_change_the_count(self):
        for s in self.official["staleWins"]:
            self.assertNotEqual(s["shown"], s["corrected"], s)
            if s["corrected"]:
                self.assertIn(s["driver"], self.official["wins"])


class TestGuestEntries(unittest.TestCase):
    def test_a_guest_raced_that_year_but_holds_no_championship_place(self):
        for g in OVERRIDES["guestEntries"]:
            doc = season(g["year"])
            raced = {key(x["driver"]) for r in doc["rounds"] for race in r["races"] for x in race["results"]}
            self.assertIn(key(g["driver"]), raced, g)
            table = {key(d["name"]) for d in doc.get("drivers") or []}
            self.assertNotIn(key(g["driver"]), table, g)


class TestExtraSeasons(unittest.TestCase):
    def test_only_seasons_with_no_race_rows_held(self):
        pre = json.loads((ROOT / "tools" / "scraper" / "pre_archive_seasons.json").read_text(encoding="utf-8"))["drivers"]
        for e in OVERRIDES["extraSeasons"]:
            self.assertLess(e["year"], 2004, e)
            held = {s["year"] for s in pre.get(e["driver"], [])}
            self.assertNotIn(e["year"], held, f"{e['driver']} {e['year']} is already in pre_archive_seasons.json")


class TestSeasonDetails(unittest.TestCase):
    """Car and team details kept by hand. The generator adds them to the
    season rows it builds and fails on a season it does not hold."""

    def setUp(self):
        self.drivers = OVERRIDES["seasonDetails"]["drivers"]

    def test_keys_and_types(self):
        for name, years in self.drivers.items():
            for y, d in years.items():
                self.assertRegex(y, r"^\d{4}$", name)
                self.assertTrue(set(d) <= {"car", "team", "teams"}, (name, y, d))
                for k in ("car", "team"):
                    if k in d:
                        self.assertTrue(isinstance(d[k], str) and d[k].strip() == d[k] and d[k], (name, y, k))
                for t in d.get("teams", []):
                    self.assertEqual(set(t), {"name", "car", "races"}, (name, y))
                    self.assertGreater(t["races"], 0, (name, y))

    def test_names_use_the_canonical_spelling(self):
        variants = {v for a in OVERRIDES["aliases"] for v in a["variants"]}
        self.assertFalse(set(self.drivers) & variants)

    def test_a_split_season_names_one_of_its_teams(self):
        for name, years in self.drivers.items():
            for y, d in years.items():
                if "teams" in d and "car" in d:
                    cars = {t["car"] for t in d["teams"]}
                    for part in d["car"].split(" / "):
                        self.assertTrue(any(c.startswith(part) or part.startswith(c) for c in cars),
                                        (name, y, part, cars))

    def test_corrections_record_the_value_now_held(self):
        for c in OVERRIDES["seasonDetails"]["corrections"]:
            self.assertEqual(self.drivers[c["driver"]][str(c["year"])][c["field"]], c["to"], c)
            self.assertNotEqual(c["from"], c["to"], c)


if __name__ == "__main__":
    unittest.main()
