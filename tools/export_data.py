"""Export an offline browser snapshot from local BHSA and BHSaddons modules."""
import argparse
import hashlib
import json
import re
import subprocess
from pathlib import Path

from tf.core.fabric import FabricCore
from weights import check_stored, directions, weighted_edges
from chunks import split


ROOT = Path(__file__).resolve().parents[1]
BOOKS = ("Genesis Exodus Leviticus Numbers Deuteronomy Joshua Judges 1Samuel 2Samuel "
         "1Kings 2Kings Isaiah Jeremiah Ezekiel Hosea Joel Amos Obadiah Jonah Micah Nahum "
         "Habakkuk Zephaniah Haggai Zechariah Malachi Psalms Job Proverbs Ruth Song_of_Songs "
         "Ecclesiastes Lamentations Esther Daniel Ezra Nehemiah 1Chronicles 2Chronicles").split()


def provenance(lexical, **checkouts):
    """Identify the inputs; a commit is None when a path is not a git checkout."""
    result = {"lexicalSha256": hashlib.sha256(lexical.read_bytes()).hexdigest()}
    for name, path in checkouts.items():
        run = subprocess.run(["git", "-C", str(path), "rev-parse", "HEAD"],
                             capture_output=True, text=True)
        result[name] = run.stdout.strip() if run.returncode == 0 else None
    return result


def export(bhsa, addons, berean, lexical, rebuild_weights):
    locations = [bhsa, addons / "tf/2021", addons / "aliyah/tf/2021", berean / "tf/2021"]
    edge_features = ""
    if not rebuild_weights:
        locations.append(ROOT / "tf/2021")
        edge_features = "w2vTfidfFull w2vTfidfRelated"
    tf = FabricCore(locations=[str(p.resolve()) for p in locations], silent="deep")
    api = tf.load("lex lex_utf8 sp language aliyahNumber aliyahName aliyahParasha parashahebr "
                  "w2vAliyahFull w2vAliyahRelated gloss bsbtext w2vLex " + edge_features, silent="deep")
    if not api:
        raise ValueError("Check BHSA 2021 and BHSaddons paths")
    F, E, L, T = api.F, api.E, api.L, api.T
    names = [re.sub(r"^([12])", r"\1 ", name.replace("_", " ")) for name in BOOKS]
    # Section labels depend on the Text-Fabric language. Keep the BHSA book
    # codes for SHEBANQ, but resolve chapter membership by node identity.
    book_ids = {b: i for i, b in enumerate(F.otype.s("book"))}
    verse_ids = {v: i for i, v in enumerate(F.otype.s("verse"))}
    lex_ids = {v: i for i, v in enumerate(F.otype.s("lex"))}
    codes = [F.lex.v(v) for v in lex_ids]
    lexemes = [re.sub(r"[\u0591-\u05af]", "", F.lex_utf8.v(v)) for v in lex_ids]
    senses = {}
    witness = {}
    catalog = json.loads(lexical.read_text("utf-8"))
    if catalog["schema"] != "bhsa-lexical-web/v1" or catalog["bhsa"] != "2021":
        raise ValueError("Expected the BHSA 2021 lexical web export")
    vectors = directions(api, lex_ids)
    by_sense = {}
    for sense in catalog["senses"]:
        key, lex = sense["id"], sense["lexNode"]
        if key in senses or lex not in lex_ids or F.lex.v(lex) != sense["lex"]:
            raise ValueError(f"Invalid sense {key}")
        senses[key] = [lexemes[lex_ids[lex]], sense["gloss"], sense["lex"]]
        by_sense[key] = vectors[sense["lex"]]
        for example in sense["examples"]:
            slot = example["slot"]
            if (slot in witness or L.u(slot, otype="lex") != (lex,)
                    or F.lex.v(slot) != sense["lex"] or F.language.v(slot) != "Hebrew"):
                raise ValueError(f"Invalid slot {slot} for {key}")
            witness[slot] = key
    print(len(witness), "annotated word occurrences")
    relations = []
    for row in catalog["relations"]:
        a, b = row["left"], row["right"]
        cosine = round(float(by_sense[a] @ by_sense[b]) * 1_000_000)
        relations.append([a, b, row["type"], row["strength"], cosine, row["basis"]])
    verses = []
    for v in verse_ids:
        _, chapter, number = T.sectionFromNode(v)
        # Use the same ketiv forms and punctuation as BHSA, with slot offsets
        # so a shared lexeme can be highlighted even when its spelling changes.
        text, tokens, annotations, glosses = "", [], [], []
        for slot in L.d(v, otype="word"):
            part = F.g_word_utf8.v(slot)
            lex = lex_ids[L.u(slot, otype="lex")[0]]
            if part:
                glosses.append([part, F.gloss.v(slot) or "—", lex])
            if F.language.v(slot) == "Hebrew" and F.sp.v(slot) in {"subs", "nmpr", "verb", "adjv"}:
                tokens.extend((lex, len(text), len(part)))
            if slot in witness:
                annotations.append(witness[slot])
            text += part + F.trailer_utf8.v(slot)
        if text != T.text(v, fmt="text-orig-full-ketiv"):
            raise ValueError(f"Text mismatch at {v}")
        translation = F.bsbtext.v(v)
        if not translation:
            raise ValueError(f"Missing Berean text at {v}")
        verses.append([f"{chapter}:{number}", text.strip(), tokens, annotations, translation, glosses])
    chapters = []
    for c in F.otype.s("chapter"):
        book, = L.u(c, otype="book")
        _, chapter = T.sectionFromNode(c)
        section = L.d(c, otype="verse")
        chapters.append([c, book_ids[book], chapter, verse_ids[section[0]], verse_ids[section[-1]]])
    readings = []
    for node in sorted(F.otype.s("aliyah")):
        section = L.d(node, otype="verse")
        start, end = verse_ids[section[0]], verse_ids[section[-1]]
        row = [node, F.aliyahParasha.v(node), F.aliyahNumber.v(node),
               F.aliyahName.v(node), F.parashahebr.v(section[0]), start, end]
        for prefix in ("w2vAliyah", "w2vTfidf"):
            if prefix == "w2vTfidf" and rebuild_weights:
                continue
            full = dict(api.Es(prefix + "Full").f(node))
            adjusted = dict(api.Es(prefix + "Related").f(node))
            if not full or not adjusted:
                raise ValueError(f"Missing {prefix} weights for {node}")
            scores = [full.get(ch[0]) for ch in chapters]
            changes = {i: adjusted.get(ch[0]) for i, ch in enumerate(chapters)
                       if full.get(ch[0]) != adjusted.get(ch[0])}
            row.extend([scores, changes])
        readings.append(row)
    if (len(readings), len(chapters), len(verses)) != (378, 929, 23213):
        raise ValueError("Unexpected corpus size")
    if rebuild_weights:
        weighted_edges(api, chapters, readings, verses, codes, vectors, ROOT / "tf/2021")
    else:
        check_stored(api, chapters, readings, verses, codes, vectors)
    data = dict(books=names, bhsaBooks=[F.book.v(b) for b in book_ids], chapters=chapters, readings=readings, verses=verses,
                lexemes=lexemes, codes=codes, senses=senses, relations=relations,
                hebrewIds=[lex_ids[n] for n, _ in F.w2vLex.items()],
                proposals=catalog.get("proposals", []))
    data["provenance"] = provenance(lexical, bhsa=bhsa, addons=addons, berean=berean)
    split(data, ROOT / "docs/data")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("bhsa", type=Path)
    parser.add_argument("addons", type=Path)
    parser.add_argument("berean", type=Path)
    parser.add_argument("lexical", type=Path, help="BHSA-Lexical-Relations dist/lexical.json")
    parser.add_argument("--rebuild-weights", action="store_true", help="Regenerate TF-IDF edges explicitly")
    export(**vars(parser.parse_args()))
