#!/usr/bin/env python3
"""
Build data/driver_careers.json: a season-by-season BTCC record for every
driver in the bundled season archives (src/assets/data/season_{year}.json).
The app's former-driver profile pages (DriverDetailScreen) read it, since
data/drivers.json only carries the current grid.

Where each season row comes from:
  - pos, points, wins, team: the season's official standings table
    (`drivers` in the season file). That is the table the Results tab shows,
    so a profile never disagrees with it. Summing race rows does not give the
    same table: amended results, penalties and the full countback (reg
    1.6.9-1.6.10) move points and places in most seasons (2009 and 2018 most).
  - podiums, poles, fastestLaps, dnfs: career_stats.compute_year_standings,
    the same computation behind data/drivers.json history. Poles are a floor:
    pole flags are missing for many historical rounds.
  - champion: official position 1.

Seasons before the archive come from pre_archive_seasons.json (curated,
see the file's own "source" note) and go first in the history. A Production
class season has pos 0, with the class position in classPos and "class":
"Production", since it was not the overall championship.

Per driver, `allTime` carries btcc.net's official all-time wins and titles
from data/records.json (written daily by scrape_btcc_stats.py). It is only
set when the driver's first archived season is the archive's first year (so
they may have raced before it) and the official figure is higher than the
whole history's total, earlier seasons included.

Usage:
    python build_driver_careers.py          # writes data/driver_careers.json
    python build_driver_careers.py --check  # exit 1 if the file is out of date
"""
import json
import re
import sys
import unicodedata
from collections import defaultdict
from pathlib import Path

import career_stats as cs

REPO_ROOT = Path(__file__).resolve().parent.parent.parent
SEASON_DIR = REPO_ROOT / "src" / "assets" / "data"
DATA_DIR = REPO_ROOT / "data"
OUT_PATH = DATA_DIR / "driver_careers.json"
RECORDS_PATH = DATA_DIR / "records.json"
PRE_ARCHIVE_PATH = Path(__file__).resolve().parent / "pre_archive_seasons.json"

# Season standings spell a few drivers differently across years, which would
# otherwise split one career into two profiles. Keyed by the spelling after
# career_stats.DRIVER_NAME_ALIASES. The long form is canonical, matching the
# project's convention (scrape_btcc_stats.NAME_ALIASES maps "Dan Rowbottom"
# to "Daniel Rowbottom").
CAREER_NAME_ALIASES = {
    "Rob Huff": "Robert Huff",     # season_2024; 2004/2017/2023 say Robert
    "Dan Welch": "Daniel Welch",   # season_2016; 2011-2015 and 2018 say Daniel
    "Matt Hamilton": "Matthew Hamilton",  # season_2009 (car 98, TH Motorsport); 2010 says Matthew
}

# Race results (season rounds and the website's data/results{year}.json)
# spell these drivers differently from the season standings. Listed as
# aliases so a results row resolves to the career. Each was checked against
# the standings by year and team, so no row joins the wrong driver: "Robert
# Collard" only appears 2014-2019, when Ricky Collard ran just in 2018.
RESULT_SPELLINGS = {
    "Rob Collard": ["Robert Collard"],
    "Nicolas Hamilton": ["Nic Hamilton"],
    "Rick Parfitt Jr.": ["Rick Parfitt"],
    "Derek Palmer Jr.": ["Derek Palmer"],
    "Bradley Philpot": ["Brad Philpot"],
}

HISTORY_KEYS = ("pos", "points", "wins", "podiums", "poles", "fastestLaps", "dnfs")
PRE_ARCHIVE_KEYS = ("year", "team", "class", "pos", "classPos", "points", "wins", "podiums",
                    "poles", "fastestLaps", "dnfs", "champion")


def name_key(name):
    """Spelling-insensitive identity: accents, case, spaces and punctuation
    dropped, so "Daryl DeLeon" == "Daryl De Leon" and "Árón Taylor-smith" ==
    "Árón Taylor-Smith". Only used here to match records.json entries; the
    app's own lookup is driverKey() in src/utils/driverProfiles.js."""
    ascii_name = unicodedata.normalize("NFD", name or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", ascii_name.lower())


def slugify(name):
    """URL-safe slug, the same one driverSlug() in the app and slugify() on
    the website build: accents folded, punctuation dropped, spaces to
    hyphens. "Paul O'Neill" -> "paul-oneill", "Árón Taylor-Smith" ->
    "aron-taylor-smith"."""
    ascii_name = unicodedata.normalize("NFD", name or "").encode("ascii", "ignore").decode()
    cleaned = re.sub(r"[^a-z0-9\s-]", "", ascii_name.lower()).strip()
    return re.sub(r"\s+", "-", cleaned)


def canonical_name(raw):
    name = cs.DRIVER_NAME_ALIASES.get(raw.strip(), raw.strip())
    return CAREER_NAME_ALIASES.get(name, name)


def season_years():
    years = []
    for path in SEASON_DIR.glob("season_*.json"):
        m = re.fullmatch(r"season_(\d{4})\.json", path.name)
        if m:
            years.append(int(m.group(1)))
    return sorted(years)


def load_pre_archive():
    return json.loads(PRE_ARCHIVE_PATH.read_text())["drivers"] if PRE_ARCHIVE_PATH.exists() else {}


def pre_archive_row(row):
    """A curated season in the history's own key order. Unknown keys are an
    error so a typo in the curated file can't slip through silently."""
    unknown = set(row) - set(PRE_ARCHIVE_KEYS)
    if unknown:
        raise ValueError(f"pre_archive_seasons.json: unknown keys {sorted(unknown)} in {row}")
    # "is" checks because 0 == False in Python: a 0 must stay (0 wins).
    return {k: row[k] for k in PRE_ARCHIVE_KEYS if k in row and row[k] is not None and row[k] is not False}


def build_careers(years=None, records=None, pre_archive=None):
    years = years or season_years()
    if records is None:
        records = json.loads(RECORDS_PATH.read_text())["drivers"]
    if pre_archive is None:
        pre_archive = load_pre_archive()

    careers = {}      # canonical name -> {"name", "aliases", "history"}
    for year in years:
        season = json.loads((SEASON_DIR / f"season_{year}.json").read_text())
        computed = cs.compute_year_standings(season["rounds"])
        for row in season["drivers"]:
            raw = (row.get("name") or "").strip()
            if not raw:
                continue
            name = canonical_name(raw)
            # compute_year_standings keys by career_stats.get_driver(), which
            # title-cases surnames ("MacDowall" -> "Macdowall"), so look the
            # computed stats up by that key, not the display name.
            c = computed.get(cs.get_driver({"driver": raw})) or computed.get(name) or {}
            entry = {
                "year": year,
                "team": (row.get("team") or "").strip(),
                "pos": row.get("position") or 0,
                "points": row.get("points") or 0,
                "wins": row.get("wins") or 0,
                "podiums": c.get("podiums", 0),
                "poles": c.get("poles", 0),
                "fastestLaps": c.get("fastestLaps", 0),
                "dnfs": c.get("dnfs", 0),
            }
            if entry["pos"] == 1:
                entry["champion"] = True
            career = careers.setdefault(name, {"name": name, "aliases": set(), "history": []})
            if raw != name:
                career["aliases"].add(raw)
            career["history"].append(entry)

    # Official all-time figures, matched on every spelling the driver has had.
    official = defaultdict(lambda: {"wins": 0, "championships": 0})
    for r in records:
        o = official[name_key(r["driver"])]
        o["wins"] = max(o["wins"], r.get("wins") or 0)
        o["championships"] = max(o["championships"], r.get("championships") or 0)

    first_year = years[0] if years else None
    for name in pre_archive:
        if name not in careers:
            raise ValueError(f"pre_archive_seasons.json: {name!r} has no archive career")
        for row in pre_archive[name]:
            if first_year is not None and row["year"] >= first_year:
                raise ValueError(f"pre_archive_seasons.json: {name} {row['year']} is inside the archive")

    out = []
    for name in sorted(careers, key=lambda n: (name_key(n), n)):
        career = careers[name]
        archived = sorted(career["history"], key=lambda h: h["year"])
        earlier = sorted((pre_archive_row(r) for r in pre_archive.get(name, [])), key=lambda h: h["year"])
        history = earlier + archived
        driver = {"name": name, "slug": slugify(name)}
        aliases = sorted(career["aliases"] | set(RESULT_SPELLINGS.get(name, [])))
        if aliases:
            driver["aliases"] = aliases
        driver["history"] = history

        if archived[0]["year"] == first_year:
            keys = {name_key(n) for n in [name, *aliases]}
            off_wins = max((official[k]["wins"] for k in keys if k in official), default=0)
            off_titles = max((official[k]["championships"] for k in keys if k in official), default=0)
            # Whole career, earlier seasons included: no allTime once they
            # add up to the official figures.
            career_wins = sum(h["wins"] for h in history)
            career_titles = sum(1 for h in history if h.get("champion"))
            if off_wins > career_wins or off_titles > career_titles:
                driver["allTime"] = {"wins": max(off_wins, career_wins), "championships": max(off_titles, career_titles)}
        out.append(driver)

    return {"years": [years[0], years[-1]] if years else [], "drivers": out}


def render(data):
    """One driver per line: small enough to bundle, readable in a diff."""
    head = json.dumps({"years": data["years"]}, ensure_ascii=False)[:-1]
    lines = [json.dumps(d, ensure_ascii=False, separators=(",", ":")) for d in data["drivers"]]
    return head + ',"drivers":[\n' + ",\n".join(lines) + "\n]}\n"


def main():
    text = render(build_careers())
    if "--check" in sys.argv:
        current = OUT_PATH.read_text() if OUT_PATH.exists() else ""
        if current != text:
            print(f"{OUT_PATH.relative_to(REPO_ROOT)} is out of date: run python build_driver_careers.py")
            sys.exit(1)
        print("driver_careers.json is up to date")
        return
    OUT_PATH.write_text(text)
    data = json.loads(text)
    print(f"Wrote {OUT_PATH.relative_to(REPO_ROOT)}: {len(data['drivers'])} drivers, "
          f"{data['years'][0]}-{data['years'][1]}, {len(text.encode()) // 1024} KB")


if __name__ == "__main__":
    main()
