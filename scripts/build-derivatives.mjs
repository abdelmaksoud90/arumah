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
// - بعد التحويل يُشال التشكيل كله (فتحة/ضمة/كسرة/سكون/شدة/تنوين/
//   تطويل)، وتُحوَّل ٱ ← ا و ى ← ي. الهدف كلمة معجمية مجرّدة:
//   كتاب، كاتب، مكتوب، مستقيم.
// - علامات باكوالتر الصوتية/التشكيلية a u i o ~ F N K تُحذف
//   (حركات وتنوين وشدة)، وكذلك علامات QAC الإملائية ^ (مدّة)
//   و_ (تطويل) و# (همزة فوقية) — كلها تشكيل بموجب القاعدة.
// - أي حرف في lemma ليس في الجدول ولا في علامات الحذف →
//   يُستبعد الصف كاملًا بلا تخمين (33 صفًا: '2' ‏13، '@' ‏9،
//   '[' ‏9، '.' ‏1، ',' ‏1 — علامات QAC خاصة، لا حروف).
// - التشكيل يُشال بتفكيك NFD وحذف علامات الدمج (وهذا يحوّل آ
//   إلى ا لأن المدّة علامة تشكيل) — لا كلمة في المصدر تحتوي آ
//   بعد التحويل أصلًا، فالقاعدة لا تغيّر أي كلمة فعلية.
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
//   بلا هذا التطبيع تُطابَق 1,449 جذرًا فقط بدل 1,574.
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
//   وfirstVerse أقدم آية بينها. لا حقل verseCount إطلاقًا.
// - data/derivatives/index.json: { meta, roots } حيث meta فيها
//   عدد جذور المصدر والجذور المطابَقة وإجمالي الكلمات المدمجة
//   والصفوف المستبعَدة وتفصيلها وتاريخ البناء ورابطَي المصدر
//   واسمَي الملفين الأصليين، وroots خريطة «جذر-بشرطة» ← ملف الحرف.
// - ملفات الحروف حتمية بايتًا ببايت عند إعادة التشغيل؛ أما
//   index.json فيختلف في builtAt فقط (تاريخ البناء مقصود تسجيله).
//
// أرقام التحقق الصلبة (تُفحص قبل أي كتابة — أي اختلاف يوقف
// السكربت بلا كتابة): المستبعَد 33 بالتفصيل أعلاه؛ الجذور
// المطابَقة 1,574؛ الكلمات المدمجة 4,047؛ جذور بها دمج 267؛
// جذور بأكثر من 12 كلمة 6؛ أقصى كلمات لجذر 19 (ق-و-م)؛ الجذور
// الخمسة التي فقدت كل مشتقاتها: ب-ج-س، س-ف-ع، ع-ب-أ، ف-ت-أ،
// ن-ب-ط. أمثلة الدمج: ك-ت-ب «كاتب» = 7، «اسم وصفة · فعل»،
// 2:282؛ ق-و-م «مقام» = 17، 2:125؛ «قيم» = 6، 6:161.
//
// التشغيل: node scripts/build-derivatives.mjs

import { readFileSync, writeFileSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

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
const BUCKWALTER = {
  "'": 'ء', '|': 'آ', '>': 'أ', '&': 'إ', '<': 'إ', '}': 'ئ',
  A: 'ا', b: 'ب', p: 'ة', t: 'ت', v: 'ث', j: 'ج', H: 'ح', x: 'خ',
  d: 'د', '*': 'ذ', r: 'ر', z: 'ز', s: 'س', '$': 'ش', S: 'ص',
  D: 'ض', T: 'ط', Z: 'ظ', E: 'ع', g: 'غ', f: 'ف', q: 'ق',
  k: 'ك', l: 'ل', m: 'م', n: 'ن', h: 'ه', w: 'و', Y: 'ى',
  y: 'ي', '`': 'ا', '{': 'ٱ',
};
// علامات تُحذف (حركات وتنوين وشدة + علامات QAC الإملائية)
const DROP_MARKS = new Set(['a', 'u', 'i', 'o', '~', 'F', 'N', 'K', '^', '_', '#']);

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

// — تحويل lemma باكوالتر → كلمة عربية مجرّدة.
//   تُعيد { word } أو { bad } حيث bad أول حرف ليس في الجدول ولا في علامات الحذف.
function convertLemma(lemma) {
  let out = '';
  for (const ch of lemma) {
    if (Object.prototype.hasOwnProperty.call(BUCKWALTER, ch)) out += BUCKWALTER[ch];
    else if (DROP_MARKS.has(ch)) continue;
    else return { bad: ch };
  }
  // شيل التشكيل كله (بتفكيك NFD وحذف علامات الدمج U+0300–U+036F)، وٱ ← ا، وى ← ي
  out = out.normalize('NFD').replace(/\p{Mn}/gu, '').replace(/ٱ/g, 'ا').replace(/ى/g, 'ي');
  return { word: out };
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
  const arumah0 = keyToHyphenated.get(normalizeArabic(hyph0.replace(/-/g, '')));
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
  const arumahHyph = keyToHyphenated.get(normalizeArabic(hyph.replace(/-/g, '')));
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
    entry = { count: 0, firstVerse, posMax: new Map(), posSeen: [] };
    words.set(word, entry);
  }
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
for (const [root, words] of [...perRoot.entries()].sort((a, b) => (a[0] < b[0] ? -1 : 1))) {
  const lemmas = [...words.entries()].map(([word, e]) => {
    const posList = [...e.posSeen].sort((p1, p2) => {
      const d = e.posMax.get(p2) - e.posMax.get(p1);
      return d !== 0 ? d : e.posSeen.indexOf(p1) - e.posSeen.indexOf(p2);
    });
    return { word, pos: posList.join(' · '), count: e.count, firstVerse: e.firstVerse };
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

// — التحقق الصلب قبل أي كتابة —
const EXPECTED_EXCLUDED = { 2: 13, '@': 9, '[': 9, '.': 1, ',': 1 };
const excludedOk = excludedRows === 33
  && Object.keys(EXPECTED_EXCLUDED).every((k) => excludedByChar[k] === EXPECTED_EXCLUDED[k])
  && Object.keys(excludedByChar).length === Object.keys(EXPECTED_EXCLUDED).length;
if (!excludedOk) fail(`الصفوف المستبعَدة ${excludedRows} بالتفصيل ${JSON.stringify(excludedByChar)} — المتوقع 33 بالتفصيل ${JSON.stringify(EXPECTED_EXCLUDED)}`);
if (matchedRoots !== 1574) fail(`الجذور المطابَقة ${matchedRoots} — المتوقع 1,574`);
if (totalLemmas !== 4047) fail(`إجمالي الكلمات المدمجة ${totalLemmas} — المتوقع 4,047`);
if (mergedDuplicateRoots !== 267) fail(`الجذور بها دمج ${mergedDuplicateRoots} — المتوقع 267`);
if (rootsOver12 !== 6) fail(`الجذور بأكثر من 12 كلمة ${rootsOver12} — المتوقع 6`);
if (maxLemmas !== 19) fail(`أقصى كلمات لجذر ${maxLemmas} — المتوقع 19`);
const EXPECTED_LOST = ['ب-ج-س', 'س-ف-ع', 'ع-ب-أ', 'ف-ت-أ', 'ن-ب-ط'];
if (JSON.stringify(lostRoots) !== JSON.stringify(EXPECTED_LOST)) fail(`الجذور الفاقدة ${JSON.stringify(lostRoots)} — المتوقع ${JSON.stringify(EXPECTED_LOST)}`);
if (unmappedRootRows !== 0) fail(`صفوف بجذر باكوالتر بلا مقابل في root-frequencies.csv: ${unmappedRootRows}`);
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
console.log(`  ملفات: 28 حرفًا + index.json`);
