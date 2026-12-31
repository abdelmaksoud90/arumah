/* Phase 72 test: final performance re-measured independently —
   sizes/gzip/precache/lazy recomputed from disk, budget limits
   checked against Phase 55 registry, benchmarks re-run. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto'; import zlib from 'node:zlib';
import { meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p));
const size=p=>fs.statSync(path.join(root,p)).size;
const gz=p=>zlib.gzipSync(raw(p),{level:9}).length;
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/final-performance/index.json').meta;
const html=raw('index.html').toString('utf8');
check('phase72',meta.phase===72&&meta.name==='Final Performance Check');
check('held',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9359&&
 meta.inventory.records===30272&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728&&meta.inventory.coveragePct===98.69&&
 meta.inventory.goldCorrect===14529&&meta.inventory.goldCovered===14544&&
 meta.inventory.wrong===12&&meta.inventory.override===0);
check('local index measured',meta.local.indexBytes===Buffer.byteLength(html)&&
 meta.local.indexSha256===
  crypto.createHash('sha256').update(html).digest('hex'));
check('rows all pass',meta.rows.length===10&&
 meta.rows.every(c=>c.pass&&c.evidence.length>0)&&
 meta.summary.passed===10&&meta.summary.failed===0&&meta.summary.fixes===0);
/* إعادة حساب الأحجام */
check('homepage recomputed',meta.homepage.bytes===size('index.html')&&
 meta.homepage.gzipBytes===gz('index.html')&&
 meta.homepage.lines===html.split('\n').length-1);
const sw=raw('sw.js').toString('utf8');
const precachePaths=[...sw.matchAll(/appUrl\('([^']*)'\)/g)]
 .map(m=>m[1]||'index.html')
 .filter(p=>p!=='assets/offline.html');
precachePaths.push('assets/offline.html');
const precache=[...new Set(precachePaths)].map(p=>({path:p,bytes:size(p),
 gzipBytes:p.endsWith('.png')?size(p):gz(p)}));
/* offline index gzip self-referential (builtAt) — declared, bytes exact */
const stripOffGz=a=>a.map(x=>x.path==='data/offline/index.json'?{...x,gzipBytes:0}:x);
check('precache recomputed (offline gzip self-referential declared)',
 meta.precacheTotal.files===precache.length&&
 meta.precacheTotal.bytes===precache.reduce((s,x)=>s+x.bytes,0)&&
 Math.abs(meta.precacheTotal.gzipBytes-
  precache.reduce((s,x)=>s+x.gzipBytes,0))<=2&&
 JSON.stringify(stripOffGz(meta.precache))===
  JSON.stringify(stripOffGz(precache)));
let lazyFiles=0,lazyBytes=0,largest=0,lazyLayers=0;
for(const name of fs.readdirSync(path.join(root,'data')).sort()){
 if(name==='raw'||name==='final-performance')continue;
 lazyLayers++;
 const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){
  const f=path.join(d,e.name);
  if(e.isDirectory())walk(f);
  else{lazyFiles++;const b=fs.statSync(f).size;lazyBytes+=b;
   if(b>largest)largest=b;}}};
 const full=path.join(root,'data',name);
 if(fs.statSync(full).isDirectory())walk(full);
 else{lazyFiles++;const b=size('data/'+name);lazyBytes+=b;
  if(b>largest)largest=b;}}
check('lazy recomputed',meta.lazyTotal.layers===lazyLayers&&
 meta.lazyTotal.files===lazyFiles&&meta.lazyTotal.bytes===lazyBytes&&
 meta.lazyTotal.largestShardBytes===largest);
/* حدود Phase 55 نفسها بلا تخفيف */
const perf=read('data/performance/index.json').meta;
check('budget limits unchanged',meta.budgets.length===10&&
 meta.budgets.every((b,i)=>b.id===perf.budgets[i].id&&
  b.limit===perf.budgets[i].limit&&b.unit===perf.budgets[i].unit));
check('budgets pass recomputed',meta.budgets.every(b=>b.pass&&
 b.actual<=b.limit)&&meta.summary.budgetFailures===0&&
 meta.budgets.find(b=>b.id==='homepage-raw').actual===size('index.html')&&
 meta.budgets.find(b=>b.id==='precache-raw').actual===
  meta.precacheTotal.bytes&&
 meta.budgets.find(b=>b.id==='largest-lazy-shard').actual===largest);
check('phase55 comparison declared',meta.phase55.homepageBytes===1565578&&
 meta.phase55.precacheBytes===3150552&&
 meta.homepage.bytes>meta.phase55.homepageBytes&&
 meta.homepage.bytes<=perf.budgets.find(b=>b.id==='homepage-raw').limit);
/* إعادة تشغيل قياسات Phase 60 */
const bench60=read('data/benchmark/index.json').meta;
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json');
const rootsText=raw('data/roots.json').toString('utf8');
function bench(budgetMs,iterations,fn){
 for(let i=0;i<3;i++)fn();
 const times=[];
 for(let i=0;i<iterations;i++){const t0=performance.now();fn();
  times.push(performance.now()-t0);}
 times.sort((a,b)=>a-b);
 return times[Math.floor(times.length/2)]<=budgetMs;}
check('benchmark limits unchanged',meta.benchmarks.length===8&&
 meta.benchmarks.every(b=>{const p=bench60.benchmarks.find(x=>x.id===b.id);
  return p&&b.budgetMs===p.budgetMs&&b.pass&&b.medianMs<=b.budgetMs;})&&
 meta.summary.benchFailures===0);
check('benchmarks rerun pass',
 bench(150,30,()=>JSON.parse(rootsText).length)&&
 bench(50,100,()=>roots.filter(r=>(r.root||'').includes('كتب')).length)&&
 bench(300,30,()=>JSON.stringify(roots).length)&&
 wordIndex['كتاب']==='ك-ت-ب'&&quran.byRoot['ك-ت-ب'].length===279);
check('markers recomputed',Object.values(meta.markers).every(Boolean)&&
 html.includes('<link rel="preload" href="data/roots.json" as="fetch" crossorigin="anonymous" fetchpriority="high" />')&&
 !html.includes('fonts.googleapis.com')&&
 (html.match(/data\/final-performance/g)||[]).length===1&&
 !sw.includes('data/final-performance'));
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
check('quran verbatim',Object.keys(quran.verses).length===6236&&
 Object.entries(quran.verses).every(([r,t])=>rawMap.get(r)===t)&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']&&
 meaningsRawText().toString('utf8')
  .includes('السؤال: طلبُ الشيءِ أو الخبر'));
const coverage=read('data/analyzer-coverage.json').summary;
check('gold recomputed',coverage.goldCorrectDistinct===14529&&
 coverage.goldCoveredDistinct===14544&&coverage.wrongDistinct===12&&
 coverage.goldParticleOverrideDistinct===0&&
 coverage.analyzedDistinctPct===98.69);
const layers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').map(d=>d.name).sort();
check('layers recomputed',meta.reachability.dataLayers===layers.length&&
 layers.length===76&&layers.includes('final-performance'));
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
const btnIds=[...navHtml.matchAll(/class="browse-btn" id="(\w+)"/g)].map(m=>m[1]);
check('reachability',meta.reachability.views===viewIds.length&&
 viewIds.length===65&&viewIds.includes('finalPerformanceView')&&
 meta.reachability.navButtons===btnIds.length&&btnIds.length===59&&
 btnIds.includes('finalPerformanceBtn'));
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
check('suites counted',meta.summary.suites===suites.length&&
 suites.length===81&&meta.summary.runnerJobs===suites.length+2&&
 suites.includes('test-final-performance.mjs'));
check('ui lazy',html.includes('id="finalPerformanceView"')&&
 html.includes("fetch('data/final-performance/index.json')")&&
 html.includes('id="finalPerformanceBtn"')&&
 html.includes('finalPerformanceView.hidden = view !== finalPerformanceView'));
for(const f of ['sw.js','assets/sw.js']){
 const s=raw(f).toString('utf8');
 check(f+' v122 no precache',s.includes('arumah-static-v155')&&
  !/PRECACHE_URLS[\s\S]*?data\/final-performance/.test(s));}
check('limits declared',meta.limits.length===4&&
 meta.declaration.includes('المصحف حرفي'));
console.log('test-final-performance',passed+'/'+total);
process.exit(passed===total?0:1);
