/* Phase 26 — اختبار محلل الجمل: إعادة حساب مستقلة على آيات
   المصحف كجمل اختبار بنواة المحلل المشحونة، وضوابط معروفة. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import vm from 'node:vm';
import { loadMeaningsData, meaningsSha } from './lib-meanings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) { passed++; } else { failed++; console.error('✗ ' + name); }
}

const meta = read('data/sentence-analyzer/index.json').meta;
const quran = read('data/quran.json');
const wordIndex = read('data/word-index.json');
const roots = read('data/roots.json');
const lemmaMap = read('data/analyzer-lemmas.json');
const meanings = loadMeaningsData();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

check('phase 26', meta.phase === 26 && meta.features.length === 8);
check('syntax unsupported', meta.features.find((f) => f.id === 'syntax').status === 'unsupported');
check('declaration no invented parse', meta.declaration.includes('لا إعراب سياقي مخترع'));
for (const src of meta.sources) {
  const h = src.id === 'meanings' ? meaningsSha() : crypto.createHash('sha256').update(fs.readFileSync(path.join(root, src.file))).digest('hex');
  check('source hash ' + src.file, h === src.sha256);
}
for (const marker of ['sentAnView', 'sentAnBtn', 'function openSentAn', 'function runSentAn',
  'محلل الجمل', "fetch('data/sentence-analyzer/index.json')",
  'الوظيفة النحوية والعلاقات التبعية غير مدعومة صراحة']) {
  check('marker ' + marker, html.includes(marker));
}
check('SW v77 both, sentence-analyzer not precached', ['sw.js', 'assets/sw.js'].every((f) => {
  const sw = fs.readFileSync(path.join(root, f), 'utf8');
  return sw.includes('arumah-static-v154') && !sw.includes('data/sentence-analyzer');
}));
check('samples resolve to verse text', meta.samples.length === 3 &&
  meta.samples.every((s) => quran.verses[s.ref] === s.text && s.tokens.length > 0));
check('gold recorded', meta.accuracy.gold.correctDistinct === 14529 &&
  meta.accuracy.gold.coveredDistinct === 14544 &&
  meta.accuracy.gold.wrongDistinct === 12 && meta.accuracy.gold.wrongTokens === 27 &&
  meta.accuracy.gold.particleOverrideDistinct === 0 && meta.accuracy.coveragePct === 98.54);

/* إعادة حساب مستقلة */
const m = html.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//);
check('analyzer markers', !!m);
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const lexicalByNorm = {};
for (const f of fs.readdirSync(path.join(root, 'data/lexical/forms')).sort()) {
  for (const r of read('data/lexical/forms/' + f).records) lexicalByNorm[r.normalizedForm] = r;
}
function lexicalFor(norm) {
  const cands = [norm];
  if (norm.indexOf('ال') === 0 && norm.length > 2) cands.push(norm.slice(2));
  else cands.push('ال' + norm);
  for (const c of cands) if (lexicalByNorm[c]) return lexicalByNorm[c];
  return null;
}
const diacKeys = new Set();
for (const f of fs.readdirSync(path.join(root, 'data/diacritization')).sort()) {
  if (f === 'index.json') continue;
  for (const k of Object.keys(read('data/diacritization/' + f).records)) diacKeys.add(k);
}
const meaningRoots = new Set(meanings.meanings.map((x) => x.root));
const rootIndex = ctx.analyzerBuildRootIndex(roots);
let tokens = 0, rootedCmp = 0, rootedMatch = 0, unknown = 0, ambiguous = 0;
const kinds = { root: 0, particle: 0, unknown: 0 };
const field = { root: 0, lemma: 0, pattern: 0, pos: 0, diac: 0, meaning: 0 };
let versesWithUnknown = 0;
for (const text of Object.values(quran.verses)) {
  const lexMap = {};
  for (const p of ctx.analyzerTokenize(text)) {
    const l = lexicalFor(p.norm);
    if (l) lexMap[p.norm] = l;
  }
  const res = ctx.analyzeText(text, wordIndex, rootIndex, lemmaMap, lexMap);
  let vu = 0;
  for (const a of res.analyses) {
    tokens++;
    kinds[a.kind]++;
    const c = a.morphology.candidates[0];
    if (a.morphology.status === 'unknown') { unknown++; vu++; }
    if (a.morphology.candidates.length > 1) ambiguous++;
    if (c.root) field.root++;
    if (c.lemma) field.lemma++;
    if (c.pattern) field.pattern++;
    if (c.posCodes && c.posCodes.length) field.pos++;
    if (diacKeys.has(a.norm)) field.diac++;
    if (c.root && meaningRoots.has(c.root)) field.meaning++;
    const lex = lexicalByNorm[a.norm];
    if (a.kind === 'root' && lex && lex.root) {
      rootedCmp++;
      if (c.root === lex.root) rootedMatch++;
    }
  }
  if (vu) versesWithUnknown++;
}
check('tokens 78245', tokens === 78245 && meta.inventory.tokens === tokens);
check('sentences 6236', meta.inventory.sentences === 6236);
check('kinds match', JSON.stringify(kinds) === JSON.stringify(meta.inventory.kinds));
check('unknown match', unknown === meta.accuracy.unknownTokens && unknown === 832);
check('ambiguous match', ambiguous === meta.accuracy.ambiguousTokens);
check('versesWithUnknown match', versesWithUnknown === meta.inventory.versesWithUnknown);
check('rooted accuracy match', rootedCmp === meta.accuracy.rootedComparedTokens &&
  rootedMatch === meta.accuracy.rootedMatchTokens && meta.accuracy.rootedMatchPct === 99.94);
for (const k of Object.keys(field)) {
  check('completeness ' + k, field[k] === meta.completeness[k].tokens);
}
check('error classes sum sanity', meta.errorClasses.length === 9 &&
  meta.errorClasses.find((e) => e.id === 'syntax-unsupported').tokens === tokens);

/* ضوابط */
function analyze(text) {
  const lexMap = {};
  for (const p of ctx.analyzerTokenize(text)) {
    const l = lexicalFor(p.norm);
    if (l) lexMap[p.norm] = l;
  }
  return ctx.analyzeText(text, wordIndex, rootIndex, lemmaMap, lexMap);
}
const hamd = analyze('الحمد لله رب العالمين');
check('control hamd roots', hamd.analyses.length === 4 &&
  hamd.analyses.some((a) => a.recorded === 'ح-م-د'));
const ikhlas = analyze('قل هو الله أحد');
check('control ikhlas tokens', ikhlas.analyses.length === 4);
const comp = analyze('كمبيوتر');
check('control computer unknown no forced root',
  comp.analyses[0].morphology.candidates[0].root === null &&
  comp.analyses[0].morphology.candidates[0].confidence.score === 0);
const waswas = analyze('وسوس');
check('control waswas alternate declared',
  waswas.analyses[0].morphology.candidates.some((c) => c.root === 'و-س-و-س'));
const baki = analyze('يبكون');
check('control yabkun root ba-ka-wa', baki.analyses[0].recorded === 'ب-ك-و');
const parts = analyze('في من على');
check('control particles no root', parts.analyses.every((a) => a.kind === 'particle' &&
  a.morphology.candidates[0].root === null));
const mana = analyze('منا');
const manna = analyze('منّا');
check('control mana/manna recorded root unchanged',
  mana.analyses[0].recorded === 'م-ن-ن' && manna.analyses[0].recorded === 'م-ن-ن');
const sal = meanings.meanings.find((x) => x.root === 'س-أ-ل');
check('control sal summary untouched', !!sal &&
  sal.summary === 'السؤال: طلبُ الشيءِ أو الخبر؛ سألَه عن كذا وبكذا: استخبره، وسألَه شيئًا: طلبه منه.');
check('quran verses 6236', Object.keys(quran.verses).length === 6236);
check('ktb/alm links', (quran.byRoot['ك-ت-ب'] || []).length === 279 &&
  (quran.byRoot['ع-ل-م'] || []).length === 728);

console.log(`test-sentence-analyzer: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
