/* Phase 23 — اختبار NLP: إعادة حساب مستقلة لأرقام المراحل
   من البيانات الخام + فحص بنيوي للواجهة. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
let pass = 0, fail = 0;
const check = (name, cond) => { if (cond) { pass++; } else { fail++; console.log('FAIL', name); } };

const nlp = read('data/nlp/index.json').meta;
const quran = read('data/quran.json');
const cov = read('data/analyzer-coverage.json').summary;
const lexical = read('data/lexical/index.json');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

/* إعادة حساب التقطيع/التطبيع مستقلًا */
function sn(t) {
  return String(t).replace(/[ً-ٰٟـ]/g, '').replace(/[ۖ-ۭ]/g, '').replace(/[،.؟]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
}
let ws = 0, words = 0, pause = 0;
const surfaces = new Set(), forms = new Map();
for (const ref of Object.keys(quran.verses)) {
  const toks = String(quran.verses[ref]).split(/\s+/).filter(Boolean);
  ws += toks.length;
  for (const t of toks) {
    surfaces.add(t);
    const n = sn(t);
    if (!n) { pause++; continue; }
    words++;
    if (!forms.has(n)) forms.set(n, new Set());
    forms.get(n).add(t);
  }
}
let collisions = 0, maxS = 0;
for (const s of forms.values()) { if (s.size > 1) collisions++; if (s.size > maxS) maxS = s.size; }

const stage = (id) => nlp.stages.find((s) => s.id === id);
check('verses 6236', stage('tokenization').measured.verses === 6236);
check('whitespace tokens recomputed', stage('tokenization').measured.whitespaceTokens === ws && ws === 82823);
check('word tokens recomputed', stage('tokenization').measured.wordTokens === words && words === 78245);
check('pause tokens recomputed', stage('tokenization').measured.pauseMarkTokens === pause && pause === 4578);
check('surfaces recomputed', stage('normalization').measured.distinctSurfaces === surfaces.size && surfaces.size === 17628);
check('normalized forms recomputed', stage('normalization').measured.sentenceNormalizedForms === forms.size && forms.size === 14650);
check('collisions recomputed', stage('normalization').measured.collisionForms === collisions);
check('max surfaces recomputed', stage('normalization').measured.maxSurfacesPerForm === maxS);
check('gold unchanged', stage('root-extraction').measured.goldCorrect === 14529 && stage('root-extraction').measured.goldCovered === 14544);
check('wrong unchanged', stage('root-extraction').measured.wrongDistinct === 12 && stage('root-extraction').measured.wrongTokens === 27);
check('override zero', stage('root-extraction').measured.particleOverride === 0);
check('coverage matches file', stage('root-extraction').measured.analyzedDistinctPct === cov.analyzedDistinctPct);
check('lemma linked matches lexical', stage('lemmatization').measured.formsLemmaLinked === lexical.meta.formsLemmaLinked);
check('pos taxonomy 44', stage('pos-tagging').measured.taxonomyCodes === 44);
check('unsupported explicit', ['ner', 'dependency-parsing', 'wsd'].every((id) => stage(id).status === 'unsupported' && stage(id).measured.records === 0));
check('disambiguation partial declared', stage('disambiguation').status === 'partial');
check('no AI claim', nlp.declaration.includes('لا نموذج خارجي'));
check('source hashes resolve', nlp.sources.every((s) =>
  crypto.createHash('sha256').update(fs.readFileSync(path.join(root, s.file))).digest('hex') === s.sha256));
check('UI button+view+lazy fetch', html.includes('id="nlpBtn"') && html.includes('id="nlpView"') && html.includes("fetch('data/nlp/index.json')"));
check('UI paste pipeline', html.includes('id="nlpInput"') && html.includes('analyzerTokenize(text)'));
check('SW v77 both', fs.readFileSync(path.join(root, 'sw.js'), 'utf8').includes('arumah-static-v144') &&
  fs.readFileSync(path.join(root, 'assets/sw.js'), 'utf8').includes('arumah-static-v144'));
check('homepage does not preload nlp', !html.includes('rel="preload" href="data/nlp'));

console.log(`test-nlp: ${pass} passed, ${fail} failed`);
process.exit(fail ? 1 : 0);
