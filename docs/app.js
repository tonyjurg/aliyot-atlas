"use strict";

const {books, bhsaBooks, chapters, readings, lexemes, codes, parts} = window.ATLAS;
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
      if (block) block.forEach((v, i) => { verses[start + i] = v; });
      if (key === "links") parts.links.hebrewIds = new Set(parts.links.hebrewIds);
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
  const advice = location.protocol === "file:"
    ? "Extract the complete download and reopen index.html."
    : "Check your connection and reload the page.";
  el("empty").textContent = "Could not load data/" + error.message + ".js. " + advice;
}
const el = id => document.getElementById(id);
const divisions = ["Torah", "Nevi’im", "Ketuvim"];
const division = book => book < 5 ? 0 : book < 26 ? 1 : 2;
const chapterName = index => books[chapters[index][1]] + " " + chapters[index][2];
const format = weight => (weight / 1e6).toFixed(6);
const clean = string => string.replace(/[\u0591-\u05bd\u05bf\u05c1\u05c2\u05c4\u05c5\u05c7]/g, "");
const parasha = el("parasha");
let aliyah = 1;
let reading, ranked, selected, linked;
const highlights = new Set();
let chosen = null;
let shown = "";
let searchTimer;
let showLinks = false;

for (const row of readings) {
  if (row[2] === 1) parasha.add(new Option(row[3], row[1]));
}
const params = new URLSearchParams(location.search);
const requestedParasha = params.get("parasha")?.trim().toLowerCase();
const fold = name => name.toLowerCase().replace(/[^a-z0-9]/g, "");
const initial = [...parasha.options].find(option =>
  option.value === String(Number(requestedParasha)) ||
  fold(option.text) === fold(requestedParasha || ""));
if (initial) parasha.value = initial.value;
const requestedAliyah = Number(params.get("aliyah"));
if (Number.isInteger(requestedAliyah) && requestedAliyah >= 1 && requestedAliyah <= 7) {
  aliyah = requestedAliyah;
}
const filters = {mode: "mode", links: "link-kind", strength: "strength", division: "division"};
const toggles = ["tfidf", "linked", "berean", "glosses", "codes", "marks"];
for (const [key, id] of Object.entries(filters)) {
  const select = el(id);
  if ([...select.options].some(option => option.value === params.get(key))) {
    select.value = params.get(key);
  }
}
for (const id of toggles) {
  const value = params.get(id);
  if (value === "1" || value === "0") el(id).checked = value === "1";
}
showLinks = params.get("tab") === "links";

function updateUrl() {
  const url = new URL(location.href);
  const query = url.searchParams;
  query.set("parasha", parasha.value);
  query.set("aliyah", aliyah);
  if (selected) query.set("chapter", chapterName(selected.index));
  else query.delete("chapter");
  for (const [key, id] of Object.entries(filters)) {
    const select = el(id);
    if (select.selectedIndex === 0) query.delete(key);
    else query.set(key, select.value);
  }
  for (const id of toggles) {
    const input = el(id);
    if (input.checked === input.defaultChecked) query.delete(id);
    else query.set(id, input.checked ? "1" : "0");
  }
  if (showLinks) query.set("tab", "links");
  else query.delete("tab");
  history.replaceState(null, "", url);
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

function readingBook() {
  return chapters.find(c => c[3] <= reading[5] && c[4] >= reading[5])[1];
}

function verseLink(book, ref, full = false) {
  const [chapter, verse] = ref.split(":");
  const params = new URLSearchParams({
    book: bhsaBooks[book], chapter, verse, version: "2021", mr: "m", qw: "q",
    tp: "txt_p", tr: "hb", wget: "v", qget: "v", nget: "vt"
  });
  const link = document.createElement("a");
  link.href = "https://shebanq.ancient-data.org/hebrew/text?" + params;
  link.target = "_blank";
  link.rel = "noopener noreferrer";
  link.textContent = full ? books[book] + " " + ref : ref;
  link.title = "Open " + books[book] + " " + ref + " in SHEBANQ (new tab)";
  link.setAttribute("aria-label", link.title);
  return link;
}

function reference() {
  const first = verses[reading[5]][0];
  const last = verses[reading[6]][0];
  const book = books[readingBook()];
  const end = first.split(":")[0] === last.split(":")[0] ? last.split(":")[1] : last;
  return book + " " + first + "–" + end;
}

async function loadReading(chapter = "") {
  const current = ++revision;
  reading = selected = chosen = null;
  const key = "p" + parasha.value.padStart(2, "0");
  el("rankings").replaceChildren();
  el("hebrew-name").textContent = el("reference").textContent = "";
  el("export").disabled = true;
  el("summary").hidden = el("notice").hidden = el("passages").hidden = el("links").hidden = true;
  document.querySelector(".tabs").hidden = true;
  el("empty").hidden = false;
  el("empty").textContent = "Loading reading…";
  let part;
  try {
    [part] = await Promise.all([loadPart(key), loadPart("links")]);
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
  refresh(false, chapter);
}

function score(index) {
  const offset = el("tfidf").checked ? 9 : 7;
  const changes = reading[offset + 1];
  if (el("mode").value === "adjusted" && Object.hasOwn(changes, index)) return changes[index];
  return reading[offset][index];
}

function refresh(keepChapter = false, chapter = "") {
  if (!reading) return;
  ++revision;
  const query = el("search").value.trim().toLowerCase().replace(/\s+/g, " ");
  const scope = el("division").value;
  ranked = chapters.map((chapter, index) => ({index, weight: score(index)}))
    .filter(({index, weight}) => weight !== null &&
      (scope === "all" || division(chapters[index][1]) === Number(scope)) &&
      chapterName(index).toLowerCase().includes(query))
    .sort((a, b) => b.weight - a.weight || a.index - b.index);
  const {byVerse, pairs} = parts.links;
  const kind = el("link-kind").value;
  const source = new Set(byVerse.slice(reading[5], reading[6] + 1).flat());
  const targets = new Map();
  for (const [x, y, ...details] of pairs) {
    if (kind !== "all" && details[0] !== kind) continue;
    if (details[1] < Number(el("strength").value)) continue;
    if (source.has(x)) targets.set(y, [...(targets.get(y) || []), [x, y, ...details]]);
    const [k, s, c, basis, from, to] = details;
    const mirrored = from ? [k, s, c, basis, to, from] : details;
    if (source.has(y)) targets.set(x, [...(targets.get(x) || []), [y, x, ...mirrored]]);
  }
  linked = new Map();
  for (const {index} of ranked) {
    const [, , , start, end] = chapters[index];
    const matches = [];
    const seen = new Set();
    for (let i = start; i <= end; i++) {
      if (el("mode").value === "adjusted" && i >= reading[5] && i <= reading[6]) continue;
      for (const code of byVerse[i]) {
        for (const match of targets.get(code) || []) {
          const key = match.slice(0, 2).sort().join("|") + "|" + match[2];
          if (!seen.has(key)) {
            seen.add(key);
            matches.push(match);
          }
        }
      }
    }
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
    row.onclick = async () => {
      // Wait for the text: the page is too short to scroll while it loads.
      await choose(position);
      if (matchMedia("(max-width: 740px)").matches) {
        document.querySelector(".comparison").scrollIntoView({block: "start"});
      }
    };
    items.append(row);
  });
  list.append(items);
  list.scrollTop = 0;
  el("empty").hidden = !!ranked.length;
  el("summary").hidden = !ranked.length;
  document.querySelector(".tabs").hidden = !ranked.length;
  if (!ranked.length) {
    el("empty").textContent = el("linked").checked
      ? "No matching links for this selection. Clear With links to see all scored chapters, or try Bereshit, aliyah 1."
      : "No scored chapters match this search. Try another book or clear the search.";
    el("notice").hidden = el("links").hidden = el("passages").hidden = true;
    selected = null;
    updateUrl();
    return;
  }
  const position = chapter
    ? ranked.findIndex(r => chapterName(r.index).toLowerCase() === chapter.toLowerCase())
    : keepChapter === true && chosen !== null ? ranked.findIndex(r => r.index === chosen) : -1;
  choose(Math.max(0, position));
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
  for (const key of highlights) {
    if (!a.has(key) || !b.has(key)) highlights.delete(key);
  }
  el("term-count").textContent = common.length;
  el("terms").classList.remove("expanded");
  el("more-terms").textContent = "Show all";
  el("more-terms").setAttribute("aria-expanded", "false");
  el("more-terms").hidden = !common.length;
  el("terms").replaceChildren();
  if (!common.length) el("terms").textContent = "None in this pair";
  for (const key of common) {
    const button = document.createElement("button");
    const hebrew = document.createElement("bdi");
    hebrew.textContent = lexemes[key];
    hebrew.dir = "rtl";
    hebrew.lang = "he";
    button.append(hebrew);
    if (el("codes").checked) {
      const code = document.createElement("code");
      code.textContent = codes[key];
      button.append(code);
    }
    button.title = codes[key] + " · Aliyah: " + a.get(key) + " · Chapter: " + b.get(key);
    button.setAttribute("aria-label", lexemes[key] + " " + button.title);
    button.dataset.lexeme = key;
    button.setAttribute("aria-pressed", highlights.has(key));
    button.onclick = () => {
      if (highlights.has(key)) highlights.delete(key);
      else highlights.add(key);
      button.setAttribute("aria-pressed", highlights.has(key));
      updateToggle();
      renderPassages(false);
    };
    el("terms").append(button);
  }
  el("terms").scrollTop = 0;
  updateToggle();
}

function updateToggle() {
  const toggle = el("toggle-terms");
  const count = el("terms").querySelectorAll("button").length;
  toggle.hidden = !count;
  const all = count > 0 && highlights.size === count;
  toggle.setAttribute("aria-pressed", all ? "true" : highlights.size ? "mixed" : "false");
  toggle.title = all ? "Clear all highlights" : "Highlight all shared lemmas";
  toggle.setAttribute("aria-label", toggle.title);
}

el("toggle-terms").onclick = () => {
  const all = el("toggle-terms").getAttribute("aria-pressed") === "true";
  highlights.clear();
  for (const chip of el("terms").querySelectorAll("button")) {
    if (!all) highlights.add(Number(chip.dataset.lexeme));
    chip.setAttribute("aria-pressed", !all);
  }
  updateToggle();
  renderPassages(false);
};

function verseWords(text, tokens, glosses, display) {
  const fragment = document.createDocumentFragment();
  const hits = new Set();
  for (let i = 0; i < tokens.length; i += 3) {
    if (highlights.has(tokens[i])) hits.add(tokens[i + 1]);
  }
  const showGlosses = el("glosses").checked;
  const showCodes = el("codes").checked;
  let offset = 0;
  let word, meaning, code;
  for (const [part, gloss, lex] of glosses) {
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
      if (showCodes) {
        code = document.createElement("code");
        code.dir = "ltr";
        wrapper.append(code);
      }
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
    if (showCodes) {
      if (code.textContent) code.append(" · ");
      code.append(codes[lex]);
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

function renderText(id, section, book, reset) {
  const panel = el(id);
  const scroll = panel.scrollTop;
  const fragment = document.createDocumentFragment();
  const display = text => el("marks").checked ? text : clean(text);
  for (const [ref, text, tokens, , translation, glosses] of section) {
    const row = document.createElement("div");
    row.className = "verse";
    const number = document.createElement("small");
    number.append(verseLink(book, ref));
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
  panel.scrollTop = reset ? 0 : scroll;
}

function renderPassages(reset = false) {
  if (!selected) return;
  renderText("left-text", selected.left, readingBook(), reset === true);
  renderText("right-text", selected.right, selected.book, reset === true);
}

function appendReferences(target, section, code, book) {
  const locations = section.filter(v => v[5].some(([, , id]) =>
    parts.links.hebrewIds.has(id) && codes[id] === code));
  for (const [i, verse] of locations.entries()) {
    if (i) target.append(", ");
    target.append(verseLink(book, verse[0], true));
  }
}

function renderLinks(index) {
  const matches = linked.get(index) || [];
  el("link-count").textContent = matches.length;
  const box = el("links");
  box.replaceChildren();
  if (!matches.length) {
    box.textContent = "No matching links for this chapter and relation type.";
    return;
  }
  matches.sort((a, b) => b[3] - a[3] || b[4] - a[4]);
  for (const [x, y, kind, strength, cosine, basis, from, to] of matches) {
    const row = document.createElement("article");
    row.className = "link";
    const label = document.createElement("strong");
    const a = [...(from || parts.links.labels[x]), x];
    const b = [...(to || parts.links.labels[y]), y];
    label.textContent = a[0] + " (" + a[2] + ") ↔ " + b[0] + " (" + b[2] + ")";
    const tag = document.createElement("span");
    tag.textContent = (kind === "synonym" ? "Synonym" : "Antonym") + " · " + strength + "/3";
    tag.className = kind;
    const meaning = document.createElement("p");
    meaning.textContent = a[1] + " → " + b[1] + " · Lexeme cosine " + format(cosine);
    const reason = document.createElement("p");
    reason.textContent = basis;
    const locations = document.createElement("p");
    appendReferences(locations, selected.left, x, readingBook());
    locations.append(" ↔ ");
    appendReferences(locations, selected.right, y, chapters[index][1]);
    row.append(label, tag, meaning, locations, reason);
    box.append(row);
  }
}

function setTab(links) {
  showLinks = links;
  el("passages-tab").setAttribute("aria-pressed", !links);
  el("links-tab").setAttribute("aria-pressed", links);
  el("passages").hidden = el("pointing").hidden = links;
  el("links").hidden = !links;
  updateUrl();
}

async function choose(position) {
  const current = ++revision;
  const {index, weight} = ranked[position];
  chosen = index;
  const [id, book, , start, end] = chapters[index];
  for (const [i, row] of [...el("rankings").children].entries()) row.setAttribute("aria-pressed", i === position);
  const tabs = document.querySelector(".tabs");
  if (!verses[start] || !verses[end]) {
    // Nothing from the previous chapter may stay visible or clickable.
    selected = null;
    el("summary").hidden = tabs.hidden = el("notice").hidden = true;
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
  el("summary").hidden = tabs.hidden = false;
  el("empty").hidden = true;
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
  selected = {id, index, book, left: passage(reading[5], reading[6], false), right: passage(start, end, exclude)};
  const view = reading[0] + ":" + index;
  const changed = view !== shown;
  shown = view;
  if (changed) highlights.clear();
  setTab(showLinks);
  renderTerms(selected.left, selected.right);
  renderPassages(changed);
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

parasha.onchange = () => { aliyah = 1; loadReading(); };
el("mode").onchange = el("division").onchange = el("tfidf").onchange =
  el("linked").onchange = () => refresh(true);
el("search").oninput = () => {
  clearTimeout(searchTimer);
  searchTimer = setTimeout(() => refresh(true), 150);
};
el("link-kind").onchange = () => refresh(true);
el("marks").onchange = el("berean").onchange = el("glosses").onchange = () => {
  renderPassages();
  updateUrl();
};
el("codes").onchange = () => {
  updateUrl();
  if (!selected) return;
  renderTerms(selected.left, selected.right);
  renderPassages();
};
el("more-terms").onclick = () => {
  const expanded = el("terms").classList.toggle("expanded");
  el("more-terms").setAttribute("aria-expanded", expanded);
  el("more-terms").textContent = expanded ? "Collapse" : "Show all";
  if (!expanded) el("terms").scrollTop = 0;
};
el("passages-tab").onclick = () => setTab(false);

// Roving tabindex: Tab enters and leaves the list, arrows move inside it.
function rove(target) {
  for (const row of el("rankings").children) row.tabIndex = row === target ? 0 : -1;
}
new MutationObserver(() => {
  const list = el("rankings");
  rove(list.querySelector('[aria-pressed="true"]') || list.firstElementChild);
}).observe(el("rankings"), {childList: true, subtree: true, attributeFilter: ["aria-pressed"]});
el("rankings").addEventListener("keydown", event => {
  const rows = [...el("rankings").children];
  const at = rows.indexOf(document.activeElement);
  const to = {ArrowDown: at + 1, ArrowUp: at - 1, Home: 0, End: rows.length - 1}[event.key];
  if (to === undefined || !rows[to]) return;
  event.preventDefault();
  rove(rows[to]);
  rows[to].focus();
});
el("links-tab").onclick = () => setTab(true);
el("about").onclick = () => el("method").showModal();
el("strength").onchange = () => refresh(true);
el("export").onclick = download;
loadReading(params.get("chapter")?.trim());
