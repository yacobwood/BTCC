"""Settle each race where the app's fastest-lap flag and the book's
"FASTEST LAP" line disagree (or the app has no flag), by independent votes:

  app       the FL flag in the app's race rows
  bookLine  the driver printed under "FASTEST LAP" in the TSL book
  bookBest  the fastest best lap in the book's classification (2004-2012 readers)
  wiki      drivers whose Wikipedia cell for that race is in italics
  points    the official standings cell: a driver whose cell holds no bonus
            point over their place points cannot have set the fastest lap
            (FL and leading a lap are 1 point each, pole 1 in Race 1)

Writes docs/driver-stats-audit/sources/race_votes.json, read by
render_report.py.
"""
from __future__ import annotations

import collections

from common import DATA, OUT, SEASONS, SRC, TODAY, load_json, save_json
from resolve import resolve

SCALE_10 = [15, 12, 10, 8, 6, 5, 4, 3, 2, 1]
SCALE_15 = [20, 17, 15, 13, 11, 10, 9, 8, 7, 6, 5, 4, 3, 2, 1]


def place_points(year, pos):
    scale = SCALE_10 if year <= 2011 else SCALE_15
    return scale[pos - 1] if isinstance(pos, int) and 1 <= pos <= len(scale) else 0


def secs(t):
    if not t:
        return None
    try:
        if ":" in t:
            m, s = t.split(":")
            return int(m) * 60 + float(s)
        return float(t)
    except ValueError:
        return None


def wiki_italics(wiki):
    """{(year, column): [drivers in italics]}"""
    out = collections.defaultdict(set)
    for name, d in wiki.items():
        for t in d.get("tables", []):
            for row in t["rows"]:
                for c in row["cells"]:
                    if c.get("res") and c.get("italic"):
                        out[(row["year"], c["col"])].add(name)
    return out


def items_to_settle(race_level, books, italics):
    """Every race where the app's flag differs from the book line (from
    race_level.json), plus every race where the app and book agree but
    Wikipedia's italics name someone else: both may copy one provisional
    printing."""
    items = [dict(x, scope="app vs book") for x in race_level if x["field"] == "fastestLap"]
    seen = {(x["year"], x["round"], x["race"]) for x in items}
    for y in range(2004, 2027):
        season = load_json(DATA / "results2026.json") if y == 2026 else load_json(SEASONS / f"season_{y}.json")
        bk = {r["round"]: r for r in books[str(y)]["rounds"]}
        n = 0
        for r in season["rounds"]:
            for race in r["races"]:
                if race["label"] not in ("Race 1", "Race 2", "Race 3"):
                    continue
                n += 1
                k = (y, r["round"], race["label"])
                if k in seen or r["round"] not in bk:
                    continue
                brace = next((x for x in bk[r["round"]]["races"] if x["label"] == race["label"]), None)
                line = sorted({resolve(f, y) for f in (brace or {}).get("fl") or []} - {None})
                wiki_fl = sorted(italics.get((y, n), ()))
                if line and wiki_fl and set(wiki_fl) != set(line):
                    app = sorted({resolve(x["driver"], y) or x["driver"] for x in race["results"] if x.get("fl")})
                    items.append({"year": y, "round": r["round"], "race": race["label"], "field": "fastestLap",
                                  "app": app, "book": line, "ref": (bk[r["round"]] or {}).get("ref"),
                                  "scope": "Wikipedia vs book"})
    return items


def main():
    race_level = load_json(OUT / "race_level.json")["races"]
    books = load_json(SRC / "tsl_books.json")["years"]
    st = load_json(SRC / "tsl_standings.json")["years"]
    wiki = load_json(SRC / "wikipedia.json")["drivers"]
    italics = wiki_italics(wiki)
    out = []
    for item in items_to_settle(race_level, books, italics):
        y, rnd, label = item["year"], item["round"], item["race"]
        season = load_json(DATA / "results2026.json") if y == 2026 else load_json(SEASONS / f"season_{y}.json")
        # race index in the season (1-based) for standings cells / Wikipedia columns
        idx, n = None, 0
        for r in season["rounds"]:
            for race in r["races"]:
                if race["label"] in ("Race 1", "Race 2", "Race 3"):
                    n += 1
                    if r["round"] == rnd and race["label"] == label:
                        idx = n
        brace = next(x for x in next(r for r in books[str(y)]["rounds"] if r["round"] == rnd)["races"]
                     if x["label"] == label)
        rows = brace.get("rows") or []
        timed = [x for x in rows if secs(x.get("best"))]
        book_best = []
        if timed:
            b = min(secs(x["best"]) for x in timed)
            book_best = sorted({resolve(x["name"], y) for x in timed if secs(x["best"]) == b})
        places = {resolve(x["name"], y): x["st"] for x in rows}
        # Wikipedia italics in column idx
        wiki_fl = sorted(italics.get((y, idx), ()))
        # standings cell bonus for each candidate
        cands = sorted(set(item["app"]) | set(item["book"]) | set(book_best) | set(wiki_fl))
        bonus = {}
        table = {resolve(r["name"], y): r for r in st.get(str(y), {}).get("drivers", []) if "name" in r}
        for c in cands:
            r = table.get(c)
            # 2024+ standings print only the non-zero cells, so a cell
            # cannot be matched to its race there
            if y < 2024 and r and r.get("cells") and idx and idx <= len(r["cells"]):
                cell = r["cells"][idx - 1]
                pp = place_points(y, places.get(c)) if isinstance(places.get(c), int) else 0
                bonus[c] = {"cell": cell, "placePoints": pp, "bonus": cell - pp, "place": places.get(c)}
        votes = collections.Counter()
        for c in cands:
            for lst in (item["book"], book_best, wiki_fl):
                if c in lst:
                    votes[c] += 1
            if c in bonus and isinstance(bonus[c]["place"], int) and bonus[c]["bonus"] <= 0:
                votes[c] -= 2  # classified with no bonus point: very unlikely to hold the fastest lap
            elif c in bonus and bonus[c]["bonus"] >= 1:
                votes[c] += 1  # a bonus point (fastest lap or leading) is consistent
        best = [c for c, v in votes.items() if v == max(votes.values())] if votes else []
        verdict = None
        if len(best) == 1 and votes[best[0]] >= 2:
            verdict = "app right" if sorted(item["app"]) == best else ("app wrong" if item["app"] else "app missing flag")
        else:
            verdict = "unsettled"
        out.append({"year": y, "round": rnd, "race": label, "raceIndex": idx, "app": item["app"],
                    "bookLine": item["book"], "bookBest": book_best, "wiki": wiki_fl, "points": bonus,
                    "votes": dict(votes), "answer": best if verdict != "unsettled" else None, "verdict": verdict,
                    "scope": item["scope"],
                    "ref": item.get("ref")})
    save_json(SRC / "race_votes.json", {"generated": TODAY, "races": out}, compact_rows=True)
    c = collections.Counter(x["verdict"] for x in out)
    print(dict(c))
    for x in out:
        print(x["year"], x["round"], x["race"], "app", x["app"], "line", x["bookLine"], "best", x["bookBest"],
              "wiki", x["wiki"], "->", x["verdict"], x["answer"],
              {k: v["bonus"] for k, v in x["points"].items()})


if __name__ == "__main__":
    main()
