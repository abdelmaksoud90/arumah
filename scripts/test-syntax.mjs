/* Phase 24 — اختبار النحو: إعادة حساب مستقلة من الخام الصرفي
   وشظايا السجل المعجمي + فحص بنيوي للواجهة. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
let pass = 0, fail = 0;
const check = (name, cond) => { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } };

const meta = read('data/syntax/index.json').meta;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const feature = (id) => meta.features.find((f) => f.id === id);

const morphDir = path.join(root, 'data/raw/morphology');
const files = fs.readdirSync(morphDir).filter((f) => /^\d+\.json$/.test(f))
  .sort((a, b) => Number(a.split('.')[0]) - Number(b.split('.')[0]));
const aggregate = crypto.createHash('sha256');
const pos = new Map(), surfaces = new Map(), bigrams = new Map();
const fields = new Set();
let verses = 0, tokens = 0, rootEmpty = 0, lemmaEmpty = 0, pairs = 0;
let nominal = 0, nominalVowel = 0, nominalTanwin = 0, verbs = 0, verbVowel = 0;
const particleTags = ['P', 'NEG', 'PRO', 'ACC', 'COND', 'CONJ', 'SUB', 'RES', 'CERT',
  'INTG', 'EXH', 'SUR', 'INC', 'AMD', 'RET', 'EXL', 'ANS', 'AVR', 'FUT', 'EXP', 'INT', 'SUP'];
function finalVowel(text) {
  const clean = String(text || '').replace(/[ۖ-ۭـ]/g, '');
  let last = -1;
  for (let i = 0; i < clean.length; i++) if (/[\u0621-\u064A]/.test(clean[i])) last = i;
  return last >= 0 && /[ًٌٍَُِْ]/.test(clean.slice(last + 1));
}
for (const file of files) {
  const rel = 'data/raw/morphology/' + file;
  aggregate.update(rel + '\0');
  aggregate.update(fs.readFileSync(path.join(root, rel)));
  aggregate.update('\0');
  const data = read(rel);
  for (const toks of Object.values(data)) {
    verses++;
    let prev = null;
    for (const t of toks) {
      tokens++;
      Object.keys(t).forEach((k) => fields.add(k));
      pos.set(t.pos, (pos.get(t.pos) || 0) + 1);
      if (!surfaces.has(t.ar)) surfaces.set(t.ar, new Set());
      surfaces.get(t.ar).add(t.pos);
      if (!t.root) rootEmpty++;
      if (!t.lemma) lemmaEmpty++;
      if (['N', 'PN', 'ADJ'].includes(t.pos)) {
        nominal++;
        if (finalVowel(t.ar)) nominalVowel++;
        if (/[ًٌٍ]/.test(t.ar)) nominalTanwin++;
      }
      if (t.pos === 'V') { verbs++; if (finalVowel(t.ar)) verbVowel++; }
      if (prev) { bigrams.set(prev + '>' + t.pos, (bigrams.get(prev + '>' + t.pos) || 0) + 1); pairs++; }
      prev = t.pos;
    }
  }
}

let lexicalForms = 0, posPresent = 0, posUnknown = 0, posMulti = 0;
const formsDir = path.join(root, 'data/lexical/forms');
for (const file of fs.readdirSync(formsDir).filter((f) => f.endsWith('.json'))) {
  const data = JSON.parse(fs.readFileSync(path.join(formsDir, file), 'utf8'));
  for (const rec of data.records || []) {
    lexicalForms++;
    if ((rec.posCodes || []).length) posPresent++; else posUnknown++;
    if ((rec.posCodes || []).length > 1) posMulti++;
  }
}

check('raw files/verses/tokens recomputed',
  meta.inventory.rawMorphologyFiles === files.length && files.length === 114 &&
  meta.inventory.rawVerses === verses && verses === 6236 &&
  meta.inventory.rawTokens === tokens && tokens === 77429);
check('raw fields exactly morphology-only',
  JSON.stringify(meta.inventory.fields) === JSON.stringify([...fields].sort()) &&
  JSON.stringify(meta.inventory.fields) === JSON.stringify(['ar', 'gloss', 'lemma', 'pos', 'root', 'w']));
check('absent syntax fields zero records',
  meta.inventory.absentSyntaxFields.length === 8 && meta.inventory.absentSyntaxFieldRecords === 0);
check('root/lemma empty recomputed',
  meta.inventory.rootEmptyTokens === rootEmpty && rootEmpty === 27462 &&
  meta.inventory.lemmaEmptyTokens === lemmaEmpty && lemmaEmpty === 3307);
check('multi-pos surfaces recomputed',
  meta.inventory.multiPosRawSurfaces === [...surfaces.values()].filter((s) => s.size > 1).length &&
  meta.inventory.multiPosRawSurfaces === 377);
check('particle tokens recomputed',
  feature('particle-classes').measured.particleTokens ===
    particleTags.reduce((s, t) => s + (pos.get(t) || 0), 0));
check('pronoun tokens recomputed',
  feature('pronoun-classes').measured.pronounTokens ===
    ['PRON', 'REL', 'DEM'].reduce((s, t) => s + (pos.get(t) || 0), 0));
check('nominal surface marker recomputed',
  feature('irab-case').measured.rawNominalTokens === nominal &&
  feature('irab-case').measured.rawNominalFinalClusterVowel === nominalVowel &&
  feature('irab-case').measured.rawNominalTanwinTokens === nominalTanwin);
check('verb surface marker recomputed',
  feature('verb-mood').measured.rawVerbTokens === verbs &&
  feature('verb-mood').measured.rawVerbFinalClusterVowel === verbVowel);
check('case/mood engine coverage declared partial, accuracy unmeasured',
  feature('irab-case').status === 'partial' && feature('irab-case').measured.engineFormsWithCase === 6340 &&
  feature('verb-mood').status === 'partial' && feature('verb-mood').measured.engineFormsWithMood === 1716 &&
  feature('irab-case').measured.accuracy === null && feature('verb-mood').measured.accuracy === null);
check('sequence pairs recomputed',
  feature('pos-sequence').measured.adjacentPairs === pairs &&
  feature('pos-sequence').measured.distinctBigrams === bigrams.size &&
  feature('pos-sequence').measured.treeRecords === 0);
check('unsupported explicit zero',
  ['grammatical-function', 'dependency-relations', 'agreement'].every((id) =>
    feature(id).status === 'unsupported' && feature(id).measured.records === 0));
check('pos distribution sums to raw tokens',
  meta.posDistribution.reduce((s, r) => s + r.tokens, 0) === tokens &&
  meta.posDistribution.every((r) => r.tokens === pos.get(r.tag)));
check('lexical forms recomputed',
  meta.lexicalForms.total === lexicalForms && lexicalForms === 16629 &&
  meta.lexicalForms.posPresent === posPresent && meta.lexicalForms.posUnknown === posUnknown &&
  meta.lexicalForms.posMulti === posMulti);
check('samples resolve to raw records', meta.samples.length === 9 && meta.samples.every((s) => {
  const [sura, ayah, w] = s.ref.split(':').map(Number);
  const rec = read('data/raw/morphology/' + sura + '.json')[String(ayah)]
    .find((t) => t.w === w);
  return rec && rec.ar === s.form && rec.pos === s.posTag &&
    (rec.root || null) === s.rootBuckwalter && (rec.lemma || null) === s.lemmaBuckwalter;
}));
check('no invented parse declaration',
  meta.declaration.includes('لا إعراب سياقي مخترع') &&
  html.includes('الوظيفة النحوية والعلاقات التبعية وشجرة الجملة غير مدعومة صراحة'));
check('source hashes resolve', meta.sources.every((s) => {
  if (s.file.includes('*')) return s.sha256 === aggregate.digest('hex');
  return crypto.createHash('sha256').update(fs.readFileSync(path.join(root, s.file))).digest('hex') === s.sha256;
}));
check('UI button+view+lazy fetch',
  html.includes('id="syntaxBtn"') && html.includes('id="syntaxView"') &&
  html.includes("fetch('data/syntax/index.json')") && html.includes('function openSyntax') &&
  html.includes('function renderSyntax'));
check('SW v77 both, syntax not precached', ['sw.js', 'assets/sw.js'].every((f) => {
  const sw = fs.readFileSync(path.join(root, f), 'utf8');
  return sw.includes('arumah-static-v149') && !sw.includes('data/syntax');
}));
check('homepage does not preload syntax', !html.includes('rel="preload" href="data/syntax'));

console.log(`test-syntax: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
