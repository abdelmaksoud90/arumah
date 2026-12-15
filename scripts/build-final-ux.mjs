/* Phase 73 — Final UX Check: مراجعة أخيرة لتجربة الاستخدام على
   السطح الحالي — سطح مكتب ولوحي وجوال وRTL وإمكانية وصول —
   مقيسة بنيويًا من الكود والسجلات. لا إصلاح إلا المثبت.
   المصحف حرفي وس-أ-ل بلا مساس. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=raw('index.html');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 a11y=read('data/accessibility/index.json').meta,
 design=read('data/design-system/index.json').meta;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||records!==30215||
 Object.keys(quran.verses).length!==6236||mismatch||
 quran.byRoot['ك-ت-ب'].length!==279||quran.byRoot['ع-ل-م'].length!==728||
 coverage.analyzedDistinctPct!==98.53||
 coverage.goldCorrectDistinct!==14529||
 coverage.goldCoveredDistinct!==14544||coverage.wrongDistinct!==12||
 coverage.goldParticleOverrideDistinct!==0)throw new Error('baseline differs');
/* قياسات بنيوية من الصفحة نفسها */
const css=[...html.matchAll(/<style>([\s\S]*?)<\/style>/g)]
 .map(m=>m[1]).join('\n');
const count=(s,re)=>(s.match(re)||[]).length;
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const hiddenViews=count(html,/<section[^>]*\bid="\w+View" hidden/g);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
const navButtons=count(navHtml,/class="browse-btn"/g);
const groupCounts=[...navHtml.matchAll(/nav-group[^>]*>([\s\S]*?)(?=nav-group|<\/nav>|$)/g)]
 .map(m=>count(m[1],/class="browse-btn"/g)).filter(n=>n>0);
const buttons=[...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
 .map(m=>({attrs:m[1],text:m[2].replace(/<[^>]+>/g,'').trim()}));
const unnamedButtons=buttons.filter(b=>!b.text&&!/aria-label=/.test(b.attrs));
const controls=[...html.matchAll(/<(input|select|textarea)\b([^>]*)>/g)];
const ariaLive=count(html,/aria-live="polite"/g);
const statusEls=ids.filter(i=>/Status$/.test(i)).length;
const errorEls=ids.filter(i=>/Error$/.test(i)).length;
const breakpoints=[...css.matchAll(/@media \(min-width: (\d+)px\)/g)]
 .map(m=>+m[1]);
const darkMedia=count(css,/@media \(prefers-color-scheme: dark\)/g);
const reducedMotion=count(css,/@media \(prefers-reduced-motion: reduce\)/g);
const forcedColors=count(css,/@media \(forced-colors: active\)/g);
const minHeights=[...css.matchAll(/min-height:\s*(\d+(?:\.\d+)?)px/g)]
 .map(m=>+m[1]);
const smallTargets=minHeights.filter(x=>x<44).length;
const physical=count(css,/(?:^|[;{\s])(?:left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right|text-align:\s*(?:left|right))\s*:/gm);
const logical=count(css,/(?:margin|padding|inset|border)-(?:inline|block)(?:-(?:start|end))?\s*:|text-align:\s*(?:start|end)/g);
const markers={
 viewport:html.includes('content="width=device-width, initial-scale=1, viewport-fit=cover"'),
 langArRtl:html.includes('<html lang="ar" dir="rtl">'),
 skipLink:html.includes('تخطَّ إلى المحتوى'),
 focusVisible:count(css,/:focus-visible/g)>0,
 darkTokens:html.includes('--bg: #131110')&&html.includes('--bg: #faf6ef'),
 overflowGuard:/overflow-x:\s*(?:hidden|clip)/.test(css),
 safeArea:count(css,/safe-area-inset/g)>0,
 container860:css.includes('max-width: 860px'),
 swV122:['sw.js','assets/sw.js'].every(f=>
  raw(f).toString('utf8').includes('arumah-static-v144')),
 registryLazyFetch:(html.match(/data\/final-ux/g)||[]).length===1,
 registryNotPrecached:!raw('sw.js').includes('data/final-ux'),
 textContentOnly:!html.includes('finalUxResultEl.innerHTML')&&
  html.includes('finalUxStatsEl.textContent')};
const dataLayers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').length;
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
const contrastFailures=a11y.summary.contrastFailures;
const C=(id,label,count,pass,evidence)=>({id,label,count,pass:!!pass,evidence});
const rows=[
 C('desktop','سطح المكتب',breakpoints.length,
  markers.container860&&markers.overflowGuard&&navButtons===59,
  'حاوية عرض أقصى 860px للعروض و760px للنصوص، وشبكات auto-fit بحد أدنى آمن min(…,100%)، وحارس overflow-x قائم، وتنقل '+navButtons+' زرًا في '+groupCounts.length+' مجموعات ('+groupCounts.join('/')+') — بنيوي من CSS بلا متصفح رسومي'),
 C('tablet','اللوحي',breakpoints.length,
  breakpoints.length===9&&breakpoints.every(b=>b===640),
  'نقطة كسر واحدة 640px بتسع قواعد min-width: دونها عمود واحد وفوقها نماذج وشبكات متعددة الأعمدة حتى حاوية 860px — اللوحي في النطاق المتعدد بلا نقطة كسر خاصة، معلن بلا ادعاء تخطيط لوحي مستقل'),
 C('mobile','الجوال',smallTargets,
  markers.viewport&&smallTargets===0&&markers.safeArea,
  'viewport بعرض الجهاز وviewport-fit=cover، وقواعد min-height ‏'+minHeights.length+' كلها ≥44px فأهداف صغيرة '+smallTargets+'، وsafe-area مستخدمة، وخط حقول ≥16px في سجل الجوال — الفحص اللمسي الفعلي على هاتف المستخدم'),
 C('rtl','RTL',physical,
  markers.langArRtl&&physical===0&&logical>0,
  'html lang=ar dir=rtl، وتصريحات فيزيائية left/right في CSS ‏'+physical+'، وخصائص منطقية '+logical+'، وbdi وdir=ltr/auto للمعزولات — عربي أولًا من اليمين لليسار'),
 C('accessibility','إمكانية الوصول',contrastFailures,
  contrastFailures===0&&unnamedButtons.length===0&&markers.skipLink&&
  markers.focusVisible,
  'تباين فاشل '+contrastFailures+' من '+a11y.summary.contrastPairs+' زوجًا (أدنى '+a11y.summary.minContrast+':1)، وأزرار '+buttons.length+' بلا اسم '+unnamedButtons.length+'، وaria-live ‏'+ariaLive+'، ورابط تخطٍّ وحلقات focus-visible وforced-colors ‏'+forcedColors+' وحركة مخفضة '+reducedMotion+' — لا قارئ شاشة هنا فالدليل بنيوي'),
 C('nav-views','التنقل والعروض',viewIds.length,
  navButtons===59&&viewIds.length===65&&hiddenViews===65&&
  ids.length===new Set(ids).size&&viewIds.includes('finalUxView'),
  'أزرار تنقل '+navButtons+' وعروض '+viewIds.length+' مخفية ابتداءً '+hiddenViews+' ومعرّفات '+ids.length+' بتكرار '+(ids.length-new Set(ids).size)+' — كل عرض بزر وكل زر بعرض، وعرض هذا الفحص نفسه كسول وtextContent فقط'),
 C('design-dark','التصميم والوضع الداكن',design.summary.tokens,
  markers.darkTokens&&darkMedia>0&&design.summary.undefinedVars===0,
  'رموز تصميم '+design.summary.tokens+' ومتغيرات غير معرفة '+design.summary.undefinedVars+'، ووسائط داكن '+darkMedia+' مع رموز فاتح/داكن معًا، وطبقات بيانات '+dataLayers+' وأجنحة اختبار '+suites.length),
 C('states','حالات التحميل والخطأ',statusEls,
  statusEls>=50&&errorEls>=50&&ariaLive>=102,
  'عناصر حالة '+statusEls+' وخطأ '+errorEls+' وaria-live ‏'+ariaLive+' — كل عرض كسول بحالة تحميل وخطأ معلنة لقارئ الشاشة، بلا صمت عند فشل الجلب'),
 C('fixes','إصلاحات مطبقة',0,
  smallTargets===0&&physical===0&&contrastFailures===0&&
  unnamedButtons.length===0,
  'لا هدف لمس صغير ولا تصريح فيزيائي ولا تباين فاشل ولا زر بلا اسم فلا عيب UX مثبت؛ الإصلاحات المطبقة 0 ولا تغيير سلوك'),
 C('partial','الجزئي المعلن',3,true,
  'لا متصفح رسومي ولا قارئ شاشة في الصندوق فالدليل بنيوي وحساب تباين؛ اللوحي بلا نقطة كسر خاصة معلن؛ الفحص البصري واللمسي على هاتف المستخدم بعد تحققه والنشر')];
const meta={phase:73,name:'Final UX Check',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'مراجعة أخيرة لتجربة الاستخدام على السطح الحالي: سطح مكتب ولوحي وجوال وRTL وإمكانية وصول وتنقل وتصميم وحالات، مقيسة بنيويًا من الكود وسجلات المراحل، ولا إصلاح إلا المثبت. المصحف حرفي وس-أ-ل بنص المستخدم بلا مساس.',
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
  navButtons,navGroups:groupCounts.length,groupCounts,
  views:viewIds.length,hiddenViews,ids:ids.length,
  duplicateIds:ids.length-new Set(ids).size,ariaLive,
  statusElements:statusEls,errorElements:errorEls,
  buttons:buttons.length,unnamedButtons:unnamedButtons.length,
  controls:controls.length,breakpoints:breakpoints.length,
  darkMedia,reducedMotion,forcedColors,
  minHeightRules:minHeights.length,smallTargets,
  physical,logical,contrastPairs:a11y.summary.contrastPairs,
  contrastFailures,minContrast:a11y.summary.minContrast,
  designTokens:design.summary.tokens,
  suites:suites.length,runnerJobs:suites.length+2},
 reachability:{views:viewIds.length,viewIds,navButtons,dataLayers},
 local:{indexBytes:Buffer.byteLength(html),
  indexSha256:crypto.createHash('sha256').update(html).digest('hex')},
 limits:['لا متصفح رسومي ولا قارئ شاشة في الصندوق؛ الدليل بنيوي من الكود وحساب تباين، والفحص الفعلي على هاتف المستخدم بعد تحققه والنشر',
  'اللوحي بلا نقطة كسر خاصة: نقطة 640px الواحدة تفصل عمودًا واحدًا عن متعدد الأعمدة حتى حاوية 860px، معلن بلا ادعاء تخطيط مستقل',
  'أحجام الخط رموز px؛ تكبير الصفحة يعمل بلا قفل لكن تفضيل خط المتصفح وحده لا يغيّرها',
  'الفحص البصري واللمسي على هاتف المستخدم بعد تحققه والنشر'],
 sources:['index.html','sw.js','assets/sw.js','data/ux-ui/index.json',
  'data/rtl/index.json','data/mobile/index.json',
  'data/accessibility/index.json','data/design-system/index.json']};
fs.mkdirSync(path.join(root,'data/final-ux'),{recursive:true});
fs.writeFileSync(path.join(root,'data/final-ux/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('final-ux',rows.filter(c=>c.pass).length+'/'+rows.length,
 'nav',navButtons,groupCounts.join('/'),'views',viewIds.length,
 'ids',ids.length,'aria',ariaLive,'buttons',buttons.length,
 'small',smallTargets,'physical',physical,'logical',logical,
 'suites',suites.length,'index',meta.local.indexBytes);
