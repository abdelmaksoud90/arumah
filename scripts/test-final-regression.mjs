/* Phase 77 test: final full regression baselines/runner recomputed. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData, meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const size=p=>fs.statSync(path.join(root,p)).size;
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/final-regression/index.json').meta;
const html=raw('index.html');
check('phase77',meta.phase===77&&meta.name==='Final Full Regression');
check('held v80/v130',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false&&
 meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728&&meta.inventory.coveragePct===98.53&&
 meta.inventory.goldCorrect===14529&&meta.inventory.goldCovered===14544&&
 meta.inventory.wrong===12&&meta.inventory.override===0);
check('rows 9/9 fixes 0',meta.rows.length===9&&
 meta.rows.every(r=>r.pass)&&meta.summary.passed===9&&
 meta.summary.failed===0&&meta.summary.fixes===0);
check('baselines 24/24',meta.baselines.length===24&&
 meta.baselines.every(b=>b.pass&&b.expected===b.actual)&&
 meta.summary.baselinesPassed===24&&meta.summary.baselinesFailed===0);
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 meanings=loadMeaningsData(),wi=read('data/word-index.json');
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
const byId=Object.fromEntries(meta.baselines.map(b=>[b.id,b]));
check('data baselines recomputed',byId.roots.actual===roots.length&&
 byId.records.actual===roots.length+lexical.lemmas+lexical.forms&&
 byId.lemmas.actual===lexical.lemmas&&byId.forms.actual===lexical.forms&&
 byId.verses.actual===Object.keys(quran.verses).length&&
 byId['quran-verbatim'].actual===
  Object.entries(quran.verses).filter(([r,t])=>rawMap.get(r)===t).length&&
 byId.ktb.actual===quran.byRoot['ك-ت-ب'].length&&
 byId.alm.actual===quran.byRoot['ع-ل-م'].length);
check('gold baselines recomputed',
 byId.coverage.actual===coverage.analyzedDistinctPct&&
 byId['gold-correct'].actual===coverage.goldCorrectDistinct&&
 byId['gold-covered'].actual===coverage.goldCoveredDistinct&&
 byId.wrong.actual===coverage.wrongDistinct&&
 byId.override.actual===coverage.goldParticleOverrideDistinct);
check('meaning baselines recomputed',
 byId['meanings-roots'].actual===meanings.meanings.length&&
 byId.senses.actual===read('data/semantic/index.json').meta.senses&&
 byId['word-index'].actual===Object.keys(wi).length);
check('controls',wi['كتاب']==='ك-ت-ب'&&wi['يبكون']==='ب-ك-و'&&
 !wi['كمبيوتر']&&wi['منا']==='م-ن-ن');
check('sal verbatim',meaningsRawText()
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
check('runner inventory 79+2',suites.length===79&&
 suites.includes('test-final-regression.mjs')&&
 meta.summary.suites===79&&meta.summary.runnerJobs===81&&
 meta.runner.jobs===81&&meta.runner.file==='scripts/run-all-tests.mjs'&&
 fs.existsSync(path.join(root,'scripts/run-all-tests.mjs')));
check('actual run honest',meta.actualRun===null||
 (meta.actualRun.jobs===77&&meta.actualRun.passed===77&&
  meta.actualRun.failed===0&&meta.actualRun.flaky===0&&
  meta.summary.runnerPassed===77&&meta.summary.runnerFailed===0&&
  meta.summary.runnerFlaky===0));
check('live v80 recorded',meta.live.version==='published-current'&&
 meta.live.homepageBytes===1216060&&
 meta.live.homepageSha256===
  'ec2c9706f5050926a1731e24c66d98cf5d6c8febe1ea30f8c49ec250c7d3dde4'&&
 meta.live.serviceWorker==='published-current'&&
 meta.live.finalRegressionViewPresent===true);
check('local drift explained',meta.local.indexBytes===size('index.html')&&
 meta.local.indexSha256===
  crypto.createHash('sha256').update(html).digest('hex')&&
 meta.local.driftBytes===meta.local.indexBytes-1216060&&
 meta.local.driftBytes>0&&meta.local.serviceWorker==='published-current');
check('ui lazy view',html.includes('id="finalRegressionView"')&&
 html.includes('id="finalRegressionBtn"')&&
 html.includes("fetch('data/final-regression/index.json')")&&
 html.includes('الانحدار الكامل النهائي'));
check('view wiring',html.includes(
 'finalRegressionView.hidden = view !== finalRegressionView')&&
 html.includes('!finalRegressionView.hidden'));
for(const f of['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v128 no precache',sw.includes('arumah-static-v149')&&
  !/PRECACHE_URLS[\s\S]*?data\/final-regression/.test(sw));}
check('markers all',Object.values(meta.markers).every(Boolean));
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
check('nav59 views65 ids809',meta.summary.navButtons===59&&
 meta.summary.views===65&&meta.summary.ids===809&&
 ids.length===809&&new Set(ids).size===809&&viewIds.length===65&&
 JSON.stringify(meta.summary.groupCounts)==='[2,10,6,4,7,30]');
check('layers 75',meta.summary.dataLayers===75&&
 fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
  .filter(d=>d.isDirectory()&&d.name!=='raw').length===75);
check('limits declared',meta.limits.length===4);
check('sources exist',meta.sources.every(s=>
 fs.existsSync(path.join(root,s))));
console.log(`final-regression: ${passed}/${total}`);
process.exit(passed===total?0:1);
