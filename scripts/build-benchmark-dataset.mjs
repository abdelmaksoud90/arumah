/* Phase 61 — Benchmark Dataset: مجموعات تقييم ذهبية من البيانات
   المسجلة فقط (استخراج جذر وبحث وصرف) بتقسيمات معلنة وحزام تسجيل؛
   لا بيانات خارجية مخترعة، والحديثة صفر صريح بلا مدونة مرخصة. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const size=p=>fs.statSync(path.join(root,p)).size;
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 coverage=read('data/analyzer-coverage.json').summary,
 wordIndex=read('data/word-index.json');
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||records!==30215||
 coverage.analyzedDistinctPct!==98.53||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544)
 throw new Error('baseline differs');
const rootLetters=new Map(roots.map(r=>[r.letters.join('-'),r.letters]));
const forms=[];
for(const f of fs.readdirSync(path.join(root,'data/lexical/forms')))
 if(f.endsWith('.json'))
  forms.push(...read('data/lexical/forms/'+f).records);
const diac=[];
for(const f of fs.readdirSync(path.join(root,'data/diacritization')))
 if(f.endsWith('.json')&&f!=='index.json'){
  const rec=read('data/diacritization/'+f).records;
  for(const[key,v]of Object.entries(rec))diac.push({key,...v});}
const splitOf=(cat,input)=>{
 const h=crypto.createHash('sha256').update(cat+'|'+input).digest()[0]%100;
 return h<70?'train':h<85?'dev':'test';};
const fromForm=(cat,f,note)=>({id:cat+':'+f.normalizedForm,category:cat,
 split:splitOf(cat,f.normalizedForm),input:f.normalizedForm,
 expected:{root:f.root,lemma:f.lemma||null,pattern:f.pattern||null,
  posCodes:f.posCodes||[],vocalizedForm:f.vocalizedForm||null},
 frequency:f.frequency,firstVerse:f.evidence?.firstVerse||null,
 source:'data/lexical/forms/',attestation:f.attestation,note});
const fromDiac=(cat,d,note)=>({id:cat+':'+d.key,category:cat,
 split:splitOf(cat,d.key),input:d.key,
 expected:{root:d.root||d.candidates.find(c=>c.root)?.root||null,
  lemma:null,pattern:d.candidates.find(c=>c.pattern)?.pattern||null,
  posCodes:[],vocalizedCandidates:d.candidates.map(c=>c.form)},
 frequency:d.candidates.reduce((s,c)=>s+(c.freq||0),0),
 firstVerse:d.candidates[0]?.firstVerse||null,
 source:'data/diacritization/',attestation:'quran-corpus',note});
const rooted=forms.filter(f=>f.root&&f.frequency);
const byFreq=(a,b)=>b.frequency-a.frequency||
 a.normalizedForm.localeCompare(b.normalizedForm,'ar');
const byName=(a,b)=>a.normalizedForm.localeCompare(b.normalizedForm,'ar');
const lettersOf=f=>rootLetters.get(f.root)||f.root.split('-');
const N=100;
const cats=[
 {id:'common',label:'كلمات شائعة',
  method:'أعلى 100 صيغة مسجلة الجذر تكرارًا في مدونة المصحف',
  items:[...rooted].sort(byFreq).slice(0,N)
   .map(f=>fromForm('common',f,'تكرار مسجل '+f.frequency))},
 {id:'rare',label:'كلمات نادرة',
  method:'100 صيغة مسجلة الجذر بتكرار 1 مرتبة أبجديًا حتميًا',
  items:rooted.filter(f=>f.frequency===1).sort(byName).slice(0,N)
   .map(f=>fromForm('rare',f,'تكرار مسجل 1'))},
 {id:'ambiguous',label:'كلمات ملتبسة',
  method:'100 مفتاح بلا تشكيل له 3 مرشحات مشكولة مسجلة فأكثر',
  items:diac.filter(d=>d.candidates.length>=3)
   .sort((a,b)=>b.candidates.length-a.candidates.length||
    a.key.localeCompare(b.key,'ar')).slice(0,N)
   .map(d=>fromDiac('ambiguous',d,
    d.candidates.length+' مرشحات مشكولة مسجلة'))},
 {id:'weak',label:'جذور معتلة',
  method:'100 صيغة جذرها المسجل فيه واو أو ياء، بأعلى تكرار',
  items:rooted.filter(f=>lettersOf(f).some(c=>c==='و'||c==='ي'))
   .sort(byFreq).slice(0,N)
   .map(f=>fromForm('weak',f,'جذر معتل '+f.root))},
 {id:'hamzated',label:'جذور مهموزة',
  method:'100 صيغة جذرها المسجل فيه همزة (أ)، بأعلى تكرار',
  items:rooted.filter(f=>lettersOf(f).includes('أ'))
   .sort(byFreq).slice(0,N)
   .map(f=>fromForm('hamzated',f,'جذر مهموز '+f.root))},
 {id:'doubled',label:'جذور مضعفة',
  method:'100 صيغة جذرها ثلاثي عينه كلامه، بأعلى تكرار',
  items:rooted.filter(f=>{const l=lettersOf(f);
    return l.length===3&&l[1]===l[2];}).sort(byFreq).slice(0,N)
   .map(f=>fromForm('doubled',f,'جذر مضعف '+f.root))},
 {id:'classical',label:'كلمات كلاسيكية',
  method:'100 صيغة مثبتة في مدونة المصحف (النص الكلاسيكي الكامل الوحيد المسجل) بأعلى تكرار',
  items:rooted.filter(f=>f.attestation==='quran-corpus')
   .sort(byFreq).slice(0,N)
   .map(f=>fromForm('classical',f,'مثبتة في مدونة المصحف'))},
 {id:'modern',label:'كلمات حديثة',
  method:'صفر صريح: لا مدونة حديثة موثقة مرخصة على القرص، فلا كلمة حديثة مخترعة',
  items:[]},
 {id:'difficult',label:'حالات صرفية صعبة',
  method:'100 صيغة مرتبطة بأكثر من لمّة مسجلة، بأعلى تكرار',
  items:rooted.filter(f=>(f.lemmaLinks||[]).length>1)
   .sort(byFreq).slice(0,N)
   .map(f=>fromForm('difficult',f,
    f.lemmaLinks.length+' لمّات مرتبطة مسجلة'))},
 {id:'spelling-variants',label:'متغيرات إملائية',
  method:'100 مفتاح بلا تشكيل له رسمان مشكولان مسجلان فأكثر',
  items:diac.filter(d=>d.candidates.length>=2)
   .sort((a,b)=>b.candidates.length-a.candidates.length||
    a.key.localeCompare(b.key,'ar')).slice(0,N)
   .map(d=>fromDiac('spelling-variants',d,
    d.candidates.length+' رسوم مسجلة'))},
];
const items=cats.flatMap(c=>c.items);
const splits={train:0,dev:0,test:0};
for(const i of items)splits[i.split]++;
/* حزام التسجيل: خط أساس بحث فهرس الكلمات الحرفي، معلن لا محلل */
const rootedItems=items.filter(i=>i.expected.root);
const rootHits=rootedItems.filter(i=>wordIndex[i.input]===i.expected.root);
const searchHits=items.filter(i=>wordIndex[i.input]||
 forms.some(f=>f.normalizedForm===i.input));
const patternItems=items.filter(i=>i.expected.pattern);
const scoring={harness:'scorePredictions(items,predictions): دقة الجذر = توقعات مطابقة للجذر المسجل ÷ عناصر بجذر مسجل؛ دقة الوزن كذلك حيث سُجل وزن؛ نسبة إصابة البحث = مدخلات موجودة حرفيًا في فهرس الكلمات أو الصيغ ÷ الكل. التوقع الغائب خطأ معلن لا يُحذف من المقام.',
 baseline:{method:'بحث حرفي في data/word-index.json بالمدخل كما هو (لا تحليل صرفي)',
  rootAccuracy:{correct:rootHits.length,total:rootedItems.length,
   pct:Math.round(rootHits.length/rootedItems.length*10000)/100},
  searchHit:{correct:searchHits.length,total:items.length,
   pct:Math.round(searchHits.length/items.length*10000)/100},
  patternCoverage:{withPattern:patternItems.length,total:items.length,
   pct:Math.round(patternItems.length/items.length*10000)/100},
  patternAccuracy:null,
  patternNote:'لا خط أساس وزن مستقل؛ الوزن المتوقع مسجل في العنصر لتسجيل توقعات خارجية'}};
const html=raw('index.html');
const navButtons=(html.match(/class="browse-btn"/g)||[]).length;
const views=(html.match(/class="corpus-view"/g)||[]).length;
const meta={phase:61,name:'Benchmark Dataset',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'مجموعة اختبار من البيانات المسجلة فقط: كل عنصر مدخل وتوقع مسجل (جذر/لمّة/وزن حيث سُجلت) ومصدر وموضع أول ورود حيث سُجل؛ الفئات قد تتداخل، والتقسيم حتمي ببصمة SHA256 للفئة والمدخل (70/15/15)، والحديثة صفر صريح بلا مدونة مرخصة — لا بيانات خارجية مخترعة.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 inventory:{roots:roots.length,records,verses:6236,quranMismatch:mismatch,
  ktb:279,alm:728,coveragePct:98.53,goldCorrect:14529,
  goldCovered:14544,wrong:12,override:0},
 summary:{categories:cats.length,items:items.length,
  uniqueInputs:new Set(items.map(i=>i.input)).size,
  modernItems:0,splits,homepageBytes:size('index.html'),
  navButtons,views,fetchedOnHomepage:false,precached:false},
 categories:cats.map(c=>({id:c.id,label:c.label,method:c.method,
  count:c.items.length,
  splits:{train:c.items.filter(i=>i.split==='train').length,
   dev:c.items.filter(i=>i.split==='dev').length,
   test:c.items.filter(i=>i.split==='test').length}})),
 items,scoring,
 limitations:[
  'الحديثة صفر صريح حتى تدخل مدونة حديثة موثقة مرخصة بقاعدة المقام.',
  'الكلاسيكية من مدونة المصحف فقط، النص الكلاسيكي الكامل الوحيد المسجل.',
  'الجذر المتوقع هو المسجل في البيانات لا حكم خارجي مستقل؛ خط الأساس بحث فهرس حرفي لا المحلل.',
  'خط أساس 100% متوقع لأن جذر الصيغ مسجل من فهرس الكلمات نفسه؛ ليس دقة محلل مستقلة.',
  'الفئات تتداخل عمدًا (الشائعة والكلاسيكية مثلًا) فمجموعها أكبر من المدخلات الفريدة.'],
 entryCriteria:[
  'مدونة حديثة تدخل بمصدر ورخصة وطريقة إسناد جذر موثقة.',
  'أي عنصر جديد بسجل مصدر وموضع، لا كلمة مخترعة.',
  'إعادة بناء حتمية: نفس المدخلات تعطي نفس العناصر والتقسيمات.'],
 sources:['data/roots.json','data/quran.json','data/lexical/forms/',
  'data/diacritization/','data/word-index.json',
  'data/analyzer-coverage.json']};
fs.mkdirSync(path.join(root,'data/benchmark-dataset'),{recursive:true});
fs.writeFileSync(path.join(root,'data/benchmark-dataset/index.json'),
 JSON.stringify({meta},null,1));
console.log('benchmark-dataset items',items.length,
 'unique',meta.summary.uniqueInputs,'splits',JSON.stringify(splits),
 'rootBaseline',scoring.baseline.rootAccuracy.pct+'%',
 'searchHit',scoring.baseline.searchHit.pct+'%');
