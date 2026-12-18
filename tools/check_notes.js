// Checks the reference content: the cards' example sentences (examples.js, with the examples already in data.js
// and anki.js) and the starter revision sheets (fiches.js).
//  - Every built-in card has at least 2 examples, each written "French — English", the French at most 26 words,
//    and no example sentence appears twice across the decks. Every key in examples.js names a real card, so a
//    card whose French side was reworded doesn't silently lose its examples.
//  - No French side is on two cards (give or take capitals, brackets and the final stop): one copy of each word
//    across all decks. No two cards share an id (explicit, or made from the deck and French side), so a card's
//    progress and the links to it (the expression of the day's) find the right one.
//  - Every expression (EXPRESSIONS, the expression of the day and the Expressions deck) has its French and its
//    meaning, and a register, if it has one, of Québec, familier or soutenu.
//  - Every sheet has a unique id, a title, a known tag, and a "for" that names a grammar topic or a writing task.
//    Its markup is well formed: each order chain has at least 2 slots (one of them a word slot), every {n:word}
//    names a slot of the chain above it, every table row has as many cells as its header, and every **, ~~,
//    ++ and == is closed.
// Run: node tools/check_notes.js   (exits 1 if anything fails)
const path = require("path");
global.window = {};
const site = path.join(__dirname, "..", "site");
["data.js", "anki.js", "examples.js", "fiches.js"].forEach((f) => require(path.join(site, f)));
const T = window.TCF;
const errors = [];
const fail = (msg) => errors.push(msg);

/* ---------- card examples ---------- */
let cards = 0, lines = 0;
const seen = new Map();
for (const th of T.VOCAB) {
  const fr = new Set(th.cards.map((c) => c[0]));
  for (const k of Object.keys((T.EXAMPLES || {})[th.id] || {})) if (!fr.has(k)) fail(`examples.js: ${th.id} has examples for "${k}", which isn't a card in that deck`);
  for (const c of th.cards) {
    cards++;
    const ls = String(c[2] || "").split("\n").map((l) => l.trim()).filter(Boolean);
    lines += ls.length;
    if (ls.length < 2) fail(`${th.id}: "${c[0]}" has ${ls.length} example${ls.length === 1 ? "" : "s"} (at least 2)`);
    for (const l of ls) {
      const parts = l.split(" — ");
      if (parts.length !== 2 || !parts[0].trim() || !parts[1].trim()) { fail(`${th.id}: "${c[0]}": not "French — English": ${l}`); continue; }
      const w = parts[0].trim().split(/\s+/).length;
      if (w > 26) fail(`${th.id}: "${c[0]}": ${w} words, over 26: ${parts[0]}`);
      const key = parts[0].trim().toLowerCase();
      if (seen.has(key)) fail(`${th.id}: "${c[0]}": the same sentence is also on "${seen.get(key)}": ${parts[0]}`);
      else seen.set(key, `${th.id}: ${c[0]}`);
    }
  }
}
console.log(`Examples: ${lines} on ${cards} cards (${(lines / cards).toFixed(1)} a card)`);

/* ---------- one copy of each card, and an id for each ---------- */
const slug = (s) => String(s).normalize("NFD").replace(/[\u0300-\u036f]/g, "").toLowerCase().replace(/[^a-z0-9]+/g, "-").replace(/^-+|-+$/g, "").slice(0, 60) || "x";
const sameFr = (s) => String(s).normalize("NFC").toLowerCase().replace(/[’]/g, "'").replace(/\(.*?\)/g, "").replace(/[.!?…\s]+$/, "").replace(/\s+/g, " ").trim();
const frSeen = new Map();
const cardIds = new Map();
for (const th of T.VOCAB) {
  for (const c of th.cards) {
    const k = sameFr(c[0]);
    if (frSeen.has(k)) fail(`${th.id}: "${c[0]}" is also a card in ${frSeen.get(k)}`);
    else frSeen.set(k, `${th.id} ("${c[0]}")`);
    const meta = c[4] || {};
    const id = meta.id || th.id + "--" + slug(c[0]);
    if (meta.id != null && (typeof meta.id !== "string" || !/^[a-z0-9-]+$/.test(meta.id))) fail(`${th.id}: "${c[0]}" has an invalid explicit card id`);
    if (cardIds.has(id)) fail(`${th.id}: "${c[0]}" and "${cardIds.get(id)}" would get the same card id (${id})`);
    else cardIds.set(id, c[0]);
  }
}

// Exercise the application's actual deck assembly: publishing local cards must not duplicate them,
// replace their edits, reset their due dates, or change any existing generated ID.
const fs = require("node:fs"), vm = require("node:vm"), assert = require("node:assert/strict");
const app = fs.readFileSync(path.join(site, "app.js"), "utf8");
const model = app.slice(app.indexOf("  const DECK = new Map();"), app.indexOf("  // The review schedule is FSRS"));
const promoted = T.VOCAB.flatMap((th) => th.cards.filter((c) => c[4]?.id).map((c) => ({ th, c, id: c[4].id })));
for (const [id, fr] of [
  ["c-20261118-rien-de-moins", "rien de moins (que)"],
  ["c-20261118-incontournable", "incontournable"],
  ["c-20261118-le-tournage", "le tournage"],
  ["c-20261118-servir-de-a", "servir / servir de / servir à"],
]) assert.equal(promoted.find((p) => p.id === id)?.c[0], fr, "Published cards must keep their saved local IDs");
const S = { cards: new Map(), srs: new Map() };
for (const { th, c, id } of promoted) {
  S.cards.set(id, Object.freeze({ fr: c[0], en: "My edited meaning", ex: "My saved example", theme: th.id }));
  S.srs.set(id, Object.freeze({ due: "2026-11-17", stage: 3, reps: 7 }));
}
const stored = JSON.stringify([Array.from(S.cards), Array.from(S.srs)]);
const context = { T, S, slug, str: (v) => String(v || ""), todayStr: () => "2026-11-18" };
vm.createContext(context);
vm.runInContext(model + "\nthis.deckTest = { DECK, allCards, dueIds, isNew };", context);
const { DECK, allCards, dueIds, isNew } = context.deckTest;
const merged = allCards();
assert.equal(merged.size, cards, "Local overrides must not add duplicate cards");
for (const th of T.VOCAB) for (const c of th.cards) assert.equal(DECK.get(c[4]?.id || th.id + "--" + slug(c[0])).fr, c[0]);
for (const { c, id } of promoted) {
  assert.equal(Array.from(merged.values()).filter((v) => v.fr === c[0]).length, 1);
  assert.equal(merged.get(id).en, "My edited meaning");
  assert.equal(merged.get(id).ex, "My saved example");
  assert.equal(isNew(merged.get(id)), false, "A reviewed card must not become new");
  assert.equal(DECK.get(id).ex, c[2], "A fresh installation must include the examples");
  assert.equal(DECK.get(id).enNote, c[4].enNote);
}
assert.deepEqual(Array.from(dueIds()).sort(), promoted.map((c) => c.id).sort());
assert.equal(JSON.stringify([Array.from(S.cards), Array.from(S.srs)]), stored);

/* ---------- vocabulary maker preview ---------- */
const exampleCode = app.slice(app.indexOf("  const exLines ="), app.indexOf("  // Cards saved without a meaning"));
const makerPreviewCode = app.slice(app.indexOf("  function makerExampleHTML(text)"), app.indexOf("  function updateCardDraft(el)"));
const updateDraftCode = app.slice(app.indexOf("  function updateCardDraft(el)"), app.indexOf("  function saveCardDraft(form)"));
const htmlEscape = (value) => String(value == null ? "" : value).replace(/[&<>\"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", "\"": "&quot;", "'": "&#39;" }[c]));
const draftPreview = { innerHTML: "", parentElement: { classList: { toggle() {} } } };
const previewContext = {
  str: (value) => String(value == null ? "" : value), grabClean: () => "", markPat: () => "",
  typo: htmlEscape, esc: htmlEscape, foldAttr: () => "", ui: { form: {} },
  document: { getElementById: (id) => id === "preview-card-ex" ? draftPreview : null },
};
vm.createContext(previewContext);
vm.runInContext(exampleCode + makerPreviewCode + updateDraftCode + "\nthis.previewTest = { makerExampleHTML, updateCardDraft };", previewContext);
const { makerExampleHTML, updateCardDraft } = previewContext.previewTest;
const expectedPreview = '<span class="ex-l" translate="no"><span class="ex-fr" lang="fr" translate="no">Bonjour, madame</span><span class="ex-en" lang="en" translate="no">Hello, madam</span></span>';
assert.equal(makerExampleHTML("Bonjour, madame - Hello, madam"), expectedPreview, "new examples show French and English as distinct parts");
assert.equal(makerExampleHTML("J'ai pris un rendez-vous - I made an appointment").includes("rendez-vous"), true, "French hyphenated words remain intact");
assert(!makerExampleHTML("<img src=x onerror=alert(1)> - <script>alert(1)</script>").includes("<script>"), "preview content is safely escaped");
updateCardDraft({ id: "card-ex", value: "Bonjour, madame - Hello, madam", required: false });
assert.equal(draftPreview.innerHTML, expectedPreview, "typing an example updates the live card preview");
assert.match(app, /id="preview-card-ex"[^>]*>\$\{makerExampleHTML\(ex\)\}<\/p>/, "saved draft examples render with the same split preview on initial load");
console.log("Vocabulary maker: French and English examples preview as separate, safely rendered lines.");

/* ---------- vocabulary learning amounts ---------- */
const countCode = app.slice(app.indexOf("  const VOCAB_COUNTS ="), app.indexOf("  function vocabHome(args)"));
const countContext = vm.createContext({ ui: { vCount: 10 } });
vm.runInContext(countCode + "\nthis.countButtons = vocabCountButtons; this.estimateMinutes = vocabEstimateMinutes;", countContext);
assert.match(countContext.countButtons(), /data-n="5" aria-pressed="false">5<\/button>/, "Five new cards are available as a choice");
assert.match(countContext.countButtons(), /data-n="10" aria-pressed="true">10<\/button>/, "Ten remains the default");
assert.match(countContext.countButtons(), /data-n="15" aria-pressed="false">15<\/button>/, "Fifteen remains available");
countContext.ui.vCount = 5;
assert.match(countContext.countButtons(), /data-n="5" aria-pressed="true">5<\/button>/, "The five-card selection is reflected accessibly");
assert.equal(countContext.estimateMinutes(20, 5, 30), 3, "Five cards show an estimate based on recent pace");
assert.equal(countContext.estimateMinutes(20, 10, 30), 5, "Choosing ten updates the workload estimate");
assert.equal(countContext.estimateMinutes(2, 10, 30), 1, "The estimate respects the number of cards left in the theme");
assert.equal(countContext.estimateMinutes(120, 100, 30), 50, "Review estimates respect the 100-card session limit");
assert.match(app, /role="group" aria-label="How many">\$\{vocabCountButtons\(\)\}/);
assert.match(app, /class="deck-estimate small muted num">≈ \$\{hm\(newEstimate\)\}/, "The estimated duration appears next to the selected new-card amount");
assert.match(app, /class="deck-estimate small muted num">≈ \$\{hm\(reviewEstimate\)\}/, "The estimated duration appears beside the review action too");
const doneCode = app.slice(app.indexOf("  function vocabDone()"), app.indexOf("  /* =============== view: writing =============== */"));
const doneContext = vm.createContext({
  ui:{vocab:{mode:"review",queue:[],ok:2,miss:0,total:2}}, dueIds:()=>[], hk:String,
  backWhen:()=>"soon", greet:()=>"", missedVocabWords:()=>"", ico:()=>"",
});
vm.runInContext(doneCode+"\nthis.vocabDone=vocabDone;",doneContext);
assert.match(doneContext.vocabDone(), /data-act="v-today"/, "Review recaps offer a direct return to the daily plan");
doneContext.ui.vocab={mode:"new",queue:[],ok:2,miss:0,total:2};
assert.doesNotMatch(doneContext.vocabDone(), /data-act="v-today"/, "The daily-plan shortcut is specific to review recaps");
assert(app.includes('"v-today": () => { ui.vocab = null; goTo("#today"); }'), "Returning to today closes the finished review session");
const startCode = app.slice(app.indexOf("  function vocabStart(mode"), app.indexOf("  function vocabAdvance()"));
const newDeck = new Map(Array.from({length:20},(_,i)=>[`daily-${i}`,{id:`daily-${i}`,theme:"daily",en:"meaning"}]));
const startContext = vm.createContext({
  ui:{vTheme:"daily",vCount:15}, S:{srs:new Map()}, VOCAB_V:2, allCards:()=>newDeck,
  dueIds:()=>[], themeCards:(theme,cards)=>[...cards.values()].filter(c=>c.theme===theme), isNew:()=>true,
  defaultTheme:()=>"daily", toast:()=>{}, render:()=>{}, window:{scrollTo:()=>{}}, lastGrade:0,
});
vm.runInContext(startCode+"\nthis.startVocab=vocabStart;",startContext);
startContext.startVocab("new",5);
assert.equal(startContext.ui.vocab.total,5,"A daily task override starts exactly five new cards");
startContext.startVocab("new");
assert.equal(startContext.ui.vocab.total,15,"The deck page keeps using the learner's selected amount");
assert(app.includes('Start review${due.length ? ` (${reviewCount})` : ""}'), "The review button shows the number of cards this session will include");
assert(app.includes("Review sessions cover up to ${VOCAB_REVIEW_LIMIT} cards"), "The review page explains when a due backlog exceeds one session");
console.log("Vocabulary amounts: 5, 10 and 15 options render with the selected value pressed.");
console.log("Card IDs: source cards, local overrides, unique entries, existing IDs and review schedules preserved.");

// The recap uses first checks for new cards and deduplicates repeated review misses.
Object.assign(context, { typo: String, esc: String });
vm.runInContext(app.slice(app.indexOf("  function missedVocabWords"), app.indexOf("  function vocabDone")), context);
const missedId = promoted[0].id, knownId = promoted[1].id;
const recap = context.missedVocabWords;
const learning = recap({ mode: "new", miss: 1, first: { [missedId]: 0, [knownId]: 1 } });
assert(learning.includes(promoted[0].c[0]));
assert(!learning.includes(promoted[1].c[0]));
assert(learning.includes("My edited meaning"));
for (const mode of ["practice", "review"]) {
  const queue = [ { id: knownId, k: "rev" }, { id: missedId, k: "re" }, { id: missedId, k: "re" }, { id: "deleted", k: "re" } ];
  assert.equal(recap({ mode, miss: 1, queue }), learning);
  assert.equal(recap({ mode, miss: 0, queue }), "");
}
assert.equal(JSON.stringify([Array.from(S.cards), Array.from(S.srs)]), stored);

const REGS = ["Québec", "familier", "soutenu"];
for (const x of T.EXPRESSIONS || []) {
  if (!x || !String(x.fr || "").trim() || !String(x.en || "").trim()) { fail(`EXPRESSIONS: an entry without its French or its meaning: ${JSON.stringify(x)}`); continue; }
  if (x.reg && !REGS.includes(x.reg)) fail(`EXPRESSIONS: "${x.fr}" has the register "${x.reg}" (${REGS.join(", ")})`);
}

/* ---------- the sheets ---------- */
const TAGS = ["grammaire", "ecrit", "oral", "vocabulaire", "examen"];
const ROUTES = new Set(T.TOPICS.map((tp) => `grammar.${tp.id}`).concat(["t1", "t2", "t3"].map((k) => `writing.${k}`)));
const ids = new Set();
// The same reading of a chain as app.js (fxChainParse): "*" is the verb, "#n " sets the colour, else its place.
function chainSlots(src) {
  let auto = 0;
  return src.split("|").map((p) => p.trim()).filter(Boolean).map((p) => {
    if (p.startsWith("*")) return { verb: true };
    let n = 0;
    const m = p.match(/^#([1-6])\s+/);
    if (m) { n = Number(m[1]); p = p.slice(m[0].length); }
    auto++;
    const w = p.split("::")[0].trim();
    return { n: n || Math.min(auto, 6), words: w ? w.split(/[\s,]+/).filter(Boolean).length : 0 };
  });
}
for (const f of T.FICHES || []) {
  const at = `fiche ${f.id || "(no id)"}`;
  if (!f.id || !/^[a-z0-9-]+$/.test(f.id)) fail(`${at}: the id must be lowercase letters, digits and hyphens`);
  if (ids.has(f.id)) fail(`${at}: id used twice`);
  ids.add(f.id);
  if (!String(f.title || "").trim()) fail(`${at}: no title`);
  if (!TAGS.includes(f.tag)) fail(`${at}: tag "${f.tag}" isn't one of ${TAGS.join(", ")}`);
  if (f.for && !ROUTES.has(f.for)) fail(`${at}: for "${f.for}" isn't a grammar topic or writing task`);
  let slots = null, cols = 0;
  String(f.body || "").split("\n").forEach((raw, i) => {
    const t = raw.trim(), where = `${at}, line ${i + 1}`;
    if (!t.startsWith("|")) cols = 0;
    if (t.startsWith(">>")) {
      const ss = chainSlots(t.slice(2));
      if (ss.length < 2 || !ss.some((s) => !s.verb)) fail(`${where}: an order chain needs at least 2 slots`);
      ss.forEach((s, k) => { if (!s.verb && !s.words) fail(`${where}: slot ${k + 1} has no words`); });
      slots = new Set(ss.filter((s) => !s.verb).map((s) => s.n));
      return;
    }
    if (t.startsWith("|") && !/^\|[\s:|-]+\|?$/.test(t)) {
      const n = t.replace(/^\|/, "").replace(/\|\s*$/, "").split("|").length;
      if (!cols) cols = n;
      else if (n !== cols) fail(`${where}: ${n} cells, but the table's header has ${cols}`);
    }
    for (const m of t.matchAll(/\{(\d):[^{}]+\}/g)) {
      if (!slots) fail(`${where}: {${m[1]}:…} with no order chain above it`);
      else if (!slots.has(Number(m[1]))) fail(`${where}: {${m[1]}:…} names a slot the chain above doesn't have`);
    }
    const plain = t.replace(/\{\d:[^{}]+\}/g, "");
    for (const mk of ["**", "~~", "++", "=="]) {
      const n = plain.split(mk).length - 1;
      if (n % 2) fail(`${where}: an unclosed ${mk}`);
    }
  });
}
console.log(`Fiches: ${(T.FICHES || []).length} starter sheets`);

if (errors.length) {
  console.error(`\n${errors.length} problem${errors.length > 1 ? "s" : ""}:\n` + errors.map((e) => "  - " + e).join("\n"));
  process.exit(1);
}
console.log("All good.");
