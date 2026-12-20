"""Rebuild the race rows of the website copies data/results{YEAR}.json from the
book-checked bundled seasons (2013-2025).

The website copies lost most non-finishers (2014-2023 had none at all). Their
race points leave out the bonus points, so driver totals miss the official
standings. A few races repeat a driver or copy the place of the car ahead. The bundled src/assets/data/season_YEAR.json is right on who
took part, places, teams and points (checked against the TSL books by
padding_rows.py and fake_finishes.py). Where the two copies disagree on gap
or best lap the book sides with the website copy, so its timings stay.

Per race:
- each bundled row is paired with a website row by name (spelling variants
  such as "Nic Hamilton" included), else by the same place and car number
- a paired row keeps its website text and takes pos, points and team from
  the bundled row (the website's spelling stays, its driver pages use it)
- a bundled row with no website row is added in the website's format; its
  car number comes from the book line for that race, else the driver's
  number elsewhere that round or season (website rows, then the book's
  not-classified lines, then the number printed before the name anywhere in
  that round's book); a non-finisher's gap shows the
  book's status (DNF, NC, DQ, EX or DNS)
- a website row with no bundled row stays when the book has that driver at
  that place (the bundled copy lacks a few results, e.g. 2015 Nic Hamilton)
  and is dropped otherwise (duplicates)
Rows follow finishing order. Nothing outside the race `results` arrays
changes. Paired rows that do not change keep their exact text. The result is
re-parsed and checked against the expected data before writing.

Usage: BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I website_copies.py YEAR... [--write]
"""
import collections, importlib.util, json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('padding_rows', HERE / 'padding_rows.py')
pr = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(pr)
tsl, cmp = pr.tsl, pr.cmp

KEY_ORDER = ['pos', 'no', 'driver', 'team', 'laps', 'time', 'gap', 'bestLap', 'points', 'fl', 'p', 'avgLapSpeed', 'fastestLap']
STATUS_GAP = {'DSQ': 'DQ', 'EXC': 'EX', 'RET': 'DNF', 'NS': 'DNS'}


def book_info(year):
    """{(round, raceLabel): {normName: {name, status, no}}} for the races the
    book covers. Car numbers are only taken from not-classified lines, where the
    status word comes first and the number is unambiguous (on 2022+ finisher
    lines the parser would read the class position instead)."""
    out = {}
    season = json.load(open(pr.SEASONS / f'season_{year}.json'))
    files = dict(tsl.round_files(year))
    for r in season['rounds']:
        rn = r['round']
        if rn not in files:
            continue
        text = tsl.book_text(year, files[rn])
        status = pr.parse_status(text)
        nums = tsl.parse_book(text)
        ns = sorted(status)
        races = [x for x in r['races'] if x.get('label') in pr.RACE_LABELS]
        if len(races) != len(ns):
            continue
        for race, n in zip(races, ns):
            no_by = {}
            for name, no, _ in nums.get(n, []):  # a later listing (fastest lap) may lack the number
                if no is not None:
                    no_by.setdefault(cmp.norm(name), no)
            info = {}
            for k, v in status[n].items():
                st = v['status']
                info[k] = {'name': v['name'], 'status': st, 'no': None if isinstance(st, int) else no_by.get(k)}
            out[(rn, race['label'])] = info
    return out


def same_driver(a, b):
    """Name test across the two copies: exact, an alias in either direction
    ("Árón Smith" in the bundled 2014-2015 seasons, "Aron Taylor-Smith" on the
    website) or a first-name variant ("Nic"/"Nicolas")."""
    na, nb = cmp.norm(a), cmp.norm(b)
    return (na == nb or nb in cmp.ALIASES.get(na, []) or na in cmp.ALIASES.get(nb, [])
            or cmp.same_person(a, b))


def pair(srows, wrows):
    """{season index: website index}. When the website lists a name twice, the
    row whose laps and gap match the bundled row wins."""
    out, used = {}, set()
    for i, s in enumerate(srows):
        cands = [j for j, w in enumerate(wrows) if j not in used and same_driver(s['driver'], w['driver'])]
        if not cands:
            continue
        j = max(cands, key=lambda j: (wrows[j].get('laps') == s.get('laps'), wrows[j].get('gap') == s.get('gap'),
                                      cmp.norm(wrows[j]['driver']) == cmp.norm(s['driver'])))
        out[i] = j
        used.add(j)
    for i, s in enumerate(srows):
        if i in out or not s.get('pos'):
            continue
        for j, w in enumerate(wrows):
            if j not in used and w.get('pos') == s['pos'] and w.get('no') == s.get('no'):
                out[i] = j
                used.add(j)
                break
    return out


def rebuild_race(srows, wrows, rn, label, info, numbers, spelling, flags):
    """(new rows, report counters) for one race."""
    pairs = pair(srows, wrows)
    report = collections.Counter()
    out, order = [], []  # order: website index for rows it had, else after them
    for i, s in enumerate(srows):
        if i in pairs:
            w = wrows[pairs[i]]
            row = dict(w)
            for f in ('pos', 'points', 'team'):
                if row.get(f) != s.get(f):
                    row[f] = s.get(f)
                    report[f'paired: {f} updated'] += 1
            spelling[cmp.norm(s['driver'])] = w['driver']
            out.append(row)
            order.append(pairs[i])
            continue
        k = pr.match(s['driver'], info) if info else None
        st, book_no = (info[k]['status'], info[k]['no']) if k else (None, None)
        no = (book_no or number_for(s['driver'], numbers['round'].get(rn, {}))
              or number_for(s['driver'], numbers['season']) or number_for(s['driver'], numbers['book'])
              or number_in_book(numbers['year'], rn, s['driver']) or s.get('no'))
        gap = s.get('gap') or ''
        if not s.get('pos'):
            if isinstance(st, str) and st != '?':
                gap = STATUS_GAP.get(st, st)
            elif not gap:
                gap = 'DNF'
        row = {'pos': s.get('pos') or 0, 'no': no, 'driver': spelling.get(cmp.norm(s['driver']), s['driver']),
               'team': s.get('team', ''), 'laps': s.get('laps') or 0, 'time': s.get('time') or '',
               'gap': gap, 'bestLap': s.get('bestLap') or '', 'points': s.get('points') or 0}
        if s.get('avgLapSpeed'):
            row['avgLapSpeed'] = s['avgLapSpeed']
        if flags == 'fl/p':  # this file's rows carry fl and p (2013 and earlier)
            row['fl'] = bool(s.get('fl'))
            row['p'] = bool(s.get('p'))
        elif s.get('fl'):
            row['fastestLap'] = True
        order.append(len(wrows) + i)
        report['added (non-finisher)' if not s.get('pos') else 'added (finisher)'] += 1
        if no != s.get('no'):
            report['added: car number from book/other rows'] += 1
        out.append(row)
    dropped = []
    used = {x['pos'] for x in out if x.get('pos')}
    for j, w in enumerate(wrows):
        if j in pairs.values():
            continue
        k = pr.match(w['driver'], info) if info else None
        st = info[k]['status'] if k else None
        wpos = w.get('pos') or 0
        confirmed = k is not None and st != '?' and (st == wpos if wpos else not isinstance(st, int))
        if confirmed and wpos not in used and not any(same_driver(x['driver'], w['driver']) for x in out):
            # the bundled copy lacks this result but the book has it (2015 Nic Hamilton)
            out.append(dict(w))
            order.append(j)
            used.add(wpos)
            report['kept (website only, book confirms)'] += 1
        else:
            dropped.append(w['driver'])
    report['dropped (duplicate or not in book)'] += len(dropped)
    out = [row for _, row in sorted(zip(order, out), key=lambda t: t[0])]
    return pr.result_order(out), report, dropped


def driver_numbers(web, info):
    """Car numbers by driver name: from website finisher rows per round and per
    season, then from the book's not-classified lines across the season."""
    by_round = collections.defaultdict(dict)
    by_season, by_book = collections.defaultdict(collections.Counter), collections.defaultdict(collections.Counter)
    for r in web['rounds']:
        for race in r['races']:
            for x in race['results']:
                if x.get('pos') and x.get('no'):
                    by_round[r['round']].setdefault(x['driver'], x['no'])
                    by_season[x['driver']][x['no']] += 1
    for rows in info.values():
        for v in rows.values():
            if v['no']:
                by_book[v['name']][v['no']] += 1
    return {'round': by_round, 'year': web['season'] if isinstance(web['season'], int) else int(web['season']),
            'season': {d: c.most_common(1)[0][0] for d, c in by_season.items()},
            'book': {d: c.most_common(1)[0][0] for d, c in by_book.items()}}


def number_in_book(year, rn, driver, _cache={}):
    """Last resort: the number printed straight before the driver's name across
    the round's book (grid, speed traps, lap analysis), most common value."""
    files = dict(tsl.round_files(year))
    if rn not in files:
        return None
    key = (year, rn)
    if key not in _cache:
        _cache[key] = pr._fold(tsl.book_text(year, files[rn]))
    parts = re.sub(r"\s+Jr\.?$", '', driver.strip(), flags=re.I).split()
    first, last = pr._fold(parts[0])[:2], pr._fold(parts[-1])
    pat = r"\b(\d{1,4})\s+" + re.escape(first) + r"[A-Z'.-]*\s+(?:[A-Z]\.?\s+)?" + re.escape(last) + r"\b"
    found = collections.Counter(int(m) for m in re.findall(pat, _cache[key]))
    return found.most_common(1)[0][0] if found else None


def number_for(driver, table):
    for name, no in table.items():
        if same_driver(driver, name):
            return no
    return None


def dump_row(row, indent):
    text = json.dumps({k: row[k] for k in KEY_ORDER if k in row} | {k: v for k, v in row.items() if k not in KEY_ORDER},
                      indent=2, ensure_ascii=True)
    return text.replace('\n', '\n' + ' ' * indent)


def rewrite(year):
    season = json.load(open(pr.SEASONS / f'season_{year}.json'))
    path = pr.RESULTS / f'results{year}.json'
    text = path.read_text()
    web = json.loads(text)
    info = book_info(year)
    numbers = driver_numbers(web, info)
    rows_all = [x for r in web['rounds'] for race in r['races'] for x in race['results']]
    flags = 'fl/p' if sum('fl' in x for x in rows_all) * 2 > len(rows_all) else 'fastestLap'
    spelling = {}
    sraces = {(r['round'], x['label']): x['results'] for r in season['rounds'] for x in r['races']}
    expected = json.loads(text)
    plans, totals, dropped_all = [], collections.Counter(), []
    # pass 1 learns each driver's website spelling, pass 2 uses it for added rows
    for _ in range(2):
        plans, totals, dropped_all = [], collections.Counter(), []
        for ri, r in enumerate(web['rounds']):
            for ji, race in enumerate(r['races']):
                srows = sraces.get((r['round'], race['label']))
                if srows is None or race['label'] not in pr.RACE_LABELS:
                    continue
                new, rep, dropped = rebuild_race(srows, race['results'], r['round'], race['label'],
                                                 info.get((r['round'], race['label'])), numbers, spelling, flags)
                totals.update(rep)
                dropped_all += [(r['round'], race['label'], d) for d in dropped]
                if new != race['results']:
                    plans.append((ri, ji, new))
    if not plans:
        return None, totals, dropped_all
    spans = pr.element_spans(text)
    new_text = text
    for ri, ji, rows in sorted(plans, key=lambda p: spans[('rounds', p[0], 'races', p[1], 'results')][0], reverse=True):
        expected['rounds'][ri]['races'][ji]['results'] = rows
        path_ = ('rounds', ri, 'races', ji, 'results')
        a, b = spans[path_]
        old_rows = web['rounds'][ri]['races'][ji]['results']
        old_text = {json.dumps(x, sort_keys=True): new_text[spans[path_ + (k,)][0]:spans[path_ + (k,)][1]]
                    for k, x in enumerate(old_rows)}
        line_start = new_text.rfind('\n', 0, a) + 1
        line = new_text[line_start:a]
        base = len(line) - len(line.lstrip(' '))  # indent of the "results": line
        indent = base + 2
        parts = [old_text.get(json.dumps(x, sort_keys=True)) or dump_row(x, indent) for x in rows]
        inner = (',\n' + ' ' * indent).join(parts)
        new_text = new_text[:a] + '[\n' + ' ' * indent + inner + '\n' + ' ' * base + ']' + new_text[b:]
    assert json.loads(new_text) == expected, f'{path.name}: rewritten text does not parse to the expected data'
    return new_text, totals, dropped_all


def main(argv):
    write = '--write' in argv
    for y in [int(a) for a in argv if a.isdigit()]:
        new, totals, dropped = rewrite(y)
        print(f'== {y} results{y}.json: {dict(totals)}')
        for row in dropped:
            print('   dropped:', row)
        if write and new is not None:
            (pr.RESULTS / f'results{y}.json').write_text(new)


if __name__ == '__main__':
    main(sys.argv[1:])
