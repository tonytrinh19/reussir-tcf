// Regression checks for review disclosures and deferred question bodies. No learner data is used.
const assert = require("node:assert/strict"), fs = require("node:fs"), path = require("node:path"), vm = require("node:vm");
const source = fs.readFileSync(path.join(__dirname, "../site/app.js"), "utf8");
const helpers = source.slice(source.indexOf("  const answerDetail ="), source.indexOf("  function paintAnswerVisibility()"));
const review = source.slice(source.indexOf("  const xMark ="), source.indexOf("  // Claude writes a fresh exam"));
const esc = (s) => String(s == null ? "" : s).replace(/[&<>"']/g, (c) => ({ "&": "&amp;", "<": "&lt;", ">": "&gt;", '"': "&quot;", "'": "&#39;" }[c]));
const items = Array.from({ length: 39 }, (_, j) => ({ level: "B1", kind: "doc", title: "Document " + j, q: "Une question ?", text: "Le document.", options: ["A", "B", "C", "D"], order: [0, 1, 2, 3], answer: 1, why: "Une explication.", lines: [{ speaker: "A", text: "Le dialogue." }], audio: "test-audio.m4a" }));
const cx = { done: true, skill: "co", attemptId: "attempt-1", exam: { id: "test-exam", items }, ans: { 4: 1, 7: 0 } };
const ui = { cx, c: { open: {} } }, viewEl = { nodes: [], querySelectorAll() { return this.nodes; } };
let highlights = 0, hidden = true;
const ctx = { ui, viewEl, ico: () => "", S: { comp: new Map() }, arr: (v) => Array.isArray(v) ? v : [], esc, typo: esc, skillOf: (c) => c.skill, ansHidden: () => hidden, readingOption: (_, it, k) => esc(it.options[k]), coxPicture: () => "", paintMarks: () => highlights++ };
vm.createContext(ctx);
vm.runInContext(helpers + review + "\nthis.reviewTest = {examReviewKey, examReviewNode, rememberExamReview, examReviewItem, mountExamReviewQuestion};", ctx);
const { examReviewKey, examReviewNode, rememberExamReview, examReviewItem, mountExamReviewQuestion } = ctx.reviewTest;
const draw = (exam = cx) => exam.exam.items.map((_, j) => examReviewItem(exam, j, hidden)).join("");
const questionKey = examReviewNode(cx, 4), transcriptKey = examReviewNode(cx, 4, true);
let html = draw();
assert.equal((html.match(/data-exam-question=/g) || []).length, 39);
assert(!html.includes("<audio"), "Closed questions must not initialize audio players");
assert(!html.includes('class="transcript"'), "Closed questions must not create transcript content");
assert(!html.includes('class="opts"'), "Closed questions must not build hidden answer choices");

// Capture the DOM synchronously, including an open/close before the native toggle event is delivered.
const question = { dataset: { node: questionKey }, open: true };
const transcript = { dataset: { node: transcriptKey }, open: true };
viewEl.nodes = [question, transcript];
rememberExamReview();
html = draw();
assert.match(html, /id="co-review-4"[^>]* open/);
assert.equal((html.match(/<audio/g) || []).length, 1);
assert.match(html, /data-exam-transcript[^>]* open/);
assert.match(html, /data-answer-detail hidden/);
question.open = false;
rememberExamReview();
assert(!draw().includes("<audio"));
assert(ui.c.open[transcriptKey], "Closing a question retains its independent transcript choice");
question.open = true;
transcript.open = false;
rememberExamReview();
assert(!/data-exam-transcript[^>]* open/.test(draw()));

// A saved tab can reconstruct the disclosures; a different attempt or paper starts separately.
ui.c.open = JSON.parse(JSON.stringify(ui.c.open));
assert.match(draw(), /id="co-review-4"[^>]* open/);
assert(!draw({ ...cx, attemptId: "attempt-2" }).includes("<audio"));
assert(!draw({ ...cx, exam: { ...cx.exam, id: "another-exam" } }).includes("<audio"));
const reading = { ...cx, skill: "ce" };
assert(!draw(reading).includes('class="opts"'));
ui.c.open[examReviewNode(reading, 4)] = true;
assert.match(draw(reading), /id="ce-review-4"[^>]* open/);
assert.equal((draw(reading).match(/class="opts"/g) || []).length, 1);

// Mount once, using the current answer visibility. Old detached nodes cannot mount another attempt's audio.
let mounts = 0;
const body = { ready: false, html: "", hasAttribute() { return this.ready; }, setAttribute() { this.ready = true; }, set innerHTML(value) { this.html = value; mounts++; } };
const root = { dataset: { examReview: examReviewKey(cx) } };
const el = { isConnected: true, open: true, dataset: { examQuestion: "4" }, closest: () => root, querySelector: () => body };
hidden = false;
mountExamReviewQuestion(el);
assert.equal(mounts, 1);
assert.equal(highlights, 1);
assert(body.html.includes('class="opt ok"'), "Opening after Show answers uses the latest visibility");
assert(!body.html.includes("data-answer-detail hidden"));
mountExamReviewQuestion(el);
assert.equal(mounts, 1, "Repeated openings reuse the existing body and player");
body.ready = false;
el.open = false;
mountExamReviewQuestion(el);
el.open = true;
el.isConnected = false;
mountExamReviewQuestion(el);
el.isConnected = true;
root.dataset.examReview = examReviewKey({ ...cx, attemptId: "another-attempt" });
mountExamReviewQuestion(el);
assert.equal(mounts, 1, "Closed, detached or stale questions must not mount");
console.log("Exam review: deferred bodies, saved open/closed questions and transcripts, attempt isolation, latest corrections and single player mounting pass.");

// Follow a listening retry from today's plan, through a wrong answer and a blank, back to the saved result.
const retry = source.slice(source.indexOf("  function examMisses("), source.indexOf("  // The exam page:"));
const records = ctx.S.comp;
const attempt = { id: "attempt-1", kind: "exam", skill: "co", setId: "test-exam", title: "Mock", score: 1, total: 3, answers: [1, 0, null] };
records.set(attempt.id, attempt);
cx.exam.items = items.slice(0, 3);
cx.ans = { 0: 1, 1: 0 };
cx.retryMisses = true;
let writingTask = { id: "w1" };
Object.assign(ctx, { clone: structuredClone, todayStr: () => "2026-11-19", shortDate: () => "19 nov.",
  XSPEC: { co: { bank: () => [cx.exam] }, ce: { bank: () => [cx.exam] } },
  list: () => [...records.values()], addDays: () => "2026-10-23", skillOf: x => x.skill === "co" ? "co" : "ce",
  eeMocks: () => [{ id: "written", tasks: { t1: writingTask } }],
  put: (_, id, doc) => records.set(id, doc), render() {}, toast() {},
});
viewEl.querySelector = () => null;
vm.runInContext(retry + "\nthis.retryTest = {examRetryView, updateExamRetry, dailyExamReviews, examReviewLink, profileExamReviews};", ctx);
const { examRetryView, updateExamRetry, dailyExamReviews, examReviewLink, profileExamReviews } = ctx.retryTest;
const choice = (j, k) => ({ closest: () => ({ dataset: { retryQuestion: String(j) }, querySelector: () => k == null ? null : { value: String(k) } }) });
assert.match(dailyExamReviews(), /data-act="retry-open" data-id="attempt-1"/);
assert.match(examReviewLink(cx), /Revoir mes erreurs \(2\)/);
assert.match(examRetryView(cx), /data-retry-question="1"/);
assert(!examRetryView(cx).includes("Transcription"));
assert.match(examRetryView(cx), /class="retry-track" aria-hidden="true"><i class="current"><\/i><i class=""/);
assert.match(examRetryView(cx), /class="retry-player".*?<audio[^>]* controls preload="none"/s);
updateExamRetry(choice(1), true);
updateExamRetry(choice(1), false);
assert.equal(records.get(attempt.id), attempt);
updateExamRetry(choice(1, 0), false);
assert.match(examRetryView(cx), /Transcription/);
updateExamRetry(choice(1, 1), false);
assert.equal(records.get(attempt.id).missReview.picks[1], 0);
updateExamRetry(choice(1), true);
updateExamRetry(choice(1), true);
assert.match(examRetryView(cx), /data-retry-question="2"/);
assert.match(examRetryView(cx), /class="finished"><\/i><i class="current"/);
updateExamRetry(choice(2, 1), false);
assert.match(examRetryView(cx), /sans réponse/);
updateExamRetry(choice(2), true);
assert.match(examRetryView(cx), /1 \/ 2/);
assert.match(examReviewLink(cx), /Révision terminée/);
assert.deepEqual(records.get(attempt.id).answers, [1, 0, null]);
assert.equal(records.get(attempt.id).score, 1);
assert(!dailyExamReviews().includes('data-id="attempt-1"'));
assert.match(dailyExamReviews(), /data-act="ee-open" data-id="written"/);
writingTask = { ...writingTask, mockReviewedOn: "2026-11-19" };
// Pre-listening reading records have no skill or retry data. An imported paper supplies text and fixed option letters.
const readingAttempt = { ...attempt, id: "reading", date: "2026-11-18", est: 412, byLevel: { B1: [1,3] } };
delete readingAttempt.skill;
records.set("reading", readingAttempt);
const paper = { ...cx, skill:"ce", attemptId:"reading", exam:{ ...cx.exam, src:"pdf", items: cx.exam.items.map(({kind,audio,lines,...it}) => it) } };
ctx.readingOption = (_,it,k) => "<b>" + "ABCD"[k] + ".</b> " + esc(it.options[k]);
ui.cx = paper;
assert.match(dailyExamReviews(), /data-act="retry-open" data-id="reading"/);
assert.match(examReviewLink(paper), /Revoir mes erreurs \(2\)/);
let retryPage = examRetryView(paper);
assert.match(retryPage, /Le document\./);
assert.match(retryPage, /<b>B\.<\/b> B/);
assert.doesNotMatch(retryPage, /Transcription|<audio|Une explication|Bonne réponse :/);
assert.match(retryPage, /data-retry-question="1"/);
updateExamRetry(choice(1,1), false);
assert.match(examRetryView(paper), /Bonne réponse : <b>B\.<\/b> B/);
assert.match(examRetryView(paper), /Une explication/);
ui.c.open[examReviewNode(paper,1)] = true;
assert.match(examReviewItem(paper,1,false), /Deuxième réponse : <b>B\.<\/b> B/);
const saved = records.get("reading");
records.set("reading", JSON.parse(JSON.stringify(saved)));
assert.match(examRetryView(paper), /Bonne réponse :/,'Reopening after checking preserves the second choice');
records.set("newer", { ...readingAttempt, id:"newer", date:"2026-11-19" });
records.set("too-old", { ...saved, id:"too-old", date:"2026-10-21" });
records.set("unknown-paper", { ...saved, id:"unknown-paper", setId:"no-longer-in-library", date:"2026-11-19" });
assert.equal(profileExamReviews("2026-11-19").get("ce").id,"reading","Prefer the review already started");
updateExamRetry(choice(1), true);
assert.match(examReviewLink(paper), /Revoir mes erreurs \(1\)/);
assert.match(examRetryView(paper), /data-retry-question="2"/);
updateExamRetry(choice(2,0), false);
assert.match(examRetryView(paper), /sans réponse/);
updateExamRetry(choice(2), true);
assert.match(examRetryView(paper), /Bonnes réponses à la relecture : 1 \/ 2/);
const {missReview,...original} = records.get("reading");
assert.deepEqual(original,readingAttempt);
assert.equal(missReview.completed,"2026-11-19");
assert.equal(profileExamReviews("2026-11-19").get("ce").id,"newer");
records.set("newer",{ ...records.get("newer"), reviewedOn:"2026-11-19" });
assert.equal(profileExamReviews("2026-11-19").size,0);
assert(!dailyExamReviews().includes('data-id="reading"'));
console.log("Exam review: listening and reading retries, original scores, resumable choices, legacy reading records and profile recommendations pass.");

// Recaps describe checked second attempts only. Opening a saved recap is read-only.
const beforeRecap = JSON.stringify([...records]);
for (const [session, failed, fixed] of [[cx,1,2],[paper,2,1]]) {
  const recap = examRetryView(session);
  const groups = recap.split('retry-outcome retry-');
  assert.equal(groups.length,3);
  assert.match(groups[1], /again"><h3>|again">\s*<h3>/);
  assert(groups[1].includes('data-exam-question="' + failed + '"'));
  assert(!groups[1].includes('data-exam-question="' + fixed + '"'));
  assert(groups[2].includes('data-exam-question="' + fixed + '"'));
  assert(!groups[2].includes('data-exam-question="' + failed + '"'));
  assert(!recap.includes('data-exam-question="0"'), "Original correct answers belong to neither group");
  assert(recap.includes('data-exam-review="' + examReviewKey(session) + '"'));
  assert.match(examReviewLink(session), /Voir le bilan de révision/);
}
assert.equal(JSON.stringify([...records]),beforeRecap);
const partial = { ...readingAttempt, reviewedOn:"2026-11-19", missReview:{reviewed:[], picks:{0:3,1:1,2:8,20:2}} };
records.set("reading",partial);
assert.match(examReviewLink(paper), /retry-recap/);
const recapPartial = examRetryView(paper);
assert.match(recapPartial, /Bonnes réponses à la relecture : 1 \/ 1/);
assert(!recapPartial.includes('Encore à travailler'));
assert(!recapPartial.includes('data-exam-question="2"'));
records.set("reading",{...readingAttempt, reviewedOn:"2026-11-19"});
assert(!examReviewLink(paper).includes('retry-recap'), "Manual completion with no retries has no recap");
console.log("Retry recap: both skills, checked choices, separate outcomes, partial and legacy reviews, original scores and saved results pass.");

// Option positions belong to the attempt. Fixed print/audio choices always follow the source.
const orderSource = source.slice(source.indexOf("  function restoreExamOrder("),source.indexOf("  // Claude's exams exist only"));
vm.runInContext(orderSource,ctx);
const orderItem = kind => ({kind,options:["A","B","C","D"],answer:3});
const ordered = {src:"built-in",items:["doc","doc","doc","pic","reply"].map(orderItem)};
const layout = [[2,0,3,1],[3,1,0,2],[0,0,2,3],[2,1,0,3],[1,0,2,3]];
const layoutCopy = JSON.stringify(layout);
ctx.restoreExamOrder(ordered,layout);
assert.deepEqual(ordered.items.map(i=>i.order),[layout[0],layout[1],[0,1,2,3],[0,1,2,3],[0,1,2,3]]);
assert.notEqual(ordered.items[0].order,layout[0]);
ordered.src="pdf";ctx.restoreExamOrder(ordered,layout);
assert(ordered.items.every(i=>String(i.order)==="0,1,2,3"));
ordered.src="built-in";ctx.restoreExamOrder(ordered);
assert(ordered.items.every(i=>String(i.order)==="0,1,2,3"));
assert.equal(JSON.stringify(layout),layoutCopy);

const shelfSource = source.slice(source.indexOf("  function paperAttemptActions("),source.indexOf("  function readingPaperShelf("));
vm.runInContext(shelfSource,ctx);ctx.str=x=>String(x||"");
const old = {...readingAttempt,id:"first",setId:"paper",ts:1,date:"2026-11-15"};
const recent = {...old,id:"later",ts:2,date:"2026-11-19"};
const files = [old,{...old,id:"elsewhere",setId:"other"},recent];
const unchanged=JSON.stringify(files);
const shelf = ctx.paperAttemptActions({id:"paper",title:"Test 01"},files,"ce");
assert.match(shelf,/Previous attempts \(2\)/);
assert.match(shelf,/data-id="later" aria-label="Review attempt 2"/);
assert.match(shelf,/data-id="first" aria-label="Review attempt 1"/);
assert(!shelf.includes('data-id="elsewhere"'));
assert.match(ctx.paperAttemptActions({id:"new",title:"Test 02"},files,"ce"),/First attempt/);
assert.equal(JSON.stringify(files),unchanged);
assert.equal(ctx.examMisses({...cx,result:{answerCount:0}}).length,0);
assert.deepEqual(Array.from(ctx.examMisses({...cx,result:{answerCount:2}})),[1]);
console.log("Mock attempts: saved option order, fixed source choices, legacy fallback, available answer detail and per-paper history pass.");
