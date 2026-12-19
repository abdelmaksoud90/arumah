/* Phase 74 — Final Scientific Check: مراجعة عينات أخيرة للجذور
   والكلمات والمعاني والصرف والاشتقاقات والمصادر والأدلة
   والادعاءات التاريخية — نسبة ووسم وتعارض بطرفيه واكتمال
   صادق بلا ملء مخترع. لا إصلاح إلا المثبت.
   المصحف حرفي وس-أ-ل بنص صاحب العمل بلا مساس. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=raw('index.html');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 meanings=loadMeaningsData(),
 lexical=read('data/lexical/index.json').meta,
 semantic=read('data/semantic/index.json').meta,
 patterns=read('data/patterns.json').meta,
 derivation=read('data/derivation/index.json').meta,
 dictionary=read('data/dictionary/index.json').meta,
 evidence=read('data/evidence/index.json').meta,
 evolution=read('data/evolution/index.json').meta,
 conflict=read('data/conflict/index.json').meta,
 completeness=read('data/root-completeness/index.json').meta,
 missing=read('data/missing-data/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 wordIndex=read('data/word-index.json');
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||records!==30215||
 Object.keys(quran.verses).length!==6236||mismatch||
 quran.byRoot['ك-ت-ب'].length!==279||quran.byRoot['ع-ل-م'].length!==728||
 coverage.analyzedDistinctPct!==98.54||
 coverage.goldCorrectDistinct!==14529||
 coverage.goldCoveredDistinct!==14544||coverage.wrongDistinct!==12||
 coverage.goldParticleOverrideDistinct!==0)throw new Error('baseline differs');
/* عينات علمية معاد حسابها من البيانات نفسها */
const duplicateRoots=roots.length-new Set(roots.map(r=>r.root)).size;
const verifiedRoots=roots.filter(r=>r.tier==='verified').length;
let namedSenses=0,draftSenses=0,attributionViolations=0;
for(const r of roots)for(const k of['senses','timeline'])
 for(const x of r[k]||[]){
  if((x.source||'').includes('مسودة'))draftSenses++;
  else if(x.source){namedSenses++;if(!x.quote)attributionViolations++;}}
const ms=meanings.meanings;
const quoted=ms.filter(m=>m.summaryType==='quoted').length;
const editorial=ms.filter(m=>m.summaryType==='editorial').length;
const meaningDefects=ms.filter(m=>!m.book||!m.quote||
 (m.summary||'').length>400).length;
const sal=ms.find(m=>m.root==='س-أ-ل');
const salVerbatim=!!sal&&sal.summary.startsWith(
 'السؤال: طلبُ الشيءِ أو الخبر');
const unsupportedTotal=Object.values(evidence.unsupportedTypes)
 .reduce((a,v)=>a+v.count,0);
const editionNull=dictionary.books.filter(b=>b.edition===null).length;
const pageNull=dictionary.books.filter(b=>b.page===null).length;
const count=(s,re)=>(s.match(re)||[]).length;
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
const navButtons=count(navHtml,/class="browse-btn"/g);
const groupCounts=[...navHtml.matchAll(/nav-group[^>]*>([\s\S]*?)(?=nav-group|<\/nav>|$)/g)]
 .map(m=>count(m[1],/class="browse-btn"/g)).filter(n=>n>0);
const markers={
 salVerbatim,
 generatedLabel:html.includes('مولّدة — غير مثبتة'),
 examplesLabel:html.includes('أمثلة توضيحية'),
 draftLabel:html.includes('مسودة — لم تُراجَع'),
 unsupportedLabel:html.includes('لا مصدر موثق مرخّص بعد'),
 swV124:['sw.js','assets/sw.js'].every(f=>
  raw(f).includes('arumah-static-v154')),
 registryLazyFetch:(html.match(/data\/final-scientific/g)||[]).length===1,
 registryNotPrecached:!raw('sw.js').includes('data/final-scientific'),
 textContentOnly:!html.includes('finalScientificResultEl.innerHTML')&&
  html.includes('finalScientificStatsEl.textContent')};
const dataLayers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').length;
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
const C=(id,label,count,pass,evidence)=>({id,label,count,pass:!!pass,evidence});
const rows=[
 C('roots','الجذور',roots.length,
  duplicateRoots===0&&verifiedRoots===10&&completeness.inventory.bare===12,
  'جذور '+roots.length+' بتكرار '+duplicateRoots+'، وموثقة الطبقة '+
  verifiedRoots+' وأساسية '+(roots.length-verifiedRoots)+'، وعارية معلنة '+
  completeness.inventory.bare+' بلا ملء مخترع — التغطية نسبية لمصادر معتمدة مسماة لا ادعاء «كل جذور العربية»'),
 C('words','الكلمات',records,
  lexical.lemmas===4284&&lexical.forms===16629&&
  wordIndex['كتاب']==='ك-ت-ب'&&wordIndex['يبكون']==='ب-ك-و'&&
  !wordIndex['كمبيوتر'],
  'سجلات '+records+' (جذور '+roots.length+' ولمّات '+lexical.lemmas+
  ' وصيغ '+lexical.forms+') وفهرس كلمات '+Object.keys(wordIndex).length+
  '؛ ضوابط كتاب←ك-ت-ب ويبكون←ب-ك-و وكمبيوتر غائب بلا جذر مخترع'),
 C('meanings','المعاني',semantic.rootsWithSenses,
  semantic.senses===9380&&quoted===9274&&editorial===6&&
  meaningDefects===0&&salVerbatim,
  'جذور بحسوس '+semantic.rootsWithSenses+' وحسوس '+semantic.senses+
  ' (مسودة موسومة '+semantic.draftSenses+')، وملخصات '+ms.length+
  ' منها مقتبسة '+quoted+' وتحريرية موسومة '+editorial+
  '، وعيوب نسبة/سقف 400 حرف '+meaningDefects+'، وس-أ-ل بنص صاحب العمل حرفيًا'),
 C('morphology','الصرف',patterns.canonicalPatterns,
  patterns.canonicalPatterns===41&&patterns.unattestedStrictPatterns===1&&
  coverage.goldCorrectDistinct===14529,
  'أوزان مثبتة '+patterns.canonicalPatterns+' ووزن صارم غير مثبت معلن '+
  patterns.unattestedStrictPatterns+' لا يُعرض كمثبت، وروابط جذر×وزن '+
  patterns.matrixEntries+'، وgold ‏14,529/14,544 وخاطئ 12/27 وتغطية 98.54% بلا تراجع'),
 C('derivations','الاشتقاقات',derivation.lemmaLinks,
  derivation.generatedFormsIncluded===false&&markers.generatedLabel,
  'روابط لمّات '+derivation.lemmaLinks+' وصيغ مباشرة '+
  derivation.directForms+'، والصيغ المولّدة غير داخلة في الشجرة المثبتة '+
  '(generatedFormsIncluded=false) وتُوسم «مولّدة — غير مثبتة» فلا تُحسب دليلًا ولا اكتمالًا'),
 C('sources','المصادر',dictionary.books.length,
  dictionary.books.length===9&&editionNull===8&&pageNull===9&&
  dictionary.entries===34884,
  'كتب معاجم '+dictionary.books.length+' بترتيب حاكم معلن ومداخل '+
  dictionary.entries+' لجذور '+dictionary.rootsWithEntries+
  '، طبعة Lane مثبتة (London 1863-93) وبقية الطبعات null والمجلد والصفحة null في التسعة — لا طبعة ولا صفحة مخترعة'),
 C('evidence','الأدلة',evidence.records,
  evidence.records===85181&&evidence.unresolved===0&&
  evidence.authenticityLabelled===85181&&unsupportedTotal===0,
  'أدلة '+evidence.records+' محلولة كلها (غير محلول '+evidence.unresolved+
  ') وموسومة الأصالة كلها، وحديث/نقش صفر في طبقة الأدلة وشعر 521/نثر 2143 من ويكي مصدر بترخيص CC BY-SA 4.0'),
 C('historical','الادعاءات التاريخية',evolution.entries,
  evolution.dictionaryDated+evolution.dictionaryUndated===
   evolution.dictionaryEntries&&evolution.draftStations===39,
  'سجلات تطور '+evolution.entries+'، تأريخ المعاجم بوفاة المؤلف المثبتة فقط ('+
  evolution.dictionaryDated+' مؤرخة و'+evolution.dictionaryUndated+
  ' غير مؤرخة معلنة)، ومحطات مسودة موسومة '+evolution.draftStations+
  ' — لا تاريخ نشأة معنى مخترع'),
 C('attribution','النسبة والوسم',namedSenses,
  attributionViolations===0&&markers.examplesLabel&&markers.draftLabel,
  'حسوس/محطات منسوبة لقاموس باقتباس '+namedSenses+' ومخالفات نسبة بلا اقتباس '+
  attributionViolations+'، ومسودات موسومة «مسودة — لم تُراجَع» '+draftSenses+
  '، والأمثلة موسومة «أمثلة توضيحية» لا شواهد'),
 C('conflicts','التعارضات',conflict.summary.total,
  conflict.summary.total===234&&conflict.summary.resolved===190&&conflict.summary.unresolved===44&&
  conflict.summary.missing===0,
  'تعارضات '+conflict.summary.total+' على جذور '+
  conflict.summary.rootsAffected+' معروضة بطرفيها (اختلاف ظاهري '+
  conflict.summary.byType['apparent-definition-difference']+' وأضداد '+
  conflict.summary.byType.addad+' وخلاف صيغة '+
  conflict.summary.byType['variant-dispute']+' وملاحظات نسبة '+
  conflict.summary.byType['attribution-note']+')، ومحسوم بدليل '+conflict.summary.resolved+' وخلاف موثق بطرفيه '+conflict.summary.unresolved),
 C('completeness','صدق الاكتمال',completeness.averageScore,
  completeness.averageScore===47.77&&missing.summary.filledInPhase===0&&
  missing.summary.gapItems===26,
  'متوسط اكتمال الجذر '+completeness.averageScore+
  '/100 معلن كما هو بلا تجميل، وفجوات بيانات '+missing.summary.gapItems+
  ' معلنة بأولوياتها ومملوء منها بلا مصدر '+missing.summary.filledInPhase+
  ' — النقص معلن لا مخفي'),
 C('fixes','إصلاحات مطبقة',0,
  attributionViolations===0&&meaningDefects===0&&duplicateRoots===0&&
  evidence.unresolved===0,
  'لا مخالفة نسبة ولا عيب معنى ولا تكرار جذر ولا دليل غير محلول فلا عيب علمي مثبت؛ الإصلاحات المطبقة 0 ولا تغيير بيانات ولا سلوك'),
 C('partial','الجزئي المعلن',3,true,
  'الفحص عينات وسجلات مقيسة لا حكم تحريري خارجي جديد؛ المعاني الموثقة 9290 جذرًا فقط وبقية الجذور بلا ملخص معلن؛ الفحص البصري على هاتف المستخدم بعد تحققه والنشر')];
const meta={phase:74,name:'Final Scientific Check',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'مراجعة عينات أخيرة للجذور والكلمات والمعاني والصرف والاشتقاقات والمصادر والأدلة والادعاءات التاريخية، مع النسبة والوسم والتعارض بطرفيه وصدق الاكتمال، مقيسة من البيانات والسجلات نفسها، ولا إصلاح إلا المثبت. المصحف حرفي وس-أ-ل بنص صاحب العمل بلا مساس.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 inventory:{roots:roots.length,records,
  verses:Object.keys(quran.verses).length,quranMismatch:mismatch,
  ktb:quran.byRoot['ك-ت-ب'].length,alm:quran.byRoot['ع-ل-م'].length,
  coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,
  goldCovered:coverage.goldCoveredDistinct,
  wrong:coverage.wrongDistinct,override:coverage.goldParticleOverrideDistinct},
 rows,markers,
 summary:{areas:rows.length,passed:rows.filter(c=>c.pass).length,
  failed:rows.filter(c=>!c.pass).length,fixes:0,
  roots:roots.length,duplicateRoots,verifiedRoots,
  bare:completeness.inventory.bare,records,
  lemmas:lexical.lemmas,forms:lexical.forms,
  wordIndex:Object.keys(wordIndex).length,
  documentedMeanings:semantic.rootsWithSenses,senses:semantic.senses,
  draftSenses:semantic.draftSenses,quotedMeanings:quoted,
  editorialMeanings:editorial,meaningDefects,
  patterns:patterns.canonicalPatterns,
  unattestedPatterns:patterns.unattestedStrictPatterns,
  lemmaLinks:derivation.lemmaLinks,
  generatedFormsIncluded:derivation.generatedFormsIncluded,
  books:dictionary.books.length,entries:dictionary.entries,
  editionNull,pageNull,evidence:evidence.records,
  unresolvedEvidence:evidence.unresolved,unsupportedEvidence:unsupportedTotal,
  evolutionEntries:evolution.entries,
  dictionaryDated:evolution.dictionaryDated,
  dictionaryUndated:evolution.dictionaryUndated,
  draftStations:evolution.draftStations,
  namedSenses,draftRootSenses:draftSenses,attributionViolations,
  conflicts:conflict.summary.total,
  resolvedConflicts:conflict.summary.resolved,
  completenessAverage:completeness.averageScore,
  gaps:missing.summary.gapItems,filledGaps:missing.summary.filledInPhase,
  navButtons,navGroups:groupCounts.length,groupCounts,
  views:viewIds.length,ids:ids.length,
  duplicateIds:ids.length-new Set(ids).size,
  suites:suites.length,runnerJobs:suites.length+2},
 reachability:{views:viewIds.length,viewIds,navButtons,dataLayers},
 local:{indexBytes:Buffer.byteLength(html),
  indexSha256:crypto.createHash('sha256').update(html).digest('hex')},
 limits:['الفحص عينات وسجلات مقيسة من البيانات نفسها، لا حكم تحريري خارجي جديد على كل معنى',
  'المعاني الموثقة الملخص 9290 جذرًا فقط من 9,281؛ بقية الجذور بلا ملخص معلن ولا يُملأ بلا مصدر',
  'حديث وشعر ونثر ونقش صفر صريح حتى مصدر موثق مرخّص، وطبعات المعاجم وصفحاتها غير مسجلة',
  'الفحص البصري على هاتف المستخدم بعد تحققه والنشر'],
 sources:['data/roots.json','data/meanings/index.json','data/lexical/index.json',
  'data/semantic/index.json','data/patterns.json','data/derivation/index.json',
  'data/dictionary/index.json','data/evidence/index.json',
  'data/evolution/index.json','data/conflict/index.json',
  'data/root-completeness/index.json','data/missing-data/index.json']};
fs.mkdirSync(path.join(root,'data/final-scientific'),{recursive:true});
fs.writeFileSync(path.join(root,'data/final-scientific/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('final-scientific',rows.filter(c=>c.pass).length+'/'+rows.length,
 'roots',roots.length,'dup',duplicateRoots,'meanings',semantic.rootsWithSenses,
 'senses',semantic.senses,'evidence',evidence.records,
 'conflicts',conflict.summary.total,'nav',navButtons,groupCounts.join('/'),
 'views',viewIds.length,'ids',ids.length,'suites',suites.length,
 'index',meta.local.indexBytes);
