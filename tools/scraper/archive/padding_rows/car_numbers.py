"""Car numbers in the 2004-2012 seasons (src/assets/data/season_YEAR.json and the
website copies data/results{YEAR}.json), from the TSL books.

Most archive rows before 2013 carry the right number. The rest hold 0 (2009
had 111 such rows) or another car's number: John George ran all of 2011 on
Gordon Shedden's #52 instead of #28 and Anthony Reid took Colin Turkington's
#4 in 2009. The lap charts and best sector tables name each car from the
result rows by number, so they show "Car 28" or the wrong driver wherever a
result number is off.

The book prints the car number straight before the driver's name in the entry
list, grid, classifications and speed traps. For each round the most common
number in front of a driver's name is that driver's number for the round,
when it appears at least MIN_HITS times and DOMINANCE times as often as the
next value. Two drivers given one number in a round both count as unknown.

1. Result rows take the round's book number. A row whose driver that book
   never prints (archive rows for races the driver did not run) keeps its
   number when no other car holds it in the round and it is neither 0 nor a
   number the book gives the driver nowhere that season. Otherwise it takes
   the driver's number from the rest of the season when the book gives one
   value there.
2. Lap chart and best sector entries are named from the round's book numbers
   for every driver of the season, with the team of the driver's nearest
   result row. A number the book does not tie to a season driver keeps its
   entry as it is.

Edits are made in the text (unchanged values keep their bytes) and the
result is re-parsed and checked against the expected data before writing.

Usage: BTCC_BOOKS=".../Post Race Docs/Full timings" python3 -I car_numbers.py 2004 ... 2012 [--write]
"""
import collections, importlib.util, json, re, sys
from pathlib import Path

HERE = Path(__file__).resolve().parent
_spec = importlib.util.spec_from_file_location('website_copies', HERE / 'website_copies.py')
wc = importlib.util.module_from_spec(_spec)
_spec.loader.exec_module(wc)
pr, cmp, tsl = wc.pr, wc.cmp, wc.tsl

YEARS = range(2004, 2013)
MIN_HITS = 3
DOMINANCE = 3
# Names the book prints another way (normalised archive name -> book name).
BOOK_NAMES = {'arontaylorsmith': ['Aron Smith']}  # raced as "Aron SMITH" before 2014

_text = {}


def book_text(year, rn):
    files = dict(tsl.round_files(year))
    if rn not in files:
        return None
    if (year, rn) not in _text:
        _text[(year, rn)] = pr._fold(tsl.book_text(year, files[rn]))
    return _text[(year, rn)]


def name_patterns(driver):
    """Regex bodies for the ways the book prints a driver: first name (first two
    letters, for Rob/Robert or Ollie/Oliver) and surname, initial and surname
    ("C BUTLER-HENDERSON" in 2004), plus BOOK_NAMES."""
    out = []
    for name in [driver] + BOOK_NAMES.get(cmp.norm(driver), []):
        parts = re.sub(r"\s+Jr\.?$", '', name.strip(), flags=re.I).split()
        first, last = pr._fold(parts[0]), re.escape(pr._fold(parts[-1]))
        out.append(re.escape(first[:2]) + r"[A-Z'.-]*\s+(?:[A-Z]\.?\s+)?" + last)
        out.append(re.escape(first[0]) + r"\.?\s+" + last)
    return out


def book_counts(year, rn, driver):
    """Counter of the numbers printed straight before the driver's name in the
    round's book (an optional class mark such as "I" may sit between)."""
    text = book_text(year, rn)
    if text is None:
        return None
    found = collections.Counter()
    for body in name_patterns(driver):
        found.update(int(m) for m in re.findall(r"\b(\d{1,4})\s+(?:[A-Z]{1,2}\s+)?" + body + r"\b", text))
    return found


def clear_number(counts):
    if not counts:
        return None
    top = counts.most_common(2)
    n, c = top[0]
    second = top[1][1] if len(top) > 1 else 0
    return n if c >= MIN_HITS and c >= DOMINANCE * second else None


def round_numbers(year, rn, drivers):
    """{driver: book number} for the round, None where unclear or shared."""
    got = {d: clear_number(book_counts(year, rn, d)) for d in drivers}
    holders = collections.defaultdict(set)
    for d, n in got.items():
        if n is not None:
            holders[n].add(d)
    for n, ds in holders.items():
        if len(ds) > 1 and not all(cmp.same_person(a, b) for a in ds for b in ds):
            for d in ds:
                got[d] = None
    return got


def season_drivers(data):
    names = []
    for r in data['rounds']:
        for race in r['races']:
            for x in race['results']:
                if x['driver'] not in names:
                    names.append(x['driver'])
    return names


def plan_results(year, data):
    """Value edits [(path, value)] for result-row numbers, plus a report."""
    drivers = season_drivers(data)
    book = {}  # (round, driver) -> number
    for r in data['rounds']:
        for d, n in round_numbers(year, r['round'], drivers).items():
            book[(r['round'], d)] = n
    season_no, season_all = {}, {}
    for d in drivers:
        vals = {n for (rn, dd), n in book.items() if dd == d and n is not None}
        season_all[d] = set(vals)
        season_no[d] = vals.pop() if len(vals) == 1 else None
    edits, report = [], collections.Counter()
    notes = []
    for ri, r in enumerate(data['rounds']):
        # every number the round's book gives a season driver, raced here or not
        confirmed = {n: d for (rn, d), n in book.items() if rn == r['round'] and n is not None}
        for ji, race in enumerate(r['races']):
            for k, x in enumerate(race['results']):
                old = x.get('no')
                n = book.get((r['round'], x['driver']))
                why = 'book'
                clash = never = False
                if n is None:
                    clash = old in confirmed and confirmed[old] != x['driver']
                    never = bool(season_all[x['driver']]) and old not in season_all[x['driver']]
                    if (not old or clash or never) and season_no.get(x['driver']) is not None \
                            and season_no[x['driver']] not in confirmed:
                        n, why = season_no[x['driver']], 'season'
                if n is None:
                    if not old or clash or never:
                        report['left: unknown'] += 1
                        notes.append((r['round'], race['label'], x['driver'], old))
                    continue
                if n != old:
                    assert 'no' in x, (year, r['round'], race['label'], x['driver'])
                    edits.append((('rounds', ri, 'races', ji, 'results', k, 'no'), n))
                    report[f'{why}: ' + ('filled' if not old else 'changed')] += 1
    return edits, report, notes, book


def is_placeholder(name):
    return bool(re.fullmatch(r'Car \d+', name or ''))


def result_rows(data):
    rows_by = collections.defaultdict(list)  # driver -> [(round, label, team)]
    for r in data['rounds']:
        for race in r['races']:
            for x in race['results']:
                rows_by[x['driver']].append((r['round'], race['label'], x.get('team', '')))
    return rows_by


def plan_names(data, holders, spelling, ref):
    """Value edits naming lap chart and best sector entries from the round's book
    holders ({round: {number: bundled driver name}}). spelling maps a bundled
    name to this copy's spelling. Team: the driver's nearest result row (same
    race first) in this copy and then in the bundled copy ref (the website
    copies lack many rows)."""
    own, bundled_rows = result_rows(data), result_rows(ref)

    def team_for(d, b, rn, label):
        return team_in(own.get(d), rn, label) or team_in(bundled_rows.get(b), rn, label)

    def team_in(rows, rn, label):
        if not rows:
            return None
        for want in ((lambda a, b: a == rn and b == label), (lambda a, b: a == rn)):
            hit = [t for a, b, t in rows if want(a, b)]
            if hit:
                return hit[0]
        return min(rows, key=lambda t: (abs(t[0] - rn), t[0]))[2]

    edits, report, changes = [], collections.Counter(), collections.Counter()
    for ri, r in enumerate(data['rounds']):
        held = holders.get(r['round'], {})
        for ji, race in enumerate(r['races']):
            entries = []
            for li, lap in enumerate(race.get('lapChart') or []):
                for oi, o in enumerate(lap['order']):
                    entries.append((('rounds', ri, 'races', ji, 'lapChart', li, 'order', oi), o))
            for bi, o in enumerate(race.get('bestSectors') or []):
                entries.append((('rounds', ri, 'races', ji, 'bestSectors', bi), o))
            for path, o in entries:
                bundled = held.get(o['no'])
                if bundled is None:
                    report['no book holder: kept'] += 1
                    continue
                d = spelling.get(bundled, bundled)
                team = team_for(d, bundled, r['round'], race['label'])
                if team is None:
                    report['holder has no result row: kept'] += 1
                    continue
                cur = o.get('driver', '')
                if cur == d and (o.get('team') or '') == team:
                    report['same'] += 1
                    continue
                if cur == d and not is_placeholder(cur):
                    report['same driver, team kept'] += 1
                    continue
                kind = 'placeholder named' if is_placeholder(cur) else 'renamed'
                report[kind] += 1
                changes[(r['round'], o['no'], cur, d)] += 1
                edits.append((path + ('driver',), d))
                if 'team' in o and o.get('team') != team:
                    edits.append((path + ('team',), team))
    return edits, report, changes


def round_holders(book):
    holders = collections.defaultdict(dict)
    for (rn, d), n in book.items():
        if n is not None:
            holders[rn][n] = d
    return holders


def copy_spelling(bundled, data):
    """Bundled driver name -> the spelling this copy uses for the same driver."""
    names = season_drivers(data)
    out = {}
    for b in season_drivers(bundled):
        if b in names:
            continue
        match = [n for n in names if wc.same_driver(b, n)]
        if len(match) == 1:
            out[b] = match[0]
    return out


def apply_edits(text, edits):
    expected = json.loads(text)
    for p, v in edits:
        node = expected
        for k in p[:-1]:
            node = node[k]
        node[p[-1]] = v
    spans = pr.element_spans(text)
    new = text
    for p, v in sorted(edits, key=lambda e: spans[e[0]][0], reverse=True):
        s, e = spans[p]
        new = new[:s] + json.dumps(v, ensure_ascii=True) + new[e:]
    assert json.loads(new) == expected, 'rewritten text does not parse to the expected data'
    return new


def main(argv):
    write = '--write' in argv
    years = [int(a) for a in argv if a.isdigit()] or list(YEARS)
    for y in years:
        bundled_path = pr.SEASONS / f'season_{y}.json'
        bundled = json.loads(bundled_path.read_text())
        holders = None
        for label, path in (('bundled', bundled_path), ('website', pr.RESULTS / f'results{y}.json')):
            text = path.read_text()
            data = json.loads(text)
            edits, report, notes, book = plan_results(y, data)
            if holders is None:
                holders = round_holders(book)
            spelling = {} if label == 'bundled' else copy_spelling(bundled, data)
            name_edits, name_report, changes = plan_names(data, holders, spelling, bundled)
            print(f'== {y} {label}: numbers {dict(report)} | names {dict(name_report)}')
            for n in notes:
                print('   number left:', n)
            for (rn, no, cur, new), c in sorted(changes.items()):
                print(f'   R{rn} #{no}: {cur} -> {new} ({c})')
            if write and (edits or name_edits):
                path.write_text(apply_edits(text, edits + name_edits))


if __name__ == '__main__':
    main(sys.argv[1:])
