/* Phase 63 test: automated-testing inventory recomputed. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/automated-testing/index.json').meta;
const html=raw('index.html');
check('phase63',meta.phase===63&&meta.name==='Automated Testing');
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
const files=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
check('all suites inventoried',meta.suites.length===files.length&&
 meta.summary.suites===files.length&&
 files.every((f,i)=>meta.suites[i].file==='scripts/'+f));
check('suite hashes sizes',meta.suites.every(s=>{
 const t=raw(s.file);return s.bytes===Buffer.byteLength(t)&&
  s.sha256===crypto.createHash('sha256').update(t).digest('hex')&&
  s.staticCheckCalls===(t.match(/\bcheck\s*\(/g)||[]).length;}));
const catIds=['unit','integration','api','database','search','e2e',
 'accessibility','performance','security'];
check('nine categories',meta.categories.length===9&&
 catIds.every((id,i)=>meta.categories[i].id===id)&&
 meta.categories.every(c=>c.suites>0&&c.suites===c.names.length));
check('category partition',meta.categories.reduce((s,c)=>s+c.suites,0)===
 meta.suites.length&&new Set(meta.suites.map(s=>s.name)).size===
 meta.suites.length);
check('summary sums',meta.summary.staticCheckCalls===
 meta.suites.reduce((s,x)=>s+x.staticCheckCalls,0)&&
 meta.summary.suiteBytes===meta.suites.reduce((s,x)=>s+x.bytes,0)&&
 meta.summary.extraRunners===2);
const runner=raw('scripts/run-all-tests.mjs');
check('runner flaky rerun',runner.includes('FLAKY')&&
 runner.includes('again=run(job)')&&runner.includes('600000'));
check('runner coverage json only',runner.includes("'-coverage.json'")&&
 !runner.includes("data/analyzer-coverage"));
check('runner exit honest',runner.includes('summary.failed||summary.flaky?1:0'));
check('coverage suite special',meta.suites.some(s=>
 s.name==='test-analyzer-coverage'&&s.special&&
 s.special.includes('--json')));
check('ui lazy',html.includes('id="automatedTestingView"')&&
 html.includes("fetch('data/automated-testing/index.json')")&&
 html.includes('id="automatedTestingBtn"'));
for(const f of ['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v122 no precache',sw.includes('arumah-static-v154')&&
  !/PRECACHE_URLS[\s\S]*?data\/automated-testing/.test(sw));}
const quran=read('data/quran.json'),rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
check('quran verbatim',Object.keys(quran.verses).length===6236&&
 Object.entries(quran.verses).every(([r,t])=>rawMap.get(r)===t)&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
console.log('automated-testing',passed+'/'+total);
process.exit(passed===total?0:1);
