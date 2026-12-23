"""S4: Wikipedia, each driver's "Complete British Touring Car Championship
results" table.

Article lookup: the subject's name, "(racing driver)" and "(driver)" forms
and every spelling, checked in one MediaWiki query (redirects followed); a
search is the fallback. A page counts only if its text mentions the British
Touring Car Championship.

The rendered HTML (action=parse) is read, not the wikitext, so templates,
rowspan and colspan are already resolved. In each race cell: the printed
result ("4", "Ret", "DSQ", "NC", "DNS", "WD"...), bold = pole, italics =
fastest lap, a "*" = led a lap, a superscript = Qualifying Race place
(2026 format). The table's own legend is kept so the comparison can follow
each article's conventions.

Writes docs/driver-stats-audit/sources/wikipedia.json.
"""
from __future__ import annotations

import json
import re
import sys
import urllib.parse
from html.parser import HTMLParser

from common import SRC, TODAY, fetch, key, load_json, save_json, surname_key

API = "https://en.wikipedia.org/w/api.php"


def api(params, cache):
    url = API + "?" + urllib.parse.urlencode({**params, "format": "json", "formatversion": 2})
    t = fetch(url, cache, delay=2.0)
    return json.loads(t) if t else None


class Tables(HTMLParser):
    """Collect every wikitable with the nearest heading above it. Each cell is
    a dict: text, bold, italic, sup, rowspan, colspan, header, style."""

    def __init__(self):
        super().__init__(convert_charrefs=True)
        self.tables, self.heading, self.in_head = [], "", None
        self.stack = []  # nested tables
        self.fmt = []    # open b/i/sup tags inside the current cell
        self.skip = 0    # inside <style>/<script> or reference sups

    def handle_starttag(self, tag, attrs):
        a = dict(attrs)
        if tag in ("style", "script"):
            self.skip += 1
        if self.skip:
            return
        if tag in ("h2", "h3", "h4"):
            self.in_head, self.heading = tag, ""
        if tag == "table":
            self.stack.append({"heading": self.heading, "cls": a.get("class", ""), "rows": [], "row": None, "cell": None})
        if not self.stack:
            return
        t = self.stack[-1]
        if tag == "tr":
            t["row"] = []
        elif tag in ("td", "th") and t["row"] is not None:
            t["cell"] = {"text": "", "bold": False, "italic": False, "sup": "", "header": tag == "th",
                         "rowspan": int(re.sub(r"\D", "", a.get("rowspan", "1")) or 1),
                         "colspan": int(re.sub(r"\D", "", a.get("colspan", "1")) or 1),
                         "style": a.get("style", "")}
            self.fmt = []
        elif t["cell"] is not None and tag in ("b", "i", "sup"):
            if tag == "sup" and "reference" in a.get("class", ""):
                self.fmt.append("ref")
            else:
                self.fmt.append(tag)
        elif t["cell"] is not None and tag == "br":
            t["cell"]["text"] += " "

    def handle_endtag(self, tag):
        if tag in ("style", "script"):
            self.skip = max(0, self.skip - 1)
            return
        if self.skip:
            return
        if tag == self.in_head:
            self.in_head = None
        if not self.stack:
            return
        t = self.stack[-1]
        if tag in ("b", "i", "sup") and self.fmt:
            for k in range(len(self.fmt) - 1, -1, -1):
                if self.fmt[k] in (tag, "ref") and (self.fmt[k] == tag or tag == "sup"):
                    del self.fmt[k]
                    break
        elif tag in ("td", "th") and t["cell"] is not None:
            t["cell"]["text"] = re.sub(r"\s+", " ", t["cell"]["text"]).strip()
            t["row"].append(t["cell"])
            t["cell"] = None
        elif tag == "tr" and t["row"] is not None:
            t["rows"].append(t["row"])
            t["row"] = None
        elif tag == "table":
            done = self.stack.pop()
            self.tables.append(done)

    def handle_data(self, data):
        if self.skip:
            return
        if self.in_head:
            self.heading += data
        if not self.stack:
            return
        c = self.stack[-1]["cell"]
        if c is None:
            return
        if "ref" in self.fmt:
            return
        if "sup" in self.fmt:
            c["sup"] += data.strip()
            return
        if data.strip():
            if "b" in self.fmt:
                c["bold"] = True
            if "i" in self.fmt:
                c["italic"] = True
        c["text"] += data


def grid(rows):
    """Expand rowspan/colspan into a rectangular grid of cell dicts."""
    out, pending = [], {}
    for r in rows:
        line, col, it = [], 0, iter(r)
        cells = list(r)
        ci = 0
        while ci < len(cells) or col in pending:
            if col in pending:
                cell, left = pending[col]
                line.append(cell)
                if left > 1:
                    pending[col] = (cell, left - 1)
                else:
                    del pending[col]
                col += 1
                continue
            cell = cells[ci]
            ci += 1
            for k in range(cell["colspan"]):
                line.append(cell)
                if cell["rowspan"] > 1:
                    pending[col] = (cell, cell["rowspan"] - 1)
                col += 1
        out.append(line)
    return out


RESULT = re.compile(r"^(\d+|Ret|DSQ|DNS|DNQ|NC|WD|EX|EXC|DNA|DNP|C|INJ|NS|DNF|DQ|Ret‡|NC‡|PO|TD|DNPQ)$", re.I)


def parse_results_table(t):
    g = grid(t["rows"])
    if not g:
        return None
    hdr = [c["text"] for c in g[0]]
    up = [h.upper() for h in hdr]
    if "YEAR" not in up:
        return None
    iy = up.index("YEAR")
    num_cols = [i for i, h in enumerate(hdr) if re.fullmatch(r"\d{1,2}", h)]
    if not num_cols:
        return None
    first, last = num_cols[0], num_cols[-1]
    meta = {h: i for i, h in enumerate(up) if i < first}
    tail = {h: i for i, h in enumerate(up) if i > last}
    rows = []
    for line in g[1:]:
        if len(line) <= last or line[iy]["header"] and not re.search(r"\d{4}", line[iy]["text"]):
            continue
        ym = re.search(r"(19|20)\d\d", line[iy]["text"])
        if not ym:
            continue
        row = {"year": int(ym.group(0))}
        for h in ("TEAM", "ENTRANT", "CAR", "CLASS", "MAKE"):
            if h in meta:
                row[h.lower()] = line[meta[h]]["text"]
        cells = []
        # race number within each round, from runs of the same venue code
        venues = [(line[i]["text"].split() or [""])[0] for i in range(first, last + 1)]
        race_no, run = [], 0
        for k, v in enumerate(venues):
            run = run + 1 if k and v and v == venues[k - 1] else 1
            race_no.append(run)
        multi = {k for k in range(len(venues)) if (k + 1 < len(venues) and venues[k + 1] == venues[k] and venues[k])
                 or race_no[k] > 1}
        for i in range(first, last + 1):
            c = line[i]
            txt = c["text"]
            k = i - first
            toks0 = txt.split()
            if k in multi and len(toks0) == 2 and toks0[1] == str(race_no[k]):
                # "BRH 2" in a three-race round: venue and race number only
                cells.append({"col": k + 1, "venue": txt, "res": None})
                continue
            # race cells print the venue and race number above the result:
            # "BRH 1 9" -> the result is the last token
            toks = txt.split()
            res = toks[-1] if toks else ""
            star = res.endswith("*") or "*" in c["sup"]
            ovr = None
            mcls = re.search(r"ovr:\s*(\S+)\s+cls:\s*(\S+)", txt)
            if mcls:
                # 2000-2003 class seasons: "THR 1 ovr:2 cls:2". btcc.net counts
                # a top-class result by its class place, so that is the result.
                ovr, res = mcls.group(1).rstrip("*"), mcls.group(2)
                star = star or "*" in mcls.group(1)
                toks = txt[:mcls.start()].split() + [res]
            res = res.rstrip("*†‡")
            venue = " ".join(toks[:-1]) if len(toks) > 1 else txt
            # A round the driver missed still prints its venue and race number
            # ("BRH 1"), and only a cell with a result is coloured: without a
            # background the last token is the race number, not a place.
            coloured = "background" in (c.get("style") or "").lower()
            if not RESULT.match(res or "") or not coloured:
                cells.append({"col": i - first + 1, "venue": txt, "res": None})
                continue
            cell = {"col": i - first + 1, "venue": venue, "res": res, "bold": c["bold"],
                    "italic": c["italic"], "led": star, "sup": re.sub(r"[^\d]", "", c["sup"]) or None}
            if ovr:
                cell["ovr"] = ovr
            cells.append(cell)
        row["cells"] = cells
        for name, keys in (("pos", ("DC", "POS", "POS.", "PLACE", "OVERALL DC", "CHAMP.")),
                           ("points", ("POINTS", "PTS", "PTS.")),
                           ("classPos", ("CLASS POS", "CLASS DC", "CLASS"))):
            for k in keys:
                if k in tail and tail[k] < len(line):
                    row[name] = line[tail[k]]["text"]
                    break
        if "PEN." in tail and tail["PEN."] < len(line):
            row["pen"] = line[tail["PEN."]]["text"]
        rows.append(row)
    return {"header": hdr, "rows": rows}


def candidates(s):
    names = [s["name"]] + [x for x in s["spellings"] if x != s["name"]]
    out = []
    for n in names:
        n2 = " ".join(w if not w.isupper() or len(w) < 2 else w.title() for w in n.split())
        for t in (n2, f"{n2} (racing driver)", f"{n2} (driver)", f"{n2} (racing)"):
            if t not in out:
                out.append(t)
    return out


def find_article(s):
    titles = candidates(s)
    res = api({"action": "query", "titles": "|".join(titles[:50]), "redirects": 1, "prop": "pageprops|categories",
               "cllimit": "max"}, f"wiki/q/{key(s['name'])}.json")
    pages = (res or {}).get("query", {}).get("pages", [])
    good = []
    for p in pages:
        if p.get("missing") or "disambiguation" in json.dumps(p.get("pageprops", {})):
            continue
        cats = " ".join(c["title"] for c in p.get("categories", []))
        score = 2 if "Touring Car" in cats else 0
        score += 1 if "racing driver" in cats.lower() or "drivers" in cats.lower() else 0
        good.append((score, p["title"]))
    good.sort(reverse=True)
    if good and good[0][0] >= 2:
        return good[0][1], "title"
    sr = api({"action": "query", "list": "search", "srlimit": 8,
              "srsearch": f"{s['name']} British Touring Car Championship racing driver"},
             f"wiki/search/{key(s['name'])}.json")
    for hit in (sr or {}).get("query", {}).get("search", []):
        t = hit["title"]
        base = re.sub(r"\s*\(.*\)$", "", t)
        if re.search(r"Championship|season|List of", t):
            continue
        if surname_key(base) == surname_key(s["name"]) and key(base)[:1] == key(s["name"])[:1]:
            return t, "search"
    if good:
        return good[0][1], "title-weak"
    return None, None


def article_tables(title):
    res = api({"action": "parse", "page": title, "prop": "text|revid", "redirects": 1, "disabletoc": 1},
              f"wiki/page/{key(title)}.json")
    if not res or "parse" not in res:
        return None, None, []
    html = res["parse"]["text"]
    p = Tables()
    p.feed(html)
    found = []
    for t in p.tables:
        if "wikitable" not in t["cls"]:
            continue
        h = t["heading"]
        if not re.search(r"Touring Car|BTCC", h, re.I):
            continue
        if re.search(r"Super Touring|Australian|World|European|Asian|Swedish|Danish|Scandinavian|TCR|STCC|"
                     r"Germ|French|Japan|Belgian|Spanish|Italian|Euro", h, re.I) and "British" not in h:
            continue
        pr = parse_results_table(t)
        if pr and pr["rows"]:
            pr["heading"] = h.strip()
            found.append(pr)
    legend = ""
    m = re.search(r"(Races in <b>bold</b>.*?)</(?:p|div|td)>", html, re.S)
    if m:
        legend = re.sub(r"<[^>]+>", "", m.group(1))[:400]
    return res["parse"].get("title"), res["parse"].get("revid"), found, legend, infobox_born(html)


def infobox_born(html):
    """Birth date (the bday microformat) and place from the infobox 'Born' row."""
    m = re.search(r'<th[^>]*>\s*Born\s*</th>\s*<td[^>]*>(.*?)</td>', html, re.S)
    if not m:
        return None
    cell = m.group(1)
    d = re.search(r'class="bday">(\d{4}-\d{2}-\d{2})<', cell)
    place = re.search(r'class="birthplace"[^>]*>(.*?)</(?:div|span)>', cell, re.S)
    text = re.sub(r"<sup.*?</sup>", "", cell, flags=re.S)
    text = re.sub(r"<[^>]+>", " ", text)
    text = re.sub(r"\s+", " ", text).replace("&#160;", " ").strip()
    p = re.sub(r"<[^>]+>", "", place.group(1)).strip() if place else None
    if not p:
        # "( 1993-08-20 ) 20 August 1993 (age 33) High Wycombe, England"
        mm = re.search(r"\(\s*age \d+\s*\)\s*(.+)$", text)
        p = mm.group(1).strip() if mm else None
    return {"date": d.group(1) if d else None, "place": p, "text": text[:200]}


def main(argv):
    subs = load_json(SRC / "subjects.json")["subjects"]
    only = set(argv)
    path = SRC / "wikipedia.json"
    out = load_json(path) if path.exists() and only else {"retrieved": TODAY, "drivers": {}}
    out["retrieved"] = TODAY
    for s in subs:
        if s["tier"] != "A" or (only and s["name"] not in only):
            continue
        try:
            one(s, out)
        except Exception as e:  # keep going; a rerun picks the driver up from the cache
            print("ERROR", s["name"], e)
    save_json(path, slim(out), compact_rows=True)


def slim(out):
    """Keep only cells that hold a result, and only their set flags: a
    missed race has no result and its column number is on every cell."""
    for d in out["drivers"].values():
        for t in d.get("tables", []):
            for row in t["rows"]:
                row["cells"] = [{k: v for k, v in c.items() if v not in (None, False, "")}
                                for c in row["cells"] if c.get("res")]
    return out


def one(s, out):
    if True:
        title, how = find_article(s)
        if not title:
            out["drivers"][s["name"]] = {"article": None}
            print("no article:", s["name"], flush=True)
            return
        t, revid, tables, legend, born = article_tables(title)
        out["drivers"][s["name"]] = {
            "article": t, "found": how, "url": "https://en.wikipedia.org/wiki/" + urllib.parse.quote(t.replace(" ", "_")),
            "revid": revid, "legend": legend, "born": born, "tables": tables,
        }
        n = sum(len(x["rows"]) for x in tables)
        print(f"{s['name']}: {t} ({how}) tables={len(tables)} rows={n}", flush=True)


if __name__ == "__main__":
    main(sys.argv[1:])
