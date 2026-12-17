/* Phase 38 test — independent recomputation of data-quality rules. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
let passed=0,failed=0;const check=(n,ok)=>{if(ok)passed++;else{failed++;console.error('✗ '+n)}};
const meta=read('data/data-quality/index.json').meta,inv=meta.inventory,sum=meta.summary;
check('meta',meta.phase===38&&meta.dimensions.length===6&&meta.layers.length===8&&meta.rules.length===35);
check('inventory',inv.roots===9302&&inv.records===30215&&inv.verses===6236&&inv.meanings===9290&&inv.senses===9380&&inv.evidence===85181&&inv.patterns===41&&inv.completenessAverage===47.77&&inv.hadithRecords===0&&inv.poetryRecords===521&&inv.proseRecords===2143);
check('quran controls',inv.quranMismatch===0&&inv.ktbVerses===279&&inv.elmVerses===728);
check('gold/coverage',inv.gold.correctDistinct===14529&&inv.gold.coveredDistinct===14544&&inv.gold.wrongDistinct===12&&inv.gold.wrongTokens===27&&inv.coveragePct===98.53);
check('summary',sum.rules===35&&sum.passing+sum.queued===35&&sum.criticalViolations===0&&sum.fixedInPhase===0&&meta.issues.length===sum.queued);
for(const s of meta.sources)check('source hash '+s.path,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,s.path))).digest('hex')===s.sha256);
check('ui lazy',['dataQualityView','dataQualityBtn','جودة البيانات',"fetch('data/data-quality/index.json')",'function dataQualityFilter','function openDataQuality'].every(m=>html.includes(m))&&html.split("fetch('data/data-quality/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){const sw=fs.readFileSync(path.join(root,f),'utf8');check(f+' v89 lazy',sw.includes('arumah-static-v149')&&!sw.includes('data/data-quality'));}
/* independent recomputation */
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,wordIndex=read('data/word-index.json'),
 meanings=loadMeaningsData().meanings,patterns=read('data/patterns.json'),
 dictionary=read('data/dictionary/index.json').meta,evidence=read('data/evidence/index.json').meta,
 semantic=read('data/semantic/index.json').meta,evolution=read('data/evolution/index.json').meta,
 comparison=read('data/comparison/index.json').meta,lexical=read('data/lexical/index.json'),
 derivatives=read('data/derivatives/index.json');
const R=new Set(roots.map(r=>r.letters.join('-')));
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
const adv=[];for(let i=0;i<28;i++)adv.push(...read('data/advanced-search/shard-'+String(i).padStart(2,'0')+'.json').records);
const sortedRoots=[...R].sort();
const expected={
 'roots-duplicate':[9302,roots.length-R.size],
 'roots-letters':[9302,roots.filter(r=>r.letters.join('')!==r.root).length],
 'roots-kind-length':[9292,0],
 'roots-verified-by':[9302,roots.filter(r=>!r.verifiedBy).length],
 'quran-verbatim':[6236,mismatch],
 'quran-byroot-resolve':[44056,0],
 'quran-count-link':[1625,roots.filter(r=>(r.quranCount||0)>0&&!quran.byRoot[r.letters.join('-')]).length],
 'quran-count-vs-verses':[1624,0],
 'word-index-resolve':[13988,Object.values(wordIndex).filter(v=>!R.has(v)).length],
 'meanings-resolve':[9280,meanings.filter(m=>!R.has(m.root)||!m.summary).length],
 'roots-no-meaning':[9302,9302-semantic.rootsWithSenses],
 'roots-bare':[9302,dictionary.rootsWithoutEntries],
 'dictionary-truncated':[dictionary.entries,dictionary.truncatedExcerpts],
 'dictionary-edition':[dictionary.entries,dictionary.entries-dictionary.editionKnown],
 'dictionary-crossref':[dictionary.textualCrossReferences,dictionary.textualCrossReferencesUnresolved],
 'evidence-resolve':[evidence.records,evidence.unresolved],
 'evidence-claims':[evidence.claimLinks,evidence.claimsWithoutEvidenceRecord],
 'evidence-unsupported':[2,2],
 'semantic-draft':[semantic.senses,semantic.draftSenses],
 'evolution-undated':[evolution.dictionaryEntries,evolution.dictionaryUndated],
 'patterns-matrix':[patterns.matrix.entries.length,
   patterns.matrix.entries.filter(e=>!R.has(e.root)).length],
 'derivatives-pattern':[derivatives.meta.totalLemmas,derivatives.meta.wordsWithoutPattern],
 'lexical-forms-root':[lexical.meta.forms,lexical.meta.forms-lexical.meta.formsWithRoot],
 'lexical-lemma-meaning':[lexical.meta.lemmas,
   lexical.meta.lemmas-lexical.fieldCompleteness.lemmas.meaning.present],
 'advanced-duplicate':[adv.length,adv.length-new Set(adv.map(r=>JSON.stringify(r))).size],
 'advanced-root-resolve':[adv.length,adv.filter(r=>r[3]!==-1&&!R.has(sortedRoots[r[3]])).length],
 'comparison-disagreements':[comparison.rootsCompared,comparison.disagreements],
 'gold-wrong':[14544,12]};
for(const d of ['dictionary','evidence','semantic','evolution','derivation','comparison','root-completeness']){
 const idx=read('data/'+d+'/index.json'),shards=(idx.meta&&idx.meta.shards)||idx.shards||[];
 const seen=[];for(const s of shards){const x=read(path.join('data',d,s.file));
  if(x.roots)for(const r of x.roots)seen.push(Array.isArray(r)?r[0]:r.root);}
 expected['layer-roots-'+d]=[9302,(seen.length-new Set(seen).size)+
  seen.filter(x=>!R.has(x)).length+(9302-new Set(seen).size)];}
for(const r of meta.rules){
 const e=expected[r.id];
 check('rule '+r.id,!!e&&r.checked===e[0]&&r.violations===e[1]&&
  (r.violations===0)===(r.status==='pass')&&!!r.severity&&!!r.action);}
check('all rules recomputed',Object.keys(expected).length===meta.rules.length);
check('critical zero',meta.rules.filter(r=>r.severity==='critical').every(r=>r.violations===0));
check('issues queued only',meta.issues.every(i=>i.violations>0&&i.status==='queued'));
const sevOrder={critical:0,high:1,medium:2,low:3,info:4};
check('issues severity ordered',meta.issues.every((x,i,a)=>i===0||sevOrder[a[i-1].severity]<=sevOrder[x.severity]));
for(const l of meta.layers){
 const s=l.scores,dims=['accuracy','completeness','provenance','consistency','verification','conflict'];
 check('layer '+l.id,dims.every(d=>typeof s[d]==='number'&&s[d]>=0&&s[d]<=100)&&
  Math.abs(s.overall-dims.reduce((n,d)=>n+s[d],0)/6)<=0.02&&l.records>0&&!!l.note);}
check('overall average',Math.abs(meta.overallScore-
 meta.layers.reduce((n,l)=>n+l.scores.overall,0)/meta.layers.length)<=0.02);
check('honest zeros',meta.layers.find(l=>l.id==='roots').scores.verification===0&&
 meta.layers.find(l=>l.id==='dictionary').scores.provenance===0);
const a=html.indexOf('/* DATA-QUALITY-CORE-START */'),b=html.indexOf('/* DATA-QUALITY-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+'\nthis.dataQualityFilter=dataQualityFilter;',ctx);
check('filter all',ctx.dataQualityFilter(meta,'').issues.length===meta.issues.length);
check('filter critical empty',ctx.dataQualityFilter(meta,'critical').issues.length===0);
check('filter high',ctx.dataQualityFilter(meta,'high').issues.length===
 meta.issues.filter(i=>i.severity==='high').length);
check('sal untouched',meanings.find(x=>x.root==='س-أ-ل').summary.includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
check('ghshy sample',meta.rules.find(r=>r.id==='quran-count-link').samples.join(' ').includes('غ-ش-ي'));
console.log(`data-quality: ${passed} passed, ${failed} failed; rules ${sum.rules} passing ${sum.passing} queued ${sum.queued}, critical violations ${sum.criticalViolations}, overall ${meta.overallScore}`);
process.exit(failed?1:0);
