// build-patterns.mjs — قاعدة الأوزان Phase 12 (data/patterns.json)
//
// يبني قاعدة أوزان قانونية من البيانات الموجودة فقط:
// - جدول المطابِق الصارم (scripts/strict-weights.mjs) هو مصدر
//   القوالب؛ الوزن لا يدخل القاعدة النشطة إلا بمثال لمّة مثبت
//   في المشتقات/السجل المعجمي. «أفعلاء» في الجدول بلا مثال
//   مثبت، فتُسجَّل منفصلة unsupported-unattested ولا تُعرض وزنًا.
// - اللمّات والصيغ والجذور وأقسام الكلام والتكرار من سجلات
//   Phase 9 المعجمية؛ المعنى العام للوزن من data/weights.json
//   (قواعد المشروع الأصلية) وغيابه يبقى unknown صريحًا.
// - الصيغ اليدوية المشكولة في الجذور العشرة تُحفظ متغيرات
//   صوتية/رسمية تحت الوزن الهيكلي القانوني، ولا تُمسّ أوزان
//   اليد نفسها (scripts/hand-weights-reference.json مرجعها).
// - مصفوفة الجذر × الوزن sparse من روابط مثبتة فقط؛ لا توليد
//   صيغ ولا ادعاء أن كل جذر يقبل كل وزن.
//
// التشغيل: node scripts/build-patterns.mjs
// يُستدعى بعد build-derivatives + build-weights + build-lexical.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { STRICT_WEIGHTS, weightSkeleton, expandWeight } from './strict-weights.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const dataDir = join(projectRoot, 'data');
const outPath = join(dataDir, 'patterns.json');

function readJson(path) { return JSON.parse(readFileSync(path, 'utf8')); }
function fail(msg) { console.error('خطأ: ' + msg); process.exit(1); }
function pct(n, d) { return d ? Math.round((n / d) * 10000) / 100 : 0; }
function sum(arr, fn) { return arr.reduce((n, x) => n + (fn(x) || 0), 0); }
function byFreqThenWord(a, b) {
  return ((b.frequency || 0) - (a.frequency || 0)) ||
    String(a.word || a.normalizedForm || '').localeCompare(String(b.word || b.normalizedForm || ''), 'ar') ||
    String(a.root || '').localeCompare(String(b.root || ''), 'ar');
}

const roots = readJson(join(dataDir, 'roots.json'));
const weightsData = readJson(join(dataDir, 'weights.json'));
const lexicalIndex = readJson(join(dataDir, 'lexical', 'index.json'));
const posTaxonomy = lexicalIndex.posTaxonomy || {};

function readLexical(kind) {
  const dir = join(dataDir, 'lexical', kind);
  const records = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const shard = readJson(join(dir, file));
    if (!Array.isArray(shard.records)) fail('شظية معجمية بلا records: ' + kind + '/' + file);
    records.push(...shard.records);
  }
  return records;
}
const lemmas = readLexical('lemmas');
const forms = readLexical('forms');

const rootByHyphenated = new Map();
for (const entry of roots) {
  const letters = Array.isArray(entry.letters) && entry.letters.length ? entry.letters : [...String(entry.root || '')];
  rootByHyphenated.set(letters.join('-'), { ...entry, letters });
}
const triliteralRoots = roots.filter((r) => (r.letters || []).length === 3).length;

// تصنيف الجذر بنفس وسوم Phase 8/11: وسوم متداخلة مشتقة من
// الحروف، لا حكم معجمي. الجذر قد يحمل أكثر من وسم.
function rootClasses(rootHyph) {
  const entry = rootByHyphenated.get(rootHyph);
  const L = entry ? entry.letters : String(rootHyph || '').split('-').filter(Boolean);
  const WEAK = new Set(['و', 'ي', 'ا']);
  const HAMZA = new Set(['أ', 'إ', 'آ', 'ؤ', 'ئ', 'ء']);
  if (L.length === 4) return [L[0] === L[2] && L[1] === L[3] ? 'رباعي مكرر' : 'رباعي مجرد'];
  if (L.length === 5) return ['خماسي'];
  if (L.length !== 3) return ['غير قياسي الطول'];
  const [a, b, c] = L;
  const tags = [];
  if (WEAK.has(a) && WEAK.has(c)) tags.push('لفيف مفروق');
  if (WEAK.has(b) && WEAK.has(c)) tags.push('لفيف مقرون');
  if (b === c) tags.push('مضعف');
  if (WEAK.has(a)) tags.push('مثال');
  if (WEAK.has(b)) tags.push('أجوف');
  if (WEAK.has(c)) tags.push('ناقص');
  if (L.some((x) => HAMZA.has(x))) tags.push('مهموز');
  if (!tags.length) tags.push('صحيح سالم');
  return tags;
}
const ROOT_CLASSES = ['صحيح سالم', 'مهموز', 'مضعف', 'مثال', 'أجوف', 'ناقص',
  'لفيف مفروق', 'لفيف مقرون', 'رباعي مجرد', 'رباعي مكرر', 'خماسي'];

// توحيد تسمية الوزن المشكولة إلى الوزن الهيكلي القانوني:
// تُشال الحركات والسكون والمدّة والتطويل وتُحفظ الشدة، لأن
// الشدة وحدها تفرّق فعّل/فعل ومفعّل/مفعل وفعّال/فعال في
// الجدول الصارم. التسمية الأصلية تبقى محفوظة في variants.
const STRIP_MARKS = /[ًٌٍَُِْٰٓـ]/g;
function canonicalPattern(label) {
  if (!label) return null;
  if (STRICT_WEIGHTS.includes(label)) return label;
  const skeleton = String(label).replace(STRIP_MARKS, '');
  if (skeleton === 'يفعل') return 'يفعل (مضارع)';
  return STRICT_WEIGHTS.includes(skeleton) ? skeleton : null;
}

const meaningByPattern = new Map((weightsData.weights || []).map((w) => [w.weight, w.meaning]));
const derivativeCountByPattern = new Map((weightsData.weights || []).map((w) => [w.weight, w.count]));

// تجميع اللمّات والصيغ على الوزن القانوني.
const lemmaByPattern = new Map();
const formByPattern = new Map();
let lemmasWithoutPattern = 0;
let formsWithoutPattern = 0;
for (const rec of lemmas) {
  const canonical = canonicalPattern(rec.pattern);
  if (!canonical) {
    if (rec.pattern) fail('لمّة بوزن خارج الجدول الصارم: ' + rec.id + ' / ' + rec.pattern);
    lemmasWithoutPattern++;
    continue;
  }
  if (!lemmaByPattern.has(canonical)) lemmaByPattern.set(canonical, []);
  lemmaByPattern.get(canonical).push(rec);
}
for (const rec of forms) {
  const canonical = canonicalPattern(rec.pattern);
  if (!canonical) {
    if (rec.pattern) fail('صيغة بوزن خارج الجدول الصارم: ' + rec.id + ' / ' + rec.pattern);
    formsWithoutPattern++;
    continue;
  }
  if (!formByPattern.has(canonical)) formByPattern.set(canonical, []);
  formByPattern.get(canonical).push(rec);
}

// المتغيرات المشكولة من صيغ الجذور العشرة اليدوية (70 صيغة).
const variantsByPattern = new Map();
let handForms = 0;
for (const entry of roots) {
  const rootHyph = (entry.letters || []).join('-');
  for (const form of entry.forms || []) {
    handForms++;
    const canonical = canonicalPattern(form.pattern);
    if (!canonical) fail('وزن يدوي لا يُوحَّد لوزن صارم: ' + form.pattern + ' / ' + form.word);
    if (!variantsByPattern.has(canonical)) variantsByPattern.set(canonical, new Map());
    const byLabel = variantsByPattern.get(canonical);
    if (!byLabel.has(form.pattern)) byLabel.set(form.pattern, []);
    byLabel.get(form.pattern).push({
      word: form.word, root: rootHyph, type: form.type, meaning: form.meaning,
    });
  }
}
const vocalizedVariantCount = [...variantsByPattern.values()]
  .reduce((n, byLabel) => n + byLabel.size, 0);

// علاقة الوزن بالباب: من قواعد Phase 11 نفسها (الوزن + قسم
// الكلام)، بلا حسم للملتبس. relation تميّز الفعل نفسه من
// مصدره/اسم فاعله/اسم مفعوله.
const VERB_FORM_RULES = {
  'فعل': [{ code: 'I', label: 'الباب الأول (مجرّد ثلاثي)', relation: 'verb', status: 'ambiguous', evidence: '«فعل» قد يكون فعلًا مجرّدًا أو اسمًا/مصدرًا؛ قسم الكلام وحده يحسم' }],
  'يفعل (مضارع)': [{ code: 'I', label: 'الباب الأول (مجرّد ثلاثي)', relation: 'present-verb', status: 'identified', evidence: 'عائلة مضارع المجرّد الثلاثي في جدول الأوزان' }],
  'فعّل': [{ code: 'II', label: 'الباب الثاني (فعّل)', relation: 'verb', status: 'identified', evidence: 'وزن فعّل بتضعيف العين' }],
  'يفعّل': [{ code: 'II', label: 'الباب الثاني (فعّل)', relation: 'present-verb', status: 'identified', evidence: 'مضارع فعّل' }],
  'فاعل': [{ code: 'III', label: 'الباب الثالث (فاعل)', relation: 'verb-or-active-participle', status: 'ambiguous', evidence: 'الهيكل العاري مشترك بين ماضي فاعلَ واسم الفاعل فاعِل؛ التشكيل/قسم الكلام يحسم' }],
  'يفاعل': [{ code: 'III', label: 'الباب الثالث (فاعل)', relation: 'present-verb', status: 'identified', evidence: 'مضارع فاعلَ' }],
  'أفعل': [{ code: 'IV', label: 'الباب الرابع (أفعل)', relation: 'verb-or-elative', status: 'ambiguous', evidence: '«أفعل» مشترك بين الفعل المزيد بالهمزة واسم التفضيل/الصفة' }],
  'تفعّل': [{ code: 'V', label: 'الباب الخامس (تفعّل)', relation: 'verb', status: 'identified', evidence: 'وزن تفعّل بالتاء وتضعيف العين' }],
  'تفعل': [{ code: 'V', label: 'الباب الخامس (تفعّل) أو مضارع', relation: 'verb', status: 'ambiguous', evidence: 'الرسم العاري لا يُظهر شدة العين، فلا يُحسم بين تفعّل والمضارع' }],
  'تفاعل': [{ code: 'VI', label: 'الباب السادس (تفاعل)', relation: 'verb', status: 'identified', evidence: 'وزن تفاعل بالتاء والألف' }],
  'انفعل': [{ code: 'VII', label: 'الباب السابع (انفعل)', relation: 'verb', status: 'identified', evidence: 'وزن انفعل بالنون' }],
  'افتعل': [{ code: 'VIII', label: 'الباب الثامن (افتعل)', relation: 'verb', status: 'identified', evidence: 'وزن افتعل بالهمزة والتاء' }],
  'استفعل': [{ code: 'X', label: 'الباب العاشر (استفعل)', relation: 'verb', status: 'identified', evidence: 'وزن استفعل بالسين والتاء' }],
  'تفعيل': [{ code: 'II', label: 'الباب الثاني (فعّل)', relation: 'masdar', status: 'identified', evidence: 'مصدر فعّل القياسي في بيانات الأوزان' }],
  'مفاعلة': [{ code: 'III', label: 'الباب الثالث (فاعل)', relation: 'masdar', status: 'identified', evidence: 'مصدر فاعلَ في بيانات الأوزان' }],
  'انفعال': [{ code: 'VII', label: 'الباب السابع (انفعل)', relation: 'masdar', status: 'identified', evidence: 'مصدر انفعلَ في بيانات الأوزان' }],
  'افتعال': [{ code: 'VIII', label: 'الباب الثامن (افتعل)', relation: 'masdar', status: 'identified', evidence: 'مصدر افتعلَ في بيانات الأوزان' }],
  'استفعال': [{ code: 'X', label: 'الباب العاشر (استفعل)', relation: 'masdar', status: 'identified', evidence: 'مصدر استفعلَ في بيانات الأوزان' }],
  'مفعّل': [{ code: 'II', label: 'الباب الثاني (فعّل)', relation: 'active-participle', status: 'identified', evidence: 'اسم فاعل فعّل في بيانات الأوزان' }],
  'مستفعل': [{ code: 'X', label: 'الباب العاشر (استفعل)', relation: 'participle', status: 'ambiguous', evidence: 'بلا تشكيل لا يُحسم اسم الفاعل من اسم المفعول في مستفعل' }],
  'مفعل': [{ code: null, label: 'باب غير محسوم', relation: 'participle-or-place-or-instrument-or-mimi-masdar', status: 'ambiguous', evidence: '«مفعل» مشترك بين اسم فاعل أفعل واسم المكان/الزمان/الآلة والمصدر الميمي' }],
  'فاعلة': [{ code: 'I', label: 'الباب الأول (مجرّد ثلاثي)', relation: 'active-participle-feminine', status: 'identified', evidence: 'اسم فاعل مؤنث في بيانات الأوزان' }],
  'فاعلون': [{ code: 'I', label: 'الباب الأول (مجرّد ثلاثي)', relation: 'active-participle-sound-plural', status: 'identified', evidence: 'جمع اسم الفاعل في بيانات الأوزان' }],
  'فاعلين': [{ code: 'I', label: 'الباب الأول (مجرّد ثلاثي)', relation: 'active-participle-sound-plural', status: 'identified', evidence: 'جمع اسم الفاعل نصبًا وجرًا في بيانات الأوزان' }],
  'مفعول': [{ code: 'I', label: 'الباب الأول (مجرّد ثلاثي)', relation: 'passive-participle', status: 'identified', evidence: 'اسم مفعول في بيانات الأوزان' }],
  'مفعولة': [{ code: 'I', label: 'الباب الأول (مجرّد ثلاثي)', relation: 'passive-participle-feminine', status: 'identified', evidence: 'اسم مفعول مؤنث في بيانات الأوزان' }],
};

// أزواج تنهار بعد حذف الشدة في الرسم العاري — غموض رسمي
// موثق، والحسم بالشدة المحفوظة في مصدر اللمّة لا بالتخمين.
const SHADDA_COLLAPSE = {
  'فعل': 'فعّل', 'فعّل': 'فعل',
  'مفعل': 'مفعّل', 'مفعّل': 'مفعل',
  'فعال': 'فعّال', 'فعّال': 'فعال',
  'تفعل': 'تفعّل', 'تفعّل': 'تفعل',
  'يفعل (مضارع)': 'يفعّل', 'يفعّل': 'يفعل (مضارع)',
};
const AMBIGUOUS_FUNCTION = new Set(['فعال', 'فعالة', 'فعول', 'مفعال', 'فعلة']);

function structureOf(pattern) {
  const skeleton = weightSkeleton(pattern);
  const expanded = expandWeight(skeleton) || [...skeleton];
  const rootSlotNames = { 'ف': 'فاء الجذر', 'ع': 'عين الجذر', 'ل': 'لام الجذر' };
  const slots = expanded.map((ch, i) => ({
    position: i + 1,
    char: ch,
    kind: rootSlotNames[ch] ? 'root' : 'augment',
    role: rootSlotNames[ch] || 'حرف ثابت في الوزن',
  }));
  return {
    skeleton,
    expanded: expanded.join(''),
    expandedLength: expanded.length,
    rootSlots: slots.filter((s) => s.kind === 'root').length,
    augments: slots.filter((s) => s.kind === 'augment').map((s) => s.char),
    slots,
    matchingRule: 'المطابِق الصارم: طول مساوٍ بعد توسيع الشدة، حروف ثابتة في مواضعها حرفيًا، تبادل حروف العلة في خانات الجذر فقط، والهمزة لا تُزال ولا تتحول',
  };
}

function posDistribution(patternLemmas, patternForms) {
  const byCode = new Map();
  const add = (rec, field) => {
    for (const code of rec.posCodes || []) {
      if (!byCode.has(code)) byCode.set(code, { code, labelAr: (posTaxonomy[code] || {}).labelAr || code, lemmaCount: 0, formCount: 0 });
      byCode.get(code)[field]++;
    }
  };
  patternLemmas.forEach((r) => add(r, 'lemmaCount'));
  patternForms.forEach((r) => add(r, 'formCount'));
  return [...byCode.values()].sort((a, b) =>
    (b.lemmaCount + b.formCount) - (a.lemmaCount + a.formCount) || a.code.localeCompare(b.code));
}

function classDistribution(records) {
  const counts = Object.fromEntries(ROOT_CLASSES.map((c) => [c, 0]));
  for (const rec of records) {
    for (const cls of rootClasses(rec.root)) if (cls in counts) counts[cls]++;
  }
  return counts;
}

function lemmaExample(rec) {
  return {
    word: rec.citationForm || rec.originalForm || rec.lemma,
    vocalizedForm: rec.vocalizedForm || null,
    root: rec.root,
    patternLabel: rec.pattern,
    posCodes: rec.posCodes || [],
    frequency: rec.frequency ?? null,
    firstVerse: rec.evidence && rec.evidence.firstVerse ? rec.evidence.firstVerse : null,
    meaning: rec.meaning || null,
    source: rec.source || [],
    attestation: rec.attestation || null,
  };
}
function formExample(rec) {
  return {
    word: rec.vocalizedForm || rec.originalForm || rec.normalizedForm,
    normalizedForm: rec.normalizedForm,
    root: rec.root,
    lemma: rec.lemma || null,
    posCodes: rec.posCodes || [],
    frequency: rec.frequency ?? null,
    firstVerse: rec.evidence && rec.evidence.firstVerse ? rec.evidence.firstVerse : null,
    source: rec.source || [],
    attestation: rec.attestation || null,
  };
}

const matrixByKey = new Map();
function matrixEntry(root, pattern) {
  const key = root + '|' + pattern;
  if (!matrixByKey.has(key)) {
    matrixByKey.set(key, {
      root, pattern, lemmaCount: 0, formCount: 0,
      lemmaFrequency: 0, formFrequency: 0, rootClasses: rootClasses(root),
    });
  }
  return matrixByKey.get(key);
}
for (const [pattern, records] of lemmaByPattern) {
  for (const rec of records) {
    const e = matrixEntry(rec.root, pattern);
    e.lemmaCount++;
    e.lemmaFrequency += rec.frequency || 0;
  }
}
for (const [pattern, records] of formByPattern) {
  for (const rec of records) {
    const e = matrixEntry(rec.root, pattern);
    e.formCount++;
    e.formFrequency += rec.frequency || 0;
  }
}
const matrixEntries = [...matrixByKey.values()].sort((a, b) =>
  a.pattern.localeCompare(b.pattern, 'ar') || a.root.localeCompare(b.root, 'ar'));

const canonicalPatterns = STRICT_WEIGHTS.filter((p) => (lemmaByPattern.get(p) || []).length > 0);
const unattestedStrictPatterns = STRICT_WEIGHTS
  .filter((p) => !(lemmaByPattern.get(p) || []).length)
  .map((pattern) => ({
    name: pattern,
    template: pattern,
    structure: structureOf(pattern),
    status: 'unsupported-unattested',
    lemmaCount: 0,
    formCount: (formByPattern.get(pattern) || []).length,
    evidence: 'في جدول المطابِق الصارم بلا لمّة مثبتة في المشتقات/السجل المعجمي الحالي؛ لا يدخل قاعدة الأوزان النشطة ولا تُخترع له أمثلة',
    sources: [{ sourceId: 'SRC-PROJECT-PATTERNS', role: 'template-rule', status: 'partial' }],
  }));

const patterns = canonicalPatterns.map((pattern) => {
  const patternLemmas = [...(lemmaByPattern.get(pattern) || [])].sort(byFreqThenWord);
  const patternForms = [...(formByPattern.get(pattern) || [])].sort(byFreqThenWord);
  const rootsForPattern = matrixEntries.filter((e) => e.pattern === pattern)
    .map((e) => ({
      root: e.root, lemmaCount: e.lemmaCount, formCount: e.formCount,
      lemmaFrequency: e.lemmaFrequency, formFrequency: e.formFrequency,
      rootClasses: e.rootClasses,
    }))
    .sort((a, b) => (b.lemmaCount + b.formCount) - (a.lemmaCount + a.formCount) || a.root.localeCompare(b.root, 'ar'));
  const observedRootLengths = [...new Set(rootsForPattern.map((r) => r.root.split('-').length))].sort();
  const triliteralAttestedRoots = rootsForPattern.filter((r) => r.root.split('-').length === 3).length;
  const meaning = meaningByPattern.has(pattern) ? meaningByPattern.get(pattern) : null;
  const pos = posDistribution(patternLemmas, patternForms);
  const lemmaClasses = classDistribution(patternLemmas);
  const formClasses = classDistribution(patternForms);
  const variants = [...((variantsByPattern.get(pattern) || new Map()).entries())]
    .map(([label, examples]) => ({
      label,
      template: label,
      count: examples.length,
      types: [...new Set(examples.map((x) => x.type))],
      examples,
      canonicalization: 'تُشال الحركات والسكون وتُحفظ الشدة فيُربط المتغير بالوزن الهيكلي القانوني؛ التسمية المشكولة الأصلية محفوظة هنا',
      source: 'SRC-PROJECT-ORIGINAL',
    }))
    .sort((a, b) => b.count - a.count || a.label.localeCompare(b.label, 'ar'));
  const verbForms = VERB_FORM_RULES[pattern] || [{
    code: null, label: 'ليس وزن فعل/باب مباشر في بياناتنا', relation: 'nominal-pattern',
    status: 'not-applicable', evidence: 'لا قاعدة باب لهذا الوزن في طبقة الصرف المتقدم؛ وظيفته من قسم الكلام والمعنى العام إن وُثّق',
  }];
  const ambiguityReasons = [];
  if (AMBIGUOUS_FUNCTION.has(pattern)) {
    ambiguityReasons.push('لا معنى عام واحد مؤكد: الوزن يغطي أكثر من وظيفة صرفية، فالوظيفة الدلالية unknown ولا تُخترع');
  }
  if (SHADDA_COLLAPSE[pattern]) {
    ambiguityReasons.push('ينهار رسميًا مع «' + SHADDA_COLLAPSE[pattern] + '» عند حذف الشدة؛ الحسم بشدة مصدر اللمّة في المطابِق الصارم');
  }
  if (variants.length > 1) {
    ambiguityReasons.push('الهيكل العاري يجمع ' + variants.length + ' متغيرات مشكولة موثقة بوظائف/أنواع مختلفة؛ المتغيرات محفوظة منفصلة تحت الوزن');
  }
  if (verbForms.some((v) => v.status === 'ambiguous')) {
    ambiguityReasons.push('علاقة الباب ملتبسة بلا قسم كلام/تشكيل حاسم: ' + verbForms.filter((v) => v.status === 'ambiguous').map((v) => v.evidence).join('؛ '));
  }
  const majorPos = pos.filter((p) => p.lemmaCount >= Math.max(3, patternLemmas.length * 0.1));
  if (majorPos.length > 1) {
    ambiguityReasons.push('أقسام كلام رئيسة متعددة في اللمّات المثبتة: ' + majorPos.map((p) => p.labelAr + ' ' + p.lemmaCount).join('، '));
  }
  const exceptions = [];
  for (const e of rootsForPattern.filter((r) => r.root.split('-').length !== 3)) {
    exceptions.push({
      id: 'non-triliteral-attestation',
      label: 'إثبات على جذر غير ثلاثي',
      root: e.root, lemmaCount: e.lemmaCount, formCount: e.formCount,
      status: 'documented-exception',
      evidence: 'رابط جذر × وزن مثبت في السجل المعجمي رغم أن قالب الوزن ثلاثي الخانات؛ يُعرض استثناءً موثقًا ولا يُعمَّم قاعدة',
    });
  }
  const zeroClasses = ROOT_CLASSES.filter((c) => !lemmaClasses[c] && !formClasses[c]);
  const restrictions = [
    {
      id: 'strict-template',
      label: 'قيد القالب الصارم',
      status: 'rule-based',
      evidence: 'طول مساوٍ بعد توسيع الشدة، الحروف الثابتة حرفيًا في مواضعها، تبادل العلة في خانات الجذر فقط، الهمزة لا تُزال ولا تتحول، ولا تخطي حروف',
    },
    {
      id: 'root-length',
      label: 'طول الجذر',
      status: 'measured',
      evidence: 'خانات القالب 3؛ أطوال الجذور المثبتة فعليًا: ' + observedRootLengths.join('، ') +
        '؛ الإنتاجية تُقاس على الجذور الثلاثية فقط ولا تعني قبول كل جذر للوزن',
    },
    {
      id: 'root-class-attestation',
      label: 'إثبات فئات الجذور',
      status: 'measured',
      evidence: zeroClasses.length
        ? 'لا مثال مثبت حاليًا لفئات: ' + zeroClasses.join('، ') + ' — غياب إثبات في بياناتنا، لا حكم منع صرفي'
        : 'كل فئات الجذور المقيسة لها مثال مثبت واحد على الأقل في اللمّات أو الصيغ',
      lemmaClassCounts: lemmaClasses,
      formClassCounts: formClasses,
      unattestedClasses: zeroClasses,
    },
  ];
  const exampleMeanings = patternLemmas.filter((r) => r.meaning).slice(0, 12).map(lemmaExample);
  return {
    id: 'pattern:' + pattern,
    name: pattern,
    template: pattern,
    structure: structureOf(pattern),
    rootLength: {
      templateRootSlots: 3,
      observed: observedRootLengths,
      applicableRoots: triliteralRoots,
      applicableDefinition: 'كل الجذور الثلاثية في قائمة أرومة الحالية؛ مقام قياس إثبات لا ادعاء أن كلها تقبل الوزن دلاليًا',
    },
    verbForms,
    verbFormStatus: verbForms.some((v) => v.status === 'ambiguous') ? 'ambiguous'
      : verbForms.some((v) => v.status === 'identified') ? 'identified' : 'not-applicable',
    pos: {
      distribution: pos,
      observedCodes: pos.map((p) => p.code),
      method: 'عدّ رموز قسم الكلام في سجلات Phase 9؛ السجل الواحد قد يحمل أكثر من رمز فيُعدّ في كل رمز',
    },
    semanticFunction: {
      value: meaning,
      status: meaning ? 'documented' : 'unknown-ambiguous',
      method: meaning ? 'project-rule' : 'unknown',
      source: 'SRC-PROJECT-PATTERNS',
      evidence: meaning
        ? 'المعنى العام المسجل في data/weights.json من قواعد أوزان المشروع'
        : 'لا معنى عام واحد مؤكد في قواعد المشروع؛ الوزن متعدد الوظائف فيُترك unknown',
      observedFunctions: majorPos.map((p) => ({ labelAr: p.labelAr, lemmaCount: p.lemmaCount, formCount: p.formCount })),
    },
    meanings: {
      semanticFunction: meaning,
      exampleMeanings,
      lemmasWithMeaning: patternLemmas.filter((r) => r.meaning).length,
      lemmaCount: patternLemmas.length,
      note: 'معاني الأمثلة من سجلات لمّات موثقة فقط؛ غياب معنى مثال لا يُملأ من معنى الوزن العام',
    },
    examples: patternLemmas.slice(0, 12).map(lemmaExample),
    formExamples: patternForms.slice(0, 12).map(formExample),
    roots: rootsForPattern,
    derivedForms: patternLemmas.map(lemmaExample),
    frequency: {
      lemmaCount: patternLemmas.length,
      derivativeLemmaCount: derivativeCountByPattern.get(pattern) || 0,
      formCount: patternForms.length,
      distinctRoots: rootsForPattern.length,
      lemmaTokenFrequency: sum(patternLemmas, (r) => r.frequency),
      lemmasWithFrequency: patternLemmas.filter((r) => r.frequency != null).length,
      formTokenFrequency: sum(patternForms, (r) => r.frequency),
      formsWithFrequency: patternForms.filter((r) => r.frequency != null).length,
      method: 'عدّ لمّات/صيغ Phase 9 وتكراراتها المسجلة؛ التكرار الغائب لا يُقدَّر',
    },
    productivity: {
      attestedTriliteralRoots: triliteralAttestedRoots,
      applicableRoots: triliteralRoots,
      ratio: triliteralRoots ? triliteralAttestedRoots / triliteralRoots : 0,
      pct: pct(triliteralAttestedRoots, triliteralRoots),
      definition: 'جذور ثلاثية مميزة لها لمّة أو صيغة مثبتة على الوزن ÷ كل الجذور الثلاثية الحالية؛ مقياس إثبات في المدونة لا درجة توليد أو قبول دلالي',
    },
    restrictions,
    exceptions,
    ambiguity: {
      status: ambiguityReasons.length ? 'ambiguous-documented' : 'no-documented-ambiguity',
      reasons: ambiguityReasons,
      resolutionRule: 'لا حسم تخميني: الوزن المخزَّن من المطابِق الصارم وشدة مصدر اللمّة، والباب/الوظيفة بقسم الكلام والتشكيل حيث وُجدا، والباقي يبقى ملتبسًا/unknown معلنًا',
      shaddaCollapseWith: SHADDA_COLLAPSE[pattern] || null,
    },
    variants,
    sources: [
      { sourceId: 'SRC-PROJECT-PATTERNS', role: 'template-and-semantic-function-rule', status: 'partial', note: 'قالب المطابِق الصارم ومعنى الوزن العام من قواعد المشروع؛ لا طبعة/صفحة صرفية خارجية مسجلة' },
      { sourceId: 'SRC-QURAN-CORPUS-DD', role: 'lemma-form-root-pos-frequency-attestation', status: 'partial', note: 'إسناد اللمّة/الصيغة/الجذر/قسم الكلام/التكرار من المدونة؛ الطبعة والموضع لكل سجل غير مسجلين' },
      ...(variants.length ? [{ sourceId: 'SRC-PROJECT-ORIGINAL', role: 'vocalized-hand-variants', status: 'partial', note: 'صيغ الجذور العشرة اليدوية بأنواعها ومعانيها؛ أوزان اليد لا تُعدَّل' }] : []),
      { sourceId: 'SRC-QURAN-TEXT-SIMPLE', role: 'verse-evidence-reference', status: 'partial', note: 'مرجع أول آية من سجل Phase 9؛ نص المصحف حرفي ولا يُنسخ هنا' },
    ],
    provenance: {
      layer: 'structured',
      status: 'active',
      verification: { status: 'measured-from-attested-records', method: 'strict-matcher-plus-lexical-records', reviewer: null },
      lineage: ['scripts/strict-weights.mjs', 'data/weights.json', 'data/lexical/lemmas/*.json', 'data/lexical/forms/*.json', 'data/roots.json'],
    },
  };
}).sort((a, b) =>
  b.frequency.lemmaCount - a.frequency.lemmaCount ||
  STRICT_WEIGHTS.indexOf(a.name) - STRICT_WEIGHTS.indexOf(b.name));

// مرشحو أوزان غير مدرجة: لا تُنشأ أوزان جديدة، لكن تُقاس
// الصيغ بلا وزن ذات النهاية الشبيهة بـ«فعالية» حتى لا تختفي
// الفجوة. النهاية وحدها لا تثبت وزنًا.
function unlistedCandidates(records, kind) {
  const hits = records.filter((r) => !r.pattern && /ية$/.test(r.citationForm || r.normalizedForm || ''));
  return {
    kind,
    ending: 'ية',
    count: hits.length,
    examples: hits.slice(0, 12).map((r) => ({
      word: r.citationForm || r.vocalizedForm || r.originalForm || r.normalizedForm,
      root: r.root || null,
      posCodes: r.posCodes || [],
      frequency: r.frequency ?? null,
    })),
    status: 'unlisted-candidate-not-a-pattern',
    evidence: 'نهاية «ية» في سجل بلا وزن؛ لا وزن «فعالية» في الجدول الصارم الحالي، والنهاية وحدها لا تثبت قالبًا فلا يُخترع وزن',
  };
}

const fieldCompleteness = {};
const fieldChecks = {
  name: (p) => !!p.name,
  template: (p) => !!p.template,
  structure: (p) => !!(p.structure && p.structure.slots.length),
  rootLength: (p) => !!(p.rootLength && p.rootLength.observed.length),
  verbForm: (p) => !!(p.verbForms && p.verbForms.length),
  pos: (p) => !!(p.pos && p.pos.distribution.length),
  semanticFunction: (p) => !!(p.semanticFunction && p.semanticFunction.value),
  examples: (p) => p.examples.length > 0,
  roots: (p) => p.roots.length > 0,
  derivedForms: (p) => p.derivedForms.length > 0,
  meanings: (p) => p.meanings.lemmasWithMeaning > 0,
  frequency: (p) => p.frequency.lemmaCount > 0,
  productivity: (p) => p.productivity.applicableRoots > 0,
  restrictions: (p) => p.restrictions.length > 0,
  exceptions: (p) => p.exceptions.length > 0,
  sources: (p) => p.sources.length > 0,
};
for (const [field, fn] of Object.entries(fieldChecks)) {
  const present = patterns.filter(fn).length;
  fieldCompleteness[field] = { present, total: patterns.length, pct: pct(present, patterns.length) };
}

const out = {
  meta: {
    phase: 12,
    name: 'PATTERN SYSTEM',
    schemaVersion: 1,
    builtAt: new Date().toISOString(),
    canonicalPatterns: patterns.length,
    strictPatterns: STRICT_WEIGHTS.length,
    unattestedStrictPatterns: unattestedStrictPatterns.length,
    vocalizedVariants: vocalizedVariantCount,
    handForms,
    lemmas: lemmas.length,
    lemmasWithPattern: sum(patterns, (p) => p.frequency.lemmaCount),
    lemmasWithoutPattern,
    forms: forms.length,
    formsWithPattern: sum(patterns, (p) => p.frequency.formCount),
    formsWithoutPattern,
    matrixEntries: matrixEntries.length,
    matrixRoots: new Set(matrixEntries.map((e) => e.root)).size,
    matrixPatterns: new Set(matrixEntries.map((e) => e.pattern)).size,
    triliteralRoots,
    fieldCompleteness,
    definitions: {
      canonicalPattern: 'وزن هيكلي من جدول المطابِق الصارم له لمّة مثبتة واحدة على الأقل؛ المتغيرات المشكولة اليدوية محفوظة تحته ولا تُحسب أوزانًا مستقلة',
      productivity: 'جذور ثلاثية مميزة مثبتة على الوزن ÷ كل الجذور الثلاثية الحالية؛ إثبات مدونة لا توليد',
      frequency: 'عدّ اللمّات/الصيغ وتكرارات Phase 9 المسجلة؛ الغائب لا يُقدَّر',
      restrictions: 'قيود قالب صارمة + إثبات فئات جذور مقيس؛ غياب مثال لفئة ليس حكم منع',
      exceptions: 'روابط مثبتة تخالف التوقع البسيط (كجذر غير ثلاثي) تُعرض موثقة ولا تُعمَّم',
    },
    sources: ['SRC-PROJECT-PATTERNS', 'SRC-QURAN-CORPUS-DD', 'SRC-PROJECT-ORIGINAL', 'SRC-QURAN-TEXT-SIMPLE'],
    unlistedPatternCandidates: [
      unlistedCandidates(lemmas, 'lemmas'),
      unlistedCandidates(forms, 'forms'),
    ],
  },
  patterns,
  matrix: {
    definition: 'مصفوفة جذر × وزن sparse: كل إدخال رابط مثبت بلمّة أو صيغة واحدة على الأقل في Phase 9؛ غياب إدخال يعني لا إثبات حاليًا لا استحالة صرفية',
    entryCount: matrixEntries.length,
    rootCount: new Set(matrixEntries.map((e) => e.root)).size,
    patternCount: new Set(matrixEntries.map((e) => e.pattern)).size,
    entries: matrixEntries,
  },
  unattestedStrictPatterns,
  ambiguities: patterns.filter((p) => p.ambiguity.status === 'ambiguous-documented')
    .map((p) => ({ pattern: p.name, reasons: p.ambiguity.reasons, resolutionRule: p.ambiguity.resolutionRule })),
};

// تحقق داخلي قبل الكتابة: لا وزن بلا مثال، ولا عدد لا يجمع.
if (patterns.length !== 41) fail('الأوزان القانونية المثبتة يجب أن تكون 41، الفعلي ' + patterns.length);
if (unattestedStrictPatterns.length !== 1 || unattestedStrictPatterns[0].name !== 'أفعلاء') {
  fail('الوزن الصارم غير المثبت يجب أن يكون أفعلاء وحده');
}
for (const p of patterns) {
  if (!STRICT_WEIGHTS.includes(p.name)) fail('وزن خارج الجدول الصارم: ' + p.name);
  if (!p.examples.length || !p.derivedForms.length || !p.roots.length) fail('وزن بلا مثال/مشتقات/جذور: ' + p.name);
  if (p.derivedForms.length !== p.frequency.lemmaCount) fail('مشتقات الوزن لا تساوي عدد لمّاته: ' + p.name);
  if (p.roots.length !== p.frequency.distinctRoots) fail('جذور الوزن لا تساوي العدد المميز: ' + p.name);
}
if (out.meta.lemmasWithPattern + lemmasWithoutPattern !== lemmas.length) fail('أعداد اللمّات لا تجمع');
if (out.meta.formsWithPattern + formsWithoutPattern !== forms.length) fail('أعداد الصيغ لا تجمع');
if (handForms !== 70) fail('الصيغ اليدوية يجب أن تكون 70، الفعلي ' + handForms);

writeFileSync(outPath, JSON.stringify(out) + '\n', 'utf8');
console.log('قاعدة الأوزان (data/patterns.json):');
console.log('  أوزان قانونية مثبتة: ' + patterns.length + ' من جدول صارم ' + STRICT_WEIGHTS.length +
  ' — غير مثبت: ' + unattestedStrictPatterns.map((p) => p.name).join('، '));
console.log('  متغيرات مشكولة يدوية: ' + vocalizedVariantCount + ' على ' + handForms + ' صيغة');
console.log('  لمّات بوزن: ' + out.meta.lemmasWithPattern + '/' + lemmas.length +
  ' — صيغ بوزن: ' + out.meta.formsWithPattern + '/' + forms.length);
console.log('  مصفوفة جذر × وزن: ' + matrixEntries.length + ' إدخالًا، ' +
  out.meta.matrixRoots + ' جذرًا، ' + out.meta.matrixPatterns + ' وزنًا');
patterns.forEach((p) => {
  console.log('  ' + p.name + ': لمّات ' + p.frequency.lemmaCount + '، صيغ ' + p.frequency.formCount +
    '، جذور ' + p.frequency.distinctRoots + '، إنتاجية إثبات ' + p.productivity.pct + '%' +
    (p.semanticFunction.value ? '' : '، وظيفة دلالية unknown'));
});
