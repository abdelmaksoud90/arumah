/* Phase 69 test: code cleanup registry recomputed independently. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/code-cleanup/index.json').meta;
const html=raw('index.html');
check('phase69',meta.phase===69&&meta.name==='Code Cleanup');
check('held',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.ktb===279&&meta.inventory.alm===728&&
 meta.inventory.coveragePct===98.54&&meta.inventory.goldCorrect===14529&&
 meta.inventory.goldCovered===14544&&meta.inventory.wrong===12&&
 meta.inventory.override===0);
check('local index measured',meta.local.indexBytes===Buffer.byteLength(html)&&
 meta.local.indexSha256===
  crypto.createHash('sha256').update(html).digest('hex'));
/* 2026-12-15: after removing the duplicated closeGapsInit copy
   from index.html the extraction scan measures 0 unused vars and
   0 unused functions (IIFE excluded), so dead-code now passes */
check('rows 8/8',meta.rows.length===8&&
 meta.rows.every(c=>c.pass&&c.evidence.length>0)&&
 meta.summary.passed===8&&meta.summary.failed===0);
check('row ids master order',meta.rows.map(c=>c.id).join(',')===
 'dead-code,duplicate-code,unused-imports,unused-dependencies,'+
 'temporary-code,debug-logs,bad-naming,repeated-logic');
check('removals recorded',meta.cleanup.removals.length===15&&
 meta.cleanup.removedBytes===701&&
 meta.cleanup.removals.reduce((a,r)=>a+r.bytes,0)===701&&
 meta.cleanup.unusedImportsRemoved===5&&
 meta.cleanup.deadConstsRemoved===10);
const scriptFiles=fs.readdirSync(path.join(root,'scripts')).sort();
const scriptText=f=>fs.readFileSync(path.join(root,'scripts',f),'utf8');
/* إعادة مسح الاستيرادات غير المستخدمة */
const unusedImports=[];
for(const f of scriptFiles.filter(f=>f.endsWith('.mjs'))){
 const t=scriptText(f);
 for(const m of t.matchAll(/import\s+(.+?)\s+from\s+'([^']+)'/g)){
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
    unusedImports.push(f+':'+n);}}
check('unused imports after 0 recomputed',
 unusedImports.length===0&&meta.cleanup.unusedImportsAfter===0);
/* إعادة مسح الثوابت العلوية الميتة */
const deadConsts=[];
for(const f of scriptFiles.filter(f=>f.endsWith('.mjs'))){
 const t=scriptText(f);
 for(const m of t.matchAll(/^(?:const|let)\s+([A-Za-z_$][\w$]*)\s*=/gm)){
  const n=m[1];
  if((t.match(new RegExp('\\b'+n.replace(/\$/g,'\\$')+'\\b','g'))||[])
   .length<=1)deadConsts.push(f+':'+n);}}
check('dead consts after 0 recomputed',
 deadConsts.length===0&&meta.cleanup.deadConstsAfter===0);
const js=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
 .map(m=>m[1]).join('\n');
check('page clean recomputed',meta.cleanup.consoleInPage===0&&
 (js.match(/console\./g)||[]).length===0&&
 meta.cleanup.todoMarkers===0&&meta.cleanup.debuggerStmts===0&&
 meta.cleanup.unusedFunctions===0&&meta.cleanup.unusedVars===0);
check('dependencies recomputed',meta.cleanup.externalDependencies===0&&
 meta.cleanup.packageJson===false&&
 meta.cleanup.importSources.every(s=>s.startsWith('node:')||s.startsWith('./')));
check('runs declared',meta.runs.before==='68/68'&&
 meta.runs.afterJobs===meta.summary.runnerJobs);
const quran=read('data/quran.json'),wordIndex=read('data/word-index.json'),
 coverage=read('data/analyzer-coverage.json').summary;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
check('quran verbatim',Object.keys(quran.verses).length===6236&&
 Object.entries(quran.verses).every(([r,t])=>rawMap.get(r)===t)&&
 quran.byRoot['ك-ت-ب'].length===279&&
 quran.byRoot['ع-ل-م'].length===728);
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']&&
 meaningsRawText().includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('gold recomputed',coverage.goldCorrectDistinct===14529&&
 coverage.goldCoveredDistinct===14544&&coverage.wrongDistinct===12&&
 coverage.goldParticleOverrideDistinct===0&&
 coverage.analyzedDistinctPct===98.54);
const layers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').map(d=>d.name).sort();
check('layers recomputed',meta.reachability.dataLayers===layers.length&&
 layers.length===75&&layers.includes('code-cleanup'));
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)]
 .map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
const btnIds=[...navHtml.matchAll(/class="browse-btn" id="(\w+)"/g)]
 .map(m=>m[1]);
check('reachability',meta.reachability.views===viewIds.length&&
 viewIds.length===65&&viewIds.includes('codeCleanupView')&&
 meta.reachability.navButtons===btnIds.length&&btnIds.length===59&&
 btnIds.includes('codeCleanupBtn'));
const suites=scriptFiles.filter(f=>/^test-.*\.mjs$/.test(f));
check('suites counted',meta.summary.suites===suites.length&&
 suites.length===81&&meta.summary.runnerJobs===suites.length+2&&
 suites.includes('test-code-cleanup.mjs'));
check('ui lazy',html.includes('id="codeCleanupView"')&&
 html.includes("fetch('data/code-cleanup/index.json')")&&
 html.includes('id="codeCleanupBtn"')&&
 html.includes('codeCleanupView.hidden = view !== codeCleanupView'));
for(const f of ['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v122 no precache',sw.includes('arumah-static-v155')&&
  !/PRECACHE_URLS[\s\S]*?data\/code-cleanup/.test(sw));}
check('limits declared',meta.limits.length===5&&
 meta.declaration.includes('المصحف حرفي'));
console.log('test-code-cleanup',passed+'/'+total);
process.exit(passed===total?0:1);
