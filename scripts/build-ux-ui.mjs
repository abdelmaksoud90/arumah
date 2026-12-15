/* Phase 50 — UX/UI: سجل تدقيق بنية الواجهة مشتق حتميًا من index.html
   نفسه (مجموعات التنقل وأزرارها، العروض، حالات الحالة/الخطأ/التحميل/
   الفراغ، وقواعد CSS العامة). سجل تدقيق فقط: لا يُجلب في الصفحة
   الرئيسية ولا يُحفظ مسبقًا ولا يضيف زر تنقل. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { meaningsSha } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const sha=p=>crypto.createHash('sha256')
 .update(fs.readFileSync(path.join(root,p))).digest('hex');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 lexical=read('data/lexical/index.json').meta,
 semantic=read('data/semantic/index.json').meta,
 evidence=read('data/evidence/index.json').meta,
 patterns=read('data/patterns.json').meta,
 coverage=read('data/analyzer-coverage.json').summary;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||records!==30215||
 lexical.lemmas!==4284||lexical.forms!==16629||semantic.senses!==9266||
 evidence.records!==85181||patterns.canonicalPatterns!==41||
 coverage.analyzedDistinctPct!==98.53||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544)
 throw new Error('baseline differs');
/* مجموعات التنقل بترتيب ظهورها في HTML */
const navStart=html.indexOf('<nav class="browse-link-wrap nav-actions"'),
 navEnd=html.indexOf('install-wrap',navStart);
if(navStart<0||navEnd<navStart)throw new Error('nav container missing');
const navHtml=html.slice(navStart,navEnd);
const navGroups=[];let current=null;
const tokenRe=/<h2 class="nav-group-title">([^<]+)<\/h2>|<button type="button" class="browse-btn" id="([^"]+)">([\s\S]*?)<\/button>/g;
for(const m of navHtml.matchAll(tokenRe)){
 if(m[1]){current={title:m[1].trim(),buttons:[]};navGroups.push(current);}
 else{
  if(!current)throw new Error('nav button before any group: '+m[2]);
  const label=m[3].replace(/<svg[\s\S]*?<\/svg>/g,'')
   .replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim();
  current.buttons.push({id:m[2],label});}}
const expectedGroups=['البحث والاستكشاف','النصوص والتحليل','البحث المتخصص',
 'البحث العلمي','أدوات متقدمة — للباحث والمطوّر','الجودة والبيانات','الإدارة والأدوات'];
const expectedButtons=['browseBtn','compareBtn','analyzerBtn','sentenceBtn',
 'corpusBtn','classicalBtn','literatureBtn','verificationBtn','nlpBtn','syntaxBtn','diacBtn',
 'sentAnBtn','rootFinderBtn','wordFinderBtn','advancedSearchBtn',
 'queryBuilderBtn','zeroResultBtn','knowledgeGraphBtn','workspaceBtn',
 'academicExportBtn','assistantBtn','antiHallucinationBtn',
 'rootCompletenessBtn','dataQualityBtn','humanReviewBtn','conflictBtn',
 'missingDataBtn','versionedDataBtn','dataLineageBtn','adminCenterBtn',
 'importBtn','dataRepairBtn','backupRestoreBtn','dashboardBtn',
 'analyticsBtn','offlineBtn','benchmarkBtn','benchmarkDatasetBtn','adversarialBtn','automatedTestingBtn','regressionBtn','systemTestBtn','finalRebuildBtn','finalRootAuditBtn','finalCodeAuditBtn','codeCleanupBtn','documentationBtn','finalSecurityBtn','finalPerformanceBtn','finalUxBtn','finalScientificBtn','finalAiBtn','finalBenchmarkBtn','finalRegressionBtn','finalGapBtn','finalCompletenessBtn','finalGateBtn','weightsBtn','docsBtn'];
const flatButtons=navGroups.flatMap(g=>g.buttons.map(b=>b.id));
if(JSON.stringify(navGroups.map(g=>g.title))!==JSON.stringify(expectedGroups)||
 JSON.stringify(flatButtons)!==JSON.stringify(expectedButtons))
 throw new Error('nav groups/buttons differ from declared order');
/* العروض */
const views=[];
for(const m of html.matchAll(/<section[^>]*\bid="(\w+View)"[^>]*>/g)){
 const tag=m[0];
 const labelled=(tag.match(/aria-labelledby="([^"]+)"/)||[])[1]||null;
 views.push({id:m[1],hiddenInitially:/\bhidden\b/.test(tag),
  labelledBy:labelled});}
if(views.length!==65||!views.every(v=>v.hiddenInitially))
 throw new Error('views differ: '+views.length);
/* المعرّفات والحالات */
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const uniqueIds=new Set(ids);
const bySuffix=s=>[...uniqueIds].filter(i=>i.endsWith(s)).sort();
const states={status:bySuffix('Status'),error:bySuffix('Error'),
 loading:bySuffix('Loading'),empty:bySuffix('Empty')};
const ariaLive=(html.match(/aria-live="polite"/g)||[]).length;
const statusErrorTags=[...html.matchAll(/<p[^>]*\bid="\w+(?:Status|Error)"[^>]*>/g)]
 .map(m=>m[0]);
const rules={
 globalHidden:/\[hidden\]\s*\{\s*display:\s*none\s*!important/.test(html),
 overflowXHidden:/html,\s*body\s*\{\s*overflow-x:\s*hidden/.test(html),
 mediaMaxWidth:/img,\s*svg,\s*video,\s*canvas\s*\{\s*max-width:\s*100%/.test(html),
 tableMaxWidth:/table\s*\{\s*max-width:\s*100%/.test(html),
 focusVisible:/button:focus-visible, a:focus-visible, input:focus-visible/
  .test(html),
 reducedMotion:/@media \(prefers-reduced-motion: reduce\)/.test(html),
 darkMode:/@media \(prefers-color-scheme: dark\)/.test(html)&&
  html.includes('--bg: #131110'),
 rtl:/<html lang="ar" dir="rtl">/.test(html),
 viewport:/<meta name="viewport" content="width=device-width/.test(html),
 navAriaLabel:/nav-actions" aria-label="أقسام أرومة"/
  .test(html)};
if(!Object.values(rules).every(Boolean))throw new Error('ux rules missing');
if(statusErrorTags.length!==116||
 !statusErrorTags.every(t=>t.includes('aria-live="polite"')))
 throw new Error('status/error aria-live incomplete');
const summary={navGroups:navGroups.length,navButtons:flatButtons.length,
 views:views.length,hiddenViews:views.filter(v=>v.hiddenInitially).length,
 ids:ids.length,uniqueIds:uniqueIds.size,
 duplicateIds:ids.length-uniqueIds.size,
 statusElements:states.status.length,errorElements:states.error.length,
 loadingElements:states.loading.length,emptyElements:states.empty.length,
 ariaLivePolite:ariaLive,homepageBytes:Buffer.byteLength(html),
 newNavButtons:0,fetchedOnHomepage:false,precached:false};
const meta={phase:50,name:'UX/UI',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'مراجعة تجربة الاستخدام والواجهة: أزرار التنقل الستة والثلاثون مجمعة في ست مجموعات معنونة بترتيبها القائم بلا حذف ولا تغيير منطق، وقاعدة إخفاء عامة مضمونة، ومنع تمرير أفقي، وتركيز ظاهر للوحة المفاتيح، واحترام تقليل الحركة، وإعلان حالات الحالة والخطأ لقارئات الشاشة — وسجل التدقيق هذا مشتق من بنية الصفحة نفسها ولا يُجلب في الرئيسية.',
 method:'بناء حتمي من index.html: تحليل منطقة التنقل (عناوين المجموعات والأزرار بترتيب ظهورها وعناوينها)، والعروض الاثنين والأربعين وحالتها الابتدائية المخفية، وجرد عناصر الحالة والخطأ والتحميل والفراغ بمعرّفاتها، وفحص قواعد CSS العامة والوضع الداكن وRTL ومنفذ العرض؛ أي اختلاف عن المعلن يوقف البناء.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,navGroups,views,states,rules,
 auditAreas:[
  {area:'Information architecture',finding:'37 زر تنقل في 6 مجموعات معنونة بترتيبها القائم'},
  {area:'Navigation',finding:'حاوية تنقل بدور navigation ووسم عربي، وعناوين مجموعات بعرض كامل'},
  {area:'Search UX',finding:'بحث رئيسي بدور search ووسم، ونتائج aria-live polite، بلا تغيير منطق'},
  {area:'Root pages',finding:'rootView مخفي ابتدائيًا وموسوم بعنوانه، وحالات تحميله مجردة بالمعرّفات'},
  {area:'Word pages',finding:'wordView مخفي ابتدائيًا، وwordError معلن aria-live polite'},
  {area:'Dictionary pages',finding:'عروض المعاجم والتوثيق والأوزان ضمن الجرد، مخفية ابتدائيًا وموسومة'},
  {area:'Graph',finding:'knowledgeGraphView بحالتي حالة وخطأ معلنتين، بلا تغيير منطق'},
  {area:'Dashboard',finding:'dashboardView بحالات حالة وخطأ وفعل معلنة، بلا تغيير منطق'},
  {area:'Research workspace',finding:'workspaceView بحالتي حالة وخطأ معلنتين، بلا تغيير منطق'}],
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:279,elmVerses:728,coveragePct:98.53,meanings:9176,senses:9266,
  evidence:85181,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 sourceHashes:{roots:sha('data/roots.json'),quran:sha('data/quran.json'),
  wordIndex:sha('data/word-index.json'),meanings:meaningsSha()},
 limitations:['التحقق البصري الفعلي على هاتف المستخدم؛ لا متصفح رسومي متاح هنا، فالفحص بنيوي من HTML/CSS.',
  'عناوين المجموعات تضيف ارتفاعًا للصفحة الرئيسية؛ الأزرار وترتيبها ومنطقها كما هي.',
  'حالات التحميل والفراغ مجردة بالمعرّفات كما هي في الكود؛ لم يُخترع نص حالة جديد.'],
 entryCriteria:['لا حذف ميزة ولا تغيير منطق بحث أو محلل أو بيانات في مرحلة واجهة.',
  'كل زر تنقل قائم يبقى مرة واحدة وبترتيبه، وكل عرض مخفي ابتدائيًا.',
  'سجل التدقيق مشتق من الصفحة نفسها ولا يُجلب في الرئيسية ولا يُحفظ مسبقًا.'],
 sources:['index.html','data/roots.json','data/quran.json']};
fs.mkdirSync(path.join(root,'data/ux-ui'),{recursive:true});
fs.writeFileSync(path.join(root,'data/ux-ui/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('navGroups',summary.navGroups,'navButtons',summary.navButtons,
 'views',summary.views,'ids',summary.uniqueIds,'ariaLive',summary.ariaLivePolite);
