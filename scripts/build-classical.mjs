// Phase 21 — CLASSICAL TEXTS registry builder.
// Builds data/classical/index.json from EXISTING recorded data only:
// corpus registry (Phase 20), dictionary index (Phase 17), evidence
// index (Phase 19), and a measured inventory of data/raw/.
// No text is fetched or invented. Categories without a licensed
// documented source on disk are explicit empties with the entry rule.
// Dictionary excerpts are recorded as excerpts, never as full texts.
import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));

const corpus = readJson('data/corpus/index.json').meta;
const dictionary = readJson('data/dictionary/index.json').meta;
const evidence = readJson('data/evidence/index.json').meta;
const literature = readJson('data/literature/index.json');

const corpusById = {};
for (const c of corpus.registry) corpusById[c.id] = c;

// — measured inventory of data/raw/ (classified, never published) —
const RAW_CLASS = [
  [/^arabic-roots\.(json|parquet)$/, 'lexicon-dataset', 'مجموعة مقتطفات المعاجم الرقمية (SRC-LEXICON-DATASET-HF)'],
  [/^quran-text-simple\.json$/, 'quran-text-used', 'نص المصحف المستعمل حرفيًا (SRC-QURAN-TEXT-SIMPLE)'],
  [/^quran-text\.json$/, 'quran-text-held', 'نص مصحف بديل محفوظ خامًا غير مستعمل (SRC-QURAN-TEXT-ALT)'],
  [/^(root|lemma)-frequencies\.csv$/, 'quran-corpus-exports', 'صادرات المدونة القرآنية (SRC-QURAN-CORPUS-DD)'],
  [/^lisan[345]\.csv$/, 'root-list', 'قائمة جذور lisan345 (SRC-ROOT-LISAN345)'],
];
const inventory = {};
let rawFiles = 0, rawBytes = 0;
function walkRaw(dir, prefix) {
  for (const name of readdirSync(join(ROOT, dir)).sort()) {
    const rel = prefix ? prefix + '/' + name : name;
    const st = statSync(join(ROOT, dir, name));
    if (st.isDirectory()) { walkRaw(join(dir, name), rel); continue; }
    rawFiles++; rawBytes += st.size;
    let cls = 'unclassified', label = 'غير مصنف';
    if (rel.startsWith('morphology/')) { cls = 'quran-morphology'; label = 'ملفات صرف المدونة القرآنية (SRC-QURAN-CORPUS-DD)'; }
    else for (const [re, c, l] of RAW_CLASS) if (re.test(name)) { cls = c; label = l; break; }
    if (!inventory[cls]) inventory[cls] = { class: cls, label, files: 0, bytes: 0 };
    inventory[cls].files++; inventory[cls].bytes += st.size;
  }
}
walkRaw('data/raw', '');
const inventoryList = Object.values(inventory).sort((a, b) => a.class.localeCompare(b.class));

const EMPTY_REASON = 'لا مصدر موثق مرخّص بعد على القرص ولا مصدر معتمد لهذه الفئة في سجل المصادر؛ لا جلب ولا اختراع ولا إعادة تسمية لمقتطفات قائمة بوصفها نصًا كاملًا.';
const ENTRY_RULE = 'تدخل فقط بقاعدة مقام التغطية: هوية المصدر والطبعة موثقة بدليل قابل للرجوع، تصنيف الترخيص ليس Unknown وليس Restricted بلا إذن صريح، نسبة مسجلة مصدر ← طبعة ← موضع ← نص، نطاق استعمال مكتوب، وعدد سجلات قابل للقياس قبل الاستيراد وبعده مع إمكان الرجوع.';

function emptyCategory(id, label, extra) {
  return Object.assign({
    id, label,
    status: 'unsupported-no-licensed-documented-source',
    statusLabel: 'لا مصدر موثق مرخّص بعد — فئة فارغة صريحة',
    fullTexts: 0, documents: 0, tokens: 0,
    texts: [], sourceIds: [],
    licenseStatus: 'لا مصدر موثق مرخّص بعد',
    reason: EMPTY_REASON,
    entryRule: ENTRY_RULE,
  }, extra || {});
}


function literatureCategory(id, label, type) {
  const works = literature.works.filter((w) => w.type === type);
  const records = literature.records.filter((r) => r.type === type);
  return {
    id, label,
    status: 'present-licensed-source',
    statusLabel: 'نصوص منقولة من مراجعات محددة في ويكي مصدر العربية — CC BY-SA 4.0',
    fullTexts: works.filter((w) => !w.completeness.includes('باب واحد')).length,
    documents: records.length,
    tokens: records.reduce((a, r) => a + r.analysis.tokens, 0),
    evidenceRecords: evidence.byType[type],
    texts: works.map((w) => ({
      title: w.title, author: w.author, kind: type,
      fullText: !w.completeness.includes('باب واحد'),
      completeness: w.completeness,
      records: w.records, recordKind: w.recordKind, tokens: w.tokens,
      rootRecordLinks: w.rootRecordLinks, rootsLinked: w.rootsLinked,
      sourceIds: [w.sourceId], sourceUrl: w.sourceUrl,
      revisionId: w.revisionId, revisionTimestamp: w.revisionTimestamp,
      licenseStatus: 'العمل الكلاسيكي الأصلي ملك عام؛ تفريغ ويكي مصدر CC BY-SA 4.0',
      attribution: 'ويكي مصدر العربية ومساهموها، مع رابط المراجعة المحددة',
      readingSearch: 'القراءة والبحث في قسم «الشعر والنثر»، وروابط الجذور في صفحة الجذر',
    })),
    sourceIds: ['SRC-AR-WIKISOURCE-CC-BY-SA'],
    licenseStatus: 'الأعمال الأصلية ملك عام؛ نص التفريغ CC BY-SA 4.0 مع النسبة والمشاركة بالمثل',
    note: type === 'poetry'
      ? 'ثلاث معلقات كاملة كما في صفحات المصدر؛ شرائح «قال الشاعر» داخل المعاجم تبقى منفصلة ولا تُحسب هنا.'
      : 'الأدب الصغير كما في صفحة المصدر وباب عرض الكتاب من كليلة ودمنة فقط؛ لا ادعاء أن كليلة ودمنة كله مستورد.',
  };
}

const quranCorpus = corpusById['CORPUS-QURAN'];
const dictCorpus = corpusById['CORPUS-DICTIONARY'];

const books = dictionary.books.map((b) => {
  const per = dictionary.perBook[b.id] || {};
  return {
    id: b.id, short: b.short, author: b.author || 'غير معروف في البيانات — فجوة نسبة صريحة', authorDeath: b.authorDeath,
    governingOrder: b.governingOrder,
    entries: per.entries ?? null, roots: per.roots ?? null,
    edition: b.edition ?? null, printEdition: b.printEdition ?? null, printEditionStatus: b.printEditionStatus ?? null, digitalSource: b.digitalSource ?? null, editionNote: b.editionNote ?? null, volume: null, page: null,
    locationStatus: b.locationStatus,
    datasetLicense: b.datasetLicense,
    fullText: false,
    textStatus: 'مقتطفات مداخل مسجلة فقط — ليست نص الكتاب الكامل',
  };
});

const categories = [
  {
    id: 'CLASSICAL-QURAN', label: 'المصحف',
    status: 'present-own-corpus',
    statusLabel: 'نص مسجل على القرص — مدونته الخاصة القائمة',
    fullTexts: 1,
    texts: [{
      title: 'المصحف — النص الإملائي المسجل حرفيًا',
      kind: 'quran-text',
      fullText: true,
      size: quranCorpus.size,
      sourceIds: quranCorpus.sourceIds,
      licenseStatus: quranCorpus.licenseStatus,
      attribution: 'النص حرفي من data/raw/quran-text-simple.json بلا أي تعديل؛ نسبة الجذر/الصيغة إلى الآيات من المدوّنة القرآنية وموسومة نسبة مدوّنة لا جزءًا من النص',
      readingSearch: 'القراءة والبحث قائمان: بحث الجملة وكشاف المدونات وصفحة الكلمة، بنص الآيات حرفيًا',
      periodStatus: quranCorpus.periodStatus,
      periodNote: quranCorpus.periodNote,
    }],
    sourceIds: quranCorpus.sourceIds,
    licenseStatus: quranCorpus.licenseStatus,
    note: 'المصحف مدونته الخاصة منذ المراحل الأولى؛ لا يُعاد تقديمه بوصفه «نصًا كلاسيكيًا مستوردًا» في هذه المرحلة، وترخيص النسخة الرقمية Unknown في سجل المصادر فلا ادعاء قانونية ولا توسيع.',
  },
  {
    id: 'CLASSICAL-DICTIONARY-EXCERPTS', label: 'مقتطفات المعاجم التسعة',
    status: 'present-excerpts-not-full-text',
    statusLabel: 'مقتطفات مسجلة على القرص — ليست نصوص كتب كاملة',
    fullTexts: 0,
    texts: [],
    books,
    size: dictCorpus.size,
    sourceIds: dictCorpus.sourceIds,
    licenseStatus: dictCorpus.licenseStatus,
    attribution: 'كل مقتطف منسوب لكتابه ومؤلفه كما في البيانات، بموضعه وبصمته في طبقة المعاجم؛ الطبعة والمجلد والصفحة غير مسجلة (null صريح)',
    readingSearch: 'القراءة والبحث قائمان في صفحة الجذر (قسم المعاجم والمقارنة بين المعاجم) وكشاف المدونات، على المقتطفات المسجلة فقط',
    note: 'أفضل 4 كتب عربية لكل جذر + المعجم الإنجليزي، مقصوصة حيث وُسمت؛ غياب كتاب هنا لا يعني غيابه من الكتاب نفسه. لا تُقدَّم هذه المقتطفات أبدًا بوصفها نصوصًا كاملة للكتب التسعة.',
  },
  emptyCategory('CLASSICAL-TAFSIR', 'التفسير', {
    note: '«المفردات في غريب القرآن» حاضر مقتطفات معجمية في فئة المعاجم أعلاه، وليس نص تفسير كاملًا ولا يُعاد تسميته تفسيرًا.',
  }),
  emptyCategory('CLASSICAL-HADITH', 'الحديث ودواوينه', {
    evidenceRecords: evidence.byType.hadith,
    note: 'شرائح «وفي الحديث» داخل مقتطفات المعاجم ليست توثيقًا مستقلًا لحديث؛ لا سلسلة ولا تخريج ولا حكم.',
  }),
  literatureCategory('CLASSICAL-POETRY', 'الشعر والدواوين', 'poetry'),
  literatureCategory('CLASSICAL-PROSE', 'النثر الكلاسيكي', 'prose'),
  emptyCategory('CLASSICAL-HISTORICAL', 'النصوص التاريخية'),
  emptyCategory('CLASSICAL-MODERN', 'النصوص الحديثة', {
    note: 'الأعمال المؤسسية والحديثة المدّعاة في الواجهة (المعجم الوسيط، معجم اللغة العربية المعاصرة) بلا سجلات مستوردة مثبتة وترخيصها Unknown في سجل المصادر؛ لا استيراد بلا إذن/رخصة مثبتة.',
  }),
  emptyCategory('CLASSICAL-INSCRIPTION', 'النقوش', {
    evidenceRecords: evidence.byType.inscription,
  }),
];

const claimedReferences = [
  { id: 'SRC-CLAIM-MAQAYIS', label: 'مقاييس اللغة', status: 'claimed-reference-no-records', licenseStatus: 'Unknown للطبعة', note: 'مدّعى في صفحة المصادر أساسًا لمحطة «قبل الإسلام»؛ لا سجل بيانات منسوب إليه على القرص، فلا نص ولا نسبة سجلية.' },
  { id: 'SRC-CLAIM-WASIT', label: 'المعجم الوسيط', status: 'claimed-reference-no-records', licenseStatus: 'Unknown؛ عمل مؤسسي حديث', note: 'مدّعى في صفحة المصادر لمحطة «العصر الحديث»؛ لا سجل منسوب إليه، ولا استيراد بلا إذن/رخصة مثبتة.' },
  { id: 'SRC-CLAIM-MUASIRA', label: 'معجم اللغة العربية المعاصرة', status: 'claimed-reference-no-records', licenseStatus: 'Unknown؛ عمل حديث', note: 'مدّعى في صفحة المصادر لمحطة «المعاصر»؛ لا سجل منسوب إليه، ولا استيراد بلا إذن/رخصة مثبتة.' },
];

const importCriteria = [
  'هوية المصدر والطبعة/النسخة موثقة بدليل قابل للرجوع، وتُسجَّل في سجل المصادر قبل أي استيراد.',
  'تصنيف الترخيص ليس Unknown وليس Restricted بلا إذن صريح؛ المصادر القديمة مجهولة الترخيص مقيدة التوسع ولا يُبنى عليها ادعاء قانونية.',
  'نسبة كاملة مسجلة: مصدر ← طبعة ← موضع (مجلد/صفحة حيث ثبتت) ← نص ← سجل مطبّع، أو فجوة نسبة معلنة لا تُخفى.',
  'نطاق الاستعمال المسموح مكتوب وحدوده: قراءة/ربط/اقتباس/استيراد/إعادة نشر/اشتقاق.',
  'عدد السجلات قبل الاستيراد وبعده قابل للقياس، مع إمكان الرجوع لنسخة ما قبل الاستيراد.',
  'لا يُنسب أي نص بدون تحقق: كل نص معروض يحمل مصدره وموضعه ووسم أصالته، والمقتطف لا يُقدَّم نصًا كاملًا أبدًا.',
];

const presentCategories = categories.filter((c) => c.status.startsWith('present')).length;
const emptyCategories = categories.length - presentCategories;

const meta = {
  phase: 21,
  name: 'CLASSICAL TEXTS',
  schemaVersion: 1,
  builtAt: new Date().toISOString(),
  method: 'classical-registry-v1: سجل فئات فوق ما على القرص فقط، مبني من سجل مدونات Phase 20 وفهرس معاجم Phase 17 وفهرس أدلة Phase 19 وجرد مقيس لملفات data/raw؛ لا جلب شبكي ولا نص مخترع ولا إعادة تسمية مقتطف نصًا كاملًا',
  categories,
  claimedReferences,
  importCriteria,
  inventory: { rawFiles, rawBytes, classes: inventoryList },
  totals: {
    categories: categories.length,
    presentCategories,
    emptyCategories,
    fullTexts: categories.reduce((s, c) => s + (c.fullTexts || 0), 0),
    dictionaryBooks: books.length,
    dictionaryEntries: dictionary.entries,
    dictionaryRootsWithEntries: dictionary.rootsWithEntries,
    truncatedExcerpts: dictionary.truncatedExcerpts,
    quranVerses: quranCorpus.size.verses,
    evidenceByType: evidence.byType,
  },
  limitations: [
    'الشعر والنثر بداية موثقة من ويكي مصدر العربية لا مكتبة شاملة؛ التفسير والحديث والتاريخي والحديث والنقوش فارغة صريحة حتى يدخل مصدر موثق مرخّص بقاعدة مقام التغطية.',
    'مقتطفات المعاجم أفضل 4 كتب عربية لكل جذر + الإنجليزي، مقصوصة حيث وُسمت، والطبعة والمجلد والصفحة غير مسجلة؛ ليست نصوص الكتب الكاملة وغياب كتاب هنا لا يعني غيابه من الكتاب نفسه.',
    'ترخيص النسخة الرقمية للمصحف ومدوّنة النسبة Unknown في سجل المصادر؛ Legacy-active بلا توسيع ولا ادعاء قانونية. مجموعة مقتطفات المعاجم الرقمية GPL-3.0 وطبعات الكتب نفسها Unknown.',
    'المصادر المدّعاة في الواجهة (مقاييس اللغة، المعجم الوسيط، معجم اللغة العربية المعاصرة) بلا سجلات مستوردة؛ ظاهرة في السجل بوصفها ادعاءً بلا نص حتى تثبت طبعتها ورخصتها.',
  ],
  sources: ['SRC-QURAN-TEXT-SIMPLE', 'SRC-QURAN-CORPUS-DD', 'SRC-LEXICON-DATASET-HF',
    'SRC-AR-WIKISOURCE-CC-BY-SA',
    ...books.map((b) => b.id), 'SRC-CLAIM-MAQAYIS', 'SRC-CLAIM-WASIT', 'SRC-CLAIM-MUASIRA'],
};

mkdirSync(join(ROOT, 'data', 'classical'), { recursive: true });
const out = JSON.stringify({ meta }, null, 1) + '\n';
writeFileSync(join(ROOT, 'data', 'classical', 'index.json'), out);
const sha = createHash('sha256').update(out).digest('hex');
console.log('classical index:', Buffer.byteLength(out), 'bytes sha256', sha);
console.log('categories', meta.totals.categories, 'present', presentCategories, 'empty', emptyCategories,
  'fullTexts', meta.totals.fullTexts, 'rawFiles', rawFiles, 'unclassified',
  (inventory['unclassified'] || { files: 0 }).files);
