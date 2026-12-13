/* Phase 24 — SYNTAX / NAHW: طبقة نحوية صادقة فوق البيانات
   القائمة فقط. الخام الصرفي يحمل قسم كلام وجذرًا ولمّة، ولا
   يحمل رأسًا أو علاقة تبعية أو وظيفة نحوية أو حقل إعراب؛
   لذلك تُقاس الأصناف المسجلة وعلامات الحالة القاعدية القائمة،
   وتبقى الوظيفة والعلاقات والشجرة غير مدعومة صراحة. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex');
const pct = (a, b) => Math.round((a / b) * 10000) / 100;

const lexical = read('data/lexical/index.json');
const taxonomy = lexical.posTaxonomy;
const tagToCode = {};
for (const [code, def] of Object.entries(taxonomy)) {
  for (const tag of def.sourceTags || []) if (/^[A-Z]+$/.test(tag)) tagToCode[tag] = code;
}
const labelOfTag = (tag) => {
  const code = tagToCode[tag];
  return code ? taxonomy[code].labelAr : tag;
};

const morphDir = path.join(root, 'data/raw/morphology');
const morphFiles = fs.readdirSync(morphDir).filter((f) => /^\d+\.json$/.test(f))
  .sort((a, b) => Number(a.split('.')[0]) - Number(b.split('.')[0]));
const aggregateHash = crypto.createHash('sha256');
const fieldCounts = new Map();
const fieldNonEmpty = new Map();
const posTokens = new Map();
const surfaces = new Map();
const bigrams = new Map();
const samplesByTag = new Map();
let rawVerses = 0, rawTokens = 0, rootEmpty = 0, lemmaEmpty = 0, glossNonEmpty = 0;
let verseTokenMin = Infinity, verseTokenMax = 0, adjacentPairs = 0;
let nominalTokens = 0, nominalFinalVowel = 0, nominalTanwin = 0;
let verbTokens = 0, verbFinalVowel = 0;

function finalClusterHasVowel(text) {
  const clean = String(text || '').replace(/[ۖ-ۭـ]/g, '');
  let lastLetter = -1;
  for (let i = 0; i < clean.length; i++) {
    if (/[\u0621-\u064A]/.test(clean[i])) lastLetter = i;
  }
  if (lastLetter < 0) return false;
  return /[ًٌٍَُِْ]/.test(clean.slice(lastLetter + 1));
}

for (const file of morphFiles) {
  const rel = 'data/raw/morphology/' + file;
  aggregateHash.update(rel + '\0');
  aggregateHash.update(fs.readFileSync(path.join(root, rel)));
  aggregateHash.update('\0');
  const sura = Number(file.split('.')[0]);
  const data = read(rel);
  for (const [ayah, toks] of Object.entries(data)) {
    rawVerses++;
    verseTokenMin = Math.min(verseTokenMin, toks.length);
    verseTokenMax = Math.max(verseTokenMax, toks.length);
    let prevTag = null;
    for (const t of toks) {
      rawTokens++;
      for (const [k, v] of Object.entries(t)) {
        fieldCounts.set(k, (fieldCounts.get(k) || 0) + 1);
        if (v !== '' && v != null) fieldNonEmpty.set(k, (fieldNonEmpty.get(k) || 0) + 1);
      }
      posTokens.set(t.pos, (posTokens.get(t.pos) || 0) + 1);
      if (!surfaces.has(t.ar)) surfaces.set(t.ar, new Set());
      surfaces.get(t.ar).add(t.pos);
      if (!t.root) rootEmpty++;
      if (!t.lemma) lemmaEmpty++;
      if (t.gloss) glossNonEmpty++;
      if (['N', 'PN', 'ADJ'].includes(t.pos)) {
        nominalTokens++;
        if (finalClusterHasVowel(t.ar)) nominalFinalVowel++;
        if (/[ًٌٍ]/.test(t.ar)) nominalTanwin++;
      }
      if (t.pos === 'V') {
        verbTokens++;
        if (finalClusterHasVowel(t.ar)) verbFinalVowel++;
      }
      if (prevTag) {
        const key = prevTag + '>' + t.pos;
        bigrams.set(key, (bigrams.get(key) || 0) + 1);
        adjacentPairs++;
      }
      prevTag = t.pos;
      if (!samplesByTag.has(t.pos)) {
        samplesByTag.set(t.pos, {
          ref: sura + ':' + ayah + ':' + t.w,
          form: t.ar,
          posTag: t.pos,
          posLabel: labelOfTag(t.pos),
          rootBuckwalter: t.root || null,
          lemmaBuckwalter: t.lemma || null,
          source: 'data/raw/morphology/' + file
        });
      }
    }
  }
}

const formsDir = path.join(root, 'data/lexical/forms');
let lexicalForms = 0, posPresent = 0, posUnknown = 0, posMulti = 0;
const classCounts = {};
let particleForms = 0, particleFormsMultiPos = 0, pronounForms = 0, pronounFormsMultiPos = 0;
for (const file of fs.readdirSync(formsDir).filter((f) => f.endsWith('.json'))) {
  const data = JSON.parse(fs.readFileSync(path.join(formsDir, file), 'utf8'));
  for (const rec of data.records || []) {
    lexicalForms++;
    classCounts[rec.lexicalClass] = (classCounts[rec.lexicalClass] || 0) + 1;
    const codes = rec.posCodes || [];
    if (codes.length) posPresent++; else posUnknown++;
    if (codes.length > 1) posMulti++;
    if (rec.lexicalClass === 'particle') {
      particleForms++;
      if (codes.length > 1) particleFormsMultiPos++;
    }
    if (rec.lexicalClass === 'pronoun') {
      pronounForms++;
      if (codes.length > 1) pronounFormsMultiPos++;
    }
  }
}

const particleTags = ['P', 'NEG', 'PRO', 'ACC', 'COND', 'CONJ', 'SUB', 'RES', 'CERT',
  'INTG', 'EXH', 'SUR', 'INC', 'AMD', 'RET', 'EXL', 'ANS', 'AVR', 'FUT', 'EXP', 'INT', 'SUP'];
const pronounTags = ['PRON', 'REL', 'DEM'];
const sumTags = (tags) => tags.reduce((s, t) => s + (posTokens.get(t) || 0), 0);
const posDistribution = [...posTokens.entries()]
  .map(([tag, tokens]) => ({ tag, code: tagToCode[tag] || null, label: labelOfTag(tag), tokens, pct: pct(tokens, rawTokens) }))
  .sort((a, b) => b.tokens - a.tokens || a.tag.localeCompare(b.tag));
const topBigrams = [...bigrams.entries()]
  .map(([key, tokens]) => {
    const [a, b] = key.split('>');
    return { fromTag: a, fromLabel: labelOfTag(a), toTag: b, toLabel: labelOfTag(b), tokens };
  })
  .sort((a, b) => b.tokens - a.tokens || (a.fromTag + a.toTag).localeCompare(b.fromTag + b.toTag))
  .slice(0, 12);
const sampleTags = ['P', 'NEG', 'ACC', 'COND', 'PRON', 'REL', 'DEM', 'N', 'V'];
const samples = sampleTags.map((tag) => samplesByTag.get(tag)).filter(Boolean);
const multiPosSurfaces = [...surfaces.values()].filter((s) => s.size > 1).length;

const meta = {
  phase: 24,
  name: 'SYNTAX / NAHW',
  schemaVersion: 1,
  builtAt: new Date().toISOString(),
  declaration: 'طبقة نحوية مقيسة فوق قسم الكلام المسجل ومحرك الصرف القائم، مرتبطة بالجذر واللمّة والصرف — لا إعراب سياقي مخترع، ولا وظيفة نحوية أو علاقة تبعية أو شجرة جملة بلا مصدر موثق مرخّص.',
  inventory: {
    rawMorphologyFiles: morphFiles.length,
    rawVerses,
    rawTokens,
    fields: [...fieldCounts.keys()].sort(),
    fieldCounts: Object.fromEntries([...fieldCounts.entries()].sort()),
    fieldNonEmpty: Object.fromEntries([...fieldNonEmpty.entries()].sort()),
    absentSyntaxFields: ['head', 'deprel', 'dependency', 'grammaticalFunction', 'case', 'mood', 'tree', 'constituency'],
    absentSyntaxFieldRecords: 0,
    rootEmptyTokens: rootEmpty,
    lemmaEmptyTokens: lemmaEmpty,
    glossNonEmptyTokens: glossNonEmpty,
    distinctRawSurfaces: surfaces.size,
    multiPosRawSurfaces: multiPosSurfaces,
    licenseStatus: 'Unknown للنسخة الرقمية (SRC-QURAN-CORPUS-DD) — Legacy-active، لا توسيع ولا ادعاء قانونية'
  },
  features: [
    {
      id: 'irab-case', label: 'الإعراب — حالة الاسم (Case)', status: 'partial',
      method: 'علامة حالة قاعدية في محرك الصرف القائم (المرحلة 10) من علامة آخر الرسم المشكول ونهايات الجمع/المثنى وحرف الجر السابق في التقطيع؛ ليست وظيفة نحوية سياقية، ولا ذهب إعراب لقياس الدقة.',
      measured: {
        engineFormsWithCase: 6340, engineFormsTotal: 17619, engineFormsPct: 35.98,
        rawNominalTokens: nominalTokens,
        rawNominalFinalClusterVowel: nominalFinalVowel,
        rawNominalFinalClusterVowelPct: pct(nominalFinalVowel, nominalTokens),
        rawNominalTanwinTokens: nominalTanwin,
        goldIrabRecords: 0, accuracy: null,
        note: 'حضور علامة آخر ظاهرة قياس سطحي فقط؛ قد تكون لضمير لاحق أو بناء، فلا تُسمى حالة مؤكدة وحدها.'
      }
    },
    {
      id: 'verb-mood', label: 'إعراب الفعل — الصيغة (Mood)', status: 'partial',
      method: 'علامة صيغة قاعدية في محرك الصرف القائم من حركة آخر المضارع وثبوت النون؛ السكون ملتبس بين الجزم والأمر بلا سياق.',
      measured: {
        engineFormsWithMood: 1716, engineFormsTotal: 17619, engineFormsPct: 9.74,
        rawVerbTokens: verbTokens,
        rawVerbFinalClusterVowel: verbFinalVowel,
        rawVerbFinalClusterVowelPct: pct(verbFinalVowel, verbTokens),
        goldMoodRecords: 0, accuracy: null
      }
    },
    {
      id: 'particle-classes', label: 'أصناف الحروف والأدوات', status: 'supported',
      method: 'وسم قسم الكلام المسجل في الخام الصرفي وتصنيفه الموحد في السجل المعجمي؛ الصنف المعجمي لا يحسم وظيفة كل موضع سياقيًا.',
      measured: {
        particleTags: particleTags.length,
        particleTokens: sumTags(particleTags),
        particleTokensPct: pct(sumTags(particleTags), rawTokens),
        particleForms, particleFormsMultiPos
      }
    },
    {
      id: 'pronoun-classes', label: 'الضمائر والموصولات والإشارة', status: 'supported',
      method: 'وسم قسم الكلام المسجل PRON/REL/DEM وتصنيف السجل المعجمي؛ لا إحالة أو مرجع ضمير مدّعى.',
      measured: {
        pronounTags: pronounTags.length,
        pronounTokens: sumTags(pronounTags),
        pronounTokensPct: pct(sumTags(pronounTags), rawTokens),
        pronounForms, pronounFormsMultiPos
      }
    },
    {
      id: 'pos-sequence', label: 'بنية الجملة — تتابع أقسام الكلام المشاهد', status: 'partial',
      method: 'عدّ تتابع وسوم قسم الكلام داخل الآية كما سُجلت؛ تتابع مشاهد فقط، لا شجرة مكوّنات ولا علاقة رأس وتابع.',
      measured: {
        verses: rawVerses, tokens: rawTokens,
        verseTokenMin, verseTokenMax,
        verseTokenAvg: Math.round((rawTokens / rawVerses) * 100) / 100,
        adjacentPairs, distinctBigrams: bigrams.size,
        treeRecords: 0
      }
    },
    {
      id: 'grammatical-function', label: 'الوظيفة النحوية (فاعل/مفعول/مبتدأ/خبر…)', status: 'unsupported',
      method: 'لا حقل وظيفة في الخام ولا مدونة إعراب موثقة مرخّصة على القرص؛ لا تُستنتج الوظيفة من قسم الكلام أو علامة الآخر وحدها.',
      measured: { records: 0 }
    },
    {
      id: 'dependency-relations', label: 'العلاقات بين الكلمات والتبعية', status: 'unsupported',
      method: 'لا حقل رأس أو نوع علاقة في الخام ولا مدونة تبعية موثقة مرخّصة؛ التتابع المجاور لا يُسمى علاقة نحوية.',
      measured: { records: 0 }
    },
    {
      id: 'agreement', label: 'المطابقة النحوية بين عناصر الجملة', status: 'unsupported',
      method: 'سمات الجنس والعدد والشخص الصرفية موجودة جزئيًا في محرك الصرف، لكن لا روابط مطابقة بين كلمات مسجلة؛ لا تُخترع علاقة من تشابه السمات.',
      measured: { records: 0 }
    }
  ],
  posDistribution,
  topBigrams,
  lexicalForms: {
    total: lexicalForms, classCounts, posPresent, posUnknown, posMulti,
    posPresentPct: pct(posPresent, lexicalForms),
    posMultiPct: pct(posMulti, lexicalForms)
  },
  ambiguity: [
    { label: 'رسم خام واحد بأكثر من وسم قسم كلام', distinct: multiPosSurfaces, tokens: null },
    { label: 'صيغة معجمية بأكثر من رمز قسم كلام', distinct: posMulti, tokens: null },
    { label: 'صيغة معجمية بلا قسم كلام مسجل', distinct: posUnknown, tokens: null },
    { label: 'توكن خام بلا جذر مسجل', distinct: null, tokens: rootEmpty },
    { label: 'توكن خام بلا لمّة مسجلة', distinct: null, tokens: lemmaEmpty },
    { label: 'سجلات وظيفة نحوية', distinct: 0, tokens: 0 },
    { label: 'سجلات علاقة تبعية', distinct: 0, tokens: 0 }
  ],
  samples,
  entryCriteria: [
    'مدونة نحو/إعراب أو تبعية موثقة بمصدر وطبعة/إصدار وترخيص ليس Unknown وليس Restricted بلا إذن، عبر قاعدة مقام التغطية.',
    'كل سجل بموضع قابل للرجوع (نص/آية/كلمة) ووظيفة أو رأس وعلاقة كما في المصدر، وخلافات الإعراب ظاهرة لا محسومة صامتًا.',
    'ربط كل سجل بالجذر واللمّة والصرف القائمين دون تغيير الجذر الأساسي، ووسم الطريقة والمصدر لكل ادعاء.',
    'ذهب تقييم مستقل لقياس دقة الوظيفة والعلاقة قبل أي ادعاء دقة؛ التغطية وحدها ليست دقة.'
  ],
  limitations: [
    'الخام الصرفي وسم قسم كلام وجذر ولمّة فقط؛ لا رأس ولا علاقة ولا وظيفة ولا حقل حالة/صيغة.',
    'حالة الاسم وصيغة الفعل علامات قاعدية جزئية من الرسم والتقطيع، بلا ذهب إعراب لقياس الدقة وبلا وظيفة سياقية.',
    'أصناف الحروف والضمائر مسجلة معجميًا؛ وظيفة الموضع الواحد وإحالة الضمير غير محسومتين.',
    'تتابع أقسام الكلام بنية مشاهدة داخل الآية، لا شجرة جملة ولا تحليل تبعي.',
    'ترخيص النسخة الرقمية للمدوّنة Unknown؛ استعمال قائم Legacy-active بلا توسيع ولا ادعاء قانونية.'
  ],
  sources: [
    { file: 'data/raw/morphology/*.json', files: morphFiles.length, sha256: aggregateHash.digest('hex') },
    { file: 'data/lexical/index.json', sha256: sha('data/lexical/index.json') },
    { file: 'data/nlp/index.json', sha256: sha('data/nlp/index.json') },
    { file: 'data/quran.json', sha256: sha('data/quran.json') },
    { file: 'data/analyzer-coverage.json', sha256: sha('data/analyzer-coverage.json') }
  ]
};

const outDir = path.join(root, 'data/syntax');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify({ meta }, null, 1) + '\n');
console.log(JSON.stringify({
  rawFiles: morphFiles.length, rawVerses, rawTokens,
  fields: meta.inventory.fields,
  particleTokens: sumTags(particleTags), pronounTokens: sumTags(pronounTags),
  nominalTokens, nominalFinalVowel, verbTokens, verbFinalVowel,
  lexicalForms, posPresent, posUnknown, posMulti,
  adjacentPairs, distinctBigrams: bigrams.size, samples: samples.length
}, null, 1));
