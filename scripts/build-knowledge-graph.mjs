/* Phase 32 — KNOWLEDGE GRAPH: رسم معرفي فوق كيانات مسجلة
   فقط (جذر/كلمة/لمّة/وزن/حس/معنى/مصدر/شاهد/حقل/جذر مرتبط)
   بحواف مكتوبة النوع والمصدر، وبلا علاقة مخترعة. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const shaFile = (p) => crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(root, p))).digest('hex');

const rootsData = read('data/roots.json');
const meaningsData = loadMeaningsData();
const quran = read('data/quran.json');
const patternsData = read('data/patterns.json');
const advanced = read('data/advanced-search/index.json');
const semanticIndex = read('data/semantic/index.json');
const evidenceIndex = read('data/evidence/index.json');
const coverage = read('data/analyzer-coverage.json');

const BOOKS = advanced.dictionaries.books.map(([id, label]) => ({ id, label }));
const bookIndex = new Map(BOOKS.map((b, i) => [b.id, i]));
const BOOK_LABEL_TO_ID = {
  'المفردات في غريب القرآن للراغب الأصفهاني': 'SRC-DICT-MUFRADAT',
  'المفردات في غريب القرآن': 'SRC-DICT-MUFRADAT',
  'تاج العروس لمرتضى الزبيدي': 'SRC-DICT-TAJ',
  'تاج العروس': 'SRC-DICT-TAJ',
  'لسان العرب لابن منظور': 'SRC-DICT-LISAN',
  'لسان العرب': 'SRC-DICT-LISAN',
  'المحكم والمحيط الأعظم لابن سيده الأندلسي': 'SRC-DICT-MUHKAM',
  'المحكم والمحيط الأعظم': 'SRC-DICT-MUHKAM',
  'تاج اللغة وصِحاح العربية للجوهري': 'SRC-DICT-SIHAH',
  'تاج اللغة وصحاح العربية': 'SRC-DICT-SIHAH',
  'أساس البلاغة للزمخشري': 'SRC-DICT-ASAS',
  'أساس البلاغة': 'SRC-DICT-ASAS',
  'القاموس المحيط للفيروزآبادي': 'SRC-DICT-QAMUS',
  'القاموس المحيط': 'SRC-DICT-QAMUS',
  'كتاب العين للخليل بن أحمد الفراهيدي': 'SRC-DICT-AYN',
  'كتاب العين': 'SRC-DICT-AYN',
  'المعجم العربي الإنجليزي': 'SRC-DICT-ENGLISH'
};
const SOURCES = [
  ['SRC-PROJECT-ORIGINAL', 'محتوى أصلي للمشروع'],
  ['SRC-QURAN-TEXT-SIMPLE', 'نص المصحف الإملائي المسجل'],
  ['SRC-QURAN-CORPUS-DD', 'المدونة القرآنية الصرفية المسجلة'],
  ['SRC-LEXICON-DATASET-HF', 'مجموعة المعاجم الرقمية GPL-3.0'],
  ['SRC-PROJECT-MEANING-SUMMARIES', 'ملخصات معاني المشروع'],
  ['SRC-PROJECT-VERIFIED', 'سجل الجذور الموثقة بالمشروع'],
  ['SRC-PROJECT-PATTERNS', 'قواعد أوزان المشروع'],
  ['SRC-EDITORIAL-KEYWORD', 'تصنيف تحريري بالكلمة المفتاحية'],
  ['SRC-DRAFT-UNREVIEWED', 'مسودة — لم تُراجَع (حالة لا مصدر منقول)']
].map(([id, label]) => ({ id, label }));
const sourceIndex = new Map(SOURCES.map((s, i) => [s.id, i]));
function sourceIdsOf(label) {
  if (!label) return [];
  return String(label).split(' + ').map((part) => {
    const p = part.trim();
    if (sourceIndex.has(p)) return p;
    if (BOOK_LABEL_TO_ID[p]) return BOOK_LABEL_TO_ID[p];
    if (p === 'مسودة — لم تُراجَع') return 'SRC-DRAFT-UNREVIEWED';
    if (p === 'تصنيف تحريري بالكلمة المفتاحية') return 'SRC-EDITORIAL-KEYWORD';
    throw new Error('unmapped source label: ' + p);
  });
}

const rootNames = rootsData.map((r) => r.letters.join('-'));
const rootIdx = new Map(rootNames.map((r, i) => [r, i]));
const tierByRoot = new Map(rootsData.map((r) => [r.letters.join('-'), r.tier]));
const glossByRoot = new Map(rootsData
  .filter((r) => r.tier === 'verified' && r.gloss)
  .map((r) => [r.letters.join('-'), r.gloss]));

/* اللمّات والصيغ من السجل المعجمي مباشرة */
const lemmas = [];
const forms = [];
for (const f of fs.readdirSync(path.join(root, 'data/lexical/lemmas')).sort()) {
  lemmas.push(...read('data/lexical/lemmas/' + f).records);
}
for (const f of fs.readdirSync(path.join(root, 'data/lexical/forms')).sort()) {
  forms.push(...read('data/lexical/forms/' + f).records);
}
const lemmaIds = new Set(lemmas.map((r) => r.id));

/* الأوزان: 41 قانونيًا + متغيرات مشكولة مسجلة في السجلات */
const canonicalNames = patternsData.patterns.map((p) => p.name);
const variantToCanonical = {};
for (const p of patternsData.patterns) {
  for (const v of p.variants || []) variantToCanonical[v.label] = p.name;
}
const patternLabels = [...new Set([...lemmas, ...forms]
  .map((r) => r.pattern).filter(Boolean))].sort((a, b) => a.localeCompare(b, 'ar'));
const patternIndex = new Map(patternLabels.map((p, i) => [p, i]));
const patterns = patternLabels.map((label) => ({
  label,
  canonical: canonicalNames.includes(label) ? label : (variantToCanonical[label] || null),
  kind: canonicalNames.includes(label) ? 'canonical' : 'vocalized-variant'
}));
for (const p of patterns) {
  if (!p.canonical) throw new Error('pattern label without canonical: ' + p.label);
}

/* خصائص الجذر من طبقة البحث المتقدم (كتب/شواهد/حقول/مصادر) */
const rootAttrs = {};
for (const sh of advanced.shards) {
  Object.assign(rootAttrs, read('data/advanced-search/' + sh.file).rootAttrs);
}
/* الدلالة: حسس وحقول وعلاقات */
const semanticByRoot = {};
const shardLetterOfRoot = {};
for (const sh of semanticIndex.shards) {
  for (const r of read('data/semantic/' + sh.file).roots) {
    semanticByRoot[r.root] = r;
    shardLetterOfRoot[r.root] = sh.letter;
  }
}
/* الأدلة: تجميع لكل جذر بالنوع والكتاب من سجلات Phase 19 */
const evidenceAgg = {};
let evidenceTotal = 0;
let evidenceVerseEdges = 0;
let evidenceBookEdges = 0;
let evidenceSourceEdges = 0;
let evidencePoetryEdges = 0;
let evidenceProseEdges = 0;
for (const sh of evidenceIndex.shards) {
  for (const r of read('data/evidence/' + sh.file).roots) {
    const agg = { quran: 0, dictionary: 0, poetry: 0, prose: 0, entry: 0, example: 0,
      byBook: BOOKS.map(() => 0) };
    for (const e of r.evidence) {
      evidenceTotal++;
      evidenceSourceEdges += new Set(e.provenance || []).size;
      if (e.type === 'quran') {
        agg.quran++;
        evidenceVerseEdges++;
        if (!quran.verses[e.location]) {
          throw new Error('evidence verse dangling: ' + e.location);
        }
      } else if (e.type === 'dictionary') {
        agg.dictionary++;
        if (e.subtype === 'entry') agg.entry++; else agg.example++;
        const bookId = (e.provenance || []).find((s) => bookIndex.has(s));
        if (!bookId) throw new Error('dictionary evidence without book: ' + e.id);
        agg.byBook[bookIndex.get(bookId)]++;
        evidenceBookEdges++;
      } else if (e.type === 'poetry') {
        agg.poetry++; evidencePoetryEdges++;
      } else if (e.type === 'prose') {
        agg.prose++; evidenceProseEdges++;
      } else {
        throw new Error('unexpected evidence type: ' + e.type);
      }
    }
    evidenceAgg[r.root] = agg;
  }
}

const meaningByRoot = new Map(meaningsData.meanings.map((m) => [m.root, m]));
function meaningOf(rootName) {
  const m = meaningByRoot.get(rootName);
  if (m) {
    return { text: m.summary, book: m.book, bookId: BOOK_LABEL_TO_ID[m.book] || null,
      status: m.summaryType === 'editorial' ? 'editorial-summary' : 'quoted-summary',
      sourceUrl: m.source || null };
  }
  const gloss = glossByRoot.get(rootName);
  if (gloss) {
    return { text: gloss, book: 'موجز مشروع للجذر الموثّق', bookId: null,
      status: 'project-gloss', sourceUrl: null };
  }
  return null;
}

const FIELDS = semanticIndex.meta.fields.map((f) => ({ id: f.id, label: f.label }));
const fieldIndex = new Map(FIELDS.map((f, i) => [f.id, i]));

function compactLemma(r) {
  return [r.id, r.vocalizedForm || r.citationForm || r.normalizedForm,
    r.normalizedForm, r.pattern ? patternIndex.get(r.pattern) : -1,
    r.frequency == null ? null : r.frequency,
    (r.evidence && r.evidence.firstVerse) || null,
    (r.source || []).map((s) => sourceIndex.get(s)),
    r.posCodes || [], r.meaning || null];
}
function compactForm(r) {
  return [r.id, r.vocalizedForm || r.normalizedForm, r.normalizedForm,
    r.lemma || null, r.pattern ? patternIndex.get(r.pattern) : -1,
    r.frequency == null ? null : r.frequency,
    (r.evidence && r.evidence.firstVerse) || null,
    (r.source || []).map((s) => sourceIndex.get(s)),
    r.lexicalClass, (r.lemmaLinks || []).map((l) => l.lemmaId)];
}
for (const r of forms) {
  for (const l of r.lemmaLinks || []) {
    if (!lemmaIds.has(l.lemmaId)) throw new Error('dangling lemma link: ' + l.lemmaId);
  }
  if (r.root && !rootIdx.has(r.root)) throw new Error('dangling form root: ' + r.root);
}
for (const r of lemmas) {
  if (!rootIdx.has(r.root)) throw new Error('dangling lemma root: ' + r.root);
}

const lemmasByRoot = new Map(rootNames.map((r) => [r, []]));
const formsByRoot = new Map(rootNames.map((r) => [r, []]));
const rootlessForms = [];
for (const r of lemmas) lemmasByRoot.get(r.root).push(r);
for (const r of forms) {
  if (r.root) formsByRoot.get(r.root).push(r); else rootlessForms.push(r);
}
const byFreqDisplay = (a, b) => ((b.frequency || 0) - (a.frequency || 0)) ||
  String(a.vocalizedForm || a.citationForm || a.normalizedForm)
    .localeCompare(String(b.vocalizedForm || b.citationForm || b.normalizedForm), 'ar') ||
  (a.id < b.id ? -1 : 1);
for (const arr of lemmasByRoot.values()) arr.sort(byFreqDisplay);
for (const arr of formsByRoot.values()) arr.sort(byFreqDisplay);
rootlessForms.sort(byFreqDisplay);

/* عدّ الحواف — كل حافة من سجل مسجل بعينه */
const sensesAll = rootNames.flatMap((r) =>
  (semanticByRoot[r] ? semanticByRoot[r].senses : []).map((s) => ({ root: r, ...s })));
const relationsAll = rootNames.flatMap((r) =>
  (semanticByRoot[r] ? semanticByRoot[r].relations : []).map((x) => ({ root: r, ...x })));
const meaningRoots = rootNames.filter((r) => meaningOf(r));
const edgeCounts = {
  'root-lemma': lemmas.length,
  'root-form': forms.filter((r) => r.root).length,
  'form-lemma': forms.reduce((a, r) => a + (r.lemmaLinks || []).length, 0),
  'lemma-pattern': lemmas.filter((r) => r.pattern).length,
  'form-pattern': forms.filter((r) => r.pattern).length,
  'pattern-variant-canonical': patterns.filter((p) => p.kind === 'vocalized-variant').length,
  'root-sense': sensesAll.filter((s) => s.level === 'root').length,
  'lemma-sense': sensesAll.filter((s) => s.level === 'lemma').length,
  'sense-meaning': sensesAll.filter((s) =>
    ['quoted-summary', 'editorial-summary', 'project-gloss'].includes(s.status)).length,
  'root-meaning': meaningRoots.length,
  'meaning-source': meaningRoots.length,
  'sense-source': sensesAll.reduce((a, s) => a + sourceIdsOf(s.source).length, 0),
  'root-book': Object.values(rootAttrs).reduce((a, x) => a + x[0].length, 0),
  'root-source': rootNames.length + Object.values(rootAttrs)
    .reduce((a, x) => a + x[4].filter((s) => !bookIndex.has(s)).length, 0),
  'lemma-source': lemmas.reduce((a, r) => a + new Set(r.source || []).size, 0),
  'form-source': forms.reduce((a, r) => a + new Set(r.source || []).size, 0),
  'root-evidence': evidenceTotal,
  'evidence-verse': evidenceVerseEdges,
  'evidence-book': evidenceBookEdges,
  'evidence-source': evidenceSourceEdges,
  'root-verse': Object.values(quran.byRoot).reduce((a, x) => a + x.length, 0),
  'lemma-first-verse': lemmas.filter((r) => r.evidence && r.evidence.firstVerse).length,
  'form-first-verse': forms.filter((r) => r.evidence && r.evidence.firstVerse).length,
  'root-field': Object.values(rootAttrs).reduce((a, x) => a + x[2].length, 0),
  'root-related-root': relationsAll.filter((x) => x.targetRoot).length,
  'verse-source': Object.keys(quran.verses).length,
  'pattern-source': patterns.length,
  'field-source': FIELDS.length,
  'book-source': BOOKS.length
};
const nodeCounts = {
  root: rootNames.length,
  lemma: lemmas.length,
  form: forms.length,
  pattern: patterns.length,
  sense: sensesAll.length,
  meaning: meaningRoots.length,
  source: SOURCES.length,
  book: BOOKS.length,
  evidence: evidenceTotal,
  verse: Object.keys(quran.verses).length,
  field: FIELDS.length
};
const totalNodes = Object.values(nodeCounts).reduce((a, b) => a + b, 0);
const totalEdges = Object.values(edgeCounts).reduce((a, b) => a + b, 0);

/* فهرس المسار بين الجذور: علاقات مسجلة + حقول + أوزان قانونية */
const canonicalPatternIndex = new Map(canonicalNames.map((p, i) => [p, i]));
const rootPath = rootNames.map((r) => {
  const sem = semanticByRoot[r];
  const related = (sem ? sem.relations : [])
    .filter((x) => x.targetRoot && rootIdx.has(x.targetRoot))
    .map((x) => [rootIdx.get(x.targetRoot), x.type, x.status]);
  const fields = [...new Set((sem ? sem.fields : []).map((f) => fieldIndex.get(f.field)))];
  const pats = new Set();
  for (const rec of [...lemmasByRoot.get(r), ...formsByRoot.get(r)]) {
    if (rec.pattern) {
      const canon = canonicalNames.includes(rec.pattern)
        ? rec.pattern : variantToCanonical[rec.pattern];
      pats.add(canonicalPatternIndex.get(canon));
    }
  }
  return [related, fields, [...pats].sort((a, b) => a - b)];
});
/* محدد الكلمات: صيغة مطبّعة ← سجلاتها وجذورها */
const locatorMap = new Map();
function addLocator(rec, type) {
  const key = rec.normalizedForm;
  if (!locatorMap.has(key)) locatorMap.set(key, []);
  locatorMap.get(key).push([type, rec.root ? rootIdx.get(rec.root) : -1,
    rec.vocalizedForm || rec.citationForm || rec.normalizedForm]);
}
for (const r of lemmas) addLocator(r, 1);
for (const r of forms) addLocator(r, 2);
const wordLocator = [...locatorMap.entries()]
  .sort((a, b) => a[0].localeCompare(b[0], 'ar'));

/* شرائح الجوار بحرف الجذر الأول + شريحة بلا جذر */
const outDir = path.join(root, 'data/knowledge-graph');
fs.mkdirSync(outDir, { recursive: true });
const letters = semanticIndex.shards.map((s) => s.letter);
const shardRoots = new Map(letters.map((l) => [l, []]));
for (const r of rootNames) shardRoots.get(shardLetterOfRoot[r]).push(r);
function rootNeighborhood(r) {
  const sem = semanticByRoot[r] || { senses: [], fields: [], relations: [] };
  const attrs = rootAttrs[r] || [[], [0, 0, 0, 0, 0, 0], [], [], []];
  const ev = evidenceAgg[r] || { quran: 0, dictionary: 0, entry: 0, example: 0,
    byBook: BOOKS.map(() => 0) };
  return {
    root: r,
    tier: tierByRoot.get(r),
    lemmas: lemmasByRoot.get(r).map(compactLemma),
    forms: formsByRoot.get(r).map(compactForm),
    senses: sem.senses.map((s) => [s.id, s.level, s.lemma || null, s.text,
      s.source, s.status, s.quoteType || null,
      (s.evidence && s.evidence.kind) || null,
      (s.evidence && s.evidence.firstVerse) || null]),
    meaning: meaningOf(r),
    books: attrs[0],
    evidence: ev,
    verses: quran.byRoot[r] || [],
    fields: sem.fields.map((f) => [fieldIndex.get(f.field), f.keyword,
      f.evidenceSnippet, f.status]),
    relations: sem.relations.map((x) => [x.type, x.target, x.targetRoot || null,
      x.status, x.sharedFields || [],
      (x.sources || []).map((s) => [s.book, s.rule || null])]),
    sources: attrs[4]
  };
}
const shardManifest = [];
letters.forEach((letter, i) => {
  const file = 'shard-' + String(i).padStart(2, '0') + '.json';
  const data = { letter, roots: shardRoots.get(letter).map(rootNeighborhood) };
  const text = JSON.stringify(data) + '\n';
  fs.writeFileSync(path.join(outDir, file), text);
  shardManifest.push({ letter, file, roots: data.roots.length,
    bytes: Buffer.byteLength(text),
    sha256: crypto.createHash('sha256').update(text).digest('hex') });
});
const rootlessText = JSON.stringify({
  letter: null, forms: rootlessForms.map(compactForm)
}) + '\n';
fs.writeFileSync(path.join(outDir, 'rootless.json'), rootlessText);
shardManifest.push({ letter: null, file: 'rootless.json',
  roots: 0, forms: rootlessForms.length,
  bytes: Buffer.byteLength(rootlessText),
  sha256: crypto.createHash('sha256').update(rootlessText).digest('hex') });

/* حالات استكشاف معلنة تقاس هنا ويعيد الاختبار حسابها */
function neighborhoodCounts(r) {
  const n = rootNeighborhood(r);
  return { root: r, lemmas: n.lemmas.length, forms: n.forms.length,
    senses: n.senses.length, meaning: n.meaning ? 1 : 0,
    books: n.books.length, evidence: n.evidence.quran + n.evidence.dictionary,
    verses: n.verses.length, fields: n.fields.length,
    relations: n.relations.length,
    relatedRoots: n.relations.filter((x) => x[2]).length };
}
function findPath(a, b, via) {
  const start = rootIdx.get(a), goal = rootIdx.get(b);
  if (start == null || goal == null) return null;
  const fieldRoots = FIELDS.map(() => []);
  const patternRoots = canonicalNames.map(() => []);
  rootPath.forEach((rp, i) => {
    for (const f of rp[1]) fieldRoots[f].push(i);
    for (const p of rp[2]) patternRoots[p].push(i);
  });
  const prev = new Map([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    if (cur === goal) break;
    const next = [];
    if (via.includes('related')) {
      for (const [t, type, status] of rootPath[cur][0]) {
        next.push([t, 'علاقة مسجلة: ' + type + ' (' + status + ')']);
      }
      rootPath.forEach((rp, i) => {
        for (const [t, type, status] of rp[0]) {
          if (t === cur) next.push([i, 'علاقة مسجلة واردة: ' + type + ' (' + status + ')']);
        }
      });
    }
    if (via.includes('field')) {
      for (const f of rootPath[cur][1]) {
        for (const t of fieldRoots[f]) {
          if (t !== cur) next.push([t, 'حقل دلالي تحريري مشترك: ' + FIELDS[f].label]);
        }
      }
    }
    if (via.includes('pattern')) {
      for (const p of rootPath[cur][2]) {
        for (const t of patternRoots[p]) {
          if (t !== cur) next.push([t, 'وزن قانوني مشترك: ' + canonicalNames[p]]);
        }
      }
    }
    for (const [t, label] of next) {
      if (!prev.has(t)) { prev.set(t, [cur, label]); queue.push(t); }
    }
  }
  if (!prev.has(goal)) return null;
  const pathNodes = [];
  let cur = goal;
  while (cur !== null && cur !== undefined) {
    const p = prev.get(cur);
    pathNodes.unshift({ root: rootNames[cur], via: p ? p[1] : null });
    cur = p ? p[0] : null;
  }
  return pathNodes;
}
const cases = [
  { id: 'neighborhood-ktb', label: 'جوار ك-ت-ب', kind: 'neighborhood',
    result: neighborhoodCounts('ك-ت-ب') },
  { id: 'neighborhood-bkw', label: 'جوار ب-ك-و (بكي مرتبطة)', kind: 'neighborhood',
    result: neighborhoodCounts('ب-ك-و') },
  { id: 'neighborhood-bare', label: 'جوار أ-ح-و العاري', kind: 'neighborhood',
    result: neighborhoodCounts('أ-ح-و') },
  { id: 'path-ktb-qlm', label: 'مسار ك-ت-ب إلى ق-ل-م (علاقة/حقل)',
    kind: 'path', from: 'ك-ت-ب', to: 'ق-ل-م', via: ['related', 'field'],
    result: findPath('ك-ت-ب', 'ق-ل-م', ['related', 'field']) },
  { id: 'path-ktb-elm', label: 'مسار ك-ت-ب إلى ع-ل-م (وزن)',
    kind: 'path', from: 'ك-ت-ب', to: 'ع-ل-م', via: ['pattern'],
    result: findPath('ك-ت-ب', 'ع-ل-م', ['pattern']) },
  { id: 'path-none', label: 'لا مسار أ-ح-و إلى ك-ت-ب بلا كتب',
    kind: 'path', from: 'أ-ح-و', to: 'ك-ت-ب', via: ['related', 'field', 'pattern'],
    result: findPath('أ-ح-و', 'ك-ت-ب', ['related', 'field', 'pattern']) }
];

const meta = {
  phase: 32, name: 'KNOWLEDGE GRAPH', schemaVersion: 1,
  builtAt: new Date().toISOString(),
  declaration: 'رسم معرفي فوق كيانات مسجلة فقط: جذر وكلمة (صيغة) ولمّة ووزن وحس ومعنى ومصدر وكتاب وشاهد وآية وحقل دلالي وجذر مرتبط، بحواف مكتوبة النوع من سجلاتها الأصلية وبلا علاقة مخترعة. مستكشف الرسم يعرض جوار الجذر أو الكلمة بمرشحات نوع الحافة، ومسارًا بين جذرين عبر العلاقات المسجلة أو الحقول التحريرية المشتركة أو الأوزان القانونية المشتركة فقط، واللا مسار يُقال صراحة.',
  method: 'العقد: الجذور واللمّات والصيغ من السجل المعجمي، الأوزان تسميات مسجلة في السجلات (قانونية ومتغيرات مشكولة مرتبطة بقانونيها)، الحسس والحقول والعلاقات من النظام الدلالي، المعاني ملخصات موثقة وموجزات الجذور الموثقة، الشواهد سجلات نظام الأدلة ممثلة بتجميعها لكل جذر ونوع وكتاب مع بقاء سجلاتها المفردة في طبقة الأدلة، الآيات وروابطها من المصحف، الكتب والمصادر من سجل المصادر. الحواف كلها من سجل مسجل: نسبة جذر، رابط لمّة، وزن مسجل، حس بمستواه ومصدره ووسمه، معنى بمصدره، حضور كتاب، مصدر نسبة، شاهد بجذره وآيته أو كتابه ومصادره، أول ورود مسجل، إسناد حقل تحريري بدليله، وعلاقة دلالية بهدف جذر مسجل فقط (العلاقات بلا هدف جذر تبقى معروضة في الجوار ولا تصير حافة جذر). المسار بحث بالعرض أولًا على حواف مسجلة فقط؛ الحقل المشترك تصنيف تحريري لا ترادف، والوزن المشترك اشتراك قالب لا صلة دلالية.',
  sources: [
    ['roots', 'data/roots.json'], ['meanings', 'data/meanings/index.json'],
    ['quran', 'data/quran.json'], ['patterns', 'data/patterns.json'],
    ['advanced-search-index', 'data/advanced-search/index.json'],
    ['semantic-index', 'data/semantic/index.json'],
    ['evidence-index', 'data/evidence/index.json'],
    ['dictionary-index', 'data/dictionary/index.json'],
    ['lexical-index', 'data/lexical/index.json'],
    ['analyzer-coverage', 'data/analyzer-coverage.json']
  ].map(([id, file]) => ({ id, file, sha256: shaFile(file) })),
  inventory: {
    nodeCounts, totalNodes, edgeCounts, totalEdges,
    roots: rootNames.length, lemmas: lemmas.length, forms: forms.length,
    rootlessForms: rootlessForms.length,
    canonicalPatterns: canonicalNames.length,
    patternLabels: patterns.length,
    senses: sensesAll.length, meanings: meaningRoots.length,
    relations: relationsAll.length,
    relationsWithRootTarget: relationsAll.filter((x) => x.targetRoot).length,
    relationsWithoutRootTarget: relationsAll.filter((x) => !x.targetRoot).length,
    evidence: evidenceTotal,
    evidenceByType: { quran: evidenceVerseEdges, dictionary: evidenceBookEdges,
      hadith: 0, poetry: evidencePoetryEdges, prose: evidenceProseEdges, inscription: 0 },
    verses: Object.keys(quran.verses).length,
    verseLinks: edgeCounts['root-verse'],
    fields: FIELDS.length, fieldAssignments: edgeCounts['root-field'],
    books: BOOKS.length, sources: SOURCES.length,
    orphans: 0, dangling: 0,
    gold: advanced.meta.inventory.gold,
    coveragePct: advanced.meta.inventory.coveragePct
  },
  nodeTypes: [
    ['root', 'جذر'], ['lemma', 'لمّة'], ['form', 'كلمة/صيغة'],
    ['pattern', 'وزن'], ['sense', 'حس دلالي'], ['meaning', 'معنى'],
    ['source', 'مصدر'], ['book', 'كتاب معجمي'], ['evidence', 'شاهد'],
    ['verse', 'آية'], ['field', 'حقل دلالي تحريري']
  ],
  edgeTypes: Object.keys(edgeCounts),
  features: [
    { id: 'neighborhood', label: 'جوار الجذر/الكلمة', status: 'supported',
      method: 'شريحة كسولة بحرف الجذر الأول؛ مرشحات نوع الحافة؛ عدّ دقيق وقوائم بلا إسقاط صامت' },
    { id: 'path', label: 'مسار بين جذرين', status: 'supported',
      method: 'بحث بالعرض أولًا على علاقات مسجلة وحقول تحريرية مشتركة وأوزان قانونية مشتركة بمرشحات' },
    { id: 'filters', label: 'مرشحات الحواف', status: 'supported',
      method: 'إظهار/إخفاء اللمّات والصيغ والأوزان والحسس والمعنى والكتب والشواهد والآيات والحقول والعلاقات والمصادر' },
    { id: 'unsupported-evidence', label: 'شواهد حديث/نقش', status: 'unsupported',
      method: 'صفر صريح للحديث والنقش: لا مصدر موثق مرخّص بعد؛ الشعر والنثر مجمعان لكل جذر من طبقة الأدلة' }
  ],
  limitations: [
    'الشواهد ممثلة في شرائح الرسم بتجميعها لكل جذر ونوع وكتاب؛ سجلاتها المفردة بمواضعها وبصماتها في طبقة الأدلة Phase 19، ولا تُنسخ نصوصها هنا.',
    'الحقل الدلالي تصنيف تحريري بالكلمة المفتاحية بدليل حرفي، والعلاقة «معنى قريب» مشتقة من حقول مشتركة — ليست ترادفًا ولا حقيقة لغوية مدعاة.',
    'الوزن المشترك في المسار اشتراك قالب صرفي مسجل، لا صلة دلالية.',
    'العلاقات الدلالية بلا هدف جذر مسجل معروضة في الجوار بهدفها النصي ولا تصير حافة جذر-جذر.',
    'أول ورود حافة أول موضع مسجل فقط، لا كل مواضع الصيغة؛ روابط الجذر بالآيات كاملة من byRoot.',
    'الحديث والنقوش صفر صريح بلا مصدر موثق مرخّص بعد؛ الشعر والنثر من ويكي مصدر العربية CC BY-SA 4.0 ومجمعان لكل جذر.',
    'لا فحص بصري: Chromium بلا رأس لا يعمل في الصندوق، والدليل بنيوي/كود/اختبار والفحص على هاتف المستخدم بعد النشر.'
  ],
  cases
};
const index = {
  meta,
  dictionaries: {
    patterns, canonicalPatterns: canonicalNames, books: BOOKS,
    sources: SOURCES, fields: FIELDS
  },
  roots: rootNames,
  rootPath,
  wordLocator,
  shards: shardManifest
};
fs.writeFileSync(path.join(outDir, 'index.json'),
  JSON.stringify(index) + '\n');
console.log('knowledge-graph: nodes ' + totalNodes + ', edges ' + totalEdges +
  ', shards ' + shardManifest.length + ', cases ' + cases.length);
