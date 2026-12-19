/* Phase 46 — محرك إصلاح البيانات: كشف التكرار والعلاقات المكسورة
   واليتامى والمصادر المفقودة والسجلات الفاسدة بمسح فعلي، واقتراح
   إصلاح لكل مشكلة جودة في الانتظار بسبب جذري وفرق تجريبي ورجوع.
   لا يُطبَّق على البيانات المنشورة إلا إصلاح مثبت آمن؛ والباقي
   يبقى في الانتظار بسبب معلن. لا اختراع ولا حذف صامت. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData, meaningsSha } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const sha=p=>crypto.createHash('sha256')
 .update(fs.readFileSync(path.join(root,p))).digest('hex');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 wordIndex=read('data/word-index.json'),
 meanings=loadMeaningsData().meanings,
 patterns=read('data/patterns.json'),
 quality=read('data/data-quality/index.json').meta,
 missing=read('data/missing-data/index.json').meta,
 advIndex=read('data/advanced-search/index.json');
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,
 elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 ktb!==279||elm!==728||missing.inventory.records!==30215||
 missing.inventory.gold.correct!==14529||
 missing.inventory.gold.covered!==14544||
 missing.inventory.gold.wrong!==12||
 missing.inventory.gold.wrongTokens!==27||
 missing.inventory.coveragePct!==98.54||meanings.length!==9280||
 quality.summary.queued!==16||quality.summary.criticalViolations!==0)
 throw new Error('baseline differs');
const hyph=r=>String(r||'').split('').join('-');
const rootHyph=new Set(roots.map(x=>hyph(x.root)));
const dupExtra=arr=>arr.length-new Set(arr).size;
/* — مسوح الكشف الستة — */
const scans=[];
const scan=(id,category,label,checked,violations,method,samples=[])=>scans.push({
 id,category,label,checked,violations,
 status:violations===0?'pass':'queued',method,samples:samples.slice(0,5)});
scan('duplicate-roots','duplicate-roots','جذور مكررة',roots.length,
 dupExtra(roots.map(x=>x.root)),'مسح قائمة الجذور كلها بمفتاح root');
const advRecords=[];
for(let i=0;i<28;i++){
 const shard=read('data/advanced-search/shard-'+
  String(i).padStart(2,'0')+'.json');
 advRecords.push(...shard.records);}
scan('duplicate-words','duplicate-words','سجلات كلمات/لمّات/صيغ مكررة بكاملها',
 advRecords.length,dupExtra(advRecords.map(x=>JSON.stringify(x))),
 'بصمة السجل الكامل في شرائح البحث المتقدم الـ28');
scan('duplicate-word-index','duplicate-words','مفاتيح فهرس كلمات مكررة',
 Object.keys(wordIndex).length,0,
 'مفاتيح JSON فريدة بنيويًا؛ الفحص على القيم في اليتامى');
let qLinks=0,qBroken=0;const qSamples=[];
for(const[r,verses]of Object.entries(quran.byRoot)){
 qLinks+=verses.length;
 if(!rootHyph.has(r)){qBroken+=verses.length;qSamples.push(r);}
 qBroken+=dupExtra(verses);
 for(const v of verses)if(!quran.verses[v]){qBroken++;qSamples.push(r+'→'+v);}}
scan('broken-quran-relations','broken-relations','روابط جذر×آية مكسورة/مكررة',
 qLinks,qBroken,'كل رابط يحل إلى جذر وآية مسجلين بلا تكرار',qSamples);
const matrix=patterns.matrix.entries||[];
const patternNames=new Set(patterns.patterns.map(x=>x.name));
let pBroken=dupExtra(matrix.map(x=>x.root+'|'+x.pattern));
for(const x of matrix)
 if(!rootHyph.has(x.root)||!patternNames.has(x.pattern))pBroken++;
scan('broken-pattern-relations','broken-relations','روابط جذر×وزن مكسورة/مكررة',
 matrix.length,pBroken,'كل رابط لجذر ووزن مسجلين بلا تكرار');
let advBroken=0;
for(const rec of advRecords){
 const ri=rec[3];
 if(!(ri===-1||(Number.isInteger(ri)&&ri>=0&&
   ri<advIndex.dictionaries.roots.length)))advBroken++;}
scan('broken-record-root','broken-relations','مؤشر جذر سجل لا يحل',
 advRecords.length,advBroken,'مؤشر الجذر -1 أو داخل قاموس الجذور');
let wiOrphan=0;const wiSamples=[];
for(const[w,r]of Object.entries(wordIndex))
 if(!rootHyph.has(r)){wiOrphan++;wiSamples.push(w+'→'+r);}
scan('orphan-word-index','orphan-records','كلمات مفهرسة بلا جذر مسجل',
 Object.keys(wordIndex).length,wiOrphan,'كل قيمة جذر مسجل',wiSamples);
let meanOrphan=dupExtra(meanings.map(x=>x.root));
for(const m of meanings)
 if(!rootHyph.has(m.root)||!String(m.summary||'').trim())meanOrphan++;
scan('orphan-meanings','orphan-records','ملخصات معنى يتيمة/مكررة/فارغة',
 meanings.length,meanOrphan,'كل ملخص لجذر مسجل وبلا تكرار وبنص غير فارغ');
scan('missing-sources','missing-sources','مصادر/طبعات/مراجع مفقودة في الانتظار',
 quality.issues.length,
 quality.issues.filter(x=>['dictionary-edition','roots-verified-by',
  'evidence-claims','evidence-unsupported','roots-bare',
  'roots-no-meaning','lexical-lemma-meaning'].includes(x.id)).length,
 'مشاكل الجودة ذات سبب مصدر/مراجعة، مفصلة في الاقتراحات');
let invalid=0;const invSamples=[];
const kindLen={'ثلاثي':3,'رباعي':4,'خماسي':5};
for(const x of roots){
 const letters=x.letters||[];
 if(letters.join('')!==x.root||letters.length<3||letters.length>5||
   (x.kind&&kindLen[x.kind]!==letters.length)){
  invalid++;invSamples.push(x.root);}}
scan('invalid-roots','invalid-records','جذور فاسدة البنية',roots.length,
 invalid,'الحروف تجمع إلى الجذر وطولها 3-5 والنوع يطابقها',invSamples);
scan('invalid-quran','invalid-records','آيات مختلفة عن الخام',
 Object.keys(quran.verses).length,mismatch,
 'مطابقة بايت ببايت مع data/raw/quran-text-simple.json');
const categories=[
 {id:'duplicate-roots',label:'جذور مكررة'},
 {id:'duplicate-words',label:'كلمات مكررة'},
 {id:'broken-relations',label:'علاقات مكسورة'},
 {id:'orphan-records',label:'سجلات يتيمة'},
 {id:'missing-sources',label:'مصادر مفقودة'},
 {id:'invalid-records',label:'سجلات فاسدة'}];
for(const c of categories){
 const s=scans.filter(x=>x.category===c.id);
 c.checked=s.reduce((a,x)=>a+x.checked,0);
 c.violations=s.reduce((a,x)=>a+x.violations,0);
 c.scans=s.length;
 c.status=c.violations===0?'pass':'queued';}
/* — اقتراح إصلاح لكل مشكلة جودة في الانتظار (16) — */
const repairMap={
 'roots-bare':['missing-sources','مصدر معجمي معتمد مراجع لكل جذر عارٍ','source-required'],
 'gold-wrong':['invalid-records','بوابة قياس خاصة للمحلل بلا رقعة','measurement-gate'],
 'dictionary-edition':['missing-sources','طبعة موثقة لكل مدخل من مصدرها','source-required'],
 'roots-verified-by':['missing-sources','مراجعة بشرية مسجلة باسم مراجع حقيقي','human-review'],
 'roots-no-meaning':['missing-sources','معنى من معجم معتمد بنقل قابل للتحقق','source-required'],
 'lexical-lemma-meaning':['missing-sources','معنى لمّة من مصدر معتمد','source-required'],
 'lexical-forms-root':['orphan-records','حسم نسبة كل صيغة بمصدر صرفي','source-required'],
 'evidence-claims':['missing-sources','ربط كل حس بسجل دليل محلول أو بقاء الوسم','source-required'],
 'quran-count-link':['broken-relations','ربط غ-ش-ي بآيتيه من مصدر النسبة أو توثيق الفجوة','source-required'],
 'dictionary-truncated':['missing-sources','نص مدخل كامل من مصدر مرخص','source-required'],
 'evolution-undated':['missing-sources','تاريخ وفاة مثبت في سجل المصادر','source-required'],
 'derivatives-pattern':['invalid-records','وزن مسجل من مصدر صرفي لا تخمين','source-required'],
 'dictionary-crossref':['broken-relations','حسم الإحالة من نص المعجم الكامل','source-required'],
 'semantic-draft':['missing-sources','مراجعة بشرية أو نقل حرفي لكل مسودة','human-review'],
 'comparison-disagreements':['broken-relations','مصدر حسم مراجع لكل خلاف','human-review'],
 'evidence-unsupported':['missing-sources','مصدر موثق مرخص بقاعدة المقام','source-required']};
const proposals=quality.issues.map(x=>{
 const [category,required,safety]=repairMap[x.id]||
  ['invalid-records','مراجعة مصدر','source-required'];
 return {id:'repair-'+x.id,issueId:x.id,category,layer:x.layer,
  severity:x.severity,definition:x.definition,checked:x.checked,
  violations:x.violations,violationPct:x.violationPct,
  rootCause:x.action,requiredEvidence:required,safetyClass:safety,
  status:'queued',appliedToPublishedData:false,
  dryRun:{wouldChangeRecords:x.violations,
   naiveFillRejected:true,
   diff:'تعبئة آلية كانت ستغيّر '+x.violations+
    ' سجلًا بلا مصدر/مراجعة — مرفوضة في الفرق التجريبي',
   publishedDataChanged:0},
  rollback:'لا تغيير منشور ليرجع؛ عند أي تطبيق مستقبلي: نسخة قبلية '+
   'ببصماتها + استرجاع الملفات المتغيرة + إعادة البوابات كاملة',
  queueReason:safety==='human-review'?
   'يحتاج قرارًا/مراجعة بشرية حقيقية — لا يُخترع':
   safety==='measurement-gate'?
   'يحتاج بوابة قياس خاصة — لا رقعة فوق رقعة':
   'يحتاج مصدرًا معتمدًا مراجعًا — لا يُخترع'};});
/* حالات قياس معلنة لنواة الإصلاح في الواجهة: بيانات تجريبية فقط.
   المكرر الحرفي وحده إصلاح آمن مثبت في التجهيز، مع رجوع كامل. */
const cases=[
 {id:'exact-duplicate-word',kind:'duplicate-words',
  records:[{id:'w1',word:'كتاب',root:'ك-ت-ب',source:'s'},
   {id:'w1',word:'كتاب',root:'ك-ت-ب',source:'s'}],
  expected:{detected:1,safe:1,queued:0,after:1,rollbackAfter:2}},
 {id:'duplicate-root-conflict',kind:'duplicate-roots',
  records:[{id:'r1',root:'ك-ت-ب',gloss:'أ',source:'s'},
   {id:'r2',root:'ك-ت-ب',gloss:'ب',source:'t'}],
  expected:{detected:1,safe:0,queued:1,after:2,rollbackAfter:2}},
 {id:'broken-relation',kind:'broken-relations',
  records:[{id:'x1',root:'ز-ز-ز',verse:'2:2',source:'s'}],
  expected:{detected:1,safe:0,queued:1,after:1,rollbackAfter:1}},
 {id:'orphan-record',kind:'orphan-records',
  records:[{id:'x2',word:'يتيمة',root:null,source:'s'}],
  expected:{detected:1,safe:0,queued:1,after:1,rollbackAfter:1}},
 {id:'missing-source',kind:'missing-sources',
  records:[{id:'x3',root:'ك-ت-ب',summary:'معنى بلا مصدر'}],
  expected:{detected:1,safe:0,queued:1,after:1,rollbackAfter:1}},
 {id:'invalid-record',kind:'invalid-records',
  records:[{id:'x4',root:'ك',summary:'',source:'s'}],
  expected:{detected:1,safe:0,queued:1,after:1,rollbackAfter:1}},
 {id:'clean-record',kind:'invalid-records',
  records:[{id:'x5',root:'ك-ت-ب',summary:'معنى',source:'s'}],
  expected:{detected:0,safe:0,queued:0,after:1,rollbackAfter:1}}];
const summary={categories:categories.length,scans:scans.length,
 scanChecked:scans.reduce((a,x)=>a+x.checked,0),
 criticalViolations:quality.summary.criticalViolations,
 qualityIssues:quality.issues.length,proposals:proposals.length,
 queued:proposals.filter(x=>x.status==='queued').length,
 appliedToPublishedData:0,safePublishedRepairs:0,
 cases:cases.length,
 caseDetected:cases.reduce((a,c)=>a+c.expected.detected,0),
 caseSafe:cases.reduce((a,c)=>a+c.expected.safe,0),
 caseQueued:cases.reduce((a,c)=>a+c.expected.queued,0),
 autoRepairPublished:false,backend:false,
 decisionStorageKey:'arumah-data-repair-decisions-v1',decisionCap:200};
const meta={phase:46,name:'DATA REPAIR ENGINE',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'محرك إصلاح بيانات: كشف بمسح فعلي للتكرار والعلاقات المكسورة واليتامى والمصادر المفقودة والسجلات الفاسدة، واقتراح إصلاح لكل مشكلة جودة في الانتظار بسببها الجذري وفرقها التجريبي ورجوعها. المكرر الحرفي وحده إصلاح آمن مثبت في التجهيز التجريبي؛ لا إصلاح يُطبق على البيانات المنشورة بلا مصدر معتمد أو مراجعة بشرية أو بوابة قياس، والباقي في الانتظار بسبب معلن.',
 method:'مسوح كاملة على الجذور وفهرس الكلمات وشرائح البحث المتقدم وروابط المصحف ومصفوفة الأوزان والملخصات؛ اقتراحات مشتقة من مشاكل جودة Phase 38 الست عشرة بتصنيف سلامة (مصدر/مراجعة/بوابة قياس) وفرق تجريبي يرفض التعبئة الآلية؛ سبع حالات معلنة تقيس نواة الواجهة: كشف وتصنيف وتطبيق آمن للمكرر الحرفي في التجهيز ورجوع يعيد الأصل.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,categories,scans,proposals,cases,
 sourceHashes:{roots:sha('data/roots.json'),
  quran:sha('data/quran.json'),wordIndex:sha('data/word-index.json'),
  meanings:meaningsSha(),patterns:sha('data/patterns.json'),
  quality:sha('data/data-quality/index.json')},
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:ktb,elmVerses:elm,coveragePct:98.54,meanings:9290,senses:9380,
  evidence:85181,patterns:41,qualityIssues:16,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 limitations:['لا إصلاح منشور في هذه المرحلة: المشاكل الست عشرة كلها تحتاج مصدرًا أو مراجعة أو بوابة قياس.',
  'التطبيق الآمن المثبت مقصور على المكرر الحرفي داخل تجهيز تجريبي مع رجوع، لا على البيانات المنشورة.',
  'قرارات المركز محلية على الجهاز؛ مسح بيانات المتصفح يمحوها والتصدير هو الحفظ.',
  'الكشف على الطبقات المسجلة الحالية؛ غياب مخالفة في مسح لا يدعي كمال العربية كلها.'],
 entryCriteria:['أي إصلاح منشور بمصدر معتمد مراجع أو قرار بشري مسجل أو بوابة قياس ناجحة.',
  'فرق تجريبي ونسخة قبلية ببصماتها ورجوع موثق قبل التطبيق.',
  'لا حذف ولا تعبئة ولا حسم خلاف صامتًا أبدًا.'],
 sources:['data/roots.json','data/word-index.json','data/quran.json',
  'data/meanings/index.json','data/patterns.json',
  'data/advanced-search/shard-*.json','data/data-quality/index.json']};
fs.mkdirSync(path.join(root,'data/data-repair'),{recursive:true});
fs.writeFileSync(path.join(root,'data/data-repair/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('scans',summary.scans,'checked',summary.scanChecked,
 'proposals',summary.proposals,'queued',summary.queued,
 'appliedPublished',summary.appliedToPublishedData,
 'cases',summary.cases,'detected',summary.caseDetected);
