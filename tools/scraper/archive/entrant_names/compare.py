"""Step 2 of 3 (imported by apply.py). Build archive-driver -> official TSL entrant
per (round, race) for a season.

Writes entrants/map_YEAR.json:
  {"races": {"R-i": {driver: team}}, "season": {driver: team}, "source": {...}}
and prints a report of how each archive row was resolved.
"""
import json, re, sys, collections, unicodedata, tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
WORK = Path(tempfile.gettempdir()) / 'btcc-entrant-names'  # pdftotext output + per-season maps
SEASONS = REPO / 'src' / 'assets' / 'data'
ENT = WORK / 'entrants'

# Same person, different printed name (TSL book vs archive), normalised keys.
ALIASES = {
    'arontaylorsmith': ['aronsmith'],  # raced as "Aron SMITH" before 2014
    'olliejackson': ['oliverjackson'],  # printed "Oliver JACKSON" in 2011
}


def norm(s):
    s = unicodedata.normalize('NFKD', s or '')
    s = ''.join(c for c in s if not unicodedata.combining(c))
    return re.sub(r"[^a-z]", '', s.lower())


def split(s):
    s = re.sub(r"\s+Jr\.?$", '', (s or '').strip(), flags=re.I)
    parts = s.split()
    return (norm(parts[0]) if parts else '', norm(' '.join(parts[1:])))


def same_person(a, b):
    """'Rob Collard' ~ 'Robert COLLARD', 'Ash SUTTON' ~ 'Ashley Sutton'."""
    fa, sa = split(a)
    fb, sb = split(b)
    if not sa or sa != sb:
        return False
    return fa.startswith(fb) or fb.startswith(fa)


def find(driver, rows_by_key, no=None, pos=None):
    k = norm(driver)
    if k in rows_by_key:
        return k, 'name'
    for alias in ALIASES.get(k, []):
        if alias in rows_by_key:
            return alias, 'alias'
    cands = [kk for kk, v in rows_by_key.items() if same_person(driver, v['name'])]
    if len(cands) == 1:
        return cands[0], 'first-name variant'
    # car number only for rows that really ran (padding rows carry index numbers)
    if pos and no is not None:
        cands = [kk for kk, v in rows_by_key.items() if no in v['nos']]
        if len(cands) == 1:
            return cands[0], 'car number'
    return None, None


def book_rows(rnd_entry, race_n=None):
    out = {}
    for n, rows in rnd_entry['races'].items():
        if race_n is not None and int(n) != race_n:
            continue
        for name, no, team in rows:
            k = norm(name)
            e = out.setdefault(k, {'name': name, 'nos': set(), 'teams': collections.Counter()})
            if no is not None:
                e['nos'].add(no)
            if team:
                e['teams'][team] += 1
    return out


def build(y):
    season = json.load(open(SEASONS / f'season_{y}.json'))
    ent = json.load(open(ENT / f'entrants_{y}.json'))
    races_map, how, unresolved, multi = {}, collections.Counter(), [], []
    byno = {}  # "R-i" -> {carNo: team}, from the book (that race, else that weekend)
    present = collections.defaultdict(dict)  # driver -> {roundNo: team}
    pending = []
    for r in season['rounds']:
        rn = r['round']
        e = ent.get(str(rn))
        ns = sorted(int(n) for n in e['races']) if e else []
        whole = book_rows(e) if e else {}
        for i, race in enumerate(r['races']):
            key = f'{rn}-{i}'
            m = races_map.setdefault(key, {})
            this = book_rows(e, ns[i]) if e and i < len(ns) else {}
            cars = collections.defaultdict(collections.Counter)
            for src_rows in (whole, this):  # race-specific rows win (applied last)
                for v in src_rows.values():
                    if len(v['nos']) == 1 and v['teams']:
                        cars[next(iter(v['nos']))] = v['teams']
            byno[key] = {str(n): c.most_common(1)[0][0] for n, c in cars.items()}
            for x in race.get('results', []) + race.get('grid', []):
                d = x.get('driver', '')
                if d in m:
                    continue
                k, via = find(d, this, x.get('no'), x.get('pos'))
                src = this
                if k is None or not this[k]['teams']:
                    k, via = find(d, whole, x.get('no'), x.get('pos'))
                    src = whole
                    via = via and via + ' (same weekend)'
                if k is None or not src[k]['teams']:
                    pending.append((key, rn, d))
                    m[d] = None
                    continue
                c = src[k]['teams']
                if len(c) > 1:
                    multi.append((key, d, dict(c)))
                m[d] = c.most_common(1)[0][0]
                present[d][rn] = m[d]
                how[via] += 1
    # rows for drivers not in that weekend's book (archive padding / DNS):
    # use the driver's entrant from the nearest round they did run.
    # drivers the archive places only in rounds whose book lacks them: look
    # them up across every round's book for the season instead.
    for key, rn, d in pending:
        if present.get(d):
            continue
        for brn, b in ent.items():
            rows = book_rows(b)
            k, _ = find(d, rows)
            if k and rows[k]['teams']:
                present[d][int(brn)] = rows[k]['teams'].most_common(1)[0][0]
    for key, rn, d in pending:
        rounds = present.get(d)
        if not rounds:
            unresolved.append((key, d))
            continue
        nearest = min(rounds, key=lambda q: (abs(q - rn), q > rn))
        races_map[key][d] = rounds[nearest]
        how['nearest round'] += 1
    season_team = {d: v[max(v)] for d, v in present.items()}
    out = {'races': races_map, 'season': season_team, 'rounds': {d: v for d, v in present.items()}, 'byno': byno}
    (ENT / f'map_{y}.json').write_text(json.dumps(out, indent=1, ensure_ascii=False))
    return out, how, unresolved, multi


def main(years):
    for y in years:
        out, how, unresolved, multi = build(y)
        print(f'== {y}: {dict(how)}')
        for u in sorted(set(d for _, d in unresolved)):
            print('   UNRESOLVED driver (never found in any book race):', u)
        for row in multi:
            print('   MULTI', row)
        movers = {d: v for d, v in out['rounds'].items() if len(set(v.values())) > 1}
        for d, v in movers.items():
            print('   CHANGED ENTRANT MID-SEASON:', d, v)


if __name__ == '__main__':
    main([int(a) for a in sys.argv[1:]])
