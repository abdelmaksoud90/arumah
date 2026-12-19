/* Phase 37 — اكتمال الجذور: درجة حقيقية لكل جذر من طبقات مسجلة فقط.
   عشرة أبعاد × 10 = 100، كل بعد معرّف ومقيس بعدّ مسجل، والنقص فجوة
   معلنة في قائمة أولويات — لا جذر ولا معنى مخترع، ولا ادعاء «كل
   جذور العربية»: المقام اتحاد المصادر المعتمدة المسماة فقط. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 advanced=read('data/advanced-search/index.json'),
 meanings=loadMeaningsData().meanings,
 patterns=read('data/patterns.json'),
 lexiconIndex=read('data/lexicons/index.json'),
 derivIndex=read('data/derivatives/index.json');
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
const inv=advanced.meta.inventory,gold=inv.gold;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||ktb!==279||elm!==728||
 inv.records!==30215||gold.correctDistinct!==14529||gold.coveredDistinct!==14544||
 gold.wrongDistinct!==12||gold.wrongTokens!==27||inv.coveragePct!==98.54||
 meanings.length!==9280||patterns.patterns.length!==41||
 Object.keys(lexiconIndex.roots).length!==9290||
 Object.keys(derivIndex.roots).length!==1619||derivIndex.meta.totalLemmas!==4253)
 throw new Error('baseline differs');
const hyph=r=>r.letters.join('-');
const shardRoots=(dir)=>{const m=new Map();
 for(const f of fs.readdirSync(path.join(root,dir)).filter(f=>f.endsWith('.json')&&f!=='index.json').sort())
  for(const r of read(path.join(dir,f)).roots)m.set(r.root,r);
 return m;};
const dict=shardRoots('data/dictionary'),evid=shardRoots('data/evidence'),
 evol=shardRoots('data/evolution'),sem=shardRoots('data/semantic');
const lemmas=new Map(),posSets=new Map();
for(const f of fs.readdirSync(path.join(root,'data/derivatives')).filter(f=>f.endsWith('.json')&&f!=='index.json').sort())
 for(const r of read(path.join('data/derivatives',f))){
  lemmas.set(r.root,r.lemmas.length);
  posSets.set(r.root,new Set(r.lemmas.map(l=>l.pos).filter(Boolean)).size);}
const patCount=new Map();
for(const e of patterns.matrix.entries)patCount.set(e.root,(patCount.get(e.root)||0)+1);
const tierOf=v=>v>=75?'complete':v>=60?'advanced':v>=45?'medium':v>=30?'basic':'deficient';
const step=(v,steps)=>{for(const[lim,s]of steps)if(v>=lim)return s;return 0;};
const dimensions=[
 ['identity','الهوية','حروف الجذر ونوعه وطبقة توثيقه مسجلة في data/roots.json','10 عند تسجيل الحروف (3-5) والنوع أو كونه من العشرة الموثقة وطبقة التوثيق'],
 ['source','المصدر','عدد كتب المعاجم التسعة الحاضرة بمقتطف مسجل لهذا الجذر','round(الكتب الحاضرة/9×10) — المقام الكتب التسعة المعلنة'],
 ['meanings','المعاني','عدد الحسوس/الملخصات المسجلة في الطبقة الدلالية','0=0؛ 1=7؛ 2-8=8؛ 9+=10'],
 ['words','الكلمات','عدد لمّات المشتقات المسجلة للجذر','0=0؛ 1=4؛ 2=6؛ 3-4=8؛ 5+=10'],
 ['patterns','الأوزان','عدد الأوزان القانونية المثبتة للجذر في مصفوفة جذر×وزن','0=0؛ 1=5؛ 2=7؛ 3=8؛ 4=9؛ 5+=10'],
 ['morphology','الصرف','النوع المسجل وأقسام كلام اللمّات المسجلة','4 للنوع/الطول +3 لقسم كلام مسجل +3 لقسمين أو صيغ يدوية'],
 ['evidence','الشواهد','شواهد معجمية وقرآنية مسجلة في نظام الأدلة','5 للمعجمية +5 للقرآنية؛ الشعر والنثر شواهد مرتبطة بالجذر؛ الحديث والنقش صفر بلا مصدر مرخّص'],
 ['relations','العلاقات','علاقات وأقرب جذور وحقول دلالية مسجلة','0=0؛ 1=5؛ 2-3=7؛ 4+=10'],
 ['history','التاريخ','مداخل تطور دلالي مثبتة (attested) بمصادرها','0=0؛ 1-2=5؛ 3-5=7؛ 6-10=9؛ 11+=10'],
 ['context','السياق','آيات قرآنية مربوطة بالجذر سياقًا مسجلًا','0=2 إن حضر مقتطف معجمي وإلا 0؛ 1=5؛ 2-9=7؛ 10-99=9؛ 100+=10']
].map(([id,label,definition,rule])=>({id,label,definition,rule,max:10}));
const tiers=[
 ['complete','مكتمل نسبيًا',75,100],['advanced','متقدم',60,74],
 ['medium','متوسط',45,59],['basic','أساسي',30,44],['deficient','ناقص',0,29]
].map(([id,label,min,max])=>({id,label,min,max}));
const countFields=['books','senses','lemmas','patterns','pos','evidenceQuran','evidenceDictionary','relations','attested','verses','quranCount'];
const records=[];let evidenceTotal=0,sensesTotal=0,poetryTotal=0,proseTotal=0,hadithTotal=0,inscriptionTotal=0;
for(const r of roots){
 const h=hyph(r),d=dict.get(h),e=evid.get(h),v=evol.get(h),s=sem.get(h);
 if(!d||!e||!v||!s)throw new Error('missing layer record '+h);
 const books=d.completeness.booksPresent.length,senses=s.senses.length,
  lem=lemmas.get(h)||0,pat=patCount.get(h)||0,pos=posSets.get(h)||0,
  rel=s.relations.length+s.nearest.length+s.fields.length,
  att=v.counts.byClass.attested||0,verses=(quran.byRoot[h]||[]).length;
 evidenceTotal+=e.counts.total;poetryTotal+=e.counts.poetry||0;proseTotal+=e.counts.prose||0;hadithTotal+=e.counts.hadith||0;inscriptionTotal+=e.counts.inscription||0;sensesTotal+=senses;
 const scores=[
  (r.letters.length>=3&&r.letters.length<=5&&r.tier&&(r.kind||r.tier==='verified'))?10:0,
  Math.round(books/9*10),
  step(senses,[[9,10],[2,8],[1,7]]),
  step(lem,[[5,10],[3,8],[2,6],[1,4]]),
  step(pat,[[5,10],[4,9],[3,8],[2,7],[1,5]]),
  4+(pos>=1?3:0)+((pos>=2||(r.forms&&r.forms.length))?3:0),
  (e.counts.dictionary>0?5:0)+(e.counts.quran>0?5:0),
  step(rel,[[4,10],[2,7],[1,5]]),
  step(att,[[11,10],[6,9],[3,7],[1,5]]),
  step(verses,[[100,10],[10,9],[2,7],[1,5]])||(books>0?2:0)];
 const total=scores.reduce((a,b)=>a+b,0);
 records.push({root:h,total,tier:tierOf(total),scores,
  counts:[books,senses,lem,pat,pos,e.counts.quran,e.counts.dictionary,rel,att,verses,r.quranCount||0],
  quranCount:r.quranCount||0,letter:r.letters[0]});
}
if(evidenceTotal!==85181||sensesTotal!==9380)throw new Error('evidence/senses baseline differs '+evidenceTotal+'/'+sensesTotal);
const meaningRoots=records.filter(r=>r.counts[1]>0).length;
const complete4=records.filter(r=>r.counts[1]>0&&r.counts[0]>0&&r.counts[2]>0&&r.counts[9]>0).length;
const bare=records.filter(r=>r.counts[0]===0);
if(meaningRoots!==9290||bare.length!==12)throw new Error('completeness baseline differs '+meaningRoots+'/'+complete4);
const tierDist=tiers.map(t=>({...t,roots:records.filter(r=>r.tier===t.id).length}));
const dimAvg=dimensions.map((d,i)=>({id:d.id,label:d.label,
 average:Math.round(records.reduce((n,r)=>n+r.scores[i],0)/records.length*100)/100,
 zero:records.filter(r=>r.scores[i]===0).length,
 full:records.filter(r=>r.scores[i]===10).length}));
const gapCats=[
 ['bare-no-lexicon','عارٍ بلا مقتطف معجمي',r=>r.counts[0]===0],
 ['no-meaning','بلا معنى/حس مسجل',r=>r.counts[1]===0],
 ['quran-no-meaning','قرآني بلا معنى مسجل',r=>r.counts[9]>0&&r.counts[1]===0],
 ['no-derivatives','بلا لمّات مشتقات',r=>r.counts[2]===0],
 ['no-patterns','بلا وزن مثبت',r=>r.counts[3]===0],
 ['no-relations','بلا علاقات/حقول مسجلة',r=>r.counts[7]===0],
 ['no-quran-context','بلا سياق قرآني مربوط',r=>r.counts[9]===0],
 ['few-source-books','كتب حاضرة ≤2 من التسعة',r=>r.counts[0]<=2]
].map(([id,label,f])=>({id,label,roots:records.filter(f).length}));
const missing=r=>dimensions.filter((d,i)=>r.scores[i]<5).map(d=>d.label);
const byQuran=(a,b)=>b.quranCount-a.quranCount||a.root.localeCompare(b.root);
const queue=[];
for(const r of bare.slice().sort((a,b)=>a.root.localeCompare(b.root)))
 queue.push({priority:1,category:'bare-no-lexicon',root:r.root,score:r.total,tier:r.tier,quranCount:r.quranCount,missing:missing(r),reason:'لا مقتطف معجمي مسجل — يُملأ من مصدر معتمد أو يُوسم بحالة موثقة معلنة، لا صفحة فارغة صامتة'});
for(const r of records.filter(r=>r.counts[9]>0&&r.counts[1]===0).sort(byQuran).slice(0,40))
 queue.push({priority:2,category:'quran-no-meaning',root:r.root,score:r.total,tier:r.tier,quranCount:r.quranCount,missing:missing(r),reason:'جذر قرآني متكرر بلا معنى مسجل — الأولوية بعدّ الورود المسجل'});
for(const r of records.filter(r=>r.counts[9]>0&&r.counts[2]===0).sort(byQuran).slice(0,20))
 queue.push({priority:3,category:'quran-no-derivatives',root:r.root,score:r.total,tier:r.tier,quranCount:r.quranCount,missing:missing(r),reason:'جذر قرآني بلا لمّات مشتقات مسجلة'});
for(const r of records.filter(r=>r.counts[0]>0).sort((a,b)=>a.total-b.total||a.root.localeCompare(b.root)).slice(0,28))
 queue.push({priority:4,category:'lowest-score',root:r.root,score:r.total,tier:r.tier,quranCount:r.quranCount,missing:missing(r),reason:'أدنى درجة اكتمال بين ذوي المقتطف المعجمي'});
const outDir=path.join(root,'data/root-completeness');
fs.mkdirSync(outDir,{recursive:true});
const byLetter=new Map();
for(const r of records){if(!byLetter.has(r.letter))byLetter.set(r.letter,[]);byLetter.get(r.letter).push(r);}
const shards=[];
for(const letter of [...byLetter.keys()].sort()){
 const file=letter+'.json',list=byLetter.get(letter);
 const data={letter,count:list.length,roots:list.map(r=>[r.root,r.total,r.tier,r.scores,r.counts])};
 fs.writeFileSync(path.join(outDir,file),JSON.stringify(data)+'\n');
 shards.push({letter,file,roots:list.length,bytes:fs.statSync(path.join(outDir,file)).size,sha256:hash('data/root-completeness/'+file)});}
const meta={phase:37,name:'ROOT COMPLETENESS',schemaVersion:1,builtAt:new Date().toISOString(),
 declaration:'درجة اكتمال حقيقية لكل جذر من طبقات مسجلة فقط: عشرة أبعاد ×10، كل بعد بعدّ مسجل وقاعدة معلنة، والنقص فجوة في قائمة أولويات — لا جذر ولا معنى مخترع.',
 method:'الهوية والمصدر والمعاني والكلمات والأوزان والصرف والشواهد والعلاقات والتاريخ والسياق، من جذور/معاجم/دلالة/مشتقات/أوزان/أدلة/تطور/مصحف مسجلة؛ الدرجة مجموع الأبعاد وشرحها عدّ كل بعد وقاعدته.',
 coverageStandard:{denominator:'اتحاد المصادر المرجعية المعتمدة المسماة (معيار التغطية §§1،4) — لا مقام «كل جذور العربية» المطلق',
  lisan345:9263,reviewedAdditions:11,zeroDecisionRoots:7,expansion2Attested:21,union:9302,present:records.length,listCoveragePct:100,
  quranSourceRoots:1642,quranByRoot:Object.keys(quran.byRoot).length,
  quranCountRoots:roots.filter(r=>typeof r.quranCount==='number').length,
  complete4,meanings:meaningRoots,lexiconRoots:Object.keys(lexiconIndex.roots).length,
  derivativeRoots:Object.keys(derivIndex.roots).length,derivativeLemmas:derivIndex.meta.totalLemmas,bare:bare.length},
 dimensions,tiers,tierDistribution:tierDist,dimensionAverages:dimAvg,
 averageScore:Math.round(records.reduce((n,r)=>n+r.total,0)/records.length*100)/100,
 maxScore:Math.max(...records.map(r=>r.total)),minScore:Math.min(...records.map(r=>r.total)),
 gapCategories:gapCats,gapsQueue:queue,countFields,shards,
 inventory:{roots:records.length,records:inv.records,verses:6236,meanings:meaningRoots,
  senses:sensesTotal,evidence:evidenceTotal,patterns:41,complete4,bare:bare.length,
  quranMismatch:mismatch,ktbVerses:ktb,elmVerses:elm,gold,coveragePct:inv.coveragePct,
  hadithRecords:hadithTotal,poetryRecords:poetryTotal,proseRecords:proseTotal,inscriptionRecords:inscriptionTotal},
 limitations:[
  'الدرجة تقيس اكتمال السجل الحالي مقابل أبعاد معلنة، لا أهمية الجذر اللغوية ولا وجوده في العربية كلها.',
  'بعد المصدر مقامه الكتب التسعة؛ أقصى حاضر مقيس 5 كتب فأقصى درجته 6 — فجوة معلنة لا تُخفى.',
  'الشواهد الحديثية والشعرية والنثرية والنقشية صفر بلا مصدر موثق مرخّص، فلا تدخل الدرجة ولا تُدّعى.',
  'غياب وزن/علاقة/سياق يعني لا إثبات مسجل حاليًا، لا استحالة صرفية أو دلالية.',
  'قائمة الفجوات ترتيب عمل مقيس بالورود والدرجة، وملؤها بمصدر معتمد فقط — لا توليد معانٍ.'],
 entryCriteria:[
  'أي بعد جديد يحتاج تعريفًا وعدًّا مسجلًا وقاعدة درجات معلنة قبل إعلانه.',
  'أي مصدر جديد يدخل المقام بعد التحقق من ترخيصه ومصدره في سجل المصادر.'],
 sources:['data/roots.json','data/meanings/index.json','data/patterns.json','data/quran.json',
  'data/dictionary/index.json','data/evidence/index.json','data/evolution/index.json',
  'data/semantic/index.json','data/derivatives/index.json','data/lexicons/index.json',
  'data/advanced-search/index.json'].map(p=>({path:p,sha256:hash(p)}))};
fs.writeFileSync(path.join(outDir,'index.json'),JSON.stringify({meta},null,1)+'\n');
console.log('root-completeness:',records.length,'roots avg',meta.averageScore,
 'tiers',tierDist.map(t=>t.id+'='+t.roots).join(' '),'queue',queue.length,'shards',shards.length);
