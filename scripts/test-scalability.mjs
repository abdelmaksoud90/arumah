/* Phase 56 — Scalability: إعادة حساب مستقلة للشرائح والسقوف والمحاكاة. */
import fs from 'node:fs'; import path from 'node:path';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p));
const size=p=>fs.statSync(path.join(root,p)).size;
const meta=read('data/scalability/index.json').meta;
const html=raw('index.html').toString('utf8');
const sw=raw('sw.js').toString('utf8');
let passed=0,total=0;
const check=(n,c)=>{total++;if(c)passed++;else console.log('FAIL',n);};
check('meta phase56',meta.phase===56&&meta.name==='Scalability');
check('held v80/v108',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false&&
 meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9302&&meta.inventory.records===30215&&
 meta.inventory.verses===6236&&meta.inventory.quranMismatch===0&&
 meta.inventory.ktbVerses===279&&meta.inventory.elmVerses===728&&
 meta.inventory.coveragePct===98.54&&meta.inventory.meanings===9290&&
 meta.inventory.senses===9380&&meta.inventory.evidence===85181&&
 meta.inventory.patterns===41&&meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
let files=0,bytes=0,largest=0,over1=0,over25=0;const sizes=[];
for(const name of fs.readdirSync(path.join(root,'data'))){
 if(name==='raw'||name==='scalability'||name==='performance'||name==='security')continue;
 const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){
  const f=path.join(d,e.name);
  if(e.isDirectory())walk(f);
  else{const b=fs.statSync(f).size;files++;bytes+=b;sizes.push(b);
   largest=Math.max(largest,b);if(b>1000000)over1++;if(b>2500000)over25++;}}};
 const full=path.join(root,'data',name);
 if(fs.statSync(full).isDirectory())walk(full);
 else{const b=size('data/'+name);files++;bytes+=b;sizes.push(b);
  largest=Math.max(largest,b);if(b>1000000)over1++;if(b>2500000)over25++;}}
sizes.sort((a,b)=>a-b);
check('shard totals recomputed',meta.shardStats.files===files&&
 meta.shardStats.bytes===bytes&&meta.shardStats.largestShardBytes===largest&&
 meta.shardStats.shardsOver1MB===over1&&
 meta.shardStats.shardsOver2_5MB===over25&&
 meta.shardStats.medianShardBytes===sizes[Math.floor(sizes.length/2)]);
check('layers sum',meta.layers.reduce((s,x)=>s+x.files,0)===files&&
 meta.layers.reduce((s,x)=>s+x.bytes,0)===bytes);
check('caps recomputed',meta.caps.directSearchMaxResults===40&&
 meta.caps.explanationMaxGloss===10&&meta.caps.workerConstructors===0&&
 /MAX_RESULTS = 40/.test(html)&&!/new Worker/.test(html));
check('simulation scales',meta.simulation.map(x=>x.syntheticWords).join(',')===
 '100000,500000,1000000'&&meta.simulation.every(x=>
  x.syntheticRelations===x.syntheticWords&&x.lookup10kMs>=0&&
  x.filterScanMs>0&&x.jsonBytes>0));
check('simulation lookup sublinear-ish',meta.simulation[2].lookup10kMs<50&&
 meta.simulation[2].pageSliceMs<=5);
check('projection linear',meta.projection.length===4&&
 meta.projection.every(p=>p.projectedBytes===bytes*p.multiple&&
  p.records===30215*p.multiple));
check('mechanisms eight honest',meta.mechanisms.map(x=>x.id).join(',')===
 'indexes,pagination,virtualization,caching,background-processing,millions-words,millions-relations,large-data'&&
 meta.mechanisms.find(x=>x.id==='virtualization').status==='partial-declared'&&
 meta.mechanisms.find(x=>x.id==='background-processing').status===
  'unsupported-declared');
check('budgets pass',meta.budgets.length===6&&
 meta.budgets.every(b=>b.pass&&b.actual<=b.limit)&&
 meta.summary.budgetFailures===0);
check('markers all true',Object.values(meta.markers).every(Boolean));
check('sw v108 both',['sw.js','assets/sw.js'].every(f=>
 raw(f).toString('utf8').includes('arumah-static-v154')));
check('registry lazy',!html.includes('data/scalability')&&
 !sw.includes('data/scalability'));
check('summary exact',meta.summary.mechanisms===8&&meta.summary.budgets===6&&
 meta.summary.newNavButtons===0&&meta.summary.fetchedOnHomepage===false&&
 meta.summary.precached===false&&meta.summary.simulationScales===3);
check('bottlenecks declared',meta.bottlenecks.length>=5&&
 meta.limitations.length>=3);
const quran=read('data/quran.json'),wordIndex=read('data/word-index.json');
check('controls',quran.byRoot['ك-ت-ب'].length===279&&
 quran.byRoot['ع-ل-م'].length===728&&wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
console.log('scalability',passed+'/'+total,'files',files,'bytes',bytes,
 'largest',largest,'sim1m lookup',meta.simulation[2].lookup10kMs,
 'filter',meta.simulation[2].filterScanMs);
process.exit(passed===total?0:1);
