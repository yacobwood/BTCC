"""Fix the remaining faults in the bundled seasons src/assets/data/season_YEAR.json
that the website-copy rebuild exposed, using the TSL books as the judge.

1. Bundled timings: where the bundled row and the website row
   (data/results{YEAR}.json) disagree on gap or best lap, the side whose
   values the book prints on the driver's classification line wins. The
   other copy takes its gap, best lap, laps, race time and average speed.
   2008-2013, 2019 and 2021-2022 had many bundled rows with another venue's
   or another car's timings. Rows the book cannot settle stay as they are.
2. Website timings: the same check runs the other way for the few website
   rows the book contradicts (2020 Nic Hamilton at Brands Hatch GP).
3. Car numbers (2013-2024): the bundled non-finisher rows carried made-up
   numbers (2020 R6 used the finishing places). They take the number the
   website copy holds, which website_copies.py took from the book.
4. Missing results: Nic Hamilton's 2015 races and Andrew Jordan's guest
   races at Silverstone 2021 (car 2022, the hybrid demonstrator) are in the
   book but not in the bundled seasons. Nine Hamilton rows come from the
   website copy and the other six from the book lines (BOOK_ROWS below).
   All are outside the points.

Edits are made in the text (unchanged rows keep their bytes) and the result is
re-parsed and checked against the expected data before writing. Run
website_copies.py afterwards so the website copies pick up the added rows.

Usage: BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I season_fixes.py [--write]
"""
import collections, importlib.util, json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('website_copies', HERE / 'website_copies.py')
wc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wc)
pr, cmp, tsl = wc.pr, wc.cmp, wc.tsl

TIMING = ['gap', 'bestLap', 'laps', 'time', 'avgLapSpeed']
TIMING_YEARS = range(2008, 2025)
NUMBER_YEARS = range(2013, 2025)
SEASON_KEYS = ['pos', 'no', 'driver', 'team', 'laps', 'time', 'gap', 'bestLap', 'points',
               'fl', 'l', 'p', 'displayTime', 'avgLapSpeed']


def _dnf(no, driver, team, laps, best):
    return {'pos': 0, 'no': no, 'driver': driver, 'team': team, 'laps': laps, 'time': '', 'gap': '',
            'bestLap': best, 'points': 0, 'fl': False, 'l': False, 'p': False, 'displayTime': '-'}


def _placed(pos, no, driver, team, laps, gap, best):
    return {'pos': pos, 'no': no, 'driver': driver, 'team': team, 'laps': laps, 'time': '', 'gap': gap,
            'bestLap': best, 'points': 0, 'fl': False, 'l': False, 'p': False, 'displayTime': '+' + gap}


# Results printed in the book that neither copy had, copied from the book lines.
BOOK_ROWS = {
    # 2015 Snetterton, ROUND 16: "DNF 28 Nicolas HAMILTON ... Audi S3 9 18:29.981 3 Laps ... 2:01.037"
    (2015, 6, 'Race 1'): _dnf(28, 'Nicolas Hamilton', 'AmD Tuning.com', 9, '2:01.037'),
    # 2015 Silverstone, ROUND 25: "DNF 28 Nicolas HAMILTON ... 16 16:25.804 6 Laps ... 59.911"
    (2015, 9, 'Race 1'): _dnf(28, 'Nicolas Hamilton', 'AmD Tuning.com', 16, '59.911'),
    # 2015 Silverstone, ROUND 26 AMENDED: "DNF 28 Nicolas HAMILTON ... 21 21:27.249 1 Lap ... 1:00.160"
    (2015, 9, 'Race 2'): _dnf(28, 'Nicolas Hamilton', 'AmD Tuning.com', 21, '1:00.160'),
    # 2021 Silverstone, ROUND 22: "25 2022 G Andrew JORDAN ... 22 21:51.735 30.593 ... 57.724" (guest, no points)
    (2021, 8, 'Race 1'): _placed(25, 2022, 'Andrew Jordan', 'TOCA / Cosworth / M-Sport', 22, '30.593', '57.724'),
    # 2021 Silverstone, ROUND 23 AMENDED: "20 2022 G Andrew JORDAN ... 25 27:27.627 11.621 ... 58.038"
    (2021, 8, 'Race 2'): _placed(20, 2022, 'Andrew Jordan', 'TOCA / Cosworth / M-Sport', 25, '11.621', '58.038'),
    # 2021 Silverstone, ROUND 24: "DNF 2022 G Andrew JORDAN ... 6 6:29.580 16 Laps ... 57.944"
    (2021, 8, 'Race 3'): _dnf(2022, 'Andrew Jordan', 'TOCA / Cosworth / M-Sport', 6, '57.944'),
}
# Website rows to copy into the bundled season (driver as the website spells it).
WEB_ROWS = {2015: ('Nic Hamilton', 'Nicolas Hamilton', 'AmD Tuning.com')}


def driver_lines(span, name):
    parts = re.sub(r"\s+Jr\.?$", '', name).split()
    first, last = pr._fold(parts[0])[:2], pr._fold(parts[-1])
    lines = span.split('\n')
    out = []
    for i, line in enumerate(lines):
        if re.search(r"\b" + re.escape(first) + r"[A-Z'.-]*\s+(?:[A-Z]\.?\s+)?" + re.escape(last) + r"\b",
                     pr._fold(line)):
            out.append(' '.join(lines[max(0, i - 1):i + 3]))
    return pr._fold(' || '.join(out))


def printed(text, value):
    """Value printed in the book text. A sub-minute lap stored as "0:49.023"
    is printed "49.023"."""
    v = str(value or '').strip().lstrip('+').upper()
    v = re.sub(r'^0:(?=\d\d\.)', '', v)
    return bool(v) and re.search(r"(?<![\d:.])" + re.escape(v) + r"(?![\d])", text) is not None


def same_value(a, b):
    """'+1Lap', '1 Lap' and '+1 lap' are one value written three ways."""
    norm = lambda v: re.sub(r'laps?$', 'lap', re.sub(r'[\s+]', '', str(v or '').lower()))
    return norm(a) == norm(b)


def judge(srow, wrow, span):
    """'season', 'web' or None: which copy the book backs on gap and best lap."""
    diff = [f for f in ('gap', 'bestLap') if not same_value(srow.get(f), wrow.get(f))
            and srow.get(f) and wrow.get(f)]
    if not diff:
        return None
    text = driver_lines(span, srow['driver'])
    web_ok = all(printed(text, wrow[f]) for f in diff)
    season_ok = all(printed(text, srow[f]) for f in diff)
    if web_ok != season_ok:
        return 'web' if web_ok else 'season'
    return None


def plan_year(year, season, web):
    """Edits for both copies as lists of (path, value) plus rows to add."""
    s_edits, w_edits, adds = [], [], []
    report = collections.Counter()
    books, raw = pr.book_status(year) if year in TIMING_YEARS else ({}, {})
    for ri, rs in enumerate(season['rounds']):
        rn = rs['round']
        rw_i = next((k for k, r in enumerate(web['rounds']) if r['round'] == rn), None)
        if rw_i is None:
            continue
        ns = sorted(books.get(rn, {}))
        races = [x for x in rs['races'] if x['label'] in pr.RACE_LABELS]
        for ji, race in enumerate(rs['races']):
            if race['label'] not in pr.RACE_LABELS:
                continue
            wj = next((k for k, x in enumerate(web['rounds'][rw_i]['races']) if x['label'] == race['label']), None)
            if wj is None:
                continue
            wrows = web['rounds'][rw_i]['races'][wj]['results']
            idx = next(k for k, x in enumerate(races) if x is race)
            span = raw.get(rn, {}).get(ns[idx], '') if len(ns) == len(races) else ''
            pairs = wc.pair(race['results'], wrows)
            for ki, srow in enumerate(race['results']):
                if ki not in pairs:
                    continue
                wk = pairs[ki]
                wrow = wrows[wk]
                spath = ('rounds', ri, 'races', ji, 'results', ki)
                wpath = ('rounds', rw_i, 'races', wj, 'results', wk)
                side = judge(srow, wrow, span) if span else None
                if side:
                    win, lose, lpath, edits = (wrow, srow, spath, s_edits) if side == 'web' else (srow, wrow, wpath, w_edits)
                    for f in TIMING:
                        if f not in lose or f not in win or same_value(win[f], lose[f]):
                            continue
                        # an empty value only carries over as the winner's gap
                        if win[f] not in (None, '') or (f == 'gap' and win.get('pos') == 1):
                            edits.append((lpath + (f,), win[f]))
                    if side == 'web' and not same_value(srow.get('gap'), wrow.get('gap')) \
                            and srow.get('displayTime') == '+' + str(srow.get('gap')):
                        g = str(wrow.get('gap') or '').lstrip('+')
                        s_edits.append((spath + ('displayTime',), '+' + g if g else ''))
                    report[f'timings from the {side} copy'] += 1
                if year in NUMBER_YEARS and srow.get('no') != wrow.get('no') and wrow.get('no'):
                    s_edits.append((spath + ('no',), wrow['no']))
                    report['car numbers'] += 1
            add = BOOK_ROWS.get((year, rn, race['label']))
            if add and not any(wc.same_driver(x['driver'], add['driver']) for x in race['results']):
                adds.append((ri, ji, dict(add)))
                report['rows added from the book'] += 1
            if year in WEB_ROWS:
                web_name, name, team = WEB_ROWS[year]
                for w in wrows:
                    if w['driver'] == web_name and not any(wc.same_driver(x['driver'], name) for x in race['results']):
                        gap = w.get('gap', '')
                        disp = re.sub(r'(?i)^\+?(\d+)\s*laps?$', r'+\1 Lap', gap) if 'lap' in gap.lower() else gap
                        row = {'pos': w['pos'], 'no': w['no'], 'driver': name, 'team': team, 'laps': w['laps'],
                               'time': w.get('time', ''), 'gap': gap, 'bestLap': w.get('bestLap', ''),
                               'points': w['points'], 'fl': False, 'l': False, 'p': False,
                               'displayTime': disp if w['pos'] else '-'}
                        if w.get('avgLapSpeed'):
                            row['avgLapSpeed'] = w['avgLapSpeed']
                        adds.append((ri, ji, row))
                        report['rows added from the website copy'] += 1
    return s_edits, w_edits, adds, report


def apply_text(text, edits, adds, key_order):
    """Value edits plus row insertions, checked against the expected data."""
    data = json.loads(text)
    expected = json.loads(text)
    for p, v in edits:
        node = expected
        for k in p[:-1]:
            node = node[k]
        node[p[-1]] = v
    by_race = collections.defaultdict(list)
    for ri, ji, row in adds:
        by_race[(ri, ji)].append(row)
    for (ri, ji), rows in by_race.items():
        arr = expected['rounds'][ri]['races'][ji]['results']
        arr[:] = pr.result_order(arr + rows)

    spans = pr.element_spans(text)
    new = text
    for p, v in sorted(edits, key=lambda e: spans[e[0]][0], reverse=True):
        s, e = spans[p]
        new = new[:s] + json.dumps(v, ensure_ascii=True) + new[e:]
    spans = pr.element_spans(new)
    current = json.loads(new)
    for (ri, ji), rows in sorted(by_race.items(), key=lambda kv: spans[('rounds', kv[0][0], 'races', kv[0][1], 'results')][0], reverse=True):
        path = ('rounds', ri, 'races', ji, 'results')
        a, b = spans[path]
        old_rows = current['rounds'][ri]['races'][ji]['results']
        texts = [new[spans[path + (k,)][0]:spans[path + (k,)][1]] for k in range(len(old_rows))]
        line_start = new.rfind('\n', 0, a) + 1
        base = len(new[line_start:a]) - len(new[line_start:a].lstrip(' '))
        indent = base + 2
        ordered = pr.result_order([dict(x, _t=t) for x, t in zip(old_rows, texts)] + [dict(x, _t=None) for x in rows])
        parts = []
        for x in ordered:
            if x['_t'] is not None:
                parts.append(x['_t'])
            else:
                row = {k: x[k] for k in key_order if k in x}
                parts.append(json.dumps(row, indent=2, ensure_ascii=True).replace('\n', '\n' + ' ' * indent))
        new = new[:a] + '[\n' + ' ' * indent + (',\n' + ' ' * indent).join(parts) + '\n' + ' ' * base + ']' + new[b:]
    assert json.loads(new) == expected, 'rewritten text does not parse to the expected data'
    return new, data, expected


def main(argv):
    write = '--write' in argv
    for year in range(2008, 2026):
        spath = pr.SEASONS / f'season_{year}.json'
        wpath = pr.RESULTS / f'results{year}.json'
        season, web = json.loads(spath.read_text()), json.loads(wpath.read_text())
        s_edits, w_edits, adds, report = plan_year(year, season, web)
        if not (s_edits or w_edits or adds):
            continue
        print(f'== {year}: {dict(report)}')
        if s_edits or adds:
            new, before, after = apply_text(spath.read_text(), s_edits, adds, SEASON_KEYS)
            if 'driverStats' in before:
                touched = {r['driver'] for _, _, r in adds}
                vals, odd = pr.stats_changes(before, after, touched, pr.audit(year)[3]['_aligned'])
                if vals:
                    new, _, _ = apply_text(new, sorted(vals.items()), [], SEASON_KEYS)
                print('   driverStats:', len(vals), 'values', odd or '')
            if write:
                spath.write_text(new)
        if w_edits:
            new, _, _ = apply_text(wpath.read_text(), w_edits, [], wc.KEY_ORDER)
            if write:
                wpath.write_text(new)


if __name__ == '__main__':
    main(sys.argv[1:])
