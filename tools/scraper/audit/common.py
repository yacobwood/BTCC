"""Shared paths and helpers for the driver stats audit (see README.md here).

The audit only READS app data. Every source it gathers is written as a compact
extract to docs/driver-stats-audit/sources/ so the fix stage can work without
fetching anything again. Raw pages are cached in tools/scraper/audit/cache/
(gitignored).
"""
from __future__ import annotations

import importlib.util
import json
import os
import re
import subprocess
import time
import unicodedata
import urllib.parse
import urllib.request
from pathlib import Path

HERE = Path(__file__).resolve().parent
REPO = HERE.parents[2]
DATA = REPO / "data"
SEASONS = REPO / "src" / "assets" / "data"
OUT = REPO / "docs" / "driver-stats-audit"
SRC = OUT / "sources"
CACHE = HERE / "cache"
CACHE.mkdir(exist_ok=True)
SRC.mkdir(parents=True, exist_ok=True)


def _main_checkout() -> Path:
    """The Post Race Docs archive is gitignored, so it only exists in the main
    checkout. From a worktree, find that checkout through git's common dir."""
    try:
        common = subprocess.run(["git", "rev-parse", "--git-common-dir"], cwd=REPO,
                                capture_output=True, text=True, check=True).stdout.strip()
        return (REPO / common).resolve().parent
    except Exception:
        return REPO


MAIN = _main_checkout()
DOCS = Path(os.environ.get("BTCC_DOCS") or MAIN / "Post Race Docs")
BOOKS = DOCS / "Full timings"
STANDINGS_PDFS = DOCS / "Chapionship points"
os.environ.setdefault("BTCC_BOOKS", str(BOOKS))

UA = "BTCCStatsAudit/1.0 (one-off research script)"
TODAY = time.strftime("%Y-%m-%d")


def key(name: str) -> str:
    """Spelling-insensitive identity, the same rule as build_driver_careers.name_key:
    accents, case, spaces and punctuation dropped."""
    a = unicodedata.normalize("NFD", name or "").encode("ascii", "ignore").decode()
    return re.sub(r"[^a-z0-9]", "", a.lower())


def surname_key(name: str) -> str:
    parts = re.sub(r"\s+(Jr\.?|Snr\.?|Sr\.?)$", "", (name or "").strip(), flags=re.I).split()
    return key(parts[-1]) if parts else ""


def first_key(name: str) -> str:
    parts = (name or "").strip().split()
    return key(parts[0]) if parts else ""


def load_json(path: Path):
    return json.loads(Path(path).read_text())


def save_json(path: Path, data, compact_rows: bool = False):
    """Write JSON. compact_rows: one list item (or one entry of a nested
    dict) per line, which keeps the large extracts small and diffable."""
    path = Path(path)
    if compact_rows and isinstance(data, dict):
        lines = ["{"]
        items = list(data.items())
        for i, (k, v) in enumerate(items):
            end = "," if i < len(items) - 1 else ""
            if isinstance(v, list):
                lines.append(f"{json.dumps(k)}: [")
                for j, row in enumerate(v):
                    lines.append("  " + json.dumps(row, ensure_ascii=False) + ("," if j < len(v) - 1 else ""))
                lines.append("]" + end)
            elif isinstance(v, dict) and v and all(isinstance(x, (dict, list)) for x in v.values()):
                lines.append(f"{json.dumps(k)}: {{")
                sub = list(v.items())
                for j, (k2, row) in enumerate(sub):
                    lines.append(f"  {json.dumps(k2, ensure_ascii=False)}: " + json.dumps(row, ensure_ascii=False)
                                 + ("," if j < len(sub) - 1 else ""))
                lines.append("}" + end)
            else:
                lines.append(f"{json.dumps(k)}: {json.dumps(v, ensure_ascii=False)}{end}")
        lines.append("}")
        path.write_text("\n".join(lines) + "\n")
    else:
        path.write_text(json.dumps(data, ensure_ascii=False, indent=1) + "\n")


def fetch(url: str, cache_name: str, delay: float = 1.0, headers: dict | None = None,
          retries: int = 6, binary: bool = False):
    """GET with an on-disk cache. Returns text (or bytes), or None on 404."""
    path = CACHE / cache_name
    if path.exists():
        return path.read_bytes() if binary else path.read_text(errors="replace")
    path.parent.mkdir(parents=True, exist_ok=True)
    wait = delay
    for attempt in range(retries):
        time.sleep(delay)
        req = urllib.request.Request(url, headers={"User-Agent": UA, **(headers or {})})
        try:
            with urllib.request.urlopen(req, timeout=40) as r:
                body = r.read()
            path.write_bytes(body)
            return body if binary else body.decode("utf-8", errors="replace")
        except urllib.error.HTTPError as e:
            if e.code in (301, 302, 307, 308) and e.headers.get("Location"):
                url = urllib.parse.urljoin(url, e.headers["Location"])  # py3.9 urllib skips 308
                continue
            if e.code == 404:
                path.write_bytes(b"")
                return None
            if e.code in (429, 500, 502, 503, 504) and attempt < retries - 1:
                ra = e.headers.get("Retry-After")
                wait = max(wait * 3, int(ra) if ra and ra.isdigit() else 0, 10)
                time.sleep(min(wait, 300))
                continue
            raise
        except (urllib.error.URLError, TimeoutError):
            if attempt < retries - 1:
                time.sleep(wait * 2)
                continue
            raise
    return None


def load_archive(name: str):
    """Import one of the archive/padding_rows book readers by file name."""
    path = REPO / "tools" / "scraper" / "archive" / "padding_rows" / f"{name}.py"
    spec = importlib.util.spec_from_file_location(f"pr_{name}", path)
    mod = importlib.util.module_from_spec(spec)
    spec.loader.exec_module(mod)
    return mod


def pdf_text(path: Path, layout: str = "-raw") -> str:
    out = CACHE / "pdftext" / f"{path.parent.name}-{path.stem}{layout}.txt"
    if not out.exists():
        out.parent.mkdir(parents=True, exist_ok=True)
        subprocess.run(["pdftotext", layout, str(path), str(out)], check=True)
    return out.read_text(errors="replace")
