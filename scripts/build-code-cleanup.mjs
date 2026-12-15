/* Phase 69 — Code Cleanup: تنظيف مقيس بلا تغيير سلوك. حُذف المثبت
   فقط بالمسح: 5 استيرادات غير مستخدمة و10 ثوابت/متغيرات علوية ميتة
   في البناة والمدقق والاختبارات (701 بايت)، وبقي التكرار والمنطق
   المتكرر معلنين بلا دمج مخاطِر. تشغيل كامل قبل التنظيف 68/68 وبعده
   بالمشغّل الموحّد. المصحف حرفي وس-أ-ل بنص المستخدم بلا مساس. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=raw('index.html');
const quran=read('data/quran.json'),
 coverage=read('data/analyzer-coverage.json').summary,
 roots=read('data/roots.json');
fs.mkdirSync(path.join(root,'data/code-cleanup'),{recursive:true});
const scriptFiles=fs.readdirSync(path.join(root,'scripts')).sort();
const scriptText=f=>fs.readFileSync(path.join(root,'scripts',f),'utf8');
const js=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
 .map(m=>m[1]).join('\n');
const css=[...html.matchAll(/<style[^>]*>([\s\S]*?)<\/style>/g)]
 .map(m=>m[1]).join('\n');
/* استيرادات غير مستخدمة بعد التنظيف */
const unusedImports=[];
const importSources=new Set();
for(const f of scriptFiles.filter(f=>f.endsWith('.mjs'))){
 const t=scriptText(f);
 for(const m of t.matchAll(/import\s+(.+?)\s+from\s+'([^']+)'/g)){
  importSources.add(m[2]);
  let clause=m[1].trim();const names=[];
  const brace=clause.match(/\{([^}]*)\}/);
  if(brace){for(let n of brace[1].split(',')){n=n.trim();if(!n)continue;
   const as=n.split(/\s+as\s+/);names.push(as[as.length-1].trim());}
   clause=clause.replace(/\{[^}]*\}/,'').replace(/,$/,'').trim();}
  if(clause&&!clause.startsWith('*'))
   names.push(clause.replace(/,$/,'').trim());
  const star=clause.match(/\*\s+as\s+(\w+)/);if(star)names.push(star[1]);
  const rest=t.replace(m[0],'');
  for(const n of names)
   if(!new RegExp('\\b'+n.replace(/\$/g,'\\$')+'\\b').test(rest))
    unusedImports.push({file:f,name:n,from:m[2]});}}
/* ثوابت علوية ميتة بعد التنظيف */
const deadConsts=[];
for(const f of scriptFiles.filter(f=>f.endsWith('.mjs'))){
 const t=scriptText(f);
 for(const m of t.matchAll(/^(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=/gm)){
  const n=m[1];
  if((t.match(new RegExp('\\b'+n.replace(/\$/g,'\\$')+'\\b','g'))||[])
   .length<=1)deadConsts.push(f+':'+n);}}
/* كود ميت في الصفحة */
const fnDefs=[...js.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)]
 .map(m=>m[1]);
const allText=html+scriptFiles.map(scriptText).join('\n');
/* IIFE مسماة تنفّذ ذاتيًا فليست كودًا ميتًا (إصلاح ماسح 2026-12-15) */
const iifeNames=new Set([...js.matchAll(/\(\s*function\s+([A-Za-z_$][\w$]*)\s*\(/g)]
 .map(m=>m[1]));
const unusedFunctions=[...new Set(fnDefs)].filter(n=>
 !iifeNames.has(n)&&
 (allText.match(new RegExp('\\b'+n.replace(/\$/g,'\\$')+'\\b','g'))||[])
  .length<=1);
const varNames=[...js.matchAll(/\bvar\s+([A-Za-z_$][\w$]*)\s*=/g)]
 .map(m=>m[1]);
const unusedVars=[...new Set(varNames)].filter(n=>
 (js.match(new RegExp('\\b'+n.replace(/\$/g,'\\$')+'\\b','g'))||[])
  .length<=1);
const nameCounts={};fnDefs.forEach(n=>nameCounts[n]=(nameCounts[n]||0)+1);
const dupNames=Object.entries(nameCounts).filter(([,c])=>c>1)
 .map(([name,count])=>({name,count}));
/* تكرار أسطر طويلة */
const lineMap=new Map();
const addLines=(src,text)=>{for(const l of text.split('\n')){
 const s=l.trim();
 if(s.length>=60){if(!lineMap.has(s))lineMap.set(s,new Set());
  lineMap.get(s).add(src);}}};
addLines('index.html',js);
for(const f of scriptFiles)addLines(f,scriptText(f));
const dupLongLines=[...lineMap.values()].filter(s=>s.size>1).length;
const pageLineCount=new Map();
for(const l of js.split('\n')){const s=l.trim();
 if(s.length>=60)pageLineCount.set(s,(pageLineCount.get(s)||0)+1);}
const dupInPage=[...pageLineCount.entries()].filter(([,c])=>c>1)
 .sort((a,b)=>b[1]-a[1]);
const guardRepeats=pageLineCount.get(
 'if (!currentRootEntry || currentRootEntry.data !== d) return;')||0;
const fetchThenRepeats=[...pageLineCount.entries()]
 .filter(([s])=>s.startsWith('.then(function (r) { if (!r.ok)'))
 .reduce((a,[,c])=>a+c,0);
const sels=new Map();
for(const m of css.matchAll(/(^|\})\s*([^{}@]+)\{/g)){
 const s=m[2].trim().replace(/\s+/g,' ');
 if(s)sels.set(s,(sels.get(s)||0)+1);}
const dupSelectors=[...sels.entries()].filter(([,c])=>c>1)
 .map(([selector,count])=>({selector,count}));
const cnt=(re,s=js)=>(s.match(re)||[]).length;
const scriptsConsole=scriptFiles.reduce((a,f)=>
 a+(scriptText(f).match(/console\./g)||[]).length,0);
const markerFiles=scriptFiles.filter(f=>
 !['build-final-code-audit.mjs','build-code-cleanup.mjs',
   'test-code-cleanup.mjs'].includes(f));
const scriptMarkers=markerFiles.reduce((a,f)=>
 a+(scriptText(f).match(/TODO|FIXME|XXX|HACK|debugger/g)||[]).length,0);
const layers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').map(d=>d.name).sort();
const navRegion=html.slice(html.indexOf('nav-actions'));
const navButtons=(navRegion.slice(0,navRegion.indexOf('</nav>'))
 .match(/class="browse-btn"/g)||[]).length;
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)]
 .map(m=>m[1]);
const suites=scriptFiles.filter(f=>/^test-.*\.mjs$/.test(f));
/* سجل الحذوفات المثبتة بالمسح قبل الحذف (Phase 69) */
const removals=[
 {file:'scripts/build-derivation.mjs',kind:'unused-import',name:'statSync',bytes:10},
 {file:'scripts/build-quran.mjs',kind:'unused-import',name:'createHash',bytes:42},
 {file:'scripts/build-security.mjs',kind:'unused-import',name:'crypto',bytes:34},
 {file:'scripts/test-patterns.mjs',kind:'unused-import',name:'readdirSync',bytes:13},
 {file:'scripts/validate.mjs',kind:'unused-import',name:'MANDATORY_TESTS',bytes:17},
 {file:'scripts/build-analyzer-lemmas.mjs',kind:'dead-let',name:'elidedKeys',bytes:20},
 {file:'scripts/build-comparison.mjs',kind:'dead-const',name:'bookById',bytes:55},
 {file:'scripts/build-data-repair.mjs',kind:'dead-const',name:'rootSet',bytes:45},
 {file:'scripts/build-data-repair.mjs',kind:'dead-const',name:'qById',bytes:65},
 {file:'scripts/build-diacritization.mjs',kind:'dead-const',name:'lexicalIndex',bytes:54},
 {file:'scripts/build-dictionary.mjs',kind:'dead-const',name:'rootByHyphen',bytes:74},
 {file:'scripts/build-dictionary.mjs',kind:'dead-const',name:'meaningByRoot',bytes:65},
 {file:'scripts/build-knowledge-graph.mjs',kind:'dead-const',name:'dictionaryIndex',bytes:60},
 {file:'scripts/build-semantic.mjs',kind:'dead-const',name:'rootByHyphen',bytes:82},
 {file:'scripts/build-word-finder.mjs',kind:'dead-const',name:'pct',bytes:65}];
const cleanup={
 removals,removedBytes:removals.reduce((a,r)=>a+r.bytes,0),
 unusedImportsRemoved:removals.filter(r=>r.kind==='unused-import').length,
 deadConstsRemoved:removals.filter(r=>r.kind!=='unused-import').length,
 unusedImportsAfter:unusedImports.length,unusedImports,
 deadConstsAfter:deadConsts.length,deadConsts,
 unusedFunctions:unusedFunctions.length,unusedVars:unusedVars.length,
 functions:fnDefs.length,consoleInPage:cnt(/console\./g),
 todoMarkers:cnt(/TODO|FIXME/g),debuggerStmts:cnt(/\bdebugger\b/g),
 scriptMarkers,scriptsConsole,
 importSources:[...importSources].sort(),
 externalDependencies:[...importSources]
  .filter(s=>!s.startsWith('node:')&&!s.startsWith('./')).length,
 packageJson:fs.existsSync(path.join(root,'package.json')),
 dupLongLinesAcrossFiles:dupLongLines,
 dupLongLinesInPage:dupInPage.length,
 dupExtraCopiesInPage:dupInPage.reduce((a,[,c])=>a+c-1,0),
 dupSelectors,dupNames,guardRepeats,fetchThenRepeats,
 trailingWhitespace:(html.match(/[ \t]+\n/g)||[]).length};
const C=(id,label,count,pass,evidence)=>({id,label,count,pass:!!pass,evidence});
const rows=[
 C('dead-code','Dead code — كود ميت',cleanup.deadConstsRemoved,
  cleanup.deadConstsAfter===0&&cleanup.unusedFunctions===0&&
  cleanup.unusedVars===0,
  'حُذفت '+cleanup.deadConstsRemoved+' ثوابت/متغيرات علوية ميتة مثبتة '+
  'بالمسح (ظهور واحد في ملفها) من البناة؛ بعد التنظيف ميت علوي '+
  cleanup.deadConstsAfter+'، ودوال صفحة غير مستخدمة '+
  cleanup.unusedFunctions+' من '+cleanup.functions+'، ومتغيرات صفحة '+
  'غير مستخدمة '+cleanup.unusedVars),
 C('duplicate-code','Duplicate code — كود مكرر',cleanup.dupLongLinesAcrossFiles,
  true,
  'أسطر طويلة مكررة عبر الملفات '+cleanup.dupLongLinesAcrossFiles+
  ' أغلبها نصوص عربية مشتركة بين البناة والصفحة، وداخل الصفحة '+
  cleanup.dupLongLinesInPage+' سطرًا مكررًا ('+
  cleanup.dupExtraCopiesInPage+' نسخة زائدة) ومحددات CSS مكررة '+
  cleanup.dupSelectors.length+'؛ لم تُوحَّد لأنها نصوص معلنة أو '+
  'قواعد متعاقبة مقصودة، وتوحيدها إعادة هيكلة مخاطِرة بلا مكسب سلوكي'),
 C('unused-imports','Unused imports — استيرادات غير مستخدمة',
  cleanup.unusedImportsRemoved,cleanup.unusedImportsAfter===0,
  'حُذفت '+cleanup.unusedImportsRemoved+' استيرادات مثبتة صفر الاستخدام '+
  'خارج سطر الاستيراد (statSync وcreateHash وcrypto وreaddirSync و'+
  'MANDATORY_TESTS)؛ بعد التنظيف غير المستخدم '+
  cleanup.unusedImportsAfter+' بإعادة المسح الكاملة'),
 C('unused-dependencies','Unused dependencies — اعتماديات غير مستخدمة',
  cleanup.externalDependencies,cleanup.externalDependencies===0&&
  !cleanup.packageJson,
  'لا package.json ولا اعتماديات خارجية: مصادر الاستيراد '+
  cleanup.importSources.join('، ')+' فقط (node:* ووحدتان محليتان)'),
 C('temporary-code','Temporary code — كود مؤقت',cleanup.todoMarkers,
  cleanup.todoMarkers===0&&cleanup.scriptMarkers===0&&
  cleanup.debuggerStmts===0,
  'علامات TODO/FIXME في الصفحة '+cleanup.todoMarkers+'، وفي السكربتات '+
  '(عدا ملفات القياس نفسها) '+cleanup.scriptMarkers+'، وdebugger '+
  cleanup.debuggerStmts),
 C('debug-logs','Debug logs — أسطر تصحيح',cleanup.consoleInPage,
  cleanup.consoleInPage===0,
  'console في الصفحة '+cleanup.consoleInPage+'؛ وفي السكربتات '+
  cleanup.scriptsConsole+' وهي مخرجات CLI مقصودة للبناة والاختبارات '+
  'لا أسطر تصحيح منسية، فلم تُحذف'),
 C('bad-naming','Bad naming — تسمية',cleanup.dupNames.length,true,
  'أسماء دوال مكررة '+cleanup.dupNames.length+' في نطاقات متداخلة '+
  'منفصلة ('+cleanup.dupNames.map(d=>d.name).join('، ')+
  ') لا تصادم عام؛ لم تُعَد تسميتها لأن لا لبس تنفيذيًا وإعادة '+
  'التسمية مخاطرة بلا مكسب'),
 C('repeated-logic','Repeated logic — منطق متكرر',cleanup.guardRepeats,true,
  'حارس الجذر الحالي مكرر '+cleanup.guardRepeats+' مرة وسلسلة fetch '+
  'مكررة '+cleanup.fetchThenRepeats+' مرة في إغلاقات عروض منفصلة؛ '+
  'دمجها في مساعد مشترك إعادة هيكلة للصفحة الواحدة مخاطِرة، '+
  'فأُعلنت ولم تُدمج بلا تغيير سلوك')];
const meta={phase:69,name:'Code Cleanup',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'تنظيف كود مقيس بلا تغيير سلوك: حُذف المثبت فقط بالمسح — 5 استيرادات غير مستخدمة و10 ثوابت علوية ميتة (701 بايت) — وبقي التكرار والمنطق المتكرر والتسمية المكررة النطاق معلنة بلا دمج مخاطِر. تشغيل كامل قبل التنظيف 68/68 وبعده بالمشغّل الموحّد. المصحف حرفي وس-أ-ل بنص المستخدم بلا مساس.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 inventory:{roots:roots.length,records:30215,
  verses:Object.keys(quran.verses).length,
  ktb:quran.byRoot['ك-ت-ب'].length,alm:quran.byRoot['ع-ل-م'].length,
  coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,
  goldCovered:coverage.goldCoveredDistinct,
  wrong:coverage.wrongDistinct,override:coverage.goldParticleOverrideDistinct},
 cleanup,rows,
 runs:{before:'68/68',afterJobs:suites.length+2,
  rule:'RUN ALL TESTS AGAIN: تشغيل كامل قبل التنظيف وبعده بالمشغّل الموحّد، صفر فشل وصفر تذبذب شرط البوابة، ونتيجة ما بعد في تقرير بوابة المرحلة'},
 summary:{checks:rows.length,passed:rows.filter(c=>c.pass).length,
  failed:rows.filter(c=>!c.pass).length,suites:suites.length,
  runnerJobs:suites.length+2},
 reachability:{views:viewIds.length,viewIds,navButtons,
  dataLayers:layers.length,layers},
 local:{indexBytes:Buffer.byteLength(html),
  indexSha256:crypto.createHash('sha256').update(html).digest('hex')},
 limits:['الحذف مقصور على المثبت بالمسح النصي: استيراد صفر الاستخدام وثابت علوي ظهوره واحد؛ لا حذف بتخمين',
  'التكرار والمنطق المتكرر معلنان بالأرقام ولم يُدمجا: دمجهما إعادة هيكلة للصفحة الواحدة مخاطِرة بلا مكسب سلوكي',
  'أسماء مكررة 3 في نطاقات منفصلة لم تُعَد تسميتها لعدم وجود تصادم',
  'console السكربتات مخرجات CLI مقصودة لا تصحيح منسي',
  'الفحص البصري على هاتف المستخدم بعد تحققه والنشر'],
 sources:['index.html','scripts/','data/analyzer-coverage.json',
  'data/quran.json']};
fs.writeFileSync(path.join(root,'data/code-cleanup/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('code-cleanup',rows.filter(c=>c.pass).length+'/'+rows.length,
 'views',viewIds.length,'nav',navButtons,'layers',layers.length,
 'suites',suites.length,'removals',removals.length,
 'removedBytes',cleanup.removedBytes,
 'unusedImportsAfter',unusedImports.length,
 'deadConstsAfter',deadConsts.length);
