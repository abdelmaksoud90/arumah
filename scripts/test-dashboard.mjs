/* Phase 48 test: dashboard indicators recomputed independently
   from recorded layers, core cases, UI lazy markers, controls. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
let passed=0,total=0;const lines=[];
const check=(n,c)=>{total++;if(c)passed++;lines.push((c?'PASS ':'FAIL ')+n);};
const meta=read('data/dashboard/index.json').meta;
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 wordIndex=read('data/word-index.json'),
 lexical=read('data/lexical/index.json').meta,
 semantic=read('data/semantic/index.json').meta,
 evidence=read('data/evidence/index.json').meta,
 patterns=read('data/patterns.json').meta,
 dictionary=read('data/dictionary/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 completeness=read('data/root-completeness/index.json').meta,
 conflict=read('data/conflict/index.json').meta,
 review=read('data/human-review/index.json').meta,
 quality=read('data/data-quality/index.json').meta,
 missing=read('data/missing-data/index.json').meta,
 lineage=read('data/data-lineage/index.json').meta,
 versioned=read('data/versioned-data/index.json').meta,
 backup=read('data/backup-restore/index.json').meta,
 meaningsArr=loadMeaningsData().meanings;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
check('meta phase48',meta.phase===48&&meta.name==='DASHBOARD');
const byId=Object.fromEntries(meta.indicators.map(x=>[x.id,x]));
const expected={roots:roots.length,words:lexical.forms,lemmas:lexical.lemmas,
 records:roots.length+lexical.lemmas+lexical.forms,
 meanings:semantic.senses,verses:Object.keys(quran.verses).length,
 sources:lineage.summary.withRecordedSource,
 dictionaries:dictionary.books.length,evidence:evidence.records,
 patterns:patterns.canonicalPatterns,coverage:coverage.analyzedDistinctPct,
 completeness:completeness.averageScore,
 quality:quality.summary.overallScore,conflicts:conflict.summary.total,
 'pending-reviews':review.summary.total,
 'missing-gaps':missing.summary.gapItems,
 'versioned-files':versioned.summary.files,
 'backup-files':backup.summary.snapshotFiles};
check('every indicator recomputed exact',
 meta.indicators.length===18&&
 Object.entries(expected).every(([id,v])=>byId[id]&&byId[id].value===v));
check('master prompt eleven present',
 ['roots','words','lemmas','meanings','sources','evidence','patterns',
  'coverage','completeness','conflicts','pending-reviews']
  .every(id=>byId[id]));
check('summary exact',meta.summary.indicators===18&&meta.summary.groups===4&&
 meta.summary.roots===9302&&meta.summary.records===30215&&
 meta.summary.evidence===85181&&meta.summary.coveragePct===98.54&&
 meta.summary.completenessAverage===47.77&&
 meta.summary.qualityScore===89.55&&meta.summary.conflicts===234&&
 meta.summary.conflictsResolved===190&&meta.summary.pendingReviews===291&&
 meta.summary.withSource===18&&meta.summary.backend===false&&
 meta.summary.accounts===false);
check('every indicator sourced dated-or-null',
 meta.indicators.every(x=>x.source&&x.label&&x.unit&&x.detail&&
  (x.measuredAt===null||/^\d{4}-\d{2}-\d{2}T/.test(x.measuredAt)))&&
 meta.summary.withDate===meta.indicators.filter(x=>x.measuredAt).length);
check('groups cover all',meta.groups.length===4&&
 meta.indicators.every(x=>meta.groups.includes(x.group)));
check('held v80/v97',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead===
 '7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory baseline',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktbVerses===279&&
 meta.inventory.elmVerses===728&&meta.inventory.coveragePct===98.54&&
 meta.inventory.meanings===9290&&meta.inventory.senses===9380&&
 meta.inventory.evidence===85181&&meta.inventory.patterns===41);
check('gold unchanged',meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim 6236/279/728',mismatch===0&&
 Object.keys(quran.verses).length===6236&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('sal untouched',meaningsArr.find(x=>x.root==='س-أ-ل').summary
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']&&roots.length===9302);
check('ui lazy markers',['dashboardView','dashboardBtn','dashboardGroup',
 'لوحة المؤشرات — أرقام حقيقية','function dashboardBarPct',
 'function dashboardGroupIndicators','function dashboardTopIndicator',
 'function openDashboard',"fetch('data/dashboard/index.json')"]
 .every(m=>html.includes(m))&&
 html.split("fetch('data/dashboard/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){
 const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v97 lazy',sw.includes('arumah-static-v155')&&
  !sw.includes('data/dashboard'));}
const a=html.indexOf('/* DASHBOARD-CORE-START */'),
 b=html.indexOf('/* DASHBOARD-CORE-END */');
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+
 '\nthis.dashboardBarPct=dashboardBarPct;'+
 'this.dashboardGroupIndicators=dashboardGroupIndicators;'+
 'this.dashboardTopIndicator=dashboardTopIndicator;'+
 'this.dashboardGroupMax=dashboardGroupMax;',ctx);
const caseResults={
 'bar-half':ctx.dashboardBarPct(50,100)===50,
 'bar-zero-max':ctx.dashboardBarPct(50,0)===0,
 'bar-clamp':ctx.dashboardBarPct(150,100)===100,
 'group-content':ctx.dashboardGroupIndicators(meta.indicators,'المحتوى')
  .length===6,
 'group-pending':ctx.dashboardGroupIndicators(meta.indicators,'العمل المعلق')
  .length===5,
 'top-evidence':ctx.dashboardTopIndicator(meta.indicators).id==='evidence',
 'unknown-group':ctx.dashboardGroupIndicators(meta.indicators,'غير موجود')
  .length===0};
check('declared core cases exact 7/7',meta.cases.length===7&&
 meta.cases.every(c=>caseResults[c.id]));
check('bar pct recomputed every indicator',meta.groups.every(g=>{
 const max=ctx.dashboardGroupMax(meta.indicators,g);
 return ctx.dashboardGroupIndicators(meta.indicators,g).every(x=>
  ctx.dashboardBarPct(x.value,max)===
   (max>0&&x.value>0?Math.min(100,Math.round(x.value/max*10000)/100):0));}));
console.log(lines.join('\n'));
console.log(passed+'/'+total);
process.exit(passed===total?0:1);
