"""Fill the rows the website copies data/results{YEAR}.json lack for 2009-2012,
from the TSL books.

website_copies.py rebuilt 2013-2025 from the bundled seasons. That can't be
done here: the bundled 2009-2012 seasons mix a class classification into the
races (rows such as "P11 5pts" for drivers the book doesn't list in that race)
and carry class points, so their points don't add up to the official
standings. The website copies' points do, for every driver, but they lacked
434 rows (most non-finishers and many finishers outside the points). So the
book is the source here, read in full: place or status, car number, laps,
time, gap and best lap for every driver in each race classification. On the
rows the website copies already hold it agrees with every place and car number
and with all but a few laps, gaps and best laps.

Per race:
- a website row is paired with its book entry by car number (the website
  numbers already follow the books, see car_numbers.py), else by name
- a website row with 0 points whose place differs from the book's takes the
  book's place and gap, when that place doesn't score (2009 R2 Race 3 was
  AMENDED: Martin Johnson P13, Martyn Bell P14; 2011 R9 Race 3 skipped P11,
  so five drivers sat a place low)
- a paired website row with no team takes one as below. One with no laps,
  gap or best lap that has the book's result takes the book's timings (rows
  missing_rows.py adds are in the archive's style, without them), so running
  this before or after it gives the same copy.
- a book entry with no website row is added: book place (outside the points)
  or status, book car number, laps, gap and best lap, 0 points (the website's
  totals already match the standings, so nothing missing can score). The name
  is the driver's spelling elsewhere in the website copy else in the bundled
  season. The team is theirs that round else that season, else the entrant
  the book prints (four 2009 drivers have no team in either copy). A
  misprinted name takes the driver the car number belongs to.
- everything else stays: website rows are never dropped (2012 R1 Race 3 Nick
  Foster, who retired before the red flag, is listed; non_starters.py removed
  the 0-lap rows of drivers who never started) and entries the parser can't
  read are listed, not added.
Before writing it checks every driver's race points still add up to the
official standings and no race repeats a driver or a place. Car numbers must
stay unique with a team on every row. An added driver keeps the car number
the bundled season gives them in that race. The text must re-parse to the
expected data. Re-running changes nothing.

Usage: BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I website_copies_fill.py YEAR... [--write]
"""
import collections, importlib.util, json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('website_copies', HERE / 'website_copies.py')
wc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wc)
pr, cmp = wc.pr, wc.cmp
tsl = pr.tsl

YEARS = (2009, 2010, 2011, 2012)
# lowest place that scores in a race: top 10 in 2009-2011, top 15 from 2012
SCORING = {2009: 10, 2010: 10, 2011: 10, 2012: 15}
# a classification line starts with the place or status, then the car number
POS = re.compile(r"^\s*(\d{1,2}|DNF|DNC|NC|DSQ|DNS|EXC|RET|DQ|EX|NS)\s+(\d{1,3})(?=\s|$)")
# LAPS TIME [GAP [DIFF]] MPH BEST [ON]
TIMED = re.compile(r"(?<!\S)(\d{1,3})\s+(\d{1,2}:\d{2}\.\d{3})((?:\s+\S+)*)\s*$")
ZERO = re.compile(r"(?<!\S)(\d{1,3})\s*$")  # a car that did no timed lap prints laps only
LAP = re.compile(r"^(?:\d{1,2}:)?\d{2}\.\d{3}$")
SPEED = re.compile(r"^\d{2,3}\.\d{2}$")
LAPS_GAP = re.compile(r"^(\d+)\s+laps?$", re.I)
STATUS = {'DSQ': 'DQ', 'EXC': 'EX', 'RET': 'DNF', 'NS': 'DNS', 'DNC': 'NC'}
# "POS NO CL NAME NAT ENTRY" layout (2009 R10 Race 3): the name, then the
# nationality in its own column, then the entry after a single space
ALT_ROW = re.compile(r"^\s*\S+\s+\d+\s+(?:[A-Z]\d?\s+)?(?P<name>[A-Z]\S*(?: \S+)+?)\s{2,}[A-Z]{3}\s")


def clean_name(name):
    """Drop the initial some books repeat before the surname: "Jeff J SMITH"."""
    return re.sub(r"^(\S+) ([A-Z]) (?=\S)", lambda m: m.group(1) + ' ' if cmp.norm(m.group(1))[:1] == m.group(2).lower() else m.group(0), name)


def parse_data(rest):
    """(gap, best) from the text after the race time."""
    toks = rest.split()
    if len(toks) >= 2 and toks[-1].isdigit() and LAP.match(toks[-2]):
        toks = toks[:-1]  # ON: the lap the best lap was set on
    best = toks[-1] if toks and LAP.match(toks[-1]) else ''
    mid = toks[:-1] if best else toks
    if mid and SPEED.match(mid[-1]):
        mid = mid[:-1]
    if len(mid) >= 2 and re.match(r"^laps?$", mid[1], re.I):
        return f'{mid[0]} {mid[1]}', best
    return (mid[0] if mid else ''), best


def blocks(text):
    """{raceN: [printing, ...]}: the lines of each race classification, one
    list per printing (continuation pages and AMENDED reprints)."""
    out = collections.defaultdict(list)
    cur = None
    for line in text.splitlines():
        h = tsl.RACE_HEAD.match(line)
        if h:
            cur = int(h.group(1))
            out[cur].append([])
            continue
        if tsl.OTHER_HEAD.search(line) or (cur is not None and pr.SUB_HEAD.match(line)
                                           and 'FASTEST' in line):
            cur = None
            continue
        if cur is not None:
            out[cur][-1].append(line)
    return out


def read_data(L, ks, cols):
    """laps, time, gap, best from the first of lines ks that carries them."""
    for k in ks:
        t = TIMED.search(L[k][cols.get(k, 0):])
        if t:
            gap, best = parse_data(t.group(3))
            return {'laps': int(t.group(1)), 'time': t.group(2), 'gap': gap, 'best': best}
    for k in ks[:2]:
        z = ZERO.search(L[k][cols.get(k, 0):])
        if z:
            return {'laps': int(z.group(1)), 'time': '', 'gap': '', 'best': ''}
    return {'laps': None, 'time': '', 'gap': '', 'best': ''}


def parse_printing(L):
    """{carNo: entry} for one printing. A driver's place line, name line and
    timing line are the same line or next to each other; the name may be
    missing (a misprint such as "Alex MacDOWELL" without "(GBR)"), then the
    entry still holds its place and number."""
    alt = any(pr.ALT_HEADER.search(l) for l in L)
    pos = {j: m for j, m in ((j, POS.match(l)) for j, l in enumerate(L)) if m}
    names = {i: d for i, d in ((i, tsl.driver_on(l)) for i, l in enumerate(L)) if d}
    owner, used = {}, set()
    for i, (name, col) in names.items():
        if i in pos:
            j = i
        else:
            cand = [j for j in (i + 1, i - 1) if j in pos and j not in names and j not in used]
            cand.sort(key=lambda j: (not TIMED.search(L[j]), j != i + 1))
            j = cand[0] if cand else None
        if j is not None:
            used.add(j)
            owner[j] = (name, i, col)
    out = {}
    for j, m in pos.items():
        st = int(m.group(1)) if m.group(1).isdigit() else STATUS.get(m.group(1), m.group(1))
        name, ks, cols = None, [j], {j: m.end()}
        if j in owner:
            name, i, col = owner[j]
            if i != j:
                ks.append(i)
            cols[i] = col
            ks += [k for k in (i + 1, i - 1) if 0 <= k < len(L) and k not in ks
                   and k not in names and k not in pos]
        elif alt:
            a = ALT_ROW.match(L[j])
            if a:
                name = re.sub(r"(\s*\([A-Z]{1,2}\))+$", '', a.group('name')).strip()
        out[int(m.group(2))] = {'name': name and clean_name(name), 'status': st, 'no': int(m.group(2)), **read_data(L, ks, cols)}
    return out


def book_races(year):
    """{(round, raceLabel): [entry]} for the races the books cover."""
    out, notes = {}, []
    season = json.load(open(pr.SEASONS / f'season_{year}.json'))
    files = dict(tsl.round_files(year))
    for r in season['rounds']:
        if r['round'] not in files:
            continue
        b = blocks(tsl.book_text(year, files[r['round']]))
        races = [x for x in r['races'] if x.get('label') in pr.RACE_LABELS]
        if len(b) != len(races):
            notes.append(f"R{r['round']}: {len(b)} book races vs {len(races)}")
            continue
        for race, n in zip(races, sorted(b)):
            merged = {}
            for printing in b[n]:
                merged.update(parse_printing(printing))  # the last printing wins
            out[(r['round'], race['label'])] = list(merged.values())
    return out, notes


def fmt_gap(e, leader_laps):
    """Website style: '+5.783', '+105.748' for a gap over a minute, '+1 Lap',
    '+3 Laps'; a car with no gap printed is the leader laps behind."""
    g = e['gap']
    m = LAPS_GAP.match(g)
    if m:
        n = int(m.group(1))
        return f"+{n} Lap{'s' if n != 1 else ''}"
    m = re.match(r"^(\d+):(\d{2}\.\d{3})$", g)
    if m:
        return f"+{int(m.group(1)) * 60 + float(m.group(2)):.3f}"
    if re.match(r"^\d+\.\d{3}$", g):
        return '+' + g
    if e['laps'] is not None and leader_laps and e['laps'] < leader_laps:
        n = leader_laps - e['laps']
        return f"+{n} Lap{'s' if n != 1 else ''}"
    return ''


def lap_text(best, minutes):
    """Some races write a sub-minute lap "0:49.468"; added laps follow the race."""
    return ('0:' if minutes and re.match(r"^\d{2}\.\d{3}$", best) else '') + best


def same(a, b):
    return wc.same_driver(a, b) or bool(pr.match(a, {cmp.norm(b): {'name': b}}))


def pair(entries, wrows):
    """{website index: entry}: by car number when the book name doesn't
    contradict it, else by name."""
    out, taken = {}, set()
    by_no = {e['no']: e for e in entries}
    for j, w in enumerate(wrows):
        e = by_no.get(w.get('no'))
        if e and (e['name'] is None or same(w['driver'], e['name'])):
            out[j] = e
            taken.add(e['no'])
    for j, w in enumerate(wrows):
        if j in out:
            continue
        e = next((e for e in entries if e['no'] not in taken and e['name'] and same(w['driver'], e['name'])), None)
        if e:
            out[j] = e
            taken.add(e['no'])
    return out


class Season:
    """Spelling, team and car number of each driver in the two copies."""

    def __init__(self, web, season):
        self.names, self.teams, self.nos = [], {}, {}
        for copy in (web, season):
            for r in copy['rounds']:
                for race in r['races']:
                    for x in race['results']:
                        if x['driver'] not in self.names:
                            self.names.append(x['driver'])
                        if x.get('team'):
                            self.teams.setdefault((r['round'], x['driver']), x['team'])
                            self.teams.setdefault((None, x['driver']), x['team'])
        # Standings entrants with no race row in either copy come last, so
        # the race-row spellings still match first (2011 John Thorne joined
        # the table from the official standings on 2026-12-20).
        for d in season.get('drivers', []):
            if d['name'] not in self.names:
                self.names.append(d['name'])
            if d.get('team'):
                self.teams.setdefault((None, d['name']), d['team'])
        self.by_no = {}
        for r in web['rounds']:  # a car keeps its driver through a round
            for race in r['races']:
                for x in race['results']:
                    self.by_no.setdefault((r['round'], None, x.get('no')), x['driver'])
        for r in season['rounds']:
            for race in r['races']:
                for x in race['results']:
                    self.nos[(r['round'], race['label'], cmp.norm(x['driver']))] = x.get('no')
                    self.by_no[(r['round'], race['label'], x.get('no'))] = x['driver']

        self.book_teams = {}  # the entrant the book prints, for drivers neither copy gives a team

    def read_book_teams(self, year):
        files = dict(tsl.round_files(year))
        for rn, pdf in files.items():
            for rows in tsl.parse_book(tsl.book_text(year, pdf)).values():
                for name, _, team in rows:
                    if team:
                        self.book_teams.setdefault((rn, cmp.norm(name)), team)
                        self.book_teams.setdefault((None, cmp.norm(name)), team)

    def name(self, book_name):
        return next((n for n in self.names if same(n, book_name)), None)

    def team(self, rn, driver, book_name):
        return (self.teams.get((rn, driver)) or self.teams.get((None, driver))
                or self.book_teams.get((rn, cmp.norm(book_name)))
                or self.book_teams.get((None, cmp.norm(book_name))) or '')


def fill_race(year, rn, label, entries, wrows, seas, report, notes):
    out = [dict(w) for w in wrows]
    paired = pair(entries, out)
    leader = next((e['laps'] for e in entries if e['status'] == 1), None)
    minutes = any((w.get('bestLap') or '').startswith('0:') for w in wrows)
    where = f'R{rn} {label}'
    for j, e in paired.items():
        w = out[j]
        if isinstance(e['status'], int) and (w.get('pos') or 0) != e['status']:
            if (w.get('points') or 0) or e['status'] <= SCORING[year]:
                notes.append(f"{where} {w['driver']}: website P{w.get('pos') or 0}, book P{e['status']} (scores, kept)")
                continue
            w['pos'] = e['status']
            w['gap'] = fmt_gap(e, leader) or w.get('gap', '')
            report['website place set to the book place'] += 1
    for j, e in paired.items():
        w = out[j]
        if not w.get('team'):
            team = seas.team(rn, w['driver'], e['name'] or w['driver'])
            if team:
                w['team'] = team
                report['website team filled'] += 1
        # a row added without timings (missing_rows.py writes the archive's
        # style, laps 0) takes the book's when the book has the same result
        same_result = (w.get('pos') or 0) == (e['status'] if isinstance(e['status'], int) else 0)
        blank = not w.get('laps') and not w.get('bestLap') and not w.get('gap')
        if same_result and blank and not (w.get('points') or 0) and e['laps'] is not None:
            w.update(laps=e['laps'], gap=fmt_gap(e, leader), bestLap=lap_text(e['best'], minutes))
            report['website timings filled'] += 1
    for j, w in enumerate(out):
        if j not in paired:
            notes.append(f"{where} {w['driver']} #{w.get('no')}: website row the book doesn't print (kept)")
    taken = {e['no'] for e in paired.values()}
    for e in entries:
        if e['no'] in taken:
            continue
        st = e['status']
        if not e['name']:
            # a misprinted name ("Alex MacDOWELL" without "(GBR)"): the car
            # number's driver in that race (bundled) or round (website), both
            # set from the books by car_numbers.py
            e = dict(e, name=seas.by_no.get((rn, label, e['no'])) or seas.by_no.get((rn, None, e['no'])))
            if not e['name']:
                notes.append(f"{where} #{e['no']} {st}: book line without a readable name (not added)")
                continue
            notes.append(f"{where} #{e['no']} {st}: name from the car number, {e['name']}")
        if e['laps'] is None:
            notes.append(f"{where} {e['name']} {st}: book timing unreadable (not added)")
            continue
        if isinstance(st, int) and st <= SCORING[year]:
            notes.append(f"{where} {e['name']}: book P{st} scores but the website lacks it (not added)")
            continue
        driver = seas.name(e['name'])
        if not driver:
            notes.append(f"{where} {e['name']}: in neither copy of the season (not added)")
            continue
        bundled_no = seas.nos.get((rn, label, cmp.norm(driver)))
        if bundled_no and bundled_no != e['no']:
            notes.append(f"{where} {driver}: book #{e['no']}, bundled #{bundled_no} (not added)")
            continue
        row = {'pos': st if isinstance(st, int) else 0, 'no': e['no'], 'driver': driver,
               'team': seas.team(rn, driver, e['name']), 'laps': e['laps'],
               'time': e['time'] if st == 1 else '', 'gap': fmt_gap(e, leader),
               'bestLap': lap_text(e['best'], minutes),
               'points': 0, 'fl': False, 'p': False}
        if row['team'] and not seas.teams.get((None, driver)):
            notes.append(f"{where} {driver}: team from the book's entry, {row['team']!r}")
        out.append(row)
        report['added (finisher)' if row['pos'] else 'added (non-finisher)'] += 1
    order = {e['no']: k for k, e in enumerate(entries)}  # the book's printed order
    classified = sorted([x for x in out if x.get('pos')], key=lambda x: x['pos'])
    rest = [x for x in out if not x.get('pos')]
    rest.sort(key=lambda x: order.get(x.get('no'), len(order)))  # book order; stable for the rest
    return classified + rest


def check(year, web, season):
    """Problems that would block a write."""
    bad = []
    official = {cmp.norm(d.get('name') or d.get('driver') or ''): d.get('points') or 0 for d in season['drivers']}
    totals = collections.Counter()
    for r in web['rounds']:
        for race in r['races']:
            if race.get('label') not in pr.RACE_LABELS:
                continue
            rows = race['results']
            places = [x['pos'] for x in rows if x.get('pos')]
            nos = [x.get('no') for x in rows]
            if len(set(places)) != len(places):
                bad.append(f'R{r["round"]} {race["label"]}: repeated place')
            if not all(nos) or len(set(nos)) != len(nos):
                bad.append(f'R{r["round"]} {race["label"]}: car number missing or repeated')
            names = [x['driver'] for x in rows]
            if any(wc.same_driver(a, b) for i, a in enumerate(names) for b in names[:i]):
                bad.append(f'R{r["round"]} {race["label"]}: repeated driver')
            if any(not x.get('team') for x in rows):
                bad.append(f'R{r["round"]} {race["label"]}: row without a team')
            for x in rows:
                totals[cmp.norm(x['driver'])] += x.get('points') or 0
    for k, v in official.items():
        got = sum(t for name, t in totals.items() if name == k or wc.same_driver(name, k))
        if got != v:
            bad.append(f'{k}: race points {got} vs official {v}')
    return bad


def fill(year):
    season = json.load(open(pr.SEASONS / f'season_{year}.json'))
    path = pr.RESULTS / f'results{year}.json'
    text = path.read_text()
    web = json.loads(text)
    books, notes = book_races(year)
    seas = Season(web, season)
    seas.read_book_teams(year)
    expected = json.loads(text)
    report, plans = collections.Counter(), []
    for ri, r in enumerate(web['rounds']):
        for ji, race in enumerate(r['races']):
            entries = books.get((r['round'], race['label']))
            if entries is None or race['label'] not in pr.RACE_LABELS:
                continue
            new = fill_race(year, r['round'], race['label'], entries, race['results'], seas, report, notes)
            if new != race['results']:
                plans.append((ri, ji, new))
                expected['rounds'][ri]['races'][ji]['results'] = new
    bad = check(year, expected, season)
    if bad:
        raise SystemExit(f'{path.name}: not written, checks failed:\n  ' + '\n  '.join(bad))
    if not plans:
        return None, report, notes
    spans = pr.element_spans(text)
    new_text = text
    for ri, ji, rows in sorted(plans, key=lambda p: spans[('rounds', p[0], 'races', p[1], 'results')][0], reverse=True):
        path_ = ('rounds', ri, 'races', ji, 'results')
        a, b = spans[path_]
        old_rows = web['rounds'][ri]['races'][ji]['results']
        old_text = {json.dumps(x, sort_keys=True): new_text[spans[path_ + (k,)][0]:spans[path_ + (k,)][1]]
                    for k, x in enumerate(old_rows)}
        line_start = new_text.rfind('\n', 0, a) + 1
        base = len(new_text[line_start:a]) - len(new_text[line_start:a].lstrip(' '))
        indent = base + 2
        parts = [old_text.get(json.dumps(x, sort_keys=True)) or wc.dump_row(x, indent) for x in rows]
        new_text = new_text[:a] + '[\n' + ' ' * indent + (',\n' + ' ' * indent).join(parts) + '\n' + ' ' * base + ']' + new_text[b:]
    assert json.loads(new_text) == expected, f'{path.name}: rewritten text does not parse to the expected data'
    return new_text, report, notes


def main(argv):
    write = '--write' in argv
    for y in [int(a) for a in argv if a.isdigit()] or YEARS:
        new, report, notes = fill(y)
        print(f'== {y} results{y}.json: {dict(sorted(report.items()))}')
        for n in notes:
            print('  ', n)
        if write and new is not None:
            (pr.RESULTS / f'results{y}.json').write_text(new)


if __name__ == '__main__':
    main(sys.argv[1:])
