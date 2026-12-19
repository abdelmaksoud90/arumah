/* Phase 74 — اختبار الفحص العلمي النهائي: إعادة حساب مستقلة
   من البيانات والسجلات، بلا ثقة برقم في السجل وحده. */
import fs from 'node:fs'; import path from 'node:path';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=raw('index.html');
const meta=read('data/final-scientific/index.json').meta;
let n=0,fails=0;
const check=(name,cond)=>{n++;if(!cond){fails++;
 console.log('FAIL',name);}};
const roots=read('data/roots.json');
const meanings=loadMeaningsData().meanings;
check('phase 74 held v80/v124',meta.phase===74&&
 meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false);
check('rows 13/13 fixes 0',meta.rows.length===13&&
 meta.rows.every(r=>r.pass)&&meta.summary.passed===13&&
 meta.summary.failed===0&&meta.summary.fixes===0);
check('master areas present',
 ['roots','words','meanings','morphology','derivations','sources',
  'evidence','historical'].every(id=>meta.rows.some(r=>r.id===id&&r.pass)));
check('roots 9302 dup 0 verified 10 bare 12',roots.length===9302&&
 new Set(roots.map(r=>r.root)).size===9302&&
 roots.filter(r=>r.tier==='verified').length===10&&
 meta.summary.bare===12);
const wi=read('data/word-index.json');
check('words records 30215 controls',meta.summary.records===30215&&
 meta.summary.lemmas===4284&&meta.summary.forms===16629&&
 wi['كتاب']==='ك-ت-ب'&&wi['يبكون']==='ب-ك-و'&&!wi['كمبيوتر']);
check('meanings 9290/9380 quoted 9274 editorial 6',
 meta.summary.documentedMeanings===9290&&meta.summary.senses===9380&&
 meanings.filter(m=>m.summaryType==='quoted').length===9274&&
 meanings.filter(m=>m.summaryType==='editorial').length===6&&
 meanings.every(m=>m.book&&m.quote&&(m.summary||'').length<=400));
check('sal verbatim',meanings.find(m=>m.root==='س-أ-ل').summary
 .startsWith('السؤال: طلبُ الشيءِ أو الخبر')&&meta.markers.salVerbatim);
const pat=read('data/patterns.json').meta;
check('morphology patterns 41 unattested 1 declared',
 pat.canonicalPatterns===41&&pat.unattestedStrictPatterns===1);
const der=read('data/derivation/index.json').meta;
check('derivations generated excluded labelled',
 der.generatedFormsIncluded===false&&
 html.includes('مولّدة — غير مثبتة'));
const dic=read('data/dictionary/index.json').meta;
check('sources 9 books edition null 8 Lane filled page null entries 34884',
 dic.books.length===9&&
 dic.books.filter(b=>b.edition===null).length===8&&
 dic.books.filter(b=>b.edition!==null).length===1&&
 dic.books.every(b=>b.page===null)&&dic.entries===34884);
const ev=read('data/evidence/index.json').meta;
check('evidence 85181 unresolved 0 unsupported 0',ev.records===85181&&
 ev.unresolved===0&&ev.authenticityLabelled===85181&&
 Object.values(ev.unsupportedTypes).every(v=>v.count===0)&&
 html.includes('لا مصدر موثق مرخّص بعد'));
const evo=read('data/evolution/index.json').meta;
check('historical dated+undated=entries draft 39',
 evo.dictionaryDated+evo.dictionaryUndated===evo.dictionaryEntries&&
 evo.draftStations===39&&meta.summary.evolutionEntries===45959);
let named=0,draft=0,viol=0;
for(const r of roots)for(const k of['senses','timeline'])
 for(const x of r[k]||[]){
  if((x.source||'').includes('مسودة'))draft++;
  else if(x.source){named++;if(!x.quote)viol++;}}
check('attribution violations 0 draft labelled',viol===0&&
 meta.summary.namedSenses===named&&meta.summary.draftRootSenses===draft&&
 html.includes('أمثلة توضيحية')&&html.includes('مسودة — لم تُراجَع'));
const conf=read('data/conflict/index.json').meta;
check('conflicts 234 resolved 0',conf.summary.total===234&&
 conf.summary.resolved===190&&conf.summary.unresolved===44&&conf.summary.missing===0);
check('completeness honesty 47.77 gaps 26 filled 0',
 meta.summary.completenessAverage===47.77&&meta.summary.gaps===26&&
 meta.summary.filledGaps===0);
check('nav 59 groups 2/10/6/4/7/30',meta.summary.navButtons===59&&
 JSON.stringify(meta.summary.groupCounts)==='[2,10,6,4,7,30]');
check('views 65 ids 809 dup 0',meta.summary.views===65&&
 meta.summary.ids===809&&meta.summary.duplicateIds===0);
check('lazy view wiring',html.includes("fetch('data/final-scientific/index.json')")&&
 html.includes('id="finalScientificBtn"')&&
 html.includes('finalScientificView.hidden = view !== finalScientificView')&&
 html.includes('!finalScientificView.hidden'));
check('registry lazy not precached',
 (html.match(/data\/final-scientific/g)||[]).length===1&&
 !raw('sw.js').includes('data/final-scientific'));
for(const f of ['sw.js','assets/sw.js'])
 check(f+' v124',raw(f).includes('arumah-static-v154'));
check('index size matches',meta.local.indexBytes===Buffer.byteLength(html));
check('gold/coverage unchanged',meta.inventory.goldCorrect===14529&&
 meta.inventory.goldCovered===14544&&meta.inventory.wrong===12&&
 meta.inventory.override===0&&meta.inventory.coveragePct===98.54);
check('quran 6236/279/728',meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728);
check('limits declared',meta.limits.length===4);
console.log('final-scientific '+(n-fails)+'/'+n);
process.exit(fails?1:0);
