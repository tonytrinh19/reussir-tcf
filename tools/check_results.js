// The results view must group mock tasks without changing the underlying attempts or scoring.
const assert = require('node:assert/strict'), fs = require('node:fs'), path = require('node:path'), vm = require('node:vm');
const source = fs.readFileSync(path.join(__dirname, '../site/app.js'), 'utf8');
const writing = [
  {id:'w1', task:'t1', date:'2026-11-12', ts:30, prompt:'Un été à Montréal', fb:{score20:12}, mock:{id:'mock1',paperTitle:'Sujet été',min:58}},
  {id:'w2', task:'t2', date:'2026-11-12', ts:31, prompt:'Une lettre', fb:{score20:15}, mock:{id:'mock1',paperTitle:'Sujet été',min:58}},
  {id:'w3', task:'t3', date:'2026-11-12', ts:32, prompt:'Les transports', fb:null, mock:{id:'mock1',paperTitle:'Sujet été',min:58}},
  {id:'w4', task:'t1', date:'2026-11-13', ts:40, prompt:'Texte individuel', fb:null},
  {id:'w5', task:'t1', date:'2026-11-11', ts:20, prompt:'Ancien examen', fb:{score20:0}, mock:{id:'mock0',min:60}},
];
const attempts = writing.map(doc=>({kind:'writing',id:doc.id,ts:doc.ts,date:doc.date,title:doc.prompt,doc})).concat([
  {kind:'exam',id:'co1',ts:50,date:'2026-11-14',title:'CO · Sujet 1',doc:{skill:'co',score:25,total:39,est:458}},
  {kind:'comp',id:'ce1',ts:10,date:'2026-11-10',title:'CE · Bibliothèque',doc:{skill:'ce'}},
]);
const before = JSON.stringify({writing,attempts});
const context = {list:()=>writing,EE_TASKS:['t1','t2','t3'],finishedAttempts:()=>attempts,str:v=>v==null?'':String(v),shortDate:v=>v==='2026-11-10'?'10 nov.':v,SECTION:{writing:'Écrit',eemock:'Écrit',exam:'Compréhension',comp:'Compréhension',drill:'Grammaire'},sectionOf:kind=>['drill','prod'].includes(kind)?'grammar':kind==='exam'?'comp':kind==='eemock'?'writing':kind};
const mocks = source.slice(source.indexOf('  function eeMocks()'), source.indexOf('  // Claude corrects the mock',source.indexOf('  function eeMocks()')));
const model = source.slice(source.indexOf('  function resultEntries()'),source.indexOf('  function resultsLink('));
const meter = source.slice(source.indexOf('  function resultMeter('),source.indexOf('  function resultCard('));
const dates = source.slice(source.indexOf("  const pad ="), source.indexOf("  const dow ="));
const skills = source.slice(source.indexOf("  const skillOf ="), source.indexOf("  const examRunning ="));
vm.createContext(context); vm.runInContext(skills+dates+mocks+meter+model+'\nthis.results = {resultEntries,resultMatches,resultType,resultSkill,resultMeter};',context);
const {resultEntries,resultMatches,resultType,resultMeter} = context.results;
const folds=[{dataset:{fold:'history-day-done-1'},open:true},{dataset:{fold:'history-day-done-2'},open:false}];
const foldContext={FOLD:{},document:{querySelectorAll:()=>folds}};
const foldHandler=source.slice(source.indexOf('    "h-fold":'),source.indexOf('    "h-reset":'));
vm.runInNewContext('this.actions = {'+foldHandler+'}',foldContext);
foldContext.actions['h-fold']({dataset:{open:'false'}});
assert(folds.every(d=>!d.open)); assert.equal(foldContext.FOLD['history-day-done-1'],false);
foldContext.actions['h-fold']({dataset:{open:'true'}});
assert(folds.every(d=>d.open)); assert.equal(foldContext.FOLD['history-day-done-2'],true);
const daysView = source.slice(source.indexOf('  function historyDays('),source.indexOf('  const historyFormats'));
vm.runInContext(source.slice(source.indexOf('  function resultNeedsScore('),source.indexOf('  const resultText =')),context);
Object.assign(context,{ui:{hist:{status:'done'}},foldAttr:()=>'',frDate:d=>d,MONTHS_SHORT:['jan','feb','mar','apr','may','jun','jul','aug','sep','oct','nov','dec']});
vm.runInContext(daysView+'\nthis.daysView=historyDays;',context);
let dayHTML=context.daysView([{kind:'exam',date:'2026-11-14'},{kind:'writing',date:'2026-11-14'}],'2026-11-14',()=> '');
assert.match(dayHTML,/<b>1<\/b> Exercices/); assert.match(dayHTML,/<b>1<\/b> Examens blancs/);
dayHTML=context.daysView([{kind:'writing',date:'2026-11-14',doc:{fb:null}},{kind:'writing',date:'2026-11-14',doc:{fb:{score20:0}}}],'2026-11-14',()=> '');
assert.match(dayHTML,/<b>1<\/b> À corriger/,'Date headings show only writing awaiting a grade');
context.ui.hist.status='pending';
dayHTML=context.daysView([{kind:'exam',date:'2026-11-14'}],'2026-11-14',()=> '');
assert.match(dayHTML,/<b>1<\/b> À reprendre/); assert.doesNotMatch(dayHTML,/Examens blancs/);
const needsScoreSource = source.slice(source.indexOf("  function resultNeedsScore("), source.indexOf("  const resultText ="));
vm.runInContext(needsScoreSource + "\nthis.needsScore = resultNeedsScore;", context);
assert(context.needsScore({kind:"writing",doc:{fb:null}}));
assert(context.needsScore({kind:"writing",doc:{fb:{score20:null},aiReviews:[{}]}}));
assert(!context.needsScore({kind:"writing",doc:{fb:{score20:0}}}), "Zero is a real score");
assert(context.needsScore({kind:"eemock",doc:{score:null}}));
assert(!context.needsScore({kind:"eemock",doc:{score:0}}));
assert(!context.needsScore({kind:"exam",doc:{score:null}}), "Only writing needs a grade");
const entries = resultEntries();
assert.deepEqual(Array.from(entries,x=>x.id),['co1','w4','eemock-mock1','eemock-mock0','ce1']);
assert.equal(entries.find(x=>x.id==='eemock-mock1').doc.score,null,'Uncorrected writing must not look like a zero score');
assert.equal(entries.find(x=>x.id==='eemock-mock0').doc.score,0,'A real zero and blank tasks remain zero');
assert.equal(entries.filter(x=>resultType(x)==='exam').length,3);
assert.equal(entries.filter(x=>resultMatches(x,{filter:'co',type:'exam'})).length,1);
assert.equal(entries.filter(x=>resultMatches(x,{filter:'comp'})).length,2,'Keep compatibility with existing comprehension links');
assert(resultMatches(entries[2],{filter:'writing',type:'exam',query:'ete montreal'}),'Search must ignore accents and include full prompts');
assert(!resultMatches(entries[2],{filter:'writing',type:'exercise'}));
assert(resultMatches(entries[4],{query:'bibliotheque 2026-11-10'}));
assert(resultMatches(entries[4],{query:'10 nov.'}),'Dates shown on the cards must be searchable');
assert(resultMatches({kind:'eemock',prompts:{t1:{q:'Réunion des voisins'}}},{query:'reunion voisins'}),'Search includes unfinished mock prompts');
assert(resultMatches({kind:'eemock',paperTitle:'Sujet du mois',title:'Examen blanc EE',texts:{}},{filter:'writing',type:'exam',query:'sujet mois'}),'Unfinished exams must use the same filters');
assert(resultMatches({kind:'comp',skill:'co',title:'Entretien'},{filter:'co',type:'exercise'}));
assert(resultMatches({kind:"exam", doc:{}, title:"Ancien examen"}, {filter:"ce",type:"exam"}), "Legacy exams belong to the reading filter");
const inWeek = x => resultMatches(x, {filter:'co',type:'exam'}, '2026-11-08', '2026-11-14');
for (const [date, expected] of [['2026-11-08',true],['2026-11-14',true],['2026-11-07',false],['2026-11-15',false]]) {
  assert.equal(inWeek({...entries[0],date}),expected);
}
assert(inWeek({kind:'exam',skill:'co',updated:new Date(2026,10,10,12).getTime()}),'Unfinished exams use their last editing day');
assert(!inWeek({kind:'exam',skill:'co'}),'Undated exams only appear in all dates');
assert.equal(JSON.stringify({writing,attempts}),before,'Browsing results must not mutate any stored attempt');
assert.match(resultMeter({kind:'exam',doc:{score:25,total:39,est:458}}),/aria-valuenow="64"/,'Mock exams show correct answers, not their separate estimated NCLC score');
assert.match(resultMeter({kind:'comp',doc:{score:0,total:39}}),/aria-valuenow="0"/,'A real zero remains a visible empty bar');
assert.match(resultMeter({kind:'eemock',doc:{score:15}}),/aria-valuenow="75"/,'Writing mock scores use their existing 20-point scale');
assert.match(resultMeter({kind:'drill',doc:{score:3,total:2}}),/aria-valuenow="100"/,'Bars stay within their visual range even with legacy over-max scores');
assert.equal(resultMeter({kind:'writing',doc:{fb:null}}),'','Unscored writing does not display a misleading bar');
assert.equal(resultMeter({kind:'comp',doc:{score:3,total:0}}),'','Invalid totals do not render a bar');
console.log('Results: grouped writing mocks, incomplete corrections, zero scores, accessible score bars, accent-insensitive search, skill/type filters and immutable records pass.');

// Render the actual mock history with both pending and graded results. A pending score
// belongs to the whole mock, even when only one of its three tasks has received feedback.
Object.assign(context, {
  EE_IP: "writing-mock", ipGet: () => null, ico: () => "", esc: String, ui: { form: {} },
  eePaperPicker: () => "", claudeOn: () => false, resultsLink: () => "", nclcTag: () => "",
  arr: v => Array.isArray(v) ? v : [], T: { WRITING: Object.fromEntries(context.EE_TASKS.map(t =>
    [t, { name: t, kind: t, min: 60, max: 120, exam: 15 }])) },
});
const intro = source.slice(source.indexOf('  function eeIntro()'), source.indexOf('  function eeRun('));
const status = source.split('\n').find(line => line.includes('const writingReviewStatus ='));
vm.runInContext(status + '\n' + intro, context);
assert.match(context.eeIntro(), /not corrected/);
writing[2] = { ...writing[2], aiReviews: [{ text: 'Feedback without a grade' }] };
assert.match(context.eeIntro(), /Review saved · no score/);

// Old rounds may have saved only the misses; their original question numbers are unknown.
context.typo = String;
const review = source.slice(source.indexOf('  const drillMissFilters'), source.indexOf('  function prodReview('));
const retries = source.split('\n').find(line => line.includes('const retriesOf ='));
vm.runInContext(retries + '\n' + review, context);
const good = { q: 'Je ___ vois.', given: 'le', a: ['le'], ok: true, overturned: true };
const bad = { q: 'Elle ___ parle.', given: 'le', a: ['lui'], ok: false };
const saved = { id: 'grammar-round', score: 1, total: 2, items: [good, bad], retry: { score: 1, total: 1, items: [good] } };
const savedBefore = JSON.stringify(saved);
let html = context.drillReview(saved);
assert.equal((html.match(/data-change="dr-misses"/g) || []).length, 1, 'Offer the filter only for mixed rounds');
assert.match(html, /Question 2/);
assert.match(html, /accepted by Claude/);
assert.match(html, /Retry 1/);
vm.runInContext('drillMissFilters.add("grammar-round-0")', context);
html = context.drillReview(saved);
assert.equal((html.match(/class="dr-round dr-misses-only"/g) || []).length, 1);
assert.match(html, /data-key="grammar-round-0" checked/);
assert.equal(JSON.stringify(saved), savedBefore);
const legacy = context.drillReview({ id: 'old', score: 0, total: 4, misses: [{ q: bad.q, a: 'lui', given: 'le' }] });
assert.match(legacy, /0\/4/);
assert.match(legacy, /pen-right">lui/);
assert.doesNotMatch(legacy, /Question \d|data-change="dr-misses"/);
console.log('Grammar results: numbered answers, accepted corrections, independent retry filters and older misses pass.');

// The journal and the jump buttons must agree about what counts as a study day.
const calendar = source.slice(source.indexOf('  function calendarActivity('), source.indexOf('  function calendarAttempt('));
const cardDates = source.slice(source.indexOf('  function cardStudyDates('), source.indexOf('  // The schedule to save'));
const oldCard = { last: '2025-12-30', log: [['2025-12-30', 2]], due: '2026-02-15' };
const drill = { kind: 'drill', date: '2026-02-11', doc: { retry: { date: '2026-03-04', score: 2, total: 2 } } };
const calendarContext = vm.createContext({
  arr: context.arr, finishedAttempts: () => [drill], allCards: () => new Map([['v', { fr: 'hier' }]]),
  S: { srs: new Map([['v', oldCard]]), days: new Map([
    ['2026-03-10', { phase: 1, done: { p1b0: true } }],
    ['2026-03-09', { phase: 1, done: { p1b0: false } }],
    ['2026-03-08', { phase: 1, done: { obsolete: true } }],
    ['2026-03-15', { phase: 1, done: { p1b0: true } }],
    ['2026-02-31', { phase: 1, done: { p1b0: true } }],
  ]) }, planFor: () => [[0, 0, 'Lecture']], blockKey: () => 'p1b0',
});
vm.runInContext(dates + cardDates + retries + '\n' + calendar, calendarContext);
const journal = day => calendarContext.calendarActivity(day, '2026-03-12');
const neighbors = day => { const { previousDay, nextDay } = journal(day); return [previousDay, nextDay]; };
assert.deepEqual(neighbors('2026-03-12'), ['2026-03-10', '']);
assert.deepEqual(neighbors('2026-03-04'), ['2026-02-11', '2026-03-10']);
assert.deepEqual(neighbors('2026-02-11'), ['2025-12-30', '2026-03-04']);
assert.deepEqual(neighbors('2025-12-30'), ['', '2026-02-11']);
assert.deepEqual(neighbors('2026-01-01'), ['2025-12-30', '2026-02-11']);
assert.equal(journal('2025-12-30').days.get('2025-12-30').cards.length, 1);
assert.equal(journal('2026-03-04').days.get('2026-03-04').attempts[0].kind, 'retry');
assert.equal(journal('2026-03-04').days.get('2026-03-10').blocks[0], 'Lecture');
calendarContext.S.srs.clear();
calendarContext.S.days.clear();
calendarContext.finishedAttempts = () => [];
assert.deepEqual(neighbors('2026-03-12'), ['', '']);
console.log('Calendar: study days span years and include legacy reviews, retries and completed plan blocks.');

// The review queue is a view of completed writing, independent of unfinished work.
const queueRows = [
  {kind:'writing',id:'ungraded',doc:{fb:null}},
  {kind:'writing',id:'zero',doc:{fb:{score20:0}}},
  {kind:'eemock',id:'mock',doc:{score:null}},
  {kind:'exam',id:'listening',doc:{score:null}},
];
const queueContext = vm.createContext({
  ui:{hist:{status:'review',filter:'all',type:'all',period:'all',query:'',limit:1}},
  resultEntries:()=>queueRows, resultMatches:()=>true, resultNeedsScore:context.needsScore,
  unfinished:()=>[{id:'draft'}], retakeIds:()=>new Set(), todayStr:()=> '2026-12-21',
  historyDays:rows=>rows.map(x=>x.id).join(','), resultCard:()=>'', unfinishedCard:()=> '',
  esc:String, ico:()=>'', H_FILTERS:[],
});
const rangeSource=source.slice(source.indexOf("  function historyRange("),source.indexOf("  function activeHistoryFilters("));
const rangeContext={parse:s=>new Date(s+"T12:00:00Z"),ymd:d=>Number.isFinite(d.getTime())?d.toISOString().slice(0,10):"",addDays:(date,n)=>{const d=new Date(date+"T12:00:00Z"); d.setUTCDate(d.getUTCDate()+n); return d.toISOString().slice(0,10);}};
vm.runInNewContext(rangeSource,rangeContext);
assert.deepEqual(Array.from(rangeContext.historyRange('custom','2026-12-24','2026-05-12')),['2026-05-12','2026-05-12']);
assert.deepEqual(Array.from(rangeContext.historyRange('custom','2026-12-24','2026-02-31')),['2026-12-24','2026-12-24']);
assert(!rangeContext.validHistoryDate('2027-01-01','2026-12-24'));
assert.deepEqual(Array.from(rangeContext.historyRange('today','2026-12-24')),['2026-12-24','2026-12-24']);
assert.deepEqual(Array.from(rangeContext.historyRange('-1','2026-01-01')),['2025-12-31','2025-12-31']);
assert.deepEqual(Array.from(rangeContext.historyRange('7','2026-12-24')),['2026-12-18','2026-12-24']);
assert(!resultMatches({...entries[0],date:'2026-11-15',ts:0},{},'2026-11-13','2026-11-13'));
const queueView = source.slice(source.indexOf('  const historyFormats'),source.indexOf('  function historyView('));
vm.runInContext(queueView,queueContext);
let queueHTML=queueContext.historyList();
assert.match(queueHTML,/data-status="review" aria-pressed="true">À corriger <span>2/);
assert.match(queueHTML,/data-status="done" aria-pressed="false"/);
assert.match(queueHTML,/ungraded/); assert.doesNotMatch(queueHTML,/listening|zero/);
assert.match(queueHTML,/h-more/);
queueContext.ui.hist.limit=10;
assert.match(queueContext.historyList(),/ungraded,mock/);
queueContext.ui.hist.status='pending';
assert.match(queueContext.historyList(),/draft/);
assert.doesNotMatch(queueContext.historyList(),/ungraded/);
queueContext.ui.hist.status='done';
assert.match(queueContext.historyList(),/ungraded,zero,mock,listening/);
console.log('Results review queue: ungraded writing, zero scores, pagination and unfinished work pass.');

// Writing navigation links directly to the filtered review queue.
const navSource=source.slice(source.indexOf('  function practiceNav('),source.indexOf('  function resultReturn('));
const navContext={EE_IP:'writing-mock',ui:{w:{task:'t1'}},eeRunning:()=>false,ipGet:()=>null,ico:()=>'',examRunning:()=>false,XSPEC:{co:{ip:'co'}}};
vm.runInNewContext(navSource,navContext);
assert.match(navContext.practiceNav('writing','exercise'),/#progress\.history\.writing\.all\.review/);
assert.doesNotMatch(navContext.practiceNav('co','exercise'),/\.review/);
console.log('Writing navigation: direct review queue link is limited to writing practice.');
