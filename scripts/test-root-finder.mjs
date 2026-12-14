/* Phase 27 — اختبار باحث الجذور: إعادة حساب مستقلة على
   توكنات المصحف وصيغه بنواة المحلل المشحونة، وضوابط معروفة،
   وإثبات أن §73-ب لم تُنفذ لتغير أرقامها. */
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

const meta = read('data/root-finder/index.json').meta;
const quran = read('data/quran.json');
const wordIndex = read('data/word-index.json');
const roots = read('data/roots.json');
const lemmaMap = read('data/analyzer-lemmas.json');
const meanings = loadMeaningsData();
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');

check('phase 27', meta.phase === 27 && meta.features.length === 8);
check('declaration alternatives declared', meta.declaration.includes('البدائل معلنة لا مخفية'));
check('s73b not implemented numbers changed',
  meta.s73b.status === 'not-implemented-numbers-changed' &&
  meta.s73b.remeasured.bareKeys.suggest === 376 &&
  meta.s73b.remeasured.bareKeys.unknown === 203 &&
  meta.s73b.remeasured.diacForms.suggest === 460 &&
  meta.s73b.remeasured.diacForms.unknown === 227 &&
  meta.s73b.remeasured.bareKeys.rootNoEntry === 0);
check('search suggestions behavior untouched (no sync-scoped patch)',
  html.includes("closestRoots(q, 3)") && html.includes('ربما تقصد أحد هذه الجذور'));
for (const src of meta.sources) {
  const h = src.id === 'meanings' ? meaningsSha() : crypto.createHash('sha256').update(fs.readFileSync(path.join(root, src.file))).digest('hex');
  check('source hash ' + src.file, h === src.sha256);
}
for (const marker of ['rootFinderView', 'rootFinderBtn', 'function openRootFinder', 'function runRootFinder',
  'باحث الجذور', "fetch('data/root-finder/index.json')", 'البدائل كلها معلنة',
  'صيغة خلافية مرتبطة', 'ملاحظة نسبة']) {
  check('marker ' + marker, html.includes(marker));
}
check('SW v77 both, root-finder not precached', ['sw.js', 'assets/sw.js'].every((f) => {
  const sw = fs.readFileSync(path.join(root, f), 'utf8');
  return sw.includes('arumah-static-v134') && !sw.includes('data/root-finder');
}));
check('gold recorded', meta.accuracy.gold.correctDistinct === 14529 &&
  meta.accuracy.gold.coveredDistinct === 14544 &&
  meta.accuracy.gold.wrongDistinct === 12 && meta.accuracy.gold.wrongTokens === 27 &&
  meta.accuracy.gold.particleOverrideDistinct === 0 && meta.accuracy.coveragePct === 98.53);
check('samples five', meta.samples.length === 5);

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
const rootIndex = ctx.analyzerBuildRootIndex(roots);
let tokens = 0, cmp = 0, prim = 0, any = 0, unknown = 0, ambiguous = 0, multiRoot = 0;
let particleForced = 0, unknownForced = 0;
const kinds = { root: 0, particle: 0, unknown: 0 };
const distinct = new Map();
for (const text of Object.values(quran.verses)) {
  const lexMap = {};
  for (const p of ctx.analyzerTokenize(text)) {
    const l = lexicalFor(p.norm);
    if (l) lexMap[p.norm] = l;
  }
  const res = ctx.analyzeText(text, wordIndex, rootIndex, lemmaMap, lexMap);
  for (const a of res.analyses) {
    tokens++;
    kinds[a.kind]++;
    const cands = a.morphology.candidates;
    const rootCands = [...new Set(cands.filter((x) => x.root).map((x) => x.root))];
    if (a.morphology.status === 'unknown') { unknown++; if (cands[0].root) unknownForced++; }
    if (cands.length > 1) ambiguous++;
    if (rootCands.length > 1) multiRoot++;
    if (a.kind === 'particle' && cands[0].root) particleForced++;
    const lex = lexicalByNorm[a.norm];
    let isCmp = false, isPrim = false, isAny = false;
    if (a.kind === 'root' && lex && lex.root) {
      isCmp = true; cmp++;
      if (cands[0].root === lex.root) { isPrim = true; prim++; }
      if (rootCands.includes(lex.root)) { isAny = true; any++; }
    }
    if (!distinct.has(a.norm)) {
      distinct.set(a.norm, { status: a.morphology.status, candidates: cands.length,
        rootCandidates: rootCands.length, cmp: isCmp, prim: isPrim, any: isAny });
    }
  }
}
const dvals = [...distinct.values()];
check('tokens 78245', tokens === 78245 && meta.inventory.tokens === tokens);
check('distinct 14661', distinct.size === 14661 && meta.inventory.distinctForms === distinct.size);
check('kinds match', JSON.stringify(kinds) === JSON.stringify(meta.inventory.kinds));
check('primary accuracy match', cmp === meta.accuracy.comparedTokens &&
  prim === meta.accuracy.primaryMatchTokens && meta.accuracy.primaryMatchPct === 99.94);
check('any-candidate accuracy match', any === meta.accuracy.anyCandidateMatchTokens &&
  meta.accuracy.anyCandidateMatchPct === 100);
check('distinct accuracy match',
  dvals.filter((d) => d.cmp).length === meta.accuracy.comparedDistinct &&
  dvals.filter((d) => d.prim).length === meta.accuracy.primaryMatchDistinct &&
  dvals.filter((d) => d.any).length === meta.accuracy.anyCandidateMatchDistinct);
check('unknown match', unknown === meta.accuracy.unknownTokens && unknown === 832);
check('ambiguous match', ambiguous === meta.accuracy.ambiguousTokens);
check('multi-root match', multiRoot === meta.accuracy.multiRootTokens);
check('no forced root particle/unknown', particleForced === 0 && unknownForced === 0 &&
  meta.accuracy.particleForcedRoot === 0 && meta.accuracy.unknownForcedRoot === 0);
check('variant/attribution counts',
  roots.filter((r) => (r.variants || []).length).length === meta.inventory.variantRoots &&
  roots.filter((r) => (r.attributionNotes || []).length).length === meta.inventory.attributionRoots);

/* ضوابط */
function analyze(text) {
  const lexMap = {};
  for (const p of ctx.analyzerTokenize(text)) {
    const l = lexicalFor(p.norm);
    if (l) lexMap[p.norm] = l;
  }
  return ctx.analyzeText(text, wordIndex, rootIndex, lemmaMap, lexMap).analyses[0];
}
const kitab = analyze('الكتاب');
check('control al-kitab root ka-ta-ba', kitab.recorded === 'ك-ت-ب' &&
  kitab.morphology.candidates[0].root === 'ك-ت-ب');
const yabkun = analyze('يبكون');
check('control yabkun root ba-ka-wa with variant record',
  yabkun.recorded === 'ب-ك-و' &&
  roots.find((r) => r.root === 'بكو').variants[0].form === 'ب-ك-ي');
const waswas = analyze('وسوس');
check('control waswas alternate declared',
  waswas.morphology.candidates.some((c) => c.root === 'و-س-و-س'));
const comp = analyze('كمبيوتر');
check('control computer unknown no forced root',
  comp.morphology.candidates[0].root === null &&
  comp.morphology.candidates[0].confidence.score === 0);
const fi = analyze('في');
check('control particle no root', fi.kind === 'particle' &&
  fi.morphology.candidates[0].root === null);
const mana = analyze('منا');
check('control mana recorded root unchanged', mana.recorded === 'م-ن-ن');
const sal = meanings.meanings.find((x) => x.root === 'س-أ-ل');
check('control sal summary untouched', !!sal &&
  sal.summary === 'السؤال: طلبُ الشيءِ أو الخبر؛ سألَه عن كذا وبكذا: استخبره، وسألَه شيئًا: طلبه منه.');
check('quran verses 6236', Object.keys(quran.verses).length === 6236);
check('ktb/alm links', (quran.byRoot['ك-ت-ب'] || []).length === 279 &&
  (quran.byRoot['ع-ل-م'] || []).length === 728);
check('roots 9281', roots.length === 9281 && meta.inventory.roots === 9281);

console.log(`test-root-finder: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
