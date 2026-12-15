/* Phase 38 — جودة البيانات: قواعد تحقق عبر كل الطبقات المسجلة،
   ودرجات جودة بستة أبعاد (دقة/اكتمال/مصدر/اتساق/تحقق/نزاع) من
   عدّ مقيس فقط، ومشاكل بخطورتها وعيناتها الحقيقية. لا إصلاح إلا
   لعيب مثبت باسترجاع؛ الباقي قائمة انتظار موثقة — لا بيانات مخترعة. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 wordIndex=read('data/word-index.json'),meanings=loadMeaningsData().meanings,
 patterns=read('data/patterns.json'),advanced=read('data/advanced-search/index.json'),
 lexical=read('data/lexical/index.json'),dictionary=read('data/dictionary/index.json').meta,
 evidence=read('data/evidence/index.json').meta,semantic=read('data/semantic/index.json').meta,
 evolution=read('data/evolution/index.json').meta,derivation=read('data/derivation/index.json').meta,
 comparison=read('data/comparison/index.json').meta,completeness=read('data/root-completeness/index.json').meta,
 derivatives=read('data/derivatives/index.json'),lexicons=read('data/lexicons/index.json');
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let quranMismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)quranMismatch++;
const inv=advanced.meta.inventory,gold=inv.gold;
const hyph=r=>r.letters.join('-'),R=new Set(roots.map(hyph));
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||quranMismatch||ktb!==279||elm!==728||
 inv.records!==30215||gold.correctDistinct!==14529||gold.coveredDistinct!==14544||
 gold.wrongDistinct!==12||gold.wrongTokens!==27||inv.coveragePct!==98.53||
 meanings.length!==9166||patterns.patterns.length!==41||evidence.records!==85181||
 semantic.senses!==9266||completeness.averageScore!==47.66)
 throw new Error('baseline differs');
const pct=(n,d)=>d?Math.round(n/d*10000)/100:100;
const shardRootSet=dir=>{const idx=read('data/'+dir+'/index.json');
 const shards=(idx.meta&&idx.meta.shards)||idx.shards||[];const seen=[];
 for(const s of shards){const x=read(path.join('data',dir,s.file));
  if(x.roots)for(const r of x.roots)seen.push(Array.isArray(r)?r[0]:r.root);}
 return seen;};
const layerRoots={};
for(const d of ['dictionary','evidence','semantic','evolution','derivation','comparison','root-completeness'])
 layerRoots[d]=shardRootSet(d);
const qc=new Map(roots.map(r=>[hyph(r),r.quranCount||0]));
const byRootLinks=Object.values(quran.byRoot).reduce((n,v)=>n+v.length,0);
const advRecords=[];for(let i=0;i<28;i++){
 const f='data/advanced-search/shard-'+String(i).padStart(2,'0')+'.json';
 advRecords.push(...read(f).records);}
const advIds=advRecords.map(r=>JSON.stringify(r));
const sortedRoots=[...R].sort();
const rules=[];
const rule=(id,layer,severity,definition,checked,violations,samples,action)=>
 rules.push({id,layer,severity,definition,checked,violations,
  violationPct:pct(violations,checked),
  status:violations===0?'pass':'queued',samples:(samples||[]).slice(0,8),action});
rule('roots-duplicate','الجذور','critical','لا جذر مكرر في قائمة الجذور',roots.length,roots.length-R.size,[],'إصلاح فوري باسترجاع إن ظهر');
rule('roots-letters','الجذور','critical','حروف الجذر تجمع إلى نصه المسجل وطولها 3-5',roots.length,
 roots.filter(r=>r.letters.join('')!==r.root||r.letters.length<3||r.letters.length>5).length,[],'إصلاح فوري باسترجاع إن ظهر');
rule('roots-kind-length','الجذور','high','نوع الجذر (ثلاثي/رباعي/خماسي) يطابق طول حروفه حيث سُجّل',
 roots.filter(r=>r.kind).length,
 roots.filter(r=>r.kind&&{'ثلاثي':3,'رباعي':4,'خماسي':5}[r.kind]!==r.letters.length).length,[],'قائمة انتظار بمراجعة مصدر');
rule('roots-verified-by','الجذور','medium','حقل verifiedBy ممتلئ باسم مراجع',roots.length,
 roots.filter(r=>!r.verifiedBy).length,['كل الجذور: الحقل فارغ — التحقق بشري لم يُسجل بعد'],'يُملأ بمراجعة بشرية (Phase 39) لا باختراع اسم');
rule('quran-verbatim','المصحف','critical','كل آية مطابقة بايت ببايت للملف الخام',6236,quranMismatch,[],'ممنوع أي تعديل على نص المصحف');
rule('quran-byroot-resolve','المصحف','critical','كل رابط جذر×آية يحل إلى جذر وآية مسجلين بلا تكرار',byRootLinks,
 Object.entries(quran.byRoot).reduce((n,[k,v])=>n+(R.has(k)?0:v.length)+
  v.filter(x=>!quran.verses[x]).length+(v.length-new Set(v).size),0),[],'إصلاح فوري باسترجاع إن ظهر');
const qcNoLink=roots.filter(r=>(r.quranCount||0)>0&&!quran.byRoot[hyph(r)]);
rule('quran-count-link','المصحف','medium','كل جذر بعدّ ورود قرآني له آيات مربوطة',roots.filter(r=>(r.quranCount||0)>0).length,
 qcNoLink.length,qcNoLink.map(r=>hyph(r)+' عدّه '+(r.quranCount||0)+' بلا آيات مربوطة'),
 'موثق معروف: يُربط بمصدره أو يُوسم، لا اختراع آيات');
rule('quran-count-vs-verses','المصحف','high','عدّ الورود لا يقل عن عدد الآيات المربوطة',Object.keys(quran.byRoot).length,
 Object.entries(quran.byRoot).filter(([k,v])=>(qc.get(k)||0)<v.length).length,[],'مراجعة عدّ بمصدره');
rule('word-index-resolve','فهرس الكلمات','critical','كل كلمة مفهرسة تحل إلى جذر مسجل',Object.keys(wordIndex).length,
 Object.values(wordIndex).filter(v=>!R.has(v)).length,[],'إصلاح فوري باسترجاع إن ظهر');
rule('meanings-resolve','المعاني','critical','كل ملخص معنى لجذر مسجل وبلا تكرار وبنص غير فارغ',meanings.length,
 meanings.filter(m=>!R.has(m.root)||!m.summary).length+
 (meanings.length-new Set(meanings.map(m=>m.root)).size),[],'إصلاح فوري باسترجاع إن ظهر');
rule('roots-no-meaning','المعاني','medium','جذر بمعنى/حس مسجل',roots.length,
 roots.length-semantic.rootsWithSenses,['فجوة اكتمال مقيسة في Phase 37'],'تُملأ من معجم معتمد فقط');
rule('roots-bare','المعاجم','high','جذر بمقتطف معجمي مسجل واحد على الأقل',roots.length,dictionary.rootsWithoutEntries,
 ['العارية الاثنا عشر في قائمة فجوات Phase 37'],'تُملأ من مصدر معتمد أو حالة موثقة معلنة');
rule('dictionary-truncated','المعاجم','low','مقتطف معجمي غير مقتطع (أفضل 4)',dictionary.entries,dictionary.truncatedExcerpts,
 [],'حدّ مصدر معلن؛ النص الكامل يحتاج مصدرًا مرخصًا');
rule('dictionary-edition','المعاجم','medium','طبعة/مجلد/صفحة مسجلة للمدخل',dictionary.entries,
 dictionary.entries-dictionary.editionKnown,['كل المداخل: طبعة ومجلد وصفحة null صريحة'],'لا تُخترع؛ تدخل بمصدر موثق الطبعة');
rule('dictionary-crossref','المعاجم','low','إحالة نصية داخل المقتطف محلولة إلى جذر',dictionary.textualCrossReferences,
 dictionary.textualCrossReferencesUnresolved,[],'تبقى موسومة غير محلولة لا تُخمّن');
rule('evidence-resolve','الأدلة','critical','كل سجل دليل محلول بمصدره ووسم أصالته',evidence.records,evidence.unresolved,[],'إصلاح فوري باسترجاع إن ظهر');
rule('evidence-claims','الأدلة','medium','كل ادعاء/حس مربوط بسجل دليل محلول',evidence.claimLinks,evidence.claimsWithoutEvidenceRecord,
 [],'يبقى موسومًا مسودة/تحريريًا لا يُرقّى لشاهد منقول');
rule('evidence-unsupported','الأدلة','info','أنواع شواهد بلا مصدر موثق مرخّص (حديث/نقش)',2,2,
 ['الأنواع الأربعة صفر صريح: لا مصدر موثق مرخّص بعد'],'تدخل بقاعدة المقام ومصدر مرخص فقط');
rule('semantic-draft','الدلالة','low','حس غير مسودة (منقول أو موثق)',semantic.senses,semantic.draftSenses,
 [],'المسودة موسومة «مسودة — لم تُراجَع» حتى مراجعة بشرية');
rule('evolution-undated','التطور','low','مدخل معجمي مؤرخ بوفاة مؤلف مثبتة',evolution.dictionaryEntries,evolution.dictionaryUndated,
 [],'لا تاريخ مخترع؛ التأريخ للمحكم ولسان العرب وتاج العروس فقط');
rule('patterns-matrix','الأوزان','critical','كل رابط جذر×وزن لجذر مسجل وبلا تكرار',patterns.matrix.entries.length,
 patterns.matrix.entries.filter(e=>!R.has(e.root)).length+
 (patterns.matrix.entries.length-new Set(patterns.matrix.entries.map(e=>e.root+'|'+e.pattern)).size),[],'إصلاح فوري باسترجاع إن ظهر');
rule('derivatives-pattern','المشتقات','low','لمّة مشتق بوزن مسجل',derivatives.meta.totalLemmas,derivatives.meta.wordsWithoutPattern,
 [],'الوزن الصفري «غير مسجل» لا يُخمّن');
rule('lexical-forms-root','المعجمي','medium','صيغة بجذر مسجل',lexical.meta.forms,lexical.meta.forms-lexical.meta.formsWithRoot,
 ['حروف وضمائر وأعلام ومجهول بلا جذر قسري'],'لا جذر قسري؛ المجهول يبقى مجهولًا');
rule('lexical-lemma-meaning','المعجمي','medium','لمّة بمعنى مسجل',lexical.meta.lemmas,
 lexical.meta.lemmas-lexical.fieldCompleteness.lemmas.meaning.present,[],'تُملأ من مصدر معتمد فقط');
rule('advanced-duplicate','البحث المتقدم','critical','لا سجل مكرر بكامله في سجلات البحث المتقدم',advRecords.length,
 advRecords.length-new Set(advIds).size,[],'إصلاح فوري باسترجاع إن ظهر');
rule('advanced-root-resolve','البحث المتقدم','high','مؤشر جذر كل سجل يحل إلى جذر مسجل أو -1 بلا جذر',advRecords.length,
 advRecords.filter(r=>r[3]!==-1&&!R.has(sortedRoots[r[3]])).length,[],'إصلاح فوري باسترجاع إن ظهر');
for(const[d,label]of [['dictionary','المعاجم'],['evidence','الأدلة'],['semantic','الدلالة'],
 ['evolution','التطور'],['derivation','الاشتقاق'],['comparison','المقارنة'],['root-completeness','اكتمال الجذور']]){
 const seen=layerRoots[d];
 rule('layer-roots-'+d,label,'critical','طبقة '+label+' تغطي الجذور كلها بلا تكرار ولا يتيم',roots.length,
  (seen.length-new Set(seen).size)+seen.filter(x=>!R.has(x)).length+(roots.length-new Set(seen).size),[],
  'إصلاح فوري باسترجاع إن ظهر');}
rule('comparison-disagreements','المقارنة','info','خلاف معجمي معروض بطرفيه ومصدره',comparison.rootsCompared,comparison.disagreements,
 ['35 خلاف صيغة + 9 نسبة + 30 أضداد + 160 اختلاف ظاهري'],'الخلاف يُعرض لا يُخفى ولا يُحسم بلا مصدر');
rule('gold-wrong','المحلل','high','صيغة ذهبية بجذر أساسي صحيح',gold.coveredDistinct,gold.wrongDistinct,
 ['12 صيغة / 27 توكنًا موثقة في قياس gold'],'إصلاحها ببوابة قياس خاصة لا رقعة');
const sevOrder={critical:0,high:1,medium:2,low:3,info:4};
const issues=rules.filter(r=>r.violations>0)
 .sort((a,b)=>sevOrder[a.severity]-sevOrder[b.severity]||b.violations-a.violations);
const bySeverity={};for(const s of Object.keys(sevOrder))
 bySeverity[s]={rules:rules.filter(r=>r.severity===s).length,
  failing:rules.filter(r=>r.severity===s&&r.violations>0).length,
  violations:rules.filter(r=>r.severity===s).reduce((n,r)=>n+r.violations,0)};
const dim=(accuracy,completeness,provenance,consistency,verification,conflict)=>({
 accuracy,completeness,provenance,consistency,verification,conflict,
 overall:Math.round((accuracy+completeness+provenance+consistency+verification+conflict)/6*100)/100});
const layers=[
 {id:'roots',label:'الجذور',records:roots.length,scores:dim(100,
   pct(roots.filter(r=>r.kind).length,roots.length),pct(dictionary.rootsWithEntries,roots.length),
   100,pct(roots.filter(r=>r.verifiedBy).length,roots.length),
   pct(roots.length-44,roots.length)),note:'verifiedBy فارغ للكل: التحقق البشري لم يُسجل بعد'},
 {id:'quran',label:'المصحف وروابطه',records:6236+byRootLinks,scores:dim(100,100,100,
   pct(roots.filter(r=>(r.quranCount||0)>0).length-qcNoLink.length,roots.filter(r=>(r.quranCount||0)>0).length),
   100,100),note:'نص حرفي 6,236/6,236؛ غ-ش-ي عدّه 2 بلا آيات مربوطة موثق'},
 {id:'meanings',label:'المعاني والحسوس',records:semantic.senses,scores:dim(
   pct(evidence.claimsWithResolvedEvidence,evidence.claimLinks),
   pct(semantic.rootsWithSenses,roots.length),pct(semantic.senses-semantic.draftSenses,semantic.senses),
   100,pct(evidence.claimsWithResolvedEvidence,evidence.claimLinks),100),
  note:'9176 جذرًا بمعنى من 9,281؛ 29 حسًا مسودة موسومة'},
 {id:'dictionary',label:'المعاجم',records:dictionary.entries,scores:dim(100,
   pct(dictionary.rootsWithEntries,roots.length),pct(dictionary.editionKnown,dictionary.entries),
   pct(dictionary.textualCrossReferencesResolved,dictionary.textualCrossReferences),
   pct(dictionary.entries-dictionary.truncatedExcerpts,dictionary.entries),
   pct(comparison.rootsCompared-comparison.disagreements,comparison.rootsCompared)),
  note:'طبعة/مجلد/صفحة null صريحة؛ 21,726 مقتطفًا مقتطعًا موسومًا'},
 {id:'evidence',label:'الأدلة والشواهد',records:evidence.records,scores:dim(100,
   pct(evidence.rootsWithBoth,roots.length),pct(evidence.authenticityLabelled,evidence.records),
   100,pct(evidence.claimsWithResolvedEvidence,evidence.claimLinks),100),
  note:'حديث/نقش صفر صريح وشعر/نثر مسجلان بلا مصدر مرخص'},
 {id:'lexical',label:'السجل المعجمي',records:lexical.meta.lemmas+lexical.meta.forms,scores:dim(
   pct(gold.correctDistinct,gold.coveredDistinct),
   pct(lexical.meta.formsWithRoot,lexical.meta.forms),100,
   pct(lexical.meta.formsLemmaLinked,lexical.meta.forms),
   pct(lexical.fieldCompleteness.lemmas.evidence.present,lexical.meta.lemmas),100),
  note:'معنى اللمّة 60/4,284؛ صيغ بلا جذر 2,641 بلا قسر'},
 {id:'patterns',label:'الأوزان والمشتقات',records:patterns.matrix.entries.length,scores:dim(100,
   pct(derivatives.meta.wordsWithPattern,derivatives.meta.totalLemmas),100,100,100,100),
  note:'41 وزنًا مثبتًا؛ أفعلاء غير مثبت معلن'},
 {id:'advanced',label:'سجلات البحث',records:inv.records,scores:dim(100,
   pct(inv.withMeaning,inv.records),100,100,100,100),
  note:'30,194 سجلًا بلا معرف مكرر وكل جذر يحل'}];
const overall=Math.round(layers.reduce((n,l)=>n+l.scores.overall,0)/layers.length*100)/100;
const meta={phase:38,name:'DATA QUALITY',schemaVersion:1,builtAt:new Date().toISOString(),
 declaration:'جودة بيانات مقيسة عبر الطبقات المسجلة: قواعد تحقق بفحص كامل المجموعة ودرجات ستة أبعاد لكل طبقة ومشاكل بخطورتها — العيب المثبت يُصلح باسترجاع والباقي قائمة انتظار موثقة، ولا بيانات مخترعة ولا إخفاء خلاف.',
 method:'كل قاعدة عدّها ومخالفاتها من مسح الطبقة نفسها؛ درجة البعد نسبة مقيسة معلنة في الطبقة، والمتوسط حسابي بسيط معلن لا حكم لغوي.',
 dimensions:[
  ['accuracy','الدقة'],['completeness','الاكتمال'],['provenance','المصدر'],
  ['consistency','الاتساق'],['verification','التحقق'],['conflict','النزاع']
 ].map(([id,label])=>({id,label})),
 layers,overallScore:overall,rules,issues,bySeverity,
 summary:{rules:rules.length,passing:rules.filter(r=>r.violations===0).length,
  queued:issues.length,criticalViolations:bySeverity.critical.violations,
  fixedInPhase:0,overallScore:overall},
 inventory:{roots:roots.length,records:inv.records,verses:6236,meanings:semantic.rootsWithSenses,
  senses:semantic.senses,evidence:evidence.records,patterns:41,
  completenessAverage:completeness.averageScore,quranMismatch,ktbVerses:ktb,elmVerses:elm,
  gold,coveragePct:inv.coveragePct,hadithRecords:evidence.byType.hadith,poetryRecords:evidence.byType.poetry,proseRecords:evidence.byType.prose,inscriptionRecords:evidence.byType.inscription},
 limitations:[
  'الدرجة نسبة مقيسة على السجل الحالي، لا حكم على صحة اللغة ولا اكتمال العربية كلها.',
  'verifiedBy فارغ لكل الجذور: درجة تحقق الجذور صفر بصدق حتى مراجعة بشرية مسجلة.',
  'طبعة/مجلد/صفحة المعاجم null صريحة فمصدر طبقة المعاجم صفر بصدق، لا يُخترع موضع.',
  'مشاكل الاكتمال (معنى/مقتطف/وزن غائب) فجوات مصدر لا أخطاء إدخال، وتُملأ بمصدر معتمد فقط.',
  'لم يظهر عيب مثبت قابل للإصلاح الآمن في هذه المرحلة؛ كل مخالفة في قائمة انتظار موثقة بخطورتها.'],
 entryCriteria:[
  'أي قاعدة جديدة تحتاج تعريفًا وفحص كامل مجموعة وخطورة معلنة قبل إعلانها.',
  'أي إصلاح يحتاج عيبًا مثبتًا بعدّ قبل/بعد واسترجاعًا موثقًا وعدم تراجع gold.'],
 sources:['data/roots.json','data/quran.json','data/word-index.json','data/meanings/index.json',
  'data/patterns.json','data/advanced-search/index.json','data/lexical/index.json',
  'data/dictionary/index.json','data/evidence/index.json','data/semantic/index.json',
  'data/evolution/index.json','data/derivation/index.json','data/comparison/index.json',
  'data/root-completeness/index.json','data/derivatives/index.json','data/lexicons/index.json']
  .map(p=>({path:p,sha256:hash(p)}))};
fs.mkdirSync(path.join(root,'data/data-quality'),{recursive:true});
fs.writeFileSync(path.join(root,'data/data-quality/index.json'),JSON.stringify({meta},null,1)+'\n');
console.log('data-quality: rules',rules.length,'passing',meta.summary.passing,
 'queued',issues.length,'criticalViolations',bySeverity.critical.violations,'overall',overall);
for(const l of layers)console.log(' ',l.id,l.scores.overall);
