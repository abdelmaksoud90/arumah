/* Phase 30 — اختبار منشئ الاستعلامات: إعادة حساب مستقلة
   لمجموعة الاستعلامات المنطقية المعلنة من شرائح البحث
   المتقدم، بعدّها وبصمة معرفاتها المرتبة، وإيجابيات
   كاذبة صفر وإسقاط صفر وترتيب حتمي وحالة رابط صالحة. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) { passed++; } else { failed++; console.error('✗ ' + name); }
}
const strip = (s) => String(s == null ? '' : s).normalize('NFC')
  .replace(/[ً-ٰٟـۖ-ۭ]/g, '').trim();
const norm = (s) => strip(s).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
const compact = (s) => norm(String(s == null ? '' : s).replace(/[-\s]/g, ''));
const toks = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
function lev(a, b) {
  const x = [...a], y = [...b];
  let prev = [0, ...y.map((_, j) => j + 1)];
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length];
}

const qb = read('data/query-builder/index.json').meta;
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
    posCodes: d.pos[r[6]] ? d.pos[r[6]].split('+') : [],
    frequency: r[7], firstVerse: r[8], meaning: r[10], meaningBook: r[11],
    sources: d.sources[r[13]] ? d.sources[r[13]].split('+') : [],
    lexicalClass: d.classes[r[15]]
  };
});
const attrs = (r) => (r.root ? rootAttrs[r.root] : null);
const band = (f) => f == null ? 'unrecorded' : f === 0 ? 'zero' : f === 1 ? '1' :
  f <= 5 ? '2-5' : f <= 20 ? '6-20' : f <= 100 ? '21-100' : '101+';
function values(r, scope) {
  const a = attrs(r);
  const all = {
    root: [r.root, r.root && r.root.replace(/-/g, '')],
    word: [r.display, r.normalized], lemma: [r.lemma],
    meaning: [r.meaning, r.meaningBook], pattern: [r.pattern],
    source: r.sources.concat(a ? a[4] : []),
    dictionary: a ? a[0].flatMap((i) => [d.books[i][1], d.books[i][0]]) : [],
    evidence: a ? d.evidenceTypes.filter((x, i) => a[1][i] > 0).map((x) => x[1]) : [],
    context: [r.firstVerse]
  };
  return (scope && scope !== 'all' ? all[scope] || [] :
    Object.values(all).flat()).filter(Boolean);
}
function score(r, c) {
  const q = String(c.value || '').trim();
  if (!q) return -1;
  let best = -1;
  for (const v of values(r, c.scope || 'all')) {
    const raw = String(v).normalize('NFC'), qr = q.normalize('NFC');
    let s = -1;
    if (c.mode === 'exact') { if (raw === qr || compact(raw) === compact(q)) s = 100; }
    else if (c.mode === 'diacritics') { if (raw.includes(qr)) s = raw === qr ? 100 : raw.startsWith(qr) ? 80 : 60; }
    else if (c.mode === 'unvocalized') {
      const a = strip(raw), b = strip(q);
      if (b && a.includes(b)) s = a === b ? 100 : a.startsWith(b) ? 80 : 60;
    } else if (c.mode === 'normalized') {
      const at = toks(raw), qt = toks(q);
      if (qt.length && qt.every((t) => at.includes(t))) s = norm(raw) === norm(q) ? 100 : 70;
    } else if (c.mode === 'fuzzy') {
      const qn = norm(q), lim = [...qn].length >= 8 ? 2 : 1;
      if ([...qn].length >= 4) {
        for (const t of toks(raw).concat(norm(raw).replace(/\s+/g, ''))) {
          const dist = lev(qn, t);
          if (dist <= lim) s = Math.max(s, dist === 0 ? 100 : 40);
        }
      }
    } else {
      const na = norm(raw), nb = norm(q);
      if (nb && na.includes(nb)) s = na === nb ? 100 : na.startsWith(nb) ? 80 : 60;
    }
    best = Math.max(best, s);
  }
  return best;
}
function cond(r, c) {
  const a = attrs(r), v = c.value;
  const table = {
    text: () => score(r, c) >= 0,
    type: () => r.type === v,
    root: () => compact(r.root || '') === compact(v),
    rootType: () => v === 'rootless' ? !r.root : !!r.root && r.root.split('-').length === +v,
    pattern: () => v === '__none__' ? !r.pattern : r.pattern === v,
    pos: () => v === '__none__' ? !r.posCodes.length : r.posCodes.includes(v),
    lexicalClass: () => r.lexicalClass === v,
    source: () => r.sources.concat(a ? a[4] : []).includes(v),
    dictionary: () => !!a && a[0].some((i) => d.books[i][0] === v),
    evidence: () => !!a && a[1][d.evidenceTypes.findIndex((x) => x[0] === v)] > 0,
    field: () => !!a && a[2].some((i) => d.fields[i][0] === v),
    period: () => !!a && a[3].some((i) => d.periods[i][0] === v),
    freqBand: () => band(r.frequency) === v,
    minFreq: () => r.frequency != null && r.frequency >= +v,
    maxFreq: () => r.frequency != null && r.frequency <= +v,
    verse: () => v === 'has' ? !!r.firstVerse : !r.firstVerse,
    verseRef: () => r.firstVerse === v,
    meaning: () => v === 'has' ? !!r.meaning : !r.meaning
  };
  return table[c.field] ? table[c.field]() : false;
}
const ev = (r, n) => n.kind === 'condition'
  ? (n.not ? !cond(r, n) : cond(r, n))
  : (n.not ? !(n.op === 'or' ? n.children.some((ch) => ev(r, ch)) : n.children.every((ch) => ev(r, ch)))
    : (n.op === 'or' ? n.children.some((ch) => ev(r, ch)) : n.children.every((ch) => ev(r, ch))));
const sum = (r, n) => n.kind === 'condition'
  ? (n.field === 'text' && !n.not ? Math.max(0, score(r, n)) : 0)
  : n.children.reduce((acc, ch) => acc + sum(r, ch), 0);
const order = { root: 0, lemma: 1, form: 2 };
const run = (tree) => records.filter((r) => ev(r, tree))
  .map((r) => ({ r, s: sum(r, tree) }))
  .sort((x, y) => y.s - x.s || (y.r.frequency || 0) - (x.r.frequency || 0) ||
    order[x.r.type] - order[y.r.type] || x.r.display.localeCompare(y.r.display, 'ar') ||
    (x.r.id < y.r.id ? -1 : x.r.id > y.r.id ? 1 : 0))
  .map((x) => x.r);
const idsHash = (hits) => crypto.createHash('sha256')
  .update(hits.map((r) => r.id).join('\n'), 'utf8').digest('hex');

check('phase 30 + 18 fields + 6 features', qb.phase === 30 && qb.fields.length === 18 && qb.features.length === 6);
check('records 30215', records.length === 30215 && qb.inventory.records === 30215);
check('root types sum', qb.inventory.rootTypes['3'] + qb.inventory.rootTypes['4'] +
  qb.inventory.rootTypes['5'] + qb.inventory.rootless === 30215);
check('gold/coverage', qb.inventory.gold.correctDistinct === 14529 &&
  qb.inventory.gold.coveredDistinct === 14544 && qb.inventory.gold.wrongDistinct === 12 &&
  qb.inventory.coveragePct === 98.53);
check('20 declared queries', qb.querySet.length === 20);
for (const q of qb.querySet) {
  const hits = run(q.tree);
  check('query count+hash: ' + q.label, hits.length === q.count && idsHash(hits) === q.idsSha256);
}
const example = run(qb.querySet[0].tree);
check('example triliteral+فاعل+motion = 11, all match',
  example.length === 11 && example.every((r) => r.root.split('-').length === 3 &&
    r.pattern === 'فاعل'));
check('hadith/inscription empty honest', qb.querySet[10].count === 0);
check('unknown root + كمبيوتر empty honest', qb.querySet[19].count === 0 &&
  !records.some((r) => norm(r.display) === norm('كمبيوتر')));
check('particles rootless', records.filter((r) => r.lexicalClass === 'particle')
  .every((r) => !r.root));
check('بكي records under ب-ك-و', records.some((r) => r.root === 'ب-ك-و') &&
  !records.some((r) => r.root === 'ب-ك-ي'));
check('وسوس alternate root present', records.some((r) => r.root === 'و-س-و-س'));
const meanings = loadMeaningsData();
const sal = meanings.meanings.find((m) => m.root === 'س-أ-ل');
check('س-أ-ل summary verbatim', !!sal && sal.summary ===
  'السؤال: طلبُ الشيءِ أو الخبر؛ سألَه عن كذا وبكذا: استخبره، وسألَه شيئًا: طلبه منه.');
const quran = read('data/quran.json');
const raw = read('data/raw/quran-text-simple.json').quran;
check('Qur’an 6236 byte-identical', Object.keys(quran.verses).length === 6236 &&
  raw.length === 6236 && raw.every((v) => quran.verses[v.chapter + ':' + v.verse] === v.text));
check('ك-ت-ب 279 / ع-ل-م 728', (quran.byRoot['ك-ت-ب'] || []).length === 279 &&
  (quran.byRoot['ع-ل-م'] || []).length === 728);
// shareable hash roundtrip (same codec contract as UI)
const enc = (tree) => Buffer.from(JSON.stringify(tree), 'utf8').toString('base64url');
const dec = (t) => JSON.parse(Buffer.from(t, 'base64url').toString('utf8'));
check('hash roundtrip all declared trees',
  qb.querySet.every((q) => JSON.stringify(dec(enc(q.tree))) === JSON.stringify(q.tree)));
let malformedRejected = false;
try { dec('%%%not-json%%%'); } catch (e) { malformedRejected = true; }
check('malformed hash rejected', malformedRejected);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const marker of ['queryBuilderView', 'queryBuilderBtn', 'function openQueryBuilder',
  'function runQueryBuilder', 'function qbValidate', 'منشئ الاستعلامات',
  "fetch('data/query-builder/index.json')", '#qb/', 'استعلام غير صالح',
  'الاستعلام فارغ', 'انسخ رابط الاستعلام']) {
  check('html marker ' + marker, html.includes(marker));
}
check('lazy: one query-builder fetch site', html.split("fetch('data/query-builder/index.json')").length === 2);
for (const swFile of ['sw.js', 'assets/sw.js']) {
  const sw = fs.readFileSync(path.join(root, swFile), 'utf8');
  check(swFile + ' v79, no precache', sw.includes('arumah-static-v149') &&
    !sw.includes('data/query-builder'));
}
console.log(`test-query-builder: ${passed}/${passed + failed}`);
process.exit(failed ? 1 : 0);
