"""Write script files that work from file:// without fetch or a server."""
import json
from pathlib import Path


def write(path, assignment, value):
    encoded = json.dumps(value, ensure_ascii=False, separators=(",", ":"))
    path.write_text(f"{assignment} = {encoded};\n", encoding="utf-8")


def split(data, output):
    output.mkdir(parents=True, exist_ok=True)
    readings = data["readings"]
    verses = data["verses"]
    chapters = data["chapters"]
    catalog = {key: data[key] for key in ("books", "chapters", "lexemes", "senses", "relations")}
    catalog["readings"] = [row[:7] for row in readings]
    catalog["evidence"] = [[i, v[0], v[3]] for i, v in enumerate(verses) if v[3]]
    catalog["parts"] = {}
    write(output / "atlas.js", "window.ATLAS", catalog)
    for number in range(1, 55):
        rows = [r for r in readings if r[1] == number]
        start, end = rows[0][5], rows[-1][6]
        key = f"p{number:02}"
        write(output / f"{key}.js", f"window.ATLAS.parts.{key}",
              {"readings": rows, "start": start, "verses": verses[start:end + 1]})
    # Chapters can cross parasha boundaries. Keep complete chapter text in
    # small independent groups for comparison, including the rest of the Torah.
    for offset in range(0, len(chapters), 6):
        block = chapters[offset:offset + 6]
        start, end = block[0][3], block[-1][4]
        key = f"c{offset // 6:03}"
        write(output / f"{key}.js", f"window.ATLAS.parts.{key}",
              {"start": start, "verses": verses[start:end + 1]})


if __name__ == "__main__":
    import argparse
    parser = argparse.ArgumentParser()
    parser.add_argument("snapshot", type=Path)
    parser.add_argument("output", type=Path)
    args = parser.parse_args()
    source = args.snapshot.read_text("utf-8").removeprefix("window.ATLAS = ").rstrip(";\n")
    split(json.loads(source), args.output)
