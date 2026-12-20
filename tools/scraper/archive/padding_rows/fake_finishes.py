"""Align past-season race places with the TSL book where the archive is wrong
outside the points (fake finishes and shifted places).

Some archive rows give a place to a driver the book has as not classified
(e.g. 2018 R9 Race 3: Ollie Jackson at P23 next to Sam Smelt's real P23). In
such a race the cars behind sit one place too low. This sets every row of an
affected race to its book status: the book's place (or `pos: 0` when the book
has the driver as not classified).

A race is only changed when every archive row matches a book row whose status
parsed. Every changed row must also stay outside the points before and after
(below 15th or not classified) with 0 points so standings stay as they are.
The new places must be unique too. Anything else (e.g. 2020 Croft Race 2 or
2024 R1 Race 1, where points move) is reported and left alone.

Usage: BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I fake_finishes.py YEAR... [--write]
Run after padding_rows.py (it reuses that script's book reader and checks).
driverStats races/dnfs take the book's own count, as in padding_rows.py.
"""
import collections, importlib.util, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('padding_rows', HERE / 'padding_rows.py')
pr = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(pr)


def race_plan(results, rows):
    """({index: new pos}, reason it was refused or None) for one race. The
    reason is only set when the race differs from the book at all."""
    wants = []
    for x in results:
        k = pr.match(x.get('driver', ''), rows)
        st = rows[k]['status'] if k else None
        wants.append(None if st in (None, '?') else (st if isinstance(st, int) else 0))
    new = {i: w for i, (x, w) in enumerate(zip(results, wants)) if w is not None and w != (x.get('pos') or 0)}
    if not new:
        return {}, None
    if None in wants:
        return {}, 'a row has no parsed book status'
    for i, w in new.items():
        x = results[i]
        old = x.get('pos') or 0
        if 0 < old <= pr.MAX_POINTS_POS or 0 < w <= pr.MAX_POINTS_POS or x.get('points'):
            return {}, f"{x['driver']}: P{old} -> P{w} touches points"
    placed = [w for w in wants if w]
    if len(placed) != len(set(placed)):
        return {}, 'places would not be unique'
    return new, None


def rewrite(text, aligned):
    data = json.loads(text)
    setpos, reorder, refused = {}, [], []
    for ri, r in enumerate(data['rounds']):
        for ji, race in enumerate(r.get('races', [])):
            rows = aligned.get((r['round'], race.get('label')))
            if rows is None:
                continue
            new, why = race_plan(race.get('results', []), rows)
            if why:
                refused.append((r['round'], race['label'], why))
            if not new:
                continue
            for ki, v in new.items():
                setpos[('rounds', ri, 'races', ji, 'results', ki, 'pos')] = v
            reorder.append(('rounds', ri, 'races', ji, 'results'))
    if not setpos:
        return None, {}, [], refused

    expected = json.loads(text)
    for p, v in setpos.items():
        expected['rounds'][p[1]]['races'][p[3]]['results'][p[5]]['pos'] = v
    for p in reorder:
        arr = expected['rounds'][p[1]]['races'][p[3]]['results']
        arr[:] = pr.result_order(arr)

    spans = pr.element_spans(text)
    new_text = text
    for p, v in sorted(setpos.items(), key=lambda kv: spans[kv[0]][0], reverse=True):
        s, e = spans[p]
        new_text = new_text[:s] + str(v) + new_text[e:]
    spans = pr.element_spans(new_text)
    for p in sorted(reorder, key=lambda q: spans[q][0], reverse=True):
        els = []
        while p + (len(els),) in spans:
            els.append(spans[p + (len(els),)])
        sep = new_text[els[0][1]:els[1][0]]
        parts = [new_text[a:b] for a, b in els]
        order = pr.result_order([dict(json.loads(t), _i=i) for i, t in enumerate(parts)])
        new_text = new_text[:els[0][0]] + sep.join(parts[x['_i']] for x in order) + new_text[els[-1][1]:]

    odd = []
    counts = {'places changed': len(setpos), 'races': len(reorder)}
    if 'driverStats' in data:
        touched = {data['rounds'][p[1]]['races'][p[3]]['results'][p[5]]['driver'] for p in setpos}
        vals, odd = pr.stats_changes(data, expected, touched, aligned)
        spans = pr.element_spans(new_text)
        for p, v in sorted(vals.items(), key=lambda kv: spans[kv[0]][0], reverse=True):
            s, e = spans[p]
            new_text = new_text[:s] + str(v) + new_text[e:]
            expected['driverStats'][p[1]][p[2]] = v
        counts['driverStats values'] = len(vals)

    assert json.loads(new_text) == expected, 'rewritten text does not parse to the expected data'
    return new_text, counts, odd, refused


def main(argv):
    write = '--write' in argv
    for y in [int(a) for a in argv if a.isdigit()]:
        _, pad, _, report = pr.audit(y)
        if pad:
            print(f'== {y}: padding rows still present, run padding_rows.py first')
            continue
        aligned = report['_aligned']
        for path in (pr.SEASONS / f'season_{y}.json', pr.RESULTS / f'results{y}.json'):
            if not path.exists():
                continue
            new, counts, odd, refused = rewrite(path.read_text(), aligned)
            print(f'== {y} {path.name}: {counts}')
            for row in refused:
                print('   left alone:', row)
            for row in odd:
                print('   driverStats left alone:', row)
            if write and new is not None:
                path.write_text(new)


if __name__ == '__main__':
    main(sys.argv[1:])
