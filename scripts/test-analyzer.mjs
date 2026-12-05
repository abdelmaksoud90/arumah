// test-analyzer.mjs — اختبارات قبول محلّل النص («حلّل نص»)
//
// يستخرج نواة المحلل حرفيًا من index.html (بين علامتَي
// ANALYZER-START و ANALYZER-END) ويشغّلها في node على فهرس
// الكلمات الحقيقي data/word-index.json وجذور data/roots.json —
// فيُختبر الكود المشحون نفسه لا نسخة منه.
//
// التشغيل: node scripts/test-analyzer.mjs
// يخرج بنجاح (0) فقط إذا نجح اختبارا القبول معًا.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

const html = readFileSync(join(projectRoot, 'index.html'), 'utf8');
const m = html.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//);
if (!m) {
  console.error('✗ علامتا ANALYZER-START/END غير موجودتين في index.html');
  process.exit(1);
}
const wordIndex = JSON.parse(readFileSync(join(projectRoot, 'data', 'word-index.json'), 'utf8'));
const roots = JSON.parse(readFileSync(join(projectRoot, 'data', 'roots.json'), 'utf8'));

// هياكل الجذور كما تبنيها الواجهة في المتصفح (buildRootSkeletons)
function skeletonOf(word) { return word.replace(/[اوي]/g, ''); }
const rootSkeletons = {};
for (const d of roots) {
  const letters = (d.letters && d.letters.length ? d.letters : d.root.split(''));
  const hyph = letters.join('-');
  const skel = skeletonOf(letters.join(''));
  if (skel.length < 2) continue;
  if (!rootSkeletons[skel]) rootSkeletons[skel] = [];
  if (!rootSkeletons[skel].includes(hyph)) rootSkeletons[skel].push(hyph);
}

const ctx = { console };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const analyzeText = ctx.analyzeText;
if (typeof analyzeText !== 'function') {
  console.error('✗ الدالة analyzeText غير معرّفة في نواة المحلل المستخرجة');
  process.exit(1);
}

let ok = true;
function check(cond, msg) {
  if (cond) console.log(`✓ ${msg}`);
  else { console.error(`✗ ${msg}`); ok = false; }
}
function sameArray(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}
function sameSet(a, b) {
  return a.length === b.length && a.every((v) => b.includes(v));
}

// — اختبار القبول 1: «مكتبتي فيها كتاب ومكتوب وكاتب» —
const t1 = analyzeText('مكتبتي فيها كتاب ومكتوب وكاتب', wordIndex, rootSkeletons);
console.log('\n— اختبار 1: «مكتبتي فيها كتاب ومكتوب وكاتب» —');
console.log('الناتج الفعلي:', JSON.stringify(t1));
check(t1.roots.length === 1, `جذر واحد فقط ظهر (الفعلي: ${t1.roots.length})`);
if (t1.roots.length >= 1) {
  check(t1.roots[0].root === 'ك-ت-ب', `الجذر هو ك-ت-ب (الفعلي: ${t1.roots[0].root})`);
  check(t1.roots[0].count === 4, `عدد مرات الظهور 4 (الفعلي: ${t1.roots[0].count})`);
  check(
    sameArray(t1.roots[0].words, ['مكتبتي', 'كتاب', 'مكتوب', 'كاتب']),
    `الكلمات الأربع رجعت للجذر (الفعلي: ${JSON.stringify(t1.roots[0].words)})`
  );
}
check(t1.unknown.includes('فيها'), `«فيها» في غير المتعرّف عليها (الفعلي: ${JSON.stringify(t1.unknown)})`);
check(t1.unknown.length === 1, `لا كلمات أخرى غير متعرّف عليها (الفعلي: ${JSON.stringify(t1.unknown)})`);

// — اختبار القبول 2: آية البقرة 2:2 —
const t2 = analyzeText('ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ هُدًى لِلْمُتَّقِينَ', wordIndex, rootSkeletons);
console.log('\n— اختبار 2: آية البقرة 2:2 —');
console.log('الناتج الفعلي:', JSON.stringify(t2));
const t2Roots = t2.roots.map((g) => g.root);
for (const r of ['ك-ت-ب', 'ر-ي-ب', 'ه-د-ي', 'و-ق-ي']) {
  check(t2Roots.includes(r), `الجذر ${r} ظهر`);
}
check(
  sameSet(t2Roots, ['ك-ت-ب', 'ر-ي-ب', 'ه-د-ي', 'و-ق-ي']),
  `لا جذور أخرى غير المتوقعة (الفعلي: ${JSON.stringify(t2Roots)})`
);
for (const w of ['ذلك', 'لا', 'فيه']) {
  check(t2.unknown.includes(w), `«${w}» في غير المتعرّف عليها`);
}
check(
  sameSet(t2.unknown, ['ذلك', 'لا', 'فيه']),
  `لا كلمات أخرى غير متعرّف عليها (الفعلي: ${JSON.stringify(t2.unknown)})`
);
const ktb2 = t2.roots.find((g) => g.root === 'ك-ت-ب');
// «الكتاب» تطابق عبر (ب) بعد تجريد «ال»، فالصيغة المعروضة هي
// «كتاب» — الصيغة التي طابقت فعلًا في الفهرس القرآني.
check(ktb2 && ktb2.words.includes('كتاب'), `«كتاب» رجعت إلى ك-ت-ب`);

console.log('');
if (!ok) {
  console.error('✗ اختبارات القبول فشلت — راجع المطابقة قبل أي نشر');
  process.exit(1);
}
console.log('✓ اختبارا القبول ناجحان');
