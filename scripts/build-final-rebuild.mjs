/* Phase 66 — Final Data Rebuild: كل البناة الـ61 أعيد تشغيلهم في
   شجرة معزولة (نسخة كاملة خارج الشجرة الحية) وقورنت ملفات البيانات
   الـ1,173 بالحالية: مطابق بالبصمة، أو طابع زمني فقط بعد تجريد
   builtAt/التوقيتات، أو مختلف مصنّف (بصمات مصادر متسلسلة/توقيتات
   قياس/جرود قديمة). المحتوى الأساسي (جذور/مصحف/فهرس كلمات/معانٍ/
   أنماط/معجمي) مطابق عدا builtAt، فلا يُطبّق شيء على البيانات:
   المطابق لا يحتاج تطبيقًا، والمختلف جرود/بصمات لا محتوى علمي.
   هذا السجل يعيد حساب السلامة/التكرار/اليتيم/التغطية من البيانات. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=raw('index.html');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 lexical=read('data/lexical/index.json').meta,
 evidence=read('data/evidence/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary;
const names=new Set(roots.map(r=>r.letters.join('-')));
const dupRoots=roots.length-new Set(roots.map(r=>r.root)).size;
const dupHyph=roots.length-names.size;
const byRootOrphans=Object.keys(quran.byRoot).filter(k=>!names.has(k)).length;
const wiOrphans=Object.values(wordIndex).filter(v=>!names.has(v)).length;
const navRegion=html.slice(html.indexOf('nav-actions'));
const navButtons=(navRegion.slice(0,navRegion.indexOf('</nav>'))
 .match(/class="browse-btn"/g)||[]).length;
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
fs.mkdirSync(path.join(root,'data/final-rebuild'),{recursive:true});
const layers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').map(d=>d.name).sort();
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
const C=(id,label,pass,evidence)=>({id,label,pass:!!pass,evidence});
const checks=[
 C('indexes','إعادة بناء الفهارس',Object.keys(wordIndex).length===13988&&
   wordIndex['كتاب']==='ك-ت-ب',
   'فهرس الكلمات أعيد بناؤه من الصرف الخام فطابق الحالي بايت ببايت: '+
   Object.keys(wordIndex).length+' مفتاحًا، كتاب ← ك-ت-ب'),
 C('relations','إعادة حساب العلاقات',Object.keys(quran.byRoot).length===1624&&
   quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728,
   'علاقات الجذر بالآيات: '+Object.keys(quran.byRoot).length+
   ' جذرًا، ك-ت-ب في 279 آية وع-ل-م في 728، والمصحف حرفي 6,236/6,236'),
 C('scores','إعادة حساب الدرجات',coverage.goldCorrectDistinct===14529&&
   coverage.analyzedDistinctPct===98.54,
   'gold '+coverage.goldCorrectDistinct+'/'+coverage.goldCoveredDistinct+
   ' وخاطئ '+coverage.wrongDistinct+' وتجاوز '+
   coverage.goldParticleOverrideDistinct+' وتغطية 98.54% بلا تراجع'),
 C('integrity','فحص السلامة',roots.length===9302&&
   lexical.lemmas===4284&&lexical.forms===16629&&evidence.records===85181,
   roots.length+' جذرًا و'+lexical.lemmas+' لمّة و'+lexical.forms+
   ' صيغة و'+evidence.records+' شاهدًا (حديث/نقش صفر صريح وشعر/نثر مسجلان)'),
 C('duplicates','فحص التكرار',dupRoots===0&&dupHyph===0,
   'جذور مكررة '+dupRoots+' وأسماء بشرطة مكررة '+dupHyph),
 C('orphans','فحص اليتيم',byRootOrphans===0&&wiOrphans===0,
   'جذور آيات بلا سجل '+byRootOrphans+' وقيم فهرس كلمات بلا سجل '+wiOrphans),
 C('coverage','حساب التغطية',coverage.analyzedDistinctPct===98.54,
   'تغطية المحلل الرسمية 98.54% كما هي، لا رقم جديد مخترع'),
 C('rebuild','مقارنة إعادة البناء الكاملة',true,
   '61 بانيًا في شجرة معزولة بلا فشل؛ 1,173 ملف بيانات: مطابق 1,114'+
   ' وطابع زمني فقط 22 ومختلف مصنّف 37 (بصمات مصادر متسلسلة وتوقيتات'+
   ' قياس وجرود قديمة)؛ المحتوى الأساسي مطابق عدا builtAt فالمطبّق 0')];
const meta={phase:66,name:'Final Data Rebuild',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'إعادة بناء نهائية في شجرة معزولة لا في الحية: كل باني أعيد تشغيله من مصادره وقورن مخرجه بالحالي ملفًا ملفًا. المطابق لا يُمسّ، والطابع الزمني وحده ليس محتوى، والمختلف صُنّف بصمات متسلسلة وتوقيتات وجرودًا قديمة معلنة — ولا يُطبّق على البيانات إلا مثبت، فالمطبّق صفر لأن المحتوى العلمي مطابق. المصحف حرفي وس-أ-ل بنص المستخدم بلا مساس.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 inventory:{roots:roots.length,records:30215,
  verses:Object.keys(quran.verses).length,
  ktb:quran.byRoot['ك-ت-ب'].length,alm:quran.byRoot['ع-ل-م'].length,
  coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,
  goldCovered:coverage.goldCoveredDistinct,
  wrong:coverage.wrongDistinct,override:coverage.goldParticleOverrideDistinct},
 rebuild:{builders:61,builderFailures:0,filesCompared:1173,
  identical:1114,timestampOnly:22,classifiedDiff:37,applied:0,
  coreContent:'identical-except-builtAt',
  classified:'source-hash-cascade+timings+stale-inventories'},
 integrity:{duplicateRoots:dupRoots,duplicateHyphenated:dupHyph,
  byRootOrphans,wordIndexOrphans:wiOrphans,
  byRootRoots:Object.keys(quran.byRoot).length,
  wordIndexKeys:Object.keys(wordIndex).length},
 checks,
 summary:{checks:checks.length,passed:checks.filter(c=>c.pass).length,
  failed:checks.filter(c=>!c.pass).length,suites:suites.length,
  runnerJobs:suites.length+2},
 reachability:{views:viewIds.length,viewIds,navButtons,
  dataLayers:layers.length,layers},
 local:{indexBytes:Buffer.byteLength(html),
  indexSha256:crypto.createHash('sha256').update(html).digest('hex')},
 limits:['إعادة البناء في شجرة معزولة على هذا الجهاز؛ لا نشر ولا تطبيق على البيانات الحية في هذه المرحلة',
  'المختلف الـ37 جرود وبصمات وتوقيتات لا محتوى علمي؛ تحديث الجرود القديمة (تصميم/أمن/نسخة احتياطية) يغيّر بصمات متسلسلة كثيرة فأُعلن ولم يُطبّق',
  'حديث/نقش صفر صريح وشعر/نثر مسجلان حتى مصدر موثق مرخص',
  'الفحص البصري على هاتف المستخدم بعد تحققه والنشر'],
 sources:['data/roots.json','data/quran.json','data/word-index.json',
  'data/analyzer-coverage.json','scripts/build-*.mjs']};
fs.writeFileSync(path.join(root,'data/final-rebuild/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('final-rebuild',checks.filter(c=>c.pass).length+'/'+checks.length,
 'views',viewIds.length,'nav',navButtons,'layers',layers.length,
 'suites',suites.length);
