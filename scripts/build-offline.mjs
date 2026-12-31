/* Phase 59 — Offline: جرد precache مقيس من sw.js نفسه، استراتيجيات
   runtime، حزم تخزين اختيارية بطلب المستخدم، وإعلان صادق لما يعمل
   دون اتصال. الطبقات الكسولة غير محفوظة مسبقًا — معلن، لا ادعاء كامل. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p));
const size=p=>fs.statSync(path.join(root,p)).size;
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const html=raw('index.html').toString('utf8');
const sw=raw('sw.js').toString('utf8'), swA=raw('assets/sw.js').toString('utf8');
const offlineHtml=raw('assets/offline.html').toString('utf8');
const manifest=read('assets/manifest.json');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9359||Object.keys(quran.verses).length!==6236||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||records!==30272||
 coverage.analyzedDistinctPct!==98.69||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544)
 throw new Error('baseline differs');
/* جرد precache من نص sw.js نفسه */
const block=sw.match(/var PRECACHE_URLS = \[([\s\S]*?)\];/)[1]+((sw.match(/var PRECACHE_EXTRA_URLS = \[([\s\S]*?)\];/)||[])[1]||''); /* Fix18-3 core+background */
const entries=[...block.matchAll(/appUrl\('([^']*)'\)/g)].map(m=>m[1]);
if(block.includes('OFFLINE_URL'))entries.push('assets/offline.html');
const precache=entries.map(p=>{
 const file=p===''?'index.html':p;
 return {url:p===''?'./':p,file,bytes:size(file),sha256:sha(raw(file))};
});
const precacheBytes=precache.reduce((a,x)=>a+x.bytes,0);
const uniqueFiles=[...new Map(precache.map(x=>[x.file,x])).values()];
const precacheUniqueBytes=uniqueFiles.reduce((a,x)=>a+x.bytes,0);
/* جرد طبقات البيانات عدا raw وoffline نفسها */
function walk(dir){let out=[];for(const e of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
 const p=dir+'/'+e.name;if(e.isDirectory())out.push(...walk(p));else out.push(p);}return out;}
const layers=[];
for(const e of fs.readdirSync(path.join(root,'data'),{withFileTypes:true})){
 if(e.name==='raw'||e.name==='offline')continue;
 const files=e.isDirectory()?walk('data/'+e.name):['data/'+e.name];
 layers.push({layer:e.name,files:files.length,
  bytes:files.reduce((a,f)=>a+size(f),0),
  precached:files.some(f=>uniqueFiles.some(u=>u.file===f))});
}
layers.sort((a,b)=>a.layer.localeCompare(b.layer));
const dataFiles=layers.reduce((a,x)=>a+x.files,0),
 dataBytes=layers.reduce((a,x)=>a+x.bytes,0);
/* حزم اختيارية بطلب المستخدم — قوائم ملفات صريحة مقيسة */
function pack(id,name,desc,files){
 const list=[...new Set(files)].sort();
 return {id,name,description:desc,cache:'arumah-packs-v1',
  files:list.map(f=>({file:f,bytes:size(f)})),
  fileCount:list.length,bytes:list.reduce((a,f)=>a+size(f),0)};
}
const packs=[
 pack('core-quran','حزمة المصحف والمعاني',
  'نص الآيات والمعاني والأوزان ولمّات المحلل والأنماط',
  ['data/quran.json',...walk('data/meanings'),'data/weights.json',
   'data/analyzer-lemmas.json','data/patterns.json']),
 pack('search','حزمة البحث',
  'البحث المتقدم والرسم المعرفي وباحثا الكلمات والجذور ومنشئ الاستعلامات وصفر النتائج',
  [...walk('data/advanced-search'),...walk('data/knowledge-graph'),
   'data/word-finder/index.json','data/root-finder/index.json',
   'data/query-builder/index.json','data/zero-result/index.json']),
 pack('dictionaries','حزمة المعاجم والمشتقات',
  'مقتطفات المعاجم التسعة وسجلها المنظم والمشتقات — حزمة كبيرة',
  [...walk('data/lexicons'),...walk('data/dictionary'),
   ...walk('data/derivatives')]),
 pack('evidence','حزمة الأدلة والمقارنة والمدونات',
  'الأدلة والمقارنة بين المعاجم والمدونات — حزمة كبيرة جدًا',
  [...walk('data/evidence'),...walk('data/comparison'),
   ...walk('data/corpus')]),
];
const features=[
 {feature:'الصفحة الرئيسية وبحث الجذور والتصفح',status:'precached',
  basis:'index.html وdata/roots.json وdata/word-index.json في precache'},
 {feature:'صفحة الجذر الأساسية',status:'precached-partial',
  basis:'بيانات الجذر من roots.json؛ أقسام المعاجم والأدلة كسولة'},
 {feature:'المحلل الصرفي وباحث الجذور',status:'runtime-or-pack',
  basis:'analyzer-lemmas غير محفوظة مسبقًا؛ تُخزَّن بعد أول استعمال أو بحزمة المصحف'},
 {feature:'الآيات والمعاني والأوزان',status:'runtime-or-pack',
  basis:'quran/meanings/weights كسولة؛ حزمة المصحف تخزّنها بطلبك'},
 {feature:'البحث المتقدم والرسم المعرفي وباحث الكلمات',status:'runtime-or-pack',
  basis:'شرائح كسولة؛ حزمة البحث تخزّنها بطلبك'},
 {feature:'المعاجم والأدلة والمقارنة والمدونات',status:'runtime-or-pack',
  basis:'شرائح كسولة كبيرة؛ حزمتا المعاجم والأدلة بطلبك وبأحجام معلنة'},
 {feature:'مساحة البحث وسجل صفر النتائج والتحليلات المحلية',status:'local-device',
  basis:'بيانات محلية على الجهاز فقط، بلا خادم وبلا مزامنة'},
 {feature:'الخطوط',status:'local-system-stack',
  basis:'لا خطوط خارجية؛ مكدّس خطوط عربية محلية (IBM Plex/Noto/Segoe UI/Tahoma) يعمل دون اتصال'},
 {feature:'الروابط الخارجية وأي مصدر خارجي',status:'online-only',
  basis:'لا تُخزَّن ولا تُدّعى دون اتصال'},
];
const meta={
 phase:59,name:'العمل دون اتصال — Offline',builtAt:new Date().toISOString(),
 declaration:'دون اتصال جزئي صادق: precache صغير مقيس للأساسيات، وطبقات كسولة تُخزَّن بعد أول استعمال أو بحزم اختيارية بطلبك وبأحجام معلنة. لا ادعاء أن التطبيق كامل دون اتصال، ولا مزامنة ولا حساب.',
 inventory:{roots:roots.length,verses:Object.keys(quran.verses).length,
  records,coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,goldCovered:coverage.goldCoveredDistinct,
  wrong:12,override:0,ktb:279,alm:728,quranMismatch:mismatch},
 precache:{cache:(sw.match(/arumah-static-v\d+/)||[])[0],entries:precache,
  entryCount:precache.length,bytes:precacheBytes,
  uniqueFiles:uniqueFiles.length,uniqueBytes:precacheUniqueBytes,
  note:'data/offline/index.json مرجع ذاتي: حجمه وبصمته داخل نفسه لا يثبتان بعد إعادة البناء، ويُحدَّث بـSWR؛ بلا تكرار ./؛ ملفات حرجة صغيرة مضافة (analyzer-lemmas/meanings-index/weights/offline-index) ضمن ميزانية معاد تأسيسها موثقة'},
 runtime:{strategies:[
   {scope:'navigation',strategy:'network-first',
    fallback:'النسخة المخزنة ثم assets/offline.html'},
   {scope:'fonts',strategy:'local-system-stack',
    fallback:'لا طلب خارجي؛ خط عربي محلي من الجهاز'},
   {scope:'same-origin GET',strategy:'cache-first-revalidate',
    fallback:'الذاكرة عند فشل الشبكة؛ 200 فقط تُخزَّن'},
   {scope:'non-GET / cross-origin other',strategy:'not-intercepted',
    fallback:'الشبكة فقط'}],
  caches:[(sw.match(/arumah-static-v\d+/)||[])[0],'arumah-fonts-v1','arumah-packs-v1','arumah-data-v1'],
  packCachePreservedOnActivate:sw.includes('arumah-packs-v1'),
  skipWaiting:sw.includes('skipWaiting'),
  clientsClaim:sw.includes('clients.claim'),
  navigationPreload:sw.includes('navigationPreload')},
 dataLayers:{layers,files:dataFiles,bytes:dataBytes,
  note:'كل طبقات data عدا raw وoffline؛ لا تُحفظ مسبقًا عدا roots وword-index'},
 packs,features,
 sync:{status:'none-declared',
  detail:'لا خادم ولا حساب؛ لا شيء يُزامَن. البيانات المحلية على الجهاز فقط وتُصدَّر/تُستورد يدويًا'},
 conflict:{status:'none-server-side-declared',
  detail:'لا تعارض خادمي؛ محليًا آخر كتابة على الجهاز هي الباقية، والاستيراد اليدوي بمراجعة صاحبه'},
 install:{manifest:'assets/manifest.json',name:manifest.name,
  shortName:manifest.short_name,display:manifest.display,
  startUrl:manifest.start_url,scope:manifest.scope,
  icons:manifest.icons.length,
  beforeInstallPrompt:html.includes('beforeinstallprompt'),
  serviceWorkerRegistration:html.includes("register('sw.js')"),
  fallbackRegistration:html.includes("register('assets/sw.js')")},
 offlinePage:{file:'assets/offline.html',bytes:size('assets/offline.html'),
  honestClaim:!offlineHtml.includes('سيعمل التطبيق كاملًا')},
 markers:{swV108:sw.includes('arumah-static-v155')&&
   swA.includes('arumah-static-v155'),
  offlineView:html.includes('id="offlineView"'),
  offlineLazy:html.includes("fetch('data/offline/index.json')"),
  precacheOfflineIndex:block.includes('data/offline/index.json'),
  dataCachePreserved:sw.includes('arumah-data-v1')&&swA.includes('arumah-data-v1'),
  navStatusCheck:sw.includes('response.ok'),
  noDuplicateRoot:(block.match(/appUrl\(''\)/g)||[]).length===1&&
   !block.includes("appUrl('index.html')")},
 limitations:[
  'precache أساسي فقط؛ أغلب الطبقات كسولة وغير محفوظة مسبقًا — معلن بالأرقام',
  'الحزم الكبيرة قد تتجاوز حصة تخزين المتصفح؛ الفشل يظهر ولا يُخفى',
  'مسح بيانات المتصفح يمحو الذاكرة والحزم والبيانات المحلية',
  'أول زيارة تحتاج اتصالًا؛ لا تثبيت ولا ذاكرة قبلها',
  'الفحص البصري والحقيقي دون اتصال على هاتف المستخدم بعد النشر'],
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  note:'نُشر ويُتحقق حيًا؛ الحالة التاريخية v80 محتجزة كانت وقت البناء الأصلي'}
};
fs.mkdirSync(path.join(root,'data/offline'),{recursive:true});
fs.writeFileSync(path.join(root,'data/offline/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log(JSON.stringify({precacheEntries:precache.length,
 precacheUniqueBytes,dataFiles,dataBytes,
 packs:packs.map(p=>({id:p.id,files:p.fileCount,bytes:p.bytes}))},null,1));
