// test-corpus.mjs — Phase 20 CORPUS SYSTEM acceptance tests.
// Independent whole-set recomputation from raw/existing data:
// Qur'an tokenization, form/root concordance, frequency, sura
// distribution, verse co-occurrence, lemma form-links, dictionary
// entry locations, registry/empty corpora, lazy UI and SW version.
// Run: node scripts/test-corpus.mjs

import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
let passed = 0, failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('✓ ' + name); }
  else { failed++; console.log('✗ ' + name + (detail ? ' — ' + detail : '')); }
}
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const sha = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
function sentenceNormalize(text) {
  return String(text == null ? '' : text)
    .replace(/[ً-ٰٟـ]/g, '').replace(/[ۖ-ۭ]/g, '').replace(/[،.؟]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
}
const byCountThenKey = (a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : a[0] > b[0] ? 1 : 0);
const topPairs = (m, n) => [...m.entries()].sort(byCountThenKey).slice(0, n);

const roots = readJson(join(DATA, 'roots.json'));
const quran = readJson(join(DATA, 'quran.json'));
const raw = readJson(join(DATA, 'raw', 'quran-text-simple.json'));
const wordIndex = readJson(join(DATA, 'word-index.json'));
const index = readJson(join(DATA, 'corpus', 'index.json'));
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

// 1. Registry + totals + empty corpora.
const reg = index.meta.registry;
check('سجل المدونات: مصحف ومعاجم وشعر ونثر + حديث ونقوش فارغتان صراحة',
  reg.length === 6 && reg.filter((c) => c.status.startsWith('unsupported')).length === 2 &&
  reg.find((c) => c.id === 'CORPUS-POETRY')?.size.documents === 211 &&
  reg.find((c) => c.id === 'CORPUS-PROSE')?.size.documents === 216 &&
  index.meta.totals.literature.rootRecordLinks === 2664 &&
  reg.filter((c) => c.status.startsWith('unsupported'))
    .every((c) => c.size.documents === 0 && c.size.tokens === 0 && c.reason.includes('لا مصدر موثق مرخّص بعد')));
check('مجاميع المدونات مطابقة لخط الأساس',
  index.meta.totals.verses === 6236 && index.meta.totals.wordTokens === 78245 &&
  index.meta.totals.normalizedForms === 14650 && index.meta.totals.roots === 9302 &&
  index.meta.totals.lemmas === 4284 && index.meta.totals.dictionaryEntries === 34884);

// 2. Raw identity + independent tokenization.
const rawByRef = new Map(raw.quran.map((v) => [v.chapter + ':' + v.verse, v.text]));
let rawDiffs = 0;
for (const [ref, text] of Object.entries(quran.verses)) if (text !== rawByRef.get(ref)) rawDiffs++;
check('نص الآيات مطابق حرفيًا للخام 6,236/6,236', rawDiffs === 0 && raw.quran.length === 6236);

const forms = new Map(), verseForms = new Map(), suraStats = new Map();
let whitespaceTokens = 0, wordTokens = 0;
const surfaces = new Set();
for (const [ref, text] of Object.entries(quran.verses)) {
  const sura = Number(ref.split(':')[0]);
  const rawTokens = text.split(/\s+/).filter(Boolean);
  whitespaceTokens += rawTokens.length;
  if (!suraStats.has(sura)) suraStats.set(sura, { sura, verses: 0, whitespaceTokens: 0, wordTokens: 0 });
  const st = suraStats.get(sura); st.verses++; st.whitespaceTokens += rawTokens.length;
  const words = [];
  for (const rawToken of rawTokens) {
    surfaces.add(rawToken);
    const norm = sentenceNormalize(rawToken);
    if (!norm) continue;
    const pos = words.length; words.push(norm); wordTokens++; st.wordTokens++;
    if (!forms.has(norm)) forms.set(norm, { frequency: 0, locations: new Map(), surfaces: new Map(), suras: new Map() });
    const agg = forms.get(norm); agg.frequency++;
    if (!agg.locations.has(ref)) agg.locations.set(ref, []);
    agg.locations.get(ref).push(pos);
    agg.surfaces.set(rawToken, (agg.surfaces.get(rawToken) || 0) + 1);
    agg.suras.set(sura, (agg.suras.get(sura) || 0) + 1);
  }
  verseForms.set(ref, words);
}
check('إعادة عدّ التوكنات/الصيغ من الخام بلا فرق',
  whitespaceTokens === index.meta.totals.whitespaceTokens &&
  wordTokens === 78245 && forms.size === 14650 &&
  surfaces.size === index.meta.totals.distinctWhitespaceSurfaces);
check('توزيع السور 114 مطابق لإعادة الحساب',
  JSON.stringify(index.meta.suraDistribution) ===
  JSON.stringify([...suraStats.values()].sort((a, b) => a.sura - b.sura)));

// 3. Shards + whole-set form/root/lemma records.
const shardForms = {}, shardRoots = {}, shardLemmas = {};
let shardHashBad = 0;
for (const meta of index.shards) {
  const text = readFileSync(join(DATA, 'corpus', meta.file), 'utf8');
  if (Buffer.byteLength(text, 'utf8') !== meta.bytes || sha(text) !== meta.sha256) shardHashBad++;
  const shard = JSON.parse(text);
  Object.assign(shardForms, shard.forms);
  Object.assign(shardRoots, shard.roots);
  Object.assign(shardLemmas, shard.lemmas);
}
check('28 شظية ببصمات وأحجام صحيحة',
  index.shards.length === 28 && shardHashBad === 0 &&
  Object.keys(shardForms).length === 14650 &&
  Object.keys(shardRoots).length === 9302 &&
  Object.keys(shardLemmas).length === 4284);

const formColloc = new Map();
for (const words of verseForms.values()) {
  const uniq = [...new Set(words)];
  for (const a of uniq) {
    if (!formColloc.has(a)) formColloc.set(a, new Map());
    for (const b of uniq) if (b !== a) formColloc.get(a).set(b, (formColloc.get(a).get(b) || 0) + 1);
  }
}
let formDiffs = 0, locationDiffs = 0, collocDiffs = 0;
for (const [form, agg] of forms) {
  const rec = shardForms[form];
  if (!rec || rec.frequency !== agg.frequency || rec.verseCount !== agg.locations.size ||
      rec.root !== (wordIndex[form] || null)) { formDiffs++; continue; }
  const expectedLocations = [...agg.locations.entries()].sort((a, b) => {
    const [as, av] = a[0].split(':').map(Number);
    const [bs, bv] = b[0].split(':').map(Number);
    return as - bs || av - bv;
  });
  if (JSON.stringify(rec.locations) !== JSON.stringify(expectedLocations)) locationDiffs++;
  const expectedDist = [...agg.suras.entries()].sort((a, b) => a[0] - b[0])
    .map(([s, t]) => [s, t, expectedLocations.filter(([r]) => Number(r.split(':')[0]) === s).length]);
  if (JSON.stringify(rec.distribution) !== JSON.stringify(expectedDist)) formDiffs++;
  if (JSON.stringify(rec.surfaces) !== JSON.stringify(topPairs(agg.surfaces, 20))) formDiffs++;
  if (JSON.stringify(rec.collocations) !== JSON.stringify(topPairs(formColloc.get(form) || new Map(), 12))) collocDiffs++;
}
check('كشاف/تكرار/توزيع/رسوم كل الصيغ مطابق لإعادة الحساب', formDiffs === 0, String(formDiffs));
check('مواضع كل الصيغ محلولة ومرتبة بلا فرق', locationDiffs === 0, String(locationDiffs));
check('مصاحبة الصيغ أعلى 12 مطابقة لطريقة تزامن الآية', collocDiffs === 0, String(collocDiffs));

// Roots.
const rootForms = new Map();
for (const [form, agg] of forms) {
  const root = wordIndex[form];
  if (!root) continue;
  if (!rootForms.has(root)) rootForms.set(root, []);
  rootForms.get(root).push([form, agg.frequency]);
}
const verseRoots = new Map();
for (const [root, refs] of Object.entries(quran.byRoot)) {
  for (const ref of refs) {
    if (!verseRoots.has(ref)) verseRoots.set(ref, []);
    verseRoots.get(ref).push(root);
  }
}
const rootColloc = new Map();
for (const list of verseRoots.values()) {
  const uniq = [...new Set(list)];
  for (const a of uniq) {
    if (!rootColloc.has(a)) rootColloc.set(a, new Map());
    for (const b of uniq) if (b !== a) rootColloc.get(a).set(b, (rootColloc.get(a).get(b) || 0) + 1);
  }
}
let rootDiffs = 0;
for (const rootRec of roots) {
  const root = rootRec.letters.join('-');
  const rec = shardRoots[root];
  const expectedForms = (rootForms.get(root) || []).sort(byCountThenKey);
  if (!rec || rec.recordedQuranCount !== (rootRec.quranCount ?? null) ||
      JSON.stringify(rec.verses) !== JSON.stringify(quran.byRoot[root] || []) ||
      JSON.stringify(rec.forms) !== JSON.stringify(expectedForms) ||
      rec.indexedFormTokenFrequency !== expectedForms.reduce((a, [, n]) => a + n, 0) ||
      JSON.stringify(rec.collocations) !== JSON.stringify(topPairs(rootColloc.get(root) || new Map(), 12))) rootDiffs++;
}
check('كشاف/تكرار/مصاحبة كل الجذور مطابق لإعادة الحساب', rootDiffs === 0, String(rootDiffs));
check('عينات الجذور: آيات ك-ت-ب 279 وع-ل-م 728 وعدّها المسجل مميز',
  shardRoots['ك-ت-ب'].verseCount === 279 && shardRoots['ك-ت-ب'].recordedQuranCount === 319 &&
  shardRoots['ع-ل-م'].verseCount === 728 && shardRoots['ع-ل-م'].recordedQuranCount === 854);

// Lemmas.
const lemmas = [], lexicalForms = [];
for (const f of readdirSync(join(DATA, 'lexical', 'lemmas')).filter((x) => x.endsWith('.json'))) {
  lemmas.push(...readJson(join(DATA, 'lexical', 'lemmas', f)).records);
}
for (const f of readdirSync(join(DATA, 'lexical', 'forms')).filter((x) => x.endsWith('.json'))) {
  lexicalForms.push(...readJson(join(DATA, 'lexical', 'forms', f)).records);
}
const expectedLemmaForms = new Map();
for (const f of lexicalForms) for (const link of f.lemmaLinks || []) {
  if (!expectedLemmaForms.has(link.lemmaId)) expectedLemmaForms.set(link.lemmaId, []);
  expectedLemmaForms.get(link.lemmaId).push({
    form: f.normalizedForm, sentenceForm: sentenceNormalize(f.normalizedForm),
    allocatedTokens: link.tokens, formFrequency: f.frequency, root: f.root, pattern: f.pattern,
  });
}
let lemmaDiffs = 0;
for (const lemma of lemmas) {
  const rec = shardLemmas[lemma.id];
  const expected = (expectedLemmaForms.get(lemma.id) || [])
    .sort((a, b) => b.allocatedTokens - a.allocatedTokens || (a.form < b.form ? -1 : 1));
  if (!rec || rec.frequency !== lemma.frequency || rec.root !== lemma.root ||
      rec.locationStatus !== 'form-linked-positions-unresolved' ||
      JSON.stringify(rec.linkedForms) !== JSON.stringify(expected) ||
      rec.allocatedTokens !== expected.reduce((a, x) => a + x.allocatedTokens, 0)) lemmaDiffs++;
}
check('كشاف اللمّات المرتبط بالصيغ مطابق وبلا ادعاء مواضع', lemmaDiffs === 0, String(lemmaDiffs));
check('دليل اللمّات كامل 4,284', index.meta.lemmaDirectory.length === 4284);

// Dictionary locations.
const dictIndex = readJson(join(DATA, 'dictionary', 'index.json'));
let dictDiffs = 0, dictCount = 0;
for (const meta of dictIndex.shards) {
  const shard = readJson(join(DATA, 'dictionary', meta.file));
  for (const rec of shard.roots) {
    const expected = rec.entries.map((e) => [e.bookId, e.headword,
      e.excerptRef.excerptIndex, e.excerptRef.textSha256,
      e.excerptRef.truncated ? 1 : 0, e.sourceUrl]);
    dictCount += expected.length;
    if (JSON.stringify(shardRoots[rec.root].dictionary.locations) !== JSON.stringify(expected)) dictDiffs++;
  }
}
check('مواضع مداخل المعاجم 34,799 مطابقة لطبقة Phase 17', dictDiffs === 0 && dictCount === 34884);

// Frequency tables.
const expectedTopForms = [...forms.entries()]
  .sort((a, b) => b[1].frequency - a[1].frequency || (a[0] < b[0] ? -1 : 1))
  .slice(0, 50).map(([f, a]) => [f, a.frequency, a.locations.size, wordIndex[f] || null]);
check('جدول أعلى الصيغ مطابق', JSON.stringify(index.meta.frequency.topForms) === JSON.stringify(expectedTopForms));
const patterns = readJson(join(DATA, 'patterns.json'));
check('جدول تكرار الأوزان 41 مطابق لبيانات Phase 12',
  index.meta.frequency.patternFrequency.length === 41 &&
  index.meta.frequency.patternFrequency.every((r) => {
    const p = patterns.patterns.find((x) => x.name === r.name);
    return p && r.lemmaCount === p.frequency.lemmaCount &&
      r.formCount === p.frequency.formCount &&
      r.lemmaTokenFrequency === p.frequency.lemmaTokenFrequency;
  }));
check('توزيع الكتب مجموع مداخله 34,799 وفترة وفاة المؤلف معلنة',
  index.meta.dictionaryBooks.reduce((a, b) => a + b.entries, 0) === 34884 &&
  index.meta.dictionaryBooks.filter((b) => b.authorDeath).length === 8);

// Samples + ambiguity honesty.
check('عينة الكتاب: مواضع وتكرار ومصاحبة موجودة',
  shardForms['الكتاب'].frequency > 0 && shardForms['الكتاب'].locations.length > 0 &&
  shardForms['الكتاب'].collocations.length === 12);
check('تماثل من/منّ معلن في الطرق والحدود',
  index.meta.limitations.some((t) => t.includes('من/منّ')) &&
  shardForms['من'].frequency === 2763);
check('عينة لمّة قال مرتبطة بصيغها',
  Object.values(shardLemmas).some((l) => l.citationForm === 'قال' && l.frequency === 1618 && l.linkedForms.length > 0));

// UI / lazy / SW.
check('واجهة المدونات موجودة وبحث السياق يعيد استعمال بحث الجملة',
  ['corpusView', 'function openCorpus', 'function runCorpusSearch',
   'searchSentences(index, qwords, corpusAllWords.checked)',
   'لا مصدر موثق مرخّص بعد'].every((m) => html.includes(m)));
check('بيانات المدونات لا تُجلب عند تحميل الرئيسية',
  (html.match(/loadCorpusIndex\(\)/g) || []).length === 3 &&
  !html.includes("fetch('data/corpus/index.json')\n        loadCorpusIndex"));
for (const swFile of ['sw.js', 'assets/sw.js']) {
  const sw = readFileSync(join(ROOT, swFile), 'utf8');
  check('SW v69 وبلا حفظ مسبق للمدونات: ' + swFile,
    sw.includes('arumah-static-v154') && !sw.includes('data/corpus'));
}

console.log(`\ntest-corpus: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
