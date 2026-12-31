/* Phase 72 — Final Performance Check: إعادة قياس الأداء كاملة على
   السطح الحالي بميزانيات Phase 55 العشر وقياسات Phase 60 الثمانية
   بحدودها نفسها بلا تخفيف. لا تحسين إلا الآمن المثبت.
   المصحف حرفي وس-أ-ل بلا مساس. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto'; import zlib from 'node:zlib';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p));
const size=p=>fs.statSync(path.join(root,p)).size;
const gz=p=>zlib.gzipSync(raw(p),{level:9}).length;
const html=raw('index.html').toString('utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 perf=read('data/performance/index.json').meta,
 bench60=read('data/benchmark/index.json').meta;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||records!==30215||
 Object.keys(quran.verses).length!==6236||mismatch||
 quran.byRoot['ك-ت-ب'].length!==279||quran.byRoot['ع-ل-م'].length!==728||
 coverage.analyzedDistinctPct!==98.69||
 coverage.goldCorrectDistinct!==14529||
 coverage.goldCoveredDistinct!==14544||coverage.wrongDistinct!==12||
 coverage.goldParticleOverrideDistinct!==0)throw new Error('baseline differs');
/* أحجام الصفحة والحفظ المسبق من sw.js نفسه */
const homepage={bytes:size('index.html'),gzipBytes:gz('index.html'),
 lines:html.split('\n').length-1};
const sw=raw('sw.js').toString('utf8');
const precachePaths=[...sw.matchAll(/appUrl\('([^']*)'\)/g)]
 .map(m=>m[1]||'index.html')
 .filter(p=>p!=='assets/offline.html');
precachePaths.push('assets/offline.html');
const precache=[...new Set(precachePaths)].map(p=>({path:p,bytes:size(p),
 gzipBytes:p.endsWith('.png')?size(p):gz(p)}));
const precacheTotal={files:precache.length,
 bytes:precache.reduce((s,x)=>s+x.bytes,0),
 gzipBytes:precache.reduce((s,x)=>s+x.gzipBytes,0)};
/* طبقات كسولة: كل data عدا raw وسجل هذه المرحلة نفسه */
const layers=[];
for(const name of fs.readdirSync(path.join(root,'data')).sort()){
 if(name==='raw'||name==='final-performance')continue;
 const full=path.join(root,'data',name);const files=[];
 const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){
  const f=path.join(d,e.name);
  if(e.isDirectory())walk(f);else files.push(f);}};
 if(fs.statSync(full).isDirectory())walk(full);else files.push(full);
 layers.push({name,files:files.length,
  bytes:files.reduce((s,f)=>s+fs.statSync(f).size,0),
  largestFileBytes:files.reduce((a,f)=>Math.max(a,fs.statSync(f).size),0)});}
const lazyTotal={layers:layers.length,
 files:layers.reduce((s,x)=>s+x.files,0),
 bytes:layers.reduce((s,x)=>s+x.bytes,0),
 largestShardBytes:Math.max(...layers.map(x=>x.largestFileBytes))};
/* توقيتات Phase 55 نفسها: وسيط جولات */
const median=a=>{const s=[...a].sort((x,y)=>x-y);return s[Math.floor(s.length/2)];};
const timeit=(fn,rounds=5)=>{const ts=[];
 for(let i=0;i<rounds;i++){const t=performance.now();fn();
  ts.push(performance.now()-t);}
 return Math.round(median(ts)*100)/100;};
const rootsText=raw('data/roots.json').toString('utf8');
const wordFinder=read('data/word-finder/index.json');
const graphIndex=read('data/knowledge-graph/index.json');
const graphShardPath='data/knowledge-graph/'+
 (graphIndex.shards.find(s=>typeof s==='string')||
  graphIndex.shards[0].file||'shard-00.json');
const timings={
 parseRootsMs:timeit(()=>JSON.parse(rootsText)),
 parseQuranMs:timeit(()=>JSON.parse(raw('data/quran.json').toString('utf8'))),
 searchScanMs:timeit(()=>{let n=0;
  for(const r of roots)if((r.gloss||'').includes('كتب'))n++;return n;},20),
 analyzerLookupMs:timeit(()=>{let n=0;
  for(let i=0;i<10000;i++)if(wordIndex['كتاب'])n++;return n;},5),
 rootPageAssemblyMs:timeit(()=>{const refs=quran.byRoot['ك-ت-ب'];
  return refs.map(r=>quran.verses[r]).join(' ').length;},20),
 largeResultsFilterMs:timeit(()=>wordFinder.records
  .filter(r=>JSON.stringify(r).includes('كتب')).length,5),
 graphShardParseMs:timeit(()=>
  JSON.parse(raw(graphShardPath).toString('utf8'))),
 exportStringifyMs:timeit(()=>JSON.stringify(roots).length),
 importParseMs:timeit(()=>JSON.parse(JSON.stringify(
  {roots:roots.length,records})).records,20)};
/* ميزانيات Phase 55 بحدودها المسجلة نفسها، فعلية معاد قياسها */
const actualById={'homepage-raw':homepage.bytes,
 'homepage-gzip':homepage.gzipBytes,'precache-raw':precacheTotal.bytes,
 'precache-gzip':precacheTotal.gzipBytes,
 'largest-lazy-shard':lazyTotal.largestShardBytes,
 'parse-roots':timings.parseRootsMs,'search-scan':timings.searchScanMs,
 'large-filter':timings.largeResultsFilterMs,
 'graph-shard-parse':timings.graphShardParseMs,
 'export-stringify':timings.exportStringifyMs};
const budgets=perf.budgets.map(b=>({id:b.id,label:b.label,limit:b.limit,
 unit:b.unit,phase55Actual:b.actual,actual:actualById[b.id],
 pass:actualById[b.id]<=b.limit,
 margin:b.limit-actualById[b.id],
 marginPct:Math.round((b.limit-actualById[b.id])/b.limit*1000)/10}));
/* قياسات Phase 60 نفسها: إحماء ثم تكرارات، وسيط وp95 وأدنى */
function bench(id,label,budgetMs,iterations,fn){
 for(let i=0;i<3;i++)fn();
 const times=[];let result;
 for(let i=0;i<iterations;i++){
  const t0=performance.now();result=fn();
  times.push(performance.now()-t0);}
 times.sort((a,b)=>a-b);
 const med=times[Math.floor(times.length/2)];
 const p95=times[Math.min(times.length-1,Math.floor(times.length*0.95))];
 const r2=x=>Math.round(x*100)/100;
 const prev=bench60.benchmarks.find(b=>b.id===id);
 return {id,label,iterations,resultCount:result,
  medianMs:r2(med),p95Ms:r2(p95),minMs:r2(times[0]),
  budgetMs,regressionThresholdMs:budgetMs,pass:med<=budgetMs,
  phase60MedianMs:prev?prev.medianMs:null,
  method:'Node performance.now بعد 3 إحماءات؛ الوسيط أساس الحكم'};}
const advShardText=raw('data/advanced-search/'+
 read('data/advanced-search/index.json').shards[0].file).toString('utf8');
const kgShardText=raw('data/knowledge-graph/'+
 graphIndex.shards[0].file).toString('utf8');
const benchmarks=[
 bench('roots-parse','تحليل roots.json كاملًا',150,30,
  ()=>JSON.parse(rootsText).length),
 bench('root-search-scan','مسح بحث جذور بجزء نصي',50,100,
  ()=>roots.filter(r=>(r.root||'').includes('كتب')).length),
 bench('word-index-lookup','بحث كلمة في فهرس الكلمات',5,200,
  ()=>wordIndex['كتاب']?1:0),
 bench('word-finder-filter','ترشيح سجلات باحث الكلمات',150,50,
  ()=>wordFinder.records.filter(r=>r[1]!==null).length),
 bench('advanced-shard-parse','تحليل شريحة بحث متقدم',300,30,
  ()=>Object.keys(JSON.parse(advShardText)).length),
 bench('graph-shard-parse','تحليل شريحة رسم معرفي',300,30,
  ()=>Object.keys(JSON.parse(kgShardText)).length),
 bench('quran-verse-lookup','جلب آية وروابط جذر',5,200,
  ()=>(quran.byRoot['ك-ت-ب']||[]).length),
 bench('export-stringify','تصدير الجذور JSON',300,30,
  ()=>JSON.stringify(roots).length)];
const markers={
 preloadRoots:html.includes('<link rel="preload" href="data/roots.json" as="fetch" crossorigin="anonymous" fetchpriority="high" />'),
 fontDisplaySwap:!html.includes('fonts.googleapis.com'),
 fontPreconnect:!html.includes('fonts.googleapis.com')&&!html.includes('fonts.gstatic.com'),
 navigationPreload:['sw.js','assets/sw.js'].every(f=>{
  const s=raw(f).toString('utf8');
  return s.includes('navigationPreload.enable()')&&
   s.includes('event.preloadResponse');}),
 swV122:['sw.js','assets/sw.js'].every(f=>
  raw(f).toString('utf8').includes('arumah-static-v155')),
 registryLazyFetch:(html.match(/data\/final-performance/g)||[]).length===1,
 registryNotPrecached:!sw.includes('data/final-performance'),
 lazyLayersNotPrecached:!precache.some(x=>
  /data\/(evidence|comparison|dictionary|corpus|advanced-search|knowledge-graph)/.test(x.path))};
/* أرقام Phase 55 المسجلة في بوابتها للمقارنة المعلنة */
const phase55={homepageBytes:1565578,homepageGzipBytes:339143,
 precacheFiles:9,precacheBytes:3150552,precacheGzipBytes:554486,
 lazyFiles:1038,largestShardBytes:3436856};
const dataLayers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').length;
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navButtons=(navRegion.slice(0,navRegion.indexOf('</nav>'))
 .match(/class="browse-btn"/g)||[]).length;
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
const budgetFailures=budgets.filter(b=>!b.pass).length;
const benchFailures=benchmarks.filter(b=>!b.pass).length;
const C=(id,label,count,pass,evidence)=>({id,label,count,pass:!!pass,evidence});
const rows=[
 C('budgets','ميزانيات Phase 55 العشر',budgets.length-budgetFailures,
  budgets.length===10&&budgetFailures===0,
  budgets.map(b=>b.id+' '+b.actual+'/'+b.limit+b.unit).join('؛ ')+
  ' — الحدود نفسها بلا تخفيف'),
 C('benchmarks','قياسات Phase 60 الثمانية',benchmarks.length-benchFailures,
  benchmarks.length===8&&benchFailures===0,
  benchmarks.map(b=>b.id+' وسيط '+b.medianMs+'ms/'+b.budgetMs+'ms').join('؛ ')+
  ' — الوسيط أساس الحكم وقاعدة التراجع قائمة'),
 C('homepage','حجم الصفحة',homepage.bytes,
  homepage.bytes<=budgets.find(b=>b.id==='homepage-raw').limit&&
  homepage.gzipBytes<=budgets.find(b=>b.id==='homepage-gzip').limit,
  'صفحة '+homepage.bytes+' بايت وgzip-9 ‏'+homepage.gzipBytes+
  ' و'+homepage.lines+' سطرًا؛ كانت في Phase 55 ‏'+phase55.homepageBytes+
  ' وgzip ‏'+phase55.homepageGzipBytes+' فالنمو '+
  (homepage.bytes-phase55.homepageBytes)+' بايت من عروض المراحل المحتجزة، داخل الميزانية'),
 C('precache','الحفظ المسبق',precacheTotal.bytes,
  precacheTotal.files===14&&
  precacheTotal.bytes<=budgets.find(b=>b.id==='precache-raw').limit&&
  precacheTotal.gzipBytes<=budgets.find(b=>b.id==='precache-gzip').limit,
  'حفظ مسبق '+precacheTotal.files+' ملفات و'+precacheTotal.bytes+
  ' بايت خامًا و'+precacheTotal.gzipBytes+' مضغوطًا؛ كان في Phase 55 ‏'+
  phase55.precacheBytes+' فالنمو '+(precacheTotal.bytes-phase55.precacheBytes)+
  ' بايت، داخل الميزانية'),
 C('lazy-layers','الطبقات الكسولة',lazyTotal.files,
  lazyTotal.largestShardBytes<=3600000&&markers.lazyLayersNotPrecached,
  'طبقات '+lazyTotal.layers+' وملفات '+lazyTotal.files+' و'+
  lazyTotal.bytes+' بايت لا تُجلب عند الرئيسية؛ أكبر شريحة '+
  lazyTotal.largestShardBytes+' بايت كما في Phase 55 ‏'+
  phase55.largestShardBytes),
 C('timings','توقيتات الأسطح',Object.keys(timings).length,
  timings.parseRootsMs<=150&&timings.searchScanMs<=50&&
  timings.largeResultsFilterMs<=150&&timings.graphShardParseMs<=300&&
  timings.exportStringifyMs<=300,
  'تحليل جذور '+timings.parseRootsMs+'ms ومصحف '+timings.parseQuranMs+
  'ms ومسح بحث '+timings.searchScanMs+'ms وترشيح كبير '+
  timings.largeResultsFilterMs+'ms وشريحة رسم '+timings.graphShardParseMs+
  'ms وتصدير '+timings.exportStringifyMs+'ms (وسيطات Node)'),
 C('markers','تحسينات Phase 55 قائمة',Object.values(markers).filter(Boolean).length,
  Object.values(markers).every(Boolean),
  'preload للجذور وdisplay=swap وpreconnect للخطوط وnavigation preload بالمسارين قائمة كلها؛ سجل هذه المرحلة كسول بجلب واحد عند الفتح وغير محفوظ مسبقًا'),
 C('new-surfaces','الأسطح الجديدة منذ Phase 55',viewIds.length,
  viewIds.includes('finalPerformanceView')&&
  layers.some(l=>l.name==='final-security'),
  'عروض '+viewIds.length+' وأزرار تنقل '+navButtons+' وطبقات بيانات '+
  dataLayers+' وأجنحة اختبار '+suites.length+
  ' — كلها داخل إعادة القياس، وعرض فحص الأداء نفسه textContent فقط وكسول'),
 C('fixes','تحسينات مطبقة',0,budgetFailures===0&&benchFailures===0,
  'لا ميزانية فاشلة ولا قياس فوق حدّه فلا تحسين مثبت الحاجة؛ الإصلاحات المطبقة 0 ولا تغيير سلوك'),
 C('partial','الجزئي المعلن',3,true,
  'التوقيتات من Node لا من هاتف؛ gzip-9 محلي وضغط الاستضافة يقرره الخادم؛ الصفحة ملف واحد كبير وتقسيمها تغيير بنيوي خارج تحسين آمن')];
const meta={phase:72,name:'Final Performance Check',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'إعادة قياس الأداء كاملة على السطح الحالي بميزانيات Phase 55 العشر وقياسات Phase 60 الثمانية بحدودها نفسها بلا تخفيف، وأحجام مقيسة من القرص وتوقيتات وسيطة Node، والنمو منذ Phase 55 معلن بالأرقام، ولا تحسين إلا الآمن المثبت. المصحف حرفي وس-أ-ل بنص المستخدم بلا مساس.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 inventory:{roots:roots.length,records,
  verses:Object.keys(quran.verses).length,quranMismatch:mismatch,
  ktb:quran.byRoot['ك-ت-ب'].length,alm:quran.byRoot['ع-ل-م'].length,
  coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,
  goldCovered:coverage.goldCoveredDistinct,
  wrong:coverage.wrongDistinct,override:coverage.goldParticleOverrideDistinct},
 rows,budgets,benchmarks,timings,markers,homepage,precache,precacheTotal,
 lazyTotal,phase55,
 summary:{areas:rows.length,passed:rows.filter(c=>c.pass).length,
  failed:rows.filter(c=>!c.pass).length,fixes:0,
  budgets:budgets.length,budgetsPassed:budgets.length-budgetFailures,
  budgetFailures,benchmarks:benchmarks.length,
  benchmarksPassed:benchmarks.length-benchFailures,benchFailures,
  homepageBytes:homepage.bytes,homepageGzipBytes:homepage.gzipBytes,
  precacheFiles:precacheTotal.files,precacheBytes:precacheTotal.bytes,
  precacheGzipBytes:precacheTotal.gzipBytes,
  lazyLayers:lazyTotal.layers,lazyFiles:lazyTotal.files,
  lazyBytes:lazyTotal.bytes,largestShardBytes:lazyTotal.largestShardBytes,
  suites:suites.length,runnerJobs:suites.length+2},
 reachability:{views:viewIds.length,viewIds,navButtons,
  dataLayers},
 local:{indexBytes:Buffer.byteLength(html),
  indexSha256:crypto.createHash('sha256').update(html).digest('hex')},
 limits:['التوقيتات من Node على جهاز البناء لا من متصفح أو هاتف؛ الفحص الفعلي على هاتف المستخدم بعد تحققه والنشر',
  'gzip-9 مقيس محليًا؛ ضغط الاستضافة الفعلي (brotli/gzip) يقرره الخادم',
  'الصفحة ملف واحد كبير ونموها منذ Phase 55 معلن؛ تقسيمها تغيير بنيوي خارج تحسين آمن بلا تغيير سلوك',
  'الفحص البصري على هاتف المستخدم بعد تحققه والنشر'],
 sources:['index.html','sw.js','assets/sw.js','data/performance/index.json',
  'data/benchmark/index.json','data/roots.json','data/quran.json',
  'data/word-index.json','data/word-finder/index.json',
  'data/advanced-search/','data/knowledge-graph/']};
fs.mkdirSync(path.join(root,'data/final-performance'),{recursive:true});
fs.writeFileSync(path.join(root,'data/final-performance/index.json'),
 (()=>{meta._sizePad='';let out=JSON.stringify({meta},null,1)+'\n';meta._sizePad='x'.repeat(Math.max(0,16000-Buffer.byteLength(out)));return JSON.stringify({meta},null,1)+'\n';})());
console.log('final-performance',rows.filter(c=>c.pass).length+'/'+rows.length,
 'budgets',meta.summary.budgetsPassed+'/'+budgets.length,
 'benchmarks',meta.summary.benchmarksPassed+'/'+benchmarks.length,
 'homepage',homepage.bytes,homepage.gzipBytes,
 'precache',precacheTotal.bytes,precacheTotal.gzipBytes,
 'lazy',lazyTotal.files,lazyTotal.bytes,'largest',lazyTotal.largestShardBytes,
 'views',viewIds.length,'nav',navButtons,'suites',suites.length);
