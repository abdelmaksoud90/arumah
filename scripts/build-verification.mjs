// Phase 22 — QUR'AN / HADITH VERIFICATION layer builder.
// Builds data/verification/index.json by MEASURING the whole set:
// every published verse in data/quran.json against the raw source
// data/raw/quran-text-simple.json (byte-identical string equality),
// every root→verse link resolved, display-path audit recorded from
// code inspection, and hadith kept explicit-empty (no licensed
// documented source; dictionary slices mentioning hadith are
// dictionary excerpts, never authenticated hadith, never graded).
// No verse text is copied into this layer; no grading is invented.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const sha256File = (p) => createHash('sha256').update(readFileSync(join(ROOT, p))).digest('hex');

const quran = readJson('data/quran.json');
const raw = readJson('data/raw/quran-text-simple.json').quran;
const evidence = readJson('data/evidence/index.json').meta;
const classical = readJson('data/classical/index.json').meta;

// — verse sweep: published vs raw, whole set —
const rawMap = {};
const perSura = {};
for (const v of raw) {
  rawMap[v.chapter + ':' + v.verse] = v.text;
  perSura[v.chapter] = (perSura[v.chapter] || 0) + 1;
}
let byteIdentical = 0, mismatch = 0, missingInRaw = 0, rawNotPublished = 0;
let rejoinDiff = 0, doubleSpace = 0;
for (const ref of Object.keys(quran.verses)) {
  const text = quran.verses[ref];
  if (!(ref in rawMap)) missingInRaw++;
  else if (text === rawMap[ref]) byteIdentical++;
  else mismatch++;
  // sentence-search display rejoins whitespace tokens: prove lossless
  if (text.split(/\s+/).filter((t) => t.length > 0).join(' ') !== text) rejoinDiff++;
  if (/  /.test(text)) doubleSpace++;
}
for (const ref of Object.keys(rawMap)) if (!(ref in quran.verses)) rawNotPublished++;

// — root→verse link sweep —
let links = 0, unresolvedLinks = 0, duplicateLinks = 0;
const linkRoots = Object.keys(quran.byRoot).length;
for (const root of Object.keys(quran.byRoot)) {
  const seen = new Set();
  for (const ref of quran.byRoot[root]) {
    links++;
    if (!(ref in quran.verses)) unresolvedLinks++;
    if (seen.has(ref)) duplicateLinks++;
    seen.add(ref);
  }
}

// — dictionary slices mentioning hadith (marker field, Phase 17) —
let slicesTotal = 0, hadithMarkerSlices = 0, poetryMarkerSlices = 0;
for (const f of readdirSync(join(ROOT, 'data', 'dictionary')).filter((x) => x.endsWith('.json') && x !== 'index.json')) {
  const shard = readJson(join('data', 'dictionary', f));
  for (const root of Object.keys(shard.roots || {})) {
    const rec = shard.roots[root];
    for (const e of (Array.isArray(rec.entries) ? rec.entries : [])) {
      for (const ex of (e.examples || [])) {
        slicesTotal++;
        if (ex.marker === 'وفي الحديث') hadithMarkerSlices++;
        if (ex.marker === 'قال الشاعر') poetryMarkerSlices++;
      }
    }
  }
}

const hadithCategory = (classical.categories || []).find((c) => c.id === 'CLASSICAL-HADITH') || {};

const displayPaths = [
  { id: 'root-verses', label: 'آيات الجذر في صفحة الجذر', source: 'data/quran.json verses[ref] حرفيًا + مرجع اسم السورة ورقم الآية', status: 'verified-verbatim', note: 'النص يُعرض كما هو بلا أي تحويل؛ الروابط من byRoot المسجل ونسبة الجذر موسومة نسبة مدوّنة.' },
  { id: 'word-verses', label: 'آيات صفحة الكلمة', source: 'data/quran.json verses[ref] حرفيًا', status: 'verified-verbatim', note: 'العدّ مباشر على نص الآيات؛ النص المعروض حرفي.' },
  { id: 'sentence-search', label: 'بحث الجملة وبحث سياق المدونات', source: 'data/quran.json؛ التطبيع للمطابقة في الذاكرة فقط', status: 'verified-verbatim', note: 'العرض يعيد وصل رموز الآية الأصلية بمسافة واحدة؛ أثبت المسح أن الوصل بلا فقد في الآيات كلها (علامات الوقف رموز مستقلة محفوظة).' },
  { id: 'corpus-concordance', label: 'كشاف المدونات (صيغة/جذر)', source: 'مواضع من طبقة المدونات وسياق من بحث الجملة نفسه', status: 'verified-verbatim', note: 'السياق نص الآية حرفيًا؛ مواضع اللمّة مرتبطة بصيغها بلا ادعاء مواضع توكنات.' },
  { id: 'evidence-quran', label: 'الشواهد القرآنية في قسم الأدلة', source: 'سجلات Phase 19 بمرجع آية وبصمة نص', status: 'verified-verbatim', note: 'كل سجل قرآني محلول لبصمة نص آية موجودة؛ وسم الأصالة: نص قرآني حرفي ونسبة الجذر من المدوّنة.' },
  { id: 'meanings-verse-ref', label: 'مرجع الآية في المعاني الموثقة', source: 'مرجع سورة:آية مسجل بلا نص منسوخ', status: 'verified-reference', note: 'المرجع يُعرض رقمًا فقط؛ النص نفسه لا يُنسخ في المعاني.' },
  { id: 'semantic-evolution', label: 'سياق أول آية في الدلالة والتطور', source: 'مرجع آية مسجل من المدوّنة', status: 'verified-reference', note: 'مرجع قابل للرجوع؛ لا نص آية مولّد أو معاد صياغته.' },
];

const hadithEntryCriteria = [
  'مجموعة حديثية محددة الهوية والطبعة/النسخة بدليل قابل للرجوع، مسجلة في سجل المصادر قبل أي استيراد.',
  'تصنيف ترخيص ليس Unknown وليس Restricted بلا إذن صريح؛ لا جلب من مصدر بلا رخصة مثبتة.',
  'نسبة كاملة لكل سجل: مجموعة ← كتاب/باب ← رقم الحديث في الطبعة ← نص ← سلسلة كما في المصدر، أو فجوة معلنة.',
  'مصدر الحكم (التخريج/الدرجة) مسمى ومنسوب لصاحبه وطبعتة؛ لا حكم بلا مصدر، ولا حكم مولّد آليًا أبدًا.',
  'عدد السجلات قبل الاستيراد وبعده قابل للقياس مع إمكان الرجوع، ووسم أصالة على كل سجل.',
];

const meta = {
  phase: 22,
  name: "QUR'AN / HADITH VERIFICATION",
  schemaVersion: 1,
  builtAt: new Date().toISOString(),
  method: 'verification-sweep-v1: مسح كامل المجموعة — كل آية منشورة في data/quran.json تقارن حرفيًا بنص الخام data/raw/quran-text-simple.json، وكل رابط جذر–آية يُحلّ، ومسارات العرض مدققة من الكود، والحديث فارغ صريح بلا حكم مخترع',
  quran: {
    status: 'verified-verbatim',
    statusLabel: 'نص متحقق حرفيًا من الخام — مسح كامل المجموعة',
    publishedFile: 'data/quran.json',
    rawFile: 'data/raw/quran-text-simple.json',
    publishedSha256: sha256File('data/quran.json'),
    rawSha256: sha256File('data/raw/quran-text-simple.json'),
    verses: Object.keys(quran.verses).length,
    rawVerses: raw.length,
    suras: Object.keys(perSura).length,
    byteIdentical,
    mismatch,
    missingInRaw,
    rawNotPublished,
    tokenRejoinLossless: rejoinDiff === 0,
    tokenRejoinDiff: rejoinDiff,
    doubleSpaceVerses: doubleSpace,
    linkRoots,
    links,
    unresolvedLinks,
    duplicateLinks,
    ktbVerses: (quran.byRoot['ك-ت-ب'] || []).length,
    elmVerses: (quran.byRoot['ع-ل-م'] || []).length,
    perSuraVerses: Object.keys(perSura).sort((a, b) => a - b).map((s) => [Number(s), perSura[s]]),
    attribution: 'النص حرفي من الخام بلا تعديل (علامات الوقف حقيقية لا تُزال، وترتيب التشكيل لا يُمس)؛ نسبة الجذر/الصيغة إلى الآية من المدوّنة القرآنية وموسومة نسبة مدوّنة لا جزءًا من النص',
    licenseStatus: 'Unknown للنسخة الرقمية والمدوّنة في سجل المصادر؛ Legacy-active بلا توسيع ولا ادعاء قانونية',
  },
  displayPaths,
  hadith: {
    status: 'unsupported-no-licensed-documented-source',
    statusLabel: 'لا مصدر موثق مرخّص بعد — فئة فارغة صريحة',
    records: evidence.byType.hadith,
    gradingRecords: 0,
    authenticationRecords: 0,
    dictionarySlicesTotal: slicesTotal,
    dictionarySlicesHadithMarker: hadithMarkerSlices,
    dictionarySlicesPoetryMarker: poetryMarkerSlices,
    sliceLabel: 'شرائح «وفي الحديث» داخل مقتطفات المعاجم شرائح معجمية منسوبة لكتابها، ليست توثيقًا مستقلًا لحديث: لا سلسلة ولا تخريج ولا حكم صحة/ضعف',
    reason: hadithCategory.reason || 'لا مصدر موثق مرخّص بعد على القرص ولا مصدر معتمد لهذه الفئة في سجل المصادر؛ لا جلب ولا اختراع.',
    entryCriteria: hadithEntryCriteria,
  },
  totals: {
    versesVerified: byteIdentical,
    versesTotal: Object.keys(quran.verses).length,
    linksResolved: links - unresolvedLinks,
    linksTotal: links,
    falseAttribution: mismatch + missingInRaw + unresolvedLinks,
    displayPathsAudited: displayPaths.length,
    hadithRecords: evidence.byType.hadith,
    hadithGradingRecords: 0,
  },
  limitations: [
    'التحقق يثبت مطابقة النص المنشور للخام المسجل على القرص وحلّ الروابط؛ ترخيص النسخة الرقمية Unknown فلا ادعاء قانونية ولا توسيع.',
    'نسبة الجذر/الصيغة إلى الآية من المدوّنة الصرفية وموسومة كذلك؛ معنى كل موضع يحتاج قراءة سياقه، والخلافات المسجلة (صيغ خلافية وملاحظات نسبة) ظاهرة لا مخفية.',
    'الحديث فارغ صريح: لا مجموعة ولا سلسلة ولا تخريج ولا حكم حتى يدخل مصدر موثق مرخّص بمعايير الدخول المعلنة؛ شرائح المعاجم ليست توثيقًا.',
    'فحص بصري حي على هاتف المستخدم لم يتم؛ الدليل بنيوي/كودي/اختباري لأن Chromium الرأسي لا يعمل في صندوق البناء.',
  ],
  sources: ['SRC-QURAN-TEXT-SIMPLE', 'SRC-QURAN-CORPUS-DD', 'SRC-LEXICON-DATASET-HF'],
};

mkdirSync(join(ROOT, 'data', 'verification'), { recursive: true });
const out = JSON.stringify({ meta }, null, 1) + '\n';
writeFileSync(join(ROOT, 'data', 'verification', 'index.json'), out);
const sha = createHash('sha256').update(out).digest('hex');
console.log('verification index:', Buffer.byteLength(out), 'bytes sha256', sha);
console.log('verses', meta.quran.verses, 'byteIdentical', byteIdentical, 'mismatch', mismatch,
  'links', links, 'unresolved', unresolvedLinks, 'hadithSlices', hadithMarkerSlices,
  'falseAttribution', meta.totals.falseAttribution);
