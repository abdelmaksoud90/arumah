/* Phase 60 — Benchmark: مقارنة مرجعية في 9 أبعاد بقيم أرومة المقيسة
   من بياناتها نفسها، ومراجع خارجية معلنة «غير مقيسة» بلا رقم مخترع،
   وقياسات أداء Node قابلة للتكرار بوسيط وميزانية وعتبة تراجع معلنة. */
import fs from 'node:fs'; import path from 'node:path';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const size=p=>fs.statSync(path.join(root,p)).size;
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 dict=read('data/dictionary/index.json').meta,
 sem=read('data/semantic/index.json').meta,
 completeness=read('data/root-completeness/index.json').meta,
 quality=read('data/data-quality/index.json').meta,
 lineage=read('data/data-lineage/index.json').meta,
 perf=read('data/performance/index.json').meta;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||records!==30215||
 coverage.analyzedDistinctPct!==98.54||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544)
 throw new Error('baseline differs');
const html=raw('index.html');
const navButtons=(html.match(/class="browse-btn"/g)||[]).length;
const views=(html.match(/class="corpus-view"/g)||[]).length;
/* قياسات أداء قابلة للتكرار: إحماء ثم تكرارات، وسيط وp95 وأدنى */
function bench(id,label,budgetMs,iterations,fn){
 for(let i=0;i<3;i++)fn();
 const times=[];let result;
 for(let i=0;i<iterations;i++){
  const t0=performance.now();result=fn();
  times.push(performance.now()-t0);}
 times.sort((a,b)=>a-b);
 const median=times[Math.floor(times.length/2)];
 const p95=times[Math.min(times.length-1,Math.floor(times.length*0.95))];
 const r2=x=>Math.round(x*100)/100;
 return {id,label,iterations,resultCount:result,
  medianMs:r2(median),p95Ms:r2(p95),minMs:r2(times[0]),
  budgetMs,regressionThresholdMs:budgetMs,
  pass:median<=budgetMs,
  method:'Node performance.now بعد 3 إحماءات؛ الوسيط أساس الحكم'};
}
const rootsText=raw('data/roots.json');
const wordIndex=read('data/word-index.json');
const wordFinder=read('data/word-finder/index.json');
const advShardFile='data/advanced-search/'+
 read('data/advanced-search/index.json').shards[0].file;
const advShardText=raw(advShardFile);
const kgIndex=read('data/knowledge-graph/index.json');
const kgShardFile='data/knowledge-graph/'+kgIndex.shards[0].file;
const kgShardText=raw(kgShardFile);
const benchmarks=[
 bench('roots-parse','تحليل roots.json كاملًا',150,30,
  ()=>JSON.parse(rootsText).length),
 bench('root-search-scan','مسح بحث جذور بجزء نصي',50,100,
  ()=>roots.filter(r=>(r.root||'').includes('كتب')).length),
 bench('word-index-lookup','بحث كلمة في فهرس الكلمات',5,200,
  ()=>wordIndex['كتاب']?1:0),
 bench('word-finder-filter','ترشيح سجلات باحث الكلمات',150,50,
  ()=>wordFinder.records.filter(r=>r[1]!==null).length),
 bench('advanced-shard-parse','تحليل شريحة بحث متقدم',300,30,
  ()=>Object.keys(JSON.parse(advShardText)).length),
 bench('graph-shard-parse','تحليل شريحة رسم معرفي',300,30,
  ()=>Object.keys(JSON.parse(kgShardText)).length),
 bench('quran-verse-lookup','جلب آية وروابط جذر',5,200,
  ()=>(quran.byRoot['ك-ت-ب']||[]).length),
 bench('export-stringify','تصدير الجذور JSON',300,30,
  ()=>JSON.stringify(roots).length),
];
const ext={status:'not-measured-external',value:null,
 reason:'لا قياس خارجي موثق مرخّص على القرص؛ لا رقم منقول بلا مصدر وطريقة'};
const dimensions=[
 {id:'root-coverage',label:'تغطية الجذور',
  arumah:{roots:roots.length,records,
   quranicRootsLinked:Object.keys(quran.byRoot).length,
   complete4:completeness.inventory.complete4,
   bare:completeness.inventory.bare,
   completenessAverage:completeness.averageScore},
  reference:{classes:['معاجم جذور مطبوعة','قوائم جذور رقمية'],...ext}},
 {id:'search',label:'البحث',
  arumah:{coveragePct:coverage.analyzedDistinctPct,
   goldCorrect:coverage.goldCorrectDistinct,
   goldCovered:coverage.goldCoveredDistinct,
   wordIndexEntries:Object.keys(wordIndex).length,
   surfaces:['رئيسية','جملة','متقدم','منشئ استعلامات','باحث جذور',
    'باحث كلمات','صفر نتائج']},
  reference:{classes:['محركات بحث معجمية','مدونات محللة صرفيًا'],...ext}},
 {id:'morphology',label:'الصرف',
  arumah:{patterns:41,lemmas:lexical.lemmas,forms:lexical.forms,
   goldWrong:12,goldWrongTokens:27,override:0},
  reference:{classes:['محللات صرفية عربية','قواعد أوزان مرجعية'],...ext}},
 {id:'dictionary-depth',label:'عمق المعاجم',
  arumah:{books:dict.books.length,entries:dict.entries,
   rootsWithEntries:dict.rootsWithEntries,
   definitionsExtracted:dict.definitionsExtracted,
   truncatedExcerpts:dict.truncatedExcerpts,
   editionKnown:dict.editionKnown,pageKnown:dict.pageKnown},
  reference:{classes:['المعاجم التسعة نفسها كاملة','منصات معجمية رقمية'],...ext}},
 {id:'semantic-tools',label:'الأدوات الدلالية',
  arumah:{senses:sem.senses,rootsWithSenses:sem.rootsWithSenses,
   fieldAssignments:sem.fieldAssignments,fields:sem.fieldCount,
   meaningsRoots:completeness.inventory.meanings},
  reference:{classes:['شبكات دلالية عربية','معاجم مترادفات'],...ext}},
 {id:'research-tools',label:'أدوات البحث العلمي',
  arumah:{evidence:completeness.inventory.evidence,
   verses:Object.keys(quran.verses).length,
   tools:['مدونات','رسم معرفي','مساحة بحث','تصدير أكاديمي',
    'مساعد مؤسس','مقارنة معاجم','تطور معنى']},
  reference:{classes:['منصات نصوص كلاسيكية','أدوات مدونات عربية'],...ext}},
 {id:'ux',label:'تجربة الاستخدام',
  arumah:{navButtons,views,homepageBytes:size('index.html'),
   rtl:true,darkMode:true,mobileFirst:true},
  reference:{classes:['منصات معجمية عربية حديثة'],...ext}},
 {id:'performance',label:'الأداء',
  arumah:{benchmarks:benchmarks.length,
   budgetFailures:benchmarks.filter(b=>!b.pass).length,
   performanceBudgets:perf.budgets.length,
   performanceBudgetFailures:perf.budgets.filter(b=>!b.pass).length},
  reference:{classes:['مواقع ثابتة مماثلة الحجم'],...ext}},
 {id:'data-transparency',label:'شفافية البيانات',
  arumah:{qualityScore:quality.summary.overallScore,
   criticalViolations:quality.summary.criticalViolations,
   lineageChains:lineage.summary.chains,
   lineageGapStages:lineage.summary.explicitGapStages,
   hadithRecords:completeness.inventory.hadithRecords,poetryRecords:completeness.inventory.poetryRecords,proseRecords:completeness.inventory.proseRecords,
   inscriptionRecords:completeness.inventory.inscriptionRecords},
  reference:{classes:['مجموعات بيانات مفتوحة موثقة المصدر'],...ext}},
];
const meta={phase:60,name:'Benchmark',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'مقارنة مرجعية صادقة: قيم أرومة مقيسة من بياناتها، وكل مرجع خارجي «غير مقيس» بلا رقم مخترع حتى يدخل بمصدر وطريقة موثقين؛ قياسات الأداء من Node على هذا الجهاز لا من هاتف، والوسيط أساس الحكم على الميزانية.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 inventory:{roots:roots.length,records,verses:6236,quranMismatch:mismatch,
  ktb:279,alm:728,coveragePct:98.54,goldCorrect:14529,
  goldCovered:14544,wrong:12,override:0},
 summary:{dimensions:dimensions.length,
  externalMeasured:dimensions.filter(d=>
   d.reference.status==='measured').length,
  benchmarks:benchmarks.length,
  budgetFailures:benchmarks.filter(b=>!b.pass).length,
  homepageBytes:size('index.html'),navButtons,views,
  fetchedOnHomepage:false,precached:false},
 dimensions,benchmarks,
 regressionRule:'تراجع معلن إن تجاوز وسيط أي قياس ميزانيته في إعادة قياس على الجهاز نفسه؛ التوقيتات تختلف بالجهاز فلا تُقارن بين أجهزة بلا إعادة خط أساس.',
 limitations:[
  'لا مقارنة عددية مع مرجع خارجي حتى يتوفر قياس موثق المصدر والطريقة والرخصة.',
  'قياسات Node لا تمثل هاتف المستخدم؛ الفحص البصري والأداء الحقيقي على هاتفه.',
  'مقتطفات المعاجم أفضل-4 ومقتطعة، فعمق المعاجم دون النصوص الكاملة.',
  'حديث وشعر ونثر ونقش صفر صريح بلا مصدر موثق مرخّص.'],
 entryCriteria:[
  'مرجع خارجي يدخل برقم ومصدر وطريقة قياس وتاريخ ورخصة موثقة.',
  'إعادة قياس الأداء على الجهاز نفسه قبل الحكم على تراجع.',
  'لا ترتيب «الأفضل» بلا قياسات خارجية موثقة لكل الأبعاد.'],
 sources:['data/roots.json','data/quran.json','data/lexical/index.json',
  'data/analyzer-coverage.json','data/dictionary/index.json',
  'data/semantic/index.json','data/root-completeness/index.json',
  'data/data-quality/index.json','data/data-lineage/index.json',
  'data/performance/index.json','data/word-index.json',
  'data/word-finder/index.json','data/advanced-search/',
  'data/knowledge-graph/']};
fs.mkdirSync(path.join(root,'data/benchmark'),{recursive:true});
fs.writeFileSync(path.join(root,'data/benchmark/index.json'),
 JSON.stringify({meta},null,1));
console.log('benchmark dimensions',dimensions.length,
 'benchmarks',benchmarks.map(b=>b.id+':'+b.medianMs+'ms').join(' '),
 'failures',meta.summary.budgetFailures);
