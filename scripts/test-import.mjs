/* Phase 45 test: import core (extracted from index) run over the
   declared cases against real roots/meanings context; staging only,
   source+license required, no auto-merge. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
let passed=0,failed=0;
const check=(n,c)=>{if(c)passed++;else{failed++;console.error('FAIL',n);}};
const meta=read('data/import/index.json').meta;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 meaningsArr=loadMeaningsData().meanings;
check('meta',meta.phase===45&&meta.schemaVersion===1&&meta.name==='IMPORT ENGINE');
check('summary',meta.summary.formats===6&&meta.summary.schemas===3&&
 meta.summary.cases===10&&meta.summary.caseRecords===15&&
 meta.summary.expectedStaged===8&&meta.summary.expectedAdd===5&&
 meta.summary.expectedReview===3&&meta.summary.expectedRejected===6&&
 meta.summary.expectedDuplicates===1&&meta.summary.expectedConflicts===2&&
 meta.summary.autoMerge===false&&meta.summary.networkFetch===false&&
 meta.summary.backend===false&&meta.summary.stagingCap===500);
check('formats exact',meta.formats.map(f=>f.id).join()===
 'json,csv,xml,txt,sql,api'&&meta.formats.every(f=>f.network===false));
check('schemas source+license required',meta.schemas.every(s=>
 s.required.includes('source')&&s.required.includes('license')));
check('inventory',meta.inventory.roots===9302&&meta.inventory.records===30215&&
 meta.inventory.verses===6236&&meta.inventory.quranMismatch===0&&
 meta.inventory.ktbVerses===279&&meta.inventory.elmVerses===728&&
 meta.inventory.coveragePct===98.53&&meta.inventory.meanings===9176&&
 meta.inventory.senses===9266&&meta.inventory.evidence===85181&&
 meta.inventory.patterns===41);
check('gold',meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
check('publish held',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false&&
 meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('no merge declaration',meta.declaration.includes('لا دمج آلي')&&
 meta.limitations.some(t=>t.includes('لا جلب من رابط')));
check('ui lazy',['importView','importBtn','الاستيراد — تجهيز محلي',
 "fetch('data/import/index.json')",'function importParse',
 'function importValidate','function openImport','importExportBtn',
 'arumah-import-staging-v1'].every(m=>html.includes(m))&&
 html.split("fetch('data/import/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v94 lazy',sw.includes('arumah-static-v144')&&!sw.includes('data/import'));}
const raw=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim',mismatch===0&&Object.keys(quran.verses).length===6236&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('sal untouched',meaningsArr.find(x=>x.root==='س-أ-ل').summary
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',roots.length===9302&&wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
const a=html.indexOf('/* IMPORT-CORE-START */'),
 b=html.indexOf('/* IMPORT-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+
 '\nthis.importParse=importParse;this.importValidate=importValidate;'+
 'this.importMapRecord=importMapRecord;this.importNormalizeRoot=importNormalizeRoot;',ctx);
const meanings={};meaningsArr.forEach(m=>meanings[m.root]=m.summary);
const context={roots:roots.map(x=>x.root),meanings};
for(const c of meta.cases){
 const p=ctx.importParse(c.format,c.input);
 const r=ctx.importValidate(p.records,context);
 const e=c.expected;
 check('case '+c.id,r.diff.parsed===e.parsed&&r.diff.staged===e.staged&&
  r.diff.add===e.add&&r.diff.review===e.review&&
  r.diff.rejected===e.rejected&&r.diff.duplicates===e.duplicates&&
  r.diff.conflicts===e.conflicts&&r.diff.autoMerge===false&&
  p.parseErrors.length===(e.parseErrors||0));
}
check('arabic aliases mapped',(()=>{const r=ctx.importMapRecord(
 {'النوع':'meaning','الجذر':'أ-ح-و','المعنى':'س','المصدر':'م','الترخيص':'CC0'});
 return r.type==='meaning'&&r.root==='أ-ح-و'&&r.summary==='س'&&r.license==='CC0';})());
check('root normalize',ctx.importNormalizeRoot('كتب')==='ك-ت-ب'&&
 ctx.importNormalizeRoot('ك-ت-ب')==='ك-ت-ب'&&ctx.importNormalizeRoot('abc')==='');
check('csv quoted comma',ctx.importParse('csv',
 'type,name,source,license\nsource,"أ, ب",ناشر,CC0').records[0].name==='أ, ب');
check('sql non-insert rejected',ctx.importParse('sql',
 'DELETE FROM roots;').parseErrors.length===1);
check('existing meaning exact duplicate',(()=>{const m=meaningsArr[0];
 const r=ctx.importValidate([{type:'meaning',root:m.root,summary:m.summary,
  source:'x',license:'CC0',quote:'q',quoteType:'بالمعنى'}],context);
 return r.diff.duplicates===1&&r.diff.staged===0;})());
console.log(`import: ${passed} passed, ${failed} failed; cases ${meta.summary.cases} staged ${meta.summary.expectedStaged} rejected ${meta.summary.expectedRejected} conflicts ${meta.summary.expectedConflicts}`);
process.exit(failed?1:0);
