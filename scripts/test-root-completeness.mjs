/* Phase 37 test — whole-set independent recomputation of root scores. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
let passed=0,failed=0;const check=(n,ok)=>{if(ok)passed++;else{failed++;console.error('✗ '+n)}};
const meta=read('data/root-completeness/index.json').meta,inv=meta.inventory;
check('meta',meta.phase===37&&meta.dimensions.length===10&&meta.tiers.length===5&&meta.shards.length===28);
check('inventory',inv.roots===9302&&inv.records===30215&&inv.verses===6236&&inv.meanings===9176&&inv.senses===9266&&inv.evidence===85181&&inv.patterns===41&&inv.complete4===1619&&inv.bare===12&&inv.hadithRecords===0);
check('quran controls',inv.quranMismatch===0&&inv.ktbVerses===279&&inv.elmVerses===728);
check('gold/coverage',inv.gold.correctDistinct===14529&&inv.gold.coveredDistinct===14544&&inv.gold.wrongDistinct===12&&inv.gold.wrongTokens===27&&inv.coveragePct===98.53);
const cs=meta.coverageStandard;
check('coverage denominator union',cs.lisan345===9263&&cs.reviewedAdditions===11&&cs.zeroDecisionRoots===7&&cs.union===9302&&cs.present===9302&&cs.listCoveragePct===100&&cs.lexiconRoots===9290&&cs.derivativeRoots===1619&&cs.derivativeLemmas===4253);
for(const s of meta.sources)check('source hash '+s.path,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,s.path))).digest('hex')===s.sha256);
check('ui lazy',['rootCompletenessView','rootCompletenessBtn','اكتمال الجذور',"fetch('data/root-completeness/index.json')",'rootCompletenessSection','renderRootCompleteness(entry)'].every(m=>html.includes(m))&&html.split("fetch('data/root-completeness/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){const sw=fs.readFileSync(path.join(root,f),'utf8');check(f+' v89 lazy',sw.includes('arumah-static-v144')&&!sw.includes('data/root-completeness'));}
/* independent recomputation from recorded layers */
const roots=read('data/roots.json'),quran=read('data/quran.json'),patterns=read('data/patterns.json');
const shardRoots=dir=>{const m=new Map();
 for(const f of fs.readdirSync(path.join(root,dir)).filter(f=>f.endsWith('.json')&&f!=='index.json').sort())
  for(const r of read(path.join(dir,f)).roots)m.set(r.root,r);return m;};
const dict=shardRoots('data/dictionary'),evid=shardRoots('data/evidence'),
 evol=shardRoots('data/evolution'),sem=shardRoots('data/semantic');
const lemmas=new Map(),posSets=new Map();
for(const f of fs.readdirSync(path.join(root,'data/derivatives')).filter(f=>f.endsWith('.json')&&f!=='index.json').sort())
 for(const r of read(path.join('data/derivatives',f))){lemmas.set(r.root,r.lemmas.length);
  posSets.set(r.root,new Set(r.lemmas.map(l=>l.pos).filter(Boolean)).size);}
const patCount=new Map();for(const e of patterns.matrix.entries)patCount.set(e.root,(patCount.get(e.root)||0)+1);
const step=(v,ss)=>{for(const[lim,s]of ss)if(v>=lim)return s;return 0;};
const tierOf=v=>v>=75?'complete':v>=60?'advanced':v>=45?'medium':v>=30?'basic':'deficient';
const expected=new Map();
for(const r of roots){const h=r.letters.join('-'),d=dict.get(h),e=evid.get(h),v=evol.get(h),s=sem.get(h);
 const books=d.completeness.booksPresent.length,senses=s.senses.length,lem=lemmas.get(h)||0,
  pat=patCount.get(h)||0,pos=posSets.get(h)||0,
  rel=s.relations.length+s.nearest.length+s.fields.length,
  att=v.counts.byClass.attested||0,verses=(quran.byRoot[h]||[]).length;
 const scores=[10,Math.round(books/9*10),step(senses,[[9,10],[2,8],[1,7]]),
  step(lem,[[5,10],[3,8],[2,6],[1,4]]),step(pat,[[5,10],[4,9],[3,8],[2,7],[1,5]]),
  4+(pos>=1?3:0)+((pos>=2||(r.forms&&r.forms.length))?3:0),
  (e.counts.dictionary>0?5:0)+(e.counts.quran>0?5:0),step(rel,[[4,10],[2,7],[1,5]]),
  step(att,[[11,10],[6,9],[3,7],[1,5]]),
  step(verses,[[100,10],[10,9],[2,7],[1,5]])||(books>0?2:0)];
 const total=scores.reduce((a,b)=>a+b,0);
 expected.set(h,[h,total,tierOf(total),scores,
  [books,senses,lem,pat,pos,e.counts.quran,e.counts.dictionary,rel,att,verses,r.quranCount||0]]);}
let seen=0,mismatch=0;const tierCount={},dimSum=Array(10).fill(0);
for(const sh of meta.shards){
 check('shard hash '+sh.file,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,'data/root-completeness',sh.file))).digest('hex')===sh.sha256);
 const data=read(path.join('data/root-completeness',sh.file));
 check('shard count '+sh.file,data.count===sh.roots&&data.roots.length===sh.roots);
 for(const rec of data.roots){seen++;
  if(JSON.stringify(rec)!==JSON.stringify(expected.get(rec[0])))mismatch++;
  tierCount[rec[2]]=(tierCount[rec[2]]||0)+1;
  rec[3].forEach((s,i)=>dimSum[i]+=s);
  if(rec[1]!==rec[3].reduce((a,b)=>a+b,0))mismatch++;}}
check('whole set recomputed',seen===9302&&mismatch===0);
check('tier distribution',meta.tierDistribution.every(t=>tierCount[t.id]===t.roots)&&
 meta.tierDistribution.reduce((n,t)=>n+t.roots,0)===9302);
check('dimension averages',meta.dimensionAverages.every((d,i)=>
 d.average===Math.round(dimSum[i]/9302*100)/100));
check('average/max/min',meta.averageScore===Math.round([...expected.values()].reduce((n,r)=>n+r[1],0)/9302*100)/100&&
 meta.maxScore===Math.max(...[...expected.values()].map(r=>r[1]))&&
 meta.minScore===Math.min(...[...expected.values()].map(r=>r[1])));
check('bare12 in queue',meta.gapsQueue.filter(g=>g.priority===1).length===12&&
 meta.gapsQueue.filter(g=>g.priority===1&&g.score===meta.minScore).length===11&&
 meta.gapsQueue.find(g=>g.priority===1&&g.root==='أ-ح-و').score===26);
check('queue ordered',meta.gapsQueue.every((g,i,a)=>i===0||a[i-1].priority<=g.priority));
check('gap categories',meta.gapCategories.length===8&&
 meta.gapCategories.find(g=>g.id==='no-meaning').roots===126&&
 meta.gapCategories.find(g=>g.id==='bare-no-lexicon').roots===12);
const a=html.indexOf('/* ROOT-COMPLETENESS-CORE-START */'),b=html.indexOf('/* ROOT-COMPLETENESS-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+'\nthis.rootCompletenessExplain=rootCompletenessExplain;',ctx);
for(const h of ['ك-ت-ب','س-أ-ل','أ-ح-و']){
 const ex=ctx.rootCompletenessExplain(expected.get(h),meta);
 check('explain '+h,ex&&ex.sum===ex.total&&ex.lines.length===10&&!!ex.tier);}
check('ktb score',expected.get('ك-ت-ب')[1]===96&&expected.get('ك-ت-ب')[2]==='complete');
check('sal untouched score',expected.get('س-أ-ل')[1]===91);
const meanings=loadMeaningsData().meanings,wordIndex=read('data/word-index.json');
check('sal meaning untouched',meanings.find(x=>x.root==='س-أ-ل').summary.includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']&&!expected.has('ك-م-ب-ي-و-ت-ر'));
console.log(`root-completeness: ${passed} passed, ${failed} failed; roots ${seen} mismatch ${mismatch}, avg ${meta.averageScore}, tiers ${meta.tierDistribution.map(t=>t.id+'='+t.roots).join(' ')}, queue ${meta.gapsQueue.length}`);
process.exit(failed?1:0);
