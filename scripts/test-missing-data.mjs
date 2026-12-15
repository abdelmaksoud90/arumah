/* Phase 41 test: independent recomputation from source layers. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
let passed=0,failed=0;
const check=(n,c)=>{if(c)passed++;else{failed++;console.error('FAIL',n);}};
const meta=read('data/missing-data/index.json').meta,gaps=meta.gaps,sum=meta.summary,inv=meta.inventory;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const g=id=>gaps.find(x=>x.id===id);
check('meta',meta.phase===41&&gaps.length===26&&sum.gapItems===26&&sum.filledInPhase===0);
check('inventory',inv.roots===9302&&inv.records===30215&&inv.verses===6236&&inv.quranMismatch===0&&inv.ktbVerses===279&&inv.elmVerses===728&&inv.coveragePct===98.53&&inv.meanings===9176&&inv.senses===9266&&inv.evidence===85181&&inv.patterns===41&&inv.conflicts===234&&inv.reviewQueue===291&&inv.qualityScore===89.52&&inv.completenessAverage===47.66);
check('gold',inv.gold.correct===14529&&inv.gold.covered===14544&&inv.gold.wrong===12&&inv.gold.wrongTokens===27&&inv.gold.override===0);
check('types 8',meta.types.length===8&&sum.byType['missing-roots']===2&&sum.byType['missing-words']===3&&sum.byType['missing-meanings']===4&&sum.byType['missing-sources']===4&&sum.byType['missing-evidence']===4&&sum.byType['missing-morphology']===3&&sum.byType.conflicts===2&&sum.byType.unverified===4);
check('priorities',sum.byPriority.high===10&&sum.byPriority.medium===12&&sum.byPriority.low===4);
check('unique ids',new Set(gaps.map(x=>x.id)).size===gaps.length);
check('every gap sourced+criteria',gaps.every(x=>x.label&&x.count>=0&&x.denominator>0&&x.priority&&x.sourceNeeded&&x.entryCriteria&&x.sourceLayer&&x.status==='open-no-approved-source-yet'&&x.filledInPhase===0));
check('pct exact',gaps.every(x=>x.pct===Math.round(x.count/x.denominator*10000)/100));
for(const[p,h]of Object.entries(meta.sourceHashes))
 check('source hash '+p,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex')===h);
check('ui lazy',['missingDataView','missingDataBtn','مركز البيانات المفقودة',"fetch('data/missing-data/index.json')",'function missingDataFilter','function missingImportSummary','function openMissingData','missingDataZeroBtn','missingDataImportFile'].every(m=>html.includes(m))&&html.split("fetch('data/missing-data/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v90 lazy',sw.includes('arumah-static-v144')&&!sw.includes('data/missing-data'));}
/* independent recomputation */
const adv=read('data/advanced-search/index.json').meta.inventory;
const zero=read('data/zero-result/index.json').meta;
const rc=read('data/root-completeness/index.json').meta;
const dq=read('data/data-quality/index.json').meta;
const hr=read('data/human-review/index.json').meta;
const cf=read('data/conflict/index.json').meta;
const ev=read('data/evidence/index.json').meta;
const cl=read('data/classical/index.json').meta;
const lex=read('data/lexical/index.json').meta;
const issue=id=>dq.issues.find(i=>i.id===id).violations;
const gapCat=id=>rc.gapCategories.find(x=>x.id===id).roots;
check('bare 12',g('bare-roots').count===zero.inventory.bareRoots&&g('bare-roots').count===12&&g('bare-roots').samples.length===12);
check('quran unlinked 18',g('quran-roots-unlinked').count===rc.coverageStandard.quranSourceRoots-rc.coverageStandard.quranByRoot);
check('unknown forms',g('unknown-forms').count===lex.classCounts.unknown&&g('unknown-forms').count===2182);
check('forms no lemma',g('forms-no-lemma').count===lex.forms-lex.formsLemmaLinked);
check('arabized',g('arabized-unconfirmed').count===lex.arabized.candidateCount&&lex.arabized.confirmedCount===0);
check('roots no meaning',g('roots-no-meaning').count===gapCat('no-meaning')&&g('roots-no-meaning').count===126);
check('quran no meaning',g('quran-no-meaning').count===gapCat('quran-no-meaning'));
check('lemma no meaning',g('lemma-no-meaning').count===issue('lexical-lemma-meaning'));
check('records no meaning',g('records-no-meaning').count===adv.records-adv.withMeaning);
check('edition null',g('dictionary-edition').count===issue('dictionary-edition')&&g('dictionary-edition').count===34884);
check('truncated',g('dictionary-truncated').count===issue('dictionary-truncated'));
check('classical empty 5',g('classical-empty').count===cl.totals.emptyCategories&&g('classical-empty').samples.length===5);
check('claimed 3',g('claimed-references').count===cl.claimedReferences.length&&g('claimed-references').samples.includes('مقاييس اللغة'));
check('unsupported evidence 2',g('unsupported-evidence').count===Object.keys(ev.unsupportedTypes).length&&ev.byType.hadith===0&&ev.byType.poetry===521&&ev.byType.prose===2143&&ev.byType.inscription===0);
check('claims no evidence',g('claims-no-evidence').count===ev.claimsWithoutEvidenceRecord);
check('roots no evidence',g('roots-no-evidence').count===ev.rootsWithNeither);
check('no pattern/pos',g('records-no-pattern').count===adv.records-adv.withPattern&&g('records-no-pos').count===adv.records-adv.withPos);
check('derivatives pattern',g('derivatives-no-pattern').count===issue('derivatives-pattern'));
check('conflicts',g('conflicts-open').count===cf.summary.unresolved&&g('conflicts-high').count===cf.summary.bySeverity.high);
check('unverified',g('verified-by-empty').count===issue('roots-verified-by')&&g('review-queue').count===hr.summary.total&&g('draft-senses').count===hr.summary.draftSenses&&g('gold-wrong').count===adv.gold.wrongDistinct);
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,wordIndex=read('data/word-index.json'),
 meanings=loadMeaningsData().meanings;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim',mismatch===0&&Object.keys(quran.verses).length===6236&&quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('sal untouched',meanings.find(x=>x.root==='س-أ-ل').summary.includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',roots.length===9302&&wordIndex['كتاب']==='ك-ت-ب'&&wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
const a=html.indexOf('/* MISSING-DATA-CORE-START */'),b=html.indexOf('/* MISSING-DATA-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+'\nthis.missingDataFilter=missingDataFilter;this.missingImportSummary=missingImportSummary;',ctx);
check('filter all',ctx.missingDataFilter(gaps,'','').items.length===26);
check('filter meanings',ctx.missingDataFilter(gaps,'missing-meanings','').items.length===4);
check('filter high',ctx.missingDataFilter(gaps,'','high').items.length===10);
check('filter combo',ctx.missingDataFilter(gaps,'conflicts','high').items.length===2);
check('filter empty honest',ctx.missingDataFilter(gaps,'conflicts','low').items.length===0);
const imp=ctx.missingImportSummary([
 {surface:'main',query:'كمبيوتر',reason:'unknown-word',missing:'word'},
 {surface:'advanced',query:'x',reason:'unsupported-evidence',missing:'source'},
 {surface:'main',query:'y',reason:'unknown-word',missing:'word'},
 {bad:true},null]);
check('import summary',imp.total===5&&imp.valid===3&&imp.byReason['unknown-word']===2&&imp.byReason['unsupported-evidence']===1&&imp.byMissing.word===2&&imp.byMissing.source===1);
check('import empty honest',ctx.missingImportSummary([]).valid===0&&ctx.missingImportSummary(null).total===0);
console.log(`missing-data: ${passed} passed, ${failed} failed; gaps ${sum.gapItems} high ${sum.byPriority.high} medium ${sum.byPriority.medium} low ${sum.byPriority.low}`);
process.exit(failed?1:0);
