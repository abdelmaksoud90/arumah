/* Phase 42 — البيانات المُصدَّرة: بيان نسخة مجموعة البيانات ببصمة
   لكل طبقة وملف، وسجل تغيير من سجلات البوابات بقيم قبل/بعد
   وتاريخ ومصدر وسبب وفاعل وطريق رجوع. الخام والمجلد نفسه
   مستبعدان صراحة من بيان النشر. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const gates=path.resolve(root,'../../arumah-gates');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 missing=read('data/missing-data/index.json').meta;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 ktb!==279||elm!==728||missing.inventory.records!==30215||
 missing.inventory.gold.correct!==14529||missing.inventory.gold.covered!==14544||
 missing.inventory.gold.wrong!==12||missing.inventory.gold.wrongTokens!==27||
 missing.inventory.coveragePct!==98.53)throw new Error('baseline differs');

const LABELS={
 'academic-export':'التصدير الأكاديمي','advanced-search':'البحث المتقدم',
 'analyzer-coverage.json':'تغطية المحلل','analyzer-lemmas.json':'لمّات المحلل',
 'anti-hallucination':'منع الهلوسة','classical':'النصوص الكلاسيكية',
 comparison:'المقارنة بين المعاجم',conflict:'التعارضات',corpus:'المدونات',
 'data-quality':'جودة البيانات',derivation:'الاشتقاق',derivatives:'المشتقات',
 diacritization:'التشكيل',dictionary:'المعاجم',evidence:'الأدلة',
 evolution:'تطور المعنى','grounded-assistant':'المساعد المؤسس',
 'human-review':'المراجعة البشرية','knowledge-graph':'الرسم المعرفي',
 lexical:'السجل المعجمي',lexicons:'مقتطفات المعاجم','meanings':'المعاني',
 'missing-data':'البيانات المفقودة',nlp:'معالجة اللغة','patterns.json':'الأوزان',
 'query-builder':'منشئ الاستعلامات','quran.json':'المصحف وروابط الجذور',
 'research-workspace':'مساحة البحث','root-completeness':'اكتمال الجذور',
 'root-finder':'باحث الجذور','roots.json':'الجذور',semantic:'الدلالة',
 'sentence-analyzer':'محلل الجمل',syntax:'النحو',verification:'التحقق',
 'weights.json':'أوزان المشتقات','word-finder':'باحث الكلمات',literature:'الشعر والنثر',grammar:'النحو والصرف','lemma-candidates':'مرشحات اللمّات','hadith-inscription.json':'الحديث والنقوش',
 'word-index.json':'فهرس الكلمات','zero-result':'صفر النتائج'};
const DATASET_VERSION='arumah-data-phase42-2026-12-14';
function walk(abs,rel,out){for(const e of fs.readdirSync(abs,{withFileTypes:true})
 .sort((a,b)=>a.name.localeCompare(b.name,'ar'))){
  const r=rel+'/'+e.name,a=path.join(abs,e.name);
  if(e.isDirectory())walk(a,r,out);
  else{const b=fs.readFileSync(a);
   out.push({path:r,bytes:b.length,sha256:sha(b)});}}}
function numericCounts(obj){const out={};if(!obj||typeof obj!=='object')return out;
 for(const[k,v]of Object.entries(obj))if(typeof v==='number'&&Number.isFinite(v))out[k]=v;
 return out;}
function layerMeta(name,abs,isDir){
 const idx=isDir?path.join(abs,'index.json'):abs;
 try{const j=JSON.parse(fs.readFileSync(idx,'utf8'));return j.meta||{};}
 catch{return{};}}
function countsFor(name,meta){
 const counts={...numericCounts(meta),...numericCounts(meta.inventory),
  ...numericCounts(meta.summary)};
 if(name==='roots.json')counts.roots=roots.length;
 if(name==='quran.json'){counts.verses=Object.keys(quran.verses).length;
  counts.rootsByRoot=Object.keys(quran.byRoot).length;
  counts.rootVerseLinks=Object.values(quran.byRoot).reduce((s,a)=>s+a.length,0);}
 if(name==='word-index.json')counts.entries=Object.keys(read('data/word-index.json')).length;
 if(name==='meanings')counts.meanings=loadMeaningsData().meanings.length;
 if(name==='analyzer-coverage.json')
  Object.assign(counts,numericCounts(read('data/analyzer-coverage.json').summary));
 if(name==='lexicons')counts.roots=Object.keys(read('data/lexicons/index.json').roots||{}).length;
 if(name==='derivatives')counts.roots=Object.keys(read('data/derivatives/index.json').roots||{}).length;
 if(name==='patterns.json')counts.patterns=read('data/patterns.json').patterns.length;
 if(name==='hadith-inscription.json'){const h=read('data/hadith-inscription.json');counts.hadith=h.hadith.length;counts.inscriptions=h.inscriptions.length;}
 return counts;}
const dataDir=path.join(root,'data');
const layers=[];
for(const name of fs.readdirSync(dataDir).sort()){
 if(name==='raw'||name==='versioned-data'||name==='data-lineage'||['admin-center','import','data-repair','backup-restore','dashboard','analytics','ux-ui','design-system','rtl','mobile','accessibility','performance','scalability','security','api','offline','benchmark','benchmark-dataset','adversarial','automated-testing','regression','system-test','final-rebuild','final-root-audit','final-code-audit','code-cleanup','documentation','final-security','final-performance','final-ux','final-scientific','final-ai','final-benchmark','final-regression','final-gap-analysis','final-completeness','final-gate'].includes(name))continue; /* طبقات ما بعد المرحلة 42 خارج البيان */
 const abs=path.join(dataDir,name),isDir=fs.statSync(abs).isDirectory();
 const files=[];
 if(isDir)walk(abs,'data/'+name,files);
 else{const b=fs.readFileSync(abs);
  files.push({path:'data/'+name,bytes:b.length,sha256:sha(b)});}
 const canonical=files.map(f=>f.path+'\0'+f.bytes+'\0'+f.sha256).join('\n');
 const contentHash=sha(Buffer.from(canonical,'utf8'));
 const meta=layerMeta(name,abs,isDir);
 const schemaVersion=meta.schemaVersion??null;
 const introducedPhase=typeof meta.phase==='number'?meta.phase:null;
 layers.push({id:name,label:LABELS[name]||name,path:'data/'+name,
  kind:isDir?'directory':'file',
  version:DATASET_VERSION+':'+contentHash.slice(0,12),
  schemaVersion,introducedPhase,
  versionStatus:schemaVersion===null?'legacy-recorded-before-version-manifest':'schema-versioned',
  builtAt:meta.builtAt||null,
  files:files.length,bytes:files.reduce((s,f)=>s+f.bytes,0),
  contentHash,counts:countsFor(name,meta),
  source:meta.sources||meta.source||meta.sourceUrl||
   'طبقة مسجلة في أرومة؛ مصدرها التفصيلي في سجل المصادر وتقرير مرحلتها',
  rollback:{targetContentHash:contentHash,
   method:'استعادة ملفات الطبقة من نسخة مرحلتها الاحتياطية أو لقطة النشر المحتجزة ثم إعادة حساب بصمة المحتوى ومطابقتها',
   previousContentHash:null,
   previousHashNote:'بصمة ما قبل بيان Phase 42 غير مسجلة لهذه الطبقة؛ لا تُخترع'},
  fileHashes:files});}
const datasetHash=sha(Buffer.from(layers.map(l=>
 l.id+'\0'+l.bytes+'\0'+l.contentHash).join('\n'),'utf8'));

/* سجل التغيير من سجلات البوابات المتاحة على القرص. */
function gateValue(j){if(!j)return null;return{
 indexBytes:j.indexBytes??j.homepageAfter??null,
 dataBytes:j.dataBytes??null,
 publishFiles:Array.isArray(j.publishList)?j.publishList.length:
  (j.publishFiles??null),
 publishBytes:j.publishBytes??j.publishTotalBytes??null};}
function gateChecks(j){const passed=j.passed??j.checksPassed??
  (typeof j.checks==='number'?j.checks:null);
 const total=j.total??j.checksTotal??
  (typeof j.checks==='number'?j.checks:null);
 return{passed,total};}
const changelog=[],missingGateRecords=[];
let previous=null;
for(let phase=0;phase<=41;phase++){
 const file=path.join(gates,'phase'+phase+'-gate.json');
 if(!fs.existsSync(file)){missingGateRecords.push(phase);continue;}
 const j=JSON.parse(fs.readFileSync(file,'utf8'));
 const backup='phase'+phase+'-backup';
 changelog.push({id:'phase-'+phase,phase,
  name:j.name||('PHASE '+phase),
  previousValue:gateValue(previous),newValue:gateValue(j),
  date:j.date||fs.statSync(file).mtime.toISOString(),
  dateSource:j.date?'gate record':'gate file timestamp',
  source:'~/workspace/arumah-gates/phase'+phase+'-gate.json',
  reason:'تنفيذ مرحلة الماستر '+phase+' وبوابتها: '+(j.decision||'قرار غير مسجل في JSON'),
  actor:'Arumah phase gate system',
  checks:gateChecks(j),decision:j.decision||null,
  status:phase<=31?'published-live':'held-local-no-publish',
  rollback:fs.existsSync(path.join(gates,backup))?
   '~/workspace/arumah-gates/'+backup:
   'قائمة ملفات البوابة ونسخة Phase 0 الاحتياطية حيث لا مجلد مرحلة',
  note:j.note||null});
 previous=j;}
const indexBytes=fs.statSync(path.join(root,'index.html')).size;
const meta={phase:42,name:'VERSIONED DATA',schemaVersion:1,
 builtAt:new Date().toISOString(),datasetVersion:DATASET_VERSION,datasetHash,
 declaration:'البيانات المُصدَّرة: بيان نسخة واحد لمجموعة البيانات المنشورة — كل طبقة بنسختها وبصمة محتواها وعدّاتها ومصدرها وطريق رجوعها، وسجل تغيير من سجلات البوابات بقيمة قبل وقيمة بعد وتاريخ ومصدر وسبب وفاعل. البيان يكشف أي اختلاف بايت واحد؛ والرجوع الفعلي يحتاج ملفات النسخة الاحتياطية لا البيان وحده.',
 method:'بصمة الملف SHA256 على بايتاته؛ بصمة الطبقة SHA256 على أسطر مرتبة «المسار\\0البايت\\0بصمة الملف»؛ بصمة مجموعة البيانات SHA256 على أسطر «الطبقة\\0البايت\\0بصمة المحتوى». إعادة الإنتاج تعيد حساب كل بصمة من القرص وتقارنها؛ builtAt وحده يتغير عند إعادة البناء فلا يدخل بصمات الطبقات. data/raw مستبعد من بيان النشر لأنه خام لا يُنشر، ومجلد versioned-data مستبعد من نفسه منعًا للإحالة الذاتية.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary:{layers:layers.length,
  files:layers.reduce((s,l)=>s+l.files,0),
  bytes:layers.reduce((s,l)=>s+l.bytes,0),
  schemaVersioned:layers.filter(l=>l.schemaVersion!==null).length,
  legacyUnversioned:layers.filter(l=>l.schemaVersion===null).length,
  changelogEntries:changelog.length,
  missingGateRecords:missingGateRecords.length,
  excluded:['data/raw','data/versioned-data']},
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:ktb,elmVerses:elm,coveragePct:98.53,meanings:9290,senses:9380,
  evidence:85181,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 layers,changelog,missingGateRecords,
 currentChange:{id:'phase-42',phase:42,name:'VERSIONED DATA',
  previousValue:{indexBytes:1435777,serviceWorker:'v90',
   cumulativeHeldFiles:111,cumulativeHeldBytes:11029600},
  newValue:{indexBytes:1449759,serviceWorker:'v91' /* حجم تاريخي للمرحلة 42 */,
   cumulativeHeldFiles:null,cumulativeHeldBytes:null,
   note:'العدد التراكمي النهائي في phase42-gate.json بعد البوابة'},
  date:new Date().toISOString().slice(0,10),
  source:'~/workspace/arumah-gates/phase42-gate.json',
  reason:'تنفيذ مرحلة الماستر 42: بيان نسخة وبصمات وسجل تغيير ورجوع',
  actor:'Arumah phase gate system',status:'held-local-no-publish',
  rollback:'~/workspace/arumah-gates/phase42-backup'},
 changeProtocol:{requiredFields:['previousValue','newValue','date','source',
   'reason','actor','rollback'],
  rules:['لا تغيير بيانات بلا قيمة قبل وقيمة بعد مسجلتين.',
   'المصدر والسبب والفاعل والتاريخ إلزامية؛ المجهول null معلن لا مخترع.',
   'قبل التغيير تُحفظ نسخة وبصماتها؛ وبعده تُعاد بصمة الطبقة ومجموعة البيانات.',
   'الرجوع استعادة ملفات النسخة السابقة ثم مطابقة بصمتها، لا تعديل يدوي صامت.',
   'نص المصحف لا يُمس؛ أي اختلاف بصمة يوقف البوابة.'],
  verifyCommand:'node scripts/test-versioned-data.mjs'},
 reproducibility:{algorithm:'SHA-256',canonicalLayerHash:'path\\0bytes\\0fileSha256 lines sorted by path',
  excluded:['data/raw','data/versioned-data'],
  expectedMismatches:0,
  note:'إعادة بناء البيان تغيّر builtAt وبصمة ملف البيان نفسه؛ بصمات الطبقات ومجموعة البيانات ثابتة ما لم تتغير البيانات.'},
 limitations:['سجل التغيير تاريخيًا على مستوى المرحلة من سجلات البوابات المتاحة؛ قيم قبل/بعد لكل سجل مفرد قبل Phase 42 غير مسجلة ولا تُخترع.',
  'سجلات بوابات JSON مفقودة للمراحل المعلنة في missingGateRecords؛ تقريرها التراكمي هو المرجع.',
  'البيان يكشف الاختلاف ولا يستعيد المحتوى وحده؛ الرجوع يحتاج ملفات النسخة الاحتياطية.',
  'data/raw خارج بيان النشر لأنه خام لا يُرفع؛ جرده في طبقة النصوص الكلاسيكية.'],
 entryCriteria:['أي طبقة جديدة تدخل البيان ببصمتها وعدّاتها ومصدرها قبل إغلاق مرحلتها.',
  'أي اختلاف بصمة عند إعادة الحساب يوقف البوابة حتى يُفسَّر بتغيير مسجل.',
  'لا نسخة أو تاريخ أو فاعل أو قيمة سابقة مخترعة.'],
 sources:['data/* (عدا raw وversioned-data)','~/workspace/arumah-gates/phase*-gate.json']};
fs.mkdirSync(path.join(root,'data/versioned-data'),{recursive:true});
fs.writeFileSync(path.join(root,'data/versioned-data/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('layers',meta.summary.layers,'files',meta.summary.files,
 'bytes',meta.summary.bytes,'changelog',changelog.length,
 'missingGateRecords',missingGateRecords.join(','));
console.log('datasetHash',datasetHash);
for(const l of layers)console.log(l.id,l.files,l.bytes,l.contentHash.slice(0,12),
 'schema',l.schemaVersion,'phase',l.introducedPhase);
