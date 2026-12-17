"""Rewrite team names in season_YEAR.json + results YEAR.json from TSL entrant maps.

Step 3 of 3. python3 -I apply.py REPO [--write] YEAR...   (dry run without --write)
Used 2026-12-17 for 2010-2025; see README "Historical team names".
Text-surgical: only the string value after each "team": key changes; every
other byte of the file is untouched. Verified by re-parsing.
"""
import json, re, sys, collections
from pathlib import Path
import importlib.util

HERE = Path(__file__).parent
spec = importlib.util.spec_from_file_location('compare', HERE / 'compare.py')
cmp = importlib.util.module_from_spec(spec)
spec.loader.exec_module(cmp)

TEAM_RE = re.compile(r'"team"(\s*:\s*)("(?:[^"\\]|\\.)*"|null)')


# Entrant strings the book prints that are clearly a misprint of a standings name.
# 2010: Sam Tordoff's one-off Triple Eight Vectra is printed "Unique".
TSL_MISPRINTS = {'Unique': 'Uniq Racing with Triple Eight'}


def key(t):
    return re.sub(r'[^a-z0-9]', '', (t or '').lower())


def canonicaliser(season, maps):
    """One spelling per team per season: the team-standings spelling when it is
    the same name ignoring case/punctuation, else the most-used book spelling."""
    table = {}
    for t in season.get('teams', []):
        n = re.sub(r'\s+', ' ', (t.get('name') or t.get('team') or '')).strip()
        table[key(n)] = n
    counts = collections.Counter(v for race in maps['races'].values() for v in race.values() if v)
    best = {}
    for t, n in counts.most_common():
        best.setdefault(key(t), t)

    def canon(t):
        t = TSL_MISPRINTS.get(t, t)
        # TSL's column-width abbreviation; the standings print it in full
        full = re.sub(r'\bMsport\b', 'Motorsport', t)
        for cand in (full, 'Team ' + full, re.sub(r'^Team ', '', full)):
            if key(cand) in table:
                return table[key(cand)]
        if full != t:
            return full
        return best.get(key(t)) or t
    return canon


def lookup(d, table):
    """table: {archiveDriverName: team}; match by exact, normalised, then same person."""
    if d in table:
        return table[d]
    nd = cmp.norm(d)
    for k, v in table.items():
        if cmp.norm(k) == nd:
            return v
    al = cmp.ALIASES.get(nd, [])
    hits = [v for k, v in table.items() if cmp.same_person(d, k) or cmp.norm(k) in al
            or nd in cmp.ALIASES.get(cmp.norm(k), [])]
    return hits[0] if len(set(hits)) == 1 else None


def desired(doc, maps, canon, is_season):
    """Walk doc in key order; return [(oldValue, newValue, where)] per "team" key."""
    out = []
    season_tab = {d: canon(t) for d, t in maps['season'].items()}
    race_tabs = {k: {d: canon(t) for d, t in v.items() if t} for k, v in maps['races'].items()}

    def visit(o, ctx):
        if isinstance(o, dict):
            for k, v in o.items():
                if k == 'team':
                    new = v
                    d = o.get('driver') or o.get('name')
                    tab = race_tabs.get(ctx) if ctx else season_tab
                    hit = lookup(d, tab) if (d and tab) else None
                    if hit is None and ctx and ctx in maps['byno'] and o.get('no') is not None:
                        t = maps['byno'][ctx].get(str(o['no']))
                        hit = canon(t) if t else None  # "Car 99" placeholders etc.
                    if hit is None and ctx and d:
                        hit = lookup(d, season_tab)  # driver only elsewhere in the season
                    if hit is not None:
                        new = hit
                    out.append((v, new, ctx or 'season', d, hit is not None))
                else:
                    visit(v, ctx)
        elif isinstance(o, list):
            for v in o:
                visit(v, ctx)

    top_level_season_lists = ('drivers', 'driverStats', 'progression')
    for k, v in doc.items():
        if k == 'rounds':
            for r in v:
                for rk, rv in r.items():
                    if rk == 'races':
                        for i, race in enumerate(rv):
                            visit(race, f"{r['round']}-{i}")
                    else:
                        visit(rv, None)
        elif k in top_level_season_lists:
            visit(v, None)
        else:
            # e.g. teams[] uses "name", no "team" keys expected; still walk to keep order
            visit(v, '__untouched__')
    return out


def rewrite(path, maps, canon, write):
    text = path.read_text()
    doc = json.loads(text)
    plan = desired(doc, maps, canon, path.name.startswith('season_'))
    matches = list(TEAM_RE.finditer(text))
    assert len(matches) == len(plan), (path, len(matches), len(plan))
    pieces, last, changes, unmapped = [], 0, collections.Counter(), collections.Counter()
    for m, (old, new, where, d, found) in zip(matches, plan):
        assert json.loads(m.group(2)) == old, (path, m.group(0), old)
        if where == '__untouched__':
            new = old
        if new != old:
            changes[(old, new)] += 1
            pieces.append(text[last:m.start(2)])
            pieces.append(json.dumps(new, ensure_ascii=False))
            last = m.end(2)
        if where != '__untouched__' and not found:
            unmapped[(d, where.split('-')[0])] += 1
    pieces.append(text[last:])
    new_text = ''.join(pieces)
    # verify: it parses and only team values differ from the original
    new_doc = json.loads(new_text)
    replan = desired(new_doc, maps, canon, False)
    assert [p[0] for p in replan] == [p[1] if p[2] != '__untouched__' else p[0] for p in plan]
    if write and new_text != text:
        path.write_text(new_text)
    return changes, unmapped


def main(repo, years, write):
    repo = Path(repo)
    for y in years:
        out, how, unresolved, multi = cmp.build(y)
        season = json.loads((repo / f'src/assets/data/season_{y}.json').read_text())
        canon = canonicaliser(season, out)
        print(f'===== {y}')
        for rel in (f'src/assets/data/season_{y}.json', f'data/results{y}.json'):
            changes, unmapped = rewrite(repo / rel, out, canon, write)
            print(f'  {rel}: {sum(changes.values())} values changed')
            agg = collections.Counter()
            for (o, n), c in changes.items():
                agg[(o, n)] += c
            for (o, n), c in sorted(agg.items(), key=lambda x: -x[1]):
                print(f'     {c:5d}  {o!r:45} -> {n!r}')
            if unmapped:
                print('     left unchanged (no TSL match):', sum(unmapped.values()), dict(list(unmapped.items())[:8]))


if __name__ == '__main__':
    a = sys.argv[1:]
    main(a[0], [int(x) for x in a[1:] if x.isdigit()], '--write' in a)
