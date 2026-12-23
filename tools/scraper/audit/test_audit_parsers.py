"""
Tests for the driver stats audit parsers. A parser slip turns into a false
finding in docs/driver-stats-audit, so each rule that fixed one has a case.

Run with:
    python -m pytest tools/scraper/audit/test_audit_parsers.py -v
"""

import sys
import unittest
from pathlib import Path

sys.path.insert(0, str(Path(__file__).parent))
import compare  # noqa: E402
import driverdb  # noqa: E402
import tsl_books  # noqa: E402
import tsl_standings  # noqa: E402
import wikipedia  # noqa: E402

GREEN = ' style="background:#DFFFDF"'


def wiki_table(header_cells, row_cells):
    html = ('<h3>Complete British Touring Car Championship results</h3><table class="wikitable"><tr>'
            + "".join(f"<th>{h}</th>" for h in header_cells) + "</tr><tr>" + "".join(row_cells) + "</tr></table>")
    p = wikipedia.Tables()
    p.feed(html)
    return wikipedia.parse_results_table(p.tables[0])


class TestWikipediaCells(unittest.TestCase):

    def test_a_coloured_cell_holds_a_result_and_formatting(self):
        t = wiki_table(["Year", "Team", "1", "2", "DC", "Points"],
                       ["<th>2016</th>", "<td>Team BMW</td>", f"<td{GREEN}><b><i>BRH 1</i></b><br>1</td>",
                        f"<td{GREEN}>BRH 2<br>Ret</td>", "<td>1st</td>", "<td>308</td>"])
        cells = t["rows"][0]["cells"]
        self.assertEqual(cells[0]["res"], "1")
        self.assertTrue(cells[0]["bold"])
        self.assertTrue(cells[0]["italic"])
        self.assertEqual(cells[1]["res"], "Ret")
        self.assertEqual(t["rows"][0]["pos"], "1st")

    def test_an_uncoloured_cell_is_a_missed_race_not_a_result(self):
        # "THR 1" in a single-race round: without a background the 1 is the
        # race number, not a win
        t = wiki_table(["Year", "Team", "1", "2"],
                       ["<th>1995</th>", "<td>Team X</td>", "<td>THR 1</td>", f"<td{GREEN}>SIL<br>4</td>"])
        cells = t["rows"][0]["cells"]
        self.assertIsNone(cells[0]["res"])
        self.assertEqual(cells[1]["res"], "4")

    def test_a_venue_and_race_number_alone_in_a_multi_race_round_has_no_result(self):
        # 2015 rows colour some empty cells; "BRH 2" in a run of BRH cells is
        # the race number only
        t = wiki_table(["Year", "Team", "1", "2", "3"],
                       ["<th>2015</th>", "<td>Team X</td>", f"<td{GREEN}>BRH 1<br>5</td>", f"<td{GREEN}>BRH 2</td>",
                        f"<td{GREEN}>BRH 3<br>7</td>"])
        cells = t["rows"][0]["cells"]
        self.assertEqual([c["res"] for c in cells], ["5", None, "7"])

    def test_a_class_season_cell_uses_the_class_place(self):
        t = wiki_table(["Year", "Team", "Class", "1"],
                       ["<th>2001</th>", "<td>Team X</td>", "<td>T</td>", f"<td{GREEN}>THR 1<br>ovr:2* cls:1</td>"])
        cell = t["rows"][0]["cells"][0]
        self.assertEqual(cell["res"], "1")
        self.assertEqual(cell["ovr"], "2")
        self.assertTrue(cell["led"])


class TestRoundPoles(unittest.TestCase):

    def cells(self, spec):
        return [{"venue": v, "bold": b} for v, b in spec]

    def test_from_2003_only_the_first_race_of_a_round_counts(self):
        # bold marks the first car on every grid; only Race 1's grid is the
        # qualifying order
        c = self.cells([("BRH 1", True), ("BRH 2", True), ("BRH 3", False), ("DON 1", False), ("DON 2", True)])
        self.assertEqual(compare.round_poles(c, 2016), 1)

    def test_before_2003_any_marked_race_counts_once_a_round(self):
        c = self.cells([("OUL 1", True), ("OUL 2", True), ("SIL 1", False), ("SIL 2", True)])
        self.assertEqual(compare.round_poles(c, 1995), 2)

    def test_back_to_back_rounds_at_one_venue_are_two_rounds(self):
        c = self.cells([("BRH 1", True), ("BRH 2", False), ("BRH 1", True), ("BRH 2", False)])
        self.assertEqual(compare.round_poles(c, 2005), 2)


class TestTeamsAndClasses(unittest.TestCase):

    def test_initials_match_the_full_team_name(self):
        self.assertTrue(compare.team_match("WSR", "West Surrey Racing"))
        self.assertTrue(compare.team_match("Team PSP", "Petronas Syntium Proton"))

    def test_different_teams_do_not_match(self):
        self.assertFalse(compare.team_match("Motorbase Performance", "Pirtek Racing"))

    def test_lower_classes(self):
        self.assertTrue(compare.lower_class("P", 2003))
        self.assertTrue(compare.lower_class("Class B", 1990))
        self.assertTrue(compare.lower_class("C", 1989))
        self.assertFalse(compare.lower_class("C", 1995))
        self.assertFalse(compare.lower_class("T", 2001))


class TestBookLines(unittest.TestCase):

    TEXT = "\n".join([
        "RACE CLASSIFICATION - ROUND 23 - AMENDED",
        "POS NO CL DRIVER                         NAT CAR",
        "  1   11          Fabrizio GIOVANARDI    ITA Vauxhall Astra Sport Hatch   24:39.414   26",
        "  2   10          Gavin SMITH            IRL Vauxhall Astra Sport Hatch   24:43.720   26",
        "                                                  NOT CLASSIFIED",
        "      20   Shaun WATSON-SMITH RSA Proton Impian          6:52.118        8     D.N.F.",
        "      22    I     C BUTLER-HENDERSON GBR Vauxhall Astra Coupe     16:25.147       19     D.N.F.",
        "DNF 29    I   Paul O'NEILL                                         12:54.598",
        "                                                  FASTEST LAP",
        "      6    I      Colin TURKINGTON             MG ZS                               53.745",
        "Car 24 Excluded from Results - Technical Infringements",
        "LAP CHART - ROUND 23",
    ])

    def test_line_reader_reads_places_and_statuses(self):
        rows = tsl_books.generic_rows(self.TEXT)[23]
        got = {(r["no"], r["name"], r["st"]) for r in rows}
        self.assertIn((11, "Fabrizio GIOVANARDI", 1), got)
        # one space before the nationality: the code is not part of the name
        self.assertIn((20, "Shaun WATSON-SMITH", "DNF"), got)
        # a first name printed as a lone initial (2004 Brands Hatch and Croft)
        self.assertIn((22, "C BUTLER-HENDERSON", "DNF"), got)
        # status printed in the place column
        self.assertIn((29, "Paul O'NEILL", "DNF"), got)
        # the FASTEST LAP block is not a classification row
        self.assertNotIn(6, {r["no"] for r in rows})

    def test_exclusion_note_belongs_to_its_race(self):
        self.assertEqual(tsl_books.exclusions(self.TEXT), {23: {24: "Car 24 Excluded from Results - Technical Infringements"}})

    def test_qualifying_disqualification_is_not_a_race_exclusion(self):
        text = "QUALIFYING - ROUND 4 - CLASSIFICATION\nCar 52 - Disqualified from Qualifying - TR16.2.2\n"
        self.assertEqual(tsl_books.exclusions(text), {})

    # 2012 R1 Race 3 layout: the name line and the status line are printed apart
    RED_FLAG = "\n".join([
        "ROUND 3 - RED FLAG STOP - INFORMATION SHEET ONLY",
        "   1 8     I",
        "                 Rob COLLARD (GBR)                          BMW 320si          2   1:44.596",
        "                                                                NOT CLASSIFIED",
        "                 Nick FOSTER (GBR)",
        "DNF 18     I                                                BMW 320si          0",
        "                 eBay Motors",
        "                                                              FASTEST LAP",
        "      4    I                                                                   2    49.364",
        "ROUND 3 - SECOND PART - CLASSIFICATION",
        "   1 99          Jason PLATO (GBR)                          MG6               20   16:41.826",
        "                                                                NOT CLASSIFIED",
        "DNF 4      I",
        "                 Mat JACKSON (GBR)                          Ford Focus         0",
    ])

    def test_first_part_retiree_is_read_from_the_red_flag_sheet(self):
        got = tsl_books.first_part_retirees(self.RED_FLAG)
        self.assertEqual([(r["no"], r["name"], r["st"]) for r in got[3]], [(18, "Nick FOSTER", "DNF")])

    def test_first_part_retiree_is_added_only_when_the_final_result_lacks_it(self):
        rows = {(1, "Race 3"): [{"name": "Jason PLATO", "no": 99, "st": 1},
                                {"name": "Mat JACKSON", "no": 4, "st": "DNF"}]}
        added = tsl_books.add_first_part(1, self.RED_FLAG, ["Race 3"], rows)
        self.assertEqual(added, [(1, "Race 3", 18, "Nick FOSTER", "DNF")])
        self.assertEqual(tsl_books.add_first_part(1, self.RED_FLAG, ["Race 3"], rows), [])


class TestAmendedPrinting(unittest.TestCase):

    def test_an_amended_printing_beats_a_later_plain_one(self):
        # 2024 R1 Race 1: the provisional result is printed after the amended one
        text = "\n".join([
            "ROUND 1 - CLASSIFICATION - AMENDED",
            " 14  33  Adam MORGAN (GBR)",
            "ROUND 1 - LAP CHART",
            "ROUND 1 - CLASSIFICATION",
            "  8  33  Adam MORGAN (GBR)",
            "ROUND 2 - CLASSIFICATION",
            "  1   9  Jake HILL (GBR)",
        ])
        out = tsl_books.prefer_amended(text)
        self.assertIn(" 14  33  Adam MORGAN", out)
        self.assertNotIn("  8  33  Adam MORGAN", out)
        # a race with no amended printing is left alone
        self.assertIn("Jake HILL", out)


class TestStandingsRow(unittest.TestCase):

    def test_layout_b_reads_total_podium_columns_and_cells(self):
        # 2013-2023: no, name, team, total, wins, 2nds, 3rds, then a cell a race
        line = "1 4 Andrew JORDAN GBR Pirtek Racing 6 2 1 1 3 2 1"
        row = tsl_standings.parse_row(line, "B", 3, True)
        self.assertEqual(row["pos"], 1)
        self.assertEqual(row["no"], 4)
        self.assertEqual(row["name"], "Andrew JORDAN")
        self.assertEqual((row["total"], row["wins"], row["seconds"], row["thirds"]), (6, 2, 1, 1))
        self.assertEqual(row["cells"], [3, 2, 1])


class TestDriverDB(unittest.TestCase):

    def test_reads_standings_from_the_flight_data(self):
        blob = ('"initialStandingsWithType":{"data":[{"overall_position":1,"overall_points":100,"num_events":30,'
                '"num_wins":5,"num_podiums":10,"num_poles":2,"num_fast_laps":3,"team_name":"Team X",'
                '"driver":{"first_name":"Ash","last_name":"Sutton","ddb_url":"ash-sutton"}}]}')
        esc = blob.replace("\\", "\\\\").replace('"', '\\"')
        html = f'<script>self.__next_f.push([1,"{esc}"])</script>'
        rows = driverdb.parse(html)
        self.assertEqual(len(rows), 1)
        self.assertEqual(rows[0]["name"], "Ash Sutton")
        self.assertEqual((rows[0]["pos"], rows[0]["wins"], rows[0]["fastestLaps"]), (1, 5, 3))


if __name__ == "__main__":
    unittest.main()
