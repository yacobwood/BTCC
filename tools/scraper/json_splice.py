"""
Edit a JSON file's text in place, keeping its existing layout.

The bundled season files (src/assets/data/season_{y}.json) mix layouts: rows
are pretty-printed while lap charts are not, and some arrays close on their
own line. json.dump would rewrite every line and add about 17 MB to the app
bundle, so these helpers change only the text of the values being edited.

    new_text = apply(text, [
        ("set", ("rounds", 0, "races", 2, "results", 1, "pos"), 0),
        ("add", ("rounds", 0, "races", 2, "results", 1), "status", "DQ"),
        ("insert", ("rounds", 0, "races", 2, "results"), 12, {...row...}),
    ])

Paths are tuples of object keys and array indexes, as json.loads would index
them. An insert index refers to the array as it was before any edit; several
inserts at one index keep the order they were given. apply() checks that the
new text parses to exactly the data the edits describe, so a layout surprise
fails loudly instead of corrupting a file.
"""

from __future__ import annotations

import copy
import json
import re

_WS = re.compile(r"\s*")


def spans(text):
    """{path: (start, end)} for every value in the document, the root included."""
    out = {}
    dec = json.JSONDecoder()

    def skip(i):
        return _WS.match(text, i).end()

    def value(i, path):
        i = skip(i)
        start, c = i, text[i]
        if c == "{":
            i = skip(i + 1)
            if text[i] == "}":
                end = i + 1
            else:
                while True:
                    key, i = dec.raw_decode(text, skip(i))
                    i = skip(i)
                    assert text[i] == ":"
                    i = skip(value(i + 1, path + (key,)))
                    if text[i] == ",":
                        i += 1
                        continue
                    assert text[i] == "}"
                    end = i + 1
                    break
        elif c == "[":
            i = skip(i + 1)
            n = 0
            if text[i] == "]":
                end = i + 1
            else:
                while True:
                    i = skip(value(i, path + (n,)))
                    n += 1
                    if text[i] == ",":
                        i += 1
                        continue
                    assert text[i] == "]"
                    end = i + 1
                    break
        else:
            _, end = dec.raw_decode(text, i)
        out[path] = (start, end)
        return end

    value(0, ())
    return out


def _column(text, pos):
    """Indent of the line holding pos, if only whitespace precedes pos on it."""
    line_start = text.rfind("\n", 0, pos) + 1
    lead = text[line_start:pos]
    return len(lead) if not lead.strip() else None


def _indent(text, pos):
    """Leading whitespace of the line holding pos."""
    line_start = text.rfind("\n", 0, pos) + 1
    return len(text[line_start:pos]) - len(text[line_start:pos].lstrip(" "))


def render(value, column, ensure_ascii=False):
    """value as indent-2 JSON whose continuation lines start at column."""
    return json.dumps(value, indent=2, ensure_ascii=ensure_ascii).replace("\n", "\n" + " " * (column or 0))


def _get(data, path):
    for k in path:
        data = data[k]
    return data


def apply(text, edits, ensure_ascii=False):
    """New text with every edit applied. Raises if the result does not parse
    to the expected data."""
    sp = spans(text)
    original = json.loads(text)
    expected = copy.deepcopy(original)
    # Text ops run from the end of the file back, so earlier offsets stay
    # valid. At one offset a replacement runs before an insertion, and later
    # insertions run first so the final order is the order given.
    ops = []  # (offset, priority, seq, start, end, replacement)
    for seq, e in enumerate(edits):
        kind = e[0]
        if kind == "set":
            _, path, val = e
            s, t = sp[path]
            ops.append((s, 1, seq, s, t, render(val, _indent(text, s), ensure_ascii)))
        elif kind == "add":
            _, path, key, val = e
            keys = list(_get(original, path))
            assert key not in keys, f"{path} already has {key!r}"
            assert keys, f"{path} is empty"
            last_s, last_e = sp[path + (keys[-1],)]
            m = re.search(r'("(?:[^"\\]|\\.)*")(\s*:\s*)$', text[:last_s])
            key_at, colon = m.start(1), m.group(2)
            if len(keys) >= 2:
                sep = text[sp[path + (keys[-2],)][1]:key_at]
            else:
                sep = ",\n" + " " * (_column(text, key_at) or 0)
            key_col = _column(text, key_at)
            piece = sep + json.dumps(key, ensure_ascii=ensure_ascii) + colon + render(val, key_col, ensure_ascii)
            ops.append((last_e, 0, seq, last_e, last_e, piece))
        elif kind == "insert":
            _, path, index, val = e
            arr = _get(original, path)
            assert arr, f"{path} is empty"
            first_s, first_e = sp[path + (0,)]
            col = _column(text, first_s)
            sep = text[first_e:sp[path + (1,)][0]] if len(arr) >= 2 else ",\n" + " " * (col or 0)
            body = render(val, col, ensure_ascii)
            if index >= len(arr):
                at = sp[path + (len(arr) - 1,)][1]
                ops.append((at, 0, seq, at, at, sep + body))
            else:
                at = sp[path + (index,)][0]
                ops.append((at, 0, seq, at, at, body + sep))
        else:
            raise ValueError(kind)
    ranges = sorted((o[3], o[4]) for o in ops if o[4] > o[3])
    for (a1, b1), (a2, b2) in zip(ranges, ranges[1:]):
        assert b1 <= a2, "overlapping edits"
    new = text
    for _, _, _, s, t, rep in sorted(ops, key=lambda o: (o[0], o[1], o[2]), reverse=True):
        new = new[:s] + rep + new[t:]
    # The same edits on the data: set and add first (their paths use the
    # original indexes), then inserts from the highest index down.
    for e in edits:
        if e[0] == "set":
            _get(expected, e[1][:-1])[e[1][-1]] = e[2]
        elif e[0] == "add":
            _get(expected, e[1])[e[2]] = e[3]
    inserts = [(seq, e) for seq, e in enumerate(edits) if e[0] == "insert"]
    for seq, e in sorted(inserts, key=lambda x: (x[1][2], x[0]), reverse=True):
        _get(expected, e[1]).insert(min(e[2], len(_get(original, e[1]))), e[3])
    if json.loads(new) != expected:
        raise AssertionError("edited text does not parse to the expected data")
    return new
