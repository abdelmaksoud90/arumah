// test-weights.mjs — اختبارات قبول «الأوزان» (patterns)
//
// (١) يستخرج نواة المحلل حرفيًا من index.html ويشغّل المطابِق
//     بالعكس على حالات قبول (كلمات معروفة + كلمات بلا وزن)؛
// (٢) يتحقق أن كل pattern مخزَّن في data/derivatives/ يطابق
//     المطابِق بالعكس تمامًا (بلا وزن مخترع وبلا وزن مفقود)؛
// (٣) يتحقق أن data/weights.json يطابق المشتقات (العدد والأمثلة
//     والترتيب والمعاني)؛ (٤) يختبر دالة arabicCount ودالة
//     isMostlyLatin المستخرجتين من index.html؛ (٥) يتحقق من
//     علامات واجهة الأوزان في index.html.
//
// التشغيل: node scripts/test-weights.mjs
// يخرج بنجاح (0) فقط إذا نجحت كل الاختبارات.

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

const html = readFileSync(join(projectRoot, 'index.html'), 'utf8');

// — استخراج كود حرفي من index.html مع مطابقة الأقواس —
function extractFrom(src, startIdx) {
  let i = src.indexOf('{', startIdx);
  if (i === -1) throw new Error('no opening brace');
  let depth = 0;
  let inStr = null;
  let inLineComment = false;
  let inBlockComment = false;
  for (; i < src.length; i++) {
    const ch = src[i];
    const nx = src[i + 1];
    if (inLineComment) {
      if (ch === '\n') inLineComment = false;
      continue;
    }
    if (inBlockComment) {
      if (ch === '*' && nx === '/') { inBlockComment = false; i++; }
      continue;
    }
    if (inStr) {
      if (ch === '\\') { i++; continue; }
      if (ch === inStr) inStr = null;
      continue;
    }
    if (ch === '/' && nx === '/') { inLineComment = true; i++; continue; }
    if (ch === '/' && nx === '*') { inBlockComment = true; i++; continue; }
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

let ok = true;
function check(cond, msg) {
  if (cond) console.log(`✓ ${msg}`);
  else { console.error(`✗ ${msg}`); ok = false; }
}

// — نواة المحلل + المطابِق بالعكس (نفس كود سكربت البناء) —
const am = html.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//);
if (!am) { console.error('✗ علامتا ANALYZER-START/END غير موجودتين في index.html'); process.exit(1); }
const actx = { console };
vm.createContext(actx);
vm.runInContext(am[1], actx);
const { analyzerNormalize, analyzerStripCombos, analyzerMatchWeight, analyzerRootKey, analyzerIsParticle, ANALYZER_WEIGHTS } = actx;
function reverseWeight(word, rootHyph) {
  const w = analyzerNormalize(word);
  if (!w || w.length < 3) return null;
  if (analyzerIsParticle(w)) return null;
  const wantKey = analyzerRootKey(rootHyph.split('-'));
  const combos = analyzerStripCombos(w);
  for (const weightName of ANALYZER_WEIGHTS) {
    const weight = analyzerNormalize(weightName);
    for (const combo of combos) {
      const caps = analyzerMatchWeight(combo.rest, weight);
      if (!caps) continue;
      if (analyzerRootKey(caps) === wantKey) return weightName;
    }
  }
  return null;
}

// — اختبار 1: حالات قبول المطابِق بالعكس —
console.log('\n— اختبار 1: المطابِق بالعكس (كلمة + جذر ← وزن) —');
const spotCases = [
  ['كاتب', 'ك-ت-ب', 'فاعل'],
  ['مكتوب', 'ك-ت-ب', 'مفعول'],
  ['كتب', 'ك-ت-ب', 'فعل'],
  ['اكتتب', 'ك-ت-ب', 'افتعال'],
  ['استأذن', 'أ-ذ-ن', 'استفعال'],
  ['مؤمن', 'أ-م-ن', 'مفعل'],
  ['إثم', 'أ-ث-م', 'فعل'],
  ['قوم', 'ق-و-م', 'فعل'],
  // بلا وزن مطابق في جدول المحلل (لا تخمين):
  ['كتاب', 'ك-ت-ب', null], // فعال — ليس في الجدول
  ['قائم', 'ق-و-م', null], // فاعل لكن ع = ئ مقابل و المسجَّلة (قيد مفتاح الجذر)
  ['مقام', 'ق-و-م', null], // مفعل لكن ع = ا مقابل و المسجَّلة
  ['مستقيم', 'ق-و-م', null], // مستفعل — ليس في الجدول
  ['قيامة', 'ق-و-م', null], // فعالة — ليست في الجدول
  ['أقام', 'ق-و-م', null], // أفعل — ليس في الجدول
  ['استقام', 'ق-و-م', null], // استفعل — ليس في الجدول
  ['أثيم', 'أ-ث-م', null], // فعيل — ليس في الجدول
];
for (const [word, root, want] of spotCases) {
  const got = reverseWeight(word, root);
  check(got === want, `«${word}» (${root}) → ${want === null ? 'بلا وزن' : want} (الفعلي: ${got === null ? 'بلا وزن' : got})`);
}

// — اختبار 2: كل pattern مخزَّن يطابق المطابِق بالعكس —
console.log('\n— اختبار 2: كل كلمة مشتقة مخزَّنة تطابق المطابِق —');
const derivDir = join(projectRoot, 'data', 'derivatives');
let total = 0;
let withPattern = 0;
let mismatch = 0;
const perWeight = new Map();
for (const file of readdirSync(derivDir).filter((f) => f !== 'index.json').sort()) {
  for (const entry of JSON.parse(readFileSync(join(derivDir, file), 'utf8'))) {
    for (const lm of entry.lemmas) {
      total++;
      const want = reverseWeight(lm.word, entry.root);
      if (want) {
        withPattern++;
        perWeight.set(want, (perWeight.get(want) || 0) + 1);
      }
      if ((lm.pattern || null) !== want) {
        if (mismatch < 5) console.error(`  ✗ «${lm.word}» (${entry.root}): مخزَّن «${lm.pattern || 'بلا وزن'}» — المتوقع «${want || 'بلا وزن'}»`);
        mismatch++;
      }
    }
  }
}
check(total === 4071, `إجمالي الكلمات 4,071 (الفعلي: ${total})`);
check(withPattern === 2536, `كلمات لها وزن 2,536 (الفعلي: ${withPattern})`);
check(total - withPattern === 1535, `كلمات بلا وزن 1,535 (الفعلي: ${total - withPattern})`);
check(perWeight.size === 13, `أوزان مستخدمة 13 (الفعلي: ${perWeight.size})`);
check((perWeight.get('فعل') || 0) === 1082, `أكبر وزن «فعل» بعدد 1,082 (الفعلي: ${perWeight.get('فعل') || 0})`);
check(mismatch === 0, `صفر اختلافات بين المخزَّن والمطابِق (الفعلي: ${mismatch})`);

// — اختبار 3: data/weights.json يطابق المشتقات —
console.log('\n— اختبار 3: الملف المجمّع data/weights.json —');
const weights = JSON.parse(readFileSync(join(projectRoot, 'data', 'weights.json'), 'utf8'));
check(weights.meta.totalWords === 4071, `meta.totalWords = 4,071 (الفعلي: ${weights.meta.totalWords})`);
check(weights.meta.withPattern === 2536, `meta.withPattern = 2,536 (الفعلي: ${weights.meta.withPattern})`);
check(weights.meta.withoutPattern === 1535, `meta.withoutPattern = 1,535 (الفعلي: ${weights.meta.withoutPattern})`);
check(weights.meta.weightsUsed === 13, `meta.weightsUsed = 13 (الفعلي: ${weights.meta.weightsUsed})`);
check(weights.meta.biggestWeight === 'فعل' && weights.meta.biggestCount === 1082, `أكبر وزن «فعل» (1,082) في meta`);
check(weights.weights.length === 13, `مصفوفة الأوزان 13 عنصرًا (الفعلي: ${weights.weights.length})`);
let prev = Infinity;
let orderOk = true;
const derivByRoot = new Map();
for (const file of readdirSync(derivDir).filter((f) => f !== 'index.json')) {
  for (const entry of JSON.parse(readFileSync(join(derivDir, file), 'utf8'))) {
    derivByRoot.set(entry.root, entry);
  }
}
for (const w of weights.weights) {
  if (w.count > prev) orderOk = false;
  prev = w.count;
  check((perWeight.get(w.weight) || 0) === w.count, `الوزن «${w.weight}» عدده ${w.count} يطابق المشتقات`);
  check(w.examples.length >= 1 && w.examples.length <= 3, `الوزن «${w.weight}» له ${w.examples.length} أمثلة (المطلوب 1–3)`);
  for (const ex of w.examples) {
    const entry = derivByRoot.get(ex.root);
    const lm = entry && entry.lemmas.find((x) => x.word === ex.word);
    check(!!lm && lm.pattern === w.weight, `مثال «${ex.word}» (${ex.root}) كلمة حقيقية على وزن «${w.weight}»`);
  }
  if (w.meaning === null) {
    check(w.weight === 'فعلة', `الوزن بلا معنى هو «فعلة» فقط (الفعلي: «${w.weight}»)`);
  } else {
    check(typeof w.meaning === 'string' && w.meaning.trim() !== '' && !w.meaning.includes('\n'), `الوزن «${w.weight}» معناه سطر واحد غير فارغ`);
  }
}
check(orderOk, 'الأوزان مرتبة بالأكثر كلمات أولًا');
check(weights.weights[0].weight === 'فعل', `أول وزن «فعل» (الفعلي: «${weights.weights[0].weight}»)`);
const noMeaning = weights.weights.filter((w) => w.meaning === null).map((w) => w.weight);
console.log(`  (الأوزان بلا معنى: ${noMeaning.length ? noMeaning.join('، ') : 'لا شيء — كل الأوزان الظاهرة لها معنى'})`);

// — اختبار 4: arabicCount + isMostlyLatin من index.html نفسه —
console.log('\n— اختبار 4: صياغة الأعداد واتجاه النص —');
const uctx = { console };
vm.createContext(uctx);
vm.runInContext([
  extractFunction(html, 'arabicCount'),
  extractVar(html, 'COUNT_FORMS'),
  extractFunction(html, 'isMostlyLatin'),
].join('\n\n'), uctx);
const { arabicCount, COUNT_FORMS, isMostlyLatin } = uctx;
const countCases = [
  [1, 'lexicon', 'معجم واحد'], [2, 'lexicon', 'معجمان'], [5, 'lexicon', '5 معاجم'], [12, 'lexicon', '12 معجمًا'],
  [1, 'derivative', 'مشتق واحد'], [2, 'derivative', 'مشتقان'], [6, 'derivative', '6 مشتقات'], [12, 'derivative', '12 مشتقًا'],
  [1, 'time', 'مرة واحدة'], [2, 'time', 'مرتان'], [3, 'time', '3 مرات'], [10, 'time', '10 مرات'], [12, 'time', '12 مرة'], [319, 'time', '319 مرة'], [854, 'time', '854 مرة'],
  [1, 'root', 'جذر واحد'], [2, 'root', 'جذران'], [5, 'root', '5 جذور'], [12, 'root', '12 جذرًا'],
  [1, 'word', 'كلمة واحدة'], [2, 'word', 'كلمتان'], [5, 'word', '5 كلمات'], [12, 'word', '12 كلمةً'], [1082, 'word', '1082 كلمةً'],
];
for (const [n, kind, want] of countCases) {
  check(arabicCount(n, COUNT_FORMS[kind]) === want, `arabicCount(${n}, ${kind}) = «${want}» (الفعلي: «${arabicCount(n, COUNT_FORMS[kind])}»)`);
}
check(isMostlyLatin('بطو or بطى 1 بَطَا, aor. is said by Z and Meyd to signify He') === true, 'اقتباس ب-ط-و الإنجليزي أغلب حروفه لاتينية');
check(isMostlyLatin('الكِتابُ: معروف، والجمع كُتُبٌ وكُتْبٌ.') === false, 'اقتباس لسان العرب العربي ليس لاتينيًا');
check(isMostlyLatin('من صفات الله عز وجل العَلِيم والعالِمُ') === false, 'اقتباس ع-ل-م العربي ليس لاتينيًا');
check(isMostlyLatin('') === false, 'نص فارغ ليس لاتينيًا');

// — اختبار 5: واجهة الأوزان أُزيلت مؤقتًا من index.html (إصلاح
//   الأوزان 2026-12-05) — العلامات يجب أن تكون غائبة. ملحوظة:
//   كلمة «الأوزان» نفسها تبقى في تعليقات نواة المحلل (لا تُفحص
//   هنا) — المحلل القواعدي لم يُمسّ. —
console.log('\n— اختبار 5: واجهة الأوزان غائبة من index.html (إزالة مؤقتة) —');
for (const marker of [
  'id="weightsBtn"', 'id="weightsView"', 'function openWeights', 'function loadWeights', 'function renderWeights',
  "fetch('data/weights.json')", 'weight-card', 'weight-link-btn', 'derivative-group', 'بدون وزن',
  'weightsList', 'weightsLoading',
]) {
  check(!html.includes(marker), `العلامة «${marker}» غائبة من index.html (العرض مُزال مؤقتًا)`);
}
check(!html.includes('openWeights(g.pattern)'), 'لا زر «الأوزان» جنب وزن (العرض مُزال مؤقتًا)');
check(!html.includes("lm.count + ' مرة'"), 'لا صياغة عدد قديمة «lm.count + مرة» في كود المشتقات');
check(!html.includes("cd.derivCount + ' مشتقًا'"), 'لا صياغة عدد قديمة «مشتقًا» في بطاقة المقارنة');
check(!html.includes("cd.lexCount + ' معجمًا'"), 'لا صياغة عدد قديمة «معجمًا» في بطاقة المقارنة');
check(!html.includes("cd.quranCount + ' مرة'"), 'لا صياغة عدد قديمة «مرة» في بطاقة المقارنة');

console.log('');
if (!ok) {
  console.error('✗ اختبارات الأوزان فشلت — راجع المطابقة قبل أي نشر');
  process.exit(1);
}
console.log('✓ كل اختبارات الأوزان ناجحة');
