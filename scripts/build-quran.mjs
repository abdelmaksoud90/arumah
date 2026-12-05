// build-quran.mjs — فهرس آيات القرآن لكل جذر
//
// المصادر:
// - data/raw/quran-text.json: نص المصحف (الرسم العثماني، حفص) من
//   fawazahmed0/quran-api — صيغة {"quran": [{"chapter": 1, "verse": 1,
//   "text": "..."}]} — 6,236 آية.
// - data/raw/morphology/1.json … 114.json: التحليل الصرفي من
//   «المدوّنة القرآنية» (divinediscourses.org) — كل ملف {رقم الآية:
//   [كلمات]}، والسورة هي رقم الملف، وكل كلمة فيها root (باكوالتر)
//   و ar (الكلمة كما وردت).
// - data/raw/root-frequencies.csv: جدول المطابقة باكوالتر ← عربي
//   (عمود root ← عمود arabic)، وحده — بلا أي جدول يدوي.
//
// المطابقة بالتطبيع نفسه المستعمل في import-quran.mjs و
// import-quran-words.mjs:
//   أ إ آ ٱ ← ا،  ى ← ي،  ة ← ه،  وحذف التشكيل والتطويل.
//
// قواعد صارمة:
// - ممنوع التوليد: نص كل آية يُنقل حرفيًا كما هو في quran-text.json،
//   بلا أي حذف أو تعديل أو تخمين.
// - لكل جذر: قائمة أرقام الآيات المميزة («سورة:آية»، مثال «2:2») التي
//   فيها كلمة واحدة على الأقل من الجذر، مرتبة ترتيبًا قانونيًا
//   (السورة ثم رقم الآية).
// - الجذر الذي لا يطابق (بلا مقابل في root-frequencies.csv أو بلا
//   مقابل في roots.json) يُترك خارج الفهرس، ويُذكر عدده في التقرير —
//   بلا تخمين.
// - آمن عند إعادة التشغيل: المخرجات حتمية (مفاتيح مرتبة، وقوائم
//   مرتبة)، فالتشغيل الثاني ينتج بايتات مطابقة (يُتحقق بالهاش قبل النشر).
//
// المخرجات:
// - data/quran.json: {"verses": {"2:2": "<نص الآية>", ...},
//   "byRoot": {"ك-ت-ب": ["2:2", ...], ...}}.
// - index.html: السلسلة المضغوطة window.__ARWMA_QURAN_VERSE_ROOTS__
//   (جذور بشرطة مفصولة بـ «|») — مفاتيح الجذور فقط، بلا أي نص آية،
//   حتى يعرف التطبيق قبل الجلب إن كان للجذر قسم آيات أصلًا، فيجلب
//   data/quran.json كسولًا عندها فقط. السطر لازم يكون موجودًا أصلًا
//   في index.html، وإلا يتوقف السكربت بخطأ.
//
// التشغيل: node scripts/build-quran.mjs

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const textPath = join(projectRoot, 'data', 'raw', 'quran-text.json');
const morphDir = join(projectRoot, 'data', 'raw', 'morphology');
const rootFreqPath = join(projectRoot, 'data', 'raw', 'root-frequencies.csv');
const dataPath = join(projectRoot, 'data', 'roots.json');
const outPath = join(projectRoot, 'data', 'quran.json');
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

function readJson(path, label) {
  let raw;
  try {
    raw = readFileSync(path, 'utf8');
  } catch (e) {
    console.error(`✗ تعذّر قراءة ${label}: ${e.message}`);
    process.exit(1);
  }
  try {
    return JSON.parse(raw);
  } catch (e) {
    console.error(`✗ ملف ${label} ليس JSON صالحًا: ${e.message}`);
    process.exit(1);
  }
}

function verseKeyNum(key) {
  const [s, v] = key.split(':').map(Number);
  return [s, v];
}

function compareVerseKeys(a, b) {
  const [sa, va] = verseKeyNum(a);
  const [sb, vb] = verseKeyNum(b);
  return sa - sb || va - vb;
}

// — 1) جدول باكوالتر ← عربي من root-frequencies.csv وحدها —
const rfRows = parseCsv(readFileSync(rootFreqPath, 'utf8'));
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

// — 2) نص المصحف: خريطة «سورة:آية» ← نص الآية حرفيًا —
const quranText = readJson(textPath, 'quran-text.json');
if (!quranText || !Array.isArray(quranText.quran)) {
  console.error('✗ quran-text.json يجب أن يحتوي على مصفوفة quran');
  process.exit(1);
}
const verses = {};
const verseKeysSeen = new Set();
for (const v of quranText.quran) {
  if (!v || typeof v.chapter !== 'number' || typeof v.verse !== 'number' || typeof v.text !== 'string' || v.text.trim() === '') {
    console.error(`✗ آية غير صالحة في quran-text.json: ${JSON.stringify(v)} — توقّف`);
    process.exit(1);
  }
  const key = `${v.chapter}:${v.verse}`;
  if (verseKeysSeen.has(key)) {
    console.error(`✗ آية مكررة في quran-text.json: ${key} — توقّف`);
    process.exit(1);
  }
  verseKeysSeen.add(key);
  verses[key] = v.text;
}
const verseKeysSorted = [...verseKeysSeen].sort(compareVerseKeys);
const versesSorted = {};
for (const k of verseKeysSorted) versesSorted[k] = verses[k];
console.log(`آيات المصحف في quran-text.json: ${verseKeysSorted.length}`);

// — 3) جذورنا: الصيغة المطبّعة ← الصيغة بشرطة —
const roots = readJson(dataPath, 'data/roots.json');
if (!Array.isArray(roots)) {
  console.error('✗ data/roots.json يجب أن يكون مصفوفة');
  process.exit(1);
}
const oursByKey = new Map();
for (const entry of roots) {
  if (!entry || typeof entry.root !== 'string') continue;
  const letters = Array.isArray(entry.letters) && entry.letters.length
    ? entry.letters
    : entry.root.split('');
  const key = normalizeArabic(entry.root);
  if (oursByKey.has(key) && oursByKey.get(key).hyphenated !== letters.join('-')) {
    console.error(`✗ التباس: الجذران يطبّعان إلى صيغة واحدة بصيغتين بشرطة مختلفتين — توقّف، لا تخمين`);
    process.exit(1);
  }
  oursByKey.set(key, { hyphenated: letters.join('-'), root: entry.root });
}

// — 4) ملفات التحليل الصرفي الـ114: تجميع أرقام الآيات على كل جذر —
let morphFiles;
try {
  morphFiles = readdirSync(morphDir).filter((f) => /^\d+\.json$/.test(f));
} catch (e) {
  console.error(`✗ تعذّر قراءة مجلد morphology: ${e.message}`);
  process.exit(1);
}
const surahNums = morphFiles.map((f) => Number(f.replace('.json', ''))).sort((a, b) => a - b);
if (surahNums.length !== 114 || surahNums[0] !== 1 || surahNums[113] !== 114) {
  console.error(`✗ مجلد morphology يجب أن يحوي ملفات السور 1.json … 114.json (الموجود: ${surahNums.length} ملفًا) — توقّف`);
  process.exit(1);
}

let wordsWithRoot = 0;
const distinctMorphRoots = new Set();
// مفتاح باكوالتر ← مجموعة أرقام الآيات
const byBuckwalter = new Map();
for (const surah of surahNums) {
  const data = readJson(join(morphDir, `${surah}.json`), `morphology/${surah}.json`);
  if (!data || typeof data !== 'object' || Array.isArray(data)) {
    console.error(`✗ ملف morphology/${surah}.json يجب أن يكون كائنًا {رقم الآية: [كلمات]} — توقّف`);
    process.exit(1);
  }
  for (const [verseNum, words] of Object.entries(data)) {
    if (!Array.isArray(words)) {
      console.error(`✗ morphology/${surah}.json آية ${verseNum}: القيمة ليست مصفوفة كلمات — توقّف`);
      process.exit(1);
    }
    const key = `${surah}:${verseNum}`;
    if (!verseKeysSeen.has(key)) {
      console.error(`✗ morphology/${surah}.json آية ${verseNum}: رقم الآية ${key} غير موجود في نص المصحف — توقّف`);
      process.exit(1);
    }
    for (const w of words) {
      const bw = (w && typeof w.root === 'string' ? w.root : '').trim();
      if (!bw) continue; // كلمة بلا جذر: لا تُفهرس
      wordsWithRoot++;
      distinctMorphRoots.add(bw);
      if (!byBuckwalter.has(bw)) byBuckwalter.set(bw, new Set());
      byBuckwalter.get(bw).add(key);
    }
  }
}
console.log(`كلمات بجذر في ملفات morphology: ${wordsWithRoot}`);
console.log(`جذور باكوالتر مميزة في morphology: ${distinctMorphRoots.size}`);

// — 5) المطابقة: باكوالتر ← عربي ← جذورنا —
const byRoot = {};
let noMapping = 0;
let noOurMatch = 0;
for (const [bw, keySet] of byBuckwalter) {
  const hyphenated = buckwalterToArabic.get(bw);
  if (!hyphenated) { noMapping++; continue; } // باكوالتر بلا مقابل عربي: لا تخمين
  const ours = oursByKey.get(normalizeArabic(hyphenated.replace(/-/g, '')));
  if (!ours) { noOurMatch++; continue; } // جذر قرآني بلا مقابل عندنا: يبقى خارج الفهرس
  byRoot[ours.hyphenated] = [...keySet].sort(compareVerseKeys);
}
const byRootSorted = {};
for (const k of Object.keys(byRoot).sort()) byRootSorted[k] = byRoot[k];
console.log(`جذور فُهرست آياتها (طابقت جذورنا): ${Object.keys(byRootSorted).length}`);
console.log(`جذور باكوالتر بلا مقابل عربي في root-frequencies.csv (خارج الفهرس): ${noMapping}`);
console.log(`جذور قرآنية بلا مقابل في roots.json (خارج الفهرس): ${noOurMatch}`);

// — 6) كتابة data/quran.json (حتمي: مفاتيح وقوائم مرتبة) —
const out = { verses: versesSorted, byRoot: byRootSorted };
const outJson = JSON.stringify(out);
writeFileSync(outPath, outJson);
console.log(`كُتب ${outPath} (${outJson.length} حرف)`);

// — 7) تحديث سلسلة جذور الآيات المضمّنة في index.html (مفاتيح فقط، بلا نص آية) —
let indexHtml;
try {
  indexHtml = readFileSync(indexPath, 'utf8');
} catch (e) {
  console.error(`✗ تعذّر قراءة ${indexPath}: ${e.message}`);
  process.exit(1);
}
const rootsString = Object.keys(byRootSorted).join('|');
const rootsLiteral = JSON.stringify(rootsString);
const pattern = /window\.__ARWMA_QURAN_VERSE_ROOTS__ = "(?:[^"\\]|\\.)*";/;
if (!pattern.test(indexHtml)) {
  console.error('✗ سطر window.__ARWMA_QURAN_VERSE_ROOTS__ غير موجود في index.html — أضفه أولًا (ولو بسلسلة فارغة) ثم أعد التشغيل');
  process.exit(1);
}
indexHtml = indexHtml.replace(pattern, `window.__ARWMA_QURAN_VERSE_ROOTS__ = ${rootsLiteral};`);
writeFileSync(indexPath, indexHtml);
console.log(`حُدّثت سلسلة جذور الآيات في index.html: ${Object.keys(byRootSorted).length} جذرًا (${rootsString.length} حرف)`);

// — 8) تحقق إجباري —
const EXPECTED = {
  verses: 6236,
  wordsWithRoot: 49967,
  distinctRoots: 1642,
  indexedRoots: 1579,
};
const EXPECTED_ROOTS = { 'ك-ت-ب': 279, 'ع-ل-م': 728, 'ح-ك-م': 189, 'ر-ح-م': 313 };
const EXPECTED_KTB_FIRST5 = ['2:2', '2:44', '2:53', '2:78', '2:79'];
let ok = true;
function check(label, actual, expected) {
  const mark = actual === expected ? '✓' : '✗';
  if (actual !== expected) ok = false;
  console.log(`${mark} تحقق: ${label} = ${actual} (المتوقع ${expected})`);
}
check('آيات', verseKeysSorted.length, EXPECTED.verses);
check('كلمات بجذر', wordsWithRoot, EXPECTED.wordsWithRoot);
check('جذور مميزة', distinctMorphRoots.size, EXPECTED.distinctRoots);
check('جذور مفهرسة', Object.keys(byRootSorted).length, EXPECTED.indexedRoots);
for (const [root, expected] of Object.entries(EXPECTED_ROOTS)) {
  check(`آيات ${root}`, (byRootSorted[root] || []).length, expected);
}
const ktbFirst5 = (byRootSorted['ك-ت-ب'] || []).slice(0, 5);
const ktbFirst5Ok = JSON.stringify(ktbFirst5) === JSON.stringify(EXPECTED_KTB_FIRST5);
if (!ktbFirst5Ok) ok = false;
console.log(`${ktbFirst5Ok ? '✓' : '✗'} تحقق: أول 5 آيات لك-ت-ب = ${ktbFirst5.join(', ')} (المتوقع ${EXPECTED_KTB_FIRST5.join(', ')})`);
if (!ok) {
  console.error('✗ التحقق فشل: المطابقة فيها خطأ — راجع التطبيع قبل أي نشر');
  process.exit(1);
}
console.log('✓ التحقق الإجباري ناجح');
