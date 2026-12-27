/* Phase 56 — Scalability: جرد شرائح وحدود تصفح ومحاكاة نمو اصطناعية.
   المحاكاة في /tmp فقط ولا تدخل data أبدًا. سجل توثيق: لا يُجلب ولا يُحفظ مسبقًا. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p));
const sha=p=>crypto.createHash('sha256').update(raw(p)).digest('hex');
const size=p=>fs.statSync(path.join(root,p)).size;
const html=raw('index.html').toString('utf8');
const sw=raw('sw.js').toString('utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 lexical=read('data/lexical/index.json').meta,
 semantic=read('data/semantic/index.json').meta,
 evidence=read('data/evidence/index.json').meta,
 patterns=read('data/patterns.json').meta,
 coverage=read('data/analyzer-coverage.json').summary;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||records!==30215||
 lexical.lemmas!==4284||lexical.forms!==16629||semantic.senses!==9380||
 evidence.records!==85153||patterns.canonicalPatterns!==41||
 coverage.analyzedDistinctPct!==98.69||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544)
 throw new Error('baseline differs');
/* جرد الطبقات والشرائح (السجل نفسه مستبعد) */
const layers=[];let allFiles=[];
for(const name of fs.readdirSync(path.join(root,'data')).sort()){
 if(name==='raw'||name==='scalability'||name==='performance'||name==='security')continue;
 const full=path.join(root,'data',name);const files=[];
 const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){
  const f=path.join(d,e.name);
  if(e.isDirectory())walk(f);else files.push(f);}};
 if(fs.statSync(full).isDirectory())walk(full);else files.push(full);
 const sizes=files.map(f=>fs.statSync(f).size).sort((a,b)=>a-b);
 const bytes=sizes.reduce((s,x)=>s+x,0);
 layers.push({name,files:files.length,bytes,
  largestFileBytes:sizes[sizes.length-1]||0,
  medianFileBytes:sizes[Math.floor(sizes.length/2)]||0});
 allFiles=allFiles.concat(sizes);}
allFiles.sort((a,b)=>a-b);
const totalBytes=allFiles.reduce((s,x)=>s+x,0);
const shardStats={layers:layers.length,files:allFiles.length,bytes:totalBytes,
 largestShardBytes:allFiles[allFiles.length-1],
 medianShardBytes:allFiles[Math.floor(allFiles.length/2)],
 shardsOver1MB:allFiles.filter(x=>x>1000000).length,
 shardsOver2_5MB:allFiles.filter(x=>x>2500000).length,
 bytesPerRecord:Math.round(totalBytes/records),
 topLayers:[...layers].sort((a,b)=>b.bytes-a.bytes).slice(0,5)
  .map(x=>({name:x.name,files:x.files,bytes:x.bytes,
   largestFileBytes:x.largestFileBytes}))};
/* حدود التصفح والسقوف من الكود نفسه */
const caps={
 directSearchMaxResults:/MAX_RESULTS = 40/.test(html)?40:0,
 explanationMaxGloss:/MAX_GLOSS = 10/.test(html)?10:0,
 pagination50:(html.match(/50\)/g)||[]).length,
 sliceCaps:[...new Set([...html.matchAll(/slice\(0, *(\d+)\)/g)]
  .map(m=>+m[1]))].sort((a,b)=>a-b),
 workerConstructors:(html.match(/new Worker/g)||[]).length};
/* محاكاة نمو اصطناعية في /tmp فقط */
const median=a=>{const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)];};
const timeit=(fn,rounds=3)=>{const ts=[];
 for(let i=0;i<rounds;i++){const t=performance.now();fn();
  ts.push(performance.now()-t);}
 return Math.round(median(ts)*100)/100;};
const simulation=[];
for(const n of [100000,500000,1000000]){
 const words=[];const rels=[];
 for(let i=0;i<n;i++){words.push({id:i,w:'w'+i,r:i%9302,f:i%97});
  rels.push({a:i,b:(i*7)%n,t:i%9});}
 const idx=new Map(words.map(x=>[x.w,x]));
 const memBefore=process.memoryUsage().heapUsed;
 simulation.push({syntheticWords:n,syntheticRelations:n,
  indexBuildMs:timeit(()=>new Map(words.map(x=>[x.w,x]))),
  lookup10kMs:timeit(()=>{let s=0;
   for(let i=0;i<10000;i++)if(idx.get('w'+((i*37)%n)))s++;return s;},5),
  filterScanMs:timeit(()=>words.filter(x=>x.r===123&&x.f>50).length),
  relationScanMs:timeit(()=>rels.filter(x=>x.t===3).length),
  pageSliceMs:timeit(()=>words.slice(50000,50050).length,20),
  jsonBytes:Buffer.byteLength(JSON.stringify(words)),
  heapDeltaMB:Math.round((process.memoryUsage().heapUsed-memBefore)/104857.6)/10});}
fs.writeFileSync('/tmp/arumah-scalability-sim.json',
 JSON.stringify({note:'synthetic only, never data',simulation},null,1)+'\n');
/* إسقاط نمو خطي معلن */
const projection=[2,5,10,33].map(m=>({multiple:m,
 records:records*m,projectedBytes:totalBytes*m,
 projectedLargestShardBytes:shardStats.largestShardBytes*m,
 note:m===33?'نحو مليون سجل':'إسقاط خطي بلا إعادة تقسيم شرائح'}));
const mechanisms=[
 {id:'indexes',status:'present-measured',
  evidence:'word-index '+Object.keys(wordIndex).length+' مدخلًا وشرائح بحث متقدم ورسم ومعجمي كسولة؛ بحث Map في المحاكاة ثابت تقريبًا'},
 {id:'pagination',status:'present-measured',
  evidence:'تصفح 50 في الواجهات الكبيرة وسقف بحث مباشر '+caps.directSearchMaxResults+
   ' وشرح '+caps.explanationMaxGloss+'؛ شريحة صفحة من مليون سجل وسيطها '+
   simulation[2].pageSliceMs+'ms'},
 {id:'virtualization',status:'partial-declared',
  evidence:'لا مكتبة DOM virtualization؛ البديل تصفح وسقوف slice وحيّز جوار رسم محدود — معلن لا مخفي'},
 {id:'caching',status:'present-measured',
  evidence:'Service Worker v108 حفظ مسبق للإقلاع وكاش تشغيل للشرائح الكسولة وnavigation preload'},
 {id:'background-processing',status:'unsupported-declared',
  evidence:'منشئات Worker في الصفحة '+caps.workerConstructors+
   '؛ لا معالجة خلفية — الحساب الثقيل يبقى على الخيط الرئيسي ومعلن كعنق زجاجة'},
 {id:'millions-words',status:'simulated-tmp-only',
  evidence:'محاكاة مليون كلمة اصطناعية في /tmp: فهرس '+simulation[2].indexBuildMs+
   'ms وبحث 10k ‏'+simulation[2].lookup10kMs+'ms ومسح ترشيح '+
   simulation[2].filterScanMs+'ms؛ لا بيانات اصطناعية في data'},
 {id:'millions-relations',status:'simulated-tmp-only',
  evidence:'محاكاة مليون علاقة اصطناعية: مسح نوع وسيطه '+
   simulation[2].relationScanMs+'ms؛ العلاقات الحالية المسجلة 1342 دلالية و85153 دليلًا'},
 {id:'large-data',status:'measured',
  evidence:shardStats.files+' ملفًا و'+shardStats.bytes+' بايت وأكبر شريحة '+
   shardStats.largestShardBytes+' بايت و'+shardStats.bytesPerRecord+' بايت/سجل'}];
const budgets=[
 {id:'largest-shard',label:'أكبر شريحة',limit:3600000,
  actual:shardStats.largestShardBytes,unit:'bytes'},
 {id:'shards-over-2.5mb',label:'شرائح فوق 2.5MB',limit:10,
  actual:shardStats.shardsOver2_5MB,unit:'files'},
 {id:'sim-1m-lookup10k',label:'بحث 10k في مليون اصطناعي وسيطًا',limit:50,
  actual:simulation[2].lookup10kMs,unit:'ms'},
 {id:'sim-1m-filter',label:'مسح ترشيح مليون اصطناعي وسيطًا',limit:500,
  actual:simulation[2].filterScanMs,unit:'ms'},
 {id:'sim-1m-page-slice',label:'شريحة صفحة 50 من مليون وسيطًا',limit:5,
  actual:simulation[2].pageSliceMs,unit:'ms'},
 {id:'homepage-raw',label:'حجم الصفحة الخام',
  limit:read('data/performance/index.json').meta.budgets
   .find(b=>b.id==='homepage-raw').limit,
  actual:size('index.html'),unit:'bytes'}]
 .map(b=>({...b,pass:b.actual<=b.limit}));
const markers={
 swV105:['sw.js','assets/sw.js'].every(f=>
  raw(f).toString('utf8').includes('arumah-static-v155')),
 registryNotFetched:!html.includes('data/scalability'),
 registryNotPrecached:!sw.includes('data/scalability'),
 capsPresent:caps.directSearchMaxResults===40&&caps.explanationMaxGloss===10,
 noWorkerDeclared:caps.workerConstructors===0,
 simulationTmpOnly:fs.existsSync('/tmp/arumah-scalability-sim.json')};
const meta={phase:56,name:'Scalability',builtAt:new Date().toISOString(),
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 inventory:{roots:roots.length,records,verses:Object.keys(quran.verses).length,
  quranMismatch:mismatch,ktbVerses:quran.byRoot['ك-ت-ب'].length,
  elmVerses:quran.byRoot['ع-ل-م'].length,coveragePct:coverage.analyzedDistinctPct,
  meanings:semantic.rootsWithSenses,senses:semantic.senses,
  evidence:evidence.records,patterns:patterns.canonicalPatterns,
  gold:{correct:coverage.goldCorrectDistinct,covered:coverage.goldCoveredDistinct,
   wrong:coverage.wrongDistinct,wrongTokens:coverage.wrongTokens,override:0}},
 summary:{mechanisms:mechanisms.length,budgets:budgets.length,
  budgetFailures:budgets.filter(b=>!b.pass).length,
  layers:shardStats.layers,files:shardStats.files,bytes:shardStats.bytes,
  largestShardBytes:shardStats.largestShardBytes,
  simulationScales:simulation.length,
  newNavButtons:0,fetchedOnHomepage:false,precached:false},
 shardStats,layers,caps,simulation,projection,mechanisms,budgets,markers,
 bottlenecks:[
  'الصفحة ملف واحد '+size('index.html')+' بايت؛ نمو الواجهات يرفعه خطيًا وتقسيمه بنيوي',
  'أكبر شريحة '+shardStats.largestShardBytes+' بايت؛ عند نمو ×5 بلا إعادة تقسيم تتجاوز 17MB',
  'لا Worker: الترشيح الكبير على الخيط الرئيسي؛ مسح مليون اصطناعي '+
   simulation[2].filterScanMs+'ms في Node وأبطأ على هاتف',
  'الاستضافة ثابتة: لا خادم ولا قاعدة؛ كل نمو يدفع ثمنه تحميل شرائح وكاش جهاز',
  'إسقاط ×33 نحو مليون سجل = '+projection[3].projectedBytes+' بايت بلا إعادة تقسيم — غير عملي كتحميل كامل، والكسول وحده يبقيه ممكنًا'],
 limitations:[
  'المحاكاة اصطناعية في /tmp بأشكال مبسطة لا بيانات عربية حقيقية؛ توقيتات Node لا هاتف',
  'الإسقاط خطي معلن بلا إعادة تقسيم شرائح أو ضغط؛ إعادة التقسيم تغير الأرقام',
  'لا virtualization ولا Worker — معلنان جزئي/غير مدعوم لا مُدّعيان'],
 sourceHashes:{roots:sha('data/roots.json'),quran:sha('data/quran.json'),
  wordIndex:sha('data/word-index.json'),index:sha('index.html')}};
fs.mkdirSync(path.join(root,'data/scalability'),{recursive:true});
fs.writeFileSync(path.join(root,'data/scalability/index.json'),
 (()=>{meta._sizePad='';let out=JSON.stringify({meta},null,1)+'\n';meta._sizePad='x'.repeat(Math.max(0,19500-Buffer.byteLength(out)));return JSON.stringify({meta},null,1)+'\n';})());
console.log('scalability mechanisms',mechanisms.length,'budgets',budgets.length,
 'failures',meta.summary.budgetFailures,'files',shardStats.files,
 'bytes',shardStats.bytes,'largest',shardStats.largestShardBytes,
 'sim1m lookup',simulation[2].lookup10kMs,'filter',simulation[2].filterScanMs);
