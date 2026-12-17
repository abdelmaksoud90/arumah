// test-classical.mjs — Phase 21 CLASSICAL TEXTS acceptance tests.
// Independent recomputation from existing recorded data: corpus
// registry, dictionary index, evidence index, measured data/raw
// inventory. No fetched/invented text; excerpts never full texts;
// empty categories explicit; attribution on every present record.
// Run: node scripts/test-classical.mjs

import { readFileSync, readdirSync, statSync } from 'node:fs';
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

const meta = readJson(join(DATA, 'classical', 'index.json')).meta;
const corpus = readJson(join(DATA, 'corpus', 'index.json')).meta;
const dictionary = readJson(join(DATA, 'dictionary', 'index.json')).meta;
const evidence = readJson(join(DATA, 'evidence', 'index.json')).meta;
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const cats = meta.categories;
const byId = {};
for (const c of cats) byId[c.id] = c;

// 1. Registry shape + totals.
check('سجل الفئات: 9 فئات — 4 حاضرة و5 فارغة صريحة',
  meta.phase === 21 && cats.length === 9 &&
  cats.filter((c) => c.status.startsWith('present')).length === 4 &&
  cats.filter((c) => c.status.startsWith('unsupported')).length === 5);
check('المجاميع مطابقة لخط الأساس المقيس',
  meta.totals.fullTexts === 5 && meta.totals.dictionaryBooks === 9 &&
  meta.totals.dictionaryEntries === 34884 &&
  meta.totals.dictionaryRootsWithEntries === 9290 &&
  meta.totals.truncatedExcerpts === 21761 &&
  meta.totals.quranVerses === 6236);

// 2. Qur'an category = own corpus, numbers from Phase 20 registry.
const quranCorpus = corpus.registry.find((c) => c.id === 'CORPUS-QURAN');
const q = byId['CLASSICAL-QURAN'];
check('المصحف: نص كامل واحد بمدونته الخاصة وأرقام سجل المدونات نفسها',
  q && q.status === 'present-own-corpus' && q.fullTexts === 1 &&
  q.texts.length === 1 && q.texts[0].fullText === true &&
  q.texts[0].size.verses === quranCorpus.size.verses &&
  q.texts[0].size.wordTokens === quranCorpus.size.wordTokens &&
  q.licenseStatus === quranCorpus.licenseStatus &&
  q.texts[0].attribution.includes('حرفي'));

// 3. Dictionary excerpts: never full text, books match Phase 17.
const d = byId['CLASSICAL-DICTIONARY-EXCERPTS'];
check('المعاجم: مقتطفات صريحة لا نصوص كاملة، بلا أي نص كامل',
  d && d.status === 'present-excerpts-not-full-text' && d.fullTexts === 0 &&
  d.texts.length === 0 && d.books.length === 9 &&
  d.books.every((b) => b.fullText === false &&
    b.textStatus.includes('ليست نص الكتاب الكامل')));
let bookDiffs = 0;
for (const b of d.books) {
  const src = dictionary.books.find((x) => x.id === b.id);
  const per = dictionary.perBook[b.id] || {};
  if (!src || b.entries !== per.entries || b.roots !== per.roots ||
      b.edition !== src.edition || b.printEdition !== src.printEdition ||
      b.printEditionStatus !== src.printEditionStatus ||
      JSON.stringify(b.digitalSource) !== JSON.stringify(src.digitalSource) ||
      !b.digitalSource || b.digitalSource.proven !== true ||
      b.volume !== null || b.page !== null ||
      b.datasetLicense !== src.datasetLicense) bookDiffs++;
}
check('الكتب التسعة مطابقة لفهرس Phase 17 (مصدر رقمي مثبت للكل، طبعة مطبوعة لين فقط و8 null)',
  bookDiffs === 0 && d.books.filter((b) => b.printEdition !== null).length === 1 &&
  d.books.find((b) => b.printEdition !== null).id === 'SRC-DICT-ENGLISH' &&
  d.books.reduce((s, b) => s + b.entries, 0) === dictionary.entries);
check('مؤلف المعجم الإنجليزي مثبت: Edward William Lane',
  d.books.find((b) => b.id === 'SRC-DICT-ENGLISH').author ===
    'Edward William Lane');

// 4. Empty categories explicit with reason + entry rule, zero counts.
const emptyIds = ['CLASSICAL-TAFSIR', 'CLASSICAL-HADITH',
  'CLASSICAL-HISTORICAL', 'CLASSICAL-MODERN', 'CLASSICAL-INSCRIPTION'];
check('الفئات الخمس فارغة صريحة: صفر نصوص/وثائق/توكنات وسبب وقاعدة دخول',
  emptyIds.every((id) => {
    const c = byId[id];
    return c && c.status === 'unsupported-no-licensed-documented-source' &&
      c.fullTexts === 0 && c.texts.length === 0 && c.documents === 0 &&
      c.tokens === 0 && c.sourceIds.length === 0 &&
      c.reason.includes('لا مصدر موثق مرخّص بعد') &&
      c.entryRule.includes('قاعدة مقام التغطية');
  }));
check('أدلة الشعر/النثر حاضرة والحديث/النقوش صفر كما في طبقة الأدلة',
  byId['CLASSICAL-HADITH'].evidenceRecords === evidence.byType.hadith &&
  byId['CLASSICAL-POETRY'].evidenceRecords === evidence.byType.poetry &&
  byId['CLASSICAL-PROSE'].evidenceRecords === evidence.byType.prose &&
  byId['CLASSICAL-INSCRIPTION'].evidenceRecords === evidence.byType.inscription &&
  evidence.byType.hadith === 0 && evidence.byType.poetry === 521 &&
  evidence.byType.prose === 2143 && evidence.byType.inscription === 0 &&
  byId['CLASSICAL-POETRY'].documents === 211 &&
  byId['CLASSICAL-PROSE'].documents === 216);
check('المفردات لا يُعاد تسميته تفسيرًا وشرائح الحديث/الشعر ليست توثيقًا مستقلًا',
  byId['CLASSICAL-TAFSIR'].note.includes('ليس نص تفسير كاملًا') &&
  byId['CLASSICAL-HADITH'].note.includes('ليست توثيقًا مستقلًا') &&
  byId['CLASSICAL-POETRY'].note.includes('ثلاث معلقات') &&
  byId['CLASSICAL-PROSE'].note.includes('باب عرض الكتاب'));

// 5. Attribution + license on 100% of present records; unresolved 0.
let present = 0, attributed = 0;
for (const c of cats) {
  if (c.status.startsWith('present')) {
    present++;
    if (c.licenseStatus && c.sourceIds.length) attributed++;
  }
  for (const t of c.texts || []) {
    present++;
    if (t.attribution && t.licenseStatus && t.sourceIds.length) attributed++;
  }
  for (const b of c.books || []) {
    present++;
    if (b.author && b.datasetLicense && b.locationStatus) attributed++;
  }
}
check('النسبة والترخيص على 100% من السجلات الحاضرة وغير المحلول صفر',
  present > 0 && attributed === present, attributed + '/' + present);

// 6. Claimed references + import criteria.
check('المصادر المدّعاة الثلاثة بلا سجلات وترخيصها مسجل',
  meta.claimedReferences.length === 3 &&
  meta.claimedReferences.every((r) =>
    r.status === 'claimed-reference-no-records' && r.licenseStatus && r.note));
check('معايير الدخول الستة معلنة بقاعدة مقام التغطية',
  meta.importCriteria.length === 6 &&
  meta.importCriteria.some((t) => t.includes('ليس Unknown')) &&
  meta.importCriteria.some((t) => t.includes('لا يُنسب أي نص بدون تحقق')));

// 7. Raw inventory recomputed independently.
let rawFiles = 0, rawBytes = 0;
(function walk(dir) {
  for (const name of readdirSync(dir)) {
    const st = statSync(join(dir, name));
    if (st.isDirectory()) walk(join(dir, name));
    else { rawFiles++; rawBytes += st.size; }
  }
})(join(DATA, 'raw'));
check('جرد الخام مطابق لإعادة العدّ المستقلة وبلا ملف غير مصنف',
  meta.inventory.rawFiles === rawFiles && meta.inventory.rawBytes === rawBytes &&
  meta.inventory.classes.reduce((s, x) => s + x.files, 0) === rawFiles &&
  !meta.inventory.classes.some((x) => x.class === 'unclassified'),
  rawFiles + ' files');

// 8. UI / lazy / SW.
check('واجهة النصوص الكلاسيكية موجودة بعلاماتها الصريحة',
  ['classicalView', 'classicalBtn', 'function openClassical',
   'function renderClassical', 'النصوص الكلاسيكية',
   'مقتطفات لا نصوص كاملة', 'لا يُنسب أي نص بدون تحقق']
    .every((m) => html.includes(m)));
check('بيانات النصوص الكلاسيكية كسولة: جلب واحد عند فتح الصفحة فقط',
  (html.match(/data\/classical\/index\.json/g) || []).length === 1 &&
  (html.match(/loadClassicalIndex\(\)/g) || []).length === 2);
for (const swFile of ['sw.js', 'assets/sw.js']) {
  const sw = readFileSync(join(ROOT, swFile), 'utf8');
  check('SW v71 وبلا حفظ مسبق للنصوص الكلاسيكية: ' + swFile,
    sw.includes('arumah-static-v149') && !sw.includes('data/classical'));
}

console.log(`\ntest-classical: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
