# Aliyot Atlas

Compare one of the 378 aliyot with Tanakh chapters using the BHSaddons Biblical Hebrew Word2Vec graph.

## Open locally

Extract the ZIP and open `index.html` in a recent browser. Keep the entire `data` folder together. The app loads the selected reading and comparison chapter locally. It needs no server, accounts, package installation or network connection.

## Compare passages

1. Select one of the 54 parashot and an aliyah from 1 through 7. The range in the header and the fixed reading title belongs to the selected aliyah.
2. Choose a scoring mode. **Exclude shared verses** is the default. **Include shared verses** uses the full chapter.
3. Filter the list by Torah, Nevi’im or Ketuvim, or type part of a chapter name, such as `Psalms 104`. Click a chapter to read the pair. The ranking is relative to the filtered list.
4. Click a shared Hebrew lemma to highlight its occurrences in both panes. Click it again to clear the highlight. Turn off vowel points for consonantal reading.
5. Select **With links** to show only chapters with annotated pairs. The number beside this filter counts matching chapters under the current scope and search. Open **Lexical links** for the paired senses, verse references and editorial weights. An empty list means the pilot has no annotation linking the passages.
6. Turn on **Berean text** for the aligned English verse or **Glosses** for short English meanings immediately beneath each Hebrew word. The Hebrew stays in its original right-to-left order. A dot separates the glosses of attached word parts. These controls work independently. The BHSA glosses may differ from the contextual translation.
7. Turn on **TF-IDF weighting** to reduce the influence of common lemmas and repetition. Use **CSV** to export the visible ranking, including BHSA chapter IDs, aliyah IDs, scores, weighting and chapter scope.

## Review and extend lexical links

Choose **Review links** in the header to inspect every proposed pair. From a comparison, use **Lexical links** and **Review this link** to open that specific pair. Expand a reference to read the Hebrew verse and its Berean translation. The two columns show the occurrences assigned to each sense. Compare the context with the proposed relation and its strength.

Choose **Accept**, **Revise** or **Reject** and add notes. The app saves decisions in browser storage when available. Use **Export review CSV** to keep a copy of the complete review, including the stable sense IDs and evidence. The review is a record of your judgments. Applying changes to the dataset requires editing the source tables and rebuilding.

For more examples of an existing sense, add BHSA references to `data/extra-senses.txt`. For a new sense, add its unique ID, BHSA lex node, lex code, description and verse evidence to BHSaddons `lexical/senses.tsv`. Add the pair once in `lexical/relations.tsv` with its two sense IDs, relation type, strength and rationale. Rebuild the lexical module with BHSaddons `scripts/build_lexical.py`, then regenerate the app using the command below. Check the cited passages for ambiguity before approving a pair.

## Reading the results

The 100-dimensional Word2Vec model was trained on Hebrew BHSA lexemes using continuous bag of words within verses. Each passage vector combines centered, normalized word vectors for nouns, names, verbs and adjectives. The score is cosine similarity, ranging from −1 to 1. It measures similarity of usage patterns. Shared vocabulary, names and formulas can all affect it. A high score is a reason to compare the passages closely.

The snapshot contains 348,894 full-chapter scores and 348,871 overlap-adjusted scores. A chapter with no remaining content is omitted from the ranking. The six chapters without Hebrew content under the model's language filter are Daniel 3–7 and Ezra 5. The displayed text follows BHSA 2021 ketiv and verse numbering. Mixed-language chapters still display their complete text except for excluded verses.

The lexical pilot covers 63 senses, 360 annotated word occurrences, 15 proposed synonym pairs and 17 proposed antonym pairs. Its editorial weights of 1–3 are separate from the learned cosines. The app only displays a link when both senses have annotated occurrences on opposite sides of the comparison. The annotations are drafts and do not alter the chapter rankings. In the default scope, 72 of 378 aliyot have at least one linked chapter.

The original BHSaddons graph supplies 101 occurrences. The app adds 259 draft occurrences through `data/extra-senses.txt`. Each line contains a sense ID followed by BHSA references separated by vertical bars. The exporter checks the Hebrew lexeme and applies that sense to its occurrences in each listed verse. If the verse uses the same lexeme in different senses, leave it out until individual slots can be assigned. The sense judgments require independent review.

### Optional TF-IDF weighting

Both modes exclude prepositions, articles, conjunctions and other parts of speech outside the selected content categories. The original mode counts each eligible occurrence equally. For TF-IDF, the weight of a lemma occurring n times in a passage is `(1 + ln(n)) × (1 + ln(924 / (1 + df)))`. Here df counts chapters containing that lemma among the 923 chapters with Hebrew content. The build uses the same fixed chapter frequencies for both sides. For shared-verse exclusion it recomputes the target counts after removing the shared verses. The weighted sum of centered, unit-length lexeme vectors is normalized before taking the cosine.

The weighting changes the rankings. Its usefulness for identifying literary parallels requires comparison against known examples.

### Example checks

- Bereshit, aliyah 1, Genesis 1:1–2:3. With overlap excluded, Genesis 2 ranks first at 0.859211 and the right pane starts at 2:4. With overlap included, Genesis 1 ranks first at 0.997773.
- Bereshit, aliyah 2, Genesis 2:4–19. With overlap excluded, Genesis 1 scores 0.890415 and Psalms 104 scores 0.869606.
- Shemot, aliyah 6, Exodus 4:18–31. With overlap excluded, the original top match is Exodus 18 at 0.876310. With TF-IDF enabled, Genesis 45 ranks first at 0.901883.
- For Shemot, aliyah 6, select **With links** to see 12 chapters with annotations. Deuteronomy 1 includes a link between the two Hebrew expressions for the inner self, לב and לבב.

## Repository

- `index.html`, `style.css`, `app.js` contain the interface and offline logic.
- `data/atlas.js` contains the catalogue, lexemes and sparse lexical evidence. The 54 files `p01.js` through `p54.js` each contain one parasha's text and its seven score sets. The `c000.js` through `c154.js` files hold small groups of up to six complete chapters. The browser requests these as needed, including when a chapter crosses a parasha boundary. The scores are integer millionths from the Text-Fabric edges. Each reading contains the full score array and a sparse map of changed or missing scores for the adjusted mode.
- `tools/chunks.py` writes the offline data files. The opening selection loads about 532 KB of data before transfer compression. When hosted, inspect the browser Network panel for the actual transferred size and the `Content-Encoding` response header.
- `tools/export_data.py` rebuilds the snapshot and Text-Fabric edges. Install Python, NumPy and Text-Fabric only for this step. Supply the original BHSA 2021 feature directory, the BHSaddons repository root with its standard, aliyah and lexical modules, and the BHSA Berean feature repository root.

```sh
python tools/export_data.py PATH_TO_BHSA_TF_2021 PATH_TO_BHSADDONS PATH_TO_BHSA_BEREAN
```

The `tf/2021` directory contains the optional weighted edge features. See [Text-Fabric usage](tf/README.md).

## Attribution and use

The Berean Standard Bible is public domain. The verse alignment comes from Tony Jurg’s [BHSA Berean Bible feature](https://github.com/tonyjurg/BHSA-Berean-Bible-Feature), based on the [Hebrew to English mapping](https://github.com/tuxr/bible-data/blob/main/Sources/BibleFormat/Resources/versification/heb-eng.json) derived from TVTMS by STEPBible.org, Tyndale House Cambridge ([CC BY 4.0](https://creativecommons.org/licenses/by/4.0/)). The app uses BHSA references, including separate Psalm headings. [Berean Bible Translation Committee](https://berean.bible/terms.htm)

The TJ Engineering logo and link come from the local BHSaddons project.

The bundled data are derived from [BHSA 2021](https://github.com/ETCBC/bhsa), Eep Talstra Centre for Bible and Computer, Vrije Universiteit Amsterdam, [DOI 10.17026/dans-z6y-skyh](https://doi.org/10.17026/dans-z6y-skyh), and Tony Jurg's [BHSaddons](https://github.com/tonyjurg/BHSaddons). The underlying Hebrew text is based on Biblia Hebraica Stuttgartensia, fifth revised edition, Deutsche Bibelgesellschaft. The snapshot includes the local BHSaddons aliyah graph and lexical pilot. The bundled data retain the [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/) attribution and noncommercial conditions. Retain the attribution when sharing the data.
