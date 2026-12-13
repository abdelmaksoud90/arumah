/* Phase 28 — WORD FINDER: باحث كلمات بمعايير فوق السجل
   المعجمي المسجل فقط (لمّات وصيغ)، بلا كلمة مولّدة وبلا
   نتيجة مسقطة صامتًا: العدد الكلي دقيق والصفحات تستوعب الكل.
   كل سجل يحمل وزنه ومعناه وتكراره ومصدره وسياق أول وروده
   حيث سُجّلت، والغياب صريح لا مخترع. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex');
const pct = (a, b) => b ? Math.round((a / b) * 10000) / 100 : 0;
const norm = (s) => String(s == null ? '' : s).normalize('NFC')
  .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
const rootKey = (s) => norm(String(s == null ? '' : s).replace(/[-\s]/g, ''));

const lexicalIndex = read('data/lexical/index.json');
const patternsData = read('data/patterns.json');
const meaningsData = read('data/meanings.json');
const roots = read('data/roots.json');
const quran = read('data/quran.json');
const coverage = read('data/analyzer-coverage.json');
const meaningByRoot = {};
for (const m of meaningsData.meanings) meaningByRoot[m.root] = m;

const records = [];
for (const kind of ['lemmas', 'forms']) {
  const dir = path.join(root, 'data/lexical', kind);
  for (const f of fs.readdirSync(dir).sort()) {
    for (const r of read('data/lexical/' + kind + '/' + f).records) {
      const ev = r.evidence || {};
      const rootMeaning = r.root ? meaningByRoot[r.root] : null;
      records.push({
        id: r.id,
        type: kind === 'lemmas' ? 'lemma' : 'form',
        display: r.vocalizedForm || r.citationForm || r.normalizedForm,
        normalized: r.normalizedForm,
        root: r.root || null,
        lemma: r.lemma || null,
        pattern: r.pattern || null,
        posCodes: r.posCodes || [],
        frequency: r.frequency == null ? null : r.frequency,
        firstVerse: ev.firstVerse || null,
        verseCount: ev.verseCount == null ? null : ev.verseCount,
        meaning: r.meaning || null,
        hasMeaning: !!(r.meaning || (rootMeaning && rootMeaning.summary)),
        sources: r.source || [],
        attestation: r.attestation,
        lexicalClass: r.lexicalClass
      });
    }
  }
}
records.sort((a, b) =>
  (a.type < b.type ? -1 : a.type > b.type ? 1 : 0) ||
  String(a.root || '').localeCompare(String(b.root || ''), 'ar') ||
  ((b.frequency || 0) - (a.frequency || 0)) ||
  a.display.localeCompare(b.display, 'ar') ||
  (a.id < b.id ? -1 : 1));

function freqBand(f) {
  if (f == null) return 'unrecorded';
  if (f === 0) return 'zero';
  if (f === 1) return '1';
  if (f <= 5) return '2-5';
  if (f <= 20) return '6-20';
  if (f <= 100) return '21-100';
  return '101+';
}
function matches(r, c) {
  if (c.type && r.type !== c.type) return false;
  if (c.root && rootKey(r.root) !== rootKey(c.root)) return false;
  if (c.pattern === '__none__' ? r.pattern : (c.pattern && r.pattern !== c.pattern)) return false;
  if (c.pos === '__none__' ? r.posCodes.length : (c.pos && !r.posCodes.includes(c.pos))) return false;
  if (c.lexicalClass && r.lexicalClass !== c.lexicalClass) return false;
  if (c.freqBand && freqBand(r.frequency) !== c.freqBand) return false;
  if (c.verse === 'has' && !r.firstVerse) return false;
  if (c.verse === 'none' && r.firstVerse) return false;
  if (c.meaning === 'has' && !r.hasMeaning) return false;
  if (c.meaning === 'none' && r.hasMeaning) return false;
  if (c.starts && !r.normalized.startsWith(norm(c.starts))) return false;
  if (c.ends && !r.normalized.endsWith(norm(c.ends))) return false;
  if (c.contains && !r.normalized.includes(norm(c.contains))) return false;
  if (c.minLen && [...r.normalized].length < c.minLen) return false;
  if (c.maxLen && [...r.normalized].length > c.maxLen) return false;
  return true;
}

const querySetDef = [
  { id: 'all', label: 'كل السجلات', criteria: {} },
  { id: 'root-ktb', label: 'جذر ك-ت-ب', criteria: { root: 'ك-ت-ب' } },
  { id: 'root-ktb-lemma', label: 'لمّات ك-ت-ب', criteria: { root: 'كتب', type: 'lemma' } },
  { id: 'root-bkw', label: 'جذر ب-ك-و', criteria: { root: 'ب-ك-و' } },
  { id: 'pattern-fail', label: 'وزن فاعل', criteria: { pattern: 'فاعل' } },
  { id: 'pattern-none', label: 'بلا وزن مسجل', criteria: { pattern: '__none__' } },
  { id: 'pos-verb', label: 'فعل', criteria: { pos: 'verb' } },
  { id: 'pos-none', label: 'بلا قسم كلام', criteria: { pos: '__none__' } },
  { id: 'freq-101', label: 'تكرار 101+', criteria: { freqBand: '101+' } },
  { id: 'freq-1', label: 'تكرار 1', criteria: { freqBand: '1' } },
  { id: 'freq-unrecorded', label: 'تكرار غير مسجل', criteria: { freqBand: 'unrecorded' } },
  { id: 'verse-none', label: 'بلا ورود آية مسجل', criteria: { verse: 'none' } },
  { id: 'meaning-has', label: 'بمعنى موثق', criteria: { meaning: 'has' } },
  { id: 'meaning-none', label: 'بلا معنى موثق', criteria: { meaning: 'none' } },
  { id: 'starts-m', label: 'تبدأ بميم', criteria: { starts: 'م' } },
  { id: 'ends-wn', label: 'تنتهي بواو ونون', criteria: { ends: 'ون' } },
  { id: 'contains-ktb', label: 'فيها كتب', criteria: { contains: 'كتب' } },
  { id: 'len-3', label: 'طولها 3 حروف', criteria: { minLen: 3, maxLen: 3 } },
  { id: 'particle', label: 'حروف وأدوات', criteria: { lexicalClass: 'particle' } },
  { id: 'unknown-class', label: 'غير مصنفة الجذر', criteria: { lexicalClass: 'unknown' } },
  { id: 'combo-ktb-fail', label: 'ك-ت-ب على فاعل', criteria: { root: 'ك-ت-ب', pattern: 'فاعل' } },
  { id: 'combo-verb-freq', label: 'أفعال تكرارها 21-100 بمعنى', criteria: { pos: 'verb', freqBand: '21-100', meaning: 'has' } },
  { id: 'empty-root', label: 'جذر غير موجود (فارغ صادق)', criteria: { root: 'ز-ز-ز-ز' } },
  { id: 'empty-combo', label: 'تركيبة فارغة (ك-ت-ب حرف)', criteria: { root: 'ك-ت-ب', lexicalClass: 'particle' } }
];
const querySet = querySetDef.map((q) => {
  const hits = records.filter((r) => matches(r, q.criteria));
  return { ...q, count: hits.length,
    idsSha256: crypto.createHash('sha256').update(hits.map((r) => r.id).join('\n')).digest('hex') };
});

/* ترميز مضغوط بقواميس — الفك في الواجهة والاختبار */
function dict(values) {
  const list = [...new Set(values)];
  const index = new Map(list.map((v, i) => [v, i]));
  return { list, index };
}
const rootDict = dict(records.map((r) => r.root).filter(Boolean).sort());
const patternDict = dict(records.map((r) => r.pattern).filter(Boolean).sort());
const posDict = dict(records.map((r) => r.posCodes.join('+')).sort());
const sourceDict = dict(records.map((r) => r.sources.join('+')).sort());
const attDict = dict(records.map((r) => r.attestation).sort());
const classDict = dict(records.map((r) => r.lexicalClass).sort());
const encoded = records.map((r) => [
  r.type === 'lemma' ? 0 : 1,
  r.display,
  norm(r.display) === r.normalized ? null : r.normalized,
  r.root ? rootDict.index.get(r.root) : -1,
  r.lemma,
  r.pattern ? patternDict.index.get(r.pattern) : -1,
  posDict.index.get(r.posCodes.join('+')),
  r.frequency,
  r.firstVerse,
  r.verseCount,
  r.meaning,
  sourceDict.index.get(r.sources.join('+')),
  attDict.index.get(r.attestation),
  classDict.index.get(r.lexicalClass)
]);

const countBy = (fn) => {
  const out = {};
  for (const r of records) { const k = fn(r); out[k] = (out[k] || 0) + 1; }
  return out;
};
const meta = {
  phase: 28,
  name: 'WORD FINDER',
  schemaVersion: 1,
  builtAt: new Date().toISOString(),
  declaration: 'باحث كلمات من الجذر إلى كلماته وبمعايير مسجلة فقط: كل نتيجة لمّة أو صيغة حقيقية من السجل المعجمي بوزنها ومعناها الموثق حيث سُجّل وتكرارها ومصدرها وسياق أول وروده حيث سُجّل. العدد الكلي دقيق والتصفح بالصفحات يستوعب الكل بلا إسقاط صامت، والفارغ فارغ صادق.',
  method: 'السجلات هي لمّات السجل المعجمي (Phase 9) وصيغه كلها بلا توليد وبلا حذف، والمعايير مطابقة حتمية على حقول مسجلة: الجذر (بشرطات أو بلا، بتطبيع الهمزات)، الوزن، قسم الكلام، النوع، الصنف، شريط التكرار المسجل، وجود أول ورود آية، وجود معنى موثق (معنى لمّة مسجل أو ملخص جذر موثق)، وخصائص حروف الصيغة المطبعة (بداية/نهاية/احتواء/طول). الدقة والاكتمال مقيسان بمجموعة استعلامات معلنة يعاد حسابها مستقلًا من شظايا السجل المعجمي في الاختبار: العدد وبصمة معرفات النتائج، وإيجابيات كاذبة صفر بتعريف المطابقة نفسه.',
  sources: [
    { id: 'lexical-index', file: 'data/lexical/index.json', sha256: sha('data/lexical/index.json') },
    { id: 'patterns', file: 'data/patterns.json', sha256: sha('data/patterns.json') },
    { id: 'meanings', file: 'data/meanings.json', sha256: sha('data/meanings.json') },
    { id: 'roots', file: 'data/roots.json', sha256: sha('data/roots.json') },
    { id: 'quran', file: 'data/quran.json', sha256: sha('data/quran.json') },
    { id: 'analyzer-coverage', file: 'data/analyzer-coverage.json', sha256: sha('data/analyzer-coverage.json') }
  ],
  inventory: {
    records: records.length,
    lemmas: records.filter((r) => r.type === 'lemma').length,
    forms: records.filter((r) => r.type === 'form').length,
    roots: roots.length,
    rootsInRecords: rootDict.list.length,
    rootless: records.filter((r) => !r.root).length,
    patterns: patternsData.patterns.length,
    patternsInRecords: patternDict.list.length,
    withPattern: records.filter((r) => r.pattern).length,
    withPos: records.filter((r) => r.posCodes.length).length,
    withFrequency: records.filter((r) => r.frequency != null).length,
    withVerse: records.filter((r) => r.firstVerse).length,
    withMeaning: records.filter((r) => r.hasMeaning).length,
    lemmaMeanings: records.filter((r) => r.meaning).length,
    meaningRoots: meaningsData.meanings.length,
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
      [code, v.labelAr, records.filter((r) => r.posCodes.includes(code)).length])
      .filter((x) => x[2] > 0),
    classes: Object.entries(countBy((r) => r.lexicalClass)),
    freqBands: [['unrecorded', 'غير مسجل'], ['1', '1'], ['2-5', '2–5'], ['6-20', '6–20'],
      ['21-100', '21–100'], ['101+', '101+']]
      .map(([id, label]) => [id, label, records.filter((r) => freqBand(r.frequency) === id).length])
  },
  querySet,
  features: [
    { id: 'root-to-words', label: 'من الجذر إلى كلماته', status: 'supported',
      method: 'مطابقة جذر مسجل دقيقة (بشرطات أو بلا، بتطبيع صور الهمزة) على اللمّات والصيغ معًا أو أحدهما.' },
    { id: 'patterns', label: 'الأوزان', status: 'supported',
      method: 'وزن مسجل في السجل المعجمي كما هو (الأوزان القانونية المثبتة ومتغيراتها المشكولة المسجلة)، أو «بلا وزن مسجل» صراحة.' },
    { id: 'meanings', label: 'المعاني', status: 'partial',
      method: 'معنى لمّة مسجل حيث وُجد، وإلا ملخص جذر موثق بكتابه حيث سُجّل (307 جذور بملخص)؛ غيره «لا معنى موثق مسجل» بلا توليد.' },
    { id: 'frequency', label: 'التكرار', status: 'supported',
      method: 'تكرار مسجل في المدوّنة بشرائط معلنة؛ غير المسجل شريط صريح لا صفر مخترع.' },
    { id: 'sources', label: 'المصادر', status: 'supported',
      method: 'رموز مصادر السجل المعجمي كما سُجّلت لكل سجل، بلا نسبة إضافية.' },
    { id: 'context', label: 'السياق', status: 'partial',
      method: 'أول ورود آية مسجل وعدد الآيات للصيغ؛ نص الآية حرفي من data/quran.json عند الطلب، ومواضع توكنات اللمّات الدقيقة غير مدّعاة.' },
    { id: 'completeness', label: 'الاكتمال والتصفح', status: 'supported',
      method: 'عدد كلي دقيق قبل التصفح، وصفحات 50 تستوعب كل النتائج بلا سقف صامت؛ الفارغ معلن بعدده صفر.' },
    { id: 'letter-features', label: 'خصائص الحروف', status: 'supported',
      method: 'بداية ونهاية واحتواء وطول على الصيغة المطبعة المسجلة بتطبيع المحلل المعلن.' }
  ],
  limitations: [
    'السجلات لمّات وصيغ السجل المعجمي الحالي فقط؛ كلمة غير مسجلة فيه لا تظهر ولا تُولّد، وغيابها لا يعني غيابها من العربية.',
    'المعنى ملخص جذر موثق أو معنى لمّة مسجل حيث وُجد، لا معنى الكلمة في كل سياق.',
    'التكرار تكرار مدوّنة المصحف المسجل؛ غير المسجل لا يعني صفر ورود في العربية.',
    'خصائص الحروف على الصيغة المطبعة، فصور الهمزة والتاء المربوطة والألف المقصورة موحدة فيها كما في تطبيع المحلل.'
  ],
  entryCriteria: [
    'توسيع السجلات: مصدر معجمي/مدوّنة جديد بترخيص موثق يدخل بقاعدة مقام التغطية، ثم إعادة بناء وقياس مجموعة الاستعلامات.',
    'معاني كلمات أوسع: معنى لمّة/صيغة منقول بمصدره لكل سجل، لا ملخص جذر وحده.'
  ]
};

const out = {
  meta,
  dictionaries: {
    roots: rootDict.list,
    patterns: patternDict.list,
    pos: posDict.list,
    sources: sourceDict.list,
    attestations: attDict.list,
    classes: classDict.list,
    meanings: Object.fromEntries(meaningsData.meanings.map((m) =>
      [m.root, [m.summary || null, m.book || null]])),
    posLabels: Object.fromEntries(Object.entries(lexicalIndex.posTaxonomy)
      .map(([code, v]) => [code, v.labelAr])),
    sourceLabels: {
      'SRC-QURAN-TEXT-SIMPLE': 'نص المصحف المسجل',
      'SRC-QURAN-CORPUS-DD': 'المدوّنة القرآنية المسجلة',
      'SRC-PROJECT-ORIGINAL': 'محتوى أصلي للمشروع'
    }
  },
  fields: ['type', 'display', 'normalized', 'root', 'lemma', 'pattern', 'pos', 'frequency',
    'firstVerse', 'verseCount', 'meaning', 'sources', 'attestation', 'lexicalClass'],
  records: encoded
};
fs.mkdirSync(path.join(root, 'data/word-finder'), { recursive: true });
fs.writeFileSync(path.join(root, 'data/word-finder/index.json'), JSON.stringify(out) + '\n');
console.log(JSON.stringify({ records: records.length, inventory: meta.inventory,
  queryCounts: querySet.map((q) => [q.id, q.count]) }, null, 1));
