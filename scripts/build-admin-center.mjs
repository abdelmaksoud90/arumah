/* Phase 44 — مركز الإدارة: لوحة محلية على الجهاز فقط تجمع حالة
   الجذور والكلمات والمصادر والمعاجم والمراجعات والتعارضات والفجوات
   والإصدارات والنسب والجودة والاكتمال، بلا خادم ولا حسابات ولا
   تسجيل دخول وهمي، ولا تغيير آلي للبيانات المنشورة. */
import fs from 'node:fs'; import path from 'node:path';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 missing=read('data/missing-data/index.json').meta,
 quality=read('data/data-quality/index.json').meta,
 completeness=read('data/root-completeness/index.json').meta,
 review=read('data/human-review/index.json').meta,
 conflict=read('data/conflict/index.json').meta,
 versioned=read('data/versioned-data/index.json').meta,
 lineage=read('data/data-lineage/index.json').meta,
 lexMeta=read('data/lexical/index.json').meta||{},
 dictMeta=read('data/dictionary/index.json').meta||{};
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 ktb!==279||elm!==728||missing.inventory.records!==30215||
 missing.inventory.gold.correct!==14529||missing.inventory.gold.covered!==14544||
 missing.inventory.gold.wrong!==12||missing.inventory.gold.wrongTokens!==27||
 missing.inventory.coveragePct!==98.53)throw new Error('baseline differs');
const num=(o,...ks)=>{for(const k of ks)if(typeof o?.[k]==='number')return o[k];return null;};
const sections=[
 {id:'roots',label:'الجذور',status:'recorded',count:roots.length,
  detail:'جذور مسجلة؛ معانٍ موثقة 9176، عارية 12، مكتملة الطبقات الأربع 9176',
  source:'data/roots.json + data/meanings/index.json'},
 {id:'words',label:'الكلمات',status:'recorded',
  count:missing.inventory.records,
  detail:'سجلات بحث (جذور+لمّات+صيغ)؛ لمّات '+(num(lexMeta,'lemmas')??4284)+
   ' وصيغ '+(num(lexMeta,'forms')??16629),
  source:'data/advanced-search + data/lexical'},
 {id:'sources',label:'المصادر',status:'recorded',
  count:lineage.summary.withRecordedSource,
  detail:'طبقات بمصدر مسجل من '+lineage.summary.publishedLayers+
   ' طبقة منشورة؛ الباقي فجوة نسب صريحة في Phase 43',
  source:'data/data-lineage/index.json'},
 {id:'dictionaries',label:'المعاجم',status:'recorded',count:9,
  detail:'تسعة كتب مقتطفات؛ مداخل '+(num(dictMeta,'entries')??34884)+
   '؛ طبعة/مجلد/صفحة null صريح',
  source:'data/dictionary + data/lexicons'},
 {id:'imports',label:'الاستيرادات',status:'explicit-empty',count:0,
  detail:'لا محرك استيراد بعد (Phase 45)؛ لا استيراد آلي ولا إضافة بلا مصدر مراجع',
  source:'لا سجل — صريح'},
 {id:'reviews',label:'المراجعات',status:'recorded',count:review.summary.total,
  detail:'قائمة مراجعة بشرية محلية القرار؛ عالية الأولوية '+
   review.summary.byPriority.high+'؛ مراجعون مسجلون '+
   review.summary.reviewersRecorded,
  source:'data/human-review/index.json'},
 {id:'conflicts',label:'التعارضات',status:'recorded',count:conflict.summary.total,
  detail:'محلولة '+conflict.summary.resolved+' وغير محلولة '+
   conflict.summary.unresolved+'؛ الطرفان معروضان بمصدرهما',
  source:'data/conflict/index.json'},
 {id:'missing',label:'البيانات المفقودة',status:'recorded',
  count:missing.summary.gapItems,
  detail:'بنود فجوة؛ عالية الأولوية '+missing.summary.byPriority.high+
   '؛ ممتلئ بلا مصدر معتمد '+missing.summary.filledInPhase,
  source:'data/missing-data/index.json'},
 {id:'quality',label:'جودة البيانات',status:'recorded',
  count:quality.summary.rules,
  detail:'قواعد تحقق؛ ناجحة '+quality.summary.passing+' ومنتظرة '+
   quality.summary.queued+'؛ مخالفات حرجة '+quality.summary.criticalViolations+
   '؛ درجة '+quality.summary.overallScore+'/100',
  source:'data/data-quality/index.json'},
 {id:'completeness',label:'اكتمال الجذور',status:'recorded',count:roots.length,
  detail:'متوسط اكتمال '+completeness.averageScore+'/100 بعشرة أبعاد مسجلة',
  source:'data/root-completeness/index.json'},
 {id:'versions',label:'الإصدارات',status:'recorded',count:versioned.summary.layers,
  detail:'طبقات مُصدَّرة؛ ملفات '+versioned.summary.files+
   ' ببصماتها؛ سجل تغيير '+versioned.summary.changelogEntries+' قيدًا',
  source:'data/versioned-data/index.json'},
 {id:'lineage',label:'سلسلة المصدر',status:'recorded',count:lineage.summary.chains,
  detail:'سلاسل؛ مراحل موثقة '+lineage.summary.recordedStages+' من '+
   lineage.summary.totalStages+'؛ فجوات صريحة '+lineage.summary.explicitGapStages,
  source:'data/data-lineage/index.json'},
 {id:'users',label:'المستخدمون',status:'explicit-empty',count:0,
  detail:'لا حسابات ولا خادم ولا تسجيل دخول؛ القرارات والإعدادات على هذا الجهاز فقط',
  source:'لا سجل — صريح'},
 {id:'logs',label:'السجلات',status:'local-only',count:0,
  detail:'سجل تدقيق محلي في متصفح هذا الجهاز (سقف 200 قيد)؛ لا يُرسل لأي خادم',
  source:'localStorage على الجهاز'},
 {id:'backups',label:'النسخ الاحتياطية',status:'recorded',
  count:lineage.summary.rawFiles,
  detail:'ملفات خام محفوظة لا تُنشر؛ نسخ بوابات محلية في مجلد البوابات؛ الرجوع يدوي موثق',
  source:'data/raw (جرد فقط) + phase backups'},
 {id:'health',label:'الصحة',status:'recorded',count:quality.summary.criticalViolations,
  detail:'مخالفات حرجة؛ تغطية محلل 98.53%؛ gold 14529/14544؛ الحي v80 والمحلي محتجَز',
  source:'data/data-quality + coverage'}];
const summary={sections:sections.length,
 recorded:sections.filter(s=>s.status==='recorded').length,
 explicitEmpty:sections.filter(s=>s.status==='explicit-empty').length,
 localOnly:sections.filter(s=>s.status==='local-only').length,
 roots:roots.length,records:missing.inventory.records,
 reviewTotal:review.summary.total,conflictTotal:conflict.summary.total,
 conflictResolved:conflict.summary.resolved,
 missingGaps:missing.summary.gapItems,
 qualityScore:quality.summary.overallScore,
 criticalViolations:quality.summary.criticalViolations,
 completenessAverage:completeness.averageScore,
 versionLayers:versioned.summary.layers,versionFiles:versioned.summary.files,
 lineageChains:lineage.summary.chains,
 lineageGaps:lineage.summary.explicitGapStages,
 users:0,imports:0,backend:false,accounts:false,auth:false};
const meta={phase:44,name:'ADMIN CENTER',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'مركز إدارة محلي على الجهاز فقط: لوحة تجمع حالة الجذور والكلمات والمصادر والمعاجم والاستيرادات والمراجعات والتعارضات والمستخدمين والسجلات والنسخ والصحة من طبقات مسجلة، بإعدادات وسجل تدقيق محليين وتصدير تقرير — بلا خادم ولا حسابات ولا تسجيل دخول ولا ادعاء حماية، وأفعال الإدارة لا تغيّر البيانات المنشورة.',
 method:'كل عدّ من بيان طبقته المسجلة (جودة/اكتمال/مراجعة/تعارض/مفقود/إصدارات/نسب) أو من البيانات نفسها؛ الاستيرادات والمستخدمون صفر صريح لأنه لا محرك استيراد ولا حسابات بعد؛ الإعدادات والسجل في localStorage على الجهاز بسقف معلن وتصدير JSON.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,sections,
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:ktb,elmVerses:elm,coveragePct:98.53,meanings:9176,senses:9266,
  evidence:85181,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 localSettings:{storageKey:'arumah-admin-settings-v1',
  fields:['density','showExplicitEmpty','auditCap'],
  defaults:{density:'comfortable',showExplicitEmpty:true,auditCap:200}},
 auditLog:{storageKey:'arumah-admin-audit-v1',cap:200,localOnly:true,
  events:['open','settings-change','export-report','clear-log']},
 limitations:['لا خادم ولا حسابات ولا مصادقة: أي شخص يفتح الصفحة على الجهاز يراها؛ لا ادعاء حماية أو صلاحيات.',
  'أفعال الإدارة قرارات وإعدادات وتصدير فقط؛ البيانات المنشورة لا تتغير من الواجهة.',
  'السجل والإعدادات محليان يمحوهما مسح بيانات المتصفح؛ لا مزامنة بين الأجهزة.',
  'الاستيرادات صفر صريح حتى محرك Phase 45 بمعاينة وتحقق ورجوع.'],
 entryCriteria:['أي قسم إداري جديد بعدّه من طبقة مسجلة أو صفر صريح معلن.',
  'أي حساب/خادم مستقبلًا بقرار معماري صريح لا ادعاء وهمي.',
  'أي فعل يغيّر بيانات منشورة ببوابة ونسخة احتياطية ورجوع موثق.'],
 sources:['data/data-quality/index.json','data/root-completeness/index.json',
  'data/human-review/index.json','data/conflict/index.json',
  'data/missing-data/index.json','data/versioned-data/index.json',
  'data/data-lineage/index.json']};
fs.mkdirSync(path.join(root,'data/admin-center'),{recursive:true});
fs.writeFileSync(path.join(root,'data/admin-center/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('sections',summary.sections,'recorded',summary.recorded,
 'empty',summary.explicitEmpty,'local',summary.localOnly,
 'review',summary.reviewTotal,'conflicts',summary.conflictTotal,
 'quality',summary.qualityScore,'completeness',summary.completenessAverage);
