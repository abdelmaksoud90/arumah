/* Phase 52 — RTL System: سجل تدقيق حتمي مشتق من index.html.
   يفحص الجداول والرسم والنماذج والتنقل والرسوم واللوحات
   والجوال، والخصائص المنطقية وعزل ثنائي الاتجاه. سجل توثيق
   فقط: لا يُجلب في الرئيسية ولا يُحفظ مسبقًا ولا زر جديد. */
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
 lexical.lemmas!==4284||lexical.forms!==16629||semantic.senses!==9380||
 evidence.records!==85181||patterns.canonicalPatterns!==41||
 coverage.analyzedDistinctPct!==98.54||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544)
 throw new Error('baseline differs');
const css=(html.match(/<style[^>]*>([\s\S]*?)<\/style>/)||[])[1];
if(!css)throw new Error('main style missing');
const body=(html.match(/<body>([\s\S]*?)<script>/)||[])[1]||'';
const count=(re,s=html)=>(s.match(re)||[]).length;
/* خصائص فيزيائية ممنوعة في CSS والأنماط المضمنة وJS */
const physical={
 marginPaddingBorderSide:count(/\b(?:margin|padding|border)-(?:left|right)\b/g,css),
 positionedSide:count(/(?:^|[;{])\s*(?:left|right)\s*:/gm,css),
 floatSide:count(/float\s*:\s*(?:left|right)/g,css),
 textAlignSide:count(/text-align\s*:\s*(?:left|right)/g,css),
 inlineStyleSide:count(/style="[^"]*(?:left|right)/g,body),
 jsTextAlignSide:count(/\.style\.textAlign\s*=\s*'(?:left|right)'/g),
 jsWidthPhysical:count(/bar\.style\.width/g)};
const physicalTotal=Object.values(physical).reduce((a,b)=>a+b,0);
if(physicalTotal)throw new Error('physical RTL declarations remain '+
 JSON.stringify(physical));
/* اختصارات غير متماثلة يمين/يسار */
let asymmetricShorthand=0;
for(const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
 for(const d of m[2].split(';')){
  const mm=d.match(/^\s*(margin|padding|inset)\s*:\s*(.+)$/);
  if(mm){const v=mm[2].trim().split(/\s+/);
   if(v.length===4&&v[1]!==v[3])asymmetricShorthand++;}}
if(asymmetricShorthand)throw new Error('asymmetric shorthand remains');
const logical={
 marginInlineStart:count(/margin-inline-start\s*:/g,css),
 borderInlineStart:count(/border-inline-start(?:-color|-style)?\s*:/g,css),
 borderInlineEnd:count(/border-inline-end\s*:/g,css),
 paddingInlineStart:count(/padding-inline-start\s*:/g,css),
 inlineSize:count(/(?<![\w-])inline-size\s*:/g,css),
 overscrollInline:count(/overscroll-behavior-inline\s*:/g,css),
 textAlignStart:count(/text-align\s*:\s*start/g,css),
 textAlignEnd:count(/text-align\s*:\s*end/g,css),
 unicodeBidi:count(/unicode-bidi\s*:/g,css),
 directionLtr:count(/direction\s*:\s*ltr/g,css)};
const controls={
 inputs:count(/<input\b/g,body),selects:count(/<select\b/g,body),
 textareas:count(/<textarea\b/g,body),buttons:count(/<button\b/g,body),
 nav:count(/<nav\b/g,body),dialogs:count(/<dialog\b/g,body),
 canvas:count(/<canvas\b/g,body),svg:count(/<svg\b/g,body),
 bdi:count(/<bdi\b/g,body),
 dirRtl:count(/dir="rtl"/g,body),dirLtr:count(/dir="ltr"/g,body),
 dirAuto:count(/dir="auto"/g,body),
 email:count(/type="email"/g,body),number:count(/type="number"/g,body),
 file:count(/type="file"/g,body),checkbox:count(/type="checkbox"/g,body),
 backButtons:count(/data-go-home/g,body),
 navGroups:count(/class="nav-group-title"/g,body)};
const markers={
 rootRtl:html.includes('<html lang="ar" dir="rtl">'),
 viewport:/<meta name="viewport" content="width=device-width/.test(html),
 overflowHidden:css.includes('html, body { overflow-x: hidden; }'),
 tableWrap:css.includes('.corpus-table-wrap { overflow-x: auto;')&&
  css.includes('overscroll-behavior-inline: contain'),
 tableStartIsolate:/\.corpus-table th, \.corpus-table td \{[^}]*text-align: start/.test(css)&&
  css.includes('.corpus-table th, .corpus-table td { unicode-bidi: isolate; }'),
 tableCellIsolate:html.includes("el('bdi', 'bidi-ltr', cellText)")&&
  html.includes("td.setAttribute('dir', 'auto')"),
 graphTables:html.includes('function knowledgeGraphBatch')&&
  html.includes("join(' ← ')"),
 chartInlineSize:html.includes("bar.className = 'rtl-chart-bar'")&&
  html.includes("bar.style.inlineSize = pct + '%'")&&
  css.includes('.rtl-chart-bar { margin-inline-start: 0; }'),
 emailNumberLtr:css.includes('input[type="email"], input[type="number"]')&&
  body.includes('id="correctMail" type="email" dir="ltr"'),
 verseRefLtr:body.includes('id="advancedSearchVerseRef" type="search" dir="ltr"'),
 codeAuto:body.includes('id="importInput" class="code-input bidi-auto" dir="auto"')&&
  body.includes('id="backupRestoreInput" class="code-input bidi-auto" dir="auto"'),
 exportAuto:body.includes('id="academicExportResult" class="export-preview" dir="auto"'),
 applyBidiLogical:html.includes("node.style.unicodeBidi = 'isolate'")&&
  html.includes("node.style.textAlign = 'start'")&&
  html.includes("node.setAttribute('dir', 'auto')"),
 dialogPanel:body.includes('id="correctPanel"')&&
  body.includes('aria-controls="correctPanel"')&&
  css.includes('.correct-panel { text-align: start; }'),
 mobileGrids:css.includes('repeat(auto-fit, minmax(min(240px, 100%), 1fr))')&&
  count(/@media \(min-width: 640px\)/g,css)>=5,
 dark:css.includes('@media (prefers-color-scheme: dark)')};
if(!Object.values(markers).every(Boolean))
 throw new Error('RTL marker missing '+JSON.stringify(markers));
const isMostlyLatin=text=>{
 const s=String(text);
 const latin=(s.match(/[A-Za-z]/g)||[]).length;
 const arabic=(s.match(/[\u0621-\u064A\u0671-\u06D3]/g)||[]).length;
 if(!(latin>0&&latin>arabic))return false;
 const first=s.match(/[A-Za-z\u0621-\u064A\u0671-\u06D3]/);
 const startsArabic=first&&/[\u0621-\u064A\u0671-\u06D3]/.test(first[0]);
 return !startsArabic||latin>=arabic*3;};
const samples=[
 {id:'arabic-quote',text:'الكِتابُ: معروف، والجمع كُتُبٌ وكُتْبٌ.',expected:'auto'},
 {id:'english-quote',text:'بطو or بطى 1 بَطَا, aor. is said by Z and Meyd to signify He',expected:'ltr'},
 {id:'email',text:'name@example.com',expected:'ltr'},
 {id:'verse-ref',text:'2:2',expected:'ltr'},
 {id:'source-path',text:'MohamedRashad/arabic-roots',expected:'ltr'},
 {id:'license',text:'CC BY-SA 4.0',expected:'ltr'},
 {id:'json',text:'{"root":"ك-ت-ب","count":279}',expected:'auto'},
 {id:'arabic-json-label',text:'المصدر: data/word-index.json',expected:'auto'},
 {id:'arabic-number',text:'ورد 279 مرة في 279 آية',expected:'auto'},
 {id:'root-path',text:'ك-ت-ب ← كتاب ← كاتب',expected:'auto'},
 {id:'latin-id',text:'SRC-QURAN-TEXT-SIMPLE',expected:'ltr'},
 {id:'mixed-field',text:'evidence أو الأدلة',expected:'auto'}]
 .map(x=>({...x,mostlyLatin:isMostlyLatin(x.text),
  direction:x.expected==='ltr'&&/^(email|verse-ref|source-path|license|latin-id)$/.test(x.id)
   ?'ltr-isolate':x.expected==='ltr'?'ltr':'auto-isolate'}));
const surfaces=[
 {id:'tables',label:'الجداول',status:'pass-structural',
  evidence:'corpusTable + غلاف overflow-x + text-align:start + عزل خلية'},
 {id:'graphs',label:'الرسم المعرفي',status:'pass-structural',
  evidence:'جداول جوار/مسار وسهم ← بترتيب RTL؛ لا Canvas ولا SVG مكاني'},
 {id:'forms',label:'النماذج',status:'pass-structural',
  evidence:'unicode-bidi:plaintext؛ بريد/رقم/مرجع آية LTR معزول؛ JSON auto'},
 {id:'navigation',label:'التنقل',status:'pass-structural',
  evidence:'6 مجموعات و36 زرًا بترتيب DOM داخل dir=rtl وسهم رجوع يمين'},
 {id:'charts',label:'الرسوم',status:'pass-structural',
  evidence:'شريط لوحة المؤشرات inline-size من جهة البداية المنطقية'},
 {id:'dialogs',label:'اللوحات والحوار',status:'pass-structural',
  evidence:'لا dialog أصلي؛ لوحة تصحيح وdetails بمحاذاة start وaria-expanded'},
 {id:'mobile',label:'الجوال',status:'pass-structural',
  evidence:'viewport ومنع تمرير أفقي وجداول قابلة للتمرير وشبكات minmax آمنة'}];
const summary={surfaces:surfaces.length,physicalTotal,asymmetricShorthand,
 logicalTotal:Object.values(logical).reduce((a,b)=>a+b,0),
 controls:controls.inputs+controls.selects+controls.textareas,
 inputs:controls.inputs,selects:controls.selects,
 textareas:controls.textareas,buttons:controls.buttons,
 navGroups:controls.navGroups,backButtons:controls.backButtons,
 dialogs:controls.dialogs,canvas:controls.canvas,svgIcons:controls.svg,
 bdi:controls.bdi,dirLtr:controls.dirLtr,dirAuto:controls.dirAuto,
 samples:samples.length,homepageBytes:Buffer.byteLength(html),
 newNavButtons:0,fetchedOnHomepage:false,precached:false};
const meta={phase:52,name:'RTL System',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'تدقيق RTL حقيقي بنيوي للجداول والرسم والنماذج والتنقل والرسوم واللوحات والجوال: خصائص منطقية وعزل ثنائي الاتجاه للاتيني والأرقام والمعرفات، وdir صريح حيث يلزم وauto للنص المختلط، بلا خصائص يسار/يمين فيزيائية وبلا تغيير منطق أو بيانات.',
 method:'بناء حتمي من index.html: عدّ الخصائص الفيزيائية والمنطقية والضوابط واتجاهاتها، وفحص علامات الجداول والرسم والنماذج والتنقل والرسم البياني واللوحات والجوال، و12 عينة مختلطة معلنة؛ أي خاصية فيزيائية أو علامة مفقودة توقف البناء.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,physical,logical,controls,markers,surfaces,samples,
 fixes:['applyBidi: عزل ومحاذاة start وdir=auto للعربي/المختلط بدل left الفيزيائية',
  'تصنيف اللاتيني: عنوان عربي + مسار لاتيني طويل لا يُفرض LTR إلا بغلبة لاتينية ثلاثة أضعاف',
  'بريد وأرقام ومرجع آية LTR معزولة؛ حقول طبقة evidence/الأدلة dir=auto',
  'معاينة التصدير ونصا الاستيراد/النسخ dir=auto بلا text-align:right أو width فيزيائي',
  'خلايا corpusTable اللاتينية/الرقمية/المعرفات داخل bdi LTR والمختلطة dir=auto',
  'شريط لوحة المؤشرات inline-size وmargin-inline-start بدل width',
  'روابط/نطاقات المصادر والرخصة معزولة bdi/bidi-ltr'],
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:279,elmVerses:728,coveragePct:98.54,meanings:9290,senses:9380,
  evidence:85181,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 sourceHashes:{roots:sha('data/roots.json'),quran:sha('data/quran.json'),
  wordIndex:sha('data/word-index.json'),meanings:meaningsSha()},
 limitations:['التحقق البصري الفعلي على هاتف المستخدم صباحًا؛ لا متصفح رسومي متاح هنا فالدليل بنيوي من HTML/CSS/JS.',
  'لا dialog أصلي ولا Canvas في التطبيق؛ اللوحات وdetails والشريط الجدولي هي الأسطح الفعلية المدققة.',
  'dir=auto للنص الذي يدخله المستخدم يتبع أول حرف قوي؛ النص المختلط بلا حرف قوي يبقى على اتجاه الحاوية RTL.'],
 entryCriteria:['صفر خصائص يسار/يمين فيزيائية وصفر اختصارات غير متماثلة.',
  'كل سطح من السبعة له دليل بنيوي وعينة مختلطة معلنة.',
  'سجل RTL مشتق من index.html ولا يُجلب في الرئيسية ولا يُحفظ مسبقًا.'],
 sources:['index.html','data/roots.json','data/quran.json']};
fs.mkdirSync(path.join(root,'data/rtl'),{recursive:true});
fs.writeFileSync(path.join(root,'data/rtl/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('surfaces',summary.surfaces,'physical',summary.physicalTotal,
 'logical',summary.logicalTotal,'controls',summary.controls,
 'samples',summary.samples,'bdi',summary.bdi);
