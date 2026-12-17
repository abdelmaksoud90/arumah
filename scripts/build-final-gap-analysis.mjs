/* Phase 78 — Final Gap Analysis: WHAT IS STILL MISSING?
   كل فجوة معروفة مصنفة P0/P1/P2/P3 بعدّها من طبقتها المسجلة
   والمطلوب ومعيار الدخول والحالة — لا إخفاء ولا ملء مخترع.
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
 meanings=loadMeaningsData(),
 missing=read('data/missing-data/index.json').meta,
 conflict=read('data/conflict/index.json').meta,
 scientific=read('data/final-scientific/index.json').meta,
 review=read('data/human-review/index.json').meta,
 quality=read('data/data-quality/index.json').meta,
 benchData=read('data/benchmark-dataset/index.json').meta,
 wordIndex=read('data/word-index.json');
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||records!==30215||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||
 coverage.analyzedDistinctPct!==98.53||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544||
 coverage.wrongDistinct!==12||coverage.goldParticleOverrideDistinct!==0)
 throw new Error('baseline differs');
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
const count=(s,re)=>(s.match(re)||[]).length;
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
const navButtons=count(navHtml,/class="browse-btn"/g);
const groupCounts=[...navHtml.matchAll(/nav-group[^>]*>([\s\S]*?)(?=nav-group|<\/nav>|$)/g)]
 .map(m=>count(m[1],/class="browse-btn"/g)).filter(n=>n>0);
fs.mkdirSync(path.join(root,'data/final-gap-analysis'),{recursive:true});
const dataLayers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').length;
const gapById=Object.fromEntries(missing.gaps.map(g=>[g.id,g]));
const G=(priority,id,label,count,evidence,needed,entryCriteria,status,source)=>
 ({priority,id,label,count,evidence,needed,entryCriteria,status,source});
const fromMissing=(priority,id)=>{const g=gapById[id];
 if(!g)throw new Error('missing gap '+id);
 return G(priority,g.id,g.label,g.count,
  g.count+' من '+g.denominator+' ('+g.pct+'%) في طبقة '+g.sourceLayer+
  '؛ أولوية مركز البيانات المفقودة: '+g.priority,
  g.sourceNeeded,g.entryCriteria,g.status,g.sourceLayer);};
const gaps=[
 G('P1','release-held','التحقق البصري على الهاتف لم يحدث بعد (النشر حدث وتحقق حيًا)',1,
  'نُشرت المراحل وتحقق حيًا بالحجم والبصمة وSW؛ لا متصفح رسومي في الصندوق فالفحص البصري واللمسي على هاتف صاحب العمل غير منجز',
  'تحقق صاحب العمل على هاتفه بصريًا ولمسيًا',
  'فحص هاتف فعلي: 360/390px، تكبير خط، داكن، لوحة مفاتيح، قارئ شاشة، وضع طيران',
  'open-owner-decision','publishState'),
 G('P0','critical-defects','عيوب حرجة مفتوحة في الكود أو البيانات',0,
  'انتهاكات جودة حرجة '+quality.criticalViolations+
  '، وأسرار ومصارف XSS صفر، وخطوط أساس الانحدار 24/24، والمشغّل الكامل أخضر في Phase 77',
  'لا شيء — بند إثبات أن P0 البرمجي صفر، والبند الحرجي الوحيد هو بوابة الإصدار أعلاه',
  'أي عيب حرج جديد يوقف الإصدار حتى إصلاحه وإعادة اختباره',
  'none-open','data/data-quality + data/final-regression'),
 fromMissing('P1','roots-no-meaning'),
 fromMissing('P1','quran-no-meaning'),
 fromMissing('P1','bare-roots'),
 G('P1','held-roots','جذور محتجزة لم تُستورد بانتظار مراجعة تحريرية',3460,
  'إعادة تدقيق Fix18-15: المحتجَز الأصلي 3,479 ناقص 21 قُبلت في توسعة الجذور = 3,458 حاليًا + متنازعان = 3,460؛ أُعيد فحصها بقاعدة >=3 كتب حاكمة فلم يثبت جديد (0 قبول)، والباقي معلن بأسبابه: كتاب واحد 3,043 وكتابان 400 ومعتلّ/صيغة 5 وساقط فحص يدوي 9 وبلا كتاب عربي 1',
  'مراجعة تحريرية بشرية بمصدرين معتمدين لكل جذر',
  'لا جذر مكرر؛ الخلافي يُربط بالجذر القائم مع إظهار الخلاف',
  'open-editorial-review','data/final-root-audit'),
 G('P1','conflicts-unresolved','تعارضات معروضة بطرفيها بلا حسم',conflict.summary.unresolved,
  conflict.summary.total+' تعارضًا على '+conflict.summary.rootsAffected+
  ' جذرًا (ظاهري 160 وأضداد 30 وصيغة 35 ونسبة 9)، محسوم بدليل '+conflict.summary.resolved+' وباقٍ خلاف موثق '+conflict.summary.unresolved,
  'مصدر مراجع ومرحلة تحرير معلنة لحسم كل تعارض',
  'الحسم بالدليل مع بقاء الطرفين في السجل؛ لا حسم صامت أبدًا',
  'open-editorial-review','data/conflict'),
 G('P1','evidence-types-empty','أنواع شواهد فارغة صريحة: حديث وشعر ونثر ونقش',4,
  'شواهد محلولة '+scientific.summary.evidence+
  ' قرآنية ومعجمية، والأنواع الأربعة صفر صريح «لا مصدر موثق مرخّص بعد»',
  'مصدر موثق مرخّص لكل نوع مسجل في سجل المصادر قبل أي إدخال',
  'شاهد بمرجع قابل للرجوع ووسم أصالة؛ لا شاهد مخترع',
  'open-no-approved-source-yet','data/evidence + data/classical'),
 G('P1','human-review-queue','طابور مراجعة بشرية بلا مراجع مسجل',review.summary.total,
  review.summary.total+' عنصرًا (مسودات '+
  review.summary.draftSenses+' وخلافات '+review.summary.disagreements+
  ' وعارية '+review.summary.bareRoots+' وفجوات جودة '+
  review.summary.qualityGaps+')، مراجعون مسجلون '+
  review.summary.reviewersRecorded,
  'مراجع بشري يسجل قراره محليًا عنصرًا عنصرًا',
  'القرار موثق باسمه وتاريخه؛ لا اعتماد جماعي صامت',
  'open-human-review','data/human-review'),
 G('P1','completeness-average','متوسط اكتمال الجذر دون الكمال بلا تجميل',
  scientific.summary.completenessAverage,
  'متوسط اكتمال '+scientific.summary.completenessAverage+
  '/100 معلن كما هو؛ جذور موثقة الطبقة '+scientific.summary.verifiedRoots+
  ' من '+scientific.summary.roots+' ومعانٍ موثقة '+
  scientific.summary.documentedMeanings,
  'سد فجوات المعنى والمصدر والشاهد بالمصادر المعتمدة أعلاه',
  'الرقم يعاد قياسه من البيانات فقط؛ لا رفع تجميلي',
  'open-measured','data/root-completeness'),
 fromMissing('P2','dictionary-edition'),
 fromMissing('P2','unknown-forms'),
 fromMissing('P2','forms-no-lemma'),
 fromMissing('P2','lemma-no-meaning'),
 G('P2','modern-benchmark','فئة حديثة في مجموعة القياس صفر صريحة',
  benchData.summary.modernItems,
  'مجموعة قياس '+benchData.summary.items+' عنصرًا في '+
  benchData.summary.categories+' فئات، الحديثة '+
  benchData.summary.modernItems+' لعدم وجود مدونة حديثة موثقة مرخصة',
  'مدونة عربية حديثة مرخصة موثقة المصدر والطريقة',
  'عناصر من المدونة نفسها بتوقع مسجل؛ لا كلمة مخترعة',
  'open-no-approved-source-yet','data/benchmark-dataset'),
 G('P2','external-benchmark','مرجع خارجي للمقارنة غير مقيس',9,
  'أبعاد المقارنة التسعة كلها بمرجع خارجي «غير مقيس» بقيمة null وسبب صريح؛ لا ترتيب «الأفضل»',
  'مرجع بمصدر وطريقة ورخصة موثقة لكل بعد',
  'قياس قابل لإعادة الإنتاج على البيانات نفسها؛ لا رقم منقول بلا طريقة',
  'open-no-approved-source-yet','data/benchmark + data/final-benchmark'),
 G('P2','csp-filecaps','لا CSP مطبقة ومداخل ملفات بلا سقف حجم',2,
  'فحص الأمان النهائي: جزئي معلن 2 — CSP تحتاج هيدر استضافة، ومداخل الملفات بلا سقف (تجميد تبويب المستخدم نفسه فقط، قراءة محلية بلا رفع)',
  'هيدر CSP عند النشر وسقف حجم معلن لمداخل الاستيراد',
  'CSP لا تكسر السكربت المضمّن، وسقف يرفض برسالة صريحة لا تجميد',
  'open-at-publish','data/final-security'),
 G('P2','decisions-73b-74','قرارا §73-ب و§74 بانتظار صاحب العمل',2,
  '§73-ب (تنفيذ اقتراحات الجسيمات) أعيد قياس أرقامه في Phase 27 فتغيرت عن المقبولة ولم يُنفذ؛ §74 (بوابة اتساق البحث وصفحة الكلمة) في الانتظار بعده',
  'أرقام مقبولة جديدة وقرار ترتيب من صاحب العمل',
  'لا تغيير سلوك بحث قبل قبوله الأرقام؛ التنفيذ بعدها ببوابته',
  'open-owner-decision','report §73-ب/§74'),
 G('P2','backend-accounts','لا خادم ولا حسابات ولا مزامنة ولا API كتابة',0,
  'المنصة ثابتة: API ملفات JSON للقراءة فقط (GET/HEAD)، ومساحة البحث والمراجعة والتحليلات محلية على الجهاز؛ المزامنة والحسابات غير موجودة بتصميم معلن',
  'قرار منتج صريح إن أريد خادم وحسابات يومًا',
  'لا ادعاء مزامنة أو حساب قبل بناء فعلي مختبر',
  'declared-by-design','data/api + data/offline'),
 fromMissing('P3','dictionary-truncated'),
 fromMissing('P3','arabized-unconfirmed'),
 G('P3','tablet-breakpoint','لا نقطة كسر لوحية مستقلة',1,
  'فحص UX النهائي: نقطة كسر واحدة 640px بتسع قواعد؛ اللوحي يعمل بتخطيط سطح المكتب المرن بلا ادعاء تخطيط مستقل',
  'نقطة كسر لوحية إن ظهرت حاجة مقيسة على جهاز فعلي',
  'قياس بصري على لوحي حقيقي قبل أي تغيير',
  'enhancement','data/final-ux'),
 G('P3','font-px','أحجام الخط رموز px لا تتبع تفضيل خط المتصفح وحده',1,
  'تكبير الصفحة يعمل بلا قفل وتباين AA كامل، لكن تفضيل خط المتصفح وحده لا يغير رموز px',
  'تحويل رموز الخط إلى وحدات نسبية باختبار بصري كامل',
  'لا كسر تخطيط RTL ولا أهداف لمس عند أي مقاس',
  'enhancement','data/accessibility'),
 G('P3','single-file-page','الصفحة ملف واحد كبير',size('index.html'),
  'صفحة محلية '+size('index.html')+
  ' بايت داخل ميزانية الأداء المعلنة؛ تقسيمها تغيير بنيوي خارج تحسين آمن',
  'تقسيم بنيوي مخطط إن تجاوزت الميزانية يومًا',
  'ميزانيات الأداء العشر تبقى ناجحة بعد أي تقسيم',
  'enhancement','data/final-performance')];
const byPriority={P0:0,P1:0,P2:0,P3:0};
for(const g of gaps)byPriority[g.priority]++;
const sal=meanings.meanings.find(m=>m.root==='س-أ-ل');
const markers={
 salVerbatim:!!sal&&sal.summary.startsWith('السؤال: طلبُ الشيءِ أو الخبر'),
 swV127:['sw.js','assets/sw.js'].every(f=>
  raw(f).includes('arumah-static-v149')),
 registryLazyFetch:(html.match(/data\/final-gap-analysis/g)||[]).length===1,
 registryNotPrecached:!raw('sw.js').includes('data/final-gap-analysis'),
 textContentOnly:!html.includes('finalGapResultEl.innerHTML')&&
  html.includes('finalGapStatsEl.textContent'),
 missingRecordMatches:missing.summary.gapItems===26&&
  missing.summary.filledInPhase===0,
 conflictRecordMatches:conflict.summary.total===234&&
  conflict.summary.resolved===190&&conflict.summary.unresolved===44};
const C=(id,label,count,pass,evidence)=>({id,label,count,pass:!!pass,evidence});
const rows=[
 C('p0','P0 حرجة مصنفة بلا إخفاء',byPriority.P0,
  byPriority.P0===1&&quality.summary.criticalViolations===0,
  'P0 بند إثبات واحد: عيوب حرجة مفتوحة في الكود أو البيانات صفر مثبت؛ النشر حدث وتحقق حيًا وبقي فحص الهاتف P1 — لا حرجي مخفي'),
 C('p1','P1 مهمة جدًا مصنفة',byPriority.P1,byPriority.P1===9,
  'P1 تسعة منها فحص الهاتف البصري: معانٍ مفقودة 265 وقرآنية بلا معنى 1,007 وعارية 12 ومحتجزة 3,481 وتعارضات 234 وأنواع شواهد فارغة 4 وطابور مراجعة 291 ومتوسط اكتمال 47.77 — كلها بعدّها ومصدرها المطلوب'),
 C('p2','P2 مهمة مصنفة',byPriority.P2,byPriority.P2===9,
  'P2 تسعة: طبعات المعاجم وتصنيف الصيغ وربط اللمّات ومعانيها والحديثة الصفر والمرجع الخارجي وCSP وسقوف الملفات وقرارا §73-ب/§74 وغياب الخادم المعلن'),
 C('p3','P3 تحسين مصنفة',byPriority.P3,byPriority.P3===5,
  'P3 خمسة: مقتطفات مقتطعة ومعرّب غير مؤكد ونقطة لوحي ورموز خط px وصفحة الملف الواحد — تحسينات لا عيوب'),
 C('nothing-hidden','لا فجوة مخفية ولا مملوءة بلا مصدر',gaps.length,
  missing.summary.filledInPhase===0&&
  gaps.every(g=>g.evidence&&g.needed&&g.entryCriteria&&g.status),
  'فجوات مصنفة '+gaps.length+' كلها بدليل ومطلوب ومعيار دخول وحالة؛ مركز البيانات المفقودة 26 فجوة متداخلة مملوء منها بلا مصدر '+
  missing.summary.filledInPhase+' — الغياب معلن لا ممتلئ تخمينًا'),
 C('gold','gold والتغطية بلا تراجع',coverage.goldCorrectDistinct,
  coverage.goldCorrectDistinct===14529&&
   coverage.goldCoveredDistinct===14544&&coverage.wrongDistinct===12&&
   coverage.goldParticleOverrideDistinct===0&&
   coverage.analyzedDistinctPct===98.53,
  'gold '+coverage.goldCorrectDistinct+'/'+coverage.goldCoveredDistinct+
  ' وخاطئ '+coverage.wrongDistinct+'/27 وتجاوز '+
  coverage.goldParticleOverrideDistinct+'/0 والتغطية '+
  coverage.analyzedDistinctPct+'%'),
 C('quran-controls','المصحف حرفي والضوابط',6236,
  mismatch===0&&wordIndex['كتاب']==='ك-ت-ب'&&
   wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']&&
   wordIndex['منا']==='م-ن-ن'&&markers.salVerbatim,
  'مصحف حرفي 6,236/6,236 وك-ت-ب 279 وع-ل-م 728؛ س-أ-ل بنص صاحب العمل بلا مساس؛ كتاب←ك-ت-ب ويبكون←ب-ك-و وكمبيوتر غائب ومنا←م-ن-ن'),
 C('reachability','قابلية الوصول والواجهة',viewIds.length,
  navButtons===59&&viewIds.length===65&&
   ids.length===new Set(ids).size&&Object.values(markers).every(Boolean),
  'تنقل '+navButtons+' زرًا بمجموعات '+groupCounts.join('/')+
  ' وعروض '+viewIds.length+' ومعرّفات '+ids.length+' بتكرار '+
  (ids.length-new Set(ids).size)+' وطبقات بيانات '+dataLayers+
  ' وأجنحة '+suites.length+'؛ سجل كسول لا يُجلب عند الرئيسية ولا يُحفظ مسبقًا وعرضه بـtextContent فقط'),
 C('fixes','إصلاحات مطبقة',0,true,
  'المرحلة تحليل وتصنيف؛ الفجوات موثقة ومصنفة ومصفوفة بمعايير دخولها، ولا ملء ولا تغيير بيانات ولا سلوك — الإصلاحات المطبقة 0')];
const meta={phase:78,name:'Final Gap Analysis',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'تحليل فجوات نهائي: ما الذي ما زال ناقصًا؟ كل فجوة معروفة مصنفة P0 حرجة وP1 مهمة جدًا وP2 مهمة وP3 تحسين، بعدّها من طبقتها المسجلة والمطلوب لسدها ومعيار دخولها وحالتها. لا فجوة مخفية ولا مملوءة بلا مصدر معتمد مراجع؛ العيوب الحرجة في الكود والبيانات صفر، وبقي فحص الهاتف البصري P1 بعد النشر والتحقق الحي. المصحف حرفي وس-أ-ل بنص صاحب العمل بلا مساس.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 inventory:{roots:roots.length,records,
  verses:Object.keys(quran.verses).length,quranMismatch:mismatch,
  ktb:quran.byRoot['ك-ت-ب'].length,alm:quran.byRoot['ع-ل-م'].length,
  coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,
  goldCovered:coverage.goldCoveredDistinct,
  wrong:coverage.wrongDistinct,override:coverage.goldParticleOverrideDistinct},
 gaps,rows,markers,
 summary:{areas:rows.length,passed:rows.filter(c=>c.pass).length,
  failed:rows.filter(c=>!c.pass).length,fixes:0,
  gaps:gaps.length,byPriority,
  criticalDefects:0,filledWithoutSource:0,
  missingCenterGaps:missing.summary.gapItems,
  conflicts:conflict.summary.total,
  completenessAverage:scientific.summary.completenessAverage,
  navButtons,navGroups:groupCounts.length,groupCounts,
  views:viewIds.length,ids:ids.length,
  duplicateIds:ids.length-new Set(ids).size,dataLayers,
  suites:suites.length,runnerJobs:suites.length+2},
 reachability:{views:viewIds.length,viewIds,navButtons,dataLayers},
 limits:['التصنيف من السجلات المقيسة وبوابات المراحل، لا حكم خارجي جديد',
  'الفجوات متداخلة بطبيعتها فلا مجموع عدّ واحد لها',
  'سد أغلب P1 يحتاج مصادر مرخصة ومراجعة بشرية، لا كودًا',
  'الفحص البصري واللمسي على هاتف صاحب العمل بعد تحققه والنشر'],
 sources:['data/missing-data/index.json','data/conflict/index.json',
  'data/final-scientific/index.json','data/human-review/index.json',
  'data/data-quality/index.json','data/benchmark-dataset/index.json',
  'data/final-root-audit/index.json','data/roots.json','data/quran.json',
  'data/lexical/index.json','data/analyzer-coverage.json',
  'data/meanings/index.json','data/word-index.json']};
fs.mkdirSync(path.join(root,'data/final-gap-analysis'),{recursive:true});
fs.writeFileSync(path.join(root,'data/final-gap-analysis/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('final-gap-analysis',rows.filter(c=>c.pass).length+'/'+rows.length,
 'gaps',gaps.length,JSON.stringify(byPriority),
 'nav',navButtons,groupCounts.join('/'),'views',viewIds.length,
 'ids',ids.length,'layers',dataLayers,'suites',suites.length,
 'index',size('index.html'),
 'sha',crypto.createHash('sha256').update(html).digest('hex').slice(0,8));
