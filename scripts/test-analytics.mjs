/* Phase 49 test: corpus popularity recomputed independently,
   local-only opt-in aggregation core cases, UI lazy, controls. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
let passed=0,total=0;const lines=[];
const check=(n,c)=>{total++;if(c)passed++;lines.push((c?'PASS ':'FAIL ')+n);};
const meta=read('data/analytics/index.json').meta;
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 wordIndex=read('data/word-index.json'),
 meaningsArr=loadMeaningsData().meanings;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
check('meta phase49',meta.phase===49&&meta.name==='ANALYTICS');
const expRoots=roots.filter(r=>(r.quranCount||0)>0)
 .map(r=>({root:(r.letters||[]).join('-'),count:r.quranCount,
  verses:(quran.byRoot[(r.letters||[]).join('-')]||[]).length}))
 .sort((a,b)=>b.count-a.count||a.root.localeCompare(b.root,'ar')).slice(0,20);
check('popular roots recomputed exact',
 JSON.stringify(meta.popularRoots.map(({root,count,verses})=>({root,count,verses})))===
 JSON.stringify(expRoots));
const advIndex=read('data/advanced-search/index.json');
let adv=[];for(const s of advIndex.shards)
 adv=adv.concat(read('data/advanced-search/'+s.file).records);
const dictRoots=advIndex.dictionaries.roots;
const topOf=t=>adv.filter(r=>r[0]===t&&(r[7]||0)>0)
 .sort((a,b)=>b[7]-a[7]||a[1].localeCompare(b[1],'ar')).slice(0,20);
check('popular words recomputed exact',
 meta.popularWords.every((x,i)=>{const r=topOf(2)[i];
  return x.word===r[1]&&x.frequency===r[7]&&x.firstVerse===r[8]&&
   x.root===(r[3]<0?null:dictRoots[r[3]]);}));
check('popular lemmas recomputed exact',
 meta.popularLemmas.every((x,i)=>{const r=topOf(1)[i];
  return x.lemma===r[1]&&x.frequency===r[7]&&
   x.root===(r[3]<0?null:dictRoots[r[3]]);}));
check('summary exact',meta.summary.popularRoots===20&&
 meta.summary.popularWords===20&&meta.summary.topRoot==='أ-ل-ه'&&
 meta.summary.topRootCount===2851&&meta.summary.topWordFrequency===2763&&
 meta.summary.topLemma==='الله'&&meta.summary.topLemmaFrequency===2699&&
 meta.summary.backend===false&&meta.summary.accounts===false&&
 meta.summary.tracking===false&&meta.summary.optInDefault===false&&
 meta.summary.eventCap===500);
check('privacy declared',meta.localAnalytics.optInDefault===false&&
 meta.localAnalytics.sentAnywhere===false&&
 meta.localAnalytics.clearable===true&&
 meta.localAnalytics.exportable===true&&
 meta.declaration.includes('مقفول افتراضيًا'));
check('held v80/v98',meta.publishState.liveVersion==='published-current'&&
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
check('ui lazy markers',['analyticsView','analyticsBtn','analyticsOptIn',
 'التحليلات — بلا تتبع','function analyticsRecordEvent',
 'function analyticsAggregate','function openAnalytics',
 "fetch('data/analytics/index.json')",'arumah-analytics-v1',
 "analyticsRecord('search'","analyticsRecord('root'",
 "analyticsRecord('word'","analyticsRecord('zero'"]
 .every(m=>html.includes(m))&&
 html.split("fetch('data/analytics/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){
 const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v98 lazy',sw.includes('arumah-static-v154')&&
  !sw.includes('data/analytics'));}
const a=html.indexOf('/* ANALYTICS-CORE-START */'),
 b=html.indexOf('/* ANALYTICS-CORE-END */');
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+
 '\nthis.analyticsRecordEvent=analyticsRecordEvent;'+
 'this.analyticsAggregate=analyticsAggregate;'+
 'this.analyticsTop=analyticsTop;this.analyticsTrend=analyticsTrend;',ctx);
const T=Date.parse('2026-12-14T10:00:00.000Z');
const off=ctx.analyticsRecordEvent({enabled:false,events:[]},
 {type:'search',label:'كتاب',surface:'main'},T);
const on=ctx.analyticsRecordEvent({enabled:true,events:[]},
 {type:'search',label:'كتاب',surface:'main'},T);
const dup=ctx.analyticsRecordEvent(on.state,
 {type:'search',label:'كتاب',surface:'main'},T+500);
let capState={enabled:true,events:Array.from({length:500},(_,i)=>
 ({type:'search',label:'x'+i,surface:'main',
  at:new Date(T+i*3000).toISOString()}))};
const cap=ctx.analyticsRecordEvent(capState,
 {type:'search',label:'جديد',surface:'main'},T+500*3000);
const ev=[
 {type:'search',label:'كتاب',surface:'main',at:'2026-12-14T10:00:00.000Z'},
 {type:'search',label:'كتاب',surface:'main',at:'2026-12-14T11:00:00.000Z'},
 {type:'search',label:'علم',surface:'main',at:'2026-12-15T10:00:00.000Z'},
 {type:'zero',label:'كمبيوتر',surface:'main',at:'2026-12-15T10:01:00.000Z'},
 {type:'root',label:'ك-ت-ب',surface:'root',at:'2026-12-14T10:02:00.000Z'},
 {type:'root',label:'ع-ل-م',surface:'root',at:'2026-12-15T10:02:00.000Z'},
 {type:'word',label:'كتاب',surface:'word',at:'2026-12-15T10:03:00.000Z'}];
const agg=ctx.analyticsAggregate(ev);
const caseResults={
 'optin-off':off.recorded===0&&off.state.events.length===0,
 'optin-on':on.recorded===1&&on.state.events.length===1,
 'dedupe':dup.recorded===0&&dup.state.events.length===1,
 'cap':cap.state.events.length===500&&
  cap.state.events[499].label==='جديد',
 'aggregate':agg.searches===3&&agg.zero===1&&agg.roots===2&&agg.words===1,
 'top-search':agg.topSearches[0].label==='كتاب'&&
  agg.topSearches[0].count===2,
 'trend-days':agg.trend.length===2&&agg.trend[0].searches===2&&
  agg.trend[1].zero===1,
 'empty':ctx.analyticsAggregate([]).searches===0&&
  ctx.analyticsAggregate([]).zero===0};
check('declared core cases exact 8/8',meta.cases.length===8&&
 meta.cases.every(c=>caseResults[c.id]));
check('aggregate recomputed',agg.events===7&&agg.topRoots.length===2&&
 agg.topZero[0].label==='كمبيوتر'&&agg.trend[0].views===1&&
 agg.trend[1].views===2);
console.log(lines.join('\n'));
console.log(passed+'/'+total);
process.exit(passed===total?0:1);
