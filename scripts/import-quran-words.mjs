// import-quran-words.mjs — كلمات كل جذر كما وردت في القرآن الكريم
//
// المصدر: data/raw/lemma-frequencies.csv من «المدوّنة القرآنية»
// (divinediscourses.org) — لكل lemma: العمود root فيه الجذر بباكوالتر
// (مثال: ktb)، والعمود topForm فيه أكثر صيغة ورودًا من ذلك الـlemma
// كما وردت في المصحف بالتشكيل، والعمود count فيه عدد الورود.
//
// المطابقة بلا أي جدول يدوي: يُبنى جدول باكوالتر ← عربي من
// data/raw/root-frequencies.csv وحدها (عمود root الباكوالتر ← عمود
// arabic بحروف مفصولة بمسافات، مثال: «ك ت ب»)، ثم تُحوَّل الحروف
// العربية إلى الصيغة بشرطة («ك-ت-ب») وتُطابَق بجذور roots.json
// بالتطبيع نفسه المستعمل في import-quran.mjs:
//   أ إ آ ٱ ← ا،  ى ← ي،  ة ← ه،  وحذف التشكيل والتطويل.
//
// قواعد صارمة:
// - ممنوع التوليد: topForm تُنقل حرفيًا كما هي في المصدر (بالتشكيل
//   وبالرسم العثماني كما وردت)، بلا أي حذف أو تعديل أو تخمين.
// - لكل جذر متطابق: مصفوفة quranWords من {form, count} مرتبة بالعدد
//   تنازليًا، وأول 12 كلمة فقط.
// - الجذر الذي لا يطابق يبقى بلا quranWords؛ والجذر الذي لا يطابق
//   في المدوّنة لا يُلمس.
// - آمن عند إعادة التشغيل: القيم نفسها تُكتب من جديد، بلا أي تغيير
//   إضافي (تُتحقق بالهاش قبل النشر).
//
// التحديث مزدوج:
// - data/roots.json: حقل quranWords لكل جذر متطابق.
// - index.html: الخريطة المضغوطة window.__ARWMA_QURAN_WORDS__
//   «جذر=كلمة:عدد,كلمة:عدد|...» لتظهر الكلمات أيضًا في مسار
//   الاحتياطي المضمّن حين يتعذّر جلب data/roots.json. السطر لازم
//   يكون موجودًا أصلًا في index.html، وإلا يتوقف السكربت بخطأ.
//
// التشغيل: node scripts/import-quran-words.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { VARIANT_BY_KEY } from './root-variants.mjs'; // Phase 7 Batch B: final-weak variant links


const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const lemmaPath = join(projectRoot, 'data', 'raw', 'lemma-frequencies.csv');
const rootFreqPath = join(projectRoot, 'data', 'raw', 'root-frequencies.csv');
const dataPath = join(projectRoot, 'data', 'roots.json');
const indexPath = join(projectRoot, 'index.html');

// — التطبيع: توحيد صور الحروف وحذف التشكيل قبل أي مقارنة —
function normalizeArabic(str) {
  return String(str || '')
    .normalize('NFC')
    .replace(/[ً-ٰٟـۖ-ۭ]/g, '') // التشكيل وعلامات المصحف والتطويل
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

// — قراءة CSV (نفس محلّل import-quran.mjs) —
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

// — 2) قراءة lemma-frequencies.csv وتجميع الكلمات على الجذور —
const lemRows = readCsv(lemmaPath, 'lemma-frequencies.csv');
const lemHeader = lemRows[0] || [];
const lemRootIdx = lemHeader.indexOf('root');
const lemCountIdx = lemHeader.indexOf('count');
const lemFormIdx = lemHeader.indexOf('topForm');
if (lemRootIdx === -1 || lemCountIdx === -1 || lemFormIdx === -1) {
  console.error('✗ ملف lemma-frequencies.csv لا يحتوي على الأعمدة root و count و topForm');
  process.exit(1);
}

const totalRows = lemRows.length - 1;
let rowsWithRoot = 0;
const distinctLemmaRoots = new Set();
// مفتاح مطبّع للجذر ← مصفوفة {form, count} (قبل الترتيب والقص)
const byKey = new Map();
for (let i = 1; i < lemRows.length; i++) {
  const bw = (lemRows[i][lemRootIdx] || '').trim();
  if (!bw) continue; // صف بلا جذر: لا يُربط بشيء، ويُحسب فقط في الإحصاء
  rowsWithRoot++;
  distinctLemmaRoots.add(bw);
  const hyphenated = buckwalterToArabic.get(bw);
  if (!hyphenated) continue; // باكوالتر بلا مقابل عربي في root-frequencies.csv: لا تخمين
  const form = lemRows[i][lemFormIdx] || '';
  const count = Number(lemRows[i][lemCountIdx]);
  if (!form || !Number.isFinite(count)) {
    console.error(`✗ صف ${i + 1} في lemma-frequencies.csv: topForm أو count غير صالح — توقّف`);
    process.exit(1);
  }
  const key = normalizeArabic(hyphenated.replace(/-/g, ''));
  if (!byKey.has(key)) byKey.set(key, { hyphenated, words: [] });
  byKey.get(key).words.push({ form, count });
}

// — 3) قراءة جذورنا والمطابقة —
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
  oursByKey.set(key, entry);
}

// فواصل الخريطة المضغوطة في index.html — أي ظهور لها داخل صيغة
// يفسد التحليل، فيتوقف السكربت بدل إنتاج خريطة فاسدة
const FORBIDDEN_IN_FORM = /[|=,:,\n\r]/;
let matched = 0;
let wordsTotal = 0;
// الخريطة المضغوطة: جذرنا ← «كلمة:عدد,كلمة:عدد» (مرتبة تنازليًا، ≤12)
const embeddedMap = new Map();
// Phase 7 Batch B: كلمات الصيغ الخلافية تُدمج في جذرها الموجود
// (root-variants.mjs) قبل الترتيب والقص إلى 12.
const mergedByEntry = new Map();
for (const [key, group] of byKey) {
  let entry = oursByKey.get(key);
  if (!entry && VARIANT_BY_KEY.has(key)) {
    entry = oursByKey.get(normalizeArabic(VARIANT_BY_KEY.get(key).replace(/-/g, '')));
  }
  if (!entry) continue; // جذر قرآني بلا مقابل عندنا: يبقى بلا أثر
  if (!mergedByEntry.has(entry)) mergedByEntry.set(entry, []);
  mergedByEntry.get(entry).push(...group.words);
}
for (const [entry, words] of mergedByEntry) {
  const sorted = words
    .slice()
    .sort((a, b) => b.count - a.count || (a.form < b.form ? -1 : a.form > b.form ? 1 : 0))
    .slice(0, 12);
  for (const w of sorted) {
    if (FORBIDDEN_IN_FORM.test(w.form)) {
      console.error(`✗ صيغة «${w.form}» للجذر «${entry.root}» تحوي حرفًا من فواصل الخريطة المضغوطة — توقّف بدل إنتاج خريطة فاسدة`);
      process.exit(1);
    }
  }
  entry.quranWords = sorted.map((w) => ({ form: w.form, count: w.count }));
  embeddedMap.set(entry.root, sorted.map((w) => `${w.form}:${w.count}`).join(','));
  matched++;
  wordsTotal += sorted.length;
}

writeFileSync(dataPath, JSON.stringify(roots));

// — 4) تحديث الخريطة المضغوطة في index.html —
let indexHtml;
try {
  indexHtml = readFileSync(indexPath, 'utf8');
} catch (e) {
  console.error(`✗ تعذّر قراءة ${indexPath}: ${e.message}`);
  process.exit(1);
}
const mapString = [...embeddedMap.entries()]
  .sort((a, b) => (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0))
  .map(([root, words]) => `${root}=${words}`)
  .join('|');
// الصيغ فيها تشكيل ورموز مصحف؛ JSON.stringify يهرّبها بأمان داخل
// سلسلة JS، بلا أي تعديل على النص نفسه
const mapLiteral = JSON.stringify(mapString);
const pattern = /window\.__ARWMA_QURAN_WORDS__ = "(?:[^"\\]|\\.)*";/;
if (!pattern.test(indexHtml)) {
  console.error('✗ سطر window.__ARWMA_QURAN_WORDS__ غير موجود في index.html — أضفه أولًا (ولو بسلسلة فارغة) ثم أعد التشغيل');
  process.exit(1);
}
indexHtml = indexHtml.replace(pattern, `window.__ARWMA_QURAN_WORDS__ = ${mapLiteral};`);
writeFileSync(indexPath, indexHtml);

// — التقرير —
console.log(`صفوف lemma-frequencies.csv: ${totalRows}`);
console.log(`منها صفوف بجذر: ${rowsWithRoot}`);
console.log(`جذور باكوالتر مميزة في الملف: ${distinctLemmaRoots.size}`);
console.log(`جذور طابقت جذورنا وكُتب لها quranWords: ${matched}`);
console.log(`إجمالي كلمات quranWords المكتوبة: ${wordsTotal}`);
console.log(`جذور قرآنية بلا مقابل عندنا (تبقى بلا أثر، بلا تخمين): ${byKey.size - matched}`);
console.log(`حجم الخريطة المضغوطة في index.html: ${mapString.length} حرف`);

// — تحقق إجباري من جذر ك-ت-ب —
const ktb = oursByKey.get(normalizeArabic('كتب'));
const ktbWords = ktb ? ktb.quranWords : undefined;
let ok = true;
if (!Array.isArray(ktbWords) || ktbWords.length !== 7) {
  console.error(`✗ تحقق: ك-ت-ب له ${Array.isArray(ktbWords) ? ktbWords.length : 'بلا'} كلمات (المتوقع 7)`);
  ok = false;
} else {
  console.log(`✓ تحقق: ك-ت-ب = 7 كلمات`);
}
if (!ktbWords || ktbWords[0].form !== 'ٱلْكِتَٰبَ' || ktbWords[0].count !== 260) {
  console.error(`✗ تحقق: أعلى كلمة في ك-ت-ب هي «${ktbWords && ktbWords[0] ? ktbWords[0].form : '—'}» بـ${ktbWords && ktbWords[0] ? ktbWords[0].count : '—'} (المتوقع «ٱلْكِتَٰبَ» بـ260)`);
  ok = false;
} else {
  console.log('✓ تحقق: أعلى كلمة في ك-ت-ب «ٱلْكِتَٰبَ» بـ260');
}
if (totalRows !== 4832 || rowsWithRoot !== 4657 || distinctLemmaRoots.size !== 1642) {
  console.error(`✗ تحقق: الأعداد الإجمالية اختلفت عن المصدر (صفوف ${totalRows} بدل 4832، بجذر ${rowsWithRoot} بدل 4657، جذور مميزة ${distinctLemmaRoots.size} بدل 1642) — توقّف`);
  ok = false;
} else {
  console.log('✓ تحقق: 4,832 صفًا إجمالاً، 4,657 بجذر، 1,642 جذرًا مميزًا');
}
if (!ok) {
  console.error('✗ التحقق فشل: راجع المطابقة قبل أي نشر');
  process.exit(1);
}
console.log('✓ التحقق الإجباري ناجح');
