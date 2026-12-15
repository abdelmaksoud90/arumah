// build-evidence.mjs — Phase 19 EVIDENCE SYSTEM
// Unified, resolvable evidence over data already on disk only:
//  - Qur'an: one record per byRoot root-verse link. The verse text is
//    hash-linked to data/quran.json and verified byte-identical to
//    data/raw/quran-text-simple.json; root attribution is explicitly
//    corpus attribution, not part of the Qur'anic text itself.
//  - Dictionary: one record per Phase 17 dictionary entry, plus one
//    record per explicitly marked example/evidence snippet inside an
//    entry. Snippets stay dictionary-attributed excerpt evidence; a
//    snippet mentioning hadith/poetry/prose is never reclassified as
//    authenticated Hadith/Poetry/Prose evidence.
//  - Poetry/Prose: one record per verified root link in the pinned
//    Arabic Wikisource literature layer (CC BY-SA 4.0 transcription).
//  - Hadith, Inscription: explicit unsupported states. No licensed
//    documented source for them is on disk, so nothing is invented.
// Every record carries type, root link, quote hash-link, source IDs,
// location, authenticity status + Arabic label, and an ordered
// provenance chain. Sense claims link only to evidence IDs that
// resolve; draft/project claims remain labelled as such.
// Run: node scripts/build-evidence.mjs

import { readFileSync, writeFileSync, mkdirSync, readdirSync, unlinkSync, existsSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const OUT = join(DATA, 'evidence');
const LETTERS = ['أ','ب','ت','ث','ج','ح','خ','د','ذ','ر','ز','س','ش','ص','ض','ط','ظ','ع','غ','ف','ق','ك','ل','م','ن','ه','و','ي'];
const UNSUPPORTED_TYPES = ['hadith', 'inscription'];

const TYPE_LABELS = {
  quran: 'شواهد قرآنية',
  hadith: 'شواهد حديثية',
  poetry: 'شواهد شعرية',
  prose: 'شواهد نثرية',
  dictionary: 'شواهد معجمية',
  inscription: 'شواهد نقشية',
};
const AUTHENTICITY = {
  'quran-verbatim':
    'نص قرآني حرفي؛ نسبة الجذر من المدوّنة',
  'dictionary-excerpt':
    'مقتطف معجمي مسجل؛ الطبعة والمجلد والصفحة غير مسجلة',
  'dictionary-snippet':
    'شريحة داخل مقتطف معجمي؛ ليست توثيقًا مستقلًا لحديث أو شعر أو نثر',
  'poetry-wikisource':
    'بيت منقول من مراجعة محددة في ويكي مصدر العربية؛ العمل الأصلي ملك عام والتفريغ CC BY-SA 4.0، وربط الجذر تحليلي متحقق',
  'prose-wikisource':
    'مقطع نثري منقول من مراجعة محددة في ويكي مصدر العربية؛ العمل الأصلي ملك عام والتفريغ CC BY-SA 4.0، وربط الجذر تحليلي متحقق',
  'unsupported-no-licensed-documented-source':
    'لا مصدر موثق مرخّص بعد',
};
const UNSUPPORTED = Object.fromEntries(UNSUPPORTED_TYPES.map((type) => [type, {
  type,
  label: TYPE_LABELS[type],
  status: 'unsupported-no-licensed-documented-source',
  authenticityStatus: 'unsupported-no-licensed-documented-source',
  authenticityLabel: AUTHENTICITY['unsupported-no-licensed-documented-source'],
  count: 0,
  reason: 'لا مصدر موثق مرخّص بعد على القرص ولا مصدر معتمد لهذا النوع في سجل المصادر؛ يدخل فقط بقاعدة مقام التغطية في مرحلته بعد إثبات الهوية والترخيص والمصدر.',
}]));

function readJson(p) { return JSON.parse(readFileSync(p, 'utf8')); }
function sha256(t) { return createHash('sha256').update(t, 'utf8').digest('hex'); }
function fail(msg) { throw new Error('build-evidence: ' + msg); }

// ——— load and verify inputs ———
const roots = readJson(join(DATA, 'roots.json'));
const quran = readJson(join(DATA, 'quran.json'));
const rawQuran = readJson(join(DATA, 'raw', 'quran-text-simple.json'));
const dictIndex = readJson(join(DATA, 'dictionary', 'index.json'));
const literature = readJson(join(DATA, 'literature', 'index.json'));
const literatureByRoot = new Map();
for (const record of literature.records) {
  for (const link of record.rootLinks) {
    if (!literatureByRoot.has(link.root)) literatureByRoot.set(link.root, []);
    literatureByRoot.get(link.root).push({ record, link });
  }
}
const BOOKS = dictIndex.meta.books;
const bookById = new Map(BOOKS.map((b) => [b.id, b]));

if (!Array.isArray(roots) || roots.length !== 9302) fail('roots count is not 9302');
if (!rawQuran.quran || rawQuran.quran.length !== 6236) fail('raw Qur’an verse count is not 6236');
const rawByRef = new Map();
for (const v of rawQuran.quran) {
  const ref = v.chapter + ':' + v.verse;
  if (rawByRef.has(ref)) fail('duplicate raw verse ' + ref);
  rawByRef.set(ref, v.text);
}
const verseRefs = Object.keys(quran.verses || {});
if (verseRefs.length !== 6236) fail('quran.json verse count is not 6236');
for (const ref of verseRefs) {
  if (!rawByRef.has(ref)) fail('quran.json verse absent from raw file: ' + ref);
  if (quran.verses[ref] !== rawByRef.get(ref)) fail('quran.json text differs from raw file: ' + ref);
}

const rootByHyphenated = new Map();
for (const r of roots) {
  const h = (r.letters || []).join('-');
  if (!h || rootByHyphenated.has(h)) fail('missing/duplicate root ' + h);
  rootByHyphenated.set(h, r);
}

const dictByRoot = new Map();
for (const letter of LETTERS) {
  const shard = readJson(join(DATA, 'dictionary', letter + '.json'));
  for (const rec of shard.roots) {
    if (dictByRoot.has(rec.root)) fail('duplicate dictionary root ' + rec.root);
    dictByRoot.set(rec.root, rec);
  }
}
if (dictByRoot.size !== roots.length) fail('dictionary roots do not cover all roots');

const lexiconByRoot = new Map();
for (const file of readdirSync(join(DATA, 'lexicons')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  for (const rec of readJson(join(DATA, 'lexicons', file))) lexiconByRoot.set(rec.root, rec.excerpts || []);
}

// Lexical form evidence is summarized, not duplicated as citations:
// its verse lists are capped at 50 in Phase 9, so presenting the cap
// as a complete citation list would be false. The word page renders
// the actual form record with its truncation status.
const formEvidenceByRoot = new Map();
const formEvidenceTotals = {
  formsWithEvidence: 0,
  rootedFormsWithEvidence: 0,
  rootlessFormsWithEvidence: 0,
  listedVerseRefs: 0,
  verseCountTotal: 0,
  truncatedForms: 0,
};
for (const file of readdirSync(join(DATA, 'lexical', 'forms')).filter((f) => f.endsWith('.json'))) {
  for (const form of readJson(join(DATA, 'lexical', 'forms', file)).records || []) {
    if (!form.evidence) continue;
    formEvidenceTotals.formsWithEvidence++;
    formEvidenceTotals.listedVerseRefs += (form.evidence.verses || []).length;
    formEvidenceTotals.verseCountTotal += form.evidence.verseCount || 0;
    if (form.evidence.versesTruncated) formEvidenceTotals.truncatedForms++;
    if (form.root) {
      formEvidenceTotals.rootedFormsWithEvidence++;
      const s = formEvidenceByRoot.get(form.root) || {
        forms: 0, listedVerseRefs: 0, verseCountTotal: 0, truncatedForms: 0,
      };
      s.forms++;
      s.listedVerseRefs += (form.evidence.verses || []).length;
      s.verseCountTotal += form.evidence.verseCount || 0;
      if (form.evidence.versesTruncated) s.truncatedForms++;
      formEvidenceByRoot.set(form.root, s);
    } else {
      formEvidenceTotals.rootlessFormsWithEvidence++;
    }
  }
}

mkdirSync(OUT, { recursive: true });

const totals = {
  roots: 0,
  records: 0,
  byType: { quran: 0, hadith: 0, poetry: 0, prose: 0, dictionary: 0, inscription: 0 },
  dictionaryEntries: 0,
  dictionaryExamples: 0,
  rootsWithQuran: 0,
  rootsWithPoetry: 0,
  rootsWithProse: 0,
  rootsWithLiterature: 0,
  rootsWithDictionary: 0,
  rootsWithBoth: 0,
  rootsWithNeither: 0,
  rootsWithUnsupportedTypesExplicit: 0,
  authenticityLabelled: 0,
  unresolved: 0,
  claimLinks: 0,
  claimsWithResolvedEvidence: 0,
  claimsWithoutEvidenceRecord: 0,
  illustrativeExamplesExcluded: 0,
  timelineStationsExcluded: 0,
};
const claimStatusTotals = {};
const shardMetas = [];

const shardMetaBase = {
  phase: 19,
  name: 'EVIDENCE SYSTEM',
  schemaVersion: 1,
  shardKey: 'first root letter; oversized أ/ع/ق split by second-letter parity into 1/2',
  typeLabels: TYPE_LABELS,
  authenticityLabels: AUTHENTICITY,
  unsupportedTypes: UNSUPPORTED,
  quoteRefFiles: {
    quran: 'data/quran.json (متحقق حرفيًا من data/raw/quran-text-simple.json)',
    dictionary: 'data/lexicons/<حرف الجذر الأول>.json؛ location.excerptIndex موضع المقتطف فيه',
    poetry: 'data/literature/index.json؛ location.recordId ومراجعة ويكي مصدر في location',
    prose: 'data/literature/index.json؛ location.recordId ومراجعة ويكي مصدر في location',
  },
  recordSchema: 'السجل داخل جذر أب: root هو جذر السجل الأب، وغياب lemmaId/formId يعني null، والمصدر provenance[0] وسلسلة المصدر provenance كاملة، وsupports يحدده subtype في subtypeSupports، وlocation للقرآن مرجع سورة:آية وللمعجم موضع المدخل المسجل',
  subtypeSupports: {
    'root-verse': 'root-attested-in-verse',
    entry: 'dictionary-entry-for-root',
    example: 'explicitly-marked-example-inside-dictionary-excerpt',
    verse: 'root-attested-in-poetry-verse',
    passage: 'root-attested-in-prose-passage',
  },
  datingBasis: 'datingAuthorDeath وفاة المؤلف فقط حيث أثبتها سجل المصادر؛ حدّ أقصى لتسجيل المدخل لا تاريخ نشأة المعنى، وnull يعني غير مؤرخ في السجل',
  books: BOOKS.map((b) => ({
    id: b.id, short: b.short, author: b.author, authorDeath: b.authorDeath,
    governingOrder: b.governingOrder, edition: null, volume: null, page: null,
  })),
  methods: {
    quran: 'quran-root-verse-v1: سجل لكل رابط جذر–آية في data/quran.json byRoot؛ النص مربوط ببصمة SHA-256 ومتحقق حرفيًا من data/raw/quran-text-simple.json، ونسبة الجذر موسومة نسبة مدوّنة لا جزءًا من النص',
    dictionaryEntry: 'dictionary-entry-v1: سجل لكل مدخل Phase 17؛ المقتطف مربوط بملفه وموضعه وبصمته، والطبعة والمجلد والصفحة null صريح، والتأريخ بوفاة المؤلف فقط حيث أثبتها سجل المصادر',
    dictionaryExample: 'dictionary-example-v1: سجل لكل شريحة شاهد/مثال بعلامة صريحة داخل مقتطف معجمي؛ تبقى منسوبة للمعجم ولا تُعاد تسميتها حديثًا أو شعرًا أو نثرًا موثقًا',
    literature: 'literature-root-link-v1: سجل لكل رابط جذر–بيت/مقطع متحقق في data/literature/index.json؛ النص والعمل والمؤلف والمراجعة والرخصة والصيغ المطابقة ظاهرة، وربط الجذر تحليلي لا مراجعة بشرية لكل موضع',
    unsupported: 'unsupported-type-v1: الأنواع بلا مصدر موثق مرخّص معتمد تظهر صراحة بعدد صفر وسبب، ولا تُخفى ولا تُملأ بمصدر غير معتمد',
    claimLinks: 'claim-evidence-link-v1: الحس يرتبط فقط بمعرّف شاهد يحل في هذه الطبقة؛ المسودة وشرح المشروع بلا سجل شاهد يبقيان موسومين كما هما',
  },
  limitations: [
    'شواهد القرآن روابط جذر–آية من المدوّنة؛ لا تدعي أن كل صيغة للجذر في الآية محللة هنا، ونسبة الجذر ليست جزءًا من نص المصحف.',
    'شواهد المعاجم مقتطفات مسجلة (أفضل 4 كتب عربية لكل جذر + الإنجليزي، مقصوصة عند 400 حرف حيث وُسمت)؛ غياب كتاب هنا لا يعني غيابه من الكتاب نفسه، والطبعة والمجلد والصفحة غير مسجلة.',
    'شرائح الشواهد داخل المقتطفات المعجمية ليست توثيقًا مستقلًا لحديث أو شعر أو نثر؛ لا سلسلة ولا مصدر مرخّص مستقل لها على القرص.',
    'الشعر والنثر بداية موثقة من ويكي مصدر العربية (ثلاث معلقات وعمل نثري وباب من كليلة ودمنة) لا مكتبة شاملة؛ الحديث والنقوش صفر صريح حتى يدخل مصدر موثق مرخّص.',
    'أدلة الصيغ المعجمية ملخصة بعدّها وحالة قصّها؛ قوائم آيات الصيغة مقصوصة عند 50 في طبقة Phase 9 فلا تُعرض كقائمة كاملة.',
    'الأمثلة التوضيحية ومحطات الخط الزمني المسودة/إعادة البناء ليست شواهد منقولة ولا تدخل سجلات الأدلة.',
  ],
};

const SPLIT_LETTERS = new Set(['أ', 'ع', 'ق']);
const shardGroups = [];
for (const letter of LETTERS) {
  if (SPLIT_LETTERS.has(letter)) {
    shardGroups.push({ letter, key: letter + '1', part: 0 });
    shardGroups.push({ letter, key: letter + '2', part: 1 });
  } else shardGroups.push({ letter, key: letter, part: null });
}
for (const group of shardGroups) {
  const letter = group.letter;
  const records = [];
  const letterRoots = roots
    .filter((r) => r.letters[0] === letter &&
      (group.part === null || LETTERS.indexOf(r.letters[1]) % 2 === group.part))
    .sort((a, b) => a.letters.join('-').localeCompare(b.letters.join('-'), 'ar'));

  for (const rootRec of letterRoots) {
    const root = rootRec.letters.join('-');
    const dict = dictByRoot.get(root);
    if (!dict) fail('dictionary record missing for ' + root);
    const evidence = [];
    const evidenceIds = new Set();
    const add = (rec) => {
      if (evidenceIds.has(rec.id)) fail('duplicate evidence id ' + rec.id);
      if (!rec.authenticityStatus || !rec.authenticityLabel ||
          AUTHENTICITY[rec.authenticityStatus] !== rec.authenticityLabel) {
        fail('authenticity label missing/mismatched: ' + rec.id);
      }
      if (!rec.location || !rec.provenance?.length ||
          !rec.quoteRef?.textSha256) fail('incomplete evidence record ' + rec.id);
      evidenceIds.add(rec.id);
      evidence.push(rec);
      totals.records++;
      totals.byType[rec.type]++;
      totals.authenticityLabelled++;
    };

    // Qur'anic root-verse evidence.
    const verseList = (quran.byRoot || {})[root] || [];
    const seenVerses = new Set();
    for (const ref of verseList) {
      if (seenVerses.has(ref)) fail('duplicate byRoot verse ' + root + ' ' + ref);
      seenVerses.add(ref);
      const text = quran.verses[ref];
      if (typeof text !== 'string' || text !== rawByRef.get(ref)) {
        fail('unresolved/non-verbatim verse ' + root + ' ' + ref);
      }
      const [sura, aya] = ref.split(':').map(Number);
      add({
        id: 'evidence:quran:' + root + ':' + ref,
        type: 'quran',
        subtype: 'root-verse',
        location: ref,
        quoteRef: {
          textSha256: sha256(text),
          textLength: text.length,
          truncated: false,
        },
        authenticityStatus: 'quran-verbatim',
        authenticityLabel: AUTHENTICITY['quran-verbatim'],
        provenance: ['SRC-QURAN-TEXT-SIMPLE', 'SRC-QURAN-CORPUS-DD'],
      });
    }

    // Dictionary entry + explicitly marked snippet evidence.
    const excerpts = lexiconByRoot.get(root) || [];
    for (const entry of dict.entries) {
      const book = bookById.get(entry.bookId);
      if (!book) fail('unknown dictionary book ' + entry.bookId);
      const excerpt = excerpts[entry.excerptRef.excerptIndex];
      if (!excerpt) fail('dictionary excerpt missing: ' + entry.id);
      if (sha256(excerpt.text) !== entry.excerptRef.textSha256) {
        fail('dictionary excerpt hash mismatch: ' + entry.id);
      }
      if (entry.edition !== null || entry.volume !== null || entry.page !== null) {
        fail('dictionary edition/volume/page unexpectedly recorded: ' + entry.id);
      }
      const entryEvidenceId = 'evidence:' + entry.id;
      add({
        id: entryEvidenceId,
        type: 'dictionary',
        subtype: 'entry',
        location: {
          headword: entry.headword,
          excerptIndex: entry.excerptRef.excerptIndex,
          sourceUrl: entry.sourceUrl,
          edition: null,
          volume: null,
          page: null,
        },
        quoteRef: {
          textSha256: entry.excerptRef.textSha256,
          textLength: entry.excerptRef.textLength,
          truncated: entry.excerptRef.truncated,
        },
        authenticityStatus: 'dictionary-excerpt',
        authenticityLabel: AUTHENTICITY['dictionary-excerpt'],
        provenance: [entry.bookId, 'SRC-LEXICON-DATASET-HF'],
        datingAuthorDeath: book.authorDeath,
      });
      totals.dictionaryEntries++;

      (entry.examples || []).forEach((example, exampleIndex) => {
        if (!excerpt.text.includes(example.text)) {
          fail('dictionary example is not a verbatim slice: ' + entry.id + ' #' + exampleIndex);
        }
        add({
          id: 'evidence:dictionary-example:' + root + ':' + entry.bookId + ':' +
            entry.excerptRef.excerptIndex + ':' + exampleIndex,
          type: 'dictionary',
          subtype: 'example',
          location: {
            headword: entry.headword,
            excerptIndex: entry.excerptRef.excerptIndex,
            exampleIndex,
            marker: example.marker,
            kind: example.kind,
            sourceUrl: entry.sourceUrl,
            edition: null,
            volume: null,
            page: null,
          },
        quoteRef: {
            text: example.text,
            textSha256: sha256(example.text),
            textLength: example.text.length,
            truncated: !!example.truncated,
          },
          authenticityStatus: 'dictionary-snippet',
          authenticityLabel: AUTHENTICITY['dictionary-snippet'],
          provenance: [entry.bookId, 'SRC-LEXICON-DATASET-HF'],
          datingAuthorDeath: book.authorDeath,
        });
        totals.dictionaryExamples++;
      });
    }

    // Poetry/prose evidence from the pinned Wikisource layer.
    for (const { record, link } of literatureByRoot.get(root) || []) {
      add({
        id: 'evidence:' + record.id + ':' + root,
        type: record.type,
        subtype: record.kind,
        location: {
          recordId: record.id,
          workId: record.workId,
          title: record.title,
          author: record.author,
          sequence: record.sequence,
          section: record.section,
          sourceUrl: record.sourceUrl,
          revisionId: record.revisionId,
          revisionTimestamp: record.revisionTimestamp,
          license: record.license,
          licenseUrl: record.licenseUrl,
          matchedForms: link.matches,
        },
        quoteRef: {
          textSha256: record.textSha256,
          textLength: record.text.length,
          truncated: false,
        },
        authenticityStatus: record.type + '-wikisource',
        authenticityLabel: AUTHENTICITY[record.type + '-wikisource'],
        provenance: [record.workId, record.sourceId] /* convergence: chain like dictionary [book, dataset] */,
      });
    }

    // Sense claim links: only to evidence IDs that resolve here.
    const entryEvidenceBySense = new Map();
    for (const entry of dict.entries) {
      for (const senseId of entry.senseIds || []) {
        entryEvidenceBySense.set(senseId, 'evidence:' + entry.id);
      }
    }
    const claimLinks = (dict.senses || []).map((sense) => {
      const ids = [];
      if (entryEvidenceBySense.has(sense.id)) ids.push(entryEvidenceBySense.get(sense.id));
      const firstVerse = sense.evidence?.firstVerse || null;
      if (firstVerse) {
        const qid = 'evidence:quran:' + root + ':' + firstVerse;
        if (evidenceIds.has(qid) && !ids.includes(qid)) ids.push(qid);
      }
      for (const id of ids) if (!evidenceIds.has(id)) fail('claim evidence does not resolve: ' + sense.id + ' -> ' + id);
      totals.claimLinks++;
      claimStatusTotals[sense.status] = (claimStatusTotals[sense.status] || 0) + 1;
      if (ids.length) totals.claimsWithResolvedEvidence++;
      else totals.claimsWithoutEvidenceRecord++;
      return {
        claimId: sense.id,
        claimType: 'sense',
        level: sense.level,
        lemmaId: sense.lemmaId || null,
        status: sense.status,
        evidenceIds: ids,
        supportStatus: ids.length
          ? 'linked-to-resolved-evidence'
          : 'no-evidence-record-labelled-as-recorded',
      };
    });

    const counts = {
      quran: evidence.filter((e) => e.type === 'quran').length,
      hadith: 0,
      poetry: evidence.filter((e) => e.type === 'poetry').length,
      prose: evidence.filter((e) => e.type === 'prose').length,
      dictionary: evidence.filter((e) => e.type === 'dictionary').length,
      inscription: 0,
      total: evidence.length,
    };
    totals.roots++;
    if (counts.quran) totals.rootsWithQuran++;
    if (counts.poetry) totals.rootsWithPoetry++;
    if (counts.prose) totals.rootsWithProse++;
    if (counts.poetry || counts.prose) totals.rootsWithLiterature++;
    if (counts.dictionary) totals.rootsWithDictionary++;
    if (counts.quran && counts.dictionary) totals.rootsWithBoth++;
    if (!counts.quran && !counts.dictionary) totals.rootsWithNeither++;
    totals.rootsWithUnsupportedTypesExplicit++;
    const illustrativeExamples = (rootRec.examples || []).length;
    const timelineStations = (rootRec.timeline || []).length;
    totals.illustrativeExamplesExcluded += illustrativeExamples;
    totals.timelineStationsExcluded += timelineStations;

    records.push({
      root,
      letters: rootRec.letters,
      status: counts.total ? 'evidence-recorded' : 'no-evidence-recorded',
      emptyNote: counts.total ? null
        : 'لا شاهد قرآني ولا مدخل معجمي مسجل لهذا الجذر في البيانات الحالية — لا شاهد مخترع، والأنواع غير المدعومة صريحة أدناه.',
      counts,
      unsupportedTypes: [...UNSUPPORTED_TYPES],
      formEvidenceSummary: formEvidenceByRoot.get(root) || {
        forms: 0, listedVerseRefs: 0, verseCountTotal: 0, truncatedForms: 0,
      },
      claimLinks,
      excludedNonEvidence: {
        illustrativeExamples,
        timelineStations,
        note: 'الأمثلة التوضيحية ومحطات الخط الزمني ليست شواهد منقولة ولا تدخل سجلات الأدلة.',
      },
      evidence,
    });
  }

  const shard = { letter, key: group.key, count: records.length, meta: shardMetaBase, roots: records };
  const raw = JSON.stringify(shard) + '\n';
  if (Buffer.byteLength(raw, 'utf8') > 3600000) fail('evidence shard over budget: ' + group.key);
  writeFileSync(join(OUT, group.key + '.json'), raw, 'utf8');
  shardMetas.push({
    letter,
    key: group.key,
    file: group.key + '.json',
    roots: records.length,
    records: records.reduce((a, r) => a + r.evidence.length, 0),
    bytes: Buffer.byteLength(raw, 'utf8'),
    sha256: sha256(raw),
  });
}

for (const letter of SPLIT_LETTERS) {
  const stale = join(OUT, letter + '.json');
  if (existsSync(stale)) unlinkSync(stale);
}
if (totals.roots !== 9302) fail('evidence roots total mismatch');
if (totals.byType.quran !== 44056) fail('Qur’anic evidence total mismatch: ' + totals.byType.quran);
if (totals.dictionaryEntries !== 34884) fail('dictionary entry evidence total mismatch');
if (totals.dictionaryExamples !== 3577) fail('dictionary example evidence total mismatch: ' + totals.dictionaryExamples);
if (totals.byType.dictionary !== 38461) fail('dictionary evidence total mismatch: ' + totals.byType.dictionary);
const literaturePoetryLinks = literature.records.filter((r) => r.type === 'poetry')
  .reduce((a, r) => a + r.rootLinks.length, 0);
const literatureProseLinks = literature.records.filter((r) => r.type === 'prose')
  .reduce((a, r) => a + r.rootLinks.length, 0);
if (totals.byType.poetry !== literaturePoetryLinks) fail('poetry evidence total mismatch');
if (totals.byType.prose !== literatureProseLinks) fail('prose evidence total mismatch');
if (totals.records !== 82517 + literature.meta.totals.rootRecordLinks) {
  fail('evidence records total mismatch: ' + totals.records);
}
if (UNSUPPORTED_TYPES.some((t) => totals.byType[t] !== 0)) fail('unsupported type has records');
if (totals.authenticityLabelled !== totals.records) fail('authenticity labels are not 100%');
if (totals.claimLinks !== 9266) fail('sense claim links total mismatch: ' + totals.claimLinks);

const index = {
  meta: {
    ...shardMetaBase,
    roots: totals.roots,
    records: totals.records,
    byType: totals.byType,
    dictionaryEntries: totals.dictionaryEntries,
    dictionaryExamples: totals.dictionaryExamples,
    rootsWithQuran: totals.rootsWithQuran,
    rootsWithPoetry: totals.rootsWithPoetry,
    rootsWithProse: totals.rootsWithProse,
    rootsWithLiterature: totals.rootsWithLiterature,
    literature: literature.meta.totals,
    rootsWithDictionary: totals.rootsWithDictionary,
    rootsWithBoth: totals.rootsWithBoth,
    rootsWithNeither: totals.rootsWithNeither,
    rootsWithUnsupportedTypesExplicit: totals.rootsWithUnsupportedTypesExplicit,
    authenticityLabelled: totals.authenticityLabelled,
    unresolved: totals.unresolved,
    claimLinks: totals.claimLinks,
    claimsWithResolvedEvidence: totals.claimsWithResolvedEvidence,
    claimsWithoutEvidenceRecord: totals.claimsWithoutEvidenceRecord,
    claimStatusTotals,
    formEvidenceTotals,
    illustrativeExamplesExcluded: totals.illustrativeExamplesExcluded,
    timelineStationsExcluded: totals.timelineStationsExcluded,
    sources: [
      { id: 'SRC-QURAN-TEXT-SIMPLE', role: 'نص المصحف الحرفي' },
      { id: 'SRC-QURAN-CORPUS-DD', role: 'نسبة الجذر/الصيغة إلى الآيات' },
      { id: 'SRC-LEXICON-DATASET-HF', role: 'مجموعة مقتطفات المعاجم الرقمية' },
      { id: 'SRC-AR-WIKISOURCE-CC-BY-SA', role: 'شواهد الشعر والنثر من ويكي مصدر العربية CC BY-SA 4.0' },
      ...BOOKS.map((b) => ({ id: b.id, role: 'كتاب معجمي', short: b.short, authorDeath: b.authorDeath })),
    ],
  },
  shards: shardMetas,
};
writeFileSync(join(OUT, 'index.json'), JSON.stringify(index) + '\n', 'utf8');
console.log(JSON.stringify({ totals, claimStatusTotals, formEvidenceTotals, shards: shardMetas.length }, null, 2));
