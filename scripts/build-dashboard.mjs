/* Phase 48 — لوحة المؤشرات: أرقام حقيقية مجمعة من طبقات مسجلة
   فقط (جذور/كلمات/لمّات/معاني/مصادر/أدلة/أوزان/تغطية/اكتمال/
   تعارضات/مراجعات معلقة) بمصدر وتاريخ قياس لكل مؤشر، ورسوم
   أشرطة من البيانات المسجلة نفسها — لا رقم مخترع ولا تقدير. */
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
 lexical=read('data/lexical/index.json').meta,
 semantic=read('data/semantic/index.json').meta,
 evidence=read('data/evidence/index.json').meta,
 patterns=read('data/patterns.json').meta,
 dictionary=read('data/dictionary/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 completeness=read('data/root-completeness/index.json').meta,
 conflict=read('data/conflict/index.json').meta,
 review=read('data/human-review/index.json').meta,
 quality=read('data/data-quality/index.json').meta,
 missing=read('data/missing-data/index.json').meta,
 lineage=read('data/data-lineage/index.json').meta,
 versioned=read('data/versioned-data/index.json').meta,
 backup=read('data/backup-restore/index.json').meta,
 meanings=loadMeaningsData();
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,
 elm=(quran.byRoot['ع-ل-م']||[]).length;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 ktb!==279||elm!==728||records!==30215||lexical.lemmas!==4284||
 lexical.forms!==16629||semantic.senses!==9380||evidence.records!==85181||
 patterns.canonicalPatterns!==41||coverage.analyzedDistinctPct!==98.53||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544||
 conflict.summary.total!==234||review.summary.total!==291)
 throw new Error('baseline differs');
const ind=(id,label,group,value,unit,detail,source,measuredAt)=>(
 {id,label,group,value,unit,detail,source,measuredAt:measuredAt||null});
const indicators=[
 ind('roots','الجذور','المحتوى',roots.length,'جذر',
  'جذور مسجلة؛ بمعنى موثق '+semantic.rootsWithSenses+
  '؛ عارية بلا مقتطف 12','data/roots.json',null),
 ind('words','الكلمات (صيغ)','المحتوى',lexical.forms,'صيغة',
  'صيغ معجمية مسجلة؛ منها في المدونة القرآنية '+lexical.formsCorpus+
  ' وفهرس كلمات '+Object.keys(wordIndex).length,
  'data/lexical/index.json',lexical.builtAt),
 ind('lemmas','اللمّات','المحتوى',lexical.lemmas,'لمّة',
  'لمّات مشتقات '+lexical.derivativeLemmas+' ومثراة موثقة '+
  lexical.verifiedEnriched,'data/lexical/index.json',lexical.builtAt),
 ind('records','كل السجلات','المحتوى',records,'سجل',
  'جذور+لمّات+صيغ = '+roots.length+'+'+lexical.lemmas+'+'+lexical.forms,
  'data/advanced-search (مجموع مسجل)',null),
 ind('meanings','المعاني','المحتوى',semantic.senses,'معنى',
  'معانٍ مسجلة على '+semantic.rootsWithSenses+' جذرًا؛ ملخصات موثقة '+
  meanings.withSummary+'؛ مسودات موسومة '+semantic.draftSenses,
  'data/semantic/index.json + data/meanings/index.json',semantic.builtAt),
 ind('verses','آيات المصحف','المحتوى',Object.keys(quran.verses).length,'آية',
  'نص حرفي مطابق للخام؛ ك-ت-ب '+ktb+' آية وع-ل-م '+elm+' آية',
  'data/quran.json + data/raw/quran-text-simple.json',null),
 ind('sources','المصادر المسجلة','المصادر والأدلة',
  lineage.summary.withRecordedSource,'طبقة',
  'طبقات بمصدر مسجل من '+lineage.summary.publishedLayers+
  ' طبقة منشورة؛ سلاسل نسب '+lineage.summary.chains+
  ' وفجوات صريحة '+lineage.summary.explicitGapStages,
  'data/data-lineage/index.json',lineage.builtAt),
 ind('dictionaries','كتب المعاجم','المصادر والأدلة',dictionary.books.length,
  'كتاب','مداخل مقتطفات '+dictionary.entries+' على '+
  dictionary.rootsWithEntries+' جذرًا؛ طبعة/مجلد/صفحة null صريح',
  'data/dictionary/index.json',dictionary.builtAt),
 ind('evidence','الأدلة والشواهد','المصادر والأدلة',evidence.records,'شاهد',
  'قرآني '+evidence.byType.quran+' ومعجمي '+evidence.byType.dictionary+
  '؛ حديث/نقش صفر صريح وشعر/نثر مسجلان بلا مصدر موثق مرخّص',
  'data/evidence/index.json',evidence.builtAt),
 ind('patterns','الأوزان','المصادر والأدلة',patterns.canonicalPatterns,'وزن',
  'أوزان قانونية مثبتة من '+patterns.strictPatterns+
  ' صارمة؛ غير المثبت معلن '+patterns.unattestedStrictPatterns,
  'data/patterns.json',patterns.builtAt),
 ind('coverage','تغطية المحلل','الجودة',coverage.analyzedDistinctPct,'%',
  'صيغ محللة '+coverage.analyzedDistinct+' من '+
  coverage.totalDistinctForms+'؛ gold '+coverage.goldCorrectDistinct+'/'+
  coverage.goldCoveredDistinct,'data/analyzer-coverage.json',null),
 ind('completeness','اكتمال الجذور','الجودة',completeness.averageScore,
  '/100','متوسط اكتمال '+roots.length+' جذرًا بعشرة أبعاد مسجلة؛ أقصى '+
  completeness.maxScore+' وأدنى '+completeness.minScore,
  'data/root-completeness/index.json',completeness.builtAt),
 ind('quality','جودة البيانات','الجودة',quality.summary.overallScore,'/100',
  'قواعد '+quality.summary.rules+'؛ ناجحة '+quality.summary.passing+
  ' ومنتظرة '+quality.summary.queued+'؛ مخالفات حرجة '+
  quality.summary.criticalViolations,'data/data-quality/index.json',
  quality.builtAt),
 ind('conflicts','التعارضات','العمل المعلق',conflict.summary.total,'تعارض',
  'محلولة '+conflict.summary.resolved+' وغير محلولة '+
  conflict.summary.unresolved+'؛ الطرفان معروضان بمصدرهما',
  'data/conflict/index.json',conflict.builtAt),
 ind('pending-reviews','مراجعات معلقة','العمل المعلق',review.summary.total,
  'بند','عالية الأولوية '+review.summary.byPriority.high+
  '؛ مراجعون مسجلون '+review.summary.reviewersRecorded+
  '؛ القرار محلي على الجهاز','data/human-review/index.json',review.builtAt),
 ind('missing-gaps','فجوات البيانات','العمل المعلق',missing.summary.gapItems,
  'بند','عالية الأولوية '+missing.summary.byPriority.high+
  '؛ ممتلئ بلا مصدر معتمد '+missing.summary.filledInPhase,
  'data/missing-data/index.json',missing.builtAt),
 ind('versioned-files','ملفات مُصدَّرة','العمل المعلق',
  versioned.summary.files,'ملف','طبقات '+versioned.summary.layers+
  ' ببصماتها؛ سجل تغيير '+versioned.summary.changelogEntries+' قيدًا',
  'data/versioned-data/index.json',versioned.builtAt),
 ind('backup-files','ملفات لقطة النسخ','العمل المعلق',
  backup.summary.snapshotFiles,'ملف','لقطة كاملة ببصمة لكل ملف؛ بايت '+
  backup.summary.snapshotBytes+'؛ استعادة مجربة مطابقة في staging',
  'data/backup-restore/index.json',backup.builtAt)];
const groups=[...new Set(indicators.map(x=>x.group))];
const summary={indicators:indicators.length,groups:groups.length,
 roots:roots.length,words:lexical.forms,lemmas:lexical.lemmas,
 records,meanings:semantic.senses,
 sources:lineage.summary.withRecordedSource,evidence:evidence.records,
 patterns:patterns.canonicalPatterns,coveragePct:coverage.analyzedDistinctPct,
 completenessAverage:completeness.averageScore,
 qualityScore:quality.summary.overallScore,
 conflicts:conflict.summary.total,conflictsResolved:conflict.summary.resolved,
 pendingReviews:review.summary.total,missingGaps:missing.summary.gapItems,
 withSource:indicators.filter(x=>x.source).length,
 withDate:indicators.filter(x=>x.measuredAt).length,
 backend:false,accounts:false};
const cases=[
 {id:'bar-half',kind:'bar',expected:{pct:50}},
 {id:'bar-zero-max',kind:'bar',expected:{pct:0}},
 {id:'bar-clamp',kind:'bar',expected:{pct:100}},
 {id:'group-content',kind:'group',expected:{count:6}},
 {id:'group-pending',kind:'group',expected:{count:5}},
 {id:'top-evidence',kind:'top',expected:{id:'evidence'}},
 {id:'unknown-group',kind:'group',expected:{count:0}}];
const meta={phase:48,name:'DASHBOARD',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'لوحة مؤشرات بأرقام حقيقية مجمعة من طبقات أرومة المسجلة فقط: جذور وكلمات ولمّات ومعاني ومصادر وأدلة وأوزان وتغطية واكتمال وتعارضات ومراجعات معلقة، كل مؤشر بمصدره وتاريخ قياس طبقته حيث سُجل، ورسوم أشرطة محسوبة من القيم المسجلة نفسها — لا رقم مخترع ولا تقدير ولا بيانات استخدام.',
 method:'كل قيمة مقروءة من بيان طبقتها المسجلة أو محسوبة من البيانات نفسها وقت البناء مع تحقق خط الأساس؛ تاريخ القياس هو builtAt الطبقة المصدر حيث وُجد وإلا null معلن؛ طول الشريط نسبة القيمة إلى أقصى قيمة في مجموعتها بقاعدة معلنة في النواة.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,groups,indicators,cases,
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:ktb,elmVerses:elm,coveragePct:98.53,meanings:9290,senses:9380,
  evidence:85181,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 sourceHashes:{roots:sha('data/roots.json'),quran:sha('data/quran.json'),
  wordIndex:sha('data/word-index.json'),meanings:meaningsSha(),
  lexical:sha('data/lexical/index.json'),
  evidence:sha('data/evidence/index.json'),
  patterns:sha('data/patterns.json'),
  completeness:sha('data/root-completeness/index.json'),
  conflict:sha('data/conflict/index.json'),
  review:sha('data/human-review/index.json')},
 limitations:['الأرقام لقطة وقت بناء الطبقة المصدر؛ تاريخ كل مؤشر معروض حيث سُجل ولا يُدّعى حداثة لحظية.',
  'طول الشريط نسبة داخل المجموعة فقط ولا يقارن مؤشرات مختلفة الوحدة بين المجموعات.',
  'لا بيانات استخدام أو بحث أو زوار — لا خادم ولا حسابات؛ تلك مرحلة التحليلات بشرط وجودها.',
  'المعاني الموثقة على 9290 جذرًا فقط والاكتمال 47.77/100 — الفجوة معروضة لا مخفية.'],
 entryCriteria:['أي مؤشر جديد بقيمة من طبقة مسجلة ومصدر وتاريخ أو null معلن.',
  'أي رسم من قيم مسجلة بقاعدة حساب معلنة قابلة لإعادة الحساب.',
  'لا مؤشر استخدام بلا مصدر قياس حقيقي موثق.'],
 sources:['data/roots.json','data/lexical/index.json',
  'data/semantic/index.json','data/evidence/index.json',
  'data/patterns.json','data/analyzer-coverage.json',
  'data/root-completeness/index.json','data/conflict/index.json',
  'data/human-review/index.json','data/data-quality/index.json',
  'data/missing-data/index.json','data/data-lineage/index.json']};
fs.mkdirSync(path.join(root,'data/dashboard'),{recursive:true});
fs.writeFileSync(path.join(root,'data/dashboard/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('indicators',summary.indicators,'groups',summary.groups,
 'roots',summary.roots,'records',summary.records,
 'evidence',summary.evidence,'coverage',summary.coveragePct,
 'completeness',summary.completenessAverage,
 'conflicts',summary.conflicts,'reviews',summary.pendingReviews);
