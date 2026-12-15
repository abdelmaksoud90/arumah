/* Phase 29 — اختبار البحث المتقدم: إعادة حساب مستقلة من
   الجذور والسجل المعجمي وطبقات المعاجم والأدلة والدلالة
   والتطور، فك ترميز السجلات والشرائح ومطابقتها بمصدرها،
   ومجموعة استعلامات معلنة بعدّها وبصمة معرفاتها المرتبة،
   وإيجابيات كاذبة صفر وإسقاط صفر وترتيب حتمي. */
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
const stripMarks = (s) => String(s == null ? '' : s).normalize('NFC')
  .replace(/[ً-ٰٟـۖ-ۭ]/g, '').trim();
const norm = (s) => stripMarks(s)
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
const rootKey = (s) => norm(String(s == null ? '' : s).replace(/[-\s]/g, ''));
const tokens = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);

const data = read('data/advanced-search/index.json');
const meta = data.meta;
const roots = read('data/roots.json');
const meanings = loadMeaningsData();
const quran = read('data/quran.json');
const raw = read('data/raw/quran-text-simple.json').quran;
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const meaningByRoot = {};
for (const m of meanings.meanings) meaningByRoot[m.root] = m;

function loadLayer(layer) {
  const idx = read('data/' + layer + '/index.json');
  const byRoot = {};
  for (const sh of idx.shards) {
    for (const r of read('data/' + layer + '/' + sh.file).roots) byRoot[r.root] = r;
  }
  return byRoot;
}
const semanticByRoot = loadLayer('semantic');
const evolutionByRoot = loadLayer('evolution');
const dictionaryByRoot = loadLayer('dictionary');
const evidenceByRoot = loadLayer('evidence');
const PERIOD_IDS = data.dictionaries.periods.map((p) => p[0]);
function periodIdsFor(rootName) {
  const out = new Set();
  const ev = evolutionByRoot[rootName];
  if (!ev) return [];
  for (const e of ev.entries) {
    if (['quran-attestation', 'lemma-contextual-sense', 'quran-occurrence-unlinked'].includes(e.k)) out.add('quran-text');
    else if (e.k === 'dictionary-attestation') {
      out.add(e.d && e.d.y === 1066 ? 'dict-1066' : e.d && e.d.y === 1311 ? 'dict-1311' :
        e.d && e.d.y === 1790 ? 'dict-1790' : 'dict-undated');
    } else if (e.p && e.p.includes('قبل الإسلام')) out.add('proposed-pre-islam');
    else if (e.p && e.p.includes('العصر الوسيط')) out.add('proposed-medieval');
    else if (e.p && e.p.includes('العصر الحديث')) out.add('proposed-modern');
    else if (e.p && e.p.includes('المعاصر')) out.add('proposed-contemporary');
    else if (e.d && e.d.y === 1066) out.add('dict-1066');
    else if (e.d && e.d.y === 1311) out.add('dict-1311');
    else if (e.d && e.d.y === 1790) out.add('dict-1790');
    else out.add('undated-other');
  }
  return PERIOD_IDS.filter((id) => out.has(id));
}
const rootAttrs = {};
for (const r of roots) {
  const hyphen = r.letters.join('-');
  const dict = dictionaryByRoot[hyphen];
  const ev = evidenceByRoot[hyphen];
  const sem = semanticByRoot[hyphen];
  const meaning = meaningByRoot[hyphen] || null;
  const sources = new Set();
  if (dict && dict.entries.length) sources.add('SRC-LEXICON-DATASET-HF');
  if (ev) for (const e of ev.evidence) for (const s of e.provenance || []) sources.add(s);
  if (meaning) sources.add('SRC-PROJECT-MEANING-SUMMARIES');
  if (r.tier === 'verified') sources.add('SRC-PROJECT-VERIFIED');
  rootAttrs[hyphen] = {
    meaning: meaning ? meaning.summary : (r.gloss || null),
    meaningBook: meaning ? meaning.book : (r.gloss ? 'موجز مشروع للجذر الموثّق' : null),
    meaningStatus: meaning ? 'documented-summary' : (r.gloss ? 'project-gloss' : null),
    books: dict ? dict.completeness.booksPresent.slice() : [],
    evidenceCounts: ev ? ev.counts : { quran: 0, dictionary: 0, hadith: 0, poetry: 0, prose: 0, inscription: 0 },
    fields: sem ? [...new Set(sem.fields.map((f) => f.field))] : [],
    periods: periodIdsFor(hyphen),
    sources: [...sources].sort(),
    verseLinks: (quran.byRoot[hyphen] || []).length,
    firstVerse: (quran.byRoot[hyphen] || [])[0] || null
  };
}
const source = [];
for (const r of roots) {
  const hyphen = r.letters.join('-');
  const a = rootAttrs[hyphen];
  source.push({ id: 'root:' + hyphen, type: 'root', display: hyphen, normalized: rootKey(hyphen),
    root: hyphen, lemma: null, pattern: null, posCodes: [], frequency: a.verseLinks,
    firstVerse: a.firstVerse, verseCount: a.verseLinks, meaning: a.meaning,
    meaningBook: a.meaningBook, meaningStatus: a.meaningStatus, sources: [...new Set(['SRC-PROJECT-ORIGINAL', ...a.sources])],
    attestation: r.tier, lexicalClass: 'root' });
}
for (const kind of ['lemmas', 'forms']) {
  const dir = path.join(root, 'data/lexical', kind);
  for (const f of fs.readdirSync(dir).sort()) {
    for (const r of read('data/lexical/' + kind + '/' + f).records) {
      const ev = r.evidence || {};
      const a = r.root ? rootAttrs[r.root] : null;
      source.push({ id: r.id, type: kind === 'lemmas' ? 'lemma' : 'form',
        display: r.vocalizedForm || r.citationForm || r.normalizedForm,
        normalized: r.normalizedForm, root: r.root || null, lemma: r.lemma || null,
        pattern: r.pattern || null, posCodes: r.posCodes || [],
        frequency: r.frequency == null ? null : r.frequency,
        firstVerse: ev.firstVerse || null,
        verseCount: ev.verseCount == null ? null : ev.verseCount,
        meaning: r.meaning || (a ? a.meaning : null),
        meaningBook: r.meaning ? 'معنى لمّة مسجل' : (a ? a.meaningBook : null),
        meaningStatus: r.meaning ? 'lemma-meaning-recorded' : (a ? a.meaningStatus : null),
        sources: r.source || [], attestation: r.attestation, lexicalClass: r.lexicalClass });
    }
  }
}
const TYPE_ORDER = { root: 0, lemma: 1, form: 2 };
source.sort((a, b) => TYPE_ORDER[a.type] - TYPE_ORDER[b.type] ||
  String(a.root || '').localeCompare(String(b.root || ''), 'ar') ||
  ((b.frequency || 0) - (a.frequency || 0)) ||
  a.display.localeCompare(b.display, 'ar') || (a.id < b.id ? -1 : 1));

check('phase 29', meta.phase === 29 && meta.features.length === 12);
check('declaration completeness', meta.declaration.includes('بلا إسقاط صامت'));
check('ranking declared', meta.ranking.includes('درجة مطابقة'));
for (const src of meta.sources) {
  const h = crypto.createHash('sha256').update(fs.readFileSync(path.join(root, src.file))).digest('hex');
  check('source hash ' + src.file, h === src.sha256);
}
for (const marker of ['advancedSearchView', 'advancedSearchBtn', 'function openAdvancedSearch',
  'function runAdvancedSearch', 'البحث المتقدم', "fetch('data/advanced-search/index.json')",
  'العدد الكلي', 'بلا إسقاط صامت', 'نتيجة فارغة صادقة', 'نمط المطابقة']) {
  check('marker ' + marker, html.includes(marker));
}
check('SW v79 both, advanced-search not precached', ['sw.js', 'assets/sw.js'].every((f) => {
  const sw = fs.readFileSync(path.join(root, f), 'utf8');
  return sw.includes('arumah-static-v144') && !sw.includes('data/advanced-search');
}));
check('gold recorded', meta.inventory.gold.correctDistinct === 14529 &&
  meta.inventory.gold.coveredDistinct === 14544 &&
  meta.inventory.gold.wrongDistinct === 12 && meta.inventory.gold.wrongTokens === 27 &&
  meta.inventory.gold.particleOverrideDistinct === 0 && meta.inventory.coveragePct === 98.53);
check('inventory records', meta.inventory.records === 30215 &&
  meta.inventory.roots === 9302 && meta.inventory.lemmas === 4284 &&
  meta.inventory.forms === 16629 && source.length === 30215);

/* فك الشرائح ومطابقة كل سجل وخصائص جذر بمصدره */
const d = data.dictionaries;
let encoded = [];
const decodedAttrs = {};
for (const sh of data.shards) {
  const shard = read('data/advanced-search/' + sh.file);
  check('shard counts ' + sh.file, shard.records.length === sh.records &&
    Object.keys(shard.rootAttrs).length === sh.roots);
  encoded = encoded.concat(shard.records);
  Object.assign(decodedAttrs, shard.rootAttrs);
}
const decoded = encoded.map((r) => {
  const rt = r[3] >= 0 ? d.roots[r[3]] : null;
  const normalized = r[2] || norm(r[1]);
  const type = r[0] === 0 ? 'root' : (r[0] === 1 ? 'lemma' : 'form');
  return { id: type === 'root' ? 'root:' + rt :
      (type === 'lemma' ? 'lemma:' + rt + ':' + r[4] : 'form:' + normalized),
    type, display: r[1], normalized, root: rt, lemma: r[4],
    pattern: r[5] >= 0 ? d.patterns[r[5]] : null,
    posCodes: d.pos[r[6]] ? d.pos[r[6]].split('+') : [],
    frequency: r[7], firstVerse: r[8], verseCount: r[9], meaning: r[10],
    meaningBook: r[11], meaningStatus: r[12],
    sources: d.sources[r[13]] ? d.sources[r[13]].split('+') : [],
    attestation: d.attestations[r[14]], lexicalClass: d.classes[r[15]] };
});
let recordDiffs = 0;
for (let i = 0; i < source.length; i++) {
  const a = source[i], b = decoded[i];
  if (!b || a.id !== b.id || a.type !== b.type || a.display !== b.display ||
      a.normalized !== b.normalized || a.root !== b.root || a.lemma !== b.lemma ||
      a.pattern !== b.pattern || JSON.stringify(a.posCodes) !== JSON.stringify(b.posCodes) ||
      a.frequency !== b.frequency || a.firstVerse !== b.firstVerse ||
      a.verseCount !== b.verseCount || a.meaning !== b.meaning ||
      a.meaningBook !== b.meaningBook || a.meaningStatus !== b.meaningStatus ||
      JSON.stringify(a.sources) !== JSON.stringify(b.sources) ||
      a.attestation !== b.attestation || a.lexicalClass !== b.lexicalClass) recordDiffs++;
}
check('decoded records match source whole-set', recordDiffs === 0 && decoded.length === 30215);
check('no invented records (ids unique + resolved)',
  new Set(decoded.map((r) => r.id)).size === decoded.length &&
  decoded.every((r) => source.some((s) => s.id === r.id)));
let attrDiffs = 0;
for (const hyphen of Object.keys(rootAttrs)) {
  const a = rootAttrs[hyphen], b = decodedAttrs[hyphen];
  if (!b || JSON.stringify(a.books) !== JSON.stringify(b[0].map((i) => d.books[i][0])) ||
      JSON.stringify(d.evidenceTypes.map(([id]) => a.evidenceCounts[id] || 0)) !== JSON.stringify(b[1]) ||
      JSON.stringify(a.fields) !== JSON.stringify(b[2].map((i) => d.fields[i][0])) ||
      JSON.stringify(a.periods) !== JSON.stringify(b[3].map((i) => d.periods[i][0])) ||
      JSON.stringify(a.sources) !== JSON.stringify(b[4])) attrDiffs++;
}
check('root attrs match source whole-set', attrDiffs === 0 &&
  Object.keys(decodedAttrs).length === 9302);

/* مجموعة الاستعلامات: إعادة حساب مستقلة بالترتيب */
function freqBand(f) {
  if (f == null) return 'unrecorded';
  if (f === 0) return 'zero';
  if (f === 1) return '1';
  if (f <= 5) return '2-5';
  if (f <= 20) return '6-20';
  if (f <= 100) return '21-100';
  return '101+';
}
function lev(a, b) {
  const x = [...a], y = [...b];
  let prev = y.map((_, j) => j + 1); prev.unshift(0);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length];
}
function fieldValues(r, scope) {
  const a = r.root ? rootAttrs[r.root] : null;
  const all = {
    root: [r.root, r.root ? r.root.replace(/-/g, '') : null],
    word: [r.display, r.normalized], lemma: [r.lemma],
    meaning: [r.meaning, r.meaningBook], pattern: [r.pattern],
    source: r.sources.concat(a ? a.sources : []),
    dictionary: a ? a.books.map((id) => d.books.find((b) => b[0] === id)[1]).concat(a.books) : [],
    evidence: a ? d.evidenceTypes.filter(([id]) => (a.evidenceCounts[id] || 0) > 0).map((x) => x[1]) : [],
    context: [r.firstVerse, r.firstVerse ? quran.verses[r.firstVerse] : null]
  };
  return (scope && scope !== 'all' ? all[scope] : Object.values(all).flat()).filter(Boolean);
}
function matchScore(r, c) {
  if (!c.query) return 0;
  const q = String(c.query).trim();
  let best = -1;
  for (const v of fieldValues(r, c.scope || 'all')) {
    const raw = String(v).normalize('NFC'), qRaw = q.normalize('NFC');
    let score = -1;
    if (c.mode === 'exact') {
      if (raw === qRaw || rootKey(raw) === rootKey(q)) score = 100;
    } else if (c.mode === 'diacritics') {
      if (raw.includes(qRaw)) score = raw === qRaw ? 100 : (raw.startsWith(qRaw) ? 80 : 60);
    } else if (c.mode === 'unvocalized') {
      const a = stripMarks(raw), b = stripMarks(q);
      if (b && a.includes(b)) score = a === b ? 100 : (a.startsWith(b) ? 80 : 60);
    } else if (c.mode === 'normalized') {
      const aT = tokens(raw), qT = tokens(q);
      if (qT.length && qT.every((t) => aT.includes(t))) score = norm(raw) === norm(q) ? 100 : 70;
    } else if (c.mode === 'fuzzy') {
      const qn = norm(q), limit = [...qn].length >= 8 ? 2 : 1;
      if ([...qn].length >= 4) {
        for (const t of tokens(raw).concat([norm(raw).replace(/\s+/g, '')])) {
          const dist = lev(qn, t);
          if (dist <= limit) score = Math.max(score, dist === 0 ? 100 : 40);
        }
      }
    } else {
      const a = norm(raw), b = norm(q);
      if (b && a.includes(b)) score = a === b ? 100 : (a.startsWith(b) ? 80 : 60);
    }
    if (score > best) best = score;
  }
  return best;
}
function matches(r, c) {
  const a = r.root ? rootAttrs[r.root] : null;
  if (c.type && r.type !== c.type) return false;
  if (c.root && rootKey(r.root) !== rootKey(c.root)) return false;
  if (c.pattern === '__none__' ? r.pattern : (c.pattern && r.pattern !== c.pattern)) return false;
  if (c.pos === '__none__' ? r.posCodes.length : (c.pos && !r.posCodes.includes(c.pos))) return false;
  if (c.lexicalClass && r.lexicalClass !== c.lexicalClass) return false;
  if (c.freqBand && freqBand(r.frequency) !== c.freqBand) return false;
  if (c.minFreq != null && c.minFreq !== '' && (r.frequency == null || r.frequency < c.minFreq)) return false;
  if (c.maxFreq != null && c.maxFreq !== '' && (r.frequency == null || r.frequency > c.maxFreq)) return false;
  if (c.verse === 'has' && !r.firstVerse) return false;
  if (c.verse === 'none' && r.firstVerse) return false;
  if (c.verseRef && r.firstVerse !== c.verseRef) return false;
  if (c.meaning === 'has' && !r.meaning) return false;
  if (c.meaning === 'none' && r.meaning) return false;
  if (c.source && !r.sources.concat(a ? a.sources : []).includes(c.source)) return false;
  if (c.dictionary && !(a && a.books.includes(c.dictionary))) return false;
  if (c.evidence && !(a && (a.evidenceCounts[c.evidence] || 0) > 0)) return false;
  if (c.field && !(a && a.fields.includes(c.field))) return false;
  if (c.period && !(a && a.periods.includes(c.period))) return false;
  return matchScore(r, c) >= 0;
}
function rank(hits, c) {
  return hits.map((r) => ({ r, score: matchScore(r, c) })).sort((x, y) =>
    y.score - x.score || ((y.r.frequency || 0) - (x.r.frequency || 0)) ||
    TYPE_ORDER[x.r.type] - TYPE_ORDER[y.r.type] ||
    x.r.display.localeCompare(y.r.display, 'ar') || (x.r.id < y.r.id ? -1 : 1))
    .map((x) => x.r);
}
let queryDiffs = 0, falsePositives = 0, dropped = 0;
for (const q of meta.querySet) {
  const expected = rank(source.filter((r) => matches(r, q.criteria)), q.criteria);
  const actual = rank(decoded.filter((r) => matches(r, q.criteria)), q.criteria);
  const hash = crypto.createHash('sha256').update(expected.map((r) => r.id).join('\n')).digest('hex');
  if (expected.length !== q.count || hash !== q.idsSha256 ||
      JSON.stringify(expected.map((r) => r.id)) !== JSON.stringify(actual.map((r) => r.id))) queryDiffs++;
  for (const h of actual) if (!matches(h, q.criteria)) falsePositives++;
  const actualIds = new Set(actual.map((r) => r.id));
  for (const e of expected) if (!actualIds.has(e.id)) dropped++;
}
check('query set 26 counts + ordered id hashes exact', meta.querySet.length === 26 && queryDiffs === 0);
check('false positives zero', falsePositives === 0);
check('dropped zero', dropped === 0);
check('empty queries honest zero',
  meta.querySet.find((q) => q.id === 'evidence-hadith-empty').count === 0 &&
  meta.querySet.find((q) => q.id === 'empty-root').count === 0 &&
  meta.querySet.find((q) => q.id === 'empty-combo').count === 0 &&
  meta.querySet.find((q) => q.id === 'empty-fuzzy').count === 0);
check('root ktb count', meta.querySet.find((q) => q.id === 'root-ktb').count === 54);

/* ضوابط */
const kitab = decoded.find((r) => r.id === 'lemma:ك-ت-ب:كتاب');
check('control kitab recorded root', !!kitab && kitab.root === 'ك-ت-ب');
const yabkun = decoded.find((r) => r.normalized === 'يبكون');
check('control yabkun root ba-ka-wa', !!yabkun && yabkun.root === 'ب-ك-و' &&
  roots.find((r) => r.root === 'بكو').variants[0].form === 'ب-ك-ي');
check('control computer absent not invented',
  !decoded.some((r) => r.normalized === 'كمبيوتر'));
check('control particles rootless',
  decoded.filter((r) => r.lexicalClass === 'particle').every((r) => !r.root));
const sal = meanings.meanings.find((x) => x.root === 'س-أ-ل');
const salRecord = decoded.find((r) => r.id === 'root:س-أ-ل');
check('control sal summary untouched', !!sal && !!salRecord &&
  sal.summary === 'السؤال: طلبُ الشيءِ أو الخبر؛ سألَه عن كذا وبكذا: استخبره، وسألَه شيئًا: طلبه منه.' &&
  salRecord.meaning === sal.summary);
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
check('every record sourced', decoded.every((r) => r.sources.length > 0));

console.log(`test-advanced-search: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
