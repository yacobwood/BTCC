"""Rebuild every bundled season's driverStats (the Results screen's Stats tab).

The Stats tab draws each past season's figures from its driverStats list.
These faults ran through 2004-2025:
- No entry carried fastestLaps, so the column read 0 for every past season.
- Poles followed no rule: season totals ran from 6 to 26 for 10 rounds. The
  profiles (career_stats.compute_year_standings) count one pole per round, the
  driver flagged in that round's races. insidebtcc's season tables count poles
  the same way (checked 2026-09-15).
- Some drivers had two or three entries (Jason Plato 2009 under "RML" and
  "Racing Silverline") or none (John George in 2009-2011).
- In 2009-2012 races and DNFs followed neither copy's rows (Aron
  Taylor-Smith 2011 had 888 races).

Each season now gets one entry per driver who has a race row. Order and team
follow the standings table, as the live season's tab does
(reconcileStatsOrder). Drivers the table lacks (a guest entry and a few who
scored nothing in 2015-2016) come after it with the team of their last row.
- wins and podiums: the race rows (Races 1 to 3).
- fastestLaps: the rows' fl flags.
- poles: one per round, the first flagged row in the round's races.
- races, dnfs: in 2009-2012 the race rows, which now equal the book-checked
  website copies (season_rows_from_web.py). Other seasons keep their stored
  counts, summed over a driver's entries: padding_rows.py and the scripts
  after it set them to the book's own count where the rows agreed with the
  book. A driver with no stored entry takes the rows' count.

The pole flags agree with the books' qualifying classification in 215 of 219
rounds. At 2017 Donington the book's fastest qualifier (Ashley Sutton) had
times disallowed for track limits and the official championship table gives
the bonus point to Rob Austin, who has the flag. POLE_FIXES moves the other
three, each confirmed by the official table: the pole sitter's Race 1 cell
carries the bonus point. At 2014 Knockhill Colin Turkington set the fastest
time (then took an 8-place grid penalty) and scored 1 point retiring, while
the flag sat on Sam Tordoff who started first. At 2016 Silverstone Ashley
Sutton took pole by 0.003s and scored 1 point retiring. The flag and the point
sat on Tom Ingram (22 points where the official cell has 21). Jeff Smith's
2017 Brands Hatch Indy pole had no flag though he scored its point retiring.
Those rows' points follow the official cells in both copies (the website
copies carry no flags).

Edits are made in the text so every other byte stays as it was. The result is
re-parsed and checked before anything is written. Re-running changes nothing.

Usage: python3 -I driver_stats.py [YEAR...] [--write]
"""
import collections, importlib.util, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('padding_rows', HERE / 'padding_rows.py')
pr = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(pr)

YEARS = tuple(range(2004, 2026))
ROW_YEARS = (2009, 2010, 2011, 2012)
RACES = ('Race 1', 'Race 2', 'Race 3')
FIELDS = ('driver', 'team', 'races', 'wins', 'podiums', 'poles', 'fastestLaps', 'dnfs')
# (year, round): (driver who loses the Race 1 pole flag or None, pole sitter,
# {driver: official Race 1 points})
POLE_FIXES = {
    (2014, 7): ('Sam Tordoff', 'Colin Turkington', {'Colin Turkington': 1}),
    (2016, 9): ('Tom Ingram', 'Ashley Sutton', {'Ashley Sutton': 1, 'Tom Ingram': 21}),
    (2017, 1): (None, 'Jeff Smith', {'Jeff Smith': 1}),
}


def render(value, text, start):
    """A value as the file writes it: two-space steps from the indent of the
    line it opens on."""
    line = text.rfind('\n', 0, start) + 1
    indent = len(text[line:start]) - len(text[line:start].lstrip(' '))
    return json.dumps(value, indent=2, ensure_ascii=False).replace('\n', '\n' + ' ' * indent)


def splice(text, edits):
    for (a, b), new in sorted(edits, reverse=True):
        text = text[:a] + new + text[b:]
    return text


def race1(doc, rnd):
    """(round index, race index, results) of a round's Race 1."""
    i = next(i for i, r in enumerate(doc['rounds']) if r['round'] == rnd)
    j = next(j for j, x in enumerate(doc['rounds'][i]['races']) if x['label'] == 'Race 1')
    return i, j, doc['rounds'][i]['races'][j]['results']


def pole_edits(year, doc, text, flags):
    """Value edits for POLE_FIXES, applied to doc as well. flags: whether the
    copy carries pole flags (the website copies don't)."""
    edits = []
    spans = pr.element_spans(text)
    for (y, rnd), (old, new, points) in POLE_FIXES.items():
        if y != year:
            continue
        i, j, rows = race1(doc, rnd)
        for k, x in enumerate(rows):
            path = ('rounds', i, 'races', j, 'results', k)
            want = {}
            if flags and x['driver'] in (old, new):
                want['p'] = x['driver'] == new
            if x['driver'] in points:
                want['points'] = points[x['driver']]
            for key, value in want.items():
                if x.get(key) != value:
                    x[key] = value
                    edits.append((spans[path + (key,)], json.dumps(value)))
        assert sum(bool(x.get('p')) for x in rows) == (1 if flags else 0)
    return edits


def build(year, doc):
    """The season's new driverStats list."""
    rows = collections.defaultdict(collections.Counter)
    last_team, order = {}, []
    for r in doc['rounds']:
        pole = None
        for race in r['races']:
            if race['label'] not in RACES:
                continue
            for x in race['results']:
                d = x['driver']
                if d not in rows:
                    order.append(d)
                c = rows[d]
                c['races'] += 1
                c['wins'] += x['pos'] == 1
                c['podiums'] += 1 <= (x['pos'] or 0) <= 3
                c['fastestLaps'] += bool(x.get('fl'))
                c['dnfs'] += not x['pos']
                last_team[d] = x['team']
                if pole is None and x.get('p'):
                    pole = d
        if pole:
            rows[pole]['poles'] += 1
    stored = collections.defaultdict(collections.Counter)
    for e in doc['driverStats']:
        for k in ('races', 'dnfs', 'wins', 'podiums'):
            stored[e['driver']][k] += e[k]
    table = {d['name']: d['team'] for d in doc['drivers']}
    names = [n for n in table if n in rows] + [n for n in order if n not in table]
    out = []
    for n in names:
        c = rows[n]
        keep = year not in ROW_YEARS and n in stored
        if keep:
            # the wins and podiums every season already had right
            assert (stored[n]['wins'], stored[n]['podiums']) == (c['wins'], c['podiums']), (year, n)
        src = stored[n] if keep else c
        e = {'driver': n, 'team': table.get(n, last_team[n]), 'races': src['races'], 'wins': c['wins'],
             'podiums': c['podiums'], 'poles': c['poles'], 'fastestLaps': c['fastestLaps'], 'dnfs': src['dnfs']}
        assert list(e) == list(FIELDS) and e['dnfs'] <= e['races'], (year, e)
        out.append(e)
    return out


def run(year, write):
    bpath, wpath = pr.SEASONS / f'season_{year}.json', pr.RESULTS / f'results{year}.json'
    btext = bpath.read_text()
    doc = json.loads(btext)
    span = pr.element_spans(btext)[('driverStats',)]
    assert render(doc['driverStats'], btext, span[0]) == btext[span[0]:span[1]], 'renderer does not match the file layout'
    edits = pole_edits(year, doc, btext, True)
    before = doc['driverStats']
    doc['driverStats'] = build(year, doc)
    edits.append((span, render(doc['driverStats'], btext, span[0])))
    new_b = splice(btext, edits)
    assert json.loads(new_b) == doc, 'bundled text does not parse to the expected data'
    new_w = wtext = wpath.read_text() if wpath.exists() else None
    if wtext is not None:
        web = json.loads(wtext)
        w_edits = pole_edits(year, web, wtext, False)
        new_w = splice(wtext, w_edits)
        assert json.loads(new_w) == web, 'website text does not parse to the expected data'
    old = {e['driver']: e for e in before}
    report = collections.Counter(entries_before=len(before), entries=len(doc['driverStats']))
    for e in doc['driverStats']:
        o = old.get(e['driver'])
        if o is None:
            report['new'] += 1
            continue
        for k in ('races', 'poles', 'dnfs'):
            report[k] += o[k] != e[k]
    report['merged'] = len(before) - len(old)
    report['row edits'] = len(edits) - 1 + (len(w_edits) if wtext is not None else 0)
    if write:
        if new_b != btext:
            bpath.write_text(new_b)
        if wtext is not None and new_w != wtext:
            wpath.write_text(new_w)
    return report


def main(argv):
    write = '--write' in argv
    for year in [int(a) for a in argv if a.isdigit()] or YEARS:
        report = run(year, write)
        print(f'== {year}: {dict(sorted((k, v) for k, v in report.items() if v))}')


if __name__ == '__main__':
    main(sys.argv[1:])
