// build-dictionary.mjs — Phase 17 DICTIONARY SYSTEM
// Structured dictionary-entry layer over the already-published
// data/lexicons excerpts. The excerpt text itself is NOT duplicated:
// every entry references its lexicon shard/root/index and carries the
// SHA-256 of the exact excerpt text, so quotation accuracy is provable
// against data/lexicons. Definitions/examples/cross-references are
// extracted only by the named deterministic rules below and are exact
// substrings of the referenced excerpt. Edition/volume/page are null
// for every book: the source registry does not prove them, and this
// builder never invents them.
// Run: node scripts/build-dictionary.mjs

import { readFileSync, writeFileSync, mkdirSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { loadMeaningsData } from './lib-meanings.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const OUT = join(DATA, 'dictionary');
const LETTERS = ['أ','ب','ت','ث','ج','ح','خ','د','ذ','ر','ز','س','ش','ص','ض','ط','ظ','ع','غ','ف','ق','ك','ل','م','ن','ه','و','ي'];

// Governing order (user order): المفردات، تاج العروس، لسان العرب،
// المحكم، صحاح الجوهري، أساس البلاغة، القاموس المحيط، كتاب العين،
// then the English dictionary separately last.
const BOOKS = [
  { id: 'SRC-DICT-MUFRADAT', book: 'المفردات في غريب القرآن للراغب الأصفهاني', short: 'المفردات في غريب القرآن', author: 'الراغب الأصفهاني', authorDeath: null, hawramaniBook: 33 },
  { id: 'SRC-DICT-TAJ', book: 'تاج العروس لمرتضى الزبيدي', short: 'تاج العروس', author: 'مرتضى الزبيدي', authorDeath: '1790م', hawramaniBook: 27 },
  { id: 'SRC-DICT-LISAN', book: 'لسان العرب لابن منظور', short: 'لسان العرب', author: 'محمد بن مكرم بن علي بن منظور الأنصاري', authorDeath: '711هـ/1311م', hawramaniBook: 3 },
  { id: 'SRC-DICT-MUHKAM', book: 'المحكم والمحيط الأعظم لابن سيده الأندلسي', short: 'المحكم والمحيط الأعظم', author: 'ابن سيده الأندلسي', authorDeath: '458هـ/1066م', hawramaniBook: 10 },
  { id: 'SRC-DICT-SIHAH', book: 'تاج اللغة وصِحاح العربية للجوهري', short: 'تاج اللغة وصحاح العربية', author: 'الجوهري', authorDeath: '393هـ/1003م', hawramaniBook: 8 },
  { id: 'SRC-DICT-ASAS', book: 'أساس البلاغة للزمخشري', short: 'أساس البلاغة', author: 'الزمخشري', authorDeath: '538هـ/1143م', hawramaniBook: 11 },
  { id: 'SRC-DICT-QAMUS', book: 'القاموس المحيط للفيروزآبادي', short: 'القاموس المحيط', author: 'الفيروزآبادي', authorDeath: '816 أو 817هـ/1414م', hawramaniBook: 21 },
  { id: 'SRC-DICT-AYN', book: 'كتاب العين للخليل بن أحمد الفراهيدي', short: 'كتاب العين', author: 'الخليل بن أحمد الفراهيدي', authorDeath: '170هـ/786م', hawramaniBook: 5 },
  { id: 'SRC-DICT-ENGLISH', book: 'المعجم العربي الإنجليزي', short: 'المعجم العربي الإنجليزي', author: 'Edward William Lane', authorDeath: '1876م', hawramaniBook: 50, edition: 'Arabic-English Lexicon, London 1863-93, 8 parts (Lane-Poole completed VI-VIII); digital text Tufts/Perseus CC BY-SA 3.0 US via Hawramani' },
].map((b, i) => ({
  ...b,
  governingOrder: i + 1,
  edition: b.edition || null,
  volume: null,
  page: null,
  locationStatus: b.edition ? 'الطبعة مثبتة بسجل المصادر؛ المجلد والصفحة لكل مقتطف غير مسجلين' : 'غير مسجل — الطبعة والمجلد والصفحة غير مثبتة في سجل المصادر',
  editionStatus: b.edition ? 'proven' : 'null-declared',
  pageStatus: 'null-declared',
  registerBasis: b.edition
    ? 'docs/SOURCE-REGISTRY.md + مادة Lane المعروفة: Arabic-English Lexicon, London 1863-93؛ الصفحة لكل مقتطف غير مثبتة فتبقى null'
    : 'docs/SOURCE-REGISTRY.md §3.2: الطبعة/الناشر/التاريخ غير معروف من دليل القرص؛ لا استنتاج من اسم الكتاب، والصفحة null معلنة',
  datingBasis: b.authorDeath
    ? 'وفاة المؤلف مثبتة في سجل المصادر؛ حدّ أقصى لتسجيل المدخل لا تاريخ نشأة المعنى'
    : 'غير مؤرخ في سجل المصادر — لا سنة وفاة مثبتة فلا تأريخ',
  datasetSourceId: 'SRC-LEXICON-DATASET-HF',
  datasetLicense: 'GPL-3.0 لمجموعة البيانات الرقمية؛ طبعة الكتاب نفسها غير معروفة',
  digitalSource: {
    proven: true,
    site: 'The Arabic Lexicon — arabiclexicon.hawramani.com (Ikram Hawramani, since 2015)',
    hawramaniBook: b.hawramaniBook,
    rawEntries: ({33:1608,27:11835,3:9245,10:6588,8:5600,11:3729,21:10325,5:2723,50:4953})[b.hawramaniBook],
    entryUrlPattern: 'http://arabiclexicon.hawramani.com/<root>/?book=' + b.hawramaniBook,
    dataset: 'MohamedRashad/arabic-roots (HuggingFace, GPL-3.0, train-00000-of-00001.parquet, 56,606 rows; every row carries its Hawramani entry URL)',
    evidence: ['https://arabiclexicon.hawramani.com/', 'https://huggingface.co/datasets/MohamedRashad/arabic-roots/tree/main', 'data/raw/arabic-roots.json (url field, all 56,606 rows Hawramani)'],
    checkedAt: '2026-12-17',
  },
  printEdition: b.edition ? b.edition : null,
  printEditionStatus: b.edition ? 'proven' : 'not-stated-by-digital-source',
  editor: null, publisher: null, place: null, year: null, volumes: null,
  editionNote: b.edition
    ? 'الطبعة المطبوعة مثبتة بتصريح المصدر الرقمي نفسه (Hawramani: 8 parts, London, 1863-93؛ النص الرقمي Tufts/Perseus CC BY-SA 3.0 US).'
    : 'المصدر الرقمي مثبت بسلسلة كاملة (رابط مدخل Hawramani لكل سجل ← مجموعة HuggingFace)، لكن Hawramani لا يعلن طبعة مطبوعة ولا محققًا ولا ناشرًا لهذا الكتاب — صفحة الموقع تصف الكتاب ومؤلفه فقط، وتقول في لسان العرب صراحة إن المطبوع 15 أو 18 مجلدًا «depending on the edition». لذلك لا تُلصق طبعة مشهورة بنص لا يعلنها: المحقق والناشر والمكان والسنة والمجلدات null صريحة، والصفحة غير متاحة لأن النص الرقمي بلا خريطة صفحات (حقوله root/definition/book_name/url فقط).',
}));
const BOOK_BY_NAME = new Map(BOOKS.map((b) => [b.book, b]));
BOOK_BY_NAME.set('لسان العرب', BOOK_BY_NAME.get('لسان العرب لابن منظور')); // hand-sense source alias

function readJson(path) { return JSON.parse(readFileSync(path, 'utf8')); }
function sha256(text) { return createHash('sha256').update(text, 'utf8').digest('hex'); }
function stripDiacritics(s) {
  return String(s == null ? '' : s).replace(/[ً-ٰٟـ]/g, '');
}
function stripWithMap(s) {
  const str = String(s == null ? '' : s);
  let bare = '';
  const map = [];
  for (let i = 0; i < str.length; i++) {
    const ch = str.charAt(i);
    if (/[ً-ٰٟـ]/.test(ch)) continue;
    map.push(i);
    bare += ch;
  }
  return { bare, map };
}
function normalizeKey(s) {
  return stripDiacritics(s)
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/[-\s]/g, '').trim();
}
function isMostlyLatin(t) {
  const letters = String(t || '').match(/\p{L}/gu) || [];
  if (!letters.length) return false;
  return letters.filter((c) => /[A-Za-z]/.test(c)).length / letters.length > 0.5;
}

// Definition extraction: the exact strict quoted-meaning rule already
// shipped for the first Arabic excerpt, applied per Arabic entry and
// named. The returned text is a verbatim prefix segment of the
// excerpt (before the display ellipsis when capped at 160 chars).
const DEFINITION_RULE = 'quoted-definition-prefix-v1: أول «رأس: معنى» في المقتطف حتى أول وقف، بحد 160 حرفًا؛ شريحة حرفية من المقتطف لا تلخيص';
const FORBIDDEN = ['في أسماء الله', 'من صفات الله', 'قال الشيخ', 'قال ابن'];
function extractDefinition(excerptText) {
  const text = String(excerptText || '').trim();
  if (!text || isMostlyLatin(text)) return null;
  const bare = stripDiacritics(text);
  for (const f of FORBIDDEN) if (bare.startsWith(f)) return null;
  if (text[0] === '(' || text[0] === '{') return null;
  let colon = -1;
  const head = text.slice(0, 40);
  for (let i = 0; i < head.length; i++) {
    if (head[i] === ':' || head[i] === '：') { colon = i; break; }
  }
  if (colon < 0) return null;
  const word = stripDiacritics(text.slice(0, colon));
  if (word.length < 2 || word.length > 25) return null;
  if (!/^[ء-يٱ-ۓ]+$/.test(word)) return null;
  const rest = text.slice(colon + 1);
  let end = rest.length;
  for (const term of ['.', '؛', '(1', '[1']) {
    const j = rest.indexOf(term);
    if (j >= 0 && j < end) end = j;
  }
  const stripped = stripWithMap(rest);
  for (const term of ['،قال', 'قال:']) {
    const bj = stripped.bare.indexOf(term);
    if (bj >= 0) {
      const oj = stripped.map[bj];
      if (oj < end) end = oj;
    }
  }
  if (!rest.slice(0, end).trim()) return null;
  const seg = text.slice(0, colon + 1 + end).trim();
  const truncated = seg.length > 160;
  return {
    text: truncated ? seg.slice(0, 160) : seg,
    truncated,
    status: 'extracted-verbatim-prefix',
  };
}

// Examples/evidence snippets: only after an explicit marker, exact
// substring from the marker, capped at 220 chars, max 2 per entry.
const EXAMPLE_MARKERS = [
  { marker: 'قال تعالى', kind: 'quran-quotation-marker' },
  { marker: 'قوله تعالى', kind: 'quran-quotation-marker' },
  { marker: 'وفي الحديث', kind: 'hadith-marker' },
  { marker: 'قال الشاعر', kind: 'poetry-marker' },
  { marker: 'مثاله', kind: 'explicit-example-marker' },
  { marker: 'تقول:', kind: 'usage-example-marker' },
];
const EXAMPLE_RULE = 'explicit-marker-snippet-v1: مقتطف حرفي يبدأ بعلامة صريحة (قال تعالى/قوله تعالى/وفي الحديث/قال الشاعر/مثاله/تقول:) بحد 220 حرفًا، مثالان كحد أقصى';
function extractExamples(excerptText) {
  const text = String(excerptText || '');
  const { bare, map } = stripWithMap(text);
  const found = [];
  for (const { marker, kind } of EXAMPLE_MARKERS) {
    let from = 0;
    while (found.length < 2) {
      const bj = bare.indexOf(marker, from);
      if (bj < 0) break;
      const start = map[bj];
      const raw = text.slice(start, start + 220);
      const snippet = raw.trim();
      if (snippet.length >= marker.length + 4) {
        found.push({ kind, marker, text: snippet, truncated: start + 220 < text.length });
      }
      from = bj + marker.length;
    }
    if (found.length >= 2) break;
  }
  return found.slice(0, 2);
}

function evidenceAround(text, start, end) {
  const a = Math.max(0, start - 60);
  const b = Math.min(text.length, end + 60);
  return text.slice(a, b).trim();
}

// Textual cross-references: English-dictionary «see X» and Arabic
// «انظر X» only. A target root is asserted only when the target's
// normalized letters exactly equal a registered root's letters;
// otherwise the reference is kept with targetRoot null (unresolved),
// never guessed. Evidence is an exact substring around the match.
function extractCrossReferences(excerptText, rootByKey) {
  const text = String(excerptText || '');
  const { bare, map } = stripWithMap(text);
  const out = [];
  const seen = new Set();
  const patterns = [
    { re: /\bsee\s+(?:also\s+)?([ء-ي]{2,12})/gi, rule: 'english-see-reference-v1' },
    { re: /(?:^|[\s(])انظر\s+([ء-ي]{2,12})/g, rule: 'arabic-anzur-reference-v1' },
  ];
  for (const { re, rule } of patterns) {
    let m;
    while ((m = re.exec(bare)) !== null) {
      const targetText = m[1];
      const start = map[m.index] ?? 0;
      const endIdx = m.index + m[0].length - 1;
      const end = (map[endIdx] ?? start) + 1;
      const evidence = evidenceAround(text, start, end);
      const key = targetText + '|' + evidence;
      if (seen.has(key)) continue;
      seen.add(key);
      out.push({
        targetText,
        targetRoot: rootByKey.get(normalizeKey(targetText)) || null,
        evidence,
        rule,
        status: rootByKey.get(normalizeKey(targetText)) ? 'resolved-exact-root-letters' : 'unresolved-target',
      });
      if (out.length >= 8) return out;
    }
  }
  return out;
}

function headwordFromSource(source) {
  try {
    const path = new URL(source).pathname.replace(/^\/|\/$/g, '');
    return decodeURIComponent(path) || null;
  } catch {
    return null;
  }
}

// ——— load sources ———
const roots = readJson(join(DATA, 'roots.json'));
const rootByKey = new Map(roots.map((r) => [normalizeKey(r.letters.join('')), r.letters.join('-')]));
const meanings = loadMeaningsData().meanings || [];

const lexiconByRoot = new Map();
for (const file of readdirSync(join(DATA, 'lexicons')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  for (const rec of readJson(join(DATA, 'lexicons', file))) {
    lexiconByRoot.set(rec.root, { file, excerpts: rec.excerpts || [] });
  }
}

const semanticByRoot = new Map();
for (const file of readdirSync(join(DATA, 'semantic')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  const shard = readJson(join(DATA, 'semantic', file));
  for (const rec of shard.roots || []) semanticByRoot.set(rec.root, rec);
}

const lemmaEntriesByRoot = new Map();
let lemmaEntryCount = 0;
for (const file of readdirSync(join(DATA, 'lexical', 'lemmas')).filter((f) => f.endsWith('.json'))) {
  const shard = readJson(join(DATA, 'lexical', 'lemmas', file));
  for (const rec of shard.records || []) {
    if (!rec.meaning || !String(rec.meaning).trim()) continue;
    const entry = {
      id: 'dictionary-lemma:' + rec.id,
      lemmaId: rec.id,
      lemma: rec.lemma || rec.citationForm,
      citationForm: rec.citationForm,
      vocalizedForm: rec.vocalizedForm || null,
      root: rec.root,
      pattern: rec.pattern || null,
      posCodes: rec.posCodes || [],
      posLegacy: rec.posLegacy || null,
      meaning: rec.meaning,
      meaningStatus: 'lemma-meaning-recorded',
      source: rec.source || [],
      evidence: rec.evidence || null,
      provenance: rec.provenance || [],
      edition: null, volume: null, page: null,
    };
    if (!lemmaEntriesByRoot.has(rec.root)) lemmaEntriesByRoot.set(rec.root, []);
    lemmaEntriesByRoot.get(rec.root).push(entry);
    lemmaEntryCount++;
  }
}

// ——— build ———
mkdirSync(OUT, { recursive: true });
const perBook = {};
for (const b of BOOKS) perBook[b.id] = { book: b.book, short: b.short, entries: 0, roots: 0, definitions: 0, examples: 0, crossReferences: 0 };
const totals = {
  roots: roots.length, rootsWithEntries: 0, rootsWithoutEntries: 0,
  entries: 0, definitionsExtracted: 0, entriesWithoutDefinition: 0,
  examples: 0, entriesWithExamples: 0,
  textualCrossReferences: 0, textualCrossReferencesResolved: 0, textualCrossReferencesUnresolved: 0,
  rootCrossReferences: 0, lemmaEntries: lemmaEntryCount,
  senses: 0, sensesAttachedToEntry: 0, sensesUnassigned: 0,
  truncatedExcerpts: 0, editionKnown: 0, volumeKnown: 0, pageKnown: 0,
};
const relationCounts = {};
const shardMetas = [];

for (const letter of LETTERS) {
  const letterRoots = roots.filter((r) => r.letters[0] === letter);
  const records = [];
  for (const rootRec of letterRoots) {
    const hyphen = rootRec.letters.join('-');
    const lex = lexiconByRoot.get(hyphen);
    const semantic = semanticByRoot.get(hyphen) || { senses: [], relations: [] };
    const senses = semantic.senses || [];
    totals.senses += senses.length;

    const entries = [];
    if (lex) {
      const sorted = lex.excerpts
        .map((ex, excerptIndex) => ({ ex, excerptIndex }))
        .sort((a, b) => {
          const ba = BOOK_BY_NAME.get(a.ex.book);
          const bb = BOOK_BY_NAME.get(b.ex.book);
          return (ba ? ba.governingOrder : 99) - (bb ? bb.governingOrder : 99);
        });
      for (const { ex, excerptIndex } of sorted) {
        const book = BOOK_BY_NAME.get(ex.book);
        if (!book) throw new Error('unknown book in lexicons: ' + ex.book);
        const definition = extractDefinition(ex.text);
        const examples = extractExamples(ex.text);
        const crossReferences = extractCrossReferences(ex.text, rootByKey);
        const attachedSenses = senses
          .filter((s) => BOOK_BY_NAME.get(s.source)?.book === ex.book && s.status !== 'draft-unreviewed')
          .map((s) => s.id);
        const truncated = String(ex.text).trimEnd().endsWith('…');
        entries.push({
          id: `dictionary:${hyphen}:${book.id}:${excerptIndex}`,
          bookId: book.id,
          headword: headwordFromSource(ex.source),
          sourceUrl: ex.source,
          excerptRef: {
            file: 'data/lexicons/' + lex.file,
            root: hyphen,
            excerptIndex,
            textSha256: sha256(ex.text),
            textLength: ex.text.length,
            truncated,
quotationStatus: truncated ? 'excerpt-truncated-400' : 'excerpt-as-stored',
          },
          definition,
          examples,
          crossReferences,
          senseIds: attachedSenses,
          edition: null, volume: null, page: null,
        });
        const pb = perBook[book.id];
        pb.entries++;
        if (definition) { pb.definitions++; totals.definitionsExtracted++; }
        else totals.entriesWithoutDefinition++;
        pb.examples += examples.length;
        pb.crossReferences += crossReferences.length;
        totals.entries++;
        totals.examples += examples.length;
        if (examples.length) totals.entriesWithExamples++;
        totals.textualCrossReferences += crossReferences.length;
        totals.textualCrossReferencesResolved += crossReferences.filter((x) => x.targetRoot).length;
        totals.textualCrossReferencesUnresolved += crossReferences.filter((x) => !x.targetRoot).length;
        if (truncated) totals.truncatedExcerpts++;
        totals.sensesAttachedToEntry += attachedSenses.length;
      }
      for (const bookId of new Set(entries.map((e) => e.bookId))) perBook[bookId].roots++;
    }

    if (entries.length) totals.rootsWithEntries++;
    else totals.rootsWithoutEntries++;

    const attached = new Set(entries.flatMap((e) => e.senseIds));
    const unassignedSenses = senses.filter((s) => !attached.has(s.id));
    totals.sensesUnassigned += unassignedSenses.length;

    const rootCrossReferences = [];
    for (const v of rootRec.variants || []) {
      rootCrossReferences.push({
        kind: 'variant-dispute', targetText: v.form, targetRoot: null,
        tokens: v.tokens ?? null, note: v.note || null,
        sources: v.sources || null, status: 'documented-dispute-not-a-root',
      });
      relationCounts['variant-dispute'] = (relationCounts['variant-dispute'] || 0) + 1;
    }
    for (const v of rootRec.attributionNotes || []) {
      rootCrossReferences.push({
        kind: 'attribution-note', targetText: v.form, targetRoot: null,
        tokens: v.tokens ?? null, note: v.note || null,
        sources: v.sources || null, status: 'documented-attribution-difference',
      });
      relationCounts['attribution-note'] = (relationCounts['attribution-note'] || 0) + 1;
    }
    for (const rel of semantic.relations || []) {
      rootCrossReferences.push({
        kind: rel.type,
        targetText: rel.target,
        targetRoot: rel.targetRoot || null,
        status: rel.status,
        note: rel.note || null,
        sources: (rel.sources || []).map((s) => ({
          book: s.book, sourceUrl: s.sourceUrl || null,
          evidenceSnippet: s.evidenceSnippet || null, rule: s.rule || null,
        })),
      });
      relationCounts[rel.type] = (relationCounts[rel.type] || 0) + 1;
    }
    totals.rootCrossReferences += rootCrossReferences.length;

    const presentBookIds = [...new Set(entries.map((e) => e.bookId))];
    records.push({
      root: hyphen,
      letters: rootRec.letters,
      tier: rootRec.tier,
      status: entries.length ? 'entries-recorded' : 'no-dictionary-entry-recorded',
      emptyNote: entries.length ? null
        : 'لا مدخل معجم مسجل لهذا الجذر في بيانات المعاجم الحالية — حالة صريحة، لا مدخل مخترع',
      completeness: {
        entries: entries.length,
        booksPresent: presentBookIds,
        booksMissing: BOOKS.map((b) => b.id).filter((id) => !presentBookIds.includes(id)),
        definitionsExtracted: entries.filter((e) => e.definition).length,
        examples: entries.reduce((n, e) => n + e.examples.length, 0),
        textualCrossReferences: entries.reduce((n, e) => n + e.crossReferences.length, 0),
        lemmaEntries: (lemmaEntriesByRoot.get(hyphen) || []).length,
        editionKnown: 0, volumeKnown: 0, pageKnown: 0,
      },
      entries,
      lemmaEntries: lemmaEntriesByRoot.get(hyphen) || [],
      senses: senses.map((s) => ({
        id: s.id, level: s.level, lemma: s.lemma || null, lemmaId: s.lemmaId || null,
        text: s.text, source: s.source, sourceUrl: s.sourceUrl || null,
        quoteType: s.quoteType, status: s.status, evidence: s.evidence || null,
        attachedToEntry: attached.has(s.id),
      })),
      unassignedSenseIds: unassignedSenses.map((s) => s.id),
      rootCrossReferences,
    });
  }

  const shard = {
    letter,
    count: records.length,
    meta: {
      phase: 17,
      name: 'DICTIONARY SYSTEM',
      schemaVersion: 1,
      shardKey: 'first root letter',
      books: BOOKS,
      excerptTextStored: false,
      excerptTextNote: 'نص المقتطف لا يُكرَّر هنا؛ كل مدخل يربط بموضعه في data/lexicons وببصمة SHA-256 لنصه الحرفي',
      headwordBasis: 'مسار رابط المدخل في المصدر كما هو مسجل',
      definitionRule: DEFINITION_RULE,
      exampleRule: EXAMPLE_RULE,
      quotationStatusLabels: {
        'excerpt-truncated-400': 'مقتطف حرفي مقصوص في بيانات المعاجم عند 400 حرف كحد أقصى وعلامة … في آخره',
        'excerpt-as-stored': 'مقتطف حرفي كما هو في بيانات المعاجم',
      },
      lemmaLocationStatus: 'غير مسجل — معنى لمّة مسجل في بيانات المشروع/المدوّنة، لا مدخل طبعة معجم',
    },
    roots: records,
  };
  const file = letter + '.json';
  const json = JSON.stringify(shard);
  writeFileSync(join(OUT, file), json);
  shardMetas.push({
    letter, file, roots: records.length,
    entries: records.reduce((n, r) => n + r.entries.length, 0),
    bytes: statSync(join(OUT, file)).size,
    sha256: sha256(json),
  });
}

const index = {
  meta: {
    phase: 17,
    name: 'DICTIONARY SYSTEM',
    schemaVersion: 1,
    builtAt: new Date().toISOString(),
    shardKey: 'first root letter',
    governingOrder: BOOKS.map((b) => b.short),
    books: BOOKS,
    ...totals,
    perBook,
    relationCounts,
    fieldCompleteness: {
      dictionary: totals.entries,
      edition: 0,
      volume: 0,
      page: 0,
      entry: totals.entries,
      definitionExtracted: totals.definitionsExtracted,
      evidenceExcerptRef: totals.entries,
      references: totals.textualCrossReferences + totals.rootCrossReferences,
    },
    extractionRules: {
      definition: DEFINITION_RULE,
      examples: EXAMPLE_RULE,
      crossReferences: 'english-see-reference-v1 + arabic-anzur-reference-v1؛ الهدف جذر فقط عند تطابق حروفه المطبّعة حرفيًا مع جذر مسجل، وإلا unresolved بلا تخمين',
      headword: 'مسار رابط المدخل في المصدر مفكوك الترميز كما هو',
    },
    limitations: [
      'المقتطفات الحالية أفضل 4 كتب عربية لكل جذر + الإنجليزي من بناء المعاجم القائم؛ غياب كتاب هنا لا يعني غياب مدخل في الكتاب نفسه',
      'الطبعة والمجلد والصفحة غير مسجلة لأي مدخل — null صريح في كل سجل',
      'التعريف المستخرج موجود فقط حيث يطابق المقتطف قاعدة «رأس: معنى» الصارمة؛ غيابه لا يعني غياب المعنى من نص المقتطف',
      'الأمثلة مستخرجة بعلامات صريحة فقط وبحد مثالين؛ ليست حصرًا لكل شواهد المدخل',
      'مداخل اللمّات 60 فقط حيث سُجّل معنى لمّة؛ باقي اللمّات بلا مدخل معجمي مسجل',
    ],
    sources: ['SRC-LEXICON-DATASET-HF', 'SRC-HAWRAMANI', 'SRC-PROJECT-ORIGINAL', 'SRC-QURAN-CORPUS-DD'],
  },
  shards: shardMetas,
};
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index, null, 2));
console.log(JSON.stringify({ totals, perBook, relationCounts, shards: shardMetas.length }, null, 2));
