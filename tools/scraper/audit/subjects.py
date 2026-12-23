"""Who the audit covers, with every spelling each driver has in the app.

Tier A (full audit): every career in data/driver_careers.json, every driver in
data/drivers.json (grid + nextSeasonSignings) and every 2026 race-row name in
data/results2026.json. Tier B (light): records.json rows marked historical
that have no career (wins and titles only).

Writes docs/driver-stats-audit/sources/subjects.json.
Usage: python3 tools/scraper/audit/subjects.py
"""
from __future__ import annotations

import collections
import re

from common import DATA, SRC, key, load_json, save_json


def title_name(raw: str) -> str:
    """'Tom CHILTON' -> 'Tom Chilton', 'Árón TAYLOR-SMITH' -> 'Árón Taylor-Smith'."""
    parts = raw.split()
    out = []
    for p in parts:
        if p.isupper() and len(p) > 1:
            p = "-".join(w[:1] + w[1:].lower() for w in p.split("-"))
            if p.startswith("Mc") and len(p) > 2:
                p = "Mc" + p[2].upper() + p[3:]
        out.append(p)
    return " ".join(out)


def build():
    careers = load_json(DATA / "driver_careers.json")["drivers"]
    dj = load_json(DATA / "drivers.json")
    records = load_json(DATA / "records.json")["drivers"]
    r26 = load_json(DATA / "results2026.json")

    subjects = {}          # canonical name -> subject
    by_key = {}            # any spelling key -> canonical name

    def add(name, **kw):
        s = subjects.setdefault(name, {"name": name, "tier": "A", "spellings": set(), "inCareers": False,
                                       "onGrid": False, "signing2027": False, "raced2026": False,
                                       "recordsRows": []})
        s["spellings"].add(name)
        for k, v in kw.items():
            if isinstance(v, bool):
                s[k] = s[k] or v
            else:
                s[k] = v
        by_key[key(name)] = name
        return s

    for c in careers:
        s = add(c["name"], inCareers=True, slug=c["slug"],
                careerYears=[h["year"] for h in c["history"]])
        for a in c.get("aliases", []):
            s["spellings"].add(a)
            by_key[key(a)] = c["name"]

    def resolve(raw):
        k = key(raw)
        if k in by_key:
            return by_key[k]
        k2 = key(title_name(raw))
        return by_key.get(k2)

    for d in dj["drivers"]:
        name = resolve(d["name"]) or d["name"]
        s = add(name, onGrid=True)
        s["spellings"].add(d["name"])
        s["gridNumber"] = d.get("number")
    for d in dj.get("nextSeasonSignings", []):
        name = resolve(d["name"]) or d["name"]
        s = add(name, signing2027=True)
        s["spellings"].add(d["name"])

    for rnd in r26["rounds"]:
        for race in rnd["races"]:
            for row in race["results"]:
                raw = row["driver"]
                name = resolve(raw) or title_name(raw)
                s = add(name, raced2026=True)
                s["spellings"].add(raw)

    # records.json: attach each row to a subject by spelling; leftovers are
    # Tier B (historical) or identity findings (modern rows with no career)
    unmatched = []
    for i, r in enumerate(records):
        name = resolve(r["driver"])
        if name:
            subjects[name]["recordsRows"].append(i)
            subjects[name]["spellings"].add(r["driver"])
        else:
            unmatched.append((i, r))
    for i, r in unmatched:
        if r.get("historical"):
            s = subjects.setdefault(r["driver"], {"name": r["driver"], "tier": "B", "spellings": {r["driver"]},
                                                 "inCareers": False, "onGrid": False, "signing2027": False,
                                                 "raced2026": False, "recordsRows": []})
            s["recordsRows"].append(i)
            by_key[key(r["driver"])] = r["driver"]
        else:
            # modern Records row with no career under any spelling (e.g. a
            # surname-case variant): attach by surname + first initial if unique
            cands = [n for n, s in subjects.items() if s["tier"] == "A"
                     and key(n.split()[-1]) == key(r["driver"].split()[-1])
                     and key(n)[:1] == key(r["driver"])[:1]]
            if len(cands) == 1:
                subjects[cands[0]]["recordsRows"].append(i)
                subjects[cands[0]]["spellings"].add(r["driver"])
                subjects[cands[0]].setdefault("recordsSpellingOnly", []).append(r["driver"])
            else:
                s = add(r["driver"])
                s["recordsRows"].append(i)
                s["orphanRecordsRow"] = True

    out = []
    for name in sorted(subjects, key=lambda n: (key(n.split()[-1]), key(n))):
        s = subjects[name]
        s["spellings"] = sorted(s["spellings"])
        out.append(s)
    return out


def main():
    subs = build()
    tiers = collections.Counter(s["tier"] for s in subs)
    save_json(SRC / "subjects.json", {"subjects": subs}, compact_rows=True)
    print(f"subjects: {len(subs)} ({dict(tiers)})")
    for s in subs:
        if s["tier"] == "A" and not s["inCareers"]:
            print("  no career:", s["name"], {k: s[k] for k in ("onGrid", "signing2027", "raced2026")})
        if s.get("orphanRecordsRow"):
            print("  orphan records row:", s["name"])
        if s.get("recordsSpellingOnly"):
            print("  records spelling variant:", s["name"], s["recordsSpellingOnly"])
        if len(s["recordsRows"]) > 1:
            print("  multiple records rows:", s["name"], s["recordsRows"])


if __name__ == "__main__":
    main()
