"""Find (and with --write remove) archive "padding" rows in past-season race results.

The 2004-2025 archives list every driver of the season in every race. A driver
who was not entered that weekend still gets a `pos: 0` row, which the app draws
as a DNF and counts as a start and a retirement. The local TSL books are the
authority: a `pos: 0` row whose driver is not printed in that race's
classification (with a place or as not classified) is padding.

Usage: python3 -I padding_rows.py YEAR [YEAR...] [--write]
Without --write it only reports. Needs pdftotext and the local Post Race Docs
archive (gitignored; set BTCC_BOOKS from a worktree). Reuses the book reader and
name matching from ../entrant_names/ (see the README there).

With --write it edits src/assets/data/season_YEAR.json and
data/results{YEAR}.json. Padding rows are cut. Finishers stored as `pos: 0` get
their book place when it scores no points. driverStats races/dnfs take the
book's own count where the rows agree with the book. Edits are made in the
text so every other byte stays as it was. The result is re-parsed and checked
against the expected data before anything is written.
"""
import collections, importlib.util, json, re, sys, unicodedata
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[3]
SEASONS = REPO / 'src' / 'assets' / 'data'
RESULTS = REPO / 'data'


def _load(name):
    spec = importlib.util.spec_from_file_location(name, HERE.parent / 'entrant_names' / f'{name}.py')
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


tsl = _load('tsl_entrants')
cmp = _load('compare')

RACE_LABELS = ('Race 1', 'Race 2', 'Race 3')
# 2010-2025 points go to the top 15 at most; a restored place below that
# changes no points, so the archive's 0 stays right
MAX_POINTS_POS = 15
RED_FLAG = re.compile(r"^\s*ROUND (\d+)\b.*RED FLAG", re.I)
# Older layout used for some races (e.g. 2013 R1 Race 3): "POS NO CL PIC NAME
# NAT ENTRY", the nationality in its own column instead of "(GBR)" after the
# name. Only tried inside a block that printed that header.
ALT_HEADER = re.compile(r"\bNAME\s+NAT\s+ENTRY\b")
ALT_ROW = re.compile(r"^\s*(?P<st>\d+|[A-Z]{2,3})\s+(?P<no>\d+)\s+(?:[A-Z]\d?\s+)?(?:\d+\s+)?"
                     r"(?P<name>[A-Z][^\s].*?)\s{2,}(?P<nat>[A-Z]{3})\s{2,}")
SUB_HEAD = re.compile(r"^\s*(NOT CLASSIFIED|NOT STARTED|FASTEST LAP)\s*$")


def parse_status(text):
    """{raceN: {normName: {'name', 'status'}}} for every driver printed in a race
    classification. status is the finishing position (int) or 'NC' / 'DNS' / a
    printed token such as 'DNF' or 'DSQ'. Blocks for the same race (continuation
    pages, AMENDED reprints) are merged; the last printing of a driver wins."""
    races = collections.defaultdict(dict)
    cur, mode, alt = None, None, False
    lines = text.splitlines()
    for i, line in enumerate(lines):
        h = tsl.RACE_HEAD.match(line)
        if h:
            cur, mode, alt = int(h.group(1)), 'classified', False
            continue
        if tsl.OTHER_HEAD.search(line):
            cur = None
            continue
        if cur is None:
            continue
        s = SUB_HEAD.match(line)
        if s:
            mode = {'NOT CLASSIFIED': 'NC', 'NOT STARTED': 'DNS', 'FASTEST LAP': None}[s.group(1)]
            continue
        if mode is None:
            continue
        if ALT_HEADER.search(line):
            alt = True
            continue
        d = tsl.driver_on(line)
        if not d and alt:
            m = ALT_ROW.match(line)
            if m and re.search(r"[A-Z]{2}", m.group('name')):
                name = re.sub(r"(\s*\([A-Z]{1,2}\))+$", '', m.group('name')).strip()
                st = m.group('st')
                if st.isdigit() and mode == 'classified':
                    status = int(st)
                elif not st.isdigit():
                    status = st.upper()
                else:
                    status = mode
                races[cur][cmp.norm(name)] = {'name': name, 'status': status}
            continue
        if not d:
            continue
        name, col = d
        toks = [t.rstrip('*') for t in line[:col].split()]
        toks = [t for t in toks if t]
        bare = not any(t.isdigit() or (tsl.POS_TOKEN.match(t) and not t.isdigit()) for t in toks)
        if bare and i + 1 < len(lines) and not tsl.driver_on(lines[i + 1]):
            # 2011-2023 layouts: the name line holds at most the class letter;
            # "POS NO (CL) PIC" sits on the next line
            toks = [t for t in (t.rstrip('*') for t in lines[i + 1][:col].split()) if t]
        first = toks[0] if toks else ''
        word = bool(tsl.POS_TOKEN.match(first)) and not first.isdigit()
        if mode == 'classified':
            nxt = lines[i + 1][:col].split() if i + 1 < len(lines) else []
            if first.isdigit() and (sum(t.isdigit() for t in toks) >= 2 or (nxt and nxt[0].rstrip('*').isdigit())):
                # "POS NO" on one line (or "POS CL" here with "NO PIC" below, 2022+)
                status = int(first)
            else:
                status = first.upper() if word else '?'
        else:
            status = first.upper() if word else mode
        races[cur][cmp.norm(name)] = {'name': name, 'status': status}
    return races


def raw_spans(text):
    """{raceN: upper-cased raw text from each "ROUND N ... CLASSIFICATION"
    heading up to the next "ROUND x -" section (lap chart etc.)}. Page footers
    and continuation pages stay inside the span, so this is the safety net for
    rows parse_status might miss at a page break."""
    spans = collections.defaultdict(list)
    cur = None
    for line in text.splitlines():
        # also the red-flag sheet: a driver out in the first part of a
        # restarted race is missing from the second-part classification
        h = tsl.RACE_HEAD.match(line) or RED_FLAG.match(line)
        if h:
            cur = int(h.group(1))
            continue
        if re.match(r"^\s*ROUND \d+\s*-", line):
            cur = None
            continue
        if cur is not None:
            spans[cur].append(line.upper())
    return {n: '\n'.join(v) for n, v in spans.items()}


def book_status(year):
    out, raw = {}, {}
    for rnd, pdf in tsl.round_files(year):
        text = tsl.book_text(year, pdf)
        out[rnd] = parse_status(text)
        raw[rnd] = raw_spans(text)
    return out, raw


def _fold(s):
    s = unicodedata.normalize('NFKD', s)
    return ''.join(c for c in s if not unicodedata.combining(c)).upper()


def in_raw(driver, span):
    """First name (first two letters, for Rob/Robert or Ollie/Oliver), an
    optional middle initial, then the surname, as printed in the span."""
    parts = re.sub(r"\s+Jr\.?$", '', driver.strip(), flags=re.I).split()
    first, last = _fold(parts[0]), _fold(parts[-1])
    pat = r"\b" + re.escape(first[:2]) + r"[A-Z'.-]*\s+(?:[A-Z]\.?\s+)?" + re.escape(last) + r"\b"
    return re.search(pat, _fold(span or '')) is not None


def match(driver, rows):
    """Book key for an archive driver, by name only (padding rows carry made-up
    car numbers, so a number match would find the wrong car)."""
    k, _ = cmp.find(driver, {kk: {'name': v['name']} for kk, v in rows.items()})
    return k


def could_be(a, b):
    """Loose same-person test used only to decide whether to hold a race back."""
    fa, sa = cmp.split(a)
    fb, sb = cmp.split(b)
    return bool(sa and sa == sb) or bool(fa and fb and (fa.startswith(fb) or fb.startswith(fa)))


def audit(year):
    season = json.load(open(SEASONS / f'season_{year}.json'))
    books, raw = book_status(year)
    report = collections.defaultdict(list)
    pad = {}  # (roundNo, raceLabel) -> set(driver)
    restore = {}  # (roundNo, raceLabel) -> {driver: book position}
    aligned = {}  # (roundNo, raceLabel) -> book rows, races the book covers
    for r in season['rounds']:
        rn = r['round']
        book = books.get(rn)
        if not book:
            report['no book for round'].append(rn)
            continue
        ns = sorted(book)
        races = [x for x in r['races'] if x.get('label') in RACE_LABELS]
        weekend = {}
        for rows in book.values():
            weekend.update(rows)
        if len(races) != len(ns):
            # a race is missing from the book: only drop rows for drivers the
            # book has nowhere that weekend (not entered at all)
            report['race count differs (weekend check only)'].append((rn, len(races), ns))
            for race in races:
                cands = [x for x in race.get('results', [])
                         if (x.get('pos') or 0) == 0 and not match(x.get('driver', ''), weekend)]
                if cands:
                    pad[(rn, race['label'])] = {c['driver'] for c in cands}
                    report['_shape'].extend(shape(c) for c in cands)
            continue
        for i, race in enumerate(races):
            rows = book[ns[i]]
            aligned[(rn, race['label'])] = rows
            seen = set()
            cands = []
            for x in race.get('results', []):
                k = match(x.get('driver', ''), rows)
                if k:
                    seen.add(k)
                pos = x.get('pos') or 0
                st = rows[k]['status'] if k else None
                if pos > 0:
                    if st != pos:
                        report['classified row disagrees with book'].append((rn, race['label'], x['driver'], pos, st))
                    continue
                if k is None:
                    cands.append(x)
                elif isinstance(st, int):
                    report['finisher stored as pos 0'].append((rn, race['label'], x['driver'], st))
                    taken = {y.get('pos') for y in race['results']} | set(restore.get((rn, race['label']), {}).values())
                    if st > MAX_POINTS_POS and st not in taken:
                        restore.setdefault((rn, race['label']), {})[x['driver']] = st
                    else:
                        report['finisher left as pos 0 (scoring place or slot taken)'].append((rn, race['label'], x['driver'], st))
            missing = [v['name'] for kk, v in rows.items() if kk not in seen]
            for v in missing:
                report['book driver missing from archive'].append((rn, race['label'], v))
            held = [c['driver'] for c in cands if any(could_be(c['driver'], m) for m in missing)]
            if held:
                # an unmatched book row may be this driver under another spelling
                report['HOLD: possible name variant'].append((rn, race['label'], held, missing))
            in_text = [c['driver'] for c in cands if c['driver'] not in held and in_raw(c['driver'], raw[rn].get(ns[i]))]
            if in_text:
                # surname printed in the race's classification pages after all
                report['HOLD: surname in raw classification text'].append((rn, race['label'], in_text))
                held += in_text
            cands = [c for c in cands if c['driver'] not in held]
            if cands:
                pad[(rn, race['label'])] = {c['driver'] for c in cands}
                report['_shape'].extend(shape(c) for c in cands)
    report['_aligned'] = aligned
    return season, pad, restore, report


def shape(c):
    return (c.get('laps'), c.get('gap', ''), c.get('displayTime', None), c.get('time', ''), bool(c.get('bestLap')))


# ---- text surgery ----------------------------------------------------------

def element_spans(text):
    """Map JSON paths (tuples) of every array element and object value to their
    (start, end) offsets in text. Paths use ints for array indexes."""
    spans = {}
    dec = json.JSONDecoder()
    ws = re.compile(r'\s*')

    def skip(i):
        return ws.match(text, i).end()

    def value(i, path):
        i = skip(i)
        c = text[i]
        start = i
        if c == '{':
            i = skip(i + 1)
            if text[i] == '}':
                end = i + 1
            else:
                while True:
                    key, i = dec.raw_decode(text, skip(i))
                    i = skip(i)
                    assert text[i] == ':'
                    i = value(i + 1, path + (key,))
                    i = skip(i)
                    if text[i] == ',':
                        i += 1
                        continue
                    assert text[i] == '}'
                    end = i + 1
                    break
        elif c == '[':
            i = skip(i + 1)
            n = 0
            if text[i] == ']':
                end = i + 1
            else:
                while True:
                    i = value(i, path + (n,))
                    n += 1
                    i = skip(i)
                    if text[i] == ',':
                        i += 1
                        continue
                    assert text[i] == ']'
                    end = i + 1
                    break
        else:
            _, end = dec.raw_decode(text, i)
        spans[path] = (start, end)
        return end

    value(0, ())
    return spans


def cut_range(text, s, e):
    """(a, b) to delete for the array element at text[s:e], taking the comma
    before it (for a first element the comma after it)."""
    j = s
    while j > 0 and text[j - 1].isspace():
        j -= 1
    if text[j - 1] == ',':
        return j - 1, e
    k = e
    while text[k].isspace():
        k += 1
    assert text[k] in ',]', text[k]
    if text[k] == ']':
        return j, k  # only element: leave an empty array
    k += 1
    while text[k].isspace():
        k += 1
    return s, k


def plan(data, pad, restore):
    """Paths to cut, pos values to set and result arrays to reorder."""
    cut, setpos, reorder, skipped = [], {}, [], []
    for ri, r in enumerate(data['rounds']):
        for ji, race in enumerate(r.get('races', [])):
            key = (r['round'], race.get('label'))
            drop, fix = pad.get(key, ()), restore.get(key, {})
            rows = race.get('results', [])
            used = {x.get('pos') for x in rows}
            for ki, x in enumerate(rows):
                if (x.get('pos') or 0) != 0:
                    continue
                d = x.get('driver')
                if d in drop:
                    cut.append(('rounds', ri, 'races', ji, 'results', ki))
                elif d in fix:
                    if fix[d] in used:  # this file already has a row at that place
                        skipped.append((key, d, fix[d]))
                        continue
                    used.add(fix[d])
                    setpos[('rounds', ri, 'races', ji, 'results', ki, 'pos')] = fix[d]
            if any(q[:5] == ('rounds', ri, 'races', ji, 'results') for q in setpos):
                reorder.append(('rounds', ri, 'races', ji, 'results'))
    return cut, setpos, reorder, skipped


def result_order(rows):
    """Classified rows by position, then the rest in their stored order."""
    return sorted(rows, key=lambda x: (0, x['pos']) if (x.get('pos') or 0) > 0 else (1, 0))


def recount(season):
    """races = Race 1-3 rows per driver, dnfs = those rows with pos 0."""
    races, dnfs = collections.Counter(), collections.Counter()
    for r in season['rounds']:
        for race in r['races']:
            if race.get('label') not in RACE_LABELS:
                continue
            for x in race.get('results', []):
                races[x['driver']] += 1
                if (x.get('pos') or 0) == 0:
                    dnfs[x['driver']] += 1
    return races, dnfs


def book_counts(cleaned, aligned):
    """Per driver, over the races the book covers: ({driver: n} races where the
    cleaned rows and the book disagree on whether the driver took part (or the
    book line did not parse),
    {driver: n} added to the row DNF count to match the book: +1 for a row with
    a place that the book has as not classified, -1 for the reverse)."""
    part, adjust = collections.Counter(), collections.Counter()
    drivers = {x['driver'] for r in cleaned['rounds'] for race in r['races'] for x in race.get('results', [])}
    for r in cleaned['rounds']:
        for race in r['races']:
            rows = aligned.get((r['round'], race.get('label')))
            if rows is None:
                continue
            mine = {x['driver']: (x.get('pos') or 0) > 0 for x in race.get('results', [])}
            for d in drivers:
                k = match(d, rows)
                if (d in mine) != (k is not None) or (k is not None and rows[k]['status'] == '?'):
                    part[d] += 1  # disagrees on taking part (or the book line did not parse)
                elif k is not None:
                    book_fin = isinstance(rows[k]['status'], int)
                    if mine[d] and not book_fin:
                        adjust[d] += 1
                    elif book_fin and not mine[d]:
                        adjust[d] -= 1
    return part, adjust


def stats_changes(season, cleaned, touched, aligned):
    """New driverStats races/dnfs for drivers whose rows changed, as
    ({path: newInt}, [left alone]). The stored values have mixed origins (many
    already exclude the padding), so a value is only replaced with the book's
    own count. That only happens when the cleaned rows agree with the book on
    every race the driver took part in (a row may still differ on finished vs
    not: that is corrected in the count, not in the row)."""
    before_r, before_d = recount(season)
    after_r, after_d = recount(cleaned)
    part, adjust = book_counts(cleaned, aligned)
    out, odd = {}, []
    entries = collections.Counter(s['driver'] for s in season.get('driverStats', []))
    for i, s in enumerate(season.get('driverStats', [])):
        d = s['driver']
        if d not in touched:
            continue
        stored = (s.get('races'), s.get('dnfs'))
        if entries[d] > 1:
            # a season split into entries (team change or class): the book's
            # whole-season count would go into each, so they stay as stored
            odd.append((d, {'stored': stored, 'entries': entries[d]}))
            continue
        target = (after_r[d], after_d[d] + adjust[d])
        if part[d]:
            if stored != (after_r[d], after_d[d]):
                odd.append((d, {'stored': stored, 'old rows': (before_r[d], before_d[d]),
                                'new rows': (after_r[d], after_d[d]), 'races disagreeing with book': part[d]}))
            continue
        for f, v in (('races', target[0]), ('dnfs', target[1])):
            if s[f] != v:
                out[('driverStats', i, f)] = v
    return out, odd


def rewrite(text, pad, restore, aligned):
    """(new text, expected data, counts, odd stats, skipped restores)."""
    data = json.loads(text)
    cut, setpos, reorder, skipped = plan(data, pad, restore)
    if not cut and not setpos:
        return None, None, {}, [], skipped

    expected = json.loads(text)
    for p, v in setpos.items():
        expected['rounds'][p[1]]['races'][p[3]]['results'][p[5]]['pos'] = v
    for p in sorted(cut, key=lambda q: (q[1], q[3], q[5]), reverse=True):
        del expected['rounds'][p[1]]['races'][p[3]]['results'][p[5]]
    for p in reorder:
        arr = expected['rounds'][p[1]]['races'][p[3]]['results']
        arr[:] = result_order(arr)

    # pos values and cuts, highest offset first so earlier offsets stay valid
    spans = element_spans(text)
    ops = [(spans[p][0], 'set', p, v) for p, v in setpos.items()] + [(spans[p][0], 'cut', p, None) for p in cut]
    new = text
    for start, kind, p, v in sorted(ops, key=lambda o: o[0], reverse=True):
        s, e = spans[p]
        if kind == 'set':
            new = new[:s] + str(v) + new[e:]
        else:
            a, b = cut_range(new, s, e)
            new = new[:a] + new[b:]

    # move restored finishers into place, reusing the array's own separator
    spans = element_spans(new)
    for p in sorted(reorder, key=lambda q: spans[q][0], reverse=True):
        els = []
        k = 0
        while p + (k,) in spans:
            els.append(spans[p + (k,)])
            k += 1
        sep = new[els[0][1]:els[1][0]]
        parts = [new[a:b] for a, b in els]
        order = result_order([dict(json.loads(t), _i=i) for i, t in enumerate(parts)])
        new = new[:els[0][0]] + sep.join(parts[x['_i']] for x in order) + new[els[-1][1]:]

    odd = []
    counts = {'rows cut': len(cut), 'places restored': len(setpos)}
    if 'driverStats' in data:
        touched = {data['rounds'][p[1]]['races'][p[3]]['results'][p[5]]['driver'] for p in cut}
        touched |= {data['rounds'][p[1]]['races'][p[3]]['results'][p[5]]['driver'] for p in setpos}
        vals, odd = stats_changes(data, expected, touched, aligned)
        spans = element_spans(new)
        for p, v in sorted(vals.items(), key=lambda kv: spans[kv[0]][0], reverse=True):
            s, e = spans[p]
            new = new[:s] + str(v) + new[e:]
            expected['driverStats'][p[1]][p[2]] = v
        counts['driverStats values'] = len(vals)

    assert json.loads(new) == expected, 'rewritten text does not parse to the expected data'
    return new, expected, counts, odd, skipped


def apply(year, pad, restore, aligned, write):
    out = {}
    for path in (SEASONS / f'season_{year}.json', RESULTS / f'results{year}.json'):
        if not path.exists():
            continue
        new, _, counts, odd, skipped = rewrite(path.read_text(), pad, restore, aligned)
        out[path.name] = (counts, odd, skipped)
        if write and new is not None:
            path.write_text(new)
    return out


def main(argv):
    write = '--write' in argv
    years = [int(a) for a in argv if a.isdigit()]
    for y in years:
        season, pad, restore, report = audit(y)
        n = sum(len(v) for v in pad.values())
        shapes = collections.Counter(report.pop('_shape', []))
        aligned = report.pop('_aligned')
        print(f'== {y}: padding rows {n} in {len(pad)} races, places to restore {sum(len(v) for v in restore.values())}')
        for k, v in shapes.most_common(4):
            print(f'   shape {v}x laps/gap/displayTime/time/bestLap = {k}')
        for k, v in report.items():
            print(f'   {k}: {len(v)}')
            for row in v[:6]:
                print('     ', row)
        for name, (counts, odd, skipped) in apply(y, pad, restore, aligned, write).items():
            print(f'   {name}: {counts}')
            for row in skipped:
                print('     restore skipped, place already used in this file:', row)
            for row in odd:
                print('     driverStats left alone (stored values not from rows):', row)


if __name__ == '__main__':
    main(sys.argv[1:])
