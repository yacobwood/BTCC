"""Tests for json_splice: in-place JSON edits that keep a file's layout."""

import json
import unittest

import json_splice as js

# The season files' quirks: pretty rows, an array closed before its comma,
# a compact array on one line
TEXT = """{
  "results": [
    {
      "pos": 1,
      "driver": "Jason Plato"
    },
    {
      "pos": 2,
      "driver": "Rob Collard"
    }
  ]
  ,
  "lapChart": [1,2,3]
}"""


class TestApply(unittest.TestCase):

    def test_set_changes_only_that_value(self):
        new = js.apply(TEXT, [("set", ("results", 1, "pos"), 0)])
        self.assertEqual(new, TEXT.replace('"pos": 2', '"pos": 0'))

    def test_add_appends_a_key_in_the_objects_own_layout(self):
        new = js.apply(TEXT, [("add", ("results", 1), "status", "DQ")])
        self.assertIn('"driver": "Rob Collard",\n      "status": "DQ"\n    }', new)
        self.assertIn("  ]\n  ,\n", new)  # the odd layout elsewhere is untouched

    def test_inserts_keep_the_given_order(self):
        new = js.apply(TEXT, [("insert", ("results",), 2, {"pos": 3}),
                              ("insert", ("results",), 2, {"pos": 0, "driver": "Árón Taylor-Smith"}),
                              ("insert", ("results",), 0, {"pos": 0})])
        self.assertEqual([r["pos"] for r in json.loads(new)["results"]], [0, 1, 2, 3, 0])
        self.assertIn('"driver": "Árón Taylor-Smith"', new)  # UTF-8 kept, as in the season files
        self.assertIn("    {\n      \"pos\": 3\n    }", new)

    def test_set_and_insert_in_one_array_use_the_original_indexes(self):
        new = js.apply(TEXT, [("insert", ("results",), 0, {"pos": 0}),
                              ("set", ("results", 0, "pos"), 7)])
        self.assertEqual([r["pos"] for r in json.loads(new)["results"]], [0, 7, 2])

    def test_unicode_escapes_when_asked(self):
        new = js.apply(TEXT, [("set", ("results", 0, "driver"), "Árón")], ensure_ascii=True)
        self.assertIn('"\\u00c1r\\u00f3n"', new)


if __name__ == "__main__":
    unittest.main()
