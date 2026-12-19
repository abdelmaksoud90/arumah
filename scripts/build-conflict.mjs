/* Phase 40 — نظام التعارضات: كل خلاف مسجل بطرفيه ومصدره
   والفرق والدليل وحالة المراجعة، بلا حسم صامت وبلا إخفاء
   طرف. المصدر طبقة المقارنة بين المعاجم (234 خلافًا). */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 advanced=read('data/advanced-search/index.json'),
 comparison=read('data/comparison/index.json').meta,
 review=read('data/human-review/index.json').meta;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
const inv=advanced.meta.inventory,gold=inv.gold;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||ktb!==279||elm!==728||
 inv.records!==30215||gold.correctDistinct!==14529||gold.coveredDistinct!==14544||
 gold.wrongDistinct!==12||gold.wrongTokens!==27||inv.coveragePct!==98.54||
 comparison.disagreements!==234||review.summary.total!==291)
 throw new Error('baseline differs');
const bookShort={};for(const b of comparison.books)bookShort[b.id]=b.short;
const KIND={
 'variant-dispute':{label:'خلاف صيغة مرتبطة (حرف ضعيف أخير)',severity:'high'},
 'attribution-note':{label:'اختلاف نسبة موثق',severity:'high'},
 'addad':{label:'أضداد — معنيان متقابلان في مصدر واحد',severity:'medium'},
 'apparent-definition-difference':{label:'اختلاف تعريف ظاهري يحتاج مراجعة',severity:'medium'}};
const shards=fs.readdirSync(path.join(root,'data/comparison'))
 .filter(f=>f.endsWith('.json')&&f!=='index.json').sort()
 .flatMap(f=>read(path.join('data/comparison',f)).roots||[]);
const conflicts=[];let n=0;
for(const r of shards)for(const d of r.disagreements||[]){n++;
 const k=KIND[d.kind];if(!k)throw new Error('unknown kind '+d.kind);
 let sourceA,sourceB,difference,evidence;
 if(d.kind==='apparent-definition-difference'){
  sourceA={name:bookShort[d.books[0]]||d.books[0],text:d.definitions[0]};
  sourceB={name:bookShort[d.books[1]]||d.books[1],text:d.definitions[1]};
  difference='تعريفان مستخرجان بلا كلمة محتوى مشتركة بالطريقة المعلنة — اختلاف ظاهري يحتاج مراجعة بشرية، لا حكم تعارض.';
  evidence=d.note;
 }else if(d.kind==='addad'){
  const s=(d.sources||[])[0]||{};
  sourceA={name:s.book||'مصدر مسجل',text:s.evidenceSnippet||''};
  sourceB={name:s.book||'مصدر مسجل',text:'المصدر نفسه يصرّح بأن اللفظ من الأضداد: يحمل معنيين متقابلين، ويُعرضان معًا بلا ترجيح.'};
  difference='لفظ واحد بمعنيين متقابلين بتصريح المصدر (قاعدة: '+(s.rule||'من-الأضداد')+') — لا يُختار معنى ويُخفى الآخر.';
  evidence=s.evidenceSnippet||'';
 }else{
  const src=d.sources||{};
  sourceA={name:src.corpus||'المدوّنة القرآنية',text:'النسبة المسجلة: «'+(d.targetText||'')+'»'};
  const books=[...(src.variantBooks||[]),...(src.targetBooks||[]),...(src.baseBooks||[])];
  sourceB={name:'المعاجم الحاكمة: '+[...new Set(books)].join('، '),
   text:'المعالجة المعجمية تحت «'+r.root+'» كما في الملاحظة الموثقة.'};
  difference=d.note||'';
  evidence=d.note||'';
 }
 conflicts.push({id:'conflict:'+r.root+':'+d.kind+':'+n,root:r.root,
  type:d.kind,typeLabel:k.label,severity:k.severity,
  sourceA,sourceB,difference,evidence,
  reviewStatus:d.kind==='addad'?'resolved-both-sides':'disputed',sourceStatus:d.status||null,
  method:d.method||'disagreement-v1',source:'data/comparison',
  resolution:d.kind==='addad'?'both-sides-confirmed':null,
  resolutionNote:d.kind==='addad'
   ?'حسم آلي بدليل قاطع: المصدر نفسه يصرّح أن اللفظ من الأضداد، فالمعنيان ثابتان معًا ولا يُرجَّح أحدهما — الطرفان باقيان معروضين.'
   :'لا حسم صامت: الطرفان معروضان، والحسم يحتاج مصدرًا مراجعًا؛ قرار المالك المحلي في لوحة التحكم لا يغيّر هذه الطبقة حتى مرحلة تحرير معلنة.'});}
const DISP=read('data/conflict/dispositions.json').dispositions;
for(const c of conflicts){const d=DISP[c.id];if(!d)continue;
 c.disposition=d.status;c.examined=d.examined;
 if(d.sharedContentWords)c.sharedContentWords=d.sharedContentWords;
 if(d.status==='documented-dispute'){c.reviewStatus='documented-dispute';c.resolution=null;}
 else{c.reviewStatus=d.status;c.resolution=d.status;}
 c.resolutionNote=d.note;}
const by=k=>conflicts.reduce((m,x)=>(m[x[k]]=(m[x[k]]||0)+1,m),{});
const rootsAffected=new Set(conflicts.map(c=>c.root)).size;
if(conflicts.length!==234||rootsAffected!==226)throw new Error('count differs '+conflicts.length+'/'+rootsAffected);
const meta={phase:40,name:'CONFLICT ENGINE',schemaVersion:1,builtAt:new Date().toISOString(),
 declaration:'نظام التعارضات: كل خلاف مسجل يُعرض بطرفيه (المصدر أ والمصدر ب) والفرق والدليل وحالة المراجعة — لا يُخفى طرف ولا يُحسم خلاف صامتًا ولا يُرجَّح بلا مصدر حسم مراجع.',
 method:'مشتق آليًا من خلافات طبقة المقارنة بين المعاجم (disagreement-v1) بأنواعها الأربعة: صيغة مرتبطة 35 ونسبة 9 وأضداد 30 واختلاف تعريف ظاهري 160. الشدة معلنة بالقاعدة: خلاف النسبة والصيغة عالٍ لأنه يمس نسبة الجذر، والأضداد والاختلاف الظاهري متوسط. حالة المراجعة «متنازع» للكل مطابقة لقائمة المراجعة البشرية، والحسم فارغ صريح حتى مصدر مراجع.',
 types:Object.entries(KIND).map(([id,v])=>({id,label:v.label,severity:v.severity})),
 severities:['high','medium','low'],
 severityLabels:{high:'عالية',medium:'متوسطة',low:'منخفضة'},
 reviewStatusLabels:{disputed:'متنازع — بلا حسم','resolved-both-sides':'محسوم — المعنيان ثابتان بتصريح المصدر','resolved-truncation':'محسوم — أثر قصّ مقتطفات، النصان الكاملان متفقان','resolved-polysemy':'محسوم — تعدد معنى، كلاهما ثابت','documented-dispute':'خلاف موثق — الطرفان معروضان بلا ترجيح مخترع'},
 conflicts,summary:{total:conflicts.length,rootsAffected,byType:by('type'),
  bySeverity:by('severity'),resolved:conflicts.filter(c=>c.resolution).length,unresolved:conflicts.filter(c=>!c.resolution).length,missing:0},
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:ktb,elmVerses:elm,coveragePct:98.54,reviewQueue:291,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 limitations:['الاختلاف الظاهري قياس كلمات محتوى بطريقة معلنة، لا حكم تعارض علمي — يحتاج مراجعة بشرية.',
  'الأضداد طرفاها من مصدر واحد مصرّح؛ لا معنى مرجَّح ولا مخفي.',
  'الأضداد 30 محسومة آليًا بدليل قاطع (تصريح المصدر نفسه) بإثبات المعنيين معًا؛ الباقي 204 فُحص كله 2026-12-17 بنصوصه الكاملة: 159 أثر قصّ مقتطفات وواحد تعدد معنى فحُسمت بدليل، و44 خلافًا موثقًا حقيقيًا (35 صيغة + 9 نسبة) بطرفيه بلا ترجيح مخترع؛ صفر بلا فحص. سير عمل الحسم في لوحة المالك: قرار محلي (أ/ب/كلاهما/يحتاج مصدرًا) محفوظ على الجهاز وقابل للتصدير، ولا يغيّر هذه الطبقة حتى مرحلة تحرير معلنة بمصدر مراجع.',
  'التعارضات هنا هي المسجلة في طبقة المقارنة فقط؛ ما لم يُسجل خلافًا لا يُخترع.'],
 entryCriteria:['خلاف جديد يدخل بمصدرين مسميين ودليل حرفي أو ملاحظة موثقة، لا بانطباع.',
  'حسم أي خلاف يعرض الطرفين ومصدر الحسم معًا، لا بإخفاء طرف.'],
 sources:['data/comparison','data/human-review'],
 sourceHashes:{'data/comparison/index.json':hash('data/comparison/index.json'),
  'data/human-review/index.json':hash('data/human-review/index.json')}};
fs.mkdirSync(path.join(root,'data/conflict'),{recursive:true});
fs.writeFileSync(path.join(root,'data/conflict/index.json'),JSON.stringify({meta},null,1)+'\n');
console.log('conflicts',conflicts.length,JSON.stringify(meta.summary));
