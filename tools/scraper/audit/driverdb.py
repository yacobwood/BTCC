"""S5: DriverDB season standings, 1987-2026.

https://www.driverdb.com/championships/british-touring-car-championship/{year}/standings
embeds every classified driver's season record in the page's Next.js data
("initialStandingsWithType"): position, points, events, wins, podiums,
poles, fastest laps, plus the driver's date and place of birth. robots.txt
allows these pages (only /api/ is disallowed). 2 s between requests.

DriverDB counts its own way (see the report's definitions): 2026 events
include the Qualifying Races, and some seasons count a pole for every race.

Writes docs/driver-stats-audit/sources/driverdb.json.
"""
from __future__ import annotations

import json
import re
import sys

from common import SRC, TODAY, fetch, save_json

URL = "https://www.driverdb.com/championships/british-touring-car-championship/{y}/standings"


def flight_blob(html):
    chunks = re.findall(r'self\.__next_f\.push\(\[1,"(.*?)"\]\)</script>', html, re.S)
    out = []
    for c in chunks:
        try:
            out.append(json.loads('"' + c + '"'))
        except json.JSONDecodeError:
            pass
    return "".join(out)


def json_array_after(blob, marker):
    i = blob.find(marker)
    if i < 0:
        return None
    j = blob.find("[", i)
    depth, k = 0, j
    in_str = esc = False
    while k < len(blob):
        ch = blob[k]
        if in_str:
            if esc:
                esc = False
            elif ch == "\\":
                esc = True
            elif ch == '"':
                in_str = False
        else:
            if ch == '"':
                in_str = True
            elif ch == "[":
                depth += 1
            elif ch == "]":
                depth -= 1
                if depth == 0:
                    return json.loads(blob[j:k + 1])
        k += 1
    return None


def parse(html):
    blob = flight_blob(html)
    data = json_array_after(blob, '"initialStandingsWithType":{"data":')
    rows = []
    for r in data or []:
        d = r.get("driver") or {}
        rows.append({
            "pos": r.get("overall_position"), "points": r.get("overall_points"), "events": r.get("num_events"),
            "wins": r.get("num_wins"), "podiums": r.get("num_podiums"), "poles": r.get("num_poles"),
            "fastestLaps": r.get("num_fast_laps"), "team": r.get("team_name"),
            "name": f"{d.get('first_name', '')} {d.get('last_name', '')}".strip(),
            "slug": d.get("ddb_url"), "dob": d.get("dob"), "placeOfBirth": d.get("place_of_birth"),
        })
    return rows


def main(argv):
    years = [int(a) for a in argv] or list(range(1987, 2027))
    out = {"retrieved": TODAY, "url": URL, "years": {}}
    for y in years:
        html = fetch(URL.format(y=y), f"driverdb/champ/{y}.html", delay=2.0)
        rows = parse(html or "")
        out["years"][str(y)] = rows
        print(y, len(rows))
    save_json(SRC / "driverdb.json", out, compact_rows=True)


if __name__ == "__main__":
    main(sys.argv[1:])
