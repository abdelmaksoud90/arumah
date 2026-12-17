/* Phase 64 test: regression baselines recomputed independently. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData, meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/regression/index.json').meta;
const html=raw('index.html');
check('phase64',meta.phase===64&&meta.name==='Regression Testing');
check('held',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728&&meta.inventory.coveragePct===98.53&&
 meta.inventory.goldCorrect===14529&&meta.inventory.goldCovered===14544&&
 meta.inventory.wrong===12&&meta.inventory.override===0);
check('live v80 recorded',meta.live.version==='v80'&&
 meta.live.homepageBytes===1216060&&
 meta.live.homepageSha256===
  'ec2c9706f5050926a1731e24c66d98cf5d6c8febe1ea30f8c49ec250c7d3dde4'&&
 meta.live.serviceWorker==='v80'&&meta.live.regressionViewPresent===false);
check('local index measured',meta.local.indexBytes===Buffer.byteLength(html)&&
 meta.local.indexSha256===
  crypto.createHash('sha256').update(html).digest('hex')&&
 meta.local.driftBytes===meta.local.indexBytes-1216060&&
 meta.local.driftBytes>0);
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 meanings=loadMeaningsData(),wordIndex=read('data/word-index.json');
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
const byId=Object.fromEntries(meta.baselines.map(b=>[b.id,b]));
check('baselines all pass',meta.baselines.length===23&&
 meta.baselines.every(b=>b.pass&&b.expected===b.actual)&&
 meta.summary.passed===23&&meta.summary.failed===0);
check('data baselines recomputed',byId.roots.actual===roots.length&&
 byId.records.actual===roots.length+lexical.lemmas+lexical.forms&&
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
 byId['word-index'].actual===Object.keys(wordIndex).length);
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']&&
 meaningsRawText().includes('السؤال: طلبُ الشيءِ أو الخبر'));
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
check('suites counted',meta.summary.suites===suites.length&&
 byId.suites.actual===suites.length&&
 meta.summary.runnerJobs===suites.length+2&&
 suites.includes('test-regression.mjs'));
check('ui counts recomputed',
 byId['nav-buttons'].actual===(html.slice(html.indexOf('nav-actions'))
   .slice(0,html.slice(html.indexOf('nav-actions')).indexOf('</nav>'))
   .match(/class="browse-btn"/g)||[]).length&&
 byId.views.actual===(html.match(/<section[^>]*\bid="\w+View"/g)||[]).length&&
 meta.local.navButtons===byId['nav-buttons'].actual&&
 meta.local.views===byId.views.actual);
check('ui lazy',html.includes('id="regressionView"')&&
 html.includes("fetch('data/regression/index.json')")&&
 html.includes('id="regressionBtn"'));
for(const f of ['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v122 no precache',sw.includes('arumah-static-v148')&&
  !/PRECACHE_URLS[\s\S]*?data\/regression/.test(sw));}
check('limits declared',meta.limits.length===4&&
 meta.declaration.includes('ألا تكسر القديمة'));
console.log('test-regression',passed+'/'+total);
process.exit(passed===total?0:1);
