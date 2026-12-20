"""Race rows the 2004-2009 archives lack, added from the TSL books.

The archives cut many of these races short: 2004 Thruxton Race 1 stopped at
10th, with 15 classified cars and 5 retirements in the book. Drivers who never
scored (John George in 2004, Martyn Bell in 2008) were missing from whole
seasons and the lap charts showed their cars as "Car 17".

Reader for the older race classification pages:
- 2004-2006 (MST timing): "PROVISIONAL RESULT - ROUND N" or "RACE
  CLASSIFICATION - ROUND N", columns POS NO CL DRIVER NAT CAR TIME LAPS GAP
  MPH BEST. Not classified cars print no position.
- 2007: "ROUND N - RACE CLASSIFICATION", the same columns.
- 2008-2009: "ROUND N - CLASSIFICATION", columns POS NO CL DRIVER (NAT) CAR
  LAPS TIME GAP DIFF MPH BEST ON with the team on the next line. Not
  classified cars print a status such as DNF as their position. One race a
  season prints the nationality in its own column with "car - team" instead.
The column order comes from each block's own header. A race reprinted as
AMENDED takes the latest amendment. On rows the archive already has, the
reader agrees with the archive's laps and timings 90-99% of the time (the
rest are the archive's own timing faults).

A book row the archive lacks is added in the archive's style (gap "+18.508"
or "+1 Lap", a retirement as pos 0 with the laps behind the winner, best lap
"0:49.840", no race time or speed, 0 points). Rows are only added below the
points (from 11th down plus the cars not classified) and never into a race
whose places already disagree with the book. Names follow the archive's
spelling from any season. The team is the driver's own in the archive, else
the one the book prints for them that season (2007 and later); the 2004-2006
books print the car instead, so a driver new to those seasons gets no team.

driverStats races/dnfs follow padding_rows.py: the book's count when the
driver's rows now agree with the book on every race, else the stored values.
A driver new to the season gets an entry. The website copy takes the same
rows (copying the bundled row where it has one, unless that row's place
differs from the book or it carries points). Run car_numbers.py afterwards
to name the lap chart cars, then build_driver_careers.py.

Usage: BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I missing_rows.py [YEAR ...] [--write]
"""
import collections, importlib.util, json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('car_numbers', HERE / 'car_numbers.py')
cn = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(cn)
pr, cmp, tsl, wc = cn.pr, cn.cmp, cn.tsl, cn.wc

YEARS = range(2004, 2010)
HEAD = re.compile(r"^\s*(?:(?:PROVISIONAL RESULT|RACE CLASSIFICATION)\s*-\s*ROUND\s+(?P<a>\d+)"
                  r"|ROUND\s+(?P<b>\d+)\s*-\s*(?:RACE\s+)?CLASSIFICATION)"
                  r"(?P<amended>\s*-\s*AMENDED(?:\s*(?P<amend_no>\d+))?)?\s*$")
# Headings that end a race block (upper case only: team lines such as
# "Speedworks Motorsport" must not end it)
OTHER = re.compile(r"\b(?:CLASSIFICATION|RESULT|LAP CHART|LAP ANALYSIS|SECTOR|BEST SPEEDS|STATISTICS|WEATHER|"
                   r"GRID|PRACTICE|QUALIFYING)\b|Clerk of Course")
TIME = re.compile(r"^(?:\d+:)?\d{1,2}\.\d{3}$")
# 2004-2007: name, then the nationality in its own column, then the car
ROW_NAT = re.compile(r"^\s*(?P<st>\d+|DNF|DNC|DNS|DSQ|NC|EXC)?\s+(?P<no>\d+)\s+(?:(?P<cl>[A-Z])\s+)?"
                     r"(?P<name>[A-Z][^\s]*(?: [^\s]+)*?)\s{2,}(?P<nat>[A-Z]{3})\s+(?P<rest>.*)$")
# 2008-2009: "Name SURNAME (NAT)", then the car
ROW_PAREN = re.compile(r"^\s*(?P<st>\d+|DNF|DNC|DNS|DSQ|NC|EXC)?\s+(?P<no>\d+)\s+(?:(?P<cl>[A-Z])\s+)?"
                       r"(?P<name>[A-Z].*?)\s+\((?P<nat>[A-Z]{3})\)\s+(?P<rest>.*)$")


def fix_initial(m):
    """'22  C BUTLER-HENDERSON' without a class letter reads C as the class."""
    cl, name = m.group('cl'), m.group('name').strip()
    if cl and ' ' not in name:
        return None, f'{cl} {name}'
    return cl, name


VALUE = re.compile(r"^(?:\d+|(?:\d+:)?\d+\.\d+|\d+ LAPS?)$", re.I)


def parse_values(rest, laps_first):
    """car, team, laps, time, gap, best, mph from the text after the nationality.
    laps_first: the block's header reads LAPS TIME (2008-2009) instead of TIME LAPS."""
    rest = re.sub(r"(?<=[a-z])(?=\d+\s{2,}\d)", '  ', rest.strip())  # "Arkas Racing with18"
    parts = re.split(r"\s{2,}", rest, maxsplit=1)
    car = parts[0]
    raw = parts[1].split() if len(parts) > 1 else []
    out = {'car': car, 'team_extra': '', 'laps': None, 'time': '', 'gap': '', 'best': '', 'mph': '', 'status': None}
    toks, words = [], []
    for t in raw:
        if re.fullmatch(r"(?i)laps?", t) and toks and toks[-1].isdigit():
            n = toks.pop()
            toks.append(f'{n} LAP' + ('S' if t.lower() == 'laps' else ''))
        elif re.fullmatch(r"D\.?N\.?[FSC]\.?|DSQ|EXC", t):
            out['status'] = t.replace('.', '')
        elif t == 'N/A':
            continue
        elif VALUE.match(t):
            toks.append(t)
        else:
            words.append(t)  # a wrapped team name ("Sunshine.co.uk")
    out['team_extra'] = ' '.join(words)
    if laps_first:  # LAPS TIME GAP DIFF MPH BEST ON
        if toks and toks[0].isdigit():
            out['laps'] = int(toks.pop(0))
        if toks and TIME.match(toks[0]):
            out['time'] = toks.pop(0)
        if toks and toks[-1].isdigit():
            toks.pop()  # ON (lap of best)
    else:  # TIME LAPS GAP MPH BEST
        if toks and TIME.match(toks[0]):
            out['time'] = toks.pop(0)
        if toks and toks[0].isdigit():
            out['laps'] = int(toks.pop(0))
    if len(toks) > 1 and TIME.match(toks[-1]):
        out['best'] = toks.pop()
    if toks and re.fullmatch(r"\d+\.\d{1,2}", toks[-1]):
        out['mph'] = toks.pop()
    if toks:
        out['gap'] = toks[0]
    return out


def parse_races(text):
    """{raceN: [row, ...]} in book order, latest amendment of each race."""
    versions = collections.defaultdict(dict)  # raceN -> {amendment: {norm: row}}
    cur = None
    laps_first = False
    lines = text.splitlines()
    for i, line in enumerate(lines):
        h = HEAD.match(line)
        if h:
            n = int(h.group('a') or h.group('b'))
            amend = -1 if not h.group('amended') else int(h.group('amend_no') or 1)
            cur = versions[n].setdefault(amend, {})
            section = 'classified'
            continue
        if cur is None:
            continue
        if re.search(r"\bPOS\b.*\bLAPS\b", line):
            laps_first = bool(re.search(r"\bLAPS\s+TIME\b", line))
            continue
        s = line.strip()
        if s == 'NOT CLASSIFIED':
            section = 'NC'
            continue
        if s.startswith('FASTEST LAP') or OTHER.search(line) and not ROW_NAT.match(line) and not ROW_PAREN.match(line):
            cur = None
            continue
        m = ROW_PAREN.match(line)
        paren = bool(m)
        if not m:
            m = ROW_NAT.match(line)
        if not m or not re.search(r"[A-Z]{2}", m.group('name')):
            continue
        cl, name = fix_initial(m)
        name = re.sub(r"\s+[A-Z]$", '', name)  # 2008: "Mike JORDAN M", "Andrew JORDAN A"
        rest = m.group('rest')
        nxt = lines[i + 1] if i + 1 < len(lines) else ''
        if (not paren and len(nxt) - len(nxt.lstrip()) >= 40 and not ROW_NAT.match(nxt)
                and re.search(r"\d\.\d{3}", nxt)):
            rest += '  ' + nxt.strip()  # a row the page wrapped onto the next line
        vals = parse_values(rest, laps_first)
        st = m.group('st')
        if st and st.isdigit() and section == 'classified':
            pos, status = int(st), None
        else:
            pos, status = None, (st if st and not st.isdigit() else vals['status'] or 'NC')
        team = ''
        if paren:
            if nxt.strip() and not ROW_PAREN.match(nxt) and not HEAD.match(nxt) and not OTHER.search(nxt):
                team = nxt.strip()
        elif ' - ' in vals['car']:
            vals['car'], team = vals['car'].split(' - ', 1)
            team = ' '.join(x for x in (team, vals['team_extra']) if x)
        cur[cmp.norm(name)] = {'pos': pos, 'status': status, 'no': int(m.group('no')), 'cl': cl or '',
                               'name': name, 'team': team,
                               **{k: v for k, v in vals.items() if k not in ('status', 'team_extra')}}
    out = {}
    for n, by_amend in versions.items():
        rows = by_amend[max(by_amend)]
        if rows:
            out[n] = list(rows.values())
    return out


def book_races(year):
    """{(round, raceLabel): rows} aligned with the bundled season's races."""
    season = json.load(open(pr.SEASONS / f'season_{year}.json'))
    files = dict(tsl.round_files(year))
    out, notes = {}, []
    for r in season['rounds']:
        if r['round'] not in files:
            notes.append((r['round'], 'no book'))
            continue
        races = parse_races(tsl.book_text(year, files[r['round']]))
        labels = [x['label'] for x in r['races'] if x['label'] in pr.RACE_LABELS]
        ns = sorted(races)
        if len(ns) != len(labels):
            notes.append((r['round'], f'book races {ns} vs {labels}'))
            continue
        for n, label in zip(ns, labels):
            out[(r['round'], label)] = races[n]
    return out, notes


_sf_spec = importlib.util.spec_from_file_location('season_fixes', HERE / 'season_fixes.py')
sf = importlib.util.module_from_spec(_sf_spec)
_sf_spec.loader.exec_module(sf)

ROW_KEYS = ['pos', 'no', 'driver', 'team', 'laps', 'time', 'gap', 'bestLap', 'points', 'fl', 'p', 'avgLapSpeed']
STAT_KEYS = ['driver', 'team', 'races', 'wins', 'podiums', 'poles', 'dnfs']
POINTS_POS = 10  # 2004-2009 points went to the top 10


def seconds(t):
    m = re.fullmatch(r"(?:(\d+):)?(\d{1,2}\.\d{3})", t or '')
    return int(m.group(1) or 0) * 60 + float(m.group(2)) if m else None


def lap_text(t):
    """Archive style: '1:17.949', sub-minute laps as '0:49.840'."""
    v = seconds(t)
    if v is None:
        return ''
    return t if ':' in t else f'0:{t}'


def laps_behind(n):
    return '+1 Lap' if n == 1 else f'+{n} Laps'


def gap_text(b, winner_laps):
    if not b['pos']:
        return laps_behind(winner_laps - (b['laps'] or 0)) if winner_laps else ''
    g = b['gap'] or ''
    m = re.fullmatch(r"(?i)(\d+) LAPS?", g)
    if m:
        return laps_behind(int(m.group(1)))
    v = seconds(g)
    return f'+{v:.3f}' if v is not None else None


def all_names():
    names = []
    for path in sorted(pr.SEASONS.glob('season_*.json')):
        for r in json.load(open(path))['rounds']:
            for race in r['races']:
                for x in race['results']:
                    if x['driver'] not in names:
                        names.append(x['driver'])
    return names


def spelled(book_name, season_names, known):
    for pool in (season_names, known):
        hit = [n for n in pool if wc.same_driver(n, book_name)]
        if len(set(hit)) == 1:
            return hit[0]
    return ' '.join(w if not w.isupper() or len(w) < 2 else w.title() for w in book_name.split())


def team_of(driver, data, rn, label):
    rows = [(r['round'], race['label'], x.get('team', '')) for r in data['rounds'] for race in r['races']
            for x in race['results'] if x['driver'] == driver and x.get('team')]
    if not rows:
        return None
    for want in ((lambda a, b: a == rn and b == label), (lambda a, b: a == rn)):
        hit = [t for a, b, t in rows if want(a, b)]
        if hit:
            return hit[0]
    return min(rows, key=lambda t: (abs(t[0] - rn), t[0]))[2]


def book_team(text, data):
    """A 2008-2009 book team in the archive's spelling when one matches."""
    if not text:
        return ''
    teams = {x.get('team', '') for r in data['rounds'] for race in r['races'] for x in race['results']}
    hit = [t for t in teams if t and t.lower() == text.lower()]
    return hit[0] if len(hit) == 1 else text


def plan(year, data, races, known, ref=None):
    """Rows to add [(ri, ji, row)] for book rows the copy lacks, plus a report.
    ref: the already fixed bundled season, whose rows the website copy takes."""
    season_names = [n for n in cn.season_drivers(data)]
    adds, report, notes = [], collections.Counter(), []
    order = {key: k for k, key in enumerate(sorted(races))}
    printed_team = collections.defaultdict(list)  # the teams the book prints per driver
    for key, brows in races.items():
        for b in brows:
            if b['team']:
                printed_team[cmp.norm(b['name'])].append((order[key], b['team']))
    for ri, r in enumerate(data['rounds']):
        for ji, race in enumerate(r['races']):
            key = (r['round'], race['label'])
            brows = races.get(key)
            if brows is None or race['label'] not in pr.RACE_LABELS:
                continue
            used, disagree = set(), []
            for a in race['results']:
                b = next((b for b in brows if wc.same_driver(a['driver'], b['name'])), None)
                if b is None:
                    continue
                used.add(id(b))
                if (a['pos'] or 0) != (b['pos'] or 0):
                    disagree.append((a['driver'], a['pos'], b['pos'] or b['status']))
            missing = [b for b in brows if id(b) not in used]
            if not missing:
                continue
            if disagree:
                report['race skipped: places differ'] += 1
                notes.append((key, 'places differ', disagree[:3], [b['name'] for b in missing]))
                continue
            taken = {x['pos'] for x in race['results'] if x['pos']}
            winner_laps = max((b['laps'] or 0) for b in brows)
            fastest = min((b for b in brows if seconds(b['best'])), key=lambda b: seconds(b['best']), default=None)
            for b in missing:
                if b['pos'] and (b['pos'] <= POINTS_POS or b['pos'] in taken):
                    report['row skipped: points or place taken'] += 1
                    notes.append((key, 'skipped', b['name'], b['pos']))
                    continue
                name = spelled(b['name'], season_names, known)
                ref_row = None
                if ref is not None:
                    rr = next((x for x in ref['rounds'] if x['round'] == r['round']), None)
                    rrace = next((x for x in rr['races'] if x['label'] == race['label']), None) if rr else None
                    ref_row = next((x for x in (rrace or {}).get('results', []) if wc.same_driver(x['driver'], b['name'])), None)
                if ref_row is not None and (ref_row['pos'] or 0) != (b['pos'] or 0):
                    report['row skipped: bundled place differs from book'] += 1
                    notes.append((key, 'bundled place differs', ref_row['driver'], ref_row['pos'], b['pos']))
                    continue
                if ref_row is not None and (ref_row.get('points') or ref_row.get('fl') or ref_row.get('p')):
                    # 2009 gives points to some rows below 10th; copying them would move website totals
                    report['row skipped: bundled row carries points'] += 1
                    notes.append((key, 'bundled row carries points', ref_row['driver'], ref_row['pos'], ref_row['points']))
                    continue
                if ref_row is not None:
                    row = {k: ref_row[k] for k in ROW_KEYS if k in ref_row}
                    row['driver'] = spelled(ref_row['driver'], season_names, [ref_row['driver']])
                else:
                    gap = gap_text(b, winner_laps)
                    if gap is None:
                        report['row skipped: gap unreadable'] += 1
                        notes.append((key, 'gap unreadable', b['name'], b['gap']))
                        continue
                    team = team_of(name, data, r['round'], race['label'])
                    if team is None:
                        near = sorted(printed_team.get(cmp.norm(b['name']), []), key=lambda t: abs(t[0] - order[key]))
                        team = book_team(b['team'] or (near[0][1] if near else ''), data)
                    row = {'pos': b['pos'] or 0, 'no': b['no'], 'driver': name, 'team': team,
                           'laps': b['laps'] or 0, 'time': '', 'gap': gap, 'bestLap': lap_text(b['best']),
                           'points': 0, 'fl': False, 'p': False, 'avgLapSpeed': ''}
                if fastest is b:
                    notes.append((key, 'added row set the fastest lap', name, b['best']))
                adds.append((ri, ji, row))
                report['added ' + ('finisher' if row['pos'] else 'non-finisher')] += 1
                if name not in season_names:
                    report['new driver rows'] += 1
    return adds, report, notes


def aligned_status(races):
    """The book races in padding_rows' form: {(round, label): {norm: {name, status}}}."""
    return {key: {cmp.norm(b['name']): {'name': b['name'], 'status': b['pos'] or b['status'] or 'NC'} for b in rows}
            for key, rows in races.items()}


def stats_plan(before, after, adds, races):
    """driverStats for drivers with added rows. Stored races/dnfs have mixed
    origins (some already counted races the rows lacked), so as in
    padding_rows.py they only take the book's count when the driver's rows now
    agree with the book on every race; otherwise they stay. A driver new to the
    season gets an entry from the added rows, all of which the book prints."""
    touched = {row['driver'] for _, _, row in adds}
    out, odd = pr.stats_changes(before, after, touched, aligned_status(races))
    edits = sorted(out.items())
    have = {e['driver'] for e in before.get('driverStats') or []}
    races_n, dnfs_n = pr.recount(after)
    team = {}
    for _, _, row in adds:
        team.setdefault(row['driver'], row['team'])
    new = [{'driver': d, 'team': team[d], 'races': races_n[d], 'wins': 0, 'podiums': 0, 'poles': 0,
            'dnfs': dnfs_n[d]} for d in team if d not in have]
    return edits, new, [('driverStats kept', d, info) for d, info in odd]


def append_stats(text, new):
    if not new:
        return text
    spans = pr.element_spans(text)
    a, b = spans[('driverStats',)]
    data = json.loads(text)
    n = len(data['driverStats'])
    last_s, last_e = spans[('driverStats', n - 1)]
    line_start = text.rfind('\n', 0, last_s) + 1
    indent = last_s - line_start
    parts = [json.dumps({k: e[k] for k in STAT_KEYS}, indent=2, ensure_ascii=True).replace('\n', '\n' + ' ' * indent)
             for e in new]
    out = text[:last_e] + ''.join(',\n' + ' ' * indent + p for p in parts) + text[last_e:]
    expected = data
    expected['driverStats'] = expected['driverStats'] + new
    assert json.loads(out) == expected, 'driverStats append does not parse to the expected data'
    return out


def main(argv):
    write = '--write' in argv
    years = [int(a) for a in argv if a.isdigit()] or list(YEARS)
    known = all_names()
    for y in years:
        races, book_notes = book_races(y)
        bundled_path, web_path = pr.SEASONS / f'season_{y}.json', pr.RESULTS / f'results{y}.json'
        text = bundled_path.read_text()
        data = json.loads(text)
        adds, report, notes = plan(y, data, races, known)
        rows_text, _, after = sf.apply_text(text, [], adds, ROW_KEYS) if adds else (text, data, data)
        edits, new, snotes = stats_plan(data, after, adds, races)
        print(f'== {y} bundled: {dict(report)} | driverStats edits {len(edits)}, new {[e["driver"] for e in new]}')
        for n in book_notes + notes + snotes:
            print('   ', n)
        new_text = append_stats(sf.apply_text(rows_text, edits, [], ROW_KEYS)[0] if edits else rows_text, new)
        fixed = json.loads(new_text)
        wtext = web_path.read_text()
        wdata = json.loads(wtext)
        wadds, wreport, wnotes = plan(y, wdata, races, known, ref=fixed)
        print(f'   website: {dict(wreport)}')
        for n in wnotes:
            if n[1] != 'added row set the fastest lap':
                print('    ', n)
        if write:
            if new_text != text:
                bundled_path.write_text(new_text)
            if wadds:
                web_path.write_text(sf.apply_text(wtext, [], wadds, ROW_KEYS)[0])


if __name__ == '__main__':
    main(sys.argv[1:])
