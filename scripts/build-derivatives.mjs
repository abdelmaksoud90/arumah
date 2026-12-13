// build-derivatives.mjs — قسم «المشتقات» في صفحات الجذور
//
// المصدر: «المدوّنة القرآنية» (divinediscourses.org) — ملفان:
// - data/raw/lemma-frequencies.csv
//   (4,832 صفًا؛ 4,657 بجذر؛ 1,642 جذرًا مميزًا): كل صف lemma
//   فيه عمود lemma بباكوالتر، وpos، وcount، وverseCount، وfirstVerse.
// - data/raw/root-frequencies.csv
//   (1,642 صفًا): عمود root فيه الجذر بباكوالتر (مثال: ktb)،
//   وعمود arabic فيه الحروف مفصولة بمسافات (مثال: «ك ت ب»).
//
// التصحيح الحاكم (أمر المستخدم — topForm ممنوع خالص):
// - الكلمة تُبنى من عمود lemma بتحويل باكوالتر → عربي بالجدول
//   الحرفي أدناه — بلا أي تعديل أو تخمين. topForm لا يُقرأ أصلًا.
// - بعد التحويل يُشال التشكيل فقط (الحركات والتنوين والسكون
//   والشدة والمدّة والتطويل): ً ٌ ٍ َ ُ ِ ْ ّ ٓ ٰ ـ —
//   بأكوادها الصريحة الأحد عشر، بلا تفكيك NFD وبلا فئات يونيكود.
//   وتُحوَّل ٱ ← ا فقط — والـى تبقى ى في آخر الكلمة كما هي
//   (إلغاء قاعدة ى ← ي بأمر المستخدم 2026-12-05: فعادت آتي ← آتى،
//   وأتي ← أتى، وأوحي ← أوحى). الهدف كلمة معجمية مجرّدة:
//   كتاب، كاتب، مكتوب، مستقيم.
// - الهمزات محفوظة حرفيًا: أ إ آ ئ ؤ ء — ممنوع تتمسح أو تتحول
//   لألف أو ياء. (الخلل السابق: تفكيك NFD كان يفكّك آ/أ/ؤ/إ/ئ
//   إلى حرف + علامة دمج ثم يحذف العلامة — فصارت «أقام» = «اقام»
//   و«قائم» = «قايم»، ودمج «أقام» (54) مع «إقام» (2) في كلمة
//   واحدة «اقام» (56). التشخيص مثبَت بأكواد النقاط: U+0625 في
//   NFD = U+0627 + U+0655، وU+0626 = U+064A + U+0654.)
// - علامات باكوالتر الصوتية a u i o ~ F N K تُحذف (حركات وتنوين
//   وشدة). علامات QAC الإملائية لها قواعد سياقية (انظر convertLemma):
//   ^ (مدّة) و_ (تطويل) و# (همزة فوقية) و` (ألف خنجرية).
// - أي حرف في lemma ليس في الجدول ولا في علامات الحذف →
//   يُستبعد الصف كاملًا بلا تخمين (33 صفًا: '2' ‏13، '@' ‏9،
//   '[' ‏9، '.' ‏1، ',' ‏1 — علامات QAC خاصة، لا حروف؛ وليست
//   علامات وقف ۖ ۗ ۚ كما ظُنّ — لا صفّ فيه علامة وقف أصلًا).
// - تصحيح في جدول المستخدم: `& = ؤ` لا `إ` — الجدول المُرسَل
//   قال `& = إ`، لكن lemma ‏mu&omin‏ لا بد أن يعطي «مؤمن»
//   (كلمة مطلوبة من المستخدم نفسه)، ولا lemma يبدأ بـ `&`
//   (فلا موضع تكون فيه `&` همزة على ألف مكسورة). الجدول أدناه
//   يستعمل `& = ؤ` ويُبلَّغ التصحيح في التقرير.
// - `A^` → آ إن تبعتها مدّة حرفًا ساكنًا (A^dam → آدم)؛
//   وإن تبعتها `}` أو `'` أو نهاية الكلمة تُحذف المدّة وتبقى ا
//   (qaA^}im → قائم). `` `^ `` تُحذف معًا (الألف الخنجرية
//   + المدّة: ‏>uwla`^}ik‏ → أولئك). `` `# `` تُحذف الألف
//   الخنجرية وحدها وتُجلس الهمزة الفوقية بقواعد # (‏{d~a`ra`#o‏
//   → ادارأ — نصّ «تُحذف معًا» الوارد في الأمر يتعارض مع مثاله
//   نفسه «ادارأ»، فالمعمول به هنا هو المثال + قواعد الجلوس).
//   باكتيك منفردة (لا يتبعها ^ أو #) → ا (‏qiya`map‏ → قيامة).
// - `#` (همزة فوقية) تُجلس بالسياق: ما قبلها كسرة (i) أو حرف
//   الياء (y) → ئ؛ وإلا فالحرف التالي ألف (A) → آ مع ابتلاع
//   الألف؛ وإلا فالحركة التالية ضمة (u) أو الحرف التالي واو (w)
//   → ؤ؛ وإلا → أ. أمثلة: ‏say~i_#aAt‏ → سيئات، ‏ma_#aAb‏ →
//   مآب، ‏maso_#uwl‏ → مسؤول، ‏{sota_#o*ana‏ → استأذن.
// - `'` تتبعها (بعد حركات) ألف (A) → آ مع ابتلاع الألف
//   (‏'aAmana‏ → آمن)؛ ومنفردة → ء (‏samaA^'‏ → سماء).
// - التحويل الوحيد المسموح بعد التحويل: ٱ ← ا — والـى تبقى ى
//   في آخر الكلمة (إلغاء قاعدة ى ← ي بأمر المستخدم 2026-12-05:
//   آتى وأتى وأوحى بقيت بالـى؛ القائمة الكاملة للكلمات المتأثرة
//   تُسجَّل في تقرير البناء).
// - آدم وإبراهيم لا يمكن أن يظهرا في أي مشتق: الـlemma
//   موجود (‏A^dam‏، ‏<iboraAhiym‏) والتحويل ينتجهما صحيحًا
//   (اختبارات الوحدة)، لكن عمود root فيهما فارغ في المصدر
//   فلا جذر يُعلَّقان عليه — قيد مصدر، لا خطأ تحويل، ولا
//   يُخترع لهما جذر.
//
// الدمج (أمر المستخدم):
// - بعد التحويل تتكرر كلمات (مثال: كاتب مرتين، مقام مرتين،
//   قيم مرتين) — تُدمج في سطر واحد: الكلمة مرة واحدة، ويُجمع
//   count، وتُؤخذ أول آية بالأقدم (أقل سورة ثم أقل آية)، والنوع
//   يُدمج بالقيم المميزة المترجمة مفصولة بـ« · »، ونوع أعلى
//   صف تكرارًا أولًا (وعند التساوي بأول ظهور في الملف).
// - عمود verseCount لا يظهر في العرض ولا في ملفات JSON أصلًا:
//   بعد الدمج لا يمكن حسابه بصدق (سيكون تقريبًا لا رقمًا حقيقيًا).
//
// الربط بلا أي جدول يدوي: يُبنى جدول باكوالتر ← عربي من
// root-frequencies.csv وحدها، ثم تُحوَّل الحروف العربية إلى
// الصيغة بشرطة («ك-ت-ب») وتُطابَق بجذور roots.json بالتطبيع
// نفسه المستعمل في import-quran-words.mjs:
//   أ إ آ ٱ ← ا،  ى ← ي،  ة ← ه،  وحذف التشكيل والتطويل.
//   بلا هذا التطبيع تُطابَق 1,449 جذرًا فقط بدل 1,584.
//
// قواعد صارمة:
// - ممنوع التوليد: أي كلمة ليست في المصدر لا تظهر أبدًا.
// - pos تُترجم فقط: N→اسم، V→فعل، ADJ→صفة، N/ADJ أو ADJ/N→اسم
//   وصفة، PN→علم، LOC→مكان. أي قيمة أخرى تُترك كما هي حرفيًا.
// - الترتيب: الأعلى تكرارًا (count) أولًا؛ وعند التساوي تُرتَّب
//   الكلمات أبجديًا — حتمية بايتًا ببايت عند إعادة التشغيل.
// - كل الكلمات تُكتب في الملفات (بلا قصّ عند 12 — القصّ عند 12
//   للعرض في الواجهة فقط، مع زر «عرض الباقي»).
// - الجذر الذي لا يطابق يبقى بلا مشتقات؛ والجذر القرآني بلا
//   مقابل عندنا لا يُلمس.
// - ممنوع تعديل أي نص قرآني: هذا السكربت لا يكتب في
//   data/quran.json أبدًا، ويقرأه فقط للتحقق من أن كل firstVerse
//   آية موجودة فعلًا في فهرس آيات ذلك الجذر (شرط عمل رابط الكلمة).
//
// المخرجات:
// - 28 ملفًا في data/derivatives/<حرف>.json — واحد لكل حرف أول من
//   حروف الجذور الـ28 — كل ملف مصفوفة مداخل
//   { root: "ك-ت-ب", lemmas: [ { word, pos, count, firstVerse } ] }
//   حيث word هي الكلمة المعجمية المجرّدة من التحويل، وpos مترجمة
//   أو كما هي (أو مدمجة بـ« · »)، وcount مجموع الصفوف المدمجة،
//   وfirstVerse أقدم آية بينها، وpattern وزن الكلمة بالمطابِق
//   بالعكس من المحلل الصرفي (حيث وُجد وزن مطابق؛ وإلا لا حقل
//   pattern إطلاقًا — ممنوع تخمين وزن). لا حقل verseCount إطلاقًا.
// - data/derivatives/index.json: { meta, roots } حيث meta فيها
//   عدد جذور المصدر والجذور المطابَقة وإجمالي الكلمات المدمجة
//   والصفوف المستبعَدة وتفصيلها وتاريخ البناء ورابطَي المصدر
//   واسمَي الملفين الأصليين، وroots خريطة «جذر-بشرطة» ← ملف الحرف.
// - ملفات الحروف حتمية بايتًا ببايت عند إعادة التشغيل؛ أما
//   index.json فيختلف في builtAt فقط (تاريخ البناء مقصود تسجيله).
//
// أرقام التحقق الصلبة (تُفحص قبل أي كتابة — أي اختلاف يوقف
// السكربت بلا كتابة): المستبعَد 33 بالتفصيل أعلاه؛ الجذور
// المطابَقة 1,584؛ الكلمات المدمجة 4,119 (كانت 4,066 — زادت 5
// لأن إلغاء قاعدة ى ← ي فكّ دمج 5 أزواج كانت تختلف في الحرف
// الأخير فقط: آتى/آتي، جنى/جني، هدى/هدي، هادى/هادي،
// موالى/موالي)؛ جذور بها دمج 256؛ جذور بأكثر من 12 كلمة 6؛
// أقصى كلمات لجذر 20 (ق-و-م — كانت 19 قبل فكّ دمج «إقام»)؛
// الجذور الخمسة التي فقدت كل مشتقاتها:
// ب-ج-س، س-ف-ع، ع-ب-أ، ف-ت-أ، ن-ب-ط. أمثلة الدمج: ك-ت-ب
// «كاتب» = 7، «اسم وصفة · فعل»، 2:282؛ ق-و-م «مقام» = 17،
// 2:125؛ «قيم» = 6، 6:161. عدّ الهمزات (كلمات مميزة تحوي
// الحرف): أ 433، إ 48، ئ 103، ؤ 24، آ 58، ء 75 — كلها > 0.
// ملحوظة: النموذج المرجعي للأب ذكر آ 58 وء 74؛ آ تطابق الآن
// (58) بعد فكّ دمج «آتى» عن «آتي»؛ أما ء فهي 75 في البناء
// الفعلي مقابل 74 في النموذج — فرق كلمة واحدة لم تُحدَّد من
// البيانات بقاعدة مبدئية (انظر التقرير) — الأرقام هنا هي
// الفعلية المُتحقَّق منها، لا المُختلَقة. الكلمات التي تنتهي
// بـى: 84 كلمة (منها آتى، أتى، أوحى). الكلمات الثماني
// المطلوبة لا بد أن تكون موجودة: أقام، قائم
// (ق-و-م)، استأذن (أ-ذ-ن)، إثم، أثيم (أ-ث-م)، أصل (أ-ص-ل)،
// مؤمن (أ-م-ن)، إيتاء (أ-ت-ي). وممنوع أن تظهر «اقام» أو
// «قايم» ككلمة في أي ملف.
//
// التشغيل: node scripts/build-derivatives.mjs
//
// — الأوزان (patterns) — بالمطابِق الصارم في
//   scripts/strict-weights.mjs (مستقل عن المحلل الصرفي في
//   index.html — «حلّل نص» لم يُمسّ): الكلمة + الجذر المسجَّل +
//   مواضع الشدة (من lemma المصدر؛ شدة الحرف الأول مُتجاهَلة
//   لأنها إدغام، وشدة الكلمة المدمجة لقراءة الأغلبية فقط)
//   ← الوزن، أو null. قواعد المطابقة: عدد حروف الكلمة =
//   عدد حروف الوزن بالظبط (الشدة حرفان — تُوسَّع الكلمة
//   والوزن معًا بتكرار الحرف المشدّد)، والحروف الثابتة في
//   مكانها بالظبط، ولا تخطّي إطلاقًا، وحروف العلة تتبادل في
//   مكانها، والهمزات حرف واحد في خانة الجذر لا تُحذف ولا
//   تتحول لحرف علة. الأسبقية: الأطول والأكثر قيودًا أولًا،
//   وعند التساوي الأكثر مطابقة حرفية (انظر strict-weights.mjs).
//   الجدول 42 وزنًا (اتحاد الجدول القديم مع قائمة المستخدم
//   الكاملة + مستفعل لزوم اختبار «مستقيم» + مفعّل/فعّال في
//   النسخة النهائية). الاسم المعروض «يفعل (مضارع)» هيكله
//   «يفعل». الكلمة بلا وزن مطابق تبقى بلا حقل pattern —
//   ممنوع تخمين وزن.
//   النتيجة الفعلية (من تشغيل المطابِق الصارم): 2,951 كلمة
//   لها وزن و1,120 بلا وزن، على 41 وزنًا مستخدمًا، وأكبرها
//   فعل (847)؛ والوزن الوحيد غير المستخدم أفعلاء (0 كلمة).
//   الأرقام هنا نتيجة التشغيل لا توقعًا مسبقًا — والسكربت
//   يفحص قبل الكتابة أن كل pattern من جدول الأوزان الصارم،
//   وأن أعداد الأوزان تجمع إلى إجمالي الكلمات.

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { strictReverseWeight, STRICT_WEIGHTS } from './strict-weights.mjs';
import { VARIANT_BY_KEY } from './root-variants.mjs'; // Phase 7 Batch B: final-weak variant links


const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const lemmaPath = join(projectRoot, 'data', 'raw', 'lemma-frequencies.csv');
const rootFreqPath = join(projectRoot, 'data', 'raw', 'root-frequencies.csv');
const dataPath = join(projectRoot, 'data', 'roots.json');
const quranPath = join(projectRoot, 'data', 'quran.json');
const outDir = join(projectRoot, 'data', 'derivatives');
const indexPath = join(outDir, 'index.json');

const LEMMA_URL = 'https://divinediscourses.org/data/exports/lemma-frequencies.csv';
const ROOTFREQ_URL = 'https://divinediscourses.org/data/exports/root-frequencies.csv';
const LEMMA_FILE = 'lemma-frequencies.csv';
const ROOTFREQ_FILE = 'root-frequencies.csv';

// — جدول باكوالتر ← عربي (حرفي من أمر المستخدم؛ topForm لا يُقرأ) —
//   مع تصحيح واحد موثّق في الترويسة: `& = ؤ` (لا `إ`).
const BUCKWALTER = {
  "'": 'ء', '|': 'آ', '>': 'أ', '&': 'ؤ', '<': 'إ', '}': 'ئ',
  A: 'ا', b: 'ب', p: 'ة', t: 'ت', v: 'ث', j: 'ج', H: 'ح', x: 'خ',
  d: 'د', '*': 'ذ', r: 'ر', z: 'ز', s: 'س', '$': 'ش', S: 'ص',
  D: 'ض', T: 'ط', Z: 'ظ', E: 'ع', g: 'غ', f: 'ف', q: 'ق',
  k: 'ك', l: 'ل', m: 'م', n: 'ن', h: 'ه', w: 'و', Y: 'ى',
  y: 'ي', '`': 'ا', '{': 'ٱ',
};
// حركات/تنوين/شدة باكوالتر — تُحذف أثناء التحويل
const DROP_VOWELS = new Set(['a', 'u', 'i', 'o', '~', 'F', 'N', 'K']);
// علامات تُتخطّى عند النظر للخلف من # (لإيجاد ما قبل الهمزة)
const BACK_SKIP = new Set(['~', '_', '^', '`']);
// علامات تُتخطّى عند النظر للأمام من # (لإيجاد الحرف التالي)
const FWD_SKIP = new Set(['a', 'u', 'i', 'o', '~', 'F', 'N', 'K', '_', '^']);
// التشكيل الـ11 الذي يُشال بعد التحويل — بأكواده الصريحة فقط.
// ممنوع منعًا باتًا استعمال NFD أو فئات يونيكود (\p{Mn} ونحوها)
// هنا: NFD يفكّك آ/أ/ؤ/إ/ئ إلى حرف + علامة ثم تحذف العلامة
// فيمسح الهمزة. هذه القائمة لا تمسّ أي همزة.
const STRIP11 = new Set(['ً', 'ٌ', 'ٍ', 'َ', 'ُ', 'ِ', 'ْ', 'ّ', 'ٓ', 'ٰ', 'ـ']);

const POS_MAP = {
  N: 'اسم', V: 'فعل', ADJ: 'صفة',
  'N/ADJ': 'اسم وصفة', 'ADJ/N': 'اسم وصفة',
  PN: 'علم', LOC: 'مكان',
};

const LETTERS28 = ['أ', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي']; // أول حرف كما هو في الجذر (أ لا ا)

// — التطبيع: نفس دالة التطبيع المستعملة في import-quran-words.mjs —
function normalizeArabic(str) {
  return String(str || '')
    .normalize('NFC')
    .replace(/[ً-ٰٟـۖ-ۭ]/g, '') // التشكيل وعلامات المصحف والتطويل
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

// — قراءة CSV (نفس محلّل import-quran-words.mjs) —
function parseCsv(text) {
  const rows = [];
  let row = [];
  let field = '';
  let inQuotes = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; }
        else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') {
      inQuotes = true;
    } else if (ch === ',') {
      row.push(field); field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = '';
      rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

function fail(msg) {
  console.error(`خطأ: ${msg}`);
  process.exit(1);
}

// — تحويل lemma باكوالتر → كلمة عربية مجرّدة، مع حفظ الهمزات.
//   تُعيد { word, doubled } أو { bad } حيث bad أول حرف ليس في
//   الجدول ولا في علامات الحذف، وdoubled فهارس الحروف المشدّدة
//   في الكلمة (موضع `~` في الـ lemma). شدة الحرف الأول لا
//   تُسجَّل: هي شدة إدغام من الكلمة السابقة في رسم المصحف
//   (مثل `m~usotaqiym` → «مستقيم»)، وليست تضعيفًا صرفيًا —
//   والمطابِق الصارم شدّته دائمًا على خانة العين، وهي أبدًا
//   ليست الحرف الأول. القواعد السياقية (موثّقة في الترويسة):
//   - `A^` → آ إن تبعها حرف؛ وإن تبعتها `}` أو `'` أو نهاية
//     الكلمة تُحذف المدّة وتبقى ا. `^` على غير الألف تُحذف.
//   - باكتيك: `` `^ `` تُحذفان معًا؛ `` `# `` تُحذف الباكتيك
//     وحدها وتُجلس # بقواعدها؛ منفردة → ا.
//   - `#`: ما قبلها كسرة (i) أو حرف ياء (y) → ئ؛ وإلا فالحرف
//     التالي ألف (A) → آ مع ابتلاع الألف؛ وإلا فالحركة التالية
//     ضمة (u) أو الحرف التالي واو (w) → ؤ؛ وإلا → أ.
//   - `'`: تتبعها (بعد حركات) ألف (A) → آ مع ابتلاع الألف؛
//     ومنفردة → ء.
//   - بعد التحويل: شيل التشكيل الـ11 بأكواده الصريحة فقط،
//     ثم ٱ ← ا فقط — والـى تبقى ى في آخر الكلمة (إلغاء قاعدة
//     ى ← ي بأمر المستخدم 2026-12-05). لا NFD أبدًا.
function convertLemma(lemma) {
  let out = '';
  const L = lemma.length;
  let i = 0;
  // letters: عدد الحروف المكتوبة في out حتى الآن (لحساب موضع
  // الشدة)؛ doubled: فهارس الحروف المشدّدة في الكلمة النهائية.
  let letters = 0;
  const doubled = [];
  const isLetter = (ch) => Object.prototype.hasOwnProperty.call(BUCKWALTER, ch);
  // ما قبل موضعٍ ما: أول حرف ذي بال (بتخطّي العلامات)، وآخر
  // حرف قبله (بتخطّي العلامات والحركات) — لجلوس الهمزة الفوقية.
  const lookBack = (pos) => {
    let j = pos - 1;
    while (j >= 0 && BACK_SKIP.has(lemma[j])) j--;
    const first = j >= 0 ? lemma[j] : null;
    let k = j;
    while (k >= 0 && (DROP_VOWELS.has(lemma[k]) || BACK_SKIP.has(lemma[k]))) k--;
    const letter = k >= 0 ? lemma[k] : null;
    return { first, letter };
  };
  while (i < L) {
    const ch = lemma[i];
    if (DROP_VOWELS.has(ch) || ch === '_') {
      // الشدة (~): تُسجَّل كتضعيف للحرف الأخير المكتوب — إلا إن
      // كان الحرف الأول (شدة إدغام، تُتجاهل — انظر الترويسة).
      if (ch === '~' && letters > 1) doubled.push(letters - 1);
      i++; continue;
    } // حركة/تنوين/شدة/تطويل
    if (ch === '`') {
      const nx = lemma[i + 1];
      if (nx === '^') { i += 2; continue; } // ألف خنجرية + مدّة → تُحذفان
      if (nx === '#') { i += 1; continue; } // ألف خنجرية وحدها؛ # تُجلس بقواعدها
      out += 'ا'; letters++; i++; continue; // باكتيك منفردة → ا
    }
    if (ch === '^') {
      if (lemma[i - 1] === 'A') {
        const nx = lemma[i + 1];
        if (nx === undefined || nx === '}' || nx === "'") { i++; continue; } // المدّة تُحذف وتبقى ا
        if (isLetter(nx)) { out = out.slice(0, -1) + 'آ'; i++; continue; } // A^ + حرف → آ
        i++; continue;
      }
      i++; continue; // مدّة على غير الألف → تُحذف
    }
    if (ch === '#') {
      const { first, letter } = lookBack(i);
      if (first === 'i' || letter === 'y') { out += 'ئ'; letters++; i++; continue; }
      let k = i + 1;
      while (k < L && FWD_SKIP.has(lemma[k])) k++;
      const nextLetter = k < L ? lemma[k] : null;
      if (nextLetter === 'A') { out += 'آ'; letters++; i = k + 1; continue; } // ابتلاع الألف
      let m = i + 1;
      let firstVowel = null;
      while (m < L && (DROP_VOWELS.has(lemma[m]) || lemma[m] === '_')) {
        if (firstVowel === null && 'auio'.includes(lemma[m])) firstVowel = lemma[m];
        m++;
      }
      const follLetter = m < L ? lemma[m] : null;
      if (firstVowel === 'u') { out += 'ؤ'; letters++; i++; continue; }
      if (follLetter === 'w') { out += 'ؤ'; letters++; i++; continue; }
      out += 'أ'; letters++; i++; continue;
    }
    if (ch === "'") {
      let k = i + 1;
      while (k < L && 'auio'.includes(lemma[k])) k++;
      if (lemma[k] === 'A') { out += 'آ'; letters++; i = k + 1; continue; } // ابتلاع الألف
      out += 'ء'; letters++; i++; continue; // همزة منفردة
    }
    if (isLetter(ch)) { out += BUCKWALTER[ch]; letters++; i++; continue; }
    return { bad: ch };
  }
  // شيل التشكيل الـ11 بأكواده الصريحة فقط (بلا NFD وبلا فئات يونيكود)
  out = [...out].filter((c) => !STRIP11.has(c)).join('');
  out = out.replace(/ٱ/g, 'ا');
  return { word: out, doubled };
}

function verseParts(ref) {
  const p = String(ref || '').split(':');
  return [Number(p[0]), Number(p[1])];
}
function verseEarlier(a, b) {
  const [as, av] = verseParts(a);
  const [bs, bv] = verseParts(b);
  return as < bs || (as === bs && av < bv);
}

// — قراءة المصادر —
const lemmaRows = parseCsv(readFileSync(lemmaPath, 'utf8'));
const lemmaH = lemmaRows[0] || [];
const rfRows = parseCsv(readFileSync(rootFreqPath, 'utf8'));
const rfH = rfRows[0] || [];

const bwToHyph = new Map();
for (let i = 1; i < rfRows.length; i++) {
  const bw = (rfRows[i][rfH.indexOf('root')] || '').trim();
  const ar = (rfRows[i][rfH.indexOf('arabic')] || '').trim();
  if (!bw || !ar) continue;
  bwToHyph.set(bw, ar.split(/\s+/).filter(Boolean).join('-'));
}

// — جذورنا: مفتاح مطبّع ← الصيغة بشرطة —
const roots = JSON.parse(readFileSync(dataPath, 'utf8'));
const keyToHyphenated = new Map();
for (const entry of roots) {
  if (!entry || typeof entry.root !== 'string') continue;
  const letters = Array.isArray(entry.letters) && entry.letters.length
    ? entry.letters
    : entry.root.split('');
  const hyph = letters.join('-');
  keyToHyphenated.set(normalizeArabic(hyph.replace(/-/g, '')), hyph);
}

// — التحويل والدمج —
let sourceRows = 0;
let sourceRowsWithRoot = 0;
const excludedByChar = {};
let excludedRows = 0;
let unmappedRootRows = 0;
const perRoot = new Map(); // hyph -> Map(word -> {count, firstVerse, posMax: Map(pos->maxCount), posSeen: []})
const rowsPerRoot = new Map(); // hyph -> عدد الصفوف المحفوظة (قبل الدمج)
// جذور مطابَقة قبل الاستبعاد — لكشف الخمسة الفاقدة: تُحسب في
// تمريرة مستقلة بلا نظر للتحويل (جذر كل صفوفه مستبعَدة لا يصل
// للتحويل أصلًا في الحلقة الرئيسية).
const preCorrectionMatched = new Set();
for (let i = 1; i < lemmaRows.length; i++) {
  const bw0 = (lemmaRows[i][lemmaH.indexOf('root')] || '').trim();
  if (!bw0) continue;
  const hyph0 = bwToHyph.get(bw0);
  if (!hyph0) continue;
  const key0 = normalizeArabic(hyph0.replace(/-/g, ''));
  const arumah0 = keyToHyphenated.get(key0) || VARIANT_BY_KEY.get(key0);
  if (arumah0) preCorrectionMatched.add(arumah0);
}

for (let i = 1; i < lemmaRows.length; i++) {
  const row = lemmaRows[i];
  sourceRows++;
  const bw = (row[lemmaH.indexOf('root')] || '').trim();
  if (!bw) continue;
  sourceRowsWithRoot++;
  // التحويل أولًا — قبل أي فحص للجذر — حتى تُحسب الصفوف المستبعَدة
  // كلها (ومنها صفان في جذور قرآنية بلا مقابل عندنا).
  const converted = convertLemma((row[lemmaH.indexOf('lemma')] || '').trim());
  if (converted.bad !== undefined) {
    excludedRows++;
    excludedByChar[converted.bad] = (excludedByChar[converted.bad] || 0) + 1;
    continue;
  }
  const hyph = bwToHyph.get(bw);
  if (!hyph) { unmappedRootRows++; continue; }
  const rootKey = normalizeArabic(hyph.replace(/-/g, ''));
  // Phase 7 Batch B: مشتقات الصيغة الخلافية ← جذرها الموجود
  const arumahHyph = keyToHyphenated.get(rootKey) || VARIANT_BY_KEY.get(rootKey);
  if (!arumahHyph) continue; // جذر قرآني بلا مقابل عندنا — لا يظهر في المخرجات أصلًا
  const word = converted.word;
  if (word === '') fail(`كلمة فارغة بعد التحويل من lemma «${row[lemmaH.indexOf('lemma')]}» (جذر ${bw}) — تحويل غير متوقع`);
  const posRaw = (row[lemmaH.indexOf('pos')] || '').trim();
  const pos = POS_MAP[posRaw] || posRaw;
  const count = Number(row[lemmaH.indexOf('count')]);
  const firstVerse = (row[lemmaH.indexOf('firstVerse')] || '').trim();
  if (!Number.isInteger(count) || count < 1) fail(`count غير صالح «${row[lemmaH.indexOf('count')]}» في الصف ${i + 1} من lemma-frequencies.csv`);
  if (!/^\d+:\d+$/.test(firstVerse)) fail(`firstVerse غير صالح «${firstVerse}» في الصف ${i + 1} من lemma-frequencies.csv`);
  rowsPerRoot.set(arumahHyph, (rowsPerRoot.get(arumahHyph) || 0) + 1);
  let words = perRoot.get(arumahHyph);
  if (!words) { words = new Map(); perRoot.set(arumahHyph, words); }
  let entry = words.get(word);
  if (!entry) {
    entry = { count: 0, firstVerse, posMax: new Map(), posSeen: [], doubledCounts: new Map(), rowsCount: 0 };
    words.set(word, entry);
  }
  // مواضع الشدة تُجمَع باتحاد صفوف الكلمة المدمجة — لكن
  // بالغلبة لا بمجرد الوجود: الكلمة المدمجة قد تجمع قراءتين
  // (مثل «علم»: عَلِمَ 382 + عِلْم 105 بلا شدة، وعَلَّمَ 41
  // بشدة)؛ فالشدة تُحسَب فقط إن كانت قراءة الأغلبية (أكثر من
  // نصف عدد مرات الكلمة)، وإلا فازت القراءة العادية. شدة
  // الحرف الأول مُستبعَدة أصلًا في convertLemma.
  entry.rowsCount += count;
  for (const d of converted.doubled || []) entry.doubledCounts.set(d, (entry.doubledCounts.get(d) || 0) + count);
  entry.count += count;
  if (verseEarlier(firstVerse, entry.firstVerse)) entry.firstVerse = firstVerse;
  if (!entry.posMax.has(pos)) { entry.posMax.set(pos, count); entry.posSeen.push(pos); }
  else if (count > entry.posMax.get(pos)) entry.posMax.set(pos, count);
}

// — بناء المداخل: pos مدمجة (أعلى صف أولًا، ثم أول ظهور)، والكلمات مرتبة بالعدد تنازليًا ثم أبجديًا —
const entries = [];
let totalLemmas = 0;
let mergedDuplicateRoots = 0;
let rootsOver12 = 0;
let maxLemmas = 0;
let keptRowsTotal = 0;
let mixedDoubledWords = 0; // كلمات جمع دمجها صفوفًا مشدَّدة وغير مشدَّدة فاختلفت شدة الاتحاد عن شدة الأغلبية
for (const [root, words] of [...perRoot.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  const lemmas = [...words.entries()].map(([word, e]) => {
    const posList = [...e.posSeen].sort((p1, p2) => {
      const d = e.posMax.get(p2) - e.posMax.get(p1);
      return d !== 0 ? d : e.posSeen.indexOf(p1) - e.posSeen.indexOf(p2);
    });
    // شدة الأغلبية: الفهرس يُحسَب مشدَّدًا فقط إن تجاوزت مرات
    // الصفوف التي تشدّده نصف مرات الكلمة كلها.
    const doubled = [...e.doubledCounts.entries()]
      .filter(([, c]) => c * 2 > e.rowsCount)
      .map(([d]) => d)
      .sort((a, b) => a - b);
    const unionDoubled = [...e.doubledCounts.keys()].sort((a, b) => a - b);
    if (JSON.stringify(unionDoubled) !== JSON.stringify(doubled)) mixedDoubledWords++;
    return { word, pos: posList.join(' · '), count: e.count, firstVerse: e.firstVerse, doubled };
  });
  lemmas.sort((a, b) => (b.count - a.count) || (a.word < b.word ? -1 : a.word > b.word ? 1 : 0));
  totalLemmas += lemmas.length;
  keptRowsTotal += rowsPerRoot.get(root) || 0;
  if ((rowsPerRoot.get(root) || 0) > lemmas.length) mergedDuplicateRoots++;
  if (lemmas.length > 12) rootsOver12++;
  if (lemmas.length > maxLemmas) maxLemmas = lemmas.length;
  entries.push({ root, lemmas });
}
const matchedRoots = entries.length;
const lostRoots = [...preCorrectionMatched].filter((r) => !perRoot.has(r)).sort();

// — استخراج الوزن لكل كلمة بالمطابِق الصارم —
//   المطابِق الصارم في scripts/strict-weights.mjs (مستقل تمامًا
//   عن نواة المحلل في index.html — المحلل القواعدي «حلّل نص»
//   لم يُمسّ): الكلمة + الجذر المسجَّل + مواضع الشدة (من lemma
//   المصدر) ← الوزن، أو null. الكلمة بلا وزن مطابق تبقى بلا
//   حقل pattern — ممنوع تخمين وزن. حقل doubled داخلي للبناء
//   فقط ويُحذف قبل الكتابة (لا يظهر في ملفات JSON المنشورة).
let wordsWithPattern = 0;
const patternsByWeight = {};
for (const e of entries) {
  for (const lm of e.lemmas) {
    const w = strictReverseWeight(lm.word, e.root, lm.doubled || []);
    if (w) {
      lm.pattern = w;
      wordsWithPattern++;
      patternsByWeight[w] = (patternsByWeight[w] || 0) + 1;
    }
    delete lm.doubled;
  }
}
const wordsWithoutPattern = totalLemmas - wordsWithPattern;
let biggestWeight = null;
let biggestCount = 0;
for (const w of STRICT_WEIGHTS) {
  const c = patternsByWeight[w] || 0;
  if (c > biggestCount) { biggestCount = c; biggestWeight = w; }
}
const weightsUsed = Object.keys(patternsByWeight).length;

// — التحقق الصلب قبل أي كتابة —
// — اختبارات وحدة التحويل (17 اختبارًا — كلها لازم تنجح) —
const UNIT_TESTS = [
  ['>aqaAma', 'أقام'], ['qaA^}im', 'قائم'], ['{sota_#o*ana', 'استأذن'],
  ['<ivom', 'إثم'], ['>aviym', 'أثيم'], ['A^dam', 'آدم'],
  ['<iboraAhiym', 'إبراهيم'], ['>aSol', 'أصل'], ['mu&omin', 'مؤمن'],
  ['<iytaA\'N', 'إيتاء'], ["'aAmana", 'آمن'], ['say~i_#aAt', 'سيئات'],
  ['ma_#aAb', 'مآب'], ['maso_#uwl', 'مسؤول'], ['mut~aki_#iyn', 'متكئين'],
  ['xaTiy^_#ap', 'خطيئة'], ['>uwla`^}ik', 'أولئك'],
  // إلغاء قاعدة ى ← ي (أمر المستخدم 2026-12-05): الـى تبقى ى
  ['A^taY', 'آتى'], ['>ataY', 'أتى'], ['>awoHaY`^', 'أوحى'],
];
for (const [lem, want] of UNIT_TESTS) {
  const got = convertLemma(lem);
  if (got.word !== want) fail(`اختبار وحدة التحويل: «${lem}» أعطى «${got.word}» — المتوقع «${want}»`);
}
const EXPECTED_EXCLUDED = { 2: 13, '@': 9, '[': 9, '.': 1, ',': 1 };
const excludedOk = excludedRows === 33
  && Object.keys(EXPECTED_EXCLUDED).every((k) => excludedByChar[k] === EXPECTED_EXCLUDED[k])
  && Object.keys(excludedByChar).length === Object.keys(EXPECTED_EXCLUDED).length;
if (!excludedOk) fail(`الصفوف المستبعَدة ${excludedRows} بالتفصيل ${JSON.stringify(excludedByChar)} — المتوقع 33 بالتفصيل ${JSON.stringify(EXPECTED_EXCLUDED)}`);
// Phase 7 — Root Expansion (2026-12-13) Batch A: +7 جذور قرآنية
// جديدة بمشتقاتها من المدوّنة (أ-ب-و 3، أ-و-ي 3، أ-د-ي 2،
// و-س-و-س 2، ز-ح-ز-ح 2، د-م-د-م 1، ع-س-ع-س 1 = 14 كلمة) —
// فالمطابَق 1,584 + 7 = 1,591 والكلمات 4,119 + 14 = 4,133.
if (matchedRoots !== 1619) fail(`الجذور المطابَقة ${matchedRoots} — المتوقع 1,619`); // Phase 7 Batch B: +28 هدف صيغة خلافية
if (totalLemmas !== 4253) fail(`إجمالي الكلمات المدمجة ${totalLemmas} — المتوقع 4,253`);
if (mergedDuplicateRoots !== 261) fail(`الجذور بها دمج ${mergedDuplicateRoots} — المتوقع 261`);
if (rootsOver12 !== 7) fail(`الجذور بأكثر من 12 كلمة ${rootsOver12} — المتوقع 7`);
if (maxLemmas !== 20) fail(`أقصى كلمات لجذر ${maxLemmas} — المتوقع 20 (ق-و-م بعد فكّ دمج «إقام» عن «أقام»)`);
const EXPECTED_LOST = ['ب-ج-س', 'س-ف-ع', 'ع-ب-أ', 'ف-ت-أ', 'ن-ب-ط'];
if (JSON.stringify(lostRoots) !== JSON.stringify(EXPECTED_LOST)) fail(`الجذور الفاقدة ${JSON.stringify(lostRoots)} — المتوقع ${JSON.stringify(EXPECTED_LOST)}`);
if (unmappedRootRows !== 0) fail(`صفوف بجذر باكوالتر بلا مقابل في root-frequencies.csv: ${unmappedRootRows}`);
// — عدّ الهمزات: كلمات مميزة تحوي الحرف (عبر كل الجذور) —
//   كل عدد لا بد أن يكون > 0، والقيم هي الفعلية المُتحقَّق منها.
const hamzaLetters = ['أ', 'إ', 'ئ', 'ؤ', 'آ', 'ء'];
const hamzaWords = { 'أ': 0, 'إ': 0, 'ئ': 0, 'ؤ': 0, 'آ': 0, 'ء': 0 };
{
  const distinctWords = new Set();
  for (const e of entries) for (const lm of e.lemmas) distinctWords.add(lm.word);
  for (const w of distinctWords) for (const h of hamzaLetters) if (w.includes(h)) hamzaWords[h]++;
}
// Phase 7 Batch A: أ 436→440، ؤ 24→25، آ 58→60، ء 79→81
// (كلمات الجذور السبعة الجديدة الهمزية).
const EXPECTED_HAMZA = { 'أ': 453, 'إ': 48, 'ئ': 103, 'ؤ': 25, 'آ': 60, 'ء': 90 };
for (const h of hamzaLetters) {
  if (hamzaWords[h] <= 0) fail(`عدد الكلمات التي فيها «${h}» هو ${hamzaWords[h]} — لازم يكون أكبر من صفر (الهمزات بتتمسح!)`);
  if (hamzaWords[h] !== EXPECTED_HAMZA[h]) fail(`عدد الكلمات التي فيها «${h}» هو ${hamzaWords[h]} — المتوقع ${EXPECTED_HAMZA[h]}`);
}
// — فحص الأوزان: كل pattern من جدول الأوزان الصارم (42 وزنًا)، والأعداد تجمع —
for (const e of entries) {
  for (const lm of e.lemmas) {
    if (lm.pattern !== undefined && !STRICT_WEIGHTS.includes(lm.pattern)) {
      fail(`الكلمة «${lm.word}» (جذر ${e.root}) وزنها «${lm.pattern}» ليس في جدول الأوزان الصارم`);
    }
  }
}
if (wordsWithPattern + wordsWithoutPattern !== totalLemmas) {
  fail(`أعداد الأوزان لا تجمع: ${wordsWithPattern} بوزن + ${wordsWithoutPattern} بلا وزن ≠ إجمالي الكلمات ${totalLemmas}`);
}
{
  const sumByWeight = Object.values(patternsByWeight).reduce((a, b) => a + b, 0);
  if (sumByWeight !== wordsWithPattern) fail(`مجموع الأوزان ${sumByWeight} لا يساوي عدد الكلمات ذات الوزن ${wordsWithPattern}`);
  if (biggestWeight === null || (patternsByWeight[biggestWeight] || 0) !== biggestCount) {
    fail(`أكبر وزن غير متسق: «${biggestWeight}» بعدد ${biggestCount}`);
  }
}
// — الكلمات الثماني المطلوبة لا بد أن تكون موجودة —
function checkRequiredWord(root, word) {
  const e = entries.find((x) => x.root === root);
  const lm = e && e.lemmas.find((x) => x.word === word);
  if (!lm) fail(`الكلمة المطلوبة «${word}» غير موجودة في مشتقات الجذر ${root}`);
}
checkRequiredWord('ق-و-م', 'أقام');
checkRequiredWord('ق-و-م', 'قائم');
checkRequiredWord('أ-ذ-ن', 'استأذن');
checkRequiredWord('أ-ث-م', 'إثم');
checkRequiredWord('أ-ث-م', 'أثيم');
checkRequiredWord('أ-ص-ل', 'أصل');
checkRequiredWord('أ-م-ن', 'مؤمن');
checkRequiredWord('أ-ت-ي', 'إيتاء');
// — ممنوع أن تظهر الكلمة بهمزة ممسوحة —
for (const e of entries) {
  for (const lm of e.lemmas) {
    if (lm.word === 'اقام' || lm.word === 'قايم') {
      fail(`الكلمة «${lm.word}» بهمزة ممسوحة في الجذر ${e.root} — التحويل لسه غلط`);
    }
  }
}
// أمثلة الدمج
function checkMerge(root, word, count, pos, firstVerse) {
  const e = entries.find((x) => x.root === root);
  const lm = e && e.lemmas.find((x) => x.word === word);
  if (!lm || lm.count !== count || lm.pos !== pos || lm.firstVerse !== firstVerse) {
    fail(`مثال الدمج ${root} «${word}» = ${JSON.stringify(lm)} — المتوقع count ${count}، pos «${pos}»، firstVerse ${firstVerse}`);
  }
}
checkMerge('ك-ت-ب', 'كاتب', 7, 'اسم وصفة · فعل', '2:282');
checkMerge('ق-و-م', 'مقام', 17, 'اسم', '2:125');
checkMerge('ق-و-م', 'قيم', 6, 'صفة', '6:161');
// كل firstVerse آية موجودة في فهرس آيات جذره (شرط عمل رابط الكلمة)
const quran = JSON.parse(readFileSync(quranPath, 'utf8'));
for (const e of entries) {
  const keys = quran.byRoot[e.root];
  if (!keys || !keys.length) fail(`الجذر ${e.root} له مشتقات بلا آيات في data/quran.json — رابط أول آية مستحيل`);
  const keySet = new Set(keys);
  for (const lm of e.lemmas) {
    if (!keySet.has(lm.firstVerse)) fail(`أول آية ${lm.firstVerse} للكلمة «${lm.word}» (جذر ${e.root}) ليست في فهرس آيات الجذر`);
  }
}

// — الكتابة: 28 ملف حرف + index.json —
mkdirSync(outDir, { recursive: true });
const byLetter = new Map();
for (const letter of LETTERS28) byLetter.set(letter, []);
for (const e of entries) {
  const letter = e.root.split('-')[0];
  if (!byLetter.has(letter)) fail(`أول حرف غير متوقع «${letter}» في الجذر ${e.root}`);
  byLetter.get(letter).push(e);
}
const rootsMap = {};
for (const letter of LETTERS28) {
  const list = byLetter.get(letter);
  list.sort((a, b) => (a.root < b.root ? -1 : a.root > b.root ? 1 : 0));
  writeFileSync(join(outDir, `${letter}.json`), JSON.stringify(list, null, 2) + '\n', 'utf8');
  for (const e of list) rootsMap[e.root] = `${letter}.json`;
}
const meta = {
  totalSourceRoots: 1642,
  matchedRoots,
  totalLemmas,
  sourceRows,
  sourceRowsWithRoot,
  excludedRows,
  excludedByChar,
  mergedDuplicateRoots,
  rootsOver12,
  maxLemmas,
  keptRowsAfterExclusion: keptRowsTotal,
  lostRoots,
  hamzaWords, // كلمات مميزة تحوي كل همزة (أ/إ/ئ/ؤ/آ/ء) — كلها > 0
  // الأوزان (patterns): وزن كل كلمة بالمطابِق بالعكس من المحلل
  // الصرفي نفسه — الكلمة بلا وزن مطابق تبقى بلا حقل pattern.
  wordsWithPattern,
  wordsWithoutPattern,
  weightsUsed,
  biggestWeight,
  biggestCount,
  patternsByWeight, // وزن ← عدد الكلمات (41 وزنًا مستخدمًا من 42)
  builtAt: new Date().toISOString(),
  sourceUrls: { lemmaFrequencies: LEMMA_URL, rootFrequencies: ROOTFREQ_URL },
  sourceFiles: { lemmaFrequencies: LEMMA_FILE, rootFrequencies: ROOTFREQ_FILE },
};
writeFileSync(indexPath, JSON.stringify({ meta, roots: rootsMap }, null, 2) + '\n', 'utf8');

console.log('المشتقات:');
console.log(`  جذور المصدر: 1,642 — مطابَقة: ${matchedRoots}`);
console.log(`  كلمات مدمجة: ${totalLemmas} (من ${keptRowsTotal} صفًا محفوظًا بعد الاستبعاد؛ الدمج أزال ${keptRowsTotal - totalLemmas} سطرًا مكررًا في ${mergedDuplicateRoots} جذرًا)`);
console.log(`  مستبعَد: ${excludedRows} صفًا ${JSON.stringify(excludedByChar)}`);
console.log(`  جذور بأكثر من 12 كلمة: ${rootsOver12} — أقصى كلمات لجذر: ${maxLemmas}`);
console.log(`  جذور فقدت كل مشتقاتها: ${lostRoots.join('، ')}`);
console.log(`  عدّ الهمزات (كلمات مميزة): ${hamzaLetters.map((h) => `${h} ${hamzaWords[h]}`).join('، ')}`);
console.log(`  الأوزان: ${wordsWithPattern} كلمة لها وزن، ${wordsWithoutPattern} بلا وزن، على ${weightsUsed} وزنًا مستخدمًا — أكبرها «${biggestWeight}» (${biggestCount} كلمة)`);
console.log(`  كلمات جمع دمجها قراءتين (مشدَّدة وغير مشدَّدة) فاختلفت شدة الاتحاد عن شدة الأغلبية: ${mixedDoubledWords} — الوزن فيها لقراءة الأغلبية`);
console.log(`  توزيع الأوزان: ${STRICT_WEIGHTS.filter((w) => patternsByWeight[w]).map((w) => `${w} ${patternsByWeight[w]}`).join('، ')}`);
console.log(`  ملفات: 28 حرفًا + index.json`);
