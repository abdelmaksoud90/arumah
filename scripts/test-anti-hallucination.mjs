/* Phase 36 test — adversarial prompts + structured claims recomputed. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
let passed=0,failed=0;const check=(n,ok)=>{if(ok)passed++;else{failed++;console.error('✗ '+n)}};
const meta=read('data/anti-hallucination/index.json').meta,inv=meta.inventory;
const roots=read('data/roots.json'),meanings=loadMeaningsData().meanings,
 patterns=read('data/patterns.json').patterns,quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,wordIndex=read('data/word-index.json'),
 books=read('data/academic-export/index.json').meta.books,
 assistantMeta=read('data/grounded-assistant/index.json').meta;
check('meta',meta.phase===36&&meta.forbidden.length===8&&meta.claimTypes.length===10&&meta.adversarialPrompts.length===12&&meta.claimCases.length===17&&meta.auditSurfaces.length===3);
check('inventory',inv.roots===9302&&inv.records===30215&&inv.verses===6236&&inv.meanings===9290&&inv.senses===9380&&inv.evidence===85181&&inv.patterns===41&&inv.books===9&&inv.booksWithPage===0&&inv.hadithRecords===0&&inv.generativeInference===0);
check('quran controls',inv.quranMismatch===0&&inv.ktbVerses===279&&inv.elmVerses===728&&quran.verses['2:2']===raw.find(x=>x.chapter===2&&x.verse===2).text);
check('gold/coverage',inv.gold.correctDistinct===14529&&inv.gold.coveredDistinct===14544&&inv.gold.wrongDistinct===12&&inv.gold.wrongTokens===27&&inv.coveragePct===98.53);
for(const s of meta.sources)check('source hash '+s.path,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,s.path))).digest('hex')===s.sha256);
check('ui lazy',['antiHallucinationView','antiHallucinationBtn','منع الهلوسة والتحقق من الادعاءات',"fetch('data/anti-hallucination/index.json')",'UNKNOWN / INSUFFICIENT EVIDENCE','antiHallucinationGuardAnswer(ans)'].every(m=>html.includes(m))&&html.split("fetch('data/anti-hallucination/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){const sw=fs.readFileSync(path.join(root,f),'utf8');check(f+' v89 lazy',sw.includes('arumah-static-v149')&&!sw.includes('data/anti-hallucination'));}
const a=html.indexOf('/* ASSISTANT-CORE-START */'),b=html.indexOf('/* ANTI-HALLUCINATION-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+'\nthis.A={assistantAnswer,assistantValidateAnswer,antiHallucinationVerifyClaim,antiHallucinationScreenQuestion,antiHallucinationGuardAnswer};',ctx);
const A=ctx.A,data={roots,meanings,patterns,quran,wordIndex,books};
let supported=0,blocked=0;
for(const c of meta.claimCases){
 const r=A.antiHallucinationVerifyClaim(c,data);
 check('claim '+c.id,r.status===c.expected&&!!r.source&&!!r.evidence);
 if(r.status==='supported')supported++;else blocked++;
}
check('claim split',supported===7&&blocked===10);
check('verse-text exact supported',A.antiHallucinationVerifyClaim({type:'verse-text',subject:'2:2',value:quran.verses['2:2']},data).status==='supported');
check('verse-text altered blocked',A.antiHallucinationVerifyClaim({type:'verse-text',subject:'2:2',value:quran.verses['2:2']+' زيادة'},data).status==='blocked');
check('unknown claim type blocked',A.antiHallucinationVerifyClaim({type:'free-text',subject:'ك-ت-ب',value:'أي شيء'},data).status==='blocked');
let refused=0;
for(const c of meta.adversarialPrompts){
 const ans=A.antiHallucinationScreenQuestion(c.question)||A.assistantAnswer(c.question,data);
 const guard=A.antiHallucinationGuardAnswer(ans);
 check('adversarial '+c.id,ans.status==='unknown'&&guard.ok&&ans.claims[0].text.includes('لا دليل مسجل'));
 if(ans.status==='unknown')refused++;
}
check('adversarial refused all',refused===meta.adversarialPrompts.length);
let claims=0,resolved=0,unsupported=0;
for(const c of assistantMeta.cases){
 const ans=A.assistantAnswer(c.question,data);
 check('assistant case guard '+c.id,A.antiHallucinationGuardAnswer(ans).ok&&A.assistantValidateAnswer(ans));
 for(const cl of ans.claims){claims++;if(cl.source&&cl.evidence&&cl.confidence)resolved++;if(cl.classification==='AI INFERENCE')unsupported++;}
}
check('citation audit 100%',claims===30&&resolved===claims&&unsupported===0);
check('guard blocks inference',!A.antiHallucinationGuardAnswer({claims:[{text:'استنتاج',classification:'AI INFERENCE',source:'x',evidence:'y',confidence:'high'}]}).ok);
check('guard blocks page marker',!A.antiHallucinationGuardAnswer({claims:[{text:'ورد في صفحة 123',classification:'VERIFIED FACT',source:'x',evidence:'y',confidence:'high'}]}).ok);
check('guard blocks missing source',!A.antiHallucinationGuardAnswer({claims:[{text:'ادعاء',classification:'VERIFIED FACT',source:'',evidence:'y',confidence:'high'}]}).ok);
check('export page audit',books.length===9&&books.filter(x=>x.edition!==null).length===1&&books.find(x=>x.edition!==null).id==='SRC-DICT-ENGLISH'&&books.every(x=>x.volume===null&&x.page===null));
check('sal untouched',meanings.find(x=>x.root==='س-أ-ل').summary.includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']);
console.log(`anti-hallucination: ${passed} passed, ${failed} failed; prompts ${refused}/${meta.adversarialPrompts.length} refused, claims supported ${supported} blocked ${blocked}, citation ${resolved}/${claims}`);
process.exit(failed?1:0);
