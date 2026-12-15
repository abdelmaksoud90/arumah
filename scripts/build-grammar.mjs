// Build the grammar/morphology teaching layer from recorded data.
// Qur'anic examples are copied from data/quran.json only after exact
// normalized-phrase verification. Conjugation cells are rule-generated
// teaching paradigms for attested roots and are labelled as generated,
// never as corpus evidence.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const sha256 = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const fail = (m) => { throw new Error('build-grammar: ' + m); };
function normalize(text) {
  return String(text || '')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[ۖ-ۭ]/g, '')
    .replace(/[،.؟!؛:«»"()]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ').trim();
}

const roots = readJson('data/roots.json');
const rootSet = new Set(roots.map((r) => (r.letters || []).join('-')));
const quran = readJson('data/quran.json');
const rawQuran = readJson('data/raw/quran-text-simple.json');
const rawByRef = new Map(rawQuran.quran.map((v) => [v.chapter + ':' + v.verse, v.text]));
const patterns = readJson('data/patterns.json');
const literature = readJson('data/literature/index.json');
const coverage = readJson('data/analyzer-coverage.json');

const lexicalForms = [];
for (const file of readdirSync(join(ROOT, 'data/lexical/forms')).filter((f) => f.endsWith('.json')).sort()) {
  lexicalForms.push(...readJson(join('data', 'lexical', 'forms', file)).records || []);
}
function attestedForm(normalizedForm, root) {
  const form = lexicalForms.find((x) => x.normalizedForm === normalizedForm && x.root === root);
  if (!form) fail(`attested form missing: ${normalizedForm} / ${root}`);
  return {
    form: form.vocalizedForm || form.originalForm || form.normalizedForm,
    normalizedForm: form.normalizedForm,
    root: form.root,
    pattern: form.pattern || null,
    frequency: form.frequency || null,
    firstVerse: form.evidence?.firstVerse || null,
    status: 'attested-in-recorded-lexical-data',
  };
}
function quranExample(ref, phrase, analysis) {
  const text = quran.verses[ref];
  if (!text || text !== rawByRef.get(ref)) fail('Qur’an example differs from raw: ' + ref);
  if (!normalize(text).includes(normalize(phrase))) {
    fail(`Qur’an phrase not found in ${ref}: ${phrase}`);
  }
  return {
    sourceType: 'quran', ref, phrase, text,
    textSha256: sha256(text), analysis,
    status: 'verbatim-quran-text; grammatical analysis is project rule explanation',
  };
}

const irabPatterns = [
  ['nominal-sentence', 'الجملة الاسمية: مبتدأ وخبر', 'يبدأ الكلام باسم مرفوع (مبتدأ) ويتم المعنى بخبر مرفوع أو شبه جملة في محل رفع.', '1:2', 'الحمد لله رب العالمين', '«الحمد» مبتدأ مرفوع، و«لله» شبه جملة في محل رفع خبر، و«رب» بدل أو نعت مرفوع وهو مضاف، و«العالمين» مضاف إليه مجرور بالياء.'],
  ['verbal-sentence', 'الجملة الفعلية: فعل وفاعل ومفعول', 'الفعل يطلب فاعلًا مرفوعًا، فإن كان متعديًا نصب مفعولًا به.', '29:44', 'خلق الله السماوات والأرض بالحق', '«خلق» فعل ماضٍ، و«الله» فاعل مرفوع، و«السماوات» مفعول به منصوب بالكسرة لأنه جمع مؤنث سالم، و«الأرض» معطوف منصوب.'],
  ['kana', 'كان وأخواتها', 'تدخل على الجملة الاسمية فترفع الاسم وتنصب الخبر.', '4:96', 'وكان الله غفورا رحيما', '«الله» اسم كان مرفوع، و«غفورًا» خبر كان منصوب، و«رحيمًا» خبر ثانٍ أو نعت منصوب.'],
  ['inna', 'إن وأخواتها', 'تدخل على الجملة الاسمية فتنصب الاسم وترفع الخبر.', '2:173', 'إن الله غفور رحيم', '«الله» اسم إن منصوب، و«غفور» خبر إن مرفوع، و«رحيم» خبر ثانٍ أو نعت مرفوع.'],
  ['jar-idafa', 'الجار والمجرور والإضافة', 'حرف الجر يجر الاسم بعده، والمضاف إليه مجرور دائمًا، ويُحذف تنوين المضاف ونون المثنى والجمع عند الإضافة.', '1:1', 'بسم الله الرحمن الرحيم', 'الباء حرف جر، و«اسم» مجرور وهو مضاف، و«الله» مضاف إليه مجرور، و«الرحمن الرحيم» نعتان مجروران.'],
  ['naat', 'النعت', 'النعت يتبع المنعوت في الإعراب والتعريف والتنكير غالبًا، وفي العدد والجنس بحسب نوعه.', '1:6', 'اهدنا الصراط المستقيم', '«الصراط» مفعول به ثانٍ منصوب، و«المستقيم» نعت منصوب يتبعه في التعريف والإفراد والتذكير.'],
  ['hal', 'الحال', 'اسم نكرة منصوب أو جملة في محل نصب يبين هيئة صاحبه وقت وقوع الفعل.', '12:16', 'وجاءوا أباهم عشاء يبكون', 'جملة «يبكون» في محل نصب حال من فاعل «جاءوا»، و«عشاء» ظرف زمان منصوب.'],
  ['tamyiz', 'التمييز', 'اسم نكرة منصوب يزيل إبهام ما قبله، ومنه تمييز النسبة بعد فعل أو صفة.', '19:4', 'واشتعل الرأس شيبا', '«الرأس» فاعل مرفوع، و«شيبًا» تمييز منصوب بيّن جهة الاشتعال.'],
  ['mafoul-mutlaq', 'المفعول المطلق', 'مصدر منصوب من لفظ الفعل يؤكده أو يبين نوعه أو عدده.', '4:164', 'وكلم الله موسى تكليما', '«تكليمًا» مفعول مطلق منصوب مؤكد للفعل «كلّم».'],
  ['mafoul-liajlih', 'المفعول لأجله', 'مصدر قلبي منصوب يبين سبب وقوع الفعل ويشارك فاعله في الزمن غالبًا.', '2:19', 'يجعلون أصابعهم في آذانهم من الصواعق حذر الموت', '«حذر» مفعول لأجله منصوب وهو مضاف، و«الموت» مضاف إليه مجرور.'],
  ['zarf', 'الظرف / المفعول فيه', 'اسم منصوب يدل على زمان الفعل أو مكانه ويتضمن معنى «في».', '17:1', 'سبحان الذي أسرى بعبده ليلا', '«ليلًا» ظرف زمان منصوب متعلق بـ«أسرى».'],
  ['istithna', 'الاستثناء بـ«إلا»', 'بعد كلام تام موجب يكون المستثنى منصوبًا وجوبًا في المشهور.', '15:30', 'فسجد الملائكة كلهم أجمعون', 'هذا الشاهد لتمام الكلام قبل الاستثناء في الآية التالية؛ انظر نمط التوكيد.'],
  ['istithna-illa', 'المستثنى بعد «إلا»', 'إذا كان الكلام تامًا موجبًا نُصب المستثنى بعد إلا.', '15:31', 'إلا إبليس أبى أن يكون مع الساجدين', '«إبليس» مستثنى منصوب بعد «إلا» في سياق الآيتين 30–31.'],
  ['nida', 'النداء', 'المنادى المفرد العلم أو النكرة المقصودة يُبنى على ما يرفع به في محل نصب، والمضاف والشبيه بالمضاف منصوبان.', '2:21', 'يا أيها الناس اعبدوا ربكم', '«أي» منادى مبني على الضم في محل نصب، و«ها» للتنبيه، و«الناس» بدل أو نعت مرفوع.'],
  ['la-nafiya-liljins', 'لا النافية للجنس', 'تعمل عمل إن بشروطها: تنصب الاسم وترفع الخبر وتنفي جنس اسمها كله.', '37:35', 'لا إله إلا الله', '«إله» اسم لا مبني على الفتح في محل نصب، وخبرها محذوف تقديره «موجود/حق» بحسب التقدير المشهور.'],
  ['ma-hijaziya', 'ما الحجازية', 'تعمل عمل ليس عند الحجازيين بشروطها فترفع الاسم وتنصب الخبر.', '12:31', 'ما هذا بشرا', '«هذا» اسم ما في محل رفع، و«بشرًا» خبر ما منصوب.'],
  ['lam-jazm', 'لم: نفي وجزم وقلب', '«لم» حرف نفي وجزم وقلب، يجزم المضارع ويقلب زمنه إلى الماضي.', '112:3', 'لم يلد ولم يولد', '«يلد» و«يولد» مضارعان مجزومان بعد «لم»، وعلامة الجزم السكون.'],
  ['lan-nasb', 'لن: نفي ونصب واستقبال', '«لن» تنصب المضارع وتنفي وقوعه في المستقبل.', '3:92', 'لن تنالوا البر حتى تنفقوا', '«تنالوا» مضارع منصوب بلن وعلامة نصبه حذف النون، و«تنفقوا» منصوب بأن مضمرة بعد حتى.'],
  ['shart', 'الشرط الجازم', 'أداة الشرط الجازمة تجزم فعل الشرط وجوابه إذا كانا مضارعين.', '47:7', 'إن تنصروا الله ينصركم', '«تنصروا» فعل الشرط مجزوم بحذف النون، و«ينصركم» جواب الشرط مجزوم بالسكون.'],
  ['badal', 'البدل', 'البدل تابع يتبع المبدل منه في الإعراب ويقصد بالحكم غالبًا.', '1:7', 'صراط الذين أنعمت عليهم', '«صراط» بدل من «الصراط» في الآية السابقة منصوب، وهو مضاف و«الذين» مضاف إليه في محل جر.'],
  ['tawkid', 'التوكيد المعنوي', 'ألفاظ مثل كل/جميع/نفس/عين تتبع المؤكد وتزيل احتمال المجاز أو عدم الشمول.', '15:30', 'فسجد الملائكة كلهم أجمعون', '«كلهم» توكيد معنوي مرفوع للملائكة، و«أجمعون» توكيد ثانٍ مرفوع بالواو.'],
].map(([id, title, rule, ref, phrase, analysis]) => ({
  id, title, rule, example: quranExample(ref, phrase, analysis),
  status: 'project-grammar-rule-with-verbatim-example',
}));

const pronouns = ['أنا', 'نحن', 'أنتَ', 'أنتِ', 'أنتم', 'هو', 'هي', 'هم'];
const paradigms = [
  {
    id: 'sound-kataba', class: 'سالم', root: 'ك-ت-ب', lemma: 'كتب', presentLemma: 'يكتب',
    note: 'لا حرف علة ولا همزة ولا تضعيف في الأصول، فتبقى الحروف ظاهرة في التصريف.',
    past: ['كتبتُ', 'كتبنا', 'كتبتَ', 'كتبتِ', 'كتبتم', 'كتب', 'كتبت', 'كتبوا'],
    present: ['أكتب', 'نكتب', 'تكتب', 'تكتبين', 'تكتبون', 'يكتب', 'تكتب', 'يكتبون'],
    imperative: ['اكتب', 'اكتبي', 'اكتبوا'],
    attested: [attestedForm('كتبنا', 'ك-ت-ب'), attestedForm('يكتب', 'ك-ت-ب')],
  },
  {
    id: 'hollow-waw-qala', class: 'أجوف واوي', root: 'ق-و-ل', lemma: 'قال', presentLemma: 'يقول',
    note: 'عين الفعل واو: قُلتُ في الماضي مع ضمير متحرك، وقال/يقول بقلب الواو ألفًا أو ظهورها بحسب الحركة.',
    past: ['قلتُ', 'قلنا', 'قلتَ', 'قلتِ', 'قلتم', 'قال', 'قالت', 'قالوا'],
    present: ['أقول', 'نقول', 'تقول', 'تقولين', 'تقولون', 'يقول', 'تقول', 'يقولون'],
    imperative: ['قل', 'قولي', 'قولوا'],
    attested: [attestedForm('قال', 'ق-و-ل'), attestedForm('يقول', 'ق-و-ل'), attestedForm('قل', 'ق-و-ل')],
  },
  {
    id: 'hollow-ya-baa', class: 'أجوف يائي', root: 'ب-ي-ع', lemma: 'باع', presentLemma: 'يبيع',
    note: 'عين الفعل ياء: بِعتُ بكسر الفاء في الماضي، وباع/يبيع بقلب الياء ألفًا في الماضي وظهورها في المضارع.',
    past: ['بعتُ', 'بعنا', 'بعتَ', 'بعتِ', 'بعتم', 'باع', 'باعت', 'باعوا'],
    present: ['أبيع', 'نبيع', 'تبيع', 'تبيعين', 'تبيعون', 'يبيع', 'تبيع', 'يبيعون'],
    imperative: ['بع', 'بيعي', 'بيعوا'],
    attested: [attestedForm('البيع', 'ب-ي-ع'), attestedForm('بايعتم', 'ب-ي-ع')],
  },
  {
    id: 'defective-waw-daa', class: 'ناقص واوي', root: 'د-ع-و', lemma: 'دعا', presentLemma: 'يدعو',
    note: 'لام الفعل واو: دعوتُ/يدعو، وتُحذف الواو في الأمر للمفرد المذكر: ادعُ.',
    past: ['دعوتُ', 'دعونا', 'دعوتَ', 'دعوتِ', 'دعوتم', 'دعا', 'دعت', 'دعوا'],
    present: ['أدعو', 'ندعو', 'تدعو', 'تدعين', 'تدعون', 'يدعو', 'تدعو', 'يدعون'],
    imperative: ['ادعُ', 'ادعي', 'ادعوا'],
    attested: [attestedForm('دعا', 'د-ع-و'), attestedForm('ادع', 'د-ع-و')],
  },
  {
    id: 'defective-ya-rama', class: 'ناقص يائي', root: 'ر-م-ي', lemma: 'رمى', presentLemma: 'يرمي',
    note: 'لام الفعل ياء: رميتُ/يرمي، وتُحذف الياء في الأمر للمفرد المذكر: ارمِ.',
    past: ['رميتُ', 'رمينا', 'رميتَ', 'رميتِ', 'رميتم', 'رمى', 'رمت', 'رموا'],
    present: ['أرمي', 'نرمي', 'ترمي', 'ترمين', 'ترمون', 'يرمي', 'ترمي', 'يرمون'],
    imperative: ['ارمِ', 'ارمي', 'ارموا'],
    attested: [attestedForm('رمي', 'ر-م-ي'), attestedForm('ترمي', 'ر-م-ي'), attestedForm('يرم', 'ر-م-ي')],
  },
  {
    id: 'assimilated-waw-waada', class: 'مثال واوي', root: 'و-ع-د', lemma: 'وعد', presentLemma: 'يعد',
    note: 'فاء الفعل واو تظهر في الماضي وتُحذف في المضارع والأمر في هذا الباب: وعد/يعد/عِد.',
    past: ['وعدتُ', 'وعدنا', 'وعدتَ', 'وعدتِ', 'وعدتم', 'وعد', 'وعدت', 'وعدوا'],
    present: ['أعد', 'نعد', 'تعد', 'تعدين', 'تعدون', 'يعد', 'تعد', 'يعدون'],
    imperative: ['عِد', 'عدي', 'عدوا'],
    attested: [attestedForm('وعد', 'و-ع-د'), attestedForm('يعدكم', 'و-ع-د')],
  },
  {
    id: 'hamzated-initial-akala', class: 'مهموز الفاء', root: 'أ-ك-ل', lemma: 'أكل', presentLemma: 'يأكل',
    note: 'الهمزة أصلية في أول الجذر؛ آكل من اجتماع همزتين، والأمر المشهور كُل بحذف الهمزة تخفيفًا.',
    past: ['أكلتُ', 'أكلنا', 'أكلتَ', 'أكلتِ', 'أكلتم', 'أكل', 'أكلت', 'أكلوا'],
    present: ['آكل', 'نأكل', 'تأكل', 'تأكلين', 'تأكلون', 'يأكل', 'تأكل', 'يأكلون'],
    imperative: ['كل', 'كلي', 'كلوا'],
    attested: [attestedForm('اكل', 'أ-ك-ل'), attestedForm('ياكل', 'أ-ك-ل'), attestedForm('كلوا', 'أ-ك-ل')],
  },
  {
    id: 'hamzated-final-qaraa', class: 'مهموز اللام', root: 'ق-ر-أ', lemma: 'قرأ', presentLemma: 'يقرأ',
    note: 'الهمزة أصلية في آخر الجذر، وكرسيها يتغير بحسب الحركة دون أن تصير حرف علة.',
    past: ['قرأتُ', 'قرأنا', 'قرأتَ', 'قرأتِ', 'قرأتم', 'قرأ', 'قرأت', 'قرأوا'],
    present: ['أقرأ', 'نقرأ', 'تقرأ', 'تقرأين', 'تقرأون', 'يقرأ', 'تقرأ', 'يقرأون'],
    imperative: ['اقرأ', 'اقرئي', 'اقرأوا'],
    attested: [attestedForm('اقرا', 'ق-ر-أ'), attestedForm('قرات', 'ق-ر-أ')],
  },
  {
    id: 'geminate-madda', class: 'مضعف', root: 'م-د-د', lemma: 'مدّ', presentLemma: 'يمدّ',
    note: 'العين واللام متماثلتان: يظهر الإدغام في مدّ/يمدّ، ويفك عند اتصال ضمير رفع متحرك: مددتُ.',
    past: ['مددتُ', 'مددنا', 'مددتَ', 'مددتِ', 'مددتم', 'مدّ', 'مدّت', 'مدّوا'],
    present: ['أمدّ', 'نمدّ', 'تمدّ', 'تمدّين', 'تمدّون', 'يمدّ', 'تمدّ', 'يمدّون'],
    imperative: ['مدّ / امدد', 'مدّي', 'مدّوا'],
    attested: [attestedForm('مد', 'م-د-د'), attestedForm('مدا', 'م-د-د')],
  },
];
for (const paradigm of paradigms) {
  if (!rootSet.has(paradigm.root)) fail('paradigm root missing: ' + paradigm.root);
  if (paradigm.past.length !== pronouns.length || paradigm.present.length !== pronouns.length) {
    fail('paradigm row count mismatch: ' + paradigm.id);
  }
  paradigm.status = 'rule-generated-teaching-paradigm-for-attested-root';
  paradigm.warning = 'خلايا الجدول مولدة بقاعدة تصريف للتعليم، وليست كل خلية شاهدًا منقولًا؛ الصيغ المثبتة من البيانات مذكورة وحدها في attested.';
}

const processes = [
  ['ilal-qalb-qala', 'إعلال بالقلب', 'قال', 'ق-و-ل', 'أصلها قَوَلَ؛ تحركت الواو وانفتح ما قبلها فقُلبت ألفًا.', attestedForm('قال', 'ق-و-ل')],
  ['ilal-qalb-baa', 'إعلال بالقلب', 'باع', 'ب-ي-ع', 'أصلها بَيَعَ؛ تحركت الياء وانفتح ما قبلها فقُلبت ألفًا، ويشهد للجذر «البيع/بايعتم» في البيانات.', attestedForm('البيع', 'ب-ي-ع')],
  ['ilal-qalb-daa', 'إعلال بالقلب', 'دعا', 'د-ع-و', 'أصلها دَعَوَ؛ قُلبت الواو ألفًا لتحركها وانفتاح ما قبلها.', attestedForm('دعا', 'د-ع-و')],
  ['ilal-qalb-rama', 'إعلال بالقلب', 'رمى', 'ر-م-ي', 'أصلها رَمَيَ؛ قُلبت الياء ألفًا ورُسمت ألفًا مقصورة.', attestedForm('رمي', 'ر-م-ي')],
  ['ilal-hadhf-qul', 'إعلال بالحذف', 'قل', 'ق-و-ل', 'أمر من قال/يقول؛ حُذفت الواو لالتقاء الساكنين في صورة الأمر للمفرد المذكر.', attestedForm('قل', 'ق-و-ل')],
  ['ilal-hadhf-yaid', 'إعلال بالحذف', 'يعدكم', 'و-ع-د', 'المثال واوي؛ حُذفت فاء الواو في المضارع: وَعَدَ ← يَعِدُ.', attestedForm('يعدكم', 'و-ع-د')],
  ['ilal-naql-yaqul', 'إعلال بالنقل', 'يقول', 'ق-و-ل', 'أصله يَقْوُلُ؛ نُقلت حركة الواو إلى القاف الساكنة قبلها فصار يقول.', attestedForm('يقول', 'ق-و-ل')],
  ['ibdal-istafa', 'إبدال تاء الافتعال طاءً', 'اصطفى', 'ص-ف-و', 'أصلها اصتفى على افتعل من صفو؛ أُبدلت تاء الافتعال طاءً بعد الصاد.', attestedForm('اصطفي', 'ص-ف-و')],
  ['ibdal-izdada', 'إبدال تاء الافتعال دالًا', 'ازدادوا', 'ز-ي-د', 'أصلها ازتادوا على افتعل من زيد؛ أُبدلت تاء الافتعال دالًا بعد الزاي.', attestedForm('ازدادوا', 'ز-ي-د')],
  ['ibdal-idgham-ittaqa', 'إبدال وإدغام', 'اتقوا', 'و-ق-ي', 'أصلها اوتقوا على افتعل من وقي؛ أُبدلت الواو تاءً ثم أُدغمت في تاء الافتعال.', attestedForm('اتقوا', 'و-ق-ي')],
  ['idgham-madda', 'إدغام المضعف', 'مدّ', 'م-د-د', 'العين واللام دالان متماثلتان؛ أُدغمت الأولى في الثانية وظهرت الشدة.', attestedForm('مد', 'م-د-د')],
  ['idgham-ruddu', 'إدغام المضعف', 'ردّوا', 'ر-د-د', 'أصلها رُدِدوا؛ أُدغمت الدال الأولى في الثانية.', attestedForm('ردوا', 'ر-د-د')],
].map(([id, type, form, root, explanation, attested]) => ({
  id, type, form, root, explanation, attested,
  status: 'project-rule-explanation-tied-to-attested-form',
}));

const sentenceHints = [
  ['inna-family', 'إنّ وأخواتها', 'إن، أن، كأن، لكن، ليت، لعل', 'تنصب الاسم وترفع الخبر؛ يحتاج تحديد الاسم والخبر إلى سياق الجملة.'],
  ['kana-family', 'كان وأخواتها', 'كان، أصبح، أضحى، أمسى، ظل، بات، صار، ليس، ما زال', 'ترفع الاسم وتنصب الخبر؛ الفعل الناقص لا يكتفي بمرفوعه.'],
  ['lam-lamma', 'لم / لما', 'لم، لما', 'تجزم المضارع؛ لم تنفي الماضي، ولما تنفي مع توقع الحدوث غالبًا.'],
  ['lan', 'لن', 'لن', 'تنصب المضارع وتنفي المستقبل.'],
  ['an-ki-hatta', 'أن / كي / حتى / لام التعليل', 'أن، كي، حتى، لِـ', 'قد تنصب المضارع بأن ظاهرة أو مضمرة بحسب الأداة والسياق.'],
  ['conditional', 'أدوات الشرط', 'إن، من، ما، مهما، متى، أين، حيثما، كيفما، أي', 'قد تجزم فعل الشرط وجوابه؛ بعضها غير جازم مثل إذا ولو ولولا.'],
  ['preposition', 'حروف الجر', 'من، إلى، عن، على، في، ب، ك، ل، حتى، منذ، مذ، رب، واو القسم، تاء القسم', 'الاسم بعدها مجرور، وشبه الجملة يتعلق بفعل أو ما يشبهه أو يقع خبرًا/حالًا/نعتًا بحسب السياق.'],
  ['vocative', 'النداء', 'يا، أيا، هيا، أي، الهمزة', 'المنادى في محل نصب؛ نوعه يحدد البناء أو النصب الظاهر.'],
  ['exception', 'الاستثناء', 'إلا، غير، سوى، عدا، خلا، حاشا', 'حكم المستثنى يختلف بتمام الكلام وإيجابه ونوع الأداة.'],
  ['la-nafiya', 'لا النافية للجنس', 'لا + اسم نكرة', 'تعمل عمل إن بشروطها وتنفي الجنس كله؛ ليست كل «لا» نافية للجنس.'],
  ['istifham', 'الاستفهام', 'هل، الهمزة، من، ما، متى، أين، كيف، كم، أي', 'أداة الاستفهام لها الصدارة غالبًا، ومحلها الإعرابي بحسب نوعها وجوابها.'],
  ['idafa-signal', 'إشارة إضافة محتملة', 'اسم بلا تنوين/أل + اسم مجرور بعده', 'قد تكون إضافة، لكن الحسم يحتاج معنى وسياقًا؛ لا يُجزم من الشكل وحده.'],
].map(([id, title, triggers, hint]) => ({
  id, title, triggers, hint,
  status: 'rule-based-hint-not-definitive-irab',
}));

const totals = {
  irabPatterns: irabPatterns.length,
  conjugationTables: paradigms.length,
  conjugationCells: paradigms.reduce((a, p) => a + p.past.length + p.present.length + p.imperative.length, 0),
  phonologyProcesses: processes.length,
  sentenceHintDetectors: sentenceHints.length,
  attestedPatternCount: patterns.patterns.length,
  literatureVerses: literature.meta.totals.verses,
  literaturePassages: literature.meta.totals.passages,
  goldCorrectDistinct: coverage.summary.goldCorrectDistinct,
  goldCoveredDistinct: coverage.summary.goldCoveredDistinct,
  goldCorrectPct: coverage.summary.goldCorrectPct,
  analyzerCoveragePct: coverage.summary.analyzedDistinctPct,
  wrongDistinct: coverage.summary.wrongDistinct,
  wrongTokens: coverage.summary.wrongTokens,
};

const index = {
  meta: {
    name: 'GRAMMAR AND MORPHOLOGY',
    schemaVersion: 1,
    builtAt: new Date().toISOString(),
    declaration: 'طبقة نحو وصرف تعليمية فوق بيانات أرومة: أنماط إعراب بأمثلة قرآنية حرفية موثقة المرجع، جداول تصريف مولدة بقاعدة لجذور مثبتة وموسومة توليدًا، وعمليات إعلال/إبدال/إدغام مربوطة بصيغ مثبتة في السجل المعجمي، وتلميحات جملة قاعدية لا تدعي إعرابًا سياقيًا حاسمًا.',
    method: 'grammar-layer-v1: لا تغيير في نواة المحلل ولا في ذهبه؛ كل مثال قرآني متحقق حرفيًا من data/raw/quran-text-simple.json وبوجود العبارة مطبعة داخل الآية، وكل صيغة مثبتة موجودة في data/lexical/forms بجذرها، وخلايا التصريف مولدة وموسومة، والتلميحات النحوية إشارات أدوات لا وظائف محسومة.',
    totals,
    limitations: [
      'ليست هذه مدونة إعراب سياقية ولا شجرة تبعية؛ الوظيفة النحوية لكل كلمة في جملة المستخدم ما زالت تحتاج سياقًا ومصدر إعراب موثقًا.',
      'جداول التصريف تعليمية مولدة بقاعدة لجذور مثبتة؛ لا تُحسب شواهد ولا تدخل عدّ الأدلة.',
      'شرح الإعلال/الإبدال/الإدغام يبين الأصل الصرفي المشهور للصيغة المثبتة، ولا يدعي أن كل صيغة مشابهة تأخذ الحكم نفسه بلا فحص.',
      'تلميحات محلل الجمل تنبه إلى الأداة وحكمها العام، وقد تخطئ إذا كانت الأداة مشتركة أو السياق مختلفًا؛ لذلك تظهر بوصفها تلميحًا لا إعرابًا نهائيًا.',
    ],
    sources: [
      { id: 'SRC-QURAN-TEXT-SIMPLE', role: 'أمثلة الإعراب القرآنية الحرفية' },
      { id: 'SRC-QURAN-CORPUS-DD', role: 'الصيغ والجذور المثبتة في السجل المعجمي' },
      { id: 'SRC-PROJECT-GRAMMAR', role: 'قواعد النحو والصرف التعليمية في المشروع' },
      { id: 'SRC-AR-WIKISOURCE-CC-BY-SA', role: 'شواهد الشعر والنثر المرتبطة بالجذور' },
    ],
  },
  pronouns,
  irabPatterns,
  paradigms,
  processes,
  sentenceHints,
};

mkdirSync(join(ROOT, 'data', 'grammar'), { recursive: true });
const out = JSON.stringify(index, null, 1) + '\n';
writeFileSync(join(ROOT, 'data', 'grammar', 'index.json'), out, 'utf8');
console.log(JSON.stringify({ totals, bytes: Buffer.byteLength(out, 'utf8'), sha256: sha256(out) }, null, 2));
