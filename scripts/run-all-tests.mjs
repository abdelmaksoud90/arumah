/* Phase 63 — مشغّل الاختبارات الموحّد: كل الأجنحة أبجديًا ثم
   المدقق ثم التغطية الرسمية بـ--json إلى مسار التقرير فقط.
   الفاشل يعاد مرة واحدة لكشف التذبذب ولا يُخفى فشله الأول. */
import fs from 'node:fs'; import path from 'node:path';
import {spawnSync} from 'node:child_process';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const args=process.argv.slice(2);
const jsonAt=args.indexOf('--json');
const reportPath=jsonAt>=0?args[jsonAt+1]:null;
const onlyAt=args.indexOf('--only');
const only=onlyAt>=0?args[onlyAt+1]:null;
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort()
 .map(f=>({name:f.replace(/\.mjs$/,''),file:'scripts/'+f,
  coverage:f==='test-analyzer-coverage.mjs'}));
const jobs=[...suites,
 {name:'validate',file:'scripts/validate.mjs'},
 {name:'coverage-official',file:'scripts/test-analyzer-coverage.mjs',
  coverage:true}].filter(j=>!only||j.name===only||j.file.includes(only));
function run(job){
 const extra=job.coverage&&reportPath
  ?['--json',reportPath.replace(/\.json$/,'')+'-coverage.json']:[];
 const t0=Date.now();
 const r=spawnSync(process.execPath,[path.join(root,job.file),...extra],
  {cwd:root,encoding:'utf8',timeout:600000,maxBuffer:64*1024*1024});
 const out=(r.stdout||'')+(r.stderr||'');
 const tail=out.trim().split('\n').slice(-3).join(' | ').slice(0,300);
 return {name:job.name,file:job.file,exit:r.status,
  ms:Date.now()-t0,pass:r.status===0,tail};}
const results=[];
for(const job of jobs){
 let r=run(job);r.flaky=false;r.rerun=null;
 if(!r.pass){const again=run(job);r.rerun=again;
  r.flaky=again.pass;}
 results.push(r);
 console.log((r.pass?'PASS':r.flaky?'FLAKY':'FAIL'),r.name,r.ms+'ms');}
const summary={jobs:results.length,
 passed:results.filter(r=>r.pass).length,
 flaky:results.filter(r=>r.flaky).length,
 failed:results.filter(r=>!r.pass&&!r.flaky).length,
 totalMs:results.reduce((s,r)=>s+r.ms,0)};
console.log('SUMMARY',JSON.stringify(summary));
if(reportPath)fs.writeFileSync(reportPath,
 JSON.stringify({ranAt:new Date().toISOString(),summary,results},null,1));
process.exit(summary.failed||summary.flaky?1:0);
