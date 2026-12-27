"""Export an offline browser snapshot from local BHSA and BHSaddons modules."""
import argparse
import csv
import re
from pathlib import Path

from tf.core.fabric import FabricCore
from weights import weighted_edges
from chunks import split


ROOT = Path(__file__).resolve().parents[1]
BOOKS = ("Genesis Exodus Leviticus Numbers Deuteronomy Joshua Judges 1Samuel 2Samuel "
         "1Kings 2Kings Isaiah Jeremiah Ezekiel Hosea Joel Amos Obadiah Jonah Micah Nahum "
         "Habakkuk Zephaniah Haggai Zechariah Malachi Psalms Job Proverbs Ruth Song_of_Songs "
         "Ecclesiastes Lamentations Esther Daniel Ezra Nehemiah 1Chronicles 2Chronicles").split()


def export(bhsa, addons, berean):
    locations = [bhsa, addons / "tf/2021", addons / "aliyah/tf/2021", addons / "lexical/tf/2021",
                 berean / "tf/2021"]
    tf = FabricCore(locations=[str(p.resolve()) for p in locations], silent="deep")
    api = tf.load("lex_utf8 sp language aliyahNumber aliyahName aliyahParasha parashahebr "
                  "w2vAliyahFull w2vAliyahRelated senseId senseLex senseGloss synonym antonym "
                  "senseCosine gloss bsbtext w2vLex", silent="deep")
    if not api:
        raise ValueError("Check BHSA 2021 and BHSaddons paths")
    F, E, L, T = api.F, api.E, api.L, api.T
    names = [re.sub(r"^([12])", r"\1 ", name.replace("_", " ")) for name in BOOKS]
    book_ids = {F.book.v(b): i for i, b in enumerate(F.otype.s("book"))}
    verse_ids = {v: i for i, v in enumerate(F.otype.s("verse"))}
    lex_ids = {v: i for i, v in enumerate(F.otype.s("lex"))}
    lexemes = [re.sub(r"[\u0591-\u05af]", "", F.lex_utf8.v(v)) for v in lex_ids]
    senses = {}
    witness = {}
    for node in F.otype.s("sense"):
        key = F.senseId.v(node)
        senses[key] = [lexemes[lex_ids[F.senseLex.v(node)]], F.senseGloss.v(node)]
        for slot in L.d(node, otype="word"):
            witness[slot] = key
    # Local draft extensions reuse the existing sense IDs and relation judgments.
    for line in (ROOT / "data/extra-senses.txt").read_text("utf-8").splitlines():
        key, *references = line.split("|")
        lex = F.senseLex.v(F.senseId.s(key)[0])
        for ref in references:
            book, number = ref.split()
            verse = T.nodeFromSection((book, *map(int, number.split(":"))))
            slots = [slot for slot in L.d(verse, otype="word")
                     if L.u(slot, otype="lex") == (lex,) and F.language.v(slot) == "Hebrew"]
            if not slots:
                raise ValueError(f"No {key} at {ref}")
            for slot in slots:
                if slot in witness and witness[slot] != key:
                    raise ValueError(f"Conflicting senses at slot {slot}")
                witness[slot] = key
    print(len(witness), "annotated word occurrences")
    relations = []
    with (addons / "lexical/relations.tsv").open(encoding="utf-8") as file:
        for row in csv.DictReader(file, delimiter="\t"):
            a, b = row["left"], row["right"]
            n, m = F.senseId.s(a)[0], F.senseId.s(b)[0]
            weight = dict(api.Es(row["relation"]).f(n))[m]
            cosine = dict(E.senseCosine.f(n))[m]
            relations.append([a, b, row["relation"], weight, cosine, row["basis"]])
    verses = []
    for v in verse_ids:
        _, chapter, number = T.sectionFromNode(v)
        # Use the same ketiv forms and punctuation as BHSA, with slot offsets
        # so a shared lexeme can be highlighted even when its spelling changes.
        text, tokens, annotations, glosses = "", [], [], []
        for slot in L.d(v, otype="word"):
            part = F.g_word_utf8.v(slot)
            if part:
                glosses.append([part, F.gloss.v(slot) or "—"])
            if F.language.v(slot) == "Hebrew" and F.sp.v(slot) in {"subs", "nmpr", "verb", "adjv"}:
                lex = lex_ids[L.u(slot, otype="lex")[0]]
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
        book, chapter = T.sectionFromNode(c)
        section = L.d(c, otype="verse")
        chapters.append([c, book_ids[book], chapter, verse_ids[section[0]], verse_ids[section[-1]]])
    readings = []
    for node in sorted(F.otype.s("aliyah")):
        section = L.d(node, otype="verse")
        start, end = verse_ids[section[0]], verse_ids[section[-1]]
        full = dict(E.w2vAliyahFull.f(node))
        adjusted = dict(E.w2vAliyahRelated.f(node))
        scores = [full.get(ch[0]) for ch in chapters]
        changes = {i: adjusted.get(ch[0]) for i, ch in enumerate(chapters)
                   if full.get(ch[0]) != adjusted.get(ch[0])}
        readings.append([node, F.aliyahParasha.v(node), F.aliyahNumber.v(node),
                         F.aliyahName.v(node), F.parashahebr.v(section[0]),
                         start, end, scores, changes])
    if (len(readings), len(chapters), len(verses)) != (378, 929, 23213):
        raise ValueError("Unexpected corpus size")
    weighted_edges(api, chapters, readings, verses, lex_ids, ROOT / "tf/2021")
    data = dict(books=names, chapters=chapters, readings=readings, verses=verses,
                lexemes=lexemes, senses=senses, relations=relations)
    split(data, ROOT / "data")


if __name__ == "__main__":
    parser = argparse.ArgumentParser()
    parser.add_argument("bhsa", type=Path)
    parser.add_argument("addons", type=Path)
    parser.add_argument("berean", type=Path)
    export(**vars(parser.parse_args()))
