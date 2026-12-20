"""Extract per-race (driver, car number, entrant) from local TSL book PDFs.

Step 1 of 3. Usage: python3 -I tsl_entrants.py YEAR [YEAR...]  -> $TMPDIR/btcc-entrant-names/entrants/entrants_YEAR.json
Needs pdftotext (poppler) and the local Post Race Docs archive. 2010+ only: the
2004-2009 books are MST timing and print no entrant column.
Reads only the race classifications ("ROUND N - CLASSIFICATION", incl. AMENDED).
"""
import json, os, re, subprocess, sys, collections, tempfile
from pathlib import Path

REPO = Path(__file__).resolve().parents[4]
WORK = Path(tempfile.gettempdir()) / 'btcc-entrant-names'  # pdftotext output + per-season maps
# local only (gitignored); set BTCC_BOOKS when running from a worktree
BOOKS = Path(os.environ.get('BTCC_BOOKS') or REPO / 'Post Race Docs' / 'Full timings')
TXT = WORK / 'txt'
OUT = WORK / 'entrants'
TXT.mkdir(parents=True, exist_ok=True)
OUT.mkdir(parents=True, exist_ok=True)

RACE_HEAD = re.compile(r"^\s*ROUND (\d+)\b(?!.*FASTEST).*CLASSIFICATION", re.I)
OTHER_HEAD = re.compile(r"CLASSIFICATION|SECTOR ANALYSIS|BEST SPEEDS|LAP CHART|WEATHER|STATISTICS|BEST SECTORS|LAP ANALYSIS", re.I)
NAT = re.compile(r"\(([A-Z]{3})\)")
POS_TOKEN = re.compile(r"^(\d+|NC|DNF|DNS|DSQ|DQ|EXC|RET|NS|EX)$", re.I)


def book_text(year, pdf):
    t = TXT / f"{year}-{pdf.stem}.txt"
    if not t.exists():
        subprocess.run(['pdftotext', '-layout', str(pdf), str(t)], check=True)
    return t.read_text()


def driver_on(line):
    """(name, start_col) if the line carries a 'First SURNAME (NAT)' cell."""
    m = NAT.search(line)
    if not m:
        return None
    before = line[:m.start()].rstrip()
    # name = text after the last 2+ space gap (names only contain single spaces)
    gap = [g.end() for g in re.finditer(r"\s{2,}", before)]
    start = gap[-1] if gap else len(before) - len(before.lstrip())
    name = before[start:].strip()
    # rookie/guest markers printed between name and nationality: "Ashley SUTTON (R)"
    name = re.sub(r"(\s*\([A-Z]{1,2}\))+$", '', name).strip()
    if not re.search(r"[A-Z]{2}", name):
        return None
    return name, start


def cell_at(line, col):
    """Text starting at col (+-1, preceded by a space) up to the next 2+ space gap."""
    for k in (col, col - 1, col + 1):
        if 0 <= k < len(line) and line[k] != ' ' and (k == 0 or line[k - 1] == ' '):
            return re.split(r"\s{2,}", line[k:])[0].strip()
    return ''


def car_no(line, col):
    toks = re.findall(r"\S+", line[:max(0, col - 1)])
    toks = [t.rstrip('*') for t in toks]
    if not toks:
        return None
    ints = [t for t in toks if t.isdigit()]
    if not ints:
        return None
    if POS_TOKEN.match(toks[0]) and not toks[0].isdigit():
        return int(ints[0])  # "NC 31 I ..." -> first int is the car
    return int(ints[1]) if len(ints) >= 2 else None


def parse_book(text):
    """Return {raceN: [(name, no, team)]} for race classifications only."""
    lines = text.splitlines()
    races = {}
    cur = None
    for i, line in enumerate(lines):
        h = RACE_HEAD.match(line)
        if h:
            cur = int(h.group(1))
            races[cur] = []  # a later AMENDED block replaces the earlier one
            continue
        if OTHER_HEAD.search(line):
            cur = None
            continue
        if cur is None:
            continue
        d = driver_on(line)
        if not d:
            continue
        name, col = d
        team, no = None, car_no(line, col)
        for j in range(i + 1, min(i + 4, len(lines))):
            nxt = lines[j]
            if driver_on(nxt):
                break
            if no is None:
                no = car_no(nxt, col)
            c = cell_at(nxt, col)
            if not c or c.isdigit():
                continue
            team = re.sub(r"\s*\*+$", '', c).strip()
            break
        races[cur].append((name, no, team))
    return races


def round_files(year):
    out = []
    for p in (BOOKS / str(year)).glob('*.pdf'):
        m = re.match(r"(\d+)\s", p.name)
        if m:
            out.append((int(m.group(1)), p))
    return sorted(out)


def main(years):
    for y in years:
        out = {}
        for rnd, pdf in round_files(y):
            races = parse_book(book_text(y, pdf))
            out[rnd] = {'file': pdf.name, 'races': {str(n): rows for n, rows in sorted(races.items())}}
        (OUT / f'entrants_{y}.json').write_text(json.dumps(out, indent=1, ensure_ascii=False))
        summ = {r: [len(v) for v in d['races'].values()] for r, d in out.items()}
        missing = sum(1 for d in out.values() for v in d['races'].values() for row in v if not row[2])
        print(y, summ, 'rows without team:', missing)


if __name__ == '__main__':
    main([int(a) for a in sys.argv[1:]])
