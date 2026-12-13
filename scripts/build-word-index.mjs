// build-word-index.mjs — فهرس صيغ الكلمات القرآنية ← جذورها
//
// المصدر: ملفات التحليل الصرفي data/raw/morphology/1..114.json من
// «المدوّنة القرآنية» (divinediscourses.org) — كل ملف فيه
// { رقم الآية: [ كلمات ] }، والسورة هي رقم الملف، وكل كلمة فيها
// حقلا ar (الصيغة كما وردت في المصحف بالتشكيل) و root (الجذر
// بباكوالتر، مثال: ktb).
//
// المطابقة بلا أي جدول يدوي: يُبنى جدول باكوالتر ← عربي من
// data/raw/root-frequencies.csv وحدها (عمود root الباكوالتر ← عمود
// arabic بحروف مفصولة بمسافات)، ثم تُحوَّل الحروف العربية إلى
// الصيغة بشرطة («ك-ت-ب») وتُطابَق بجذور roots.json — وتُكتب القيمة
// النهائية دائمًا بصيغة letters.join('-') من roots.json نفسه، لا
// من ملف المطابقة، حتى لا يظهر في الفهرس جذر غير موجود عندنا.
//
// قواعد صارمة:
// - ممنوع التوليد: الصيغة تُطبَّع فقط (حذف التشكيل وتوحيد صور
//   الحروف) ثم تُنقل كما هي؛ والجذر يُنقل من جدول المطابقة فقط.
// - صيغة واحدة قد ترد في القرآن بأكثر من جذر (مثال: صيغة مشتركة
//   بين جذرين) — يُحتفظ بجذر واحد فقط: الأكثر ورودًا في ملفات
//   التحليل الصرفي (عدد مرات ظهور الصيغة مع ذلك الجذر)، وعند
//   التعادل يُختار الجذر أبجديًا. القاعدة موثّقة هنا لا في مكان
//   آخر، والاختيار حتمي: إعادة التشغيل تنتج الملف نفسه بايتًا ببايت.
// - الصيغة التي جذرها غير موجود في roots.json لا تدخل الفهرس أصلًا
//   (تُحسب في التقرير فقط)؛ فلا يظهر في الفهرس إلا جذورنا.
// - المخرجات: data/word-index.json كائن مسطّح
//   { "صيغة مطبّعة": "جذر-بشرطة" } بمفاتيح مرتبة أبجديًا.
//
// التشغيل: node scripts/build-word-index.mjs

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { VARIANT_BY_KEY } from './root-variants.mjs'; // Phase 7 Batch B: final-weak variant links


const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const morphDir = join(projectRoot, 'data', 'raw', 'morphology');
const rootFreqPath = join(projectRoot, 'data', 'raw', 'root-frequencies.csv');
const dataPath = join(projectRoot, 'data', 'roots.json');
const outPath = join(projectRoot, 'data', 'word-index.json');

// — التطبيع: نفس دالة التطبيع المستعملة في import-quran-words.mjs
//   وفي محلّل النص داخل index.html — يجب أن تبقى الثلاثة متطابقة
//   حرفيًا، وإلا انكسرت المطابقة المباشرة بين ما يكتبه المستخدم
//   وما في الفهرس —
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

function readCsv(path, label) {
  let text;
  try {
    text = readFileSync(path, 'utf8');
  } catch (e) {
    console.error(`✗ تعذّر قراءة ${label}: ${e.message}`);
    process.exit(1);
  }
  return parseCsv(text);
}

// — 1) جدول باكوالتر ← عربي من root-frequencies.csv وحدها —
const rfRows = readCsv(rootFreqPath, 'root-frequencies.csv');
const rfHeader = rfRows[0] || [];
const rfRootIdx = rfHeader.indexOf('root');
const rfArabicIdx = rfHeader.indexOf('arabic');
if (rfRootIdx === -1 || rfArabicIdx === -1) {
  console.error('✗ ملف root-frequencies.csv لا يحتوي على العمودين root و arabic');
  process.exit(1);
}
const buckwalterToArabic = new Map();
for (let i = 1; i < rfRows.length; i++) {
  const bw = (rfRows[i][rfRootIdx] || '').trim();
  const arabic = (rfRows[i][rfArabicIdx] || '').trim();
  if (!bw || !arabic) continue;
  const letters = arabic.split(/\s+/).filter(Boolean);
  if (letters.length === 0) continue;
  if (buckwalterToArabic.has(bw) && buckwalterToArabic.get(bw) !== letters.join('-')) {
    console.error(`✗ تعارض في root-frequencies.csv: باكوالتر «${bw}» له مقابلان عربيان مختلفان — توقّف، لا تخمين`);
    process.exit(1);
  }
  buckwalterToArabic.set(bw, letters.join('-'));
}
console.log(`جدول المطابقة من root-frequencies.csv: ${buckwalterToArabic.size} جذر باكوالتر`);

// — 2) قراءة جذورنا: مفتاح مطبّع (بلا شرطات) ← صيغة بشرطة من letters —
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
const oursByKey = new Map();
for (const entry of roots) {
  if (!entry || typeof entry.root !== 'string') continue;
  const key = normalizeArabic(entry.root);
  if (oursByKey.has(key) && oursByKey.get(key) !== entry) {
    console.error(`✗ التباس: الجذران «${oursByKey.get(key).root}» و«${entry.root}» يطبّعان إلى صيغة واحدة — توقّف، لا تخمين`);
    process.exit(1);
  }
  const letters = Array.isArray(entry.letters) && entry.letters.length
    ? entry.letters
    : entry.root.split('');
  oursByKey.set(key, letters.join('-'));
}
console.log(`جذورنا في data/roots.json: ${oursByKey.size} جذر`);

// — 3) قراءة ملفات التحليل الصرفي الـ114 وتجميع الصيغ —
const files = readdirSync(morphDir)
  .filter((f) => /^\d+\.json$/.test(f))
  .sort((a, b) => Number(a.replace('.json', '')) - Number(b.replace('.json', '')));
if (files.length !== 114) {
  console.error(`✗ ملفات التحليل الصرفي: وُجد ${files.length} ملفًا بدل 114 — توقّف`);
  process.exit(1);
}

let wordsWithRoot = 0;
let wordsNoRoot = 0;
// صيغة مطبّعة ← خريطة (جذر بشرطة ← عدد مرات الورود)
const formCounts = new Map();
let formsWithUnknownRoot = 0;
for (const file of files) {
  let data;
  try {
    data = JSON.parse(readFileSync(join(morphDir, file), 'utf8'));
  } catch (e) {
    console.error(`✗ تعذّر قراءة/تحليل data/raw/morphology/${file}: ${e.message}`);
    process.exit(1);
  }
  for (const verseKey of Object.keys(data)) {
    const words = data[verseKey];
    if (!Array.isArray(words)) continue;
    for (const w of words) {
      const bw = (w && typeof w.root === 'string' ? w.root : '').trim();
      if (!bw) { wordsNoRoot++; continue; }
      wordsWithRoot++;
      const hyphenated = buckwalterToArabic.get(bw);
      if (!hyphenated) { formsWithUnknownRoot++; continue; }
      const rootKey = normalizeArabic(hyphenated.replace(/-/g, ''));
      // Phase 7 Batch B: صيغة خلافية ← جذرها الموجود (root-variants.mjs)
      const ourHyphenated = oursByKey.get(rootKey) || VARIANT_BY_KEY.get(rootKey);
      if (!ourHyphenated) { formsWithUnknownRoot++; continue; }
      const form = normalizeArabic(w.ar || '');
      if (!form) continue;
      if (!formCounts.has(form)) formCounts.set(form, new Map());
      const perRoot = formCounts.get(form);
      perRoot.set(ourHyphenated, (perRoot.get(ourHyphenated) || 0) + 1);
    }
  }
}

// — 4) صيغة واحدة ← جذر واحد: الأكثر ورودًا، وعند التعادل أبجديًا —
let collisions = 0;
const index = {};
const sortedForms = [...formCounts.keys()].sort();
for (const form of sortedForms) {
  const perRoot = formCounts.get(form);
  let best = null;
  let bestCount = -1;
  for (const [root, count] of perRoot) {
    if (count > bestCount || (count === bestCount && (best === null || root < best))) {
      best = root;
      bestCount = count;
    }
  }
  if (perRoot.size > 1) collisions++;
  index[form] = best;
}

// — مداخل جراحية موثّقة (Phase 7 — Root Expansion، 2026-12-13) —
// صيغ إملائية يكتبها المستخدم ولا تولّدها ملفات التحليل الصرفي
// (رسم عثماني بألف خنجرية: ٱلْمَلَٰٓئِكَةِ ← «الملئكه» بالتطبيع،
// بينما المستخدم يكتب «الملائكة» ← «الملائكه»)، أو صيغ جذرها في
// المدوّنة صيغةٌ خلافية (بقوه/ناصيه) أو بلا جذر في المدوّنة
// (بكه/مكه/المروه أسماء أعلام). كانت موجودة في الفهرس المنشور
// بإضافات جراحية سابقة (§33 وما قبلها) وإعادة التوليد وحدها
// كانت ستحذفها — فتُحفظ هنا بجدول صريح لا بذاكرة. أي تعارض
// مع قيمة مولّدة مختلفة يوقف البناء بدل الحسم الصامت.
const SURGICAL_ENTRIES = {
  'الغاشيه': 'غ-ش-ي',
  'غاشيه': 'غ-ش-ي',
  'الملائكه': 'م-ل-ك',
  'ملائكه': 'م-ل-ك',
  'بالملائكه': 'م-ل-ك',
  'للملائكه': 'م-ل-ك',
  'والملائكه': 'م-ل-ك',
  'بالناصيه': 'ن-ص-و',
  'بناصيتها': 'ن-ص-و',
  'ناصيه': 'ن-ص-و',
  'ببكه': 'ب-ك-ك',
  'مكه': 'م-ك-ك',
  'والمروه': 'م-ر-و',
  'بقوه': 'ق-و-و',
  'فاغشيناهم': 'غ-ش-و',
  'قاسيه': 'ق-س-و',
  'للقاسيه': 'ق-س-و',
};
for (const [form, root] of Object.entries(SURGICAL_ENTRIES)) {
  if (form in index && index[form] !== root) {
    console.error(`✗ تعارض مدخل جراحي: «${form}» مولّدة لجذر «${index[form]}» والجدول يقول «${root}» — توقّف، لا حسم صامت`);
    process.exit(1);
  }
  index[form] = root;
}
const allForms = Object.keys(index).sort();
const sortedIndex = {};
for (const form of allForms) sortedIndex[form] = index[form];

writeFileSync(outPath, JSON.stringify(sortedIndex));

// — التقرير —
console.log(`ملفات تحليل صرفي مقروءة: ${files.length}`);
console.log(`كلمات بجذر في الملفات: ${wordsWithRoot}`);
console.log(`كلمات بلا جذر (حروف وضمائر وأسماء إشارة…): ${wordsNoRoot}`);
console.log(`كلمات جذرها غير موجود في root-frequencies.csv أو في جذورنا (خارج الفهرس): ${formsWithUnknownRoot}`);
console.log(`صيغ مميزة في الفهرس: ${sortedForms.length}`);
console.log(`صيغ وردت بأكثر من جذر (احتُفظ بالأكثر ورودًا): ${collisions}`);

// — تحقق إجباري —
let ok = true;
if (wordsWithRoot !== 49967) {
  console.error(`✗ تحقق: كلمات بجذر ${wordsWithRoot} بدل 49,967 — توقّف`);
  ok = false;
} else {
  console.log('✓ تحقق: 49,967 كلمة بجذر');
}
// ملحوظة عن عدد الصيغ المميزة: الناتج الحتمي للطريقة المحددة
// (نفس تطبيع الاستيرادات السابقة: أ/إ/آ/ٱ ← ا على جانبي المطابقة)
// هو 13,559 صيغة مولّدة + 17 مدخلًا جراحيًا موثّقًا أعلاه =
// 13,576 صيغة في الملف (Phase 7 — Root Expansion، 2026-12-13:
// أُضيفت جذور §33 الأحد عشر وجذور الدفعة A السبعة إلى roots.json
// فدخلت صيغها الفهرس؛ قبلها كان المولّد 13,336 والملف المنشور
// 13,372 بالمداخل الجراحية). وليس 11,816 الواردة في مسودة
// النموذج الأولي. الفرق مُفسَّر لا مُخفى: مطابقة بلا تطبيع
// (مقارنة حرفية «ا-ب-ب» مقابل «أ-ب-أ») تُسقط 193 جذرًا همزيًا
// حقيقيًا من القرآن (مثل أ-خ-ذ «أخذ» وأ-م-ر «أمر») فتنخفض
// الصيغ إلى ~11,725؛ وهذا إسقاط خاطئ لا اتباع لطريقة
// الاستيرادات، فاعتُمد التطبيع وأُبقي العدد الفعلي موثقًا هنا
// لا مخفيًا.
if (sortedForms.length !== 13975) {
  console.error(`✗ تحقق: صيغ مميزة مولّدة ${sortedForms.length} بدل 13,975 — راجع المطابقة قبل أي نشر`);
  ok = false;
} else {
  console.log('✓ تحقق: 13,975 صيغة مولّدة (Phase 7 Batch B: +416 صيغة للصيغ الخلافية الـ35) + 13 جراحية غير مولّدة = 13,988 في الفهرس');
}
// صيغ اختبار القبول يجب أن تكون في الفهرس أو خارجه كما هو متوقع
const expectIn = { 'كتاب': 'ك-ت-ب', 'كاتب': 'ك-ت-ب' };
const expectOut = ['مكتبة', 'مكتوب', 'مكتبتي', 'فيها'];
for (const [form, root] of Object.entries(expectIn)) {
  if (index[form] !== root) {
    console.error(`✗ تحقق: الصيغة «${form}» في الفهرس لجذر «${index[form] || '—'}» بدل «${root}»`);
    ok = false;
  } else {
    console.log(`✓ تحقق: «${form}» في الفهرس ← ${root}`);
  }
}
for (const form of expectOut) {
  if (form in index) {
    console.error(`✗ تحقق: الصيغة «${form}» موجودة في الفهرس (لجذر «${index[form]}») وكان المتوقع ألا تكون فيه`);
    ok = false;
  } else {
    console.log(`✓ تحقق: «${form}» ليست في الفهرس كما هو متوقع`);
  }
}
if (!ok) {
  console.error('✗ التحقق فشل: راجع المطابقة قبل أي نشر');
  process.exit(1);
}
console.log('✓ التحقق الإجباري ناجح');
