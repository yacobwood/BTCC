"""Map a printed name (TSL "Jeff SMITH", Wikipedia "Jeff Smith", DriverDB
"Árón Taylor-Smith") to the audit subject it belongs to.

Order: exact spelling key, then known aliases, then the season's own drivers
by surname with a first-name prefix (Rob/Robert, Ash/Ashley), then every
subject the same way. Returns None when it can't decide (reported, never
guessed).
"""
from __future__ import annotations

from functools import lru_cache

from common import DATA, SEASONS, SRC, first_key, key, load_json, surname_key

# Same person, different printed name. Checked by year, team and car number.
PRINTED_ALIASES = {
    "aronsmith": "Árón Taylor-Smith",      # raced as "Aron SMITH" before 2014
    "oliverjackson": "Ollie Jackson",      # printed "Oliver JACKSON" in 2011
    "darylde leon": "Daryl De Leon",
    "nichamilton": "Nicolas Hamilton",
    "bradphilpot": "Bradley Philpot",
    "robhuff": "Robert Huff",
    "danwelch": "Daniel Welch",
    "matthamilton": "Matthew Hamilton",
    "pauloneil": "Paul O'Neill",           # TSL 2013 standings print "Paul O'NEIL"
}
FIRST_VARIANTS = {
    "rob": {"robert", "robb"}, "robert": {"rob"}, "ash": {"ashley"}, "ashley": {"ash"},
    "ollie": {"oliver"}, "oliver": {"ollie"}, "dan": {"daniel", "danny"}, "daniel": {"dan"},
    "nic": {"nicolas", "nicholas"}, "nicolas": {"nic"}, "matt": {"matthew"}, "matthew": {"matt"},
    "mike": {"michael"}, "michael": {"mike"}, "tom": {"thomas"}, "jake": {"jacob"},
    "chris": {"christopher"}, "alex": {"alexander"}, "andy": {"andrew"}, "andrew": {"andy"},
    "dave": {"david"}, "david": {"dave"}, "will": {"william"}, "jim": {"james"}, "jimmy": {"james"},
    "brad": {"bradley"}, "bradley": {"brad"}, "sam": {"samuel"}, "ben": {"benjamin"},
    "steve": {"stephen", "steven"}, "stephen": {"steve"}, "jeff": {"jeffrey"}, "rick": {"richard"},
    "richard": {"rick", "dick"}, "nick": {"nicholas"}, "josh": {"joshua"}, "tony": {"anthony"},
    "anthony": {"tony"}, "phil": {"philip"}, "philip": {"phil"}, "jon": {"jonathan"},
}


@lru_cache(maxsize=1)
def subjects():
    return load_json(SRC / "subjects.json")["subjects"]


@lru_cache(maxsize=1)
def spelling_index():
    idx = {}
    for s in subjects():
        for sp in s["spellings"] + [s["name"]]:
            idx.setdefault(key(sp), s["name"])
    for k, v in PRINTED_ALIASES.items():
        idx.setdefault(key(k), v)
    return idx


@lru_cache(maxsize=None)
def season_names(year):
    names = set()
    p = SEASONS / f"season_{year}.json"
    if year == 2026:
        d = load_json(DATA / "results2026.json")
        for r in d["rounds"]:
            for race in r["races"]:
                for row in race["results"]:
                    names.add(row["driver"])
    elif p.exists():
        d = load_json(p)
        names.update(x["name"] for x in d["drivers"])
        for r in d["rounds"]:
            for race in r["races"]:
                for row in race["results"]:
                    names.add(row["driver"])
    return names


def first_compatible(a, b):
    a, b = first_key(a), first_key(b)
    if not a or not b:
        return False
    if a == b or a.startswith(b) or b.startswith(a):
        return True
    return b in FIRST_VARIANTS.get(a, set()) or a in FIRST_VARIANTS.get(b, set())


def resolve(printed, year=None):
    if not printed:
        return None
    idx = spelling_index()
    k = key(printed)
    if k in idx:
        return idx[k]
    sk = surname_key(printed)
    pools = []
    if year:
        pools.append(season_names(year))
    pools.append({sp for s in subjects() for sp in s["spellings"] + [s["name"]]})
    for pool in pools:
        cands = {idx.get(key(n)) or n for n in pool
                 if surname_key(n) == sk and first_compatible(printed, n)}
        cands.discard(None)
        if len(cands) == 1:
            return cands.pop()
    # surname alone within the season, if unique
    if year:
        cands = {idx.get(key(n)) for n in season_names(year) if surname_key(n) == sk}
        cands.discard(None)
        if len(cands) == 1:
            return cands.pop()
    return None
