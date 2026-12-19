/* Phase 79 test: final completeness requirements recomputed. */
import fs from 'node:fs'; import path from 'node:path';
import { meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const ws=path.resolve(root,'../..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/final-completeness/index.json').meta;
const html=raw('index.html');
check('phase79',meta.phase===79&&meta.name==='Final Completeness Check');
check('held v80/v130',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false&&
 meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728&&meta.inventory.coveragePct===98.54&&
 meta.inventory.goldCorrect===14529&&meta.inventory.goldCovered===14544&&
 meta.inventory.wrong===12&&meta.inventory.override===0);
check('rows 8/8 fixes 0',meta.rows.length===8&&
 meta.rows.every(r=>r.pass)&&meta.summary.passed===8&&
 meta.summary.failed===0&&meta.summary.fixes===0);
const master=fs.readFileSync(path.join(ws,
 'goals/arumah-arabic-root-dictionary/files/arumah-final-zero-omission-master-prompt.md'),'utf8');
const titles={};
for(const l of master.split('\n')){
 const m=l.match(/^PHASE (\d+) — (.+)$/);
 if(m&&!(+m[1] in titles))titles[+m[1]]=m[2].trim();}
check('requirements 81 phases 0-80',meta.requirements.length===81&&
 meta.requirements.every((r,i)=>r.phase===i&&
  r.requirement==='PHASE '+i+' — '+titles[i]));
const report=fs.readFileSync(path.join(ws,
 'your_files/arumah-stage3-word-page-report.md'),'utf8').split('\n');
check('report lines recomputed',meta.requirements.slice(0,79)
 .every(r=>new RegExp('^## PHASE '+r.phase+' —')
  .test(report[r.reportLine-1]||'')));
check('complete 0-78 triple',meta.summary.complete===79&&
 meta.requirements.slice(0,79).every(r=>r.implemented&&r.tested&&
  r.verified&&r.status==='complete'&&r.decision&&r.evidence));
check('pending honest',meta.requirements[79].status===
  'implemented-tested-pending-gate'&&!meta.requirements[79].verified&&
 meta.requirements[80].status==='not-started'&&
 !meta.requirements[80].implemented&&meta.summary.pending===2);
const gates=fs.readdirSync(path.join(ws,'arumah-gates'));
check('gate files recomputed',meta.requirements.slice(0,79).every(r=>
 JSON.stringify(r.gateFiles)===JSON.stringify(gates
  .filter(f=>new RegExp('^phase'+r.phase+'(-|_)').test(f)&&
   /gate.*\.json$/.test(f)).sort())));
check('gaps carried',read('data/final-gap-analysis/index.json')
 .meta.summary.gaps===24);
const quran=read('data/quran.json'),wi=read('data/word-index.json');
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
check('quran verbatim',Object.entries(quran.verses)
 .every(([r,t])=>rawMap.get(r)===t)&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('controls',wi['كتاب']==='ك-ت-ب'&&wi['يبكون']==='ب-ك-و'&&
 !wi['كمبيوتر']&&wi['منا']==='م-ن-ن');
check('sal verbatim',meaningsRawText()
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('ui lazy view',html.includes('id="finalCompletenessView"')&&
 html.includes('id="finalCompletenessBtn"')&&
 html.includes("fetch('data/final-completeness/index.json')")&&
 html.includes('الاكتمال النهائي'));
check('view wiring',html.includes(
 'finalCompletenessView.hidden = view !== finalCompletenessView')&&
 html.includes('!finalCompletenessView.hidden'));
for(const f of['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v128 no precache',sw.includes('arumah-static-v155')&&
  !/PRECACHE_URLS[\s\S]*?data\/final-completeness/.test(sw));}
check('markers all',Object.values(meta.markers).every(Boolean));
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f));
check('nav59 views65 ids809 suites80',
 meta.summary.navButtons===59&&meta.summary.views===65&&
 meta.summary.ids===809&&ids.length===809&&
 new Set(ids).size===809&&viewIds.length===65&&
 JSON.stringify(meta.summary.groupCounts)==='[2,10,6,4,7,30]'&&
 suites.length===81&&meta.summary.suites===81&&
 meta.summary.runnerJobs===83);
check('layers 75',meta.summary.dataLayers===75&&
 fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
  .filter(d=>d.isDirectory()&&d.name!=='raw').length===75);
check('limits declared',meta.limits.length===4);
check('sources exist',meta.sources.every(s=>
 fs.existsSync(path.join(root,s))));
console.log(`final-completeness: ${passed}/${total}`);
process.exit(passed===total?0:1);
