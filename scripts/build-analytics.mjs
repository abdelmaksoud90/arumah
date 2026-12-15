/* Phase 49 — التحليلات: تحليلات مدونة من التكرارات المسجلة فقط
   (أشهر الجذور والكلمات في المصحف) + تعريف تحليلات جهاز المستخدم
   المحلية بموافقة صريحة. لا خادم ولا حسابات ولا زوار وهميون. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData, meaningsSha } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const sha=p=>crypto.createHash('sha256')
 .update(fs.readFileSync(path.join(root,p))).digest('hex');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 wordIndex=read('data/word-index.json'),
 lexical=read('data/lexical/index.json').meta,
 semantic=read('data/semantic/index.json').meta,
 evidence=read('data/evidence/index.json').meta,
 patterns=read('data/patterns.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 meanings=loadMeaningsData();
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,
 elm=(quran.byRoot['ع-ل-م']||[]).length;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 ktb!==279||elm!==728||records!==30215||lexical.lemmas!==4284||
 lexical.forms!==16629||semantic.senses!==9266||evidence.records!==85181||
 patterns.canonicalPatterns!==41||coverage.analyzedDistinctPct!==98.53||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544)
 throw new Error('baseline differs');
/* أشهر الجذور: quranCount المسجل، تعادل أبجدي بالعرض */
const popularRoots=roots.filter(r=>(r.quranCount||0)>0)
 .map(r=>({root:(r.letters||[]).join('-'),count:r.quranCount,
  verses:(quran.byRoot[(r.letters||[]).join('-')]||[]).length,
  source:'data/roots.json quranCount + data/quran.json byRoot'}))
 .sort((a,b)=>b.count-a.count||a.root.localeCompare(b.root,'ar'))
 .slice(0,20);
/* أشهر الكلمات: صيغ البحث المتقدم المسجلة بتكرارها */
const advIndex=read('data/advanced-search/index.json');
let advRecords=[];
for(const s of advIndex.shards)
 advRecords=advRecords.concat(read('data/advanced-search/'+s.file).records);
if(advRecords.length!==30215)throw new Error('advanced records differ');
const rootDisplay=new Map(advIndex.dictionaries.roots.map((r,i)=>[i,r]));
const stripMarks=s=>String(s||'').replace(/[ً-ٰٟـۖ-ۭ]/g,'');
const popularWords=advRecords.filter(r=>r[0]===2&&(r[7]||0)>0)
 .map(r=>({word:r[1],normalized:r[2]||stripMarks(r[1]),
  root:(r[3]===null||r[3]===undefined||r[3]<0)?null:rootDisplay.get(r[3]),
  frequency:r[7],firstVerse:r[8],verseCount:r[9],
  source:'data/advanced-search form frequency'}))
 .sort((a,b)=>b.frequency-a.frequency||
  a.word.localeCompare(b.word,'ar')).slice(0,20);
const popularLemmas=advRecords.filter(r=>r[0]===1&&(r[7]||0)>0)
 .map(r=>({lemma:r[1],
  root:(r[3]===null||r[3]===undefined||r[3]<0)?null:rootDisplay.get(r[3]),
  frequency:r[7],firstVerse:r[8],
  source:'data/advanced-search lemma frequency'}))
 .sort((a,b)=>b.frequency-a.frequency||
  a.lemma.localeCompare(b.lemma,'ar')).slice(0,20);
const freqBands=advIndex.meta.inventory.byFreqBand;
const cases=[
 {id:'optin-off',kind:'record',expected:{recorded:0}},
 {id:'optin-on',kind:'record',expected:{recorded:1}},
 {id:'dedupe',kind:'record',expected:{recorded:1}},
 {id:'cap',kind:'record',expected:{events:500}},
 {id:'aggregate',kind:'aggregate',expected:{searches:3,zero:1,roots:2,words:1}},
 {id:'top-search',kind:'top',expected:{label:'كتاب',count:2}},
 {id:'trend-days',kind:'trend',expected:{days:2}},
 {id:'empty',kind:'aggregate',expected:{searches:0,zero:0}}];
const summary={popularRoots:popularRoots.length,
 popularWords:popularWords.length,popularLemmas:popularLemmas.length,
 topRoot:popularRoots[0].root,topRootCount:popularRoots[0].count,
 topWord:popularWords[0].word,topWordFrequency:popularWords[0].frequency,
 topLemma:popularLemmas[0].lemma,
 topLemmaFrequency:popularLemmas[0].frequency,
 rootsWithQuranCount:roots.filter(r=>(r.quranCount||0)>0).length,
 records,verses:6236,backend:false,accounts:false,tracking:false,
 optInDefault:false,eventCap:500};
const meta={phase:49,name:'ANALYTICS',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'تحليلات بلا تتبع: أشهر الجذور والكلمات واللمّات من تكرارات المصحف المسجلة في بيانات أرومة فقط، ونشاطك أنت (بحثك وصفحاتك وصفر نتائجك) على جهازك فقط إن فعّلته بنفسك — مقفول افتراضيًا، قابل للمسح والتصدير، ولا يُرسل لأي خادم ولا توجد حسابات ولا أرقام زوار.',
 method:'أشهر الجذور بترتيب quranCount المسجل تنازليًا والتعادل أبجديًا؛ أشهر الكلمات واللمّات بتكرار سجلات البحث المتقدم المسجل تنازليًا والتعادل أبجديًا؛ نشاط الجهاز أحداث محلية (search/root/word/zero) بسقف 500 وبإلغاء تكرار ثانيتين، وتجميعها واتجاهها اليومي بقواعد معلنة في النواة قابلة لإعادة الحساب.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,popularRoots,popularWords,popularLemmas,freqBands,cases,
 localAnalytics:{storageKey:'arumah-analytics-v1',optInDefault:false,
  eventTypes:['search','root','word','zero'],eventCap:500,
  dedupeMs:2000,clearable:true,exportable:true,sentAnywhere:false},
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:ktb,elmVerses:elm,coveragePct:98.53,meanings:9176,senses:9266,
  evidence:85181,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 sourceHashes:{roots:sha('data/roots.json'),quran:sha('data/quran.json'),
  wordIndex:sha('data/word-index.json'),meanings:meaningsSha(),
  lexical:sha('data/lexical/index.json'),
  advancedIndex:sha('data/advanced-search/index.json'),
  evidence:sha('data/evidence/index.json'),
  patterns:sha('data/patterns.json')},
 limitations:['الشهرة هنا تكرار في مدونة المصحف المسجلة فقط، لا شعبية استخدام ولا بحث عند الناس.',
  'نشاط الجهاز يبدأ من لحظة تفعيلك فقط؛ ما قبله غير مسجل ولا يُستنتج.',
  'مسح بيانات المتصفح يمحو النشاط المحلي؛ لا نسخة عند أي خادم.',
  'اتجاه البحث اليومي من أحداث جهازك وحدها وقد يكون فارغًا بصدق.'],
 entryCriteria:['أي رقم تحليلي من تكرار مسجل أو حدث جهاز بموافقة صريحة.',
  'لا تتبع ولا بصمة جهاز ولا إرسال؛ التفعيل والمسح والتصدير بيد المستخدم.',
  'لا أرقام زوار أو اتجاهات عامة بلا مصدر قياس حقيقي موثق.'],
 sources:['data/roots.json','data/quran.json',
  'data/advanced-search/index.json','data/lexical/index.json',
  'data/analyzer-coverage.json']};
fs.mkdirSync(path.join(root,'data/analytics'),{recursive:true});
fs.writeFileSync(path.join(root,'data/analytics/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('popularRoots',summary.popularRoots,summary.topRoot,
 summary.topRootCount,'popularWords',summary.popularWords,
 summary.topWord,summary.topWordFrequency,'lemmas',
 summary.topLemma,summary.topLemmaFrequency);
