/* Phase 64 — Regression Testing: خطوط أساس ذهبية مقيسة من البيانات
   والكود المحليين مقابل الحي v80 وبوابات المراحل؛ كل ميزة جديدة
   يجب ألا تكسر القديمة، وأي انحراف غير مفسَّر فشل معلن. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData, meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 meanings=loadMeaningsData(),
 wordIndex=read('data/word-index.json'),
 html=raw('index.html');
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
const meaningsRoots=meanings.meanings.length;
const senses=read('data/semantic/index.json').meta.senses;
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
const navRegion=html.slice(html.indexOf('nav-actions'));
const navButtons=(navRegion.slice(0,navRegion.indexOf('</nav>'))
 .match(/class="browse-btn"/g)||[]).length;
const views=(html.match(/<section[^>]*\bid="\w+View"/g)||[]).length;
const layers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').length;
const B=(id,label,expected,actual)=>({id,label,expected,actual,
 pass:expected===actual});
const baselines=[
 B('roots','الجذور',9302,roots.length),
 B('records','السجلات (جذور+لمّات+صيغ)',30215,records),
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
 B('meanings-roots','جذور بملخص معنى موثق',9166,meaningsRoots),
 B('senses','المعاني المفصلة',9266,senses),
 B('control-ktb','ضابط: كتاب ← ك-ت-ب','ك-ت-ب',wordIndex['كتاب']),
 B('control-bkw','ضابط: يبكون ← ب-ك-و','ب-ك-و',wordIndex['يبكون']),
 B('control-unknown','ضابط: كمبيوتر غائب',true,!wordIndex['كمبيوتر']),
 B('control-sal','ضابط: س-أ-ل بنص المستخدم',true,
   meaningsRawText().includes('السؤال: طلبُ الشيءِ أو الخبر')),
 B('suites','أجنحة الاختبار',79,suites.length),
 B('nav-buttons','أزرار التنقل',59,navButtons),
 B('views','العروض',65,views)];
const failed=baselines.filter(b=>!b.pass);
if(failed.length)throw new Error('regression baselines failed: '+
 failed.map(b=>b.id+' expected '+b.expected+' actual '+b.actual).join('; '));
const localIndexBytes=Buffer.byteLength(html);
const meta={phase:64,name:'Regression Testing',builtAt:new Date().toISOString(),
 declaration:'خطوط أساس ذهبية مقيسة من البيانات والكود المحليين مقابل الحي v80: كل ميزة جديدة يجب ألا تكسر القديمة، والانحراف الوحيد المعلن هو طبقات المراحل 32–77 المحتجزة بلا نشر حتى تحقق المستخدم؛ أي كسر في خط أساس فشل صريح لا يُخفى.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 live:{version:'v80',homepageBytes:1216060,
  homepageSha256:'ec2c9706f5050926a1731e24c66d98cf5d6c8febe1ea30f8c49ec250c7d3dde4',
  serviceWorker:'v80',regressionViewPresent:false,
  measuredAt:'2026-12-14',note:'قيس الحي مباشرة: الصفحة وبصمتها وSW وعرض الانحدار غائب حيًا كما هو متوقع قبل النشر'},
 local:{indexBytes:localIndexBytes,
  indexSha256:crypto.createHash('sha256').update(html).digest('hex'),
  serviceWorker:'v124',navButtons,views,dataLayers:layers,
  driftBytes:localIndexBytes-1216060,
  driftExplanation:'الفرق كله عروض وطبقات المراحل 32–77 المحتجزة محليًا بلا نشر؛ خطوط الأساس الذهبية أدناه تثبت أن القديم لم ينكسر'},
 inventory:{roots:roots.length,records,verses:Object.keys(quran.verses).length,
  quranMismatch:mismatch,ktb:279,alm:728,coveragePct:98.53,
  goldCorrect:14529,goldCovered:14544,wrong:12,override:0},
 baselines,
 summary:{baselines:baselines.length,
  passed:baselines.filter(b=>b.pass).length,failed:failed.length,
  suites:suites.length,runnerJobs:suites.length+2},
 runner:{file:'scripts/run-all-tests.mjs',
  command:'node scripts/run-all-tests.mjs --json <مسار التقرير>',
  rule:'تشغيل كامل: الأجنحة كلها ثم المدقق ثم التغطية الرسمية؛ صفر فشل وصفر تذبذب شرط البوابة'},
 limits:['المقارنة بالحي على مستوى الصفحة والبصمة وSW، لا زحف كامل لكل ملف حي',
  'E2E بنيوي من الكود والبيانات، لا متصفح رسومي في الصندوق',
  'خطوط الأساس من البيانات المسجلة وبوابات المراحل، لا حكم خارجي جديد',
  'الفحص البصري على هاتف المستخدم بعد تحققه والنشر']};
fs.mkdirSync(path.join(root,'data/regression'),{recursive:true});
fs.writeFileSync(path.join(root,'data/regression/index.json'),
 JSON.stringify({meta},null,1));
console.log('regression baselines',meta.summary.passed+'/'+meta.summary.baselines,
 'suites',suites.length,'driftBytes',meta.local.driftBytes);
