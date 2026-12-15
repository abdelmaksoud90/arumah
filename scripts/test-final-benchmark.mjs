/* Phase 76 test: final benchmark dimensions/dataset/timings recomputed. */
import fs from 'node:fs'; import path from 'node:path';
import { meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const size=p=>fs.statSync(path.join(root,p)).size;
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/final-benchmark/index.json').meta;
const html=raw('index.html');
check('phase76',meta.phase===76&&meta.name==='Final Benchmark');
check('held v80/v125',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false&&
 meta.publishState.syncEntries===217);
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728&&meta.inventory.coveragePct===98.53&&
 meta.inventory.goldCorrect===14529&&meta.inventory.goldCovered===14544&&
 meta.inventory.wrong===12&&meta.inventory.override===0);
check('rows 10/10 fixes 0',meta.rows.length===10&&
 meta.rows.every(r=>r.pass)&&meta.summary.passed===10&&
 meta.summary.failed===0&&meta.summary.fixes===0);
const dimIds=['root-coverage','search','morphology','dictionary-depth',
 'semantic-tools','research-tools','ux','performance','data-transparency'];
check('nine dimensions',meta.dimensions.length===9&&
 dimIds.every((id,i)=>meta.dimensions[i].id===id));
check('external null all',meta.dimensions.every(d=>
 d.reference.status==='not-measured-external'&&d.reference.value===null&&
 d.reference.reason.length>10)&&meta.summary.externalMeasured===0&&
 meta.summary.externalNotMeasured===9);
const bench60=read('data/benchmark/index.json').meta;
const stable=['root-coverage','search','morphology','dictionary-depth',
 'semantic-tools','research-tools','data-transparency'];
check('stable dimensions match phase60',stable.every(id=>
 JSON.stringify(meta.dimensions.find(d=>d.id===id).arumah)===
 JSON.stringify(bench60.dimensions.find(d=>d.id===id).arumah))&&
 meta.dimensionDiffs.length===0);
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wi=read('data/word-index.json');
check('dimension values recomputed',
 meta.dimensions[0].arumah.roots===roots.length&&
 meta.dimensions[1].arumah.wordIndexEntries===Object.keys(wi).length&&
 meta.dimensions[5].arumah.verses===Object.keys(quran.verses).length&&
 meta.dimensions[6].arumah.homepageBytes===size('index.html'));
/* إعادة تسجيل المجموعة مستقلًا */
const dataset=read('data/benchmark-dataset/index.json').meta;
const forms=new Set();
for(const f of fs.readdirSync(path.join(root,'data/lexical/forms')))
 if(f.endsWith('.json'))
  for(const r of read('data/lexical/forms/'+f).records)
   forms.add(r.normalizedForm);
let rc=0,rt=0,hit=0,pat=0;const splits={train:0,dev:0,test:0};
for(const i of dataset.items){splits[i.split]++;
 const p=wi[i.input]||null;
 if(i.expected.root){rt++;if(p===i.expected.root)rc++;}
 if(p||forms.has(i.input))hit++;
 if(i.expected.pattern)pat++;}
check('dataset rescore recomputed',
 meta.datasetRescore.items===900&&meta.datasetRescore.modernItems===0&&
 meta.datasetRescore.baseline.rootAccuracy.correct===rc&&
 meta.datasetRescore.baseline.rootAccuracy.total===rt&&
 meta.datasetRescore.baseline.searchHit.correct===hit&&
 meta.datasetRescore.baseline.patternCoverage.withPattern===pat&&
 JSON.stringify(meta.datasetRescore.splits)===JSON.stringify(splits)&&
 meta.datasetRescore.matchesRecorded===true);
check('baseline honest',meta.datasetRescore.baseline.patternAccuracy===null&&
 meta.limits.some(l=>l.includes('ليست دقة محلل مستقلة')));
check('benchmarks 8 budgets phase60',meta.benchmarks.length===8&&
 meta.benchmarks.every(b=>b.pass&&b.medianMs<=b.budgetMs&&
  b.budgetMs===bench60.benchmarks.find(x=>x.id===b.id).budgetMs&&
  b.phase60MedianMs===bench60.benchmarks.find(x=>x.id===b.id).medianMs)&&
 meta.summary.budgetFailures===0);
const perf=read('data/performance/index.json').meta;
check('performance budgets 10/10',perf.budgets.length===10&&
 perf.budgets.every(b=>b.pass));
check('controls',wi['كتاب']==='ك-ت-ب'&&wi['يبكون']==='ب-ك-و'&&
 !wi['كمبيوتر']&&wi['منا']==='م-ن-ن');
check('sal verbatim',meaningsRawText()
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('ui lazy view',html.includes('id="finalBenchmarkView"')&&
 html.includes('id="finalBenchmarkBtn"')&&
 html.includes("fetch('data/final-benchmark/index.json')")&&
 html.includes('القياس المرجعي النهائي'));
check('view wiring',html.includes(
 'finalBenchmarkView.hidden = view !== finalBenchmarkView')&&
 html.includes('!finalBenchmarkView.hidden'));
for(const f of['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v125 no precache',sw.includes('arumah-static-v144')&&
  !/PRECACHE_URLS[\s\S]*?data\/final-benchmark/.test(sw));}
check('markers all',Object.values(meta.markers).every(Boolean));
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
check('nav59 views65 ids802',meta.summary.navButtons===59&&
 meta.summary.views===65&&meta.summary.ids===802&&
 ids.length===802&&new Set(ids).size===802&&viewIds.length===65&&
 JSON.stringify(meta.summary.groupCounts)==='[2,10,6,4,7,30]');
check('index size exact',meta.local.indexBytes===size('index.html'));
check('limits+entry criteria',meta.limits.length===4&&
 meta.entryCriteria.length===3);
check('sources exist',meta.sources.every(s=>
 fs.existsSync(path.join(root,s))));
console.log(`final-benchmark: ${passed}/${total}`);
process.exit(passed===total?0:1);
