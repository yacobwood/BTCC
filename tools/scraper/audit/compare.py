"""Grade every app stat against the gathered sources.

Reads the app data (driver_careers.json, drivers.json, season_{y}.json,
results2026.json, standings.json, records.json) and the extracts in
docs/driver-stats-audit/sources/. Writes findings.json (every value that is
not plainly confirmed, plus the missing ones) and status.json (a code for
every driver, season and field, so the confirmed ones are on record too).

Verdicts: CONFIRMED, CONFIRMED_SINGLE, WRONG, DISPUTED, DEFINITIONAL,
MISSING, INTERNAL, UNCHECKED (no source covers it).
"""
from __future__ import annotations

import collections
import json
import re

from common import DATA, OUT, SEASONS, SRC, TODAY, key, load_json, save_json, surname_key
from resolve import first_compatible, resolve

FIELDS = ("team", "pos", "points", "wins", "podiums", "poles", "fastestLaps", "dnfs")
RACES = ("Race 1", "Race 2", "Race 3")
DNF_TOKENS = {"RET", "DNF", "NC", "DSQ", "DQ", "EX", "EXC", "RET‡", "NC‡"}
NOT_START = {"DNS", "WD", "DNQ", "DNA", "DNP", "C", "INJ", "NS", "DNPQ", "PO", "TD"}
# Places scoring in a race: 2004-2011 top 10, 2012+ top 15 (regulations)
TEAM_STOP = {"racing", "team", "motorsport", "motorsports", "with", "the", "uk", "and", "ltd", "sport", "by", "of",
             "gb", "plc", "co", "racin", "rac", "moto"}

# Resolved in earlier sessions with documentary evidence; kept so the
# comparison does not re-raise them as new.
KNOWN = {
    ("pole", 2017, 2): ("Rob Austin", "Book P1 Ashley Sutton had the qualifying times disallowed for track limits; the "
                        "official standings give Austin the pole point (Race 4 cell)."),
}
# Results amended after the book was printed (the local book holds the
# provisional classification). Applied to the book counts, with the evidence.
BOOK_OVERRIDES = {
    (2020, 7, "Race 2"): ({"Josh Cook": 1, "Matt Neal": 2},
                          "Neal crossed the line first; stewards added 0.7 s for last-lap contact with Cook, "
                          "who was awarded the win (autosport.com/btcc/news/152734, btcc.net/?p=53716, "
                          "touringcartimes.com/2020/10/11/josh-cook-inherits-race-two-win). The TSL standings "
                          "Wins column agrees (Cook 3)."),
}
# btcc.net figures the TSL documents contradict. The app keeps the TSL value;
# each becomes an entry in the report's btcc.net section.
BTCCNET_STALE = {
    ("Dan Cammish", "wins"): (18, 19, "TSL amended 2026 Brands Hatch GP Race 3 classification "
                              "(tsl-timing.com TOCA/2026/264103trg.pdf): Ricky Collard given a 5 s penalty, "
                              "Cammish classified first. btcc.net's statistics page still counts the "
                              "provisional result."),
    ("Ricky Collard", "wins"): (1, 0, "Same amended 2026 Brands Hatch GP Race 3 result: Collard dropped from "
                                "first after a 5 s penalty, so Collard has no BTCC win."),
}
# DriverDB seasons whose counts are known to follow other rules or be
# incomplete (checked against the book totals for every season)
DDB_UNRELIABLE = {"poles": {2006, 2008, 2011, 2013, 2014, 2015, 2016, 2022, 2023, 2024, 2025, 2026},
                  "fastestLaps": {2009, 2011, 2013, 2025, 2026},
                  "wins": {2005, 2011, 2026}, "podiums": {2005, 2006, 2007, 2011, 2026}, "events": {2026}}


# ---------------------------------------------------------------- helpers

def to_int(v):
    if v is None:
        return None
    if isinstance(v, bool):
        return int(v)
    if isinstance(v, int):
        return v
    m = re.match(r"^-?\d+", str(v).strip())
    return int(m.group(0)) if m else None


def pos_of(text):
    if text is None:
        return None
    t = str(text).strip()
    if t.upper().startswith("NC") or t in ("–", "-", ""):
        return 0 if t.upper().startswith("NC") else None
    return to_int(t)


def team_norm(t):
    t = re.sub(r"[^a-z0-9 ]", " ", (t or "").lower())
    return [w for w in t.split() if w]


def team_match(a, b):
    if not a or not b:
        return None
    na, nb = "".join(team_norm(a)), "".join(team_norm(b))
    if not na or not nb:
        return None
    if na.startswith(nb[:max(4, min(len(nb), 6))]) or nb.startswith(na[:max(4, min(len(na), 6))]):
        return True
    ta = {w for w in team_norm(a) if w not in TEAM_STOP and len(w) >= 3}
    tb = {w for w in team_norm(b) if w not in TEAM_STOP and len(w) >= 3}
    if ta & tb:
        return True
    # initials: "WSR" = West Surrey Racing, "Team PSP" = Petronas Syntium Proton
    for x, y in ((a, b), (b, a)):
        short = [w for w in team_norm(x) if w != "team"]
        initials = "".join(w[0] for w in team_norm(y) if w != "team")
        if len(short) == 1 and 2 <= len(short[0]) <= 5 and short[0] == initials:
            return True
    # truncated TSL columns ("Pirte", "Hond", "Airw")
    for x in ta:
        for y in tb:
            if len(x) >= 4 and len(y) >= 4 and (x.startswith(y) or y.startswith(x)):
                return True
    return False


def strip_title(name):
    return re.sub(r"^(Sir|Dr\.?)\s+", "", (name or "").strip())


def same_person(a, b):
    """Accent, title and nickname-insensitive identity for Records names."""
    a, b = strip_title(a), strip_title(b)
    if key(a) == key(b):
        return True
    sa, sb = a.split(), b.split()
    if not sa or not sb or key(sa[-1]) != key(sb[-1]):
        return False
    return first_compatible(a, b)


class Src:
    def __init__(self, name, value, ref, role="independent", note=None):
        self.name, self.value, self.ref, self.role, self.note = name, value, ref, role, note

    def j(self):
        d = {"source": self.name, "value": self.value, "ref": self.ref, "retrieved": TODAY}
        if self.role != "independent":
            d["role"] = self.role
        if self.note:
            d["note"] = self.note
        return d


# ---------------------------------------------------------------- loading

def load_app():
    careers = {c["name"]: c for c in load_json(DATA / "driver_careers.json")["drivers"]}
    dj = load_json(DATA / "drivers.json")
    grid = {}
    for d in dj["drivers"]:
        n = resolve(d["name"]) or d["name"]
        grid[n] = d
    tables, dstats, rows = {}, {}, {}
    for p in sorted(SEASONS.glob("season_*.json")):
        y = int(re.search(r"(\d{4})", p.name).group(1))
        s = load_json(p)
        tables[y] = {}
        for d in s["drivers"]:
            n = resolve(d["name"], y) or d["name"]
            tables[y][n] = d
        dstats[y] = collections.defaultdict(list)
        for d in s.get("driverStats", []):
            n = resolve(d["driver"], y) or d["driver"]
            dstats[y][n].append(d)
        rows[y] = s["rounds"]
    r26 = load_json(DATA / "results2026.json")
    rows[2026] = r26["rounds"]
    st26 = load_json(DATA / "standings.json")
    records = load_json(DATA / "records.json")["drivers"]
    return {"careers": careers, "grid": grid, "dj": dj, "tables": tables, "dstats": dstats, "rows": rows,
            "st26": st26, "records": records}


def app_2026(app):
    """2026 as the app shows it: live race rows (Race 1-3) + standings.json,
    with the app's own rules (pole = first flagged row a round)."""
    out = collections.defaultdict(lambda: {"wins": 0, "podiums": 0, "poles": 0, "fastestLaps": 0, "dnfs": 0,
                                           "starts": 0})
    for r in app["rows"][2026]:
        pole_done = False
        for race in r["races"]:
            for row in race["results"]:
                n = resolve(row["driver"], 2026) or row["driver"]
                if (row.get("pole") or row.get("p")) and not pole_done:
                    out[n]["poles"] += 1
                    pole_done = True
                if race["label"] not in RACES:
                    continue
                pos = row.get("pos") or 0
                out[n]["starts"] += 1
                if pos == 1:
                    out[n]["wins"] += 1
                if 1 <= pos <= 3:
                    out[n]["podiums"] += 1
                if row.get("fastestLap") or row.get("fl"):
                    out[n]["fastestLaps"] += 1
                if pos == 0:
                    out[n]["dnfs"] += 1
    for s in app["st26"]["standings"]:
        n = resolve(s["driver"], 2026) or s["driver"]
        out[n]["pos"] = s["pos"]
        out[n]["points"] = s["points"]
        out[n]["team"] = s.get("team")
        out[n]["cls"] = s.get("class")
    return out


def index_rows(app):
    """{year: {name: counts}} recounted from the app's own race rows (the
    rows the Results screen shows), Race 1-3 only. Used to name the cause
    of a difference: when these rows match the book but a derived figure
    does not, the fault is in the derived file, not the race data."""
    out = collections.defaultdict(lambda: collections.defaultdict(lambda: {
        "starts": 0, "wins": 0, "podiums": 0, "dnfs": 0, "poles": 0, "fastestLaps": 0, "points": 0}))
    for y, rounds in app["rows"].items():
        for r in rounds:
            pole_done = False
            for race in r.get("races", []):
                for row in race.get("results", []):
                    n = resolve(row["driver"], y) or row["driver"]
                    c = out[y][n]
                    c["points"] += to_int(row.get("points")) or 0
                    if (row.get("pole") or row.get("p")) and not pole_done:
                        c["poles"] += 1
                        pole_done = True
                    if race.get("label") not in RACES:
                        continue
                    pos = to_int(row.get("pos")) or 0
                    c["starts"] += 1
                    if pos == 1:
                        c["wins"] += 1
                    if 1 <= pos <= 3:
                        c["podiums"] += 1
                    if pos == 0:
                        c["dnfs"] += 1
                    if row.get("fl") or row.get("fastestLap"):
                        c["fastestLaps"] += 1
    return out


CAUSES = {
    "dnfs": ("career_stats.py skips every DNF in a round where the driver shows position 0 and 0 laps in "
             "all three races (a guard from before the padding rows were removed). The book lists these as "
             "retirements, so the career file undercounts them; the race rows are already right."),
    "derived": "The race rows already match the book; the derived figure was not rebuilt from them.",
    "rows": "The race rows themselves differ from the book, so the fix starts in the race data.",
    "grid": ("drivers.json history was typed in by hand (March 2026) and is what a current driver's profile "
             "shows. Its poles match Wikipedia's bold cells, which mark the first car on the grid of every "
             "race, not the qualifying pole. The race rows already match the book."),
    "records": ("records.json was last generated before the 12-20 padding fix and is curated by hand "
                "(compute_records.py cannot be rerun as is without losing curated values), so its starts, "
                "DNF and related figures still count the removed padding rows."),
}


def load_sources():
    st = load_json(SRC / "tsl_standings.json")
    books = load_json(SRC / "tsl_books.json")
    wiki = load_json(SRC / "wikipedia.json")
    ddb = load_json(SRC / "driverdb.json")
    bn = load_json(SRC / "btccnet.json")
    return st, books, wiki, ddb, bn


def index_standings(st):
    out = collections.defaultdict(dict)
    unresolved = []
    for y, d in st["years"].items():
        y = int(y)
        for r in d["drivers"]:
            if "name" not in r:
                continue
            n = resolve(r["name"], y)
            if not n:
                unresolved.append((y, r["name"]))
                n = r["name"]
            out[y][n] = {**r, "ref": d["ref"]["file"]}
        for r in d.get("production", []):
            n = resolve(r["name"], y) or r["name"]
            prow = {**r, "ref": d["ref"]["file"] + " (Production class table)", "production": True}
            if n in out[y]:
                out[y][n]["productionRow"] = prow  # ran in both classes (e.g. Paul Wallace 2003)
            else:
                out[y][n] = prow
    return out, unresolved


FL_VOTES = {}
_votes_path = SRC / "race_votes.json"
if _votes_path.exists():
    for _v in load_json(_votes_path)["races"]:
        if _v.get("answer") and _v["verdict"] != "unsettled":
            FL_VOTES[(_v["year"], _v["round"], _v["race"])] = _v["answer"]


def index_books(books):
    """{year: {name: counts}} with race refs for citations."""
    out = collections.defaultdict(lambda: collections.defaultdict(lambda: {
        "starts": 0, "wins": 0, "podiums": 0, "dnfs": 0, "poles": 0, "fastestLaps": 0,
        "winRaces": [], "podRaces": [], "dnfRaces": [], "poleRounds": [], "flRaces": [], "dnsRaces": [],
        "races": 0}))
    covered = collections.defaultdict(lambda: {"races": 0, "rows": 0, "fl": 0, "poles": 0, "refs": {}})
    unresolved = collections.Counter()
    for y, d in books["years"].items():
        y = int(y)
        for r in d["rounds"]:
            covered[y]["refs"][r["round"]] = r.get("ref")
            if r.get("pole"):
                covered[y]["poles"] += 1
                k = ("pole", y, r["round"])
                pn = KNOWN[k][0] if k in KNOWN else resolve(r["pole"], y)
                if pn:
                    out[y][pn]["poles"] += 1
                    out[y][pn]["poleRounds"].append(r["round"])
                else:
                    unresolved[(y, r["pole"])] += 1
            for race in r["races"]:
                covered[y]["races"] += 1
                tag = f"R{r['round']} {race['label']}"
                # A race the fastest-lap vote settled (race_votes.py) uses
                # its answer: the provisional "FASTEST LAP" line sometimes
                # names a car whose bonus point the standings never gave.
                voted = FL_VOTES.get((y, r["round"], race["label"]))
                if voted is not None:
                    race = dict(race, fl=voted)
                for fn in race.get("fl") or []:
                    n = resolve(fn, y)
                    if n:
                        out[y][n]["fastestLaps"] += 1
                        out[y][n]["flRaces"].append(tag)
                if race.get("fl"):
                    covered[y]["fl"] += 1
                if not race.get("rows"):
                    continue
                covered[y]["rows"] += 1
                ov = BOOK_OVERRIDES.get((y, r["round"], race["label"]), ({}, None))[0]
                for row in race["rows"]:
                    n = resolve(row["name"], y)
                    if not n:
                        unresolved[(y, row["name"])] += 1
                        continue
                    c = out[y][n]
                    st = ov.get(n, row["st"])
                    stu = str(st).upper()
                    if stu in ("DNS", "NS", "WD"):  # DNC = "did not complete", printed under NOT CLASSIFIED with laps run
                        c["dnsRaces"].append(tag)
                        continue
                    c["starts"] += 1
                    if isinstance(st, int):
                        if st == 1:
                            c["wins"] += 1
                            c["winRaces"].append(tag)
                        if 1 <= st <= 3:
                            c["podiums"] += 1
                            c["podRaces"].append(tag)
                    else:
                        c["dnfs"] += 1
                        c["dnfRaces"].append(f"{tag} {stu}")
    return out, covered, unresolved


def round_poles(cells, year):
    """Wikipedia poles counted the app's way: one a round. Bold marks the
    first car on the grid of every race, so from 2003 only the first race
    of a round (its grid is the qualifying order) counts; before 2003 a round
    counts when any of its races is marked (pre_archive_seasons.json note)."""
    rounds, prev = [], None
    for c in cells:
        m = re.match(r"^([A-Z]{2,4})\s*(\d+)?", (c.get("venue") or "").strip())
        if not m:
            continue
        code, n = m.group(1), int(m.group(2) or 1)
        if prev is None or code != prev[0] or n <= prev[1]:
            rounds.append([])
        rounds[-1].append((n, bool(c.get("bold"))))
        prev = (code, n)
    if year >= 2003:
        return sum(1 for r in rounds if any(n == 1 and b for n, b in r))
    return sum(1 for r in rounds if any(b for _, b in r))


def lower_class(cls, year):
    """A class whose results btcc.net's all-time counts leave out:
    Production (2000-2003), Class B and T2, and Classes B-D before 1991."""
    c = str(cls or "").strip()
    if re.match(r"^(P|Prod|Production|B|Class B|T2)$", c, re.I):
        return True
    return year < 1991 and bool(re.match(r"^(Class )?[CD]$", c, re.I))


def index_wiki(wiki):
    """{name: {year: agg}}"""
    out = {}
    for name, d in wiki["drivers"].items():
        if not d.get("article"):
            continue
        years = {}
        for t in d.get("tables", []):
            for row in t["rows"]:
                y = row["year"]
                a = years.setdefault(y, {"teams": [], "cars": [], "cells": [], "pos": None, "points": None,
                                         "classes": []})
                if row.get("team") and row["team"] not in a["teams"]:
                    a["teams"].append(row["team"])
                if row.get("car") and row["car"] not in a["cars"]:
                    a["cars"].append(row["car"])
                if row.get("class") and row["class"] not in a["classes"]:
                    a["classes"].append(row["class"])
                low_row = lower_class(row.get("class"), y)
                a["cells"] += [dict(c, lowRow=low_row) for c in row["cells"] if c.get("res")]
                if a["pos"] is None and row.get("pos"):
                    a["pos"] = row["pos"]
                if a["points"] is None and row.get("points"):
                    a["points"] = row["points"]
        for y, a in years.items():
            cells = a["cells"]
            lower = a["classes"] and all(lower_class(c, y) for c in a["classes"])
            if lower:
                # Production / Class B: btcc.net counts none of that class's
                # results, and the app follows it (pre_archive_seasons.json)
                for k in ("wins", "podiums", "poles", "fastestLaps", "dnfs", "starts"):
                    a[k] = None
                a["posN"], a["pointsN"] = None, None
                a["lowerClass"] = True
                del a["cells"]
                continue
            # A driver in two classes in one year (Paul Wallace 2003,
            # Production and Touring): only the top class's results count
            # toward wins, podiums, poles and fastest laps.
            top = [c for c in cells if not c.get("lowRow")]
            if len(top) < len(cells):
                a["mixedClasses"] = True
            a["wins"] = sum(1 for c in top if c["res"] == "1")
            a["podiums"] = sum(1 for c in top if c["res"] in ("1", "2", "3"))
            a["poles"] = sum(1 for c in top if c.get("bold"))
            a["polesBold"] = a["poles"]
            a["polesRound"] = round_poles(top, y)
            a["fastestLaps"] = sum(1 for c in top if c.get("italic"))
            a["dnfs"] = sum(1 for c in cells if c["res"].upper() in DNF_TOKENS)
            a["starts"] = sum(1 for c in cells if c["res"].upper() not in NOT_START)
            a["posN"] = pos_of(a["pos"])
            a["pointsN"] = to_int(a["points"])
            del a["cells"]
        out[name] = {"url": d["url"], "article": d["article"], "years": years, "legend": d.get("legend", "")}
    return out


def index_ddb(ddb):
    out = collections.defaultdict(dict)
    unresolved = []
    for y, rows in ddb["years"].items():
        y = int(y)
        for r in rows:
            n = resolve(r["name"], y)
            if not n:
                unresolved.append((y, r["name"]))
                continue
            out[y][n] = r
    return out, unresolved


# ---------------------------------------------------------------- grading

def grade(app_value, primary, others, numeric=True, matcher=None):
    """Returns (verdict, proposed, confidence, note)."""
    eq = matcher or (lambda a, b: a == b)
    usable = [s for s in others if s.value is not None and s.role != "weak"]
    weak = [s for s in others if s.value is not None and s.role == "weak"]
    if primary is not None and primary.value is not None:
        agree = [s for s in usable if eq(s.value, primary.value)]
        if eq(app_value, primary.value):
            if agree:
                return "CONFIRMED", None, "confirmed", None
            alt = collections.Counter(s.value for s in usable if not eq(s.value, primary.value))
            if alt and alt.most_common(1)[0][1] >= 2:
                return ("DISPUTED", primary.value, "needs verification",
                        f"Matches {primary.name} but {alt.most_common(1)[0][1]} other sources give "
                        f"{alt.most_common(1)[0][0]}")
            return "CONFIRMED_SINGLE", None, "confirmed" if not usable else "estimate", None
        # app differs from the primary document
        if agree:
            return "WRONG", primary.value, "confirmed", None
        app_agree = [s for s in usable if eq(s.value, app_value)]
        if app_agree:
            return ("DISPUTED", primary.value, "needs verification",
                    f"{primary.name} gives {primary.value}; {', '.join(s.name for s in app_agree)} agree with the app")
        return "WRONG", primary.value, "estimate", f"Only {primary.name} covers this"
    # no primary document
    if not usable:
        if weak:
            return "UNCHECKED", None, None, None
        return "UNCHECKED", None, None, None
    agree = [s for s in usable if eq(s.value, app_value)]
    if agree and len(agree) == len(usable):
        origin = [s for s in agree if s.role == "origin"]
        if len(origin) == len(agree):
            return "CONFIRMED_SINGLE", None, "estimate", "Only the source the app's figure was taken from covers it"
        return "CONFIRMED", None, "confirmed" if len(agree) >= 2 else "estimate", None
    alt = collections.Counter(s.value for s in usable if not eq(s.value, app_value))
    best, n = alt.most_common(1)[0]
    if agree:
        return "DISPUTED", best, "needs verification", "Sources split"
    return ("WRONG" if n >= 2 else "DISPUTED"), best, ("estimate" if n >= 2 else "needs verification"), None


class Audit:
    def __init__(self):
        self.app = load_app()
        self.a26 = app_2026(self.app)
        self.rowc = index_rows(self.app)
        st, books, wiki, ddb, bn = load_sources()
        self.st, self.st_unres = index_standings(st)
        self.books, self.book_cov, self.book_unres = index_books(books)
        self.wiki = index_wiki(wiki)
        self.wiki_raw = wiki
        self.ddb, self.ddb_unres = index_ddb(ddb)
        self.bn = bn
        self.subjects = load_json(SRC / "subjects.json")["subjects"]
        self.findings, self.status, self.ties = [], {}, []
        self.seq = 0

    # -- output
    def add(self, subject, year, field, verdict, app_value, proposed, confidence, locs, sources, note=None,
            severity=None, cause=None):
        # the same correction reached two ways (btcc.net's wins table and
        # its profile counter): one finding with both sources
        for g in self.findings:
            if (g["driver"], g["year"], g["field"], g["verdict"], g["appValue"], g["proposedValue"]) == \
                    (subject["name"], year, field, verdict, app_value, proposed):
                names = {x["source"] for x in g["sources"]}
                g["sources"] += [x.j() for x in sources if x.name not in names]
                return g
        self.seq += 1
        f = {"id": f"F{self.seq:05d}", "driver": subject["name"], "slug": subject.get("slug"), "year": year,
             "field": field, "verdict": verdict, "confidence": confidence, "appValue": app_value,
             "proposedValue": proposed, "appLocations": locs, "sources": [s.j() for s in sources]}
        if note:
            f["note"] = note
        if severity:
            f["severity"] = severity
        if cause:
            f["cause"] = cause
        self.findings.append(f)
        return f

    def set_status(self, subject, year, field, code):
        self.status.setdefault(subject["name"], {}).setdefault(str(year), {})[field] = code

    # -- per season sources
    def season_sources(self, name, year):
        srcs = {}
        t = self.st.get(year, {}).get(name)
        w = self.wiki.get(name, {}).get("years", {}).get(year)
        d = self.ddb.get(year, {}).get(name)
        b = self.books.get(year, {}).get(name)
        return t, w, d, b

    def wiki_ref(self, name):
        w = self.wiki.get(name)
        return w["url"] if w else None

    def ddb_ref(self, year):
        return f"https://www.driverdb.com/championships/british-touring-car-championship/{year}/standings"

    def build_field_sources(self, name, year, field, pre_archive, row=None):
        t, w, d, b = self.season_sources(name, year)
        if t and t.get("productionRow") and row and str(row.get("class", "")).lower().startswith("prod"):
            t = t["productionRow"]
        primary, others = None, []
        wref, dref = self.wiki_ref(name), self.ddb_ref(year)
        wrole = "origin" if pre_archive else "independent"
        bref = f"TSL books {year} (Post Race Docs/Full timings/{year}/)"
        cov = self.book_cov.get(year)
        if field == "pos":
            if t:
                primary = Src("TSL standings", t.get("classPos") if t.get("production") else t["pos"], t["ref"], "primary")
            if w:
                others.append(Src("Wikipedia", w["posN"], wref, wrole))
            if d:
                others.append(Src("DriverDB", d["pos"], dref))
        elif field == "points":
            if t:
                primary = Src("TSL standings", t["total"], t["ref"], "primary")
            if w:
                others.append(Src("Wikipedia", w["pointsN"], wref, wrole))
            if d:
                others.append(Src("DriverDB", d["points"], dref))
        elif field in ("wins", "podiums"):
            if t and "wins" in t and not t.get("production"):
                v = t["wins"] if field == "wins" else t["wins"] + t["seconds"] + t["thirds"]
                primary = Src("TSL standings", v, t["ref"] + " (Wins/2nds/3rds columns)", "primary")
            book_ok = cov and cov["rows"] == cov["races"] and year >= 2004
            if b is not None and book_ok:
                s = Src("TSL books", b[field], bref, "primary" if primary is None else "independent",
                        note=", ".join((b["winRaces"] if field == "wins" else b["podRaces"])[:40]) or None)
                if primary is None:
                    primary = s
                else:
                    others.append(s)
            elif year >= 2004 and cov and b is None and t:
                others.append(Src("TSL books", 0, bref))
            if w:
                others.append(Src("Wikipedia", w[field], wref, wrole))
            if d:
                role = "weak" if year in DDB_UNRELIABLE[field] else "independent"
                others.append(Src("DriverDB", d[field], dref, role))
        elif field in ("poles", "fastestLaps", "dnfs"):
            if year >= 2004 and cov:
                full = (cov["poles"] if field == "poles" else cov["fl"] if field == "fastestLaps" else cov["rows"])
                need = len(cov["refs"]) if field == "poles" else cov["races"]
                if full == need:
                    v = b[field] if b else 0
                    lst = (b or {}).get({"poles": "poleRounds", "fastestLaps": "flRaces", "dnfs": "dnfRaces"}[field], [])
                    primary = Src("TSL books", v, bref, "primary",
                                  note=(", ".join(f"R{x}" if isinstance(x, int) else x for x in lst) or None))
            if w and field == "poles" and w.get("lowerClass"):
                others.append(Src("Wikipedia", None, wref, wrole))
            elif w and field == "poles":
                # Bold marks the first car on every race's grid, so the raw
                # bold count is not a pole count; count one a round instead.
                others.append(Src("Wikipedia", w["polesRound"], wref, wrole,
                                  note=f"one a round from the race grids ({w['polesBold']} bold cells in all)"))
            elif w:
                others.append(Src("Wikipedia", w[field], wref, wrole))
            if d and field != "dnfs":
                weak = year in DDB_UNRELIABLE[field] or (field == "poles" and year < 2004)
                others.append(Src("DriverDB", d[field], dref, "weak" if weak else "independent"))
        elif field == "team":
            if t and t.get("team"):
                others.append(Src("TSL standings", t["team"], t["ref"], "independent",
                                  note="TSL prints a shortened team name" if 2004 <= year <= 2021 else None))
            if w and w["teams"]:
                others.append(Src("Wikipedia", " / ".join(w["teams"]), wref, wrole))
        return primary, others

    # -- main loops
    def run(self):
        self.audit_records_duplicates()
        for s in self.subjects:
            if s["tier"] == "A":
                self.audit_driver(s)
            else:
                self.audit_tier_b(s)
        self.audit_btccnet_coverage()
        self.audit_unknown_entrants()
        self.audit_race_level()

    def audit_unknown_entrants(self):
        """Drivers in the official standings who match nobody in the app."""
        for y, printed in self.st_unres:
            if resolve(printed, y):
                continue
            r = self.st[y].get(printed, {})
            nice = " ".join(w if not w.isupper() else w.capitalize() for w in printed.split())
            sub = {"name": nice, "slug": None}
            srcs = [Src("TSL standings", f"P{r.get('pos')} {r.get('total')} pts (car {r.get('no')}, class "
                                         f"{r.get('cl')})", r.get("ref"), "primary")]
            d = next((v for n2, v in self.ddb.get(y, {}).items() if same_person(n2, nice)), None)
            if d:
                srcs.append(Src("DriverDB", f"P{d['pos']} {d['points']} pts", self.ddb_ref(y)))
            self.add(sub, y, "season", "MISSING", None,
                     {"pos": r.get("pos"), "points": r.get("total"), "cls": r.get("cl"), "no": r.get("no")},
                     "confirmed" if d else "estimate",
                     [{"file": "data/driver_careers.json", "path": "drivers",
                       "fixVia": "tools/scraper/pre_archive_seasons.json" if y < 2004 else f"src/assets/data/season_{y}.json"}],
                     srcs, note="Driver is in the official standings but has no career in the app")

    def app_rows(self, s):
        """{year: (row, location)} from careers, plus drivers.json history and 2026."""
        name = s["name"]
        out = {}
        c = self.app["careers"].get(name)
        if c:
            for h in c["history"]:
                out[h["year"]] = dict(h)
        return out

    def grid_rows(self, s):
        g = self.app["grid"].get(s["name"])
        if not g:
            return {}
        return {h["year"]: h for h in g.get("history") or []}

    def audit_driver(self, s):
        name = s["name"]
        careers = self.app_rows(s)
        grid = self.grid_rows(s)
        pre = {h["year"] for h in self.app["careers"].get(name, {}).get("history", []) if h["year"] < 2004}
        # years any source puts the driver in a BTCC season
        src_years = set()
        for y in self.st:
            if name in self.st[y]:
                src_years.add(y)
        for y in self.ddb:
            if name in self.ddb[y]:
                src_years.add(y)
        for y in self.books:
            b = self.books[y].get(name)
            if b and b["starts"]:
                src_years.add(y)
        wy = set(self.wiki.get(name, {}).get("years", {}))
        src_years |= wy
        if s.get("raced2026"):
            src_years.add(2026)
        app_years = set(careers) | set(grid)
        if 2026 in src_years and name in self.a26:
            app_years.add(2026)

        is_grid = name in self.app["grid"]
        careers_loc = lambda y: {"file": "data/driver_careers.json", "path": f"drivers[name={name}].history[year={y}]",
                                 "fixVia": ("tools/scraper/pre_archive_seasons.json" if y < 2004
                                            else f"src/assets/data/season_{y}.json, then build_driver_careers.py")}
        grid_loc = lambda y: {"file": "data/drivers.json", "path": f"drivers[name={name}].history[year={y}]"}
        for y in sorted(src_years | app_years):
            if y < 1958:
                continue
            # The profile a fan sees: drivers.json history for a current
            # driver (driverProfiles.js), the career file for everyone else.
            if y == 2026:
                row = dict(self.a26.get(name, {})) if name in self.a26 else None
                loc_base = [{"file": "data/results2026.json + data/standings.json", "path": f"live 2026 ({name})"}]
            elif is_grid and y in grid:
                row = dict(grid[y])
                loc_base = [grid_loc(y)]
                if y in careers:
                    loc_base.append(careers_loc(y))
            elif y in careers:
                row = dict(careers[y])
                loc_base = [careers_loc(y)]
            else:
                row = None
            if row is None:
                self.missing_season(s, y, careers, grid)
                continue
            if is_grid and y in careers and y not in grid and y < 2026:
                self.add(s, y, "season", "INTERNAL", None, f"{y} season ({careers[y].get('team')})", "confirmed",
                         [{"file": "data/drivers.json", "path": f"drivers[name={name}].history"}],
                         [Src("driver_careers.json", y, "data/driver_careers.json", "app")],
                         note="Season is in the career file but missing from the current driver's profile "
                              "(drivers.json history), so the profile does not show it", severity="high")
            self.audit_season(s, y, row, loc_base, y in pre, from_grid=is_grid and y in grid and y != 2026)
            # internal: drivers.json history vs careers (the All drivers page
            # and website read the career file)
            if is_grid and y in grid and y in careers and y != 2026:
                for f in FIELDS:
                    gv, cv = grid[y].get(f), careers[y].get(f)
                    if f == "team" or gv is None or cv is None or gv == cv:
                        continue
                    primary, _ = self.build_field_sources(name, y, f, y in pre)
                    pv = primary.value if primary else None
                    shown = next((g for g in self.findings if (g["driver"], g["year"], g["field"]) == (name, y, f)
                                  and g["verdict"] in ("WRONG", "DISPUTED")), None)
                    if shown is not None and pv is not None and pv == cv:
                        # the profile finding already covers it: the career
                        # file holds the right value
                        shown["note"] = ((shown.get("note") + "; ") if shown.get("note") else "") + \
                            f"driver_careers.json already has {cv}, only drivers.json needs the fix"
                        continue
                    wrong = "drivers.json" if pv == cv else "driver_careers.json" if pv == gv else "both" if pv is not None else "unknown"
                    srcs = [Src("driver_careers.json", cv, "data/driver_careers.json", "app")]
                    if primary:
                        srcs.append(primary)
                    self.add(s, y, f, "INTERNAL", gv, pv if pv is not None else cv, "confirmed" if pv is not None else "estimate",
                             [grid_loc(y) | {"path": grid_loc(y)["path"] + f".{f}"},
                              careers_loc(y) | {"path": careers_loc(y)["path"] + f".{f}"}],
                             srcs, note=f"drivers.json {gv} vs driver_careers.json {cv}"
                                        + (f"; {primary.name} gives {pv}, so the wrong copy is {wrong}" if pv is not None else ""))
            self.audit_season_files(s, y)
        self.audit_career(s, careers, grid)
        self.audit_bio(s)

    def missing_season(self, s, y, careers, grid):
        name = s["name"]
        t, w, d, b = self.season_sources(name, y)
        srcs = []
        if t:
            srcs.append(Src("TSL standings", f"P{t.get('pos')} {t.get('total')} pts", t["ref"], "primary"))
        if b and b["starts"]:
            srcs.append(Src("TSL books", f"{b['starts']} starts", f"TSL books {y}"))
        if w:
            srcs.append(Src("Wikipedia", f"{w['pos']} {w['points']} pts ({', '.join(w['teams'])})", self.wiki_ref(name)))
        if d:
            srcs.append(Src("DriverDB", f"P{d['pos']} {d['points']} pts, {d['events']} events", self.ddb_ref(y)))
        if not srcs:
            return
        no_start = not (b and b["starts"]) and not d and (not w or not w.get("starts"))
        if no_start and not t:
            # A Wikipedia row with no results: an entry that never started
            self.set_status(s, y, "season", "ENTERED_NO_START")
            return
        # only a Wikipedia row: could be another series in the same table
        conf = "confirmed" if (t or (b and b["starts"])) and (w or d) else "estimate" if t or b else "needs verification"
        proposed = {}
        if t:
            proposed = {"pos": t.get("classPos") if t.get("production") else t.get("pos"), "points": t.get("total"),
                        "team": t.get("team"), "cls": t.get("cl")}
        elif w:
            proposed = {"pos": w.get("posN") if w.get("posN") is not None else pos_of(w.get("pos")),
                        "points": w.get("pointsN") if w.get("pointsN") is not None else to_int(w.get("points")),
                        "team": " / ".join(w["teams"])}
            if w.get("lowerClass"):
                proposed["cls"] = "/".join(w.get("classes") or [])
                proposed["note"] = "lower class: no wins, podiums, poles or fastest laps counted (btcc.net rule)"
        elif d:
            proposed = {"pos": d["pos"], "points": d["points"]}
        if b:
            proposed.update({k: b[k] for k in ("wins", "podiums", "poles", "fastestLaps", "dnfs")})
        elif w and not w.get("lowerClass"):
            proposed.update({k: w[k] for k in ("wins", "podiums", "poles", "fastestLaps", "dnfs")})
        locs = [{"file": "data/driver_careers.json", "path": f"drivers[name={name}].history",
                 "fixVia": "tools/scraper/pre_archive_seasons.json" if y < 2004 else f"src/assets/data/season_{y}.json"}]
        if name in self.app["grid"]:
            locs.append({"file": "data/drivers.json", "path": f"drivers[name={name}].history"})
        note = None
        if not s.get("inCareers"):
            note = "Driver has no career profile at all"
        sev = None
        if no_start:
            note = ((note + "; ") if note else "") + ("Listed in the official standings with no starts; add only if "
                                                       "the app lists entrants who never started")
            sev = "low"
        self.add(s, y, "season", "MISSING", None, proposed, conf, locs, srcs, note=note, severity=sev)
        self.set_status(s, y, "season", "MISSING")

    def audit_season(self, s, y, row, locs, pre, from_grid=False):
        name = s["name"]
        for f in FIELDS:
            av = row.get(f)
            if f == "pos" and row.get("classPos") and not row.get("pos"):
                av = row.get("classPos")
            if av is None and f != "team":
                self.set_status(s, y, f, "UNCHECKED")
                continue
            primary, others = self.build_field_sources(name, y, f, pre, row)
            if f == "team":
                if not av:
                    continue
                # a TSL column cut to a few letters ("Ttea") says nothing
                others = [o for o in others if not (o.name == "TSL standings" and len(str(o.value)) < 5
                                                    and not team_match(o.value, av)
                                                    and not any(team_match(o.value, p.value) for p in others
                                                                if p is not o))]
                matched = [o for o in others if team_match(av, o.value)]
                if not others:
                    self.set_status(s, y, f, "UNCHECKED")
                elif not matched and len(others) >= 2 and team_match(others[0].value, others[1].value):
                    self.add(s, y, f, "WRONG", av, max((o.value for o in others), key=len), "estimate",
                             [dict(l, path=l["path"] + ".team") for l in locs], others,
                             note="TSL and Wikipedia agree with each other on another team name", severity="low")
                    self.set_status(s, y, f, "WRONG")
                elif matched:
                    self.set_status(s, y, f, "CONFIRMED" if len(matched) >= 1 else "CONFIRMED_SINGLE")
                else:
                    self.add(s, y, f, "DISPUTED", av, others[0].value, "needs verification",
                             [dict(l, path=l["path"] + ".team") for l in locs], others,
                             note="Team name does not match the sources (sponsor names change; check)",
                             severity="low")
                    self.set_status(s, y, f, "DISPUTED")
                continue
            verdict, prop, conf, note = grade(av, primary, others)
            wy = self.wiki.get(name, {}).get("years", {}).get(y) or {}
            if (verdict in ("WRONG", "DISPUTED") and primary is None and wy.get("lowerClass")
                    and f in ("wins", "podiums", "poles", "fastestLaps")):
                verdict, prop, conf = "DEFINITIONAL", None, "confirmed"
                note = (f"A class {'/'.join(wy.get('classes') or ['B'])} season: DriverDB counts class results, "
                        "btcc.net's all-time wins count none of them and the app follows btcc.net")
            if f == "pos" and verdict == "DISPUTED" and primary is not None and primary.name == "TSL standings" \
                    and av == primary.value:
                t = self.st.get(y, {}).get(name)
                alts = {o.value for o in others if o.value is not None and o.value != av}
                tied = [n2 for n2, r2 in self.st.get(y, {}).items()
                        if n2 != name and t and r2.get("total") == t.get("total") and r2.get("pos") in alts]
                if tied:
                    # Tied on points: the official standings apply the
                    # countback, other sites often order ties differently.
                    self.ties.append({"driver": name, "year": y, "app": av, "others": sorted(alts),
                                      "tiedWith": tied, "points": t.get("total")})
                    self.set_status(s, y, f, "CONFIRMED")
                    continue
            if f == "pos" and verdict == "DISPUTED" and primary is None:
                d = self.ddb.get(y, {}).get(name)
                if d and d.get("points") is not None:
                    same = sorted(r2["pos"] for r2 in self.ddb[y].values()
                                  if r2.get("points") == d["points"] and r2.get("pos"))
                    if len(same) > 1 and same[0] <= av <= same[0] + len(same) - 1:
                        # DriverDB shares the place between drivers level on
                        # points; the app's place sits inside that tie.
                        self.ties.append({"driver": name, "year": y, "app": av, "others": [d["pos"]],
                                          "tiedWith": [n2 for n2, r2 in self.ddb[y].items()
                                                       if n2 != name and r2.get("points") == d["points"]],
                                          "points": d["points"], "source": "DriverDB"})
                        self.set_status(s, y, f, "CONFIRMED_SINGLE")
                        continue
            # 2026 DriverDB counts Qualifying Races as races
            srcs = ([primary] if primary else []) + others
            if verdict in ("CONFIRMED",):
                self.set_status(s, y, f, verdict)
                continue
            if verdict == "UNCHECKED":
                self.set_status(s, y, f, verdict)
                continue
            if verdict == "CONFIRMED_SINGLE":
                self.set_status(s, y, f, verdict)
                continue
            self.set_status(s, y, f, verdict)
            cause = None
            rc = self.rowc.get(y, {}).get(name) if y >= 2004 else None
            if rc and f in ("wins", "podiums", "poles", "fastestLaps", "dnfs") and primary is not None:
                if y < 2026:
                    srcs.append(Src("App race rows (season file recount)", rc[f], f"src/assets/data/season_{y}.json",
                                    "app"))
                if y < 2026 and rc[f] == primary.value:
                    cause = "grid" if from_grid else "dnfs" if f == "dnfs" else "derived"
                else:
                    cause = "rows"
            self.add(s, y, f, verdict, av, prop, conf, [dict(l, path=l["path"] + f".{f}") for l in locs], srcs, note,
                     cause=cause)

    def audit_season_files(self, s, y):
        """Season table (Results screen) and driverStats (Stats tab) vs truth."""
        name = s["name"]
        if y == 2026 or y not in self.app["tables"]:
            return
        tab = self.app["tables"][y].get(name)
        t = self.st.get(y, {}).get(name)
        loc = f"src/assets/data/season_{y}.json"
        if t and not t.get("production"):
            if tab is None:
                self.add(s, y, "seasonTable", "MISSING", None, {"position": t["pos"], "points": t["total"],
                                                                "team": t["team"], "cls": t.get("cl")},
                         "confirmed", [{"file": loc, "path": "drivers"}], [Src("TSL standings", t["pos"], t["ref"], "primary")],
                         note="Driver is in the official standings but not in the app's season table")
            else:
                for af, tf in (("position", "pos"), ("points", "total"), ("wins", "wins"), ("seconds", "seconds"),
                               ("thirds", "thirds")):
                    if tf in t and tab.get(af) is not None and tab.get(af) != t[tf]:
                        self.add(s, y, f"seasonTable.{af}", "WRONG", tab.get(af), t[tf], "confirmed",
                                 [{"file": loc, "path": f"drivers[name={tab['name']}].{af}"}],
                                 [Src("TSL standings", t[tf], t["ref"], "primary")])
                if tab.get("cls") and t.get("cl"):
                    tsl_i = t["cl"] == "I"
                    in_tab = t.get("inIndependentsTable")
                    srcs = [Src("TSL standings", t["cl"], t["ref"] + (" (Cl column)" if y >= 2022 else
                                                                      " (drivers table)"), "primary"),
                            Src("TSL Independents Trophy table", "listed" if in_tab else "not listed", t["ref"])]
                    app_i = tab["cls"] == "I"
                    if app_i == tsl_i == bool(in_tab):
                        self.set_status(s, y, "class", "CONFIRMED")
                    elif tsl_i == bool(in_tab):
                        self.add(s, y, "class", "WRONG", tab["cls"], t["cl"], "confirmed",
                                 [{"file": loc, "path": f"drivers[name={tab['name']}].cls"}], srcs,
                                 note="Both TSL tables give the other class")
                    else:
                        self.add(s, y, "class", "DISPUTED", tab["cls"], None, "needs verification",
                                 [{"file": loc, "path": f"drivers[name={tab['name']}].cls"}], srcs,
                                 note="The TSL drivers table and Independents Trophy table disagree with each other")
        # driverStats (Results > Stats tab)
        entries = self.app["dstats"].get(y, {}).get(name, [])
        b = self.books.get(y, {}).get(name)
        cov = self.book_cov.get(y)
        if not entries or not b or not cov or cov["rows"] != cov["races"]:
            return
        rc = self.rowc.get(y, {}).get(name, {})
        tot = collections.Counter()
        for e in entries:
            for k in ("races", "wins", "podiums", "poles", "fastestLaps", "dnfs"):
                tot[k] += e.get(k) or 0
        if len(entries) > 1:
            self.add(s, y, "driverStats.entries", "INTERNAL", len(entries), 1, "confirmed",
                     [{"file": loc, "path": f"driverStats[driver={entries[0]['driver']}]"}],
                     [Src("season file", len(entries), loc, "app")],
                     note="Driver has more than one Stats tab entry for the season", severity="low")
        for k, bk in (("races", "starts"), ("wins", "wins"), ("podiums", "podiums"), ("poles", "poles"),
                      ("fastestLaps", "fastestLaps"), ("dnfs", "dnfs")):
            if k == "fastestLaps" and "fastestLaps" not in entries[0]:
                continue
            if tot[k] == b[bk]:
                self.set_status(s, y, f"driverStats.{k}", "CONFIRMED")
                continue
            rv = rc.get(bk)
            if rv == b[bk]:
                cause, conf = "derived", "confirmed"
            else:
                cause, conf = "rows", "estimate"
            self.set_status(s, y, f"driverStats.{k}", "WRONG")
            self.add(s, y, f"driverStats.{k}", "WRONG", tot[k], b[bk], conf,
                     [{"file": loc, "path": f"driverStats[driver={entries[0]['driver']}].{k}"}],
                     [Src("TSL books", b[bk], f"TSL books {y} (Post Race Docs/Full timings/{y}/)", "primary",
                          note=", ".join({"races": [], "dnfs": b['dnfRaces'], "wins": b['winRaces'],
                                          "podiums": b['podRaces'], "poles": [f"R{x}" for x in b['poleRounds']],
                                          "fastestLaps": b['flRaces']}[k][:30]) or None),
                      Src("App race rows (season file recount)", rv, loc, "app")],
                     note="Results > Stats tab figure differs from the book count", severity="low", cause=cause)

    def audit_career(self, s, careers, grid):
        name = s["name"]
        c = self.app["careers"].get(name)
        is_grid = name in self.app["grid"]
        # app career totals: what the profile shows (driverProfiles.js reads
        # drivers.json history for a current driver, the career file for
        # everyone else; the live season is added on top)
        hist = dict(grid) if is_grid else dict(careers)
        a26 = self.a26.get(name)
        if a26 and s.get("raced2026"):
            hist[2026] = a26
        # every season the driver really ran, for the independent recounts
        all_years = (set(careers) | set(grid) | ({2026} if a26 and s.get("raced2026") else set()) |
                     {y for y in self.books if self.books[y].get(name, {}).get("starts")})
        tot = collections.Counter()
        for h in hist.values():
            for k in ("wins", "podiums", "poles", "fastestLaps", "dnfs", "points"):
                tot[k] += h.get(k) or 0
            if h.get("pos") == 1 or h.get("champion"):
                tot["titles"] += 1
        if c and c.get("allTime") and not is_grid:  # allTime headlines former drivers only
            tot["wins"] = max(tot["wins"], c["allTime"]["wins"])
            tot["titles"] = max(tot["titles"], c["allTime"]["championships"])
        # btcc.net all-time wins/titles
        bw = None
        for n2, v in self.bn["wins"].items():
            if resolve(n2) == name:
                bw = v
        bt = self.bn_titles().get(name, 0)
        srcs_w = [Src("btcc.net all-time wins", bw if bw is not None else 0, self.bn["pages"]["wins"], "primary")]
        loc = [{"file": "data/drivers.json" if is_grid else "data/driver_careers.json",
                "path": f"drivers[name={name}] (sum of history" + (" + live 2026)" if 2026 in hist else ")")}]
        # book + standings derived career wins (independent recount)
        recount = sum(self.books.get(y, {}).get(name, {}).get("wins", 0) if y >= 2004 else
                      (careers.get(y, {}).get("wins") or 0) for y in all_years)
        stale = BTCCNET_STALE.get((name, "wins"))
        if stale and bw == stale[0] and tot["wins"] == stale[1] == recount:
            self.add(s, "career", "wins", "DISPUTED", tot["wins"], tot["wins"], "confirmed", loc,
                     srcs_w + [Src("TSL books + pre-2004 seasons", recount, "recount", "independent", note=stale[2])],
                     note="btcc.net challenge: the app follows the amended TSL result; btcc.net shows the "
                          "provisional one. Keep the app value.", severity="low")
            self.findings[-1]["btccnetChallenge"] = True
        elif bw is None and tot["wins"] == 0:
            self.set_status(s, "career", "wins", "CONFIRMED")
        elif (bw or 0) != tot["wins"]:
            v = "WRONG" if recount == (bw or 0) else "DISPUTED"
            self.add(s, "career", "wins", v, tot["wins"], bw or 0, "confirmed" if v == "WRONG" else "needs verification",
                     loc, srcs_w + [Src("TSL books + pre-2004 seasons", recount, "recount", "independent")],
                     note="Career wins differ from btcc.net's all-time table")
        else:
            self.set_status(s, "career", "wins", "CONFIRMED")
        if bt != tot["titles"]:
            self.add(s, "career", "titles", "WRONG", tot["titles"], bt, "confirmed", loc,
                     [Src("btcc.net titles", bt, self.bn["pages"]["titles"], "primary")])
        else:
            self.set_status(s, "career", "titles", "CONFIRMED")
        # current drivers: btcc.net profile counters (include 2026)
        prof = self.profile_for(name)
        if prof and prof.get("stats"):
            st = prof["stats"]

            def book_upto(k, cut):
                v = sum(self.books.get(y, {}).get(name, {}).get(k, 0) for y in all_years if 2004 <= y <= cut)
                if k == "starts":
                    v += sum(self.wiki.get(name, {}).get("years", {}).get(y, {}).get("starts") or 0
                             for y in all_years if y < 2004)
                else:
                    v += sum((careers.get(y, {}).get(k) or 0) for y in all_years if y < 2004)
                return v

            def wiki_upto_2025(k):
                """Wikipedia's season rows summed to the end of 2025, or None
                when the article lacks a season. Its 2026 rows can lag the
                season, so 2026 is left to the book."""
                w = self.wiki.get(name)
                if not w:
                    return None
                yrs = [y for y in all_years if y <= 2025]
                if any(y not in w["years"] or w["years"][y].get(k if k != "poles" else "polesRound") is None
                       for y in yrs):
                    return None
                return sum(w["years"][y][k if k != "poles" else "polesRound"] for y in yrs)
            for bk, ak in (("Races", "starts"), ("Wins", "wins"), ("Podiums", "podiums"), ("Poles", "poles"),
                           ("Fastest Laps", "fastestLaps")):
                if bk not in st:
                    continue
                bookv = book_upto(ak, 2026)
                appv = None if ak == "starts" else tot[ak]
                bnv = st[bk]
                srcs = [Src("btcc.net profile", bnv, prof["url"], "primary"),
                        Src("TSL books 2004-2026 + earlier seasons", bookv, "recount")]
                wv = wiki_upto_2025(ak)
                wiki_agrees = False
                if wv is not None:
                    b26 = self.books.get(2026, {}).get(name, {}).get(ak, 0)
                    wiki_agrees = wv + b26 == bookv
                    srcs.append(Src("Wikipedia (season rows to 2025, plus the 2026 book)", wv + b26,
                                    self.wiki[name]["url"], "independent",
                                    note=f"{wv} to the end of 2025" + (f", {b26} in 2026 from the book" if b26 else "")))
                if appv is not None and bnv == appv:
                    self.set_status(s, "career", ak, "CONFIRMED" if appv == bookv else "CONFIRMED_SINGLE")
                    continue
                # name what btcc.net's figure matches
                explain, verdict_bn = None, None
                if ak == "poles":
                    qr = self.qr_wins_2026().get(name, 0)
                    alt = book_upto("poles", 2025) + qr
                    if bnv == alt and alt != bookv:
                        q26 = self.books.get(2026, {}).get(name, {}).get("poles", 0)
                        explain = (f"btcc.net's 2026 poles are Race 1 poles, which go to the Qualifying Race winner "
                                   f"({qr} in 2026 for this driver). The book and the app count qualifying P1, "
                                   f"which sets the Qualifying Race grid ({q26} in 2026)")
                        verdict_bn = "DEFINITIONAL"
                for cut in (2024, 2025):
                    if explain is None and bnv == book_upto(ak, cut) and bnv != bookv:
                        explain = (f"btcc.net's figure equals the TSL count to the end of {cut}; its counter has "
                                   f"not been updated since")
                        verdict_bn = "STALE"
                if ak == "starts":
                    if bnv != bookv:
                        self.add(s, "career", "races", "DISPUTED", None, bookv, "needs verification",
                                 [{"file": "n/a", "path": "app shows no career starts figure"}], srcs,
                                 note=explain or f"btcc.net {bnv} starts vs {bookv} counted from the books",
                                 severity="low")
                        self.findings[-1]["btccnetChallenge"] = True
                    continue
                if appv == bookv:
                    v = "DEFINITIONAL" if verdict_bn == "DEFINITIONAL" else "DISPUTED"
                    self.add(s, "career", ak, v, appv, appv, "confirmed" if explain else "needs verification",
                             loc, srcs, note=(explain or f"App and the TSL book recount agree on {appv}; btcc.net "
                                              f"shows {bnv}") + ". Keep the app value.", severity="low")
                    self.findings[-1]["btccnetChallenge"] = True
                elif bnv == bookv:
                    self.add(s, "career", ak, "WRONG", appv, bookv, "confirmed", loc, srcs,
                             note="btcc.net and the TSL book recount agree; the profile total is off")
                elif not explain and wiki_agrees:
                    # two independent sources agree against btcc.net: a
                    # challenge, and the app total is wrong either way
                    self.add(s, "career", ak, "WRONG", appv, bookv, "estimate", loc, srcs,
                             note=f"The book recount and Wikipedia's season rows agree on {bookv} against "
                                  f"btcc.net's {bnv}; the app total matches neither")
                    self.findings[-1]["btccnetChallenge"] = True
                else:
                    self.add(s, "career", ak, "WRONG" if explain else "DISPUTED", appv, bookv,
                             "confirmed" if explain else "needs verification", loc, srcs,
                             note=(explain + "; the app total matches neither") if explain else
                             "App, btcc.net and the book recount all differ; the book recount is proposed")
        # records.json rows
        self.audit_records_rows(s, hist, tot, bw, bt)

    def qr_wins_2026(self):
        if not hasattr(self, "_qrw"):
            self._qrw = collections.Counter()
            for r in self.app["rows"][2026]:
                for race in r["races"]:
                    if race["label"] == "Qualifying Race":
                        for row in race["results"]:
                            if to_int(row.get("pos")) == 1:
                                self._qrw[resolve(row["driver"], 2026) or row["driver"]] += 1
        return self._qrw

    def bn_titles(self):
        if hasattr(self, "_bnt"):
            return self._bnt
        out = {}
        for row in self.bn["titlesRaw"][1:]:
            if len(row) >= 3 and row[-1].isdigit():
                n = resolve(row[0]) or row[0]
                out[n] = int(row[-1])
        self._bnt = out
        return out

    def profile_for(self, name):
        for slug, p in self.bn["profiles"].items():
            if p.get("status") == 404:
                continue
            nm = " ".join(w.capitalize() for w in slug.split("-"))
            if resolve(nm) == name or key(slug) == key(name) or resolve(p.get("name", "")) == name:
                return p
        return None

    def archive_recount(self, name):
        """2004-2026 totals from the TSL documents: what a Records row
        (compute_records.py over the season files) should hold."""
        out = collections.Counter()
        years = 0
        for y in range(2004, 2027):
            b = self.books.get(y, {}).get(name)
            t = self.st.get(y, {}).get(name)
            if b and b["starts"]:
                years += 1
                for k in ("starts", "podiums", "poles", "fastestLaps", "dnfs"):
                    out[k] += b[k]
            if t and not t.get("production") and t.get("total") is not None:
                out["points"] += t["total"]
        out["seasons"] = years
        return out

    def audit_records_rows(self, s, hist, tot, bw, bt):
        name = s["name"]
        rows = [self.app["records"][i] for i in s["recordsRows"]]
        if not rows:
            if hist and s.get("inCareers"):
                self.add(s, "career", "recordsRow", "MISSING", None, name, "confirmed",
                         [{"file": "data/records.json", "path": "drivers"}],
                         [Src("driver_careers.json", len(hist), "data/driver_careers.json", "app")],
                         note="No Records screen row for this driver", severity="low")
            return
        if len(rows) > 1:
            self.add(s, "career", "recordsRow", "INTERNAL", [r["driver"] for r in rows], name, "confirmed",
                     [{"file": "data/records.json", "path": f"drivers[driver={r['driver']}]"} for r in rows],
                     [Src("records.json", len(rows), "data/records.json", "app")],
                     note="Driver appears in more than one Records row (split by spelling or by the 2004 archive start)")
        modern = [r for r in rows if not r.get("historical")]
        main = max(modern, key=lambda r: r.get("starts", 0)) if modern else None
        # wins and titles: btcc.net overwrites these daily (scrape_btcc_stats.py,
        # with STALE_OFFICIAL_WINS correcting the amended 2026 finale)
        for f, want, page in (("wins", bw or 0, "wins"), ("championships", bt, "titles")):
            vals = [r.get(f) or 0 for r in rows]
            stale = BTCCNET_STALE.get((name, f))
            if stale and want == stale[0]:
                want = stale[1]
            if want in vals or (len(rows) > 1 and sum(vals) == want):
                self.set_status(s, "career", f"records.{f}", "CONFIRMED_SINGLE")
                continue
            r = max(rows, key=lambda r: r.get(f) or 0)
            self.add(s, "career", f"records.{f}", "WRONG", r.get(f), want, "confirmed",
                     [{"file": "data/records.json", "path": f"drivers[driver={r['driver']}].{f}"}],
                     [Src(f"btcc.net all-time {page}", want, self.bn["pages"][page], "primary")],
                     note="Records screen figure differs from btcc.net", severity="low")
        if not main:
            return
        rec = self.archive_recount(name)
        for f in ("starts", "podiums", "poles", "fastestLaps", "dnfs", "points", "seasons"):
            have, want = main.get(f), rec[f]
            if have is None:
                continue
            if have == want:
                self.set_status(s, "career", f"records.{f}", "CONFIRMED")
                continue
            ref = ("TSL standings 2004-2026 (sum of season totals)" if f == "points" else
                   "TSL books 2004-2026 (seasons with a start)" if f == "seasons" else "TSL books 2004-2026 recount")
            self.set_status(s, "career", f"records.{f}", "WRONG")
            self.add(s, "career", f"records.{f}", "WRONG", have, want, "estimate",
                     [{"file": "data/records.json", "path": f"drivers[driver={main['driver']}].{f}",
                       "fixVia": "tools/scraper/compute_records.py (curated values must be carried over by hand)"}],
                     [Src("TSL documents", want, ref, "primary")],
                     note="Records screen figure (2004-2026 archive) differs from the TSL recount", severity="low",
                     cause="records")

    def audit_bio(self, s):
        name = s["name"]
        g = self.app["grid"].get(name)
        sign = s.get("signing2027")
        if not g and not sign:
            return
        prof = self.profile_for(name)
        wiki_born = self.wiki_raw["drivers"].get(name, {}).get("born")
        ddb_rows = [r for y in self.ddb for n2, r in self.ddb[y].items() if n2 == name]
        ddb_dob = next((r["dob"] for r in ddb_rows if r.get("dob")), None)
        ddb_pob = next((r["placeOfBirth"] for r in ddb_rows if r.get("placeOfBirth")), None)
        # an empty btcc.net fact makes the page text run into the next label
        facts = {k: v for k, v in ((prof or {}).get("facts", {}) or {}).items()
                 if v and not re.match(r"^[A-Z][A-Za-z ]{1,20}:$", v.strip())}
        purl = (prof or {}).get("url")
        wurl = self.wiki_ref(name)
        if not g:
            if not prof:
                self.add(s, "bio", "profile", "UNCHECKED", None, None, None, [{"file": "data/drivers.json", "path": "nextSeasonSignings"}],
                         [Src("btcc.net profile", "404", f"https://btcc.net/driver/{s['name'].lower().replace(' ', '-')}/")],
                         note="2027 signing: btcc.net has no profile yet", severity="low")
            return
        loc = lambda f: [{"file": "data/drivers.json", "path": f"drivers[name={g['name']}].{f}"}]

        def norm_date(v):
            if not v:
                return None
            v = v.strip()
            m = re.match(r"(\d{4})-(\d{2})-(\d{2})", v)
            if m:
                return v[:10]
            m = re.match(r"(\d{1,2})(?:st|nd|rd|th)?\s+([A-Za-z]+)\s+(\d{4})", v)
            if m:
                months = ["january", "february", "march", "april", "may", "june", "july", "august", "september",
                          "october", "november", "december"]
                mo = months.index(m.group(2).lower()) + 1 if m.group(2).lower() in months else 0
                return f"{m.group(3)}-{mo:02d}-{int(m.group(1)):02d}"
            return v
        # date of birth
        appd = g.get("dateOfBirth")
        bnd = norm_date(facts.get("Date of Birth"))
        wd = norm_date((wiki_born or {}).get("date"))
        srcs = [x for x in (Src("btcc.net profile", bnd, purl, "primary") if bnd else None,
                            Src("Wikipedia", wd, wurl) if wd else None,
                            Src("DriverDB", ddb_dob, "https://www.driverdb.com/") if ddb_dob else None) if x]
        prim = srcs[0] if srcs and srcs[0].role == "primary" else None
        if not appd:
            if srcs:
                self.add(s, "bio", "dateOfBirth", "MISSING", None, srcs[0].value, "confirmed", loc("dateOfBirth"), srcs)
        else:
            v, prop, conf, note = grade(appd, prim, [x for x in srcs if x is not prim])
            if v not in ("CONFIRMED", "CONFIRMED_SINGLE", "UNCHECKED"):
                self.add(s, "bio", "dateOfBirth", v, appd, prop, conf, loc("dateOfBirth"), srcs, note)
            self.set_status(s, "bio", "dateOfBirth", v)
        # text facts: shown for review (place names are written many ways)
        for f, bf, wf in (("birthplace", "Place of Birth", "place"), ("livesIn", "Lives in", None),
                          ("nationality", "Nationality", None)):
            appv = g.get(f)
            bv = facts.get(bf)
            wv = (wiki_born or {}).get(wf) if wf else None
            dv = ddb_pob if f == "birthplace" else None
            srcs = [x for x in (Src("btcc.net profile", bv, purl, "primary") if bv else None,
                                Src("Wikipedia", wv, wurl) if wv else None,
                                Src("DriverDB", dv, "https://www.driverdb.com/") if dv else None) if x]
            if not srcs:
                self.set_status(s, "bio", f, "UNCHECKED")
                continue
            if not appv:
                self.add(s, "bio", f, "MISSING", appv, srcs[0].value, "confirmed", loc(f), srcs)
                continue
            if f == "nationality":
                agree = [x for x in srcs if any(key(appv) == key(part) or self.nation_agree(appv, part)
                                                for part in re.split(r"[,/]", x.value))]
            else:
                agree = [x for x in srcs if self.text_agree(appv, x.value)]
            if agree:
                self.set_status(s, "bio", f, "CONFIRMED" if len(agree) >= 2 or len(srcs) == 1 else "CONFIRMED_SINGLE")
            else:
                # two sources that agree with each other against the app
                pairs = [(x, y) for i, x in enumerate(srcs) for y in srcs[i + 1:] if self.text_agree(x.value, y.value)]
                if pairs:
                    self.add(s, "bio", f, "WRONG", appv, pairs[0][0].value,
                             "confirmed" if any(x.role == "primary" for x in pairs[0]) else "estimate", loc(f), srcs,
                             note="The sources agree with each other and not with the app")
                else:
                    self.add(s, "bio", f, "DISPUTED", appv, srcs[0].value, "needs verification", loc(f), srcs,
                             note="Text differs from the sources (check spelling or wording)")
        if prof and prof.get("facts", {}).get("BTCC Debut"):
            deb = prof["facts"]["BTCC Debut"]
            ym = re.search(r"(19|20)\d\d", deb)
            app_years = set(self.app_rows(s)) | set(self.grid_rows(s)) | ({2026} if s.get("raced2026") else set())
            first = min(app_years) if app_years else None
            if ym and int(ym.group(0)) != first:
                self.add(s, "bio", "btccDebut", "DISPUTED", first, int(ym.group(0)), "needs verification",
                         [{"file": "data/driver_careers.json", "path": f"drivers[name={name}].history[0].year"}],
                         [Src("btcc.net profile", deb, purl, "primary")],
                         note="First season in the app differs from btcc.net's 'BTCC Debut'")

    @staticmethod
    def nation_agree(a, b):
        home = {"scottish", "welsh", "english", "northernirish", "british"}
        return key(a) in home and key(b) in home

    GENERIC_PLACE = {"england", "scotland", "wales", "northern", "ireland", "united", "kingdom", "county", "great",
                     "britain", "british", "irl", "gbr", "uk", "the", "and", "city", "north", "south", "east", "west"}

    @classmethod
    def text_agree(cls, a, b):
        """Same place or wording: the town (first comma part) must match;
        country names alone never count as agreement."""
        if not a or not b:
            return False
        if key(b) and key(b) in key(a) or key(a) and key(a) in key(b):
            return True  # one is a less specific form of the other ("South Yorkshire")
        ta, tb = a.split(",")[0], b.split(",")[0]
        na, nb = key(ta), key(tb)
        if na and nb and (na == nb or na in nb or nb in na):
            return True
        wa = {w for w in re.findall(r"[a-z]{4,}", ta.lower()) if w not in cls.GENERIC_PLACE}
        wb = {w for w in re.findall(r"[a-z]{4,}", tb.lower()) if w not in cls.GENERIC_PLACE}
        return bool(wa & wb)

    def bn_lookup(self, name, table):
        """btcc.net figure for a Records name (wins or titles table)."""
        src = self.bn["wins"] if table == "wins" else {
            row[0]: int(row[-1]) for row in self.bn["titlesRaw"][1:] if len(row) >= 3 and row[-1].isdigit()}
        for n, v in src.items():
            if same_person(n, name):
                return n, v
        return None, None

    def audit_records_duplicates(self):
        """One person in more than one Records row under different spellings
        (the screen then lists them twice and splits or doubles the counts)."""
        rows = self.app["records"]
        clusters = []
        for i, r in enumerate(rows):
            for c in clusters:
                if same_person(rows[c[0]]["driver"], r["driver"]):
                    c.append(i)
                    break
            else:
                clusters.append([i])
        self.dup_rows = set()
        by_row = {i: s for s in self.subjects for i in s["recordsRows"]}
        for c in clusters:
            if len(c) < 2:
                continue
            subs = {by_row[i]["name"] for i in c if i in by_row}
            if len(subs) < 2:
                continue  # one app driver split at the 2004 archive start: reported per driver
            names = [rows[i]["driver"] for i in c]
            bnn, bw = self.bn_lookup(names[0], "wins")
            _, bt = self.bn_lookup(names[0], "titles")
            keep = max(c, key=lambda i: (rows[i]["driver"] == bnn, rows[i].get("wins", 0) == (bw or 0),
                                         rows[i].get("starts", 0), rows[i].get("wins", 0)))
            self.dup_rows |= set(c) - {keep}
            shown_w = sum(rows[i].get("wins", 0) for i in c)
            shown_t = sum(rows[i].get("championships", 0) for i in c)
            sub = next(s for s in self.subjects if s["name"] == by_row[keep]["name"])
            self.add(sub, "career", "recordsRow", "INTERNAL",
                     [{"driver": rows[i]["driver"], "wins": rows[i].get("wins"),
                       "championships": rows[i].get("championships")} for i in c],
                     {"keep": rows[keep]["driver"], "remove": [rows[i]["driver"] for i in c if i != keep]},
                     "confirmed",
                     [{"file": "data/records.json", "path": f"drivers[driver={rows[i]['driver']}]"} for i in c],
                     [Src("btcc.net all-time wins", bw, self.bn["pages"]["wins"], "primary",
                          note=f"listed as {bnn}" if bnn else None),
                      Src("btcc.net titles", bt or 0, self.bn["pages"]["titles"], "independent")],
                     note=(f"Same driver in {len(c)} Records rows under different spellings; the rows add up to "
                           f"{shown_w} wins and {shown_t} titles against btcc.net's {bw or 0} and {bt or 0}"),
                     severity="medium")

    def audit_tier_b(self, s):
        """Records-only historical names: wins and titles vs btcc.net."""
        for i in s["recordsRows"]:
            if i in getattr(self, "dup_rows", set()):
                continue  # covered by the duplicate-row finding
            r = self.app["records"][i]
            bnn, bw = self.bn_lookup(r["driver"], "wins")
            _, bt = self.bn_lookup(r["driver"], "titles")
            loc = [{"file": "data/records.json", "path": f"drivers[driver={r['driver']}]"}]
            if (bw or 0) != r.get("wins", 0):
                self.add(s, "career", "wins", "WRONG" if bw is not None else "DISPUTED", r.get("wins"), bw or 0,
                         "confirmed" if bw is not None else "needs verification",
                         [dict(l, path=l["path"] + ".wins") for l in loc],
                         [Src("btcc.net all-time wins", bw or 0, self.bn["pages"]["wins"], "primary",
                              note=f"listed as {bnn}" if bnn else "not listed")],
                         note=None if bw is not None else "btcc.net's all-time wins table does not list this driver")
            else:
                self.set_status(s, "career", "wins", "CONFIRMED_SINGLE")
            if (bt or 0) != r.get("championships", 0):
                self.add(s, "career", "titles", "WRONG", r.get("championships"), bt or 0, "confirmed",
                         [dict(l, path=l["path"] + ".championships") for l in loc],
                         [Src("btcc.net titles", bt or 0, self.bn["pages"]["titles"], "primary")])
            else:
                self.set_status(s, "career", "titles", "CONFIRMED_SINGLE")

    def audit_btccnet_coverage(self):
        """Drivers btcc.net lists (wins or titles) who have no app row at all."""
        known = {s["name"] for s in self.subjects} | {r["driver"] for r in self.app["records"]}
        for n, v in self.bn["wins"].items():
            if not any(same_person(n, x) for x in known):
                sub = {"name": n, "slug": None}
                self.add(sub, "career", "recordsRow", "MISSING", None, {"wins": v}, "confirmed",
                         [{"file": "data/records.json", "path": "drivers"}],
                         [Src("btcc.net all-time wins", v, self.bn["pages"]["wins"], "primary")],
                         note="btcc.net lists this race winner; the Records screen has no row")
        for n, v in self.bn_titles().items():
            if not any(same_person(n, x) for x in known):
                sub = {"name": n, "slug": None}
                self.add(sub, "career", "recordsRow", "MISSING", None, {"championships": v}, "confirmed",
                         [{"file": "data/records.json", "path": "drivers"}],
                         [Src("btcc.net titles", v, self.bn["pages"]["titles"], "primary")],
                         note="btcc.net lists this champion; the Records screen has no row")

    def audit_race_level(self):
        """Per race: fastest lap and pole flags in the app vs the book (the
        season counts above already show their effect on each driver)."""
        books = load_json(SRC / "tsl_books.json")["years"]
        self.race_findings = []
        for y in range(2004, 2027):
            rounds = self.app["rows"][y]
            app_fl, app_pole = {}, {}
            for r in rounds:
                for race in r["races"]:
                    for row in race["results"]:
                        if (row.get("p") or row.get("pole")) and r["round"] not in app_pole:
                            app_pole[r["round"]] = resolve(row["driver"], y) or row["driver"]
                    if race["label"] in RACES:
                        app_fl[(r["round"], race["label"])] = sorted(
                            {resolve(row["driver"], y) or row["driver"] for row in race["results"]
                             if row.get("fl") or row.get("fastestLap")})
            for r in books[str(y)]["rounds"]:
                for race in r["races"]:
                    b = sorted({resolve(n, y) or n for n in race.get("fl") or []})
                    a = app_fl.get((r["round"], race["label"]), [])
                    if b and a != b:
                        self.race_findings.append({"year": y, "round": r["round"], "race": race["label"],
                                                   "field": "fastestLap", "app": a, "book": b,
                                                   "bookLine": race.get("fl"), "ref": r.get("ref")})
                k = ("pole", y, r["round"])
                bp = KNOWN[k][0] if k in KNOWN else (resolve(r.get("pole"), y) if r.get("pole") else None)
                ap = app_pole.get(r["round"])
                if bp and ap != bp:
                    self.race_findings.append({"year": y, "round": r["round"], "field": "pole", "app": ap,
                                               "book": bp, "bookLine": r.get("pole"), "ref": r.get("ref"),
                                               "heading": r.get("poleHeading")})
                elif k in KNOWN:
                    self.race_findings.append({"year": y, "round": r["round"], "field": "pole", "app": ap,
                                               "book": r.get("pole"), "resolved": KNOWN[k][1], "ref": r.get("ref")})


def main():
    a = Audit()
    a.run()
    out = {"generated": TODAY, "counts": collections.Counter(f["verdict"] for f in a.findings),
           "findings": a.findings}
    save_json(OUT / "findings.json", out, compact_rows=True)
    save_json(OUT / "status.json", {"generated": TODAY, "status": a.status, "pointsTies": a.ties},
              compact_rows=True)
    save_json(OUT / "race_level.json", {"generated": TODAY, "races": a.race_findings}, compact_rows=True)
    c = collections.Counter(f["verdict"] for f in a.findings)
    print("findings", len(a.findings), dict(c))
    print("race-level", len(a.race_findings))
    sc = collections.Counter(code for d in a.status.values() for y in d.values() for code in y.values())
    print("status codes", dict(sc))
    print("unresolved standings", a.st_unres[:10])
    print("unresolved ddb", a.ddb_unres[:10])
    print("unresolved book names", list(a.book_unres.items())[:10])


if __name__ == "__main__":
    main()
