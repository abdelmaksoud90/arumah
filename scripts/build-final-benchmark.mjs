/* Phase 76 — Final Benchmark: إعادة القياس المرجعي بعد الإصلاحات:
   أبعاد Phase 60 التسعة معاد حسابها من البيانات الحالية، ومجموعة
   Phase 61 معاد تسجيلها ببحث فهرس حرفي معلن عدم استقلاله،
   وقياسات أداء Phase 60 الثمانية بميزانياتها نفسها. كل مرجع
   خارجي «غير مقيس» بقيمة null وسبب صريح — لا رقم مخترع.
   المصحف حرفي وس-أ-ل بنص صاحب العمل بلا مساس. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const size=p=>fs.statSync(path.join(root,p)).size;
const html=raw('index.html');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 dict=read('data/dictionary/index.json').meta,
 sem=read('data/semantic/index.json').meta,
 completeness=read('data/root-completeness/index.json').meta,
 quality=read('data/data-quality/index.json').meta,
 lineage=read('data/data-lineage/index.json').meta,
 perf=read('data/performance/index.json').meta,
 bench60=read('data/benchmark/index.json').meta,
 dataset=read('data/benchmark-dataset/index.json').meta,
 wordIndex=read('data/word-index.json');
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||records!==30215||
 coverage.analyzedDistinctPct!==98.53||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544||
 coverage.wrongDistinct!==12||coverage.goldParticleOverrideDistinct!==0)
 throw new Error('baseline differs');
/* إعادة تسجيل مجموعة القياس: بحث حرفي في فهرس الكلمات،
   والغائب خطأ في المقام لا يُحذف؛ 100% متوقعة لأن الجذر
   المسجل من الفهرس نفسه — ليست دقة محلل مستقلة */
const forms=new Set();
for(const f of fs.readdirSync(path.join(root,'data/lexical/forms')))
 if(f.endsWith('.json'))
  for(const r of read('data/lexical/forms/'+f).records)
   forms.add(r.normalizedForm);
let rootCorrect=0,rootTotal=0,searchHit=0,withPattern=0;
const splits={train:0,dev:0,test:0};
for(const i of dataset.items){
 splits[i.split]++;
 const p=wordIndex[i.input]||null;
 if(i.expected.root){rootTotal++;if(p===i.expected.root)rootCorrect++;}
 if(p||forms.has(i.input))searchHit++;
 if(i.expected.pattern)withPattern++;}
const datasetRescore={
 items:dataset.items.length,
 uniqueInputs:new Set(dataset.items.map(i=>i.input)).size,
 categories:dataset.categories.map(c=>({id:c.id,count:c.count})),
 modernItems:dataset.summary.modernItems,splits,
 baseline:{method:'بحث حرفي في data/word-index.json بالمدخل كما هو (لا تحليل صرفي)',
  rootAccuracy:{correct:rootCorrect,total:rootTotal,
   pct:Math.round(rootCorrect/rootTotal*10000)/100},
  searchHit:{correct:searchHit,total:dataset.items.length,
   pct:Math.round(searchHit/dataset.items.length*10000)/100},
  patternCoverage:{withPattern,total:dataset.items.length,
   pct:Math.round(withPattern/dataset.items.length*10000)/100},
  patternAccuracy:null,
  patternNote:'لا خط أساس وزن مستقل؛ الوزن المتوقع مسجل في العنصر لتسجيل توقعات خارجية'},
 recordedBaseline:dataset.scoring.baseline,
 matchesRecorded:rootCorrect===dataset.scoring.baseline.rootAccuracy.correct&&
  rootTotal===dataset.scoring.baseline.rootAccuracy.total&&
  searchHit===dataset.scoring.baseline.searchHit.correct&&
  withPattern===dataset.scoring.baseline.patternCoverage.withPattern};
/* قياسات الأداء الثمانية بميزانيات Phase 60 نفسها بلا تخفيف */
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
 const before=bench60.benchmarks.find(b=>b.id===id);
 return {id,label,iterations,resultCount:result,
  medianMs:r2(median),p95Ms:r2(p95),minMs:r2(times[0]),
  budgetMs,regressionThresholdMs:budgetMs,
  phase60MedianMs:before?before.medianMs:null,
  pass:median<=budgetMs,
  method:'Node performance.now بعد 3 إحماءات؛ الوسيط أساس الحكم'};
}
const rootsText=raw('data/roots.json');
const wordFinder=read('data/word-finder/index.json');
const advShardText=raw('data/advanced-search/'+
 read('data/advanced-search/index.json').shards[0].file);
const kgShardText=raw('data/knowledge-graph/'+
 read('data/knowledge-graph/index.json').shards[0].file);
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
const count=(s,re)=>(s.match(re)||[]).length;
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
const navButtons=count(navHtml,/class="browse-btn"/g);
const groupCounts=[...navHtml.matchAll(/nav-group[^>]*>([\s\S]*?)(?=nav-group|<\/nav>|$)/g)]
 .map(m=>count(m[1],/class="browse-btn"/g)).filter(n=>n>0);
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
   goldWrong:coverage.wrongDistinct,goldWrongTokens:27,
   override:coverage.goldParticleOverrideDistinct},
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
  arumah:{navButtons,views:viewIds.length,homepageBytes:size('index.html'),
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
/* مقارنة أبعاد Phase 60 المسجلة بالمعاد حسابها (عدا ux/performance
   المتغيرين بنمو الواجهة والقياس) */
const stableIds=['root-coverage','search','morphology','dictionary-depth',
 'semantic-tools','research-tools','data-transparency'];
const dimensionDiffs=stableIds.filter(id=>{
 const a=dimensions.find(d=>d.id===id).arumah;
 const b=bench60.dimensions.find(d=>d.id===id).arumah;
 return JSON.stringify(a)!==JSON.stringify(b);});
const meanings=loadMeaningsData().meanings;
const sal=meanings.find(m=>m.root==='س-أ-ل');
const markers={
 salVerbatim:!!sal&&sal.summary.startsWith('السؤال: طلبُ الشيءِ أو الخبر'),
 swV125:['sw.js','assets/sw.js'].every(f=>raw(f).includes('arumah-static-v148')),
 registryLazyFetch:(html.match(/data\/final-benchmark/g)||[]).length===1,
 registryNotPrecached:!raw('sw.js').includes('data/final-benchmark'),
 textContentOnly:!html.includes('finalBenchmarkResultEl.innerHTML')&&
  html.includes('finalBenchmarkStatsEl.textContent'),
 externalNullDeclared:dimensions.every(d=>
  d.reference.status==='not-measured-external'&&d.reference.value===null)};
const dataLayers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').length;
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
const C=(id,label,count,pass,evidence)=>({id,label,count,pass:!!pass,evidence});
const rows=[
 C('dimensions','أبعاد المقارنة التسعة معاد حسابها',dimensions.length,
  dimensions.length===9&&dimensionDiffs.length===0,
  'قيم أرومة في الأبعاد الثابتة السبعة مطابقة لمسجل Phase 60 اختلافات '+dimensionDiffs.length+' (جذور '+roots.length+' وسجلات '+records+' وتغطية '+coverage.analyzedDistinctPct+'% وgold '+coverage.goldCorrectDistinct+'/'+coverage.goldCoveredDistinct+' ومعاجم '+dict.books.length+' كتب و'+dict.entries+' مدخلًا وحسوس '+sem.senses+' وأدلة '+completeness.inventory.evidence+')، وبعدا UX والأداء محدثان بنمو الواجهة والقياس الجديد'),
 C('external-null','مراجع خارجية غير مقيسة معلنة',
  dimensions.filter(d=>d.reference.value===null).length,
  markers.externalNullDeclared,
  'كل مرجع خارجي في الأبعاد التسعة status=not-measured-external وقيمته null بسبب صريح؛ لا رقم مخترع ولا ترتيب «الأفضل» حتى يدخل مرجع بمصدر وطريقة ورخصة موثقة'),
 C('dataset-rescore','مجموعة القياس معاد تسجيلها',datasetRescore.items,
  datasetRescore.matchesRecorded&&datasetRescore.modernItems===0,
  'عناصر '+datasetRescore.items+' في 10 فئات (100 في 9 والحديثة 0 صفر صريح) ومدخلات فريدة '+datasetRescore.uniqueInputs+' وتقسيم '+splits.train+'/'+splits.dev+'/'+splits.test+'؛ خط أساس بحث فهرس حرفي: جذر '+rootCorrect+'/'+rootTotal+' وإصابة بحث '+searchHit+'/'+datasetRescore.items+' وتغطية وزن '+withPattern+' بلا خط أساس وزن مستقل — 100% متوقعة لأن الجذر المسجل من الفهرس نفسه، ليست دقة محلل مستقلة'),
 C('timings','قياسات الأداء الثمانية بميزانياتها',benchmarks.length,
  benchmarks.every(b=>b.pass),
  benchmarks.map(b=>b.label+' وسيط '+b.medianMs+'ms/ميزانية '+b.budgetMs+'ms').join('؛ ')+'؛ فشل ميزانية '+benchmarks.filter(b=>!b.pass).length+' وقاعدة التراجع قائمة: تجاوز الوسيط ميزانيته في إعادة قياس على الجهاز نفسه'),
 C('performance-budgets','ميزانيات الأداء العشر',perf.budgets.length,
  perf.budgets.every(b=>b.pass),
  'ميزانيات Phase 55 العشر مسجلة ناجحة '+perf.budgets.filter(b=>b.pass).length+'/'+perf.budgets.length+' بحدودها نفسها بلا تخفيف، وأعيد فحصها في Phase 72'),
 C('gold','gold والتغطية بلا تراجع',coverage.goldCorrectDistinct,
  coverage.goldCorrectDistinct===14529&&coverage.goldCoveredDistinct===14544&&
   coverage.wrongDistinct===12&&coverage.goldParticleOverrideDistinct===0&&
   coverage.analyzedDistinctPct===98.53,
  'gold '+coverage.goldCorrectDistinct+'/'+coverage.goldCoveredDistinct+' وخاطئ '+coverage.wrongDistinct+'/27 وتجاوز '+coverage.goldParticleOverrideDistinct+'/0 والتغطية '+coverage.analyzedDistinctPct+'%'),
 C('quran-controls','المصحف حرفي والضوابط',6236,
  mismatch===0&&wordIndex['كتاب']==='ك-ت-ب'&&wordIndex['يبكون']==='ب-ك-و'&&
   !wordIndex['كمبيوتر']&&wordIndex['منا']==='م-ن-ن'&&markers.salVerbatim,
  'مصحف حرفي 6,236/6,236 وك-ت-ب 279 وع-ل-م 728؛ س-أ-ل بنص صاحب العمل بلا مساس؛ كتاب←ك-ت-ب ويبكون←ب-ك-و وكمبيوتر غائب ومنا←م-ن-ن'),
 C('reachability','قابلية الوصول والواجهة',viewIds.length,
  navButtons===59&&viewIds.length===65&&
   ids.length===new Set(ids).size&&Object.values(markers).every(Boolean),
  'تنقل '+navButtons+' زرًا بمجموعات '+groupCounts.join('/')+' وعروض '+viewIds.length+' ومعرّفات '+ids.length+' بتكرار '+(ids.length-new Set(ids).size)+' وطبقات بيانات '+dataLayers+' وأجنحة '+suites.length+'؛ سجل كسول لا يُجلب عند الرئيسية ولا يُحفظ مسبقًا وعرضه بـtextContent فقط'),
 C('fixes','إصلاحات مطبقة',0,benchmarks.every(b=>b.pass)&&
   dimensionDiffs.length===0&&datasetRescore.matchesRecorded,
  'لا تراجع قياس ولا اختلاف بعد ثابت ولا اختلاف تسجيل مجموعة، فلا عيب مثبت والإصلاحات المطبقة 0 ولا تغيير بيانات ولا سلوك'),
 C('partial','الجزئي المعلن',4,true,
  'لا مقارنة عددية خارجية بلا قياس موثق؛ توقيتات Node لا تمثل الهاتف؛ خط أساس المجموعة غير مستقل معلن؛ الفحص البصري على هاتف المستخدم بعد تحققه والنشر')];
const meta={phase:76,name:'Final Benchmark',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'إعادة قياس مرجعي بعد الإصلاحات: أبعاد Phase 60 التسعة معاد حسابها من البيانات الحالية، ومجموعة Phase 61 معاد تسجيلها ببحث فهرس حرفي معلن عدم استقلاله، وقياسات أداء ثمانية بميزانيات Phase 60 نفسها. كل مرجع خارجي «غير مقيس» بقيمة null وسبب صريح — لا رقم مخترع ولا ترتيب «الأفضل». المصحف حرفي وس-أ-ل بنص صاحب العمل بلا مساس.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 inventory:{roots:roots.length,records,
  verses:Object.keys(quran.verses).length,quranMismatch:mismatch,
  ktb:quran.byRoot['ك-ت-ب'].length,alm:quran.byRoot['ع-ل-م'].length,
  coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,
  goldCovered:coverage.goldCoveredDistinct,
  wrong:coverage.wrongDistinct,override:coverage.goldParticleOverrideDistinct},
 dimensions,dimensionDiffs,datasetRescore,benchmarks,rows,markers,
 regressionRule:'تراجع معلن إن تجاوز وسيط أي قياس ميزانيته في إعادة قياس على الجهاز نفسه؛ التوقيتات تختلف بالجهاز فلا تُقارن بين أجهزة بلا إعادة خط أساس.',
 summary:{areas:rows.length,passed:rows.filter(c=>c.pass).length,
  failed:rows.filter(c=>!c.pass).length,fixes:0,
  dimensions:dimensions.length,
  externalMeasured:dimensions.filter(d=>
   d.reference.status==='measured').length,
  externalNotMeasured:dimensions.filter(d=>
   d.reference.status==='not-measured-external').length,
  datasetItems:datasetRescore.items,
  baselineRootCorrect:rootCorrect,baselineRootTotal:rootTotal,
  searchHit,benchmarks:benchmarks.length,
  budgetFailures:benchmarks.filter(b=>!b.pass).length,
  navButtons,navGroups:groupCounts.length,groupCounts,
  views:viewIds.length,ids:ids.length,
  duplicateIds:ids.length-new Set(ids).size,
  suites:suites.length,runnerJobs:suites.length+2},
 reachability:{views:viewIds.length,viewIds,navButtons,dataLayers},
 local:{indexBytes:Buffer.byteLength(html),
  indexSha256:crypto.createHash('sha256').update(html).digest('hex')},
 limits:['لا مقارنة عددية مع مرجع خارجي حتى يتوفر قياس موثق المصدر والطريقة والرخصة؛ لا ترتيب «الأفضل»',
  'قياسات Node على جهاز البناء لا تمثل هاتف المستخدم؛ الفحص البصري والأداء الحقيقي على هاتفه بعد النشر',
  'خط أساس مجموعة القياس بحث فهرس حرفي والجذر المتوقع مسجل من الفهرس نفسه؛ 100% ليست دقة محلل مستقلة، والحديثة صفر صريح بلا مدونة مرخصة',
  'مقتطفات المعاجم أفضل-4 ومقتطعة وحديث/نقش صفر صريح وشعر/نثر مسجلان، فعمق المعاجم دون النصوص الكاملة'],
 entryCriteria:[
  'مرجع خارجي يدخل برقم ومصدر وطريقة قياس وتاريخ ورخصة موثقة.',
  'إعادة قياس الأداء على الجهاز نفسه قبل الحكم على تراجع.',
  'مدونة حديثة تدخل بمصدر ورخصة وطريقة إسناد جذر موثقة قبل أي عنصر حديث.'],
 sources:['data/benchmark/index.json','data/benchmark-dataset/index.json',
  'data/roots.json','data/quran.json','data/lexical/index.json',
  'data/lexical/forms/','data/analyzer-coverage.json',
  'data/dictionary/index.json','data/semantic/index.json',
  'data/root-completeness/index.json','data/data-quality/index.json',
  'data/data-lineage/index.json','data/performance/index.json',
  'data/word-index.json','data/word-finder/index.json',
  'data/advanced-search/','data/knowledge-graph/']};
fs.mkdirSync(path.join(root,'data/final-benchmark'),{recursive:true});
fs.writeFileSync(path.join(root,'data/final-benchmark/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('final-benchmark',rows.filter(c=>c.pass).length+'/'+rows.length,
 'dims',dimensions.length,'diffs',dimensionDiffs.length,
 'dataset',rootCorrect+'/'+rootTotal,'hit',searchHit,
 'bench',benchmarks.map(b=>b.id+':'+b.medianMs+'ms').join(' '),
 'failures',meta.summary.budgetFailures,
 'nav',navButtons,groupCounts.join('/'),'views',viewIds.length,
 'ids',ids.length,'suites',suites.length,'index',meta.local.indexBytes);
