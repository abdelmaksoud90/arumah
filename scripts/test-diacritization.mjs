/* Phase 25 — اختبار التشكيل: إعادة حساب مستقلة من الآيات
   والسجل المعجمي وأمثلة الأوزان، وحلّ كل مرشح إلى مصدره. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) { passed++; } else { failed++; console.error('✗ ' + name); }
}
function analyzerNormalize(text) {
  return String(text == null ? '' : text)
    .normalize('NFC')
    .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}
function isWaqfOnly(text) {
  return !String(text || '').replace(/[ً-ٰٟـ]/g, '').replace(/[ۖ-ۭ]/g, '')
    .replace(/[،.؟]/g, '').trim();
}

const idx = read('data/diacritization/index.json');
const meta = idx.meta;
const quran = read('data/quran.json');
const wordIndex = read('data/word-index.json');
const patterns = read('data/patterns.json');

/* إعادة حساب المدوّنة مستقلًا */
const expect = new Map(); /* key -> Map form -> {freq, firstVerse} */
let corpusTokens = 0;
const surfaces = new Set();
for (const [ref, text] of Object.entries(quran.verses)) {
  for (const tok of String(text).split(/\s+/).filter(Boolean)) {
    if (isWaqfOnly(tok)) continue;
    corpusTokens++;
    surfaces.add(tok);
    const key = analyzerNormalize(tok);
    if (!expect.has(key)) expect.set(key, new Map());
    const m = expect.get(key);
    if (!m.has(tok)) m.set(tok, { freq: 0, firstVerse: ref });
    m.get(tok).freq++;
  }
}
check('corpus tokens 78245', corpusTokens === 78245 && meta.inventory.corpusTokens === 78245);
check('surfaces 17619', surfaces.size === 17619 && meta.inventory.surfaceSpellings === 17619);
check('verses 6236', Object.keys(quran.verses).length === 6236);

/* قراءة كل الشظايا */
const shardKeys = new Map();
let shardCandidates = 0, keyMismatch = 0, badFreq = 0, badVerse = 0, unsourced = 0;
for (const s of meta.shards) {
  const body = fs.readFileSync(path.join(root, 'data/diacritization', s.file), 'utf8');
  check('shard hash ' + s.file,
    crypto.createHash('sha256').update(body).digest('hex') === s.sha256);
  const data = JSON.parse(body);
  check('shard count ' + s.file, data.count === s.keys &&
    Object.keys(data.records).length === s.keys);
  for (const [key, rec] of Object.entries(data.records)) {
    shardKeys.set(key, rec);
    if (key[0] !== s.letter) keyMismatch++;
    for (const c of rec.candidates) {
      shardCandidates++;
      if (analyzerNormalize(c.form) !== key) keyMismatch++;
      if (!c.sources || !c.sources.length) unsourced++;
      if (c.sources.includes('quran-corpus')) {
        const e = expect.get(key) && expect.get(key).get(c.form);
        if (!e || e.freq !== c.freq || e.firstVerse !== c.firstVerse) badFreq++;
        const verseToks = String(quran.verses[c.firstVerse] || '').split(/\s+/);
        if (!verseToks.includes(c.form)) badVerse++;
      }
    }
  }
}
check('keys 14691', shardKeys.size === 14691 && meta.inventory.keys === 14691);
check('candidates 17677', shardCandidates === 17677 && meta.inventory.candidates === 17677);
check('key mismatch 0', keyMismatch === 0);
check('corpus freq/firstVerse exact', badFreq === 0);
check('candidate form in first verse verbatim', badVerse === 0);
check('unsourced 0', unsourced === 0);

/* كل رسم مدوّنة حاضر مرشحًا */
let missingSurface = 0;
for (const [key, m] of expect) {
  const rec = shardKeys.get(key);
  if (!rec) { missingSurface++; continue; }
  const forms = new Set(rec.candidates.map((c) => c.form));
  for (const form of m.keys()) if (!forms.has(form)) missingSurface++;
}
check('all corpus surfaces present', missingSurface === 0);

/* اليدوي: كل مثال وزن حاضر بمصدره */
let handExamples = 0, handMissing = 0, handOnly = 0;
for (const p of patterns.patterns) {
  for (const v of p.variants || []) {
    for (const ex of v.examples || []) {
      handExamples++;
      const rec = shardKeys.get(analyzerNormalize(ex.word));
      const c = rec && rec.candidates.find((x) => x.form === ex.word);
      if (!c || !c.sources.includes('hand-pattern') || c.root !== ex.root) handMissing++;
    }
  }
}
for (const rec of shardKeys.values()) {
  for (const c of rec.candidates) {
    if (c.sources.length === 1 && c.sources[0] === 'hand-pattern') handOnly++;
  }
}
check('hand examples present', handMissing === 0 && handExamples === meta.inventory.handExamples);
check('hand-only 58', handOnly === 58 && meta.inventory.handOnlyCandidates === 58);

/* الالتباس والدقة معاد حسابهما */
const amb = new Map();
let majority = 0, uniqueTokens = 0;
for (const rec of shardKeys.values()) {
  const toks = rec.candidates.reduce((s, c) => s + (c.freq || 0), 0);
  majority += Math.max(...rec.candidates.map((c) => c.freq || 0));
  if (rec.candidates.length === 1) uniqueTokens += toks;
  if (!amb.has(rec.candidates.length)) amb.set(rec.candidates.length, { keys: 0, tokens: 0 });
  const a = amb.get(rec.candidates.length);
  a.keys++; a.tokens += toks;
}
const ambOk = meta.ambiguity.every((r) => {
  const a = amb.get(r.candidates);
  return a && a.keys === r.keys && a.tokens === r.tokens;
}) && amb.size === meta.ambiguity.length;
check('ambiguity distribution exact', ambOk);
check('majority accuracy exact', majority === meta.accuracy.majorityTokens &&
  Math.round((majority / corpusTokens) * 10000) / 100 === meta.accuracy.majorityPct);
check('unique tokens exact', uniqueTokens === meta.accuracy.uniqueKeyTokens);

/* التغطية */
let wiCovered = 0;
for (const k of Object.keys(wordIndex)) if (shardKeys.has(k)) wiCovered++;
check('word-index coverage', wiCovered === meta.coverage.wordIndexCovered &&
  Object.keys(wordIndex).length === meta.coverage.wordIndexKeys);

/* عينات وضوابط — الصيغ مأخوذة من البيانات لا مكتوبة يدويًا */
const kitab = shardKeys.get(analyzerNormalize('كتاب'));
check('كتاب candidates recorded', !!kitab && kitab.candidates.length >= 2 &&
  kitab.candidates.some((c) => c.sources.includes('hand-pattern')));
check('كمبيوتر غير مسجل', !shardKeys.has(analyzerNormalize('كمبيوتر')));
const mana = shardKeys.get(analyzerNormalize('منا'));
check('منا key recorded with candidates', !!mana && mana.candidates.length >= 1);
const baki = shardKeys.get(analyzerNormalize('يبكون'));
check('يبكون recorded', !!baki && baki.candidates.some((c) => c.sources.includes('quran-corpus')));
check('generated unsupported declared',
  meta.features.find((f) => f.id === 'generated-vocalization').status === 'unsupported');
check('context partial declared',
  meta.features.find((f) => f.id === 'context-disambiguation').status === 'partial');

/* الواجهة وSW */
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
check('UI markers', ['diacView', 'diacBtn', 'function openDiac', 'function runDiac',
  "fetch('data/diacritization/index.json')", 'غير المسجل يبقى «غير مسجل» بلا تخمين']
  .every((m) => html.includes(m)));
check('SW v77 both, diacritization not precached', ['sw.js', 'assets/sw.js'].every((f) => {
  const sw = fs.readFileSync(path.join(root, f), 'utf8');
  return sw.includes('arumah-static-v129') && !sw.includes('data/diacritization');
}));
check('homepage does not fetch shards eagerly',
  !html.includes("loadDiacShard('") && html.includes('diacShardCache'));

console.log(`test-diacritization: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
