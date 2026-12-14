/* Phase 70 — Documentation: تحديث وثائق الماستر الأحد عشر من الحقائق
   المسجلة فقط — README والمعمارية وقاعدة البيانات وواجهة البيانات
   والمصادر ونموذج البيانات والاستيراد والنسخ الاحتياطي والاستعادة
   والاختبار والنشر — بقياس كل وثيقة (بايت/أسطر/عناوين/بصمة) وفحص
   الروابط الداخلية. لا ادعاء مخترع. المصحف حرفي وس-أ-ل بلا مساس. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=raw('index.html');
const quran=read('data/quran.json'),
 coverage=read('data/analyzer-coverage.json').summary,
 roots=read('data/roots.json');
fs.mkdirSync(path.join(root,'data/documentation'),{recursive:true});
const DOCS=[
 ['readme','README — الدليل العام','README.md'],
 ['architecture','Architecture — المعمارية','docs/ARCHITECTURE.md'],
 ['database','Database — قاعدة البيانات','docs/DATABASE.md'],
 ['api','API — واجهة البيانات','docs/API.md'],
 ['sources','Sources — المصادر','docs/SOURCES.md'],
 ['data-model','Data model — نموذج البيانات','docs/DATA-MODEL.md'],
 ['import','Import — الاستيراد','docs/IMPORT.md'],
 ['backup','Backup — النسخ الاحتياطي','docs/BACKUP.md'],
 ['restore','Restore — الاستعادة','docs/RESTORE.md'],
 ['testing','Testing — الاختبار','docs/TESTING.md'],
 ['deployment','Deployment — النشر','docs/DEPLOYMENT.md']];
const documents=DOCS.map(([id,label,file])=>{
 const text=raw(file);
 const links=[...text.matchAll(/\]\(([^)]+)\)/g)].map(m=>m[1])
  .filter(l=>!/^https?:/.test(l));
 const broken=links.filter(l=>
  !fs.existsSync(path.join(root,path.dirname(file),l.split('#')[0])));
 return {id,label,file,bytes:Buffer.byteLength(text),
  lines:text.split('\n').length-1,
  headings:(text.match(/^#+\s/gm)||[]).length,
  links:links.length,brokenLinks:broken,
  sha256:crypto.createHash('sha256').update(text).digest('hex'),
  title:(text.match(/^#\s+(.+)$/m)||[])[1]||''};});
const brokenTotal=documents.reduce((a,d)=>a+d.brokenLinks.length,0);
const C=(id,label,count,pass,evidence)=>({id,label,count,pass:!!pass,evidence});
const rows=documents.map(d=>C(d.id,d.label,d.bytes,
 d.bytes>300&&d.headings>=1&&d.brokenLinks.length===0,
 d.file+' — '+d.bytes+' بايت و'+d.lines+' سطرًا و'+d.headings+
 ' عنوانًا وروابط داخلية '+d.links+' مكسورها '+d.brokenLinks.length+
 '، بصمة '+d.sha256.slice(0,16)+'…'));
const layers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').map(d=>d.name).sort();
const navRegion=html.slice(html.indexOf('nav-actions'));
const navButtons=(navRegion.slice(0,navRegion.indexOf('</nav>'))
 .match(/class="browse-btn"/g)||[]).length;
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)]
 .map(m=>m[1]);
const scriptFiles=fs.readdirSync(path.join(root,'scripts')).sort();
const suites=scriptFiles.filter(f=>/^test-.*\.mjs$/.test(f));
const meta={phase:70,name:'Documentation',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'توثيق محدّث من الحقائق المسجلة فقط: وثائق الماستر الأحد عشر مكتوبة ومقيسة بالبايت والسطر والبصمة وروابطها الداخلية مفحوصة، بلا ادعاء مخترع والغائب معلن غائبًا. المصحف حرفي وس-أ-ل بنص المستخدم بلا مساس.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 inventory:{roots:roots.length,records:30194,
  verses:Object.keys(quran.verses).length,
  ktb:quran.byRoot['ك-ت-ب'].length,alm:quran.byRoot['ع-ل-م'].length,
  coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,
  goldCovered:coverage.goldCoveredDistinct,
  wrong:coverage.wrongDistinct,override:coverage.goldParticleOverrideDistinct},
 documents,rows,
 summary:{checks:rows.length,passed:rows.filter(c=>c.pass).length,
  failed:rows.filter(c=>!c.pass).length,documents:documents.length,
  bytes:documents.reduce((a,d)=>a+d.bytes,0),
  lines:documents.reduce((a,d)=>a+d.lines,0),
  brokenLinks:brokenTotal,suites:suites.length,
  runnerJobs:suites.length+2},
 reachability:{views:viewIds.length,viewIds,navButtons,
  dataLayers:layers.length,layers},
 local:{indexBytes:Buffer.byteLength(html),
  indexSha256:crypto.createHash('sha256').update(html).digest('hex')},
 limits:['الوثائق من الحقائق المسجلة في بوابات المراحل فقط؛ لا رقم ولا ادعاء جديد',
  'لا توثيق خادم أو حسابات لأن لا خادم ولا حسابات — معلن لا مُدّعى',
  'أرقام الوثائق لقطة Phase 70 وتُحدّث مع كل مرحلة تغيّرها',
  'الفحص البصري على هاتف المستخدم بعد تحققه والنشر'],
 sources:['README.md','docs/','index.html','data/analyzer-coverage.json',
  'data/quran.json']};
fs.writeFileSync(path.join(root,'data/documentation/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('documentation',rows.filter(c=>c.pass).length+'/'+rows.length,
 'views',viewIds.length,'nav',navButtons,'layers',layers.length,
 'suites',suites.length,'docBytes',meta.summary.bytes,
 'docLines',meta.summary.lines,'broken',brokenTotal);
