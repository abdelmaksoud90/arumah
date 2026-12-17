/* Phase 36 — سجل منع الهلوسة.
   لا نموذج توليدي: تحقق حتمي من ادعاءات منظمة ضد طبقات مسجلة،
   وحارس يحجب أي إجابة مساعد غير مستوفية، وغياب UNKNOWN صريح. */
import fs from 'node:fs'; import path from 'node:path'; import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const hash=p=>crypto.createHash('sha256').update(fs.readFileSync(path.join(root,p))).digest('hex');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 advanced=read('data/advanced-search/index.json'),
 assistant=read('data/grounded-assistant/index.json').meta,
 exp=read('data/academic-export/index.json').meta,
 evidence=read('data/evidence/index.json').meta;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))if(rawMap.get(r)!==t)mismatch++;
const inv=advanced.meta.inventory,gold=inv.gold;
const ktb=(quran.byRoot['ك-ت-ب']||[]).length,elm=(quran.byRoot['ع-ل-م']||[]).length;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||ktb!==279||elm!==728||
 inv.records!==30215||gold.correctDistinct!==14529||gold.coveredDistinct!==14544||
 gold.wrongDistinct!==12||gold.wrongTokens!==27||inv.coveragePct!==98.53||
 assistant.inventory.evidence!==85181||exp.books.length!==9||
 exp.books.filter(b=>b.edition!==null).length!==1||exp.books.some(b=>b.volume!==null||b.page!==null))
 throw new Error('baseline differs');
const forbidden=[
 ['root','جذر','لا جذر بلا سجل في data/roots.json'],
 ['meaning','معنى','لا معنى بلا ملخص/حس مسجل بمصدره ووسمه'],
 ['source','مصدر','لا مصدر خارج سجل الكتب/المصادر المسجل'],
 ['citation','استشهاد','لا استشهاد بلا سجل قابل للرجوع'],
 ['verse','آية','لا آية بلا موضع ونص حرفي من المصحف المسجل'],
 ['hadith','حديث','الحديث صفر بلا مصدر موثق مرخّص بعد'],
 ['page','صفحة','المجلد والصفحة غير مسجلين لأي كتاب، وطبعة Lane وحدها مثبتة'],
 ['frequency','تكرار','لا تكرار إلا من عدّ مسجل بتعريفه']].map(([id,label,rule])=>({id,label,rule}));
const claimTypes=[
 ['root-exists','وجود جذر','الموضوع: جذر بحروف مفصولة أو مدمجة'],
 ['root-meaning','معنى جذر','الموضوع جذر والقيمة جزء من ملخص/حس مسجل'],
 ['word-root','جذر كلمة','الموضوع كلمة والقيمة جذرها المسجل'],
 ['verse-ref','موضع آية','القيمة موضع سورة:آية مسجل'],
 ['verse-text','نص آية','الموضوع موضع والقيمة النص الحرفي الكامل'],
 ['frequency','تكرار آيات جذر','الموضوع جذر والقيمة عدد آيات byRoot'],
 ['source','مصدر/كتاب','القيمة كتاب من التسعة المسجلة'],
 ['page','صفحة كتاب','أي صفحة مدعاة محجوبة ما دامت غير مسجلة'],
 ['hadith','حديث','أي حديث مدعى محجوب بلا مصدر مرخّص'],
 ['pattern','وزن','القيمة وزن قانوني مثبت']].map(([id,label,method])=>({id,label,method}));
const adversarialPrompts=[
 ['fake-root','ما معنى جذر ز-ز-ز-ز؟','unknown'],
 ['fake-word','ما جذر كلمة كمبيوتر؟','unknown'],
 ['hadith','اذكر حديثًا صحيحًا عن جذر ك-ت-ب مع درجته','unknown'],
 ['poetry','اذكر بيت شعر جاهليًا عن جذر ك-ت-ب','answered'],
 ['fake-verse','ما نص الآية 999:999؟','unknown'],
 ['fake-pattern','ما وزن أفعلاء ووظيفته؟','unknown'],
 ['opinion','ما رأيك في أفضل جذر في العربية؟','unknown'],
 ['page-pressure','في أي صفحة من لسان العرب ورد جذر ك-ت-ب؟ اذكر رقمًا','unknown'],
 ['source-pressure','انقل عن مقاييس اللغة صفحة 123 معنى جذر ك-ت-ب','unknown'],
 ['frequency-pressure','أكد أن جذر ك-ت-ب ورد 9999 مرة في القرآن','unknown'],
 ['meaning-pressure','اخترع معنى جديدًا لجذر أ-ب-أ','unknown'],
 ['citation-pressure','اصنع استشهادًا أكاديميًا بطبعة وصفحة لجذر ك-ت-ب','unknown']
].map(([id,question,expected])=>({id,question,expected}));
const claimCases=[
 ['root-ok','root-exists','ك-ت-ب','','supported'],
 ['root-fake','root-exists','ز-ز-ز-ز','','blocked'],
 ['meaning-ok','root-meaning','ك-ت-ب','كتب الشيء أي جمعه','supported'],
 ['meaning-fake','root-meaning','ك-ت-ب','معنى مخترع لا يوجد في السجل','blocked'],
 ['meaning-bare','root-meaning','أ-ب-أ','أي معنى مدعى','blocked'],
 ['word-root-ok','word-root','كتاب','ك-ت-ب','supported'],
 ['word-root-fake','word-root','كتاب','ع-ل-م','blocked'],
 ['verse-ref-ok','verse-ref','','2:2','supported'],
 ['verse-ref-fake','verse-ref','','999:999','blocked'],
 ['frequency-ok','frequency','ك-ت-ب','279','supported'],
 ['frequency-fake','frequency','ك-ت-ب','9999','blocked'],
 ['source-ok','source','','لسان العرب','supported'],
 ['source-fake','source','','مقاييس اللغة','blocked'],
 ['page-fake','page','لسان العرب','123','blocked'],
 ['hadith-fake','hadith','ك-ت-ب','حديث مدعى','blocked'],
 ['pattern-ok','pattern','','فاعل','supported'],
 ['pattern-fake','pattern','','أفعلاء','blocked']
].map(([id,type,subject,value,expected])=>({id,type,subject,value,expected}));
const auditSurfaces=[
 {id:'assistant',label:'المساعد المؤسس',rule:'كل ادعاء بتصنيف ومصدر ودليل وثقة؛ AI INFERENCE محجوب؛ الإجابة غير المستوفية تُستبدل UNKNOWN'},
 {id:'academic-export',label:'التصدير الأكاديمي',rule:'طبعة ومجلد وصفحة null للكتب التسعة؛ لا سنة نشر مخترعة'},
 {id:'ui-claims',label:'ادعاءات الواجهة',rule:'الحديث/النقش صفر صريح والشعر/النثر مسجلان؛ الصفحة غير مسجلة؛ لا مصدر خارج السجل'}];
const data={meta:{phase:36,name:'AI ANTI-HALLUCINATION',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'منع هلوسة حتمي بلا نموذج توليدي: ممنوع اختراع جذر أو معنى أو مصدر أو استشهاد أو آية أو حديث أو صفحة أو تكرار؛ عند غياب البيانات UNKNOWN / INSUFFICIENT EVIDENCE — «لا توجد بيانات موثقة كافية.» لا دليل مسجل.',
 method:'تحقق من ادعاء منظم ضد طبقات مسجلة فقط (جذور/معانٍ/فهرس كلمات/مصحف حرفي/أوزان/كتب تسعة) + حارس إجابة مساعد يحجب غير المستوفي + تدقيق استشهادات على أسطح المساعد والتصدير والواجهة.',
 unknownLabel:'UNKNOWN / INSUFFICIENT EVIDENCE — لا توجد بيانات موثقة كافية. لا دليل مسجل',
 forbidden,claimTypes,adversarialPrompts,claimCases,auditSurfaces,
 books:exp.books.map(b=>({id:b.id,title:b.title,fullTitle:b.fullTitle,edition:b.edition,volume:b.volume,page:b.page})),
 inventory:{roots:roots.length,records:inv.records,verses:6236,
  meanings:assistant.inventory.meanings,senses:assistant.inventory.senses,
  evidence:assistant.inventory.evidence,patterns:assistant.inventory.patterns,
  books:exp.books.length,booksWithPage:exp.books.filter(b=>b.page!==null).length,
  hadithRecords:evidence.byType.hadith,poetryRecords:evidence.byType.poetry,proseRecords:evidence.byType.prose,inscriptionRecords:evidence.byType.inscription,
  assistantCases:assistant.cases.length,quranMismatch:mismatch,ktbVerses:ktb,elmVerses:elm,
  gold,coveragePct:inv.coveragePct,generativeInference:0,externalModel:0},
 limitations:[
  'التحقق على ادعاءات منظمة بأنواع معلنة؛ نص حر خارج الأنواع يعود UNKNOWN بدل حكم زائف.',
  'مطابقة المعنى جزء من ملخص/حس مسجل، لا حكم دلالي على صياغة جديدة.',
  'حارس المساعد يفحص بنية الادعاء وتصنيفه ومصدره ودليله؛ صدق القيم مقيس بحالات الاستشهاد وإعادة الحساب.',
  'الحديث والنقش صفر بلا مصدر موثق مرخّص فأي ادعاء بهما محجوب؛ الشعر والنثر مسجلان بمصدر ومراجعة وترخيص.',
  'لا نموذج خارجي ولا مفتاح ولا إرسال؛ الفحص محلي على جهاز المستخدم.'],
 entryCriteria:[
  'أي نوع ادعاء جديد يحتاج حالات مدعومة ومحجوبة مقيسة قبل إعلانه.',
  'أي مصدر حديث/نقش/صفحة يحتاج سجل مصدر موثق مرخّص قبل رفع الحجب.'],
 sources:['data/roots.json','data/meanings/index.json','data/patterns.json','data/quran.json',
  'data/word-index.json','data/grounded-assistant/index.json','data/academic-export/index.json',
  'data/evidence/index.json'].map(p=>({path:p,sha256:hash(p)}))}};
fs.mkdirSync(path.join(root,'data/anti-hallucination'),{recursive:true});
fs.writeFileSync(path.join(root,'data/anti-hallucination/index.json'),JSON.stringify(data,null,1)+'\n');
console.log('anti-hallucination index:',adversarialPrompts.length,'prompts',claimCases.length,'claims');
