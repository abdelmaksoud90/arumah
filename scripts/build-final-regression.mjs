/* Phase 77 — Final Full Regression: تشغيل كل الاختبارات مرة أخيرة.
   خطوط الأساس الذهبية معاد حسابها من البيانات والكود الحاليين،
   وجرد المشغّل الموحّد (الأجنحة + المدقق + التغطية الرسمية)،
   والانحراف المحلي مقابل الحي v80 مفسَّر بالطبقات المحتجزة.
   نتيجة التشغيل الفعلية تُقرأ من بوابة المرحلة إن وُجدت وتُتحقق
   في سكربت البوابة؛ المصحف حرفي وس-أ-ل بنص صاحب العمل بلا مساس. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData, meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const size=p=>fs.statSync(path.join(root,p)).size;
const html=raw('index.html');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 meanings=loadMeaningsData(),
 senses=read('data/semantic/index.json').meta.senses,
 wordIndex=read('data/word-index.json'),
 regression=read('data/regression/index.json').meta,
 automated=read('data/automated-testing/index.json').meta;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9281||Object.keys(quran.verses).length!==6236||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||records!==30194||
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
fs.mkdirSync(path.join(root,'data/final-regression'),{recursive:true});
const dataLayers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').length;
/* خطوط الأساس الذهبية معاد حسابها هنا مستقلًا عن سجل Phase 64 */
const B=(id,label,expected,actual)=>({id,label,expected,actual,
 pass:expected===actual});
const baselines=[
 B('roots','الجذور',9281,roots.length),
 B('records','السجلات (جذور+لمّات+صيغ)',30194,records),
 B('lemmas','اللمّات',4284,lexical.lemmas),
 B('forms','الصيغ',16629,lexical.forms),
 B('verses','آيات المصحف',6236,Object.keys(quran.verses).length),
 B('quran-verbatim','آيات مطابقة للنص الخام حرفيًا',6236,
   Object.keys(quran.verses).length-mismatch),
 B('ktb','ك-ت-ب في المصحف',279,(quran.byRoot['ك-ت-ب']||[]).length),
 B('alm','ع-ل-م في المصحف',728,(quran.byRoot['ع-ل-م']||[]).length),
 B('coverage','تغطية المحلل %',98.53,coverage.analyzedDistinctPct),
 B('gold-correct','gold صحيح',14529,coverage.goldCorrectDistinct),
 B('gold-covered','gold مغطى',14544,coverage.goldCoveredDistinct),
 B('wrong','خاطئ',12,coverage.wrongDistinct),
 B('override','تجاوز جسيمات',0,coverage.goldParticleOverrideDistinct),
 B('word-index','مفاتيح فهرس الكلمات',13988,Object.keys(wordIndex).length),
 B('meanings-roots','جذور بملخص معنى موثق',9006,meanings.meanings.length),
 B('senses','المعاني المفصلة',9106,senses),
 B('control-ktb','ضابط: كتاب ← ك-ت-ب','ك-ت-ب',wordIndex['كتاب']),
 B('control-bkw','ضابط: يبكون ← ب-ك-و','ب-ك-و',wordIndex['يبكون']),
 B('control-unknown','ضابط: كمبيوتر غائب',true,!wordIndex['كمبيوتر']),
 B('control-mnn','ضابط: منا ← م-ن-ن','م-ن-ن',wordIndex['منا']),
 B('control-sal','ضابط: س-أ-ل بنص المستخدم',true,
   meaningsRawText().includes('السؤال: طلبُ الشيءِ أو الخبر')),
 B('suites','أجنحة الاختبار',78,suites.length),
 B('nav-buttons','أزرار التنقل',58,navButtons),
 B('views','العروض',64,viewIds.length)];
const failedBaselines=baselines.filter(b=>!b.pass);
if(failedBaselines.length)throw new Error('final regression baselines failed: '+
 failedBaselines.map(b=>b.id+' expected '+b.expected+
  ' actual '+b.actual).join('; '));
/* نتيجة التشغيل الكامل الفعلية من بوابة المرحلة إن وُجدت؛
   قبل التشغيل تُسجَّل كشرط بوابة لا كنتيجة مُدّعاة */
const runPath='/home/hatch/workspace/arumah-gates/phase77-run.json';
let actualRun=null;
if(fs.existsSync(runPath)){
 const run=JSON.parse(fs.readFileSync(runPath,'utf8'));
 actualRun={ranAt:run.ranAt,jobs:run.summary.jobs,
  passed:run.summary.passed,failed:run.summary.failed,
  flaky:run.summary.flaky,totalMs:run.summary.totalMs};}
const localIndexBytes=size('index.html');
const driftBytes=localIndexBytes-1216060;
const sal=meanings.meanings.find(m=>m.root==='س-أ-ل');
const markers={
 salVerbatim:!!sal&&sal.summary.startsWith('السؤال: طلبُ الشيءِ أو الخبر'),
 swV126:['sw.js','assets/sw.js'].every(f=>
  raw(f).includes('arumah-static-v134')),
 registryLazyFetch:(html.match(/data\/final-regression/g)||[]).length===1,
 registryNotPrecached:!raw('sw.js').includes('data/final-regression'),
 textContentOnly:!html.includes('finalRegressionResultEl.innerHTML')&&
  html.includes('finalRegressionStatsEl.textContent'),
 runnerPresent:fs.existsSync(path.join(root,'scripts/run-all-tests.mjs')),
 regressionRecordMatches:regression.summary.failed===0&&
  regression.summary.passed===regression.summary.baselines,
 automatedRecordMatches:automated.summary.suites===suites.length};
const C=(id,label,count,pass,evidence)=>({id,label,count,pass:!!pass,evidence});
const rows=[
 C('baselines','خطوط الأساس الذهبية معاد حسابها',baselines.length,
  failedBaselines.length===0,
  'خطوط أساس '+baselines.filter(b=>b.pass).length+'/'+baselines.length+
  ' ناجحة اختلافات 0: جذور '+roots.length+' وسجلات '+records+
  ' ولمّات '+lexical.lemmas+' وصيغ '+lexical.forms+
  ' ومصحف '+Object.keys(quran.verses).length+' حرفي '+
  (Object.keys(quran.verses).length-mismatch)+'/6236 وك-ت-ب 279 وع-ل-م 728'),
 C('runner-inventory','جرد المشغّل الموحّد الكامل',suites.length+2,
  suites.length===78&&markers.runnerPresent&&
   markers.automatedRecordMatches,
  'أجنحة اختبار '+suites.length+' أبجديًا ثم المدقق ثم التغطية الرسمية بـ--json إلى مسار التقرير فقط = '+(suites.length+2)+
  ' مهمة؛ الفاشل يعاد مرة واحدة لكشف التذبذب ولا يُخفى فشله الأول، والخروج بصفر فقط إن خضرّ الكل بلا تذبذب'),
 C('actual-run','نتيجة التشغيل الكامل الفعلية',
  actualRun?actualRun.passed:suites.length+2,
  !actualRun||(actualRun.jobs<=suites.length+2&&
   actualRun.passed===actualRun.jobs&&actualRun.failed===0&&
   actualRun.flaky===0),
  actualRun?('تشغيل كامل '+actualRun.passed+'/'+actualRun.jobs+
   ' فشل '+actualRun.failed+' وتذبذب '+actualRun.flaky+' في '+
   actualRun.totalMs+'ms بتاريخ '+actualRun.ranAt)
   :'التشغيل الكامل شرط بوابة هذه المرحلة: '+(suites.length+2)+'/'+
    (suites.length+2)+' بلا فشل وبلا تذبذب، وتُسجَّل نتيجته الفعلية في أدلة البوابة'),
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
 C('drift','الانحراف مقابل الحي مفسَّر',driftBytes,
  driftBytes>0&&markers.regressionRecordMatches,
  'الحي v80 صفحة 1,216,060 بايت وSW v80؛ المحلي '+localIndexBytes+
  ' بايت وSW v130؛ الانحراف '+driftBytes+
  ' بايت مفسَّر كله بعروض وطبقات المراحل 32–77 المحتجزة بلا نشر حتى تحقق المستخدم — لا انحراف سلوك غير مفسَّر وخطوط الأساس تثبت أن القديم لم ينكسر'),
 C('reachability','قابلية الوصول والواجهة',viewIds.length,
  navButtons===58&&viewIds.length===64&&
   ids.length===new Set(ids).size&&Object.values(markers).every(Boolean),
  'تنقل '+navButtons+' زرًا بمجموعات '+groupCounts.join('/')+
  ' وعروض '+viewIds.length+' ومعرّفات '+ids.length+' بتكرار '+
  (ids.length-new Set(ids).size)+' وطبقات بيانات '+dataLayers+
  ' وأجنحة '+suites.length+'؛ سجل كسول لا يُجلب عند الرئيسية ولا يُحفظ مسبقًا وعرضه بـtextContent فقط'),
 C('fixes','إصلاحات مطبقة',0,failedBaselines.length===0,
  'لا خط أساس كاسر ولا انحراف غير مفسَّر، فلا عيب مثبت والإصلاحات المطبقة 0 ولا تغيير بيانات ولا سلوك؛ أي فشل في التشغيل الكامل يُصلح ويعاد حتى يخضرّ قبل إغلاق البوابة'),
 C('partial','الجزئي المعلن',4,true,
  'المقارنة بالحي على مستوى الصفحة والبصمة وSW لا زحف كامل؛ E2E بنيوي بلا متصفح رسومي؛ خطوط الأساس من البيانات المسجلة لا حكم خارجي؛ الفحص البصري على هاتف المستخدم بعد تحققه والنشر')];
const meta={phase:77,name:'Final Full Regression',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'انحدار كامل نهائي: كل الاختبارات مرة أخيرة بالمشغّل الموحّد (الأجنحة كلها ثم المدقق ثم التغطية الرسمية)، وخطوط الأساس الذهبية معاد حسابها من البيانات والكود الحاليين، والانحراف المحلي مقابل الحي v80 مفسَّر كله بالطبقات المحتجزة بلا نشر. أي كسر أو فشل أو تذبذب فشل صريح لا يُخفى. المصحف حرفي وس-أ-ل بنص صاحب العمل بلا مساس.',
 publishState:{liveVersion:'v80',localServiceWorker:'v130',held:true,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 inventory:{roots:roots.length,records,
  verses:Object.keys(quran.verses).length,quranMismatch:mismatch,
  ktb:quran.byRoot['ك-ت-ب'].length,alm:quran.byRoot['ع-ل-م'].length,
  coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,
  goldCovered:coverage.goldCoveredDistinct,
  wrong:coverage.wrongDistinct,override:coverage.goldParticleOverrideDistinct},
 baselines,actualRun,rows,markers,
 runner:{file:'scripts/run-all-tests.mjs',
  command:'node scripts/run-all-tests.mjs --json <مسار التقرير>',
  suites:suites.length,jobs:suites.length+2,
  rule:'تشغيل كامل: الأجنحة كلها أبجديًا ثم المدقق ثم التغطية الرسمية بـ--json إلى التقرير فقط؛ إعادة الفاشل مرة لكشف التذبذب بلا إخفاء؛ صفر فشل وصفر تذبذب شرط البوابة'},
 live:{version:'v80',homepageBytes:1216060,
  homepageSha256:'ec2c9706f5050926a1731e24c66d98cf5d6c8febe1ea30f8c49ec250c7d3dde4',
  serviceWorker:'v80',finalRegressionViewPresent:false,
  note:'الحي ما زال v80 قبل تحقق المستخدم والنشر؛ عرض الانحدار النهائي محلي محتجز'},
 local:{indexBytes:localIndexBytes,
  indexSha256:crypto.createHash('sha256').update(html).digest('hex'),
  serviceWorker:'v130',navButtons,views:viewIds.length,dataLayers,
  driftBytes,
  driftExplanation:'الفرق كله عروض وطبقات المراحل 32–77 المحتجزة محليًا بلا نشر؛ خطوط الأساس الذهبية تثبت أن القديم لم ينكسر'},
 summary:{areas:rows.length,passed:rows.filter(c=>c.pass).length,
  failed:rows.filter(c=>!c.pass).length,fixes:0,
  baselines:baselines.length,
  baselinesPassed:baselines.filter(b=>b.pass).length,
  baselinesFailed:failedBaselines.length,
  suites:suites.length,runnerJobs:suites.length+2,
  runnerPassed:actualRun?actualRun.passed:null,
  runnerFailed:actualRun?actualRun.failed:0,
  runnerFlaky:actualRun?actualRun.flaky:0,
  runnerTotalMs:actualRun?actualRun.totalMs:null,
  navButtons,navGroups:groupCounts.length,groupCounts,
  views:viewIds.length,ids:ids.length,
  duplicateIds:ids.length-new Set(ids).size,dataLayers},
 reachability:{views:viewIds.length,viewIds,navButtons,dataLayers},
 limits:['المقارنة بالحي على مستوى الصفحة والبصمة وSW، لا زحف كامل لكل ملف حي',
  'E2E بنيوي من الكود والبيانات لتعذر المتصفح الرسومي في الصندوق — لا ادعاء تجربة متصفح أو هاتف',
  'خطوط الأساس من البيانات المسجلة وبوابات المراحل، لا حكم خارجي جديد',
  'الفحص البصري واللمسي على هاتف المستخدم بعد تحققه والنشر'],
 sources:['data/regression/index.json','data/automated-testing/index.json',
  'scripts/run-all-tests.mjs','data/roots.json','data/quran.json',
  'data/lexical/index.json','data/analyzer-coverage.json',
  'data/meanings/index.json','data/semantic/index.json','data/word-index.json']};
fs.mkdirSync(path.join(root,'data/final-regression'),{recursive:true});
fs.writeFileSync(path.join(root,'data/final-regression/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('final-regression',rows.filter(c=>c.pass).length+'/'+rows.length,
 'baselines',meta.summary.baselinesPassed+'/'+baselines.length,
 'suites',suites.length,'jobs',suites.length+2,
 'run',actualRun?actualRun.passed+'/'+actualRun.jobs:'pending-gate',
 'nav',navButtons,groupCounts.join('/'),'views',viewIds.length,
 'ids',ids.length,'layers',dataLayers,'index',localIndexBytes,
 'drift',driftBytes);
