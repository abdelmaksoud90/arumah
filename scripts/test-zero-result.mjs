/* Phase 31 — اختبار صفر النتائج: إعادة حساب مستقلة لحالات
   الصفر المعلنة وتصنيفها واقتراحاتها المسجلة من شرائح
   البحث المتقدم والمصحف والمعاني. */
import fs from 'node:fs';
import path from 'node:path';
import { loadMeaningsData } from './lib-meanings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) passed++; else { failed++; console.error('✗ ' + name); }
}
const strip = (s) => String(s == null ? '' : s).normalize('NFC')
  .replace(/[ً-ٰٟـۖ-ۭ]/g, '').trim();
const norm = (s) => strip(s).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').trim();
const compact = (s) => norm(String(s == null ? '' : s).replace(/[-\s]/g, ''));
function lev(a, b) {
  const x = [...a], y = [...b];
  let prev = [0, ...y.map((_, j) => j + 1)];
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1,
        prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length];
}
const meta = read('data/zero-result/index.json').meta;
const adv = read('data/advanced-search/index.json');
const d = adv.dictionaries;
const rootAttrs = {};
let encoded = [];
for (const sh of adv.shards) {
  const s = read('data/advanced-search/' + sh.file);
  encoded = encoded.concat(s.records);
  Object.assign(rootAttrs, s.rootAttrs);
}
const records = encoded.map((r) => {
  const rootName = r[3] >= 0 ? d.roots[r[3]] : null;
  const type = ['root', 'lemma', 'form'][r[0]];
  const normalized = r[2] || norm(r[1]);
  return {
    id: type === 'root' ? 'root:' + rootName :
      (type === 'lemma' ? 'lemma:' + rootName + ':' + r[4] : 'form:' + normalized),
    type, display: r[1], normalized, root: rootName, lemma: r[4],
    pattern: r[5] >= 0 ? d.patterns[r[5]] : null,
    frequency: r[7], firstVerse: r[8], meaning: r[10],
    lexicalClass: d.classes[r[15]]
  };
});
const byId = new Map(records.map((r) => [r.id, r]));
const count = (f) => records.filter(f).length;
const wordCount = (w) => count((r) => compact(r.display) === compact(w) ||
  compact(r.lemma || '') === compact(w) || compact(r.root || '') === compact(w));
const evCount = (ev) => {
  const i = d.evidenceTypes.findIndex((x) => x[0] === ev);
  return count((r) => r.root && rootAttrs[r.root] && rootAttrs[r.root][1][i] > 0);
};
const quran = read('data/quran.json');
const raw = read('data/raw/quran-text-simple.json').quran;

check('phase31 reasons8 features6 cases16',
  meta.phase === 31 && meta.reasons.length === 8 &&
  meta.features.length === 6 && meta.cases.length === 16);
check('records 30215 roots 9302', records.length === 30215 &&
  meta.inventory.records === 30215 && meta.inventory.roots === 9302);
check('meaning gap recomputed',
  count((r) => r.meaning) === meta.inventory.withMeaning &&
  count((r) => !r.meaning) === meta.inventory.withoutMeaning);
const bare = Object.keys(rootAttrs).filter((k) => rootAttrs[k][0].length === 0).sort();
check('bare roots 12 recomputed', bare.length === 12 &&
  JSON.stringify(bare) === JSON.stringify(meta.inventory.bareRootList));
check('unsupported evidence 2 zero',
  ['hadith', 'inscription'].every((e) => evCount(e) === 0) &&
  evCount('poetry') > 0 && evCount('prose') > 0 &&
  meta.inventory.unsupportedEvidenceTypes.length === 2);
check('gold/coverage', meta.inventory.gold.correctDistinct === 14529 &&
  meta.inventory.gold.coveredDistinct === 14544 &&
  meta.inventory.gold.wrongDistinct === 12 && meta.inventory.coveragePct === 98.54);
check('all 8 reasons used', new Set(meta.cases.map((c) => c.reason)).size === 8);
check('6 surfaces', new Set(meta.cases.map((c) => c.surface)).size === 6);

// independent zero verification per declared case label
const zeroChecks = [
  () => wordCount('كمبيوتر'),
  () => count((r) => r.root === 'ز-ز-ز-ز'),
  () => wordCount('كمبيوتر'),
  () => count((r) => r.root === 'ز-ز-ز'),
  () => count((r) => norm(r.display).includes(norm('كمبيوتر'))),
  () => count((r) => r.lexicalClass === 'particle' && r.meaning),
  () => evCount('hadith'),
  () => evCount('inscription'),
  () => count((r) => r.root === 'ب-ك-و' && r.pattern === 'فاعل'),
  () => count((r) => r.type === 'root' && r.lexicalClass === 'particle'),
  () => count((r) => r.meaning && norm(r.meaning).includes(norm('كمبيوتر'))),
  () => count((r) => r.root === 'أ-ح-و' && rootAttrs['أ-ح-و'][0]
    .some((i) => d.books[i][0] === 'SRC-DICT-LISAN')),
  () => count((r) => r.firstVerse === '999:1'),
  () => count((r) => r.root && rootAttrs[r.root] &&
    (rootAttrs[r.root][1][2] > 0 || rootAttrs[r.root][1][5] > 0)),
  () => count((r) => r.root === 'ز-ز-ز-ز' || compact(r.display) === compact('كمبيوتر')),
  () => Object.values(quran.verses)
    .filter((v) => norm(v).includes(norm('المواقف الصعبة'))).length
];
meta.cases.forEach((c, i) => {
  check('zero recomputed: ' + c.label, c.count === 0 && zeroChecks[i]() === 0);
  check('recovery present: ' + c.label, c.recovery.length >= 1);
  for (const part of c.parts) {
    check('part count positive or explicit gap: ' + c.label + ' ' + part.label,
      Number.isInteger(part.count) && part.count >= 0);
  }
});
check('filter parts recomputed',
  meta.cases[5].parts[0].count === count((r) => r.lexicalClass === 'particle') &&
  meta.cases[8].parts[0].count === count((r) => r.root === 'ب-ك-و') &&
  meta.cases[8].parts[1].count === count((r) => r.pattern === 'فاعل') &&
  meta.cases[9].parts[0].count === 9302);
// suggestion precision: every suggestion is a real record, distance exact
let sugTotal = 0, sugOk = 0;
const seeds = { 1: 'زززز', 3: 'ززز', 15: 'المواقف' };
meta.cases.forEach((c, i) => {
  for (const sug of c.suggestions) {
    sugTotal++;
    const rec = byId.get(sug.id);
    const seed = seeds[i];
    if (rec && seed && (rec.display === sug.text || rec.root === sug.text) &&
        lev(compact(seed), compact(sug.text)) === sug.distance &&
        sug.distance >= 1 && sug.distance <= 3) sugOk++;
  }
});
check('suggestion precision 100% recorded', sugTotal === 13 && sugOk === sugTotal);
check('كمبيوتر absent, no invented suggestion for it',
  meta.cases[0].suggestions.length === 0 && wordCount('كمبيوتر') === 0);
check('particles rootless', records.filter((r) => r.lexicalClass === 'particle')
  .every((r) => !r.root));
check('بكي under ب-ك-و, no ب-ك-ي root',
  records.some((r) => r.root === 'ب-ك-و') && !records.some((r) => r.root === 'ب-ك-ي'));
check('وسوس alternate root present', records.some((r) => r.root === 'و-س-و-س'));
const meanings = loadMeaningsData();
const sal = meanings.meanings.find((m) => m.root === 'س-أ-ل');
check('س-أ-ل summary verbatim', !!sal && sal.summary ===
  'السؤال: طلبُ الشيءِ أو الخبر؛ سألَه عن كذا وبكذا: استخبره، وسألَه شيئًا: طلبه منه.');
check('Qur’an 6236 byte-identical', Object.keys(quran.verses).length === 6236 &&
  raw.length === 6236 &&
  raw.every((v) => quran.verses[v.chapter + ':' + v.verse] === v.text));
check('ك-ت-ب 279 / ع-ل-م 728', (quran.byRoot['ك-ت-ب'] || []).length === 279 &&
  (quran.byRoot['ع-ل-م'] || []).length === 728);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const marker of ['zeroResultView', 'zeroResultBtn', 'function openZeroResult',
  'function runZeroResult', 'function zeroResultNote', 'صفر النتائج واكتشاف البيانات المفقودة',
  "fetch('data/zero-result/index.json')", 'arumah-zero-result-log-v1',
  'سجل الاكتشاف المحلي', 'اكتشاف البيانات المفقودة: السبب']) {
  check('html marker ' + marker, html.includes(marker));
}
check('zero hooks on 6 surfaces',
  ["zeroResultNote('main'", "zeroResultNote('word-finder'",
   "zeroResultNote('advanced'", "zeroResultNote('query-builder'",
   "zeroResultNote('root-finder'", "zeroResultNote('sentence'"]
    .every((m) => html.includes(m)));
check('main suggestions untouched marker', html.includes('closestRoots(q, 3)'));
check('lazy: one zero-result fetch site',
  html.split("fetch('data/zero-result/index.json')").length === 2);
for (const swFile of ['sw.js', 'assets/sw.js']) {
  const sw = fs.readFileSync(path.join(root, swFile), 'utf8');
  check(swFile + ' v80, no precache', sw.includes('arumah-static-v155') &&
    !sw.includes('data/zero-result'));
}
console.log(`test-zero-result: ${passed}/${passed + failed}`);
process.exit(failed ? 1 : 0);
