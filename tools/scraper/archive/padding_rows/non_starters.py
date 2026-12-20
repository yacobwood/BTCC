"""Drop the 2009-2012 race rows of drivers who never started, from both
copies: the bundled seasons src/assets/data/season_{YEAR}.json and the
website copies data/results{YEAR}.json.

These rows read as a retirement on 0 laps ("+19 Laps") but the TSL book's
classification of that race doesn't print the driver and the car is on no lap
of the race's lap chart. The book shows why: some were on the grid but never
took the start (2009 Croft Race 2: Tom Chilton row 9, Dan Eaves row 10) or
were withdrawn before it (Croft: "Cars 2 & 17 withdrawn"). Others weren't at
that round at all (2009 Knockhill: James Nash, Anthony Reid). A 0-lap
retirement is printed in these books (2010 Brands Hatch Race 1: "DNF 14 James
NASH ... 0"), so a missing line is not one. padding_rows.py set the rule for
2010-2025: a race a driver didn't start has no row, so it isn't counted as a
DNF. This applies it to 2009 and the rows that slipped through in 2010-2012.

A row goes only when it is a 0-point non-finisher on 0 laps that no entry of
the race classification pairs with (car number, then name, as
website_copies_fill.py pairs them). Its car must also be on no lap of the
copy's lap chart and the race's red-flag sheet must not print the driver.

A driver the red-flag sheet prints as retired in the first part of a race
keeps the row: 2012 Brands Hatch Indy Race 3 Nick Foster, DNF on 0 laps before
the restart. Where a copy gives such a row other laps it takes the sheet's
(the bundled row had 15 laps and a "1:49.081" best lap, which is no lap of the
Indy circuit).

Rows with a place or points the book doesn't print (class results mixed into
2009-2011) are a different fault and stay. driverStats in 2009-2012 doesn't
follow the rows and is left alone.

Usage: BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I non_starters.py [YEAR...] [--write]
"""
import collections, importlib.util, json, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('website_copies_fill', HERE / 'website_copies_fill.py')
fill = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(fill)
pr, tsl = fill.pr, fill.tsl

YEARS = (2009, 2010, 2011, 2012)


def red_flag_races(year):
    """{(round, raceLabel): [entry]} for the races with a red-flag sheet."""
    out = {}
    season = json.load(open(pr.SEASONS / f'season_{year}.json'))
    files = dict(tsl.round_files(year))
    for r in season['rounds']:
        if r['round'] not in files:
            continue
        text = tsl.book_text(year, files[r['round']])
        races = [x for x in r['races'] if x.get('label') in pr.RACE_LABELS]
        nums = sorted(fill.blocks(text))
        if len(nums) != len(races):
            continue
        sheets, cur = collections.defaultdict(list), None
        for line in text.splitlines():
            h = pr.RED_FLAG.match(line)
            if h:
                cur = int(h.group(1))
                sheets[cur].append([])
                continue
            if cur is not None and (tsl.OTHER_HEAD.search(line) or (pr.SUB_HEAD.match(line) and 'FASTEST' in line)):
                cur = None
                continue
            if cur is not None:
                sheets[cur][-1].append(line)
        for race, n in zip(races, nums):
            if n in sheets:
                merged = {}
                for printing in sheets[n]:
                    merged.update(fill.parse_printing(printing))
                out[(r['round'], race['label'])] = list(merged.values())
    return out


def on_lap_chart(race, no):
    return any(o.get('no') == no for lap in race.get('lapChart') or [] for o in lap.get('order', []))


def plan(year, doc, books, flags, copy, report, notes):
    """[('del', path) | ('set', path, value)] for one copy."""
    ops = []
    for ri, r in enumerate(doc['rounds']):
        for ji, race in enumerate(r['races']):
            key = (r['round'], race['label'])
            entries = books.get(key)
            if entries is None or race['label'] not in pr.RACE_LABELS:
                continue
            paired = fill.pair(entries, race['results'])
            red = flags.get(key, [])
            red_paired = fill.pair(red, race['results']) if red else {}
            leader = next((e['laps'] for e in entries if e['status'] == 1), None)
            where = f"{copy} R{r['round']} {race['label']}"
            for k, w in enumerate(race['results']):
                if k in paired:
                    continue
                path = ('rounds', ri, 'races', ji, 'results', k)
                if k in red_paired:
                    e = red_paired[k]
                    if not isinstance(e['status'], int) and e['laps'] is not None and w.get('laps') != e['laps']:
                        want = {'laps': e['laps'], 'gap': fill.fmt_gap(e, leader), 'bestLap': e['best']}
                        if 'avgLapSpeed' in w:
                            want['avgLapSpeed'] = ''
                        for f, v in want.items():
                            if w.get(f) != v:
                                ops.append(('set', path + (f,), v))
                        report[f'{copy}: retired before the red flag, laps from the sheet'] += 1
                        notes.append(f"{where} {w['driver']}: red-flag sheet DNF on {e['laps']} laps, was {w.get('laps')} laps {w.get('bestLap')!r}")
                    continue
                if w.get('pos') or w.get('points') or w.get('laps'):
                    continue
                if on_lap_chart(race, w.get('no')):
                    notes.append(f"{where} {w['driver']} #{w.get('no')}: on the lap chart, kept")
                    continue
                ops.append(('del', path))
                report[f'{copy}: non-starter row removed'] += 1
                notes.append(f"{where} {w['driver']} #{w.get('no')}: removed")
    return ops


def apply(text, ops):
    """Delete array elements and set values in place; the rest of the text is
    kept byte for byte."""
    spans = pr.element_spans(text)
    edits = []
    for op in ops:
        if op[0] == 'set':
            a, b = spans[op[1]]
            edits.append((a, b, json.dumps(op[2], ensure_ascii=False)))
        else:
            path = op[1]
            *parent, k = path
            a, b = spans[path]
            if k > 0:
                a = spans[tuple(parent) + (k - 1,)][1]  # from the end of the row before
            elif tuple(parent) + (1,) in spans:
                b = spans[tuple(parent) + (1,)][0]  # up to the next row
            else:
                raise SystemExit(f'{path}: would empty a race')
            edits.append((a, b, ''))
    edits.sort(reverse=True)
    for (a, b, new), nxt in zip(edits, edits[1:] + [None]):
        if nxt and nxt[1] > a:
            raise SystemExit('overlapping edits')
    for a, b, new in edits:
        text = text[:a] + new + text[b:]
    return text


def expected(doc, ops):
    doc = json.loads(json.dumps(doc))
    dels = collections.defaultdict(list)
    for op in ops:
        if op[0] == 'set':
            *p, f = op[1]
            node = doc
            for x in p:
                node = node[x]
            node[f] = op[2]
        else:
            *p, k = op[1]
            dels[tuple(p)].append(k)
    for p, ks in dels.items():
        node = doc
        for x in p:
            node = node[x]
        for k in sorted(ks, reverse=True):
            del node[k]
    return doc


def run(year, write):
    books, _ = fill.book_races(year)
    flags = red_flag_races(year)
    report, notes = collections.Counter(), []
    for copy, path in (('bundled', pr.SEASONS / f'season_{year}.json'), ('website', pr.RESULTS / f'results{year}.json')):
        text = path.read_text()
        doc = json.loads(text)
        ops = plan(year, doc, books, flags, copy, report, notes)
        if not ops:
            continue
        new = apply(text, ops)
        assert json.loads(new) == expected(doc, ops), f'{path.name}: rewritten text does not parse to the expected data'
        if write:
            path.write_text(new)
    return report, notes


def main(argv):
    write = '--write' in argv
    for y in [int(a) for a in argv if a.isdigit()] or YEARS:
        report, notes = run(y, write)
        print(f'== {y}: {dict(sorted(report.items()))}')
        for n in notes:
            print('  ', n)


if __name__ == '__main__':
    main(sys.argv[1:])
