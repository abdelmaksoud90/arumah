// test-analyzer.mjs — اختبارات قبول محلّل النص («حلّل نص»)
//
// يستخرج نواة المحلل حرفيًا من index.html (بين علامتَي
// ANALYZER-START و ANALYZER-END) ويشغّلها في node على فهرس
// الكلمات الحقيقي data/word-index.json وجذور data/roots.json —
// فيُختبر الكود المشحون نفسه لا نسخة منه.
//
// التشغيل: node scripts/test-analyzer.mjs
// يخرج بنجاح (0) فقط إذا نجحت كل الاختبارات.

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

// فهرس الجذور كما يبنيه المتصفح (buildAnalyzerRootIndex)
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const analyzeText = ctx.analyzeText;
const analyzerRuleBased = ctx.analyzerRuleBased;
const analyzerBuildRootIndex = ctx.analyzerBuildRootIndex;
if (typeof analyzeText !== 'function') {
  console.error('✗ الدالة analyzeText غير معرّفة في نواة المحلل المستخرجة');
  process.exit(1);
}
if (typeof analyzerRuleBased !== 'function' || typeof analyzerBuildRootIndex !== 'function') {
  console.error('✗ دوال المحلل القواعدي غير معرّفة في نواة المحلل المستخرجة');
  process.exit(1);
}
const rootIndex = analyzerBuildRootIndex(roots);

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
function rootOf(result, display) {
  return result.roots.find((g) => g.root === display);
}

// — اختبار القبول 1 (قديم): «مكتبتي فيها كتاب ومكتوب وكاتب» —
const t1 = analyzeText('مكتبتي فيها كتاب ومكتوب وكاتب', wordIndex, rootIndex);
console.log('\n— اختبار 1 (قديم): «مكتبتي فيها كتاب ومكتوب وكاتب» —');
console.log('الناتج الفعلي:', JSON.stringify(t1));
check(t1.roots.length === 1, `جذر واحد فقط ظهر (الفعلي: ${t1.roots.length})`);
if (t1.roots.length >= 1) {
  check(t1.roots[0].root === 'ك-ت-ب', `الجذر هو ك-ت-ب (الفعلي: ${t1.roots[0].root})`);
  check(t1.roots[0].count === 4, `عدد مرات الظهور 4 (الفعلي: ${t1.roots[0].count})`);
  check(
    sameArray(t1.roots[0].words, ['مكتبتي', 'كتاب', 'ومكتوب', 'وكاتب']),
    `الكلمات الأربع رجعت للجذر — بالصيغة الأصلية كما كُتبت («ومكتوب» و«وكاتب» لا «مكتوب» و«كاتب») (الفعلي: ${JSON.stringify(t1.roots[0].words)})`
  );
}
check(t1.unknown.includes('فيها'), `«فيها» في غير المتعرّف عليها (الفعلي: ${JSON.stringify(t1.unknown)})`);
check(t1.unknown.length === 1, `لا كلمات أخرى غير متعرّف عليها (الفعلي: ${JSON.stringify(t1.unknown)})`);

// — اختبار القبول 2 (قديم): آية البقرة 2:2 —
const t2 = analyzeText('ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ هُدًى لِلْمُتَّقِينَ', wordIndex, rootIndex);
console.log('\n— اختبار 2 (قديم): آية البقرة 2:2 —');
console.log('الناتج الفعلي:', JSON.stringify(t2));
const t2Roots = t2.roots.map((g) => g.root);
for (const r of ['ك-ت-ب', 'ر-ي-ب', 'ه-د-ي', 'و-ق-ي']) {
  check(t2Roots.includes(r), `الجذر ${r} ظهر`);
}
check(
  sameSet(t2Roots, ['ك-ت-ب', 'ر-ي-ب', 'ه-د-ي', 'و-ق-ي']),
  `لا جذور أخرى غير المتوقعة (الفعلي: ${JSON.stringify(t2Roots)})`
);
for (const w of ['ذَٰلِكَ', 'لَا', 'فِيهِ']) {
  check(t2.unknown.includes(w), `«${w}» في غير المتعرّف عليها — بالصيغة الأصلية كما في الآية`);
}
check(
  sameSet(t2.unknown, ['ذَٰلِكَ', 'لَا', 'فِيهِ']),
  `لا كلمات أخرى غير متعرّف عليها (الفعلي: ${JSON.stringify(t2.unknown)})`
);
const ktb2 = t2.roots.find((g) => g.root === 'ك-ت-ب');
// «الْكِتَابُ» تطابق عبر (ب) بعد تجريد «ال»، لكن المعروض الآن هو
// الكلمة الأصلية كما كتبها المستخدم — «الْكِتَابُ» بالتشكيل —
// لأن التطبيع داخلي فقط ولا يظهر في العرض.
check(ktb2 && ktb2.words.includes('الْكِتَابُ'), `«الْكِتَابُ» رجعت إلى ك-ت-ب`);

// — اختبار 3: الجملة الكاملة «المواقف الصعبة تبني الأشخاص الأقوياء» —
const t3 = analyzeText('المواقف الصعبة تبني الأشخاص الأقوياء', wordIndex, rootIndex);
console.log('\n— اختبار 3: الجملة «المواقف الصعبة تبني الأشخاص الأقوياء» —');
console.log('الناتج الفعلي:', JSON.stringify(t3));
const expected3 = [
  ['المواقف', 'و-ق-ف', 'و-ق-ف', 'مفاعل'],
  ['الصعبة', 'ص-ع-ب', 'ص-ع-ب', 'فعل'],
  ['تبني', 'ب-ن-ي', 'ب-ن-ي', 'تفعل'],
  ['الأشخاص', 'ش-خ-ص', 'ش-خ-ص', 'أفعال'],
  ['الأقوياء', 'ق-و-ي', 'ق-و-و', 'أفعلاء'],
];
for (const [word, display, recorded, weight] of expected3) {
  const g = rootOf(t3, display);
  check(!!g, `«${word}» رجعت إلى الجذر ${display}`);
  if (g) {
    check(g.recorded === recorded, `«${word}»: الرابط على الجذر المسجل ${recorded} (الفعلي: ${g.recorded})`);
    check(g.weight === weight, `«${word}»: الوزن ${weight} (الفعلي: ${g.weight})`);
    check(g.words.includes(word), `«${word}» ظهرت في كلمات الجذر (الفعلي: ${JSON.stringify(g.words)})`);
  }
}
check(t3.roots.length === 5, `خمسة جذور بالظبط (الفعلي: ${t3.roots.length})`);
check(t3.unknown.length === 0, `لا كلمات غير متعرّف عليها (الفعلي: ${JSON.stringify(t3.unknown)})`);

// — اختبار 4: الحروف تبقى «مش متعرّف عليها» —
const t4 = analyzeText('وفي من على هذا', wordIndex, rootIndex);
console.log('\n— اختبار 4: الحروف «وفي من على هذا» —');
console.log('الناتج الفعلي:', JSON.stringify(t4));
check(t4.roots.length === 0, `لا جذور على الإطلاق (الفعلي: ${JSON.stringify(t4.roots)})`);
check(sameSet(t4.unknown, ['وفي', 'من', 'على', 'هذا']), `الأربع حروف في غير المتعرّف عليها — بالصيغة الأصلية («على» لا «علي») (الفعلي: ${JSON.stringify(t4.unknown)})`);

// — اختبار 4ب: عائلة الحرف + الضمير تبقى «مش متعرّف عليها» —
// (فيها/فيهم/منه/عليها/لها/بها كانت تطابق جذورًا موجودة زورًا:
// فيها ← فاعل ← ف-ه-و، وعليه ← «علي» في الفهرس ← ع-ل-و)
const t4b = analyzeText('فيها فيهم منه عليها لها بها', wordIndex, rootIndex);
console.log('\n— اختبار 4ب: «فيها فيهم منه عليها لها بها» —');
console.log('الناتج الفعلي:', JSON.stringify(t4b));
check(t4b.roots.length === 0, `لا جذور على الإطلاق (الفعلي: ${JSON.stringify(t4b.roots)})`);
check(sameSet(t4b.unknown, ['فيها', 'فيهم', 'منه', 'عليها', 'لها', 'بها']), `الست كلمات في غير المتعرّف عليها (الفعلي: ${JSON.stringify(t4b.unknown)})`);

// — اختبار 5 (إلزامي): استأذن → استفعال → أ-ذ-ن (وليس ذ-و-ن) —
const t5 = analyzerRuleBased('استاذن', rootIndex);
console.log('\n— اختبار 5 (إلزامي): استأذن —');
console.log('الناتج الفعلي:', JSON.stringify(t5));
check(!!t5, 'استأذن لها تحليل قواعدي');
if (t5) {
  check(t5.display === 'أ-ذ-ن', `الجذر المعروض أ-ذ-ن (الفعلي: ${t5.display})`);
  check(t5.recorded === 'أ-ذ-ن', `الجذر المسجل أ-ذ-ن (الفعلي: ${t5.recorded})`);
  check(t5.weight === 'استفعال', `الوزن استفعال (الفعلي: ${t5.weight})`);
  check(t5.display !== 'ذ-و-ن' && t5.recorded !== 'ذ-و-ن', 'ليست ذ-و-ن — لو طلعت ذ-و-ن يبقى فشل');
}
const t5b = analyzeText('استأذن', wordIndex, rootIndex);
check(t5b.roots.length === 1 && t5b.roots[0].root === 'أ-ذ-ن', `«استأذن» في حلّل نص تعطي أ-ذ-ن (الفعلي: ${JSON.stringify(t5b.roots)})`);
check(t5b.roots.length === 1 && sameArray(t5b.roots[0].words, ['استأذن']), `«استأذن» تظهر بالصيغة الأصلية لا «استاذن» (الفعلي: ${JSON.stringify(t5b.roots.length ? t5b.roots[0].words : [])})`);

// — اختبار 6 (فخ): تبني → ب-ن-ي وليس ت-ب-ن —
const t6 = analyzerRuleBased('تبني', rootIndex);
console.log('\n— اختبار 6 (فخ): تبني —');
console.log('الناتج الفعلي:', JSON.stringify(t6));
check(!!t6, 'تبني لها تحليل قواعدي');
if (t6) {
  check(t6.display === 'ب-ن-ي', `الجذر ب-ن-ي (الفعلي: ${t6.display})`);
  check(t6.weight === 'تفعل', `الوزن تفعل (الفعلي: ${t6.weight})`);
  check(t6.display !== 'ت-ب-ن' && t6.recorded !== 'ت-ب-ن', 'ليست ت-ب-ن');
}

// — اختبار 7: كلمات البحث الأربع القادمة —
console.log('\n— اختبار 7: كلمات البحث الأربع —');
const searchWords = [
  ['استأذن', 'أ-ذ-ن'],
  ['مكتبة', 'ك-ت-ب'],
  ['مستقيم', 'ق-و-م'],
  ['قيامة', 'ق-و-م'],
];
for (const [word, expected] of searchWords) {
  const r = analyzeText(word, wordIndex, rootIndex);
  const got = r.roots.length ? r.roots[0].root : '(لا شيء)';
  check(got === expected, `«${word}» → ${expected} (الفعلي: ${got})`);
}

console.log('');
if (!ok) {
  console.error('✗ اختبارات القبول فشلت — راجع المطابقة قبل أي نشر');
  process.exit(1);
}
console.log('✓ كل اختبارات القبول ناجحة');
