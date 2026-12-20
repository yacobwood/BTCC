"""Give the bundled 2009 season's race rows the book-checked website copy's.

The bundled src/assets/data/season_2009.json mixed another classification
into its races. Rows placed 11th-15th carried 5-4-3-2-1 points (the 2010+
scale; 2009 scored only the top ten). Some drivers had another race's result
(Anthony Reid P7 with 9 points at Rockingham Race 3, where the book has him
not classified after 16 laps) or rows at a round the book doesn't show them
at (James Nash at Donington and Knockhill, Johnny Herbert and Anthony Reid at
Knockhill). Many rows had no timings.

The website copy data/results2009.json was rebuilt from the TSL books by
website_copies_fill.py (place or status, car number, laps, time, gap, best
lap) and its points equal the official championship PDF's cell for every
driver in every race. So each bundled race takes the website race: its rows,
its order and these fields of each row. The bundled row keeps its other
fields (avgLapSpeed, which the book check never read). A bundled row whose
driver the website race lacks goes.

Matt Hamilton's team is "TH Motorsport with Inten" in the book because its
entrant column stops at 24 characters. Both copies get "TH Motorsport", as the
standings table has. Nick Leason's table team follows his rows' book entrant
("Team AFM", not Wikipedia's "Team AFM Racing").

driverStats is left alone: in 2009 it follows neither copy's rows (split
entries, hand-set poles), as non_starters.py found.

Edits are made in the text so every other byte stays as it was. The result is
re-parsed and checked before anything is written. Re-running changes nothing.

Usage: python3 -I season_2009_rows.py [--write]
"""
import collections, copy, importlib.util, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('padding_rows', HERE / 'padding_rows.py')
pr = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(pr)

YEAR = 2009
FIELDS = ('pos', 'no', 'team', 'laps', 'time', 'gap', 'bestLap', 'points', 'fl', 'p')
ROW_TEAM = {('Matt Hamilton', 'TH Motorsport with Inten'): 'TH Motorsport'}
TABLE_TEAM = {'Nick Leason': 'Team AFM'}


def races(doc):
    for i, r in enumerate(doc['rounds']):
        for j, x in enumerate(r['races']):
            if x['label'] in pr.RACE_LABELS:
                yield i, j, r['round'], x['label'], x['results']


def render(rows, text, start):
    """The results array as the file writes it: two-space steps from the
    indent of the line the array opens on."""
    line = text.rfind('\n', 0, start) + 1
    indent = len(text[line:start]) - len(text[line:start].lstrip(' '))
    return json.dumps(rows, indent=2, ensure_ascii=False).replace('\n', '\n' + ' ' * indent)


def plan(bundled, web, btext, report, notes):
    """(edits for the bundled text as (path, new value text), set ops for the
    website team fixes, the expected bundled doc)."""
    spans = pr.element_spans(btext)
    edits, web_ops, want = [], [], copy.deepcopy(bundled)
    for i, j, rn, label, wrows in races(web):
        for k, w in enumerate(wrows):
            new = ROW_TEAM.get((w['driver'], w['team']))
            if new:
                web_ops.append(('set', ('rounds', i, 'races', j, 'results', k, 'team'), new))
                w['team'] = new
        brows = bundled['rounds'][i]['races'][j]['results']
        assert bundled['rounds'][i]['round'] == rn and bundled['rounds'][i]['races'][j]['label'] == label
        bmap = {b['driver']: b for b in brows}
        wnames = {w['driver'] for w in wrows}
        assert len(bmap) == len(brows) and len(wnames) == len(wrows), f'R{rn} {label}: repeated driver'
        out = []
        for w in wrows:
            b = bmap.get(w['driver'])
            if b is None:
                raise SystemExit(f'R{rn} {label} {w["driver"]}: no bundled row to take the book values')
            row = dict(b)
            for f in FIELDS:
                if row.get(f) != w.get(f):
                    report[f] += 1
                row[f] = w.get(f)
            out.append(row)
        for b in brows:
            if b['driver'] not in wnames:
                report['rows dropped'] += 1
                notes.append(f'R{rn} {label}: dropped {b["driver"]} (P{b["pos"]}, {b.get("points")} pts, not in the book)')
        if out != brows:
            report['races rewritten'] += 1
            path = ('rounds', i, 'races', j, 'results')
            edits.append((spans[path], render(out, btext, spans[path][0])))
            want['rounds'][i]['races'][j]['results'] = out
    for k, d in enumerate(bundled['drivers']):
        new = TABLE_TEAM.get(d['name'])
        if new and d['team'] != new:
            report['table teams'] += 1
            edits.append((spans[('drivers', k, 'team')], json.dumps(new, ensure_ascii=False)))
            want['drivers'][k]['team'] = new
    return edits, web_ops, want


def splice(text, edits):
    for (a, b), new in sorted(edits, reverse=True):
        text = text[:a] + new + text[b:]
    return text


def check(doc, web):
    """Every driver's race points equal their official total, places run 1 to N
    then the non-finishers, no race repeats a driver, place or car number, and
    the bundled races equal the website races on FIELDS."""
    totals = collections.Counter()
    wraces = {(rn, label): rows for _, _, rn, label, rows in races(web)}
    for _, _, rn, label, rows in races(doc):
        pos = [x['pos'] or 0 for x in rows]
        first_out = pos.index(0) if 0 in pos else len(pos)
        assert pos[:first_out] == list(range(1, first_out + 1)) and not any(pos[first_out:]), f'R{rn} {label}: places'
        assert len({x['driver'] for x in rows}) == len(rows), f'R{rn} {label}: driver'
        assert len({x['no'] for x in rows}) == len(rows) and all(x['no'] for x in rows), f'R{rn} {label}: car number'
        assert [[x['driver']] + [x.get(f) for f in FIELDS] for x in rows] == \
               [[x['driver']] + [x.get(f) for f in FIELDS] for x in wraces[(rn, label)]], f'R{rn} {label}: copies differ'
        for x in rows:
            totals[x['driver']] += x['points'] or 0
    bad = [(d['name'], d['points'], totals[d['name']]) for d in doc['drivers'] if totals[d['name']] != d['points']]
    assert not bad, f'race points vs official totals: {bad}'


def run(write):
    bpath, wpath = pr.SEASONS / f'season_{YEAR}.json', pr.RESULTS / f'results{YEAR}.json'
    btext, wtext = bpath.read_text(), wpath.read_text()
    bundled, web = json.loads(btext), json.loads(wtext)
    # the renderer must reproduce every race as the file has it now
    spans = pr.element_spans(btext)
    for i, j, rn, label, rows in races(bundled):
        a, b = spans[('rounds', i, 'races', j, 'results')]
        assert render(rows, btext, a) == btext[a:b], f'R{rn} {label}: renderer does not match the file layout'
    report, notes = collections.Counter(), []
    edits, web_ops, want = plan(bundled, web, btext, report, notes)
    new_b = splice(btext, edits)
    new_w = wtext
    if web_ops:
        wspans = pr.element_spans(wtext)
        new_w = splice(wtext, [(wspans[p], json.dumps(v, ensure_ascii=False)) for _, p, v in web_ops])
    assert json.loads(new_b) == want, 'bundled text does not parse to the expected data'
    check(json.loads(new_b), json.loads(new_w))
    report['website teams'] = len(web_ops)
    if write:
        bpath.write_text(new_b)
        wpath.write_text(new_w)
    return report, notes


def main(argv):
    report, notes = run('--write' in argv)
    print(f'== {YEAR}: {dict(sorted(report.items()))}')
    for n in notes:
        print('  ', n)


if __name__ == '__main__':
    main(sys.argv[1:])
