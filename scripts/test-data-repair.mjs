/* Phase 46 test: repair scans independently recomputed; UI core run
   over declared cases; only exact duplicate is safe in staging,
   nothing applied to published data. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
let passed=0,failed=0;
const check=(n,c)=>{if(c)passed++;else{failed++;console.error('FAIL',n);}};
const meta=read('data/data-repair/index.json').meta;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 meaningsArr=loadMeaningsData().meanings,
 patterns=read('data/patterns.json'),
 quality=read('data/data-quality/index.json').meta;
check('meta',meta.phase===46&&meta.schemaVersion===1&&
 meta.name==='DATA REPAIR ENGINE');
check('summary',meta.summary.categories===6&&meta.summary.scans===11&&
 meta.summary.scanChecked===169573&&
 meta.summary.criticalViolations===0&&meta.summary.qualityIssues===16&&
 meta.summary.proposals===16&&meta.summary.queued===16&&
 meta.summary.appliedToPublishedData===0&&
 meta.summary.safePublishedRepairs===0&&meta.summary.cases===7&&
 meta.summary.caseDetected===6&&meta.summary.caseSafe===1&&
 meta.summary.caseQueued===5&&
 meta.summary.autoRepairPublished===false&&meta.summary.backend===false);
check('categories exact',meta.categories.map(c=>c.id).join()===
 'duplicate-roots,duplicate-words,broken-relations,orphan-records,'+
 'missing-sources,invalid-records');
check('category violations',meta.categories.map(c=>c.violations).join()===
 '0,0,0,0,7,0');
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktbVerses===279&&
 meta.inventory.elmVerses===728&&meta.inventory.coveragePct===98.54&&
 meta.inventory.meanings===9290&&meta.inventory.senses===9380&&
 meta.inventory.evidence===85181&&meta.inventory.patterns===41&&
 meta.inventory.qualityIssues===16);
check('gold',meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
check('publish held',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead===
 '7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('proposals all queued safe',meta.proposals.length===16&&
 meta.proposals.every(x=>x.status==='queued'&&
  x.appliedToPublishedData===false&&x.dryRun.publishedDataChanged===0&&
  x.dryRun.naiveFillRejected===true&&x.rootCause&&x.requiredEvidence&&
  x.rollback&&x.queueReason));
check('proposal ids match quality',meta.proposals.map(x=>x.issueId).join()===
 quality.issues.map(x=>x.id).join());
check('safety classes',meta.proposals.filter(
 x=>x.safetyClass==='source-required').length===12&&
 meta.proposals.filter(x=>x.safetyClass==='human-review').length===3&&
 meta.proposals.filter(x=>x.safetyClass==='measurement-gate').length===1);
/* independent recomputation */
const hyph=r=>String(r).split('').join('-');
const rootHyph=new Set(roots.map(x=>hyph(x.root)));
check('dup roots 0',roots.length-new Set(roots.map(x=>x.root)).size===0);
const adv=[];for(let i=0;i<28;i++)adv.push(...read(
 'data/advanced-search/shard-'+String(i).padStart(2,'0')+'.json').records);
check('records 30215 exact dup 0',adv.length===30215&&
 adv.length-new Set(adv.map(x=>JSON.stringify(x))).size===0);
let links=0,broken=0;
for(const[r,vs]of Object.entries(quran.byRoot)){links+=vs.length;
 if(!rootHyph.has(r))broken+=vs.length;
 broken+=vs.length-new Set(vs).size;
 for(const v of vs)if(!quran.verses[v])broken++;}
check('quran relations',links===44056&&broken===0);
const matrix=patterns.matrix.entries;
const pnames=new Set(patterns.patterns.map(x=>x.name));
check('pattern relations',matrix.length===2975&&
 matrix.every(x=>rootHyph.has(x.root)&&pnames.has(x.pattern))&&
 matrix.length-new Set(matrix.map(x=>x.root+'|'+x.pattern)).size===0);
check('word index orphans 0',Object.keys(wordIndex).length===13988&&
 Object.values(wordIndex).every(r=>rootHyph.has(r)));
check('meanings orphans 0',meaningsArr.length===9280&&
 meaningsArr.every(m=>rootHyph.has(m.root)&&m.summary.trim())&&
 meaningsArr.length-new Set(meaningsArr.map(m=>m.root)).size===0);
const kindLen={'ثلاثي':3,'رباعي':4,'خماسي':5};
check('invalid roots 0',roots.every(x=>
 x.letters.join('')===x.root&&x.letters.length>=3&&x.letters.length<=5&&
 (!x.kind||kindLen[x.kind]===x.letters.length)));
check('ui lazy',['dataRepairView','dataRepairBtn',
 'إصلاح البيانات — مركز الإصلاح',"fetch('data/data-repair/index.json')",
 'function repairAnalyze','function repairFilterProposals',
 'function openDataRepair','dataRepairExportBtn',
 'arumah-data-repair-decisions-v1'].every(m=>html.includes(m))&&
 html.split("fetch('data/data-repair/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){
 const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v95 lazy',sw.includes('arumah-static-v155')&&
  !sw.includes('data/data-repair'));}
const raw=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim',mismatch===0&&
 Object.keys(quran.verses).length===6236&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('sal untouched',meaningsArr.find(x=>x.root==='س-أ-ل').summary
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',roots.length===9302&&wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
const a=html.indexOf('/* DATA-REPAIR-CORE-START */'),
 b=html.indexOf('/* DATA-REPAIR-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+
 '\nthis.repairAnalyze=repairAnalyze;'+
 'this.repairFilterProposals=repairFilterProposals;',ctx);
for(const c of meta.cases){
 const r=ctx.repairAnalyze(c.records,['ك-ت-ب']),e=c.expected;
 check('case '+c.id,r.diff.detected===e.detected&&
  r.diff.safeApplied===e.safe&&r.diff.queued===e.queued&&
  r.diff.after===e.after&&r.rollback.length===e.rollbackAfter&&
  r.diff.publishedDataChanged===0&&
  (e.detected===0||r.detected[0].category===c.kind));}
check('filter proposals',ctx.repairFilterProposals(
 meta.proposals,'missing-sources','').length===10&&
 ctx.repairFilterProposals(meta.proposals,'','human-review').length===3&&
 ctx.repairFilterProposals(meta.proposals,'duplicate-roots','').length===0);
check('rollback restores exact duplicate',(()=>{
 const recs=meta.cases[0].records;
 const r=ctx.repairAnalyze(recs,['ك-ت-ب']);
 return r.after.length===1&&r.rollback.length===2&&
  JSON.stringify(r.rollback)===JSON.stringify(recs);})());
console.log(`data-repair: ${passed} passed, ${failed} failed; scans ${meta.summary.scans} checked ${meta.summary.scanChecked} proposals ${meta.summary.proposals} queued ${meta.summary.queued} appliedPublished ${meta.summary.appliedToPublishedData}`);
process.exit(failed?1:0);
