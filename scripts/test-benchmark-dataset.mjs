/* Phase 61 test: benchmark dataset items/splits/scoring recomputed. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const size=p=>fs.statSync(path.join(root,p)).size;
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/benchmark-dataset/index.json').meta;
const html=raw('index.html');
check('phase61',meta.phase===61&&meta.name==='Benchmark Dataset');
check('held state',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217);
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728&&meta.inventory.coveragePct===98.54&&
 meta.inventory.goldCorrect===14529&&meta.inventory.goldCovered===14544);
const ids=['common','rare','ambiguous','weak','hamzated','doubled',
 'classical','modern','difficult','spelling-variants'];
check('ten categories',meta.categories.length===10&&
 ids.every((id,i)=>meta.categories[i].id===id));
check('counts 100x9+modern0',meta.categories.every(c=>
 c.count===(c.id==='modern'?0:100))&&meta.summary.items===900&&
 meta.summary.modernItems===0&&meta.items.length===900);
check('unique inputs',meta.summary.uniqueInputs===
 new Set(meta.items.map(i=>i.input)).size);
const splits={train:0,dev:0,test:0};
for(const i of meta.items)splits[i.split]++;
check('splits sum',JSON.stringify(splits)===
 JSON.stringify(meta.summary.splits)&&
 splits.train+splits.dev+splits.test===900);
check('split hash deterministic',meta.items.every(i=>{
 const h=crypto.createHash('sha256')
  .update(i.category+'|'+i.input).digest()[0]%100;
 return i.split===(h<70?'train':h<85?'dev':'test');}));
check('category splits',meta.categories.every(c=>
 c.splits.train+c.splits.dev+c.splits.test===c.count));
/* كل عنصر صيغة يطابق سجله المعجمي؛ وكل عنصر تشكيل يطابق مرشحاته */
const forms=new Map();
for(const f of fs.readdirSync(path.join(root,'data/lexical/forms')))
 if(f.endsWith('.json'))
  for(const r of read('data/lexical/forms/'+f).records)
   forms.set(r.normalizedForm,r);
const diac=new Map();
for(const f of fs.readdirSync(path.join(root,'data/diacritization')))
 if(f.endsWith('.json')&&f!=='index.json')
  for(const[k,v]of Object.entries(read('data/diacritization/'+f).records))
   diac.set(k,v);
let formBad=0,diacBad=0;
for(const i of meta.items){
 if(i.source==='data/lexical/forms/'){
  const f=forms.get(i.input);
  if(!f||f.root!==i.expected.root||f.frequency!==i.frequency)formBad++;}
 else{const d=diac.get(i.input);
  if(!d||d.candidates.length!==
   i.expected.vocalizedCandidates.length)diacBad++;}}
check('form items match records',formBad===0);
check('diac items match records',diacBad===0);
const roots=read('data/roots.json');
const letters=new Map(roots.map(r=>[r.letters.join('-'),r.letters]));
const cat=id=>meta.items.filter(i=>i.category===id);
check('weak roots',cat('weak').every(i=>
 (letters.get(i.expected.root)||[]).some(c=>c==='و'||c==='ي')));
check('hamzated roots',cat('hamzated').every(i=>
 (letters.get(i.expected.root)||[]).includes('أ')));
check('doubled roots',cat('doubled').every(i=>{const l=
 letters.get(i.expected.root)||[];return l.length===3&&l[1]===l[2];}));
check('rare freq1',cat('rare').every(i=>i.frequency===1));
check('ambiguous >=3',cat('ambiguous').every(i=>
 i.expected.vocalizedCandidates.length>=3));
check('spelling >=2',cat('spelling-variants').every(i=>
 i.expected.vocalizedCandidates.length>=2));
check('difficult multi-lemma',cat('difficult').every(i=>
 (forms.get(i.input)?.lemmaLinks||[]).length>1));
check('classical corpus',cat('classical').every(i=>
 i.attestation==='quran-corpus'&&i.firstVerse));
const wi=read('data/word-index.json');
const rooted=meta.items.filter(i=>i.expected.root);
const hits=rooted.filter(i=>wi[i.input]===i.expected.root);
check('root baseline recomputed',
 meta.scoring.baseline.rootAccuracy.correct===hits.length&&
 meta.scoring.baseline.rootAccuracy.total===rooted.length);
check('scoring harness declared',meta.scoring.harness.includes('المقام')&&
 meta.scoring.baseline.patternAccuracy===null);
check('limitations modern+baseline',meta.limitations.length>=5&&
 meta.limitations[0].includes('صفر صريح')&&
 meta.entryCriteria.length>=3);
check('ui lazy view',html.includes('id="benchmarkDatasetView"')&&
 html.includes('id="benchmarkDatasetBtn"')&&
 html.includes("fetch('data/benchmark-dataset/index.json')")&&
 html.includes('بيانات القياس المرجعي'));
check('view wiring',html.includes(
 'benchmarkDatasetView.hidden = view !== benchmarkDatasetView')&&
 html.includes('!benchmarkDatasetView.hidden'));
for(const f of['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v110 no precache',sw.includes('arumah-static-v155')&&
  !/PRECACHE_URLS[\s\S]*?data\/benchmark-dataset/.test(sw));}
check('summary exact',meta.summary.homepageBytes===size('index.html')&&
 meta.summary.navButtons===
 (html.match(/class="browse-btn"/g)||[]).length&&
 meta.summary.views===(html.match(/class="corpus-view"/g)||[]).length&&
 meta.summary.fetchedOnHomepage===false&&meta.summary.precached===false);
check('sources exist',meta.sources.every(s=>
 fs.existsSync(path.join(root,s))));
console.log(`benchmark-dataset: ${passed}/${total}`);
process.exit(passed===total?0:1);
