/* Phase 80 test: final gate status/report recomputed. */
import fs from 'node:fs'; import path from 'node:path';
import { meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/final-gate/index.json').meta;
const html=raw('index.html');
check('phase80',meta.phase===80&&meta.name==='Final Gate');
check('final status',meta.finalStatus==='COMPLETE WITH DOCUMENTED LIMITATIONS'&&
 meta.statusReason.includes('الفحص البصري'));
check('held v80/v130',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false&&
 meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.lemmas===4284&&
 meta.inventory.forms===16629&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728&&meta.inventory.coveragePct===98.53&&
 meta.inventory.goldCorrect===14529&&meta.inventory.goldCovered===14544&&
 meta.inventory.wrong===12&&meta.inventory.override===0);
check('rows 11/11 fixes 0',meta.rows.length===11&&
 meta.rows.every(r=>r.pass)&&meta.summary.passed===11&&
 meta.summary.failed===0&&meta.summary.fixes===0);
check('report 12 sections',meta.report.length===12&&
 meta.report.map(s=>s.id).join(',')===
 'system,data,root-coverage,quality,nlp,search,ai,performance,security,ux,testing,benchmark'&&
 meta.report.every(s=>s.lines.length>0&&
  s.lines.every(l=>l.label&&l.value)));
const gap=read('data/final-gap-analysis/index.json').meta;
check('gaps carried',meta.summary.gaps===24&&
 meta.summary.criticalDefects===0&&gap.summary.gaps===24&&
 gap.summary.filledWithoutSource===0);
const comp=read('data/final-completeness/index.json').meta;
check('completeness carried',comp.summary.requirements===81&&
 comp.summary.complete===79);
const wi=read('data/word-index.json');
check('controls',wi['كتاب']==='ك-ت-ب'&&wi['يبكون']==='ب-ك-و'&&
 !wi['كمبيوتر']&&wi['منا']==='م-ن-ن');
check('sal untouched',meaningsRawText()
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('markers',Object.values(meta.markers).every(Boolean));
check('ui lazy view',html.includes("fetch('data/final-gate/index.json')")&&
 html.includes('id="finalGateBtn"')&&
 html.includes('finalGateView.hidden = view !== finalGateView')&&
 html.includes('!finalGateView.hidden'));
const count=(s,re)=>(s.match(re)||[]).length;
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
check('nav/views/ids recomputed',
 meta.summary.navButtons===count(navHtml,/class="browse-btn"/g)&&
 meta.summary.views===viewIds.length&&meta.summary.ids===ids.length&&
 ids.length===new Set(ids).size);
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f));
check('suites/runner',meta.summary.suites===suites.length&&
 meta.summary.runnerJobs===suites.length+2&&suites.length===79);
for(const f of ['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v130 no precache',sw.includes('arumah-static-v144')&&
  !/PRECACHE_URLS[\s\S]*?data\/final-gate/.test(sw));}
check('index bytes',meta.inventory.indexBytes===Buffer.byteLength(html));
check('limits declared',meta.limits.length===4);
console.log('final-gate',passed+'/'+total);
process.exit(passed===total?0:1);
