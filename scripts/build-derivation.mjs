// build-derivation.mjs — نظام الاشتقاق Phase 14
// (data/derivation/<حرف-الجذر-الأول>.json + index.json)
//
// يبني شجرة اشتقاق لكل جذر من البيانات المصدَّرة الموجودة فقط:
// الجذر ← الوزن ← اللمّة ← الصيغة ← التصريف/الشاهد.
// - اللمّات والصيغ وروابطها من سجلات Phase 9 المعجمية حرفيًا؛
//   الصيغة متعددة اللمّات تبقى بكل روابطها (غموض محفوظ)،
//   والصيغة ذات الجذر بلا رابط لمّة تبقى فرعًا مباشرًا صريحًا.
// - معنى الجذر من data/meanings/index.json (607) أو gloss/senses
//   الجذور العشرة الموثّقة بإيد؛ معنى اللمّة حيث سُجّل فقط (60).
//   لا تغيّر دلالي مخترع: يُعرض المعنيان المسجلان أو «غير مسجل».
// - الصيغ المولّدة (Phase 13) ليست في هذه البيانات إطلاقًا؛
//   تُولَّد في الواجهة عند الطلب موسومة «غير مثبتة» ولا تُحسب.
// - الشظية بحرف الجذر الأول تُجلب كسولًا عند فتح صفحة الجذر
//   أو مسار كلمة منه، فلا تُحمَّل القاعدة كلها لجذر واحد.
//
// التشغيل: node scripts/build-derivation.mjs
// يُستدعى بعد build-lexical + build-meanings.

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const dataDir = join(projectRoot, 'data');
const outDir = join(dataDir, 'derivation');

function readJson(path) { return JSON.parse(readFileSync(path, 'utf8')); }
function fail(msg) { console.error('خطأ: ' + msg); process.exit(1); }

const roots = readJson(join(dataDir, 'roots.json'));
const meanings = loadMeaningsData().meanings || [];
const meaningByRoot = new Map(meanings.map((m) => [m.root, m]));

function readLexical(kind) {
  const dir = join(dataDir, 'lexical', kind);
  const records = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const shard = readJson(join(dir, file));
    if (!Array.isArray(shard.records)) fail('شظية معجمية بلا records: ' + kind + '/' + file);
    records.push(...shard.records);
  }
  return records;
}
const lemmas = readLexical('lemmas');
const forms = readLexical('forms');

const rootSet = new Set(roots.map((r) => (r.letters || []).join('-')));
const lemmaById = new Map(lemmas.map((l) => [l.id, l]));

// فحص سلامة الروابط قبل البناء: لا رابط لمّة مكسور ولا جذر غريب.
for (const l of lemmas) {
  if (!rootSet.has(l.root)) fail('لمّة بجذر غير موجود: ' + l.id + ' / ' + l.root);
  if (!l.source || !l.source.length) fail('لمّة بلا مصدر: ' + l.id);
}
let lemmaLinkCount = 0;
for (const f of forms) {
  if (f.root && !rootSet.has(f.root)) fail('صيغة بجذر غير موجود: ' + f.id + ' / ' + f.root);
  for (const link of f.lemmaLinks || []) {
    lemmaLinkCount++;
    if (!lemmaById.has(link.lemmaId)) fail('رابط لمّة مكسور: ' + f.id + ' ← ' + link.lemmaId);
  }
}

function compactLemma(l) {
  return {
    id: l.id,
    root: l.root,
    lemma: l.lemma,
    citationForm: l.citationForm || l.lemma,
    vocalizedForm: l.vocalizedForm || null,
    pattern: l.pattern || null,
    posCodes: l.posCodes || [],
    posLegacy: l.posLegacy || null,
    meaning: l.meaning || null,
    frequency: l.frequency != null ? l.frequency : null,
    firstVerse: l.evidence && l.evidence.firstVerse ? l.evidence.firstVerse : null,
    source: l.source || [],
    attestation: l.attestation || null,
    verificationStatus: l.verification && l.verification.status ? l.verification.status : null,
  };
}
function compactForm(f) {
  return {
    id: f.id,
    normalizedForm: f.normalizedForm,
    originalForm: f.originalForm || null,
    vocalizedForm: f.vocalizedForm || null,
    pattern: f.pattern || null,
    posCodes: f.posCodes || [],
    posAssertions: f.posAssertions || [],
    lemmaLinks: (f.lemmaLinks || []).map((x) => ({ lemmaId: x.lemmaId, tokens: x.tokens != null ? x.tokens : null })),
    frequency: f.frequency != null ? f.frequency : null,
    firstVerse: f.evidence && f.evidence.firstVerse ? f.evidence.firstVerse : null,
    verseCount: f.evidence && f.evidence.verseCount != null ? f.evidence.verseCount : null,
    source: f.source || [],
    attestation: f.attestation || null,
    lexicalClass: f.lexicalClass || null,
    rootSource: f.rootSource || null,
  };
}

const lemmasByRoot = new Map();
for (const l of lemmas) {
  if (!lemmasByRoot.has(l.root)) lemmasByRoot.set(l.root, []);
  lemmasByRoot.get(l.root).push(compactLemma(l));
}
const formsByRoot = new Map();
for (const f of forms) {
  if (!f.root) continue;
  if (!formsByRoot.has(f.root)) formsByRoot.set(f.root, []);
  formsByRoot.get(f.root).push(compactForm(f));
}
for (const list of lemmasByRoot.values()) {
  list.sort((a, b) => ((b.frequency || 0) - (a.frequency || 0)) ||
    String(a.lemma).localeCompare(String(b.lemma), 'ar'));
}
for (const list of formsByRoot.values()) {
  list.sort((a, b) => ((b.frequency || 0) - (a.frequency || 0)) ||
    String(a.normalizedForm).localeCompare(String(b.normalizedForm), 'ar'));
}

function rootMeaning(entry, hyphenated) {
  const m = meaningByRoot.get(hyphenated);
  if (m) {
    return {
      text: m.summary || null,
      book: m.book || null,
      summaryType: m.summaryType || null,
      source: m.source || null,
      kind: 'meanings-summary',
    };
  }
  if (entry.tier !== 'basic' && entry.gloss) {
    return { text: entry.gloss, book: null, summaryType: null, source: null, kind: 'verified-gloss' };
  }
  return null;
}

const shards = new Map();
const totals = {
  roots: 0, rootsWithLemmas: 0, rootsWithForms: 0, rootsWithNeither: 0,
  lemmas: 0, forms: 0, lemmaLinks: lemmaLinkCount,
  multiLemmaForms: 0, directForms: 0, lemmasWithMeaning: 0, crossRootLemmaRecords: 0, crossRootLinks: 0,
  rootsWithMeaning: 0, handForms: 0, verifiedRoots: 0,
};
for (const f of forms) {
  for (const link of f.lemmaLinks || []) {
    if (lemmaById.get(link.lemmaId).root !== f.root) totals.crossRootLinks++;
  }
  if ((f.lemmaLinks || []).length > 1) totals.multiLemmaForms++;
  if (f.root && !(f.lemmaLinks || []).length) totals.directForms++;
}

for (const entry of roots) {
  const letters = entry.letters || [];
  const hyphenated = letters.join('-');
  const letter = letters[0];
  if (!letter) fail('جذر بلا حروف: ' + JSON.stringify(entry).slice(0, 120));
  const rootLemmas = lemmasByRoot.get(hyphenated) || [];
  const rootForms = formsByRoot.get(hyphenated) || [];
  // روابط لمّة عابرة للجذر: جذر الصيغة من فهرس الكلمات ولمّتها
  // من تحويل المدوّنة بجذر مختلف — خلاف نسبة يُحفظ بلمّته
  // كاملة في سجل جذر الصيغة، لا رابط يتيم ولا حسم مخترع.
  const ownLemmaIds = new Set(rootLemmas.map((l) => l.id));
  const crossRootLemmas = [];
  const seenCross = new Set();
  for (const f of rootForms) {
    for (const link of f.lemmaLinks || []) {
      if (!ownLemmaIds.has(link.lemmaId) && !seenCross.has(link.lemmaId)) {
        seenCross.add(link.lemmaId);
        crossRootLemmas.push(compactLemma(lemmaById.get(link.lemmaId)));
      }
    }
  }
  const meaning = rootMeaning(entry, hyphenated);
  const isVerified = entry.tier !== 'basic';
  const record = {
    root: hyphenated,
    letters,
    kind: entry.kind || (letters.length === 3 ? 'ثلاثي' : letters.length === 4 ? 'رباعي' : 'خماسي'),
    tier: isVerified ? 'verified' : 'basic',
    quranCount: typeof entry.quranCount === 'number' ? entry.quranCount : null,
    meaning,
    senses: isVerified ? (entry.senses || []).map((s) => ({
      text: s.text || s.meaning || null,
      source: s.source || null,
      quoteType: s.quoteType || null,
      hasQuote: !!(s.quote && String(s.quote).trim()),
    })) : [],
    handForms: isVerified ? (entry.forms || []).map((f) => ({
      word: f.word, pattern: f.pattern || null, type: f.type || null, meaning: f.meaning || null,
    })) : [],
    variants: (entry.variants || []).map((v) => ({
      form: v.form, tokens: v.tokens != null ? v.tokens : null, note: v.note || null,
      sources: v.sources || null, kind: 'variant',
    })),
    attributionNotes: (entry.attributionNotes || []).map((v) => ({
      form: v.form, tokens: v.tokens != null ? v.tokens : null, note: v.note || null,
      sources: v.sources || null, kind: 'attribution',
    })),
    lemmas: rootLemmas,
    crossRootLemmas,
    forms: rootForms,
  };
  if (!shards.has(letter)) shards.set(letter, []);
  shards.get(letter).push(record);
  totals.roots++;
  if (rootLemmas.length) totals.rootsWithLemmas++;
  if (rootForms.length) totals.rootsWithForms++;
  if (!rootLemmas.length && !rootForms.length) totals.rootsWithNeither++;
  totals.lemmas += rootLemmas.length;
  totals.crossRootLemmaRecords += crossRootLemmas.length;
  totals.forms += rootForms.length;
  totals.lemmasWithMeaning += rootLemmas.filter((l) => l.meaning).length;
  if (meaning) totals.rootsWithMeaning++;
  totals.handForms += record.handForms.length;
  if (isVerified) totals.verifiedRoots++;
}

mkdirSync(outDir, { recursive: true });
const shardMeta = [];
for (const letter of [...shards.keys()].sort()) {
  const records = shards.get(letter);
  const payload = {
    phase: 14,
    name: 'DERIVATION SYSTEM',
    schemaVersion: 1,
    letter,
    rootCount: records.length,
    lemmaCount: records.reduce((n, r) => n + r.lemmas.length, 0),
    formCount: records.reduce((n, r) => n + r.forms.length, 0),
    roots: records,
  };
  const file = letter + '.json';
  const text = JSON.stringify(payload);
  writeFileSync(join(outDir, file), text);
  shardMeta.push({
    letter, file, roots: payload.rootCount,
    lemmas: payload.lemmaCount, forms: payload.formCount,
    bytes: Buffer.byteLength(text),
    sha256: createHash('sha256').update(text).digest('hex'),
  });
}

const index = {
  meta: {
    phase: 14,
    name: 'DERIVATION SYSTEM',
    schemaVersion: 1,
    builtAt: new Date().toISOString(),
    shardKey: 'first root letter',
    generatedFormsIncluded: false,
    note: 'شجرة مثبتة فقط: جذر ← وزن ← لمّة ← صيغة ← تصريف/شاهد؛ المولّدة تُبنى في الواجهة عند الطلب موسومة غير مثبتة ولا تُحسب هنا',
    ...totals,
    lexicalFormsTotal: forms.length,
    formsWithoutRoot: forms.filter((f) => !f.root).length,
    classCountsNoRoot: forms.filter((f) => !f.root).reduce((acc, f) => {
      acc[f.lexicalClass || 'unknown'] = (acc[f.lexicalClass || 'unknown'] || 0) + 1;
      return acc;
    }, {}),
    sources: ['SRC-QURAN-TEXT-SIMPLE', 'SRC-QURAN-CORPUS-DD', 'SRC-LEXICON-DATASET-HF', 'SRC-PROJECT-ORIGINAL'],
  },
  shards: shardMeta,
};
writeFileSync(join(outDir, 'index.json'), JSON.stringify(index, null, 1));

const totalBytes = shardMeta.reduce((n, s) => n + s.bytes, 0);
console.log('build-derivation: ' + totals.roots + ' جذرًا في ' + shardMeta.length + ' شظية، ' +
  totals.lemmas + ' لمّة، ' + totals.forms + ' صيغة ذات جذر، ' + totals.lemmaLinks +
  ' رابط لمّة، ' + totals.directForms + ' صيغة مباشرة بلا لمّة، ' +
  totals.rootsWithNeither + ' جذرًا بلا لمّة/صيغة، الحجم ' + totalBytes + ' بايت');
for (const s of shardMeta) console.log('  ' + s.file + ': ' + s.roots + ' جذرًا، ' + s.bytes + ' بايت');
