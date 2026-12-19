// test-verification.mjs — Phase 22 QUR'AN/HADITH VERIFICATION tests.
// Independent recomputation: every published verse vs raw text,
// every root→verse link resolved, hadith explicit-empty with zero
// grading, dictionary hadith-marker slices counted from shards.
// Run: node scripts/test-verification.mjs

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
let passed = 0, failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('✓ ' + name); }
  else { failed++; console.log('✗ ' + name + (detail ? ' — ' + detail : '')); }
}
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));

const meta = readJson(join(DATA, 'verification', 'index.json')).meta;
const quran = readJson(join(DATA, 'quran.json'));
const raw = readJson(join(DATA, 'raw', 'quran-text-simple.json')).quran;
const evidence = readJson(join(DATA, 'evidence', 'index.json')).meta;
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

// 1. Independent verse sweep.
const rawMap = {};
const perSura = {};
for (const v of raw) {
  rawMap[v.chapter + ':' + v.verse] = v.text;
  perSura[v.chapter] = (perSura[v.chapter] || 0) + 1;
}
let identical = 0, mismatch = 0, missing = 0;
for (const ref of Object.keys(quran.verses)) {
  if (!(ref in rawMap)) missing++;
  else if (quran.verses[ref] === rawMap[ref]) identical++;
  else mismatch++;
}
check('مسح الآيات المستقل: 6,236 مطابقة حرفيًا للخام، صفر اختلاف/مفقود',
  identical === 6236 && mismatch === 0 && missing === 0 &&
  meta.quran.byteIdentical === identical && meta.quran.mismatch === 0);
check('السور 114 وآيات كل سورة مطابقة لإعادة العدّ من الخام',
  Object.keys(perSura).length === 114 && meta.quran.suras === 114 &&
  meta.quran.perSuraVerses.length === 114 &&
  meta.quran.perSuraVerses.every((r) => perSura[r[0]] === r[1]) &&
  meta.quran.perSuraVerses.reduce((s, r) => s + r[1], 0) === 6236);
check('بصمتا الملف المنشور والخام مطابقة لإعادة الحساب',
  meta.quran.publishedSha256 ===
    createHash('sha256').update(readFileSync(join(DATA, 'quran.json'))).digest('hex') &&
  meta.quran.rawSha256 ===
    createHash('sha256').update(readFileSync(join(DATA, 'raw', 'quran-text-simple.json'))).digest('hex'));

// 2. Token rejoin lossless (sentence-search display path).
let rejoinDiff = 0, doubleSpace = 0;
for (const ref of Object.keys(quran.verses)) {
  const t = quran.verses[ref];
  if (t.split(/\s+/).filter((x) => x.length > 0).join(' ') !== t) rejoinDiff++;
  if (/  /.test(t)) doubleSpace++;
}
check('وصل رموز الآية للعرض بلا فقد في الآيات كلها وبلا مسافة مزدوجة',
  rejoinDiff === 0 && doubleSpace === 0 && meta.quran.tokenRejoinLossless === true);

// 3. Independent link sweep.
let links = 0, unresolved = 0, dup = 0;
for (const root of Object.keys(quran.byRoot)) {
  const seen = new Set();
  for (const ref of quran.byRoot[root]) {
    links++;
    if (!(ref in quran.verses)) unresolved++;
    if (seen.has(ref)) dup++;
    seen.add(ref);
  }
}
check('مسح الروابط المستقل: 44,056 رابطًا على 1,624 جذرًا، صفر غير محلول/مكرر',
  links === 44056 && unresolved === 0 && dup === 0 &&
  Object.keys(quran.byRoot).length === 1624 &&
  meta.quran.links === links && meta.quran.unresolvedLinks === 0);
check('ك-ت-ب 279 آية وع-ل-م 728 آية كما في خط الأساس',
  quran.byRoot['ك-ت-ب'].length === 279 && quran.byRoot['ع-ل-م'].length === 728 &&
  meta.quran.ktbVerses === 279 && meta.quran.elmVerses === 728);

// 4. Display paths audited, each labelled.
check('مسارات العرض السبعة مدققة بمصدر وحالة وملاحظة',
  meta.displayPaths.length === 7 &&
  meta.displayPaths.every((p) => p.id && p.label && p.source && p.note &&
    (p.status === 'verified-verbatim' || p.status === 'verified-reference')));
check('مسارات العرض موجودة فعلًا في الكود (آيات جذر/كلمة/جملة)',
  html.includes('qdata.verses[k]') && html.includes('wordQuranData.verses[ref]') &&
  html.includes('text: verses[ref]') && html.includes('sentenceTokenizeVerse'));

// 5. Hadith explicit-empty, zero grading, slices counted independently.
let slices = 0, hadithSlices = 0;
for (const f of readdirSync(join(DATA, 'dictionary')).filter((x) => x.endsWith('.json') && x !== 'index.json')) {
  const shard = readJson(join(DATA, 'dictionary', f));
  for (const root of Object.keys(shard.roots || {})) {
    for (const e of (shard.roots[root].entries || [])) {
      for (const ex of (e.examples || [])) {
        slices++;
        if (ex.marker === 'وفي الحديث') hadithSlices++;
      }
    }
  }
}
check('الحديث فارغ صريح: صفر سجلات وصفر أحكام وصفر توثيق',
  meta.hadith.status === 'unsupported-no-licensed-documented-source' &&
  meta.hadith.records === 0 && meta.hadith.gradingRecords === 0 &&
  meta.hadith.authenticationRecords === 0 && evidence.byType.hadith === 0);
check('شرائح «وفي الحديث» معدودة مستقلًا وموسومة مقتطفات لا توثيقًا',
  slices === 3577 && hadithSlices === 1068 &&
  meta.hadith.dictionarySlicesTotal === slices &&
  meta.hadith.dictionarySlicesHadithMarker === hadithSlices &&
  meta.hadith.sliceLabel.includes('ليست توثيقًا مستقلًا') &&
  meta.hadith.sliceLabel.includes('لا حكم'));
check('معايير دخول مصدر حديثي خمسة بمجموعة وطبعة ومصدر حكم مسمى',
  meta.hadith.entryCriteria.length === 5 &&
  meta.hadith.entryCriteria.some((t) => t.includes('مصدر الحكم')) &&
  meta.hadith.entryCriteria.some((t) => t.includes('ليس Unknown')));

// 6. Totals + false attribution zero.
check('المجاميع: نسبة كاذبة صفر وكل متحقق مطابق لإعادة الحساب',
  meta.totals.versesVerified === identical && meta.totals.versesTotal === 6236 &&
  meta.totals.linksResolved === links && meta.totals.linksTotal === links &&
  meta.totals.falseAttribution === 0 && meta.totals.hadithGradingRecords === 0);

// 7. UI / lazy / SW.
check('واجهة التحقق موجودة بعلاماتها الصريحة',
  ['verificationView', 'verificationBtn', 'function openVerification',
   'function renderVerification', 'التحقق من المصحف والحديث', 'لا حكم مخترع']
    .every((m) => html.includes(m)));
check('بيانات التحقق كسولة: جلب واحد عند فتح الصفحة فقط',
  (html.match(/data\/verification\/index\.json/g) || []).length === 1 &&
  (html.match(/loadVerificationIndex\(\)/g) || []).length === 2);
for (const swFile of ['sw.js', 'assets/sw.js']) {
  const sw = readFileSync(join(ROOT, swFile), 'utf8');
  check('SW v71 وبلا حفظ مسبق للتحقق: ' + swFile,
    sw.includes('arumah-static-v155') && !sw.includes('data/verification'));
}

console.log(`\ntest-verification: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
