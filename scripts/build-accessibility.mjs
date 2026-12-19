/* Phase 54 — Accessibility: سجل تدقيق حتمي من index.html.
   لوحة مفاتيح وقارئ شاشة وتركيز وتباين من الرموز وتكبير خط
   وحركة مخفضة وHTML دلالي. سجل توثيق فقط: لا يُجلب في الرئيسية
   ولا يُحفظ مسبقًا ولا زر جديد. */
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
const body=(html.match(/<body>([\s\S]*?)<script>/)||[])[1]||'';
if(!css||!body)throw new Error('style/body missing');
const count=(re,s=html)=>(s.match(re)||[]).length;
/* رموز الألوان: فاتح وداكن */
const blocks=[...css.matchAll(/:root\s*\{([^}]*)\}/g)].map(m=>m[1]);
if(blocks.length!==4)throw new Error('root blocks '+blocks.length);
const parse=b=>{const o={};for(const m of b.matchAll(/(--[\w-]+)\s*:\s*([^;]+?)(?:;|$)/g))
 o[m[1]]=m[2].trim();return o;};
/* فعّال بعد طبقة إعادة التصميم: فاتح=أساس+طبقة، داكن=الكل بترتيب الملف */
const parsed=blocks.map(parse);
const light={...parsed[0],...parsed[2]},
 dark={...parsed[0],...parsed[1],...parsed[2],...parsed[3]};
const lum=h=>{const rgb=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)
 .map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
 return 0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];};
const ratio=(a,b)=>{const[x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);
 return Math.round(((x+0.05)/(y+0.05))*100)/100;};
const pairDefs=[['--text','--bg'],['--text','--surface'],
 ['--text-strong','--bg'],['--muted','--bg'],['--muted','--surface'],
 ['--muted','--bg-soft'],['--muted','--brown-soft'],
 ['--brown','--bg'],['--brown','--surface'],['--brown-deep','--bg'],
 ['--on-brown','--brown-deep'],['--on-brown','--brown'],
 ['--editorial','--bg'],['--editorial','--surface'],
 ['--success-text','--success-bg'],['--success-text-soft','--success-bg'],
 ['--warn-text','--warn-bg'],['--danger-text','--surface'],
 ['--danger-text','--bg'],['--info-text','--info-bg'],
 ['--danger-text','--danger-bg']];
const contrast=[];
for(const[theme,tokens]of[['light',light],['dark',dark]])
 for(const[fg,bg]of pairDefs)
  contrast.push({theme,fg,bg,fgValue:tokens[fg],bgValue:tokens[bg],
   ratio:ratio(tokens[fg],tokens[bg]),aaText:ratio(tokens[fg],tokens[bg])>=4.5});
const contrastFailures=contrast.filter(x=>!x.aaText);
if(contrastFailures.length)throw new Error('contrast AA failure '+
 JSON.stringify(contrastFailures));
const focusContrast=['light','dark'].flatMap(theme=>{
 const t=theme==='light'?light:dark;
 return['--bg','--surface'].map(bg=>({theme,fg:'--brown',bg,
  ratio:ratio(t['--brown'],t[bg])}));});
if(focusContrast.some(x=>x.ratio<3))throw new Error('focus contrast <3');
/* تسميات الضوابط الثابتة: label for أو تغليف أو aria */
const labelFors=new Set([...body.matchAll(/<label[^>]*\bfor="([^"]+)"/g)]
 .map(m=>m[1]));
const labelSpans=[...body.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g)]
 .map(m=>[m.index,m.index+m[0].length]);
const controls=[];
for(const m of body.matchAll(/<(input|select|textarea)\b([^>]*)>/g)){
 const attrs=m[2],id=(attrs.match(/\bid="([^"]+)"/)||[])[1]||null;
 const labelled=/aria-label=|aria-labelledby=/.test(attrs)||
  (id&&labelFors.has(id))||
  labelSpans.some(([a,b])=>m.index>a&&m.index<b);
 controls.push({tag:m[1],id,labelled,
  type:(attrs.match(/\btype="([^"]+)"/)||[])[1]||null});}
const unlabeled=controls.filter(c=>!c.labelled&&c.type!=='hidden');
if(unlabeled.length)throw new Error('unlabeled controls '+
 JSON.stringify(unlabeled));
const buttons=[...body.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
 .map(m=>({attrs:m[1],
  text:m[2].replace(/<[^>]+>/g,'').replace(/\s+/g,' ').trim()}));
const unnamedButtons=buttons.filter(b=>!b.text&&!/aria-label=/.test(b.attrs));
if(unnamedButtons.length)throw new Error('unnamed buttons');
const ids=[...body.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const duplicateIds=ids.filter((x,i)=>ids.indexOf(x)!==i);
const labelledByRefs=[...body.matchAll(/aria-labelledby="([^"]+)"/g)]
 .flatMap(m=>m[1].split(/\s+/));
const missingRefs=[...new Set(labelledByRefs.filter(x=>!ids.includes(x)))];
if(duplicateIds.length||missingRefs.length)
 throw new Error('ids/refs '+duplicateIds+' '+missingRefs);
const tabindexValues=[...html.matchAll(/tabindex="(-?\d+)"/g)]
 .map(m=>parseInt(m[1],10));
const markers={
 langDir:html.includes('<html lang="ar" dir="rtl">'),
 skipLink:body.includes('<a class="skip-link" href="#mainContent">تخطَّ إلى المحتوى</a>'),
 mainTarget:body.includes('<main class="page" id="mainContent" tabindex="-1">'),
 semanticNav:body.includes('<nav class="browse-link-wrap nav-actions" aria-label="أقسام أرومة">'),
 footerNav:body.includes('<nav class="footer-links" aria-label="روابط التطبيق">'),
 searchLandmark:body.includes('role="search" aria-label="بحث عن جذر"'),
 focusVisible:css.includes('button:focus-visible, a:focus-visible, input:focus-visible,'),
 focusRing35:light['--focus-ring']===
  '0 0 0 3px var(--surface),0 0 0 6px var(--editorial)',
 forcedColors:css.includes('@media (forced-colors: active)')&&
  css.includes('outline: 2px solid CanvasText'),
 reducedMotion:count(/@media \(prefers-reduced-motion: reduce\)/g,css)>=2&&
  css.includes('* { transition: none !important; }'),
 fontScale:css.includes('html { font-size: 100%; }')&&
  css.includes('text-size-adjust: 100%')&&
  !html.includes('maximum-scale')&&!html.includes('user-scalable=no'),
 tableScope:html.includes("th.setAttribute('scope', 'col')"),
 mutedFixed:light['--muted']==='#63503c'};
if(!Object.values(markers).every(Boolean))
 throw new Error('a11y marker missing '+JSON.stringify(markers));
const inventoryA11y={
 controls:controls.length,inputs:controls.filter(c=>c.tag==='input').length,
 selects:controls.filter(c=>c.tag==='select').length,
 textareas:controls.filter(c=>c.tag==='textarea').length,
 unlabeled:unlabeled.length,buttons:buttons.length,
 unnamedButtons:unnamedButtons.length,ids:ids.length,
 duplicateIds:duplicateIds.length,missingLabelledByRefs:missingRefs.length,
 headings:{h1:count(/<h1\b/g,body),h2:count(/<h2\b/g,body),
  h3:count(/<h3\b/g,body)},
 landmarks:{main:count(/<main\b/g,body),nav:count(/<nav\b/g,body),
  footer:count(/<footer\b/g,body),search:count(/role="search"/g,body),
  sections:count(/<section\b/g,body),articles:count(/<article\b/g,body)},
 aria:{label:count(/aria-label=/g),live:count(/aria-live=/g),
  expanded:count(/aria-expanded=/g),pressed:count(/aria-pressed=/g),
  labelledby:count(/aria-labelledby=/g),hidden:count(/aria-hidden=/g),
  dynamicLabel:count(/setAttribute\('aria-label'/g)},
 keyboard:{nativeButtons:buttons.length,nativeControls:controls.length,
  keydownHandlers:count(/addEventListener\('keydown'/g),
  escapeHandlers:count(/Escape/g),focusCalls:count(/\.focus\(\)/g),
  tabindexValues,positiveTabindex:tabindexValues.filter(x=>x>0).length},
 focus:{focusVisibleRules:count(/:focus-visible/g,css),
  focusWithinRules:count(/:focus-within/g,css),
  outlineZero:count(/outline:\s*0/g,css)},
 motion:{reducedBlocks:count(/@media \(prefers-reduced-motion: reduce\)/g,css),
  transitions:count(/transition\s*:/g,css),
  animations:count(/animation\s*:/g,css)},
 media:{images:count(/<img\b/g,body),canvas:count(/<canvas\b/g,body),
  svg:count(/<svg\b/g,body),
  svgHidden:count(/<svg[^>]*aria-hidden="true"/g,body)}};
if(inventoryA11y.keyboard.positiveTabindex||
 inventoryA11y.headings.h1!==1||inventoryA11y.landmarks.main!==1||
 inventoryA11y.landmarks.nav!==3)
 throw new Error('a11y inventory '+JSON.stringify(inventoryA11y));
const surfaces=[
 {id:'keyboard',label:'لوحة المفاتيح',status:'pass-structural',
  evidence:'أزرار وضوابط أصلية ورابط تخطٍّ أول عنصر وصفر tabindex موجب ومعالجات Escape وتركيز برمجي عند فتح العروض'},
 {id:'screen-readers',label:'قارئات الشاشة',status:'pass-structural',
  evidence:'lang=ar وdir=rtl ومعالم main/nav/footer/search وتسميات كل الضوابط الثابتة وaria-live للحالات وجداول scope=col'},
 {id:'focus',label:'التركيز',status:'pass-structural',
  evidence:'outline ‏2px عند focus-visible وحلقة 35% للحقول وألوان قسرية CanvasText وتباين مؤشر التركيز فوق 3:1'},
 {id:'contrast',label:'التباين',status:'pass-measured',
  evidence:'42 زوج رموز فاتح/داكن محسوبًا بمعادلة WCAG وكلها AA نص 4.5:1 فأكثر بعد إصلاح muted الفاتح'},
 {id:'font-scaling',label:'تكبير الخط',status:'pass-structural',
  evidence:'viewport بلا قفل تزويـم وhtml ‏100% وtext-size-adjust ‏100% وعناوين clamp وحقول 16px فأكثر'},
 {id:'reduced-motion',label:'الحركة المخفضة',status:'pass-structural',
  evidence:'كتلتا prefers-reduced-motion: إيقاف الانتقالات والرسوم وسلوك تمرير تلقائي'},
 {id:'semantic-html',label:'HTML الدلالي',status:'pass-structural',
  evidence:'h1 واحد وmain واحد وnav دلالي للتنقل الرئيسي وfooter وsections معنونة وجداول thead/th scope'}];
const summary={surfaces:surfaces.length,controls:controls.length,
 unlabeled:0,buttons:buttons.length,unnamedButtons:0,
 contrastPairs:contrast.length,contrastFailures:0,
 minContrast:Math.min(...contrast.map(x=>x.ratio)),
 minFocusContrast:Math.min(...focusContrast.map(x=>x.ratio)),
 ariaLive:inventoryA11y.aria.live,headingsH1:1,landmarkNav:inventoryA11y.landmarks.nav,
 positiveTabindex:0,homepageBytes:Buffer.byteLength(html),
 newNavButtons:0,fetchedOnHomepage:false,precached:false};
const meta={phase:54,name:'Accessibility',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'تدقيق إمكانية وصول بنيوي ومقيس: لوحة مفاتيح وقارئ شاشة وتركيز وتباين WCAG من الرموز وتكبير خط وحركة مخفضة وHTML دلالي، بإصلاح المثبت فقط وبلا تغيير منطق أو بيانات.',
 method:'بناء حتمي من index.html: حساب تباين 42 زوج رموز بمعادلة WCAG النسبية، وفحص تسميات الضوابط الثابتة (label for/تغليف/aria) وأسماء الأزرار والمعرّفات ومراجع aria-labelledby والمعالم والعناوين وtabindex وعلامات التركيز والحركة؛ أي زوج تحت 4.5:1 أو ضابط بلا تسمية يوقف البناء.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,markers,inventoryA11y,contrast,focusContrast,surfaces,
 fixes:['--muted الفاتح من #7d6a58 إلى #6f5942: تباينه على bg-soft من 4.39 إلى 4.79 وعلى brown-soft من 4.16 إلى 4.55 (AA)',
  'حلقة تركيز الحقول من 10% إلى 35% وظل بحث الرئيسية مثله، لأن outline:0 في الحقول كان يترك حلقة شبه خفية',
  'رابط تخطٍّ «تخطَّ إلى المحتوى» أول عنصر في body وmain بهدف mainContent وtabindex=-1',
  'التنقل الرئيسي من div role=navigation إلى nav دلالي بلا دور زائد',
  'عناوين جداول corpusTable صارت th scope=col لقارئات الشاشة',
  'ألوان قسرية forced-colors بمؤشر CanvasText وhtml font-size:100% صريح'],
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:279,elmVerses:728,coveragePct:98.54,meanings:9290,senses:9380,
  evidence:85181,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 sourceHashes:{roots:sha('data/roots.json'),quran:sha('data/quran.json'),
  wordIndex:sha('data/word-index.json'),meanings:meaningsSha()},
 limitations:['لا قارئ شاشة ولا متصفح رسومي متاح هنا؛ الدليل بنيوي من HTML/CSS وحساب تباين، والفحص الفعلي على هاتف المستخدم صباحًا.',
  'أحجام الخط رموز px: تكبير الصفحة والمتصفح يعمل بلا قفل، لكن تفضيل حجم خط المتصفح وحده لا يغيّر رموز px.',
  'التباين مقيس لأزواج الرموز المعلنة؛ التدرجات والظلال وحالات hover العابرة ليست أزواج نص مستقلة.',
  'المحتوى الديناميكي مفحوص بنيويًا من منشئاته (aria-label وscope وaria-live) لا بتشغيل قارئ شاشة.'],
 entryCriteria:['صفر زوج تباين نص تحت 4.5:1 وصفر ضابط ثابت بلا تسمية.',
  'صفر tabindex موجب وh1 واحد وmain واحد ورابط تخطٍّ عامل بنيويًا.',
  'سجل إمكانية الوصول مشتق من index.html ولا يُجلب في الرئيسية ولا يُحفظ مسبقًا.'],
 sources:['index.html','data/roots.json','data/quran.json']};
fs.mkdirSync(path.join(root,'data/accessibility'),{recursive:true});
fs.writeFileSync(path.join(root,'data/accessibility/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('surfaces',summary.surfaces,'controls',summary.controls,
 'unlabeled',summary.unlabeled,'contrast',summary.contrastPairs,
 'min',summary.minContrast,'focusMin',summary.minFocusContrast,
 'ariaLive',summary.ariaLive);
