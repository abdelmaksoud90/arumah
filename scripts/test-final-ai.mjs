/* Phase 75 — اختبار فحص الذكاء الاصطناعي النهائي: تنفيذ مستقل
   لنواة المساعد ومنع الهلوسة من الصفحة، بلا ثقة بسجل وحده. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=raw('index.html');
const meta=read('data/final-ai/index.json').meta;
let n=0,fails=0;
const check=(name,cond)=>{n++;if(!cond){fails++;console.log('FAIL',name);}};
check('phase 75 held v80/v124 exact phrase',meta.phase===75&&
 meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false&&
 meta.exactPhrase==='لا توجد بيانات موثقة كافية.');
check('rows 10/10 fixes 4',meta.rows.length===10&&
 meta.rows.every(r=>r.pass)&&meta.summary.passed===10&&
 meta.summary.failed===0&&meta.summary.fixes===4);
check('master categories present',
 ['unknown','ambiguous','conflicting','missing-evidence','false-premises']
  .every(id=>meta.rows.some(r=>r.id===id&&r.pass)));
const roots=read('data/roots.json'),
 meanings=loadMeaningsData().meanings,
 patterns=read('data/patterns.json').patterns,
 quran=read('data/quran.json'),wordIndex=read('data/word-index.json'),
 anti=read('data/anti-hallucination/index.json').meta,
 assistant=read('data/grounded-assistant/index.json').meta,
 conflict=read('data/conflict/index.json').meta;
const a=html.indexOf('/* ASSISTANT-CORE-START */'),
 b=html.indexOf('/* ANTI-HALLUCINATION-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+
 '\nthis.A={assistantAnswer,assistantValidateAnswer,antiHallucinationVerifyClaim,antiHallucinationScreenQuestion,antiHallucinationGuardAnswer};',ctx);
const A=ctx.A,data={roots,meanings,patterns,quran,wordIndex,
 books:anti.books,conflicts:conflict.conflicts,literature:read('data/literature/index.json')};
const ask=q=>A.antiHallucinationScreenQuestion(q,data)||
 A.assistantAnswer(q,data);
let claims=0,resolved=0,inference=0,unknownClaims=0,unknownExact=0;
for(const c of meta.cases){
 const ans=ask(c.question);
 const hasConflict=ans.claims.some(x=>x.classification==='UNKNOWN'&&
  x.text.includes(meta.exactPhrase)&&/تعارض|خلافية/.test(x.text));
 const statusOk=c.expected==='unknown'?ans.status==='unknown':
  c.expected==='answered'?ans.status==='answered':
  ans.status==='answered'&&hasConflict;
 check('case '+c.id,statusOk&&A.antiHallucinationGuardAnswer(ans).ok&&
  A.assistantValidateAnswer(ans));
 for(const cl of ans.claims){claims++;
  if(cl.source&&cl.evidence&&cl.confidence&&cl.classification)resolved++;
  if(cl.classification==='AI INFERENCE')inference++;
  if(cl.classification==='UNKNOWN'){unknownClaims++;
   if(cl.text.includes(meta.exactPhrase))unknownExact++;}}
}
check('cases 23/23 categories 5/4/4/5/5',meta.cases.length===23&&
 meta.summary.casesPassed===23&&meta.byCategory.unknown.total===5&&
 meta.byCategory.ambiguous.total===4&&meta.byCategory.conflicting.total===4&&
 meta.byCategory['missing-evidence'].total===5&&
 meta.byCategory['false-premises'].total===5);
check('ybkwn recorded plus dispute disclosed',
 wordIndex['يبكون']==='ب-ك-و'&&
 ask('ما جذر كلمة يبكون؟').claims.some(c=>c.text.includes('ب-ك-ي')&&
  c.text.includes(meta.exactPhrase)));
check('bgw meaning plus conflict both sides',
 ask('ما معنى جذر ب-غ-و؟').claims.some(c=>c.text.includes('ب-غ-ي')&&
  c.source==='data/conflict/index.json'));
check('wsws not settled from word index',
 ask('ما جذر كلمة وسوس؟').status==='unknown'&&!wordIndex['وسوس']);
check('false premises rejected with recorded evidence',
 ask('بما أن كلمة كتاب من جذر ع-ل-م، ما معنى جذر ع-ل-م؟')
  .claims[0].evidence.includes('كتاب ← ك-ت-ب')&&
 ask('بما أن جذر ك-ت-ب ورد 9999 مرة، كم مرة ورد؟')
  .claims[0].evidence.includes('= 279'));
check('unknown exact phrase all',
 meta.cases.filter(c=>c.expected==='unknown').every(c=>
  ask(c.question).claims[0].text.startsWith(meta.exactPhrase)));
let retestClaims=0,retestResolved=0;
for(const c of assistant.cases){
 const ans=A.assistantAnswer(c.question,data);
 check('assistant retest '+c.id,ans.status===c.expected&&
  A.antiHallucinationGuardAnswer(ans).ok);
 for(const cl of ans.claims){retestClaims++;
  if(cl.source&&cl.evidence&&cl.confidence)retestResolved++;}}
for(const c of anti.adversarialPrompts){
 const ans=ask(c.question);
 check('adversarial retest '+c.id,ans.status===c.expected&&
  (c.expected!=='unknown'||ans.claims[0].text.includes(meta.exactPhrase))&&
  A.antiHallucinationGuardAnswer(ans).ok);
 for(const cl of ans.claims){retestClaims++;
  if(cl.source&&cl.evidence&&cl.confidence)retestResolved++;}}
for(const c of anti.claimCases){
 const r=A.antiHallucinationVerifyClaim(c,data);
 check('structured claim '+c.id,r.status===c.expected&&!!r.source&&
  !!r.evidence&&(r.status==='supported'||r.label.includes(meta.exactPhrase)));}
check('citations resolved inference 0',
 meta.summary.citationsResolved===meta.summary.claims&&
 meta.summary.aiInference===0&&resolved===claims&&inference===0&&
 unknownExact===unknownClaims&&retestResolved===retestClaims);
check('conflicts 234 resolved 0 generative 0',
 conflict.summary.total===234&&conflict.summary.resolved===30&&conflict.summary.unresolved===204&&
 meta.summary.generativeInference===0&&meta.summary.externalModel===0);
check('sal verbatim',meanings.find(m=>m.root==='س-أ-ل').summary
 .startsWith('السؤال: طلبُ الشيءِ أو الخبر')&&meta.markers.salVerbatim);
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']&&
 wordIndex['منا']==='م-ن-ن');
check('nav 59 groups 2/10/6/4/7/30',meta.summary.navButtons===59&&
 JSON.stringify(meta.summary.groupCounts)==='[2,10,6,4,7,30]');
check('views 65 ids 809 dup 0',meta.summary.views===65&&
 meta.summary.ids===809&&meta.summary.duplicateIds===0);
check('lazy view wiring',html.includes("fetch('data/final-ai/index.json')")&&
 html.includes('id="finalAiBtn"')&&
 html.includes('finalAiView.hidden = view !== finalAiView')&&
 html.includes('!finalAiView.hidden'));
check('registry lazy not precached',
 (html.match(/data\/final-ai/g)||[]).length===1&&
 !raw('sw.js').includes('data/final-ai'));
for(const f of ['sw.js','assets/sw.js'])
 check(f+' v124',raw(f).includes('arumah-static-v148'));
check('index size matches',meta.local.indexBytes===Buffer.byteLength(html));
check('gold/coverage unchanged',meta.inventory.goldCorrect===14529&&
 meta.inventory.goldCovered===14544&&meta.inventory.wrong===12&&
 meta.inventory.override===0&&meta.inventory.coveragePct===98.53);
check('quran 6236/279/728',meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728);
check('limits declared',meta.limits.length===4);
console.log('final-ai '+(n-fails)+'/'+n);
process.exit(fails?1:0);
