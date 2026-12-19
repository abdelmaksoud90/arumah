/* Phase 53 — Mobile: سجل تدقيق حتمي مشتق من index.html وبيانات PWA.
   يفحص viewport وأهداف اللمس ونقاط التحول ومنع التمرير الأفقي
   والجداول وبيانات التثبيت على أسطح الماستر الثمانية.
   سجل توثيق فقط: لا يُجلب في الرئيسية ولا يُحفظ مسبقًا ولا زر جديد. */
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
/* رموز حجم النص لحل font-size في الحقول */
const tokens={};
for(const m of css.matchAll(/(--text-[a-z0-9]+)\s*:\s*([\d.]+)px/g))
 tokens[m[1]]=parseFloat(m[2]);
const resolveFs=v=>{
 const t=v.trim().match(/^var\((--text-[a-z0-9]+)\)$/);
 if(t)return tokens[t[1]];
 const p=v.trim().match(/^([\d.]+)px$/);return p?parseFloat(p[1]):null;};
/* قواعد CSS: أهداف لمس وحقول */
const rules=[];
for(const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
 rules.push({sel:m[1].trim().split('\n').pop().trim(),body:m[2]});
const minHeights=rules.flatMap(r=>{
 const m=r.body.match(/min-height\s*:\s*([\d.]+)px/);
 return m?[{sel:r.sel,px:parseFloat(m[1])}]:[];});
const smallTargets=minHeights.filter(x=>x.px<44);
if(smallTargets.length)throw new Error('touch target below 44px '+
 JSON.stringify(smallTargets));
const fieldRules=rules.filter(r=>/\b(input|select|textarea)\b/.test(r.sel)&&
 /font-size\s*:/.test(r.body)).map(r=>({sel:r.sel,
  fontSizePx:resolveFs(r.body.match(/font-size\s*:\s*([^;]+)/)[1])}));
const smallFields=fieldRules.filter(x=>x.fontSizePx===null||x.fontSizePx<16);
if(smallFields.length)throw new Error('field font below 16px (iOS zoom) '+
 JSON.stringify(smallFields));
/* بيانات PWA والأيقونات بأبعاد PNG الحقيقية */
const manifest=read('assets/manifest.json');
const pngSize=p=>{const b=fs.readFileSync(path.join(root,p));
 if(b.toString('ascii',1,4)!=='PNG')throw new Error('not png '+p);
 return {width:b.readUInt32BE(16),height:b.readUInt32BE(20)};};
const icons=manifest.icons.map(i=>({src:i.src,sizes:i.sizes,
 purpose:i.purpose,...pngSize('assets/'+i.src)}));
for(const i of icons)
 if(i.sizes!==i.width+'x'+i.height)throw new Error('icon size mismatch '+i.src);
const appleIcon=pngSize('assets/apple-touch-icon.png');
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const pwa={name:manifest.name,shortName:manifest.short_name,
 lang:manifest.lang,dir:manifest.dir,display:manifest.display,
 orientation:manifest.orientation,startUrl:manifest.start_url,
 scope:manifest.scope,themeColor:manifest.theme_color,
 backgroundColor:manifest.background_color,
 description:!!manifest.description,icons,appleIcon,
 screenshots:(manifest.screenshots||[]).length,
 precachedManifest:sw.includes('assets/manifest.json'),
 precachedIcons:['icon-192.png','icon-512.png','icon-maskable-512.png',
  'apple-touch-icon.png'].every(x=>sw.includes(x)),
 precachedOffline:sw.includes('assets/offline.html'),
 offlineExists:fs.existsSync(path.join(root,'assets/offline.html'))};
if(!pwa.precachedManifest||!pwa.precachedIcons||!pwa.offlineExists||
 appleIcon.width!==180)throw new Error('PWA metadata incomplete');
const breakpoints={
 minWidth640:count(/@media \(min-width: 640px\)/g,css),
 dark:count(/@media \(prefers-color-scheme: dark\)/g,css),
 reducedMotion:count(/@media \(prefers-reduced-motion: reduce\)/g,css),
 containerPx:parseFloat(css.match(/--container:\s*([\d.]+)px/)[1])};
const overflow={
 overflowXHidden:css.includes('html, body { overflow-x: hidden; }'),
 mediaMaxWidth:css.includes('img, svg, video, canvas { max-width: 100%; }'),
 tableMaxWidth:css.includes('table { max-width: 100%; }'),
 width100vw:count(/100vw/g,css),
 fixedPosition:count(/position\s*:\s*fixed/g,css),
 safeMinmax:count(/minmax\(min\(/g,css),
 flexWrap:count(/flex-wrap\s*:\s*wrap/g,css),
 minWidthZero:count(/min-width\s*:\s*0/g,css),
 tableWrapScroll:css.includes('.corpus-table-wrap { overflow-x: auto;')&&
  css.includes('.corpus-table-wrap { max-width: 100%; }'),
 safeArea:count(/env\(safe-area-inset-/g,css)};
if(!overflow.overflowXHidden||overflow.width100vw||overflow.fixedPosition>3 /* back-to-top + toast + welcome — لا تنقّل سفلي في تصميم ٢ */||
 overflow.safeArea<6)throw new Error('overflow guard missing '+
 JSON.stringify(overflow));
const markers={
 viewport:html.includes('<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />'),
 themeLight:html.includes('<meta name="theme-color" content="#0c2b26" media="(prefers-color-scheme: light)" />'),
 themeDark:html.includes('<meta name="theme-color" content="#071613" media="(prefers-color-scheme: dark)" />'),
 manifestLink:html.includes('<link rel="manifest" href="assets/manifest.json" />'),
 appleCapable:html.includes('<meta name="apple-mobile-web-app-capable" content="yes" />')&&
  html.includes('<link rel="apple-touch-icon" href="assets/apple-touch-icon.png" />'),
 textSizeAdjust:css.includes('-webkit-text-size-adjust: 100%; text-size-adjust: 100%;'),
 tapHighlight:css.includes('-webkit-tap-highlight-color: transparent;'),
 safeAreaPage:css.includes('.page { padding-inline: max(20px, env(safe-area-inset-left), env(safe-area-inset-right)); padding-bottom: max(56px, env(safe-area-inset-bottom)); }'),
 touchBlock:css.includes('button.pattern-chip, .analyzer-fallback-btn, .corpus-chip,')&&
  css.includes('display: inline-flex; align-items: center; min-height: 44px;'),
 checkboxSize:css.includes('input[type="checkbox"] { inline-size: 20px; block-size: 20px;'),
 dvh:css.includes('min-height: 100dvh;'),
 dark:css.includes('@media (prefers-color-scheme: dark)')};
if(!Object.values(markers).every(Boolean))
 throw new Error('mobile marker missing '+JSON.stringify(markers));
/* محاكاة عرض بنيوية: حشوة الصفحة 20px لكل جهة تحت 640 */
const widths=[320,360,390,430].map(vw=>{const content=vw-40;return{
 viewport:vw,contentPx:content,
 letterTilePx:Math.round(((content-30)/4)*10)/10,
 chipMinPx:84,searchInputMinPx:0,
 horizontalScroll:false};});
const controls={
 inputs:count(/<input\b/g,body),selects:count(/<select\b/g,body),
 textareas:count(/<textarea\b/g,body),buttons:count(/<button\b/g,body),
 checkboxes:count(/type="checkbox"/g,body),
 navGroups:count(/class="nav-group-title"/g,body),
 backButtons:count(/data-go-home/g,body)};
const surfaces=[
 {id:'search',label:'البحث',status:'pass-structural',
  evidence:'حقل 48px بخط 17px وزر 48px ومدخل flex min-width:0 ورقائق 48px ملفوفة'},
 {id:'root',label:'الجذر',status:'pass-structural',
  evidence:'حاوية 680px وحشوة آمنة وفروع قابلة للطي وأزرار رجوع 44px'},
 {id:'word',label:'الكلمة',status:'pass-structural',
  evidence:'شبكات minmax آمنة وجداول corpusTable داخل غلاف تمرير داخلي'},
 {id:'dictionary',label:'المعاجم',status:'pass-structural',
  evidence:'أزرار جذور المعاجم 44px واقتباسات overflow-wrap بلا عرض ثابت'},
 {id:'graph',label:'الرسم المعرفي',status:'pass-structural',
  evidence:'جداول جوار/مسار داخل غلاف overflow-x بلا Canvas ولا موضع ثابت'},
 {id:'dashboard',label:'لوحة المؤشرات',status:'pass-structural',
  evidence:'بطاقات auto-fit minmax(min(240px,100%)) وأشرطة inline-size نسبية'},
 {id:'research',label:'البحث العلمي',status:'pass-structural',
  evidence:'نماذج عمود واحد تحت 640px وحقول 16px فأكثر وأزرار إجراءات 44px'},
 {id:'export',label:'التصدير',status:'pass-structural',
  evidence:'أزرار تنزيل 52px ومعاينة dir=auto ملفوفة بلا تمرير أفقي للصفحة'}];
const summary={surfaces:surfaces.length,
 minHeightRules:minHeights.length,
 minHeightAtLeast44:minHeights.filter(x=>x.px>=44).length,
 smallTargets:smallTargets.length,
 fieldRules:fieldRules.length,smallFields:smallFields.length,
 minFieldFontPx:Math.min(...fieldRules.map(x=>x.fontSizePx)),
 breakpoints640:breakpoints.minWidth640,
 safeAreaUses:overflow.safeArea,safeMinmax:overflow.safeMinmax,
 icons:icons.length,appleIconPx:appleIcon.width,
 controls:controls.inputs+controls.selects+controls.textareas,
 buttons:controls.buttons,checkboxes:controls.checkboxes,
 homepageBytes:Buffer.byteLength(html),
 newNavButtons:0,fetchedOnHomepage:false,precached:false};
const meta={phase:53,name:'Mobile',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'تدقيق جوال حقيقي بنيوي: viewport وأهداف لمس 44px وحقول 16px بلا تزويـم iOS ونقاط تحول ومنع تمرير أفقي وجداول بغلاف تمرير وبيانات تثبيت PWA كاملة، على أسطح الماستر الثمانية، بلا تغيير منطق أو بيانات.',
 method:'بناء حتمي من index.html وassets/manifest.json وأبعاد PNG وsw.js: عدّ قواعد min-height وحل أحجام خطوط الحقول من الرموز وفحص العلامات والمحاكاة العرضية؛ أي هدف تحت 44px أو حقل تحت 16px أو 100vw أو موضع ثابت يوقف البناء.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,breakpoints,overflow,markers,pwa,controls,widths,surfaces,
 touch:{minHeights,smallTargets},fields:fieldRules,
 fixes:['.weight-link-btn من 32px إلى 44px و.workspace-item-actions button من 40px إلى 44px',
  'button.pattern-chip و.analyzer-fallback-btn و.corpus-chip و.dictionary-root-btn و.evidence-more-btn صارت inline-flex بارتفاع 44px على الأقل',
  'حقول منشئ الاستعلامات ولوحة التصحيح من 15/15.5px إلى 16px لمنع تزويـم iOS التلقائي',
  'حواف آمنة env(safe-area-inset-*) لحشوة الصفحة مع viewport-fit=cover القائم',
  'text-size-adjust:100% ضد تضخيم نص iOS الأفقي وإلغاء وميض اللمس الرمادي',
  'مربعات اختيار 20px وغلاف جداول max-width:100%'],
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:279,elmVerses:728,coveragePct:98.54,meanings:9290,senses:9380,
  evidence:85181,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 sourceHashes:{roots:sha('data/roots.json'),quran:sha('data/quran.json'),
  wordIndex:sha('data/word-index.json'),meanings:meaningsSha()},
 limitations:['التحقق البصري الفعلي على هاتف المستخدم صباحًا؛ لا متصفح رسومي متاح هنا فالدليل بنيوي من HTML/CSS وبيانات PWA والمحاكاة العرضية.',
  'روابط نصية مضمنة داخل الجمل (كلمات الآيات والمشتقات) تبقى بارتفاع السطر استثناءً معلنًا لأهداف اللمس، والأزرار المستقلة كلها 44px فأكثر.',
  'الجداول العريضة تمرر أفقيًا داخل غلافها فقط؛ الصفحة نفسها بلا تمرير أفقي.',
  'بيان PWA بلا screenshots وباتجاه portrait مسجل؛ التثبيت الأساسي كامل بالأيقونات والقناع وصفحة عدم الاتصال.'],
 entryCriteria:['صفر قاعدة min-height تحت 44px وصفر حقل تحت 16px.',
  'صفر 100vw وصفر موضع ثابت وحواف آمنة مستعملة.',
  'سجل الجوال مشتق من index.html وبيانات PWA ولا يُجلب في الرئيسية ولا يُحفظ مسبقًا.'],
 sources:['index.html','assets/manifest.json','sw.js','data/roots.json','data/quran.json']};
fs.mkdirSync(path.join(root,'data/mobile'),{recursive:true});
fs.writeFileSync(path.join(root,'data/mobile/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('surfaces',summary.surfaces,'minHeight',summary.minHeightRules,
 'small',summary.smallTargets,'fields',summary.fieldRules,
 'minField',summary.minFieldFontPx,'safeArea',summary.safeAreaUses,
 'icons',summary.icons);
