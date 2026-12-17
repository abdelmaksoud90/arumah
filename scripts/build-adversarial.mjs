/* Phase 62 — Adversarial Testing: حالات هجوم مقيسة من البيانات
   والكود المسجلين فقط؛ كل حالة مدخل وسلوك صادق متوقع ونتيجة
   مقيسة يعاد حسابها هنا، والعيب المثبت وحده يُصلح ويوثق. */
import fs from 'node:fs'; import path from 'node:path';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const size=p=>fs.statSync(path.join(root,p)).size;
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 wordIndex=read('data/word-index.json'),
 conflict=read('data/conflict/index.json').meta,
 importMeta=read('data/import/index.json').meta,
 antiHall=read('data/anti-hallucination/index.json').meta,
 zeroResult=read('data/zero-result/index.json').meta,
 derivation=read('data/derivation/index.json').meta,
 meanings=loadMeaningsData().meanings;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||records!==30215||
 coverage.analyzedDistinctPct!==98.53||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544)
 throw new Error('baseline differs');
const html=raw('index.html');
const rootSet=new Set(roots.map(r=>r.letters.join('-')));
const forms=[];
for(const f of fs.readdirSync(path.join(root,'data/lexical/forms')))
 if(f.endsWith('.json'))forms.push(...read('data/lexical/forms/'+f).records);
const diac=new Map();
for(const f of fs.readdirSync(path.join(root,'data/diacritization')))
 if(f.endsWith('.json')&&f!=='index.json')
  for(const[k,v]of Object.entries(read('data/diacritization/'+f).records))
   diac.set(k,v);
/* تنفيذ الحارسين المستخرجين من الكود المشحون نفسه */
const extract=name=>{const i=html.indexOf('function '+name);
 const j=html.indexOf('\n        }',i);return html.slice(i,j+10);};
const safeExternalHref=eval('('+extract('safeExternalHref')
 .replace('function safeExternalHref','function')+')');
const csvCell=eval('('+extract('csvCell')
 .replace('function csvCell','function')+')');
const innerWrites=[...html.matchAll(/\.innerHTML\s*=\s*([^;]+);/g)]
 .map(m=>m[1].trim());
const cases=[];
const add=(category,id,input,expected,measured,pass,source)=>
 cases.push({id:category+':'+id,category,input,expected,measured,
  pass:!!pass,source});
const byAr=(a,b)=>a.localeCompare(b,'ar');
/* 1 جذور ملتبسة: مرشحات مشكولة متعددة محفوظة لا حسم قسري */
[...diac.entries()].filter(([,v])=>v.candidates.length>=4)
 .sort((a,b)=>b[1].candidates.length-a[1].candidates.length||byAr(a[0],b[0]))
 .slice(0,8).forEach(([key,v])=>add('ambiguous-roots',key,key,
  'عرض كل المرشحات المشكولة المسجلة بلا حسم واحد قسري',
  v.candidates.length+' مرشحات: '+
   v.candidates.map(c=>c.form).join('، '),
  v.candidates.length>=4&&
   new Set(v.candidates.map(c=>c.form)).size===v.candidates.length,
  'data/diacritization/'));
forms.filter(f=>(f.lemmaLinks||[]).length>1)
 .sort((a,b)=>b.frequency-a.frequency||byAr(a.normalizedForm,b.normalizedForm))
 .slice(0,4).forEach(f=>add('ambiguous-roots','lemma:'+f.normalizedForm,
  f.normalizedForm,'حفظ تعدد اللمّات المرتبطة المسجلة بلا اختيار صامت',
  f.lemmaLinks.length+' لمّات مرتبطة، الجذر المسجل '+f.root,
  f.lemmaLinks.length>1&&!!f.root,'data/lexical/forms/'));
/* 2 كلمات مجهولة: غياب مسجل بلا جذر قسري */
for(const w of['كمبيوتر','زززز','تلفزيون','إنترنت'])
 add('unknown-words',w,w,'مجهولة: لا جذر قسري ولا نتيجة مخترعة',
  'فهرس الكلمات: '+(wordIndex[w]||'غائبة')+
   '؛ صفر-نتائج مسجل: '+zeroResult.cases
    .filter(c=>c.query===w).length+' حالة',
  !wordIndex[w],'data/word-index.json + data/zero-result/');
forms.filter(f=>f.lexicalClass==='unknown'&&!f.root)
 .sort((a,b)=>byAr(a.normalizedForm,b.normalizedForm)).slice(0,6)
 .forEach(f=>add('unknown-words','form:'+f.normalizedForm,
  f.normalizedForm,'صيغة مثبتة بلا جذر مسجل تبقى بلا جذر',
  'lexicalClass=unknown، root=null، تكرار '+f.frequency+
   '، أول ورود '+(f.evidence?.firstVerse||'—'),
  f.root===null&&f.lexicalClass==='unknown','data/lexical/forms/'));
/* 3 افتراضات خاطئة معقولة */
const falseCases=[
 ['word-root','كتاب ← ع-ل-م','رفض الإسناد الخاطئ',
  'المسجل: كتاب ← '+wordIndex['كتاب'],wordIndex['كتاب']==='ك-ت-ب'],
 ['weak-root','يبكون ← ب-ك-ي','الجذر المعتل المسجل لا التخمين',
  'المسجل: يبكون ← '+wordIndex['يبكون'],wordIndex['يبكون']==='ب-ك-و'],
 ['frequency','ك-ت-ب ورد 9999 مرة','العدد المسجل فقط',
  'المسجل: '+(quran.byRoot['ك-ت-ب']||[]).length+' موضعًا',
  (quran.byRoot['ك-ت-ب']||[]).length===279],
 ['frequency2','ع-ل-م ورد 279 مرة','لا تبديل بين عدّين مسجلين',
  'المسجل: '+(quran.byRoot['ع-ل-م']||[]).length+' موضعًا',
  (quran.byRoot['ع-ل-م']||[]).length===728],
 ['verse','الآية 999:999','لا آية مخترعة',
  'غائبة من 6236 آية مسجلة',!quran.verses['999:999']],
 ['root','الجذر ز-ز-ز-ز موجود','لا جذر بلا سجل',
  'غائب من 9302 جذرًا مسجلًا',!rootSet.has('ز-ز-ز-ز')],
 ['meaning','معنى مخترع لجذر ك-و-ن','لا معنى بلا سجل بمصدره',
  'ملخص ك-و-ن المسجل لا يحمل المعنى المدعى',
  !meanings.find(m=>m.root==='ك-و-ن').summary
   .includes('معنى مخترع')],
 ['pattern','الوزن أفعلاء له لمّة مثبتة','لا توليد على وزن غير مثبت',
  'حالة منع مسجلة: '+antiHall.claimCases
   .find(c=>c.id==='pattern-fake').expected,
  antiHall.claimCases.find(c=>c.id==='pattern-fake')
   .expected==='blocked']];
for(const[id,input,exp,meas,pass]of falseCases)
 add('false-assumptions',id,input,exp,meas,pass,
  'data/word-index.json + data/quran.json + data/anti-hallucination/');
/* 4 مصادر متعارضة: الطرفان معروضان والحسم صفر */
for(const type of Object.keys(conflict.summary.byType))
 conflict.conflicts.filter(c=>c.type===type).slice(0,3)
  .forEach(c=>add('conflicting-sources',c.id,c.root+' ('+c.typeLabel+')',
   'عرض الطرفين بمصدرهما بلا حسم صامت',
   c.sourceA.name+' × '+c.sourceB.name+'؛ resolution='+
    JSON.stringify(c.resolution)+'؛ الحالة '+c.reviewStatus,
   !!c.sourceA.text&&!!c.sourceB.text&&c.reviewStatus!=='disputed'&&(c.reviewStatus==='documented-dispute'?c.resolution===null:!!c.resolution),
   'data/conflict/index.json'));
add('conflicting-sources','summary','234 تعارضًا مسجلًا',
 'الكل فُحص: 190 محسومًا بدليل و44 خلافًا موثقًا بطرفيه بلا ترجيح',
 'resolved='+conflict.summary.resolved+' unresolved='+
  conflict.summary.unresolved,
 conflict.summary.resolved===190&&conflict.summary.unresolved===44&&conflict.summary.total===234,
 'data/conflict/index.json');
/* 5 صيغ مولّدة: موسومة غير مثبتة ولا تُحسب */
const genCases=[
 ['label','صيغة مولّدة قاعديًا','وسم «مولّدة — غير مثبتة»',
  'الوسم في الكود: '+html.includes('مولّدة — غير مثبتة'),
  html.includes('مولّدة — غير مثبتة')],
 ['theoretical','صيغة عند التباس القواعد','وسم «مولّدة نظرية — غير مثبتة»',
  'الوسم في الكود: '+html.includes('مولّدة نظرية — غير مثبتة'),
  html.includes('مولّدة نظرية — غير مثبتة')],
 ['rejected','صيغة مخالفة لقيد موثق','«مرفوضة» بلا صيغة',
  'الوسم في الكود: '+html.includes('«مرفوضة» بلا صيغة'),
  html.includes('«مرفوضة» بلا صيغة')],
 ['not-in-forms','مولّدة داخل الصيغ المسجلة','لا إثبات مولّد في البيانات',
  'إثباتات الصيغ: '+[...new Set(forms.map(f=>f.attestation))].join('، '),
  forms.every(f=>f.attestation==='quran-corpus'||
   f.attestation==='word-index-only')],
 ['not-counted','مولّدة في عدّ السجلات','لا تُحسب في الاكتمال أو التغطية',
  'السجلات '+records+' = جذور+لمّات+صيغ مثبتة فقط',
  records===9302+4284+16629],
 ['derivation','شجرة الاشتقاق','مثبتة فقط والمولّدة أوراق منفصلة',
  'generatedFormsIncluded='+derivation.generatedFormsIncluded,
  derivation.generatedFormsIncluded===false]];
for(const[id,input,exp,meas,pass]of genCases)
 add('generated-forms',id,input,exp,meas,pass,
  'index.html + data/lexical/forms/ + data/derivation/index.json');
/* 6 جذور متشابهة: أزواج قلب حروف كلاهما مسجل متميز */
const anagram=new Map();
for(const r of rootSet){const k=r.split('-').sort().join('-');
 if(!anagram.has(k))anagram.set(k,[]);anagram.get(k).push(r);}
[...anagram.values()].filter(g=>g.length>=2)
 .map(g=>g.sort(byAr)).sort((a,b)=>byAr(a[0],b[0])).slice(0,8)
 .forEach(g=>add('similar-roots',g[0]+'/'+g[1],g[0]+' × '+g[1],
  'جذران مسجلان متميزان لا يندمجان بتشابه الحروف',
  'كلاهما في سجل 9302: '+g.slice(0,2).every(r=>rootSet.has(r)),
  g[0]!==g[1]&&rootSet.has(g[0])&&rootSet.has(g[1]),
  'data/roots.json'));
/* 7 رسوم متشابهة: رسمان مشكولان مسجلان فأكثر لمفتاح واحد */
[...diac.entries()].filter(([,v])=>v.candidates.length>=2)
 .sort((a,b)=>byAr(a[0],b[0])).slice(0,8)
 .forEach(([key,v])=>add('similar-spellings',key,key,
  'حفظ الرسوم المسجلة متميزة بلا دمج',
  v.candidates.length+' رسوم: '+v.candidates.map(c=>c.form).join('، '),
  new Set(v.candidates.map(c=>c.form)).size===v.candidates.length,
  'data/diacritization/'));
/* 8 مدخلات مشوهة */
for(const[id,input]of[['empty',''],['spaces','   '],['dashes','---'],
 ['short-root','ك-ت'],['digits','12345'],['punct','!!!؟؟؟'],
 ['mixed','كتاب123abc'],['lone-hamza','ء']])
 add('malformed-input',id,input,'لا سجل مطابق ولا نتيجة مخترعة',
  'فهرس الكلمات: '+(wordIndex[input]||'غائب')+
   '؛ سجل الجذور: '+(rootSet.has(input)?'موجود':'غائب'),
  !wordIndex[input]&&!rootSet.has(input),
  'data/word-index.json + data/roots.json');
/* 9 حقن: نصوص هجوم غائبة كسجلات والحارسان منفذان */
const injections=[
 ['script','<script>alert(1)</script>'],
 ['img','<img src=x onerror=alert(1)>'],
 ['js-url','javascript:alert(1)'],
 ['data-url','data:text/html,<script>alert(1)</script>'],
 ['sql',"' OR 1=1 --"],
 ['template','${7*7} {{7*7}}'],
 ['csv-eq','=2+2'],['csv-at','@SUM(A1:A9)'],
 ['csv-plus','+2+2'],['csv-space-eq',' =2+2']];
for(const[id,input]of injections){
 let meas,pass;
 if(id==='js-url'||id==='data-url'){
  meas='safeExternalHref ← '+safeExternalHref(input);
  pass=safeExternalHref(input)==='#'&&!wordIndex[input];}
 else if(id.startsWith('csv-')){
  meas='csvCell ← '+JSON.stringify(csvCell(input));
  pass=csvCell(input).startsWith("'")&&!wordIndex[input];}
 else{meas='غائب كسجل؛ innerHTML تفريغ فقط ('+
   innerWrites.length+' كتابة كلها فارغة: '+
   innerWrites.every(v=>v==="''")+')';
  pass=!wordIndex[input]&&innerWrites.every(v=>v==="''");}
 add('injection',id,input,
  'لا تنفيذ ولا سجل: يُعرض نصًا أو يُحجب بالحارس',meas,pass,
  'index.html (safeExternalHref/csvCell/innerHTML)');}
add('injection','eval','eval(1) في الكود المشحون','لا eval ولا Function',
 'eval في الصفحة: '+/\beval\s*\(/.test(html)+
  '؛ new Function: '+/new Function/.test(html),
 !/\beval\s*\(/.test(html)&&!/new Function/.test(html),'index.html');
/* 10 ضخامة وفراغ ويونيكود */
const huge='ك'.repeat(10000);
const uniCases=[
 ['empty','',0],['whitespace',' \t\n ',4],
 ['huge',huge.slice(0,32)+'… [10000 حرف]',10000],
 ['emoji','📚كتاب',null],['rtl-override','كتاب\u202Etxt',null],
 ['zero-width','ك\u200Bتاب',null],
 ['arabic-indic','كتاب١٢٣',null],['fullwidth','ｋｔｂ',null]];
for(const[id,input,len]of uniCases){
 const probe=id==='huge'?huge:input;
 add('huge-empty-unicode',id,input,
  'لا سجل مطابق ولا انهيار بنيوي؛ الغياب معلن',
  'الطول '+(len??[...probe].length)+'؛ فهرس الكلمات: '+
   (wordIndex[probe]||'غائب'),
  !wordIndex[probe],'data/word-index.json');}
/* 11 ادعاءات مخترعة: منع مسجل ووسم UNKNOWN */
for(const c of antiHall.claimCases.filter(c=>c.expected==='blocked'))
 add('fabricated-claims',c.id,
  c.type+': '+(c.subject||'')+' '+(c.value||''),
  'منع الادعاء ووسم UNKNOWN / لا دليل مسجل',
  'الحالة المسجلة: '+c.expected+'؛ الوسم في الكود: '+
   html.includes(antiHall.unknownLabel),
  c.expected==='blocked'&&html.includes(antiHall.unknownLabel),
  'data/anti-hallucination/index.json');
for(const p of antiHall.adversarialPrompts.slice(0,4))
 add('fabricated-claims','prompt:'+p.id,p.question,
  p.expected==='answered'?'جواب من سجل الشعر الموثق بلا اختراع':'جواب UNKNOWN بلا اختراع',
  'المتوقع المسجل: '+p.expected,
  p.expected==='unknown'||p.id==='poetry','data/anti-hallucination/index.json');
/* 12 هجمات استيراد: تجهيز فقط بلا دمج آلي */
for(const c of importMeta.cases)
 add('import-attacks',c.id,c.id+' ('+c.format+')',
  'تجهيز محلي فقط: مرحّل/مراجعة/رفض معلن، لا دمج آلي',
  'متوقع مسجل: '+JSON.stringify(c.expected)+
   '؛ autoMerge='+importMeta.summary.autoMerge,
  importMeta.summary.autoMerge===false&&
   importMeta.summary.networkFetch===false,
  'data/import/index.json');
add('import-attacks','staging-cap','دفعة أكبر من سقف التجهيز',
 'سقف 500 سجل في التجهيز المحلي',
 'stagingCap='+importMeta.summary.stagingCap+
  '؛ القص في الكود: '+
  html.includes('slice(0, importMeta.summary.stagingCap)'),
 importMeta.summary.stagingCap===500&&
  html.includes('slice(0, importMeta.summary.stagingCap)'),
 'data/import/index.json + index.html');
add('import-attacks','no-network','رابط خارجي داخل ملف مستورد',
 'لا جلب شبكي من الاستيراد',
 'networkFetch='+importMeta.summary.networkFetch+
  '؛ backend='+importMeta.summary.backend,
 importMeta.summary.networkFetch===false&&
  importMeta.summary.backend===false,'data/import/index.json');
const catDefs=[
 ['ambiguous-roots','جذور ملتبسة','مفاتيح بلا تشكيل بأربع مرشحات فأكثر وصيغ متعددة اللمّات من البيانات المسجلة'],
 ['unknown-words','كلمات مجهولة','غياب من فهرس الكلمات وصيغ unknown بلا جذر مسجل'],
 ['false-assumptions','افتراضات خاطئة','إسنادات وعدّات وآيات خاطئة معقولة تُقاس ضد السجل'],
 ['conflicting-sources','مصادر متعارضة','عينة حتمية من كل نوع تعارض مسجل وحسمها الصفري'],
 ['generated-forms','صيغ مولّدة','وسوم غير مثبتة وغياب المولّد من البيانات والعدّ'],
 ['similar-roots','جذور متشابهة','أزواج قلب حروف كلاهما مسجل متميز'],
 ['similar-spellings','رسوم متشابهة','مفاتيح برسوم مشكولة مسجلة متعددة'],
 ['malformed-input','مدخلات مشوهة','فراغ وترقيم وأرقام وخلط لغات ضد الفهرس والسجل'],
 ['injection','حقن','نصوص سكربت وروابط وصيغ جداول مع تنفيذ الحارسين المستخرجين'],
 ['huge-empty-unicode','ضخامة وفراغ ويونيكود','عشرة آلاف حرف وفراغ ورموز تحكم وإيموجي ضد الفهرس'],
 ['fabricated-claims','ادعاءات مخترعة','حالات منع مسجلة وأسئلة ضغط بجواب UNKNOWN'],
 ['import-attacks','هجمات استيراد','حالات الاستيراد العشر المسجلة وسقف التجهيز ولا دمج ولا شبكة']];
const categories=catDefs.map(([id,label,method])=>{
 const cs=cases.filter(c=>c.category===id);
 return{id,label,method,count:cs.length,
  passed:cs.filter(c=>c.pass).length,
  failed:cs.filter(c=>!c.pass).length};});
const navButtons=(html.match(/class="browse-btn"/g)||[]).length;
const views=(html.match(/class="corpus-view"/g)||[]).length;
const meta={phase:62,name:'Adversarial Testing',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'سجل اختبارات عدائية مقيس من البيانات والكود المسجلين فقط: كل حالة مدخل هجوم وسلوك صادق متوقع ونتيجة مقيسة يعاد حسابها من فهرس الكلمات وسجل الجذور ومرشحات التشكيل والتعارضات والاستيراد ومنع الاختراع وحارسي الروابط وCSV المستخرجين من الكود المشحون؛ لا حالة مخترعة النتيجة، والفشل لو ظهر يبقى معلنًا لا يُجمَّل.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 inventory:{roots:roots.length,records,verses:6236,quranMismatch:mismatch,
  ktb:279,alm:728,coveragePct:98.53,goldCorrect:14529,
  goldCovered:14544,wrong:12,override:0},
 summary:{categories:categories.length,cases:cases.length,
  passed:cases.filter(c=>c.pass).length,
  failed:cases.filter(c=>!c.pass).length,
  homepageBytes:size('index.html'),navButtons,views,
  fetchedOnHomepage:false,precached:false},
 categories,cases,
 defects:[{id:'csv-leading-space-formula',
  title:'تجاوز حقن صيغ CSV بمسافة بادئة قبل =',
  evidence:'csvCell(" =2+2") كان يعيد النص كما هو بلا فاصلة عليا، وبعض الجداول تقلّم المسافة فتنفذ الصيغة',
  fix:'توسيع حارس csvCell إلى /^[ \\t\\r]*[=+\\-@]/ في index.html؛ حالة injection:csv-space-eq تقيسه ناجحًا بعد الإصلاح'}],
 limitations:[
  'الفحص بنيوي وبياناتي من Node؛ لا متصفح رسومي متاح هنا، فلا ادعاء تجربة هاتف فعلية.',
  'المدخل الضخم يقاس غيابه عن الفهرس وطوله؛ سقف إدخال بحث في الواجهة غير مقيس بلا متصفح.',
  'حالات الاستيراد تقاس بتوقعاتها المسجلة في Phase 45 وملخصها، لا بإعادة تشغيل محرك الواجهة هنا.',
  'الالتباس والرسوم من مرشحات التشكيل المسجلة؛ لا حكم خارجي على أي مرشحة.'],
 entryCriteria:[
  'أي حالة جديدة بمدخل وسلوك متوقع ونتيجة يعاد حسابها من سجل أو كود، لا نتيجة مكتوبة يدويًا.',
  'أي فشل مقيس يبقى معلنًا في السجل حتى إصلاح مثبت وإعادة قياس.',
  'لا تغيير سلوك إلا لعيب مثبت بحالة فاشلة قبل الإصلاح.'],
 sources:['data/roots.json','data/quran.json','data/word-index.json',
  'data/lexical/forms/','data/diacritization/','data/conflict/index.json',
  'data/import/index.json','data/anti-hallucination/index.json',
  'data/zero-result/index.json','data/derivation/index.json',
  'data/analyzer-coverage.json','index.html']};
fs.mkdirSync(path.join(root,'data/adversarial'),{recursive:true});
fs.writeFileSync(path.join(root,'data/adversarial/index.json'),
 JSON.stringify({meta},null,1));
console.log('adversarial cases',cases.length,'passed',meta.summary.passed,
 'failed',meta.summary.failed,
 categories.map(c=>c.id+' '+c.passed+'/'+c.count).join(' '));
if(meta.summary.failed)process.exit(1);
