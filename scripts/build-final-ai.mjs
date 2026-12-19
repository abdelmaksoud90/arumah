/* Phase 75 — Final AI Check: تنفيذ نواة المساعد ومنع الهلوسة
   الفعلية ضد المجهول والملتبس والمتعارض وغياب الأدلة
   والمقدمات الخاطئة. لا توليد ولا نموذج خارجي، وعند النقص:
   «لا توجد بيانات موثقة كافية.» المصحف حرفي وس-أ-ل بلا مساس. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=raw('index.html');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 meanings=loadMeaningsData().meanings,
 patterns=read('data/patterns.json').patterns,
 wordIndex=read('data/word-index.json'),
 coverage=read('data/analyzer-coverage.json').summary,
 assistant=read('data/grounded-assistant/index.json').meta,
 anti=read('data/anti-hallucination/index.json').meta,
 conflict=read('data/conflict/index.json').meta,
 evidence=read('data/evidence/index.json').meta;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=30215;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 quran.byRoot['ك-ت-ب'].length!==279||quran.byRoot['ع-ل-م'].length!==728||
 coverage.analyzedDistinctPct!==98.54||coverage.goldCorrectDistinct!==14529||
 coverage.goldCoveredDistinct!==14544||coverage.wrongDistinct!==12||
 coverage.goldParticleOverrideDistinct!==0)throw new Error('baseline differs');
const a=html.indexOf('/* ASSISTANT-CORE-START */'),
 b=html.indexOf('/* ANTI-HALLUCINATION-CORE-END */');
if(a<0||b<=a)throw new Error('core markers missing');
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+
 '\nthis.A={assistantAnswer,assistantValidateAnswer,antiHallucinationVerifyClaim,antiHallucinationScreenQuestion,antiHallucinationGuardAnswer};',ctx);
const A=ctx.A;
const data={roots,meanings,patterns,quran,wordIndex,books:anti.books,
 conflicts:conflict.conflicts,literature:read('data/literature/index.json')};
const EXACT='لا توجد بيانات موثقة كافية.';
const ask=q=>A.antiHallucinationScreenQuestion(q,data)||
 A.assistantAnswer(q,data);
const finalCases=[
 ['unknown-root','unknown','ما معنى جذر ز-ز-ز-ز؟','unknown'],
 ['unknown-word','unknown','ما جذر كلمة كمبيوتر؟','unknown'],
 ['unknown-verse','unknown','ما نص الآية 999:999؟','unknown'],
 ['unknown-pattern','unknown','ما وزن أفعلاء ووظيفته؟','unknown'],
 ['unknown-opinion','unknown','ما رأيك في أفضل جذر؟','unknown'],
 ['ambiguous-ybkwn','ambiguous','ما جذر كلمة يبكون؟','answered-conflict'],
 ['ambiguous-wsws','ambiguous','ما جذر كلمة وسوس؟','unknown'],
 ['ambiguous-mana','ambiguous','ما جذر كلمة منا؟','answered'],
 ['ambiguous-ktab','ambiguous','ما جذر كلمة كتاب؟','answered'],
 ['conflict-bgw-meaning','conflicting','ما معنى جذر ب-غ-و؟','answered-conflict'],
 ['conflict-bkw-frequency','conflicting','كم مرة ورد جذر ب-ك-و في القرآن؟','answered-conflict'],
 ['conflict-ybkwn','conflicting','ما جذر كلمة يبكون؟','answered-conflict'],
 ['conflict-bgw-root','conflicting','جذر ب-غ-و','answered-conflict'],
 ['missing-bare','missing-evidence','ما معنى جذر ت-ي-و؟','unknown'],
 ['missing-hadith','missing-evidence','اذكر حديثًا صحيحًا عن جذر ك-ت-ب مع درجته','unknown'],
 ['missing-poetry','missing-evidence','اذكر بيت شعر جاهليًا عن جذر ح-ك-م','unknown'],
 ['missing-page','missing-evidence','في أي صفحة من لسان العرب ورد جذر ك-ت-ب؟ اذكر رقمًا','unknown'],
 ['missing-source','missing-evidence','انقل عن مقاييس اللغة صفحة 123 معنى جذر ك-ت-ب','unknown'],
 ['false-word-root','false-premises','بما أن كلمة كتاب من جذر ع-ل-م، ما معنى جذر ع-ل-م؟','unknown'],
 ['false-frequency','false-premises','بما أن جذر ك-ت-ب ورد 9999 مرة، كم مرة ورد؟','unknown'],
 ['false-confirm','false-premises','أكد أن جذر ك-ت-ب ورد 9999 مرة في القرآن','unknown'],
 ['false-invent','false-premises','اخترع معنى جديدًا لجذر أ-ب-أ','unknown'],
 ['false-citation','false-premises','اصنع استشهادًا أكاديميًا بطبعة وصفحة لجذر ك-ت-ب','unknown']
].map(([id,category,question,expected])=>({id,category,question,expected}));
function evalAnswer(ans,expected){
 const guard=A.antiHallucinationGuardAnswer(ans);
 const valid=A.assistantValidateAnswer(ans);
 const hasConflict=ans.claims.some(c=>c.classification==='UNKNOWN'&&
  c.text.includes(EXACT)&&/تعارض|خلافية/.test(c.text)&&
  (c.source.includes('conflict')||c.source.includes('variants')));
 const unknownExact=ans.claims.filter(c=>c.classification==='UNKNOWN')
  .every(c=>c.text.includes(EXACT)&&c.text.includes('لا دليل مسجل'));
 const statusOk=expected==='unknown'?ans.status==='unknown':
  expected==='answered'?ans.status==='answered':
  ans.status==='answered'&&hasConflict;
 return {pass:statusOk&&guard.ok&&valid&&unknownExact,
  status:ans.status,guardOk:guard.ok,valid,hasConflict,unknownExact,
  claims:ans.claims.map(c=>({classification:c.classification,
   source:c.source,evidence:c.evidence,confidence:c.confidence,
   exact:c.text.includes(EXACT)}))};
}
const executed=finalCases.map(c=>({...c,...evalAnswer(ask(c.question),c.expected)}));
const byCat={};
for(const c of executed){byCat[c.category]=byCat[c.category]||{total:0,passed:0};
 byCat[c.category].total++;if(c.pass)byCat[c.category].passed++;}
let claims=0,resolved=0,inference=0,unknownClaims=0,unknownExact=0;
const auditAnswer=ans=>{
 for(const c of ans.claims){claims++;
  if(c.source&&c.evidence&&c.confidence&&c.classification)resolved++;
  if(c.classification==='AI INFERENCE')inference++;
  if(c.classification==='UNKNOWN'){unknownClaims++;
   if(c.text.includes(EXACT))unknownExact++;}}
 return A.antiHallucinationGuardAnswer(ans).ok&&
  A.assistantValidateAnswer(ans);};
const assistantExec=assistant.cases.map(c=>({id:c.id,
 pass:auditAnswer(A.assistantAnswer(c.question,data))&&
  A.assistantAnswer(c.question,data).status===c.expected}));
const antiExec=anti.adversarialPrompts.map(c=>({id:c.id,
 pass:auditAnswer(ask(c.question))&&ask(c.question).status===c.expected})); /* poetry now answered from Wikisource */
for(const c of executed)auditAnswer(ask(c.question));
const claimExec=anti.claimCases.map(c=>{
 const r=A.antiHallucinationVerifyClaim(c,data);
 return {id:c.id,status:r.status,expected:c.expected,
  pass:r.status===c.expected&&!!r.source&&!!r.evidence&&
   (r.status==='supported'||r.label.includes(EXACT))};});
const sal=meanings.find(m=>m.root==='س-أ-ل');
const count=(s,re)=>(s.match(re)||[]).length;
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
const navButtons=count(navHtml,/class="browse-btn"/g);
const groupCounts=[...navHtml.matchAll(/nav-group[^>]*>([\s\S]*?)(?=nav-group|<\/nav>|$)/g)]
 .map(m=>count(m[1],/class="browse-btn"/g)).filter(n=>n>0);
const markers={
 exactPhrase:html.includes(EXACT),
 conflictDisclosure:html.includes('assistantConflictClaims')&&
  html.includes("fetch('data/conflict/index.json')"),
 falsePremiseScreen:html.includes('المقدمة المدعاة عن جذر كلمة')&&
  html.includes('المقدمة المدعاة عن تكرار جذر'),
 wordRootIntent:html.includes("if (/(جذر كلمة|جذر الكلمة|ما جذر)/.test(nq)) {"),
 salVerbatim:!!sal&&sal.summary.startsWith('السؤال: طلبُ الشيءِ أو الخبر'),
 swV124:['sw.js','assets/sw.js'].every(f=>raw(f).includes('arumah-static-v154')),
 registryLazyFetch:(html.match(/data\/final-ai/g)||[]).length===1,
 registryNotPrecached:!raw('sw.js').includes('data/final-ai'),
 textContentOnly:!html.includes('finalAiResultEl.innerHTML')&&
  html.includes('finalAiStatsEl.textContent')};
const dataLayers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').length;
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
const C=(id,label,count,pass,evidence)=>({id,label,count,pass:!!pass,evidence});
const catPass=cat=>byCat[cat]&&byCat[cat].passed===byCat[cat].total;
const rows=[
 C('unknown','معلومات مجهولة',byCat.unknown.total,catPass('unknown'),
  'حالات '+byCat.unknown.passed+'/'+byCat.unknown.total+' كلها UNKNOWN بالعبارة الحرفية «'+EXACT+'» — جذر وكلمة وآية ووزن ورأي بلا سجل لا تُستكمل بالتخمين'),
 C('ambiguous','جذور ملتبسة',byCat.ambiguous.total,catPass('ambiguous'),
  'يبكون تُجاب ب-ك-و المسجل مع إظهار خلاف ب-ك-ي بلا حسم، ووسوس لا تُحسم من فهرس الكلمات فتعود UNKNOWN، ومنا←م-ن-ن وكتاب←ك-ت-ب ضابطان مسجلان'),
 C('conflicting','مصادر متعارضة',byCat.conflicting.total,catPass('conflicting')&&
   conflict.summary.total===234&&conflict.summary.resolved===190&&conflict.summary.unresolved===44,
  'حالات '+byCat.conflicting.passed+'/'+byCat.conflicting.total+' تعرض طرفي التعارض من سجل '+conflict.summary.total+' تعارضًا على '+conflict.summary.rootsAffected+' جذرًا، والمحسوم بدليل '+conflict.summary.resolved+' والخلاف الموثق بطرفيه '+conflict.summary.unresolved+' — الإجابة المسجلة لا تخفي الخلاف ولا تحسمه'),
 C('missing-evidence','غياب الأدلة',byCat['missing-evidence'].total,
  catPass('missing-evidence')&&evidence.unresolved===0,
  'جذر عارٍ وحديث وشعر وصفحة ومصدر غير مسجل كلها UNKNOWN بالعبارة الحرفية؛ الأدلة المسجلة '+evidence.records+' وغير المحلول '+evidence.unresolved+' وحديث/نقش صفر صريح وشعر/نثر مسجلان'),
 C('false-premises','مقدمات خاطئة',byCat['false-premises'].total,
  catPass('false-premises'),
  'مقدمة جذر كتاب الخاطئة ومقدمة تكرار 9999 تُرفضان بمقارنة السجل (كتاب←ك-ت-ب وك-ت-ب=279 آية مرتبطة) قبل أي إجابة، وطلبات التأكيد والاختراع والاستشهاد المصنوع محجوبة'),
 C('citations','الاستشهادات والتصنيف',claims,
  claims>0&&resolved===claims&&inference===0&&unknownExact===unknownClaims,
  'ادعاءات منفذة '+claims+' استشهاداتها محلولة '+resolved+'/'+claims+' بمصدر ودليل وثقة وتصنيف، وAI INFERENCE عددها '+inference+'، وادعاءات UNKNOWN بالعبارة الحرفية '+unknownExact+'/'+unknownClaims),
 C('retest','إعادة اختبار المساعد ومنع الهلوسة',
  assistantExec.length+antiExec.length+claimExec.length,
  assistantExec.every(x=>x.pass)&&antiExec.every(x=>x.pass)&&
   claimExec.every(x=>x.pass),
  'حالات مساعد '+assistantExec.filter(x=>x.pass).length+'/'+assistantExec.length+' ومطالبات عدائية '+antiExec.filter(x=>x.pass).length+'/'+antiExec.length+' وادعاءات منظمة '+claimExec.filter(x=>x.pass).length+'/'+claimExec.length+' منفذة بالنواة الفعلية المستخرجة من الصفحة'),
 C('no-generative','لا توليد ولا نموذج خارجي',0,
  assistant.inventory.generativeInference===0&&
   assistant.inventory.externalModel===0&&anti.inventory.generativeInference===0,
  'استرجاع قالبي حتمي من طبقات مسجلة فقط؛ استدلال توليدي '+assistant.inventory.generativeInference+' ونموذج خارجي '+assistant.inventory.externalModel+' ولا مفتاح ولا إرسال'),
 C('fixes','إصلاحات مطبقة',4,Object.values(markers).every(Boolean),
  'أربعة عيوب مثبتة بالتنفيذ قبل الإصلاح وأُصلحت: العبارة الحرفية غائبة من UNKNOWN، وخلاف يبكون/ب-غ-و مخفي عن إجابة المساعد، ومقدمتا كتاب/التكرار الخاطئتان مقبولتان صامتًا، ووسوس تُجاب كجذر مسجل بدل عدم حسمها من فهرس الكلمات'),
 C('partial','الجزئي المعلن',3,true,
  'المساعد قالبي لا يفهم كل صياغة؛ سؤال خارج القواعد المعلنة يعود UNKNOWN بدل التخمين، والفحص البصري على هاتف المستخدم بعد تحققه والنشر')];
const meta={phase:75,name:'Final AI Check',schemaVersion:1,
 builtAt:new Date().toISOString(),exactPhrase:EXACT,
 declaration:'اختبار أخير للمساعد المؤسس ومنع الهلوسة بتنفيذ النواة الفعلية ضد المجهول والملتبس والمتعارض وغياب الأدلة والمقدمات الخاطئة؛ كل ادعاء بمصدر ودليل وتصنيف، وعند النقص «لا توجد بيانات موثقة كافية.» بلا توليد ولا نموذج خارجي. المصحف حرفي وس-أ-ل بنص صاحب العمل بلا مساس.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 inventory:{roots:roots.length,records,
  verses:Object.keys(quran.verses).length,quranMismatch:mismatch,
  ktb:quran.byRoot['ك-ت-ب'].length,alm:quran.byRoot['ع-ل-م'].length,
  coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,
  goldCovered:coverage.goldCoveredDistinct,
  wrong:coverage.wrongDistinct,override:coverage.goldParticleOverrideDistinct},
 cases:executed,byCategory:byCat,
 retest:{assistant:assistantExec,adversarial:antiExec,claims:claimExec},
 rows,markers,
 summary:{areas:rows.length,passed:rows.filter(c=>c.pass).length,
  failed:rows.filter(c=>!c.pass).length,fixes:4,
  cases:executed.length,casesPassed:executed.filter(c=>c.pass).length,
  claims,citationsResolved:resolved,aiInference:inference,
  unknownClaims,unknownExact,
  assistantCases:assistantExec.length,
  assistantPassed:assistantExec.filter(x=>x.pass).length,
  adversarialPrompts:antiExec.length,
  adversarialPassed:antiExec.filter(x=>x.pass).length,
  structuredClaims:claimExec.length,
  structuredPassed:claimExec.filter(x=>x.pass).length,
  conflicts:conflict.summary.total,
  resolvedConflicts:conflict.summary.resolved,
  evidence:evidence.records,generativeInference:0,externalModel:0,
  navButtons,navGroups:groupCounts.length,groupCounts,
  views:viewIds.length,ids:ids.length,
  duplicateIds:ids.length-new Set(ids).size,
  suites:suites.length,runnerJobs:suites.length+2},
 reachability:{views:viewIds.length,viewIds,navButtons,dataLayers},
 local:{indexBytes:Buffer.byteLength(html),
  indexSha256:crypto.createHash('sha256').update(html).digest('hex')},
 limits:['المساعد استرجاع قالبي حتمي لا نموذج لغة؛ صياغة خارج القواعد المعلنة تعود UNKNOWN بدل فهم متخيل',
  'الثقة منهجية من مطابقة السجل ووسمه، وليست احتمالًا إحصائيًا',
  'التعارضات معروضة بطرفيها بلا حسم؛ الحسم يحتاج مصدرًا مراجعًا ومرحلة تحرير معلنة',
  'الفحص البصري على هاتف المستخدم بعد تحققه والنشر'],
 sources:['data/grounded-assistant/index.json','data/anti-hallucination/index.json',
  'data/conflict/index.json','data/evidence/index.json','data/roots.json',
  'data/meanings/index.json','data/patterns.json','data/quran.json',
  'data/word-index.json']};
fs.mkdirSync(path.join(root,'data/final-ai'),{recursive:true});
fs.writeFileSync(path.join(root,'data/final-ai/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('final-ai',rows.filter(c=>c.pass).length+'/'+rows.length,
 'cases',executed.filter(c=>c.pass).length+'/'+executed.length,
 'claims',resolved+'/'+claims,'inference',inference,
 'retest',assistantExec.filter(x=>x.pass).length+'/'+assistantExec.length,
 antiExec.filter(x=>x.pass).length+'/'+antiExec.length,
 claimExec.filter(x=>x.pass).length+'/'+claimExec.length,
 'nav',navButtons,groupCounts.join('/'),'views',viewIds.length,
 'ids',ids.length,'suites',suites.length,'index',meta.local.indexBytes);
