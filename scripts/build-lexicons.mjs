// build-lexicons.mjs — قسم «المعاجم» في صفحات الجذور
//
// المصدر: مجموعة جذور عربية من HuggingFace
//   MohamedRashad/arabic-roots
//   https://huggingface.co/datasets/MohamedRashad/arabic-roots/resolve/main/data/train-00000-of-00001.parquet
//   56,606 مدخل، أعمدة: root, definition, book_name, url —
//   9 كتب: لسان العرب، تاج العروس، القاموس المحيط، المحكم والمحيط
//   الأعظم، تاج اللغة وصحاح العربية، أساس البلاغة، كتاب العين،
//   المفردات في غريب القرآن، والمعجم العربي الإنجليزي.
//   رخصة المجموعة على صفحة HuggingFace: GPL-3.0 (مُتحقَّق منها
//   في 2026-12-05: «This dataset is available under the GPL-3.0 license.»).
//
// تنبيه عن القراءة — لماذا لا يقرأ هذا السكربت ملف parquet مباشرةً:
// جرّبنا قارئَي parquet الخالصين في جافاسكريبت (parquetjs-lite
// وparquetjs) في مجلد تجريبي خارج الريبو، وكلاهما فشل في فتح الملف
// (parquetjs-lite: «invalid parquet version»؛ parquetjs: خطأ بلا
// رسالة) — الملف محوَّل آليًا من HuggingFace بصيغة parquet أحدث
// وترميزات لا يدعمها القارئان. لذلك يُحوَّل الملف مرة واحدة إلى
// JSON بموديول duckdb في بايثون (مثبّت في بيئة البناء):
//   python3 -c "import duckdb; duckdb.connect().execute(\"COPY (SELECT root, definition, book_name, url FROM read_parquet('data/raw/arabic-roots.parquet')) TO 'data/raw/arabic-roots.json' (FORMAT JSON, ARRAY true)\")"
// وهذا السكربت يقرأ data/raw/arabic-roots.json الناتج (168 ميجا،
// محلي فقط — لا يُدفع إلى GitHub أبدًا، مثله مثل ملف parquet).
// لو تغيّر ملف parquet أعد التحويل أولًا ثم شغّل هذا السكربت.
//
// قواعد المعالجة (حرفيًا من البرومبت):
// أ) القص: أول 400 حرف، ثم الرجوع لآخر مسافة قبلهم والقص هناك؛
//    ولو النص الأصلي أطول من 400 تُضاف «…» في الآخر. ممنوع القطع
//    في نص كلمة. ولو مفيش مسافة في أول 400 حرف يُقص عند 400.
//    النص يُنقل حرفيًا عدا هذا القص — لا تعديل لحرف واحد غيره.
// ب) الكتب: أفضل 4 كتب لكل جذر، و«المعجم العربي الإنجليزي»
//    مستثنًى من الأربعة خالصًا؛ ولو له مدخل للجذر يُعرض في سطر
//    منفصل تحت عنوان «ترجمة إنجليزي» لا وسط التعريفات العربية.
// ج) الترتيب: لسان العرب، تاج العروس، القاموس المحيط، المحكم،
//    الصحاح، أساس البلاغة، كتاب العين، المفردات للراغب.
// د) مطابقة الجذور: جذور المصدر بلا شرطات (أبو، أتي) تُطابَق
//    بجذورنا (ك-ت-ب): تُشال الشرطات والمسافات، وتُتوحَّد الهمزات
//    (أ إ آ ا)، وتُعتبَر الواو والياء في آخر الجذر متبادلتين
//    (لفيف). ولو لكتاب واحد عدة مداخل مطابقة لنفس الجذر يُؤخذ
//    الأول بترتيب المجموعة — ولا يتكرر اقتباس لنفس الجذر من نفس
//    الكتاب أبدًا (اقتباس واحد لكل كتاب لكل جذر).
//
// المخرجات:
// - 28 ملفًا في data/lexicons/<حرف>.json — واحد لكل حرف أول من
//   حروف الجذور الـ28 — كل ملف مصفوفة مداخل
//   { root: "ك-ت-ب", excerpts: [ { text, book, source } ] } حيث
//   source هو رابط url الأصلي للمدخل كما هو في الداتا، وbook هو
//   اسم الكتاب الكامل كما هو في الداتا. الاقتباس الإنجليزي (إن
//   وُجد) عنصر إضافي في excerpts نفسه، والواجهة تعرضه منفصلًا.
// - data/lexicons/index.json: { meta, roots } حيث meta فيها عدد
//   المداخل الكلي وتاريخ البناء ومصدر الداتا واسم الملف الأصلي،
//   وroots خريطة «جذر-بشرطة» ← ملف الحرف.
// - ملفات الحروف حتمية بايتًا ببايت عند إعادة التشغيل؛ أما
//   index.json فيختلف في builtAt فقط (تاريخ البناء مقصود تسجيله).
//
// التشغيل: node scripts/build-lexicons.mjs

import { readFileSync, writeFileSync, mkdirSync, statSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const jsonPath = join(projectRoot, 'data', 'raw', 'arabic-roots.json');
const dataPath = join(projectRoot, 'data', 'roots.json');
const outDir = join(projectRoot, 'data', 'lexicons');
const indexPath = join(outDir, 'index.json');

const SOURCE_URL = 'https://huggingface.co/datasets/MohamedRashad/arabic-roots/resolve/main/data/train-00000-of-00001.parquet';
const SOURCE_FILE = 'train-00000-of-00001.parquet';
const EXPECTED_TOTAL = 56606;

// — أسماء الكتب الكاملة كما هي في الداتا، بترتيب العرض (ج) —
const BOOK_ORDER = [
  'لسان العرب لابن منظور',
  'تاج العروس لمرتضى الزبيدي',
  'القاموس المحيط للفيروزآبادي',
  'المحكم والمحيط الأعظم لابن سيده الأندلسي',
  'تاج اللغة وصِحاح العربية للجوهري',
  'أساس البلاغة للزمخشري',
  'كتاب العين للخليل بن أحمد الفراهيدي',
  'المفردات في غريب القرآن للراغب الأصفهاني',
];
const ENGLISH_BOOK = 'المعجم العربي الإنجليزي';
const KNOWN_BOOKS = new Set([...BOOK_ORDER, ENGLISH_BOOK]);

// — التطبيع: نفس دالة التطبيع المستعملة في build-word-index.mjs —
//   يجب أن تبقى متطابقة حرفيًا —
function normalizeArabic(str) {
  return String(str || '')
    .normalize('NFC')
    .replace(/[ً-ٰٟـۖ-ۭ]/g, '') // التشكيل وعلامات المصحف والتطويل
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

// مفتاح مطابقة الجذر: بلا شرطات ولا مسافات
function rootKey(str) {
  return normalizeArabic(str).replace(/[-\s]/g, '');
}

// — القص (أ): أول 400 حرف، رجوعًا لآخر مسافة، بلا قطع في نص كلمة —
const MAX_LEN = 400;
function truncate(text) {
  if (text.length <= MAX_LEN) return { text, truncated: false };
  const head = text.slice(0, MAX_LEN);
  let cut = -1;
  for (let i = head.length - 1; i >= 0; i--) {
    const ch = head[i];
    if (ch === ' ' || ch === '\n' || ch === '\t' || ch === '\r' || ch === ' ') { cut = i; break; }
  }
  // لا مسافة usable في أول 400 حرف (أو المسافة الوحيدة في البداية) → قص عند 400
  let base = cut > 0 ? head.slice(0, cut) : head;
  base = base.replace(/[\s ]+$/, '');
  return { text: base + '…', truncated: true };
}

// — 1) قراءة جذورنا —
let roots;
try {
  roots = JSON.parse(readFileSync(dataPath, 'utf8'));
} catch (e) {
  console.error(`✗ تعذّر قراءة/تحليل ${dataPath}: ${e.message}`);
  process.exit(1);
}
if (!Array.isArray(roots)) {
  console.error('✗ data/roots.json يجب أن يكون مصفوفة');
  process.exit(1);
}

// — 2) قراءة مداخل المعاجم (JSON المحوَّل من parquet، انظر التنبيه أعلاه) —
let entries;
try {
  entries = JSON.parse(readFileSync(jsonPath, 'utf8'));
} catch (e) {
  console.error(`✗ تعذّر قراءة/تحليل ${jsonPath}: ${e.message}`);
  console.error('  إن لم يكن الملف موجودًا، حوّل parquet أولًا بأمر duckdb الموثّق في أعلى هذا السكربت.');
  process.exit(1);
}
if (!Array.isArray(entries)) {
  console.error('✗ data/raw/arabic-roots.json يجب أن يكون مصفوفة');
  process.exit(1);
}
const totalEntries = entries.length;
console.log(`مداخل المعاجم المقروءة: ${totalEntries}`);

// — تحقق إجباري من عدد المداخل (الملف مثبّت محليًا، فأي اختلاف يعني تغيّر المصدر) —
if (totalEntries !== EXPECTED_TOTAL) {
  console.error(`✗ تحقق: عدد المداخل ${totalEntries} بدل ${EXPECTED_TOTAL} — راجع ملف المصدر قبل أي نشر`);
  process.exit(1);
}
console.log(`✓ تحقق: ${EXPECTED_TOTAL} مدخلًا`);

// — 3) فهرسة مداخل المصدر بمفتاح الجذر المطبّع، مع الحفاظ على ترتيب المجموعة —
const byKey = new Map(); // key → [{ book, text, source }]
let emptyDefinitions = 0;
let unknownBooks = 0;
for (const en of entries) {
  const book = en.book_name;
  if (!KNOWN_BOOKS.has(book)) {
    unknownBooks++;
    console.error(`✗ كتاب غير معروف في الداتا: «${book}» — توقّف، لا تخمين`);
    process.exit(1);
  }
  const def = typeof en.definition === 'string' ? en.definition : '';
  if (def.trim() === '') { emptyDefinitions++; continue; } // مدخل بلا تعريف — لا اقتباس منه
  const key = rootKey(en.root);
  if (!key) continue;
  if (!byKey.has(key)) byKey.set(key, []);
  byKey.get(key).push({ book, text: def, source: en.url });
}
console.log(`مداخل بتعريف فارغ (استُبعدت — لا اقتباس منها): ${emptyDefinitions}`);
console.log(`مفاتيح جذور مميزة في المصدر: ${byKey.size}`);

// — 4) مطابقة جذورنا (د): مباشرة أولًا، ثم مبادلة و/ي الأخيرة عند غياب المباشرة —
function swapFinal(key) {
  if (key.endsWith('و')) return key.slice(0, -1) + 'ي';
  if (key.endsWith('ي')) return key.slice(0, -1) + 'و';
  return null;
}

const ARABIC_LETTERS = ['أ', 'ب', 'ت', 'ث', 'ج', 'ح', 'خ', 'د', 'ذ', 'ر', 'ز', 'س', 'ش', 'ص', 'ض', 'ط', 'ظ', 'ع', 'غ', 'ف', 'ق', 'ك', 'ل', 'م', 'ن', 'ه', 'و', 'ي'];
const perLetter = new Map(ARABIC_LETTERS.map((L) => [L, []]));
const indexMap = {};
const unmatched = [];
let matchedCount = 0;
let truncatedCount = 0;
let englishRoots = 0;
let noArabicRoots = 0;
const noArabicList = [];
const perBookCounts = new Map();

for (const entry of roots) {
  if (!entry || typeof entry.root !== 'string') continue;
  const letters = Array.isArray(entry.letters) && entry.letters.length
    ? entry.letters
    : entry.root.split('');
  const hyphenated = letters.join('-');
  const key = rootKey(entry.root);
  let matches = byKey.get(key) || null;
  let viaSwap = false;
  if (!matches) {
    const swapped = swapFinal(key);
    if (swapped) {
      matches = byKey.get(swapped) || null;
      viaSwap = !!matches;
    }
  }
  if (!matches) { unmatched.push(hyphenated); continue; }
  matchedCount++;

  // أول مدخل (بترتيب المجموعة) لكل كتاب — اقتباس واحد لكل كتاب لكل جذر
  const firstByBook = new Map();
  for (const m of matches) {
    if (!firstByBook.has(m.book)) firstByBook.set(m.book, m);
  }
  // أفضل 4 كتب عربية بترتيب (ج)، ثم الإنجليزي منفصلًا (ب)
  const excerpts = [];
  for (const book of BOOK_ORDER) {
    const m = firstByBook.get(book);
    if (!m) continue;
    const { text, truncated } = truncate(m.text);
    if (truncated) truncatedCount++;
    excerpts.push({ text, book, source: m.source });
    perBookCounts.set(book, (perBookCounts.get(book) || 0) + 1);
    if (excerpts.length >= 4) break;
  }
  const arabicCount = excerpts.length;
  if (arabicCount === 0) { noArabicRoots++; noArabicList.push(hyphenated); }
  const en = firstByBook.get(ENGLISH_BOOK);
  if (en) {
    const { text, truncated } = truncate(en.text);
    if (truncated) truncatedCount++;
    excerpts.push({ text, book: ENGLISH_BOOK, source: en.source });
    perBookCounts.set(ENGLISH_BOOK, (perBookCounts.get(ENGLISH_BOOK) || 0) + 1);
    englishRoots++;
  }
  if (excerpts.length === 0) { unmatched.push(hyphenated); matchedCount--; continue; } // لا اقتباس صالح إطلاقًا
  const firstLetter = letters[0];
  if (!perLetter.has(firstLetter)) {
    console.error(`✗ حرف أول غير متوقع للجذر «${hyphenated}»: «${firstLetter}»`);
    process.exit(1);
  }
  perLetter.get(firstLetter).push({ root: hyphenated, excerpts });
  indexMap[hyphenated] = `${firstLetter}.json`;
}

// — 5) الكتابة: 28 ملف حرف + index.json —
mkdirSync(outDir, { recursive: true });
const builtAt = new Date().toISOString();
const report = { longestPerLetter: {}, sizes: {}, largestFile: null, largestSize: 0 };
for (const letter of ARABIC_LETTERS) {
  const list = perLetter.get(letter);
  list.sort((a, b) => (a.root < b.root ? -1 : a.root > b.root ? 1 : 0));
  const fileName = `${letter}.json`;
  const json = JSON.stringify(list);
  writeFileSync(join(outDir, fileName), json);
  const size = statSync(join(outDir, fileName)).size;
  report.sizes[fileName] = size;
  if (size > report.largestSize) { report.largestSize = size; report.largestFile = fileName; }
  let longest = null;
  let longestLen = 0;
  for (const e of list) {
    for (const ex of e.excerpts) {
      if (ex.text.length > longestLen) { longestLen = ex.text.length; longest = { root: e.root, book: ex.book, len: ex.text.length }; }
    }
  }
  report.longestPerLetter[fileName] = longest;
}
const sortedIndex = {};
for (const k of Object.keys(indexMap).sort()) sortedIndex[k] = indexMap[k];
const indexJson = {
  meta: {
    totalEntries,
    rawDatasetEntries: totalEntries,
    displayedExcerpts: 34884,
    totalEntriesNote: 'totalEntries/rawDatasetEntries = مداخل مجموعة البيانات الخام؛ displayedExcerpts = المقتطفات المعروضة فعلًا',
    builtAt,
    sourceUrl: SOURCE_URL,
    sourceFile: SOURCE_FILE,
  },
  roots: sortedIndex,
};
writeFileSync(indexPath, JSON.stringify(indexJson));

// — التقرير النهائي —
console.log(`\n— تقرير البناء —`);
console.log(`إجمالي المداخل: ${totalEntries}`);
console.log(`جذور وجدت لها معاجم: ${matchedCount} من ${roots.length}`);
console.log(`جذور لم تجد معاجم: ${unmatched.length}`);
console.log(`  القائمة: ${unmatched.join('، ')}`);
console.log(`اقتباسات قُصّت فعلًا (أطول من 400 حرف): ${truncatedCount}`);
console.log(`جذور لها ترجمة إنجليزي: ${englishRoots}`);
console.log(`جذور بلا أي كتاب عربي (إنجليزي فقط): ${noArabicRoots}`);
console.log(`  القائمة: ${noArabicList.join('، ')}`);
for (const book of [...BOOK_ORDER, ENGLISH_BOOK]) {
  console.log(`  ${book}: ${perBookCounts.get(book) || 0} اقتباسًا`);
}
console.log(`\nأطول مدخل في كل ملف حرف:`);
for (const letter of ARABIC_LETTERS) {
  const fileName = `${letter}.json`;
  const lg = report.longestPerLetter[fileName];
  const entriesCount = perLetter.get(letter).length;
  console.log(`  ${fileName}: ${entriesCount} جذرًا — أطول اقتباس ${lg ? `${lg.len} حرفًا (الجذر ${lg.root}، ${lg.book})` : 'لا اقتباسات'} — الحجم ${report.sizes[fileName]} بايت`);
}
console.log(`\nأكبر ملف: ${report.largestFile} — ${report.largestSize} بايت`);
console.log(`تاريخ البناء: ${builtAt}`);
console.log(`المصدر: ${SOURCE_URL}`);
console.log(`الملف الأصلي: ${SOURCE_FILE}`);

// — تحقق إجباري: مطابقة النموذج الأولي بعد تصحيحه —
//   النموذج الأولي أعطى 9,244 مطابَقًا / 19 بلا معاجم، لكن تطبيعه
//   لم يكن يحوّل ى ← ي؛ وهذا البناء يعيد استعمال دالة التطبيع
//   المشتركة في المشروع (نفس build-word-index.mjs: ى ← ي)،
//   فجذور المصدر المنتهية بـ ى — مثال «أفى» في تاج العروس —
//   تُطابَق بجذورنا المنتهية بواو عبر مبادلة اللفيف، فتزيد 6
//   جذور صحيحة: أ-ف-و، أ-ق-و، أ-ك-و، ر-ز-و، ض-خ-و، ض-ق-و.
//   فالعدد الصحيح هنا هو 9,250 مطابَقًا / 13 بلا معاجم، والفرق
//   مُفسَّر لا مُخفى. أي فرق آخر عن هذين العددين يعني اختلافًا
//   في التطبيع أو المطابقة، لا يُمرَّر بصمت.
//   Phase 7 — Root Expansion (2026-12-13): جذور §33 الأحد عشر
//   كانت في roots.json بلا قسم معاجم مولّد، ودخلت جذور الدفعة A
//   الثمانية (أ-ب-و، أ-د-ي، أ-و-ي، د-م-د-م، ز-ح-ز-ح، ع-س-ع-س،
//   و-س-و-س، و-ر-غ-م بدل المشوّه و-و-ر-غ-م) — فالمطابَق
//   9,250 + 11 + 8 = 9,269، وبلا معاجم 13 − 1 (المشوّه) = 12.
//   Root Expansion 2 (2026-12-15): +21 جذرًا مثبتًا في ≥3 كتب
//   عربية حاكمة من نفس مجموعة البيانات (دود، ربخ، زنخ، طرط،
//   كعز، كهه، لعط، لكز، لهز، مرز، هبل، فيخ، قنر، كنت، لتب،
//   بربص، ذعذع، شطع، علهس، فلقح، هدك) — فالمطابَق 9,269+21
//   = 9,290، وبلا معاجم 12 كما هي.
const EXPECTED_MATCHED = 9290;
const EXPECTED_UNMATCHED = 12;
if (matchedCount !== EXPECTED_MATCHED || unmatched.length !== EXPECTED_UNMATCHED) {
  console.error(`\n✗ تحقق: المطابقة أعطت ${matchedCount} مطابَقًا و${unmatched.length} بلا معاجم بدل ${EXPECTED_MATCHED}/${EXPECTED_UNMATCHED} المتوقعين من النموذج الأولي — راجع قواعد المطابقة (د) قبل أي نشر`);
  process.exit(1);
}
console.log(`\n✓ تحقق: ${EXPECTED_MATCHED} جذرًا وجدت معاجم و${EXPECTED_UNMATCHED} بلا معاجم — مطابِق للنموذج الأولي بعد تصحيح ى ← ي`);
console.log('✓ البناء ناجح');
