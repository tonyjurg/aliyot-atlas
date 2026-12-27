"""Compute TF-IDF-weighted Word2Vec edges on existing BHSA 2021 nodes."""
from collections import Counter

import numpy as np


def weighted_edges(api, chapters, readings, verses, lex_ids, output):
    F, E, L = api.F, api.E, api.L
    counts = np.zeros(len(lex_ids))
    for slot in F.otype.s("word"):
        if F.language.v(slot) == "Hebrew":
            counts[lex_ids[L.u(slot, otype="lex")[0]]] += 1
    vectors = np.zeros((len(lex_ids), 100))
    for node, value in F.w2vLex.items():
        vectors[lex_ids[node]] = np.fromstring(value, sep=" ")
    active = counts > 0
    vectors[active] -= np.average(vectors, weights=counts, axis=0)
    vectors[active] /= np.linalg.norm(vectors[active], axis=1, keepdims=True)

    def frequencies(start, end):
        return Counter(key for verse in verses[start:end + 1] for key in verse[2][::3])

    documents = [frequencies(c[3], c[4]) for c in chapters]
    df = Counter(key for document in documents for key in document)
    total = sum(bool(doc) for doc in documents)
    idf = {k: 1 + np.log((1 + total) / (1 + freq)) for k, freq in df.items()}

    def profile(freq):
        if not freq:
            return np.zeros(100)
        weights = np.array([(1 + np.log(n)) * idf[k] for k, n in freq.items()])
        result = weights @ vectors[list(freq)]
        return result / np.linalg.norm(result)

    matrix = np.array([profile(doc) for doc in documents])
    full, adjusted = {}, {}
    for row in readings:
        node, start, end = row[0], row[5], row[6]
        source = profile(frequencies(start, end))
        scores = np.rint(matrix @ source * 1_000_000).astype(int).tolist()
        full[node] = {ch[0]: scores[i] for i, ch in enumerate(chapters) if documents[i]}
        adjusted[node] = full[node].copy()
        changes = {}
        for i, (chapter, _, _, first, last) in enumerate(chapters):
            if first > end or last < start:
                continue
            remaining = documents[i] - frequencies(max(start, first), min(end, last))
            if remaining:
                value = round(float(profile(remaining) @ source) * 1_000_000)
                adjusted[node][chapter] = value
            else:
                value = None
                adjusted[node].pop(chapter, None)
            changes[i] = value
        if full[node].keys() != dict(E.w2vAliyahFull.f(node)).keys() or \
                adjusted[node].keys() != dict(E.w2vAliyahRelated.f(node)).keys():
            raise ValueError(f"Unexpected chapter coverage for {node}")
        row.extend([[full[node].get(ch[0]) for ch in chapters], changes])

    edges = {"w2vTfidfFull": full, "w2vTfidfRelated": adjusted}
    meta = {
        "": dict(version="2021", valueType="int", edgeValues=True,
                 source="BHSA 2021 and Tony Jurg BHSaddons",
                 license="CC BY-NC 4.0", licenseUrl="https://creativecommons.org/licenses/by-nc/4.0/",
                 model="Centered Hebrew Word2Vec, log TF, smoothed chapter IDF",
                 chapters=str(total), scale="1000000"),
        "w2vTfidfFull": dict(description="Aliyah to full chapter, TF-IDF weighted Word2Vec cosine x 1000000"),
        "w2vTfidfRelated": dict(description="Aliyah to chapter excluding shared verses, TF-IDF weighted Word2Vec cosine x 1000000"),
    }
    output.mkdir(parents=True, exist_ok=True)
    if not api.TF.save(edgeFeatures=edges, metaData=meta, location=str(output.resolve()), silent="deep"):
        raise ValueError("Text-Fabric export failed")
    for name, mapping in edges.items():
        print(name, sum(map(len, mapping.values())), "edges")
