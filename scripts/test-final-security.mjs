/* Phase 71 test: final security rescan recomputed independently,
   guards extracted from shipped code and executed on attack cases. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/final-security/index.json').meta;
const html=raw('index.html');
check('phase71',meta.phase===71&&meta.name==='Final Security Check');
check('held',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728&&meta.inventory.coveragePct===98.54&&
 meta.inventory.goldCorrect===14529&&meta.inventory.goldCovered===14544&&
 meta.inventory.wrong===12&&meta.inventory.override===0);
check('local index measured',meta.local.indexBytes===Buffer.byteLength(html)&&
 meta.local.indexSha256===
  crypto.createHash('sha256').update(html).digest('hex'));
check('rows all pass',meta.rows.length===12&&
 meta.rows.every(c=>c.pass&&c.evidence.length>0)&&
 meta.summary.passed===12&&meta.summary.failed===0&&meta.summary.fixes===0);
const count=(s,re)=>(s.match(re)||[]).length;
/* إعادة مسح المصارف */
const innerWrites=[...html.matchAll(/\.innerHTML\s*=\s*([^;]+);/g)]
 .map(m=>m[1].trim());
check('xss sinks recomputed',
 meta.sinks.innerHTMLWrites===innerWrites.length&&
 meta.sinks.innerHTMLNonEmptyWrites===
  innerWrites.filter(v=>v!=="''"&&v!=='""').length&&
 meta.sinks.innerHTMLNonEmptyWrites===0&&
 meta.sinks.evalCalls===count(html,/\beval\s*\(/g)&&meta.sinks.evalCalls===0&&
 meta.sinks.newFunction===0&&meta.sinks.insertAdjacentHTML===0&&
 meta.sinks.outerHTMLWrites===0&&meta.sinks.inlineEventHandlers===0&&
 meta.sinks.javascriptUrls===0&&meta.sinks.iframes===0&&
 meta.sinks.externalScripts===0&&meta.sinks.objectAssign===0&&
 meta.sinks.postMessage===0&&
 meta.sinks.textContentUses===count(html,/\.textContent/g));
/* إعادة مسح الأسرار */
const secretRes=[/ghp_[A-Za-z0-9]{20,}/,/github_pat_[A-Za-z0-9_]{20,}/,
 /sk-[A-Za-z0-9]{20,}/,/AKIA[0-9A-Z]{16}/,
 /-----BEGIN [A-Z ]*PRIVATE KEY-----/,/Bearer [A-Za-z0-9._-]{20,}/];
let hits=0,scanned=0;
const scan=p=>{scanned++;const s=raw(p);
 for(const re of secretRes)hits+=count(s,new RegExp(re.source,'g'));};
scan('index.html');scan('sw.js');scan('assets/sw.js');scan('README.md');
for(const f of fs.readdirSync(path.join(root,'docs')).sort())scan('docs/'+f);
for(const f of fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>f.endsWith('.mjs')).sort())scan('scripts/'+f);
check('secrets recomputed',hits===0&&meta.summary.secretHits===0&&
 meta.summary.scannedFiles===scanned&&scanned>meta.summary.phase57ScannedFiles);
/* الروابط */
const blankLinks=count(html,/target="_blank"/g);
const dynamicHrefs=[...html.matchAll(/a\.href = ([^;]+);/g)].map(m=>m[1].trim());
check('links recomputed',meta.links.blankLinks===blankLinks&&
 meta.links.blankNoopener>=blankLinks&&
 meta.links.dynamicHrefs===dynamicHrefs.length&&
 meta.links.guardedHrefs===
  dynamicHrefs.filter(v=>v.startsWith('safeExternalHref(')).length);
/* تنفيذ الحارسين المستخرجين من الكود */
const hrefFn=html.match(/function safeExternalHref[\s\S]*?\n        \}/);
const csvFn=html.match(/function csvCell[\s\S]*?\n        \}/);
let guardsOk=false;
if(hrefFn&&csvFn){
 const safeExternalHref=eval('('+hrefFn[0].replace('function safeExternalHref',
  'function')+')');
 const csvCell=eval('('+csvFn[0].replace('function csvCell','function')+')');
 guardsOk=safeExternalHref('https://example.com/x')==='https://example.com/x'&&
  safeExternalHref('http://example.com')==='http://example.com'&&
  safeExternalHref('javascript:alert(1)')==='#'&&
  safeExternalHref('data:text/html,x')==='#'&&
  safeExternalHref('')==='#'&&safeExternalHref(null)==='#'&&
  csvCell('=2+2').includes("'=2+2")&&csvCell(' =2+2').includes("' =2+2")&&
  csvCell('+1').includes("'+1")&&csvCell('@x').includes("'@x")&&
  csvCell('كتاب')==='كتاب';}
check('guards executed on attacks',guardsOk);
const quran=read('data/quran.json'),wordIndex=read('data/word-index.json'),
 coverage=read('data/analyzer-coverage.json').summary;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
check('quran verbatim',Object.keys(quran.verses).length===6236&&
 Object.entries(quran.verses).every(([r,t])=>rawMap.get(r)===t)&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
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
 layers.length===75&&layers.includes('final-security'));
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
const btnIds=[...navHtml.matchAll(/class="browse-btn" id="(\w+)"/g)].map(m=>m[1]);
check('reachability',meta.reachability.views===viewIds.length&&
 viewIds.length===65&&viewIds.includes('finalSecurityView')&&
 meta.reachability.navButtons===btnIds.length&&btnIds.length===59&&
 btnIds.includes('finalSecurityBtn'));
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
check('suites counted',meta.summary.suites===suites.length&&
 suites.length===81&&meta.summary.runnerJobs===suites.length+2&&
 suites.includes('test-final-security.mjs'));
check('ui lazy',html.includes('id="finalSecurityView"')&&
 html.includes("fetch('data/final-security/index.json')")&&
 html.includes('id="finalSecurityBtn"')&&
 html.includes('finalSecurityView.hidden = view !== finalSecurityView'));
for(const f of ['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v122 no precache',sw.includes('arumah-static-v154')&&
  !/PRECACHE_URLS[\s\S]*?data\/final-security/.test(sw));}
check('limits declared',meta.limits.length===4&&
 meta.declaration.includes('المصحف حرفي'));
console.log('test-final-security',passed+'/'+total);
process.exit(passed===total?0:1);
