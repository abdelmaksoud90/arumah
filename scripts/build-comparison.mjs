// build-comparison.mjs — Phase 18 CROSS-DICTIONARY COMPARISON
// Measured comparison of the same root across dictionaries, built only
// from the Phase 17 dictionary layer + the lexicon excerpts it cites.
// Every claim carries its declared method and book attribution:
//  - presence: entry recorded in our excerpts or not (best-4 caveat:
//    absence here never means absence from the book itself);
//  - definition overlap: Jaccard over content-word sets of extracted
//    definitions (Arabic entries only) — measured lexical overlap,
//    never claimed scholarly agreement beyond the method;
//  - excerpt overlap: Jaccard over content-word sets of the stored
//    excerpt texts (truncated at 400 chars) — vocabulary overlap of
//    the excerpts we hold, not of the full entries;
//  - unique additions: content words / definition words / evidence
//    marker kinds present in one book's record and absent from the
//    others by the same declared method, with verbatim slices;
//  - disagreement: documented variant/attribution disputes and addad
//    records copied with their sources, plus extracted-definition
//    pairs with zero shared content words flagged as apparent
//    difference needing review — both sides quoted verbatim, never
//    a verdict of contradiction and never hidden.
// Run: node scripts/build-comparison.mjs

import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const OUT = join(DATA, 'comparison');
const LETTERS = ['أ','ب','ت','ث','ج','ح','خ','د','ذ','ر','ز','س','ش','ص','ض','ط','ظ','ع','غ','ف','ق','ك','ل','م','ن','ه','و','ي'];
const ENGLISH_ID = 'SRC-DICT-ENGLISH';

// Declared content-word method v1: strip diacritics/tatweel, unify
// hamza seats to ا, ى→ي, ة→ه, ؤ→و, ئ→ي; Arabic-letter tokens only;
// drop a leading ال when the token stays longer than 4; keep tokens
// of length >= 3 that are not in the declared stopword list.
const STOPWORDS = ['في','من','إلى','على','عن','أن','إن','ما','لا','لم','لن','هو','هي','كان','يكون','ذلك','هذا','هذه','التي','الذي','مع','بعد','قبل','عند','بين','غير','كل','أي','أيضا','قد','لقد','ثم','أو'];
const METHOD = {
  contentWords: 'content-words-v1: نزع التشكيل والتطويل، توحيد الهمزات إلى ا وى إلى ي وة إلى ه وؤ إلى و وئ إلى ي، كلمات عربية فقط، حذف ال التعريف إن بقيت الكلمة أطول من 4، إبقاء كلمات طولها 3 فأكثر خارج قائمة كلمات الوقف المعلنة في meta.stopwords',
  definitionOverlap: 'definition-jaccard-v1: تقاطع جاكار بين مجموعتي كلمات محتوى التعريفين المستخرجين (جزء ما بعد النقطتين) — تقاطع لفظي مقيس، لا حكم اتفاق علمي',
  excerptOverlap: 'excerpt-jaccard-v1: تقاطع جاكار بين مجموعتي كلمات محتوى نصي المقتطفين كما هما مخزنان (مقصوصان عند 400 حرف) — تقاطع مفردات المقتطفات التي عندنا، لا المداخل الكاملة',
  unique: 'unique-content-v1: كلمات محتوى في سجل كتاب وغائبة من سجلات باقي الكتب العربية للجذر نفسه بالطريقة نفسها، مع شريحة التعريف/الشاهد الحرفية حيث وُجدت',
  disagreement: 'disagreement-v1: خلافات صيغة/نسبة وأضداد موثقة منسوخة بمصادرها، وأزواج تعريفات مستخرجة بلا كلمة محتوى مشتركة موسومة اختلافًا ظاهريًا يحتاج مراجعة — لا حكم تعارض',
  presence: 'presence-v1: مدخل مسجل في مقتطفاتنا الحالية (أفضل 4 كتب عربية لكل جذر + الإنجليزي)؛ الغياب هنا لا يعني الغياب من الكتاب نفسه',
};

function readJson(p) { return JSON.parse(readFileSync(p, 'utf8')); }
function sha256(t) { return createHash('sha256').update(t, 'utf8').digest('hex'); }
function normalizeText(s) {
  return String(s == null ? '' : s)
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
}
const STOP_SET = new Set(STOPWORDS.map(normalizeText));
function contentWords(text) {
  const out = new Set();
  for (const raw of normalizeText(text).match(/[ء-ي]+/g) || []) {
    let w = raw;
    if (w.startsWith('ال') && w.length > 4) w = w.slice(2);
    if (w.length >= 3 && !STOP_SET.has(w)) out.add(w);
  }
  return out;
}
function definitionWords(defText) {
  const part = defText.includes(':') ? defText.split(':').slice(1).join(':') : defText;
  return contentWords(part);
}
function jaccard(a, b) {
  if (!a.size && !b.size) return null;
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  const union = a.size + b.size - inter;
  return { shared: inter, union, value: union ? Math.round((inter / union) * 10000) / 10000 : null };
}
const sorted = (set) => [...set].sort();

// ——— load ———
const dictIndex = readJson(join(DATA, 'dictionary', 'index.json'));
const BOOKS = dictIndex.meta.books;
const bookById = new Map(BOOKS.map((b) => [b.id, b]));
const lexiconByRoot = new Map();
for (const file of readdirSync(join(DATA, 'lexicons')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  for (const rec of readJson(join(DATA, 'lexicons', file))) lexiconByRoot.set(rec.root, rec.excerpts || []);
}
const dictByRoot = new Map();
for (const letter of LETTERS) {
  const shard = readJson(join(DATA, 'dictionary', letter + '.json'));
  for (const rec of shard.roots) dictByRoot.set(rec.root, rec);
}

mkdirSync(OUT, { recursive: true });
const totals = {
  roots: 0, rootsCompared: 0, rootsSingleEntry: 0, rootsNoEntry: 0,
  rootsWithDefinitionComparison: 0, definitionPairs: 0,
  definitionPairsShared: 0, definitionPairsZeroShared: 0,
  excerptPairs: 0, excerptPairsShared: 0,
  uniqueDefinitionWords: 0, rootsWithUniqueDefinitionWords: 0,
  uniqueExcerptWords: 0, uniqueMarkerKinds: 0,
  disagreements: 0, variantDisputes: 0, attributionNotes: 0, addad: 0,
  apparentDefinitionDifferences: 0,
};
const overlapBuckets = { '0': 0, '0-0.1': 0, '0.1-0.2': 0, '0.2-0.5': 0, '0.5-1': 0, '1': 0 };
function bucket(v) {
  if (v === 0) return '0';
  if (v < 0.1) return '0-0.1';
  if (v < 0.2) return '0.1-0.2';
  if (v < 0.5) return '0.2-0.5';
  if (v < 1) return '0.5-1';
  return '1';
}
const shardMetas = [];

for (const letter of LETTERS) {
  const records = [];
  for (const rec of [...dictByRoot.values()].filter((r) => r.letters[0] === letter)) {
    totals.roots++;
    const arabicEntries = rec.entries.filter((e) => e.bookId !== ENGLISH_ID);
    const excerpts = lexiconByRoot.get(rec.root) || [];
    const presence = BOOKS.map((b) => {
      const entry = rec.entries.find((e) => e.bookId === b.id) || null;
      return {
        bookId: b.id,
        present: !!entry,
        hasDefinition: !!(entry && entry.definition),
        examples: entry ? entry.examples.length : 0,
        status: entry ? 'present-in-our-excerpts' : 'absent-in-our-excerpts',
      };
    });

    // content-word sets per Arabic entry (excerpt + definition)
    const entryData = arabicEntries.map((entry) => {
      const excerpt = excerpts[entry.excerptRef.excerptIndex];
      if (!excerpt || sha256(excerpt.text) !== entry.excerptRef.textSha256) {
        throw new Error('excerpt hash mismatch: ' + rec.root + ' ' + entry.id);
      }
      return {
        entry,
        excerptWords: contentWords(excerpt.text),
        definitionWords: entry.definition ? definitionWords(entry.definition.text) : null,
      };
    });

    const definitionPairs = [];
    const excerptPairs = [];
    for (let i = 0; i < entryData.length; i++) {
      for (let j = i + 1; j < entryData.length; j++) {
        const A = entryData[i], B = entryData[j];
        const ej = jaccard(A.excerptWords, B.excerptWords);
        excerptPairs.push({
          books: [A.entry.bookId, B.entry.bookId],
          sharedWords: sorted(new Set([...A.excerptWords].filter((w) => B.excerptWords.has(w)))).slice(0, 12),
          sharedCount: ej.shared, unionCount: ej.union, jaccard: ej.value,
          method: 'excerpt-jaccard-v1',
        });
        totals.excerptPairs++;
        if (ej.shared > 0) totals.excerptPairsShared++;
        if (A.definitionWords && B.definitionWords) {
          const dj = jaccard(A.definitionWords, B.definitionWords);
          const sharedWords = sorted(new Set([...A.definitionWords].filter((w) => B.definitionWords.has(w))));
          definitionPairs.push({
            books: [A.entry.bookId, B.entry.bookId],
            definitions: [A.entry.definition.text, B.entry.definition.text],
            sharedWords, sharedCount: dj.shared, unionCount: dj.union, jaccard: dj.value,
            classification: dj.shared > 0 ? 'measured-overlap' : 'apparent-difference-needs-review',
            method: 'definition-jaccard-v1',
          });
          totals.definitionPairs++;
          overlapBuckets[bucket(dj.value)]++;
          if (dj.shared > 0) totals.definitionPairsShared++;
          else totals.definitionPairsZeroShared++;
        }
      }
    }
    if (definitionPairs.length) totals.rootsWithDefinitionComparison++;

    // unique additions per book — only where a comparison partner
    // exists: excerpt/marker uniqueness needs >=2 Arabic entries,
    // definition-word uniqueness needs >=2 extracted definitions,
    // otherwise uniqueness would be trivially true and meaningless.
    const definitionCount = entryData.filter((d) => d.definitionWords).length;
    const uniqueAdditions = [];
    entryData.forEach((d, i) => {
      const otherExcerpt = new Set();
      const otherDefinition = new Set();
      entryData.forEach((o, j) => {
        if (j === i) return;
        for (const w of o.excerptWords) otherExcerpt.add(w);
        if (o.definitionWords) for (const w of o.definitionWords) otherDefinition.add(w);
      });
      const uniqueExcerptWords = entryData.length >= 2
        ? sorted(new Set([...d.excerptWords].filter((w) => !otherExcerpt.has(w)))) : [];
      const uniqueDefinitionWords = d.definitionWords && definitionCount >= 2
        ? sorted(new Set([...d.definitionWords].filter((w) => !otherDefinition.has(w)))) : [];
      const otherMarkerKinds = new Set(entryData.flatMap((o, j) =>
        j === i ? [] : o.entry.examples.map((x) => x.kind)));
      const uniqueMarkers = entryData.length >= 2 ? d.entry.examples
        .filter((x) => !otherMarkerKinds.has(x.kind))
        .map((x) => ({ kind: x.kind, marker: x.marker, text: x.text, truncated: x.truncated })) : [];
      if (uniqueExcerptWords.length || uniqueDefinitionWords.length || uniqueMarkers.length) {
        uniqueAdditions.push({
          bookId: d.entry.bookId,
          uniqueExcerptWordCount: uniqueExcerptWords.length,
          uniqueExcerptWords: uniqueExcerptWords.slice(0, 12),
          uniqueDefinitionWords,
          definition: uniqueDefinitionWords.length ? d.entry.definition.text : null,
          uniqueMarkers,
          method: 'unique-content-v1',
        });
      }
      totals.uniqueExcerptWords += uniqueExcerptWords.length;
      totals.uniqueDefinitionWords += uniqueDefinitionWords.length;
      totals.uniqueMarkerKinds += new Set(uniqueMarkers.map((x) => x.kind)).size;
    });
    if (uniqueAdditions.some((u) => u.uniqueDefinitionWords.length)) totals.rootsWithUniqueDefinitionWords++;

    // disagreements — never hidden
    const disagreements = [];
    for (const xr of rec.rootCrossReferences) {
      if (xr.kind === 'variant-dispute' || xr.kind === 'attribution-note' || xr.kind === 'addad') {
        disagreements.push({
          kind: xr.kind, targetText: xr.targetText, targetRoot: xr.targetRoot || null,
          note: xr.note || null, sources: xr.sources || null,
          status: xr.status || 'documented-disagreement',
          method: 'disagreement-v1',
        });
        if (xr.kind === 'variant-dispute') totals.variantDisputes++;
        else if (xr.kind === 'attribution-note') totals.attributionNotes++;
        else totals.addad++;
      }
    }
    for (const p of definitionPairs) {
      if (p.sharedCount === 0) {
        disagreements.push({
          kind: 'apparent-definition-difference',
          books: p.books, definitions: p.definitions,
          note: 'تعريفان مستخرجان بلا كلمة محتوى مشتركة بالطريقة المعلنة — اختلاف ظاهري يحتاج مراجعة بشرية، لا حكم تعارض',
          status: 'apparent-difference-needs-review',
          method: 'disagreement-v1',
        });
        totals.apparentDefinitionDifferences++;
      }
    }
    totals.disagreements += disagreements.length;

    const status = rec.entries.length >= 2 ? 'compared'
      : rec.entries.length === 1 ? 'single-entry' : 'no-entry-recorded';
    if (status === 'compared') totals.rootsCompared++;
    else if (status === 'single-entry') totals.rootsSingleEntry++;
    else totals.rootsNoEntry++;

    records.push({
      root: rec.root,
      letters: rec.letters,
      status,
      emptyNote: status === 'no-entry-recorded'
        ? 'لا مدخل معجم مسجل لهذا الجذر في بياناتنا الحالية — لا مقارنة ممكنة، ولا مقارنة مخترعة'
        : status === 'single-entry'
          ? 'مدخل واحد مسجل في مقتطفاتنا الحالية — الحضور معروض ولا زوج للمقارنة'
          : null,
      presence,
      definitionComparison: definitionPairs.length ? 'available' : 'unavailable-fewer-than-two-extracted-definitions',
      definitionPairs,
      excerptPairs,
      uniqueAdditions,
      disagreements,
    });
  }
  const shard = {
    letter, count: records.length,
    meta: {
      phase: 18, name: 'CROSS-DICTIONARY COMPARISON', schemaVersion: 1,
      shardKey: 'first root letter', books: BOOKS.map((b) => ({ id: b.id, short: b.short, governingOrder: b.governingOrder })),
      methods: METHOD, stopwords: STOPWORDS,
      caveat: 'المقتطفات الحالية أفضل 4 كتب عربية لكل جذر + الإنجليزي؛ غياب كتاب هنا لا يعني غياب مدخله في الكتاب نفسه، والتقاطع المقيس على نصوص عندنا لا على المداخل الكاملة',
      englishNote: 'المعجم الإنجليزي حاضر في مصفوفة الحضور فقط ومستبعد من تقاطع الكلمات العربية',
    },
    roots: records,
  };
  const json = JSON.stringify(shard);
  writeFileSync(join(OUT, letter + '.json'), json);
  shardMetas.push({
    letter, file: letter + '.json', roots: records.length,
    compared: records.filter((r) => r.status === 'compared').length,
    bytes: statSync(join(OUT, letter + '.json')).size, sha256: sha256(json),
  });
}

const index = {
  meta: {
    phase: 18, name: 'CROSS-DICTIONARY COMPARISON', schemaVersion: 1,
    builtAt: new Date().toISOString(), shardKey: 'first root letter',
    governingOrder: BOOKS.map((b) => b.short),
    books: BOOKS.map((b) => ({ id: b.id, short: b.short, governingOrder: b.governingOrder })),
    ...totals,
    definitionOverlapBuckets: overlapBuckets,
    methods: METHOD, stopwords: STOPWORDS,
    limitations: [
      'المقارنة على المقتطفات المخزنة (أفضل 4 كتب عربية لكل جذر + الإنجليزي، مقصوصة عند 400 حرف) لا على المداخل الكاملة في الكتب',
      'مقارنة التعريفات متاحة فقط حيث تعريفان مستخرجان فأكثر بقاعدة Phase 17 الصارمة؛ غيابها لا يعني غياب المعنى من المقتطف',
      'التقاطع المقيس تقاطع كلمات محتوى بطريقة معلنة، لا حكم اتفاق أو اختلاف علمي؛ الاختلاف الظاهري موسوم يحتاج مراجعة',
      'الكلمات المنفردة إضافات لفظية في المقتطف/التعريف بالطريقة المعلنة، لا ادعاء معنى فريد بلا مراجعة',
      'المعجم الإنجليزي في الحضور فقط ومستبعد من تقاطع الكلمات العربية',
    ],
    sources: ['SRC-LEXICON-DATASET-HF', 'SRC-HAWRAMANI', 'SRC-PROJECT-ORIGINAL'],
  },
  shards: shardMetas,
};
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index, null, 2));
console.log(JSON.stringify({ totals, overlapBuckets, shards: shardMetas.length,
  bytes: shardMetas.reduce((n, s) => n + s.bytes, 0) }, null, 2));
