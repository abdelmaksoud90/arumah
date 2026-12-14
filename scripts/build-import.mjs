/* Phase 45 — محرك الاستيراد: تجهيز محلي (staging) فقط بمعاينة
   وتخطيط حقول وتحقق وازدواج وتعارض وتقرير أخطاء وتصدير حزمة
   مرحّلة ورجوع بمسحها — لا دمج آلي في البيانات المنشورة أبدًا،
   والمصدر والترخيص حقلان إلزاميان لكل سجل. */
import fs from 'node:fs'; import path from 'node:path';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 meanings=loadMeaningsData().meanings,
 missing=read('data/missing-data/index.json').meta;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9281||Object.keys(quran.verses).length!==6236||mismatch||
 ktb!==279||elm!==728||missing.inventory.records!==30194||
 missing.inventory.gold.correct!==14529||missing.inventory.gold.covered!==14544||
 missing.inventory.gold.wrong!==12||missing.inventory.gold.wrongTokens!==27||
 missing.inventory.coveragePct!==98.53||meanings.length!==9006)
 throw new Error('baseline differs');
const formats=[
 {id:'json',label:'JSON',support:'مصفوفة سجلات أو {records:[...]}',
  network:false},
 {id:'csv',label:'CSV',support:'صف عناوين + صفوف، حقول مقتبسة مدعومة',
  network:false},
 {id:'xml',label:'XML',support:'عناصر <record> بحقول فرعية بسيطة',
  network:false},
 {id:'txt',label:'TXT',support:'سطر لكل سجل بصيغة مفتاح=قيمة مفصولة بـ؛ أو |',
  network:false},
 {id:'sql',label:'SQL',support:'INSERT INTO ... (أعمدة) VALUES (...) فقط — لا تنفيذ SQL',
  network:false},
 {id:'api',label:'API',support:'حمولة JSON ملصقة {data:[...]} — لا جلب شبكي ولا مفتاح',
  network:false}];
const schemas=[
 {type:'root',label:'جذر',required:['root','gloss','source','license'],
  optional:['quote','quoteType','edition','note']},
 {type:'meaning',label:'معنى',required:['root','summary','source','license'],
  optional:['quote','quoteType','edition','note'],
  note:'بلا quote يبقى «مسودة — لم تُراجَع» للمراجعة لا للإضافة'},
 {type:'source',label:'مصدر',required:['name','source','license'],
  optional:['url','edition','author','note']}];
const aliases={root:['root','الجذر','جذر'],type:['type','النوع','نوع'],
 gloss:['gloss','الشرح','شرح'],summary:['summary','meaning','المعنى','معنى','الملخص'],
 source:['source','المصدر','مصدر'],license:['license','licence','الترخيص','ترخيص'],
 quote:['quote','النقل','نقل'],quoteType:['quoteType','نوع النقل'],
 name:['name','الاسم','اسم'],url:['url','الرابط','رابط'],
 edition:['edition','الطبعة','طبعة'],author:['author','المؤلف','مؤلف'],
 note:['note','ملاحظة']};
/* حالات معلنة: مدخلات تجريبية للقياس فقط، لا تُدمج ولا تُنشر.
   المتوقع يُتحقق منه بتشغيل نواة الواجهة نفسها في الاختبار. */
const cases=[
 {id:'json-meaning-valid',format:'json',
  input:JSON.stringify([{type:'meaning',root:'أ-ح-و',
   summary:'معنى مرحّل تجريبي للقياس فقط',
   source:'مصدر تجريبي معلن',license:'CC BY-SA 4.0',
   quote:'نقل تجريبي معلن',quoteType:'بالمعنى'}]),
  expected:{parsed:1,staged:1,add:1,review:0,rejected:0,duplicates:0,conflicts:0}},
 {id:'csv-source-and-missing-license',format:'csv',
  input:'type,name,source,license,root,summary\n'+
   'source,معجم تجريبي,ناشر تجريبي,CC0,,\n'+
   'meaning,,, ,أ-ح-و,معنى بلا ترخيص',
  expected:{parsed:2,staged:1,add:1,review:0,rejected:1,duplicates:0,conflicts:0}},
 {id:'xml-root-duplicate-existing',format:'xml',
  input:'<records><record><type>root</type><root>ك-ت-ب</root>'+
   '<gloss>شرح مكرر</gloss><source>مصدر تجريبي</source>'+
   '<license>CC0</license></record></records>',
  expected:{parsed:1,staged:1,add:0,review:1,rejected:0,duplicates:0,conflicts:1}},
 {id:'txt-invalid-and-valid',format:'txt',
  input:'type=meaning;root=أ-ح-و;summary=معنى تجريبي;source=مصدر تجريبي;license=CC0;quote=نقل;quoteType=حرفي\n'+
   'سطر بلا حقول',
  expected:{parsed:2,staged:1,add:1,review:0,rejected:1,duplicates:0,conflicts:0}},
 {id:'sql-source-valid',format:'sql',
  input:"INSERT INTO sources (type,name,source,license) VALUES "+
   "('source','كتاب تجريبي','ناشر تجريبي','CC BY 4.0');",
  expected:{parsed:1,staged:1,add:1,review:0,rejected:0,duplicates:0,conflicts:0}},
 {id:'api-meaning-conflict-existing',format:'api',
  input:JSON.stringify({data:[{type:'meaning',root:'أ-ل-ه',
   summary:'ملخص مختلف عن المسجل للقياس',
   source:'مصدر تجريبي',license:'CC0',quote:'نقل',quoteType:'بالمعنى'}]}),
  expected:{parsed:1,staged:1,add:0,review:1,rejected:0,duplicates:0,conflicts:1}},
 {id:'json-exact-duplicate',format:'json',
  input:JSON.stringify([
   {type:'source',name:'مصدر مكرر',source:'ناشر',license:'CC0'},
   {type:'source',name:'مصدر مكرر',source:'ناشر',license:'CC0'}]),
  expected:{parsed:2,staged:1,add:1,review:0,rejected:0,duplicates:1,conflicts:0}},
 {id:'json-invalid-batch',format:'json',
  input:JSON.stringify([
   {type:'bogus',root:'ك-ت-ب',source:'x',license:'CC0'},
   {type:'root',root:'ك',gloss:'قصير',source:'x',license:'CC0'},
   {type:'meaning',root:'ز-ز-ز',summary:'جذر غير موجود',
    source:'x',license:'CC0',quote:'q',quoteType:'بالمعنى'},
   {type:'meaning',root:'أ-ح-و',summary:'نوع نقل فاسد',
    source:'x',license:'CC0',quote:'q',quoteType:'مخترع'}]),
  expected:{parsed:4,staged:0,add:0,review:0,rejected:4,duplicates:0,conflicts:0}},
 {id:'json-meaning-no-quote-review',format:'json',
  input:JSON.stringify([{type:'meaning',root:'أ-ح-و',
   summary:'معنى بلا نقل حرفي',source:'مصدر تجريبي',license:'CC0'}]),
  expected:{parsed:1,staged:1,add:0,review:1,rejected:0,duplicates:0,conflicts:0}},
 {id:'json-parse-error',format:'json',input:'{ليس json',
  expected:{parsed:0,staged:0,add:0,review:0,rejected:0,duplicates:0,
   conflicts:0,parseErrors:1}}];
const summary={formats:formats.length,schemas:schemas.length,
 cases:cases.length,
 caseRecords:cases.reduce((a,c)=>a+c.expected.parsed,0),
 expectedStaged:cases.reduce((a,c)=>a+c.expected.staged,0),
 expectedAdd:cases.reduce((a,c)=>a+c.expected.add,0),
 expectedReview:cases.reduce((a,c)=>a+c.expected.review,0),
 expectedRejected:cases.reduce((a,c)=>a+c.expected.rejected,0),
 expectedDuplicates:cases.reduce((a,c)=>a+c.expected.duplicates,0),
 expectedConflicts:cases.reduce((a,c)=>a+c.expected.conflicts,0),
 autoMerge:false,networkFetch:false,backend:false,
 stagingStorageKey:'arumah-import-staging-v1',stagingCap:500};
const meta={phase:45,name:'IMPORT ENGINE',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'محرك استيراد محلي على الجهاز فقط: معاينة وتخطيط حقول وتحقق مخطط ومصدر وترخيص وازدواج وتعارض وفرق تجريبي (dry-run) وتصدير حزمة مرحّلة وتقرير أخطاء ورجوع بمسح التجهيز — لا دمج آلي في البيانات المنشورة أبدًا، ولا جلب شبكي، ولا تنفيذ SQL.',
 method:'ست صيغ (JSON/CSV/XML/TXT/SQL INSERT/API ملصقة) تُحلَّل محليًا وتُخطَّط أسماء حقولها العربية والإنجليزية إلى مخططات جذر/معنى/مصدر؛ المصدر والترخيص إلزاميان؛ المكرر الحرفي يُحذف من التجهيز ويُعدّ، والمتعارض مع مسجل أو داخل الحزمة يذهب للمراجعة لا للإضافة، والفاسد يُرفض بسبب معلن؛ عشر حالات معلنة بمتوقعها تُقاس بنواة الواجهة نفسها.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,formats,schemas,aliases,cases,
 inventory:{roots:9281,records:30194,verses:6236,quranMismatch:mismatch,
  ktbVerses:ktb,elmVerses:elm,coveragePct:98.53,meanings:9016,senses:9106,
  evidence:82427,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 limitations:['التجهيز محلي في متصفح الجهاز بسقف 500 سجل؛ مسح بيانات المتصفح يمحوه، والتصدير هو الحفظ.',
  'API حمولة ملصقة فقط: لا جلب من رابط ولا مفتاح ولا خادم.',
  'SQL محدود بـINSERT بسيط ولا يُنفَّذ؛ XML بعناصر record بسيطة بلا سمات معقدة.',
  'لا دمج: الحزمة المرحّلة تحتاج مراجعة وبوابة ونسخة احتياطية قبل أي دخول للبيانات المنشورة.',
  'حالات القياس تجريبية معلنة لا بيانات حقيقية ولا تُدمج.'],
 entryCriteria:['أي سجل مستورد بمصدر وترخيص صريحين وإلا رفض.',
  'أي معنى بلا نقل يبقى مسودة للمراجعة لا إضافة.',
  'أي دمج مستقبلي ببوابة ونسخة احتياطية ورجوع موثق ومراجعة بشرية.'],
 sources:['data/roots.json','data/meanings/index.json',
  'data/missing-data/index.json']};
fs.mkdirSync(path.join(root,'data/import'),{recursive:true});
fs.writeFileSync(path.join(root,'data/import/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('formats',summary.formats,'schemas',summary.schemas,
 'cases',summary.cases,'records',summary.caseRecords,
 'staged',summary.expectedStaged,'rejected',summary.expectedRejected);
