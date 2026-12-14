/* Phase 39 — المراجعة البشرية: قائمة انتظار من عناصر مسجلة فقط
   (حسوس مسودة، خلافات معجمية معروضة بطرفيها، جذور عارية،
   مشاكل جودة في الانتظار) بحالات ست وأولوية ومصدر. القرارات
   بشرية محلية على الجهاز فقط باسم مراجع وتاريخ يدخلهما
   المستخدم — لا حساب ولا خادم ولا مراجع مخترع، ولا قرار
   يغيّر البيانات المنشورة. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 advanced=read('data/advanced-search/index.json'),
 semantic=read('data/semantic/index.json').meta,
 comparison=read('data/comparison/index.json').meta,
 quality=read('data/data-quality/index.json').meta,
 zero=read('data/zero-result/index.json').meta;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
const inv=advanced.meta.inventory,gold=inv.gold;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9281||Object.keys(quran.verses).length!==6236||mismatch||ktb!==279||elm!==728||
 inv.records!==30194||gold.correctDistinct!==14529||gold.coveredDistinct!==14544||
 gold.wrongDistinct!==12||gold.wrongTokens!==27||inv.coveragePct!==98.53||
 semantic.draftSenses!==29||comparison.disagreements!==234||comparison.rootsNoEntry!==12||
 quality.summary.queued!==16||quality.overallScore!==84.78||
 roots.some(r=>r.verifiedBy)) throw new Error('baseline differs');
const shards=dir=>fs.readdirSync(path.join(root,'data',dir))
 .filter(f=>f.endsWith('.json')&&f!=='index.json').sort()
 .flatMap(f=>read(path.join('data',dir,f)).roots||[]);
const queue=[];
for(const r of shards('semantic'))for(const s of r.senses||[])
 if(s.status==='draft-unreviewed')queue.push({id:'review:'+s.id,type:'draft-sense',
  root:r.root,title:'حس مسودة — لم تُراجَع: '+s.text,
  detail:s.evidence.note,source:'data/semantic ('+s.source+')',
  priority:'high',status:'needs-review'});
const KIND={'variant-dispute':['خلاف صيغة مرتبطة','high'],
 'attribution-note':['ملاحظة نسبة','high'],'addad':['أضداد','medium'],
 'apparent-definition-difference':['اختلاف تعريف ظاهري','medium']};
let dn=0;
for(const r of shards('comparison')){
 for(const d of r.disagreements||[]){dn++;
  const[label,priority]=KIND[d.kind]||[d.kind,'medium'];
  queue.push({id:'review:disagreement:'+r.root+':'+d.kind+':'+dn,
   type:'disagreement',root:r.root,title:label+' — '+r.root,
   detail:(d.note||'')+((d.definitions||[]).length?' | '+d.definitions.join(' ‖ '):''),
   source:'data/comparison ('+(d.method||'disagreement-v1')+')',
   priority,status:'disputed'});}
 if(r.status==='no-entry-recorded')queue.push({id:'review:bare:'+r.root,
  type:'bare-root',root:r.root,title:'جذر عارٍ بلا مدخل معجمي مسجل — '+r.root,
  detail:r.emptyNote,source:'data/comparison',priority:'high',status:'needs-review'});}
for(const i of quality.issues)queue.push({id:'review:quality:'+i.id,type:'quality-gap',
 root:null,title:'['+i.layer+'] '+i.definition,
 detail:'مخالفات '+i.violations+' من '+i.checked+' ('+i.violationPct+'%) — الإجراء: '+i.action,
 source:'data/data-quality',priority:i.severity==='info'?'low':i.severity,status:'new'});
const by=(k)=>queue.reduce((m,x)=>(m[x[k]]=(m[x[k]]||0)+1,m),{});
const meta={phase:39,name:'HUMAN REVIEW',schemaVersion:1,builtAt:new Date().toISOString(),
 declaration:'قائمة مراجعة بشرية من عناصر مسجلة فقط: حسوس مسودة وخلافات معجمية بطرفيها وجذور عارية ومشاكل جودة في الانتظار، بحالات ست (جديد/يحتاج مراجعة/موثّق/متنازع/مرفوض/مهمل) وأولوية ومصدر لكل عنصر. القرار بشري محلي على جهاز المستخدم فقط باسم مراجع وملاحظات وتاريخ يدخلها بنفسه، قابل للتصدير والاستيراد JSON، ولا يغيّر أي بيانات منشورة ولا يملأ verifiedBy — لا حساب ولا خادم ولا مراجع مخترع.',
 method:'العناصر مشتقة آليًا من طبقات مسجلة بعدّ مقيس: مسودة semantic حيث status=draft-unreviewed؛ خلافات comparison بأنواعها الأربعة؛ عارية حيث status=no-entry-recorded؛ مشاكل data-quality في الانتظار. الحالة الابتدائية معلنة لكل نوع، والقرارات المحلية (اعتماد/رفض/تعليم متنازع/إهمال) تُحفظ في localStorage بمفتاح معلن وتُصدَّر/تُستورد JSON بتحقق من المعرف والحالة. سجل صفر النتائج المحلي (Phase 31) يُستورد عناصرَ جديدة بمعرفات مشتقة من محتواه بلا تكرار.',
 statuses:['new','needs-review','verified','disputed','rejected','deprecated'],
 statusLabels:{new:'جديد','needs-review':'يحتاج مراجعة',verified:'موثّق',
  disputed:'متنازع',rejected:'مرفوض',deprecated:'مهمل'},
 decisions:{approve:'verified',reject:'rejected',flag:'disputed',deprecate:'deprecated'},
 priorities:['critical','high','medium','low'],
 storageKey:'arumah-human-review-v1',zeroLogKey:'arumah-zero-result-log-v1',
 queue,summary:{total:queue.length,byType:by('type'),byStatus:by('status'),
  byPriority:by('priority'),draftSenses:29,disagreements:234,bareRoots:12,
  qualityGaps:16,verifiedByFilled:0,reviewersRecorded:0},
 inventory:{roots:9281,records:30194,verses:6236,quranMismatch:mismatch,
  ktbVerses:ktb,elmVerses:elm,coveragePct:98.53,qualityScore:84.78,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 limitations:['القرارات محلية على الجهاز فقط: مسح بيانات المتصفح يمحوها، والتصدير JSON هو النسخة القابلة للنقل — لا مزامنة ولا حساب.',
  'اعتماد عنصر محليًا لا يغيّر البيانات المنشورة ولا يملأ verifiedBy؛ الإدخال في البيانات يحتاج مرحلة تحرير بمصدر مراجع.',
  'اسم المراجع وتاريخه يدخلهما المستخدم بنفسه؛ لا تحقق هوية ولا مراجع مسجل مسبقًا.',
  'عناصر الفجوات الجماعية (مثل جذور بلا معنى 8964) عنصر واحد بعدّها في قائمة الجودة، لا 8964 عنصرًا منفصلًا.'],
 entryCriteria:['قرار يُدخل في البيانات فقط بمصدر معتمد مراجع ومرحلة تحرير معلنة، لا من هذه القائمة مباشرة.',
  'حس مسودة يُوثَّق باقتباس حرفي من كتاب مسمى أو يبقى مسودة موسومة.',
  'خلاف يُحسم بعرض طرفيه ومصدر الحسم، لا بإخفاء طرف.'],
 sources:['data/semantic','data/comparison','data/data-quality','data/zero-result','data/roots.json'],
 sourceHashes:{'data/semantic/index.json':hash('data/semantic/index.json'),
  'data/comparison/index.json':hash('data/comparison/index.json'),
  'data/data-quality/index.json':hash('data/data-quality/index.json'),
  'data/roots.json':hash('data/roots.json')}};
fs.mkdirSync(path.join(root,'data/human-review'),{recursive:true});
fs.writeFileSync(path.join(root,'data/human-review/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('human-review queue',queue.length,JSON.stringify(meta.summary));
