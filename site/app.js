"use strict";

const {books, chapters, readings, lexemes, senses, relations, evidence, parts} = window.ATLAS;
const verses = [];
const requests = new Map();
let revision = 0;

function loadPart(key) {
  if (parts[key]) return Promise.resolve(parts[key]);
  if (requests.has(key)) return requests.get(key);
  const task = new Promise((resolve, reject) => {
    const script = document.createElement("script");
    script.src = "data/" + key + ".js";
    script.onload = () => {
      script.remove();
      if (!parts[key]) return reject(new Error(key));
      const {start, verses: block} = parts[key];
      block.forEach((v, i) => { verses[start + i] = v; });
      resolve(parts[key]);
    };
    script.onerror = () => {
      script.remove();
      reject(new Error(key));
    };
    document.head.append(script);
  }).finally(() => requests.delete(key));
  requests.set(key, task);
  return task;
}

function loadError(error) {
  el("empty").hidden = false;
  el("empty").textContent = "Could not load data/" + error.message +
    ".js. Extract the complete ZIP and reopen index.html.";
}
const el = id => document.getElementById(id);
const divisions = ["Torah", "Nevi’im", "Ketuvim"];
const division = book => book < 5 ? 0 : book < 26 ? 1 : 2;
const chapterName = index => books[chapters[index][1]] + " " + chapters[index][2];
const format = weight => (weight / 1e6).toFixed(6);
const clean = string => string.replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g, "");
const parasha = el("parasha");
let aliyah = 1;
let reading, ranked, selected, highlight, linked;
let showLinks = false;

for (const row of readings) {
  if (row[2] === 1) parasha.add(new Option(row[3], row[1]));
}
for (let i = 1; i <= 7; i++) {
  const button = document.createElement("button");
  button.textContent = i;
  button.setAttribute("aria-label", "Aliyah " + i);
  button.onclick = () => {
    aliyah = i;
    loadReading();
  };
  el("aliyot").append(button);
}

function reference() {
  const first = verses[reading[5]][0];
  const last = verses[reading[6]][0];
  const book = books[chapters.find(c => c[3] <= reading[5] && c[4] >= reading[5])[1]];
  const end = first.split(":")[0] === last.split(":")[0] ? last.split(":")[1] : last;
  return book + " " + first + "–" + end;
}

async function loadReading() {
  const current = ++revision;
  reading = null;
  const key = "p" + parasha.value.padStart(2, "0");
  el("rankings").replaceChildren();
  el("export").disabled = true;
  el("summary").hidden = el("notice").hidden = el("passages").hidden = el("links").hidden = true;
  document.querySelector(".tabs").hidden = true;
  el("empty").hidden = false;
  el("empty").textContent = "Loading reading…";
  let part;
  try {
    part = await loadPart(key);
  } catch (error) {
    if (current === revision) loadError(error);
    return;
  }
  if (current !== revision) return;
  reading = part.readings[aliyah - 1];
  for (const [i, button] of [...el("aliyot").children].entries()) {
    button.setAttribute("aria-pressed", i + 1 === aliyah);
  }
  el("hebrew-name").textContent = reading[4];
  el("reference").textContent = "Aliyah " + aliyah + " · " + reference();
  el("search").value = "";
  refresh();
}

function score(index) {
  const offset = el("tfidf").checked ? 9 : 7;
  const changes = reading[offset + 1];
  if (el("mode").value === "adjusted" && Object.hasOwn(changes, index)) return changes[index];
  return reading[offset][index];
}

function refresh() {
  if (!reading) return;
  ++revision;
  const query = el("search").value.trim().toLowerCase().replace(/\s+/g, " ");
  const scope = el("division").value;
  ranked = chapters.map((chapter, index) => ({index, weight: score(index)}))
    .filter(({index, weight}) => weight !== null &&
      (scope === "all" || division(chapters[index][1]) === Number(scope)) &&
      chapterName(index).toLowerCase().includes(query))
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  const annotations = (start, end, exclude) => evidence.filter(([i]) =>
    i >= start && i <= end && (!exclude || i < reading[5] || i > reading[6]));
  const left = annotations(reading[5], reading[6], false);
  linked = new Map();
  for (const {index} of ranked) {
    const [, , , start, end] = chapters[index];
    const right = annotations(start, end, el("mode").value === "adjusted");
    const matches = findLinks(left, right);
    if (matches.length) linked.set(index, matches);
  }
  el("linked-count").textContent = linked.size;
  if (el("linked").checked) ranked = ranked.filter(({index}) => linked.has(index));
  el("count").textContent = ranked.length + (ranked.length === 1 ? " chapter" : " chapters");
  el("export").disabled = !ranked.length;
  const list = el("rankings");
  list.replaceChildren();
  const items = document.createDocumentFragment();
  ranked.forEach(({index, weight}, position) => {
    const row = document.createElement("button");
    row.className = "row" + (weight < 0 ? " negative" : "");
    row.innerHTML = '<span class="ordinal"></span><span class="row-name"><span></span>' +
      '<span class="track"><span class="fill"></span></span></span><span class="row-score"></span>';
    row.querySelector(".ordinal").textContent = position + 1;
    const name = row.querySelector(".row-name span");
    name.textContent = chapterName(index);
    if (linked.has(index)) {
      const badge = document.createElement("span");
      badge.className = "link-badge";
      badge.textContent = linked.get(index).length + " links";
      if (linked.get(index).length === 1) badge.textContent = "1 link";
      name.append(badge);
    }
    row.querySelector(".fill").style.width = Math.abs(weight) / 10000 + "%";
    row.querySelector(".row-score").textContent = format(weight);
    row.onclick = () => choose(position);
    items.append(row);
  });
  list.append(items);
  list.scrollTop = 0;
  el("empty").hidden = !!ranked.length;
  el("summary").hidden = !ranked.length;
  document.querySelector(".tabs").hidden = !ranked.length;
  if (!ranked.length) {
    el("empty").textContent = el("linked").checked
      ? "No annotated links for this selection. Clear With links to see all scored chapters, or try Bereshit, aliyah 1."
      : "No scored chapters match this search. Try another book or clear the search.";
    el("notice").hidden = el("links").hidden = el("passages").hidden = true;
    return;
  }
  choose(0);
}

function passage(start, end, exclude) {
  const result = [];
  for (let i = start; i <= end; i++) {
    if (!exclude || i < reading[5] || i > reading[6]) result.push(verses[i]);
  }
  return result;
}

function vocabulary(section) {
  const counts = new Map();
  for (const [, , tokens] of section) {
    for (let i = 0; i < tokens.length; i += 3) {
      const key = tokens[i];
      counts.set(key, (counts.get(key) || 0) + 1);
    }
  }
  return counts;
}

function renderTerms(left, right) {
  const a = vocabulary(left), b = vocabulary(right);
  const common = [...a.keys()].filter(k => b.has(k))
    .sort((x, y) => b.get(y) * a.get(y) - b.get(x) * a.get(x));
  el("term-count").textContent = common.length;
  el("terms").classList.remove("expanded");
  el("more-terms").textContent = "Show all";
  el("more-terms").setAttribute("aria-expanded", "false");
  el("more-terms").hidden = !common.length;
  el("terms").replaceChildren();
  if (!common.length) el("terms").textContent = "None in this pair";
  for (const key of common) {
    const button = document.createElement("button");
    button.textContent = lexemes[key];
    button.dir = "rtl";
    button.lang = "he";
    button.title = "Aliyah: " + a.get(key) + " · Chapter: " + b.get(key);
    button.setAttribute("aria-pressed", "false");
    button.onclick = () => {
      highlight = highlight === key ? null : key;
      for (const chip of el("terms").children) chip.setAttribute("aria-pressed", chip === button && highlight !== null);
      renderPassages();
    };
    el("terms").append(button);
  }
  el("terms").scrollTop = 0;
}

function verseWords(text, tokens, glosses, display) {
  const fragment = document.createDocumentFragment();
  const hits = new Set();
  for (let i = 0; i < tokens.length; i += 3) {
    if (tokens[i] === highlight) hits.add(tokens[i + 1]);
  }
  const showGlosses = el("glosses").checked;
  let offset = 0;
  let word, meaning;
  for (const [part, gloss] of glosses) {
    const start = text.indexOf(part, offset);
    const separator = text.slice(offset, start);
    if (separator || !word) {
      if (word && separator.startsWith("־")) {
        word.append("־");
        fragment.append(display(separator.slice(1)));
      } else {
        fragment.append(display(separator));
      }
      const wrapper = document.createElement("span");
      wrapper.className = "word";
      word = document.createElement("span");
      wrapper.append(word);
      if (showGlosses) {
        meaning = document.createElement("span");
        meaning.className = "gloss";
        meaning.dir = "ltr";
        meaning.lang = "en";
        wrapper.append(meaning);
      }
      fragment.append(wrapper);
    }
    if (hits.has(start)) {
      const mark = document.createElement("mark");
      mark.textContent = display(part);
      word.append(mark);
    } else {
      word.append(display(part));
    }
    if (showGlosses) {
      if (meaning.textContent) meaning.append(" · ");
      meaning.append(gloss);
    }
    offset = start + part.length;
  }
  if (word) word.append(display(text.slice(offset)));
  return fragment;
}

function renderText(id, section) {
  const panel = el(id);
  const fragment = document.createDocumentFragment();
  const display = text => el("marks").checked ? text : clean(text);
  for (const [ref, text, tokens, , translation, glosses] of section) {
    const row = document.createElement("div");
    row.className = "verse";
    const number = document.createElement("small");
    number.textContent = ref;
    const p = document.createElement("p");
    p.lang = "he";
    p.dir = "rtl";
    p.append(verseWords(text, tokens, glosses, display));
    row.append(number, p);
    if (el("berean").checked) {
      const english = document.createElement("div");
      english.className = "translation";
      english.textContent = translation;
      row.append(english);
    }
    fragment.append(row);
  }
  panel.replaceChildren(fragment);
  panel.scrollTop = 0;
  const match = panel.querySelector("mark");
  if (match) panel.scrollTop = Math.max(0, match.getBoundingClientRect().top - panel.getBoundingClientRect().top - 55);
}

function renderPassages() {
  renderText("left-text", selected.left);
  renderText("right-text", selected.right);
}

function findLinks(left, right) {
  const occurrences = section => new Set(section.flatMap(v => v[2]));
  const a = occurrences(left), b = occurrences(right);
  const matches = [];
  for (const [x, y, kind, strength, cosine, basis] of relations) {
    if (a.has(x) && b.has(y)) matches.push([x, y, kind, strength, cosine, basis]);
    else if (a.has(y) && b.has(x)) matches.push([y, x, kind, strength, cosine, basis]);
  }
  return matches;
}

function renderLinks(index) {
  const matches = linked.get(index) || [];
  el("link-count").textContent = matches.length;
  const box = el("links");
  box.replaceChildren();
  const note = document.createElement("p");
  note.textContent = matches.length
    ? "Draft sense links between the aliyah and chapter. Strength is an editorial rating from 1 to 3."
    : "No annotated synonym or antonym pairs connect these passages. " +
      (linked.size ? "Select With links to see matching chapters." : "Try Bereshit, aliyah 1, with Genesis 2.");
  box.append(note);
  for (const [x, y, kind, strength, cosine, basis] of matches) {
    const row = document.createElement("article");
    row.className = "link";
    const label = document.createElement("strong");
    label.textContent = senses[x][0] + " ↔ " + senses[y][0];
    const tag = document.createElement("span");
    tag.textContent = kind + " · " + strength + "/3";
    const meaning = document.createElement("p");
    meaning.textContent = senses[x][1] + " → " + senses[y][1] + " · Lexeme cosine " + format(cosine);
    const reason = document.createElement("p");
    reason.textContent = basis;
    const locations = document.createElement("p");
    const refs = (section, sense) => section.filter(v => v[3].includes(sense)).map(v => v[0]).join(", ");
    locations.textContent = "Aliyah " + refs(selected.left, x) + " ↔ " +
      books[chapters[index][1]] + " " + refs(selected.right, y);
    const review = document.createElement("button");
    review.className = "review-pair";
    review.textContent = "Review this link";
    review.onclick = () => openReview(relations.findIndex(([a, b]) =>
      (a === x && b === y) || (a === y && b === x)));
    row.append(label, tag, meaning, locations, reason, review);
    box.append(row);
  }
}

function setTab(links) {
  showLinks = links;
  el("passages-tab").setAttribute("aria-pressed", !links);
  el("links-tab").setAttribute("aria-pressed", links);
  el("passages").hidden = el("pointing").hidden = links;
  el("links").hidden = !links;
}

async function choose(position) {
  const current = ++revision;
  const {index, weight} = ranked[position];
  const [id, book, , start, end] = chapters[index];
  for (const [i, row] of [...el("rankings").children].entries()) row.setAttribute("aria-pressed", i === position);
  el("location").textContent = divisions[division(book)] + " · Rank " + (position + 1);
  el("chapter-title").textContent = chapterName(index);
  el("weight").textContent = format(weight);
  el("left-title").textContent = reading[3] + " · Aliyah " + aliyah;
  const range = document.createElement("span");
  range.textContent = reference();
  el("left-title").append(range);
  el("right-title").textContent = chapterName(index);
  const exclude = el("mode").value === "adjusted";
  const overlap = Math.max(0, Math.min(end, reading[6]) - Math.max(start, reading[5]) + 1);
  el("notice").hidden = !overlap;
  el("notice").textContent = overlap + " shared " + (overlap === 1 ? "verse" : "verses") +
    (exclude ? " excluded from the chapter text and score." : " included in the chapter text and score.");
  if (!verses[start] || !verses[end]) {
    el("passages").hidden = el("links").hidden = true;
    el("empty").hidden = false;
    el("empty").textContent = "Loading chapter…";
    try {
      await loadPart("c" + String(Math.floor(index / 6)).padStart(3, "0"));
    } catch (error) {
      if (current === revision) loadError(error);
      return;
    }
    if (current !== revision) return;
  }
  el("empty").hidden = true;
  selected = {id, left: passage(reading[5], reading[6], false), right: passage(start, end, exclude)};
  highlight = null;
  setTab(showLinks);
  renderTerms(selected.left, selected.right);
  renderPassages();
  renderLinks(index);
}

function saveCsv(rows, filename) {
  const csv = rows.map(row => row.map(x => '"' + String(x).replaceAll('"', '""') + '"').join(",")).join("\r\n");
  const url = URL.createObjectURL(new Blob(["\ufeff", csv], {type: "text/csv;charset=utf-8"}));
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  link.click();
  setTimeout(() => URL.revokeObjectURL(url), 1000);
}

function download() {
  const rows = [["parasha", "aliyah", "reading", "aliyah_node", "rank", "division", "chapter",
    "chapter_node", "cosine", "mode", "weighting"]];
  const weighting = el("tfidf").checked ? "tfidf" : "uniform";
  ranked.forEach(({index, weight}, i) => {
    const [node, book] = chapters[index];
    rows.push([reading[3], aliyah, reference(), reading[0], i + 1, divisions[division(book)],
      chapterName(index), node, format(weight), el("mode").value, weighting]);
  });
  saveCsv(rows, reading[3] + "-" + aliyah + "-" + el("mode").value + "-" + weighting + ".csv");
}

const reviewKey = "aliyot-atlas-reviews-v1";
let reviews = {};
try {
  reviews = JSON.parse(localStorage.getItem(reviewKey) || "{}");
  el("storage-status").textContent = "Saved in this browser. Export a CSV to keep a separate copy.";
} catch {
  el("storage-status").textContent = "Browser storage unavailable. Export before closing the page.";
}
const pairKey = ([a, b]) => a + "|" + b;
const pair = el("pair");
relations.forEach(([a, b, type], i) => {
  pair.add(new Option((i + 1) + ". " + senses[a][0] + " ↔ " + senses[b][0] + " · " + type, i));
});

function reviewProgress() {
  const count = relations.filter(row => reviews[pairKey(row)]?.decision).length;
  el("review-progress").textContent = count + " of " + relations.length + " reviewed";
}

function saveReview() {
  reviews[pairKey(relations[pair.value])] = {decision: el("decision").value, notes: el("notes").value};
  try {
    localStorage.setItem(reviewKey, JSON.stringify(reviews));
  } catch {
    el("storage-status").textContent = "Browser storage unavailable. Export before closing the page.";
  }
  reviewProgress();
}

function examples(key) {
  return evidence.filter(([, , keys]) => keys.includes(key)).map(([i, ref]) => {
    const chapter = chapters.findIndex(c => i >= c[3] && i <= c[4]);
    return {i, chapter, ref: books[chapters[chapter][1]] + " " + ref};
  });
}

function showPair() {
  const row = relations[pair.value];
  const [a, b, type, strength, cosine, basis] = row;
  const saved = reviews[pairKey(row)] || {};
  el("decision").value = saved.decision || "";
  el("notes").value = saved.notes || "";
  el("previous").disabled = pair.selectedIndex === 0;
  el("next").disabled = pair.selectedIndex === relations.length - 1;
  el("pair-details").textContent = type + " · Strength " + strength + "/3 · Cosine " +
    format(cosine) + " — " + basis;
  el("witnesses").replaceChildren();
  for (const key of [a, b]) {
    const section = document.createElement("section");
    const title = document.createElement("strong");
    title.textContent = senses[key][0] + " · " + senses[key][1];
    section.append(title);
    for (const {i, chapter, ref} of examples(key)) {
      const details = document.createElement("details");
      const summary = document.createElement("summary");
      summary.textContent = ref;
      details.append(summary);
      details.ontoggle = async () => {
        if (!details.open || details.children.length > 1) return;
        const text = document.createElement("div");
        text.textContent = "Loading verse…";
        details.append(text);
        try {
          if (!verses[i]) await loadPart("c" + String(Math.floor(chapter / 6)).padStart(3, "0"));
          const hebrew = document.createElement("p");
          hebrew.dir = "rtl";
          hebrew.lang = "he";
          hebrew.textContent = verses[i][1];
          text.replaceChildren(hebrew, verses[i][4]);
        } catch {
          text.textContent = "Verse unavailable. Check the extracted data folder.";
        }
      };
      section.append(details);
    }
    el("witnesses").append(section);
  }
  reviewProgress();
}

function openReview(index) {
  pair.selectedIndex = index;
  showPair();
  el("review").showModal();
}

el("review-open").onclick = () => openReview(pair.selectedIndex);
pair.onchange = showPair;
el("decision").onchange = el("notes").oninput = saveReview;
el("previous").onclick = () => { pair.selectedIndex--; showPair(); };
el("next").onclick = () => { pair.selectedIndex++; showPair(); };
el("review-export").onclick = () => {
  const rows = [["left", "right", "relation", "strength", "cosine", "basis", "left_verses", "right_verses", "decision", "notes"]];
  for (const row of relations) {
    const [a, b, kind, weight, cosine, basis] = row;
    const saved = reviews[pairKey(row)] || {};
    const refs = key => examples(key).map(item => item.ref).join(" | ");
    rows.push([a, b, kind, weight, format(cosine), basis, refs(a), refs(b), saved.decision || "", saved.notes || ""]);
  }
  saveCsv(rows, "aliyot-atlas-link-review.csv");
};

parasha.onchange = () => { aliyah = 1; loadReading(); };
el("mode").onchange = el("division").onchange = el("tfidf").onchange = refresh;
el("search").oninput = refresh;
el("linked").onchange = refresh;
el("marks").onchange = el("berean").onchange = el("glosses").onchange = renderPassages;
el("more-terms").onclick = () => {
  const expanded = el("terms").classList.toggle("expanded");
  el("more-terms").setAttribute("aria-expanded", expanded);
  el("more-terms").textContent = expanded ? "Collapse" : "Show all";
  if (!expanded) el("terms").scrollTop = 0;
};
el("passages-tab").onclick = () => setTab(false);
el("links-tab").onclick = () => setTab(true);
el("about").onclick = () => el("method").showModal();
el("export").onclick = download;
loadReading();
