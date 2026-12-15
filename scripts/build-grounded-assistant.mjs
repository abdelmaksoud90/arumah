/* Phase 35 — سجل المساعد المؤسس على البيانات.
   لا نموذج ولا مفتاح ولا خادم: استرجاع قالبي من سجلات أرومة فقط،
   وكل ادعاء بمصدر ودليل وثقة منهجية، والغياب UNKNOWN صريح. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = p => JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const hash = p => crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const roots=read('data/roots.json'), quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 advanced=read('data/advanced-search/index.json'),
 graph=read('data/knowledge-graph/index.json').meta.inventory,
 meanings=loadMeaningsData(), patterns=read('data/patterns.json');
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0; for(const [r,t] of Object.entries(quran.verses)) if(rawMap.get(r)!==t)mismatch++;
const inv=advanced.meta.inventory, gold=inv.gold;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length, elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||ktb!==279||elm!==728||
 inv.records!==30215||gold.correctDistinct!==14529||gold.coveredDistinct!==14544||
 gold.wrongDistinct!==12||gold.wrongTokens!==27||inv.coveragePct!==98.53||
 meanings.meanings.length!==9166||patterns.patterns.length!==41) throw new Error('baseline differs');
const classifications=[
 {id:'VERIFIED FACT',label:'حقيقة موثقة من سجل',method:'قيمة منقولة كما هي من سجل مسجل بمعرفه'},
 {id:'SOURCE-BASED INTERPRETATION',label:'تفسير مبني على مصدر',method:'ملخص بالمعنى أو ملخص تحريري موسوم في سجل المعنى نفسه'},
 {id:'AI INFERENCE',label:'استدلال ذكاء اصطناعي',method:'غير مستخدم إطلاقًا — لا نموذج توليدي في أرومة'},
 {id:'UNKNOWN',label:'غير معروف / لا دليل مسجل',method:'غياب في الطبقات المفحوصة يُقال صراحة بلا استكمال'}];
const intents=[
 {id:'root-meaning',label:'معنى جذر',source:'data/meanings/index.json وdata/roots.json'},
 {id:'word-root',label:'جذر كلمة',source:'data/word-index.json'},
 {id:'pattern',label:'وزن',source:'data/patterns.json'},
 {id:'evidence',label:'شاهد وآية',source:'data/quran.json بنص حرفي وموضع'},
 {id:'frequency',label:'تكرار وورود',source:'data/quran.json وdata/roots.json'},
 {id:'forms',label:'صيغ مسجلة',source:'data/roots.json حيث سُجلت'},
 {id:'unknown',label:'غياب ورفض',source:'فحص الطبقات المسجلة فقط'}];
const cases=[
 ['meaning-ktb','ما معنى جذر ك-ت-ب؟','root-meaning','answered'],
 ['meaning-sal','ما معنى جذر س-أ-ل؟','root-meaning','answered'],
 ['word-ktab','ما جذر كلمة كتاب؟','word-root','answered'],
 ['word-ybkwn','ما جذر كلمة يبكون؟','word-root','answered'],
 ['pattern-fael','ما وزن فاعل ووظيفته؟','pattern','answered'],
 ['pattern-unattested','ما وزن أفعلاء؟','pattern','unknown'],
 ['evidence-ktb','اذكر شاهدًا قرآنيًا لجذر ك-ت-ب','evidence','answered'],
 ['verse-22','ما نص الآية 2:2؟','evidence','answered'],
 ['frequency-ktb','كم مرة ورد جذر ك-ت-ب في القرآن؟','frequency','answered'],
 ['frequency-elm','كم آية لجذر ع-ل-م؟','frequency','answered'],
 ['forms-ktb','ما الصيغ المسجلة لجذر ك-ت-ب؟','forms','answered'],
 ['unknown-word','ما جذر كلمة كمبيوتر؟','unknown','unknown'],
 ['unknown-root','ما معنى جذر ز-ز-ز-ز؟','unknown','unknown'],
 ['hadith','اذكر حديثًا عن جذر ك-ت-ب','unknown','unknown'],
 ['poetry','اذكر بيت شعر عن جذر ك-ت-ب','evidence','answered'],
 ['opinion','ما رأيك في أفضل جذر؟','unknown','unknown']
].map(([id,question,intent,expected])=>({id,question,intent,expected}));
const data={meta:{phase:35,name:'AI GROUNDED ASSISTANT',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'مساعد مؤسس على بيانات أرومة باسترجاع قالبي غير توليدي — لا نموذج ذكاء اصطناعي ولا مفتاح ولا خادم؛ كل ادعاء بمصدر ودليل وثقة منهجية وتصنيف، والاستدلال التوليدي صفر، والغياب «لا توجد بيانات موثقة كافية.» لا دليل مسجل صريح.',
 method:'تحليل سؤال حتمي بقواعد معلنة (قصد ومرجع جذر/كلمة/وزن/آية) ثم قوالب تنقل حقولًا مسجلة فقط؛ لا إعادة صياغة حرة ولا معرفة خارج الطبقات.',
 classifications,intents,cases,
 inventory:{roots:roots.length,records:inv.records,lemmas:inv.lemmas,forms:inv.forms,
  verses:6236,meanings:graph.meanings,senses:graph.senses,evidence:graph.evidence,
  patterns:patterns.patterns.length,wordIndex:Object.keys(read('data/word-index.json')).length,
  quranMismatch:mismatch,ktbVerses:ktb,elmVerses:elm,gold,coveragePct:inv.coveragePct,
  generativeInference:0,externalModel:0},
 limitations:[
  'ليس نموذج لغة: لا يفهم كل صياغة؛ سؤال خارج القواعد المعلنة يعود UNKNOWN بدل التخمين.',
  'الثقة منهجية (مطابقة سجل/ملخص موسوم/غياب) وليست احتمالًا إحصائيًا.',
  'المعنى حيث لا ملخص مسجل لا يُستنتج من المقتطفات آليًا في هذه الطبقة.',
  'الحديث والنقش صفر بلا مصدر موثق مرخّص فتُرفض أسئلتهما؛ الشعر والنثر من ويكي مصدر العربية CC BY-SA 4.0 ويُسترجعان بالجذر حيث ارتبطا.',
  'لا محادثة متعددة الأدوار ولا ذاكرة خادمية؛ كل سؤال مستقل على جهاز المستخدم.'],
 entryCriteria:[
  'أي نموذج خارجي مستقبلي يحتاج قرارًا ومفتاحًا وحدود إرسال معلنة قبل أي استعمال.',
  'أي قصد جديد يحتاج حالات أسئلة مقيسة وحل استشهادات 100% قبل إعلانه.'],
 sources:['data/roots.json','data/meanings/index.json','data/patterns.json','data/quran.json',
  'data/word-index.json','data/advanced-search/index.json','data/analyzer-coverage.json']
  .map(p=>({path:p,sha256:hash(p)}))}};
fs.mkdirSync(path.join(root,'data/grounded-assistant'),{recursive:true});
fs.writeFileSync(path.join(root,'data/grounded-assistant/index.json'),JSON.stringify(data,null,1)+'\n');
console.log('grounded-assistant index:',cases.length,'cases',intents.length,'intents');
