/* Phase 78 test: final gap analysis P0-P3 recomputed. */
import fs from 'node:fs'; import path from 'node:path';
import { meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/final-gap-analysis/index.json').meta;
const html=raw('index.html');
check('phase78',meta.phase===78&&meta.name==='Final Gap Analysis');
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
const byP={P0:0,P1:0,P2:0,P3:0};
for(const g of meta.gaps)byP[g.priority]++;
check('gaps classified 24',meta.gaps.length===24&&
 JSON.stringify(byP)==='{"P0":1,"P1":9,"P2":9,"P3":5}'&&
 JSON.stringify(meta.summary.byPriority)===JSON.stringify(byP));
check('every gap complete',meta.gaps.every(g=>g.id&&g.label&&
 g.evidence&&g.needed&&g.entryCriteria&&g.status&&g.source&&
 ['P0','P1','P2','P3'].includes(g.priority)));
check('gap ids unique',new Set(meta.gaps.map(g=>g.id)).size===24);
const gap=Object.fromEntries(meta.gaps.map(g=>[g.id,g]));
const missing=read('data/missing-data/index.json').meta;
const mg=Object.fromEntries(missing.gaps.map(g=>[g.id,g]));
check('missing counts recomputed',
 ['roots-no-meaning','quran-no-meaning','bare-roots','dictionary-edition',
  'unknown-forms','forms-no-lemma','lemma-no-meaning',
  'dictionary-truncated','arabized-unconfirmed']
 .every(id=>gap[id].count===mg[id].count));
check('p0 honest',gap['release-held'].priority==='P1'&&
 gap['critical-defects'].count===0&&meta.summary.criticalDefects===0&&
 read('data/data-quality/index.json').meta.summary.criticalViolations===0);
check('p1 counts recomputed',gap['conflicts-unresolved'].count===
  read('data/conflict/index.json').meta.summary.unresolved&&
 gap['human-review-queue'].count===
  read('data/human-review/index.json').meta.summary.total&&
 gap['completeness-average'].count===
  read('data/final-scientific/index.json').meta.summary.completenessAverage&&
 gap['evidence-types-empty'].count===4&&gap['held-roots'].count===3460);
check('nothing filled',meta.summary.filledWithoutSource===0&&
 missing.summary.filledInPhase===0&&meta.summary.missingCenterGaps===26);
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
check('ui lazy view',html.includes('id="finalGapView"')&&
 html.includes('id="finalGapBtn"')&&
 html.includes("fetch('data/final-gap-analysis/index.json')")&&
 html.includes('تحليل الفجوات النهائي'));
check('view wiring',html.includes(
 'finalGapView.hidden = view !== finalGapView')&&
 html.includes('!finalGapView.hidden'));
for(const f of['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v128 no precache',sw.includes('arumah-static-v149')&&
  !/PRECACHE_URLS[\s\S]*?data\/final-gap-analysis/.test(sw));}
check('markers all',Object.values(meta.markers).every(Boolean));
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f));
check('nav59 views65 ids809 suites79',
 meta.summary.navButtons===59&&meta.summary.views===65&&
 meta.summary.ids===809&&ids.length===809&&
 new Set(ids).size===809&&viewIds.length===65&&
 JSON.stringify(meta.summary.groupCounts)==='[2,10,6,4,7,30]'&&
 suites.length===79&&meta.summary.suites===79&&
 meta.summary.runnerJobs===81);
check('layers 75',meta.summary.dataLayers===75&&
 fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
  .filter(d=>d.isDirectory()&&d.name!=='raw').length===75);
check('limits declared',meta.limits.length===4);
check('sources exist',meta.sources.every(s=>
 fs.existsSync(path.join(root,s))));
console.log(`final-gap-analysis: ${passed}/${total}`);
process.exit(passed===total?0:1);
