/* Phase 60 test: benchmark dimensions + budgets recomputed independently. */
import fs from 'node:fs'; import path from 'node:path';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const size=p=>fs.statSync(path.join(root,p)).size;
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/benchmark/index.json').meta;
const html=raw('index.html');
check('phase60',meta.phase===60&&meta.name==='Benchmark');
check('honest declaration',meta.declaration.includes('لا رقم مخترع')&&
 meta.summary.externalMeasured===0);
check('inventory baseline',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728&&meta.inventory.coveragePct===98.53&&
 meta.inventory.goldCorrect===14529&&meta.inventory.goldCovered===14544&&
 meta.inventory.wrong===12&&meta.inventory.override===0);
check('held publish state',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217);
const ids=['root-coverage','search','morphology','dictionary-depth',
 'semantic-tools','research-tools','ux','performance','data-transparency'];
check('nine dimensions',meta.dimensions.length===9&&
 ids.every((id,i)=>meta.dimensions[i].id===id));
check('external all unmeasured',meta.dimensions.every(d=>
 d.reference.status==='not-measured-external'&&
 d.reference.value===null&&d.reference.reason.length>10&&
 d.reference.classes.length>=1));
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 dict=read('data/dictionary/index.json').meta,
 sem=read('data/semantic/index.json').meta,
 comp=read('data/root-completeness/index.json').meta,
 qual=read('data/data-quality/index.json').meta;
const dim=id=>meta.dimensions.find(d=>d.id===id).arumah;
check('root coverage recomputed',dim('root-coverage').roots===roots.length&&
 dim('root-coverage').quranicRootsLinked===
  Object.keys(quran.byRoot).length&&
 dim('root-coverage').completenessAverage===comp.averageScore);
check('search recomputed',dim('search').coveragePct===98.53&&
 dim('search').wordIndexEntries===
  Object.keys(read('data/word-index.json')).length);
check('dictionary recomputed',dim('dictionary-depth').entries===
 dict.entries&&dim('dictionary-depth').books===dict.books.length&&
 dim('dictionary-depth').truncatedExcerpts===dict.truncatedExcerpts);
check('semantic recomputed',dim('semantic-tools').senses===sem.senses&&
 dim('semantic-tools').fieldAssignments===sem.fieldAssignments);
check('transparency recomputed',
 dim('data-transparency').qualityScore===qual.summary.overallScore&&
 dim('data-transparency').hadithRecords===0&&
 dim('data-transparency').poetryRecords===521&&dim('data-transparency').proseRecords===2143);
check('ux recomputed',dim('ux').navButtons===
 (html.match(/class="browse-btn"/g)||[]).length&&
 dim('ux').homepageBytes===size('index.html'));
check('benchmarks count',meta.benchmarks.length===8&&
 meta.summary.benchmarks===8);
check('benchmark budgets logic',meta.benchmarks.every(b=>
 b.pass===(b.medianMs<=b.budgetMs)&&
 b.regressionThresholdMs===b.budgetMs&&b.iterations>=30&&
 b.minMs<=b.medianMs&&b.medianMs<=b.p95Ms+0.01));
check('no budget failures',meta.summary.budgetFailures===
 meta.benchmarks.filter(b=>!b.pass).length&&
 meta.summary.budgetFailures===0);
check('regression rule declared',meta.regressionRule.includes('تراجع')&&
 meta.limitations.length>=4&&meta.entryCriteria.length>=3);
check('ui lazy view',html.includes('id="benchmarkView"')&&
 html.includes('id="benchmarkBtn"')&&
 html.includes("fetch('data/benchmark/index.json')")&&
 html.includes('المقارنة المرجعية'));
check('view wiring',html.includes(
 'benchmarkView.hidden = view !== benchmarkView')&&
 html.includes('!benchmarkView.hidden'));
for(const f of['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v109 no precache',sw.includes('arumah-static-v144')&&
  !/PRECACHE_URLS[\s\S]*?data\/benchmark/.test(sw));}
check('summary homepage',meta.summary.homepageBytes===size('index.html')&&
 meta.summary.fetchedOnHomepage===false&&meta.summary.precached===false);
check('sources declared',meta.sources.length>=10&&
 meta.sources.every(s=>fs.existsSync(path.join(root,s))));
console.log(`benchmark: ${passed}/${total}`);
process.exit(passed===total?0:1);
