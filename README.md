[![Project Status: WIP – Initial development is in progress, but there has not yet been a stable, usable release suitable for the public.](https://www.repostatus.org/badges/latest/wip.svg)](https://www.repostatus.org/#wip) 

# Aliyot Atlas

Compare one of the 378 aliyot with Tanakh chapters using the BHSaddons Biblical Hebrew Word2Vec graph.

[**Tony Jurg (@tonyjurg)**](https://github.com/tonyjurg) maintains Aliyot Atlas and the BHSaddons data behind its chapter comparisons.

## Open locally

Open [docs/index.html](docs/index.html) in a recent browser. Keep the entire `docs/` directory together. The app loads the selected reading and comparison chapter locally. It needs no server, accounts, package installation or network connection.

## Links to a reading

Copy the browser address to share the current comparison. [Shemot, aliyah 1](https://tonyjurg.github.io/aliyot-atlas/?parasha=13&aliyah=1) opens the highest-ranked chapter. Use the annual parasha number (1–54) or the name shown in the selector, and an aliyah number (1–7). Both default to 1.

- `chapter` takes the displayed book and chapter, such as `Exodus+3`. If it falls outside the filtered results, Atlas opens the first available match.
- `mode=full` includes shared verses. `tfidf=1` enables TF-IDF weighting.
- `division` accepts `0` for Torah, `1` for Nevi’im and `2` for Ketuvim.
- `links=synonym` or `links=antonym` selects the link type. `strength=2` keeps links rated 2 or 3, and `strength=3` keeps only the strongest links. `linked=1` limits the ranking to chapters with links. `tab=links` opens the links tab.
- `berean=1`, `glosses=1` and `codes=1` show the translation, glosses and BHSA lex codes. `marks=0` hides vowel points.

## Compare passages

1. Select one of the 54 parashot and an aliyah from 1 through 7. The range in the header and the fixed reading title belongs to the selected aliyah.
2. Choose a scoring mode. **Exclude shared verses** is the default. **Include shared verses** uses the full chapter.
3. Filter the list by Torah, Nevi’im or Ketuvim, or type part of a chapter name, such as `Psalms 104`. Click a chapter to read the pair. The ranking is relative to the filtered list.
4. Click shared Hebrew lemmas to highlight each selected term in both panes. Click a selected term again to remove just that highlight. Use the checkmark beside Shared lemmas to select or clear all. Turn off vowel points for consonantal reading.
5. Select **With links** to show only chapters with matching pairs. Choose synonyms, antonyms or both and set the minimum **Link strength**. The strength filter changes the matching pairs and the **With links** results. Open **Lexical links** for the paired lexemes, full verse references and editorial weights. Click a verse reference in either passage or the links panel to open it in SHEBANQ.
6. Turn on **Berean text** for the aligned English verse or **Glosses** for short English meanings immediately beneath each Hebrew word. The Hebrew stays in its original right-to-left order. A dot separates the glosses of attached word parts. These controls work independently. The BHSA glosses may differ from the contextual translation.
7. Turn on **TF-IDF weighting** to reduce the influence of common lemmas and repetition. Use **CSV** to export the visible ranking, including BHSA chapter IDs, aliyah IDs, scores, weighting and chapter scope.

## Lexeme identity

The analysis uses the full BHSA 2021 Hebrew [lex](https://etcbc.github.io/bhsa/features/lex/) code, including every disambiguating `=` and the part-of-speech suffix. The Hebrew spelling is a display label. The browser stores compact lexeme indices and resolves them through the code table in `docs/data/atlas.js`. The importer checks every Hebrew word slot against the corresponding lex node and rejects duplicate codes within Hebrew. Aramaic has its own vocabulary and is outside the scoring model.

Enable **BHSA lex** for the codes beneath the Hebrew word parts and alongside shared lemmas. The lexical links panel shows both codes. For example, `RMWN==/` in 2 Kings 5:18 and `RMWN===/` in 2 Samuel 4 are distinct despite their identical Hebrew spelling. The model learns separate vectors for them. If a single code has multiple editorial senses, the sense assignments still depend on the individual word slots.

## Lexical evidence

The comparison uses all 4,780 synonym pairs and 381 antonym pairs from the draft-inclusive export, matched by full Hebrew lexeme code. Both the original sense links and the wider proposals are active. The app distinguishes synonyms from antonyms and does not distinguish their review status. These links support exploration and may need correction in the BHSA Sense Editor. They do not change the chapter scores.

Maintain the sense inventory and relation judgments in the separate BHSA-Lexical-Relations catalog. Export its validated `lexical.json` and rebuild the browser snapshot using the command below. The comparison uses the latest generated snapshot.

## Reading the results

The 100-dimensional Word2Vec model was trained on Hebrew BHSA lexemes using continuous bag of words within verses. Each passage vector combines centered, normalized word vectors for nouns, names, verbs and adjectives. The score is cosine similarity, ranging from −1 to 1. It measures similarity of usage patterns. Shared vocabulary, names and formulas can all affect it. A high score is a reason to compare the passages closely.

The snapshot contains 348,894 full-chapter scores and 348,871 overlap-adjusted scores. A chapter with no remaining content is omitted from the ranking. The six chapters without Hebrew content under the model's language filter are Daniel 3–7 and Ezra 5. The displayed text follows BHSA 2021 ketiv and verse numbering. Mixed-language chapters still display their complete text except for excluded verses.

The shared catalog combines 101 original BHSaddons occurrences with 259 additional draft occurrences. Each annotation identifies a specific BHSA word slot. The importer checks that the slot belongs to the intended lexeme. The sense judgments require independent review.

### Optional TF-IDF weighting

Both modes exclude prepositions, articles, conjunctions and other parts of speech outside the selected content categories. The original mode counts each eligible occurrence equally. For TF-IDF, the weight of a lemma occurring n times in a passage is `(1 + ln(n)) × (1 + ln(924 / (1 + df)))`. Here df counts chapters containing that lemma among the 923 chapters with Hebrew content. The build uses the same fixed chapter frequencies for both sides. For shared-verse exclusion it recomputes the target counts after removing the shared verses. The weighted sum of centered, unit-length lexeme vectors is normalized before taking the cosine.

The weighting changes the rankings. Its usefulness for identifying literary parallels requires comparison against known examples.

### Example checks

- Bereshit, aliyah 1, Genesis 1:1–2:3. With overlap excluded, Genesis 2 ranks first at 0.859211 and the right pane starts at 2:4. With overlap included, Genesis 1 ranks first at 0.997773.
- Bereshit, aliyah 2, Genesis 2:4–19. With overlap excluded, Genesis 1 scores 0.890415 and Psalms 104 scores 0.869606.
- Shemot, aliyah 6, Exodus 4:18–31. With overlap excluded, the original top match is Exodus 18 at 0.876310. With TF-IDF enabled, Genesis 45 ranks first at 0.901883.
- For Shemot, aliyah 6, compare Psalms 104. The synonym panel includes the two Hebrew expressions for the inner self, לב and לבב, at Exodus 4:21 and Psalms 104:15.

## Repository

- `docs/` is the complete static web app and the directory to publish. The interface and offline logic live in `index.html`, `style.css` and `app.js`.
- `docs/data/atlas.js` contains the catalogue, lexeme codes and BHSA book names. The 54 files `p01.js` through `p54.js` each contain one parasha's text and its seven score sets. The `c000.js` through `c154.js` files hold small groups of up to six complete chapters. The browser requests these as needed, including when a chapter crosses a parasha boundary. The scores are integer millionths from the Text-Fabric edges. Each reading contains the full score array and a sparse map of changed or missing scores for the adjusted mode.
- `tools/chunks.py` writes the offline data files. The app loads the lexical index in `docs/data/links.js` with the selected reading. When hosted, inspect the browser Network panel for the actual transferred size and the `Content-Encoding` response header.
- `tools/export_data.py` rebuilds the browser snapshot. Run from the repository root with Python, NumPy and Text-Fabric. The inputs are BHSA 2021, BHSaddons with its standard and aliyah modules, the BHSA Berean feature repository and the validated web export from BHSA-Lexical-Relations. The current snapshot uses the draft-inclusive export. The `provenance` entry in `docs/data/atlas.js` records the lexical file’s SHA-256 hash and the Git revisions of the three source datasets when available.

```sh
python tools/export_data.py PATH_TO_BHSA_TF_2021 PATH_TO_BHSADDONS PATH_TO_BHSA_BEREAN PATH_TO_LEXICAL_JSON
```

The importer reads the existing weighted edge features in `tf/2021`. Add `--rebuild-weights` only when explicitly regenerating those features. See [Text-Fabric usage](tf/README.md).

For GitHub Pages, open **Settings > Pages**, choose **Deploy from a branch**, select **main** and **/docs**, then save. See [GitHub Pages publishing sources](https://docs.github.com/en/pages/getting-started-with-github-pages/configuring-a-publishing-source-for-your-github-pages-site).

## Attribution and use

The Berean Standard Bible is public domain. The verse alignment comes from Tony Jurg’s [BHSA Berean Bible feature](https://github.com/tonyjurg/BHSA-Berean-Bible-Feature), based on the [Hebrew to English mapping](https://github.com/tuxr/bible-data/blob/main/Sources/BibleFormat/Resources/versification/heb-eng.json) derived from TVTMS by STEPBible.org, Tyndale House Cambridge ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The app uses BHSA references, including separate Psalm headings. [Berean Bible Translation Committee](https://berean.bible/terms.htm)

The bundled data are derived from [BHSA 2021](https://github.com/ETCBC/bhsa), Eep Talstra Centre for Bible and Computer, Vrije Universiteit Amsterdam, [DOI 10.17026/dans-z6y-skyh](https://doi.org/10.17026/dans-z6y-skyh), and Tony Jurg's [BHSaddons](https://github.com/tonyjurg/BHSaddons). The underlying Hebrew text is based on Biblia Hebraica Stuttgartensia, fifth revised edition, (c) Deutsche Bibelgesellschaft. The snapshot includes the local BHSaddons aliyah graph and lexical pilot text fabric features. The bundled data retain the [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) attribution and noncommercial conditions. Retain the attribution when sharing the data.
