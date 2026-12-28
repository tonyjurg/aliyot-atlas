"""Check the published snapshot. Standard library only."""
import json
import unittest
from collections import Counter
from pathlib import Path

ROOT = Path(__file__).resolve().parents[1]


def part(name):
    text = (ROOT / "docs/data" / f"{name}.js").read_text("utf-8")
    return json.loads(text[text.index(" = ") + 3:].rstrip().rstrip(";"))


def nodes(spec):
    for item in spec.split(","):
        first, _, last = item.partition("-")
        yield from range(int(first), int(last or first) + 1)


def edges(name):
    body = (ROOT / "tf/2021" / f"{name}.tf").read_text("utf-8").split("\n\n", 1)[1]
    result, implicit = {}, 0
    for line in body.splitlines():
        fields = line.split("\t")
        sources = list(nodes(fields[0])) if len(fields) == 3 else [implicit]
        for source in sources:
            implicit = source + 1
            for target in nodes(fields[-2]):
                result[source, target] = int(fields[-1])
    return result


class Snapshot(unittest.TestCase):
    @classmethod
    def setUpClass(cls):
        cls.atlas = part("atlas")
        cls.readings = [r for n in range(1, 55) for r in part(f"p{n:02}")["readings"]]
        cls.verses = [v for i in range(155) for v in part(f"c{i:03}")["verses"]]

    def test_sizes(self):
        self.assertEqual((len(self.readings), len(self.atlas["chapters"]), len(self.verses)),
                         (378, 929, 23213))

    def test_parasha_text_matches_chapter_text(self):
        for number in range(1, 55):
            data = part(f"p{number:02}")
            start = data["start"]
            self.assertEqual(data["verses"], self.verses[start:start + len(data["verses"])])

    def test_tfidf_edges_match_web_data(self):
        chapters = self.atlas["chapters"]
        full, adjusted = {}, {}
        for row in self.readings:
            for i, chapter in enumerate(chapters):
                key = row[0], chapter[0]
                if row[9][i] is not None:
                    full[key] = row[9][i]
                value = row[10].get(str(i), row[9][i])
                if value is not None:
                    adjusted[key] = value
        self.assertEqual(full, edges("w2vTfidfFull"))
        self.assertEqual(adjusted, edges("w2vTfidfRelated"))

    def test_link_counts(self):
        kinds = Counter(pair[2] for pair in part("links")["pairs"])
        self.assertEqual(kinds, {"synonym": 4780, "antonym": 381})


if __name__ == "__main__":
    unittest.main()
