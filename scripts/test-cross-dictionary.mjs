// test-cross-dictionary.mjs — Phase 18 CROSS-DICTIONARY COMPARISON
// Independent recomputation from data/dictionary + data/lexicons:
// presence, definition/excerpt Jaccard overlap, unique additions,
// disagreement completeness (35 variant + 9 attribution + 30 addad +
// apparent definition differences), verbatim slices, book attribution,
// UI markers, SW v68 lazy shards. Method reimplemented here from the
// declared spec, not imported from the builder.
import { readFileSync, readdirSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function check(cond, label) {
  if (cond) passed++;
  else { failed++; console.error('✗ ' + label); }
}
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const idx = readJson(join(ROOT, 'data', 'comparison', 'index.json'));
const STOP = new Set(idx.meta.stopwords.map((s) => normalize(s)));
function normalize(s) {
  return String(s == null ? '' : s).replace(/[ً-ٰٟـ]/g, '')
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
}
function contentWords(text) {
  const out = new Set();
  for (const raw of normalize(text).match(/[ء-ي]+/g) || []) {
    let w = raw;
    if (w.startsWith('ال') && w.length > 4) w = w.slice(2);
    if (w.length >= 3 && !STOP.has(w)) out.add(w);
  }
  return out;
}
function defWords(t) {
  return contentWords(t.includes(':') ? t.split(':').slice(1).join(':') : t);
}
function jac(a, b) {
  let inter = 0;
  for (const w of a) if (b.has(w)) inter++;
  const union = a.size + b.size - inter;
  return { shared: inter, union, value: union ? Math.round((inter / union) * 10000) / 10000 : null };
}
const sorted = (s) => [...s].sort();
const eqArr = (a, b) => a.length === b.length && a.every((x, i) => x === b[i]);

const dictByRoot = new Map();
for (const file of readdirSync(join(ROOT, 'data', 'dictionary')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  for (const rec of readJson(join(ROOT, 'data', 'dictionary', file)).roots) dictByRoot.set(rec.root, rec);
}
const lexiconByRoot = new Map();
for (const file of readdirSync(join(ROOT, 'data', 'lexicons')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  for (const rec of readJson(join(ROOT, 'data', 'lexicons', file))) lexiconByRoot.set(rec.root, rec.excerpts || []);
}
const bookIds = idx.meta.books.map((b) => b.id);

check(idx.meta.phase === 18 && idx.shards.length === 28, 'فهرس Phase 18 بـ28 شظية');
check(bookIds.length === 9 && bookIds[8] === 'SRC-DICT-ENGLISH', '9 كتب والإنجليزي أخيرًا');
check(idx.meta.roots === 9302 && idx.meta.rootsCompared === 9008 &&
  idx.meta.rootsSingleEntry === 282 && idx.meta.rootsNoEntry === 12, 'مجاميع الحالات بالمقيس');
check(idx.meta.variantDisputes === 35 && idx.meta.attributionNotes === 9 &&
  idx.meta.addad === 30, 'خلافات موثقة 35+9+30');
check(!!idx.meta.methods && !!idx.meta.methods.definitionOverlap &&
  !!idx.meta.methods.disagreement, 'طرق معلنة في meta');

let seen = 0, compared = 0, single = 0, noEntry = 0;
let defPairs = 0, defShared = 0, defZero = 0, exPairs = 0, exShared = 0;
let uniqDefWords = 0, uniqExWords = 0, uniqMarkers = 0, disagreements = 0;
let recomputeDiffs = 0, substringFailures = 0, attributionFailures = 0;
let presenceDiffs = 0, disagreementDiffs = 0;
let bkw = null, bare = null, ktb = null;
for (const shardMeta of idx.shards) {
  const raw = readFileSync(join(ROOT, 'data', 'comparison', shardMeta.file), 'utf8');
  check(createHash('sha256').update(raw, 'utf8').digest('hex') === shardMeta.sha256,
    'بصمة شظية ' + shardMeta.file);
  const shard = JSON.parse(raw);
  check(shard.count === shard.roots.length && shard.letter === shardMeta.letter,
    'شظية ' + shardMeta.file + ' متسقة');
  for (const rec of shard.roots) {
    seen++;
    if (rec.root === 'ب-ك-و') bkw = rec;
    if (rec.root === 'ك-ت-ب') ktb = rec;
    if (rec.status === 'no-entry-recorded' && !bare) bare = rec;
    if (rec.status === 'compared') compared++;
    else if (rec.status === 'single-entry') single++;
    else noEntry++;
    const dict = dictByRoot.get(rec.root);
    if (!dict) { attributionFailures++; continue; }
    // presence recompute
    if (rec.presence.length !== 9) presenceDiffs++;
    rec.presence.forEach((p, i) => {
      const entry = dict.entries.find((e) => e.bookId === p.bookId);
      if (p.bookId !== bookIds[i] || p.present !== !!entry ||
          p.hasDefinition !== !!(entry && entry.definition) ||
          p.examples !== (entry ? entry.examples.length : 0)) presenceDiffs++;
    });
    const arabic = dict.entries.filter((e) => e.bookId !== 'SRC-DICT-ENGLISH');
    const excerpts = lexiconByRoot.get(rec.root) || [];
    const data = arabic.map((entry) => ({
      entry,
      excerptWords: contentWords(excerpts[entry.excerptRef.excerptIndex].text),
      definitionWords: entry.definition ? defWords(entry.definition.text) : null,
    }));
    // pairs recompute
    const expDef = [], expEx = [];
    for (let i = 0; i < data.length; i++) {
      for (let j = i + 1; j < data.length; j++) {
        const A = data[i], B = data[j];
        const ej = jac(A.excerptWords, B.excerptWords);
        expEx.push({ books: [A.entry.bookId, B.entry.bookId], ...ej,
          sharedWords: sorted(new Set([...A.excerptWords].filter((w) => B.excerptWords.has(w)))).slice(0, 12) });
        if (A.definitionWords && B.definitionWords) {
          const dj = jac(A.definitionWords, B.definitionWords);
          expDef.push({ books: [A.entry.bookId, B.entry.bookId], ...dj,
            sharedWords: sorted(new Set([...A.definitionWords].filter((w) => B.definitionWords.has(w)))) });
        }
      }
    }
    if (rec.excerptPairs.length !== expEx.length || rec.definitionPairs.length !== expDef.length) recomputeDiffs++;
    rec.excerptPairs.forEach((p, i) => {
      const e = expEx[i];
      if (!e || !eqArr(p.books, e.books) || p.sharedCount !== e.shared ||
          p.unionCount !== e.union || p.jaccard !== e.value ||
          !eqArr(p.sharedWords, e.sharedWords) || p.method !== 'excerpt-jaccard-v1') recomputeDiffs++;
      exPairs++; if (p.sharedCount > 0) exShared++;
    });
    rec.definitionPairs.forEach((p, i) => {
      const e = expDef[i];
      if (!e || !eqArr(p.books, e.books) || p.sharedCount !== e.shared ||
          p.unionCount !== e.union || p.jaccard !== e.value ||
          !eqArr(p.sharedWords, e.sharedWords) || p.method !== 'definition-jaccard-v1') recomputeDiffs++;
      defPairs++; if (p.sharedCount > 0) defShared++; else defZero++;
      // verbatim: each definition slice must be in its book excerpt
      p.definitions.forEach((text, k) => {
        const entry = arabic.find((x) => x.bookId === p.books[k]);
        if (!entry || !excerpts[entry.excerptRef.excerptIndex].text.includes(text)) substringFailures++;
      });
    });
    // unique recompute
    const defCount = data.filter((d) => d.definitionWords).length;
    const expUnique = [];
    data.forEach((d, i) => {
      const otherEx = new Set(), otherDef = new Set();
      data.forEach((o, j) => {
        if (j === i) return;
        for (const w of o.excerptWords) otherEx.add(w);
        if (o.definitionWords) for (const w of o.definitionWords) otherDef.add(w);
      });
      const uEx = data.length >= 2 ? sorted(new Set([...d.excerptWords].filter((w) => !otherEx.has(w)))) : [];
      const uDef = d.definitionWords && defCount >= 2
        ? sorted(new Set([...d.definitionWords].filter((w) => !otherDef.has(w)))) : [];
      const otherKinds = new Set(data.flatMap((o, j) => j === i ? [] : o.entry.examples.map((x) => x.kind)));
      const uMk = data.length >= 2 ? d.entry.examples.filter((x) => !otherKinds.has(x.kind)) : [];
      if (uEx.length || uDef.length || uMk.length) {
        expUnique.push({ bookId: d.entry.bookId, uEx, uDef, uMk });
      }
      uniqExWords += uEx.length; uniqDefWords += uDef.length;
      uniqMarkers += new Set(uMk.map((x) => x.kind)).size;
    });
    if (rec.uniqueAdditions.length !== expUnique.length) recomputeDiffs++;
    rec.uniqueAdditions.forEach((u, i) => {
      const e = expUnique[i];
      if (!e || u.bookId !== e.bookId || u.uniqueExcerptWordCount !== e.uEx.length ||
          !eqArr(u.uniqueExcerptWords, e.uEx.slice(0, 12)) ||
          !eqArr(u.uniqueDefinitionWords, e.uDef) ||
          u.uniqueMarkers.length !== e.uMk.length || u.method !== 'unique-content-v1') recomputeDiffs++;
      const entry = arabic.find((x) => x.bookId === u.bookId);
      if (u.definition && (!entry || !excerpts[entry.excerptRef.excerptIndex].text.includes(u.definition))) substringFailures++;
      for (const m of u.uniqueMarkers) {
        if (!entry || !excerpts[entry.excerptRef.excerptIndex].text.includes(m.text)) substringFailures++;
      }
    });
    // disagreements recompute: documented kinds + apparent pairs
    const expDis = dict.rootCrossReferences
      .filter((x) => ['variant-dispute', 'attribution-note', 'addad'].includes(x.kind)).length
      + expDef.filter((p) => p.shared === 0).length;
    if (rec.disagreements.length !== expDis) disagreementDiffs++;
    disagreements += rec.disagreements.length;
    for (const d of rec.disagreements) {
      if (d.method !== 'disagreement-v1') attributionFailures++;
      if (d.kind === 'apparent-definition-difference') {
        if (d.status !== 'apparent-difference-needs-review') attributionFailures++;
        d.definitions.forEach((text, k) => {
          const entry = arabic.find((x) => x.bookId === d.books[k]);
          if (!entry || !excerpts[entry.excerptRef.excerptIndex].text.includes(text)) substringFailures++;
        });
      }
    }
  }
}
check(seen === 9302 && compared === idx.meta.rootsCompared &&
  single === idx.meta.rootsSingleEntry && noEntry === idx.meta.rootsNoEntry, 'حالات الجذور تطابق meta');
check(defPairs === idx.meta.definitionPairs && defShared === idx.meta.definitionPairsShared &&
  defZero === idx.meta.definitionPairsZeroShared, 'أزواج التعريفات تطابق meta');
check(exPairs === idx.meta.excerptPairs && exShared === idx.meta.excerptPairsShared,
  'أزواج المقتطفات تطابق meta');
check(uniqDefWords === idx.meta.uniqueDefinitionWords &&
  uniqExWords === idx.meta.uniqueExcerptWords &&
  uniqMarkers === idx.meta.uniqueMarkerKinds, 'إضافات منفردة تطابق meta');
check(disagreements === idx.meta.disagreements, 'خلافات تطابق meta');
check(recomputeDiffs === 0, 'إعادة حساب مستقلة: صفر اختلاف');
check(presenceDiffs === 0, 'مصفوفة الحضور: صفر اختلاف');
check(disagreementDiffs === 0, 'اكتمال الخلافات: صفر نقص');
check(substringFailures === 0, 'شرائح حرفية: صفر فشل');
check(attributionFailures === 0, 'نسبة كتاب/طريقة: صفر غير محلول');
check(!!bkw && bkw.disagreements.some((d) => d.kind === 'variant-dispute' && d.targetText === 'ب-ك-ي'),
  'ب-ك-و خلاف ب-ك-ي ظاهر في المقارنة');
check(!!ktb && ktb.status === 'compared' && ktb.presence.filter((p) => p.present).length === 5,
  'ك-ت-ب مقارنة وحضور خمسة كتب');
check(!!bare && bare.status === 'no-entry-recorded' && !!bare.emptyNote &&
  bare.definitionPairs.length === 0 && bare.excerptPairs.length === 0,
  'جذر عارٍ بلا مقارنة مخترعة');

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
for (const marker of ['CROSS-DICTIONARY-START', 'CROSS-DICTIONARY-END',
  'function loadComparisonShard', 'function renderCrossDictionary',
  'function loadCrossDictionary', 'crossDictionaryWrap', 'المقارنة بين المعاجم',
  'تقاطع مقيس بطريقة معلنة، لا حكم اتفاق', 'الخلافات والاختلافات — معروضة لا مخفية',
  'اختلاف ظاهري يحتاج مراجعة', "fetch('data/comparison/'"]) {
  check(html.includes(marker), 'علامة واجهة: ' + marker);
}
check((html.match(/fetch\('data\/comparison\//g) || []).length === 1,
  'جلب شظية المقارنة في موضع كسول واحد فقط');
for (const swFile of ['sw.js', 'assets/sw.js']) {
  const sw = readFileSync(join(ROOT, swFile), 'utf8');
  check(sw.includes('arumah-static-v144'), swFile + ' على v68');
  check(!sw.includes('data/comparison'), swFile + ' لا يحفظ شظايا المقارنة مسبقًا');
}

console.log(`test-cross-dictionary: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
