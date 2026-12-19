// test-dictionary.mjs — Phase 17 DICTIONARY SYSTEM
// Independent checks over data/dictionary + data/lexicons + UI markers:
// entry completeness, quotation substring proof, source attribution,
// governing order, explicit null edition/volume/page, cross-reference
// resolution, lemma entries, bare-root empty state, SW v68 lazy shards.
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
const roots = readJson(join(ROOT, 'data', 'roots.json'));
const rootSet = new Set(roots.map((r) => r.letters.join('-')));
const idx = readJson(join(ROOT, 'data', 'dictionary', 'index.json'));
const lexiconByRoot = new Map();
for (const file of readdirSync(join(ROOT, 'data', 'lexicons')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  for (const rec of readJson(join(ROOT, 'data', 'lexicons', file))) lexiconByRoot.set(rec.root, rec.excerpts);
}
const books = idx.meta.books;
const bookById = new Map(books.map((b) => [b.id, b]));

check(idx.meta.phase === 17 && idx.shards.length === 28, 'فهرس Phase 17 بـ28 شظية');
check(books.length === 9, '9 كتب في meta');
check(books.map((b) => b.short).join('|') ===
  'المفردات في غريب القرآن|تاج العروس|لسان العرب|المحكم والمحيط الأعظم|تاج اللغة وصحاح العربية|أساس البلاغة|القاموس المحيط|كتاب العين|المعجم العربي الإنجليزي',
  'الترتيب الحاكم في meta');
check(books.every((b) => b.volume === null && b.page === null) &&
  books.filter((b) => b.edition === null).length === 8 &&
  books.find((b) => b.id === 'SRC-DICT-ENGLISH').edition
    .includes('London 1863-93'),
  'طبعة Lane مثبتة London 1863-93 وباقي الطبعات والمجلد/الصفحة null');
check(books.filter((b) => b.authorDeath).length === 8 &&
  books.find((b) => b.id === 'SRC-DICT-MUFRADAT').authorDeath === null,
  'وفاة مؤلف مثبتة لثمانية كتب والمفردات null صريح');
check(idx.meta.entries === 34884 && idx.meta.rootsWithEntries === 9290 &&
  idx.meta.rootsWithoutEntries === 12, 'مجاميع meta: 34884 مدخلًا، 9290 جذرًا، 12 فارغًا');
check(idx.meta.lemmaEntries === 60 && idx.meta.senses === 9380, '60 مدخل لمّة و9380 حسس');
check(idx.meta.fieldCompleteness.edition === 0 &&
  idx.meta.fieldCompleteness.volume === 0 &&
  idx.meta.fieldCompleteness.page === 0, 'اكتمال الطبعة/المجلد/الصفحة صفر صريح');

let seen = 0, entries = 0, definitions = 0, examples = 0, lemmas = 0, senses = 0;
let substringFailures = 0, hashFailures = 0, attributionFailures = 0;
let orderFailures = 0, nullFailures = 0, xrefFailures = 0, emptyRoots = 0;
let ktb = null, bareSample = null;
for (const shardMeta of idx.shards) {
  const raw = readFileSync(join(ROOT, 'data', 'dictionary', shardMeta.file), 'utf8');
  check(createHash('sha256').update(raw, 'utf8').digest('hex') === shardMeta.sha256,
    'بصمة شظية ' + shardMeta.file);
  const shard = JSON.parse(raw);
  check(shard.count === shard.roots.length && shard.letter === shardMeta.letter,
    'شظية ' + shardMeta.file + ' متسقة');
  for (const rec of shard.roots) {
    seen++;
    if (rec.root === 'ك-ت-ب') ktb = rec;
    if (!rec.entries.length && !bareSample) bareSample = rec;
    if (!rec.entries.length) {
      emptyRoots++;
      if (rec.status !== 'no-dictionary-entry-recorded' || !rec.emptyNote) attributionFailures++;
    }
    senses += rec.senses.length;
    lemmas += rec.lemmaEntries.length;
    let lastOrder = 0;
    for (const e of rec.entries) {
      entries++;
      const book = bookById.get(e.bookId);
      if (!book || !e.sourceUrl || !e.headword) { attributionFailures++; continue; }
      if (book.governingOrder < lastOrder) orderFailures++;
      lastOrder = book.governingOrder;
      if (e.edition !== null || e.volume !== null || e.page !== null) nullFailures++;
      const excerpt = (lexiconByRoot.get(rec.root) || [])[e.excerptRef.excerptIndex];
      if (!excerpt || excerpt.book !== book.book || excerpt.source !== e.sourceUrl) {
        attributionFailures++; continue;
      }
      if (createHash('sha256').update(excerpt.text, 'utf8').digest('hex') !== e.excerptRef.textSha256) hashFailures++;
      if (e.definition) {
        definitions++;
        if (!excerpt.text.includes(e.definition.text)) substringFailures++;
      }
      for (const ex of e.examples) {
        examples++;
        if (!excerpt.text.includes(ex.text)) substringFailures++;
      }
      for (const xr of e.crossReferences) {
        if (!excerpt.text.includes(xr.evidence)) substringFailures++;
        if (xr.targetRoot && !rootSet.has(xr.targetRoot)) xrefFailures++;
      }
    }
    for (const xr of rec.rootCrossReferences) {
      if (xr.targetRoot && !rootSet.has(xr.targetRoot)) xrefFailures++;
    }
  }
}
check(seen === 9302, 'كل الجذور 9302 لها سجل معجمي');
check(entries === idx.meta.entries, 'عدد المداخل يطابق meta');
check(definitions === idx.meta.definitionsExtracted, 'عدد التعريفات يطابق meta');
check(examples === idx.meta.examples, 'عدد الشواهد يطابق meta');
check(lemmas === 60 && senses === 9380 && emptyRoots === 12, 'لمّات/حسس/فارغة بالمقيس');
check(substringFailures === 0, 'برهان الشرائح الحرفية: صفر فشل');
check(hashFailures === 0, 'بصمات المقتطفات: صفر فشل');
check(attributionFailures === 0, 'نسبة المصدر: صفر غير محلول');
check(orderFailures === 0, 'الترتيب الحاكم لكل جذر: صفر مخالفة');
check(nullFailures === 0, 'لا طبعة/مجلد/صفحة مخترعة');
check(xrefFailures === 0, 'كل إحالة محلولة تشير لجذر موجود');
check(!!ktb && ktb.entries.length === 5, 'ك-ت-ب خمسة مداخل مسجلة');
check(ktb.entries[0].bookId === 'SRC-DICT-TAJ' &&
  ktb.entries[ktb.entries.length - 1].bookId === 'SRC-DICT-ENGLISH',
  'ك-ت-ب بالترتيب الحاكم والإنجليزي أخيرًا');
check(ktb.entries.some((e) => e.definition && e.bookId === 'SRC-DICT-LISAN'),
  'ك-ت-ب تعريف مستخرج من لسان العرب');
check(ktb.lemmaEntries.length >= 1, 'ك-ت-ب مداخل لمّات مسجلة');
check(!!bareSample && bareSample.entries.length === 0 && !!bareSample.emptyNote,
  'جذر عارٍ بحالة فارغة صريحة');

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
for (const marker of ['DICTIONARY-START', 'DICTIONARY-END', 'function loadDictionaryShard',
  'function renderDictionaryRecord', 'function renderWordDictionary',
  'dictionarySummary', 'dictionaryLemmaWrap', 'dictionaryXrefWrap',
  'wordDictionarySection', 'مداخل اللمّات المسجلة', 'إحالات الجذر المسجلة',
  'تعريف مستخرج حرفيًا بقاعدة صريحة', 'نقل حرفي (مقتطف مقصوص',
  'الطبعة: غير مسجل', 'المجلد: غير مسجل', 'الصفحة: غير مسجل',
  "fetch('data/dictionary/'"]) {
  check(html.includes(marker), 'علامة واجهة: ' + marker);
}
check((html.match(/fetch\('data\/dictionary\//g) || []).length === 1,
  'جلب شظية المعاجم في موضع كسول واحد فقط');
for (const swFile of ['sw.js', 'assets/sw.js']) {
  const sw = readFileSync(join(ROOT, swFile), 'utf8');
  check(sw.includes('arumah-static-v155'), swFile + ' على v68');
  check(!sw.includes('data/dictionary'), swFile + ' لا يحفظ شظايا المعاجم مسبقًا');
}

console.log(`test-dictionary: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
