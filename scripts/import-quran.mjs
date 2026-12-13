// import-quran.mjs — ربط أعداد ورود الجذور في القرآن الكريم بـ data/roots.json
//
// المصدر: data/raw/root-frequencies.csv من «المدوّنة القرآنية»
// (divinediscourses.org) — إحصاء لمرات ورود كل جذر ومشتقاته في النص
// القرآني. العمود arabic فيه الجذر بحروف مفصولة بمسافات (مثال: «ا ل ه»)
// والعمود totalCount فيه العدد الكلي للورود.
//
// المطابقة بالتطبيع (normalization) على الجانبين معًا:
//   أ إ آ ٱ ← ا،  ى ← ي،  ة ← ه،  وحذف التشكيل والتطويل.
// فجذر المدوّنة «ا ل ه» يُحوَّل إلى الصيغة بشرطة «ا-ل-ه» ثم يُطبَّع
// ويُقارَن بالصيغة المطبّعة لجذور roots.json (المخزّنة متصلة مثل «كتب»).
//
// قواعد صارمة:
// - ممنوع التخمين: أي جذر قرآني لا يطابق جذرًا عندنا بالتطبيع يبقى
//   بلا quranCount، وأي جذر عندنا لا يطابق المدوّنة يبقى كما هو.
// - لا يُكتب إلا حقل quranCount (رقمًا)؛ لا يُلمس أي حقل آخر، ولا تُعدَّل
//   الجذور الموثّقة العشرة إلا بكتابة العدد نفسه من المصدر.
// - آمن عند إعادة التشغيل: القيم نفسها تُكتب من جديد، بلا أي تغيير إضافي.
//
// التشغيل: node scripts/import-quran.mjs

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { VARIANT_BY_KEY } from './root-variants.mjs'; // Phase 7 Batch B: final-weak variant links


const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const csvPath = join(projectRoot, 'data', 'raw', 'root-frequencies.csv');
const dataPath = join(projectRoot, 'data', 'roots.json');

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

// — قراءة CSV (نفس محلّل import-roots.mjs) —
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

// — قراءة ملف المدوّنة —
let csvText;
try {
  csvText = readFileSync(csvPath, 'utf8');
} catch (e) {
  console.error(`✗ تعذّر قراءة ${csvPath}: ${e.message}`);
  process.exit(1);
}
const rows = parseCsv(csvText);
const header = rows[0] || [];
const arabicIdx = header.indexOf('arabic');
const countIdx = header.indexOf('totalCount');
if (arabicIdx === -1 || countIdx === -1) {
  console.error('✗ ملف root-frequencies.csv لا يحتوي على العمودين arabic و totalCount');
  process.exit(1);
}

// خريطة: الصيغة المطبّعة للجذر ← { hyphenated, count }
const quran = new Map();
for (let i = 1; i < rows.length; i++) {
  const arabic = (rows[i][arabicIdx] || '').trim();
  if (!arabic) continue;
  const letters = arabic.split(/\s+/).filter(Boolean);
  const hyphenated = letters.join('-'); // مثال: «ا ل ه» ← «ا-ل-ه»
  const count = Number(rows[i][countIdx]);
  if (!Number.isFinite(count)) {
    console.error(`✗ صف ${i + 1}: totalCount ليس رقمًا (${JSON.stringify(rows[i][countIdx])})`);
    process.exit(1);
  }
  const key = normalizeArabic(letters.join(''));
  if (quran.has(key) && quran.get(key).count !== count) {
    console.error(`✗ تعارض في المدوّنة: الجذر «${hyphenated}» له عددان مختلفان بعد التطبيع — توقّف، لا تخمين`);
    process.exit(1);
  }
  quran.set(key, { hyphenated, count });
}
console.log(`جذور المدوّنة القرآنية في الملف: ${quran.size}`);

// — قراءة جذورنا —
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

// فهرس جذورنا بالصيغة المطبّعة — مع كشف أي التباس (جذران عندنا يطبّعان
// إلى الصيغة نفسها) حتى لا يُخمَّن أي ربط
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

// — الربط: quranCount لكل جذر متطابق، ومن لا يطابق يبقى بلا عدد —
let matched = 0;
// Phase 7 Batch B: أعداد الصيغ الخلافية تُضاف إلى جذرها الموجود
// (root-variants.mjs) — المطابقة المباشرة أولًا تُصفّر العدد من
// المصدر، ثم تُضاف أعداد الصيغ الخلافية فوقه.
for (const [key, info] of quran) {
  const entry = oursByKey.get(key);
  if (!entry) continue;
  entry.quranCount = info.count;
  matched++;
}
let variantMatched = 0;
for (const [key, info] of quran) {
  if (oursByKey.has(key)) continue;
  const target = VARIANT_BY_KEY.get(key);
  if (!target) continue;
  const entry = oursByKey.get(normalizeArabic(target.replace(/-/g, '')));
  if (!entry) {
    console.error(`✗ صيغة خلافية «${info.hyphenated}» هدفها «${target}» غير موجود في roots.json — توقّف`);
    process.exit(1);
  }
  entry.quranCount = (typeof entry.quranCount === 'number' ? entry.quranCount : 0) + info.count;
  variantMatched++;
}
console.log(`صيغ خلافية رُبطت بجذورها الموجودة وأُضيفت أعدادها: ${variantMatched}`);

writeFileSync(dataPath, JSON.stringify(roots));
console.log(`تطابق ${matched} جذرًا من جذورنا مع المدوّنة وكُتب لها quranCount`);
console.log(`جذور قرآنية بلا مقابل عندنا (تبقى بلا أثر، بلا تخمين): ${quran.size - matched}`);
console.log(`جذورنا بلا quranCount (لم ترد في المدوّنة أو لم تطابق): ${roots.filter((r) => typeof r.quranCount !== 'number').length}`);

// — تحقق إجباري من ثلاثة جذور معروفة العدد في المدوّنة —
const EXPECTED = { 'كتب': 319, 'علم': 854, 'حكم': 210 };
let ok = true;
for (const [root, expected] of Object.entries(EXPECTED)) {
  const entry = oursByKey.get(normalizeArabic(root));
  const actual = entry ? entry.quranCount : undefined;
  const mark = actual === expected ? '✓' : '✗';
  if (actual !== expected) ok = false;
  console.log(`${mark} تحقق: ${root.split('').join('-')} = ${actual} (المتوقع ${expected})`);
}
if (!ok) {
  console.error('✗ التحقق فشل: المطابقة فيها خطأ — راجع التطبيع قبل أي نشر');
  process.exit(1);
}
console.log('✓ التحقق الإجباري ناجح: الأعداد الثلاثة مطابقة للمدوّنة');
