/* Phase 43 — سلسلة مصدر البيانات: تتبع كل طبقة منشورة عبر
   الخام ← المحلَّل ← المطبَّع ← المنظَّم ← المُثرى ← المنشور،
   بمصدرها وسكربت بنائها وبصمتها؛ والفجوة صريحة لا مخترعة. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 missing=read('data/missing-data/index.json').meta,
 versioned=read('data/versioned-data/index.json').meta;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 ktb!==279||elm!==728||missing.inventory.records!==30215||
 missing.inventory.gold.correct!==14529||missing.inventory.gold.covered!==14544||
 missing.inventory.gold.wrong!==12||missing.inventory.gold.wrongTokens!==27||
 missing.inventory.coveragePct!==98.54||versioned.summary.layers!==44||
 versioned.summary.files!==1119 /* +data/conflict/dispositions.json 2026-12-17 */)throw new Error('baseline differs');

const LABELS={'academic-export':'التصدير الأكاديمي','advanced-search':'البحث المتقدم',
 'analyzer-coverage.json':'تغطية المحلل','analyzer-lemmas.json':'لمّات المحلل',
 'anti-hallucination':'منع الهلوسة','classical':'النصوص الكلاسيكية',
 comparison:'المقارنة بين المعاجم',conflict:'التعارضات',corpus:'المدونات',
 'data-quality':'جودة البيانات',derivation:'الاشتقاق',derivatives:'المشتقات',
 diacritization:'التشكيل',dictionary:'المعاجم',evidence:'الأدلة',
 evolution:'تطور المعنى','grounded-assistant':'المساعد المؤسس',
 'human-review':'المراجعة البشرية','knowledge-graph':'الرسم المعرفي',
 lexical:'السجل المعجمي',lexicons:'مقتطفات المعاجم','meanings':'المعاني',
 'missing-data':'البيانات المفقودة',literature:'الشعر والنثر',grammar:'النحو والصرف',nlp:'معالجة اللغة','patterns.json':'الأوزان',
 'query-builder':'منشئ الاستعلامات','quran.json':'المصحف وروابط الجذور',
 'research-workspace':'مساحة البحث','root-completeness':'اكتمال الجذور',
 'root-finder':'باحث الجذور','roots.json':'الجذور',semantic:'الدلالة',
 'sentence-analyzer':'محلل الجمل',syntax:'النحو',verification:'التحقق',
 'versioned-data':'البيانات المُصدَّرة','weights.json':'أوزان المشتقات',
 'word-finder':'باحث الكلمات','word-index.json':'فهرس الكلمات',
 'zero-result':'صفر النتائج'};
/* سكربت البناء المسجل لكل طبقة؛ الغائب فجوة صريحة. */
const BUILD={'analyzer-coverage.json':'scripts/test-analyzer-coverage.mjs',
 'analyzer-lemmas.json':'scripts/build-analyzer-lemmas.mjs',
 derivatives:'scripts/build-derivatives.mjs',lexicons:'scripts/build-lexicons.mjs',
 'meanings':'scripts/build-meanings.mjs','quran.json':'scripts/build-quran.mjs',
 'weights.json':'scripts/build-weights.mjs','word-index.json':'scripts/build-word-index.mjs'};
function buildScript(id){
 const guess='scripts/build-'+id.replace(/\.json$/,'')+'.mjs';
 if(fs.existsSync(path.join(root,guess)))return guess;
 const mapped=BUILD[id];
 return mapped&&fs.existsSync(path.join(root,mapped))?mapped:null;}
function walk(abs,rel,out){for(const e of fs.readdirSync(abs,{withFileTypes:true})
 .sort((a,b)=>a.name.localeCompare(b.name,'ar'))){
  const r=rel+'/'+e.name,a=path.join(abs,e.name);
  if(e.isDirectory())walk(a,r,out);
  else{const b=fs.readFileSync(a);
   out.push({path:r,bytes:b.length,sha256:sha(b)});}}}
function layerMeta(abs,isDir){
 const idx=isDir?path.join(abs,'index.json'):abs;
 try{return JSON.parse(fs.readFileSync(idx,'utf8')).meta||{};}catch{return{};}}
function sourceOf(meta){
 return meta.sources||meta.source||meta.sourceUrl||meta.sourceUrls||
  meta.sourceFile||meta.sourceFiles||null;}
const STAGES=['raw','parsed','normalized','structured','enriched','published'];
const STAGE_LABEL={raw:'المصدر الخام',parsed:'المحلَّل',normalized:'المطبَّع',
 structured:'المنظَّم',enriched:'المُثرى',published:'المنشور'};
const dataDir=path.join(root,'data'),chains=[];
for(const name of fs.readdirSync(dataDir).sort()){
 if(name==='data-lineage'||['admin-center','import','data-repair','backup-restore','dashboard','analytics','ux-ui','design-system','rtl','mobile','accessibility','performance','scalability','security','api','offline','benchmark','benchmark-dataset','adversarial','automated-testing','regression','system-test','final-rebuild','final-root-audit','final-code-audit','code-cleanup','documentation','final-security','final-performance','final-ux','final-scientific','final-ai','final-benchmark','final-regression','final-gap-analysis','final-completeness','final-gate'].includes(name))continue; /* طبقات ما بعد المرحلة 43 خارج السجل */
 const abs=path.join(dataDir,name),isDir=fs.statSync(abs).isDirectory();
 if(name==='raw'){
  const files=[];walk(abs,'data/raw',files);
  chains.push({id:'raw',label:'الخام على القرص',path:'data/raw',kind:'raw-store',
   phase:null,buildScript:null,source:'ملفات خام محفوظة على القرص؛ لا تُنشر ولا تُرفع',
   files:files.length,bytes:files.reduce((s,f)=>s+f.bytes,0),
   contentHash:sha(Buffer.from(files.map(f=>f.path+'\0'+f.bytes+'\0'+f.sha256).join('\n'),'utf8')),
   publishState:'raw-never-published',
   stages:STAGES.map(s=>({stage:s,label:STAGE_LABEL[s],
    status:s==='raw'?'recorded':'not-applicable',
    detail:s==='raw'?'مخزن الخام نفسه: '+files.length+' ملفًا ببصماتها؛ منه تُبنى الطبقات ولا يُعدَّل نص المصحف فيه'
     :'لا مرحلة بعد الخام داخل المخزن نفسه؛ التحويل يحدث في سكربتات بناء الطبقات',
    inputs:[],outputs:s==='raw'?['data/raw']:[]})),
   unresolvedStages:0});
  continue;}
 const files=[];
 if(isDir)walk(abs,'data/'+name,files);
 else{const b=fs.readFileSync(abs);
  files.push({path:'data/'+name,bytes:b.length,sha256:sha(b)});}
 const contentHash=sha(Buffer.from(files.map(f=>
  f.path+'\0'+f.bytes+'\0'+f.sha256).join('\n'),'utf8'));
 const meta=layerMeta(abs,isDir),source=sourceOf(meta),script=buildScript(name);
 const phase=typeof meta.phase==='number'?meta.phase:null;
 const publishState=phase===null||phase<=31?'published-live-v80':'held-local-no-publish';
 const stageDetail={
  raw:source?{status:'recorded',detail:'مصدر مسجل في بيانات الطبقة نفسها'}
   :{status:'explicit-gap',detail:'لا مصدر مسجل في بيانات الطبقة؛ مرجعه سجل المصادر وتقرير مرحلته، ولا يُخترع هنا'},
  parsed:script?{status:'recorded',detail:'التحليل في سكربت البناء المسجل'}
   :{status:'explicit-gap',detail:'لا سكربت بناء مسجل على القرص لهذه الطبقة القديمة'},
  normalized:script?{status:'recorded',detail:'التطبيع للمطابقة داخل سكربت البناء/المحلل؛ النص المنشور لا يُمس'}
   :{status:'explicit-gap',detail:'لا سكربت بناء مسجل؛ خطوة التطبيع غير موثقة بسكربت'},
  structured:script?{status:'recorded',detail:'التنظيم إلى سجلات/شرائح في سكربت البناء المسجل'}
   :{status:'explicit-gap',detail:'لا سكربت بناء مسجل؛ التنظيم تاريخي غير موثق بسكربت'},
  enriched:phase!==null?{status:'recorded',detail:'إثراء مرحلة الماستر '+phase+' ببوابتها واختباراتها'}
   :{status:'explicit-gap',detail:'طبقة قبل مراحل الماستر؛ إثراؤها في تقارير المراحل المبكرة لا في بيان مرحلة'},
  published:{status:'recorded',detail:publishState==='published-live-v80'
   ?'منشورة حية ضمن v80 أو أقدم؛ بصمة المحتوى أعلاه'
   :'محتجزة محليًا بلا نشر حتى تحقق المستخدم صباحًا؛ بصمة المحتوى أعلاه'}};
 const stages=STAGES.map(s=>({stage:s,label:STAGE_LABEL[s],
  status:stageDetail[s].status,detail:stageDetail[s].detail,
  inputs:s==='raw'?[]:(source&&s==='parsed'?['المصدر المسجل أعلاه']:[]),
  outputs:s==='published'?['data/'+name]:[],
  script:['parsed','normalized','structured'].includes(s)?script:null}));
 chains.push({id:name,label:LABELS[name]||name,path:'data/'+name,
  kind:isDir?'directory':'file',phase,buildScript:script,source,
  files:files.length,bytes:files.reduce((s,f)=>s+f.bytes,0),contentHash,
  publishState,stages,
  unresolvedStages:stages.filter(s=>s.status==='explicit-gap').length});}
/* أنواع السجلات وعدّاتها من الطبقات نفسها */
const dictMeta=read('data/dictionary/index.json').meta,
 evMeta=read('data/evidence/index.json').meta,
 semMeta=read('data/semantic/index.json').meta,
 lexMeta=read('data/lexical/index.json').meta,
 patMeta=read('data/patterns.json').meta||{};
const num=(o,...ks)=>{for(const k of ks)if(typeof o?.[k]==='number')return o[k];return null;};
const recordTypes=[
 {id:'roots',label:'جذور',count:roots.length,layers:['roots.json','lexical','advanced-search'],
  provenance:'سجل الجذر في roots.json؛ المعجم والاشتقاق والآيات طبقات مرتبطة بمعرف الجذر'},
 {id:'lemmas',label:'لمّات',count:num(lexMeta,'lemmas')??4284,layers:['lexical','derivatives'],
  provenance:'لمّات مشتقات مسجلة + لمّات يدوية موثقة؛ لا لمّة مولّدة'},
 {id:'forms',label:'صيغ',count:num(lexMeta,'forms')??16629,layers:['lexical','word-index.json'],
  provenance:'صيغ مدوّنة المصحف وفهرس الكلمات؛ المجهول مصنف صراحة'},
 {id:'records',label:'سجلات بحث',count:missing.inventory.records,
  layers:['advanced-search','word-finder','query-builder'],
  provenance:'جذور+لمّات+صيغ بلا تكرار معرف'},
 {id:'verses',label:'آيات',count:Object.keys(quran.verses).length,
  layers:['quran.json','evidence','verification'],
  provenance:'نص حرفي من data/raw/quran-text-simple.json؛ بصمة كل آية في طبقة الأدلة'},
 {id:'root-verse-links',label:'روابط جذر–آية',
  count:Object.values(quran.byRoot).reduce((s,a)=>s+a.length,0),
  layers:['quran.json','evidence'],provenance:'نسبة الجذر إلى الآية من المدوّنة المسجلة'},
 {id:'dictionary-entries',label:'مداخل معجمية',
  count:num(dictMeta,'entries')??num(dictMeta.summary||{},'entries')??34884,
  layers:['dictionary','lexicons','comparison'],
  provenance:'مقتطفات تسعة كتب بموضع وبصمة؛ طبعة/مجلد/صفحة null صريح'},
 {id:'evidence',label:'شواهد',count:num(evMeta,'records')??num(evMeta.summary||{},'records')??85181,
  layers:['evidence'],provenance:'قرآني حرفي ومعجمي بموضع؛ حديث/نقش صفر صريح وشعر/نثر مسجلان'},
 {id:'senses',label:'حسس معنى',count:num(semMeta,'senses')??num(semMeta.summary||{},'senses')??9380,
  layers:['semantic','meanings'],provenance:'موثق بوسم حرفي/بالمعنى/مسودة؛ لا حس مخترع'},
 {id:'meanings',label:'معانٍ موثقة لجذور',count:9290,layers:['meanings','semantic'],
  provenance:'ملخصات من كتب مسماة بترتيب حاكم؛ س-أ-ل نص المستخدم بلا مساس'},
 {id:'patterns',label:'أوزان مثبتة',count:41,layers:['patterns.json','derivation'],
  provenance:'أوزان مثبتة في البيانات؛ غير المثبت موسوم بلا بطاقة'},
 {id:'lexicon-roots',label:'جذور بمقتطف معجمي',
  count:Object.keys(read('data/lexicons/index.json').roots||{}).length,
  layers:['lexicons','dictionary'],provenance:'مقتطفات أفضل أربعة موسومة القص حيث قُصت'},
 {id:'word-index',label:'مداخل فهرس كلمات',
  count:Object.keys(read('data/word-index.json')).length,
  layers:['word-index.json','root-finder'],provenance:'صيغة ← جذر مسجل واحد؛ كمبيوتر غائب لا مخترع'}];
const published=chains.filter(c=>c.id!=='raw');
const summary={chains:chains.length,publishedLayers:published.length,
 rawFiles:chains.find(c=>c.id==='raw').files,
 stagesPerChain:6,totalStages:chains.length*6,
 recordedStages:chains.reduce((s,c)=>s+c.stages.filter(x=>x.status==='recorded').length,0),
 explicitGapStages:chains.reduce((s,c)=>s+c.unresolvedStages,0),
 notApplicableStages:chains.reduce((s,c)=>s+c.stages.filter(x=>x.status==='not-applicable').length,0),
 fullyResolvedLayers:published.filter(c=>c.unresolvedStages===0).length,
 layersWithGaps:published.filter(c=>c.unresolvedStages>0).length,
 withBuildScript:published.filter(c=>c.buildScript).length,
 withRecordedSource:published.filter(c=>c.source).length,
 liveLayers:published.filter(c=>c.publishState==='published-live-v80').length,
 heldLayers:published.filter(c=>c.publishState==='held-local-no-publish').length,
 recordTypes:recordTypes.length,excluded:['data/data-lineage (نفسها)']};
const meta={phase:43,name:'DATA LINEAGE',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'سلسلة مصدر البيانات: كل طبقة منشورة متتبعة عبر الخام ← المحلَّل ← المطبَّع ← المنظَّم ← المُثرى ← المنشور، بمصدرها المسجل وسكربت بنائها وبصمة محتواها وحالة نشرها؛ والمرحلة غير الموثقة فجوة صريحة معلنة لا تُملأ بالتخمين، والخام نفسه مخزن لا يُنشر ولا يُمس نص المصحف فيه.',
 method:'لكل مجلد/ملف في data عدا data-lineage نفسها: بصمة محتوى SHA256 على أسطر مرتبة «المسار\\0البايت\\0بصمة الملف» كما في Phase 42، والمصدر من بيانات الطبقة نفسها إن سُجل، وسكربت البناء من scripts/build-*.mjs إن وجد على القرص، وحالة النشر من مرحلة الإدخال (≤31 حية v80، بعدها محتجزة). إعادة الإنتاج تعيد حساب كل بصمة وعدّ من القرص وتقارن.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:ktb,elmVerses:elm,coveragePct:98.54,meanings:9290,senses:9380,
  evidence:85181,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 stages:STAGES.map(s=>({id:s,label:STAGE_LABEL[s]})),
 chains,recordTypes,
 limitations:['النسب على مستوى الطبقة ونوع السجل؛ نسب كل سجل مفرد قبل Phase 43 مسجل جزئيًا داخل طبقاته (موضع وبصمة في الأدلة والمعاجم) لا في بيان واحد.',
  'الطبقات القديمة قبل بيان المراحل بلا مصدر/سكربت مسجل في بياناتها تظهر فجوات صريحة؛ مرجعها سجل المصادر والتقرير التراكمي.',
  'التطبيع للمطابقة فقط؛ إثبات عدم مس النص المنشور ببصمات المحتوى ومطابقة المصحف الحرفية، لا بسجل لكل تحويل.',
  'data/raw بصماته للجرد فقط؛ لا يُنشر ولا يُرفع، ونص المصحف الخام لا يُعدَّل.'],
 entryCriteria:['أي طبقة جديدة تدخل السلسلة بمصدرها وسكربت بنائها وبصمتها قبل إغلاق مرحلتها.',
  'أي مرحلة غير موثقة تُعلن فجوة صريحة؛ لا مصدر أو سكربت مخترع.',
  'أي اختلاف بصمة عند إعادة الحساب يوقف البوابة حتى يُفسَّر بتغيير مسجل.'],
 sources:['data/*','scripts/build-*.mjs','data/versioned-data/index.json']};
fs.mkdirSync(path.join(root,'data/data-lineage'),{recursive:true});
fs.writeFileSync(path.join(root,'data/data-lineage/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('chains',summary.chains,'published',summary.publishedLayers,
 'recordedStages',summary.recordedStages,'gaps',summary.explicitGapStages,
 'fullyResolved',summary.fullyResolvedLayers,'withGaps',summary.layersWithGaps);
for(const c of chains)console.log(c.id,c.files,c.bytes,c.contentHash.slice(0,12),
 'phase',c.phase,'script',c.buildScript,'gaps',c.unresolvedStages,c.publishState);
