/* Phase 63 — Automated Testing: جرد أجنحة الاختبار مصنفًا بأنواع
   الماستر، ومشغّل موحّد محلي بأسلوب CI مع كشف التذبذب بإعادة
   التشغيل؛ الجرد مقيس من ملفات الأجنحة نفسها، ونتائج التشغيل
   الفعلية في أدلة البوابة لا مدّعاة هنا. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||records!==30215||
 coverage.analyzedDistinctPct!==98.54||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544||
 coverage.wrongDistinct!==12||coverage.goldParticleOverrideDistinct!==0)
 throw new Error('baseline differs');
const CATS={
 unit:{label:'وحدة',method:'منطق محرك أو طبقة واحدة بإعادة حساب مستقلة'},
 integration:{label:'تكامل',method:'طبقات متصلة ببعضها وجرد واجهة وبيانات'},
 api:{label:'واجهة برمجية',method:'كتالوج API الثابت ومساراته بلا خادم'},
 database:{label:'قاعدة بيانات',method:'سلامة البيانات والعلاقات والنسخ والأيتام'},
 search:{label:'بحث',method:'أسطح البحث والمحلل والاسترجاع بعدّ دقيق'},
 e2e:{label:'رحلة كاملة بنيوية',method:'بنية الواجهة والعروض من الكود — بلا متصفح رسومي، فلا ادعاء E2E متصفح'},
 accessibility:{label:'إمكانية وصول',method:'تباين وتركيز وعنونة وRTL وجوال مقيسة بنيويًا'},
 performance:{label:'أداء',method:'ميزانيات حجم وتوقيت Node وتوسع محاكى'},
 security:{label:'أمن',method:'حقن وأسرار وحالات عدائية ومنع اختراع'}};
const MAP={
 'test-academic-export':'integration','test-accessibility':'accessibility',
 'test-admin-center':'integration','test-advanced-search':'search',
 'test-adversarial':'security','test-analytics':'integration',
 'test-analyzer':'search','test-analyzer-coverage':'search',
 'test-anti-hallucination':'security','test-api':'api',
 'test-automated-testing':'integration','test-backup-restore':'database',
 'test-benchmark':'performance','test-benchmark-dataset':'database',
 'test-classical':'database','test-compare':'search',
 'test-conflict':'database','test-corpus':'database',
 'test-cross-dictionary':'database','test-dashboard':'integration',
 'test-data-lineage':'database','test-data-quality':'database',
 'test-data-repair':'database','test-derivation':'unit',
 'test-design-system':'e2e','test-diacritization':'unit',
 'test-dictionary':'database','test-evidence':'database',
 'test-evolution':'database','test-generator':'unit',
 'test-grounded-assistant':'security','test-human-review':'database',
 'test-import':'security','test-knowledge-graph':'database','test-literature-grammar':'database',
 'test-meanings':'database','test-missing-data':'database',
 'test-mobile':'accessibility','test-morphology':'unit',
 'test-nlp':'unit','test-offline':'integration',
 'test-patterns':'unit','test-performance':'performance',
 'test-query-builder':'search','test-quoted-meanings':'database',
 'test-research-workspace':'integration','test-root-completeness':'database',
 'test-regression':'integration','test-system-test':'e2e','test-final-rebuild':'integration','test-final-root-audit':'integration','test-final-code-audit':'integration','test-code-cleanup':'integration','test-documentation':'integration','test-final-security':'security','test-final-performance':'performance','test-final-ux':'accessibility','test-final-scientific':'integration','test-final-ai':'integration','test-final-benchmark':'performance','test-final-regression':'integration','test-final-gap-analysis':'integration','test-final-completeness':'integration','test-final-gate':'integration',
 'test-root-finder':'search','test-rtl':'accessibility',
 'test-scalability':'performance','test-security':'security',
 'test-semantic':'database','test-sentence-analyzer':'search',
 'test-sentence-search':'search','test-syntax':'unit',
 'test-ux-ui':'e2e','test-verification':'database',
 'test-versioned-data':'database','test-weights':'unit',
 'test-word-finder':'search','test-word-page':'e2e',
 'test-zero-result':'search','test-public-about':'e2e','test-public-stages':'e2e'};
const files=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
const suites=files.map(f=>{
 const name=f.replace(/\.mjs$/,''),text=raw('scripts/'+f);
 if(!MAP[name])throw new Error('unclassified suite '+name);
 return {name,file:'scripts/'+f,category:MAP[name],
  bytes:Buffer.byteLength(text),
  sha256:crypto.createHash('sha256').update(text).digest('hex'),
  staticCheckCalls:(text.match(/\bcheck\s*\(/g)||[]).length,
  special:name==='test-analyzer-coverage'
   ?'يُشغَّل بـ--json إلى مجلد البوابات فقط حتى لا يكتب في data':null};});
const categories=Object.entries(CATS).map(([id,c])=>({id,...c,
 suites:suites.filter(s=>s.category===id).length,
 names:suites.filter(s=>s.category===id).map(s=>s.name)}));
if(categories.some(c=>!c.suites))throw new Error('empty category');
const meta={phase:63,name:'Automated Testing',builtAt:new Date().toISOString(),
 declaration:'مشغّل واحد محلي يشغّل كل الأجنحة والمدقق والتغطية الرسمية بترتيب حتمي، ويعيد تشغيل الفاشل مرة لكشف التذبذب، ويكتب تقرير JSON — بلا خادم CI ولا حساب ولا إرسال؛ رحلة E2E بنيوية من الكود لتعذر المتصفح الرسومي في الصندوق.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 inventory:{roots:roots.length,records,verses:Object.keys(quran.verses).length,
  quranMismatch:mismatch,ktb:279,alm:728,coveragePct:98.54,
  goldCorrect:14529,goldCovered:14544,wrong:12,override:0},
 runner:{file:'scripts/run-all-tests.mjs',
  command:'node scripts/run-all-tests.mjs --json <مسار التقرير>',
  order:'الأجنحة أبجديًا ثم المدقق ثم التغطية الرسمية أخيرًا',
  coverageRule:'التغطية بـ--json إلى مسار التقرير فقط، لا كتابة في data',
  flakyRule:'كل جناح فاشل يعاد مرة واحدة؛ نجاحه في الإعادة يوسم متذبذبًا ولا يخفي الفشل الأول',
  timeoutMsPerSuite:600000,exitCode:'صفر فقط إن خضرّ الكل بلا تذبذب'},
 summary:{suites:suites.length,categories:categories.length,
  staticCheckCalls:suites.reduce((s,x)=>s+x.staticCheckCalls,0),
  suiteBytes:suites.reduce((s,x)=>s+x.bytes,0),
  extraRunners:2},
 categories,suites,
 limits:['لا خادم CI خارجي — التشغيل محلي بأمر واحد وتقرير JSON',
  'E2E بنيوي من الكود والبيانات، لا متصفح رسومي في الصندوق',
  'عدّ check الثابت تقريبي بنيوي؛ العدد الفعلي من مخرجات التشغيل',
  'كشف التذبذب بإعادة واحدة للفاشل، لا إحصاء طويل الأمد']};
fs.mkdirSync(path.join(root,'data/automated-testing'),{recursive:true});
fs.writeFileSync(path.join(root,'data/automated-testing/index.json'),
 JSON.stringify({meta},null,1));
console.log('automated-testing suites',suites.length,'categories',
 categories.length,'staticCheckCalls',meta.summary.staticCheckCalls);
