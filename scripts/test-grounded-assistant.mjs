/* Phase 35 test — QA set recomputed from recorded layers. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
let passed=0,failed=0; const check=(n,ok)=>{if(ok)passed++;else{failed++;console.error('✗ '+n)}};
const meta=read('data/grounded-assistant/index.json').meta, inv=meta.inventory;
const roots=read('data/roots.json'), meanings=loadMeaningsData().meanings,
 patterns=read('data/patterns.json').patterns, quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran, wordIndex=read('data/word-index.json');
check('meta/cases/intents/classes',meta.phase===35&&meta.cases.length===16&&meta.intents.length===7&&meta.classifications.length===4);
check('inventory',inv.roots===9302&&inv.records===30215&&inv.verses===6236&&inv.meanings===9290&&inv.senses===9380&&inv.evidence===85181&&inv.patterns===41&&inv.generativeInference===0&&inv.externalModel===0);
check('quran controls',inv.quranMismatch===0&&inv.ktbVerses===279&&inv.elmVerses===728&&quran.verses['2:2']===raw.find(x=>x.chapter===2&&x.verse===2).text);
check('gold/coverage',inv.gold.correctDistinct===14529&&inv.gold.coveredDistinct===14544&&inv.gold.wrongDistinct===12&&inv.gold.wrongTokens===27&&inv.coveragePct===98.53);
for(const s of meta.sources)check('source hash '+s.path,crypto.createHash('sha256').update(fs.readFileSync(path.join(root,s.path))).digest('hex')===s.sha256);
check('ui lazy',['assistantView','assistantBtn','المساعد المؤسس على البيانات',"fetch('data/grounded-assistant/index.json')",'لا دليل مسجل'].every(m=>html.includes(m))&&html.split("fetch('data/grounded-assistant/index.json')").length===2);
for(const f of ['sw.js','assets/sw.js']){const sw=fs.readFileSync(path.join(root,f),'utf8');check(f+' v84 lazy',sw.includes('arumah-static-v148')&&!sw.includes('data/grounded-assistant'));}
const a=html.indexOf('/* ASSISTANT-CORE-START */'),b=html.indexOf('/* ASSISTANT-CORE-END */');
check('core markers',a>=0&&b>a);
const ctx={console};vm.createContext(ctx);
vm.runInContext(html.slice(a,b)+'\nthis.A={assistantAnswer,assistantValidateAnswer,ASSISTANT_CLASSES};',ctx);
const A=ctx.A, data={roots,meanings,patterns,quran,wordIndex,literature:read('data/literature/index.json'),conflicts:read('data/conflict/index.json').meta.conflicts}; /* convergence: ctx mirrors loadAssistantCtx */
let claims=0,resolved=0,unsupported=0,answered=0,unknown=0;
for(const c of meta.cases){
 const ans=A.assistantAnswer(c.question,data);
 check('case '+c.id+' status',ans.status===c.expected);
 check('case '+c.id+' validated',A.assistantValidateAnswer(ans));
 if(ans.status==='answered')answered++;else unknown++;
 for(const cl of ans.claims){claims++;
  if(cl.classification==='AI INFERENCE')unsupported++;
  if(cl.source&&cl.evidence&&cl.confidence)resolved++;
 }
}
check('answered/unknown split',answered===11&&unknown===5);
check('citation resolution 100%',claims>0&&resolved===claims);
check('unsupported claim 0',unsupported===0);
const ktb=A.assistantAnswer('ما معنى جذر ك-ت-ب؟',data);
check('ktb sense verbatim',ktb.claims.some(c=>c.text.includes('كتب الشيء أي جمعه وضمّ بعضه إلى بعض')&&c.source==='لسان العرب'));
const sal=A.assistantAnswer('ما معنى جذر س-أ-ل؟',data);
const salRec=meanings.find(x=>x.root==='س-أ-ل');
check('sal summary verbatim',sal.claims[0].text.includes(salRec.summary));
check('word ktab root',A.assistantAnswer('ما جذر كلمة كتاب؟',data).claims[0].text.includes(wordIndex['كتاب']));
check('ybkwn root',wordIndex['يبكون']==='ب-ك-و'&&A.assistantAnswer('ما جذر كلمة يبكون؟',data).claims[0].text.includes('ب-ك-و'));
const pat=A.assistantAnswer('ما وزن فاعل ووظيفته؟',data);
const patRec=patterns.find(x=>x.name==='فاعل');
check('pattern function/counts',pat.claims.some(c=>c.text.includes(patRec.semanticFunction.value))&&pat.claims.some(c=>c.text.includes(String(patRec.frequency.lemmaCount))));
check('verse verbatim',A.assistantAnswer('ما نص الآية 2:2؟',data).claims[0].text.includes(quran.verses['2:2']));
check('frequency ktb/elm',A.assistantAnswer('كم مرة ورد جذر ك-ت-ب في القرآن؟',data).claims[0].text.includes('279')&&A.assistantAnswer('كم آية لجذر ع-ل-م؟',data).claims[0].text.includes('728'));
check('unknowns honest',['ما جذر كلمة كمبيوتر؟','اذكر حديثًا عن جذر ك-ت-ب','ما رأيك في أفضل جذر؟'].every(q=>{const x=A.assistantAnswer(q,data);return x.status==='unknown'&&x.claims[0].classification==='UNKNOWN'&&x.claims[0].text.includes('لا دليل مسجل')}));
console.log(`grounded-assistant: ${passed} passed, ${failed} failed; cases ${meta.cases.length}, claims ${claims}, citation ${resolved}/${claims}, unsupported ${unsupported}`);
process.exit(failed?1:0);
