"""S1: official TSL final championship standings, 2003-2026.

Local PDFs: Post Race Docs/Chapionship points/{year}.pdf (2003-2025). 2011,
2012 and 2019-2021 are filed with the wrong series locally, so those years
and the 2026 final come from TSL (`{code}ptstrg.pdf`, code = 2-digit year +
ISO week of the final round's Saturday + 03).

Layouts (pdftotext -raw, one driver a line):
  A 2003-2012  [pos] no Name SURNAME [team] total r1..rN
  B 2013-2021, 2023  pos no Name SURNAME [nat cl] team total [*] W 2nds 3rds r1..rN
  C 2022  pos no Name SURNAME cl team r1..rN total W 2nds 3rds
  D 2024-2026  pos no Name SURNAME nat cl total [*] [gap diff] W 2nds 3rds <non-zero cells>
2003-2006 print no place column: the place is the row order. Totals can be
glued to the team ("Ford446", "Motorsport7"). The Independents Trophy table
gives class I before 2022; from 2022 the Cl column does.

Writes docs/driver-stats-audit/sources/tsl_standings.json.
"""
from __future__ import annotations

import re

from common import CACHE, DATA, SEASONS, SRC, STANDINGS_PDFS, TODAY, key, load_json, pdf_text, save_json, surname_key

FETCHED = {2011: "114103", 2012: "124203", 2019: "194103", 2020: "204603", 2021: "214203", 2026: "264103"}
LAYOUT = {**{y: "A" for y in range(2003, 2013)}, **{y: "B" for y in range(2013, 2022)},
          2022: "C", 2023: "B", 2024: "D", 2025: "D", 2026: "D"}
NUM = re.compile(r"^-?\d+$")
MARK = re.compile(r"^(\*+|\*?x\d+)$")
GLUED = re.compile(r"^(.*?[A-Za-z.)])(\d+)$")
NATS = {"GBR", "IRL", "PHL", "HKG", "JPN", "NZL", "AUS", "USA", "ITA", "FRA", "NED", "SWE", "BEL", "ESP",
        "ZAF", "RSA", "MAS", "CAN", "GER", "DEU", "SUI", "NOR", "DEN", "FIN", "POR", "BRA", "ARG", "THA"}
CLASSES = {"M", "I", "IND", "JST"}
END = re.compile(r"Manufacturers|Teams Championship|Teams Trophy|Team Trophy|Jack Sears|Production Drivers|"
                 r"Production Teams|Independents Teams", re.I)
INDEP = re.compile(r"Independents?'? Trophy|Independent Drivers", re.I)


def source_ref(year):
    if year in FETCHED:
        return {"file": f"https://www.tsl-timing.com/file/?f=TOCA/{year}/{FETCHED[year]}ptstrg.pdf"}
    return {"file": f"Post Race Docs/Chapionship points/{year}.pdf"}


def pdf_path(year):
    return CACHE / "tsl_standings" / f"{year}.pdf" if year in FETCHED else STANDINGS_PDFS / f"{year}.pdf"


def known_names():
    """Driver spellings from the app, only to find where a printed surname
    ends ("Fabrizio GIOVANARDI VX Racing"). Values are never taken from here."""
    names = set()
    for p in SEASONS.glob("season_*.json"):
        for d in load_json(p)["drivers"]:
            names.add(d.get("name", ""))
    for c in load_json(DATA / "driver_careers.json")["drivers"]:
        names.add(c["name"])
        names.update(c.get("aliases", []))
    for r in load_json(DATA / "records.json")["drivers"]:
        names.add(r["driver"])
    for d in load_json(DATA / "drivers.json")["drivers"]:
        names.add(d["name"])
    keys = {key(n) for n in names if n}
    surnames = {key(n.split()[-1]) for n in names if n and n.split()}
    return keys, surnames


KNOWN, SURNAMES = known_names()


def is_upper_word(t):
    letters = [c for c in t if c.isalpha()]
    if re.match(r"^(Mac|Mc)[A-Z]{2,}", t):  # "MacDOWALL"
        return True
    return bool(letters) and all(c.isupper() for c in letters) and not NUM.match(t)


def split_name(tokens):
    """tokens start at the first name. Returns (name, n_tokens_used)."""
    for n in (3, 2):  # a name printed in plain case ("Sam Tordoff", 2010)
        if len(tokens) >= n and key(" ".join(tokens[:n])) in KNOWN and not any(is_upper_word(t) for t in tokens[1:n]):
            return " ".join(tokens[:n]), n
    i = 0
    first = []
    while i < len(tokens) and not (is_upper_word(tokens[i]) and len([c for c in tokens[i] if c.isalpha()]) > 1):
        first.append(tokens[i])
        i += 1
        if len(first) > 3:
            return None, 0
    run = []
    j = i
    while j < len(tokens) and is_upper_word(tokens[j]) and not MARK.match(tokens[j]):
        run.append(tokens[j])
        j += 1
    if not run:
        return None, 0
    best = 1
    for n in range(len(run), 0, -1):
        sur = run[:n]
        if sur[-1] in NATS or sur[-1] in CLASSES:
            continue
        cand = " ".join(first + sur)
        if key(cand) in KNOWN or key(" ".join(sur)) in SURNAMES and n > 1:
            best = n
            break
    name = " ".join(first + run[:best])
    return name, len(first) + best


def race_count(lines):
    best = 0
    for l in lines[:12]:
        toks = l.split()
        run = 0
        for t in toks:
            if t.isdigit() and int(t) == run + 1:
                run += 1
            elif run:
                if run > best:
                    best = run
                run = 1 if t == "1" else 0
        best = max(best, run)
    return best


def parse_row(line, layout, R, has_pos):
    toks = line.split()
    lead = []
    while toks and NUM.match(toks[0]) and len(lead) < 2:
        lead.append(toks.pop(0))
    if not lead or not toks:
        return None
    if has_pos and len(lead) < 2:
        return None
    name, used = split_name(toks)
    if not name:
        return None
    rest = toks[used:]
    nat = cl = None
    if rest and rest[0] in NATS:
        nat = rest.pop(0)
    if layout in ("B", "C", "D") and rest and rest[0] in CLASSES:
        cl = rest.pop(0)
    # numeric tail
    tail, marks, glued = [], [], False
    k = len(rest)
    while k > 0 and (NUM.match(rest[k - 1]) or MARK.match(rest[k - 1])):
        k -= 1
    tail = rest[k:]
    team_toks = rest[:k]
    if team_toks and GLUED.match(team_toks[-1]) and layout in ("A", "B", "C"):
        g = GLUED.match(team_toks[-1])
        team_toks = team_toks[:-1] + [g.group(1)]
        tail = [g.group(2)] + tail
        glued = True
    marks = [t for t in tail if MARK.match(t)]
    nums = [int(t) for t in tail if NUM.match(t)]
    row = {"no": int(lead[-1]), "name": name, "team": " ".join(team_toks)}
    if has_pos:
        row["pos"] = int(lead[0])
    if nat:
        row["nat"] = nat
    if cl:
        row["cl"] = {"IND": "I"}.get(cl, cl)
    if marks:
        row["penaltyMark"] = " ".join(marks)
    try:
        if layout == "A":
            row["total"], cells = nums[-(R + 1)], nums[-R:]
        elif layout == "B":
            row["total"] = nums[-(R + 4)]
            row["wins"], row["seconds"], row["thirds"] = nums[-(R + 3):-R]
            cells = nums[-R:]
        elif layout == "C":
            row["total"], row["wins"], row["seconds"], row["thirds"] = nums[-4:]
            cells = nums[-(R + 4):-4]
        else:
            row["total"] = nums[0]
            rest_n = nums[1:]
            while rest_n and rest_n[0] < 0:
                rest_n.pop(0)
            row["wins"], row["seconds"], row["thirds"] = rest_n[:3]
            cells = rest_n[3:]
    except (IndexError, ValueError):
        return {"parseError": line.strip()}
    row["cellSum"] = sum(cells)
    if layout != "D":
        row["cells"] = cells
    pen = row["cellSum"] - row["total"]
    if pen:
        row["penalty"] = pen
    return row


def parse_year(year):
    text = pdf_text(pdf_path(year))
    lines = text.splitlines()
    layout = LAYOUT[year]
    R = race_count(lines)
    has_pos = year >= 2007
    tables = {"drivers": [], "independents": [], "production": []}
    cur = "drivers"
    started = False
    for line in lines:
        s = line.strip()
        if INDEP.search(s) and len(s) < 90:
            cur, started = "independents", True
            continue
        if year == 2003 and "Production Drivers" in s:
            cur = "production"
            continue
        if END.search(s) and len(s) < 90:
            cur = None
            continue
        if cur is None:
            continue
        if not s or not NUM.match(s.split()[0]) or re.search(r"Championship|CHAMPIONSHIP|Printed|Page", s):
            continue
        row = parse_row(s, layout, R, has_pos or cur != "drivers" and year >= 2022)
        if row is None and not has_pos and cur == "drivers":
            continue
        if row is None:
            # independents tables in 2004-2006 print "no Name" without place
            row = parse_row(s, layout, R, False)
        if row:
            if cur == "drivers" and has_pos and "pos" not in row and "name" in row:
                # 2009 Jason HUGHES prints one number only: taken as the car
                # number, the place is the next one down
                row["pos"] = len(tables[cur]) + 1
                row["note"] = "one number printed before the name"
            tables[cur].append(row)
    drivers = tables["drivers"]
    if not has_pos:
        for i, r in enumerate(drivers, 1):
            r["pos"] = i
    # surname + first initial: the two tables can print a first name
    # differently ("Matthew"/"Matt HAMILTON")
    indep = {(surname_key(r["name"]), key(r["name"])[:1]) for r in tables["independents"] if "name" in r}
    for r in drivers:
        if "name" not in r:
            continue
        r["inIndependentsTable"] = (surname_key(r["name"]), key(r["name"])[:1]) in indep
        if "cl" not in r:
            r["cl"] = "I" if r["inIndependentsTable"] else "M"
    out = {"year": year, "layout": layout, "races": R, "ref": source_ref(year), "drivers": drivers,
           "independents": [r.get("name") for r in tables["independents"]]}
    if tables["production"]:
        prod = tables["production"]
        for i, r in enumerate(prod, 1):
            r["classPos"] = i
        out["production"] = prod
    return out


def check(y):
    """Self-checks: totals equal cells minus penalties (penalties only where
    a marker is printed), places run 1..n, no parse errors."""
    issues = []
    for r in y["drivers"]:
        if "parseError" in r:
            issues.append(f"parse error: {r['parseError'][:80]}")
            continue
        if y["layout"] != "D" and r.get("penalty") and not r.get("penaltyMark") and r["penalty"] > 0:
            issues.append(f"{r['name']}: cells {r['cellSum']} vs total {r['total']} with no penalty mark")
        if r.get("penalty", 0) < 0 and y["layout"] != "D":
            issues.append(f"{r['name']}: cells {r['cellSum']} below total {r['total']}")
    pos = [r.get("pos") for r in y["drivers"] if "pos" in r]
    if pos != list(range(1, len(pos) + 1)):
        issues.append(f"places not 1..n: {pos[:40]}")
    return issues


def main():
    out = {"retrieved": TODAY, "years": {}}
    for year in range(2003, 2027):
        y = parse_year(year)
        out["years"][str(year)] = y
        issues = check(y)
        print(year, y["layout"], f"R={y['races']}", f"drivers={len(y['drivers'])}",
              f"indep={len(y['independents'])}", "OK" if not issues else issues[:6])
    save_json(SRC / "tsl_standings.json", out, compact_rows=True)


if __name__ == "__main__":
    main()
