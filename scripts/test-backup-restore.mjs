/* Phase 47 test: snapshot manifest independently rehashed file by
   file; user-backup core run over declared cases; preview/rollback
   semantics, no deletion, held local. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const shaBuf=b=>crypto.createHash('sha256').update(b).digest('hex');
let passed=0,failed=0;
const check=(n,c)=>{if(c)passed++;else{failed++;console.error('FAIL',n);}};
const meta=read('data/backup-restore/index.json').meta;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 meaningsArr=loadMeaningsData().meanings;
check('meta',meta.phase===47&&meta.schemaVersion===1&&
 meta.name==='BACKUP / RESTORE');
check('summary',meta.summary.snapshotFiles===meta.snapshot.entries.length&&
 meta.summary.snapshotBytes===meta.snapshot.bytes&&
 meta.summary.userKeys===7&&meta.summary.cases===8&&
 meta.summary.selfExcluded===1&&meta.summary.backend===false&&
 meta.summary.accounts===false&&
 meta.summary.restoreDeletesAbsentKeys===false&&
 meta.summary.previewBeforeWrite===true&&
 meta.summary.rollbackStoredLocally===true);
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktbVerses===279&&
 meta.inventory.elmVerses===728&&meta.inventory.coveragePct===98.53&&
 meta.inventory.meanings===317&&meta.inventory.senses===407&&
 meta.inventory.evidence===85181&&meta.inventory.patterns===41);
check('gold',meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
check('publish held',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead===
 '7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('versions phase0+current',meta.versions.length===2&&
 meta.versions[0].id==='phase0-2026-12-13'&&
 meta.versions[0].files===617&&meta.versions[0].bytes===342590101&&
 meta.versions[1].id==='phase47-v96-2026-12-14'&&
 meta.versions[1].rootHash===meta.snapshot.rootHash);
check('user keys exact',meta.userKeys.map(x=>x.key).join()===
 'arumah-research-workspace-v1,arumah-human-review-v1,'+
 'arumah-admin-settings-v1,arumah-admin-audit-v1,'+
 'arumah-zero-result-log-v1,arumah-import-staging-v1,'+
 'arumah-data-repair-decisions-v1');
/* independent whole-manifest rehash against the actual Phase 47
   backup copy (snapshot is a versioned record; later phases change
   the live tree, the backup copy must stay byte-identical) */
const backupSource='/home/hatch/workspace/arumah-backups/phase47-2026-12-14/source';
let bad=0,bytes=0;const seen=new Set();
for(const e of meta.snapshot.entries){
 if(seen.has(e.path))bad++;seen.add(e.path);
 const buf=fs.readFileSync(path.join(backupSource,e.path));
 bytes+=buf.length;
 if(buf.length!==e.bytes||shaBuf(buf)!==e.sha256)bad++;}
check('manifest every backup file byte-identical',bad===0&&
 bytes===meta.snapshot.bytes&&seen.size===meta.snapshot.files);
check('manifest sorted self excluded',
 meta.snapshot.entries.every((e,i,a)=>i===0||a[i-1].path<e.path)&&
 !seen.has('data/backup-restore/index.json')&&
 seen.has('index.html')&&seen.has('data/raw/quran-text-simple.json')&&
 seen.has('scripts/build-backup-restore.mjs'));
const rootHash=shaBuf(Buffer.from(meta.snapshot.entries.map(e=>
 e.path+'\0'+e.bytes+'\0'+e.sha256).join('\n')+'\n','utf8'));
check('root hash recomputed',rootHash===meta.snapshot.rootHash);
check('groups sum',meta.snapshot.groups.reduce((a,g)=>a+g.files,0)===
 meta.snapshot.files&&
 meta.snapshot.groups.reduce((a,g)=>a+g.bytes,0)===meta.snapshot.bytes&&
 meta.snapshot.groups.every(g=>{
  const list=meta.snapshot.entries.filter(e=>e.group===g.id);
  return list.length===g.files&&
   shaBuf(Buffer.from(list.map(e=>e.path+'\0'+e.bytes+'\0'+e.sha256)
    .join('\n')+'\n','utf8'))===g.hash;}));
check('ui lazy',['backupRestoreView','backupRestoreBtn',
 'النسخ الاحتياطي والاستعادة — مركز النسخ',
 "fetch('data/backup-restore/index.json')",
 'function backupCreateUserBundle','function backupValidateUserBundle',
 'function backupRestorePlan','function openBackupRestore',
 'backupUserExportBtn','backupRestorePreviewBtn',
 'backupRestoreApplyBtn','backupRestoreRollbackBtn',
 'arumah-backup-rollback-v1'].every(m=>html.includes(m))&&
 html.split("fetch('data/backup-restore/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){
 const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v96 lazy',sw.includes('arumah-static-v144')&&
  !sw.includes('data/backup-restore'));}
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
const a=html.indexOf('/* BACKUP-RESTORE-CORE-START */'),
 b=html.indexOf('/* BACKUP-RESTORE-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+
 '\nthis.backupCreateUserBundle=backupCreateUserBundle;'+
 'this.backupValidateUserBundle=backupValidateUserBundle;'+
 'this.backupRestorePlan=backupRestorePlan;'+
 'this.backupBundleChecksum=backupBundleChecksum;'+
 'this.backupValueToRaw=backupValueToRaw;',ctx);
const WS='arumah-research-workspace-v1',SET='arumah-admin-settings-v1',
 HR='arumah-human-review-v1';
const store2={[WS]:JSON.stringify({collections:[{id:'c1'}]}),
 [SET]:JSON.stringify({density:'compact'})};
const bundle2=ctx.backupCreateUserBundle(store2,'2026-12-14T00:00:00Z');
check('case export-two-keys',bundle2.keys.length===2&&
 ctx.backupValidateUserBundle(bundle2).valid===true);
const bundle0=ctx.backupCreateUserBundle({},'2026-12-14T00:00:00Z');
check('case export-empty',bundle0.keys.length===0&&
 ctx.backupValidateUserBundle(bundle0).valid===true);
const planAR=ctx.backupRestorePlan(bundle2,
 {[SET]:JSON.stringify({density:'comfortable'})});
check('case restore-add-replace',planAR.valid&&
 planAR.summary.add===1&&planAR.summary.replace===1&&
 planAR.summary.unchanged===0&&planAR.summary.delete===0&&
 Object.keys(planAR.rollback).length===2&&
 planAR.rollback[WS]===null&&
 planAR.rollback[SET]===JSON.stringify({density:'comfortable'}));
const planU=ctx.backupRestorePlan(
 ctx.backupCreateUserBundle({[SET]:store2[SET]},null),
 {[SET]:store2[SET]});
check('case restore-unchanged',planU.valid&&planU.summary.add===0&&
 planU.summary.replace===0&&planU.summary.unchanged===1&&
 Object.keys(planU.rollback).length===1);
const tampered=JSON.parse(JSON.stringify(bundle2));
tampered.data[SET].density='comfortable';
check('case tampered-checksum',
 ctx.backupValidateUserBundle(tampered).valid===false&&
 ctx.backupRestorePlan(tampered,{}).valid===false);
const unknown=JSON.parse(JSON.stringify(bundle2));
unknown.data['arumah-unknown-v1']={x:1};
unknown.checksum=ctx.backupBundleChecksum(unknown);
check('case unknown-key',
 ctx.backupValidateUserBundle(unknown).valid===false);
const wrong=JSON.parse(JSON.stringify(bundle2));
wrong.format='other';wrong.checksum=ctx.backupBundleChecksum(wrong);
check('case wrong-format',
 ctx.backupValidateUserBundle(wrong).valid===false);
const rawBundle=ctx.backupCreateUserBundle({[HR]:'{bad json'},null);
const rawPlan=ctx.backupRestorePlan(rawBundle,{});
check('case raw-invalid-json-preserved',rawPlan.valid&&
 rawPlan.summary.add===1&&
 ctx.backupValueToRaw(rawBundle.data[HR])==='{bad json');
check('restore never deletes absent',(()=>{
 const plan=ctx.backupRestorePlan(bundle0,store2);
 return plan.valid&&plan.actions.length===0&&plan.summary.delete===0;})());
console.log(`backup-restore: ${passed} passed, ${failed} failed; snapshot ${meta.summary.snapshotFiles} files ${meta.summary.snapshotBytes} bytes root ${meta.snapshot.rootHash.slice(0,16)} versions ${meta.summary.versions} userKeys ${meta.summary.userKeys} cases ${meta.summary.cases}`);
process.exit(failed?1:0);
