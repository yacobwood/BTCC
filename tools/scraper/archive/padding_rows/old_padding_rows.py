"""Fake DNF rows in the 2004-2009 seasons, cut against the TSL books.

padding_rows.py cut these for 2010-2025: archive rows with pos 0 for a
driver who did not take part in that race, which the app drew as a DNF. The
2004-2009 books use the older layouts that missing_rows.py reads, so the
same clean-up runs here with that reader.

A pos 0 row with no points is cut when the race's classification does not
print the driver and nothing else shows the car in that race: not the race's
own pages (result, sector analysis, speed traps, best sectors and lap chart;
the grid does not count, as a car on the grid that never started is not in
the result) and not the race's lap chart or best sectors in the data. A row
is also held back when an unprinted book name could be the same person.
Drivers the classification leaves out but the race's pages show (an
exclusion such as Gordon Shedden at Mondello Park in 2006) keep their row.

driverStats follow padding_rows.py (the book's count only when a driver's
rows now agree with the book on every race). Edits are made in the text and
checked against the expected data before writing. Rows with a place are
left alone.

Usage: BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I old_padding_rows.py [YEAR ...] [--write]
"""
import collections, importlib.util, json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('missing_rows', HERE / 'missing_rows.py')
mr = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(mr)
pr, tsl, wc = mr.pr, mr.tsl, mr.wc

YEARS = range(2004, 2010)
TITLE = re.compile(r"[A-Z0-9 /&().,'-]{6,}")
KIND = re.compile(r"RESULT|CLASSIFICATION|SECTOR|SPEED|LAP ?CHART|GRID|ANALYSIS|STATISTICS")


def race_pages(text):
    """{raceN: folded text of the race's own pages}, without its grid."""
    pages = collections.defaultdict(list)
    cur = None
    for line in text.splitlines():
        s = line.strip()
        if TITLE.fullmatch(s) and ('PRACTICE' in s or 'QUALIFYING' in s):
            cur = None
            continue
        m = re.search(r"\bROUND\s+(\d+)\b", s)
        if m and TITLE.fullmatch(s) and KIND.search(s):
            cur = None if 'GRID' in s else int(m.group(1))
            continue
        if cur is not None:
            pages[cur].append(line)
    return {n: pr._fold('\n'.join(v)) for n, v in pages.items()}


def shows(driver, no, text):
    """The driver's name, or the car number before the surname ("12 TURNER")."""
    if pr.in_raw(driver, text):
        return True
    last = pr._fold(re.sub(r"\s+Jr\.?$", '', driver.strip(), flags=re.I).split()[-1])
    return bool(no) and re.search(r"\b" + str(no) + r"\s+(?:[A-Z]\s+)?" + re.escape(last) + r"\b", text) is not None


def plan(year, data, races, pages):
    """{(round, label): {driver}} rows to cut, plus the rows held back."""
    pad, held = collections.defaultdict(set), []
    for r in data['rounds']:
        for race in r['races']:
            key = (r['round'], race['label'])
            brows = races.get(key)
            text = pages.get(key)
            if brows is None or text is None:
                continue
            matched = set()
            for a in race['results']:
                b = next((b for b in brows if wc.same_driver(a['driver'], b['name'])), None)
                if b is not None:
                    matched.add(id(b))
            unprinted = [b['name'] for b in brows if id(b) not in matched]
            lap = [o for l in race.get('lapChart') or [] for o in l['order']] + list(race.get('bestSectors') or [])
            for a in race['results']:
                if (a.get('pos') or 0) or a.get('points') or any(wc.same_driver(a['driver'], b['name']) for b in brows):
                    continue
                why = []
                if shows(a['driver'], a.get('no'), text):
                    why.append("race's pages")
                if any(o.get('driver') == a['driver'] or (a.get('no') and o.get('no') == a['no']) for o in lap):
                    why.append('lap chart')
                maybe = [u for u in unprinted if pr.could_be(a['driver'], u)]
                if maybe:
                    why.append('could be ' + '/'.join(maybe))
                if why:
                    held.append((key, a['driver'], a.get('laps'), why))
                else:
                    pad[key].add(a['driver'])
    return pad, held


def book_pages(year, data):
    """{(round, label): race pages text}, races paired with the book like book_races."""
    files = dict(tsl.round_files(year))
    out = {}
    for r in data['rounds']:
        if r['round'] not in files:
            continue
        text = tsl.book_text(year, files[r['round']])
        ns = sorted(mr.parse_races(text))
        pages = race_pages(text)
        labels = [x['label'] for x in r['races'] if x['label'] in pr.RACE_LABELS]
        if len(ns) == len(labels):
            for n, label in zip(ns, labels):
                out[(r['round'], label)] = pages.get(n, '')
    return out


def main(argv):
    write = '--write' in argv
    years = [int(a) for a in argv if a.isdigit()] or list(YEARS)
    for y in years:
        races, _ = mr.book_races(y)
        aligned = mr.aligned_status(races)
        for path in (pr.SEASONS / f'season_{y}.json', pr.RESULTS / f'results{y}.json'):
            text = path.read_text()
            data = json.loads(text)
            pad, held = plan(y, data, races, book_pages(y, data))
            new, _, counts, odd, _ = pr.rewrite(text, pad, {}, aligned)
            print(f'== {y} {path.name}: {counts or "nothing to cut"}')
            for h in held:
                print('   held:', h)
            for d, info in odd:
                print('   driverStats kept:', d, info)
            if write and new is not None:
                path.write_text(new)


if __name__ == '__main__':
    main(sys.argv[1:])
