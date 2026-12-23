#!/usr/bin/env python3
"""
build_driver_stats.py: the one generator of every driver stats file.

Every screen that shows a driver figure reads a file this script writes. All
of them come from one set of inputs counted by one set of rules, so two
screens can no longer disagree. Edit the inputs, never the outputs.

Inputs
  src/assets/data/season_{y}.json  race rows (rounds) and the official
                                   standings table (drivers), 2004-2025
  data/results{y}.json             race rows of a live season: any year past
                                   the last season file
  data/standings.json              the live season's official standings
  tools/scraper/pre_archive_seasons.json  seasons before 2004 (curated)
  data/stats_overrides.json        aliases, btcc.net's all-time wins and
                                   titles, guest entries, extra seasons and
                                   the hand-kept car and team details, each
                                   with its source
  data/drivers.json                who is on the current grid

Outputs
  data/driver_stats.json           the single table: one entry a person,
                                   seasons and totals together
  data/records.json                Records screen and website (legacy shape)
  data/driver_careers.json         former-driver profiles (legacy shape)
  data/drivers.json `history`      current-driver profiles (legacy shape; the
                                   file's other keys are left alone)
  season_{y}.json `driverStats`    Results > Stats tab (ships with an AAB)

Counting rules (reg 1.6, as the 12-23 stats audit defines them)
  - A championship race is Race 1, 2 or 3. The Qualifying Race (2026 on)
    only adds points.
  - A start is any row whose status is not in NON_STARTS. A DNF is a start
    with no classified place, so a non-classified or excluded car is a DNF.
  - Wins are P1 and podiums P1-P3.
  - One pole a round: the flagged row of the Qualifying session when the
    round has one, otherwise the first flagged row of Race 1-3.
  - Fastest laps and races led are the row flags of Race 1-3.
  - Place and points come from the official table. A season with starts but
    no table row (a guest or an unclassified starter) has place 0.
  - Totals on the Records screen are btcc.net's all-time wins and titles.
    Every other Records figure counts only the seasons held race by race
    (RATES_FROM onwards).

Usage
  python build_driver_stats.py          write every output
  python build_driver_stats.py --check  exit 1 if any output is out of date
"""
import json
import re
import sys
import unicodedata
from collections import Counter, defaultdict
from pathlib import Path

HERE = Path(__file__).resolve().parent
sys.path.insert(0, str(HERE))
import json_splice  # noqa: E402

REPO_ROOT = HERE.parent.parent
SEASON_DIR = REPO_ROOT / "src" / "assets" / "data"
DATA_DIR = REPO_ROOT / "data"

RATES_FROM = 2004
RACES = ("Race 1", "Race 2", "Race 3")
POINTS_SESSIONS = ("Qualifying Race",) + RACES
NON_STARTS = {"DNS", "NS", "WD"}

PRE_ARCHIVE_KEYS = ("year", "team", "class", "pos", "classPos", "points", "wins", "podiums",
                    "poles", "fastestLaps", "dnfs", "champion")
SEASON_KEYS = ("year", "team", "car", "teams", "class", "pos", "classPos", "points", "starts", "wins",
               "podiums", "poles", "fastestLaps", "dnfs", "champion", "inProgress", "guest", "source")
COUNT_KEYS = ("wins", "podiums", "poles", "fastestLaps", "dnfs")
HISTORY_KEYS = ("year", "team", "car", "class", "pos", "classPos", "points", "wins", "podiums", "poles",
                "fastestLaps", "dnfs", "champion", "teams")
CAREER_KEYS = ("year", "team", "class", "pos", "classPos", "points", "wins", "podiums", "poles",
               "fastestLaps", "dnfs", "champion")
RECORD_KEYS = ("starts", "wins", "podiums", "poles", "fastestLaps", "dnfs", "points", "seasons",
               "championships", "bestSeasonWins", "bestSeasonPodiums", "bestSeasonPoles", "winStreak",
               "podiumStreak", "poleStreak", "consecutive", "consecutivePoints", "racesLed", "hatTricks",
               "winPct", "podiumPct", "pointsPerStart", "dnfPct")
RATE_KEYS = ("winPct", "podiumPct", "pointsPerStart", "dnfPct")

SOURCES = {
    "archive": "Season file 2004-2025: race rows and the official table, checked against the TSL books",
    "live": "Live season: data/results{year}.json race rows and the official standings",
    "pre-archive": "tools/scraper/pre_archive_seasons.json (see its source note)",
    "standings": "data/stats_overrides.json extraSeasons: an official standings line with no race rows",
}


# ------------------------------------------------------------------ names

def name_key(name):
    """Spelling-insensitive identity: accents, case, spaces and punctuation
    dropped, so "Daryl DeLeon" == "Daryl De Leon". The app's own lookup is
    driverKey() in src/utils/driverProfiles.js."""
    folded = unicodedata.normalize("NFD", name or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", folded.lower())


def slugify(name):
    """URL-safe slug, the same one driverSlug() in the app and slugify() on
    the website build: accents folded, punctuation dropped, spaces to
    hyphens. "Paul O'Neill" -> "paul-oneill"."""
    folded = unicodedata.normalize("NFD", name or "").encode("ascii", "ignore").decode()
    cleaned = re.sub(r"[^a-z0-9\s-]", "", folded.lower()).strip()
    return re.sub(r"\s+", "-", cleaned)


def title_case(name):
    """Convert TSL all-caps surname format 'Tom INGRAM' -> 'Tom Ingram'.

    Must use str.title(), not str.capitalize(), on each word: capitalize()
    only lowercases everything after the first character of the whole token,
    so a hyphenated surname like 'TAYLOR-SMITH' becomes 'Taylor-smith'
    instead of 'Taylor-Smith'. str.title() treats '-' as a word boundary.
    That exact bug once split Árón Taylor-Smith's career across two Records
    rows."""
    return " ".join(w.title() for w in name.split()) if name else name


def plain(name):
    return re.sub(r"\s+", " ", (name or "").strip())


class Names:
    """One person a spelling. Aliases come first; otherwise the person is
    the name_key of the spelling. The display name is the best spelling
    seen: alias canonical, then the current grid, then the latest season
    table, then the curated pre-2004 file, then the live standings, then
    btcc.net."""

    def __init__(self, aliases):
        self.alias = {}
        self.variants = defaultdict(set)
        for a in aliases:
            for v in [a["name"], *a["variants"]]:
                self.alias[name_key(v)] = a["name"]
            self.variants[name_key(a["name"])].update(a["variants"])
        self.display = {}
        self.rank = {}
        self.seen = defaultdict(set)

    def person(self, raw, rank=0, tsl=False):
        """The person a spelling belongs to. tsl: a live TSL spelling
        ("Tom INGRAM"), title-cased first. Only live rows and standings
        use it, so an initial such as "JJ" elsewhere is left alone."""
        spelling = title_case(plain(raw)) if tsl else plain(raw)
        canon = self.alias.get(name_key(spelling))
        pk = name_key(canon or spelling)
        if not pk:
            return None
        self.seen[pk].add(spelling)
        if canon:
            self._offer(pk, canon, 99)
        self._offer(pk, spelling, rank)
        return pk

    def _offer(self, pk, spelling, rank):
        if rank >= self.rank.get(pk, -1):
            self.rank[pk] = rank
            self.display[pk] = spelling

    def name(self, pk):
        return self.display[pk]

    def aliases(self, pk):
        """Every other spelling: the inputs' and the alias map's (the
        website's results copies use some of those). Case-only variants
        are left out, since driverKey folds case."""
        name = self.display[pk]
        spellings = self.seen[pk] | self.variants.get(pk, set())
        return sorted({s for s in spellings if s.lower() != name.lower()})


RANK_OFFICIAL, RANK_LIVE, RANK_PRE, RANK_TABLE, RANK_GRID = 1, 2, 3, 4, 50


# ------------------------------------------------------------------ helpers

def to_int(v):
    try:
        return int(v)
    except (TypeError, ValueError):
        return 0


def flagged(row, short, long):
    return bool(row.get(short) or row.get(long))


def most_common(values):
    values = [v for v in values if v]
    if not values:
        return ""
    counts = Counter(values)
    best = max(counts.values())
    return next(v for v in values if counts[v] == best)


def load_json(path):
    return json.loads(Path(path).read_text(encoding="utf-8"))


# ------------------------------------------------------------------ counting

def count_rounds(rounds, person):
    """Count one season's race rows. Returns (counts, timeline):
    counts {pk: Counter}; timeline [{round, pole, races: [{label, entries}]}]
    in race order, each entry (pk, pos, points, fastestLap, led)."""
    counts = defaultdict(Counter)
    teams = defaultdict(list)
    cars = defaultdict(list)
    timeline = []
    for rnd in rounds:
        races = rnd.get("races") or []
        pole = None
        quali = [r for r in races if r.get("label") == "Qualifying"]
        for race in quali + [r for r in races if r.get("label") in RACES]:
            hit = next((row for row in race.get("results") or []
                        if row.get("driver") and flagged(row, "p", "pole")), None)
            if hit:
                pole = person(hit["driver"])
                break
        if pole:
            counts[pole]["poles"] += 1
        events = []
        for race in races:
            if race.get("label") not in RACES:
                continue
            entries = []
            for row in race.get("results") or []:
                if not row.get("driver"):
                    continue
                pk = person(row["driver"])
                if str(row.get("status") or "").strip().upper() in NON_STARTS:
                    continue
                pos = to_int(row.get("pos"))
                fl = flagged(row, "fl", "fastestLap")
                led = flagged(row, "l", "leadLap")
                c = counts[pk]
                c["starts"] += 1
                c["wins"] += pos == 1
                c["seconds"] += pos == 2
                c["thirds"] += pos == 3
                c["podiums"] += 1 <= pos <= 3
                c["dnfs"] += pos == 0
                c["fastestLaps"] += fl
                c["racesLed"] += led
                teams[pk].append((row.get("team") or "").strip())
                cars[pk].append((row.get("car") or "").strip())
                entries.append((pk, pos, to_int(row.get("points")), fl, led))
            if entries:
                events.append({"label": race["label"], "entries": entries})
        if events or pole:
            timeline.append({"round": rnd.get("round"), "pole": pole, "races": events})
    return counts, teams, cars, timeline


def live_table(rounds, adjustments, person):
    """Official standings rebuilt from a live season's rows, for a season
    the standings file has moved past: every points session plus the points
    adjustments, ranked by points then wins, seconds and thirds."""
    pts, place = Counter(), defaultdict(Counter)
    for rnd in rounds:
        for race in rnd.get("races") or []:
            label = race.get("label")
            for row in race.get("results") or []:
                if not row.get("driver"):
                    continue
                pk = person(row["driver"])
                if label in POINTS_SESSIONS:
                    pts[pk] += to_int(row.get("points"))
                if label in RACES and str(row.get("status") or "").upper() not in NON_STARTS:
                    place[pk][to_int(row.get("pos"))] += 1
    for adj in adjustments or []:
        pts[person(adj["driver"])] += to_int(adj.get("points"))
    order = sorted(pts, key=lambda pk: (-pts[pk], -place[pk][1], -place[pk][2], -place[pk][3]))
    return {pk: {"pos": i + 1, "points": pts[pk], "team": ""} for i, pk in enumerate(order)}


# ------------------------------------------------------------------ inputs

def season_file_years(season_dir=SEASON_DIR):
    years = []
    for path in season_dir.glob("season_*.json"):
        m = re.fullmatch(r"season_(\d{4})\.json", path.name)
        if m:
            years.append(int(m.group(1)))
    return sorted(years)


def load_inputs(root=REPO_ROOT):
    season_dir = root / "src" / "assets" / "data"
    data_dir = root / "data"
    archive = {y: load_json(season_dir / f"season_{y}.json") for y in season_file_years(season_dir)}
    last = max(archive) if archive else RATES_FROM - 1
    live = {}
    for path in sorted(data_dir.glob("results*.json")):
        m = re.fullmatch(r"results(\d{4})\.json", path.name)
        if m and int(m.group(1)) > last:
            live[int(m.group(1))] = load_json(path)
    calendars = {}
    for path in sorted(data_dir.glob("calendar*.json")):
        try:
            cal = load_json(path)
            calendars[int(cal["season"])] = len(cal.get("rounds") or [])
        except (KeyError, TypeError, ValueError):
            continue
    return {
        "archive": archive,
        "live": live,
        "standings": load_json(data_dir / "standings.json"),
        "calendars": calendars,
        "preArchive": load_json(root / "tools" / "scraper" / "pre_archive_seasons.json")["drivers"],
        "overrides": load_json(data_dir / "stats_overrides.json"),
        "drivers": load_json(data_dir / "drivers.json"),
    }


def official_figures(official, names):
    """{pk: {"wins", "titles"}} from the btcc.net snapshot, with the stale
    win counts corrected while btcc.net still shows the stale value."""
    stale = {name_key(s["driver"]): s for s in official.get("staleWins", [])}
    out = defaultdict(lambda: {"wins": 0, "titles": 0})
    for name, wins in official.get("wins", {}).items():
        s = stale.get(name_key(name))
        if s and wins == s["shown"]:
            wins = s["corrected"]
        o = out[names.person(name, RANK_OFFICIAL)]
        o["wins"] = max(o["wins"], wins)
    for name, titles in official.get("titles", {}).items():
        o = out[names.person(name, RANK_OFFICIAL)]
        o["titles"] = max(o["titles"], titles)
    return out


# ------------------------------------------------------------------ build

def season_complete(year, rounds_done, calendars):
    """A live season is over once every calendar round has race results, or
    once a later season's calendar is out and this one has none."""
    if year in calendars:
        return calendars[year] > 0 and rounds_done >= calendars[year]
    return any(y > year for y in calendars)


def build(inputs):
    ov = inputs["overrides"]
    names = Names(ov["aliases"])
    grid = inputs["drivers"]["drivers"]

    # Spellings first, so every later lookup gets the best display name.
    official = official_figures(ov["official"], names)
    for d in inputs["standings"].get("standings", []):
        names.person(d["driver"], RANK_LIVE, tsl=True)
    for n in inputs["preArchive"]:
        names.person(n, RANK_PRE)
    for y in sorted(inputs["archive"]):
        for row in inputs["archive"][y]["drivers"]:
            names.person(row["name"], RANK_TABLE + y / 10000)
    for d in grid:
        names.person(d["name"], RANK_GRID)

    seasons = defaultdict(dict)          # pk -> year -> season row
    timelines = []                       # (year, timeline) in order
    season_counts = {}                   # year -> counts (driverStats)
    starters_without_row = []
    through = None

    def add_season(year, counts, teams, cars, table, source, complete):
        for pk in sorted(set(table) | {pk for pk, c in counts.items() if c["starts"] or c["poles"]}):
            c = counts.get(pk, Counter())
            t = table.get(pk)
            if t is None:
                starters_without_row.append((pk, year))
            row = {
                "year": year,
                "team": (t or {}).get("team") or most_common(teams.get(pk, [])),
                "pos": (t or {}).get("pos") or 0,
                "points": (t or {}).get("points") or 0,
                "starts": c["starts"],
                **{k: c[k] for k in COUNT_KEYS},
                "source": source,
            }
            if source == "live":
                car = most_common(cars.get(pk, []))
                if car:
                    row["car"] = car
            if complete and row["pos"] == 1:
                row["champion"] = True
            if not complete:
                # A live season still running: profiles badge it rather
                # than read its place as final (driver_stats.json only).
                row["inProgress"] = True
            seasons[pk][year] = row

    for y in sorted(inputs["archive"]):
        s = inputs["archive"][y]
        counts, teams, cars, timeline = count_rounds(s["rounds"], names.person)
        table = {}
        for row in s["drivers"]:
            pk = names.person(row["name"], RANK_TABLE + y / 10000)
            table[pk] = {"pos": row.get("position") or 0, "points": row.get("points") or 0,
                         "team": (row.get("team") or "").strip()}
        add_season(y, counts, teams, cars, table, "archive", True)
        season_counts[y] = counts
        timelines.append((y, timeline))
        through = {"year": y, "round": max((t["round"] for t in timeline), default=0)}

    st = inputs["standings"]
    for y in sorted(inputs["live"]):
        res = inputs["live"][y]
        rounds = res.get("rounds") or []
        live_person = lambda n: names.person(n, tsl=True)  # noqa: E731
        counts, teams, cars, timeline = count_rounds(rounds, live_person)
        if not timeline:
            continue
        if to_int(st.get("season")) == y:
            table = {}
            for d in st.get("standings", []):
                table[names.person(d["driver"], RANK_LIVE, tsl=True)] = {
                    "pos": d.get("pos") or 0, "points": d.get("points") or 0, "team": (d.get("team") or "").strip()}
        else:
            table = live_table(rounds, res.get("pointsAdjustments"), live_person)
        done = sum(1 for t in timeline if any(r["label"] == "Race 3" for r in t["races"]))
        add_season(y, counts, teams, cars, table, "live", season_complete(y, done, inputs["calendars"]))
        timelines.append((y, timeline))
        through = {"year": y, "round": max(t["round"] for t in timeline)}

    first_archive = min(inputs["archive"]) if inputs["archive"] else RATES_FROM
    for name, rows in inputs["preArchive"].items():
        pk = names.person(name, RANK_PRE)
        if not any(y >= first_archive for y in seasons.get(pk, {})):
            raise ValueError(f"pre_archive_seasons.json: {name!r} has no archive career")
        for r in rows:
            unknown = set(r) - set(PRE_ARCHIVE_KEYS)
            if unknown:
                raise ValueError(f"pre_archive_seasons.json: unknown keys {sorted(unknown)} in {r}")
            if r["year"] >= first_archive:
                raise ValueError(f"pre_archive_seasons.json: {name} {r['year']} is inside the archive")
            # "is" checks because 0 == False: a 0 must stay (0 wins).
            row = {k: r[k] for k in PRE_ARCHIVE_KEYS if k in r and r[k] is not None and r[k] is not False}
            row["source"] = "pre-archive"
            seasons[pk][r["year"]] = row

    for e in ov.get("extraSeasons", []):
        pk = names.person(e["driver"], RANK_PRE)
        if e["year"] in seasons[pk]:
            raise ValueError(f"stats_overrides.json extraSeasons: {e['driver']} {e['year']} already has a season")
        seasons[pk][e["year"]] = {"year": e["year"], "team": e.get("team", ""), "pos": e.get("pos") or 0,
                                  "points": e.get("points") or 0, "source": "standings"}

    guests = set()
    for e in ov.get("guestEntries", []):
        pk = names.person(e["driver"])
        row = seasons.get(pk, {}).get(e["year"])
        if not row or not row.get("starts"):
            raise ValueError(f"stats_overrides.json guestEntries: {e['driver']} {e['year']} has no starts")
        row["guest"] = True
        guests.add((pk, e["year"]))

    details = ov.get("seasonDetails", {}).get("drivers", {})
    for name, years in details.items():
        pk = names.person(name)
        for y, extra in years.items():
            row = seasons.get(pk, {}).get(int(y))
            if row is None:
                raise ValueError(f"stats_overrides.json seasonDetails: {name} {y} has no season")
            for k in ("car", "team", "teams"):
                if k in extra:
                    row[k] = extra[k]

    records = window_records(timelines, seasons)

    current = {names.person(d["name"], RANK_GRID) for d in grid}
    people = {}
    for pk in sorted(set(seasons) | set(official), key=lambda k: (k, names.name(k))):
        rows = [ordered(seasons[pk][y], SEASON_KEYS) for y in sorted(seasons.get(pk, {}))]
        if not rows and not (official.get(pk) and (official[pk]["wins"] or official[pk]["titles"])):
            continue
        p = {"name": names.name(pk), "slug": slugify(names.name(pk))}
        aliases = names.aliases(pk)
        if aliases:
            p["aliases"] = aliases
        p["current"] = pk in current
        if pk in official:
            p["official"] = dict(official[pk])
        p["career"] = career_totals(rows)
        if pk in records:
            p["records"] = records[pk]
        p["seasons"] = rows
        people[pk] = p

    return {
        "through": through,
        "people": people,
        "seasonCounts": season_counts,
        "names": names,
        "startersWithoutRow": [(names.name(pk), y) for pk, y in starters_without_row if (pk, y) not in guests],
    }


def ordered(row, keys):
    return {k: row[k] for k in keys if k in row and row[k] is not None}


def career_totals(rows):
    total = {"seasons": len(rows), "titles": sum(1 for r in rows if r.get("champion"))}
    for k in ("wins", "podiums", "poles", "fastestLaps", "dnfs", "points"):
        total[k] = sum(r.get(k) or 0 for r in rows)
    return total


def window_records(timelines, seasons):
    """Records-screen figures over the seasons held race by race: totals,
    best seasons, streaks and rates. Streaks run over a driver's own starts
    in race order (pole streaks over the rounds they started)."""
    st = defaultdict(lambda: Counter())
    for year, timeline in timelines:
        if year < RATES_FROM:
            continue
        for rnd in timeline:
            pole = rnd["pole"]
            started = set()
            for race in rnd["races"]:
                for pk, pos, pts, fl, led in race["entries"]:
                    s = st[pk]
                    started.add(pk)
                    streak(s, "win", pos == 1)
                    streak(s, "pod", 1 <= pos <= 3)
                    streak(s, "fin", pos > 0)
                    streak(s, "pts", pts > 0)
                    s["racesLed"] += led
                    if race["label"] == "Race 1" and pos == 1 and fl and pole == pk:
                        s["hatTricks"] += 1
            for pk in started | ({pole} if pole else set()):
                streak(st[pk], "pole", pk == pole)

    out = {}
    for pk, s in st.items():
        rows = [r for y, r in seasons[pk].items() if y >= RATES_FROM]
        starts = sum(r.get("starts") or 0 for r in rows)
        if not starts:
            continue

        def total(k):
            return sum(r.get(k) or 0 for r in rows)

        def best(k):
            return max(r.get(k) or 0 for r in rows)

        rec = {
            "starts": starts,
            "wins": total("wins"),
            "podiums": total("podiums"),
            "poles": total("poles"),
            "fastestLaps": total("fastestLaps"),
            "dnfs": total("dnfs"),
            "points": total("points"),
            "seasons": sum(1 for r in rows if r.get("starts")),
            "championships": sum(1 for r in rows if r.get("champion")),
            "bestSeasonWins": best("wins"),
            "bestSeasonPodiums": best("podiums"),
            "bestSeasonPoles": best("poles"),
            "winStreak": s["win_max"],
            "podiumStreak": s["pod_max"],
            "poleStreak": s["pole_max"],
            "consecutive": s["fin_max"],
            "consecutivePoints": s["pts_max"],
            "racesLed": s["racesLed"],
            "hatTricks": s["hatTricks"],
        }
        rec["winPct"] = rate(rec["wins"], starts)
        rec["podiumPct"] = rate(rec["podiums"], starts)
        rec["pointsPerStart"] = rate(rec["points"], starts)
        rec["dnfPct"] = rate(rec["dnfs"], starts)
        out[pk] = rec
    return out


def streak(s, name, hit):
    if hit:
        s[name + "_cur"] += 1
        s[name + "_max"] = max(s[name + "_max"], s[name + "_cur"])
    else:
        s[name + "_cur"] = 0


def rate(n, d):
    return round(n / d, 6) if d else 0


# ------------------------------------------------------------------ outputs

def render_stats(result):
    people = list(result["people"].values())
    head = json.dumps({"through": result["through"], "ratesFrom": RATES_FROM, "sources": SOURCES},
                      ensure_ascii=False)[:-1]
    lines = [json.dumps(p, ensure_ascii=False, separators=(",", ":")) for p in people]
    return head + ',"drivers":[\n' + ",\n".join(lines) + "\n]}\n"


def records_rows(result):
    """records.json in its legacy shape, one row a person. wins and
    championships are btcc.net's all-time figures (a live win counts at
    once, before btcc.net's weekly refresh); everything else counts the
    seasons from RATES_FROM. A person with official figures and no starts
    since then gets a historical row holding only those figures."""
    modern, historical = [], []
    for p in result["people"].values():
        off = p.get("official") or {"wins": 0, "titles": 0}
        rec = p.get("records")
        if rec:
            row = {"driver": p["name"], **{k: rec[k] for k in RECORD_KEYS}}
            row["wins"] = max(off["wins"], rec["wins"])
            row["championships"] = max(off["titles"], rec["championships"])
            modern.append(row)
        elif off["wins"] or off["titles"]:
            row = {"driver": p["name"], **{k: 0 for k in RECORD_KEYS}}
            row["wins"] = off["wins"]
            row["championships"] = off["titles"]
            row["historical"] = True
            historical.append(row)
    modern.sort(key=lambda r: (-r["starts"], name_key(r["driver"])))
    historical.sort(key=lambda r: (-r["wins"], -r["championships"], name_key(r["driver"])))
    return modern + historical


def render_records(result):
    return json.dumps({"drivers": records_rows(result)}, indent=2, ensure_ascii=False)


def careers_data(result):
    """driver_careers.json in its legacy shape: everyone with a season,
    oldest season first. allTime carries btcc.net's figures for a career
    that starts at the archive's first season (or before it) when they run
    higher than the seasons held."""
    drivers = []
    years = []
    for p in result["people"].values():
        if not p["seasons"]:
            continue
        history = [ordered(r, CAREER_KEYS) for r in p["seasons"]]
        years += [r["year"] for r in p["seasons"] if r.get("source") in ("archive", "live")]
        d = {"name": p["name"], "slug": p["slug"]}
        if p.get("aliases"):
            d["aliases"] = p["aliases"]
        d["history"] = history
        off = p.get("official")
        if off and history[0]["year"] <= RATES_FROM:
            wins = sum(h.get("wins") or 0 for h in history)
            titles = sum(1 for h in history if h.get("champion"))
            if off["wins"] > wins or off["titles"] > titles:
                d["allTime"] = {"wins": max(off["wins"], wins), "championships": max(off["titles"], titles)}
        drivers.append(d)
    return {"years": [min(years), max(years)] if years else [], "drivers": drivers}


def render_careers(result):
    data = careers_data(result)
    head = json.dumps({"years": data["years"]}, ensure_ascii=False)[:-1]
    lines = [json.dumps(d, ensure_ascii=False, separators=(",", ":")) for d in data["drivers"]]
    return head + ',"drivers":[\n' + ",\n".join(lines) + "\n]}\n"


def grid_history(result, name):
    p = result["people"].get(result["names"].person(name))
    if not p:
        return []
    return [ordered(r, HISTORY_KEYS) for r in reversed(p["seasons"])]


def render_drivers(result, drivers_text):
    """drivers.json with every current driver's history rebuilt, newest
    season first. Only the history keys change."""
    data = json.loads(drivers_text)
    for d in data["drivers"]:
        d["history"] = grid_history(result, d["name"])
    return json.dumps(data, indent=2, ensure_ascii=False)


def ascii_mode(text):
    """True when a file escapes its non-ASCII characters (\\u00e9)."""
    return bool(re.search(r"\\u[0-9a-fA-F]{4}", text)) and not any(ord(c) > 127 for c in text)


def render_season(result, year, text):
    """A season file with its driverStats (the Stats tab) counted again.
    Each entry keeps its spelling, team and place in the list; only the
    figures change, in place."""
    data = json.loads(text)
    counts = result["seasonCounts"].get(year, {})
    edits = []
    for i, e in enumerate(data.get("driverStats", [])):
        c = counts.get(result["names"].person(e["driver"]), Counter())
        want = {"races": c["starts"], **{k: c[k] for k in COUNT_KEYS}}
        for k, v in want.items():
            if k in e and e[k] != v:
                edits.append(("set", ("driverStats", i, k), v))
    return json_splice.apply(text, edits, ensure_ascii=ascii_mode(text)) if edits else text


def outputs(result, root=REPO_ROOT):
    """{path: new text} for every file this script owns."""
    data_dir = root / "data"
    season_dir = root / "src" / "assets" / "data"
    out = {
        data_dir / "driver_stats.json": render_stats(result),
        data_dir / "records.json": render_records(result),
        data_dir / "driver_careers.json": render_careers(result),
        data_dir / "drivers.json": render_drivers(result, (data_dir / "drivers.json").read_text(encoding="utf-8")),
    }
    for y in sorted(result["seasonCounts"]):
        path = season_dir / f"season_{y}.json"
        out[path] = render_season(result, y, path.read_text(encoding="utf-8"))
    return out


def main(argv=None):
    argv = sys.argv[1:] if argv is None else argv
    result = build(load_inputs())
    files = outputs(result)
    stale = []
    for path, text in files.items():
        current = path.read_text(encoding="utf-8") if path.exists() else ""
        if current != text:
            stale.append(path)
            if "--check" not in argv:
                path.write_text(text, encoding="utf-8")
    for n, y in result["startersWithoutRow"]:
        print(f"  note: {n} started in {y} but has no official table row (place 0)")
    rel = [str(p.relative_to(REPO_ROOT)) for p in stale]
    if "--check" in argv:
        if stale:
            print("Out of date: " + ", ".join(rel) + "\nRun python tools/scraper/build_driver_stats.py")
            return 1
        print("Driver stats files are up to date")
        return 0
    t = result["through"] or {}
    print(f"{len(result['people'])} people through {t.get('year')} round {t.get('round')}; "
          f"{'wrote ' + ', '.join(rel) if rel else 'nothing changed'}")
    return 0


if __name__ == "__main__":
    sys.exit(main())
