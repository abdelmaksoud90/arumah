// test-analyzer.mjs — اختبارات قبول محلّل النص («حلّل نص»)
//
// يستخرج نواة المحلل حرفيًا من index.html (بين علامتَي
// ANALYZER-START و ANALYZER-END) ويشغّلها في node على فهرس
// الكلمات الحقيقي data/word-index.json وجذور data/roots.json
// وخريطة الألفاظ data/analyzer-lemmas.json — فيُختبر الكود
// المشحون نفسه لا نسخة منه.
//
// سلوك الحروف (تغيير مقصود من مرحلة «المحلل الصرفي — الكلمة
// الواحدة»، يلغي الاختبار القديم): الحرف (في، من، على، هذا،
// ذلك، لا، فيها...) يُصنَّف الآن نوع «حرف» بلا جذر، ويظهر في
// قائمة `particles` المنفصلة — لكنه يبقى أيضًا في `unknown`
// (توافق رجعي: مستدعو analyzeText القدامى يتوقعونه هناك).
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
const lemmaMap = JSON.parse(readFileSync(join(projectRoot, 'data', 'analyzer-lemmas.json'), 'utf8'));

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
function analyze(text) { return analyzeText(text, wordIndex, rootIndex, lemmaMap); }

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
function analysisOf(result, word) {
  return (result.analyses || []).find((a) => a.orig === word);
}
function segStr(a) {
  return [...a.segmentation.prefixes, a.segmentation.stem, ...a.segmentation.suffixes].join('|');
}

// — اختبار القبول 1 (قديم): «مكتبتي فيها كتاب ومكتوب وكاتب» —
const t1 = analyze('مكتبتي فيها كتاب ومكتوب وكاتب');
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
check(t1.unknown.includes('فيها'), `«فيها» في غير المتعرّف عليها (توافق رجعي — الفعلي: ${JSON.stringify(t1.unknown)})`);
check(t1.unknown.length === 1, `لا كلمات أخرى غير متعرّف عليها (الفعلي: ${JSON.stringify(t1.unknown)})`);
check(t1.particles.includes('فيها'), `«فيها» مصنَّفة حرفًا (الفعلي: ${JSON.stringify(t1.particles)})`);

// — اختبار القبول 2 (قديم): آية البقرة 2:2 —
const t2 = analyze('ذَٰلِكَ الْكِتَابُ لَا رَيْبَ فِيهِ هُدًى لِلْمُتَّقِينَ');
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
for (const w of ['ذَٰلِكَ', 'لَا', 'فِيهِ']) {
  check(t2.particles.includes(w), `«${w}» مصنَّفة حرفًا (الفعلي: ${JSON.stringify(t2.particles)})`);
}
const ktb2 = t2.roots.find((g) => g.root === 'ك-ت-ب');
// «الْكِتَابُ» تطابق عبر (ب) بعد تجريد «ال»، لكن المعروض الآن هو
// الكلمة الأصلية كما كتبها المستخدم — «الْكِتَابُ» بالتشكيل —
// لأن التطبيع داخلي فقط ولا يظهر في العرض.
check(ktb2 && ktb2.words.includes('الْكِتَابُ'), `«الْكِتَابُ» رجعت إلى ك-ت-ب`);

// — اختبار 3: الجملة الكاملة «المواقف الصعبة تبني الأشخاص الأقوياء» —
// ملاحظة: وزن «الصعبة» المعروض الآن «فعلة» (المطابِق الصارم)، لا
// «فعل» (الوزن الأمامي القديم) — لأن وزن المجموعة صار وزن العرض
// (الصارم) لا الوزن الأمامي.
const t3 = analyze('المواقف الصعبة تبني الأشخاص الأقوياء');
console.log('\n— اختبار 3: الجملة «المواقف الصعبة تبني الأشخاص الأقوياء» —');
console.log('الناتج الفعلي:', JSON.stringify(t3));
const expected3 = [
  ['المواقف', 'و-ق-ف', 'و-ق-ف', 'مفاعل'],
  ['الصعبة', 'ص-ع-ب', 'ص-ع-ب', 'فعلة'],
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

// — اختبار 4: الحروف تُصنَّف حرفًا (سلوك جديد) —
const t4 = analyze('وفي من على هذا');
console.log('\n— اختبار 4: الحروف «وفي من على هذا» —');
console.log('الناتج الفعلي:', JSON.stringify(t4));
check(t4.roots.length === 0, `لا جذور على الإطلاق (الفعلي: ${JSON.stringify(t4.roots)})`);
check(sameSet(t4.unknown, ['وفي', 'من', 'على', 'هذا']), `الأربع حروف في غير المتعرّف عليها — بالصيغة الأصلية («على» لا «علي») (توافق رجعي — الفعلي: ${JSON.stringify(t4.unknown)})`);
check(sameSet(t4.particles, ['وفي', 'من', 'على', 'هذا']), `الأربع حروف مصنَّفة حرفًا (الفعلي: ${JSON.stringify(t4.particles)})`);

// — اختبار 4ب: عائلة الحرف + الضمير تُصنَّف حرفًا —
// (فيها/فيهم/منه/عليها/لها/بها كانت تطابق جذورًا موجودة زورًا:
// فيها ← فاعل ← ف-ه-و، وعليه ← «علي» في الفهرس ← ع-ل-و)
const t4b = analyze('فيها فيهم منه عليها لها بها');
console.log('\n— اختبار 4ب: «فيها فيهم منه عليها لها بها» —');
console.log('الناتج الفعلي:', JSON.stringify(t4b));
check(t4b.roots.length === 0, `لا جذور على الإطلاق (الفعلي: ${JSON.stringify(t4b.roots)})`);
check(sameSet(t4b.unknown, ['فيها', 'فيهم', 'منه', 'عليها', 'لها', 'بها']), `الست كلمات في غير المتعرّف عليها (توافق رجعي — الفعلي: ${JSON.stringify(t4b.unknown)})`);
check(sameSet(t4b.particles, ['فيها', 'فيهم', 'منه', 'عليها', 'لها', 'بها']), `الست كلمات مصنَّفة حرفًا (الفعلي: ${JSON.stringify(t4b.particles)})`);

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
const t5b = analyze('استأذن');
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
  const r = analyze(word);
  const got = r.roots.length ? r.roots[0].root : '(لا شيء)';
  check(got === expected, `«${word}» → ${expected} (الفعلي: ${got})`);
}

// — اختبار 8 (جديد): الأمثلة التسعة الإلزامية للمرحلة —
// [كلمة، الجذر المعروض، الوزن المعروض (null = مش متأكد)،
///  الأنواع، التقطيع]
const mandatory = [
  ['بمفرداتها', 'ف-ر-د', 'مفعل', ['اسم'], 'ب|مفرد|ات|ها'],
  ['قرآن', 'ق-ر-أ', 'فعلان', ['اسم'], 'قرآن'],
  ['ومكتبتها', 'ك-ت-ب', 'مفعلة', ['اسم'], 'و|مكتبة|ها'],
  ['والمكتبات', 'ك-ت-ب', 'مفعل', ['اسم'], 'وال|مكتب|ات'],
  ['فاستغفرناهم', 'غ-ف-ر', 'استفعل', ['فعل'], 'ف|استغفر|نا|هم'],
  ['يستخرجون', 'خ-ر-ج', 'يستفعل', ['فعل'], 'يستخرج|ون'],
  ['والسماء', 'س-م-و', 'فعال', ['اسم'], 'وال|سماء'],
  ['الحمد', 'ح-م-د', 'فعل', ['اسم', 'فعل'], 'ال|حمد'],
  ['لله', 'أ-ل-ه', null, ['اسم'], 'ل|الله'],
  ['الرحمن', 'ر-ح-م', 'فعلان', ['اسم'], 'ال|رحمن'],
];
console.log('\n— اختبار 8: الأمثلة التسعة الإلزامية —');
for (const [word, root, weight, types, seg] of mandatory) {
  const r = analyze(word);
  const a = analysisOf(r, word);
  check(!!a && a.kind === 'root', `«${word}» لها جذر (الفعلي: ${JSON.stringify(a && a.kind)})`);
  if (a) {
    check(a.root === root, `«${word}»: الجذر ${root} (الفعلي: ${a.root})`);
    check(a.weight === weight, `«${word}»: الوزن ${weight === null ? '«مش متأكد»' : weight} (الفعلي: ${a.weight})`);
    check(sameSet(a.types, types), `«${word}»: النوع ${types.join('، ')} (الفعلي: ${JSON.stringify(a.types)})`);
    check(segStr(a) === seg, `«${word}»: التقطيع ${seg} (الفعلي: ${segStr(a)})`);
  }
}

// — اختبار 9 (جديد): تعدد الاحتمالات — «كتب» اسم وفعل —
const t9 = analyze('كتب');
console.log('\n— اختبار 9: «كتب» اسم وفعل —');
console.log('الناتج الفعلي:', JSON.stringify(t9));
const a9 = analysisOf(t9, 'كتب');
check(!!a9 && a9.kind === 'root', '«كتب» لها جذر');
if (a9) {
  check(a9.root === 'ك-ت-ب', `الجذر ك-ت-ب (الفعلي: ${a9.root})`);
  check(a9.weight === 'فعل', `الوزن فعل (الفعلي: ${a9.weight})`);
  check(sameSet(a9.types, ['فعل', 'اسم']), `النوعان فعل واسم معًا (الفعلي: ${JSON.stringify(a9.types)})`);
}

// — اختبار 10 (جديد): الجذور الرباعية —
const t10 = analyze('دحرج جهنم');
console.log('\n— اختبار 10: الجذور الرباعية «دحرج جهنم» —');
console.log('الناتج الفعلي:', JSON.stringify(t10));
for (const [word, root] of [['دحرج', 'د-ح-ر-ج'], ['جهنم', 'ج-ه-ن-م']]) {
  const a = analysisOf(t10, word);
  check(!!a && a.kind === 'root', `«${word}» لها جذر`);
  if (a) {
    check(a.root === root, `«${word}»: الجذر ${root} (الفعلي: ${a.root})`);
    check(a.weight === 'فعلل', `«${word}»: الوزن فعلل (الفعلي: ${a.weight})`);
  }
}

// — اختبار 11 (جديد): إصلاحا التراجع — كتبتا وازواجا وأحمد —
const t11 = analyze('كتبتا ازواجا أحمد');
console.log('\n— اختبار 11: «كتبتا ازواجا أحمد» —');
console.log('الناتج الفعلي:', JSON.stringify(t11));
const a11a = analysisOf(t11, 'كتبتا');
check(!!a11a && a11a.root === 'ك-ت-ب', `«كتبتا» → ك-ت-ب لا ب-ت-أ (الفعلي: ${a11a && a11a.root})`);
if (a11a) check(a11a.weight === 'فعل', `«كتبتا»: الوزن فعل (الفعلي: ${a11a.weight})`);
const a11b = analysisOf(t11, 'ازواجا');
check(!!a11b && a11b.root === 'ز-و-ج', `«ازواجا» → ز-و-ج (الفعلي: ${a11b && a11b.root})`);
if (a11b) check(a11b.weight === 'أفعال', `«ازواجا»: الوزن أفعال (الفعلي: ${a11b.weight})`);
const a11c = analysisOf(t11, 'أحمد');
check(!!a11c && a11c.root === 'ح-م-د', `«أحمد» → ح-م-د (الفعلي: ${a11c && a11c.root})`);
if (a11c) check(a11c.weight === 'أفعل', `«أحمد»: الوزن أفعل لا أفعال (الفعلي: ${a11c.weight})`);

// — اختبار 12 (جديد): حروف إضافية وضمائر —
const t12 = analyze('أفمن لا ما هم هو أنت');
console.log('\n— اختبار 12: «أفمن لا ما هم هو أنت» —');
console.log('الناتج الفعلي:', JSON.stringify(t12));
check(t12.roots.length === 0, `لا جذور على الإطلاق (الفعلي: ${JSON.stringify(t12.roots)})`);
for (const w of ['أفمن', 'لا', 'ما']) {
  check(t12.particles.includes(w), `«${w}» مصنَّفة حرفًا (الفعلي: ${JSON.stringify(t12.particles)})`);
}
for (const w of ['هم', 'هو', 'أنت']) {
  check(t12.unknown.includes(w), `«${w}» في غير المتعرّف عليها (ضمير بلا جذر — الفعلي: ${JSON.stringify(t12.unknown)})`);
  check(!t12.particles.includes(w), `«${w}» ليست حرفًا (الفعلي: ${JSON.stringify(t12.particles)})`);
}

// — اختبار 13 (جديد): الإنقاذ بالألفاظ — الكلمات العشر المستهدفة —
// الكلمة الحقيقية في خريطة الألفاظ تُحلَّل كلمةً (جذر ووزن ونوع)
// مع «ممكن تكون حرف» كاحتمال ثانٍ، لا تُرمى حرفًا.
const t13 = analyze('بَنِي وَلِيٍّ ثَمَنًا هَلَكَ أَذًى وَفَّىٰ وَهَنَ مِنِّي أَوْهَنَ كِلَاهُمَا');
console.log('\n— اختبار 13: الإنقاذ بالألفاظ —');
console.log('الناتج الفعلي:', JSON.stringify(t13));
const rescueExpected = [
  ['بَنِي', 'ب-ن-ي'], ['وَلِيٍّ', 'و-ل-ي'], ['ثَمَنًا', 'ث-م-ن'], ['هَلَكَ', 'ه-ل-ك'],
  ['أَذًى', 'أ-ذ-ي'], ['وَفَّىٰ', 'و-ف-ي'], ['وَهَنَ', 'و-ه-ن'], ['مِنِّي', 'م-ن-ي'],
  ['أَوْهَنَ', 'و-ه-ن'], ['كِلَاهُمَا', 'ك-ل-و'],
];
for (const [word, root] of rescueExpected) {
  const a = analysisOf(t13, word);
  check(!!a && a.kind === 'root', `«${word}» لها جذر بعد الإنقاذ (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `«${word}»: الجذر ${root} (الفعلي: ${a.root})`);
    // §71: «ثَمَنًا» صارت عبر خريطة الرسم (مسار index) لا الإنقاذ —
    // التصنيف مؤكد فلا «ممكن تكون حرف». التسع الباقية كما هي.
    if (word === 'ثَمَنًا') {
      check(a.via === 'index', `«ثَمَنًا»: المسار index — خريطة الرسم §71 (الفعلي: ${a.via})`);
      check(a.maybeParticle !== true, `«ثَمَنًا»: بلا «ممكن تكون حرف» — تصنيف مؤكد §71 (الفعلي: ${a.maybeParticle})`);
    } else {
      check(a.via === 'rescue', `«${word}»: المسار rescue (الفعلي: ${a.via})`);
      check(a.maybeParticle === true, `«${word}»: «ممكن تكون حرف» معروضة (الفعلي: ${a.maybeParticle})`);
    }
    check(!t13.particles.includes(word), `«${word}» ليست في الحروف بعد الإنقاذ`);
    check(a.types && a.types.length > 0, `«${word}»: لها نوع (الفعلي: ${JSON.stringify(a.types)})`);
  }
}
check(t13.roots.length === 9, `تسعة جذور مميزة بالظبط (و-ه-ن مرتين: وَهَنَ وأَوْهَنَ) (الفعلي: ${t13.roots.length})`);
const a13whn = (t13.roots || []).find((g) => g.recorded === 'و-ه-ن');
check(!!a13whn && a13whn.words.length === 2, `جذر و-ه-ن يجمع كلمتين (الفعلي: ${a13whn && JSON.stringify(a13whn.words)})`);

// — اختبار 14 (جديد): ضوابط الإنقاذ — حروف وضمائر حقيقية لا تُنقَذ —
// §71: «وكلا» خرجت من القائمة — صارت جذر أ-ك-ل (وَكُلَا).
const t14 = analyze('وفي من على هذا ذلك إلى كلا أفمن فيها فيهم منه عليها لها بها منهم عليه اليه لي لنا وذلك وإلى وفيها منها عليك منك عليهم لعلي إني علي هم وهم هما هو أنت');
console.log('\n— اختبار 14: ضوابط الإنقاذ —');
console.log('الناتج الفعلي:', JSON.stringify(t14));
check(t14.roots.length === 0, `لا جذور على الإطلاق (الفعلي: ${JSON.stringify(t14.roots)})`);
for (const w of ['وفي', 'من', 'على', 'هذا', 'ذلك', 'إلى', 'كلا', 'أفمن', 'فيها', 'فيهم', 'منه', 'عليها', 'لها', 'بها', 'منهم', 'عليه', 'اليه', 'لي', 'لنا', 'وذلك', 'وإلى', 'وفيها', 'منها', 'عليك', 'منك', 'عليهم', 'لعلي', 'إني', 'علي']) {
  check(t14.particles.includes(w), `«${w}» بقيت حرفًا ولم تُنقَذ (الفعلي: ${JSON.stringify(t14.particles)})`);
}
for (const w of ['هم', 'وهم', 'هما', 'هو', 'أنت']) {
  check(t14.unknown.includes(w), `«${w}» في غير المتعرّف عليها (ضمير بلا جذر — الفعلي: ${JSON.stringify(t14.unknown)})`);
  check(!t14.particles.includes(w), `«${w}» ليست حرفًا (الفعلي: ${JSON.stringify(t14.particles)})`);
}
// — اختبار 15 (جديد): قاعدة «اة» — الكلمة المنتهية بـ«اة» يخرج
// جذرها المفضَّل (و ثم ي ثم أ) أول مسجل في roots.json؛ فإن لم
// يوجد أي متغير مسجل يُترَك السلوك الحالي. الفحص على الصيغة
// العارية (تُحفَظ الـة) لا المطبَّعة — فـ«شفاه» (هاء أصلية)
// لا تُعامَل كـ«اة» وتبقى على جذرها ش-ف-ه.
const t15 = analyze('صلاة زكاة حياة الصلاة شفاه مناه قيامة إسلام دعا هدى الزكاة الحياة وزكاة');
console.log('\n— اختبار 15: قاعدة «اة» —');
console.log('الناتج الفعلي:', JSON.stringify(t15));
const ateExpected = [
  ['صلاة', 'ص-ل-و', 'ص-ل-و', 'فعلة'],
  ['زكاة', 'ز-ك-و', 'ز-ك-و', 'فعلة'],
  // Phase 7 — Root Expansion (2026-12-13): «حياة» صارت ح-ي-ي
  // لا ح-ي-و — صيغ §33 دخلت word-index (حيوه/الحيوه ← ح-ي-ي
  // بنسبة المدوّنة الصرفية Hyy) فحلّتها إعادة «اة»←«وة» في
  // الفهرس قبل تفضيل القاعدة، وآيات الحياة وعددها على صفحة
  // ح-ي-ي الآن (quranCount 184).
  ['حياة', 'ح-ي-ي', 'ح-ي-ي', 'فعلة'],
  ['الصلاة', 'ص-ل-و', 'ص-ل-و', 'فعلة'],
  // المرحلة ٤: «الزكاة» انتقلت من الحارس إلى المتوقع — المحلل
  // يعطيها ز-ك-و (فعلة) بعد خطوة (٢أ)؛ و«الحياة» و«وزكاة»
  // معها (الحياة أفعل ← فعلة، وزكاة بلا وزن ← فعلة).
  ['الزكاة', 'ز-ك-و', 'ز-ك-و', 'فعلة'],
  ['الحياة', 'ح-ي-ي', 'ح-ي-ي', 'فعلة'],
  ['وزكاة', 'ز-ك-و', 'ز-ك-و', 'فعلة'],
];
for (const [word, root, recorded, weight] of ateExpected) {
  const a = analysisOf(t15, word);
  check(!!a && a.kind === 'root', `«${word}» لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `«${word}»: الجذر المعروض ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `«${word}»: الجذر المسجل ${recorded} (الفعلي: ${a.recorded})`);
    check(a.weight === weight, `«${word}»: الوزن ${weight} (الفعلي: ${a.weight})`);
  }
}
const ateGuards = [
  ['شفاه', 'ش-ف-ه', 'ش-ف-ه'],
  ['مناه', 'م-ن-ن', 'م-ن-ن'],
  ['قيامة', 'ق-و-م', 'ق-و-م'],
  ['إسلام', 'س-ل-م', 'س-ل-م'],
  ['دعا', 'د-ع-و', 'د-ع-و'],
  ['هدى', 'ه-د-ي', 'ه-د-ي'],
];
for (const [word, root, recorded] of ateGuards) {
  const a = analysisOf(t15, word);
  check(!!a && a.kind === 'root', `«${word}» لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `«${word}»: بقيت على ${root} بلا تغيير (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `«${word}»: المسجل ${recorded} بلا تغيير (الفعلي: ${a.recorded})`);
  }
}
// — اختبار 16 (جديد): قاعدة «ية» — الياء حرف أصلي أم لاحقة «ية».
// (أ) «آية»: الباقي «اي» بعد تجريد البادئة → أ-ي-و؛ والفرز
// بالشدة في الأصل: «أَيُّهَ» (بشدة) تبقى حرفًا. (ب) تجريد «ية»:
// جذع 4 حروف يُحذف منه الألف (ثمان ← ثمن) أو جذع حرفين + ي
// (وص ← وصي)؛ بلا رجوع إلى واو وبلا جذع 3 حروف فيه ألف.
const t16 = analyze('آية لآية بآية وآية الآية وثمانية أَيُّهَ الولاية عليه فيه حمية خافية جارية');
console.log('\n— اختبار 16: قاعدة «ية» —');
console.log('الناتج الفعلي:', JSON.stringify(t16));
const yehExpected = [
  ['آية', 'أ-ي-و', 'أ-ي-و', 'فعلة'],
  ['لآية', 'أ-ي-و', 'أ-ي-و', 'فعلة'],
  ['بآية', 'أ-ي-و', 'أ-ي-و', 'فعلة'],
  ['وآية', 'أ-ي-و', 'أ-ي-و', 'فعلة'],
  ['الآية', 'أ-ي-و', 'أ-ي-و', 'فعلة'],
  // وثمانية: الجذر ث-م-ن صحيح، والوزن «مش متأكد» لأن «فعالية»
  // ليست في قائمة الأوزان الصارمة (42 وزنًا) — مسجَّل بصراحة.
  ['وثمانية', 'ث-م-ن', 'ث-م-ن', null],
];
for (const [word, root, recorded, weight] of yehExpected) {
  const a = analysisOf(t16, word);
  check(!!a && a.kind === 'root', `«${word}» لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `«${word}»: الجذر المعروض ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `«${word}»: الجذر المسجل ${recorded} (الفعلي: ${a.recorded})`);
    check(a.weight === weight, `«${word}»: الوزن ${weight === null ? '«مش متأكد»' : weight} (الفعلي: ${a.weight})`);
  }
}
// الفرز: «أَيُّهَ» (بشدة) حرف بلا جذر؛ والحراس بلا تغيير —
// ما عدا حمية/خافية/جارية: صارت على جذور بند البيانات (§33).
check(analysisOf(t16, 'أَيُّهَ') && analysisOf(t16, 'أَيُّهَ').kind === 'particle', '«أَيُّهَ» (بشدة) بقيت حرفًا بلا جذر — الفرز بالشدة');
check(t16.particles.includes('أَيُّهَ'), '«أَيُّهَ» في قائمة الحروف');
const yehGuards = [
  ['الولاية', 'و-ل-ي', 'و-ل-ي'],
  ['حمية', 'ح-م-ي', 'ح-م-ي'],
  ['خافية', 'خ-ف-ي', 'خ-ف-ي'],
  ['جارية', 'ج-ر-ي', 'ج-ر-ي'],
];
for (const [word, root, recorded] of yehGuards) {
  const a = analysisOf(t16, word);
  check(!!a && a.kind === 'root', `«${word}» لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `«${word}»: على ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `«${word}»: المسجل ${recorded} (الفعلي: ${a.recorded})`);
  }
}
for (const w of ['عليه', 'فيه']) {
  check(t16.particles.includes(w), `«${w}» بقيت حرفًا ولم تُنقَذ (الفعلي: ${JSON.stringify(t16.particles)})`);
}

// — اختبار 17 (جديد): حروف السوابق — سابقة (و/ف/ل/ب/ك) + نواة
// حرفية/ضميرية (من، هم، ان، ما، ها، ه، دي) ← حرف بلا جذر وبلا
// وزن، قبل أي مطابقة أوزان. النواة «ان» بشرط الهمزة في الرسم
// الأصلي (أ/إ) — فَإِنَّ/بِأَنَّ/لِأَنَّ/كَأَنَّ حرف، أما فَانٍ
// (55:26، بلا همزة) فيبقى ف-ن-ي؛ ونفس الشرط يحمي كَانَ.
// «نا» و«ك» خارج القايمة (تكسرون كنا/فك).
const t17 = analyze('لَمَنِ فَمَنْ فَهُمْ فَإِنَّ لِمَا لَدَى بِأَنَّ بِمَنْ كَمَنْ لِأَنْ كَأَنَّ فَانٍ كَانَ كُنَّا فَكُّ ومن عنهم منهم بهم لهم لنا فيه عليه إليه فما بما كما منها فيها بها لها إليك عليك به لك');
console.log('\n— اختبار 17: حروف السوابق —');
console.log('الناتج الفعلي:', JSON.stringify(t17));
for (const w of ['لَمَنِ', 'فَمَنْ', 'فَهُمْ', 'فَإِنَّ', 'لِمَا', 'لَدَى', 'بِأَنَّ', 'بِمَنْ', 'كَمَنْ', 'لِأَنْ', 'كَأَنَّ']) {
  const a = analysisOf(t17, w);
  check(!!a && a.kind === 'particle', `«${w}» حرف بلا جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.recorded == null, `«${w}»: بلا جذر مسجل (الفعلي: ${a.recorded})`);
    check(a.weight == null, `«${w}»: بلا وزن — الحرف مالوش وزن (الفعلي: ${a.weight})`);
  }
  check(t17.particles.includes(w), `«${w}» في قائمة الحروف`);
}
// الحراس: فَانٍ (بلا همزة) يبقى ف-ن-ي؛ كَانَ/كُنَّا ك-و-ن؛ فَكُّ ف-ك-ك.
const ppGuards = [
  ['فَانٍ', 'ف-ن-ي', 'ف-ن-ي'],
  ['كَانَ', 'ك-و-ن', 'ك-و-ن'],
  ['كُنَّا', 'ك-و-ن', 'ك-و-ن'],
  ['فَكُّ', 'ف-ك-ك', 'ف-ك-ك'],
];
for (const [word, root, recorded] of ppGuards) {
  const a = analysisOf(t17, word);
  check(!!a && a.kind === 'root', `«${word}» لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `«${word}»: على ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `«${word}»: المسجل ${recorded} (الفعلي: ${a.recorded})`);
  }
}
// العشرون بقيت حروفًا.
for (const w of ['ومن', 'عنهم', 'منهم', 'بهم', 'لهم', 'لنا', 'فيه', 'عليه', 'إليه', 'فما', 'بما', 'كما', 'منها', 'فيها', 'بها', 'لها', 'إليك', 'عليك', 'به', 'لك']) {
  check(t17.particles.includes(w), `«${w}» بقيت حرفًا (الفعلي: ${JSON.stringify(t17.particles)})`);
}

// — اختبار 18 (جديد): قاعدة الشدة المضيَّقة (§38) —
// الهيكل بعد شيل سابقة واحدة يبدأ بـ«أ» + شدة على الحرف
// الأخير + الحرف مش متكرر في الجذر المرجَع + المرشَّح
// المضعّف مسجل — يتقدَّم الجذر المضعّف. 5 صيغ / 8 توكنات
// بالظبط، صفر كسر: كُنَّ/صَلِّ/مِتُّ محميّة لأن هيكلها لا
// يبدأ بـ«أ». والـ101 الصح ما اتغيروش؛ قال/أعدّ/أشدّ زي
// ما هم؛ وقَلَّ (4:7) كان بيفضل ق-و-ل — المقابل المقيس
// للتضييق — حتى §44: خريطة الرسم الدقيق غيّرته إلى ق-ل-ل
// (انظر اختبار 20).
const t18 = analyze('أُهِلَّ أَثُمَّ أَقَلَّ وَأَمَرُّ أَشَرٌّ');
console.log('\n— اختبار 18: قاعدة الشدة المضيَّقة (§38) —');
console.log('الناتج الفعلي:', JSON.stringify(t18));
const shadda8 = [
  ['أُهِلَّ', 'ه-ل-ل', 'ه-ل-ل'],
  ['أَثُمَّ', 'ث-م-م', 'ث-م-م'],
  ['أَقَلَّ', 'ق-ل-ل', 'ق-ل-ل'],
  ['وَأَمَرُّ', 'م-ر-ر', 'م-ر-ر'],
  ['أَشَرٌّ', 'ش-ر-ر', 'ش-ر-ر'],
];
for (const [word, root, recorded] of shadda8) {
  const a = analysisOf(t18, word);
  check(!!a && a.kind === 'root', `«${word}» لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `«${word}»: على ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `«${word}»: المسجل ${recorded} (الفعلي: ${a.recorded})`);
    check(a.weight === 'أفعل', `«${word}»: الوزن «أفعل» (الفعلي: ${a.weight})`);
  }
}
// الـ101 الصح (الـ35 صيغة من بوابة §37 (ج)) — ولا واحدة اتغيرت.
const t18b = analyze('أَشَدُّ أَشَدَّ أَحَقُّ وَأَعَدَّ أَعَدَّ أَضَلُّ أُحِلَّ أَضَلَّ وَأَضَلُّ أَظُنُّ وَأَشَدَّ أَحَلَّ أَحَبُّ أَسَرَّ وَأَضَلَّ أَشَدِّ أَلَدُّ وَأَحَلَّ أَحَسَّ وَأُحِلَّ وَأَشَدُّ أُحِبُّ أَحَبَّ أَحَقٌّ وَالْأَصَمِّ أَعَزُّ أَشَقُّ وَأَعَزُّ وَأَهُشُّ أَشُقَّ أَضِلُّ أَحَقَّ الْأَعَزُّ الْأَذَلَّ وَأَقَلُّ');
const sup101 = [
  ['أَشَدُّ', 'ش-د-د'], ['أَشَدَّ', 'ش-د-د'], ['أَحَقُّ', 'ح-ق-ق'],
  ['وَأَعَدَّ', 'ع-د-د'], ['أَعَدَّ', 'ع-د-د'], ['أَضَلُّ', 'ض-ل-ل'],
  ['أُحِلَّ', 'ح-ل-ل'], ['أَضَلَّ', 'ض-ل-ل'], ['وَأَضَلُّ', 'ض-ل-ل'],
  ['أَظُنُّ', 'ظ-ن-ن'], ['وَأَشَدَّ', 'ش-د-د'], ['أَحَلَّ', 'ح-ل-ل'],
  ['أَحَبُّ', 'ح-ب-ب'], ['أَسَرَّ', 'س-ر-ر'], ['وَأَضَلَّ', 'ض-ل-ل'],
  ['أَشَدِّ', 'ش-د-د'], ['أَلَدُّ', 'ل-د-د'], ['وَأَحَلَّ', 'ح-ل-ل'],
  ['أَحَسَّ', 'ح-س-س'], ['وَأُحِلَّ', 'ح-ل-ل'], ['وَأَشَدُّ', 'ش-د-د'],
  ['أُحِبُّ', 'ح-ب-ب'], ['أَحَبَّ', 'ح-ب-ب'], ['أَحَقٌّ', 'ح-ق-ق'],
  ['وَالْأَصَمِّ', 'ص-م-م'], ['أَعَزُّ', 'ع-ز-ز'], ['أَشَقُّ', 'ش-ق-ق'],
  ['وَأَعَزُّ', 'ع-ز-ز'], ['وَأَهُشُّ', 'ه-ش-ش'], ['أَشُقَّ', 'ش-ق-ق'],
  ['أَضِلُّ', 'ض-ل-ل'], ['أَحَقَّ', 'ح-ق-ق'], ['الْأَعَزُّ', 'ع-ز-ز'],
  ['الْأَذَلَّ', 'ذ-ل-ل'], ['وَأَقَلُّ', 'ق-ل-ل'],
];
for (const [word, root] of sup101) {
  const a = analysisOf(t18b, word);
  check(!!a && a.kind === 'root' && a.recorded === root, `§38: «${word}» من الـ101 بقيت ${root} (الفعلي: ${a && a.recorded})`);
}
// قال/قل/أعدّ/أشدّ — وقَلَّ كان بيفضل ق-و-ل (تضييق §38) حتى
// §44: خريطة الرسم الدقيق غيّرته إلى ق-ل-ل (5 مدخلات).
const t18c = analyze('قَالَ قُلْ قَلَّ أَعَدَّ أَشَدُّ');
for (const [word, root] of [['قَالَ', 'ق-و-ل'], ['قُلْ', 'ق-و-ل'], ['قَلَّ', 'ق-ل-ل'], ['أَعَدَّ', 'ع-د-د'], ['أَشَدُّ', 'ش-د-د']]) {
  const a = analysisOf(t18c, word);
  check(!!a && a.kind === 'root' && a.recorded === root, `§38: «${word}» على ${root} (الفعلي: ${a && a.recorded})`);
}
// المكتوبة: الأربع بيتصلّحوا؛ كنّ/متّ/صلّ محميّين.
// §40 غيّر صفّي «الحيّ»/«اليمّ» هنا (كانا ل-ح-ي/ل-ح-و و
// أ-ل-م/أ-ل-م في §38) — القاعدة (ج3) بتطبّق عليهما.
const t18d = analyze('أقرّ أمدّ أتمّ أمرّ أقلّ كنّ متّ صلّ قلّ الحيّ اليمّ');
for (const [word, root, recorded] of [['أقرّ', 'ق-ر-ر', 'ق-ر-ر'], ['أمدّ', 'م-د-د', 'م-د-د'], ['أتمّ', 'ت-م-م', 'ت-م-م'], ['أمرّ', 'م-ر-ر', 'م-ر-ر'], ['أقلّ', 'ق-ل-ل', 'ق-ل-ل'], ['كنّ', 'ك-و-ن', 'ك-و-ن'], ['متّ', 'م-و-ت', 'م-و-ت'], ['قلّ', 'ق-ل-ل', 'ق-ل-ل'], ['الحيّ', 'ح-ي-ي', 'ح-ي-ي'], ['اليمّ', 'ي-م-م', 'ي-م-م']]) {
  const a = analysisOf(t18d, word);
  check(!!a && a.kind === 'root', `§38: «${word}» لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `§38: «${word}» المعروض ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `§38: «${word}» المسجل ${recorded} (الفعلي: ${a.recorded})`);
  }
}
check(analysisOf(t18d, 'صلّ') && analysisOf(t18d, 'صلّ').kind === 'unknown', '§38: «صلّ» المكتوبة «مش متعرّف عليها» (الفعلي: ' + (analysisOf(t18d, 'صلّ') && analysisOf(t18d, 'صلّ').kind) + ')');

// — اختبار 19 (جديد): قاعدة (ج3) — «ال» + C1C2ّ (§40) —
// الهيكل بعد شيل سابقة طويلة واحدة يبدأ بـ«ال» + حرفين،
// والشدة على الأخير + الحرف مش متكرر في الجذر المرجَع +
// المرشَّح المضعّف مسجل — يتقدَّم الجذر المضعّف. 6 صيغ /
// 21 توكنًا بالظبط، صفر كسر: الحيّ ×13 ← ح-ي-ي، اليمّ
// ×8 ← ي-م-م. الحرّاس: الربّ (ب متكررة في ر-ب-ب) وكنّ/
// متّ/صلّ (بلا «ال») والضالّ (3 حروف بعد «ال») ما
// اتلمسوش. الوزن null للصيغ الـ6 — القاعدة بتشتغل قبل
// التقطيع والوزن فيُحسبان على الجذر الجديد فما بيلاقوش
// وزنًا (اليمّ كان «فعيل» تحت أ-ل-م، ولِلْحَيِّ كان
// «فعيل» تحت ل-ح-و — أثر مقيس ومعلَن، مش كسر).
const t19 = analyze('الْحَيُّ الْحَيَّ الْحَيِّ لِلْحَيِّ الْيَمِّ الْيَمُّ');
console.log('\\n— اختبار 19: قاعدة (ج3) — «ال» + C1C2ّ (§40) —');
console.log('الناتج الفعلي:', JSON.stringify(t19));
const al21 = [
  ['الْحَيُّ', 'ح-ي-ي', 'ح-ي-ي'],
  ['الْحَيَّ', 'ح-ي-ي', 'ح-ي-ي'],
  ['الْحَيِّ', 'ح-ي-ي', 'ح-ي-ي'],
  ['لِلْحَيِّ', 'ح-ي-ي', 'ح-ي-ي'],
  ['الْيَمِّ', 'ي-م-م', 'ي-م-م'],
  ['الْيَمُّ', 'ي-م-م', 'ي-م-م'],
];
for (const [word, root, recorded] of al21) {
  const a = analysisOf(t19, word);
  check(!!a && a.kind === 'root', `§40: «${word}» لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `§40: «${word}»: على ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `§40: «${word}»: المسجل ${recorded} (الفعلي: ${a.recorded})`);
    check(a.weight === null, `§40: «${word}»: الوزن null (الفعلي: ${a.weight})`);
  }
}
// المكتوبة والحرّاس.
const t19b = analyze('الحيّ اليمّ الربّ الضالّ كنّ متّ صلّ');
for (const [word, root, recorded] of [['الحيّ', 'ح-ي-ي', 'ح-ي-ي'], ['اليمّ', 'ي-م-م', 'ي-م-م'], ['الربّ', 'ر-ب-ب', 'ر-ب-ب'], ['الضالّ', 'ض-أ-ل', 'ض-أ-ل'], ['كنّ', 'ك-و-ن', 'ك-و-ن'], ['متّ', 'م-و-ت', 'م-و-ت']]) {
  const a = analysisOf(t19b, word);
  check(!!a && a.kind === 'root', `§40: «${word}» لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `§40: «${word}» المعروض ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `§40: «${word}» المسجل ${recorded} (الفعلي: ${a.recorded})`);
  }
}
check(analysisOf(t19b, 'صلّ') && analysisOf(t19b, 'صلّ').kind === 'unknown', '§40: «صلّ» المكتوبة «مش متعرّف عليها» (الفعلي: ' + (analysisOf(t19b, 'صلّ') && analysisOf(t19b, 'صلّ').kind) + ')');
// الدالة نفسها + الحرّاس على مستوى الدالة.
const analyzerAlGeminate = ctx.analyzerAlGeminate;
check(typeof analyzerAlGeminate === 'function', '§40: analyzerAlGeminate موجودة');
check(analyzerAlGeminate('الحيّ', 'ل-ح-و', rootIndex) === 'ح-ي-ي', '§40: analyzerAlGeminate(الحيّ، ل-ح-و) = ح-ي-ي');
check(analyzerAlGeminate('اليمّ', 'أ-ل-م', rootIndex) === 'ي-م-م', '§40: analyzerAlGeminate(اليمّ، أ-ل-م) = ي-م-م');
check(analyzerAlGeminate('الربّ', 'ر-ب-ب', rootIndex) === null, '§40: analyzerAlGeminate(الربّ، ر-ب-ب) = null (الحارس occ ≥ 2)');
check(analyzerAlGeminate('كنّ', 'ك-و-ن', rootIndex) === null, '§40: analyzerAlGeminate(كنّ، ك-و-ن) = null (بلا «ال»)');
check(analyzerAlGeminate('الضالّ', 'ض-أ-ل', rootIndex) === null, '§40: analyzerAlGeminate(الضالّ، ض-أ-ل) = null (3 حروف بعد «ال»)');
check(analyzerAlGeminate('أَلِيمٌ', 'أ-ل-م', rootIndex) === null, '§40: analyzerAlGeminate(أَلِيمٌ، أ-ل-م) = null (بلا شدة)');

// — اختبار 20 (جديد): خريطة الرسم الدقيق (§44) —
// 5 مدخلات بيانات خالصة (ليست قاعدة): مفتاح كل مدخل الرسم
// بعد شيل الحركات مع إبقاء الشدة وموضعها — فالمكتوبة «قلّ»
// بلا حركات تطابق «قَلَّ» المشكَّلة، وموضع الشدة يفرّق
// بِشَرٍّ (شدة على ر) عن بَشِّرِ/بُشِّرَ (شدة على ش).
// 5 صيغ / 11 توكنًا بالظبط، صفر كسر: الصيغ المجاورة تحت
// المفاتيح نفسها (قُلْ/يُرِدْ/يَدْعُ/بَشَرٌ/بَشِّرِ/بُشِّرَ/
// فَصَلَ/فَصَّلَ/فَصْلٌ) ما اتلمستش. الوزن يُحسب على الجذر
// الجديد: قَلَّ «فعل»، يُرَدُّ/يَدُعُّ «يفعل (مضارع)» —
// وبِشَرٍّ/فَصَلِّ الوزن null («مش متأكد»).
const t20 = analyze('قَلَّ يُرَدُّ يَدُعُّ بِشَرٍّ فَصَلِّ');
console.log('\n— اختبار 20: خريطة الرسم الدقيق (§44) —');
console.log('الناتج الفعلي:', JSON.stringify(t20));
const map11 = [
  ['قَلَّ', 'ق-ل-ل', 'ق-ل-ل', 'فعل'],
  ['يُرَدُّ', 'ر-د-د', 'ر-د-د', 'يفعل (مضارع)'],
  ['يَدُعُّ', 'د-ع-ع', 'د-ع-ع', 'يفعل (مضارع)'],
  ['بِشَرٍّ', 'ش-ر-ر', 'ش-ر-ر', null],
  ['فَصَلِّ', 'ص-ل-و', 'ص-ل-و', null],
];
for (const [word, root, recorded, weight] of map11) {
  const a = analysisOf(t20, word);
  check(!!a && a.kind === 'root', `§44: «${word}» لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `§44: «${word}»: على ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `§44: «${word}»: المسجل ${recorded} (الفعلي: ${a.recorded})`);
    check(a.weight === weight, `§44: «${word}»: الوزن ${weight === null ? '«مش متأكد»' : '«' + weight + '»'} (الفعلي: ${a.weight === null ? '«مش متأكد»' : '«' + a.weight + '»'})`);
  }
}
// الصيغ المجاورة تحت المفاتيح نفسها — بلا أي تغيير.
const t20b = analyze('قُلْ قُلِ يُرِدْ يُرِدِ يَدْعُ بَشَرٌ بَشِّرِ بَشَرٍ بُشِّرَ فَصَلَ فَصَّلَ فَصْلٌ');
for (const [word, root] of [['قُلْ', 'ق-و-ل'], ['قُلِ', 'ق-و-ل'], ['يُرِدْ', 'ر-و-د'], ['يُرِدِ', 'ر-و-د'], ['يَدْعُ', 'د-ع-و'], ['بَشَرٌ', 'ب-ش-ر'], ['بَشِّرِ', 'ب-ش-ر'], ['بَشَرٍ', 'ب-ش-ر'], ['بُشِّرَ', 'ب-ش-ر'], ['فَصَلَ', 'ف-ص-ل'], ['فَصَّلَ', 'ف-ص-ل'], ['فَصْلٌ', 'ف-ص-ل']]) {
  const a = analysisOf(t20b, word);
  check(!!a && a.kind === 'root' && a.recorded === root, `§44: «${word}» المجاورة بقيت ${root} (الفعلي: ${a && a.recorded})`);
}
// المكتوبة العارية (بلا حركات): نفس الجذور — المفتاح بعد
// شيل الحركات مع إبقاء الشدة.
const t20c = analyze('قلّ يردّ يدعّ بشرّ فصلّ');
for (const [word, root, recorded] of [['قلّ', 'ق-ل-ل', 'ق-ل-ل'], ['يردّ', 'ر-د-د', 'ر-د-د'], ['يدعّ', 'د-ع-ع', 'د-ع-ع'], ['بشرّ', 'ش-ر-ر', 'ش-ر-ر'], ['فصلّ', 'ص-ل-و', 'ص-ل-و']]) {
  const a = analysisOf(t20c, word);
  check(!!a && a.kind === 'root', `§44: «${word}» المكتوبة لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `§44: «${word}» المكتوبة: على ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `§44: «${word}» المكتوبة: المسجل ${recorded} (الفعلي: ${a.recorded})`);
  }
}
// الدالتان نفسيهما + موضع الشدة في المفتاح.
const analyzerSpellingMapLookup = ctx.analyzerSpellingMapLookup;
const analyzerSpellingMapKey = ctx.analyzerSpellingMapKey;
check(typeof analyzerSpellingMapLookup === 'function', '§44: analyzerSpellingMapLookup موجودة');
check(typeof analyzerSpellingMapKey === 'function', '§44: analyzerSpellingMapKey موجودة');
check(analyzerSpellingMapLookup('قَلَّ') === 'ق-ل-ل', '§44: lookup(قَلَّ) = ق-ل-ل');
check(analyzerSpellingMapLookup('يُرَدُّ') === 'ر-د-د', '§44: lookup(يُرَدُّ) = ر-د-د');
check(analyzerSpellingMapLookup('بِشَرٍّ') === 'ش-ر-ر', '§44: lookup(بِشَرٍّ) = ش-ر-ر');
check(analyzerSpellingMapLookup('فَصَلِّ') === 'ص-ل-و', '§44: lookup(فَصَلِّ) = ص-ل-و');
check(analyzerSpellingMapLookup('بَشِّرِ') === null, '§44: lookup(بَشِّرِ) = null (شدة على ش — مفتاح تانٍ)');
check(analyzerSpellingMapLookup('بُشِّرَ') === null, '§44: lookup(بُشِّرَ) = null (شدة على ش — مفتاح تانٍ)');
check(analyzerSpellingMapLookup('فَصَّلَ') === null, '§44: lookup(فَصَّلَ) = null (شدة على ص — مفتاح تانٍ)');
check(analyzerSpellingMapLookup('قُلْ') === null, '§44: lookup(قُلْ) = null (بلا شدة)');
check(analyzerSpellingMapKey('بِشَرٍّ') === 'بشرّ', '§44: key(بِشَرٍّ) = «بشرّ» (شدة على ر)');
check(analyzerSpellingMapKey('بَشِّرِ') === 'بشّر', '§44: key(بَشِّرِ) = «بشّر» (شدة على ش — مفتاح مختلف)');
check(analyzerSpellingMapKey('فَصَلِّ') === 'فصلّ', '§44: key(فَصَلِّ) = «فصلّ»');
check(analyzerSpellingMapKey('فَصَّلَ') === 'فصّل', '§44: key(فَصَّلَ) = «فصّل» (مفتاح مختلف)');


// — اختبار 21 (جديد): نقطة الاستشارة المبكرة + 11 مدخلًا جديدًا (§46) —
// الصيغ بلا جذر (الخمسة + فمن + مننا + وكلا + الصيغة التالتة):
// 12 صيغة / 25 توكنًا، صفر كسر. المفتاح بعد شيل الحركات مع
// إبقاء الشدة وموضعها — فالمكتوبة «من» بلا شدة ما تطلقش.
// §71: «كلّا» دخلت الخريطة بمفتاح التشكيل الكامل فكُلًّا ×5
// صارت جذرًا (القيد المسجل اتحل)؛ وكَلَّا ×33 ما زالت حرفًا.
// الأوزان المقيسة على الكود الحقيقي: هَمَّ/حَيَّ/حَيٍّ/مَنَّ «فعل»،
// مَنَنَّا «فعّل»، تُشَاقُّونَ/تَحَاضُّونَ «تفاعل»، وَهَمَّ/فَمَنَّ/
// أَتُحَاجُّونِّي/فَلَنُحْيِيَنَّهُ/وَكُلًّا null («مش متأكد» — بند
// الأوزان، مش دلوقتي).
const t21 = analyze('هَمَّ وَهَمَّ حَيَّ حَيٍّ مَنَّ فَمَنَّ مَنَنَّا وَكُلًّا أَتُحَاجُّونِّي تُشَاقُّونَ تَحَاضُّونَ فَلَنُحْيِيَنَّهُ');
console.log('\n— اختبار 21: نقطة الاستشارة المبكرة + 11 مدخلًا (§46) —');
const map12 = [
  ['هَمَّ', 'ه-م-م', 'ه-م-م', 'فعل'],
  ['وَهَمَّ', 'ه-م-م', 'ه-م-م', null],
  ['حَيَّ', 'ح-ي-ي', 'ح-ي-ي', 'فعل'],
  ['حَيٍّ', 'ح-ي-ي', 'ح-ي-ي', 'فعل'],
  ['مَنَّ', 'م-ن-ن', 'م-ن-ن', 'فعل'],
  ['فَمَنَّ', 'م-ن-ن', 'م-ن-ن', null],
  ['مَنَنَّا', 'م-ن-ن', 'م-ن-ن', 'فعّل'],
  ['وَكُلًّا', 'ك-ل-ل', 'ك-ل-ل', null],
  ['أَتُحَاجُّونِّي', 'ح-ج-ج', 'ح-ج-ج', null],
  ['تُشَاقُّونَ', 'ش-ق-ق', 'ش-ق-ق', 'تفاعل'],
  ['تَحَاضُّونَ', 'ح-ض-ض', 'ح-ض-ض', 'تفاعل'],
  ['فَلَنُحْيِيَنَّهُ', 'ح-ي-ي', 'ح-ي-ي', null],
];
for (const [word, root, recorded, weight] of map12) {
  const a = analysisOf(t21, word);
  check(!!a && a.kind === 'root', `§46: «${word}» لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `§46: «${word}»: على ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `§46: «${word}»: المسجل ${recorded} (الفعلي: ${a.recorded})`);
    check(a.weight === weight, `§46: «${word}»: الوزن ${weight === null ? '«مش متأكد»' : '«' + weight + '»'} (الفعلي: ${a.weight === null ? '«مش متأكد»' : '«' + a.weight + '»'})`);
  }
}
// الجيران تحت المفاتيح نفسها — بلا أي تغيير: ضمائر unknown
// وحروف particle، بلا جذر — إلا «وَكُلَا» (§71: صارت جذر أ-ك-ل).
const t21b = analyze('هُمُ هُمْ وَهُمْ مَنِ مَنْ مِنَ مِنْ فَمَنِ فَمَنْ فَمِنَ فَمِنْ وَكُلَا');
for (const [word, kind] of [
  ['هُمُ', 'unknown'],
  ['هُمْ', 'unknown'],
  ['وَهُمْ', 'unknown'],
  ['مَنِ', 'particle'],
  ['مَنْ', 'particle'],
  ['مِنَ', 'particle'],
  ['مِنْ', 'particle'],
  ['فَمَنِ', 'particle'],
  ['فَمَنْ', 'particle'],
  ['فَمِنَ', 'particle'],
  ['فَمِنْ', 'particle'],
]) {
  const a = analysisOf(t21b, word);
  check(!!a && a.kind === kind && (a.recorded || a.root) == null,
    `§46: «${word}» الجارة بقيت ${kind} بلا جذر (الفعلي: ${a && a.kind}/${a && (a.recorded || a.root)})`);
}
{
  const a21bWk = analysisOf(t21b, 'وَكُلَا');
  check(!!a21bWk && a21bWk.kind === 'root' && a21bWk.root === 'أ-ك-ل',
    `§71: «وَكُلَا» الجارة صارت جذر أ-ك-ل (الفعلي: ${a21bWk && a21bWk.kind}/${a21bWk && a21bWk.root})`);
}
// كَلَّا ×33 حرف كما هي؛ وكُلًّا ×5 صارت جذرًا بمفتاح التشكيل الكامل
// §71 (القيد المسجل اتحل — المفتاح الكامل يفرّقها عن كَلَّا)؛
// والمكتوبة «من» بلا شدة حرف.
const t21c = analyze('كَلَّا كُلًّا مِنْ');
for (const [word, kind] of [['كَلَّا', 'particle'], ['مِنْ', 'particle']]) {
  const a = analysisOf(t21c, word);
  check(!!a && a.kind === kind && (a.recorded || a.root) == null,
    `§46: «${word}» بقيت ${kind} بلا جذر (الفعلي: ${a && a.kind})`);
}
{
  const a21cK = analysisOf(t21c, 'كُلًّا');
  check(!!a21cK && a21cK.kind === 'root' && a21cK.root === 'ك-ل-ل',
    `§71: «كُلًّا» صارت جذر ك-ل-ل (الفعلي: ${a21cK && a21cK.kind}/${a21cK && a21cK.root})`);
}
// المكتوبة العارية (بلا حركات): نفس الجذور — المفتاح بعد
// شيل الحركات مع إبقاء الشدة.
const t21d = analyze('همّ وهمّ حيّ منّ فمنّ مننّا وكلّا اتحاجّونّي تشاقّون تحاضّون فلنحيينّه');
for (const [word, root, recorded] of [
  ['همّ', 'ه-م-م', 'ه-م-م'],
  ['وهمّ', 'ه-م-م', 'ه-م-م'],
  ['حيّ', 'ح-ي-ي', 'ح-ي-ي'],
  ['منّ', 'م-ن-ن', 'م-ن-ن'],
  ['فمنّ', 'م-ن-ن', 'م-ن-ن'],
  ['مننّا', 'م-ن-ن', 'م-ن-ن'],
  ['وكلّا', 'ك-ل-ل', 'ك-ل-ل'],
  ['اتحاجّونّي', 'ح-ج-ج', 'ح-ج-ج'],
  ['تشاقّون', 'ش-ق-ق', 'ش-ق-ق'],
  ['تحاضّون', 'ح-ض-ض', 'ح-ض-ض'],
  ['فلنحيينّه', 'ح-ي-ي', 'ح-ي-ي'],
]) {
  const a = analysisOf(t21d, word);
  check(!!a && a.kind === 'root', `§46: «${word}» المكتوبة لها جذر (الفعلي: ${a && a.kind})`);
  if (a) {
    check(a.root === root, `§46: «${word}» المكتوبة: على ${root} (الفعلي: ${a.root})`);
    check(a.recorded === recorded, `§46: «${word}» المكتوبة: المسجل ${recorded} (الفعلي: ${a.recorded})`);
  }
}
// lookup مباشر: المدخلات الجديدة تطلق، وكُلًّا/كَلَّا/مِنْ لا.
check(analyzerSpellingMapLookup('مَنَنَّا') === 'م-ن-ن', '§46: lookup(مَنَنَّا) = م-ن-ن');
check(analyzerSpellingMapLookup('وَكُلًّا') === 'ك-ل-ل', '§46: lookup(وَكُلًّا) = ك-ل-ل');
check(analyzerSpellingMapLookup('أَتُحَاجُّونِّي') === 'ح-ج-ج', '§46: lookup(أَتُحَاجُّونِّي) = ح-ج-ج');
check(analyzerSpellingMapLookup('كَلَّا') === null, '§46: lookup(كُلًّا) = null (قيد مسجل — تصادم مع كَلَّا)');
check(analyzerSpellingMapLookup('كُلًّا') === 'ك-ل-ل', '§71: lookup(كُلًّا) = ك-ل-ل (القيد اتحل بمفتاح التشكيل الكامل؛ كَلَّا ما زالت null)');
check(analyzerSpellingMapLookup('مِنْ') === null, '§46: lookup(مِنْ) = null (بلا شدة)');


// — §53: تركيب «جذر + حرف» — الأربعون حرفًا بلا جذر وبلا وزن —
// الصيغ المشكَّلة مأخوذة حرفيًا من data/quran.json (بلا كتابة يدوية).
const analyzerRootParticleLookup = ctx.analyzerRootParticleLookup;
check(typeof analyzerRootParticleLookup === 'function', '§53: analyzerRootParticleLookup موجودة');
const s53Diac = [
  "فَلَا", // فَلَا
  "فَهُوَ", // فَهُوَ
  "فَلَهُمْ", // فَلَهُمْ
  "مِنَّا", // مِنَّا
  "عَنَّا", // عَنَّا
  "فَلَعَلَّكَ", // فَلَعَلَّكَ
  "هِيَهْ", // هِيَهْ
  "أَلَهُمْ", // أَلَهُمْ
];
const t53a = analyze(s53Diac.join(' '));
for (const word of s53Diac) {
  const a = analysisOf(t53a, word);
  check(!!a && a.kind === 'particle' && (a.recorded || a.root) == null && a.weight == null,
    `§53: «${word}» حرف بلا جذر وبلا وزن (الفعلي: ${a && a.kind}/${a && a.root}/${a && a.weight})`);
}
// مَنًّا (فتحة) كلمة جذرية — تبقى م-ن-ن.
const t53b = analyze("مَنًّا");
const a53b = analysisOf(t53b, "مَنًّا");
check(!!a53b && a53b.kind === 'root' && a53b.root === 'م-ن-ن',
  `§53: مَنًّا (فتحة) تبقى م-ن-ن (الفعلي: ${a53b && a53b.kind}/${a53b && a53b.root})`);
// المكتوبة العارية (بلا حركات، مع إبقاء الشدة): حرف — إلا «منّا»/«منا» فم-ن-ن.
const t53c = analyze("فلا فهو فلهم عنّا فلعلّك هيه الهم");
for (const word of ["فلا", "فهو", "فلهم", "عنّا", "فلعلّك", "هيه", "الهم"]) {
  const a = analysisOf(t53c, word);
  check(!!a && a.kind === 'particle' && (a.recorded || a.root) == null,
    `§53: «${word}» العارية حرف بلا جذر (الفعلي: ${a && a.kind}/${a && a.root})`);
}
const t53d = analyze("منّا منا");
for (const word of ["منّا", "منا"]) {
  const a = analysisOf(t53d, word);
  check(!!a && a.kind === 'root' && a.root === 'م-ن-ن',
    `§53: «${word}» العارية تبقى م-ن-ن (الفعلي: ${a && a.kind}/${a && a.root})`);
}
// الباقي خارج §53: فَلَهَا وهَيْهَاتَ بلا تغيير — فَلَهَا عند المحلل ل-ه-ا
// (وعند صفحة الكلمة ل-ه-و عبر c) كما كانت قبل §53؛ §52 سجّلت ل-ه-و من
// جهة صفحة الكلمة، لا من المحلل.
const t53e = analyze("فَلَهَا هَيْهَاتَ");
const a53e1 = analysisOf(t53e, "فَلَهَا");
check(!!a53e1 && a53e1.kind === 'root' && a53e1.root === 'ل-ه-ا',
  `§53: فَلَهَا خارج §53 — تبقى ل-ه-ا عند المحلل (الفعلي: ${a53e1 && a53e1.root})`);
const a53e2 = analysisOf(t53e, "هَيْهَاتَ");
check(!!a53e2 && a53e2.kind === 'root' && a53e2.root === 'ه-ي-ه',
  `§53: هَيْهَاتَ خارج §53 — تبقى ه-ي-ه (الفعلي: ${a53e2 && a53e2.root})`);
// lookup مباشر: مِنَّا تطلق، مَنًّا وفَلَهَا لا.
check(!!analyzerRootParticleLookup("مِنَّا"), '§53: lookup(مِنَّا) يطلق');
check(analyzerRootParticleLookup("مَنًّا") === null, '§53: lookup(مَنًّا) = null (فتحة — كلمة جذرية)');
check(analyzerRootParticleLookup("فَلَهَا") === null, '§53: lookup(فَلَهَا) = null (خارج §53)');
// — §64: مفتاح الرسم بلا شدة — الخمسة العارية ← حرف —
// الصيغ المشكَّلة مأخوذة حرفيًا من s63-bare-gap-gate.json (بلا كتابة يدوية).
// lookup مباشر: المفاتيح الخمسة بلا شدة تطلق، و«منا» لا.
check(!!analyzerRootParticleLookup("عنا"), '§64: lookup(عنا) يطلق');
check(!!analyzerRootParticleLookup("فلعلك"), '§64: lookup(فلعلك) يطلق');
check(!!analyzerRootParticleLookup("فلهن"), '§64: lookup(فلهن) يطلق');
check(!!analyzerRootParticleLookup("ومنا"), '§64: lookup(ومنا) يطلق');
check(!!analyzerRootParticleLookup("فعليهن"), '§64: lookup(فعليهن) يطلق');
check(analyzerRootParticleLookup("منا") === null, '§64: lookup(منا) = null (مستثناة عمدًا — تصادم مع مَنًّا)');
// العارية بلا شدة (5 صيغ): حرف بلا جذر.
const t64a = analyze("عنا فلعلك فلهن ومنا فعليهن");
for (const word of ["عنا", "فلعلك", "فلهن", "ومنا", "فعليهن"]) {
  const a = analysisOf(t64a, word);
  check(!!a && a.kind === 'particle' && (a.recorded || a.root) == null,
    `§64: «${word}» العارية بلا شدة حرف بلا جذر (الفعلي: ${a && a.kind}/${a && a.root})`);
}
// المشكَّلة: حرف زي ما هو (بلا تغيير).
const t64b = analyze("عَنَّا فَلَعَلَّكَ فَلَهُنَّ وَمِنَّا فَعَلَيْهِنَّ");
for (const word of ["عَنَّا", "فَلَعَلَّكَ", "فَلَهُنَّ", "وَمِنَّا", "فَعَلَيْهِنَّ"]) {
  const a = analysisOf(t64b, word);
  check(!!a && a.kind === 'particle' && (a.recorded || a.root) == null,
    `§64: «${word}» المشكَّلة حرف بلا جذر (الفعلي: ${a && a.kind}/${a && a.root})`);
}
// العارية مع الشدة: حرف زي ما هو (بلا تغيير).
const t64c = analyze("عنّا فلعلّك فلهنّ ومنّا فعليهنّ");
for (const word of ["عنّا", "فلعلّك", "فلهنّ", "ومنّا", "فعليهنّ"]) {
  const a = analysisOf(t64c, word);
  check(!!a && a.kind === 'particle' && (a.recorded || a.root) == null,
    `§64: «${word}» العارية مع الشدة حرف بلا جذر (الفعلي: ${a && a.kind}/${a && a.root})`);
}

// — إصلاح الأجوف 2026-12-19 (التحقق المستقل): باع كانت مجهولة
// ووباعوه بجذر غلط بثقة. العائلة كلها ب-ي-ع، والضوابط اللي
// حمتها المحاكاة ثابتة، والملتبس اللي ما حسمتوش البيانات
// (قادوا) مجهول مش جذر غلط. —
{
  const hollow = {
    'باع':'ب-ي-ع','وباعوه':'ب-ي-ع','باعوا':'ب-ي-ع','بعت':'ب-ي-ع','بعنا':'ب-ي-ع',
    'بعتموه':'ب-ي-ع','باعها':'ب-ي-ع','باعك':'ب-ي-ع','باعتا':'ب-ي-ع','بائع':'ب-ي-ع',
    'بائعون':'ب-ي-ع','مباع':'ب-ي-ع','يباع':'ب-ي-ع','تبيعون':'ب-ي-ع','يبيع':'ب-ي-ع',
    'سار':'س-ي-ر','نام':'ن-و-م','زاد':'ز-ي-د','صار':'ص-ي-ر','خان':'خ-و-ن',
    'حال':'ح-و-ل','بان':'ب-ي-ن','لام':'ل-و-م','كال':'ك-ي-ل','مائل':'م-ي-ل',
    'نائم':'ن-و-م','ينام':'ن-و-م','تخاف':'خ-و-ف','مقال':'ق-و-ل','سائل':'س-أ-ل',
    'راس':'ر-أ-س','ثابت':'ث-ب-ت','قانت':'ق-ن-ت','فراشها':'ف-ر-ش','نحاس':'ن-ح-س',
    'بنت':'ب-ن-ت','كلنا':'ك-ل-ل','مساكين':'س-ك-ن','متاع':'م-ت-ع','يبكون':'ب-ك-و'
  };
  const t = analyze(Object.keys(hollow).join(' ') + ' قادوا هاتوا كمبيوتر');
  for (const [w, r] of Object.entries(hollow)) {
    const a = analysisOf(t, w);
    check(!!a && (a.recorded || a.root) === r, `أجوف: «${w}» ← ${r} (الفعلي: ${a && (a.recorded||a.root)})`);
  }
  for (const w of ['قادوا', 'هاتوا', 'كمبيوتر']) {
    const a = analysisOf(t, w);
    check(!!a && a.kind === 'unknown', `أجوف: «${w}» مجهولة مش جذر غلط بثقة (الفعلي: ${a && a.kind}/${a && a.root})`);
  }
}


// — إصلاح سرقة التجريد 2026-12-26 (نقد صاحب المنتج): «سلام/كلام»
// كانتا تُجرَّدان س+ل/ك+ل إلى «ام» فتخرجان أ-م-م بثقة، رغم أن
// اللفظ المعجمي مسجل س-ل-م/ك-ل-م. اللفظ قبل التجريد + حارس
// سابقتين وباقٍ قصير + أوزان اسم فاعل المزيد. الضوابط ثابتة. —
{
  const fixed = {
    'سلام':'س-ل-م','السلام':'س-ل-م','سلامة':'س-ل-م','السلامة':'س-ل-م',
    'سلامي':'س-ل-م','سلامنا':'س-ل-م','بالسلام':'س-ل-م','والسلام':'س-ل-م',
    'للسلام':'س-ل-م','مسلم':'س-ل-م','إسلام':'س-ل-م','مسلمون':'س-ل-م',
    'كلام':'ك-ل-م','الكلام':'ك-ل-م','كلمة':'ك-ل-م','كلامي':'ك-ل-م',
    'كلامنا':'ك-ل-م','بكلام':'ك-ل-م','وكلام':'ك-ل-م','فكلام':'ك-ل-م',
    'للكلام':'ك-ل-م','كلمات':'ك-ل-م','متكلم':'ك-ل-م',
    'حب':'ح-ب-ب','شر':'ش-ر-ر','حق':'ح-ق-ق','كتبوا':'ك-ت-ب',
    'متعاون':'ع-و-ن','متعلم':'ع-ل-م','منتظر':'ن-ظ-ر','مختلف':'خ-ل-ف',
    'مكتبة':'ك-ت-ب','محكمة':'ح-ك-م','باليد':'ي-د-ي','وباليد':'ي-د-ي',
    'للحب':'ح-ب-ب','حياة':'ح-ي-ي','صلاة':'ص-ل-و',
    'يبكون':'ب-ك-و','وباعوه':'ب-ي-ع','بيكون':'ك-و-ن','سأل':'س-أ-ل','منا':'م-ن-ن'
  };
  const t = analyze(Object.keys(fixed).join(' ') + ' كمبيوتر تلفزيون');
  for (const [w, r] of Object.entries(fixed)) {
    const a = analysisOf(t, w);
    check(!!a && a.kind === 'root' && (a.recorded || a.root) === r,
      `سرقة-تجريد: «${w}» ← ${r} (الفعلي: ${a && a.kind}/${a && (a.recorded||a.root)})`);
  }
  for (const w of ['كمبيوتر', 'تلفزيون']) {
    const a = analysisOf(t, w);
    check(!!a && a.kind === 'unknown', `سرقة-تجريد: «${w}» مجهولة معلنة (الفعلي: ${a && a.kind}/${a && a.root})`);
  }
  // «السلام عليكم»: السلام س-ل-م، وعليكم حرف «على»+ضمير «كم» بلا جذر مخترع.
  const g = analyze('السلام عليكم');
  const gs = analysisOf(g, 'السلام'), gp = analysisOf(g, 'عليكم');
  check(!!gs && gs.recorded === 'س-ل-م', `تحية: «السلام» ← س-ل-م (الفعلي: ${gs && gs.recorded})`);
  check(!!gp && gp.kind === 'particle' && gp.segmentation.stem === 'علي' &&
    gp.segmentation.suffixes.join('') === 'كم',
    `تحية: «عليكم» حرف على+كم بلا جذر (الفعلي: ${gp && gp.kind}/${gp && gp.segmentation.stem}+${gp && gp.segmentation.suffixes.join('')})`);
}

// — دورة 6: دخيل 455←659 وضوابط إلزامية موسعة —
// حارس العنصر الفارغ (أسقط ذهب المصحف في دورة 5): لا فارغ ولا مكرر.
{
  const L = ctx.ANALYZER_LOANWORDS;
  check(Array.isArray(L) && L.length === 1172 && L.every(w => w) &&
    new Set(L).size === L.length,
    `دخيل دورة7: 1172 بلا عنصر فارغ ولا تكرار (الفعلي: ${L && L.length})`);
  const t = analyze('انترنت بودكاست كمبيوتر برومبت سكرم سبايسي بوجيه كولداون كلود فيجما جيمر');
  for (const w of ['انترنت','بودكاست','كمبيوتر','برومبت','سكرم','سبايسي','بوجيه','كولداون','كلود','فيجما','جيمر']) {
    const a = analysisOf(t, w);
    check(!!a && a.kind === 'unknown' && !a.root,
      `دخيل معلن بلا جذر مخترع: «${w}» (الفعلي: ${a && a.kind}/${a && a.root})`);
  }
  const fixed = { 'سلام':'س-ل-م','كلام':'ك-ل-م','حب':'ح-ب-ب','شر':'ش-ر-ر',
    'حق':'ح-ق-ق','وباعوه':'ب-ي-ع','يبكون':'ب-ك-و','منا':'م-ن-ن','سأل':'س-أ-ل' };
  const t2 = analyze(Object.keys(fixed).join(' '));
  for (const [w, r] of Object.entries(fixed)) {
    const a = analysisOf(t2, w);
    check(!!a && (a.recorded || a.root) === r,
      `ضابط دورة6: «${w}» ← ${r} (الفعلي: ${a && (a.recorded || a.root)})`);
  }
}

// — دورة 7: دخيل 659←1172 (+513)؛ كان يُسرق بيقين وأُصلح —
{
  const t = analyze('ديبسيك كافكا تابناين باركا فانس فرميون فوتون فورد هوني سويتي بورد زينون الدي بوتر اوزيمبك تسلا ستاربكس');
  for (const w of ['ديبسيك','كافكا','تابناين','باركا','فانس','فرميون','فوتون','فورد','هوني','سويتي','بورد','زينون','الدي','بوتر','اوزيمبك','تسلا','ستاربكس']) {
    const a = analysisOf(t, w);
    check(!!a && a.kind === 'unknown' && !a.root,
      `دخيل دورة7 معلن بلا جذر مخترع: «${w}» (الفعلي: ${a && a.kind}/${a && a.root})`);
  }
  const fixed = { 'سلام':'س-ل-م','كلام':'ك-ل-م','حب':'ح-ب-ب','شر':'ش-ر-ر',
    'حق':'ح-ق-ق','وباعوه':'ب-ي-ع','يبكون':'ب-ك-و','منا':'م-ن-ن','سأل':'س-أ-ل' };
  const t2 = analyze(Object.keys(fixed).join(' '));
  for (const [w, r] of Object.entries(fixed)) {
    const a = analysisOf(t2, w);
    check(!!a && (a.recorded || a.root) === r,
      `ضابط دورة7: «${w}» ← ${r} (الفعلي: ${a && (a.recorded || a.root)})`);
  }
}

console.log('');
if (!ok) {
  console.error('✗ اختبارات القبول فشلت — راجع المطابقة قبل أي نشر');
  process.exit(1);
}
console.log('✓ كل اختبارات القبول ناجحة');
