# Aliyot Atlas · Text-Fabric edges

Load these two features after BHSA 2021 and the BHSaddons aliyah graph. The source nodes are the 378 existing `aliyah` nodes and the targets are BHSA `chapter` nodes. The feature files use the existing node IDs and require no additional structural files.

| Feature | Chapter scope | Edges |
|---|---|---:|
| w2vTfidfFull | Full chapter | 348,894 |
| w2vTfidfRelated | Exclude verses in the source aliyah | 348,871 |

Weights are signed integers. Divide by 1,000,000 to recover the cosine. An absent edge means that no eligible Hebrew content remains. The model excludes Aramaic slots, leaving Daniel 3–7 and Ezra 5 without scores. The adjusted feature omits 23 more comparisons when the entire chapter is shared.

## Local example

Set the paths to the local BHSA 2021 directory, the BHSaddons checkout and the extracted directory containing this README. Run from that last directory.

```python
from pathlib import Path
from tf.core.fabric import FabricCore

bhsa = Path.home() / "text-fabric-data/github/etcbc/bhsa/tf/2021"
addons = Path("D:/tonyj/Onedrive/GitHub/BHSaddons")
tf = FabricCore(locations=[str(bhsa), str(addons / "tf/2021"),
                           str(addons / "aliyah/tf/2021"), str(Path("2021").resolve())])
api = tf.load("aliyahParasha aliyahNumber aliyahName w2vTfidfFull w2vTfidfRelated")
F, E, T = api.F, api.E, api.T
node = next(n for n in F.otype.s("aliyah")
            if F.aliyahName.v(n) == "Shemot" and F.aliyahNumber.v(n) == 6)
for chapter, value in sorted(E.w2vTfidfRelated.f(node), key=lambda pair: -pair[1])[:5]:
    print(T.sectionFromNode(chapter), value / 1_000_000)
```

The first result is Genesis 45 at 0.901883. For the reverse lookup use `E.w2vTfidfRelated.t(chapter)` with a chapter node.

## Method

The input is the BHSaddons 100-dimensional Biblical Hebrew Word2Vec model. The build centers vectors using the Hebrew token-frequency-weighted mean and normalizes each lexeme vector. It uses only Hebrew nouns, proper names, verbs and adjectives. Each lexeme with count n in the passage receives weight `(1 + ln(n)) × (1 + ln(924 / (1 + df)))`, with df the number of chapters containing it among 923 chapters with eligible content. The build normalizes each weighted sum and calculates cosine similarity. For the adjusted edge it removes shared verses before recomputing counts. The IDF stays fixed.

The data derive from [BHSA 2021](https://github.com/ETCBC/bhsa), Eep Talstra Centre for Bible and Computer, Vrije Universiteit Amsterdam, [DOI 10.17026/dans-z6y-skyh](https://doi.org/10.17026/dans-z6y-skyh), and [BHSaddons](https://github.com/tonyjurg/BHSaddons) by Tony Jurg. The derived features carry [CC BY-NC 4.0](https://creativecommons.org/licenses/by-nc/4.0/).
