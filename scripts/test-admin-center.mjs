/* Phase 44 test: independent recomputation of admin counts from
   source layer metas, explicit-empty honesty, UI core behavior. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
let passed=0,failed=0;
const check=(n,c)=>{if(c)passed++;else{failed++;console.error('FAIL',n);}};
const meta=read('data/admin-center/index.json').meta;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const quality=read('data/data-quality/index.json').meta,
 completeness=read('data/root-completeness/index.json').meta,
 review=read('data/human-review/index.json').meta,
 conflict=read('data/conflict/index.json').meta,
 missing=read('data/missing-data/index.json').meta,
 versioned=read('data/versioned-data/index.json').meta,
 lineage=read('data/data-lineage/index.json').meta,
 roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 meanings=loadMeaningsData().meanings;
check('meta',meta.phase===44&&meta.schemaVersion===1&&meta.name==='ADMIN CENTER');
check('summary',meta.summary.sections===16&&meta.summary.recorded===13&&
 meta.summary.explicitEmpty===2&&meta.summary.localOnly===1&&
 meta.summary.roots===9302&&meta.summary.records===30215&&
 meta.summary.users===0&&meta.summary.imports===0&&
 meta.summary.backend===false&&meta.summary.accounts===false&&
 meta.summary.auth===false);
check('counts recomputed',meta.summary.reviewTotal===review.summary.total&&
 meta.summary.conflictTotal===conflict.summary.total&&
 meta.summary.conflictResolved===conflict.summary.resolved&&
 meta.summary.missingGaps===missing.summary.gapItems&&
 meta.summary.qualityScore===quality.summary.overallScore&&
 meta.summary.criticalViolations===quality.summary.criticalViolations&&
 meta.summary.completenessAverage===completeness.averageScore&&
 meta.summary.versionLayers===versioned.summary.layers&&
 meta.summary.versionFiles===versioned.summary.files&&
 meta.summary.lineageChains===lineage.summary.chains&&
 meta.summary.lineageGaps===lineage.summary.explicitGapStages);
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
 meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
const ids=['roots','words','sources','dictionaries','imports','reviews',
 'conflicts','missing','quality','completeness','versions','lineage',
 'users','logs','backups','health'];
check('sections exact',meta.sections.map(s=>s.id).join()===ids.join()&&
 meta.sections.every(s=>s.label&&typeof s.count==='number'&&s.detail&&s.source&&
 ['recorded','explicit-empty','local-only'].includes(s.status)));
const sec=id=>meta.sections.find(s=>s.id===id);
check('section counts',sec('roots').count===roots.length&&
 sec('words').count===30215&&sec('dictionaries').count===9&&
 sec('reviews').count===291&&sec('conflicts').count===234&&
 sec('missing').count===26&&sec('versions').count===44&&
 sec('lineage').count===46&&sec('backups').count===123&&
 sec('health').count===0);
check('explicit empty honest',sec('imports').count===0&&
 sec('imports').status==='explicit-empty'&&sec('users').count===0&&
 sec('users').status==='explicit-empty'&&sec('logs').status==='local-only');
check('no fake auth claims',meta.declaration.includes('بلا خادم')&&
 meta.declaration.includes('لا تغيّر البيانات المنشورة')&&
 meta.limitations.some(t=>t.includes('لا ادعاء حماية')));
check('local settings/log',meta.localSettings.storageKey==='arumah-admin-settings-v1'&&
 meta.auditLog.storageKey==='arumah-admin-audit-v1'&&meta.auditLog.cap===200&&
 meta.auditLog.localOnly===true);
check('ui lazy',['adminCenterView','adminCenterBtn','مركز الإدارة',
 "fetch('data/admin-center/index.json')",'function adminFilterSections',
 'function adminAuditAppend','function openAdminCenter','adminExportBtn',
 'arumah-admin-audit-v1'].every(m=>html.includes(m))&&
 html.split("fetch('data/admin-center/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v93 lazy',sw.includes('arumah-static-v154')&&!sw.includes('data/admin-center'));}
const raw=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim',mismatch===0&&Object.keys(quran.verses).length===6236&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('sal untouched',meanings.find(x=>x.root==='س-أ-ل').summary
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',roots.length===9302&&wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
const a=html.indexOf('/* ADMIN-CENTER-CORE-START */'),
 b=html.indexOf('/* ADMIN-CENTER-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+
 '\nthis.adminFilterSections=adminFilterSections;'+
 'this.adminAuditAppend=adminAuditAppend;'+
 'this.adminSettingsNormalize=adminSettingsNormalize;',ctx);
check('filter show empty',ctx.adminFilterSections(meta.sections,true).length===16);
check('filter hide empty',ctx.adminFilterSections(meta.sections,false).length===14);
check('audit append cap',ctx.adminAuditAppend(
 Array.from({length:200},(_,i)=>({event:'x'+i,at:'t'})),'open',200,'now')
 .length===200);
check('audit append keeps newest',ctx.adminAuditAppend(
 [{event:'a',at:'1'}],'export-report',200,'2')[1].event==='export-report');
check('settings normalize',ctx.adminSettingsNormalize({density:'compact',
 showExplicitEmpty:false}).density==='compact'&&
 ctx.adminSettingsNormalize({density:'bogus'}).density==='comfortable'&&
 ctx.adminSettingsNormalize(null).showExplicitEmpty===true);
console.log(`admin-center: ${passed} passed, ${failed} failed; sections ${meta.summary.sections} recorded ${meta.summary.recorded} empty ${meta.summary.explicitEmpty} quality ${meta.summary.qualityScore}`);
process.exit(failed?1:0);
