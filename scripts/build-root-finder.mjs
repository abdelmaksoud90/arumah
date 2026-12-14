/* Phase 27 — ROOT FINDER: قياس باحث الجذور بنواة المحلل
   المشحونة نفسها على توكنات آيات المصحف وصيغها المطبعة
   المختلفة. المرشح الأساسي والبدائل كما يرتبها محرك الصرف؛
   الحرف والضمير بلا جذر، والمجهول بلا جذر قسري، والالتباس
   معلن. §73-ب أعيد قياسها على الكود الحالي ولم تُنفذ لأن
   أرقامها تغيرت بعد توسع الجذور — موثق في السجل. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { loadMeaningsData, meaningsSha } from './lib-meanings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex');
const pct = (a, b) => b ? Math.round((a / b) * 10000) / 100 : 0;

const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const m = html.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//);
if (!m) { console.error('✗ ANALYZER markers missing'); process.exit(1); }
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const { analyzeText, analyzerBuildRootIndex } = ctx;

const quran = read('data/quran.json');
const wordIndex = read('data/word-index.json');
const roots = read('data/roots.json');
const lemmaMap = read('data/analyzer-lemmas.json');
const coverage = read('data/analyzer-coverage.json');
const meanings = loadMeaningsData();

const lexicalByNorm = {};
for (const f of fs.readdirSync(path.join(root, 'data/lexical/forms')).sort()) {
  const d = read('data/lexical/forms/' + f);
  for (const r of d.records) lexicalByNorm[r.normalizedForm] = r;
}
function lexicalFor(norm) {
  const cands = [norm];
  if (norm.indexOf('ال') === 0 && norm.length > 2) cands.push(norm.slice(2));
  else cands.push('ال' + norm);
  for (const c of cands) if (lexicalByNorm[c]) return lexicalByNorm[c];
  return null;
}
const rootIndex = analyzerBuildRootIndex(roots);
const variantRoots = roots.filter((r) => (r.variants || []).length);
const attributionRoots = roots.filter((r) => (r.attributionNotes || []).length);

let tokens = 0;
const kinds = { root: 0, particle: 0, unknown: 0 };
const candKinds = {};
let unknownTokens = 0, ambiguousTokens = 0, multiRootTokens = 0;
let cmpTokens = 0, primaryMatchTokens = 0, anyMatchTokens = 0;
let particleForcedRoot = 0, unknownForcedRoot = 0;
const distinct = new Map();
const topUnknown = new Map();

for (const text of Object.values(quran.verses)) {
  const lexMap = {};
  for (const p of ctx.analyzerTokenize(text)) {
    const l = lexicalFor(p.norm);
    if (l) lexMap[p.norm] = l;
  }
  const res = analyzeText(text, wordIndex, rootIndex, lemmaMap, lexMap);
  for (const a of res.analyses) {
    tokens++;
    kinds[a.kind] = (kinds[a.kind] || 0) + 1;
    const cands = a.morphology.candidates;
    const c = cands[0];
    candKinds[c.kind] = (candKinds[c.kind] || 0) + 1;
    const rootCands = [...new Set(cands.filter((x) => x.root).map((x) => x.root))];
    if (a.morphology.status === 'unknown') {
      unknownTokens++;
      topUnknown.set(a.norm, (topUnknown.get(a.norm) || 0) + 1);
      if (c.root) unknownForcedRoot++;
    }
    if (cands.length > 1) ambiguousTokens++;
    if (rootCands.length > 1) multiRootTokens++;
    if (a.kind === 'particle' && c.root) particleForcedRoot++;
    const lex = lexicalByNorm[a.norm];
    let cmp = false, prim = false, any = false;
    if (a.kind === 'root' && lex && lex.root) {
      cmp = true; cmpTokens++;
      if (c.root === lex.root) { prim = true; primaryMatchTokens++; }
      if (rootCands.includes(lex.root)) { any = true; anyMatchTokens++; }
    }
    if (!distinct.has(a.norm)) {
      distinct.set(a.norm, { kind: a.kind, candKind: c.kind, status: a.morphology.status,
        candidates: cands.length, rootCandidates: rootCands.length,
        cmp, prim, any, tokens: 0 });
    }
    distinct.get(a.norm).tokens++;
  }
}
const dvals = [...distinct.values()];
const dCmp = dvals.filter((d) => d.cmp);
const samples = [];
for (const form of ['الكتاب', 'يبكون', 'وسوس', 'في', 'كمبيوتر']) {
  const lexMap = {};
  for (const p of ctx.analyzerTokenize(form)) {
    const l = lexicalFor(p.norm);
    if (l) lexMap[p.norm] = l;
  }
  const a = analyzeText(form, wordIndex, rootIndex, lemmaMap, lexMap).analyses[0];
  samples.push({ form, kind: a.kind, recorded: a.recorded || null,
    candidates: a.morphology.candidates.map((c) => ({ rank: c.rank, kind: c.kind, root: c.root,
      lemma: c.lemma, pattern: c.pattern, confidence: c.confidence.score, status: c.status })) });
}

const meta = {
  phase: 27,
  name: 'ROOT FINDER',
  schemaVersion: 1,
  builtAt: new Date().toISOString(),
  declaration: 'باحث جذور فوق محركات أرومة القائمة: كلمة أو صيغة ← مرشحو جذر مرتبون بأدلتهم وشرحهم وثقتهم المنهجية، والبدائل معلنة لا مخفية عند الغموض. الحرف والضمير بلا جذر، والمجهول بلا جذر قسري، وروابط الصيغ الخلافية وملاحظات النسبة تظهر من سجل الجذر حيث وُجدت.',
  method: 'القياس بنواة المحلل المشحونة نفسها (analyzeText المستخرجة حرفيًا من index.html) على توكنات آيات المصحف وصيغها المطبعة المختلفة، بفهرس الكلمات وخريطة الألفاظ وبحث السجل المعجمي نفسه في الواجهة. الدقة على التوكنات/الصيغ ذات الجذر التي لصيغتها المطبعة سجل معجمي بجذر مسجل: مطابقة المرشح الأساسي لذلك الجذر، ووجوده بين أي مرشح. مرجع مسجل لا ذهب خارجي؛ الذهب المسجل للمحلل من ملف التغطية.',
  sources: [
    { id: 'quran', file: 'data/quran.json', sha256: sha('data/quran.json') },
    { id: 'word-index', file: 'data/word-index.json', sha256: sha('data/word-index.json') },
    { id: 'roots', file: 'data/roots.json', sha256: sha('data/roots.json') },
    { id: 'analyzer-lemmas', file: 'data/analyzer-lemmas.json', sha256: sha('data/analyzer-lemmas.json') },
    { id: 'meanings', file: 'data/meanings/index.json', sha256: meaningsSha() },
    { id: 'lexical-index', file: 'data/lexical/index.json', sha256: sha('data/lexical/index.json') },
    { id: 'analyzer-coverage', file: 'data/analyzer-coverage.json', sha256: sha('data/analyzer-coverage.json') }
  ],
  inventory: {
    roots: roots.length, tokens, distinctForms: distinct.size, kinds, candidateKinds: candKinds,
    variantRoots: variantRoots.length,
    variantRecords: variantRoots.reduce((s, r) => s + r.variants.length, 0),
    attributionRoots: attributionRoots.length,
    attributionRecords: attributionRoots.reduce((s, r) => s + r.attributionNotes.length, 0),
    meaningRoots: meanings.meanings.length
  },
  accuracy: {
    comparedTokens: cmpTokens, primaryMatchTokens, primaryMatchPct: pct(primaryMatchTokens, cmpTokens),
    anyCandidateMatchTokens: anyMatchTokens, anyCandidateMatchPct: pct(anyMatchTokens, cmpTokens),
    comparedDistinct: dCmp.length,
    primaryMatchDistinct: dCmp.filter((d) => d.prim).length,
    primaryMatchDistinctPct: pct(dCmp.filter((d) => d.prim).length, dCmp.length),
    anyCandidateMatchDistinct: dCmp.filter((d) => d.any).length,
    anyCandidateMatchDistinctPct: pct(dCmp.filter((d) => d.any).length, dCmp.length),
    unknownTokens, unknownTokensPct: pct(unknownTokens, tokens),
    unknownDistinct: dvals.filter((d) => d.status === 'unknown').length,
    ambiguousTokens, ambiguousTokensPct: pct(ambiguousTokens, tokens),
    ambiguousDistinct: dvals.filter((d) => d.candidates > 1).length,
    multiRootTokens, multiRootTokensPct: pct(multiRootTokens, tokens),
    multiRootDistinct: dvals.filter((d) => d.rootCandidates > 1).length,
    particleForcedRoot, unknownForcedRoot,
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
  features: [
    { id: 'best-candidate', label: 'أفضل مرشح', status: 'supported',
      method: 'المرشح الأساسي من محرك الصرف (Phase 10) بمسار وصوله: فهرس صيغ أو تجريد أو إنقاذ ألفاظ أو قاعدة وزن.' },
    { id: 'alternatives', label: 'البدائل', status: 'supported',
      method: 'روابط لمّات السجل المعجمي وألفاظ المشتقات واحتمال الحرف، مرتبة بالثقة المنهجية ومعلنة كلها — لا تُخفى عند الغموض.' },
    { id: 'evidence', label: 'الأدلة', status: 'supported',
      method: 'لكل مرشح سلسلة أدلة بمجالها وطريقتها ومصدرها وتفصيلها من محرك الصرف، وتكرار الصيغة وأول ورودها من السجل المعجمي حيث وُجد.' },
    { id: 'explanation', label: 'الشرح', status: 'supported',
      method: 'تقطيع صرفي وتصنيف جذر ووزن وقسم كلام وأساس الثقة، وروابط الصيغ الخلافية وملاحظات النسبة من سجل الجذر حيث سُجّلت.' },
    { id: 'confidence', label: 'الثقة', status: 'supported',
      method: 'درجة منهجية من مسار الوصول وقوة الأدلة وحصة توكنات الربط؛ ليست احتمال صحة إحصائيًا.' },
    { id: 'particle-pronoun', label: 'الحرف والضمير', status: 'supported',
      method: 'بلا جذر بالتصميم ولا يُفرض عليهما جذر؛ احتمال الحرف البديل معلن حيث سُجّل.' },
    { id: 'unknown', label: 'المجهول', status: 'partial',
      method: 'يبقى «غير معروف» بثقة صفر وبلا جذر قسري؛ الروابط المعجمية إن وُجدت احتمالات بديلة معلنة فقط.' },
    { id: 'meaning', label: 'المعنى الموثق', status: 'partial',
      method: 'ملخص موثق مسجل لجذر المرشح من data/meanings/index.json حيث وُجد فقط؛ غيره معلن بلا توليد.' }
  ],
  errorClasses: [
    { id: 'unknown', label: 'توكن بلا جذر محسوم', tokens: unknownTokens,
      distinct: dvals.filter((d) => d.status === 'unknown').length },
    { id: 'ambiguous', label: 'توكن بأكثر من مرشح', tokens: ambiguousTokens,
      distinct: dvals.filter((d) => d.candidates > 1).length },
    { id: 'multi-root', label: 'توكن بأكثر من جذر مرشح', tokens: multiRootTokens,
      distinct: dvals.filter((d) => d.rootCandidates > 1).length },
    { id: 'primary-mismatch', label: 'أساسي مخالف لجذر السجل المعجمي', tokens: cmpTokens - primaryMatchTokens,
      distinct: dCmp.filter((d) => !d.prim).length },
    { id: 'no-candidate-match', label: 'جذر السجل غائب عن كل المرشحين', tokens: cmpTokens - anyMatchTokens,
      distinct: dCmp.filter((d) => !d.any).length }
  ],
  topUnknown: [...topUnknown.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1))
    .slice(0, 12).map(([form, n]) => ({ form, tokens: n })),
  samples,
  s73b: {
    status: 'not-implemented-numbers-changed',
    accepted: { bareUnknownKeys: 279, bareSuggestTokens: 7160, diacUnknownForms: 306, diacSuggestTokens: 7404 },
    remeasured: {
      bareKeys: { suggest: 376, suggestTokens: 7043, particle: 173, particleTokens: 5913, unknown: 203, unknownTokens: 1130, rootNoEntry: 0 },
      diacForms: { suggest: 460, suggestTokens: 7288, particle: 233, particleTokens: 6159, unknown: 227, unknownTokens: 1129, rootNoEntry: 0 }
    },
    note: 'أعيد قياس جرد الاقتراحات على الكود والبيانات الحاليين (بعد توسع الجذور في Phase 7 وما بعده) فتغيرت الأرقام عن المقبولة في §73؛ وبشرط المرحلة الصريح لم تُنفذ الشاملة في Phase 27 وبقي سلوك البحث كما هو، والتنفيذ يحتاج أرقامًا مقبولة جديدة.'
  },
  limitations: [
    'الدقة مقيسة ضد جذر السجل المعجمي للصيغة المطبعة على مدوّنة المصحف، وهو مرجع مسجل لا ذهب خارجي مستقل؛ كلمة حديثة خارج مفردات المدوّنة قد تكون مجهولة أكثر.',
    'الثقة درجة منهجية معلنة الأساس، ليست احتمال صحة إحصائيًا، وترتيب البدائل بها لا يحسم السياق.',
    'المعنى ملخص جذر موثق حيث سُجّل، لا معنى الكلمة في سياق بعينه.',
    'روابط الصيغ الخلافية وملاحظات النسبة تظهر للجذور المسجلة عليها فقط (35 صيغة خلافية و9 ملاحظات نسبة)؛ غيابها لا يعني غياب خلاف غير مسجل.',
    '§73-ب لم تُنفذ في هذه المرحلة لتغير أرقامها المقبولة عند إعادة القياس؛ اقتراحات البحث للحروف باقية كما هي حتى أرقام مقبولة جديدة.'
  ],
  entryCriteria: [
    'ذهب خارجي لاستخراج الجذر: مجموعة كلمات محللة بترخيص موثق واتفاق معلنين، تُقاس عليها الدقة قبل ادعائها خارج المدوّنة.',
    'تنفيذ §73-ب: إعادة قبول أرقام الجرد الحالية أو تحديثها بقرار صريح، ثم تنفيذ متغير sync-scoped-failopen + text-restore المقيس في §73-أ.'
  ]
};

fs.mkdirSync(path.join(root, 'data/root-finder'), { recursive: true });
fs.writeFileSync(path.join(root, 'data/root-finder/index.json'),
  JSON.stringify({ meta }, null, 1) + '\n');
console.log(JSON.stringify({ tokens, distinct: distinct.size, kinds, candKinds,
  cmpTokens, primaryMatchTokens, primaryMatchPct: pct(primaryMatchTokens, cmpTokens),
  anyMatchTokens, unknownTokens, ambiguousTokens, multiRootTokens,
  particleForcedRoot, unknownForcedRoot }, null, 1));
