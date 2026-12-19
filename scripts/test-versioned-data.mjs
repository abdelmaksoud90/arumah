/* Phase 42 test: independent recomputation of every published-data
   file hash, layer hash, dataset hash, and changelog record. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const gates=path.resolve(root,'../../arumah-gates');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const sha=b=>crypto.createHash('sha256').update(b).digest('hex');
let passed=0,failed=0;
const check=(n,c)=>{if(c)passed++;else{failed++;console.error('FAIL',n);}};
const meta=read('data/versioned-data/index.json').meta;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
check('meta',meta.phase===42&&meta.schemaVersion===1&&
 meta.datasetVersion==='arumah-data-phase42-2026-12-14');
check('summary',meta.summary.layers===44&&meta.summary.files===1119&&
 meta.summary.bytes===meta.layers.reduce((a,l)=>a+l.bytes,0)&&meta.summary.schemaVersioned===32&&
 meta.summary.legacyUnversioned===12&&meta.summary.changelogEntries===24&&
 meta.summary.missingGateRecords===18);
check('inventory',meta.inventory.roots===9302&&meta.inventory.records===30215&&
 meta.inventory.verses===6236&&meta.inventory.quranMismatch===0&&
 meta.inventory.ktbVerses===279&&meta.inventory.elmVerses===728&&
 meta.inventory.coveragePct===98.54&&meta.inventory.meanings===9290&&
 meta.inventory.senses===9380&&meta.inventory.evidence===85181&&
 meta.inventory.patterns===41);
check('gold',meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
check('publish held',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false&&
 meta.publishState.syncEntries===217);
check('excluded raw+self',meta.summary.excluded.join()===
 'data/raw,data/versioned-data'&&
 !meta.layers.some(l=>l.id==='raw'||l.id==='versioned-data'));
check('unique layers',new Set(meta.layers.map(l=>l.id)).size===44);
check('every layer complete',meta.layers.every(l=>l.label&&l.path&&l.version&&
 l.contentHash.length===64&&l.files===l.fileHashes.length&&l.bytes>0&&
 l.counts&&Object.keys(l.counts).length>0&&l.source&&
 l.rollback.targetContentHash===l.contentHash&&l.rollback.method&&
 l.rollback.previousContentHash===null));
/* whole-set hash recomputation */
let fileMismatches=0,layerMismatches=0,filesSeen=0,bytesSeen=0;
const seenPaths=new Set();
for(const l of meta.layers){
 let bytes=0;
 for(const f of l.fileHashes){
  filesSeen++;seenPaths.add(f.path);
  const b=fs.readFileSync(path.join(root,f.path));
  bytes+=b.length;
  if(b.length!==f.bytes||sha(b)!==f.sha256)fileMismatches++;}
 bytesSeen+=bytes;
 const canonical=l.fileHashes.map(f=>f.path+'\0'+f.bytes+'\0'+f.sha256).join('\n');
 if(bytes!==l.bytes||sha(Buffer.from(canonical,'utf8'))!==l.contentHash)
  layerMismatches++;}
check('all 1119 file hashes recomputed',filesSeen===1119&&fileMismatches===0);
check('all 44 layer hashes recomputed',layerMismatches===0&&bytesSeen===meta.summary.bytes);
check('no duplicate file paths',seenPaths.size===1119);
const datasetHash=sha(Buffer.from(meta.layers.map(l=>
 l.id+'\0'+l.bytes+'\0'+l.contentHash).join('\n'),'utf8'));
check('dataset hash recomputed',datasetHash===meta.datasetHash);
/* every published data file is in the manifest */
function walk(abs,rel,out){for(const e of fs.readdirSync(abs,{withFileTypes:true})){
 const r=rel+'/'+e.name;
 if(e.isDirectory())walk(path.join(abs,e.name),r,out);else out.push(r);}}
const disk=[];
for(const name of fs.readdirSync(path.join(root,'data')).sort()){
 if(name==='raw'||name==='versioned-data'||name==='data-lineage'||name==='admin-center'||name==='import'||name==='data-repair'||name==='backup-restore'||name==='dashboard'||name==='analytics'||name==='ux-ui'||name==='design-system'||name==='rtl'||name==='mobile'||name==='accessibility'||name==='performance'||name==='scalability'||name==='security'||name==='api'||name==='offline'||name==='benchmark'||name==='benchmark-dataset'||name==='adversarial'||name==='automated-testing'||name==='regression'||name==='system-test'||name==='final-rebuild'||name==='final-root-audit'||name==='final-code-audit'||name==='code-cleanup'||name==='documentation'||name==='final-security'||name==='final-performance'||name==='final-ux'||name==='final-scientific'||name==='final-ai'||name==='final-benchmark'||name==='final-regression'||name==='final-gap-analysis'||name==='final-completeness'||name==='final-gate')continue; /* طبقات ما بعد المرحلة 42 */
 const abs=path.join(root,'data',name);
 if(fs.statSync(abs).isDirectory())walk(abs,'data/'+name,disk);
 else disk.push('data/'+name);}
check('manifest covers disk exactly',disk.length===1119&&
 disk.every(p=>seenPaths.has(p)));
const layer=id=>meta.layers.find(l=>l.id===id);
check('core counts',layer('roots.json').counts.roots===9302&&
 layer('quran.json').counts.verses===6236&&
 layer('quran.json').counts.rootVerseLinks===44056&&
 layer('word-index.json').counts.entries===13988&&
 layer('meanings').counts.meanings===9280&&
 layer('patterns.json').counts.patterns===41);
check('legacy explicit',layer('roots.json').schemaVersion===null&&
 layer('roots.json').versionStatus===
 'legacy-recorded-before-version-manifest'&&
 layer('missing-data').schemaVersion===1&&
 layer('missing-data').introducedPhase===41);
/* changelog from gate records */
check('changelog 24 phases 17-41 minus 22',
 meta.changelog.length===24&&meta.changelog[0].phase===17&&
 meta.changelog.at(-1).phase===41&&
 !meta.changelog.some(c=>c.phase===22));
check('missing gate records explicit',
 meta.missingGateRecords.join()===Array.from({length:17},(_,i)=>i).concat(22).join());
check('every changelog complete',meta.changelog.every(c=>
 'previousValue'in c&&c.newValue&&c.date&&c.source&&c.reason&&c.actor&&c.rollback));
let changelogMismatches=0;
for(const c of meta.changelog){
 const j=JSON.parse(fs.readFileSync(path.join(gates,
  'phase'+c.phase+'-gate.json'),'utf8'));
 if((j.name||('PHASE '+c.phase))!==c.name||
    (j.decision||null)!==c.decision)changelogMismatches++;}
check('changelog matches gate records',changelogMismatches===0);
const c41=meta.changelog.at(-1);
check('phase41 previous/new',c41.previousValue.indexBytes===1424723&&
 c41.newValue.indexBytes===1435777&&c41.newValue.publishFiles===111&&
 c41.status==='held-local-no-publish');
check('published vs held',meta.changelog.filter(c=>c.status==='published-live').length===14&&
 meta.changelog.filter(c=>c.status==='held-local-no-publish').length===10);
check('current change',meta.currentChange.phase===42&&
 meta.currentChange.previousValue.indexBytes===1435777&&
 meta.currentChange.previousValue.serviceWorker==='v90'&&
 meta.currentChange.newValue.serviceWorker==='v91'&&
 meta.currentChange.newValue.indexBytes===1449759&& /* Phase 42 historical size */
 meta.currentChange.rollback.includes('phase42-backup'));
check('protocol fields',meta.changeProtocol.requiredFields.join()===
 'previousValue,newValue,date,source,reason,actor,rollback');
check('ui lazy',['versionedDataView','versionedDataBtn','البيانات المُصدَّرة',
 "fetch('data/versioned-data/index.json')",'function versionedLayerFilter',
 'function versionedChangeValidate','function openVersionedData',
 'versionedExportBtn','versionedChangeExportBtn'].every(m=>html.includes(m))&&
 html.split("fetch('data/versioned-data/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v91 lazy',sw.includes('arumah-static-v155')&&!sw.includes('data/versioned-data'));}
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 wordIndex=read('data/word-index.json'),meanings=loadMeaningsData().meanings;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim',mismatch===0&&Object.keys(quran.verses).length===6236&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('sal untouched',meanings.find(x=>x.root==='س-أ-ل').summary
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',roots.length===9302&&wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
const a=html.indexOf('/* VERSIONED-DATA-CORE-START */'),
 b=html.indexOf('/* VERSIONED-DATA-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+
 '\nthis.versionedLayerFilter=versionedLayerFilter;'+
 'this.versionedChangeValidate=versionedChangeValidate;',ctx);
check('filter all',ctx.versionedLayerFilter(meta.layers,'','').items.length===44);
check('filter schema',ctx.versionedLayerFilter(meta.layers,'','schema-versioned').items.length===32);
check('filter legacy',ctx.versionedLayerFilter(meta.layers,'',
 'legacy-recorded-before-version-manifest').items.length===12);
check('filter evidence',ctx.versionedLayerFilter(meta.layers,'evidence','').items.length===1);
check('filter arabic',ctx.versionedLayerFilter(meta.layers,'الأدلة','').items.length===1);
check('filter empty honest',ctx.versionedLayerFilter(meta.layers,'كمبيوتر','').items.length===0);
check('change valid',ctx.versionedChangeValidate({previousValue:'a',newValue:'b',
 date:'2026-12-14',source:'s',reason:'r',actor:'system',rollback:'backup'}).valid);
const bad=ctx.versionedChangeValidate({previousValue:'a',newValue:'',date:'2026-12-14'});
check('change invalid lists missing',!bad.valid&&
 bad.missing.join()==='newValue,source,reason,actor,rollback');
check('change empty invalid',ctx.versionedChangeValidate(null).missing.length===7);
console.log(`versioned-data: ${passed} passed, ${failed} failed; layers ${meta.summary.layers} files ${meta.summary.files} bytes ${meta.summary.bytes} changelog ${meta.summary.changelogEntries} datasetHash ${meta.datasetHash.slice(0,12)}`);
process.exit(failed?1:0);
