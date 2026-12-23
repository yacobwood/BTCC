"""Render docs/driver-stats-audit/README.md from findings.json, status.json,
race_votes.json, research.json (hand-checked items) and the source extracts.

Prose rules (BTCC house style): no em dashes, no comma next to "and"/"or",
no lists of three.
"""
from __future__ import annotations

import collections

from common import OUT, SRC, TODAY, key, load_json, save_json


def data_commit():
    """Short hash of the last commit that changed the app data."""
    import subprocess
    try:
        return subprocess.check_output(["git", "log", "-1", "--format=%h", "--", "data", "src/assets/data"],
                                       cwd=OUT.parents[1], text=True).strip() or "unknown"
    except (OSError, subprocess.CalledProcessError):
        return "unknown"

VERDICT_ORDER = ["WRONG", "MISSING", "INTERNAL", "DISPUTED", "DEFINITIONAL", "CONFIRMED_SINGLE", "CONFIRMED", "UNCHECKED"]
LABEL = {
    "CONFIRMED": "Confirmed", "CONFIRMED_SINGLE": "Confirmed (one source)", "WRONG": "Wrong", "DISPUTED": "Disputed",
    "DEFINITIONAL": "Counting rules", "MISSING": "Missing", "INTERNAL": "App files disagree", "UNCHECKED": "No source",
}
FIELD_LABEL = {
    "pos": "Position", "points": "Points", "wins": "Wins", "podiums": "Podiums", "poles": "Poles",
    "fastestLaps": "Fastest laps", "dnfs": "DNFs", "team": "Team", "season": "Season", "class": "Class",
    "titles": "Titles", "races": "Starts", "starts": "Starts", "recordsRow": "Records row", "seasons": "Seasons",
    "championships": "Titles", "dateOfBirth": "Date of birth", "birthplace": "Birthplace", "livesIn": "Lives in",
    "nationality": "Nationality", "btccDebut": "BTCC debut", "profile": "btcc.net profile",
}
CAUSE_LABEL = {"grid": "drivers.json typed by hand", "derived": "not rebuilt", "rows": "race rows",
               "records": "records.json stale"}
DERIVED = ("records.", "driverStats.")


def fmt(v):
    if v is None:
        return "-"
    if isinstance(v, dict):
        return ", ".join(f"{k} {fmt(x)}" for k, x in v.items() if x not in (None, "", []))
    if isinstance(v, list):
        return ", ".join(fmt(x) for x in v)
    return str(v).replace("|", "/").replace("\n", " ")


def src_cell(sources):
    parts = []
    for s in sources:
        ref = s.get("ref") or ""
        label = s["source"]
        val = fmt(s.get("value"))
        if ref.startswith("http"):
            parts.append(f"[{label}]({ref}): {val}")
        else:
            parts.append(f"{label}: {val}" + (f" ({ref})" if ref and ref not in ("recount", "app") else ""))
        if s.get("note"):
            parts[-1] += f" [{s['note'][:160]}]"
    return "<br>".join(parts).replace("|", "/")


def field_name(f):
    base = f.split(".")[-1]
    pre = f.split(".")[0] if "." in f else ""
    lab = FIELD_LABEL.get(base, base)
    if pre == "seasonTable":
        return f"Season table {lab.lower()}"
    if pre == "driverStats":
        return f"Stats tab {lab.lower()}"
    if pre == "records":
        return f"Records {lab.lower()}"
    return lab


def apply_research(F, research):
    for f in F:  # hand research overrides the automatic grade
        r = research["items"].get(f["id"]) or research["items"].get(f"{f['driver']}|{f['year']}|{f['field']}")
        if r:
            f.update({k: v for k, v in r.items() if k in ("verdict", "proposedValue", "confidence")})
            f["research"] = r.get("finding")
            if r.get("sources"):
                f["sources"] = f["sources"] + r["sources"]


def btccnet_table(F):
    """Career figures where btcc.net differs from the TSL recount."""
    rows = []
    for f in F:
        if f["year"] != "career" or f["field"].startswith(DERIVED):
            continue
        bn = next((s for s in f["sources"] if s["source"].startswith("btcc.net")), None)
        bk = next((s for s in f["sources"] if s["source"].startswith("TSL")), None)
        if bn and bk and bn["value"] != bk["value"]:
            rows.append((f["driver"], field_name(f["field"]), bn["value"], bk["value"], f.get("appValue"),
                         f.get("research") or f.get("note") or ""))
    return rows


def main():
    F = load_json(OUT / "findings.json")["findings"]
    status = load_json(OUT / "status.json")
    S = status["status"]
    research = load_json(SRC / "research.json") if (SRC / "research.json").exists() else {"items": {}}
    votes = load_json(SRC / "race_votes.json")["races"] if (SRC / "race_votes.json").exists() else []
    subjects = load_json(SRC / "subjects.json")["subjects"]
    bn = load_json(SRC / "btccnet.json")
    wiki = load_json(SRC / "wikipedia.json")["drivers"]
    apply_research(F, research)
    # the findings file carries the hand research too
    out = load_json(OUT / "findings.json")
    out["findings"] = F
    out["counts"] = collections.Counter(f["verdict"] for f in F)
    save_json(OUT / "findings.json", out, compact_rows=True)

    counts = collections.Counter(f["verdict"] for f in F)
    status_counts = collections.Counter(c for d in S.values() for y in d.values() for c in y.values())
    by_field = collections.defaultdict(collections.Counter)
    for f in F:
        by_field[field_name(f["field"])][f["verdict"]] += 1

    L = []
    w = L.append
    w("# Driver stats audit")
    w("")
    w(f"Generated {TODAY} from the app data at `{data_commit()}`, the last commit to change `data/` or "
      "`src/assets/data/`. The first run read origin/main as of `f23a3bfa` and raised 849 findings. Since then "
      "the race rows, official tables and bio facts were corrected (every change is in `corrections_log.json`) "
      "and one generator, `tools/scraper/build_driver_stats.py`, rebuilt every derived copy from them (phases 1 "
      "and 2 of the single stats table). This run records what is left. Every finding below is also in "
      "`findings.json` with the app file and field it concerns. `status.json` records the grade of every value "
      "that was checked.")
    w("")
    w("## 1. Summary")
    w("")
    tier_a = sum(1 for s in subjects if s["tier"] == "A")
    tier_b = sum(1 for s in subjects if s["tier"] == "B")
    w(f"- Drivers audited in full: **{tier_a}**. Older drivers on the Records screen checked for wins and titles: "
      f"**{tier_b}**.")
    w(f"- Values graded: **{sum(status_counts.values())}**. Confirmed by the primary source and at least one other: "
      f"**{status_counts['CONFIRMED']}**. Confirmed by one source only: **{status_counts['CONFIRMED_SINGLE']}**. "
      f"No source covers them: **{status_counts['UNCHECKED']}**.")
    w(f"- Findings: **{len(F)}** (849 at the first run). In derived files (the Records screen and the Stats tab): "
      f"{sum(1 for f in F if f['field'].startswith(DERIVED))}. build_driver_stats.py rebuilds those from the race "
      "rows, so they are never edited by hand.")
    w("")
    w("| Verdict | Findings |")
    w("|---|---|")
    for v in VERDICT_ORDER:
        if counts.get(v):
            w(f"| {LABEL[v]} | {counts[v]} |")
    w("")
    w("Findings by field:")
    w("")
    vs = [v for v in VERDICT_ORDER if any(c.get(v) for c in by_field.values())]
    w("| Field | " + " | ".join(LABEL[v] for v in vs) + " |")
    w("|---|" + "---|" * len(vs))
    for fld in sorted(by_field, key=lambda x: -sum(by_field[x].values())):
        w(f"| {fld} | " + " | ".join(str(by_field[fld].get(v, "")) for v in vs) + " |")
    w("")
    w("Grades: **confirmed** means the primary document and an independent source agree. **estimate** means one "
      "source or a reasoned reading. **needs verification** means the sources split and someone should look.")
    w("")
    for heading, key in (("Fixed in phases 1 and 2", "fixed"), ("Still open", "top")):
        if research.get(key):
            w(f"### {heading}")
            w("")
            for t in research[key]:
                w(f"- {t}")
            w("")

    w("## 2. Method")
    w("")
    for para in research.get("method", []):
        w(para)
        w("")

    w("## 3. Where btcc.net looks wrong")
    w("")
    for item in research.get("btccnet", []):
        w(f"- {item}")
    w("")
    rows = btccnet_table(F)
    if rows:
        w("Every career figure where btcc.net and the TSL recount differ:")
        w("")
        w("| Driver | Field | btcc.net | TSL recount | App | Note |")
        w("|---|---|---|---|---|---|")
        for r in sorted(rows):
            w(f"| {r[0]} | {r[1]} | {fmt(r[2])} | {fmt(r[3])} | {fmt(r[4])} | {fmt(r[5])} |")
        w("")

    w("## 4. App files that disagree with each other")
    w("")
    internal = [f for f in F if f["verdict"] == "INTERNAL"]
    groups = collections.defaultdict(list)
    for f in internal:
        groups[f["appLocations"][0]["file"]].append(f)
    for file, items in sorted(groups.items()):
        w(f"**{file}** ({len(items)})")
        w("")
        w("| Driver | Year | Field | App | Should be | Note |")
        w("|---|---|---|---|---|---|")
        for f in sorted(items, key=lambda x: (x["driver"], str(x["year"]))):
            w(f"| {f['driver']} | {f['year']} | {field_name(f['field'])} | {fmt(f['appValue'])} | "
              f"{fmt(f['proposedValue'])} | {fmt(f.get('research') or f.get('note'))} |")
        w("")
    w("Where drivers.json and driver_careers.json split and the career file holds the right value, the finding "
      "sits with the profile value in section 6 and names drivers.json as the copy to fix.")
    w("")

    if votes:
        w("## 5. Fastest laps race by race")
        w("")
        w("Each race where the app's fastest-lap flag differs from the TSL book's FASTEST LAP line (or Wikipedia "
          "names another car) settled by vote. The book's best-lap column and Wikipedia's italics each count once. "
          "So does the official points cell: a classified driver whose cell holds no bonus point over their place "
          "points cannot have set the fastest lap. From 2024 the standings print only non-zero cells, so that check "
          "is not available.")
        w("")
        w("| Year | Round | Race | Why checked | App flag | Book line | Book best lap | Wikipedia | Result |")
        w("|---|---|---|---|---|---|---|---|---|")
        for x in votes:
            res = {"app right": "App right", "app wrong": f"App wrong: {fmt(x['answer'])}",
                   "app missing flag": f"App has no flag: {fmt(x['answer'])}", "unsettled": "Unsettled"}[x["verdict"]]
            w(f"| {x['year']} | {x['round']} | {x['race']} | {x.get('scope', '')} | {fmt(x['app'])} | "
              f"{fmt(x['bookLine'])} | {fmt(x['bookBest'])} | {fmt(x['wiki'])} | {res} |")
        w("")
        poles = [r for r in load_json(OUT / "race_level.json")["races"] if r["field"] == "pole"]
        if poles:
            w("Pole flags in the race rows agree with the book's qualifying P1 in every round but these:")
            w("")
            for p in poles:
                w(f"- {p['year']} round {p['round']}: app {fmt(p.get('app'))}, book {fmt(p.get('book'))}"
                  + (f" (resolved: {p['resolved']})" if p.get("resolved") else ""))
            w("")

    w("## 6. Drivers A-Z")
    w("")
    w("Each driver's table lists the findings on what the profile shows. Figures in the derived files (Records "
      "screen and Stats tab) follow on one line per file.")
    w("")
    by_driver = collections.defaultdict(list)
    for f in F:
        by_driver[f["driver"]].append(f)
    for s in sorted((s for s in subjects if s["tier"] == "A"), key=lambda s: (surname_of(s["name"]), s["name"])):
        name = s["name"]
        items = by_driver.get(name, [])
        sc = collections.Counter(c for y in S.get(name, {}).values() for c in y.values())
        w(f"### {name}")
        w("")
        bits = []
        if s.get("careerYears"):
            bits.append(f"Seasons in the app: {s['careerYears'][0]}-{s['careerYears'][-1]} ({len(s['careerYears'])})")
        wk = wiki.get(name, {})
        bits.append(f"[Wikipedia]({wk['url']})" if wk.get("article") else "no Wikipedia article")
        slug = s.get("slug")
        prof = bn["profiles"].get(slug) if slug else None
        if prof and prof.get("stats"):
            stx = prof["stats"]
            bits.append(f"[btcc.net](https://btcc.net/driver/{slug}/): {stx.get('Races')} races, {stx.get('Wins')} "
                        f"wins, {stx.get('Podiums')} podiums, {stx.get('Poles')} poles, "
                        f"{stx.get('Fastest Laps')} fastest laps")
        w(" · ".join(bits))
        w("")
        w(f"Confirmed: {sc['CONFIRMED']} · one source: {sc['CONFIRMED_SINGLE']} · no source: {sc['UNCHECKED']} · "
          f"findings: {len(items)}")
        w("")
        main_items = [f for f in items if not f["field"].startswith(DERIVED)]
        if main_items:
            w("| Year | Field | Verdict | App | Proposed | Confidence | Cause | Sources | Note |")
            w("|---|---|---|---|---|---|---|---|---|")
            for f in sorted(main_items, key=lambda x: (str(x["year"]), x["field"])):
                note = f.get("research") or f.get("note") or ""
                w(f"| {f['year']} | {field_name(f['field'])} | {LABEL[f['verdict']]} | {fmt(f['appValue'])} | "
                  f"{fmt(f['proposedValue'])} | {f.get('confidence') or '-'} | "
                  f"{CAUSE_LABEL.get(f.get('cause'), '-')} | {src_cell(f['sources'])} | {fmt(note)} |")
            w("")
        for pre, label in (("driverStats.", "Stats tab"), ("records.", "Records screen")):
            d = [f for f in items if f["field"].startswith(pre)]
            if d:
                parts = [f"{f['year']} {field_name(f['field']).split(' ', 2)[-1]} {fmt(f['appValue'])} → "
                         f"{fmt(f['proposedValue'])}" for f in sorted(d, key=lambda x: (str(x["year"]), x["field"]))]
                w(f"*{label}:* " + "; ".join(parts))
                w("")

    w("## 7. Older drivers on the Records screen")
    w("")
    tier_b_names = {s["name"] for s in subjects if s["tier"] == "B"}
    tb = [f for f in F if f["driver"] in tier_b_names]
    ok = len(tier_b_names) - len({f["driver"] for f in tb})
    w(f"{ok} of {len(tier_b_names)} match btcc.net on wins and titles.")
    w("")
    if tb:
        w("| Driver | Field | Verdict | App | Proposed | Note |")
        w("|---|---|---|---|---|---|")
        for f in tb:
            w(f"| {f['driver']} | {field_name(f['field'])} | {LABEL[f['verdict']]} | {fmt(f['appValue'])} | "
              f"{fmt(f['proposedValue'])} | {fmt(f.get('research') or f.get('note'))} |")
        w("")
    extra = [f for f in F if not f.get("slug") and f["driver"] not in tier_b_names
             and not any(s["name"] == f["driver"] for s in subjects)]
    if extra:
        w("Drivers in the official documents who are nowhere in the app:")
        w("")
        for f in extra:
            w(f"- {f['driver']} {f['year']}: {fmt(f['proposedValue'])} ({fmt(f.get('note'))})")
        w("")

    w("## 8. Stats other sites publish that the app does not store")
    w("")
    for item in research.get("notStored", []):
        w(f"- {item}")
    w("")
    (OUT / "README.md").write_text("\n".join(L) + "\n")
    print("README.md lines", len(L), "findings", len(F), dict(counts))


def surname_of(name):
    parts = name.split()
    return key(parts[-1]) if parts else ""


if __name__ == "__main__":
    main()
