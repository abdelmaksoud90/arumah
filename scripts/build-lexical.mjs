// build-lexical.mjs — قاعدة الكلمات المعجمية (Phase 9 — LEXICAL DATABASE)
//
// يبني طبقة معجمية موحّدة فوق البيانات الموجودة فقط، وفق بنية
// بيانات Phase 4 (كيانا Lemma وWord Form، غلاف الحالة/التحقق،
// وسلسلة النسبة) ومعيار التغطية المعتمد (فئة المعرّب تُبنى هنا،
// ولا يُفرض معرّب على جذر، ولا صيغ مزيفة، ولا جذر بلا مصدر).
//
// المصادر (كلها على القرص، بمعرفات سجل مصادر Phase 5):
// - data/derivatives/*.json: لمّات المدوّنة القرآنية المدمجة
//   (SRC-QURAN-CORPUS-DD) — كلمة معجمية غير مشكولة، pos قديمة،
//   count، firstVerse، pattern حيث وُجد (المطابِق الصارم).
// - data/roots.json forms للجذور الموثّقة العشرة: صيغ يدوية
//   مشكولة بمعنى ووزن ونوع (محتوى أصلي للمشروع).
// - data/quran.json: توكنات الآيات (SRC-QURAN-TEXT-SIMPLE) —
//   الصيغ المثبتة وعدّها وآياتها؛ النص حرفي لا يُمسّ، والتطبيع
//   للمفاتيح فقط.
// - data/word-index.json: إسناد الصيغة المطبّعة إلى جذرها
//   (مشتق من مدوّنة SRC-QURAN-CORPUS-DD).
// - data/raw/morphology/*.json: تحليل المدوّنة لكل توكن
//   (lemma بباكوالتر، root، pos) — ربط الصيغة بلمّتها وقسم
//   كلامها وتصنيفها المعجمي (حرف/ضمير/علم) بمصدر، لا بتخمين.
// - data/lexicons/*.json: مقتطفات المعاجم التسعة — مسح علامات
//   التعريب («معرّب/دخيل/أعجمي») لقائمة كشف مرشحين بأدلة
//   مقتطفة؛ لا يُؤكَّد معرّب آليًا من نص مقتطف.
//
// المخرجات (data/lexical/):
// - index.json: meta (أعداد، اكتمال الحقول، مصادر البناء) +
//   تصنيف أقسام الكلام الموثّق وجدول تحويل القيم القديمة.
// - lemmas/<حرف>.json: سجلات اللمّات مشظّاة بحرف الجذر الأول
//   (نفس تشظية المشتقات).
// - forms/<حرفين>.json: سجلات صيغ الكلمات مشظّاة بأول حرفين
//   للصيغة المطبّعة (تطبيع المحلل) — تُجلب كسولًا في صفحة
//   الكلمة؛ حرف واحد يجعل شظية «ا» 4.5MB بثقل لا يناسب
//   الجلب الكسول، فحرفان قاعدة موحّدة مقيسة.
// - arabized.json: فئة المعرّب/الدخيل: المخطط + سجلات مؤكدة
//   (صفر اليوم بصدق) + قائمة كشف مرشحين بأدلة للمراجعة.
//
// قواعد صارمة:
// - كل حقل إما مقيس/منسوب لمصدر، أو null صريح بحالته —
//   لا POS ولا وزن ولا معنى ولا سجلّ لغوي ولا عصر مخترَع.
// - لا صيغة مولّدة: كل صيغة مثبتة في توكنات المصحف أو في
//   فهرس الكلمات المشتق من المدوّنة؛ وكل لمّة من المشتقات أو
//   الصيغ اليدوية الموثّقة.
// - الجذر null فقط بتصنيف معجمي صريح (حرف/ضمير/علم/معرّب/
//   دخيل/مجهول) وفق بنية Phase 4.
// - حتمي: إعادة التشغيل تنتج الملفات نفسها بايتًا ببايت،
//   عدا builtAt في index.json (تاريخ بناء مقصود تسجيله).
//
// التشغيل: node scripts/build-lexical.mjs

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const dataDir = join(projectRoot, 'data');
const outDir = join(dataDir, 'lexical');

const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const sha256 = (buf) => createHash('sha256').update(buf).digest('hex');

// — التطبيع: تطبيع المحلل حرفيًا (نفس index.html وbuild-word-index) —
function analyzerNormalize(text) {
  return String(text == null ? '' : text)
    .normalize('NFC')
    .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}
// الرسم الحرفي: شيل التشكيل وعلامات الوقف فقط (نفس صفحة الكلمة)
function literalSpelling(text) {
  return String(text == null ? '' : text)
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[ۖ-ۭ]/g, '')
    .trim();
}

// — تصنيف أقسام الكلام الموثّق (Phase 9) —
// كل رمز له تسمية عربية ووسوم المصدر التي يقابلها. التسميات
// مؤصّلة في التوكنات الفعلية الحاملة للوسم في مدوّنة المصحف
// (قِيست في بوابة Phase 9): T ظرف زمان (إذا/إذ/بعد)، LOC ظرف
// مكان (بين/تحت/حيث)، INTG استفهام (هل/كيف)، IMPN اسم فعل أمر
// (مساس/هاؤم)، ACC حرف ناسخ (إنّ)، RES أداة استثناء وحصر
// (إلا)، EXP وINT وسما المصدر لحرف التفسير (إلا/لمّا وأنْ
// التفسيرية) ويبقيان مميزين برمز المصدر حتى لا يُدّعى تمييز
// غير موثّق، SUP حرف زائد (ما).
const POS_TAXONOMY = {
  'noun':              { labelAr: 'اسم',               sourceTags: ['N', 'اسم'] },
  'verb':              { labelAr: 'فعل',               sourceTags: ['V', 'فعل'] },
  'adjective':         { labelAr: 'صفة',               sourceTags: ['ADJ', 'صفة'] },
  'proper-noun':       { labelAr: 'علم',               sourceTags: ['PN', 'علم'] },
  'pronoun':           { labelAr: 'ضمير',              sourceTags: ['PRON'] },
  'relative-pronoun':  { labelAr: 'اسم موصول',         sourceTags: ['REL'] },
  'demonstrative':     { labelAr: 'اسم إشارة',         sourceTags: ['DEM'] },
  'preposition':       { labelAr: 'حرف جر',            sourceTags: ['P'] },
  'negation':          { labelAr: 'حرف نفي',           sourceTags: ['NEG'] },
  'prohibition':       { labelAr: 'حرف نهي',           sourceTags: ['PRO'] },
  'accusative-particle': { labelAr: 'حرف ناسخ',        sourceTags: ['ACC'] },
  'conditional':       { labelAr: 'أداة شرط',          sourceTags: ['COND'] },
  'conjunction':       { labelAr: 'حرف عطف',           sourceTags: ['CONJ'] },
  'subordinating':     { labelAr: 'حرف مصدري',         sourceTags: ['SUB'] },
  'restriction':       { labelAr: 'أداة استثناء وحصر', sourceTags: ['RES'] },
  'certainty':         { labelAr: 'حرف تحقيق',         sourceTags: ['CERT'] },
  'interrogative':     { labelAr: 'استفهام',           sourceTags: ['INTG'] },
  'exhortation':       { labelAr: 'حرف تحضيض',         sourceTags: ['EXH'] },
  'surprise':          { labelAr: 'حرف مفاجأة',        sourceTags: ['SUR'] },
  'inceptive':         { labelAr: 'حرف استفتاح',       sourceTags: ['INC'] },
  'amendment':         { labelAr: 'حرف استدراك',       sourceTags: ['AMD'] },
  'retraction':        { labelAr: 'حرف إضراب',         sourceTags: ['RET'] },
  'detail':            { labelAr: 'حرف تفصيل',         sourceTags: ['EXL'] },
  'answer':            { labelAr: 'حرف جواب',          sourceTags: ['ANS'] },
  'aversion':          { labelAr: 'حرف ردع',           sourceTags: ['AVR'] },
  'future':            { labelAr: 'حرف استقبال',       sourceTags: ['FUT'] },
  'explanation-exp':   { labelAr: 'حرف تفسير (EXP في المصدر)', sourceTags: ['EXP'] },
  'interpretation-int': { labelAr: 'حرف تفسير (INT في المصدر)', sourceTags: ['INT'] },
  'supplemental':      { labelAr: 'حرف زائد',          sourceTags: ['SUP'] },
  'place-adverb':      { labelAr: 'ظرف مكان',          sourceTags: ['LOC', 'مكان'] },
  'time-adverb':       { labelAr: 'ظرف زمان',          sourceTags: ['T'] },
  'imperative-noun':   { labelAr: 'اسم فعل أمر',       sourceTags: ['IMPN'] },
  'quranic-initials':  { labelAr: 'حروف مقطعة',        sourceTags: ['INL'] },
  'active-participle': { labelAr: 'اسم فاعل',          sourceTags: ['اسم فاعل'] },
  'passive-participle': { labelAr: 'اسم مفعول',        sourceTags: ['اسم مفعول'] },
  'verbal-noun':       { labelAr: 'مصدر',              sourceTags: ['مصدر'] },
  'place-noun':        { labelAr: 'اسم مكان',          sourceTags: ['اسم مكان'] },
  'instrument-noun':   { labelAr: 'اسم آلة',           sourceTags: ['اسم آلة'] },
  'instance-noun':     { labelAr: 'اسم مرّة',          sourceTags: ['اسم مرّة'] },
  'intensive-form':    { labelAr: 'صيغة مبالغة',       sourceTags: ['صيغة مبالغة'] },
  'plural':            { labelAr: 'جمع',               sourceTags: ['جمع'] },
  'past-verb':         { labelAr: 'فعل ماضٍ',          sourceTags: ['فعل ماضٍ'] },
  'present-verb':      { labelAr: 'فعل مضارع',         sourceTags: ['فعل مضارع'] },
  'resembling-adjective': { labelAr: 'صفة مشبّهة',     sourceTags: ['صفة مشبّهة'] },
};

// تحويل قيمة pos قديمة (مشتقات: عربي/لاتيني مركبة بـ« · » و«/»)
// إلى رموز التصنيف. «اسم وصفة» ادعاء واحد برمزين.
const LEGACY_TOKEN_TO_CODES = {
  'اسم': ['noun'], 'فعل': ['verb'], 'صفة': ['adjective'],
  'علم': ['proper-noun'], 'مكان': ['place-adverb'],
  'اسم وصفة': ['noun', 'adjective'],
  'N': ['noun'], 'V': ['verb'], 'ADJ': ['adjective'],
  'PN': ['proper-noun'], 'LOC': ['place-adverb'], 'T': ['time-adverb'],
  'INTG': ['interrogative'], 'IMPN': ['imperative-noun'],
};
const MORPH_TAG_TO_CODE = {};
for (const [code, def] of Object.entries(POS_TAXONOMY)) {
  for (const tag of def.sourceTags) {
    if (/^[A-Z]+$/.test(tag)) MORPH_TAG_TO_CODE[tag] = code;
  }
}
const VERIFIED_TYPE_TO_CODE = {
  'فعل ماضٍ': 'past-verb', 'فعل مضارع': 'present-verb', 'اسم': 'noun',
  'اسم فاعل': 'active-participle', 'مصدر': 'verbal-noun',
  'اسم مكان': 'place-noun', 'اسم مفعول': 'passive-participle',
  'صفة مشبّهة': 'resembling-adjective', 'صيغة مبالغة': 'intensive-form',
  'جمع': 'plural', 'اسم آلة': 'instrument-noun', 'اسم مرّة': 'instance-noun',
};

const unmappedLegacy = new Set();
function legacyPosToCodes(legacy) {
  const codes = [];
  for (const assertion of String(legacy || '').split(' · ')) {
    for (const token of assertion.split('/')) {
      const t = token.trim();
      if (!t) continue;
      const mapped = LEGACY_TOKEN_TO_CODES[t];
      if (!mapped) { unmappedLegacy.add(t); continue; }
      for (const c of mapped) if (!codes.includes(c)) codes.push(c);
    }
  }
  return codes;
}

// — تحويل lemma باكوالتر → عربي: نفس منطق build-derivatives.mjs
// حرفيًا (جدول المستخدم مع تصحيح & = ؤ الموثّق هناك) —
const BUCKWALTER = {
  "'": 'ء', '|': 'آ', '>': 'أ', '&': 'ؤ', '<': 'إ', '}': 'ئ',
  A: 'ا', b: 'ب', p: 'ة', t: 'ت', v: 'ث', j: 'ج', H: 'ح', x: 'خ',
  d: 'د', '*': 'ذ', r: 'ر', z: 'ز', s: 'س', '$': 'ش', S: 'ص',
  D: 'ض', T: 'ط', Z: 'ظ', E: 'ع', g: 'غ', f: 'ف', q: 'ق',
  k: 'ك', l: 'ل', m: 'م', n: 'ن', h: 'ه', w: 'و', Y: 'ى',
  y: 'ي', '`': 'ا', '{': 'ٱ',
};
const DROP_VOWELS = new Set(['a', 'u', 'i', 'o', '~', 'F', 'N', 'K']);
const BACK_SKIP = new Set(['~', '_', '^', '`']);
const FWD_SKIP = new Set(['a', 'u', 'i', 'o', '~', 'F', 'N', 'K', '_', '^']);
const STRIP11 = new Set(['ً', 'ٌ', 'ٍ', 'َ', 'ُ', 'ِ', 'ْ', 'ّ', 'ٓ', 'ٰ', 'ـ']);
function convertLemma(lemma) {
  let out = '';
  const L = lemma.length;
  let i = 0;
  const isLetter = (ch) => Object.prototype.hasOwnProperty.call(BUCKWALTER, ch);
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
    if (DROP_VOWELS.has(ch) || ch === '_') { i++; continue; }
    if (ch === '`') {
      const nx = lemma[i + 1];
      if (nx === '^') { i += 2; continue; }
      if (nx === '#') { i += 1; continue; }
      out += 'ا'; i++; continue;
    }
    if (ch === '^') {
      if (lemma[i - 1] === 'A') {
        const nx = lemma[i + 1];
        if (nx === undefined || nx === '}' || nx === "'") { i++; continue; }
        if (isLetter(nx)) { out = out.slice(0, -1) + 'آ'; i++; continue; }
        i++; continue;
      }
      i++; continue;
    }
    if (ch === '#') {
      const { first, letter } = lookBack(i);
      if (first === 'i' || letter === 'y') { out += 'ئ'; i++; continue; }
      let k = i + 1;
      while (k < L && FWD_SKIP.has(lemma[k])) k++;
      const nextLetter = k < L ? lemma[k] : null;
      if (nextLetter === 'A') { out += 'آ'; i = k + 1; continue; }
      let m = i + 1;
      let firstVowel = null;
      while (m < L && (DROP_VOWELS.has(lemma[m]) || lemma[m] === '_')) {
        if (firstVowel === null && 'auio'.includes(lemma[m])) firstVowel = lemma[m];
        m++;
      }
      const follLetter = m < L ? lemma[m] : null;
      if (firstVowel === 'u') { out += 'ؤ'; i++; continue; }
      if (follLetter === 'w') { out += 'ؤ'; i++; continue; }
      out += 'أ'; i++; continue;
    }
    if (ch === "'") {
      let k = i + 1;
      while (k < L && 'auio'.includes(lemma[k])) k++;
      if (lemma[k] === 'A') { out += 'آ'; i = k + 1; continue; }
      out += 'ء'; i++; continue;
    }
    if (isLetter(ch)) { out += BUCKWALTER[ch]; i++; continue; }
    return { bad: ch };
  }
  out = [...out].filter((c) => !STRIP11.has(c)).join('');
  out = out.replace(/ٱ/g, 'ا');
  return { word: out };
}

function parseCsv(text) {
  const rows = [];
  let row = [], field = '', inQuotes = false;
  const src = text.replace(/^﻿/, '');
  for (let i = 0; i < src.length; i++) {
    const ch = src[i];
    if (inQuotes) {
      if (ch === '"') {
        if (src[i + 1] === '"') { field += '"'; i++; } else inQuotes = false;
      } else field += ch;
    } else if (ch === '"') inQuotes = true;
    else if (ch === ',') { row.push(field); field = ''; }
    else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && src[i + 1] === '\n') i++;
      row.push(field); field = ''; rows.push(row); row = [];
    } else field += ch;
  }
  if (field !== '' || row.length) { row.push(field); rows.push(row); }
  return rows;
}

const verseNum = (ref) => { const p = String(ref).split(':'); return (+p[0]) * 1000 + (+p[1]); };

// — قراءة المصادر —
const roots = readJson(join(dataDir, 'roots.json'));
const wordIndex = readJson(join(dataDir, 'word-index.json'));
const quran = readJson(join(dataDir, 'quran.json'));
const rootSet = new Set(roots.map((r) => r.letters.join('-')));

// باكوالتر جذر ← بشرطة (من root-frequencies.csv، نفس build-word-index)
const rfRows = parseCsv(readFileSync(join(dataDir, 'raw', 'root-frequencies.csv'), 'utf8'));
const rfH = rfRows[0] || [];
const bwToHyph = new Map();
for (let i = 1; i < rfRows.length; i++) {
  const bw = (rfRows[i][rfH.indexOf('root')] || '').trim();
  const ar = (rfRows[i][rfH.indexOf('arabic')] || '').trim();
  if (bw && ar) bwToHyph.set(bw, ar.split(/\s+/).filter(Boolean).join('-'));
}

// — سجلات اللمّات من المشتقات —
const lemmaRecords = new Map(); // id -> record
const lemmaByRootWord = new Map(); // root|word -> id
for (const f of readdirSync(join(dataDir, 'derivatives')).sort()) {
  if (f === 'index.json') continue;
  for (const entry of readJson(join(dataDir, 'derivatives', f))) {
    for (const l of entry.lemmas) {
      const id = `lemma:${entry.root}:${l.word}`;
      if (lemmaRecords.has(id)) throw new Error(`لمّة مكررة بالمعرّف نفسه: ${id}`);
      const codes = legacyPosToCodes(l.pos);
      lemmaRecords.set(id, {
        id, entityType: 'lemma', schemaVersion: 1, layer: 'structured',
        citationForm: l.word, originalForm: l.word,
        normalizedForm: analyzerNormalize(l.word), vocalizedForm: null,
        lemma: l.word, root: entry.root,
        pattern: l.pattern || null,
        posLegacy: l.pos, posCodes: codes,
        morphology: { pattern: l.pattern || null, posCodes: codes, segmentation: null, features: null, method: 'legacy-import' },
        sense: null, meaning: null,
        source: ['SRC-QURAN-CORPUS-DD'],
        evidence: { firstVerse: l.firstVerse },
        frequency: l.count, context: { firstVerse: l.firstVerse },
        historicalPeriod: null, register: null,
        lexicalClass: 'derived', attestation: 'quran-corpus',
        status: 'active',
        verification: { status: 'legacy-import', method: 'legacy-import', reviewer: null },
        provenance: [{ sourceId: 'SRC-QURAN-CORPUS-DD', status: 'partial', note: 'لمّة مدوّنة قرآنية مدمجة من lemma-frequencies؛ الطبعة/الموضع لكل سجل غير مسجلين' }],
      });
      lemmaByRootWord.set(entry.root + '|' + l.word, id);
    }
  }
}
const derivativeLemmaCount = lemmaRecords.size;

// — صيغ الجذور الموثّقة اليدوية: إثراء المتداخل وإضافة الباقي —
let verifiedEnriched = 0, verifiedAdded = 0;
for (const r of roots) {
  const hyph = r.letters.join('-');
  for (const f of (r.forms || [])) {
    const bare = literalSpelling(f.word);
    const existingId = lemmaByRootWord.get(hyph + '|' + bare);
    const typeCode = VERIFIED_TYPE_TO_CODE[f.type] || null;
    if (existingId) {
      const rec = lemmaRecords.get(existingId);
      rec.vocalizedForm = f.word;
      rec.meaning = f.meaning;
      rec.verifiedType = f.type;
      if (typeCode && !rec.posCodes.includes(typeCode)) rec.posCodes.push(typeCode);
      if (!rec.source.includes('SRC-PROJECT-ORIGINAL')) rec.source.push('SRC-PROJECT-ORIGINAL');
      rec.provenance.push({ sourceId: 'SRC-PROJECT-ORIGINAL', status: 'partial', note: 'صيغة يدوية مشكولة بمعنى ونوع من محتوى الجذور الموثّقة' });
      verifiedEnriched++;
    } else {
      const id = `lemma:${hyph}:${bare}`;
      if (lemmaRecords.has(id)) throw new Error(`لمّة موثّقة مكررة: ${id}`);
      const codes = typeCode ? [typeCode] : [];
      lemmaRecords.set(id, {
        id, entityType: 'lemma', schemaVersion: 1, layer: 'structured',
        citationForm: bare, originalForm: bare,
        normalizedForm: analyzerNormalize(bare), vocalizedForm: f.word,
        lemma: bare, root: hyph,
        pattern: f.pattern || null,
        posLegacy: f.type, posCodes: codes,
        morphology: { pattern: f.pattern || null, posCodes: codes, segmentation: null, features: null, method: 'human-review' },
        sense: null, meaning: f.meaning,
        source: ['SRC-PROJECT-ORIGINAL'],
        evidence: null, frequency: null, context: null,
        historicalPeriod: null, register: null,
        lexicalClass: 'derived', attestation: 'hand-written',
        status: 'active',
        verification: { status: 'verified', method: 'human-review', reviewer: null },
        provenance: [{ sourceId: 'SRC-PROJECT-ORIGINAL', status: 'partial', note: 'صيغة يدوية من محتوى الجذور الموثّقة العشرة؛ ورودها القرآني كلمّة غير مُدّعى' }],
      });
      lemmaByRootWord.set(hyph + '|' + bare, id);
      verifiedAdded++;
    }
  }
}

// — توكنات المدوّنة: تجميع لكل صيغة مطبّعة (ربط اللمّة وقسم الكلام) —
const morphByForm = new Map(); // normalizedForm -> {lemmaVotes: Map(id->n), rootVotes: Map, posVotes: Map(tag->n), tokens}
let morphTokens = 0, morphLemmaLinked = 0, morphLemmaUnmatched = 0, morphLemmaBad = 0;
const morphDir = join(dataDir, 'raw', 'morphology');
for (const f of readdirSync(morphDir).sort()) {
  const m = readJson(join(morphDir, f));
  for (const toks of Object.values(m)) {
    for (const t of toks) {
      morphTokens++;
      const key = analyzerNormalize(t.ar);
      if (!key) continue;
      let agg = morphByForm.get(key);
      if (!agg) { agg = { lemmaVotes: new Map(), rootVotes: new Map(), posVotes: new Map(), tokens: 0 }; morphByForm.set(key, agg); }
      agg.tokens++;
      agg.posVotes.set(t.pos, (agg.posVotes.get(t.pos) || 0) + 1);
      const hyph = t.root ? bwToHyph.get(t.root) : null;
      if (hyph) agg.rootVotes.set(hyph, (agg.rootVotes.get(hyph) || 0) + 1);
      if (t.lemma && hyph) {
        const conv = convertLemma(t.lemma);
        if (conv.bad !== undefined) { morphLemmaBad++; continue; }
        const lid = lemmaByRootWord.get(hyph + '|' + conv.word);
        if (lid) { agg.lemmaVotes.set(lid, (agg.lemmaVotes.get(lid) || 0) + 1); morphLemmaLinked++; }
        else morphLemmaUnmatched++;
      }
    }
  }
}

// — توكنات المصحف: إثبات الصيغ وعدّها وآياتها (النص حرفي) —
const corpusByForm = new Map(); // normalizedForm -> {count, refs:Set, firstLit, firstOrig, firstRef}
let corpusTokens = 0;
for (const [ref, text] of Object.entries(quran.verses)) {
  for (const tok of text.split(/\s+/).filter(Boolean)) {
    const key = analyzerNormalize(tok);
    if (!key) continue;
    corpusTokens++;
    let agg = corpusByForm.get(key);
    if (!agg) {
      agg = { count: 0, refs: new Set(), firstLit: literalSpelling(tok), firstOrig: tok, firstRef: ref };
      corpusByForm.set(key, agg);
    }
    agg.count++;
    agg.refs.add(ref);
    if (verseNum(ref) < verseNum(agg.firstRef)) { agg.firstRef = ref; agg.firstLit = literalSpelling(tok); agg.firstOrig = tok; }
  }
}

const PARTICLE_CODES = new Set(['preposition', 'negation', 'prohibition', 'accusative-particle',
  'conditional', 'conjunction', 'subordinating', 'restriction', 'certainty', 'exhortation',
  'surprise', 'inceptive', 'amendment', 'retraction', 'detail', 'answer', 'aversion',
  'future', 'explanation-exp', 'interpretation-int', 'supplemental', 'interrogative']);
const majority = (votes) => {
  let best = null, bestN = -1;
  for (const [k, n] of [...votes.entries()].sort((a, b) => String(a[0]).localeCompare(String(b[0])))) {
    if (n > bestN) { best = k; bestN = n; }
  }
  return best;
};

// — سجلات صيغ الكلمات: اتحاد صيغ المصحف ومفاتيح فهرس الكلمات —
const formKeys = new Set([...corpusByForm.keys(), ...Object.keys(wordIndex)]);
const formRecords = new Map();
let formsCorpus = 0, formsWordIndexOnly = 0, formsWithRoot = 0, formsRootWordIndex = 0,
  formsRootMorphology = 0, formsLemmaLinked = 0, formsLemmaAmbiguous = 0;
const classCounts = {};
for (const key of [...formKeys].sort()) {
  const corpus = corpusByForm.get(key) || null;
  const morph = morphByForm.get(key) || null;
  if (corpus) formsCorpus++; else formsWordIndexOnly++;

  let root = null, rootSource = null;
  if (wordIndex[key] && rootSet.has(wordIndex[key])) { root = wordIndex[key]; rootSource = 'word-index'; formsRootWordIndex++; }
  else if (morph && morph.rootVotes.size) {
    const maj = majority(morph.rootVotes);
    if (maj && rootSet.has(maj)) { root = maj; rootSource = 'morphology-majority'; formsRootMorphology++; }
  }
  if (root) formsWithRoot++;

  const lemmaLinks = morph
    ? [...morph.lemmaVotes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([lemmaId, tokens]) => ({ lemmaId, tokens }))
    : [];
  const primaryLemmaId = lemmaLinks.length ? lemmaLinks[0].lemmaId : null;
  if (primaryLemmaId) formsLemmaLinked++;
  if (lemmaLinks.length > 1) formsLemmaAmbiguous++;
  const primaryLemma = primaryLemmaId ? lemmaRecords.get(primaryLemmaId) : null;

  const posAssertions = morph
    ? [...morph.posVotes.entries()].sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
        .map(([tag, tokens]) => ({ code: MORPH_TAG_TO_CODE[tag] || null, sourceTag: tag, tokens }))
    : [];
  const posCodes = [...new Set(posAssertions.map((p) => p.code).filter(Boolean))];
  const majorityPosCode = posAssertions.length ? posAssertions[0].code : null;

  let lexicalClass;
  if (root) lexicalClass = 'derived';
  else if (majorityPosCode === 'pronoun' || majorityPosCode === 'relative-pronoun' || majorityPosCode === 'demonstrative') lexicalClass = 'pronoun';
  else if (majorityPosCode === 'proper-noun') lexicalClass = 'proper-name';
  else if (majorityPosCode && PARTICLE_CODES.has(majorityPosCode)) lexicalClass = 'particle';
  else lexicalClass = 'unknown';
  classCounts[lexicalClass] = (classCounts[lexicalClass] || 0) + 1;

  const sources = [];
  if (corpus) sources.push('SRC-QURAN-TEXT-SIMPLE');
  if (morph || wordIndex[key]) sources.push('SRC-QURAN-CORPUS-DD');
  const refs = corpus ? [...corpus.refs].sort((a, b) => verseNum(a) - verseNum(b)) : null;

  formRecords.set(key, {
    id: `form:${key}`, entityType: 'word-form', schemaVersion: 1, layer: 'structured',
    originalForm: corpus ? corpus.firstLit : null,
    normalizedForm: key,
    vocalizedForm: corpus ? corpus.firstOrig : null,
    lemmaId: primaryLemmaId,
    lemma: primaryLemma ? primaryLemma.citationForm : null,
    lemmaLinks,
    root, rootSource,
    pattern: primaryLemma ? primaryLemma.pattern : null,
    posCodes, posAssertions,
    morphology: {
      pattern: primaryLemma ? primaryLemma.pattern : null,
      posCodes, segmentation: null, features: null,
      method: morph ? 'legacy-import' : null,
    },
    sense: null, meaning: null,
    source: sources,
    evidence: corpus ? {
      firstVerse: corpus.firstRef, verseCount: refs.length,
      verses: refs.slice(0, 50), versesTruncated: refs.length > 50,
    } : null,
    frequency: corpus ? corpus.count : null,
    context: corpus ? { firstVerse: corpus.firstRef } : null,
    historicalPeriod: null, register: null,
    lexicalClass,
    attestation: corpus ? 'quran-corpus' : 'word-index-only',
    status: 'active',
    verification: { status: 'legacy-import', method: 'legacy-import', reviewer: null },
    provenance: sources.map((sourceId) => ({ sourceId, status: 'partial' })),
  });
}

// — فئة المعرّب/الدخيل: قائمة كشف مرشحين بأدلة، صفر تأكيد آلي —
const ARABIZED_MARKER = /(معرّب|معرب|دخيل|أعجمي|أعجمية)/;
const arabizedCandidates = [];
let excerptsScanned = 0;
for (const f of readdirSync(join(dataDir, 'lexicons')).sort()) {
  if (f === 'index.json') continue;
  for (const entry of readJson(join(dataDir, 'lexicons', f))) {
    for (const ex of entry.excerpts) {
      excerptsScanned++;
      const m = ARABIZED_MARKER.exec(ex.text);
      if (!m) continue;
      const start = Math.max(0, m.index - 60);
      arabizedCandidates.push({
        id: `arabized-candidate:${arabizedCandidates.length + 1}`,
        rootContext: entry.root, book: ex.book, marker: m[1],
        evidenceSnippet: ex.text.slice(start, m.index + m[1].length + 60),
        sourceId: 'SRC-LEXICON-DATASET-HF',
        status: 'candidate', classification: null,
        note: 'العلامة داخل نص مقتطف معجمي وتنسب عادة إلى كلمة بعينها داخل المدخل؛ استخراج الكلمة آليًا غير مؤكد، فلا تأكيد قبل مراجعة بشرية',
      });
    }
  }
}
const arabized = {
  schema: {
    entityType: 'arabized-word', schemaVersion: 1,
    description: 'فئة المعرّب والدخيل (معيار التغطية §11): كلمات أصلها غير عربي دخلت العربية. السجل المؤكد جذره null دائمًا ولا يُفرض على جذر عربي، ويُبحث عنه ككلمة بلا ادعاء جذر.',
    fields: {
      id: 'arabized:<الكلمة>', word: 'الكلمة المعرّبة كما في المصدر',
      normalizedForm: 'صيغة مطبّعة للبحث', root: 'null دائمًا',
      classification: 'arabized | loanword', originLanguage: 'لغة الأصل كما يذكرها المصدر أو null',
      meaning: 'المعنى من المصدر أو null', source: 'معرفات مصادر سجل Phase 5',
      evidence: 'نص الدليل من المصدر', status: 'candidate | confirmed',
    },
    confirmationRule: 'لا يصبح مرشح سجلًا مؤكدًا إلا بمراجعة بشرية تنسب العلامة إلى كلمة بعينها في مصدر مسجل؛ الاستخراج الآلي من نص المقتطف وحده لا يؤكد شيئًا.',
  },
  confirmed: [],
  candidates: arabizedCandidates,
  meta: {
    excerptsScanned, candidateCount: arabizedCandidates.length,
    candidateRoots: new Set(arabizedCandidates.map((c) => c.rootContext)).size,
    confirmedCount: 0,
  },
};

// — اكتمال الحقول (حقول المطالبة الستة عشر) —
const FIELDS = ['originalForm', 'normalizedForm', 'vocalizedForm', 'lemma', 'root',
  'pattern', 'pos', 'morphology', 'sense', 'meaning', 'source', 'evidence',
  'frequency', 'context', 'historicalPeriod', 'register'];
function fieldPresent(rec, field) {
  if (field === 'pos') return (rec.posCodes && rec.posCodes.length > 0);
  if (field === 'lemma') return !!(rec.lemmaId || rec.lemma);
  if (field === 'morphology') return !!(rec.morphology && (rec.morphology.pattern || (rec.morphology.posCodes || []).length));
  if (field === 'source') return Array.isArray(rec.source) && rec.source.length > 0;
  const v = rec[field];
  return v !== null && v !== undefined && v !== '';
}
function completeness(records) {
  const out = {};
  for (const f of FIELDS) {
    const n = records.filter((r) => fieldPresent(r, f)).length;
    out[f] = { present: n, total: records.length, pct: records.length ? +(100 * n / records.length).toFixed(2) : 0 };
  }
  return out;
}
const lemmaList = [...lemmaRecords.values()].sort((a, b) => a.id.localeCompare(b.id, 'ar'));
const formList = [...formRecords.values()].sort((a, b) => a.id.localeCompare(b.id, 'ar'));

// — كتابة المخرجات مشظّاة —
mkdirSync(join(outDir, 'lemmas'), { recursive: true });
mkdirSync(join(outDir, 'forms'), { recursive: true });
function writeShards(records, subdir, letterOf) {
  const shards = new Map();
  for (const r of records) {
    const letter = letterOf(r);
    if (!shards.has(letter)) shards.set(letter, []);
    shards.get(letter).push(r);
  }
  const meta = {};
  for (const letter of [...shards.keys()].sort()) {
    const body = JSON.stringify({ letter, count: shards.get(letter).length, records: shards.get(letter) });
    writeFileSync(join(outDir, subdir, letter + '.json'), body, 'utf8');
    meta[letter] = { count: shards.get(letter).length, bytes: Buffer.byteLength(body), sha256: sha256(body) };
  }
  return meta;
}
const lemmaShards = writeShards(lemmaList, 'lemmas', (r) => r.root.split('-')[0]);
const formShards = writeShards(formList, 'forms', (r) => r.normalizedForm.slice(0, 2));
writeFileSync(join(outDir, 'arabized.json'), JSON.stringify(arabized, null, 1), 'utf8');

// جدول تحويل القيم القديمة الكامل (المقيس من البيانات)
const legacyValues = {};
for (const f of readdirSync(join(dataDir, 'derivatives')).sort()) {
  if (f === 'index.json') continue;
  for (const entry of readJson(join(dataDir, 'derivatives', f))) {
    for (const l of entry.lemmas) legacyValues[l.pos] = (legacyValues[l.pos] || 0) + 1;
  }
}
const legacyPosMapping = Object.entries(legacyValues)
  .sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))
  .map(([legacy, count]) => ({ legacy, count, codes: legacyPosToCodes(legacy) }));

const index = {
  meta: {
    phase: 9, name: 'LEXICAL DATABASE', schemaVersion: 1,
    builtAt: new Date().toISOString(),
    lemmas: lemmaList.length, derivativeLemmas: derivativeLemmaCount,
    verifiedEnriched, verifiedAdded,
    forms: formList.length, formsCorpus, formsWordIndexOnly,
    formsWithRoot, formsRootWordIndex, formsRootMorphology,
    formsLemmaLinked, formsLemmaAmbiguous,
    corpusTokens, morphologyTokens: morphTokens,
    morphologyLemmaLinked: morphLemmaLinked,
    morphologyLemmaUnmatched: morphLemmaUnmatched,
    morphologyLemmaBad: morphLemmaBad,
    classCounts,
    arabized: arabized.meta,
    unmappedLegacyPosTokens: [...unmappedLegacy].sort(),
    sources: ['SRC-QURAN-TEXT-SIMPLE', 'SRC-QURAN-CORPUS-DD', 'SRC-LEXICON-DATASET-HF', 'SRC-PROJECT-ORIGINAL'],
    frequencyMethod: 'عدّ توكنات آيات data/quran.json المطابقة للصيغة بعد تطبيع المحلل؛ سطر عدّ صفحة الكلمة يستخدم تطبيع الجملة فيختلف في 11 مفتاحًا مدمجًا (ؤ/ئ) فقط',
    provenanceNotes: {
      'SRC-QURAN-TEXT-SIMPLE': 'صيغة مثبتة في توكنات آيات المصحف؛ النص حرفي والتطبيع للمفتاح فقط',
      'SRC-QURAN-CORPUS-DD': 'إسناد جذر/لمّة/قسم كلام من مدوّنة التحليل القرآنية؛ الطبعة والموضع لكل سجل غير مسجلين',
      'SRC-LEXICON-DATASET-HF': 'مقتطفات معاجم من مجموعة GPL-3.0؛ الطبعة لكل كتاب غير معروفة',
      'SRC-PROJECT-ORIGINAL': 'محتوى أصلي للمشروع (صيغ الجذور الموثّقة العشرة اليدوية)',
    },
    shardRule: 'اللمّات بحرف الجذر الأول؛ الصيغ بأول حرفين للصيغة المطبّعة',
    evidenceVersesCap: 'evidence.verses أول 50 آية كحد أقصى مع versesTruncated وverseCount الكلي؛ القائمة الكاملة تُشتق من data/quran.json',
  },
  posTaxonomy: POS_TAXONOMY,
  legacyPosMapping,
  fieldCompleteness: { lemmas: completeness(lemmaList), forms: completeness(formList) },
  shards: { lemmas: lemmaShards, forms: formShards },
};
writeFileSync(join(outDir, 'index.json'), JSON.stringify(index, null, 1), 'utf8');

console.log(`لمّات: ${lemmaList.length} (مشتقات ${derivativeLemmaCount} + موثّقة مضافة ${verifiedAdded}، إثراء ${verifiedEnriched})`);
console.log(`صيغ: ${formList.length} (مصحف ${formsCorpus} + فهرس فقط ${formsWordIndexOnly}) — بجذر ${formsWithRoot} (فهرس ${formsRootWordIndex} + مدوّنة ${formsRootMorphology}) — بلمّة ${formsLemmaLinked} (متعددة اللمّات ${formsLemmaAmbiguous})`);
console.log(`توكنات: مصحف ${corpusTokens}، مدوّنة ${morphTokens} (ربط لمّة ${morphLemmaLinked}، بلا مقابل ${morphLemmaUnmatched}، تحويل فاشل ${morphLemmaBad})`);
console.log(`تصنيفات: ${JSON.stringify(classCounts)}`);
console.log(`معرّب: مقتطفات ممسوحة ${excerptsScanned}، مرشحون ${arabizedCandidates.length}، مؤكدون 0`);
console.log(`قيم pos قديمة غير محوّلة: ${unmappedLegacy.size ? [...unmappedLegacy].join('، ') : 'لا شيء'}`);
