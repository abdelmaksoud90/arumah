/* Phase 39 test — independent recomputation of human-review queue. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
let passed=0,failed=0;const check=(n,ok)=>{if(ok)passed++;else{failed++;console.error('✗ '+n)}};
const meta=read('data/human-review/index.json').meta,inv=meta.inventory,sum=meta.summary,q=meta.queue;
check('meta',meta.phase===39&&meta.statuses.length===6&&q.length===291&&sum.total===291);
check('inventory',inv.roots===9302&&inv.records===30215&&inv.verses===6236&&inv.quranMismatch===0&&inv.ktbVerses===279&&inv.elmVerses===728&&inv.coveragePct===98.54&&inv.qualityScore===89.55);
check('gold',inv.gold.correct===14529&&inv.gold.covered===14544&&inv.gold.wrong===12&&inv.gold.wrongTokens===27&&inv.gold.override===0);
check('summary',sum.draftSenses===29&&sum.disagreements===234&&sum.bareRoots===12&&sum.qualityGaps===16&&sum.verifiedByFilled===0&&sum.reviewersRecorded===0);
check('byType',sum.byType['draft-sense']===29&&sum.byType.disagreement===234&&sum.byType['bare-root']===12&&sum.byType['quality-gap']===16);
check('byStatus',sum.byStatus['needs-review']===41&&sum.byStatus.disputed===234&&sum.byStatus.new===16);
check('unique ids',new Set(q.map(i=>i.id)).size===q.length);
check('every item sourced+priority',q.every(i=>i.id&&i.title&&i.source&&meta.priorities.includes(i.priority)&&meta.statuses.includes(i.status)));
for(const[p,h]of Object.entries(meta.sourceHashes))
 check('source hash '+p,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex')===h);
check('ui lazy',['humanReviewView','humanReviewBtn','المراجعة البشرية',"fetch('data/human-review/index.json')",'function humanReviewDecide','function openHumanReview','arumah-human-review-v1'].every(m=>html.includes(m))&&html.split("fetch('data/human-review/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v89 lazy',sw.includes('arumah-static-v155')&&!sw.includes('data/human-review'));}
/* independent recomputation from sources */
const shards=d=>fs.readdirSync(path.join(root,'data',d)).filter(f=>f.endsWith('.json')&&f!=='index.json')
 .flatMap(f=>read(path.join('data',d,f)).roots||[]);
const draftIds=shards('semantic').flatMap(r=>(r.senses||[]).filter(s=>s.status==='draft-unreviewed')
 .map(s=>'review:'+s.id));
check('draft recomputed',draftIds.length===29&&draftIds.every(id=>q.some(i=>i.id===id)));
let dis=0;const kinds={};const bare=[];
for(const r of shards('comparison')){
 for(const d of r.disagreements||[]){dis++;kinds[d.kind]=(kinds[d.kind]||0)+1;}
 if(r.status==='no-entry-recorded')bare.push(r.root);}
check('disagreements recomputed',dis===234&&kinds['variant-dispute']===35&&kinds['attribution-note']===9&&kinds['addad']===30&&kinds['apparent-definition-difference']===160);
check('bare recomputed',bare.length===12&&bare.every(r=>q.some(i=>i.id==='review:bare:'+r)));
const quality=read('data/data-quality/index.json').meta;
check('quality recomputed',quality.issues.length===16&&quality.issues.every(i=>q.some(x=>x.id==='review:quality:'+i.id)));
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,wordIndex=read('data/word-index.json'),
 meanings=loadMeaningsData().meanings;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim',mismatch===0&&Object.keys(quran.verses).length===6236&&quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('verifiedBy empty all',roots.every(r=>!r.verifiedBy));
check('sal untouched',meanings.find(x=>x.root==='س-أ-ل').summary.includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
/* core logic */
const a=html.indexOf('/* HUMAN-REVIEW-CORE-START */'),b=html.indexOf('/* HUMAN-REVIEW-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+'\nthis.humanReviewFilter=humanReviewFilter;this.humanReviewDecide=humanReviewDecide;this.humanReviewValidateImport=humanReviewValidateImport;this.humanReviewZeroItems=humanReviewZeroItems;',ctx);
check('filter all',ctx.humanReviewFilter(q,{},'','').items.length===291);
check('filter disputed',ctx.humanReviewFilter(q,{},'disputed','').items.length===234);
check('filter draft type',ctx.humanReviewFilter(q,{},'','draft-sense').items.length===29);
check('filter verified empty honest',ctx.humanReviewFilter(q,{},'verified','').items.length===0);
const id0=q[0].id;
check('decide needs reviewer',!ctx.humanReviewDecide({},id0,'approve','','','2026-12-14').ok);
const dec=ctx.humanReviewDecide({},id0,'approve','مراجع اختبار','ملاحظة','2026-12-14T00:00:00Z');
check('decide approve',dec.ok&&dec.decisions[id0].status==='verified'&&dec.decisions[id0].reviewer==='مراجع اختبار');
check('decide unknown rejected',!ctx.humanReviewDecide({},id0,'invent','x','','').ok);
check('effective after decision',ctx.humanReviewFilter(q,dec.decisions,'verified','').items.length===1);
check('import valid',ctx.humanReviewValidateImport(dec.decisions,q).ok);
check('import unknown id rejected',!ctx.humanReviewValidateImport({'review:nope':{status:'verified',reviewer:'x',date:'d'}},q).ok);
check('import missing reviewer rejected',!ctx.humanReviewValidateImport({[id0]:{status:'verified',date:'d'}},q).ok);
const zi=ctx.humanReviewZeroItems([{surface:'main',query:'كمبيوتر',reason:'unknown-word',missing:'word',at:'t'},
 {surface:'main',query:'كمبيوتر',reason:'unknown-word',missing:'word',at:'t2'}]);
check('zero import dedupe',zi.length===1&&zi[0].type==='zero-result'&&zi[0].status==='new');
check('zero import empty',ctx.humanReviewZeroItems([]).length===0);
console.log(`human-review: ${passed} passed, ${failed} failed; queue ${sum.total} draft ${sum.draftSenses} disagreements ${sum.disagreements} bare ${sum.bareRoots} quality ${sum.qualityGaps}`);
process.exit(failed?1:0);
