/* Phase 28 — اختبار باحث الكلمات: إعادة حساب مستقلة من
   شظايا السجل المعجمي، فك ترميز السجلات ومطابقتها بمصدرها،
   ومجموعة استعلامات معلنة بعدّها وبصمة معرفاتها، وإيجابيات
   كاذبة صفر واكتمال بلا إسقاط. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData, meaningsSha } from './lib-meanings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) { passed++; } else { failed++; console.error('✗ ' + name); }
}
const norm = (s) => String(s == null ? '' : s).normalize('NFC')
  .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
const rootKey = (s) => norm(String(s == null ? '' : s).replace(/[-\s]/g, ''));

const data = read('data/word-finder/index.json');
const meta = data.meta;
const meanings = loadMeaningsData();
const quran = read('data/quran.json');
const raw = read('data/raw/quran-text-simple.json').quran;
const roots = read('data/roots.json');
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const meaningByRoot = {};
for (const m of meanings.meanings) meaningByRoot[m.root] = m;

/* سجلات مصدر مستقلة */
const source = [];
for (const kind of ['lemmas', 'forms']) {
  const dir = path.join(root, 'data/lexical', kind);
  for (const f of fs.readdirSync(dir).sort()) {
    for (const r of read('data/lexical/' + kind + '/' + f).records) {
      const ev = r.evidence || {};
      source.push({
        id: r.id, type: kind === 'lemmas' ? 'lemma' : 'form',
        display: r.vocalizedForm || r.citationForm || r.normalizedForm,
        normalized: r.normalizedForm, root: r.root || null, lemma: r.lemma || null,
        pattern: r.pattern || null, posCodes: r.posCodes || [],
        frequency: r.frequency == null ? null : r.frequency,
        firstVerse: ev.firstVerse || null,
        verseCount: ev.verseCount == null ? null : ev.verseCount,
        meaning: r.meaning || (r.root && meaningByRoot[r.root] ? meaningByRoot[r.root].summary : null),
        hasMeaning: !!(r.meaning || (r.root && meaningByRoot[r.root] && meaningByRoot[r.root].summary)),
        sources: r.source || [], attestation: r.attestation, lexicalClass: r.lexicalClass
      });
    }
  }
}
source.sort((a, b) =>
  (a.type < b.type ? -1 : a.type > b.type ? 1 : 0) ||
  String(a.root || '').localeCompare(String(b.root || ''), 'ar') ||
  ((b.frequency || 0) - (a.frequency || 0)) ||
  a.display.localeCompare(b.display, 'ar') ||
  (a.id < b.id ? -1 : 1));

check('phase 28', meta.phase === 28 && meta.features.length === 8);
check('declaration completeness', meta.declaration.includes('بلا إسقاط صامت'));
for (const src of meta.sources) {
  const h = src.id === 'meanings' ? meaningsSha() : crypto.createHash('sha256').update(fs.readFileSync(path.join(root, src.file))).digest('hex');
  check('source hash ' + src.file, h === src.sha256);
}
for (const marker of ['wordFinderView', 'wordFinderBtn', 'function openWordFinder',
  'function runWordFinder', 'باحث الكلمات', "fetch('data/word-finder/index.json')",
  'العدد الكلي', 'بلا إسقاط صامت', 'نتيجة فارغة صادقة']) {
  check('marker ' + marker, html.includes(marker));
}
check('SW v77 both, word-finder not precached', ['sw.js', 'assets/sw.js'].every((f) => {
  const sw = fs.readFileSync(path.join(root, f), 'utf8');
  return sw.includes('arumah-static-v148') && !sw.includes('data/word-finder');
}));
check('gold recorded', meta.inventory.gold.correctDistinct === 14529 &&
  meta.inventory.gold.coveredDistinct === 14544 &&
  meta.inventory.gold.wrongDistinct === 12 && meta.inventory.gold.wrongTokens === 27 &&
  meta.inventory.gold.particleOverrideDistinct === 0 && meta.inventory.coveragePct === 98.53);
check('inventory records', meta.inventory.records === 20913 &&
  meta.inventory.lemmas === 4284 && meta.inventory.forms === 16629 &&
  source.length === 20913 && data.records.length === 20913);

/* فك الترميز ومطابقة كل سجل بمصدره */
const d = data.dictionaries;
const decoded = data.records.map((r) => {
  const rt = r[3] >= 0 ? d.roots[r[3]] : null;
  const normalized = r[2] || norm(r[1]);
  const type = r[0] === 0 ? 'lemma' : 'form';
  return {
    id: type === 'lemma' ? 'lemma:' + rt + ':' + r[4] : 'form:' + normalized,
    type, display: r[1], normalized, root: rt, lemma: r[4],
    pattern: r[5] >= 0 ? d.patterns[r[5]] : null,
    posCodes: d.pos[r[6]] ? d.pos[r[6]].split('+') : [],
    frequency: r[7], firstVerse: r[8], verseCount: r[9],
    meaning: r[10] || (rt && d.meanings[rt] ? d.meanings[rt][0] : null),
    sources: d.sources[r[11]] ? d.sources[r[11]].split('+') : [],
    attestation: d.attestations[r[12]], lexicalClass: d.classes[r[13]]
  };
});
let recordDiffs = 0;
for (let i = 0; i < source.length; i++) {
  const a = source[i], b = decoded[i];
  if (a.id !== b.id || a.type !== b.type || a.display !== b.display ||
      a.normalized !== b.normalized || a.root !== b.root || a.lemma !== b.lemma ||
      a.pattern !== b.pattern || JSON.stringify(a.posCodes) !== JSON.stringify(b.posCodes) ||
      a.frequency !== b.frequency || a.firstVerse !== b.firstVerse ||
      a.verseCount !== b.verseCount || a.meaning !== b.meaning ||
      JSON.stringify(a.sources) !== JSON.stringify(b.sources) ||
      a.attestation !== b.attestation || a.lexicalClass !== b.lexicalClass) recordDiffs++;
}
check('decoded records match source whole-set', recordDiffs === 0);
check('no invented records (ids unique + resolved)',
  new Set(decoded.map((r) => r.id)).size === decoded.length &&
  decoded.every((r) => source.some((s) => s.id === r.id)));

/* مجموعة الاستعلامات: إعادة حساب مستقلة */
function freqBand(f) {
  if (f == null) return 'unrecorded';
  if (f === 0) return 'zero';
  if (f === 1) return '1';
  if (f <= 5) return '2-5';
  if (f <= 20) return '6-20';
  if (f <= 100) return '21-100';
  return '101+';
}
function matches(r, c) {
  if (c.type && r.type !== c.type) return false;
  if (c.root && rootKey(r.root) !== rootKey(c.root)) return false;
  if (c.pattern === '__none__' ? r.pattern : (c.pattern && r.pattern !== c.pattern)) return false;
  if (c.pos === '__none__' ? r.posCodes.length : (c.pos && !r.posCodes.includes(c.pos))) return false;
  if (c.lexicalClass && r.lexicalClass !== c.lexicalClass) return false;
  if (c.freqBand && freqBand(r.frequency) !== c.freqBand) return false;
  if (c.verse === 'has' && !r.firstVerse) return false;
  if (c.verse === 'none' && r.firstVerse) return false;
  if (c.meaning === 'has' && !r.hasMeaning) return false;
  if (c.meaning === 'none' && r.hasMeaning) return false;
  if (c.starts && !r.normalized.startsWith(norm(c.starts))) return false;
  if (c.ends && !r.normalized.endsWith(norm(c.ends))) return false;
  if (c.contains && !r.normalized.includes(norm(c.contains))) return false;
  if (c.minLen && [...r.normalized].length < c.minLen) return false;
  if (c.maxLen && [...r.normalized].length > c.maxLen) return false;
  return true;
}
let queryDiffs = 0, falsePositives = 0;
for (const q of meta.querySet) {
  const hits = source.filter((r) => matches(r, q.criteria));
  const hash = crypto.createHash('sha256').update(hits.map((r) => r.id).join('\n')).digest('hex');
  if (hits.length !== q.count || hash !== q.idsSha256) queryDiffs++;
  for (const h of hits) if (!matches(h, q.criteria)) falsePositives++;
}
check('query set 24 counts + id hashes exact', meta.querySet.length === 24 && queryDiffs === 0);
check('false positives zero', falsePositives === 0);
check('empty queries honest zero',
  meta.querySet.find((q) => q.id === 'empty-root').count === 0 &&
  meta.querySet.find((q) => q.id === 'empty-combo').count === 0);
check('root ktb count', meta.querySet.find((q) => q.id === 'root-ktb').count === 53);

/* ضوابط */
const kitab = decoded.find((r) => r.normalized === 'كتاب');
check('control kitab recorded root', !!kitab && kitab.root === 'ك-ت-ب');
const yabkun = decoded.find((r) => r.normalized === 'يبكون');
check('control yabkun root ba-ka-wa', !!yabkun && yabkun.root === 'ب-ك-و' &&
  roots.find((r) => r.root === 'بكو').variants[0].form === 'ب-ك-ي');
check('control computer absent not invented',
  !decoded.some((r) => r.normalized === 'كمبيوتر'));
check('control particles rootless',
  decoded.filter((r) => r.lexicalClass === 'particle').every((r) => !r.root));
const sal = meanings.meanings.find((x) => x.root === 'س-أ-ل');
check('control sal summary untouched', !!sal &&
  sal.summary === 'السؤال: طلبُ الشيءِ أو الخبر؛ سألَه عن كذا وبكذا: استخبره، وسألَه شيئًا: طلبه منه.' &&
  d.meanings['س-أ-ل'][0] === sal.summary);
const rawMap = {};
for (const v of raw) rawMap[v.chapter + ':' + v.verse] = v.text;
let identical = 0;
for (const ref of Object.keys(quran.verses)) if (quran.verses[ref] === rawMap[ref]) identical++;
check('quran byte-identical 6236', identical === 6236 &&
  Object.keys(quran.verses).length === 6236);
check('ktb/alm links', (quran.byRoot['ك-ت-ب'] || []).length === 279 &&
  (quran.byRoot['ع-ل-م'] || []).length === 728);
check('roots 9302', roots.length === 9302 && meta.inventory.roots === 9302);
check('firstVerse all resolve',
  decoded.filter((r) => r.firstVerse).every((r) => r.firstVerse in quran.verses));

console.log(`test-word-finder: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
