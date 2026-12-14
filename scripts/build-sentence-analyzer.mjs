/* Phase 26 — SENTENCE ANALYZER: قياس محلل الجمل على آيات
   المصحف بوصفها جمل اختبار، بنفس نواة المحلل المشحونة في
   index.html (استخراج حرفي بين ANALYZER-START/END) ونفس بحث
   السجل المعجمي في الواجهة (الصيغة ثم متغير «ال»). لا إعراب
   سياقي مخترع: الوظيفة والتبعية غير مدعومة صراحة (Phase 24)،
   والمعنى من ملخصات موثقة مسجلة فقط، والتشكيل مرشحون مسجلون
   فقط (Phase 25). نص المصحف لا يُمس؛ التطبيع في الذاكرة. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { loadMeaningsData, meaningsSha } from './lib-meanings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex');
const pct = (a, b) => Math.round((a / b) * 10000) / 100;

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const m = html.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//);
if (!m) { console.error('✗ ANALYZER markers missing'); process.exit(1); }
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const { analyzeText, analyzerBuildRootIndex, analyzerNormalize } = ctx;

const quran = read('data/quran.json');
const wordIndex = read('data/word-index.json');
const roots = read('data/roots.json');
const lemmaMap = read('data/analyzer-lemmas.json');
const meanings = loadMeaningsData();
const coverage = read('data/analyzer-coverage.json');

const lexicalByNorm = {};
for (const f of fs.readdirSync(path.join(root, 'data/lexical/forms')).sort()) {
  const d = read('data/lexical/forms/' + f);
  for (const r of d.records) lexicalByNorm[r.normalizedForm] = r;
}
/* نفس بحث الواجهة: الصيغة ثم متغير «ال» */
function lexicalFor(norm) {
  const cands = [norm];
  if (norm.indexOf('ال') === 0 && norm.length > 2) cands.push(norm.slice(2));
  else cands.push('ال' + norm);
  for (const c of cands) if (lexicalByNorm[c]) return lexicalByNorm[c];
  return null;
}
const diacKeys = new Set();
const diacCandCount = new Map();
for (const f of fs.readdirSync(path.join(root, 'data/diacritization')).sort()) {
  if (f === 'index.json') continue;
  const d = read('data/diacritization/' + f);
  for (const [k, rec] of Object.entries(d.records)) {
    diacKeys.add(k);
    diacCandCount.set(k, rec.candidates.length);
  }
}
const meaningRoots = new Set(meanings.meanings.map((x) => x.root));
const rootIndex = analyzerBuildRootIndex(roots);

let tokens = 0;
const kinds = { root: 0, particle: 0, unknown: 0 };
const morphStatus = { analyzed: 0, ambiguous: 0, unknown: 0 };
const field = { root: 0, lemma: 0, pattern: 0, pos: 0, diac: 0, diacAmbiguous: 0,
  meaning: 0, confidence: 0, segmentation: 0, evidence: 0 };
let rootedCmp = 0, rootedMatch = 0, rootedAltHas = 0;
let particleLexical = 0, particleCmp = 0;
let versesWithUnknown = 0, versesFullyAnalyzed = 0, distinctRootsSum = 0, ambiguousCandTokens = 0;
const distinct = new Map(); /* norm -> first analysis summary */
const unknownForms = new Map();
const samples = [];
const sampleRefs = new Set(['1:2', '112:1', '2:2']);

for (const [ref, text] of Object.entries(quran.verses)) {
  /* lexicalByNorm للواجهة: خريطة بمفتاح الصيغة المطبعة */
  const pairs = ctx.analyzerTokenize(text);
  const lexMap = {};
  for (const p of pairs) { const l = lexicalFor(p.norm); if (l) lexMap[p.norm] = l; }
  const res = analyzeText(text, wordIndex, rootIndex, lemmaMap, lexMap);
  let verseUnknown = 0;
  const verseRoots = new Set();
  const sampleToks = [];
  for (const a of res.analyses) {
    tokens++;
    kinds[a.kind] = (kinds[a.kind] || 0) + 1;
    const morph = a.morphology;
    morphStatus[morph.status] = (morphStatus[morph.status] || 0) + 1;
    const c = morph.candidates[0];
    if (c.root) { field.root++; verseRoots.add(c.root); }
    if (c.lemma) field.lemma++;
    if (c.pattern) field.pattern++;
    if (c.posCodes && c.posCodes.length) field.pos++;
    if (diacKeys.has(a.norm)) {
      field.diac++;
      if ((diacCandCount.get(a.norm) || 0) > 1) field.diacAmbiguous++;
    }
    if (c.root && meaningRoots.has(c.root)) field.meaning++;
    if (c.confidence && c.confidence.score > 0) field.confidence++;
    if (c.segmentation && c.segmentation.stem) field.segmentation++;
    if (c.evidence && c.evidence.length) field.evidence++;
    if (morph.candidates.length > 1) ambiguousCandTokens++;
    if (morph.status === 'unknown') {
      verseUnknown++;
      unknownForms.set(a.norm, (unknownForms.get(a.norm) || 0) + 1);
    }
    const lex = lexicalByNorm[a.norm];
    if (a.kind === 'root' && lex && lex.root) {
      rootedCmp++;
      if (c.root === lex.root) rootedMatch++;
      else if (morph.candidates.some((x) => x.root === lex.root)) rootedAltHas++;
    }
    if (a.kind === 'particle' && lex) {
      particleCmp++;
      if (lex.lexicalClass === 'particle' || lex.lexicalClass === 'pronoun' || !lex.root) particleLexical++;
    }
    if (!distinct.has(a.norm)) {
      distinct.set(a.norm, { kind: a.kind, status: morph.status,
        root: !!c.root, lemma: !!c.lemma, pattern: !!c.pattern,
        pos: !!(c.posCodes && c.posCodes.length), candidates: morph.candidates.length });
    }
    if (sampleRefs.has(ref)) {
      sampleToks.push({ form: a.orig, norm: a.norm, kind: a.kind,
        root: c.root || null, lemma: c.lemma || null, pattern: c.pattern || null,
        pos: (c.posCodes || []).join('، ') || null,
        confidence: c.confidence ? c.confidence.score : 0,
        candidates: morph.candidates.length });
    }
  }
  if (verseUnknown) versesWithUnknown++; else versesFullyAnalyzed++;
  distinctRootsSum += verseRoots.size;
  if (sampleRefs.has(ref)) samples.push({ ref, text, tokens: sampleToks });
}
samples.sort((a, b) => ['1:2', '112:1', '2:2'].indexOf(a.ref) - ['1:2', '112:1', '2:2'].indexOf(b.ref));

const distinctField = { root: 0, lemma: 0, pattern: 0, pos: 0, ambiguous: 0, unknown: 0 };
for (const d of distinct.values()) {
  if (d.root) distinctField.root++;
  if (d.lemma) distinctField.lemma++;
  if (d.pattern) distinctField.pattern++;
  if (d.pos) distinctField.pos++;
  if (d.candidates > 1) distinctField.ambiguous++;
  if (d.status === 'unknown') distinctField.unknown++;
}
const topUnknown = [...unknownForms.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
  .slice(0, 12).map(([form, n]) => ({ form, tokens: n }));

const meta = {
  phase: 26,
  name: 'SENTENCE ANALYZER',
  schemaVersion: 1,
  builtAt: new Date().toISOString(),
  declaration: 'محلل جمل فوق محركات أرومة القائمة: تقطيع وتطبيع وجذر ولمّة ووزن وقسم كلام وصرف وتشكيل مسجل ومعنى موثق حيث سُجّل، كل حقل بحالته ومصدره وثقته المنهجية، والالتباس معلن بكل مرشحيه. الوظيفة النحوية والعلاقات التبعية غير مدعومة صراحة بصفر سجلات (Phase 24) فلا إعراب سياقي مخترع، وغير المعروف يبقى غير معروف بلا جذر قسري.',
  method: 'القياس على آيات المصحف الستة آلاف ومئتين وست وثلاثين بوصفها جمل اختبار: نص كل آية يدخل نواة المحلل المشحونة نفسها (analyzeText المستخرجة حرفيًا من index.html) بفهرس الكلمات وخريطة الألفاظ وبحث السجل المعجمي نفسه في الواجهة. دقة الجذر مقيسة على التوكنات ذات الجذر التي لصيغتها المطبعة سجل معجمي بجذر مسجل: مطابقة الجذر الأساسي لذلك الجذر. لا ذهب خارجي؛ الذهب المسجل للمحلل من ملف التغطية.',
  sources: [
    { id: 'quran', file: 'data/quran.json', sha256: sha('data/quran.json') },
    { id: 'word-index', file: 'data/word-index.json', sha256: sha('data/word-index.json') },
    { id: 'roots', file: 'data/roots.json', sha256: sha('data/roots.json') },
    { id: 'analyzer-lemmas', file: 'data/analyzer-lemmas.json', sha256: sha('data/analyzer-lemmas.json') },
    { id: 'meanings', file: 'data/meanings/index.json', sha256: meaningsSha() },
    { id: 'diacritization-index', file: 'data/diacritization/index.json', sha256: sha('data/diacritization/index.json') },
    { id: 'lexical-index', file: 'data/lexical/index.json', sha256: sha('data/lexical/index.json') },
    { id: 'analyzer-coverage', file: 'data/analyzer-coverage.json', sha256: sha('data/analyzer-coverage.json') }
  ],
  inventory: {
    sentences: Object.keys(quran.verses).length,
    tokens,
    distinctForms: distinct.size,
    kinds,
    morphStatus,
    versesFullyAnalyzed,
    versesWithUnknown,
    avgTokensPerSentence: Math.round((tokens / Object.keys(quran.verses).length) * 100) / 100,
    avgDistinctRootsPerSentence: Math.round((distinctRootsSum / Object.keys(quran.verses).length) * 100) / 100,
    meaningRoots: meaningRoots.size,
    diacKeys: diacKeys.size
  },
  accuracy: {
    rootedComparedTokens: rootedCmp,
    rootedMatchTokens: rootedMatch,
    rootedMatchPct: pct(rootedMatch, rootedCmp),
    rootedAltHasTokens: rootedAltHas,
    particleComparedTokens: particleCmp,
    particleNoRootTokens: particleLexical,
    unknownTokens: morphStatus.unknown,
    unknownTokensPct: pct(morphStatus.unknown, tokens),
    unknownDistinctForms: unknownForms.size,
    ambiguousTokens: ambiguousCandTokens,
    ambiguousTokensPct: pct(ambiguousCandTokens, tokens),
    gold: {
      correctDistinct: coverage.summary.goldCorrectDistinct,
      coveredDistinct: coverage.summary.goldCoveredDistinct,
      correctPct: coverage.summary.goldCorrectPct,
      wrongDistinct: coverage.summary.wrongDistinct,
      wrongTokens: coverage.summary.wrongTokens,
      particleOverrideDistinct: coverage.summary.goldParticleOverrideDistinct,
      particleOverrideTokens: coverage.summary.goldParticleOverrideTokens
    },
    coveragePct: coverage.summary.analyzedDistinctPct
  },
  completeness: Object.fromEntries(Object.entries(field).map(([k, v]) =>
    [k, { tokens: v, pct: pct(v, tokens) }])),
  distinctCompleteness: Object.fromEntries(Object.entries(distinctField).map(([k, v]) =>
    [k, { forms: v, pct: pct(v, distinct.size) }])),
  features: [
    { id: 'tokenization', label: 'التقطيع والتطبيع', status: 'supported',
      method: 'مقطّع المحلل القائم يحفظ رسم المستخدم للعرض، والتطبيع للمطابقة في الذاكرة فقط.' },
    { id: 'root', label: 'الجذر', status: 'supported',
      method: 'نواة المحلل: فهرس صيغ ثم تجريد ثم إنقاذ ألفاظ ثم قاعدة وزن؛ الحرف والضمير بلا جذر، والمجهول بلا جذر قسري.' },
    { id: 'lemma-pattern-pos', label: 'اللمّة والوزن وقسم الكلام', status: 'partial',
      method: 'من السجل المعجمي وخريطة الألفاظ والوزن المطابق؛ الغائب «غير مسجل/مش متأكد» صراحة.' },
    { id: 'morphology', label: 'الصرف المفصل', status: 'supported',
      method: 'محركا المرحلتين 10–11: مرشحون مرتبون وتقطيع وسمات وأدلة لكل حقل، بلا AI inference.' },
    { id: 'diacritization', label: 'التشكيل المسجل', status: 'partial',
      method: 'مرشحو Phase 25 المسجلون مرتبين بالتكرار؛ الملتبس معلن ولا حسم سياقي، وغير المسجل «غير مسجل».' },
    { id: 'meaning', label: 'المعنى الموثق', status: 'partial',
      method: 'ملخص موثق مسجل لجذر الكلمة من data/meanings/index.json حيث وُجد فقط؛ غيره «لا معنى موثق مختصر مسجل» بلا توليد.' },
    { id: 'syntax', label: 'الوظيفة النحوية والتبعية', status: 'unsupported',
      method: 'غير مدعومة صراحة بصفر سجلات (Phase 24) حتى يدخل مصدر نحو موثق مرخّص بقاعدة المقام؛ لا إعراب مخترع.' },
    { id: 'confidence', label: 'الثقة والمصادر', status: 'supported',
      method: 'درجة منهجية من مسار الوصول وقوة الأدلة مع سلسلة أدلة لكل مرشح؛ ليست احتمالًا إحصائيًا.' }
  ],
  errorClasses: [
    { id: 'unknown', label: 'توكن بلا تحليل موثوق', tokens: morphStatus.unknown, distinct: unknownForms.size },
    { id: 'ambiguous', label: 'توكن ملتبس بأكثر من مرشح', tokens: ambiguousCandTokens, distinct: distinctField.ambiguous },
    { id: 'no-lemma', label: 'توكن بلا لمّة مسجلة', tokens: tokens - field.lemma, distinct: distinct.size - distinctField.lemma },
    { id: 'no-pattern', label: 'توكن بلا وزن مثبت', tokens: tokens - field.pattern, distinct: distinct.size - distinctField.pattern },
    { id: 'no-pos', label: 'توكن بلا قسم كلام', tokens: tokens - field.pos, distinct: distinct.size - distinctField.pos },
    { id: 'no-diac', label: 'توكن بلا مرشح تشكيل مسجل', tokens: tokens - field.diac, distinct: null },
    { id: 'diac-ambiguous', label: 'توكن تشكيله ملتبس', tokens: field.diacAmbiguous, distinct: null },
    { id: 'no-meaning', label: 'توكن بلا معنى موثق مختصر لجذره', tokens: tokens - field.meaning, distinct: null },
    { id: 'syntax-unsupported', label: 'وظيفة نحوية/تبعية — غير مدعومة', tokens, distinct: distinct.size }
  ],
  topUnknown,
  samples,
  limitations: [
    'القياس على آيات المصحف بوصفها جمل اختبار؛ جملة عربية حديثة خارج مفردات المدوّنة قد تحوي مجهولًا أكثر، ولا تُدّعى لها الدقة نفسها.',
    'دقة الجذر مقيسة ضد جذر السجل المعجمي للصيغة المطبعة، وهو مرجع مسجل لا ذهب خارجي مستقل؛ الحروف مستبعدة من المقام لأنها بلا جذر بالتصميم.',
    'المعنى المعروض ملخص جذر موثق حيث سُجّل، لا معنى الكلمة في سياق جملة المستخدم؛ فض التباس المعنى بالسياق غير مدعوم.',
    'التشكيل مرشحون مسجلون مرتبون بالتكرار، لا حسم نحوي أو سياقي؛ الأول الأكثر ورودًا لا «الصحيح» بالضرورة.',
    'الوظيفة النحوية والعلاقات التبعية وشجرة الجملة غير مدعومة صراحة بصفر سجلات حتى يدخل مصدر موثق مرخّص.',
    'الثقة درجة منهجية معلنة الأساس، ليست احتمال صحة إحصائيًا.'
  ],
  entryCriteria: [
    'مصدر نحو/إعراب: مجموعة وطبعة ومصدر حكم مسمى وترخيص موثق يسمح بالاستعمال، يدخل بقاعدة مقام التغطية قبل أي وظيفة أو تبعية.',
    'ذهب خارجي لدقة الجمل: مجموعة جمل محللة بترخيص موثق واتفاق معلنين، تُقاس عليها الدقة قبل ادعائها خارج المدوّنة.',
    'معانٍ سياقية: مصدر معانٍ كلمات موثق مرخّص لكل لمّة، لا توليد من ملخص الجذر.'
  ]
};

fs.mkdirSync(path.join(root, 'data/sentence-analyzer'), { recursive: true });
fs.writeFileSync(path.join(root, 'data/sentence-analyzer/index.json'),
  JSON.stringify({ meta }, null, 1) + '\n');
console.log(JSON.stringify({ tokens, kinds, morphStatus, field,
  rootedCmp, rootedMatch, rootedMatchPct: pct(rootedMatch, rootedCmp),
  versesFullyAnalyzed, versesWithUnknown, distinct: distinct.size,
  unknownDistinct: unknownForms.size }, null, 1));
