/* Phase 68 test: final code audit registry recomputed independently. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/final-code-audit/index.json').meta;
const html=raw('index.html');
check('phase68',meta.phase===68&&meta.name==='Final Code Audit');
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
check('rows 8/8',meta.rows.length===8&&
 meta.rows.every(c=>c.pass&&c.evidence.length>0)&&
 meta.summary.passed===8&&meta.summary.failed===0);
check('row ids master order',meta.rows.map(c=>c.id).join(',')===
 'architecture,components,services,database,api,utilities,types,tests');
const js=[...html.matchAll(/<script[^>]*>([\s\S]*?)<\/script>/g)]
 .map(m=>m[1]).join('\n');
const fnDefs=[...js.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)]
 .map(m=>m[1]);
const scriptFiles=fs.readdirSync(path.join(root,'scripts')).sort();
const allText=html+scriptFiles.map(f=>
 fs.readFileSync(path.join(root,'scripts',f),'utf8')).join('\n');
/* IIFE مسماة تنفّذ ذاتيًا فليست كودًا ميتًا (إصلاح ماسح 2026-12-15) */
const iifeNames=new Set([...js.matchAll(/\(\s*function\s+([A-Za-z_$][\w$]*)\s*\(/g)]
 .map(m=>m[1]));
const unused=[...new Set(fnDefs)].filter(n=>{
 if(iifeNames.has(n))return false;
 const re=new RegExp('\\b'+n.replace(/\$/g,'\\$')+'\\b','g');
 return (allText.match(re)||[]).length<=1;});
check('dead code recomputed',meta.audit.functions===fnDefs.length&&
 meta.audit.unusedFunctions===unused.length&&unused.length===0&&
 meta.audit.consoleInPage===(js.match(/console\./g)||[]).length&&
 meta.audit.consoleInPage===0&&meta.audit.todoMarkers===0&&
 meta.audit.evalUse===0&&meta.audit.fixesApplied===0);
check('error handling recomputed',
 meta.audit.fetchCalls===(js.match(/\bfetch\(/g)||[]).length&&
 meta.audit.promiseCatch===(js.match(/\.catch\(/g)||[]).length&&
 meta.audit.catchBlocks===(js.match(/\bcatch\s*\(/g)||[]).length&&
 meta.audit.emptyCatch===25); /* مقيس 2026-12-15 بعد إزالة نسخة
 closeGapsInit المكررة من index (كانت 20 بالنسخة المكررة) */
const byKind={build:0,test:0,other:0};
for(const f of scriptFiles)
 byKind[f.startsWith('build-')?'build':
  f.startsWith('test-')?'test':'other']++;
check('scripts recomputed',meta.audit.scriptFiles===scriptFiles.length&&
 meta.audit.buildScripts===byKind.build&&
 meta.audit.testSuites===byKind.test&&byKind.test===81&&
 meta.audit.otherScripts===byKind.other&&
 meta.audit.imports.every(i=>i.startsWith('node:')||i.startsWith('./')));
const layers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').map(d=>d.name).sort();
check('layers recomputed',meta.audit.dataLayers===layers.length&&
 layers.length===75&&layers.includes('final-code-audit')&&
 meta.reachability.dataLayers===layers.length);
const openapi=read('data/api/openapi.json');
check('api recomputed',meta.audit.apiPaths===
 Object.keys(openapi.paths).length&&meta.audit.apiPaths>0);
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
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)]
 .map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
const btnIds=[...navHtml.matchAll(/class="browse-btn" id="(\w+)"/g)]
 .map(m=>m[1]);
check('reachability',meta.reachability.views===viewIds.length&&
 viewIds.length===65&&viewIds.includes('finalCodeAuditView')&&
 meta.reachability.navButtons===btnIds.length&&btnIds.length===59&&
 btnIds.includes('finalCodeAuditBtn'));
const suites=scriptFiles.filter(f=>/^test-.*\.mjs$/.test(f));
check('suites counted',meta.summary.suites===suites.length&&
 meta.summary.runnerJobs===suites.length+2&&
 suites.includes('test-final-code-audit.mjs'));
check('ui lazy',html.includes('id="finalCodeAuditView"')&&
 html.includes("fetch('data/final-code-audit/index.json')")&&
 html.includes('id="finalCodeAuditBtn"')&&
 html.includes('finalCodeAuditView.hidden = view !== finalCodeAuditView'));
for(const f of ['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v122 no precache',sw.includes('arumah-static-v155')&&
  !/PRECACHE_URLS[\s\S]*?data\/final-code-audit/.test(sw));}
check('limits declared',meta.limits.length===5&&
 meta.declaration.includes('المصحف حرفي'));
console.log('test-final-code-audit',passed+'/'+total);
process.exit(passed===total?0:1);
