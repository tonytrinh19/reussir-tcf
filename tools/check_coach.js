// Shorter plans must never shift the IDs behind saved ticks, minutes or unfinished work.
const assert=require('node:assert/strict'),fs=require('node:fs'),path=require('node:path'),vm=require('node:vm');
const root=path.join(__dirname,'..'), source=fs.readFileSync(path.join(root,'site/app.js'),'utf8');
const content={window:{}};vm.runInNewContext(fs.readFileSync(path.join(root,'site/data.js'),'utf8'),content);
const freeze=x=>{if(x&&typeof x==='object'&&!Object.isFrozen(x)){Object.freeze(x);Object.values(x).forEach(freeze)}return x};
const T=freeze(content.window.TCF),days=new Map();
const context={T,S:{days},settings:()=>({phase:3}),Date,dow:d=>(new Date(d+'T12:00:00Z').getUTCDay()+6)%7};
vm.createContext(context);
vm.runInContext(source.slice(source.indexOf('  const LIGHT_PLAN_FROM'),source.indexOf('  function setBlock('))+'\nthis.planAPI={planFor,originalPlan,blockKey,keepPlan,dayStats};',context);
const {planFor,originalPlan,blockKey,keepPlan,dayStats}=context.planAPI;
const dateAt=(n)=>new Date(Date.UTC(2026,10,16+n)).toISOString().slice(0,10);
for(let phase=1;phase<=5;phase++)for(let offset=0;offset<14;offset++){
 const date=dateAt(offset),old=originalPlan(phase,date),plan=planFor(phase,date);
 if(!old){assert.equal(plan,null);continue;}
 const optional=phase===5&&context.dow(date)===5;
 assert.equal(plan.length,old.length-(optional?0:1),`phase ${phase}, ${date}`);
 assert.deepEqual(Array.from(plan.filter(b=>b[5].startsWith('comp.free.')),b=>b[5]),Array.from(old.filter(b=>b[5].startsWith('comp.free.')),b=>b[5]));
 for(const route of ['writing.mock','comp.co.exam','comp.ce.exam'])assert.equal(plan.filter(b=>b[5]===route).length,old.filter(b=>b[5]===route).length,'Keep full mocks intact');
 for(const [i,b] of plan.entries())assert.equal(blockKey(phase,i,plan),`p${phase}b${b[6]}`);
}
// Every writing task and core grammar topic still appears during Phase 3's two-week rotation.
const routes=new Set(Array.from({length:14},(_,i)=>planFor(3,dateAt(i))||[]).flat().map(b=>b[5]));
for(const route of ['writing.t1','writing.t2','writing.t3','grammar.subjonctif.contraste','grammar.concession','grammar.discours','grammar.conditionnel','grammar.gerondif','grammar.hunt','grammar.mine','comp.ce','comp.co'])assert(routes.has(route),route);
const legacy=freeze({phase:3,total:5,done:{p3b0:true,p3b1:true,p3b4:true},went:{p3b0:{at:1},p3b1:{at:2},p3b2:{at:3}},min:{p3b0:8,p3b1:6,p3b4:20}});
days.set('2026-11-16',legacy);
let plan=planFor(3,'2026-11-16');assert.deepEqual(Array.from(plan,b=>b[6]),[0,1,2,4],'Keep the started listening exercise; drop untouched writing');
assert.equal(dayStats('2026-11-16').n,3);assert.equal(dayStats('2026-11-16').total,4);
const kept=JSON.parse(JSON.stringify(legacy));keepPlan(kept,plan,'2026-11-16');delete kept.done.p3b1;days.set('2026-11-16',freeze(kept));
assert.deepEqual(Array.from(planFor(3,'2026-11-16'),b=>b[6]),[0,1,2,4],'Unchecking an earlier block must not reshuffle the saved plan');
assert.equal(kept.min.p3b4,20);assert.equal(legacy.total,5,'Never mutate the original document');
days.set('2026-11-09',legacy);assert.equal(planFor(3,'2026-11-09').length,5);assert.equal(dayStats('2026-11-09').total,5);assert.equal(dayStats('2026-11-09').n,3);
days.set('2026-11-16',freeze({phase:3,total:5,done:Object.fromEntries([0,1,2,3,4].map(i=>['p3b'+i,true]))}));assert.equal(dayStats('2026-11-16').n,5);assert.equal(dayStats('2026-11-16').total,5,'Already completed days stay completed');
// Test the actual comprehension coach: a passed first set completes new sessions, including auto-tick's zero-time start.
Object.assign(context,{wentOf:()=>context.went,compLadder:()=>({level:'B1',up:.75,have:.6}),phaseInfo:()=>({level:'B1'}),list:()=>context.attempts,firstTries:x=>x,avg:x=>x.reduce((a,b)=>a+b,0)/x.length,CE_SET_SIZE:4,CE_PACE:{B1:90,B2:105},CO_WPM:{B1:160,B2:185},SWITCH_MIN:2,LADDER_DOWN:.5,PACE_STEPS:[[1.5,'relaxed'],[1.25,'practice'],[1,'exam']],cePace:()=>({clock:360,k:2}),paceClock:l=>l==='B1'?360:420,samplesFor:()=>[{id:'sample',level:'B1',lines:[]}],findSample:()=>0,coWords:()=>360,chip:t=>({t}),pct:x=>Math.round(x*100)+'%',fmtClock:x=>String(x)});
vm.runInContext(source.slice(source.indexOf('  function compStep('),source.indexOf('  function examStep('))+'\nthis.compTest=compStep;',context);
context.attempts=[];context.went=null;let step=context.compTest('ce',[], 'p3b2','2026-11-17');assert.equal(step.parts.length,1);
context.attempts=[{skill:'ce',date:'2026-11-17',ts:100,total:4,score:4,level:'B1',timed:true,clock:360,secs:350}];
step=context.compTest('ce',[],'p3b2','2026-11-17');assert.equal(step.parts.length,1);assert(step.parts.every(p=>p.done));
context.went={at:0,singleSet:true};assert.equal(context.compTest('ce',[],'p3b2','2026-11-17').parts.length,1);
context.went={at:1};assert.equal(context.compTest('ce',[],'p3b2','2026-11-17').parts.length,2,'A legacy session already started retains its second part');
context.attempts=[{skill:'co',date:'2026-11-17',ts:100,total:6,score:6,level:'B1'}];context.went={at:1,singleSet:true};step=context.compTest('co',[],'p3b2','2026-11-17');assert.equal(step.parts.length,1);assert(step.parts.every(p=>p.done));
console.log('Coach: two-week rotation, one fewer block, preserved free practice/mocks, stable IDs, frozen history, completed days and single-set sessions pass.');

// Daily vocabulary review adds a small, five-word learning part when the coach has no theme planned; on
// explicitly themed new-card days it follows the selected 5/10/15 amount. A due backlog of 60 still blocks new cards.
const vocabCards = new Map(Array.from({length:20},(_,i)=>['new-'+i,{id:'new-'+i,theme:'daily',en:'meaning'}]));
for(let i=0;i<20;i++)vocabCards.set('gap-'+i,{id:'gap-'+i,theme:'gap',en:'meaning'});
let vocabDue = 12;
let vocabMisses = [];
let vocabWent = null, vocabLaunch = null;
const vocabContext = vm.createContext({
  ui:{vCount:10,vocab:null}, S:{srs:new Map()}, THEME:{daily:{label:'Daily life'},gap:{label:'Gap words'},empty:{label:'Empty theme'}}, BACKLOG:60, VOCAB_REVIEW_LIMIT:100, SWITCH_MIN:2,
  allCards:()=>vocabCards, dueIds:()=>Array.from({length:vocabDue},(_,i)=>'due-'+i), myPace:()=>({rc:30,nc:30}),
  wentOf:()=>vocabWent, didOf:(w)=>w||{}, defaultTheme:()=> 'daily', themeCards:(th,cards)=>[...cards.values()].filter(c=>c.theme===th),
  isNew:()=>true, addDays:()=> '', list:()=>vocabMisses, recentCats:()=>({top:[]}), mondayOf:()=> '2026-12-07', chip:t=>t,
  vocabStart:(mode,count)=>{vocabLaunch=[mode,count];}, goTo:()=>{},
});
vm.runInContext(source.slice(source.indexOf('  function vocabStep('),source.indexOf('  function writingStep('))+'\nthis.vocabTest=vocabStep;',vocabContext);
const vocabTask=vocabContext.vocabTest;
let voc=vocabTask(['voc',10,'Review only','','','vocab.review'],'p3b0','2026-12-08');
assert.deepEqual(Array.from(voc.parts,p=>p.kind),['review','new'],'A review-only plan adds a small new-card part when there are new cards');
assert.match(voc.line1,/12 due, then 5 new/,'The extra daily learning part is limited to five words');
assert.equal(voc.parts[1].min,2.5,'Daily workload estimates include the five new words at the learner pace');
vocabContext.ui.vCount=5;
voc=vocabTask(['voc',10,'New words','','','vocab.new.daily'],'p3b1','2026-12-08');
assert.match(voc.line1,/12 due, then 5 new/,'A chosen five-word amount applies to the themed daily task');
vocabContext.ui.vCount=15;
voc=vocabTask(['voc',10,'New words','','','vocab.new.daily'],'p3b1','2026-12-08');
assert.match(voc.line1,/12 due, then 15 new/,'Larger chosen amounts remain available on planned new-card days');
vocabMisses=[{date:'2026-12-01',theme:'gap',gaps:{question:'vocab'}}];
voc=vocabTask(['voc',10,'New words','','','vocab.new.daily'],'p3b1','2026-12-08');
assert.match(voc.line1,/12 due, then 15 new/,'The chosen amount applies when the daily task adapts to vocabulary gaps');
vocabMisses=[];
voc=vocabTask(['voc',10,'New words','','','vocab.new.empty'],'p3b1','2026-12-08');
assert.match(voc.line1,/12 due, then 15 new/,'The chosen amount applies when the daily task falls back from an exhausted theme');
vocabDue=60;
voc=vocabTask(['voc',10,'Review only','','','vocab.review'],'p3b0','2026-12-08');
assert.deepEqual(Array.from(voc.parts,p=>p.kind),['review'],'A 60-card backlog keeps the day review-only');
assert.match(voc.adapted,/new cards wait until fewer than 60/);
vocabDue=12; vocabWent={review:true}; vocabContext.ui.vCount=15; vocabLaunch=null;
voc=vocabTask(['voc',10,'Review only','','','vocab.review'],'p3b0','2026-12-08');
voc.launch();
assert.deepEqual(vocabLaunch,['new',5],'The daily add-on starts only five new cards even when a larger deck amount is selected');
vocabDue=120; vocabWent=null;
voc=vocabTask(['voc',10,'Review only','','','vocab.review'],'p3b0','2026-12-08');
assert.match(voc.line1,/Review 100 of 120 due cards this session/,'The daily task distinguishes the session size from the total due backlog');
assert.match(voc.adapted,/20 will remain due/,'The daily task explains what remains for a later session');
assert.equal(voc.parts[0].min,50,'The daily estimate matches the review-session cap');
console.log('Daily vocabulary: five extra words on review days, chosen counts on themed days and the 60-card backlog guard pass.');

// Run the profile against the site's own first-attempt filters, curricula and saved-record shapes.
const day = '2026-12-03';
const db = {
  comp: [
    {id:'co0', skill:'co', date:'2026-10-01', setId:'old', score:1, total:6, ts:1},
    {id:'old-retry', skill:'co', date:'2026-12-01', setId:'old', score:6, total:6, ts:21},
    {id:'co1', skill:'co', date:'2026-11-29', setId:'a', title:'Private recording title', score:2, total:6, ts:2},
    {id:'co2', skill:'co', date:'2026-12-01', setId:'a', score:6, total:6, ts:3},
    {id:'co3', skill:'co', date:'2026-12-02', kind:'exam', setId:'paper', est:0, ts:4},
    {id:'co4', skill:'co', date:day, kind:'exam', setId:'paper', est:550, ts:5},
    {id:'ce1', skill:'ce', date:'2026-11-30', setId:'a', score:3, total:4, ts:6},
    {id:'ce2', skill:'ce', date:day, setId:'b', score:4, total:4, ts:7},
  ],
  mocks: [
    {date:'2026-12-02',compId:'co3',co:0}, {date:'2026-12-01',eo:11}, {date:'2026-12-02',eo:12},
    {date:'2026-12-04',ce:0}, {date:day,co:' ',eo:null},
  ],
  writing: [
    {task:'t3',date:'2026-11-30',fb:{score20:7}}, {task:'t1',date:day,fb:{score20:13}},
    {task:'t2',date:day,fb:{score20:null},aiReviews:[{text:'Unscored private feedback'}]},
  ],
  drills: [
    {topic:'pronoms',set:'main',date:day,ts:10,score:2,total:10},
    {topic:'pronoms',set:'main',date:day,ts:20,score:10,total:10},
    {topic:'pronoms',set:'main',date:'2026-12-02',src:'retry',score:1,total:1},
  ],
};
const state = {
  days: new Map(), srs: new Map([['v',{learned:'2026-11-29',log:[
    ['2026-11-29',1],['2026-11-30',1],['2026-11-30',4],['2026-12-01',2],['2026-12-02',null],
  ]}]]),
};
const pc = vm.createContext({
  T, TOPIC: Object.fromEntries(T.TOPICS.map(t => [t.id,t])), S:state,
  dataRev:1, loaded:true, list:key=>db[key] || [], arr:a=>Array.isArray(a)?a:[],
  str:v=>v==null?'':String(v), todayStr:()=>day, blockKey, dow:context.dow,
  dueIds:()=>[], G:{again:1}, skillOf:c=>c.skill==='co'?'co':'ce',
  settings:()=>({}), norm:v=>v.trim().toLowerCase(), prepFor:()=>null, writingParseReview:()=>null,
});
const extract = (start,end) => source.slice(source.indexOf(start),source.indexOf(end,source.indexOf(start)+start.length));
vm.runInContext(extract('  const pad =','  const todayStr =') + extract('  const parse =','  const dow =') +
  extract('  function firstTries(', '  function writingZero(') + extract('  function retakeIds(', '  const scoredMocks') +
  extract('  function firstRoundsSince(', '  const accuracy =') + extract('  const profileRoutes', '  function coachNote(') +
  extract('  let writingLinksMemo', '  function writingLinkTitle('),pc);
const rows = () => Object.fromEntries(pc.learnerProfile(day).map(r=>[r.skill,r]));
let skills = rows();
assert.deepEqual([skills.co.n,skills.co.hits,skills.co.state],[2,0,'focus'],'Retakes and duplicate mock logs must not hide difficulty');
assert.deepEqual([skills.ce.n,skills.ce.hits,skills.ce.state],[2,2,'strong']);
assert.deepEqual([skills.eo.n,skills.eo.state],[2,'strong']);
assert.deepEqual([skills.ee.n,skills.ee.hits,skills.ee.missed.route],[2,1,'#writing.t3']);
assert.deepEqual([skills.voc.n,skills.voc.hits],[2,1],'Count only the first genuine recall of a card that day');
assert.equal(skills.gra.state,'early','One drill or its repeated rounds cannot establish a trend');
const samplePlan = [ ['voc','vocab.review'], ['ce','comp.free.ce'], ['co','comp.co'], ['ee','writing.t1'], ['ee','writing.t3'] ]
  .map(([skill,route],i)=>[skill,10,skill,'','',route,i]);
const pick = () => pc.coachPick(samplePlan,3,day);
assert.equal(pick().index,2);
const brief = pc.practiceBrief();
assert(brief.includes('Écoute') && brief.includes('Lecture') && brief.includes('t3'));
assert(!brief.includes('Private') && !brief.includes('Unscored') && !brief.includes('2026-'));
const originalRecords = JSON.stringify(db);
db.comp.push({id:'pace',skill:'ce',date:day,setId:'timed',ts:12,total:4,score:4,timed:true,clock:360,secs:400});
pc.dataRev++;
assert.equal(rows().ce.recent[0].met,false,'Accuracy and the reading clock both count');
db.comp.pop(); pc.dataRev++;
state.days.set(day,{done:{p3b2:true}});
assert.equal(pick().index,4,'Prefer the specific writing task that needs practice');
state.days.set(day,{went:{p3b0:{at:20}},done:{}});
assert.deepEqual([pick().index,pick().reason],[0,'resume']);
state.days.clear();
assert.equal(pc.coachPick([...samplePlan,['ee',60,'Mock','','','writing.mock',5]],3,day).index,0);
assert.equal(pc.coachPick([samplePlan[1]],3,day).reason,'plan','Free practice keeps its place');
assert.equal(pc.coachPick(null,3,day).index,-1);
assert.equal(pc.coachPick(samplePlan,3,'2026-11-30').reason,'plan');
assert.equal(JSON.stringify(db), originalRecords);
for(let i=0;i<5;i++) db.comp.push({id:'new'+i,skill:'co',date:i<2?'2026-12-02':day,setId:'other'+i,score:6,total:6,ts:30+i});
pc.dataRev++;
skills=rows();
assert.deepEqual([skills.co.n,skills.co.hits,skills.co.state],[5,5,'strong'],'Five recent successes supersede earlier misses');
db.comp=[]; db.writing=[]; db.drills=[]; db.mocks=[]; state.srs.clear(); pc.dataRev++;
assert(Object.values(rows()).every(r=>r.state==='empty'));
assert.equal(pc.practiceBrief(),'');
assert.equal(pick().index,0,'A new learner follows the original plan');
console.log('Learner coach: evidence window, targets, first attempts, recall, weak and strong skills, safe aggregates, session priority and empty profiles pass.');
const mistake = (wrong, right, category = 'pronoms') => ({wrong, right, category, why:'Private explanation'});
const first = mistake('je lui vois','je le vois'), second = mistake('je lui regarde','je le regarde');
const plain = mistake('mon propre phrase','ma propre phrase','other');
const submission = (id,date,errors,task='t1') => ({id,date,task,fb:{errors}});
db.writing=[
  submission('older','2026-11-05',[first]),
  submission('tomorrow','2026-12-04',[second]),
  submission('one','2026-11-30',[first,first,plain]),
];
pc.dataRev++;
assert.equal(pc.writingPracticeLinks(day).length,0,'Repeats in the same text count once');
db.writing.push({id:'two',date:day,task:'t2',aiReviews:[{feedback:{errors:[second,plain]}}]});
const rule = T.TOPICS.find(t=>t.id==='pronoms').criterion.set;
db.drills=[
  {id:'round-a',topic:'pronoms',set:rule,score:2,total:10,date:day,ts:100},
  {id:'round-b',topic:'pronoms',set:rule,score:10,total:10,date:day,ts:200},
  {id:'newer-other-set',topic:'pronoms',set:'another',score:10,total:10,date:day,ts:300},
];
pc.dataRev++;
const links = pc.writingPracticeLinks(day), linked=links.find(g=>g.topic), untagged=links.find(g=>!g.topic);
assert.equal(linked.count,2);
assert.equal(linked.examples[0].id,'two');
assert.equal(linked.byTask.get('t1').id,'one');
assert.equal(linked.round.id,'round-a','Use the first round of the linked set');
assert.equal(untagged.count,2,'The same untagged correction can recur without guessing its topic');
const sourceBefore=JSON.stringify(db);
assert(pc.practiceBrief().includes('"topic":"pronoms","texts":2'));
assert(!pc.practiceBrief().includes('je le vois') && !pc.practiceBrief().includes('mon propre') && !pc.practiceBrief().includes('Private explanation'));
pc.prepFor=(src,i)=>src.ref==='w-two'&&i===0?{kind:'style'}:null;
pc.settings=()=>({mineHidden:[plain.wrong]});
pc.dataRev++;
assert.equal(pc.writingPracticeLinks(day).length,0,'Hidden and style-only feedback must not become practice recommendations');
assert.equal(JSON.stringify(db),sourceBefore);
console.log('Writing connections: distinct submissions, ungraded reviews, exact untagged pairs, matched first rounds, topic-only AI context and read-only records pass.');
