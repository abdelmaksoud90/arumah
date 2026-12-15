// build-corpus.mjs — Phase 20 CORPUS SYSTEM
// Unified corpus layer over data already on disk only:
//  - Qur'an text + root-attribution corpus: concordance, frequency,
//    distribution and verse-level collocation recomputed from
//    data/quran.json, verified byte-identical to the raw text file.
//    Normalization is memory-only for matching (sentenceNormalize);
//    stored/displayed verse text is never copied or altered here.
//  - Dictionary excerpt corpus: entry-level concordance by root/book
//    over Phase 17 entries, hash-linked to data/lexicons excerpts.
//    Excerpts are best-4 Arabic books per root + English and may be
//    truncated; absence here is never claimed as absence from a book.
//  - Poetry / Prose: pinned Arabic Wikisource literature layer
//    (CC BY-SA 4.0 transcription; classical works public domain).
//  - Hadith / Inscription: explicit empty corpora.
// Lemma concordance is form-linked: Phase 9 records allocated token
// counts per form→lemma link, but not exact token positions, so this
// layer never claims a form location is a resolved lemma occurrence.
// Run: node scripts/build-corpus.mjs

import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const OUT = join(DATA, 'corpus');
const LETTERS = ['أ','ب','ت','ث','ج','ح','خ','د','ذ','ر','ز','س','ش','ص','ض','ط','ظ','ع','غ','ف','ق','ك','ل','م','ن','ه','و','ي'];
const EMPTY_CORPORA = ['hadith', 'inscription'];
const EMPTY_LABELS = {
  hadith: 'مدونة الحديث', poetry: 'مدونة الشعر',
  prose: 'مدونة النثر', inscription: 'مدونة النقوش',
};

function readJson(p) { return JSON.parse(readFileSync(p, 'utf8')); }
function sha256(t) { return createHash('sha256').update(t, 'utf8').digest('hex'); }
function fail(msg) { throw new Error('build-corpus: ' + msg); }
function shardLetter(ch) {
  if (!ch) return 'أ';
  if (ch === 'ء' || ch === 'أ' || ch === 'إ' || ch === 'آ' || ch === 'ٱ' || ch === 'ا') return 'أ';
  if (ch === 'ؤ') return 'و';
  if (ch === 'ئ' || ch === 'ى') return 'ي';
  if (ch === 'ة') return 'ه';
  return LETTERS.includes(ch) ? ch : 'أ';
}
// Exact sentenceNormalize from index.html (matching only, in memory).
function sentenceNormalize(text) {
  return String(text == null ? '' : text)
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[ۖ-ۭ]/g, '')
    .replace(/[،.؟]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}
const byCountThenKey = (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
function topPairs(map, limit) {
  return [...map.entries()].sort(byCountThenKey).slice(0, limit)
    .map(([key, count]) => [key, count]);
}

// ——— load + verify inputs ———
const roots = readJson(join(DATA, 'roots.json'));
const quran = readJson(join(DATA, 'quran.json'));
const rawQuran = readJson(join(DATA, 'raw', 'quran-text-simple.json'));
const wordIndex = readJson(join(DATA, 'word-index.json'));
const dictIndex = readJson(join(DATA, 'dictionary', 'index.json'));
const patternsData = readJson(join(DATA, 'patterns.json'));
const literature = readJson(join(DATA, 'literature', 'index.json'));
const BOOKS = dictIndex.meta.books;
const bookById = new Map(BOOKS.map((b) => [b.id, b]));

if (roots.length !== 9302) fail('roots count is not 9302');
if (!rawQuran.quran || rawQuran.quran.length !== 6236) fail('raw verse count is not 6236');
const rawByRef = new Map(rawQuran.quran.map((v) => [v.chapter + ':' + v.verse, v.text]));
const verseRefs = Object.keys(quran.verses || {});
if (verseRefs.length !== 6236) fail('quran.json verse count is not 6236');
for (const ref of verseRefs) {
  if (quran.verses[ref] !== rawByRef.get(ref)) fail('verse differs from raw: ' + ref);
}
const rootRecByHyphenated = new Map();
for (const r of roots) {
  const h = (r.letters || []).join('-');
  if (!h || rootRecByHyphenated.has(h)) fail('missing/duplicate root ' + h);
  rootRecByHyphenated.set(h, r);
}
for (const [form, root] of Object.entries(wordIndex)) {
  if (!rootRecByHyphenated.has(root)) fail('word-index root missing: ' + form + ' -> ' + root);
}

// Lexical lemmas/forms.
const lemmas = [];
for (const f of readdirSync(join(DATA, 'lexical', 'lemmas')).filter((x) => x.endsWith('.json'))) {
  lemmas.push(...readJson(join(DATA, 'lexical', 'lemmas', f)).records);
}
const lexicalForms = [];
for (const f of readdirSync(join(DATA, 'lexical', 'forms')).filter((x) => x.endsWith('.json'))) {
  lexicalForms.push(...readJson(join(DATA, 'lexical', 'forms', f)).records);
}
if (lemmas.length !== 4284 || lexicalForms.length !== 16629) fail('lexical counts differ');
const lemmaById = new Map(lemmas.map((l) => [l.id, l]));

// Dictionary entries + lexicon excerpts (hash-verified locations).
const dictByRoot = new Map();
for (const letter of LETTERS) {
  for (const rec of readJson(join(DATA, 'dictionary', letter + '.json')).roots) {
    if (dictByRoot.has(rec.root)) fail('duplicate dictionary root ' + rec.root);
    dictByRoot.set(rec.root, rec);
  }
}
if (dictByRoot.size !== roots.length) fail('dictionary does not cover all roots');
const lexiconByRoot = new Map();
for (const f of readdirSync(join(DATA, 'lexicons')).filter((x) => x.endsWith('.json') && x !== 'index.json')) {
  for (const rec of readJson(join(DATA, 'lexicons', f))) lexiconByRoot.set(rec.root, rec.excerpts || []);
}

// ——— Qur'an tokenization / concordance / frequency / distribution ———
const formMap = new Map(); // normalized form -> aggregate
const suraStats = Array.from({ length: 114 }, (_, i) => ({
  sura: i + 1, verses: 0, whitespaceTokens: 0, wordTokens: 0,
}));
let whitespaceTokens = 0, wordTokens = 0;
const surfaceSet = new Set();
const verseForms = new Map(); // ref -> [normalized forms]
for (const ref of verseRefs) {
  const sura = Number(ref.split(':')[0]);
  const rawTokens = quran.verses[ref].split(/\s+/).filter(Boolean);
  whitespaceTokens += rawTokens.length;
  suraStats[sura - 1].verses++;
  suraStats[sura - 1].whitespaceTokens += rawTokens.length;
  const words = [];
  for (const raw of rawTokens) {
    surfaceSet.add(raw);
    const norm = sentenceNormalize(raw);
    if (!norm) continue;
    const pos = words.length;
    words.push(norm);
    wordTokens++;
    suraStats[sura - 1].wordTokens++;
    let agg = formMap.get(norm);
    if (!agg) {
      agg = { form: norm, frequency: 0, locations: new Map(), surfaces: new Map(), suras: new Map() };
      formMap.set(norm, agg);
    }
    agg.frequency++;
    if (!agg.locations.has(ref)) agg.locations.set(ref, []);
    agg.locations.get(ref).push(pos);
    agg.surfaces.set(raw, (agg.surfaces.get(raw) || 0) + 1);
    agg.suras.set(sura, (agg.suras.get(sura) || 0) + 1);
  }
  verseForms.set(ref, words);
}
if (wordTokens !== 78245 || formMap.size !== 14650) {
  fail('token/form counts differ: ' + wordTokens + '/' + formMap.size);
}

// Verse-level collocation: distinct normalized forms co-occurring in
// the same verse; count = verses containing both; self excluded.
const formColloc = new Map();
for (const words of verseForms.values()) {
  const uniq = [...new Set(words)];
  for (const a of uniq) {
    let m = formColloc.get(a);
    if (!m) { m = new Map(); formColloc.set(a, m); }
    for (const b of uniq) if (b !== a) m.set(b, (m.get(b) || 0) + 1);
  }
}
// Root collocation: distinct roots (byRoot attribution) in same verse.
const verseRoots = new Map();
for (const [root, refs] of Object.entries(quran.byRoot || {})) {
  if (!rootRecByHyphenated.has(root)) fail('byRoot root missing: ' + root);
  for (const ref of refs) {
    if (!quran.verses[ref]) fail('byRoot verse missing: ' + root + ' ' + ref);
    if (!verseRoots.has(ref)) verseRoots.set(ref, []);
    verseRoots.get(ref).push(root);
  }
}
const rootColloc = new Map();
for (const rootsInVerse of verseRoots.values()) {
  const uniq = [...new Set(rootsInVerse)];
  for (const a of uniq) {
    let m = rootColloc.get(a);
    if (!m) { m = new Map(); rootColloc.set(a, m); }
    for (const b of uniq) if (b !== a) m.set(b, (m.get(b) || 0) + 1);
  }
}

// Lexical aggregation onto sentence-normalized forms.
const lexicalByNormForm = new Map();
for (const f of lexicalForms) {
  const norm = sentenceNormalize(f.normalizedForm);
  if (!norm) continue;
  let agg = lexicalByNormForm.get(norm);
  if (!agg) { agg = { roots: new Set(), lemmaIds: new Set(), patterns: new Set() }; lexicalByNormForm.set(norm, agg); }
  if (f.root) agg.roots.add(f.root);
  for (const link of f.lemmaLinks || []) agg.lemmaIds.add(link.lemmaId);
  if (f.pattern) agg.patterns.add(f.pattern);
}
// Lemma → linked forms (allocated tokens; positions unresolved).
const lemmaForms = new Map();
let lemmaLinkCount = 0, lemmaAllocatedTokens = 0, multiLemmaForms = 0;
for (const f of lexicalForms) {
  if ((f.lemmaLinks || []).length > 1) multiLemmaForms++;
  for (const link of f.lemmaLinks || []) {
    if (!lemmaById.has(link.lemmaId)) fail('lemma link unresolved: ' + link.lemmaId);
    lemmaLinkCount++;
    lemmaAllocatedTokens += link.tokens || 0;
    if (!lemmaForms.has(link.lemmaId)) lemmaForms.set(link.lemmaId, []);
    lemmaForms.get(link.lemmaId).push({
      form: f.normalizedForm,
      sentenceForm: sentenceNormalize(f.normalizedForm),
      allocatedTokens: link.tokens,
      formFrequency: f.frequency,
      root: f.root,
      pattern: f.pattern,
    });
  }
}

// Root aggregates.
const rootForms = new Map(); // root -> [[form, frequency]...]
let indexedFormTokens = 0;
for (const [form, agg] of formMap) {
  const root = wordIndex[form];
  if (!root) continue;
  indexedFormTokens += agg.frequency;
  if (!rootForms.has(root)) rootForms.set(root, []);
  rootForms.get(root).push([form, agg.frequency]);
}
const rootLemmas = new Map();
for (const l of lemmas) {
  if (!rootLemmas.has(l.root)) rootLemmas.set(l.root, []);
  rootLemmas.get(l.root).push(l);
}

// Dictionary corpus measurement + per-root entry locations.
const bookStats = new Map(BOOKS.map((b) => [b.id, {
  id: b.id, short: b.short, author: b.author, authorDeath: b.authorDeath,
  governingOrder: b.governingOrder, entries: 0, roots: 0,
  excerptChars: 0, excerptWhitespaceTokens: 0, truncated: 0,
}]));
let dictEntries = 0, dictExcerptChars = 0, dictExcerptTokens = 0, dictTruncated = 0;
const dictLocationsByRoot = new Map();
for (const [root, rec] of dictByRoot) {
  const excerpts = lexiconByRoot.get(root) || [];
  const locations = [];
  const booksSeen = new Set();
  for (const e of rec.entries) {
    const excerpt = excerpts[e.excerptRef.excerptIndex];
    if (!excerpt || sha256(excerpt.text) !== e.excerptRef.textSha256 ||
        excerpt.text.length !== e.excerptRef.textLength) {
      fail('dictionary location unresolved: ' + e.id);
    }
    const st = bookStats.get(e.bookId);
    if (!st) fail('dictionary book unknown: ' + e.bookId);
    st.entries++;
    if (!booksSeen.has(e.bookId)) { st.roots++; booksSeen.add(e.bookId); }
    const toks = excerpt.text.split(/\s+/).filter(Boolean).length;
    st.excerptChars += excerpt.text.length;
    st.excerptWhitespaceTokens += toks;
    if (e.excerptRef.truncated) st.truncated++;
    dictEntries++;
    dictExcerptChars += excerpt.text.length;
    dictExcerptTokens += toks;
    if (e.excerptRef.truncated) dictTruncated++;
    locations.push([e.bookId, e.headword, e.excerptRef.excerptIndex,
      e.excerptRef.textSha256, e.excerptRef.truncated ? 1 : 0, e.sourceUrl]);
  }
  dictLocationsByRoot.set(root, locations);
}
if (dictEntries !== 34884) fail('dictionary entries differ: ' + dictEntries);

const datedDictEntries = [...bookStats.values()]
  .filter((b) => b.authorDeath).reduce((a, b) => a + b.entries, 0);

const METHODS = {
  tokenization: 'corpus-tokenize-v1: تقسيم الآية بمسافات، والكلمة ما طبّعته sentenceNormalize إلى غير فراغ (تشكيل ووقف وترقيم تُزال، همزات موحّدة، ؤ←و، ئ←ي، ى←ي، ة←ه)؛ التطبيع في الذاكرة للمطابقة والعدّ فقط ونص الآية المعروض حرفي من data/quran.json المتحقق من الخام',
  formConcordance: 'form-concordance-v1: كل مواضع الصيغة المطبّعة مجمعة بمرجع سورة:آية ومواضع الكلمات المطبّعة داخل الآية (تبدأ من 1 في العرض)؛ السياق يُجلب حرفيًا من data/quran.json وقت العرض ولا يُنسخ هنا',
  rootConcordance: 'root-concordance-v1: آيات الجذر من byRoot (نسبة مدوّنة لا جزء من النص)، والصيغ المفهرسة من word-index بتكرارها المقيس؛ عدّ الجذر المسجل quranCount وتكرار الصيغ المفهرسة ومجموع تكرار اللمّات ثلاثة عدّات مميزة لا تُخلط',
  lemmaConcordance: 'lemma-form-linked-v1: تكرار اللمّة المسجل في Phase 9 وصيغها المرتبطة بتوكنات مخصصة لكل رابط؛ مواضع التوكنات الدقيقة غير محلولة في البيانات فلا يُدّعى أن كل مواضع الصيغة مواضع للّمّة',
  dictionaryConcordance: 'dictionary-entry-concordance-v1: مواضع مداخل الجذر بالكتاب والرأس وفهرس المقتطف وبصمته ورابطه؛ المقتطفات أفضل 4 كتب عربية لكل جذر + الإنجليزي وقد تكون مقصوصة، فغياب كتاب هنا لا يعني غيابه من الكتاب نفسه، ولا كشاف نصي كامل داخل المقتطفات في هذه الطبقة',
  frequency: 'corpus-frequency-v1: تكرار الصيغة عدّ توكنات مطبّعة في آيات المصحف؛ تكرار اللمّة والوزن كما سجلتهما Phase 9/12؛ تكرار الكتاب عدّ مداخل Phase 17 ومقتطفاتها؛ الغائب لا يُقدَّر',
  collocation: 'verse-cooccurrence-v1: مصاحبة مقيسة = عدد الآيات التي تحوي الصيغتين/الجذرين المميزين معًا في الآية نفسها، بلا نافذة أضيق وبلا ترتيب، وأعلى 12 فقط محفوظة؛ قياس تزامن في آية لا ادعاء مصاحبة لغوية أو دلالية beyond الطريقة',
  distribution: 'corpus-distribution-v1: توزيع الصيغة/الجذر على السور بعدّ التوكنات والآيات؛ توزيع المعاجم على الكتب وفترة وفاة المؤلف حيث أثبتها سجل المصادر فقط؛ فترة آيات المصحف (مكي/مدني) غير مدعومة لعدم وجود مصدر مسجل لها على القرص',
  patternFrequency: 'pattern-frequency-v1: من data/patterns.json (Phase 12): لمّات وصيغ وتكرارات توكنات مسجلة لكل وزن قانوني مثبت',
  literature: 'literature-corpus-v1: أبيات ومقاطع من مراجعات محددة في ويكي مصدر العربية، قابلة للبحث في data/literature/index.json، وروابط جذورها متحقق منها بفهرس الكلمات؛ بداية موثقة لا مكتبة شاملة',
  emptyCorpora: 'empty-corpus-v1: مدونات بلا مصدر موثق مرخّص معتمد تظهر صراحة بحجم صفر وسبب وقاعدة دخول، ولا تُخفى ولا تُملأ بمصدر غير معتمد',
};
const LIMITATIONS = [
  'مدونة المصحف: نسبة الجذر/اللمّة من مدوّنة DivineDiscourses المسجلة، ليست جزءًا من نص المصحف؛ وترخيص النسخة الرقمية والمدوّنة Unknown في سجل المصادر (Legacy-active، لا توسيع ولا ادعاء قانونية).',
  'مواضع اللمّة الدقيقة غير محلولة: روابط الصيغة باللمّة تحمل توكنات مخصصة بلا مواضع، فكشاف اللمّة مرتبط بالصيغة وموسوم كذلك.',
  'مدونة المعاجم مقتطفات مسجلة لا نصوص كتب كاملة: أفضل 4 كتب عربية لكل جذر + الإنجليزي، مقصوصة عند 400 حرف حيث وُسمت، والطبعة والمجلد والصفحة غير مسجلة؛ مجموعة البيانات الرقمية GPL-3.0 وطبعات الكتب Unknown.',
  'الصيغة المطبّعة قد تجمع رسومًا متماثلة مختلفة المعنى أو الجذر (مثل من/منّ)؛ الجذر المعروض نسبة فهرس الكلمات لمفتاح الصيغة المطبّعة لا حكم على كل موضع، والرسوم السطحية معروضة بعدّها.',
  'المصاحبة تزامن مميز داخل الآية الواحدة بأعلى 12 فقط؛ ليست نافذة سياقية ضيقة ولا حكمًا دلاليًا.',
  'فترة الآيات (مكي/مدني) غير مدعومة: لا مصدر مسجل لها على القرص؛ فترة المعاجم وفاة المؤلف فقط لثلاثة كتب مثبتة في سجل المصادر وباقيها غير مؤرخ صراحة.',
  'الشعر والنثر بداية موثقة من ويكي مصدر العربية CC BY-SA 4.0 (211 بيتًا و216 مقطعًا عند البناء) لا مكتبة شاملة؛ الحديث والنقوش مدونتان فارغتان صراحة حتى يدخل مصدر موثق مرخّص.',
];

const registry = [
  {
    id: 'CORPUS-QURAN', label: 'مدونة المصحف', status: 'active-legacy',
    sourceIds: ['SRC-QURAN-TEXT-SIMPLE', 'SRC-QURAN-CORPUS-DD'],
    licenseStatus: 'Unknown للنسخة الرقمية والمدوّنة في سجل المصادر؛ Legacy-active بلا توسيع ولا ادعاء قانونية',
    size: {
      verses: verseRefs.length, whitespaceTokens, wordTokens,
      distinctWhitespaceSurfaces: surfaceSet.size,
      normalizedForms: formMap.size,
      rootsLinked: Object.keys(quran.byRoot).length,
      rootVerseLinks: Object.values(quran.byRoot).reduce((a, v) => a + v.length, 0),
      recordedRootCountSum: roots.reduce((a, r) => a + (r.quranCount || 0), 0),
      indexedFormTokensWithRoot: indexedFormTokens,
      lemmas: lemmas.length,
      lemmaFrequencySum: lemmas.reduce((a, l) => a + (l.frequency || 0), 0),
      lemmaLinks: lemmaLinkCount, lemmaAllocatedTokens, multiLemmaForms,
    },
    periodStatus: 'unsupported-no-registered-source',
    periodNote: 'فترة الآيات (مكي/مدني) لا مصدر مسجل لها على القرص فلا تُعرض ولا تُخترع',
  },
  {
    id: 'CORPUS-DICTIONARY', label: 'مدونة مقتطفات المعاجم', status: 'active',
    sourceIds: ['SRC-LEXICON-DATASET-HF', ...BOOKS.map((b) => b.id)],
    licenseStatus: 'GPL-3.0 لمجموعة البيانات الرقمية؛ طبعات الكتب نفسها Unknown والطبعة/المجلد/الصفحة غير مسجلة',
    size: {
      entries: dictEntries, rootsWithEntries: [...dictByRoot.values()].filter((r) => r.entries.length).length,
      books: BOOKS.length, excerptChars: dictExcerptChars,
      excerptWhitespaceTokens: dictExcerptTokens, truncatedExcerpts: dictTruncated,
      datedAuthorDeathEntries: datedDictEntries,
      undatedEntries: dictEntries - datedDictEntries,
    },
    periodStatus: 'author-death-where-registry-proven',
    periodNote: 'التأريخ بوفاة المؤلف فقط للمحكم ولسان العرب وتاج العروس؛ باقي الكتب غير مؤرخة في سجل المصادر',
  },
  ...['poetry', 'prose'].map((type) => {
    const works = literature.works.filter((w) => w.type === type);
    const records = literature.records.filter((r) => r.type === type);
    return {
      id: 'CORPUS-' + type.toUpperCase(),
      label: EMPTY_LABELS[type],
      status: 'active-licensed-source',
      sourceIds: ['SRC-AR-WIKISOURCE-CC-BY-SA'],
      licenseStatus: 'الأعمال الكلاسيكية الأصلية ملك عام؛ نص تفريغ ويكي مصدر العربية CC BY-SA 4.0 مع النسبة والمشاركة بالمثل',
      size: {
        works: works.length,
        documents: records.length,
        records: records.length,
        verses: type === 'poetry' ? records.length : 0,
        passages: type === 'prose' ? records.length : 0,
        tokens: records.reduce((a, r) => a + r.analysis.tokens, 0),
        forms: new Set(records.flatMap((r) => r.rootLinks.flatMap((l) =>
          l.matches.map((m) => m.matchedForm)))).size,
        rootRecordLinks: records.reduce((a, r) => a + r.rootLinks.length, 0),
        rootsLinked: new Set(records.flatMap((r) => r.rootLinks.map((l) => l.root))).size,
      },
      works,
      periodStatus: 'classical-works-as-attributed-in-source',
      periodNote: 'النسبة كما في ترويسات ويكي مصدر؛ لا ادعاء طبعة مطبوعة أو تحقيق نقدي أو صفحة.',
      search: 'بحث نصي وجذري في قسم «الشعر والنثر» وروابط الجذور في صفحة الجذر.',
    };
  }),
  ...EMPTY_CORPORA.map((type) => ({
    id: 'CORPUS-' + type.toUpperCase(), label: EMPTY_LABELS[type],
    status: 'unsupported-no-licensed-documented-source',
    sourceIds: [], licenseStatus: 'لا مصدر موثق مرخّص بعد',
    size: { documents: 0, tokens: 0, forms: 0 },
    periodStatus: 'unsupported-no-licensed-documented-source',
    reason: 'لا مصدر موثق مرخّص بعد على القرص ولا مصدر معتمد لهذه المدونة في سجل المصادر؛ تدخل فقط بقاعدة مقام التغطية في مرحلتها بعد إثبات الهوية والترخيص والمصدر.',
  })),
];

// ——— shards ———
mkdirSync(OUT, { recursive: true });
const shardData = new Map(LETTERS.map((l) => [l, { letter: l, forms: {}, roots: {}, lemmas: {} }]));

for (const [form, agg] of formMap) {
  const lexical = lexicalByNormForm.get(form);
  const locations = [...agg.locations.entries()]
    .sort((a, b) => {
      const [as, av] = a[0].split(':').map(Number);
      const [bs, bv] = b[0].split(':').map(Number);
      return as - bs || av - bv;
    })
    .map(([ref, positions]) => [ref, positions]);
  shardData.get(shardLetter(form[0])).forms[form] = {
    form, frequency: agg.frequency, verseCount: agg.locations.size,
    root: wordIndex[form] || null,
    lexicalRoots: lexical ? [...lexical.roots].sort() : [],
    lemmaIds: lexical ? [...lexical.lemmaIds].sort() : [],
    patterns: lexical ? [...lexical.patterns].sort() : [],
    surfaces: topPairs(agg.surfaces, 20),
    locations,
    distribution: [...agg.suras.entries()].sort((a, b) => a[0] - b[0])
      .map(([sura, tokens]) => [sura, tokens,
        locations.filter(([ref]) => Number(ref.split(':')[0]) === sura).length]),
    collocations: topPairs(formColloc.get(form) || new Map(), 12),
  };
}

for (const rootRec of roots) {
  const root = rootRec.letters.join('-');
  const verseList = [...((quran.byRoot || {})[root] || [])];
  const forms = (rootForms.get(root) || []).sort(byCountThenKey);
  const rootLemmaList = rootLemmas.get(root) || [];
  const suraVerses = new Map(), suraTokens = new Map();
  for (const ref of verseList) {
    const s = Number(ref.split(':')[0]);
    suraVerses.set(s, (suraVerses.get(s) || 0) + 1);
  }
  for (const [form] of forms) {
    for (const [sura, tokens] of formMap.get(form).suras) {
      suraTokens.set(sura, (suraTokens.get(sura) || 0) + tokens);
    }
  }
  const dictLocations = dictLocationsByRoot.get(root) || [];
  const dictBooks = {};
  let dictDated = 0;
  for (const [bookId] of dictLocations) {
    dictBooks[bookId] = (dictBooks[bookId] || 0) + 1;
    if (bookById.get(bookId).authorDeath) dictDated++;
  }
  shardData.get(shardLetter(rootRec.letters[0])).roots[root] = {
    root, letters: rootRec.letters,
    recordedQuranCount: rootRec.quranCount ?? null,
    verseCount: verseList.length,
    verses: verseList,
    indexedFormCount: forms.length,
    indexedFormTokenFrequency: forms.reduce((a, [, n]) => a + n, 0),
    forms,
    lemmaIds: rootLemmaList.map((l) => l.id).sort(),
    lemmaFrequencySum: rootLemmaList.reduce((a, l) => a + (l.frequency || 0), 0),
    distribution: [...new Set([...suraVerses.keys(), ...suraTokens.keys()])]
      .sort((a, b) => a - b)
      .map((s) => [s, suraTokens.get(s) || 0, suraVerses.get(s) || 0]),
    collocations: topPairs(rootColloc.get(root) || new Map(), 12),
    dictionary: {
      entryCount: dictLocations.length, books: dictBooks,
      datedAuthorDeathEntries: dictDated,
      undatedEntries: dictLocations.length - dictDated,
      locations: dictLocations,
    },
    status: verseList.length || dictLocations.length ? 'active' : 'no-corpus-record',
  };
}

for (const lemma of lemmas) {
  const linked = (lemmaForms.get(lemma.id) || [])
    .sort((a, b) => b.allocatedTokens - a.allocatedTokens ||
      (a.form < b.form ? -1 : a.form > b.form ? 1 : 0));
  const suraVerses = new Set();
  for (const lf of linked) {
    const agg = formMap.get(lf.sentenceForm);
    if (agg) for (const ref of agg.locations.keys()) suraVerses.add(ref);
  }
  const dist = new Map();
  for (const ref of suraVerses) {
    const s = Number(ref.split(':')[0]);
    dist.set(s, (dist.get(s) || 0) + 1);
  }
  shardData.get(shardLetter(lemma.root.split('-')[0])).lemmas[lemma.id] = {
    id: lemma.id, citationForm: lemma.citationForm,
    normalizedForm: lemma.normalizedForm, root: lemma.root,
    pattern: lemma.pattern, frequency: lemma.frequency,
    firstVerse: lemma.evidence?.firstVerse || null,
    allocatedTokens: linked.reduce((a, x) => a + x.allocatedTokens, 0),
    linkedForms: linked,
    linkedFormVerseCount: suraVerses.size,
    distributionFormLinked: [...dist.entries()].sort((a, b) => a[0] - b[0]),
    locationStatus: 'form-linked-positions-unresolved',
  };
}

const shardMetas = [];
let corpusBytes = 0;
for (const letter of LETTERS) {
  const shard = shardData.get(letter);
  shard.counts = {
    forms: Object.keys(shard.forms).length,
    roots: Object.keys(shard.roots).length,
    lemmas: Object.keys(shard.lemmas).length,
  };
  const text = JSON.stringify(shard);
  writeFileSync(join(OUT, letter + '.json'), text, 'utf8');
  const bytes = Buffer.byteLength(text, 'utf8');
  corpusBytes += bytes;
  shardMetas.push({
    letter, file: letter + '.json', bytes, sha256: sha256(text),
    forms: shard.counts.forms, roots: shard.counts.roots, lemmas: shard.counts.lemmas,
  });
}

const topForms = [...formMap.values()]
  .sort((a, b) => b.frequency - a.frequency || (a.form < b.form ? -1 : 1))
  .slice(0, 50)
  .map((a) => [a.form, a.frequency, a.locations.size, wordIndex[a.form] || null]);
const rootFreqRows = roots.map((r) => {
  const root = r.letters.join('-');
  return [root, r.quranCount ?? null, (quran.byRoot[root] || []).length];
});
const topRootsRecorded = [...rootFreqRows]
  .sort((a, b) => (b[1] || 0) - (a[1] || 0) || (a[0] < b[0] ? -1 : 1)).slice(0, 50);
const topRootsVerses = [...rootFreqRows]
  .sort((a, b) => b[2] - a[2] || (a[0] < b[0] ? -1 : 1)).slice(0, 50);
const topLemmas = [...lemmas]
  .sort((a, b) => (b.frequency || 0) - (a.frequency || 0) || (a.id < b.id ? -1 : 1))
  .slice(0, 50)
  .map((l) => [l.id, l.citationForm, l.root, l.pattern, l.frequency]);
const patternFrequency = patternsData.patterns.map((p) => ({
  name: p.name, lemmaCount: p.frequency.lemmaCount,
  formCount: p.frequency.formCount,
  lemmaTokenFrequency: p.frequency.lemmaTokenFrequency,
  formTokenFrequency: p.frequency.formTokenFrequency,
  distinctRoots: p.frequency.distinctRoots,
})).sort((a, b) => b.lemmaTokenFrequency - a.lemmaTokenFrequency ||
  (a.name < b.name ? -1 : 1));

const index = {
  meta: {
    phase: 20, name: 'CORPUS SYSTEM', schemaVersion: 1,
    builtAt: new Date().toISOString(),
    shardKey: 'first letter of normalized form / first root letter',
    registry, methods: METHODS, limitations: LIMITATIONS,
    totals: {
      roots: roots.length, verses: verseRefs.length, whitespaceTokens,
      wordTokens, distinctWhitespaceSurfaces: surfaceSet.size,
      normalizedForms: formMap.size,
      wordIndexForms: Object.keys(wordIndex).length,
      indexedFormsInCorpus: [...formMap.keys()].filter((f) => wordIndex[f]).length,
      indexedFormTokensWithRoot: indexedFormTokens,
      rootsLinked: Object.keys(quran.byRoot).length,
      rootVerseLinks: Object.values(quran.byRoot).reduce((a, v) => a + v.length, 0),
      recordedRootCountSum: roots.reduce((a, r) => a + (r.quranCount || 0), 0),
      lemmas: lemmas.length,
      lemmaFrequencySum: lemmas.reduce((a, l) => a + (l.frequency || 0), 0),
      lemmaLinks: lemmaLinkCount, lemmaAllocatedTokens, multiLemmaForms,
      dictionaryEntries: dictEntries, dictionaryExcerptChars: dictExcerptChars,
      dictionaryExcerptWhitespaceTokens: dictExcerptTokens,
      dictionaryTruncatedExcerpts: dictTruncated,
      formCollocationPairsStored: [...formMap.keys()]
        .reduce((a, f) => a + Math.min(12, (formColloc.get(f) || new Map()).size), 0),
      rootCollocationPairsStored: roots
        .reduce((a, r) => a + Math.min(12,
          (rootColloc.get(r.letters.join('-')) || new Map()).size), 0),
      corpusShardBytes: corpusBytes,
      literature: literature.meta.totals,
    },
    suraDistribution: suraStats,
    dictionaryBooks: [...bookStats.values()]
      .sort((a, b) => a.governingOrder - b.governingOrder),
    frequency: { topForms, topRootsRecorded, topRootsVerses, topLemmas, patternFrequency },
    lemmaDirectory: lemmas
      .map((l) => [l.id, l.citationForm, sentenceNormalize(l.citationForm), l.root, l.pattern, l.frequency])
      .sort((a, b) => (a[2] < b[2] ? -1 : a[2] > b[2] ? 1 : a[0] < b[0] ? -1 : 1)),
  },
  shards: shardMetas,
};
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index, null, 2) + '\n', 'utf8');
console.log(JSON.stringify({
  totals: index.meta.totals, shards: shardMetas.length,
  largestShard: shardMetas.reduce((a, s) => s.bytes > a.bytes ? s : a),
  topForms: topForms.slice(0, 5), topRootsRecorded: topRootsRecorded.slice(0, 5),
  topLemmas: topLemmas.slice(0, 5),
}, null, 2));
