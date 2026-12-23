"""S2: the TSL (MST before 2010) round books, 2004-2026.

For every race: each printed driver's place or status (AMENDED printings
win), the fastest lap holder(s) from the "FASTEST LAP" line under the
classification, and for every round the qualifying pole sitter (P1 of the
final qualifying classification: "CLASSIFICATION - QUALIFYING ROUND N",
"QUALIFYING - ROUND N - CLASSIFICATION", 2024+ "PARTS 1, 2 & 3"/"COMBINED").

Race places come from the readers the archive fixes already use:
  2004-2008 archive/padding_rows/missing_rows.py   book_races
  2009-2012 archive/padding_rows/website_copies_fill.py  book_races
  2013-2026 archive/padding_rows/padding_rows.py   book_status
Local books: Post Race Docs/Full timings/{year}/. 2026 R10 comes from TSL.

Writes docs/driver-stats-audit/sources/tsl_books.json.
"""
from __future__ import annotations

import re
import subprocess
import sys

from common import CACHE, SEASONS, SRC, TODAY, load_archive, load_json, save_json

pr = load_archive("padding_rows")
mr = load_archive("missing_rows")
wf = load_archive("website_copies_fill")
tsl = pr.tsl

NAME_RE = re.compile(r"((?:[A-ZÀ-Þ][a-zà-ÿ'’.\-]+|[A-Z]{1,2}\.?)(?: (?:[A-ZÀ-Þ][a-zà-ÿ'’.\-]+|[A-Z]\.?))*) "
                     r"((?:Mc|Mac|De|Di|Le)?[A-ZÀ-Þ][A-ZÀ-Þ'’\-]+(?: [A-ZÀ-Þ][A-ZÀ-Þ'’\-]+)*)")
RACE_HEAD_ANY = re.compile(r"^\s*(?:(?:PROVISIONAL RESULT|RACE CLASSIFICATION)\s*-\s*ROUND\s+(\d+)"
                           r"|ROUND\s+(\d+)\b(?!.*FASTEST).*CLASSIFICATION)", re.I)
QUALI_HEAD = re.compile(r"QUALIFYING", re.I)
EXTRA_BOOKS = {2026: {10: CACHE / "books" / "2026" / "10 Brands Hatch GP.pdf"}}
NATS3 = re.compile(r"\b[A-Z]{3}\b")


def book_ref(year, rnd):
    if year in EXTRA_BOOKS and rnd in EXTRA_BOOKS[year]:
        return "https://www.tsl-timing.com/file/?f=TOCA/2026/264103trg.pdf"
    files = dict(tsl.round_files(year))
    p = files.get(rnd)
    return f"Post Race Docs/Full timings/{year}/{p.name}" if p else None


def text_of(year, rnd):
    files = dict(tsl.round_files(year))
    if rnd in files:
        return tsl.book_text(year, files[rnd])
    extra = EXTRA_BOOKS.get(year, {}).get(rnd)
    if extra and extra.exists():
        out = CACHE / "pdftext" / f"book-{year}-{rnd}.txt"
        if not out.exists():
            out.parent.mkdir(parents=True, exist_ok=True)
            subprocess.run(["pdftotext", "-layout", str(extra), str(out)], check=True)
        return out.read_text(errors="replace")
    return None


def name_in(line):
    """First 'First SURNAME' printed on a line (car number and class letter
    before it are skipped by the pattern)."""
    s = re.sub(r"\([A-Z]{3}\)", " ", line)
    for m in NAME_RE.finditer(s):
        first, sur = m.group(1), m.group(2)
        if len(re.sub(r"[^A-Z]", "", sur)) < 2:
            continue
        if sur in {"GBR", "IRL", "ITA", "FRA", "NZL", "AUS", "PHL", "JPN", "HKG", "BEL", "NED", "SWE", "ESP"}:
            continue
        return f"{first} {sur}".strip()
    return None


def fastest_laps(text):
    """{raceN: [names]} from the FASTEST LAP line under each race
    classification (last printing wins)."""
    out = {}
    cur = None
    lines = text.splitlines()
    for i, line in enumerate(lines):
        h = RACE_HEAD_ANY.match(line)
        if h and not QUALI_HEAD.search(line):
            cur = int(h.group(1) or h.group(2))
            continue
        if re.search(r"(LAP CHART|SECTOR|SPEED|GRID|PRACTICE|QUALIFYING)", line) and "FASTEST" not in line:
            if line.strip().isupper() and len(line.strip()) < 90:
                cur = None
        if cur is None:
            continue
        if line.strip().startswith("FASTEST LAP"):
            names = []
            for nxt in lines[i + 1:i + 5]:
                if not nxt.strip():
                    continue
                n = name_in(nxt)
                if n:
                    names.append(n)
                break
            if names:
                out[cur] = names
    return out


def pole(text):
    """(name, heading) for P1 of the final qualifying classification."""
    lines = text.splitlines()
    heads = []
    for i, line in enumerate(lines):
        s = line.strip()
        if "QUALIFYING" in s and "RACE" not in s.split("QUALIFYING", 1)[1][:6] and len(s) < 100 and s.isupper():
            if "CLASSIFICATION" in s or re.fullmatch(r"QUALIFYING\s*-\s*ROUND\s*\d+(\s*-\s*AMENDED)?", s):
                heads.append((i, s))
    if not heads:
        return None, None
    final = [h for h in heads if "COMBINED" in h[1] or "PARTS" in h[1]]
    if not final:
        final = [h for h in heads if "PART" not in h[1] and "GROUP" not in h[1]]
    if not final:
        # no combined sheet: the last part (2024-2025 Part 3 shoot-out,
        # 2026 Part 2) sets the front of the grid
        parts = [(int(m.group(1)), h) for h in heads if "GROUP" not in h[1]
                 for m in [re.search(r"PART (\d)", h[1])] if m]
        if parts:
            top = max(p for p, _ in parts)
            final = [h for p, h in parts if p == top]
    if not final:
        return None, None
    i, head = final[-1]
    block = lines[i + 1:i + 40]
    for j, line in enumerate(block):
        t = line.split()
        if t and t[0] == "1" and len(t) > 2:
            d = tsl.driver_on(line)
            if d:
                return d[0], head
            # 2010-2023 layouts print "Name SURNAME (NAT)" on the line above
            # "POS NO" (the line below holds the team)
            for k in (j - 1, j + 1):
                if 0 <= k < len(block) and tsl.driver_on(block[k]):
                    return tsl.driver_on(block[k])[0], head
            # MST books (2004-2009) print no nationality brackets
            n = name_in(line)
            if n:
                return n, head
    return None, head


def prefer_amended(text):
    """Blanks every plain classification printing of a race that also has an
    AMENDED printing. The 2013+ reader merges printings with the last one
    winning, and a book can print the provisional result after the amended
    one (2024 R1 Race 1: Morgan 14th after a penalty, 8th provisionally)."""
    lines = text.splitlines()
    heads = [(i, int(h.group(1))) for i, h in ((i, pr.tsl.RACE_HEAD.match(l)) for i, l in enumerate(lines)) if h]
    amended = {n for i, n in heads if "AMENDED" in lines[i].upper()}
    if not amended:
        return text
    skip = False
    for i, line in enumerate(lines):
        h = pr.tsl.RACE_HEAD.match(line)
        if h:
            skip = int(h.group(1)) in amended and "AMENDED" not in line.upper()
        elif pr.tsl.OTHER_HEAD.search(line):
            skip = False
        if skip:
            lines[i] = ""
    return "\n".join(lines)


def race_rows(year):
    """{(round, label): [{name, no, st}]} plus notes."""
    out, notes = {}, []
    if year <= 2008:
        races, notes = mr.book_races(year)
        for k, rows in races.items():
            out[k] = [{"name": r["name"], "no": r.get("no"), "st": r["pos"] if r["pos"] else (r["status"] or "NC"),
                       "best": r.get("best") or None} for r in rows]
    elif year <= 2012:
        races, notes = wf.book_races(year)
        for k, rows in races.items():
            out[k] = [{"name": r["name"], "no": r.get("no"), "st": r["status"], "best": r.get("best") or None}
                      for r in rows]
    else:
        season_path = SEASONS / f"season_{year}.json"
        if year == 2026:
            season = load_json(SEASONS.parent.parent.parent / "data" / "results2026.json")
        else:
            season = load_json(season_path)
        for r in season["rounds"]:
            text = text_of(year, r["round"])
            if text is None:
                notes.append((r["round"], "no book"))
                continue
            # A penalty marker glued to the car number ("7*") breaks the
            # alternate-layout row match; blank it, keeping the columns.
            st = pr.parse_status(prefer_amended(re.sub(r"(?<=\d)(\s*)\*", r"\1 ", text)))
            labels = [x["label"] for x in r["races"] if x["label"] in pr.RACE_LABELS]
            ns = sorted(st)
            if len(ns) != len(labels):
                notes.append((r["round"], f"book races {ns} vs {labels}"))
                continue
            for n, label in zip(ns, labels):
                out[(r["round"], label)] = [{"name": v["name"], "st": v["status"]} for v in st[n].values()]
    return out, notes


EXCL = re.compile(r"\bCars?\s+(\d+(?:\s*(?:,|&)\s*\d+)*)\b[^\n]{0,30}?\b(?:Excluded|Disqualified)\b"
                  r"(?![^\n]*Qualifying)[^\n]*", re.I)
OTHER_HEAD = re.compile(r"\b(GRID|QUALIFYING|SECTOR|LAP CHART|SPEED TRAPS?|BEST SECTOR|POSITION CHART)\b.*ROUND\s+\d+"
                        r"|ROUND\s+\d+.*\b(GRID|SECTOR|LAP CHART|SPEED TRAPS?|BEST SECTOR|POSITION CHART)\b", re.I)


def exclusions(text):
    """{race number: {car: note}} from the "Car N Excluded from Results"
    notes printed under a race classification. The 2004-2012 readers
    drop an excluded car altogether, which would hide a non-finish."""
    out, cur = {}, None
    for line in text.splitlines():
        h = RACE_HEAD_ANY.search(line)
        if h and not QUALI_HEAD.search(line):
            cur = int(h.group(1) or h.group(2))
            continue
        if OTHER_HEAD.search(line):
            cur = None
            continue
        m = EXCL.search(line) if cur is not None else None
        if m:
            for n in re.findall(r"\d+", m.group(1)):
                out.setdefault(cur, {})[int(n)] = re.sub(r"\s{2,}.*", "", m.group(0).strip())
    return out


ROW_RE = re.compile(r"^\s*(?P<pos>\d{1,2}|DNF|DNS|NC|DSQ|DQ|EXC?)?\s+(?P<no>\d{1,3})\s+(?:[A-Z]{1,2}\s+)?"
                    r"(?P<name>[A-ZÀ-Þ][\w'’.\-]*(?: [\w'’.\-]+)*? (?:Mc|Mac|De|Di|Le)?[A-ZÀ-Þ'’\-]{2,}"
                    r"(?: [A-ZÀ-Þ'’\-]{2,})*)\b(?P<rest>.*)$")
NATIONS = {"GBR", "RSA", "IRL", "ITA", "FRA", "GER", "DEU", "NED", "NLD", "BEL", "SWE", "NOR", "DEN", "DNK", "FIN", "ESP",
           "POR", "PRT", "SUI", "CHE", "AUT", "AUS", "NZL", "USA", "CAN", "BRA", "ARG", "JPN", "HKG", "MAS", "MYS", "THA",
           "CHN", "IND", "RUS", "POL", "CZE", "HUN", "GRE", "TUR", "UAE", "ZAF", "ENG", "SCO", "WAL", "NIR", "JER", "GUE"}
STATUS_WORDS = (("D.N.F", "DNF"), ("N.C.F", "NC"), ("D.N.S", "DNS"), ("DSQ", "EX"), ("EXC", "EX"))


def generic_rows(text):
    """{race number: [{no, name, st}]} from every race classification,
    the last printing of a race winning. A plain line reader used to fill
    rows the archive readers drop (a status printed in the place column,
    one space before the nationality, or no nationality column at all)."""
    out, cur = {}, None
    for line in text.splitlines():
        h = RACE_HEAD_ANY.search(line)
        if h and not QUALI_HEAD.search(line):
            cur = int(h.group(1) or h.group(2))
            out[cur] = []
            continue
        if OTHER_HEAD.search(line) or "FASTEST LAP" in line.upper():
            cur = None
            continue
        if cur is None:
            continue
        m = ROW_RE.match(line)
        if not m:
            continue
        pos, rest = m.group("pos"), m.group("rest")
        if pos and pos.isdigit():
            st = int(pos)
        else:
            st = next((v for k, v in STATUS_WORDS if k in rest.upper()), None) or (
                {"DSQ": "EX", "DQ": "EX", "EX": "EX", "EXC": "EX"}.get(pos, pos))
        if not st:
            continue
        name = re.sub(r"\s*\([A-Z]{3}\)$", "", m.group("name").strip())
        parts = name.split()
        if len(parts) >= 3 and parts[-1] in NATIONS:
            name = " ".join(parts[:-1])  # one space before the nationality column
        out[cur].append({"name": name, "no": int(m.group("no")), "st": st, "src": "line reader"})
    return out


def fill_rows(year, rnd, text, labels, rows):
    """Adds rows the archive readers missed; returns what was added."""
    added = []
    gen = generic_rows(text)
    heads = sorted(gen)
    if len(heads) != len(labels):
        return added
    for n, label in zip(heads, labels):
        race = rows.get((rnd, label))
        if race is None or not race:
            if gen[n]:
                rows[(rnd, label)] = list(gen[n])
                added.append((rnd, label, "whole race", len(gen[n])))
            continue
        have = {int(r["no"]) for r in race if r.get("no") is not None}
        for g in gen[n]:
            if g["no"] not in have and not isinstance(g["st"], int):
                race.append(g)
                added.append((rnd, label, g["no"], g["name"], g["st"]))
        for r in race:
            if r.get("name") is None and r.get("no") is not None:
                g = next((g for g in gen[n] if g["no"] == int(r["no"])), None)
                if g:
                    r["name"] = g["name"]
                    added.append((rnd, label, g["no"], g["name"], "name filled"))
    return added


def add_exclusions(year, rnd, text, labels, rows, car_names=None):
    """Adds an EX row for an excluded car the reader left out. From 2013
    the reader's rows carry no car number, so the car is matched by name
    through the app's entry list."""
    from resolve import resolve
    added = []
    ex = exclusions(text)
    heads = sorted({int(h.group(1) or h.group(2)) for h in map(RACE_HEAD_ANY.search, text.splitlines())
                    if h and not QUALI_HEAD.search(h.string)})
    if not ex or len(heads) != len(labels):
        return added
    by_no = {}
    for label in labels:
        for r in rows.get((rnd, label)) or []:
            if r.get("no") is not None:
                by_no.setdefault(int(r["no"]), r["name"])
    for n, label in zip(heads, labels):
        race = rows.get((rnd, label))
        if race is None:
            continue
        for car, note in ex.get(n, {}).items():
            if any(r.get("no") is not None and int(r["no"]) == car for r in race):
                continue
            name = by_no.get(car) or (car_names or {}).get(car)
            if name and any(resolve(r["name"] or "", year) == resolve(name, year) for r in race):
                continue
            if name is None:
                continue
            race.append({"name": name, "no": car, "st": "EX", "note": note})
            added.append((rnd, label, car, name))
    return added


FIRST_PART_HEAD = re.compile(r"^\s*ROUND\s+(\d+)\b.*RED FLAG STOP.*INFORMATION SHEET", re.I)
FP_STATUS = re.compile(r"^\s*(DNF|NC|DNS)\s+(\d{1,3})\b")
FP_NAME = re.compile(r"([A-ZÀ-Þ][a-zà-ÿ'’.\-]+(?: [A-ZÀ-Þ][a-zà-ÿ'’.\-]+)* (?:Mc|Mac|De|Di|Le)?[A-ZÀ-Þ][A-ZÀ-Þ'’\-]+)"
                     r"(?:\(R\))? \([A-Z]{3}\)")


def first_part_retirees(text):
    """{race number: [{no, name, st}]} from the NOT CLASSIFIED block of a
    red-flag first-part information sheet. The 2012 book (R1 Race 3) lists
    a car that retired before the red flag only there: the second-part
    classification leaves it out, though it started the race. The status
    line and the name line are printed apart, so a status takes the
    nearest name within one line."""
    out, cur, nc = {}, None, False
    lines = text.splitlines()
    for i, line in enumerate(lines):
        h = FIRST_PART_HEAD.search(line)
        if h:
            cur, nc = int(h.group(1)), False
            continue
        if cur is None:
            continue
        if "NOT CLASSIFIED" in line.upper():
            nc = True
            continue
        if "FASTEST LAP" in line.upper() or RACE_HEAD_ANY.search(line) or OTHER_HEAD.search(line):
            cur = None
            continue
        m = FP_STATUS.match(line) if nc else None
        if not m:
            continue
        name = None
        for j in (i, i - 1, i + 1):
            if 0 <= j < len(lines):
                n = FP_NAME.search(lines[j])
                if n:
                    name = n.group(1)
                    break
        if name:
            out.setdefault(cur, []).append({"name": name, "no": int(m.group(2)), "st": m.group(1),
                                            "note": "retired before the red flag (first-part information sheet)"})
    return out


def add_first_part(rnd, text, labels, rows):
    """Adds a first-part retiree the final classification leaves out."""
    added = []
    fp = first_part_retirees(text)
    heads = sorted({int(h.group(1) or h.group(2)) for h in map(RACE_HEAD_ANY.search, text.splitlines())
                    if h and not QUALI_HEAD.search(h.string)})
    if not fp or len(heads) != len(labels):
        return added
    for n, label in zip(heads, labels):
        race = rows.get((rnd, label))
        if race is None:
            continue
        have_no = {int(r["no"]) for r in race if r.get("no") is not None}
        have_nm = {(r.get("name") or "").upper() for r in race}
        for g in fp.get(n, []):
            if g["no"] in have_no or g["name"].upper() in have_nm:
                continue
            race.append(dict(g))
            added.append((rnd, label, g["no"], g["name"], g["st"]))
    return added


def build_year(year):
    rows, notes = race_rows(year)
    season = (load_json(SEASONS.parent.parent.parent / "data" / "results2026.json") if year == 2026
              else load_json(SEASONS / f"season_{year}.json"))
    rounds = []
    for r in season["rounds"]:
        rnd = r["round"]
        text = text_of(year, rnd)
        entry = {"round": rnd, "venue": r.get("venue"), "ref": book_ref(year, rnd), "races": []}
        if text is None:
            entry["missing"] = True
            rounds.append(entry)
            continue
        p, head = pole(text)
        entry["pole"] = p
        entry["poleHeading"] = head
        fls = fastest_laps(text)
        fl_ns = sorted(fls)
        labels = [x["label"] for x in r["races"] if x["label"] in pr.RACE_LABELS]
        car_names = {int(x["no"]): x["driver"] for race in r["races"] for x in race.get("results", [])
                     if x.get("no") is not None}
        if year >= 2013:
            for a in add_exclusions(year, rnd, text, labels, rows, car_names):
                notes.append((rnd, f"EX row added from the exclusion note: {a[1]} car {a[2]} {a[3]}"))
        if year <= 2012:
            # A row the reader could not name (2010 R10 prints "Alex
            # MacDOWELL" with no nationality): name it from the car number.
            car_names = {int(x["no"]): x["driver"] for race in r["races"] for x in race.get("results", [])
                         if x.get("no") is not None}
            for label in labels:
                for x in rows.get((rnd, label)) or []:
                    if x.get("name") is None and x.get("no") is not None and int(x["no"]) in car_names:
                        x["name"] = car_names[int(x["no"])]
                        x["nameFrom"] = "car number (app entry list)"
                        notes.append((rnd, f"{label} car {x['no']} named from the car number: {x['name']}"))
            for a in fill_rows(year, rnd, text, labels, rows):
                notes.append((rnd, "row added by the line reader: " + " ".join(str(x) for x in a[1:])))
            for a in add_exclusions(year, rnd, text, labels, rows):
                notes.append((rnd, f"EX row added from the exclusion note: {a[1]} car {a[2]} {a[3]}"))
            for a in add_first_part(rnd, text, labels, rows):
                notes.append((rnd, f"{a[1]} car {a[2]} {a[3]} {a[4]} added from the red-flag first-part sheet"))
        for i, label in enumerate(labels):
            race = {"label": label, "rows": rows.get((rnd, label))}
            places = sorted(x["st"] for x in race["rows"] or [] if isinstance(x["st"], int))
            if places and places != list(range(1, len(places) + 1)):
                missing = sorted(set(range(1, max(places) + 1)) - set(places))
                race["gap"] = missing or "duplicate places"
            if len(fl_ns) == len(labels):
                race["fl"] = fls[fl_ns[i]]
            entry["races"].append(race)
        if len(fl_ns) != len(labels):
            entry["flNote"] = f"FASTEST LAP lines for races {fl_ns}, expected {len(labels)}"
        rounds.append(entry)
    return {"year": year, "rounds": rounds, "notes": [list(n) if isinstance(n, tuple) else n for n in notes]}


def main(years):
    path = SRC / "tsl_books.json"
    out = load_json(path) if path.exists() else {"years": {}}
    out["retrieved"] = TODAY
    for y in years:
        d = build_year(y)
        out["years"][str(y)] = d
        races = sum(len(r["races"]) for r in d["rounds"])
        parsed = sum(1 for r in d["rounds"] for x in r["races"] if x["rows"])
        fl = sum(1 for r in d["rounds"] for x in r["races"] if x.get("fl"))
        poles = sum(1 for r in d["rounds"] if r.get("pole"))
        gaps = [(r["round"], x["label"], x["gap"]) for r in d["rounds"] for x in r["races"] if x.get("gap")]
        print(y, f"races {parsed}/{races}", f"FL {fl}", f"poles {poles}/{len(d['rounds'])}", d["notes"][:3],
              [r["flNote"] for r in d["rounds"] if r.get("flNote")][:2], "gaps", gaps)
    save_json(path, out, compact_rows=True)


if __name__ == "__main__":
    ys = [int(a) for a in sys.argv[1:]] or list(range(2004, 2027))
    main(ys)
