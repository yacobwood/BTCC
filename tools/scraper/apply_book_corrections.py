#!/usr/bin/env python3
"""
Apply the TSL book corrections found by the driver stats audit to the app's
race rows. Phase 1 of the single driver stats table plan (one-off).

Compares every Race 1-3 row of src/assets/data/season_{2004..2025}.json and
data/results2026.json with the audit's book extract
(docs/driver-stats-audit/sources/tsl_books.json) and writes back:

- fastest-lap flags, as settled race by race in sources/race_votes.json
- places from the amended classification. Points are kept, since the race
  points already follow the official standings cells.
- a "status" of DNS or DQ on rows the app shows as plain retirements
  (results2026.json already uses status DNF / DQ / NC this way)
- rows the book classifies but the app lacks (ADDED_ROWS, read by hand)
- a "status" of DNS on rows of cars the book leaves out of the race
  (NOT_STARTED, read by hand)
- class letters and team names in the official table that the TSL
  standings print otherwise (TABLE_FIXES, read by hand)

Rows only the app has are kept when the car appears in the book's sector
analysis for that race. NOT_STARTED lists the exceptions found by the phase
2 audit rerun: the car is missing from the classification and its sector
analysis entry holds no lap, so it did not start. Results amended after the
book was printed (compare.BOOK_OVERRIDES) keep the app's places.

The copies derived from those rows then move by exactly what the
corrections changed: the standings' countback figures (seconds, thirds),
driverStats (the Stats tab), drivers.json history and the website copies
(data/results{year}.json). races and dnfs in driverStats are left for the
phase 2 generator, which stops counting a DNS as a start.

Every change is logged to docs/driver-stats-audit/corrections_log.json.
Files are edited in place (json_splice), so only changed rows show in a diff.
A second run finds nothing to change and keeps the log.

    python apply_book_corrections.py            # dry run: print the changes
    python apply_book_corrections.py --write
"""

from __future__ import annotations

import argparse
import collections
import copy
import json
import sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
ROOT = HERE.parents[1]
sys.path.insert(0, str(HERE))
sys.path.insert(0, str(HERE / "audit"))

import json_splice  # noqa: E402
import career_stats  # noqa: E402  (the drivers.json history rule)
import compare  # noqa: E402  (audit: FL_VOTES, BOOK_OVERRIDES, to_int)
from resolve import resolve  # noqa: E402

SEASONS = ROOT / "src" / "assets" / "data"
DATA = ROOT / "data"
AUDIT = ROOT / "docs" / "driver-stats-audit"
RACES = ("Race 1", "Race 2", "Race 3")

# Rows the book prints and the app lacks. Laps, gaps and best laps are read
# from the book line; the driver's spelling and team come from the app's own
# rows for that season. Points come from the official standings cells.
ADDED_ROWS = {
    # NOT CLASSIFIED under the initial "C BUTLER-HENDERSON" (round 5)
    (2004, 2, "Race 2"): [
        {"name": "Charlie Butler-Henderson", "no": 22, "pos": 0, "status": "DNF", "laps": 19,
         "gap": "+5 Laps", "bestLap": "0:50.169"}],
    (2005, 1, "Race 1"): [
        {"name": "James Kaye", "no": 10, "pos": 0, "status": "DNF", "laps": 13, "bestLap": "1:13.418"},
        {"name": "Richard Williams", "no": 77, "pos": 0, "status": "NC", "laps": 13, "bestLap": "1:18.344"}],
    (2005, 1, "Race 2"): [{"name": "James Kaye", "no": 10, "pos": 0, "status": "DNF", "laps": 1}],
    (2005, 1, "Race 3"): [{"name": "James Kaye", "no": 10, "pos": 0, "status": "DNF", "laps": 0}],
    (2006, 10, "Race 2"): [
        {"name": "Richard Marsh", "no": 16, "pos": 12, "laps": 14, "gap": "+37.225", "bestLap": "1:03.433"},
        {"name": "Mark Smith", "no": 66, "pos": 13, "laps": 14, "gap": "+38.355", "bestLap": "1:03.090"},
        {"name": "Darren Dowling", "no": 42, "pos": 14, "laps": 14, "gap": "+41.794", "bestLap": "1:03.611"},
        {"name": "Nick Leason", "no": 19, "pos": 15, "laps": 14, "gap": "+51.142", "bestLap": "1:02.883"},
        {"name": "Chris Stockton", "no": 43, "pos": 16, "laps": 14, "gap": "+52.023", "bestLap": "1:03.655"},
        {"name": "Mark Jones", "no": 79, "pos": 0, "status": "NC", "laps": 5, "bestLap": "1:06.459"}],
    # "Car 48 Excluded from results - Flag Infringements": the book prints
    # only the amended classification, so the lap count is not printed
    (2007, 1, "Race 1"): [{"name": "Mat Jackson", "no": 48, "pos": 0, "status": "DQ", "laps": 0}],
    (2014, 10, "Race 1"): [{"name": "Matt Neal", "no": 4, "pos": 0, "status": "DNF", "laps": 0}],
    (2014, 10, "Race 2"): [
        {"name": "Daniel Welch", "no": 12, "pos": 0, "status": "DNF", "laps": 12, "bestLap": "1:36.464"},
        {"name": "Alain Menu", "no": 9, "pos": 0, "status": "DNF", "laps": 0}],
    (2017, 9, "Race 1"): [
        {"name": "Rob Collard", "no": 5, "pos": 0, "status": "DNF", "laps": 13, "bestLap": "1:00.367"},
        {"name": "Will Burns", "no": 61, "pos": 0, "status": "DNF", "laps": 13, "bestLap": "1:00.363"}],
}
# Cars the app shows as 0-lap retirements that the book leaves out of the
# race: neither classified nor listed NOT CLASSIFIED, and a sector analysis
# entry with no lap under it (a car that starts and stops before a lap is
# printed "0 D.N.F.", as Richard Marsh at Mondello 2004 round 14). Wikipedia's
# season DNF counts agree with the book for each.
NOT_STARTED = {
    (2004, 5, "Race 2"): ["Shaun Watson-Smith"],          # Mondello round 14 (amended result)
    (2004, 9, "Race 2"): ["Stefan Hodgetts"],             # Snetterton round 26
    (2005, 3, "Race 2"): ["Mark Proctor", "Richard Williams"],  # Brands Hatch Indy round 8
    (2005, 4, "Race 2"): ["Ian Curley", "James Kaye"],    # Oulton Park round 11
    (2005, 8, "Race 1"): ["Richard Williams"],            # Knockhill round 22
}

# A book status that the app keeps as a different non-finish. "NS" is the
# book's later spelling of DNS (Adam Morgan, 2024 Brands Hatch GP Race 2).
STATUS_FOR = {"DNS": "DNS", "NS": "DNS", "EX": "DQ"}

# Official table fields the TSL standings print differently: (year, driver,
# field, value, source). Each class change has the drivers' table and the
# Independents Trophy table agreeing. Each team is the entry name TSL prints
# for that car alone, which Wikipedia also gives.
TSL_PTS = "https://www.tsl-timing.com/file/?f=TOCA"
TABLE_FIXES = [
    (2010, "Philip Glew", "cls", "I", "Post Race Docs/Chapionship points/2010.pdf (Independents Trophy)"),
    (2010, "Matthew Hamilton", "cls", "I", "Post Race Docs/Chapionship points/2010.pdf (Independents Trophy)"),
    (2011, "Árón Taylor-Smith", "cls", "I", f"{TSL_PTS}/2011/114103ptstrg.pdf (drivers table + Independents Trophy)"),
    (2012, "Árón Taylor-Smith", "cls", "I", f"{TSL_PTS}/2012/124203ptstrg.pdf (drivers table + Independents Trophy)"),
    (2013, "Tom Barley", "cls", "I", "Post Race Docs/Chapionship points/2013.pdf (Independents Trophy)"),
    (2013, "Árón Taylor-Smith", "cls", "I", "Post Race Docs/Chapionship points/2013.pdf (Independents Trophy)"),
    (2015, "Andrew Jordan", "team", "MG Pirtek Racing",
     "Post Race Docs/Chapionship points/2015.pdf (\"MG P\", shortened) + Wikipedia"),
    (2016, "Andrew Jordan", "team", "Pirtek Racing", "Post Race Docs/Chapionship points/2016.pdf + Wikipedia"),
    (2024, "Scott Sumpton", "cls", "I", "Post Race Docs/Chapionship points/2024.pdf (Cl column + Independents Trophy)"),
]


def load(path):
    text = path.read_text(encoding="utf-8")
    return text, json.loads(text)


def standings_cells(year):
    """{person: [points per championship race]} from the TSL standings."""
    st = json.loads((AUDIT / "sources" / "tsl_standings.json").read_text())["years"].get(str(year))
    if not st:
        return {}
    return {resolve(r["name"], year): r.get("cells") or [] for r in st["drivers"] if r.get("name")}


def person(name, year):
    return resolve(name, year) or name


def spelling_in(season, who, year):
    """The spelling and team the app uses for a person in a season."""
    for r in season["rounds"]:
        for race in r["races"]:
            for x in race["results"]:
                if person(x["driver"], year) == who:
                    return x["driver"], x.get("team")
    return None, None


def team_near(season, rnd, who, year):
    """The person's team in the same round, else the nearest round."""
    rounds = sorted(season["rounds"], key=lambda r: abs(r["round"] - rnd))
    for r in rounds:
        for race in r["races"]:
            for x in race["results"]:
                if person(x["driver"], year) == who and x.get("team"):
                    return x["team"]
    return None


def non_finisher_gap(rows, laps, status="DNF", skip=None):
    """The race's own convention for a non-finisher's gap: "+N Laps" or the
    status word ("DNF"), as its other non-finishers have it, else blank.
    skip: the row being changed, whose gap is still a finisher's."""
    others = [x for x in rows if x is not skip and not compare.to_int(x.get("pos"))]
    gaps = [str(x.get("gap") or "") for x in others]
    if any(g.endswith("Laps") for g in gaps):
        lead = max((x.get("laps") or 0) for x in rows)
        return f"+{lead - laps} Laps"
    if any(g in ("DNF", "NC", "DQ", "DNS") for g in gaps):
        return status
    return ""


def new_row(spec, template, rows, driver, team, points):
    row = {}
    for k in template:
        if k == "pos":
            row[k] = spec["pos"]
        elif k == "no":
            row[k] = spec["no"]
        elif k == "driver":
            row[k] = driver
        elif k == "team":
            row[k] = team or ""
        elif k == "laps":
            row[k] = spec["laps"]
        elif k == "gap":
            row[k] = spec.get("gap") or (non_finisher_gap(rows, spec["laps"], spec.get("status") or "DNF")
                                         if spec["pos"] == 0 else "")
        elif k == "bestLap":
            row[k] = spec.get("bestLap", "")
        elif k == "points":
            row[k] = points
        elif k in ("fl", "l", "p"):
            row[k] = False
        elif k == "displayTime":
            row[k] = spec.get("gap") or "-"
        else:
            row[k] = "" if isinstance(template[k], str) else template[k]
    if spec.get("status"):
        row["status"] = spec["status"]
    return row


def order(rows):
    """Classified rows in finishing order, then non-finishers as they were."""
    cl = sorted((x for x in rows if compare.to_int(x.get("pos"))), key=lambda x: compare.to_int(x["pos"]))
    return cl + [x for x in rows if not compare.to_int(x.get("pos"))]


def correct_year(year, books, log):
    path = DATA / "results2026.json" if year == 2026 else SEASONS / f"season_{year}.json"
    text, season = load(path)
    fl_key = "fastestLap" if year == 2026 else "fl"
    cells = standings_cells(year)
    book = {r["round"]: r for r in books[str(year)]["rounds"]}
    edits = []
    race_index = -1
    for ri, rd in enumerate(season["rounds"]):
        b = book.get(rd["round"], {})
        bl = {x["label"]: x for x in b.get("races", [])}
        for ji, race in enumerate(rd["races"]):
            label = race["label"]
            if label not in RACES:
                continue
            race_index += 1
            key = (year, rd["round"], label)
            ref = b.get("ref")
            br = bl.get(label) or {}
            rows = copy.deepcopy(race["results"])
            changes = []

            def note(who, what, old, new, source=ref):
                changes.append({"year": year, "round": rd["round"], "race": label, "driver": who,
                                "change": what, "from": old, "to": new, "source": source})

            override = key in compare.BOOK_OVERRIDES
            bk = {}
            for x in br.get("rows") or []:
                n = resolve(x.get("name") or "", year)
                if n:
                    bk.setdefault(n, x)
            for x in rows:
                who = person(x["driver"], year)
                bx = bk.get(who)
                if not bx or override:
                    continue
                st, pos = bx["st"], compare.to_int(x.get("pos")) or 0
                if isinstance(st, int):
                    if pos != st:
                        note(x["driver"], "place", pos, st)
                        x["pos"] = st
                elif st in STATUS_FOR:
                    if pos:
                        note(x["driver"], "place", pos, 0)
                        x["pos"] = 0
                    if x.get("status") != STATUS_FOR[st]:
                        note(x["driver"], "status", x.get("status"), STATUS_FOR[st])
                        x["status"] = STATUS_FOR[st]
                elif pos:  # DNF / NC in the book, classified in the app
                    # 2006 Silverstone Race 2: Turkington retired between the
                    # two parts of a red-flagged race. The amended sheet prints
                    # "0 D.N.F. N/A", so laps, time and best lap go blank.
                    note(x["driver"], "place", pos, 0)
                    x["pos"] = 0
                    x["status"] = "DNF" if st == "DNF" else "NC"
                    if st == "DNF" and bx.get("laps") is None:
                        x["laps"] = 0
                        for k in ("time", "bestLap", "avgLapSpeed"):
                            if k in x:
                                x[k] = ""
                    if "gap" in x:
                        x["gap"] = non_finisher_gap(rows, x["laps"], x["status"], skip=x)
                    if "displayTime" in x:
                        x["displayTime"] = "-"
            for name in NOT_STARTED.get(key, []):
                who = person(name, year)
                x = next((x for x in rows if person(x["driver"], year) == who), None)
                if x is None:
                    raise ValueError(f"NOT_STARTED: no row for {name} in {key}")
                if x.get("status") == "DNS":
                    continue
                note(x["driver"], "status", x.get("status"), "DNS", ref + " (not in the classification)")
                if compare.to_int(x.get("laps")):
                    note(x["driver"], "laps", x.get("laps"), 0, ref + " (no lap in the sector analysis)")
                x["pos"], x["status"], x["laps"] = 0, "DNS", 0
                for k in ("time", "bestLap", "avgLapSpeed"):
                    if k in x:
                        x[k] = ""
                if "gap" in x:
                    x["gap"] = non_finisher_gap(rows, 0, "DNS", skip=x)
                if "displayTime" in x:
                    x["displayTime"] = "-"
            for spec in ADDED_ROWS.get(key, []):
                who = person(spec["name"], year)
                if any(person(x["driver"], year) == who for x in rows):
                    continue
                spelled, _ = spelling_in(season, who, year)
                team = team_near(season, rd["round"], who, year)
                pts_cells = cells.get(who) or []
                points = pts_cells[race_index] if race_index < len(pts_cells) and year != 2026 else 0
                template = next((x for x in rows if not compare.to_int(x.get("pos"))), rows[-1]) \
                    if spec["pos"] == 0 else rows[-1]
                rows.append(new_row(spec, template, rows, spelled or spec["name"], team, points or 0))
                note(spelled or spec["name"], "row added", None,
                     spec.get("status") or spec["pos"])
            # fastest lap
            voted = compare.FL_VOTES.get(key)
            if voted:
                want = {resolve(n, year) for n in voted}
                for x in rows:
                    has = bool(x.get(fl_key))
                    should = person(x["driver"], year) in want
                    if has != should:
                        note(x["driver"], "fastest lap", has, should, ref + " + race vote")
                        if should or fl_key == "fl":
                            x[fl_key] = should
                        else:
                            x.pop(fl_key, None)
            if changes:
                rows = order(rows)
                edits.append(("set", ("rounds", ri, "races", ji, "results"), rows))
                log.extend(changes)
    for y, who, field, value, source in TABLE_FIXES:
        if y != year:
            continue
        i = next((i for i, d in enumerate(season["drivers"]) if d["name"] == who), None)
        if i is None:
            raise SystemExit(f"{year} {who}: no official table row to correct")
        old = season["drivers"][i].get(field)
        if old != value:
            log.append({"year": year, "round": None, "race": "table", "driver": who,
                        "change": field, "from": old, "to": value, "source": source})
            edits.append(("set", ("drivers", i, field), value))
    if not edits:
        return path, text, text
    return path, text, json_splice.apply(text, edits, ensure_ascii=ascii_mode(text))


def ascii_mode(text):
    """Whether a file escapes non-ASCII (results2026.json writes \\u00c1)."""
    return "\\u00" in text or not any(ord(c) > 127 for c in text)


# ---------------------------------------------------------------------------
# Derived copies. The phase 2 generator will rebuild all of these. Until then
# each one moves by exactly what the corrections changed, so the app, the
# website and the data tests keep agreeing with the race rows.
# ---------------------------------------------------------------------------

COUNTBACK_FIELDS = ("wins", "seconds", "thirds")       # season standings
STATS_FIELDS = ("wins", "podiums", "poles", "fastestLaps")  # Stats tab
HISTORY_FIELDS = ("wins", "podiums", "fastestLaps", "dnfs")  # drivers.json


def race_counts(rounds):
    """{driver: Counter} over Races 1-3 as the Stats tab counts them, with
    poles one a round (the round's first flagged row)."""
    c = collections.defaultdict(collections.Counter)
    for r in rounds:
        pole = None
        for race in r["races"]:
            if race["label"] not in RACES:
                continue
            for x in race["results"]:
                pos = compare.to_int(x.get("pos")) or 0
                k = c[x["driver"]]
                k["wins"] += pos == 1
                k["seconds"] += pos == 2
                k["thirds"] += pos == 3
                k["podiums"] += 1 <= pos <= 3
                k["fastestLaps"] += bool(x.get("fl") or x.get("fastestLap"))
                if pole is None and x.get("p"):
                    pole = x["driver"]
        if pole:
            c[pole]["poles"] += 1
    return c


def carry(entry, name, fields, old, new, path, edits, derived, label):
    """Moves each field to the corrected rows' figure where the stored value
    followed the old rows. A value that already disagreed is reported and left."""
    for k in fields:
        before, after = old.get(k, 0), new.get(k, 0)
        if k not in entry or before == after:
            continue
        note = {"file": label, "entry": name, "field": k, "from": entry[k], "to": after}
        if entry[k] != before:
            derived.append({**note, "to": entry[k], "left": f"stored {entry[k]} did not follow the rows ({before})"})
            continue
        edits.append(("set", path + (k,), after))
        derived.append(note)


def sync_season(year, before, text, derived):
    """The season file's own derived copies: the standings' countback figures
    and the Stats tab's driverStats. races and dnfs wait for the phase 2
    generator, which stops counting a DNS as a start."""
    after = json.loads(text)
    old, new = race_counts(before["rounds"]), race_counts(after["rounds"])
    label = f"src/assets/data/season_{year}.json"
    edits = []
    for i, d in enumerate(after.get("drivers") or []):
        carry(d, d["name"], COUNTBACK_FIELDS, old[d["name"]], new[d["name"]],
              ("drivers", i), edits, derived, label + " drivers")
    for i, e in enumerate(after.get("driverStats") or []):
        carry(e, e["driver"], STATS_FIELDS, old[e["driver"]], new[e["driver"]],
              ("driverStats", i), edits, derived, label + " driverStats")
    return json_splice.apply(text, edits, ensure_ascii=ascii_mode(text)) if edits else text


def sync_history(befores, afters, derived):
    """drivers.json history, counted as career_stats.compute_year_standings
    counts it (the rule the Jest consistency test ports)."""
    path = DATA / "drivers.json"
    text, doc = load(path)
    edits = []
    for y in sorted(afters):
        old = career_stats.compute_year_standings(befores[y]["rounds"], y)
        new = career_stats.compute_year_standings(afters[y]["rounds"], y)
        for i, d in enumerate(doc["drivers"]):
            key = career_stats.get_driver({"driver": d["name"]})
            if key not in new:
                continue
            for j, h in enumerate(d.get("history") or []):
                if h.get("year") == y:
                    carry(h, d["name"], HISTORY_FIELDS, old.get(key, {}), new[key],
                          ("drivers", i, "history", j), edits, derived, f"data/drivers.json {y}")
    return path, text, (json_splice.apply(text, edits, ensure_ascii=ascii_mode(text)) if edits else text)


def web_row(b, w_rows, web, year):
    """A website-copy row for a race row the copy lacks, in the copy's own
    keys, spelling and non-finisher gap style."""
    who = person(b["driver"], year)
    spelled, team = spelling_in(web, who, year)
    classified = bool(compare.to_int(b.get("pos")))
    template = next((x for x in w_rows if bool(compare.to_int(x.get("pos"))) == classified
                     and compare.to_int(x.get("pos")) != 1), w_rows[-1])
    row = {}
    for k, v in template.items():
        if k in ("pos", "no", "laps", "points", "bestLap"):
            row[k] = b.get(k, "" if k == "bestLap" else 0)
        elif k == "driver":
            row[k] = spelled or b["driver"]
        elif k == "team":
            row[k] = b.get("team") or team or ""
        elif k == "gap":
            row[k] = b.get("gap") if classified else \
                non_finisher_gap(w_rows, b.get("laps") or 0, b.get("status") or "DNF")
        elif k in ("fl", "p"):
            row[k] = bool(b.get(k))
        else:
            row[k] = "" if isinstance(v, str) else v
    if b.get("status"):
        row["status"] = b["status"]
    return row


def mirror_year(year, after, races, derived):
    """Brings the website copy (data/results{year}.json) into line with the
    corrected races: places, points, statuses, fastest-lap flags where the
    copy carries them and the added rows."""
    path = DATA / f"results{year}.json"
    if year == 2026 or not path.exists():
        return None
    text, web = load(path)
    label = f"data/results{year}.json"
    edits = []
    for rnd, label_ in sorted(races):
        b_rows = next(x for r in after["rounds"] if r["round"] == rnd
                      for x in r["races"] if x["label"] == label_)["results"]
        ri = next(i for i, r in enumerate(web["rounds"]) if r["round"] == rnd)
        ji = next(j for j, x in enumerate(web["rounds"][ri]["races"]) if x["label"] == label_)
        w_old = web["rounds"][ri]["races"][ji]["results"]
        # The copy keeps its own row order: fields change in place, rows it
        # lacks go after its non-finishers, and only moved places re-sort.
        unmatched = {person(b["driver"], year): b for b in b_rows}
        out, changed = [], False
        for orig in w_old:
            b = unmatched.pop(person(orig["driver"], year), None)
            w = dict(orig)
            if b is not None:
                was = compare.to_int(w.get("pos")) or 0
                w["pos"], w["points"] = b["pos"], b["points"]
                if "fl" in w:
                    w["fl"] = bool(b.get("fl"))
                if b.get("status"):
                    w["status"] = b["status"]
                # An exclusion (DQ) keeps the car's on-road timing, as the
                # bundled row does. A finisher the book shows retired takes
                # its laps.
                if was and not b["pos"] and b.get("status") in ("DNF", "NC"):
                    w["laps"] = b.get("laps", w.get("laps"))
                    for k in ("time", "bestLap", "avgLapSpeed"):
                        if k in w and not b.get(k):
                            w[k] = ""
                    w["gap"] = non_finisher_gap(w_old, w["laps"] or 0, w["status"], skip=orig)
                for k in ("pos", "points", "fl", "status", "laps", "gap"):
                    if orig.get(k) != w.get(k):
                        changed = True
                        derived.append({"file": label, "entry": w["driver"], "field": f"{rnd} {label_} {k}",
                                        "from": orig.get(k), "to": w.get(k)})
            out.append(w)
        for b in unmatched.values():
            w = web_row(b, w_old, web, year)
            changed = True
            derived.append({"file": label, "entry": w["driver"], "field": f"{rnd} {label_} row",
                            "from": None, "to": b.get("status") or b["pos"]})
            out.append(w)
        if changed:
            edits.append(("set", ("rounds", ri, "races", ji, "results"), order(out)))
    return path, text, (json_splice.apply(text, edits, ensure_ascii=ascii_mode(text)) if edits else text)


def main(argv=None):
    ap = argparse.ArgumentParser(description=__doc__.split("\n\n")[0])
    ap.add_argument("--write", action="store_true")
    args = ap.parse_args(argv)
    books = json.loads((AUDIT / "sources" / "tsl_books.json").read_text())["years"]
    log, derived, outputs = [], [], []
    befores, afters = {}, {}
    for year in range(2004, 2027):
        path, old, new = correct_year(year, books, log)
        if new == old:
            continue
        befores[year], afters[year] = json.loads(old), json.loads(new)
        if year < 2026:
            new = sync_season(year, befores[year], new, derived)
        outputs.append((path, old, new))
        mirrored = mirror_year(year, afters[year], {(c["round"], c["race"]) for c in log
                                                    if c["year"] == year and c["race"] in RACES}, derived)
        if mirrored:
            outputs.append(mirrored)
    outputs.append(sync_history(befores, afters, derived))
    by = collections.Counter(c["change"] for c in log)
    for c in log:
        print(c["year"], c["round"], c["race"], c["driver"], c["change"], c["from"], "->", c["to"])
    for d in derived:
        print("  derived:", d["file"], d["entry"], d["field"], d["from"], "->", d["to"], d.get("left", ""))
    print(dict(by), "| derived:", sum("left" not in d for d in derived),
          "| left as they were:", sum("left" in d for d in derived))
    if not args.write:
        return
    if not log:
        print("Nothing to correct: the files already follow the books. Log kept.")
        return
    for path, old, new in outputs:
        if new != old:
            path.write_text(new, encoding="utf-8")
    # A later run adds to the log: the earlier corrections stay listed.
    path = AUDIT / "corrections_log.json"
    prev = json.loads(path.read_text()) if path.exists() else {"changes": [], "derived": []}
    out = {"generated": compare.TODAY, "note": "Race-row and official table corrections applied by "
           "tools/scraper/apply_book_corrections.py from the audit's book extract and race votes "
           "(table changes carry race \"table\"). "
           "\"derived\" lists the copies moved to match (standings countback, driverStats, "
           "drivers.json history, website copies). Since phase 2 build_driver_stats.py rebuilds "
           "driverStats and drivers.json history from the rows after every run.",
           "changes": prev["changes"] + log, "derived": prev["derived"] + derived}
    path.write_text(json.dumps(out, indent=1, ensure_ascii=False) + "\n")


if __name__ == "__main__":
    main()
