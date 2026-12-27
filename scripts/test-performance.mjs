/* Phase 55 — Performance: إعادة حساب مستقلة للأحجام والميزانيات. */
import fs from 'node:fs'; import path from 'node:path';
import zlib from 'node:zlib';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p));
const size=p=>fs.statSync(path.join(root,p)).size;
const gz=p=>zlib.gzipSync(raw(p),{level:9}).length;
const meta=read('data/performance/index.json').meta;
const html=raw('index.html').toString('utf8');
const sw=raw('sw.js').toString('utf8');
let passed=0,total=0;
const check=(n,c)=>{total++;if(c)passed++;else console.log('FAIL',n);};
check('meta phase55',meta.phase===55&&meta.name==='Performance');
check('held v80/v108',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9302&&meta.inventory.records===30215&&
 meta.inventory.verses===6236&&meta.inventory.quranMismatch===0&&
 meta.inventory.ktbVerses===279&&meta.inventory.elmVerses===728&&
 meta.inventory.coveragePct===98.69&&meta.inventory.meanings===9290&&
 meta.inventory.senses===9380&&meta.inventory.evidence===85153&&
 meta.inventory.patterns===41&&meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
check('homepage bytes recomputed',meta.homepage.bytes===size('index.html')&&
 meta.summary.homepageBytes===size('index.html'));
check('homepage gzip recomputed',meta.homepage.gzipBytes===gz('index.html'));
check('sections sum sane',meta.homepage.styleBytes>90000&&
 meta.homepage.scriptBytes>1000000&&
 meta.homepage.sections.length===16);
const precachePaths=[...new Set([...sw.matchAll(/appUrl\('([^']*)'\)/g)]
 .map(m=>m[1]).filter(Boolean))];
check('precache inventory recomputed (offline index gzip self-referential declared)',
 meta.precache.length===precachePaths.length&&
 meta.precache.every(x=>precachePaths.includes(x.path)&&
  x.bytes===size(x.path)&&
  (x.path==='data/offline/index.json'||
   x.gzipBytes===(x.path.endsWith('.png')?size(x.path):gz(x.path)))));
check('precache totals',meta.precacheTotal.bytes===
 meta.precache.reduce((s,x)=>s+x.bytes,0)&&
 meta.precacheTotal.gzipBytes===
 meta.precache.reduce((s,x)=>s+x.gzipBytes,0));
let lazyFiles=0,lazyBytes=0,largest=0;
for(const name of fs.readdirSync(path.join(root,'data'))){
 if(name==='raw'||name==='performance'||name==='scalability'||name==='security')continue;
 const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){
  const f=path.join(d,e.name);
  if(e.isDirectory())walk(f);
  else{lazyFiles++;const b=fs.statSync(f).size;lazyBytes+=b;
   largest=Math.max(largest,b);}}};
 const full=path.join(root,'data',name);
 if(fs.statSync(full).isDirectory())walk(full);
 else{lazyFiles++;lazyBytes+=size('data/'+name);
  largest=Math.max(largest,size('data/'+name));}}
check('lazy totals recomputed',meta.lazyTotal.files===lazyFiles&&
 meta.lazyTotal.bytes===lazyBytes&&
 meta.lazyTotal.largestShardBytes===largest);
check('budgets all pass',meta.budgets.length===10&&
 meta.budgets.every(b=>b.pass&&b.actual<=b.limit)&&
 meta.summary.budgetFailures===0);
check('budget margins recorded',meta.budgets.every(b=>
 b.margin===b.limit-b.actual&&
 Math.abs(b.marginPct-Math.round(b.margin/b.limit*1000)/10)<0.01));
check('visitor bundle recomputed',(()=>{
 const distSw='dist-public/sw.js';
 if(!fs.existsSync(path.join(root,distSw)))return meta.visitorBundle===null;
 if(!meta.visitorBundle)return false;
 const dsw=raw(distSw).toString('utf8');
 const paths=[...new Set([...dsw.matchAll(/appUrl\('([^']*)'\)/g)]
  .map(m=>m[1]).filter(Boolean))];
 return meta.visitorBundle.homepageBytes===size('dist-public/index.html')&&
  meta.visitorBundle.precacheFiles===paths.length&&
  meta.visitorBundle.precacheBytes===
   paths.reduce((s,p)=>s+size('dist-public/'+p),0)&&
  meta.visitorBundle.precacheGzipBytes===paths.reduce((s,p)=>s+
   (p.endsWith('.png')?size('dist-public/'+p):gz('dist-public/'+p)),0);
})());
check('budget actuals match summary',
 meta.budgets.find(b=>b.id==='homepage-gzip').actual===
  meta.summary.homepageGzipBytes&&
 meta.budgets.find(b=>b.id==='largest-lazy-shard').actual===
  meta.summary.largestShardBytes);
check('timings recorded positive',
 Object.values(meta.timings).every(x=>typeof x==='number'&&x>=0)&&
 meta.timings.parseRootsMs>0&&meta.timings.searchScanMs>0);
check('surfaces eight ordered',meta.surfaces.map(x=>x.id).join(',')===
 'initial-load,search,root-page,large-results,database-queries,import,export,graph-rendering'&&
 meta.surfaces.every(x=>x.status==='pass-measured'&&x.evidence));
check('markers all true',Object.values(meta.markers).every(Boolean));
check('preload roots once',
 (html.match(/rel="preload" href="data\/roots\.json"/g)||[]).length===1);
check('no external fonts',!html.includes('fonts.googleapis.com')&&!html.includes('fonts.gstatic.com'));
check('navigation preload both sw',['sw.js','assets/sw.js'].every(f=>{
 const s=raw(f).toString('utf8');
 return s.includes('navigationPreload.enable()')&&
  s.includes('event.preloadResponse')&&
  s.includes('arumah-static-v155');}));
check('registry lazy',!html.includes('data/performance')&&
 !sw.includes('data/performance'));
check('summary exact',meta.summary.surfaces===8&&meta.summary.budgets===10&&
 meta.summary.newNavButtons===0&&meta.summary.fetchedOnHomepage===false&&
 meta.summary.precached===false);
const quran=read('data/quran.json'),wordIndex=read('data/word-index.json');
check('controls',quran.byRoot['ك-ت-ب'].length===279&&
 quran.byRoot['ع-ل-م'].length===728&&wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
console.log('performance',passed+'/'+total,'homepage',meta.homepage.bytes,
 meta.homepage.gzipBytes,'precache',meta.precacheTotal.bytes,
 'budgets',meta.budgets.length-meta.summary.budgetFailures+'/'+meta.budgets.length);
process.exit(passed===total?0:1);
