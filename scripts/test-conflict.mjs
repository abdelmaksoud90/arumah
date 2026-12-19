/* Phase 40 test: independent recomputation from comparison shards. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
let passed=0,failed=0;
const check=(n,c)=>{if(c)passed++;else{failed++;console.error('FAIL',n);}};
const meta=read('data/conflict/index.json').meta,cs=meta.conflicts,sum=meta.summary,inv=meta.inventory;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
check('meta',meta.phase===40&&cs.length===234&&sum.total===234&&sum.rootsAffected===226);
check('inventory',inv.roots===9302&&inv.records===30215&&inv.verses===6236&&inv.quranMismatch===0&&inv.ktbVerses===279&&inv.elmVerses===728&&inv.coveragePct===98.54&&inv.reviewQueue===291);
check('gold',inv.gold.correct===14529&&inv.gold.covered===14544&&inv.gold.wrong===12&&inv.gold.wrongTokens===27&&inv.gold.override===0);
check('byType',sum.byType['variant-dispute']===35&&sum.byType['attribution-note']===9&&sum.byType.addad===30&&sum.byType['apparent-definition-difference']===160);
check('bySeverity',sum.bySeverity.high===44&&sum.bySeverity.medium===190);
check('all 234 examined: 190 resolved with evidence, 44 documented disputes',sum.resolved===190&&sum.unresolved===44&&sum.missing===0&&cs.filter(c=>c.reviewStatus==='documented-dispute').length===44&&cs.filter(c=>c.reviewStatus==='resolved-truncation').length===159&&cs.filter(c=>c.reviewStatus==='resolved-polysemy').length===1&&cs.filter(c=>c.reviewStatus==='resolved-both-sides').length===30&&!cs.some(c=>c.reviewStatus==='disputed'));
check('unique ids',new Set(cs.map(c=>c.id)).size===cs.length);
check('both sides sourced',cs.every(c=>c.sourceA.name&&c.sourceA.text&&c.sourceB.name&&c.sourceB.text&&c.difference&&c.evidence&&c.method&&c.source&&c.severity&&c.typeLabel));
for(const[p,h]of Object.entries(meta.sourceHashes))
 check('source hash '+p,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex')===h);
check('ui lazy',['conflictView','conflictBtn','نظام التعارضات','تعارضات هذا الجذر',"fetch('data/conflict/index.json')",'function conflictFilter','function openConflict','function loadRootConflicts'].every(m=>html.includes(m))&&html.split("fetch('data/conflict/index.json')").length===3);
for(const f of ['sw.js','assets/sw.js']){const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v89 lazy',sw.includes('arumah-static-v154')&&!sw.includes('data/conflict'));}
/* independent recomputation */
const shards=fs.readdirSync(path.join(root,'data/comparison')).filter(f=>f.endsWith('.json')&&f!=='index.json')
 .flatMap(f=>read(path.join('data/comparison',f)).roots||[]);
let dis=0;const kinds={},rootsSet=new Set(),pairs=[];
for(const r of shards)for(const d of r.disagreements||[]){dis++;kinds[d.kind]=(kinds[d.kind]||0)+1;rootsSet.add(r.root);pairs.push(r.root+':'+d.kind);}
check('recomputed total',dis===234&&rootsSet.size===226);
check('recomputed kinds',kinds['variant-dispute']===35&&kinds['attribution-note']===9&&kinds.addad===30&&kinds['apparent-definition-difference']===160);
const pairCount=a=>a.reduce((m,x)=>(m[x]=(m[x]||0)+1,m),{});
check('missing 0 pair match',JSON.stringify(pairCount(pairs))===JSON.stringify(pairCount(cs.map(c=>c.root+':'+c.type))));
check('apparent definitions verbatim sides',cs.filter(c=>c.type==='apparent-definition-difference').every(c=>c.sourceA.text.length>10&&c.sourceB.text.length>10&&c.sourceA.name!==c.sourceB.name));
check('bkw variant present',cs.some(c=>c.root==='ب-ك-و'&&c.type==='variant-dispute'));
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,wordIndex=read('data/word-index.json'),
 meanings=loadMeaningsData().meanings;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim',mismatch===0&&Object.keys(quran.verses).length===6236&&quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('sal untouched',meanings.find(x=>x.root==='س-أ-ل').summary.includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
const a=html.indexOf('/* CONFLICT-CORE-START */'),b=html.indexOf('/* CONFLICT-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+'\nthis.conflictFilter=conflictFilter;this.conflictForRoot=conflictForRoot;',ctx);
check('filter all',ctx.conflictFilter(cs,'','','').items.length===234);
check('filter variant',ctx.conflictFilter(cs,'','variant-dispute','').items.length===35);
check('filter high',ctx.conflictFilter(cs,'','','high').items.length===44);
check('filter root bkw',ctx.conflictFilter(cs,'ب-ك-و','','').items.length>=1);
check('filter root bare',ctx.conflictFilter(cs,'بكو','','').items.length===ctx.conflictFilter(cs,'ب-ك-و','','').items.length);
check('filter empty honest',ctx.conflictFilter(cs,'ك-ت-ب','addad','low').items.length===0);
check('forRoot ktb none or recorded',ctx.conflictForRoot(cs,'ك-ت-ب').every(c=>c.root==='ك-ت-ب'));
check('forRoot unknown empty',ctx.conflictForRoot(cs,'خ-خ-خ').length===0);
console.log(`conflict: ${passed} passed, ${failed} failed; total ${sum.total} roots ${sum.rootsAffected} high ${sum.bySeverity.high} medium ${sum.bySeverity.medium}`);
process.exit(failed?1:0);
