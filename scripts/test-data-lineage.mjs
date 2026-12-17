/* Phase 43 test: independent recomputation of every lineage chain
   hash, stage status, record-type count, and UI core filter. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
let passed=0,failed=0;
const check=(n,c)=>{if(c)passed++;else{failed++;console.error('FAIL',n);}};
const meta=read('data/data-lineage/index.json').meta;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
check('meta',meta.phase===43&&meta.schemaVersion===1&&meta.name==='DATA LINEAGE');
check('summary',meta.summary.chains===46&&meta.summary.publishedLayers===45&&
 meta.summary.rawFiles===123&&meta.summary.totalStages===276&&
 meta.summary.recordedStages===241&&meta.summary.explicitGapStages===30&&
 meta.summary.notApplicableStages===5&&meta.summary.fullyResolvedLayers===30&&
 meta.summary.layersWithGaps===15&&meta.summary.withBuildScript===42&&
 meta.summary.withRecordedSource===38&&meta.summary.liveLayers===34&&
 meta.summary.heldLayers===11&&meta.summary.recordTypes===13);
check('inventory',meta.inventory.roots===9302&&meta.inventory.records===30215&&
 meta.inventory.verses===6236&&meta.inventory.quranMismatch===0&&
 meta.inventory.ktbVerses===279&&meta.inventory.elmVerses===728&&
 meta.inventory.coveragePct===98.53&&meta.inventory.meanings===9290&&
 meta.inventory.senses===9380&&meta.inventory.evidence===85181&&
 meta.inventory.patterns===41);
check('gold',meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
check('publish held',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false&&
 meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('stages order',meta.stages.map(s=>s.id).join()===
 'raw,parsed,normalized,structured,enriched,published');
check('unique chains',new Set(meta.chains.map(c=>c.id)).size===46&&
 !meta.chains.some(c=>c.id==='data-lineage'));
check('every chain complete',meta.chains.every(c=>c.label&&c.path&&
 c.contentHash.length===64&&c.files>0&&c.bytes>0&&c.publishState&&
 c.stages.length===6&&
 c.stages.map(s=>s.stage).join()==='raw,parsed,normalized,structured,enriched,published'&&
 c.stages.every(s=>['recorded','explicit-gap','not-applicable'].includes(s.status)&&s.detail)&&
 c.unresolvedStages===c.stages.filter(s=>s.status==='explicit-gap').length));
/* whole-set hash recomputation from disk */
function walk(abs,rel,out){for(const e of fs.readdirSync(abs,{withFileTypes:true})
 .sort((a,b)=>a.name.localeCompare(b.name,'ar'))){
  const r=rel+'/'+e.name,a=path.join(abs,e.name);
  if(e.isDirectory())walk(a,r,out);
  else{const b=fs.readFileSync(a);
   out.push({path:r,bytes:b.length,sha256:sha(b)});}}}
let hashMismatches=0,countMismatches=0;
const diskLayers=fs.readdirSync(path.join(root,'data')).sort()
 .filter(n=>n!=='data-lineage'&&n!=='admin-center'&&n!=='import'&&n!=='data-repair'&&n!=='backup-restore'&&n!=='dashboard'&&n!=='analytics'&&n!=='ux-ui'&&n!=='design-system'&&n!=='rtl'&&n!=='mobile'&&n!=='accessibility'&&n!=='performance'&&n!=='scalability'&&n!=='security'&&n!=='api'&&n!=='offline'&&n!=='benchmark'&&n!=='benchmark-dataset'&&n!=='adversarial'&&n!=='automated-testing'&&n!=='regression'&&n!=='system-test'&&n!=='final-rebuild'&&n!=='final-root-audit'&&n!=='final-code-audit'&&n!=='code-cleanup'&&n!=='documentation'&&n!=='final-security'&&n!=='final-performance'&&n!=='final-ux'&&n!=='final-scientific'&&n!=='final-ai'&&n!=='final-benchmark'&&n!=='final-regression'&&n!=='final-gap-analysis'&&n!=='final-completeness'&&n!=='final-gate');
check('chains cover disk exactly',diskLayers.length===46&&
 diskLayers.every(n=>meta.chains.some(c=>c.id===n)));
for(const c of meta.chains){
 const abs=path.join(root,c.path),files=[];
 if(fs.statSync(abs).isDirectory())walk(abs,c.path,files);
 else{const b=fs.readFileSync(abs);
  files.push({path:c.path,bytes:b.length,sha256:sha(b)});}
 const h=sha(Buffer.from(files.map(f=>f.path+'\0'+f.bytes+'\0'+f.sha256).join('\n'),'utf8'));
 if(h!==c.contentHash)hashMismatches++;
 if(files.length!==c.files||files.reduce((s,f)=>s+f.bytes,0)!==c.bytes)countMismatches++;}
check('all 46 content hashes recomputed',hashMismatches===0);
check('all file/byte counts recomputed',countMismatches===0);
/* stage statuses recomputed from source/script/phase presence */
let stageMismatches=0;
for(const c of meta.chains){
 if(c.id==='raw')continue;
 const expect={
  raw:c.source?'recorded':'explicit-gap',
  parsed:c.buildScript?'recorded':'explicit-gap',
  normalized:c.buildScript?'recorded':'explicit-gap',
  structured:c.buildScript?'recorded':'explicit-gap',
  enriched:c.phase!==null?'recorded':'explicit-gap',
  published:'recorded'};
 for(const s of c.stages)if(s.status!==expect[s.stage])stageMismatches++;
 if(c.buildScript&&!fs.existsSync(path.join(root,c.buildScript)))stageMismatches++;}
check('stage statuses recomputed',stageMismatches===0);
const chain=id=>meta.chains.find(c=>c.id===id);
check('raw chain',chain('raw').files===123&&
 chain('raw').publishState==='raw-never-published'&&
 chain('raw').stages[0].status==='recorded'&&
 chain('raw').stages.slice(1).every(s=>s.status==='not-applicable'));
check('roots explicit gaps',chain('roots.json').unresolvedStages===5&&
 chain('roots.json').buildScript===null&&chain('roots.json').source===null);
check('evidence resolved',chain('evidence').unresolvedStages===0&&
 chain('evidence').phase===19&&
 chain('evidence').buildScript==='scripts/build-evidence.mjs');
check('held layers',meta.chains.filter(c=>c.publishState==='held-local-no-publish')
 .every(c=>c.phase>31)&&meta.chains.filter(c=>c.publishState==='published-live-v80')
 .every(c=>c.phase===null||c.phase<=31));
check('versioned chain',chain('versioned-data').phase===42&&
 chain('versioned-data').unresolvedStages===0);
/* record types recomputed */
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),meanings=loadMeaningsData().meanings;
const rt=id=>meta.recordTypes.find(r=>r.id===id);
check('record types',meta.recordTypes.length===13&&
 rt('roots').count===roots.length&&rt('verses').count===6236&&
 rt('root-verse-links').count===
  Object.values(quran.byRoot).reduce((s,a)=>s+a.length,0)&&
 rt('word-index').count===Object.keys(wordIndex).length&&
 rt('records').count===30215&&rt('lemmas').count===4284&&
 rt('forms').count===16629&&rt('dictionary-entries').count===34884&&
 rt('evidence').count===85181&&rt('senses').count===9380&&
 rt('meanings').count===9290&&rt('patterns').count===41&&
 rt('lexicon-roots').count===9290);
check('record type layers resolve',meta.recordTypes.every(r=>
 r.count>0&&r.provenance&&r.layers.every(l=>chain(l))));
check('ui lazy',['dataLineageView','dataLineageBtn','سلسلة مصدر البيانات',
 "fetch('data/data-lineage/index.json')",'function dataLineageFilter',
 'function dataLineageChainText','function openDataLineage',
 'dataLineageExportBtn'].every(m=>html.includes(m))&&
 html.split("fetch('data/data-lineage/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v93 lazy',sw.includes('arumah-static-v149')&&!sw.includes('data/data-lineage'));}
const raw=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim',mismatch===0&&Object.keys(quran.verses).length===6236&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('sal untouched',meanings.find(x=>x.root==='س-أ-ل').summary
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',roots.length===9302&&wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
const a=html.indexOf('/* DATA-LINEAGE-CORE-START */'),
 b=html.indexOf('/* DATA-LINEAGE-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+
 '\nthis.dataLineageFilter=dataLineageFilter;'+
 'this.dataLineageChainText=dataLineageChainText;',ctx);
check('filter all',ctx.dataLineageFilter(meta.chains,'','').items.length===46);
check('filter resolved',ctx.dataLineageFilter(meta.chains,'','resolved').items.length===31);
check('filter gaps',ctx.dataLineageFilter(meta.chains,'','gaps').items.length===15);
check('filter live',ctx.dataLineageFilter(meta.chains,'','published-live-v80').items.length===34);
check('filter held',ctx.dataLineageFilter(meta.chains,'','held-local-no-publish').items.length===11);
check('filter raw',ctx.dataLineageFilter(meta.chains,'','raw-never-published').items.length===1);
check('filter evidence',ctx.dataLineageFilter(meta.chains,'evidence','').items.length===1);
check('filter arabic',ctx.dataLineageFilter(meta.chains,'الأدلة','').items.length===1);
check('filter empty honest',ctx.dataLineageFilter(meta.chains,'كمبيوتر','').items.length===0);
check('chain text',ctx.dataLineageChainText(chain('evidence'))
 .startsWith('المصدر الخام: موثقة')&&
 ctx.dataLineageChainText(chain('roots.json')).includes('فجوة صريحة'));
console.log(`data-lineage: ${passed} passed, ${failed} failed; chains ${meta.summary.chains} recordedStages ${meta.summary.recordedStages}/${meta.summary.totalStages} gaps ${meta.summary.explicitGapStages}`);
process.exit(failed?1:0);
