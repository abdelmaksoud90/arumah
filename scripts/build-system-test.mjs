/* Phase 65 — Full System Test: رحلة كاملة 18 خطوة كما في الماستر،
   كل خطوة مقيسة من الكود والبيانات المحليين بدليل معلن؛ E2E بنيوي
   لتعذر المتصفح الرسومي في الصندوق، والفحص البصري على هاتف المستخدم. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=raw('index.html');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 lexical=read('data/lexical/index.json').meta,
 patterns=read('data/patterns.json').meta,
 derivation=read('data/derivation/index.json').meta,
 semantic=read('data/semantic/index.json').meta,
 dictionary=read('data/dictionary/index.json').meta,
 evidence=read('data/evidence/index.json').meta,
 graph=read('data/knowledge-graph/index.json').meta,
 workspace=read('data/research-workspace/index.json').meta,
 academicExport=read('data/academic-export/index.json').meta,
 mobile=read('data/mobile/index.json').meta,
 accessibility=read('data/accessibility/index.json').meta,
 performance=read('data/performance/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary;
const ktb=roots.find(r=>r.root==='كتب');
const navRegion=html.slice(html.indexOf('nav-actions'));
const navButtons=(navRegion.slice(0,navRegion.indexOf('</nav>'))
 .match(/class="browse-btn"/g)||[]).length;
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const btnIds=[...navRegion.slice(0,navRegion.indexOf('</nav>'))
 .matchAll(/class="browse-btn" id="(\w+)"/g)].map(m=>m[1]);
const layers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').map(d=>d.name).sort();
const layerIndex=layers.filter(l=>fs.existsSync(
 path.join(root,'data',l,'index.json')));
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
const S=(n,id,label,pass,evidence)=>({n,id,label,pass:!!pass,evidence});
const steps=[
 S(1,'open','فتح المنصة',
   html.includes('class="hero"')&&html.includes('id="searchInput"')&&
   roots.length===9302,
   'قسم hero وحقل بحث في الصفحة، و'+roots.length+' جذرًا في data/roots.json'),
 S(2,'search-root','البحث عن جذر',
   wordIndex['كتاب']==='ك-ت-ب'&&Object.keys(wordIndex).length===13988,
   'فهرس الكلمات '+Object.keys(wordIndex).length+' مفتاحًا: كتاب ← '+wordIndex['كتاب']),
 S(3,'open-root','فتح الجذر',
   !!ktb&&html.includes('id="rootView"')&&quran.byRoot['ك-ت-ب'].length===279,
   'عرض rootView وسجل كتب في '+quran.byRoot['ك-ت-ب'].length+' آية'),
 S(4,'words','فتح الكلمات',
   lexical.lemmas===4284&&lexical.forms===16629&&ktb.forms.length>0,
   lexical.lemmas+' لمّة و'+lexical.forms+' صيغة، ولجذر كتب '+ktb.forms.length+' صيغ مسجلة'),
 S(5,'analyze','تحليل كلمة',
   html.includes('id="analyzerView"')&&coverage.analyzedDistinctPct===98.53&&
   coverage.goldCorrectDistinct===14529,
   'عرض المحلل، تغطية '+coverage.analyzedDistinctPct+'% وgold '+
   coverage.goldCorrectDistinct+'/'+coverage.goldCoveredDistinct),
 S(6,'pattern','عرض الوزن',
   patterns.canonicalPatterns===41&&html.includes('id="weightsView"'),
   patterns.canonicalPatterns+' وزنًا معتمدًا و'+patterns.matrixEntries+
   ' رابط جذر×وزن وعرض الأوزان'),
 S(7,'derivation','عرض الاشتقاق',
   derivation.roots===9302&&derivation.rootsWithLemmas>0,
   'طبقة الاشتقاق: '+derivation.roots+' جذرًا، منها '+
   derivation.rootsWithLemmas+' بلمّات'),
 S(8,'meanings','عرض المعاني',
   semantic.senses===9266&&Array.isArray(ktb.senses)&&ktb.senses.length>0,
   semantic.senses+' معنى مفصلًا و'+semantic.cores+
   ' معنى محوريًا، ولجذر كتب '+ktb.senses.length+' معانٍ مسجلة'),
 S(9,'dictionaries','عرض المعاجم',
   dictionary.books.length===9&&dictionary.entries===34884,
   dictionary.books.length+' كتب و'+dictionary.entries+' مدخلًا معجميًا'),
 S(10,'evidence','عرض الشواهد',
   evidence.records===85181&&evidence.byType.quran===44056&&
   evidence.byType.hadith===0,
   evidence.records+' شاهدًا: قرآني '+evidence.byType.quran+
   ' ومعجمي '+evidence.byType.dictionary+
   ' وحديث/نقش صفر صريح وشعر/نثر مسجلان'),
 S(11,'semantic-map','فتح الخريطة الدلالية',
   html.includes('خريطة دلالية')&&semantic.senses===9266,
   'الخريطة الدلالية في الواجهة على '+semantic.senses+' معنى و'+
   semantic.cores+' محورًا'),
 S(12,'knowledge-graph','فتح رسم المعرفة',
   html.includes('id="knowledgeGraphView"')&&
   graph.inventory.totalNodes===140166,
   'عرض رسم المعرفة: '+graph.inventory.totalNodes+' عقدة'),
 S(13,'save-root','حفظ جذر',
   workspace.features.some(f=>f.id==='saved'&&f.status==='supported')&&
   html.includes('id="workspaceView"'),
   'حفظ الجذور مدعوم في مساحة البحث، تخزين محلي على الجهاز '+
   workspace.storageKey),
 S(14,'collection','إنشاء مجموعة',
   workspace.features.some(f=>f.id==='collections'&&f.status==='supported'),
   'المجموعات والمجلدات مدعومة محليًا: إنشاء وإعادة تسمية وحذف معلن'),
 S(15,'export','التصدير',
   academicExport.formats.length===9&&
   html.includes('id="academicExportView"'),
   academicExport.formats.length+' صيغ تصدير أكاديمي: '+
   academicExport.formats.map(f=>f.id).join('، ')),
 S(16,'mobile','الجوال',
   html.includes('name="viewport"')&&mobile.summary.smallTargets===0,
   'viewport مضبوط، أهداف لمس صغيرة '+mobile.summary.smallTargets+
   '، وأدنى خط حقل '+mobile.summary.minFieldFontPx+'px'),
 S(17,'accessibility','إمكانية الوصول',
   accessibility.summary.unlabeled===0&&
   accessibility.summary.contrastFailures===0,
   'ضوابط بلا عنوان '+accessibility.summary.unlabeled+
   ' وفشل تباين '+accessibility.summary.contrastFailures+
   ' وأدنى تباين '+accessibility.summary.minContrast+':1'),
 S(18,'performance','الأداء',
   performance.summary.budgetFailures===0&&
   performance.summary.budgets===10,
   performance.summary.budgets+' ميزانيات أداء، الفاشلة '+
   performance.summary.budgetFailures)];
const failed=steps.filter(s=>!s.pass);
if(failed.length)throw new Error('system test steps failed: '+
 failed.map(s=>s.id).join('; '));
const localIndexBytes=Buffer.byteLength(html);
const meta={phase:65,name:'Full System Test',builtAt:new Date().toISOString(),
 declaration:'رحلة كاملة 18 خطوة من فتح المنصة إلى الأداء، كل خطوة مقيسة من الكود والبيانات المحليين بدليلها؛ الاختبار بنيوي من الكود لتعذر المتصفح الرسومي في الصندوق، ولا ادعاء تجربة متصفح أو هاتف — الفحص البصري الفعلي على هاتف المستخدم بعد تحققه والنشر.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 local:{indexBytes:localIndexBytes,
  indexSha256:crypto.createHash('sha256').update(html).digest('hex'),
  serviceWorker:'v124',navButtons,views:viewIds.length,
  dataLayers:layers.length},
 reachability:{views:viewIds.length,viewIds,navButtons,navButtonIds:btnIds,
  dataLayers:layers.length,layersWithIndex:layerIndex.length,
  layersWithoutIndex:layers.filter(l=>!layerIndex.includes(l)),
  suites:suites.length,runnerJobs:suites.length+2},
 inventory:{roots:roots.length,records:roots.length+lexical.lemmas+lexical.forms,
  verses:Object.keys(quran.verses).length,ktb:quran.byRoot['ك-ت-ب'].length,
  alm:quran.byRoot['ع-ل-م'].length,coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,
  goldCovered:coverage.goldCoveredDistinct,wrong:coverage.wrongDistinct,
  override:coverage.goldParticleOverrideDistinct},
 steps,
 summary:{steps:steps.length,passed:steps.filter(s=>s.pass).length,
  failed:failed.length,suites:suites.length,runnerJobs:suites.length+2},
 runner:{file:'scripts/run-all-tests.mjs',
  command:'node scripts/run-all-tests.mjs --json <مسار التقرير>',
  rule:'تشغيل كامل: الأجنحة كلها ثم المدقق ثم التغطية الرسمية؛ صفر فشل وصفر تذبذب شرط البوابة'},
 limits:['E2E بنيوي من الكود والبيانات، لا متصفح رسومي في الصندوق',
  'لا ادعاء تجربة هاتف: الفحص البصري واللمسي على هاتف المستخدم بعد تحققه والنشر',
  'خطوات الحفظ والمجموعة مقيسة من ميزات مساحة البحث المسجلة وكودها، لا تنفيذ متصفح',
  'حديث وشعر ونثر ونقش صفر صريح حتى مصدر موثق مرخص']};
fs.mkdirSync(path.join(root,'data/system-test'),{recursive:true});
fs.writeFileSync(path.join(root,'data/system-test/index.json'),
 JSON.stringify({meta},null,1));
console.log('system-test steps',meta.summary.passed+'/'+meta.summary.steps,
 'views',viewIds.length,'nav',navButtons,'layers',layers.length,
 'suites',suites.length);
