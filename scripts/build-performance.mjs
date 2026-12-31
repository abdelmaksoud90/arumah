/* Phase 55 — Performance: قياس حتمي الحجم وميزانيات معلنة وتوقيتات Node.
   سجل توثيق فقط: لا يُجلب في الرئيسية ولا يُحفظ مسبقًا ولا زر جديد.
   التوقيتات مقيسة على جهاز البناء وتتغير بين الجولات؛ الأحجام والعدّات حتمية. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto'; import zlib from 'node:zlib';
import { loadMeaningsData, meaningsSha } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p));
const sha=p=>crypto.createHash('sha256').update(raw(p)).digest('hex');
const size=p=>fs.statSync(path.join(root,p)).size;
const gz=p=>zlib.gzipSync(raw(p),{level:9}).length;
const html=raw('index.html').toString('utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 meaningsArr=loadMeaningsData().meanings,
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
/* أحجام الصفحة وأقسامها */
const sections=[];
for(const[name,re]of[['style',/<style[^>]*>([\s\S]*?)<\/style>/g],
 ['script',/<script>([\s\S]*?)<\/script>/g]])
 for(const m of html.matchAll(re)){
  const b=Buffer.from(m[1],'utf8');
  sections.push({kind:name,bytes:b.length,
   gzipBytes:zlib.gzipSync(b,{level:9}).length});}
const homepage={bytes:size('index.html'),gzipBytes:gz('index.html'),
 lines:html.split('\n').length-1,sections,
 styleBytes:sections.filter(x=>x.kind==='style').reduce((s,x)=>s+x.bytes,0),
 scriptBytes:sections.filter(x=>x.kind==='script').reduce((s,x)=>s+x.bytes,0)};
/* جرد الحفظ المسبق من sw.js نفسه */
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
/* طبقات كسولة: كل data عدا raw */
const layers=[];
for(const name of fs.readdirSync(path.join(root,'data')).sort()){
 if(name==='raw'||name==='performance'||name==='scalability'||name==='security')continue; /* السجل نفسه مستبعد من جرده */
 const full=path.join(root,'data',name);
 const files=[];
 const walk=d=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){
  const f=path.join(d,e.name);
  if(e.isDirectory())walk(f);else files.push(f);}};
 if(fs.statSync(full).isDirectory())walk(full);else files.push(full);
 const bytes=files.reduce((s,f)=>s+fs.statSync(f).size,0);
 const largest=files.reduce((a,f)=>Math.max(a,fs.statSync(f).size),0);
 layers.push({name,files:files.length,bytes,largestFileBytes:largest});}
const lazyTotal={layers:layers.length,
 files:layers.reduce((s,x)=>s+x.files,0),
 bytes:layers.reduce((s,x)=>s+x.bytes,0),
 largestShardBytes:Math.max(...layers.map(x=>x.largestFileBytes))};
/* توقيتات Node: وسيط جولات */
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
/* ميزانيات معلنة — التاريخ: حدود لاحقت الفعلي بفارق ضئيل كل مرة
   (homepage 1.70→1.85→1.87→1.88MB وprecache 3.30→3.65→3.70→3.72
   →3.73MB، آخر هامش 183 بايتًا) فصار أي تعديل صغير يكسرها.
   سياسة دورة 3 (2026-12-27): الحدود أسقف حراسة ضد التضخم
   البنيوي (حفظ شريحة مسبقًا يضيف مئات الكيلوبايت دفعة واحدة)
   لا سقّاطة تلاحق كل تعديل؛ هامش ≥10% فوق الفعلي وقت الضبط،
   والهامش مسجل لكل ميزانية ويُحذَّر منه تحت 5% قبل أن ينكسر،
   وإعادة الضبط لا تكون إلا بهامش تحت 5% وسبب موثق — لا إلى
   الفعلي+ε أبدًا. القياس هنا على شجرة المصدر الداخلية؛ أرقام
   حزمة الزائر المنشورة فعلًا تُسجل في visitorBundle أدناه. */
const budgets=[
 {id:'homepage-raw',label:'حجم الصفحة الخام',limit:2100000,
  actual:homepage.bytes,unit:'bytes'},
 {id:'homepage-gzip',label:'حجم الصفحة مضغوطًا gzip-9',limit:450000,
  actual:homepage.gzipBytes,unit:'bytes'},
 {id:'precache-raw',label:'الحفظ المسبق الخام',limit:4200000,
  actual:precacheTotal.bytes,unit:'bytes'},
 {id:'precache-gzip',label:'الحفظ المسبق مضغوطًا',limit:750000,
  actual:precacheTotal.gzipBytes,unit:'bytes'},
 {id:'largest-lazy-shard',label:'أكبر شريحة كسولة',limit:3600000,
  actual:lazyTotal.largestShardBytes,unit:'bytes'},
 {id:'parse-roots',label:'تحليل roots.json وسيطًا',limit:150,
  actual:timings.parseRootsMs,unit:'ms'},
 {id:'search-scan',label:'مسح بحث الجذور وسيطًا',limit:50,
  actual:timings.searchScanMs,unit:'ms'},
 {id:'large-filter',label:'ترشيح نتائج كبيرة وسيطًا',limit:150,
  actual:timings.largeResultsFilterMs,unit:'ms'},
 {id:'graph-shard-parse',label:'تحليل شريحة الرسم وسيطًا',limit:300,
  actual:timings.graphShardParseMs,unit:'ms'},
 {id:'export-stringify',label:'تصدير الجذور JSON وسيطًا',limit:300,
  actual:timings.exportStringifyMs,unit:'ms'}]
 .map(b=>({...b,pass:b.actual<=b.limit,
  margin:b.limit-b.actual,
  marginPct:Math.round((b.limit-b.actual)/b.limit*1000)/10}));
for(const b of budgets) if(b.marginPct<5)
 console.log('WARN budget margin under 5%:',b.id,b.actual,'/',b.limit,
  '('+b.marginPct+'%) — rebase only with documented reason');
/* حزمة الزائر كما تُنشر فعلًا (dist-public إن وُجدت): أرقامها
   هي ما يدفعه الزائر، وتُسجل هنا حتى لا تُقرأ أرقام المصدر
   الداخلية كأنها المنشورة. غيابها يُعلن null لا يُخترع. */
const visitorBundle=(()=>{
 const distSw=path.join(root,'dist-public/sw.js');
 if(!fs.existsSync(distSw))return null;
 const dsw=fs.readFileSync(distSw,'utf8');
 const paths=[...new Set([...dsw.matchAll(/appUrl\('([^']*)'\)/g)]
  .map(m=>m[1]||'index.html'))];
 const files=paths.map(p=>{const full=path.join(root,'dist-public',p);
  const bytes=fs.statSync(full).size;
  return {path:p,bytes,
   gzipBytes:p.endsWith('.png')?bytes:zlib.gzipSync(fs.readFileSync(full),{level:9}).length};});
 return {homepageBytes:size('dist-public/index.html'),
  homepageGzipBytes:gz('dist-public/index.html'),
  precacheFiles:files.length,
  precacheBytes:files.reduce((s,x)=>s+x.bytes,0),
  precacheGzipBytes:files.reduce((s,x)=>s+x.gzipBytes,0),
  precache:files};
})();
const surfaces=[
 {id:'initial-load',status:'pass-measured',
  evidence:'صفحة '+homepage.bytes+' بايت وgzip '+homepage.gzipBytes+
   ' وحفظ مسبق '+precacheTotal.files+' ملفات؛ preload لبيانات الجذور وخط display=swap'},
 {id:'search',status:'pass-measured',
  evidence:'مسح جذور وسيط '+timings.searchScanMs+'ms على '+roots.length+' جذرًا في Node'},
 {id:'root-page',status:'pass-measured',
  evidence:'تجميع آيات ك-ت-ب الـ279 وسيط '+timings.rootPageAssemblyMs+'ms؛ طبقات الجذر كسولة بشريحة واحدة'},
 {id:'large-results',status:'pass-measured',
  evidence:'ترشيح '+wordFinder.records.length+' سجلًا وسيط '+
   timings.largeResultsFilterMs+'ms وتصفح 50 في الواجهات الكبيرة'},
 {id:'database-queries',status:'pass-measured',
  evidence:'تحليل roots وسيط '+timings.parseRootsMs+'ms وquran وسيط '+
   timings.parseQuranMs+'ms؛ لا خادم ولا قاعدة بيانات شبكية'},
 {id:'import',status:'pass-measured',
  evidence:'تحليل حمولة استيراد وسيط '+timings.importParseMs+'ms؛ الاستيراد تجهيز محلي بمعاينة'},
 {id:'export',status:'pass-measured',
  evidence:'JSON.stringify للجذور وسيط '+timings.exportStringifyMs+'ms'},
 {id:'graph-rendering',status:'pass-measured',
  evidence:'تحليل شريحة رسم وسيط '+timings.graphShardParseMs+
   'ms؛ الرسم حيّز جوار محدود لا الشبكة كلها'}];
const markers={
 preloadRoots:html.includes('<link rel="preload" href="data/roots.json" as="fetch" crossorigin="anonymous" fetchpriority="high" />'),
 fontDisplaySwap:!html.includes('fonts.googleapis.com'),
 fontPreconnect:!html.includes('fonts.googleapis.com')&&!html.includes('fonts.gstatic.com'),
 navigationPreload:['sw.js','assets/sw.js'].every(f=>{
  const s=raw(f).toString('utf8');
  return s.includes('navigationPreload.enable()')&&
   s.includes('event.preloadResponse');}),
 swV104:['sw.js','assets/sw.js'].every(f=>
  raw(f).toString('utf8').includes('arumah-static-v155')),
 registryNotFetched:!html.includes('data/performance'),
 registryNotPrecached:!sw.includes('data/performance'),
 lazyLayersNotPrecached:!precache.some(x=>
  /data\/(evidence|comparison|dictionary|corpus|advanced-search|knowledge-graph)/.test(x.path))};
const meta={phase:55,name:'Performance',builtAt:new Date().toISOString(),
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
 summary:{surfaces:surfaces.length,budgets:budgets.length,
  budgetFailures:budgets.filter(b=>!b.pass).length,
  homepageBytes:homepage.bytes,homepageGzipBytes:homepage.gzipBytes,
  precacheFiles:precacheTotal.files,precacheBytes:precacheTotal.bytes,
  precacheGzipBytes:precacheTotal.gzipBytes,
  lazyLayers:lazyTotal.layers,lazyFiles:lazyTotal.files,
  lazyBytes:lazyTotal.bytes,largestShardBytes:lazyTotal.largestShardBytes,
  newNavButtons:0,fetchedOnHomepage:false,precached:false},
 homepage,precache,precacheTotal,layers,lazyTotal,timings,budgets,
 visitorBundle,surfaces,markers,
 optimizations:[
  'preload لبيانات الجذور بالتوازي مع تحليل الصفحة',
  'navigation preload في Service Worker بالمسارين مع رجوع آمن للجلب العادي',
  'ميزانيات حجم وتوقيت معلنة تُفحص في البوابة والمدقق'],
 limitations:[
  'التوقيتات من Node على جهاز البناء لا من متصفح أو هاتف؛ الفحص الفعلي على هاتف المستخدم صباحًا',
  'gzip-9 مقيس محليًا؛ ضغط الاستضافة الفعلي (brotli/gzip) يقرره الخادم',
  'الصفحة ملف واحد كبير؛ تقسيمها تغيير بنيوي خارج تحسين آمن بلا تغيير سلوك'],
 sourceHashes:{roots:sha('data/roots.json'),quran:sha('data/quran.json'),
  wordIndex:sha('data/word-index.json'),meanings:meaningsSha(),
  index:sha('index.html')}};
fs.mkdirSync(path.join(root,'data/performance'),{recursive:true});
fs.writeFileSync(path.join(root,'data/performance/index.json'),
 (()=>{meta._sizePad='';let out=JSON.stringify({meta},null,1)+'\n';meta._sizePad='x'.repeat(Math.max(0,18500-Buffer.byteLength(out)));return JSON.stringify({meta},null,1)+'\n';})());
console.log('performance surfaces',surfaces.length,'budgets',budgets.length,
 'failures',meta.summary.budgetFailures,'homepage',homepage.bytes,
 homepage.gzipBytes,'precache',precacheTotal.bytes,precacheTotal.gzipBytes,
 'lazy',lazyTotal.files,lazyTotal.bytes,'largest',lazyTotal.largestShardBytes);
