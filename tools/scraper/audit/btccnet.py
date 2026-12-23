"""S3: btcc.net, the series' own site (the default authority).

btcc.net answers plain HTTP with 429 (Vercel bot check), so pages are
rendered in headless Chromium (the scraper venv's Playwright) and their
visible text is cached. Pages:
  /history/statistics/drivers/          all-time wins
  /history/champions/btcc-titles/       titles per driver
  /history/champions/btcc-champions-2/  champion per year
  /history/champions/independent-drivers/, /jack-sears-trophy/
  /standings/drivers/                   2026 final standings
  /drivers/ + /driver/<slug>/           current profiles: races, wins,
                                        podiums, FL, poles, bio facts
Run with ~/.btcc-scraper-venv/bin/python.
Writes docs/driver-stats-audit/sources/btccnet.json.
"""
from __future__ import annotations

import re
import sys
import time

from common import CACHE, SRC, TODAY, save_json

BASE = "https://btcc.net"
PAGES = {
    "wins": "/history/statistics/drivers/",
    "titles": "/history/champions/btcc-titles/",
    "champions": "/history/champions/btcc-champions-2/",
    "independents": "/history/champions/independent-drivers/",
    "jst": "/history/champions/jack-sears-trophy/",
    "standings": "/standings/drivers/",
    "drivers": "/drivers/",
}
UA = ("Mozilla/5.0 (Macintosh; Intel Mac OS X 10_15_7) AppleWebKit/537.36 "
      "(KHTML, like Gecko) Chrome/124.0.0.0 Safari/537.36")
DIR = CACHE / "btccnet"
DIR.mkdir(parents=True, exist_ok=True)


def render_all(paths):
    """Render each path once (cached as text + links)."""
    todo = [p for p in paths if not (DIR / (p.strip("/").replace("/", "_") + ".txt")).exists()]
    if not todo:
        return
    from playwright.sync_api import sync_playwright
    with sync_playwright() as pw:
        b = pw.chromium.launch(headless=True)
        page = b.new_page(user_agent=UA)
        for p in todo:
            for attempt in range(3):
                try:
                    r = page.goto(BASE + p, wait_until="networkidle", timeout=60000)
                    page.wait_for_timeout(2000)
                    status = r.status if r else 0
                    text = page.inner_text("body")
                    links = page.eval_on_selector_all("a", "els=>els.map(e=>e.href)")
                    name = p.strip("/").replace("/", "_")
                    (DIR / f"{name}.txt").write_text(f"STATUS {status}\n" + text)
                    (DIR / f"{name}.links").write_text("\n".join(sorted(set(links))))
                    print("rendered", p, status)
                    break
                except Exception as e:  # network hiccup: wait and retry
                    print("retry", p, e)
                    time.sleep(5)
            time.sleep(2.5)
        b.close()


def read(p):
    f = DIR / (p.strip("/").replace("/", "_") + ".txt")
    t = f.read_text() if f.exists() else ""
    status = int(t.split("\n", 1)[0].split()[1]) if t.startswith("STATUS") else 0
    body = t.split("\n", 1)[1] if "\n" in t else ""
    # drop the site menu
    i = body.find("Partners\n")
    return status, body[i + 9:] if i >= 0 else body


def parse_wins(body):
    out = {}
    for line in body.splitlines():
        m = re.match(r"^=?(\d+)\t(.+?)\t(\d+)\s*$", line.strip("\n"))
        if m:
            out[m.group(2).strip()] = int(m.group(3))
    return out


def parse_tabbed(body, min_cols=2):
    rows = []
    for line in body.splitlines():
        cells = [c.strip() for c in line.split("\t")]
        cells = [c for c in cells if c]
        if len(cells) >= min_cols:
            rows.append(cells)
    return rows


def parse_block_table(body):
    """Tables that render one cell a line ("Year", "Driver", ...)."""
    lines = [l.strip() for l in body.splitlines() if l.strip()]
    rows, cur = [], []
    for l in lines:
        if re.fullmatch(r"(19|20)\d\d", l):
            if cur:
                rows.append(cur)
            cur = [l]
        elif cur:
            cur.append(l)
            if len(cur) > 6:
                rows.append(cur)
                cur = []
    if cur:
        rows.append(cur)
    return rows


PROFILE_STATS = ("Races", "Wins", "Podiums", "Fastest Laps", "Poles", "Current Pos")
FACTS = ("Nationality", "Date of Birth", "Place of Birth", "Lives in", "Team", "Car", "BTCC Debut")


def parse_profile(body):
    lines = [l.strip() for l in body.splitlines() if l.strip()]
    out = {"stats": {}, "facts": {}, "titles": [], "bio": ""}
    for i, l in enumerate(lines):
        if l in PROFILE_STATS and i > 0 and re.fullmatch(r"\d+", lines[i - 1]):
            out["stats"][l] = int(lines[i - 1])
        if l.rstrip(":") in FACTS and l.endswith(":") and i + 1 < len(lines):
            out["facts"][l.rstrip(":")] = lines[i + 1]
        if re.search(r"(Champion|Trophy|Winner)\b", l) and len(l) < 80 and re.search(r"\d{4}", l):
            out["titles"].append(l)
    if len(lines) > 1:
        out["name"] = " ".join(lines[:2]).title() if lines[1].isupper() else lines[0]
    # bio = the paragraphs after the facts block
    idx = max((i for i, l in enumerate(lines) if l.rstrip(":") in FACTS), default=0)
    bio = [l for l in lines[idx + 2:] if len(l) > 60]
    out["bio"] = "\n\n".join(bio[:20])
    return out


def main(argv):
    render_all(PAGES.values())
    _, drivers_body = read(PAGES["drivers"])
    links = (DIR / "drivers.links").read_text().split("\n") if (DIR / "drivers.links").exists() else []
    slugs = sorted({re.sub(r".*/driver/([^/]+)/?$", r"\1", l) for l in links if "/driver/" in l})
    extra = [a for a in argv if not a.startswith("-")]
    slugs = sorted(set(slugs) | set(extra))
    render_all([f"/driver/{s}/" for s in slugs])

    out = {"retrieved": TODAY, "base": BASE, "pages": {k: BASE + v for k, v in PAGES.items()}}
    out["wins"] = parse_wins(read(PAGES["wins"])[1])
    out["titlesRaw"] = parse_tabbed(read(PAGES["titles"])[1], 2)
    out["championsRaw"] = parse_tabbed(read(PAGES["champions"])[1], 2) or parse_block_table(read(PAGES["champions"])[1])
    out["independentsRaw"] = parse_block_table(read(PAGES["independents"])[1])
    out["jstRaw"] = parse_block_table(read(PAGES["jst"])[1])
    out["standingsRaw"] = parse_tabbed(read(PAGES["standings"])[1], 5)
    profiles = {}
    for s in slugs:
        status, body = read(f"/driver/{s}/")
        if status == 200:
            p = parse_profile(body)
            p["url"] = f"{BASE}/driver/{s}/"
            profiles[s] = p
        else:
            profiles[s] = {"url": f"{BASE}/driver/{s}/", "status": status}
    out["profiles"] = profiles
    save_json(SRC / "btccnet.json", out, compact_rows=True)
    print("wins rows", len(out["wins"]), "titles rows", len(out["titlesRaw"]), "champions", len(out["championsRaw"]),
          "independents", len(out["independentsRaw"]), "jst", len(out["jstRaw"]),
          "standings", len(out["standingsRaw"]), "profiles", len(profiles))


if __name__ == "__main__":
    main(sys.argv[1:])
