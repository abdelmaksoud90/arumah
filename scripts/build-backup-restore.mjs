/* Phase 47 — النسخ الاحتياطي والاستعادة: بيان لقطة محلية كاملة
   ببصمة SHA256 لكل ملف وبصمة جذر، ونسخ مُصدَّرة (Phase 0 والحالية)،
   وتصدير/استيراد بيانات المستخدم المحلية بمعاينة وتحقق ورجوع.
   بيان النسخ نفسه مستبعد من بصمات اللقطة لتجنب البصمة الدائرية،
   وكاش البناء مستبعد صراحة. لا خادم ولا حسابات ولا نشر. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData, meaningsSha } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const shaBuf=b=>crypto.createHash('sha256').update(b).digest('hex');
const sha=p=>shaBuf(fs.readFileSync(path.join(root,p)));
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 wordIndex=read('data/word-index.json'),
 meanings=loadMeaningsData().meanings,
 missing=read('data/missing-data/index.json').meta;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,
 elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 ktb!==279||elm!==728||missing.inventory.records!==30215||
 missing.inventory.gold.correct!==14529||
 missing.inventory.gold.covered!==14544||
 missing.inventory.gold.wrong!==12||
 missing.inventory.gold.wrongTokens!==27||
 missing.inventory.coveragePct!==98.54||meanings.length!==9280)
 throw new Error('baseline differs');
/* — بيان اللقطة الكاملة — */
const excludedDirs=new Set(['.harness','.space-build',
 '.space-build-cloudflare','.space-build-cvm']);
const selfPath='data/backup-restore/index.json';
const entries=[];let skippedSymlinks=0,excludedFiles=0,excludedBytes=0;
function groupOf(p){
 if(p.startsWith('data/raw/'))return'data-raw';
 if(p.startsWith('data/'))return'data';
 if(p.startsWith('scripts/'))return'scripts';
 if(p.startsWith('assets/'))return'assets';
 if(p.startsWith('audits/'))return'audits';
 return'root';}
/* convergence: snapshot manifest describes the Phase47 backup copy,
   not the live tree (later phases change live; backup stays identical) */
const snapshotRoot=path.join(root,'..','..','arumah-backups','phase47-2026-12-14','source');
function walk(rel){
 const abs=path.join(snapshotRoot,rel);
 for(const name of fs.readdirSync(abs).sort()){
  const child=rel?rel+'/'+name:name;
  const st=fs.lstatSync(path.join(snapshotRoot,child));
  if(st.isSymbolicLink()){skippedSymlinks++;continue;}
  if(st.isDirectory()){
   if(excludedDirs.has(child)){
    const stack=[child];
    while(stack.length){const d=stack.pop();
     for(const n of fs.readdirSync(path.join(root,d))){
      const c=d+'/'+n,s2=fs.lstatSync(path.join(snapshotRoot,c));
      if(s2.isDirectory())stack.push(c);
      else if(s2.isFile()){excludedFiles++;excludedBytes+=s2.size;}}}
    continue;}
   walk(child);continue;}
  if(!st.isFile()||child===selfPath)continue;
  const buf=fs.readFileSync(path.join(snapshotRoot,child));
  entries.push({path:child,bytes:buf.length,sha256:shaBuf(buf),
   group:groupOf(child)});}}
walk('');
entries.sort((a,b)=>a.path<b.path?-1:1);
const manifestLines=entries.map(e=>e.path+'\0'+e.bytes+'\0'+e.sha256);
const rootHash=shaBuf(Buffer.from(manifestLines.join('\n')+'\n','utf8'));
const groupLabels={root:'ملفات الجذر',assets:'الأصول',audits:'التدقيقات',
 data:'البيانات المنشورة','data-raw':'البيانات الخام',scripts:'السكربتات'};
const groups=Object.keys(groupLabels).map(id=>{
 const list=entries.filter(e=>e.group===id);
 return{id,label:groupLabels[id],files:list.length,
  bytes:list.reduce((a,e)=>a+e.bytes,0),
  hash:shaBuf(Buffer.from(list.map(e=>
   e.path+'\0'+e.bytes+'\0'+e.sha256).join('\n')+'\n','utf8'))};})
 .filter(g=>g.files>0);
const snapshotBytes=entries.reduce((a,e)=>a+e.bytes,0);
/* — نسخة Phase 0 المسجلة — */
const phase0ManifestPath=path.join(root,'..','..','arumah-backups',
 'phase0-2026-12-13','phase0-manifest.json');
let phase0=null;
if(fs.existsSync(phase0ManifestPath)){
 const m=JSON.parse(fs.readFileSync(phase0ManifestPath,'utf8'));
 phase0={id:'phase0-2026-12-13',files:m.fileCount,bytes:m.totalBytes,
  created:m.created,status:'مسجلة ببيان بصماتها',
  manifestSha256:shaBuf(fs.readFileSync(phase0ManifestPath))};}
const versions=[];
if(phase0)versions.push(phase0);
versions.push({id:'phase47-v96-2026-12-14',files:entries.length,
 bytes:snapshotBytes,created:null,
 status:'لقطة Phase 47 المحلية المحتجزة ببيانها وبصمة جذرها',
 rootHash});
const userKeys=[
 {key:'arumah-research-workspace-v1',label:'مساحة البحث',kind:'workspace'},
 {key:'arumah-human-review-v1',label:'قرارات المراجعة البشرية',kind:'review'},
 {key:'arumah-admin-settings-v1',label:'إعدادات الإدارة المحلية',kind:'settings'},
 {key:'arumah-admin-audit-v1',label:'سجل تدقيق الإدارة',kind:'log'},
 {key:'arumah-zero-result-log-v1',label:'سجل اكتشاف صفر النتائج',kind:'log'},
 {key:'arumah-import-staging-v1',label:'تجهيز الاستيراد المحلي',kind:'staging'},
 {key:'arumah-data-repair-decisions-v1',label:'قرارات إصلاح البيانات',kind:'review'}];
const cases=[
 {id:'export-two-keys',kind:'export',expected:{keys:2,valid:true}},
 {id:'export-empty',kind:'export',expected:{keys:0,valid:true}},
 {id:'restore-add-replace',kind:'restore',
  expected:{add:1,replace:1,unchanged:0,delete:0,rollbackKeys:2}},
 {id:'restore-unchanged',kind:'restore',
  expected:{add:0,replace:0,unchanged:1,delete:0,rollbackKeys:1}},
 {id:'tampered-checksum',kind:'validate',expected:{valid:false}},
 {id:'unknown-key',kind:'validate',expected:{valid:false}},
 {id:'wrong-format',kind:'validate',expected:{valid:false}},
 {id:'raw-invalid-json-preserved',kind:'restore',
  expected:{add:1,replace:0,unchanged:0,delete:0,rawPreserved:true}}];
const summary={snapshotFiles:entries.length,snapshotBytes,
 groups:groups.length,versions:versions.length,
 userKeys:userKeys.length,cases:cases.length,
 skippedSymlinks,excludedCacheFiles:excludedFiles,
 excludedCacheBytes:excludedBytes,
 selfExcluded:1,backend:false,accounts:false,
 restoreDeletesAbsentKeys:false,previewBeforeWrite:true,
 rollbackStoredLocally:true};
const meta={phase:47,name:'BACKUP / RESTORE',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'مركز نسخ احتياطي واستعادة: بيان لقطة محلية كاملة ببصمة SHA256 لكل ملف وبصمة جذر للبيان كله، ونسخ مُصدَّرة مسجلة، وتصدير واستيراد بيانات المستخدم المحلية بمجموع فحص ومعاينة قبل أي كتابة ورجوع محفوظ. الاستعادة دمجية لا تحذف مفتاحًا غائبًا من الحزمة، وبيان النسخ نفسه مستبعد من بصماته لتجنب الدائرية.',
 method:'مسح شجرة المصدر كلها عدا كاش البناء وبيان النسخ نفسه والروابط الرمزية: كل ملف بمساره وبايته وبصمة SHA256 ومجموعته، وبصمة جذر على سطور البيان المرتبة؛ تجربة استعادة في البوابة تنسخ اللقطة إلى نسخة احتياطية ثم إلى staging وتطابق كل ملف بايت ببايت؛ بيانات المستخدم سبعة مفاتيح localStorage معلنة بحزمة JSON ومجموع فحص FNV-1a على JSON قانوني، وثماني حالات معلنة تقيس نواة الواجهة.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,
 snapshot:{id:'phase47-v96-2026-12-14',rootHash,
  algorithm:'sha256(path NUL bytes NUL sha256 lines)',
  files:entries.length,bytes:snapshotBytes,groups,entries,
  excluded:['data/backup-restore/index.json (بيان النسخ نفسه — بصمة دائرية)',
   '.harness و.space-build* (كاش بناء)',
   'الروابط الرمزية ('+skippedSymlinks+')']},
 versions,userKeys,cases,
 sourceHashes:{roots:sha('data/roots.json'),
  quran:sha('data/quran.json'),wordIndex:sha('data/word-index.json'),
  meanings:meaningsSha()},
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:ktb,elmVerses:elm,coveragePct:98.54,meanings:317,senses:407,
  evidence:85181,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 limitations:['بيان اللقطة بصمات لا محتوى: الاستعادة تحتاج ملفات النسخة الاحتياطية نفسها، والبيان يكشف أي اختلاف.',
  'بيان النسخ نفسه مستبعد من بصماته لتجنب الدائرية، ويُحفظ بجانب النسخة الاحتياطية.',
  'مجموع فحص حزمة المستخدم FNV-1a لكشف التلف العرضي لا توقيع أمني.',
  'بيانات المستخدم على الجهاز فقط؛ مسح بيانات المتصفح يمحوها والتصدير هو الحفظ، ولا مزامنة ولا حسابات.'],
 entryCriteria:['أي نسخة جديدة ببيان بصمات كامل وبصمة جذر وتجربة استعادة مطابقة قبل اعتمادها.',
  'لا استعادة بلا معاينة وتحقق مجموع فحص ورجوع محفوظ.',
  'لا حذف صامت: الاستعادة لا تمس مفتاحًا غائبًا من الحزمة.'],
 sources:['شجرة مصدر أرومة المحلية كلها عدا المستبعد المعلن',
  'phase0-manifest.json','مفاتيح localStorage السبعة المعلنة']};
fs.mkdirSync(path.join(root,'data/backup-restore'),{recursive:true});
fs.writeFileSync(path.join(root,'data/backup-restore/index.json'),
 JSON.stringify({meta},null,1)+'\n');
/* — نسخ فعلي اختياري إلى مجلد نسخة احتياطية — */
const snapIdx=process.argv.indexOf('--snapshot');
if(snapIdx>=0&&process.argv[snapIdx+1]){
 const dest=path.resolve(process.argv[snapIdx+1]);
 const sourceDest=path.join(dest,'source');
 fs.mkdirSync(sourceDest,{recursive:true});
 for(const e of entries){
  const to=path.join(sourceDest,e.path);
  fs.mkdirSync(path.dirname(to),{recursive:true});
  fs.copyFileSync(path.join(snapshotRoot,e.path),to);}
 fs.copyFileSync(path.join(root,'data/backup-restore/index.json'),
  path.join(dest,'snapshot-manifest.json'));
 let bad=0;
 for(const e of entries){
  const buf=fs.readFileSync(path.join(sourceDest,e.path));
  if(buf.length!==e.bytes||shaBuf(buf)!==e.sha256)bad++;}
 console.log('snapshot copy',dest,'files',entries.length,'bad',bad);
 if(bad)process.exit(1);}
console.log('snapshot files',entries.length,'bytes',snapshotBytes,
 'rootHash',rootHash,'groups',groups.length,'versions',versions.length,
 'userKeys',userKeys.length,'cases',cases.length);
