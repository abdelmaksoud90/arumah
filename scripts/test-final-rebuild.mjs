/* Phase 66 test: final rebuild registry recomputed independently. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/final-rebuild/index.json').meta;
const html=raw('index.html');
check('phase66',meta.phase===66&&meta.name==='Final Data Rebuild');
check('held',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('rebuild arithmetic',meta.rebuild.builders===61&&
 meta.rebuild.builderFailures===0&&meta.rebuild.filesCompared===1173&&
 meta.rebuild.identical+meta.rebuild.timestampOnly+
  meta.rebuild.classifiedDiff===meta.rebuild.filesCompared&&
 meta.rebuild.applied===0);
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.ktb===279&&meta.inventory.alm===728&&
 meta.inventory.coveragePct===98.54&&meta.inventory.goldCorrect===14529&&
 meta.inventory.goldCovered===14544&&meta.inventory.wrong===12&&
 meta.inventory.override===0);
check('local index measured',meta.local.indexBytes===Buffer.byteLength(html)&&
 meta.local.indexSha256===
  crypto.createHash('sha256').update(html).digest('hex'));
check('checks 8/8',meta.checks.length===8&&
 meta.checks.every(c=>c.pass&&c.evidence.length>0)&&
 meta.summary.passed===8&&meta.summary.failed===0);
check('check ids master order',meta.checks.map(c=>c.id).join(',')===
 'indexes,relations,scores,integrity,duplicates,orphans,coverage,rebuild');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 coverage=read('data/analyzer-coverage.json').summary;
const names=new Set(roots.map(r=>r.letters.join('-')));
check('duplicates recomputed',roots.length===9302&&
 roots.length-new Set(roots.map(r=>r.root)).size===0&&
 meta.integrity.duplicateRoots===0&&meta.integrity.duplicateHyphenated===0);
check('orphans recomputed',
 Object.keys(quran.byRoot).filter(k=>!names.has(k)).length===0&&
 Object.values(wordIndex).filter(v=>!names.has(v)).length===0&&
 meta.integrity.byRootRoots===1624&&meta.integrity.wordIndexKeys===13988);
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
check('quran verbatim',Object.keys(quran.verses).length===6236&&
 Object.entries(quran.verses).every(([r,t])=>rawMap.get(r)===t));
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']&&
 meaningsRawText().includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('gold recomputed',coverage.goldCorrectDistinct===14529&&
 coverage.goldCoveredDistinct===14544&&coverage.wrongDistinct===12&&
 coverage.goldParticleOverrideDistinct===0&&
 coverage.analyzedDistinctPct===98.54);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
const btnIds=[...navHtml.matchAll(/class="browse-btn" id="(\w+)"/g)].map(m=>m[1]);
check('reachability',meta.reachability.views===viewIds.length&&
 viewIds.includes('finalRebuildView')&&
 meta.reachability.navButtons===btnIds.length&&
 btnIds.includes('finalRebuildBtn'));
const layers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').map(d=>d.name).sort();
check('layers',meta.reachability.dataLayers===layers.length&&
 layers.includes('final-rebuild'));
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
check('suites counted',meta.summary.suites===suites.length&&
 meta.summary.runnerJobs===suites.length+2&&
 suites.includes('test-final-rebuild.mjs'));
check('ui lazy',html.includes('id="finalRebuildView"')&&
 html.includes("fetch('data/final-rebuild/index.json')")&&
 html.includes('id="finalRebuildBtn"')&&
 html.includes('finalRebuildView.hidden = view !== finalRebuildView'));
for(const f of ['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v122 no precache',sw.includes('arumah-static-v155')&&
  !/PRECACHE_URLS[\s\S]*?data\/final-rebuild/.test(sw));}
check('limits declared',meta.limits.length===4&&
 meta.declaration.includes('المصحف حرفي'));
console.log('test-final-rebuild',passed+'/'+total);
process.exit(passed===total?0:1);
