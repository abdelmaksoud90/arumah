/* Phase 29 — ADVANCED SEARCH: بحث متقدم موحد فوق جذور
   ولمّات وصيغ مسجلة فقط، بمعايير مركبة وأنماط مطابقة
   معلنة وترتيب حتمي وعدد كلي دقيق وتصفح يستوعب الكل.
   لا نتيجة مولّدة ولا إسقاط صامت ولا تغيير لبحث الرئيسية. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex');
const stripMarks = (s) => String(s == null ? '' : s).normalize('NFC')
  .replace(/[ً-ٰٟـۖ-ۭ]/g, '').trim();
const norm = (s) => stripMarks(s)
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
const rootKey = (s) => norm(String(s == null ? '' : s).replace(/[-\s]/g, ''));
const tokens = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const roots = read('data/roots.json');
const meaningsData = loadMeaningsData();
const quran = read('data/quran.json');
const coverage = read('data/analyzer-coverage.json');
const lexicalIndex = read('data/lexical/index.json');
const semanticIndex = read('data/semantic/index.json');
const evolutionIndex = read('data/evolution/index.json');
const dictionaryIndex = read('data/dictionary/index.json');
const evidenceIndex = read('data/evidence/index.json');
const meaningByRoot = {};
for (const m of meaningsData.meanings) meaningByRoot[m.root] = m;

const BOOKS = [
  ['SRC-DICT-MUFRADAT', 'المفردات في غريب القرآن'],
  ['SRC-DICT-TAJ', 'تاج العروس'],
  ['SRC-DICT-LISAN', 'لسان العرب'],
  ['SRC-DICT-MUHKAM', 'المحكم والمحيط الأعظم'],
  ['SRC-DICT-SIHAH', 'تاج اللغة وصحاح العربية'],
  ['SRC-DICT-ASAS', 'أساس البلاغة'],
  ['SRC-DICT-QAMUS', 'القاموس المحيط'],
  ['SRC-DICT-AYN', 'كتاب العين'],
  ['SRC-DICT-ENGLISH', 'المعجم العربي الإنجليزي']
];
const EVIDENCE_TYPES = [
  ['quran', 'شواهد قرآنية'], ['dictionary', 'شواهد معجمية'],
  ['hadith', 'شواهد حديثية — لا مصدر موثق مرخّص بعد'],
  ['poetry', 'شواهد شعرية — لا مصدر موثق مرخّص بعد'],
  ['prose', 'شواهد نثرية — لا مصدر موثق مرخّص بعد'],
  ['inscription', 'شواهد نقشية — لا مصدر موثق مرخّص بعد']
];
const PERIODS = [
  ['quran-text', 'النص القرآني'],
  ['dict-1066', 'سجل معجمي بحلول 1066م (وفاة المؤلف)'],
  ['dict-1311', 'سجل معجمي بحلول 711هـ/1311م (وفاة المؤلف)'],
  ['dict-1790', 'سجل معجمي بحلول 1790م (وفاة المؤلف)'],
  ['dict-undated', 'سجل معجمي غير مؤرخ في سجل المصادر'],
  ['proposed-pre-islam', 'قبل الإسلام — فترة مقترحة/إعادة بناء موسومة'],
  ['proposed-medieval', 'العصر الوسيط — فترة مقترحة في مسودة'],
  ['proposed-modern', 'العصر الحديث — فترة مقترحة في مسودة'],
  ['proposed-contemporary', 'المعاصر — فترة مقترحة في مسودة'],
  ['undated-other', 'سجل آخر غير مؤرخ']
];
const FIELDS = semanticIndex.meta.fields.map((f) => [f.id, f.label]);

function loadLayer(layer, index) {
  const byRoot = {};
  for (const sh of index.shards) {
    const d = read('data/' + layer + '/' + sh.file);
    for (const r of d.roots) byRoot[r.root] = r;
  }
  return byRoot;
}
const semanticByRoot = loadLayer('semantic', semanticIndex);
const evolutionByRoot = loadLayer('evolution', evolutionIndex);
const dictionaryByRoot = loadLayer('dictionary', dictionaryIndex);
const evidenceByRoot = loadLayer('evidence', evidenceIndex);

function periodIdsFor(rootName) {
  const out = new Set();
  const ev = evolutionByRoot[rootName];
  if (!ev) return [];
  for (const e of ev.entries) {
    if (e.k === 'quran-attestation' || e.k === 'lemma-contextual-sense' ||
        e.k === 'quran-occurrence-unlinked') out.add('quran-text');
    else if (e.k === 'dictionary-attestation') {
      if (e.d && e.d.y === 1066) out.add('dict-1066');
      else if (e.d && e.d.y === 1311) out.add('dict-1311');
      else if (e.d && e.d.y === 1790) out.add('dict-1790');
      else out.add('dict-undated');
    } else if (e.p && e.p.includes('قبل الإسلام')) out.add('proposed-pre-islam');
    else if (e.p && e.p.includes('العصر الوسيط')) out.add('proposed-medieval');
    else if (e.p && e.p.includes('العصر الحديث')) out.add('proposed-modern');
    else if (e.p && e.p.includes('المعاصر')) out.add('proposed-contemporary');
    else if (e.d && e.d.y === 1066) out.add('dict-1066');
    else if (e.d && e.d.y === 1311) out.add('dict-1311');
    else if (e.d && e.d.y === 1790) out.add('dict-1790');
    else out.add('undated-other');
  }
  return PERIODS.map((p) => p[0]).filter((id) => out.has(id));
}

const rootAttrs = {};
for (const r of roots) {
  const hyphen = r.letters.join('-');
  const dict = dictionaryByRoot[hyphen];
  const ev = evidenceByRoot[hyphen];
  const sem = semanticByRoot[hyphen];
  const meaning = meaningByRoot[hyphen] || null;
  const sources = new Set();
  if (dict && dict.entries.length) sources.add('SRC-LEXICON-DATASET-HF');
  if (ev) for (const e of ev.evidence) for (const s of e.provenance || []) sources.add(s);
  if (meaning) sources.add('SRC-PROJECT-MEANING-SUMMARIES');
  if (r.tier === 'verified') sources.add('SRC-PROJECT-VERIFIED');
  rootAttrs[hyphen] = {
    root: hyphen,
    tier: r.tier,
    gloss: r.gloss || null,
    meaning: meaning ? meaning.summary : (r.gloss || null),
    meaningBook: meaning ? meaning.book : (r.gloss ? 'موجز مشروع للجذر الموثّق' : null),
    meaningStatus: meaning ? 'documented-summary' : (r.gloss ? 'project-gloss' : null),
    books: dict ? dict.completeness.booksPresent.slice() : [],
    evidenceCounts: ev ? ev.counts : { quran: 0, dictionary: 0, hadith: 0, poetry: 0, prose: 0, inscription: 0, total: 0 },
    fields: sem ? [...new Set(sem.fields.map((f) => f.field))] : [],
    periods: periodIdsFor(hyphen),
    sources: [...sources].sort(),
    verseLinks: (quran.byRoot[hyphen] || []).length,
    firstVerse: (quran.byRoot[hyphen] || [])[0] || null
  };
}

const records = [];
for (const r of roots) {
  const hyphen = r.letters.join('-');
  const a = rootAttrs[hyphen];
  records.push({
    id: 'root:' + hyphen, type: 'root', display: hyphen, normalized: rootKey(hyphen),
    root: hyphen, lemma: null, pattern: null, posCodes: [],
    frequency: a.verseLinks, firstVerse: a.firstVerse, verseCount: a.verseLinks,
    meaning: a.meaning, meaningBook: a.meaningBook, meaningStatus: a.meaningStatus,
    sources: [...new Set(['SRC-PROJECT-ORIGINAL', ...a.sources])], attestation: r.tier, lexicalClass: 'root'
  });
}
for (const kind of ['lemmas', 'forms']) {
  const dir = path.join(root, 'data/lexical', kind);
  for (const f of fs.readdirSync(dir).sort()) {
    for (const r of read('data/lexical/' + kind + '/' + f).records) {
      const ev = r.evidence || {};
      const a = r.root ? rootAttrs[r.root] : null;
      records.push({
        id: r.id, type: kind === 'lemmas' ? 'lemma' : 'form',
        display: r.vocalizedForm || r.citationForm || r.normalizedForm,
        normalized: r.normalizedForm, root: r.root || null, lemma: r.lemma || null,
        pattern: r.pattern || null, posCodes: r.posCodes || [],
        frequency: r.frequency == null ? null : r.frequency,
        firstVerse: ev.firstVerse || null,
        verseCount: ev.verseCount == null ? null : ev.verseCount,
        meaning: r.meaning || (a ? a.meaning : null),
        meaningBook: r.meaning ? 'معنى لمّة مسجل' : (a ? a.meaningBook : null),
        meaningStatus: r.meaning ? 'lemma-meaning-recorded' : (a ? a.meaningStatus : null),
        sources: r.source || [], attestation: r.attestation, lexicalClass: r.lexicalClass
      });
    }
  }
}
const TYPE_ORDER = { root: 0, lemma: 1, form: 2 };
records.sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type] ||
  String(a.root || '').localeCompare(String(b.root || ''), 'ar') ||
  ((b.frequency || 0) - (a.frequency || 0)) ||
  a.display.localeCompare(b.display, 'ar') || (a.id < b.id ? -1 : 1));

function freqBand(f) {
  if (f == null) return 'unrecorded';
  if (f === 0) return 'zero';
  if (f === 1) return '1';
  if (f <= 5) return '2-5';
  if (f <= 20) return '6-20';
  if (f <= 100) return '21-100';
  return '101+';
}
function lev(a, b) {
  const x = [...a], y = [...b];
  let prev = y.map((_, j) => j + 1); prev.unshift(0);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length];
}
function fieldValues(r, scope) {
  const a = r.root ? rootAttrs[r.root] : null;
  const bookLabels = a ? a.books.map((id) => (BOOKS.find((b) => b[0] === id) || [id, id])[1]) : [];
  const evLabels = a ? EVIDENCE_TYPES.filter(([id]) => (a.evidenceCounts[id] || 0) > 0).map((x) => x[1]) : [];
  const all = {
    root: [r.root, r.root ? r.root.replace(/-/g, '') : null],
    word: [r.display, r.normalized],
    lemma: [r.lemma],
    meaning: [r.meaning, r.meaningBook],
    pattern: [r.pattern],
    source: r.sources.concat(a ? a.sources : []),
    dictionary: bookLabels.concat(a ? a.books : []),
    evidence: evLabels,
    context: [r.firstVerse, r.firstVerse ? quran.verses[r.firstVerse] : null]
  };
  if (scope && scope !== 'all') return (all[scope] || []).filter(Boolean);
  return Object.values(all).flat().filter(Boolean);
}
function matchScore(r, c) {
  if (!c.query) return 0;
  const q = String(c.query).trim();
  const vals = fieldValues(r, c.scope || 'all');
  let best = -1;
  for (const v of vals) {
    const raw = String(v).normalize('NFC');
    const qRaw = q.normalize('NFC');
    let score = -1;
    if (c.mode === 'exact') {
      if (raw === qRaw || rootKey(raw) === rootKey(q)) score = 100;
    } else if (c.mode === 'diacritics') {
      if (raw.includes(qRaw)) score = raw === qRaw ? 100 : (raw.startsWith(qRaw) ? 80 : 60);
    } else if (c.mode === 'unvocalized') {
      const a = stripMarks(raw), b = stripMarks(q);
      if (b && a.includes(b)) score = a === b ? 100 : (a.startsWith(b) ? 80 : 60);
    } else if (c.mode === 'normalized') {
      const aT = tokens(raw), qT = tokens(q);
      if (qT.length && qT.every((t) => aT.includes(t))) score = norm(raw) === norm(q) ? 100 : 70;
    } else if (c.mode === 'fuzzy') {
      const qn = norm(q);
      const limit = [...qn].length >= 8 ? 2 : 1;
      if ([...qn].length >= 4) {
        for (const t of tokens(raw).concat([norm(raw).replace(/\s+/g, '')])) {
          const d = lev(qn, t);
          if (d <= limit) score = Math.max(score, d === 0 ? 100 : 40);
        }
      }
    } else { /* partial */
      const a = norm(raw), b = norm(q);
      if (b && a.includes(b)) score = a === b ? 100 : (a.startsWith(b) ? 80 : 60);
    }
    if (score > best) best = score;
  }
  return best;
}
function matches(r, c) {
  const a = r.root ? rootAttrs[r.root] : null;
  if (c.type && r.type !== c.type) return false;
  if (c.root && rootKey(r.root) !== rootKey(c.root)) return false;
  if (c.pattern === '__none__' ? r.pattern : (c.pattern && r.pattern !== c.pattern)) return false;
  if (c.pos === '__none__' ? r.posCodes.length : (c.pos && !r.posCodes.includes(c.pos))) return false;
  if (c.lexicalClass && r.lexicalClass !== c.lexicalClass) return false;
  if (c.freqBand && freqBand(r.frequency) !== c.freqBand) return false;
  if (c.minFreq != null && c.minFreq !== '' && (r.frequency == null || r.frequency < c.minFreq)) return false;
  if (c.maxFreq != null && c.maxFreq !== '' && (r.frequency == null || r.frequency > c.maxFreq)) return false;
  if (c.verse === 'has' && !r.firstVerse) return false;
  if (c.verse === 'none' && r.firstVerse) return false;
  if (c.verseRef && r.firstVerse !== c.verseRef) return false;
  if (c.meaning === 'has' && !r.meaning) return false;
  if (c.meaning === 'none' && r.meaning) return false;
  if (c.source && !r.sources.concat(a ? a.sources : []).includes(c.source)) return false;
  if (c.dictionary && !(a && a.books.includes(c.dictionary))) return false;
  if (c.evidence && !(a && (a.evidenceCounts[c.evidence] || 0) > 0)) return false;
  if (c.field && !(a && a.fields.includes(c.field))) return false;
  if (c.period && !(a && a.periods.includes(c.period))) return false;
  return matchScore(r, c) >= 0;
}
function rank(hits, c) {
  return hits.map((r) => ({ r, score: matchScore(r, c) })).sort((x, y) =>
    y.score - x.score || ((y.r.frequency || 0) - (x.r.frequency || 0)) ||
    TYPE_ORDER[x.r.type] - TYPE_ORDER[y.r.type] ||
    x.r.display.localeCompare(y.r.display, 'ar') || (x.r.id < y.r.id ? -1 : 1))
    .map((x) => x.r);
}

const kitabVocalized = records.find((r) => r.id === 'lemma:ك-ت-ب:كتاب').display;
const querySetDef = [
  { id: 'all', label: 'كل السجلات', criteria: {} },
  { id: 'roots', label: 'الجذور فقط', criteria: { type: 'root' } },
  { id: 'exact-word-kitab', label: 'كلمة مطابقة تمامًا: كتاب', criteria: { query: 'كتاب', scope: 'word', mode: 'exact' } },
  { id: 'partial-meaning-write', label: 'معنى جزئي: الكتابة', criteria: { query: 'الكتابة', scope: 'meaning', mode: 'partial' } },
  { id: 'fuzzy-word', label: 'كلمة تقريبية بمسافة تحرير معلنة', criteria: { query: 'كثاب', scope: 'word', mode: 'fuzzy' } },
  { id: 'diacritics-word', label: 'كلمة واعية بالتشكيل', criteria: { query: kitabVocalized, scope: 'word', mode: 'diacritics' } },
  { id: 'unvocalized-meaning', label: 'معنى بلا تشكيل: التدوين', criteria: { query: 'التدوين', scope: 'meaning', mode: 'unvocalized' } },
  { id: 'normalized-context', label: 'سياق مطبّع: ذلك الكتاب', criteria: { query: 'ذلك الكتاب', scope: 'context', mode: 'normalized' } },
  { id: 'root-ktb', label: 'جذر ك-ت-ب وكل سجلاته', criteria: { root: 'ك-ت-ب' } },
  { id: 'pattern-fail', label: 'وزن فاعل', criteria: { pattern: 'فاعل' } },
  { id: 'pos-verb-freq', label: 'أفعال تكرارها 21–100', criteria: { pos: 'verb', freqBand: '21-100' } },
  { id: 'dictionary-lisan', label: 'حاضر في لسان العرب', criteria: { dictionary: 'SRC-DICT-LISAN' } },
  { id: 'evidence-quran', label: 'بشاهد قرآني', criteria: { evidence: 'quran' } },
  { id: 'evidence-hadith-empty', label: 'بشاهد حديثي (فارغ صادق)', criteria: { evidence: 'hadith' } },
  { id: 'field-speech', label: 'حقل الكلام والقول والكتابة', criteria: { field: 'speech' } },
  { id: 'period-dict-1311', label: 'سجل معجمي بحلول 1311م', criteria: { period: 'dict-1311' } },
  { id: 'period-proposed-modern', label: 'فترة حديثة مقترحة في مسودة', criteria: { period: 'proposed-modern' } },
  { id: 'source-corpus', label: 'مصدر المدوّنة القرآنية', criteria: { source: 'SRC-QURAN-CORPUS-DD' } },
  { id: 'combo-ktb-fail-lisan', label: 'ك-ت-ب على فاعل حاضر في لسان العرب', criteria: { root: 'ك-ت-ب', pattern: 'فاعل', dictionary: 'SRC-DICT-LISAN' } },
  { id: 'combo-field-evidence', label: 'حقل الكلام بشاهد قرآني ومعنى', criteria: { field: 'speech', evidence: 'quran', meaning: 'has' } },
  { id: 'verse-2-2', label: 'أول ورود 2:2', criteria: { verseRef: '2:2' } },
  { id: 'freq-101-meaning', label: 'تكرار 101+ بمعنى', criteria: { freqBand: '101+', meaning: 'has' } },
  { id: 'particle', label: 'حروف وأدوات', criteria: { lexicalClass: 'particle' } },
  { id: 'empty-root', label: 'جذر غير موجود (فارغ صادق)', criteria: { root: 'ز-ز-ز-ز' } },
  { id: 'empty-combo', label: 'تركيبة فارغة (ك-ت-ب حرف)', criteria: { root: 'ك-ت-ب', lexicalClass: 'particle' } },
  { id: 'empty-fuzzy', label: 'تقريبي بلا نتيجة (فارغ صادق)', criteria: { query: 'كمبيوتر', scope: 'word', mode: 'fuzzy' } }
];
const querySet = querySetDef.map((q) => {
  const hits = rank(records.filter((r) => matches(r, q.criteria)), q.criteria);
  return { ...q, count: hits.length,
    idsSha256: crypto.createHash('sha256').update(hits.map((r) => r.id).join('\n')).digest('hex'),
    topIds: hits.slice(0, 5).map((r) => r.id) };
});

function dict(values) {
  const list = [...new Set(values)];
  return { list, index: new Map(list.map((v, i) => [v, i])) };
}
const rootDict = dict(records.map((r) => r.root).filter(Boolean).sort());
const patternDict = dict(records.map((r) => r.pattern).filter(Boolean).sort());
const posDict = dict(records.map((r) => r.posCodes.join('+')).sort());
const sourceDict = dict(records.map((r) => r.sources.join('+')).sort());
const attDict = dict(records.map((r) => r.attestation).sort());
const classDict = dict(records.map((r) => r.lexicalClass).sort());
const encoded = records.map((r) => [
  r.type === 'root' ? 0 : (r.type === 'lemma' ? 1 : 2),
  r.display,
  norm(r.display) === r.normalized ? null : r.normalized,
  r.root ? rootDict.index.get(r.root) : -1,
  r.lemma,
  r.pattern ? patternDict.index.get(r.pattern) : -1,
  posDict.index.get(r.posCodes.join('+')),
  r.frequency, r.firstVerse, r.verseCount, r.meaning, r.meaningBook, r.meaningStatus,
  sourceDict.index.get(r.sources.join('+')),
  attDict.index.get(r.attestation),
  classDict.index.get(r.lexicalClass)
]);
const encodedRootAttrs = {};
for (const [hyphen, a] of Object.entries(rootAttrs)) {
  encodedRootAttrs[hyphen] = [
    a.books.map((id) => BOOKS.findIndex((b) => b[0] === id)),
    EVIDENCE_TYPES.map(([id]) => a.evidenceCounts[id] || 0),
    a.fields.map((id) => FIELDS.findIndex((f) => f[0] === id)),
    a.periods.map((id) => PERIODS.findIndex((p) => p[0] === id)),
    a.sources
  ];
}
const countBy = (fn) => {
  const out = {};
  for (const r of records) { const k = fn(r); out[k] = (out[k] || 0) + 1; }
  return out;
};
const allSources = [...new Set(records.flatMap((r) =>
  r.sources.concat(r.root ? rootAttrs[r.root].sources : [])))].sort();
const meta = {
  phase: 29, name: 'ADVANCED SEARCH', schemaVersion: 1,
  builtAt: new Date().toISOString(),
  declaration: 'بحث متقدم موحد فوق جذور ولمّات وصيغ مسجلة فقط بمعايير مركبة وأنماط مطابقة معلنة وترتيب حتمي؛ العدد الكلي دقيق والتصفح بالصفحات يستوعب الكل بلا إسقاط صامت، وكل نتيجة بمصدرها، والفارغ فارغ صادق. بحث الرئيسية القائم بلا مساس.',
  method: 'السجلات جذور أرومة كلها ولمّات وصيغ السجل المعجمي كلها بلا توليد وبلا حذف، وخصائص الجذر (كتب المعاجم الحاضرة، أنواع الشواهد وعددها، الحقول الدلالية التحريرية، الفترات المسجلة/المقترحة، المصادر) من طبقاتها المسجلة. الأنماط: مطابقة تامة لكامل الحقل، جزئية مطبّعة، تقريبية بمسافة تحرير ≤1 (≤2 لاستعلام 8 حروف فأكثر، حد أدنى 4 حروف) على كلمات الحقل المطبّعة، واعية بالتشكيل بحفظ العلامات، بلا تشكيل بنزع العلامات فقط، ومطبّعة بوجود كل كلمات الاستعلام المطبّعة في الحقل بأي ترتيب. الترتيب: درجة المطابقة (تام 100، بادئة 80، كلمات مطبّعة 70، جزئي 60، تقريبي 40) ثم التكرار المسجل تنازليًا ثم النوع (جذر، لمّة، صيغة) ثم العرض أبجديًا ثم المعرف. الدقة والاكتمال بمجموعة استعلامات معلنة يعاد حسابها مستقلًا بعدّها وبصمة معرفاتها المرتبة.',
  ranking: 'درجة مطابقة النص تنازليًا، ثم التكرار المسجل تنازليًا، ثم النوع جذر/لمّة/صيغة، ثم العرض أبجديًا، ثم المعرف؛ بلا نص يبدأ الترتيب من التكرار.',
  sources: [
    ['roots', 'data/roots.json'], ['meanings', 'data/meanings/index.json'],
    ['quran', 'data/quran.json'], ['lexical-index', 'data/lexical/index.json'],
    ['semantic-index', 'data/semantic/index.json'], ['evolution-index', 'data/evolution/index.json'],
    ['dictionary-index', 'data/dictionary/index.json'], ['evidence-index', 'data/evidence/index.json'],
    ['analyzer-coverage', 'data/analyzer-coverage.json']
  ].map(([id, file]) => ({ id, file, sha256: sha(file) })),
  inventory: {
    records: records.length,
    roots: records.filter((r) => r.type === 'root').length,
    lemmas: records.filter((r) => r.type === 'lemma').length,
    forms: records.filter((r) => r.type === 'form').length,
    rootless: records.filter((r) => !r.root).length,
    withPattern: records.filter((r) => r.pattern).length,
    withPos: records.filter((r) => r.posCodes.length).length,
    withFrequency: records.filter((r) => r.frequency != null).length,
    withVerse: records.filter((r) => r.firstVerse).length,
    withMeaning: records.filter((r) => r.meaning).length,
    rootsWithDictionary: Object.values(rootAttrs).filter((a) => a.books.length).length,
    rootsWithQuranEvidence: Object.values(rootAttrs).filter((a) => a.evidenceCounts.quran > 0).length,
    rootsWithField: Object.values(rootAttrs).filter((a) => a.fields.length).length,
    dictionaryEntries: dictionaryIndex.meta.entries,
    evidenceRecords: evidenceIndex.meta.records,
    evidenceByType: evidenceIndex.meta.byType,
    semanticFieldAssignments: semanticIndex.meta.fieldAssignments,
    evolutionEntries: evolutionIndex.meta.entries,
    verses: Object.keys(quran.verses).length,
    byType: countBy((r) => r.type),
    byClass: countBy((r) => r.lexicalClass),
    byFreqBand: countBy((r) => freqBand(r.frequency)),
    gold: {
      correctDistinct: coverage.summary.goldCorrectDistinct,
      coveredDistinct: coverage.summary.goldCoveredDistinct,
      wrongDistinct: coverage.summary.wrongDistinct,
      wrongTokens: coverage.summary.wrongTokens,
      particleOverrideDistinct: coverage.summary.goldParticleOverrideDistinct,
      particleOverrideTokens: coverage.summary.goldParticleOverrideTokens
    },
    coveragePct: coverage.summary.analyzedDistinctPct
  },
  options: {
    patterns: patternDict.list.map((p) => [p, records.filter((r) => r.pattern === p).length]),
    pos: Object.entries(lexicalIndex.posTaxonomy).map(([code, v]) =>
      [code, v.labelAr, records.filter((r) => r.posCodes.includes(code)).length]).filter((x) => x[2] > 0),
    classes: Object.entries(countBy((r) => r.lexicalClass)),
    freqBands: [['unrecorded', 'غير مسجل'], ['zero', 'صفر ورود آية للجذر'], ['1', '1'], ['2-5', '2–5'],
      ['6-20', '6–20'], ['21-100', '21–100'], ['101+', '101+']]
      .map(([id, label]) => [id, label, records.filter((r) => freqBand(r.frequency) === id).length]),
    sources: allSources.map((id) => [id, records.filter((r) =>
      r.sources.concat(r.root ? rootAttrs[r.root].sources : []).includes(id)).length]),
    dictionaries: BOOKS.map(([id, label]) => [id, label,
      records.filter((r) => r.root && rootAttrs[r.root].books.includes(id)).length]),
    evidenceTypes: EVIDENCE_TYPES.map(([id, label]) => [id, label,
      records.filter((r) => r.root && (rootAttrs[r.root].evidenceCounts[id] || 0) > 0).length]),
    fields: FIELDS.map(([id, label]) => [id, label,
      records.filter((r) => r.root && rootAttrs[r.root].fields.includes(id)).length]),
    periods: PERIODS.map(([id, label]) => [id, label,
      records.filter((r) => r.root && rootAttrs[r.root].periods.includes(id)).length])
  },
  querySet,
  features: [
    ['root', 'الجذر', 'supported', 'سجل جذر لكل جذر مسجل وربط اللمّات والصيغ بجذرها المسجل؛ الحرف والمجهول بلا جذر قسري.'],
    ['word', 'الكلمة', 'supported', 'عرض الصيغة كما سُجّلت ومطابقتها بأنماط معلنة.'],
    ['lemma', 'اللمّة', 'supported', 'لمّة السجل المعجمي كما سُجّلت حيث وُجدت.'],
    ['meaning', 'المعنى', 'partial', 'معنى لمّة مسجل أو ملخص جذر موثق أو موجز مشروع موسوم حيث سُجّل؛ لا معنى مولّد.'],
    ['pattern', 'الوزن', 'supported', 'وزن مسجل كما هو أو بلا وزن مسجل صراحة.'],
    ['source', 'المصدر', 'supported', 'رموز مصادر السجل وخصائص جذره كما سُجّلت، بلا نسبة إضافية.'],
    ['dictionary', 'المعجم', 'partial', 'حضور الجذر في مقتطفات الكتب التسعة المسجلة؛ الغياب لا يعني غياب مدخل في الكتاب نفسه، والطبعة/المجلد/الصفحة غير مسجلة.'],
    ['evidence', 'الشاهد', 'partial', 'شاهد قرآني ومعجمي بعدده المسجل؛ حديث/نقش صفر صريح وشعر/نثر مسجلان بلا مصدر موثق مرخّص بعد.'],
    ['context', 'السياق', 'partial', 'أول ورود آية مسجل ونصه حرفي من data/quran.json عند البحث/العرض؛ لا ادعاء مواضع توكنات لمّة دقيقة.'],
    ['historical-period', 'الفترة التاريخية', 'partial', 'فترة من سجلات التطور: نص قرآني، سجل معجمي مؤرخ بوفاة المؤلف فقط، غير مؤرخ، أو فترة مقترحة في مسودة موسومة؛ لا تاريخ نشأة معنى مدّعى.'],
    ['semantic-field', 'الحقل الدلالي', 'partial', 'تصنيف تحريري معلن بالكلمة المفتاحية على جذور ذات معنى موثق فقط؛ ليس تصنيفًا منقولًا من معجم.'],
    ['match-modes', 'أنماط المطابقة', 'supported', 'تام وجزئي وتقريبي بمسافة تحرير معلنة وواعٍ بالتشكيل وبلا تشكيل ومطبّع بالكلمات، وترتيب حتمي معلن.']
  ].map(([id, label, status, method]) => ({ id, label, status, method })),
  limitations: [
    'السجلات جذور ولمّات وصيغ البيانات الحالية فقط؛ غير المسجل لا يظهر ولا يُولّد وغيابه لا يعني غيابه من العربية.',
    'خصائص المعجم والشاهد والحقل والفترة خصائص جذر مسجلة تنطبق على سجلات جذره، لا ادعاء أن كل صيغة وردت في كل كتاب أو شاهد.',
    'المعنى ملخص جذر موثق أو موجز مشروع أو معنى لمّة مسجل حيث وُجد، لا معنى الكلمة في كل سياق.',
    'التقريبي مسافة تحرير على كلمات مطبّعة بحد معلن، لا تصحيح إملائي ذكي ولا ذكاء اصطناعي.',
    'الفترة المقترحة في مسودة فرضية موسومة، والتأريخ المعجمي بوفاة المؤلف حد أقصى للتسجيل لا تاريخ نشأة المعنى.'
  ],
  entryCriteria: [
    'توسيع السجلات أو أنواع الشواهد: مصدر موثق مرخّص يدخل بقاعدة مقام التغطية ثم إعادة بناء وقياس مجموعة الاستعلامات.',
    'حقول دلالية أوسع: تصنيف منقول بمصدره أو توسيع تحريري معلن بدليل لكل إسناد.'
  ]
};
const out = {
  meta,
  dictionaries: {
    roots: rootDict.list, patterns: patternDict.list, pos: posDict.list,
    sources: sourceDict.list, attestations: attDict.list, classes: classDict.list,
    books: BOOKS, evidenceTypes: EVIDENCE_TYPES, fields: FIELDS, periods: PERIODS,
    posLabels: Object.fromEntries(Object.entries(lexicalIndex.posTaxonomy).map(([c, v]) => [c, v.labelAr]))
  },
  fields: ['type', 'display', 'normalized', 'root', 'lemma', 'pattern', 'pos', 'frequency',
    'firstVerse', 'verseCount', 'meaning', 'meaningBook', 'meaningStatus', 'sources',
    'attestation', 'lexicalClass'],
  shards: []
};
const SHARDS = 28;
fs.mkdirSync(path.join(root, 'data/advanced-search'), { recursive: true });
for (let i = 0; i < SHARDS; i++) {
  const recChunk = encoded.slice(Math.floor(i * encoded.length / SHARDS),
    Math.floor((i + 1) * encoded.length / SHARDS));
  const rootChunk = rootDict.list.slice(Math.floor(i * rootDict.list.length / SHARDS),
    Math.floor((i + 1) * rootDict.list.length / SHARDS));
  const attrs = {};
  for (const r of rootChunk) attrs[r] = encodedRootAttrs[r];
  const file = 'shard-' + String(i).padStart(2, '0') + '.json';
  fs.writeFileSync(path.join(root, 'data/advanced-search', file),
    JSON.stringify({ records: recChunk, rootAttrs: attrs }) + '\n');
  out.shards.push({ file, records: recChunk.length, roots: rootChunk.length });
}
fs.writeFileSync(path.join(root, 'data/advanced-search/index.json'), JSON.stringify(out) + '\n');
console.log(JSON.stringify({ records: records.length, inventory: meta.inventory,
  queryCounts: querySet.map((q) => [q.id, q.count]) }, null, 1));
