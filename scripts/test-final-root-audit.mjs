/* Phase 67 test: final root audit registry recomputed independently. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/final-root-audit/index.json').meta;
const html=raw('index.html');
check('phase67',meta.phase===67&&meta.name==='Final Root Audit');
check('held',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('audit arithmetic',meta.audit.before===9274&&
 meta.audit.discoveredQueue===3533&&meta.audit.added===8&&
 meta.audit.duplicates===0&&meta.audit.rejected===9241&&
 meta.audit.heldNotImported===3460&&meta.audit.heldReaudit.newAccepted===0&&meta.audit.heldReaudit.heldNow===3458&&meta.audit.disputed===234&&
 meta.audit.verified===10&&meta.audit.basic===9292&&
 meta.audit.final===9302&&
 meta.audit.before+7+21===meta.audit.final);
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.ktb===279&&meta.inventory.alm===728&&
 meta.inventory.coveragePct===98.53&&meta.inventory.goldCorrect===14529&&
 meta.inventory.goldCovered===14544&&meta.inventory.wrong===12&&
 meta.inventory.override===0);
check('local index measured',meta.local.indexBytes===Buffer.byteLength(html)&&
 meta.local.indexSha256===
  crypto.createHash('sha256').update(html).digest('hex'));
check('rows 8/8',meta.rows.length===8&&
 meta.rows.every(c=>c.pass&&c.evidence.length>0)&&
 meta.summary.passed===8&&meta.summary.failed===0);
check('row ids master order',meta.rows.map(c=>c.id).join(',')===
 'before,discovered,added,duplicates,rejected,disputed,verified,final');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 coverage=read('data/analyzer-coverage.json').summary,
 completeness=read('data/root-completeness/index.json').meta,
 conflict=read('data/conflict/index.json').meta;
const names=new Set(roots.map(r=>r.letters.join('-')));
check('roots recomputed',roots.length===9302&&
 roots.length-new Set(roots.map(r=>r.root)).size===0&&
 roots.length-names.size===0&&
 roots.filter(r=>r.tier==='verified').length===10&&
 roots.filter(r=>r.tier==='basic').length===9292);
const byLen={};roots.forEach(r=>{byLen[r.letters.length]=
 (byLen[r.letters.length]||0)+1;});
check('byLength recomputed',byLen[3]===6560&&byLen[4]===2559&&
 byLen[5]===183&&meta.audit.byLength[3]===6560);
check('completeness recomputed',
 completeness.coverageStandard.union===9302&&
 completeness.coverageStandard.bare===12&&
 completeness.coverageStandard.lexiconRoots===9290&&
 completeness.coverageStandard.complete4===1619&&
 meta.audit.bare===12);
check('disputed recomputed',conflict.conflicts.length===234&&
 meta.audit.disputed===234);
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
check('quran verbatim',Object.keys(quran.verses).length===6236&&
 Object.entries(quran.verses).every(([r,t])=>rawMap.get(r)===t));
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']&&
 meaningsRawText().includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('gold recomputed',coverage.goldCorrectDistinct===14529&&
 coverage.goldCoveredDistinct===14544&&coverage.wrongDistinct===12&&
 coverage.goldParticleOverrideDistinct===0&&
 coverage.analyzedDistinctPct===98.53);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
const btnIds=[...navHtml.matchAll(/class="browse-btn" id="(\w+)"/g)].map(m=>m[1]);
check('reachability',meta.reachability.views===viewIds.length&&
 viewIds.includes('finalRootAuditView')&&
 meta.reachability.navButtons===btnIds.length&&
 btnIds.includes('finalRootAuditBtn'));
const layers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').map(d=>d.name).sort();
check('layers',meta.reachability.dataLayers===layers.length&&
 layers.includes('final-root-audit'));
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
check('suites counted',meta.summary.suites===suites.length&&
 meta.summary.runnerJobs===suites.length+2&&
 suites.includes('test-final-root-audit.mjs'));
check('ui lazy',html.includes('id="finalRootAuditView"')&&
 html.includes("fetch('data/final-root-audit/index.json')")&&
 html.includes('id="finalRootAuditBtn"')&&
 html.includes('finalRootAuditView.hidden = view !== finalRootAuditView'));
for(const f of ['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v122 no precache',sw.includes('arumah-static-v149')&&
  !/PRECACHE_URLS[\s\S]*?data\/final-root-audit/.test(sw));}
check('limits declared',meta.limits.length===4&&
 meta.declaration.includes('المصحف حرفي'));
console.log('test-final-root-audit',passed+'/'+total);
process.exit(passed===total?0:1);
