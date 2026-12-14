/* Phase 41 — مركز البيانات المفقودة: جرد فجوات موحد بالنوع
   والأولوية والمصدر المطلوب ومعيار الدخول، من طبقات مسجلة
   فقط. لا ملء بلا مصدر معتمد مراجع. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 adv=read('data/advanced-search/index.json').meta,
 zero=read('data/zero-result/index.json').meta,
 rc=read('data/root-completeness/index.json').meta,
 dq=read('data/data-quality/index.json').meta,
 hr=read('data/human-review/index.json').meta,
 cf=read('data/conflict/index.json').meta,
 ev=read('data/evidence/index.json').meta,
 cl=read('data/classical/index.json').meta,
 lex=read('data/lexical/index.json').meta;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
const inv=adv.inventory,gold=inv.gold;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9281||Object.keys(quran.verses).length!==6236||mismatch||ktb!==279||elm!==728||
 inv.records!==30194||gold.correctDistinct!==14529||gold.coveredDistinct!==14544||
 gold.wrongDistinct!==12||gold.wrongTokens!==27||inv.coveragePct!==98.53||
 cf.summary.total!==234||hr.summary.total!==291||dq.summary.overallScore!==89.48||
 rc.averageScore!==47.52)throw new Error('baseline differs');
const issue=id=>dq.issues.find(i=>i.id===id);
const gapCat=id=>rc.gapCategories.find(g=>g.id===id).roots;
const TYPES=[
 {id:'missing-roots',label:'جذور مفقودة/عارية'},
 {id:'missing-words',label:'كلمات مفقودة/بلا نسبة'},
 {id:'missing-meanings',label:'معانٍ مفقودة'},
 {id:'missing-sources',label:'مصادر مفقودة'},
 {id:'missing-evidence',label:'شواهد مفقودة'},
 {id:'missing-morphology',label:'صرف مفقود'},
 {id:'conflicts',label:'تعارضات'},
 {id:'unverified',label:'سجلات غير موثقة'}];
const SRC='مصدر معجمي معتمد مراجع بترتيب الكتب الحاكم، مسجل في سجل المصادر بترخيصه قبل أي إدخال';
const gaps=[];
const add=(id,type,label,count,denominator,priority,sourceNeeded,entryCriteria,sourceLayer,samples)=>
 gaps.push({id,type,label,count,denominator,
  pct:denominator?Math.round(count/denominator*10000)/100:null,priority,
  sourceNeeded,entryCriteria,sourceLayer,samples:samples||[],
  status:'open-no-approved-source-yet',filledInPhase:0});
add('bare-roots','missing-roots','جذور عارية بلا مقتطف معجمي مسجل',
 zero.inventory.bareRoots,9281,'high',SRC,
 'مقتطف حرفي من كتاب حاكم أو حالة موثقة معلنة؛ لا صفحة فارغة صامتة','data/zero-result',zero.inventory.bareRootList);
add('quran-roots-unlinked','missing-roots','جذور مصدر قرآنية بلا رابط جذر–آية (صيغ خلافية/نسبة موثقة)',
 rc.coverageStandard.quranSourceRoots-rc.coverageStandard.quranByRoot,
 rc.coverageStandard.quranSourceRoots,'medium',
 'حسم نسبة بمصدر معجمي مراجع يعرض الطرفين',
 'لا جذر مكرر؛ الصيغة الخلافية تُربط بالجذر القائم مع إظهار الخلاف','data/root-completeness');
add('unknown-forms','missing-words','صيغ معجمية مجهولة التصنيف بلا جذر',
 lex.classCounts.unknown,lex.forms,'medium',
 'تحليل صرفي موثق أو مصدر معجمي يصنف الصيغة',
 'لا جذر قسري؛ الحرف والضمير والعلم بلا جذر بتصميم معلن','data/lexical');
add('forms-no-lemma','missing-words','صيغ بلا لمّة مرتبطة',
 lex.forms-lex.formsLemmaLinked,lex.forms,'medium',
 'ربط لمّة من مدوّنة/مصدر صرفي موثق',
 'الربط الغامض يُعرض بكل مرشحيه لا باختيار صامت','data/lexical');
add('arabized-unconfirmed','missing-words','مرشحو معرّب بلا تأكيد',
 lex.arabized.candidateCount,lex.arabized.candidateCount,'low',
 'مصدر تأثيل موثق لكل مرشح',
 'التصنيف null حتى التأكيد؛ لا معرّب مؤكد بلا مصدر','data/lexical');
add('roots-no-meaning','missing-meanings','جذور بلا معنى/حس مسجل',
 gapCat('no-meaning'),9281,'high',SRC,
 'ملخص منقول/تحريري موسوم من كتاب حاكم؛ المسودة موسومة لا موثقة','data/root-completeness');
add('quran-no-meaning','missing-meanings','جذور قرآنية بلا معنى مسجل',
 gapCat('quran-no-meaning'),1624,'high',SRC,
 'أولوية التكرار القرآني؛ المعنى من كتاب حاكم باقتباس قابل للرجوع','data/root-completeness');
add('lemma-no-meaning','missing-meanings','لمّات بلا معنى مسجل',
 issue('lexical-lemma-meaning').violations,4284,'medium',SRC,
 'معنى لمّة منقول بمصدره؛ معنى الجذر لا يُنسخ للّمة','data/data-quality');
add('records-no-meaning','missing-meanings','سجلات بحث متقدم بلا معنى مسجل',
 inv.records-inv.withMeaning,inv.records,'medium',SRC,
 'المعنى حيث سُجل فقط؛ الغياب معلن لا ممتلئ تخمينًا','data/advanced-search');
add('dictionary-edition','missing-sources','مداخل معجمية بلا طبعة/مجلد/صفحة',
 issue('dictionary-edition').violations,34799,'medium',
 'بيانات طبعة موثقة لكل كتاب من التسعة',
 'null صريح حتى التوثيق؛ لا طبعة أو صفحة مخترعة','data/data-quality');
add('dictionary-truncated','missing-sources','مقتطفات معجمية مقتطعة (أفضل 4)',
 issue('dictionary-truncated').violations,34799,'low',
 'نص مدخل كامل مرخّص من مصدره',
 'الاقتطاع موسوم؛ المقتطف لا يُقدَّم نصًا كاملًا','data/data-quality');
add('classical-empty','missing-sources','فئات نصوص كلاسيكية فارغة صريحة',
 cl.totals.emptyCategories,cl.totals.categories,'high',
 'مصدر موثق مرخّص لكل فئة (تفسير/حديث/شعر/نثر/تاريخي/حديث/نقوش)',
 'قاعدة مقام التغطية: هوية وطبعة وترخيص مسجلة قبل الاستيراد','data/classical',
 cl.categories.filter(c=>c.status.startsWith('unsupported')).map(c=>c.label));
add('claimed-references','missing-sources','مراجع مدّعاة بلا سجلات على القرص',
 cl.claimedReferences.length,cl.claimedReferences.length,'medium',
 'نسخة موثقة مرخّصة من المرجع نفسه',
 'لا نسبة سجلية لمرجع بلا سجلات؛ الادعاء معروض بلا تأكيد','data/classical',
 cl.claimedReferences.map(c=>c.label));
add('unsupported-evidence','missing-evidence','أنواع شواهد صفر صريح (حديث/شعر/نثر/نقش)',
 Object.keys(ev.unsupportedTypes).length,6,'high',
 'مصدر موثق مرخّص لكل نوع بمجموعته وطبعتها',
 'لا شاهد مخترع ولا حكم توثيق بلا مصدر مسمى','data/evidence',
 Object.values(ev.unsupportedTypes).map(t=>t.label||t));
add('claims-no-evidence','missing-evidence','حسس/ادعاءات بلا سجل دليل محلول',
 ev.claimsWithoutEvidenceRecord,ev.claimLinks,'medium',
 'دليل حرفي محلول من مصدر مسجل',
 'تبقى موسومة مسودة/تحريرية؛ لا ترقية لشاهد منقول','data/evidence');
add('roots-no-evidence','missing-evidence','جذور بلا شاهد قرآني ولا معجمي',
 ev.rootsWithNeither,9281,'high',SRC,
 'مقتطف معجمي أو شاهد موثق؛ الحالة الفارغة صريحة حتى الملء الموثق','data/evidence',
 zero.inventory.bareRootList);
add('roots-no-quran-context','missing-evidence','جذور بلا سياق قرآني مربوط',
 gapCat('no-quran-context'),9281,'low',
 'ربط آية من مدوّنة موثقة حيث الورود حقيقي',
 'لا سياق مخترع لجذر غير وارد؛ الغياب حقيقة مسجلة','data/root-completeness');
add('records-no-pattern','missing-morphology','سجلات بلا وزن مسجل',
 inv.records-inv.withPattern,inv.records,'medium',
 'وزن مثبت من قائمة الأوزان القانونية بمثال مسجل',
 'المولّد موسوم غير مثبت ولا يُحسب؛ أفعلاء غير مثبت معلن','data/advanced-search');
add('records-no-pos','missing-morphology','سجلات بلا قسم كلام مسجل',
 inv.records-inv.withPos,inv.records,'medium',
 'وسم قسم كلام من مصدر صرفي موثق داخل التصنيف',
 'null صريح حيث لا وسم؛ لا وسم تخميني','data/advanced-search');
add('derivatives-no-pattern','missing-morphology','لمّات مشتقات بلا وزن مسجل',
 issue('derivatives-pattern').violations,4253,'low',
 'وزن صارم مطابق بقاعدة معلنة',
 'لا وزن يُفرض على لمّة لا تطابق القاعدة','data/data-quality');
add('conflicts-open','conflicts','تعارضات مسجلة بلا حسم',
 cf.summary.unresolved,cf.summary.total,'high',
 'مصدر حسم مراجع يعرض الطرفين',
 'لا حسم صامت ولا إخفاء طرف؛ الحالة متنازع حتى الحسم الموثق','data/conflict');
add('conflicts-high','conflicts','تعارضات عالية الشدة (صيغة/نسبة)',
 cf.summary.bySeverity.high,cf.summary.total,'high',
 'مصدر حسم مراجع يعرض الطرفين',
 'خلاف النسبة يمس هوية الجذر؛ يُحسم بمصدر لا بترجيح صامت','data/conflict');
add('verified-by-empty','unverified','جذور بحقل verifiedBy فارغ',
 issue('roots-verified-by').violations,9281,'medium',
 'مراجع بشري مسمى بقرار وتاريخ',
 'لا مراجع مخترع؛ القرار المحلي لا يملأ الحقل بلا مرحلة تحرير','data/data-quality');
add('review-queue','unverified','عناصر قائمة المراجعة البشرية المفتوحة',
 hr.summary.total,hr.summary.total,'medium',
 'قرار مراجع بشري مسمى لكل عنصر',
 'الحالات الست معلنة؛ لا اعتماد آلي','data/human-review');
add('draft-senses','unverified','حسس مسودة لم تُراجَع',
 hr.summary.draftSenses,9106,'high',SRC,
 'اقتباس حرفي من كتاب حاكم أو إبقاء وسم المسودة',
 'المسودة لا تُعرض موثقة أبدًا','data/human-review');
add('gold-wrong','unverified','صيغ ذهبية بجذر أساسي خاطئ',
 gold.wrongDistinct,gold.coveredDistinct,'high',
 'تصحيح محلل مقيس على الذهب بلا حذف مداخل فهرس',
 'أي رقم يختلف يقف؛ الذهب لا يُصلح بحذف','data/advanced-search');
const byType={},byPriority={};
for(const g of gaps){byType[g.type]=(byType[g.type]||0)+1;
 byPriority[g.priority]=(byPriority[g.priority]||0)+1;}
const meta={phase:41,name:'MISSING DATA CENTER',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'مركز البيانات المفقودة: لوحة موحدة لكل فجوة مسجلة — جذور وكلمات ومعانٍ ومصادر وشواهد وصرف وتعارضات وغير موثق — بعدّها ومقامها وأولويتها والمصدر المطلوب ومعيار دخولها. لا فجوة تُملأ بلا مصدر معتمد مراجع، ولا غياب يُخفى.',
 method:'كل فجوة عدّها من طبقتها المسجلة نفسها (اكتمال الجذور/جودة البيانات/الأدلة/الكلاسيكية/المعجمية/البحث المتقدم/التعارضات/المراجعة)؛ الأولوية معلنة بالقاعدة: عالٍ ما يمس هوية الجذر أو المعنى القرآني أو نوع شاهد كاملًا أو حسم نسبة، ومتوسط ما ينقص سجلًا قائمًا، ومنخفض ما هو تحسين عرض/اكتمال. الفجوات متداخلة بطبيعتها (الجذر العاري يظهر في أكثر من نوع) فلا يُجمع عدّها مجموعًا واحدًا. سجل اكتشاف صفر النتائج المحلي يُستورد للعرض والتصنيف فقط ولا يملأ شيئًا.',
 types:TYPES,priorities:['high','medium','low'],
 priorityLabels:{high:'عالية',medium:'متوسطة',low:'منخفضة'},
 gaps,summary:{gapItems:gaps.length,byType,byPriority,
  filledInPhase:0,overlapNote:'الفجوات متداخلة؛ لا مجموع كلي واحد لعدّاتها'},
 zeroDiscovery:{storageKey:'arumah-zero-result-log-v1',
  reasons:zero.reasons.map(r=>({id:r.id,label:r.label})),
  declaredCases:zero.inventory.declaredCases,
  note:'الاستيراد محلي على الجهاز: يُقرأ سجل صفر النتائج أو ملف JSON مصدَّر منه ويُصنف بالسبب والمفقود للعرض فقط؛ لا إرسال ولا ملء آلي.'},
 inventory:{roots:9281,records:30194,verses:6236,quranMismatch:mismatch,
  ktbVerses:ktb,elmVerses:elm,coveragePct:98.53,meanings:9016,senses:9106,
  evidence:82427,patterns:41,conflicts:234,reviewQueue:291,
  qualityScore:89.48,completenessAverage:47.52,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 limitations:['العدّات من الطبقات المسجلة الحالية؛ غياب من سجل أرومة لا يعني غيابًا من العربية.',
  'الفجوات متداخلة بين الأنواع فلا تُجمع في رقم واحد.',
  'الأولوية قاعدة معلنة لا حكم أهمية لغوية مطلق.',
  'سجل الاكتشاف المحلي يمحوه مسح بيانات المتصفح؛ الاستيراد عرض وتصنيف فقط.'],
 entryCriteria:['أي ملء يحتاج مصدرًا معتمدًا مراجعًا مسجلًا بترخيصه قبل الإدخال.',
  'لا جذر أو معنى أو شاهد أو طبعة أو مراجع مخترع لملء فجوة.',
  'كل فجوة تُغلق بعدّ مقيس قبل/بعد ومرحلة تحرير معلنة.'],
 sources:['data/root-completeness','data/data-quality','data/evidence',
  'data/classical','data/lexical','data/advanced-search','data/conflict',
  'data/human-review','data/zero-result'],
 sourceHashes:Object.fromEntries(['data/root-completeness/index.json',
  'data/data-quality/index.json','data/evidence/index.json',
  'data/classical/index.json','data/lexical/index.json',
  'data/advanced-search/index.json','data/conflict/index.json',
  'data/human-review/index.json','data/zero-result/index.json']
  .map(p=>[p,hash(p)]))};
fs.mkdirSync(path.join(root,'data/missing-data'),{recursive:true});
fs.writeFileSync(path.join(root,'data/missing-data/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('gaps',gaps.length,JSON.stringify(meta.summary));
for(const g of gaps)console.log(g.type,g.id,g.count+'/'+g.denominator,g.priority);
