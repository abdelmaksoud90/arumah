// test-sentence-search.mjs — اختبارات قبول «البحث بالجملة»
//
// يستخرج نواة البحث بالجملة حرفيًا من index.html (بين علامتَي
// SENTENCE-START و SENTENCE-END) ويشغّلها في node على ملف
// data/quran.json الحقيقي (6,236 آية) وفهرس الكلمات
// data/word-index.json — فيُختبر الكود المشحون نفسه لا نسخة منه.
// نواة المحلل (ANALYZER-START/END) تُستخرج أيضًا لفحص الكلمات
// القابلة للضغط عبر analyzeText نفسه.
//
// التشغيل: node scripts/test-sentence-search.mjs
// يخرج بنجاح (0) فقط إذا نجحت كل الاختبارات.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import { performance } from 'node:perf_hooks';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

const html = readFileSync(join(projectRoot, 'index.html'), 'utf8');
function extractCore(marker) {
  const m = html.match(new RegExp(`/\\* ${marker}-START \\*/([\\s\\S]*?)/\\* ${marker}-END \\*/`));
  if (!m) {
    console.error(`✗ علامتا ${marker}-START/END غير موجودتين في index.html`);
    process.exit(1);
  }
  return m[1];
}

// — استخراج دالة/متغير حرفيًا من index.html مع مطابقة الأقواس —
function extractFrom(src, startIdx) {
  let i = src.indexOf('{', startIdx);
  if (i === -1) throw new Error('no opening brace');
  let depth = 0;
  let inStr = null;
  let inLine = false;
  let inBlock = false;
  for (; i < src.length; i++) {
    const ch = src[i];
    const nx = src[i + 1];
    if (inLine) { if (ch === '\n') inLine = false; continue; }
    if (inBlock) { if (ch === '*' && nx === '/') { inBlock = false; i++; } continue; }
    if (inStr) {
      if (ch === '\\') { i++; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '/' && nx === '/') { inLine = true; i++; continue; }
    if (ch === '/' && nx === '*') { inBlock = true; i++; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') {
      depth--;
      if (depth === 0) return src.slice(startIdx, i + 1);
    }
  }
  throw new Error('unbalanced braces');
}
function extractFunction(src, name) {
  const idx = src.indexOf('function ' + name + '(');
  if (idx === -1) throw new Error('function ' + name + ' not found in index.html');
  return extractFrom(src, idx);
}
function extractVar(src, name) {
  const idx = src.indexOf('var ' + name + ' =');
  if (idx === -1) throw new Error('var ' + name + ' not found in index.html');
  return extractFrom(src, idx);
}

const quran = JSON.parse(readFileSync(join(projectRoot, 'data', 'quran.json'), 'utf8'));
const wordIndex = JSON.parse(readFileSync(join(projectRoot, 'data', 'word-index.json'), 'utf8'));
const roots = JSON.parse(readFileSync(join(projectRoot, 'data', 'roots.json'), 'utf8'));

const ctx = { console };
vm.createContext(ctx);
vm.runInContext(extractCore('ANALYZER'), ctx);
vm.runInContext(extractCore('SENTENCE'), ctx);
const { sentenceNormalize, sentenceTokenize, sentenceTokenizeVerse, buildSentenceIndex, searchSentences } = ctx;
const { analyzeText, analyzerBuildRootIndex } = ctx;
for (const [name, fn] of [
  ['sentenceNormalize', sentenceNormalize],
  ['sentenceTokenize', sentenceTokenize],
  ['sentenceTokenizeVerse', sentenceTokenizeVerse],
  ['buildSentenceIndex', buildSentenceIndex],
  ['searchSentences', searchSentences],
  ['analyzeText', analyzeText],
  ['analyzerBuildRootIndex', analyzerBuildRootIndex],
]) {
  if (typeof fn !== 'function') {
    console.error(`✗ الدالة ${name} غير معرّفة في النواة المستخرجة`);
    process.exit(1);
  }
}

let ok = true;
function check(cond, msg) {
  if (cond) console.log(`✓ ${msg}`);
  else { console.error(`✗ ${msg}`); ok = false; }
}

// — التطبيع (للمطابقة فقط) —
check(sentenceNormalize('الْحَمْدُ') === 'الحمد', 'التطبيع: «الْحَمْدُ» ← «الحمد» (تشكيل يُزال)');
check(sentenceNormalize('ۛ') === '', 'التطبيع: علامة الوقف «ۛ» تُزال للمطابقة');
check(sentenceNormalize('مُؤْمِن') === 'مومن', 'التطبيع: «مُؤْمِن» ← «مومن» (ؤ ← و)');
check(sentenceNormalize('إِيمَان') === 'ايمان', 'التطبيع: «إِيمَان» ← «ايمان» (إ ← ا، ئ ← ي)');
check(sentenceNormalize('ذَٰلِكَ') === 'ذلك', 'التطبيع: «ذَٰلِكَ» ← «ذلك» (الألف الخنجرية تُزال)');
check(sentenceNormalize('ٱقْرَأْ') === 'اقرا', 'التطبيع: «ٱقْرَأْ» ← «اقرا» (ٱ ← ا)');
check(sentenceNormalize('لِلْمُتَّقِينَ') === 'للمتقين', 'التطبيع: «لِلْمُتَّقِينَ» ← «للمتقين» (الشدة تُحسب ولا تُبقي أثرًا)');
check(sentenceNormalize('العالمين،') === 'العالمين', 'التطبيع: الترقيم «،» يُزال');
check(sentenceNormalize('هُدًى') === 'هدي', 'التطبيع: «هُدًى» ← «هدي» (ى ← ي)');

// — تقسيم الآية: العرض الأصلي محفوظ والمطابقة 1:1 —
const v22 = sentenceTokenizeVerse(quran.verses['2:2']);
check(v22.words.join(' ') === 'ذلك الكتاب لا ريب فيه هدي للمتقين', 'تقسيم 2:2: كلماتها المطبعة 8 كلمات بالترتيب');
check(v22.tokens.filter((t) => t.norm === '').map((t) => t.text).join(' ') === 'ۛ ۛ', 'تقسيم 2:2: علامتا «ۛ» رمزان للعرض فقط لا يُطابَقان');
check(v22.tokens[0].text === 'ذَٰلِكَ' && v22.tokens[0].norm === 'ذلك', 'تقسيم 2:2: أول رمز أصلي بالتشكيل ومطبعه «ذلك»');

// — بناء الفهرس: 6,236 آية، بلا أي تعديل على ملف القرآن —
const verse22Before = quran.verses['2:2'];
const tBuild0 = performance.now();
const index = buildSentenceIndex(quran.verses);
const tBuild = performance.now() - tBuild0;
check(index.length === 6236, `الفهرس: ${index.length} آية مفهرسة (المتوقع 6,236)`);
check(quran.verses['2:2'] === verse22Before, 'الفهرس لا يعدّل نص القرآن: 2:2 بايت-مطابق قبل البناء وبعده');
console.log(`  (بناء الفهرس أخذ ${tBuild.toFixed(1)} مللي — مرة واحدة عند أول استخدام فقط)`);

function timedSearch(query, allWords) {
  const qwords = sentenceTokenize(query);
  const t0 = performance.now();
  const results = searchSentences(index, qwords, allWords);
  const ms = performance.now() - t0;
  return { qwords, results, ms };
}

// — اختبار القبول 1: «الحمد لله رب العالمين» لازم 1:2 أولًا —
const t1 = timedSearch('الحمد لله رب العالمين', false);
check(t1.results.length > 0 && t1.results[0].ref === '1:2', `القبول 1: «الحمد لله رب العالمين» أول نتيجة 1:2 (الإجمالي ${t1.results.length} آية)`);
check(t1.ms < 300, `القبول 1: زمن البحث ${t1.ms.toFixed(2)} مللي (< 300)`);
const first12 = index.find((v) => v.ref === '1:2');
const m1 = t1.results[0].matched.map((wi) => first12.tokens.filter((t) => t.word >= 0)[wi].text);
check(m1.join(' ') === quran.verses['1:2'], 'القبول 1: الكلمات المظللة في 1:2 هي نص الآية الأصلي بالتشكيل كاملًا');

// — اختبار القبول 2: «قل هو الله أحد» لازم 112:1 —
const t2 = timedSearch('قل هو الله أحد', false);
check(t2.results.length === 1 && t2.results[0].ref === '112:1', `القبول 2: «قل هو الله أحد» نتيجة واحدة 112:1 (الإجمالي ${t2.results.length})`);
check(t2.ms < 300, `القبول 2: زمن البحث ${t2.ms.toFixed(2)} مللي (< 300)`);

// — اختبار القبول 3: «المواقف الصعبة» لازم صفر —
const t3 = timedSearch('المواقف الصعبة', false);
check(t3.results.length === 0, `القبول 3: «المواقف الصعبة» صفر نتيجة (الإجمالي ${t3.results.length})`);
check(t3.ms < 300, `القبول 3: زمن البحث ${t3.ms.toFixed(2)} مللي (< 300)`);

// — تبديل «كل الكلمات»: نفس الكلمات بترتيب معكوس لا تطابق
//   متتاليًا أبدًا، لكنها تطابق «كل الكلمات»؛ وضبط حدود الكلمة:
//   6:45 فيها «والحمد» لا «الحمد» فلا تطابق في أي وضع —
const t1c = timedSearch('الحمد لله رب العالمين', false);
const t1a = timedSearch('الحمد لله رب العالمين', true);
check(!t1c.results.some((r) => r.ref === '6:45'), 'حدود الكلمة: 6:45 ليست في نتائج المطابقة المتتالية («والحمد» ≠ «الحمد»)');
check(!t1a.results.some((r) => r.ref === '6:45'), 'حدود الكلمة: 6:45 ليست في نتائج «كل الكلمات» أيضًا («والحمد» ≠ «الحمد»)');
const tRevC = timedSearch('رب العالمين الحمد', false);
const tRevA = timedSearch('رب العالمين الحمد', true);
check(tRevC.results.length === 0, '«كل الكلمات» مغلق: «رب العالمين الحمد» بترتيب معكوس صفر نتيجة متتالية');
check(tRevA.results.length === 5 && ['1:2', '10:10', '39:75', '40:65', '45:36'].every((r) => tRevA.results.some((x) => x.ref === r)), `«كل الكلمات» مفتوح: «رب العالمين الحمد» ${tRevA.results.length} آيات (1:2، 10:10، 39:75، 40:65، 45:36)`);
check(tRevA.ms < 300, `«كل الكلمات»: زمن البحث ${tRevA.ms.toFixed(2)} مللي (< 300)`);

// — الكلمات القابلة للضغط: نفس مسار البحث بالكلمة (analyzeText) —
const rootIndex = analyzerBuildRootIndex(roots);
function rootOfWord(normWord) {
  const r = analyzeText(normWord, wordIndex, rootIndex);
  return r.roots.length ? (r.roots[0].recorded || r.roots[0].root) : null;
}
check(rootOfWord('الحمد') === 'ح-م-د', 'الكلمة القابلة للضغط: «الحمد» ← ح-م-د');
check(rootOfWord('العالمين') === 'ع-ل-م', 'الكلمة القابلة للضغط: «العالمين» ← ع-ل-م');
check(rootOfWord('في') === null, 'الكلمة غير القابلة للضغط: «في» حرف بلا جذر — تبقى نصًا عاديًا');
const allahRoot = rootOfWord('الله');
const recordedRoots = new Set(roots.map((d) => (d.letters || []).join('-')));
check(allahRoot === null || recordedRoots.has(allahRoot), `الكلمة «الله» ${allahRoot ? '← ' + allahRoot + ' (جذر مسجل)' : 'بلا جذر'} — بلا جذر مخترع`);

// — زر «أظهر المزيد»: نصه يتفضّى في أول كل بحث جديد —
//   يُشغَّل runSentenceSearch / renderSentenceResults /
//   renderSentenceBatch المشحونة نفسها تحت بدائل DOM خفيفة؛
//   بطاقة الآية نفسها تُستبدل ببديل (محتواها يُختبر بصريًا
//   وبنواة المطابقة أعلاه)، فالفحص هنا على حالة الزر فقط.
{
  const batchMatch = html.match(/var SENTENCE_BATCH = (\d+);/);
  check(batchMatch !== null && Number(batchMatch[1]) === 20, `حجم دفعة البحث بالجملة 20 (الفعلي: ${batchMatch ? batchMatch[1] : 'غير موجود'})`);
  const sctx = { console, performance };
  vm.createContext(sctx);
  vm.runInContext(extractCore('SENTENCE'), sctx);
  vm.runInContext([
    extractFunction(html, 'arabicCount'),
    extractVar(html, 'COUNT_FORMS'),
    extractFunction(html, 'runSentenceSearch'),
    extractFunction(html, 'renderSentenceResults'),
    extractFunction(html, 'renderSentenceBatch'),
  ].join('\n\n'), sctx);
  vm.runInContext('var sentenceSingleWord = ""; var sentenceSearchToken = 0; var sentenceSearchMs = 0; var sentenceLast = null; var sentenceShown = 0; var SENTENCE_BATCH = 20;', sctx);
  function stubEl() {
    return {
      hidden: true, textContent: '', value: '', checked: false, innerHTML: '',
      children: [],
      appendChild(c) { this.children.push(c); },
    };
  }
  sctx.sentenceInput = stubEl();
  sctx.sentenceAllWords = stubEl();
  sctx.sentenceStatus = stubEl();
  sctx.sentenceError = stubEl();
  sctx.sentenceResults = stubEl();
  sctx.sentenceCount = stubEl();
  sctx.sentenceList = stubEl();
  sctx.sentenceMoreWrap = stubEl();
  sctx.sentenceMoreBtn = stubEl();
  sctx.sentenceEmpty = stubEl();
  sctx.sentenceSingle = stubEl();
  sctx.loadSentenceIndex = () => Promise.resolve(index);
  sctx.loadWordIndex = () => Promise.resolve(null);
  sctx.buildAnalyzerRootIndex = () => {};
  sctx.sentenceVerseCard = (result) => ({ ref: result.ref });
  const tick = () => new Promise((r) => setTimeout(r, 50));
  // بحث كبير أولًا: «الذين آمنوا» (182 نتيجة) — الزر يظهر بالرقم الجديد
  sctx.sentenceInput.value = 'الذين آمنوا';
  sctx.runSentenceSearch();
  await tick();
  check(sctx.sentenceMoreWrap.hidden === false, 'بحث كبير «الذين آمنوا» (182 نتيجة): زر «أظهر المزيد» ظاهر');
  check(sctx.sentenceMoreBtn.textContent === 'أظهر المزيد (162 آية)', `بحث كبير: نص الزر بالرقم الجديد «${sctx.sentenceMoreBtn.textContent}» (المتوقع «أظهر المزيد (162 آية)»)`);
  // ثم بحث صغير: «قل هو الله أحد» (نتيجة واحدة) — الزر مخفي ونصه فاضٍ
  sctx.sentenceInput.value = 'قل هو الله أحد';
  sctx.runSentenceSearch();
  await tick();
  check(sctx.sentenceMoreWrap.hidden === true, 'بعد «قل هو الله أحد» (نتيجة واحدة): زر «أظهر المزيد» مخفي');
  check(sctx.sentenceMoreBtn.textContent === '', `بعد «قل هو الله أحد»: نص الزر فارغ (الفعلي: «${sctx.sentenceMoreBtn.textContent}»)`);
}

if (!ok) {
  console.error('\n✗ فشلت بعض اختبارات البحث بالجملة');
  process.exit(1);
}
console.log('\n✓ كل اختبارات البحث بالجملة ناجحة');
