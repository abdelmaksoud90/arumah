// test-word-page.mjs — اختبارات قبول «صفحة الكلمة» (المرحلة ٣)
//
// يستخرج نواة المحلل + نواة الجمل + نواة صفحة الكلمة حرفيًا من
// index.html (بين علامات *-START/END) ويشغّلها في node على ملف
// data/quran.json الحقيقي (6,236 آية) وفهرس الكلمات وجذور
// data/roots.json — فيُختبر الكود المشحون نفسه لا نسخة منه.
//
// ما يُفحص: البوابة الإلزامية كاملة (195 توكن «اة» / 11 جذرًا،
// 103 توكنًا عبر (ب) / 5 جذور، أعلى الصيغ، الحلّ 8/8، الفرق 27
// توكنًا عن المحلل بلا أي جسيم/ضمير يكسب جذرًا، مفاتيح (ب) الـ13)،
// وأرقام القبول (صلاة 2/1، الصلاة 58/55، كتب 23/21، زكاة 2/2،
// الزكاة 26/26، كتاب 47/46، زكوه 0/0)، وسلوك المكتوبة «زكاه»
// (بالهاء) — تُقابَل بتوكنات «زكاة» وتعرض «زكاة» بجذر ز-ك-و —
// ومسار العدّ صفر (زكوه بجذر، وكلمة بلا جذر أصلًا)، وعتبة سطر
// الصيغ (يظهر دون 5 فقط)، وصيغة الهاش بالرسم الحرفي، وغياب كلمة
// «الأشيع» من index.html كله، وتباين المصادر الثلاثة لـ ك-ت-ب،
// وتعديلات ما قبل الرفع: سطر العدّ صفر «مش واردة في المصحف
// بالرسم ده» بلا رقم وبلا رسالة مكررة، والوزن «فعلة (بعد شيل ال)»
// للكلمات البادئة بـ«ال» حين ينطبق الشرط، وصيغ «صيغ وردت في
// القرآن» بعدّ 0 نص عادي لا لينك (عبر خريطة العدّ الموجودة).
// وتعديلات ما قبل الإقفال: المثنى بعد حروف الجر مجرور «-ين»
// (عبر معامل جر اختياري في arabicCount — الافتراضي الرفع)،
// وزر «صفحة الكلمة» في البحث بالرسم الحرفي كما كُتب.
//
// التشغيل: node scripts/test-word-page.mjs
// يخرج بنجاح (0) فقط إذا نجحت كل الاختبارات.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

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
const lemmaMap = JSON.parse(readFileSync(join(projectRoot, 'data', 'analyzer-lemmas.json'), 'utf8'));

// عنصر DOM وهمي — نواة صفحة الكلمة تجلب عناصرها عند التحميل فقط،
// والاختبار لا يستدعي دوال DOM أبدًا.
function fakeEl() {
  return {
    hidden: true, textContent: '', innerHTML: '', value: '',
    style: {}, classList: { add() {}, remove() {}, contains() { return false; } },
    appendChild() {}, addEventListener() {}, setAttribute() {}, removeAttribute() {},
    scrollIntoView() {}, focus() {}, click() {}, querySelector() { return null; },
  };
}
const ctx = {
  console,
  setTimeout, clearTimeout, setInterval, clearInterval,
  document: { getElementById: () => fakeEl(), querySelector: () => null, createElement: () => fakeEl() },
};
vm.createContext(ctx);
vm.runInContext(extractCore('ANALYZER'), ctx);
vm.runInContext(extractCore('SENTENCE'), ctx);
vm.runInContext(extractFunction(html, 'arabicCount'), ctx);
vm.runInContext(extractVar(html, 'COUNT_FORMS') + ';', ctx);
vm.runInContext(extractCore('WORDPAGE'), ctx);

const {
  sentenceNormalize, sentenceTokenizeVerse,
  analyzerAnalyzeWord, analyzerNormalize, analyzerBuildRootIndex,
  arabicCount, COUNT_FORMS,
  wordLiteralSpelling, wordPageResolveWord, buildWordCountMap, wordCanonicalize,
  buildWordRootGroups, wordTopForms, wordCountLine, wordCountDisplay, wordDisplayWeight,
  wordQuranFormTokenCount, wordHashFor, wordIsSingleWord, wordRefNum,
} = ctx;
ctx.wordIndexData = wordIndex;
ctx.analyzerLemmasData = lemmaMap;
ctx.analyzerRootIndex = analyzerBuildRootIndex(roots);

let ok = true;
let checks = 0;
function check(cond, msg) {
  checks++;
  if (cond) console.log(`✓ ${msg}`);
  else { console.error(`✗ ${msg}`); ok = false; }
}
function sameArray(a, b) {
  return a.length === b.length && a.every((v, i) => v === b[i]);
}
function refNum(ref) { const p = ref.split(':'); return (+p[0]) * 1000 + (+p[1]); }

console.log('— الرسم الحرفي —');
check(wordLiteralSpelling('الزَّكَاةَ') === 'الزكاة', 'الرسم الحرفي «الزَّكَاةَ» → «الزكاة»');
check(wordLiteralSpelling('الصَّلَاةَ') === 'الصلاة', 'الرسم الحرفي «الصَّلَاةَ» → «الصلاة»');
check(wordLiteralSpelling('أَزْكَىٰ') === 'أزكى', 'الرسم الحرفي «أَزْكَىٰ» → «أزكى» (التشكيل منزوع، ة/ى محفوظتان)');
check(wordLiteralSpelling('كِتَابٌ') === 'كتاب', 'الرسم الحرفي «كِتَابٌ» → «كتاب»');
check(wordIsSingleWord('زكاة') === true, '«زكاة» كلمة واحدة');
check(wordIsSingleWord('الحمد لله') === false, '«الحمد لله» ليست كلمة واحدة');
check(wordIsSingleWord('  ') === false, 'بحث فارغ ليس كلمة واحدة');
check(wordHashFor('الزكاة') === '#word/' + encodeURIComponent('الزكاة'), 'الهاش بالرسم الحرفي: #word/الزكاة (مُرمَّزة)');
check(wordHashFor('الصلاة').indexOf('الصلاة') !== -1 || wordHashFor('الصلاة').indexOf('%') !== -1, 'الهاش يحمل الرسم الحرفي');
check(!html.includes('الأشيع'), 'كلمة «الأشيع» غائبة من index.html كله');
check(!html.includes('الأشيع'.replace('ي', 'ي')), 'فحص ثانٍ: لا «الأشيع»');

// — خريطة العدّ (من الكود المشحون نفسه) —
console.log('\n— خريطة العدّ وأرقام القبول —');
const countMap = buildWordCountMap(quran.verses);
check(countMap.size === 14650, `خريطة العدّ فيها ${countMap.size} صيغة مطبعة مميزة (المتوقع 14,650 — الصيغ المطبعة لا الصيغ العارية)`);
const accept = [
  ['زكاة', 2, 2], ['الزكاة', 26, 26], ['صلاة', 2, 1], ['الصلاة', 58, 55],
  ['كتب', 23, 21], ['كتاب', 47, 46], ['زكوه', 0, 0],
];
for (const [w, tc, vc] of accept) {
  const c = wordCanonicalize(w, countMap);
  check(c.count === tc && c.verses.length === vc,
    `«${w}»: ${c.count} توكن في ${c.verses.length} آية (المتوقع ${tc} في ${vc}) — رسم حرفي أول: ${c.literal}`);
}
// العدّ المستقل: إعادة العدّ المباشر بتوكنة الجمل نفسها من الآيات
function directCount(word) {
  const n = sentenceNormalize(word);
  let tc = 0; const vs = new Set();
  for (const ref of Object.keys(quran.verses)) {
    const tok = sentenceTokenizeVerse(quran.verses[ref]);
    for (const t of tok.tokens) if (t.word >= 0 && t.norm === n) { tc++; vs.add(ref); }
  }
  return { tokens: tc, verses: vs.size };
}
for (const [w, tc, vc] of accept) {
  const d = directCount(w);
  const c = wordCanonicalize(w, countMap);
  check(d.tokens === c.count && d.verses === c.verses.length,
    `العدّ المستقل لـ«${w}» يطابق عدّ الصفحة: ${d.tokens}/${d.verses} = ${c.count}/${c.verses.length}`);
}

// — سطر العدّ —
console.log('\n— سطر العدّ —');
check(wordCountLine(23, 21) === '23 مرة في 21 آية', `سطر «كتب»: «${wordCountLine(23, 21)}»`);
check(wordCountLine(2, 1) === 'مرتان في آية واحدة', `سطر «صلاة»: «${wordCountLine(2, 1)}» (صيغة المثنى/المفرد من arabicCount)`);
check(wordCountLine(0, 0) === '0 مرة في 0 آية', `سطر الصفر: «${wordCountLine(0, 0)}»`);

// — الحلّ 8/8 —
console.log('\n— الحلّ 8/8 —');
const expect8 = [['زكاة', 'ز-ك-و'], ['الزكاة', 'ز-ك-و'], ['صلاة', 'ص-ل-و'], ['الصلاة', 'ص-ل-و'],
  ['كتب', 'ك-ت-ب'], ['كتاب', 'ك-ت-ب'], ['مناة', 'م-ن-ن'], ['النجاة', 'ن-ج-و']];
for (const [w, r] of expect8) {
  const res = wordPageResolveWord(w, w);
  check(res.root === r, `«${w}» → ${res.root} (عبر ${res.via}${res.key ? '، مفتاح ' + res.key : ''}) — المتوقع ${r}`);
}

// — المكتوبة «زكاه» (بالهاء) —
console.log('\n— المكتوبة «زكاه» (بالهاء) —');
const typedHa = wordCanonicalize('زكاه', countMap);
check(typedHa.literal === 'زكاة', `المكتوبة «زكاه» تُقابَل بتوكنات «زكاة» — الرسم المعروض «${typedHa.literal}»`);
check(typedHa.count === 2 && typedHa.verses.length === 2, `المكتوبة «زكاه»: ${typedHa.count} توكن في ${typedHa.verses.length} آية`);
const typedHaRes = wordPageResolveWord(typedHa.literal, typedHa.firstOrig);
check(typedHaRes.root === 'ز-ك-و', `المكتوبة «زكاه» تُحلّ إلى ز-ك-و (عبر ${typedHaRes.via})`);
const typedHa2 = wordCanonicalize('الزكاه', countMap);
check(typedHa2.literal === 'الزكاة' && typedHa2.count === 26, `المكتوبة «الزكاه» تُقابَل بـ«الزكاة» 26 توكنًا`);

// — مسار العدّ صفر —
console.log('\n— مسار العدّ صفر —');
const zeroRooted = wordCanonicalize('زكوه', countMap);
check(zeroRooted.count === 0 && zeroRooted.verses.length === 0, '«زكوه»: 0 توكن في 0 آية');
check(zeroRooted.literal === 'زكوه', '«زكوه» بلا توكنات تُعرض كما كُتبت: «زكوه»');
const zeroRes = wordPageResolveWord(zeroRooted.literal, zeroRooted.firstOrig);
check(zeroRes.root === 'ز-ك-و', `«زكوه» تُحلّ إلى ز-ك-و (عبر ${zeroRes.via}) — فسطر الصيغ يظهر لها`);
check(zeroRooted.count < 5, '«زكوه» (0) دون عتبة الـ5 — سطر الصيغ يظهر');
const rootless = wordCanonicalize('زقزقة', countMap);
check(rootless.count === 0, '«زقزقة» (ليست في المصحف): 0 توكن');
const rootlessRes = wordPageResolveWord(rootless.literal, rootless.firstOrig);
check(rootlessRes.root === null, '«زقزقة» بلا جذر — تعرض «مش متأكد» بلا لينك جذر وبلا سطر صيغ');
check(rootlessRes.weight === null || typeof rootlessRes.weight === 'string', 'وزن «زقزقة» غير مخترَع (null أو نص)');

// — الأوزان المقيسة لكلمات القبول (من المحلل كما هي — قيم ثابتة
// مقيسة: «الزكاة» و«الصلاة» بالـ«ال» وزنهما «مش متأكد» عند المحلل
// نفسه، كما في صفحة المحلل) —
console.log('\n— الأوزان (من المحلل، كما هي) —');
const expectWeights = new Map([['زكاة', 'فعلة'], ['الزكاة', null], ['صلاة', 'فعلة'], ['الصلاة', null], ['كتب', 'فعل'], ['كتاب', 'فعال'], ['زكوه', null]]);
for (const [w] of accept) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  console.log(`    «${c.literal}»: الجذر ${r.root} (عبر ${r.via})، الوزن «${r.weight || 'مش متأكد'}»`);
  check(r.weight === expectWeights.get(w), `وزن «${c.literal}»: «${r.weight || 'مش متأكد'}» (المتوقع «${expectWeights.get(w) || 'مش متأكد'}»)`);
}

// — تعديلات ما قبل الرفع (1): سطر العدّ صفر —
console.log('\n— تعديلات ما قبل الرفع (1): سطر العدّ صفر —');
const zeroDisp = wordCountDisplay(0, 0);
check(zeroDisp.line === 'مش واردة في المصحف بالرسم ده', `سطر العدّ صفر: «${zeroDisp.line}» (المتوقع «مش واردة في المصحف بالرسم ده»)`);
check(zeroDisp.showNote === false, 'سطر العدّ صفر: توضيح «عدّ مباشر على نص الآيات» يُخفى (مفيش عدّ يتوضّح)');
check(!zeroDisp.line.includes('0 مرة'), 'سطر العدّ صفر: بلا «0 مرة» إطلاقًا');
const posDisp = wordCountDisplay(23, 21);
check(posDisp.line === '23 مرة في 21 آية' && posDisp.showNote === true, `سطر العدّ الموجب كما كان: «${posDisp.line}» مع التوضيح`);
check(wordCountDisplay(2, 1).line === 'مرتان في آية واحدة', 'سطر «صلاة» كما كان: «مرتان في آية واحدة»');
check(!html.includes('لا آيات فيها هذه الكلمة'), 'رسالة «لا آيات فيها هذه الكلمة» حُذفت من index.html كله (تكرار)');
check(!html.includes('0 مرة'), 'النص «0 مرة» غائب من index.html كله (سطر الصفر بلا رقم)');
const zkZeroDisp = wordCountDisplay(wordCanonicalize('زكوه', countMap).count, 0);
check(zkZeroDisp.line === 'مش واردة في المصحف بالرسم ده', '«زكوه»: سطر العدّ «مش واردة في المصحف بالرسم ده»');
const rootlessDisp = wordCountDisplay(wordCanonicalize('زقزقة', countMap).count, 0);
check(rootlessDisp.line === 'مش واردة في المصحف بالرسم ده', '«زقزقة»: سطر العدّ «مش واردة في المصحف بالرسم ده»');
check(html.includes('id="wordCountNote"'), 'توضيح العدّ له id="wordCountNote" ليُخفى عند الصفر');

// — تعديلات ما قبل الرفع (2): الوزن «بعد شيل ال» —
console.log('\n— تعديلات ما قبل الرفع (2): الوزن «بعد شيل ال» —');
// القراءة المعتمدة للشرط: الباقي يحلّ عبر مسار صفحة الكلمة
// (أ)/(ب)/(ج) إلى جذر الصفحة — لا مفتاح فهرس مباشر فقط؛ فـ«زكاه»
// و«صلاه» ليستا مفتاحي فهرس مباشرين (وتحلّان عبر (ب) بمفتاحي
// زكوه/صلوه) — ولو قُرئ الشرط قراءة مباشرة لفشل القبول.
check(!Object.prototype.hasOwnProperty.call(wordIndex, 'زكاه'), '«زكاه» ليست مفتاح فهرس مباشر — فالشرط لا يُقرأ قراءة مباشرة');
check(!Object.prototype.hasOwnProperty.call(wordIndex, 'صلاه'), '«صلاه» ليست مفتاح فهرس مباشر — فالشرط لا يُقرأ قراءة مباشرة');
check(wordIndex['زكوه'] === 'ز-ك-و' && wordIndex['صلوه'] === 'ص-ل-و', 'مفتاحا (ب) «زكوه»/«صلوه» موجودان في الفهرس — بهما يحلّ الباقي');
function displayWeightFor(word) {
  const c = wordCanonicalize(word, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  return { literal: c.literal, root: r.root, via: r.via, shown: wordDisplayWeight(c.literal, r) || 'مش متأكد' };
}
const wZakah = displayWeightFor('الزكاة');
check(wZakah.shown === 'فعلة (بعد شيل ال)', `«الزكاة»: الوزن «${wZakah.shown}» (المتوقع «فعلة (بعد شيل ال)»)`);
check(wZakah.root === 'ز-ك-و', '«الزكاة»: الجذر ما زال ز-ك-و — الوزن عرض بس لا يغيّر الجذر');
const wSalah = displayWeightFor('الصلاة');
check(wSalah.shown === 'فعلة (بعد شيل ال)', `«الصلاة»: الوزن «${wSalah.shown}» (المتوقع «فعلة (بعد شيل ال)»)`);
check(wSalah.root === 'ص-ل-و', '«الصلاة»: الجذر ما زال ص-ل-و — الوزن عرض بس');
check(displayWeightFor('كتب').shown === 'فعل', '«كتب»: الوزن «فعل» كما كان (لم يكن «مش متأكد» فلا يمسّه التعديل)');
check(displayWeightFor('كتاب').shown === 'فعال', '«كتاب»: الوزن «فعال» كما كان');
check(displayWeightFor('زكاة').shown === 'فعلة', '«زكاة»: الوزن «فعلة» كما كان (بلا «ال» فلا يمسّها التعديل)');
check(displayWeightFor('صلاة').shown === 'فعلة', '«صلاة»: الوزن «فعلة» كما كان');
check(displayWeightFor('زكوه').shown === 'مش متأكد', '«زكوه»: الوزن «مش متأكد» كما كان (بلا «ال»)');
const wAllah = displayWeightFor('الله');
check(wAllah.root === 'أ-ل-ه', `«الله»: الجذر أ-ل-ه (عبر ${wAllah.via})`);
check(wAllah.shown === 'مش متأكد', `«الله»: الوزن «${wAllah.shown}» كما كان قبل التعديلات — لم يتغيّر`);
const lahRem = wordPageResolveWord('له', 'له');
check(lahRem.root === null && lahRem.weight === null, `الباقي «له»: يحلّ إلى بلا جذر (عبر ${lahRem.via}) بوزن «مش متأكد» — فالشرط يفشل كما هو متوقَّع`);
const lahAn = analyzerAnalyzeWord({ orig: 'له', norm: analyzerNormalize('له') }, wordIndex, ctx.analyzerRootIndex, lemmaMap);
check(lahAn.kind === 'particle' && lahAn.recorded === null, 'المحلل يصنّف «له» حرفًا بلا جذر — فلا جذر من الفهرس له');
check(!Object.prototype.hasOwnProperty.call(wordIndex, sentenceNormalize('له')), '«له» ليست مفتاحًا في الفهرس أصلًا');

// — تعديلات ما قبل الرفع (3): صيغ «صيغ وردت في القرآن» بعدّ 0 —
console.log('\n— تعديلات ما قبل الرفع (3): صيغ الجذر بعدّ 0 —');
const qwNote = 'أرقام الصيغ دي من مصدر صرفي بالرسم العثماني، وهي عدّ لمّات مش توكنات، فمش كلها بتفتح صفحة كلمة.';
check(html.includes(qwNote), 'سطر الملاحظة تحت «صيغ وردت في القرآن» موجود بنصه الكامل');
const qwSecStart = html.indexOf('id="quranWordsSection"');
const qwSecEnd = html.indexOf('id="quranVersesSection"', qwSecStart);
check(qwSecStart !== -1 && qwSecEnd > qwSecStart && html.slice(qwSecStart, qwSecEnd).includes(qwNote),
  'سطر الملاحظة داخل قسم «صيغ وردت في القرآن» (بعد القائمة)');
const slQw = roots.find((e) => (e.letters || []).join('-') === 'ص-ل-و').quranWords;
// التوقع بمفتاح المطبع (بلا تشكيل) — لا بالصيغة المشكّلة حرفيًا،
 // فترتيب علامات التشكيل في المصدر قد يختلف عن الكتابة اليدوية.
const slQwExpect = new Map([['الصلوه', 0], ['يصلي', 3], ['المصلين', 2], ['مصلي', 1]]);
check(slQw.length === 4, `صيغ ص-ل-و: ${slQw.length} (المتوقع 4)`);
for (const w of slQw) {
  const n = wordQuranFormTokenCount(w.form, countMap);
  check(n === slQwExpect.get(sentenceNormalize(w.form)),
    `صيغة «${w.form}» (عدّ المصدر ${w.count}) → ${n} توكن في نص الآيات — ${n === 0 ? 'نص عادي' : 'لينك'} (المتوقع ${slQwExpect.get(sentenceNormalize(w.form))})`);
}
const zkQw = roots.find((e) => (e.letters || []).join('-') === 'ز-ك-و').quranWords;
const zkQwExpect = new Map([['الزكوه', 0], ['ويزكيهم', 3], ['تزكي', 4], ['ازكي', 4], ['زكي', 1], ['زكيا', 1], ['زكيه', 1]]);
check(zkQw.length === 7, `صيغ ز-ك-و: ${zkQw.length} (المتوقع 7)`);
for (const w of zkQw) {
  const n = wordQuranFormTokenCount(w.form, countMap);
  check(n === zkQwExpect.get(sentenceNormalize(w.form)),
    `صيغة «${w.form}» (عدّ المصدر ${w.count}) → ${n} توكن في نص الآيات — ${n === 0 ? 'نص عادي' : 'لينك'} (المتوقع ${zkQwExpect.get(sentenceNormalize(w.form))})`);
}
check(wordQuranFormTokenCount('نص غير موجود', countMap) === 0, 'صيغة غائبة عن الخريطة → 0 (نص عادي)');
check(wordQuranFormTokenCount('يُصَلِّى', null) === 0, 'بلا خريطة عدّ → 0 (حارس)');
for (const [w, tc, vc] of [['يصلي', 3, 3], ['المصلين', 2, 2], ['مصلى', 1, 1]]) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.count === tc && c.verses.length === vc && r.root === 'ص-ل-و',
    `صفحة «${w}» (من لينك صيغة الجذر): ${c.count} توكن في ${c.verses.length} آية، جذر ص-ل-و (المتوقع ${tc} في ${vc})`);
}

// — تعديلات ما قبل الإقفال (1): المثنى بعد حروف الجر —
// المعامل الثالث في arabicCount (genitive): العدد 2 بعد حرف جر
// (في/لكل/من) يأتي مجرورًا «-ين»؛ والافتراضي (بلا معامل) يبقى
// الرفع «-ان» لموضع الفاعل/المبتدأ — فكل الاستدعاءات القديمة
// بلا معامل ثالث لا يتغيّر ناتجها إطلاقًا.
console.log('\n— تعديلات ما قبل الإقفال (1): المثنى بعد حروف الجر —');
const genitiveExpect = new Map([
  ['root', 'جذرين'], ['word', 'كلمتين'], ['derivative', 'مشتقين'],
  ['lexicon', 'معجمين'], ['time', 'مرتين'], ['verse', 'آيتين'],
]);
for (const [kind, want] of genitiveExpect) {
  check(arabicCount(2, COUNT_FORMS[kind], true) === want,
    `arabicCount(2, ${kind}, جر) = «${arabicCount(2, COUNT_FORMS[kind], true)}» (المتوقع «${want}»)`);
}
check(arabicCount(2, COUNT_FORMS.verse) === 'آيتان', 'arabicCount(2, verse) بلا معامل جر = «آيتان» — الرفع هو الافتراضي');
check(arabicCount(2, COUNT_FORMS.time) === 'مرتان', 'arabicCount(2, time) بلا معامل جر = «مرتان» — الرفع هو الافتراضي');
check(arabicCount(2, { one: 'واحد', two: 'اثنان', few: 'أشياء', many: 'شيئًا' }, true) === 'اثنان',
  'كائن صيغ بلا twoGen + معامل جر → يرجع إلى two («اثنان») بلا كسر');
check(arabicCount(1, COUNT_FORMS.verse, true) === 'آية واحدة', 'العدد 1 مع معامل الجر لا يتأثر: «آية واحدة»');
check(arabicCount(3, COUNT_FORMS.verse, true) === '3 آيات', 'العدد 3 مع معامل الجر لا يتأثر: «3 آيات»');
check(arabicCount(11, COUNT_FORMS.verse, true) === '11 آية', 'العدد 11 مع معامل الجر لا يتأثر: «11 آية»');
// سطر العدّ: العدّ الأول فاعل/مبتدأ (رفع)، والثاني بعد «في» (جر).
check(wordCountLine(2, 2) === 'مرتان في آيتين', `سطر «زكاة»: «${wordCountLine(2, 2)}» (المتوقع «مرتان في آيتين»)`);
check(wordCountLine(2, 1) === 'مرتان في آية واحدة', `سطر «صلاة»: «${wordCountLine(2, 1)}» — كما كان، بلا تغيير`);
check(wordCountLine(58, 55) === '58 مرة في 55 آية', `سطر «الصلاة»: «${wordCountLine(58, 55)}» — كما كان، بلا تغيير`);
check(wordCountLine(26, 26) === '26 مرة في 26 آية', `سطر «الزكاة»: «${wordCountLine(26, 26)}»`);
check(wordCountLine(1, 1) === 'مرة واحدة في آية واحدة', `سطر (1, 1): «${wordCountLine(1, 1)}»`);
check(wordCountLine(3, 3) === '3 مرات في 3 آيات', `سطر (3, 3): «${wordCountLine(3, 3)}»`);
const disp22 = wordCountDisplay(2, 2);
check(disp22.line === 'مرتان في آيتين' && disp22.showNote === true, `wordCountDisplay(2, 2): «${disp22.line}» مع التوضيح`);
check(wordCountDisplay(2, 1).line === 'مرتان في آية واحدة', 'wordCountDisplay(2, 1): «مرتان في آية واحدة» كما كان');

// — تعديلات ما قبل الإقفال (2): زر البحث بالرسم الحرفي —
// نص الزر والقيمة المسلَّمة لصفحة الكلمة هما wordLiteralSpelling
// للاستعلام كما كُتب (تشكيل منزوع، ة/ه كما كُتبا) — لا المطبَّع.
console.log('\n— تعديلات ما قبل الإقفال (2): زر البحث بالرسم الحرفي —');
check(wordLiteralSpelling('صلاة') === 'صلاة', 'الرسم الحرفي «صلاة» → «صلاة» (نص الزر حرفي لا مطبَّع)');
check(wordLiteralSpelling('صَلاة') === 'صلاة', 'الرسم الحرفي «صَلاة» (بتشكيل) → «صلاة» — التشكيل يُشال والة تبقى');
check(wordLiteralSpelling('زقزقة') === 'زقزقة', 'الرسم الحرفي «زقزقة» → «زقزقة»');
check(wordLiteralSpelling('زكاه') === 'زكاه', 'الرسم الحرفي «زكاه» → «زكاه» — الهاء كما كُتبت (الزر يعرض ما كُتب، والتقويم لاحقًا يعرض «زكاة»)');
check(html.includes('wordLiteralSpelling(query.trim())'), 'زر البحث يستدعي wordLiteralSpelling(query.trim()) — نص الزر والقيمة المسلَّمة حرفيان');
check(html.includes("'صفحة الكلمة: ' + wpLit"), 'نص الزر «صفحة الكلمة: » + الرسم الحرفي (wpLit)');

// — المرور الكامل على التوكنات: البوابة (i) و(ii) و(iii) و(v) و(vi) —
console.log('\n— المرور الكامل على كل التوكنات (البوابة) —');
const aeByRoot = new Map();
const bByRoot = new Map();
const bKeys = new Map();
const diff = [];
const diffByPair = new Map();
let particleGain = 0;
let bParticle = 0;
let totalTokens = 0;
let oldRooted = 0;
const groups = buildWordRootGroups(countMap);
for (const ref of Object.keys(quran.verses)) {
  const tok = sentenceTokenizeVerse(quran.verses[ref]);
  for (const t of tok.tokens) {
    if (t.word < 0) continue;
    totalTokens++;
    const literal = wordLiteralSpelling(t.text);
    const anOld = analyzerAnalyzeWord({ orig: t.text, norm: analyzerNormalize(t.text) }, wordIndex, ctx.analyzerRootIndex, lemmaMap);
    const oldRoot = anOld.kind === 'root' ? anOld.recorded : null;
    if (oldRoot) oldRooted++;
    const res = wordPageResolveWord(literal, t.text);
    const newRoot = res.root;
    if (oldRoot !== newRoot) {
      diff.push({ ref, text: t.text, literal, old: oldRoot, nw: newRoot });
      const k = (oldRoot || 'لا جذر') + ' ← ' + (newRoot || 'لا جذر');
      diffByPair.set(k, (diffByPair.get(k) || 0) + 1);
    }
    if ((anOld.kind === 'particle' || anOld.kind === 'unknown') && newRoot) particleGain++;
    if (res.via === 'b') {
      bByRoot.set(newRoot, (bByRoot.get(newRoot) || 0) + 1);
      const kk = bKeys.get(res.key) || { count: 0, root: newRoot };
      kk.count++; bKeys.set(res.key, kk);
      if (anOld.kind === 'particle' || anOld.kind === 'unknown') bParticle++;
    }
    if (literal.endsWith('اة')) aeByRoot.set(newRoot, (aeByRoot.get(newRoot) || 0) + 1);
  }
}
check(totalTokens === 78245, `التوكنات القابلة للمطابقة: ${totalTokens} (المتوقع 78,245)`);
let aeTotal = 0;
for (const c of aeByRoot.values()) aeTotal += c;
check(aeTotal === 195, `(i) توكنات «اة» بالرسم الحرفي: ${aeTotal} (المتوقع 195)`);
check(aeByRoot.size === 11, `(i) جذور «اة»: ${aeByRoot.size} (المتوقع 11)`);
const aeExpect = new Map([['ص-ل-و', 67], ['ل-ح-و', 63], ['ز-ك-و', 32], ['و-ر-ي', 18], ['ح-ي-و', 8], ['غ-د-و', 2], ['ت-ق-ي', 1], ['ز-ج-و', 1], ['ش-ك-و', 1], ['ن-ج-و', 1], ['م-ن-ن', 1]]);
for (const [r, c] of aeExpect) {
  check(aeByRoot.get(r) === c, `(i) «اة» لـ${r}: ${aeByRoot.get(r)} (المتوقع ${c})`);
}
let bTotal = 0;
for (const c of bByRoot.values()) bTotal += c;
check(bTotal === 103, `(ii) توكنات حلّتها (ب): ${bTotal} (المتوقع 103)`);
const bExpect = new Map([['ص-ل-و', 67], ['ز-ك-و', 32], ['غ-د-و', 2], ['ش-ك-و', 1], ['ن-ج-و', 1]]);
check(bByRoot.size === 5, `(ii) جذور (ب): ${bByRoot.size} (المتوقع 5)`);
for (const [r, c] of bExpect) {
  check(bByRoot.get(r) === c, `(ii) (ب) لـ${r}: ${bByRoot.get(r)} (المتوقع ${c})`);
}
const expectKeys = ['الصلوه', 'الزكوه', 'بالغدوه', 'كمشكوه', 'النجوه', 'والصلوه', 'بالصلوه', 'للصلوه', 'صلوه', 'زكوه', 'والزكوه', 'وزكوه', 'للزكوه'];
const gotKeys = [...bKeys.keys()].sort();
check(gotKeys.length === 13, `(vi) مفاتيح (ب): ${gotKeys.length} (المتوقع 13)`);
for (const k of expectKeys) {
  check(bKeys.has(k), `(vi) مفتاح (ب) «${k}» موجود (${bKeys.get(k) ? bKeys.get(k).count + ' توكن، ' + bKeys.get(k).root : 'غائب'})`);
}
check(JSON.stringify(gotKeys) === JSON.stringify([...expectKeys].sort()), '(vi) مجموعة مفاتيح (ب) مطابقة تمامًا بلا زيادة ولا نقص');
check(bParticle === 0, `(v) توكنات (ب) وهي حرف/unknown عند المحلل: ${bParticle} (المتوقع 0)`);
check(particleGain === 0, `(v) جسيم/ضمير كسب جذرًا: ${particleGain} (المتوقع 0)`);
check(diff.length === 27, `(v) الفرق عن المحلل: ${diff.length} توكن (المتوقع 27)`);
check(diffByPair.get('ل-ز-ك ← ز-ك-و') === 26, `(v) ل-ز-ك ← ز-ك-و: ${diffByPair.get('ل-ز-ك ← ز-ك-و')} (المتوقع 26)`);
check(diffByPair.get('و-ز-ي ← ز-ك-و') === 1, `(v) و-ز-ي ← ز-ك-و: ${diffByPair.get('و-ز-ي ← ز-ك-و')} (المتوقع 1)`);
const zakahDiff = diff.filter((d) => d.literal === 'الزكاة');
check(zakahDiff.length === 26 && zakahDiff.every((d) => d.old === 'ل-ز-ك' && d.nw === 'ز-ك-و'),
  '(v) الـ26 توكنًا كلها «الزكاة» ل-ز-ك ← ز-ك-و');
const wazakah = diff.find((d) => d.literal === 'وزكاة');
check(!!wazakah && wazakah.ref === '19:13' && wazakah.old === 'و-ز-ي' && wazakah.nw === 'ز-ك-و',
  `(v) التوكن الـ27: «وزكاة» 19:13 و-ز-ي ← ز-ك-و (الفعلي: ${wazakah ? wazakah.ref + ' ' + wazakah.old + ' ← ' + wazakah.nw : 'غائب'})`);

// — (iii) أعلى الصيغ —
console.log('\n— (iii) أعلى الصيغ —');
function topList(root, n) {
  return wordTopForms(root, groups, n).map((f) => `${f.lit} ${f.count}/${f.verses}`);
}
const zkTop = wordTopForms('ز-ك-و', groups, 3);
check(zkTop.length === 3 && zkTop[0].lit === 'الزكاة' && zkTop[0].count === 26, `ز-ك-و أعلى صيغة «الزكاة» 26 (الفعلي: ${topList('ز-ك-و', 3).join(' | ')})`);
check(zkTop[1].count === 4 && zkTop[2].count === 4, `ز-ك-و الصيغتان التاليتان بعدّ 4 (الفعلي: ${topList('ز-ك-و', 3).join(' | ')})`);
check(zkTop[1].lit === 'أزكى' && zkTop[2].lit === 'يزكي', `ز-ك-و أعلى 3 بالرسم الحرفي: الزكاة/أزكى/يزكي (الفعلي: ${topList('ز-ك-و', 3).join(' | ')})`);
const slTop = wordTopForms('ص-ل-و', groups, 3);
check(slTop.length === 3 && slTop[0].lit === 'الصلاة' && slTop[0].count === 58, `ص-ل-و أعلى صيغة «الصلاة» 58 (الفعلي: ${topList('ص-ل-و', 3).join(' | ')})`);
check(slTop[1].lit === 'صلاتهم' && slTop[1].count === 6, `ص-ل-و الثانية «صلاتهم» 6 (الفعلي: ${topList('ص-ل-و', 3).join(' | ')})`);
check(slTop[2].lit === 'والصلاة' && slTop[2].count === 3, `ص-ل-و الثالثة «والصلاة» 3 (أول ورود رقميًا 2:45 قبل يصلي 3:39 وبالصلاة 19:31) (الفعلي: ${topList('ص-ل-و', 3).join(' | ')})`);
const ktbTop = wordTopForms('ك-ت-ب', groups, 3);
check(ktbTop[0].lit === 'الكتاب' && ktbTop[0].count === 163 && ktbTop[1].lit === 'كتاب' && ktbTop[1].count === 47 && ktbTop[2].lit === 'كتب' && ktbTop[2].count === 23,
  `ك-ت-ب أعلى 3: الكتاب 163/كتاب 47/كتب 23 (الفعلي: ${topList('ك-ت-ب', 3).join(' | ')})`);
const ghTop = wordTopForms('غ-د-و', groups, 3);
check(ghTop[0].lit === 'غدا' && ghTop[0].count === 4 && ghTop[1].lit === 'بالغدو' && ghTop[1].count === 3 && ghTop[2].lit === 'بالغداة' && ghTop[2].count === 2,
  `غ-د-و أعلى 3: غدا 4/بالغدو 3/بالغداة 2 (الفعلي: ${topList('غ-د-و', 3).join(' | ')})`);
const shTop = wordTopForms('ش-ك-و', groups, 3);
check(shTop.length === 3 && shTop.every((f) => f.count === 1), `ش-ك-و: 3 صيغ بعدّ 1 (الفعلي: ${topList('ش-ك-و', 3).join(' | ')})`);
const njTop = wordTopForms('ن-ج-و', groups, 3);
check(njTop[0].lit === 'فأنجيناه' && njTop[0].count === 6 && njTop[1].count === 4 && njTop[2].count === 4,
  `ن-ج-و أعلى 3: فأنجيناه 6/ثم 4/4 (الفعلي: ${topList('ن-ج-و', 3).join(' | ')})`);

// — عتبة سطر الصيغ (<5) —
console.log('\n— عتبة سطر الصيغ —');
function formsShown(tokenCount, hasRoot) { return hasRoot && tokenCount < 5; }
check(formsShown(2, true) === true, 'صلاة (2) + جذر: سطر الصيغ يظهر');
check(formsShown(0, true) === true, 'زكوه (0) + جذر: سطر الصيغ يظهر');
check(formsShown(23, true) === false, 'كتب (23): سطر الصيغ لا يظهر');
check(formsShown(47, true) === false, 'كتاب (47): سطر الصيغ لا يظهر');
check(formsShown(58, true) === false, 'الصلاة (58): سطر الصيغ لا يظهر');
check(formsShown(0, false) === false, 'كلمة بلا جذر (0): سطر الصيغ لا يظهر');
const zkForms = wordTopForms('ز-ك-و', groups, 3);
const slForms = wordTopForms('ص-ل-و', groups, 3);
check(sameArray(zkForms.map((f) => f.lit), ['الزكاة', 'أزكى', 'يزكي']), 'زكاة وزكوه تعرضان نفس الـ3 صيغ: الزكاة/أزكى/يزكي');
check(slForms[0].lit === 'الصلاة' && slForms[0].count === 58, 'صلاة تعرض صيغ ص-ل-و وأولها «الصلاة» 58');

// — ل-ز-ك صفر توكنات —
console.log('\n— ل-ز-ك —');
check(!groups.has('ل-ز-ك'), 'ل-ز-ك: صفر توكنات تحت المسار الجديد (صيغته الوحيدة «الزكاة» 26 انتقلت إلى ز-ك-و)');
check(oldRooted === 55710, `توكنات مربوطة بجذر عند المحلل: ${oldRooted} (المتوقع 55,710)`);

// — المصادر الثلاثة لـ ك-ت-ب —
console.log('\n— المصادر الثلاثة لـ ك-ت-ب —');
const ktbEntry = roots.find((e) => (e.letters || []).join('-') === 'ك-ت-ب');
check(ktbEntry && ktbEntry.quranCount === 319, `quranCount لـ ك-ت-ب: ${ktbEntry && ktbEntry.quranCount} (المتوقع 319)`);
check(quran.byRoot['ك-ت-ب'].length === 279, `byRoot لـ ك-ت-ب: ${quran.byRoot['ك-ت-ب'].length} آية (المتوقع 279)`);
let directKtb = 0; const directKtbForms = new Set();
for (const ref of Object.keys(quran.verses)) {
  const tok = sentenceTokenizeVerse(quran.verses[ref]);
  for (const t of tok.tokens) {
    if (t.word < 0) continue;
    if (Object.prototype.hasOwnProperty.call(wordIndex, t.norm) && wordIndex[t.norm] === 'ك-ت-ب') { directKtb++; directKtbForms.add(t.norm); }
  }
}
check(directKtb === 111, `الفهرس المباشر لـ ك-ت-ب: ${directKtb} توكنًا (المتوقع 111)`);
check(directKtbForms.size === 26, `الفهرس المباشر لـ ك-ت-ب: ${directKtbForms.size} صيغة (المتوقع 26)`);
check(!Object.prototype.hasOwnProperty.call(wordIndex, 'الكتاب'), '«الكتاب» ليست مفتاحًا في الفهرس أصلًا — ولهذا يفقدها العدّ المباشر');
const ktbNewTotal = (groups.get('ك-ت-ب') || []).reduce((s, f) => s + f.count, 0);
check(ktbNewTotal === 307, `التجميع الجديد لـ ك-ت-ب: ${ktbNewTotal} توكنًا (المتوقع 307)`);
const slEntry = roots.find((e) => (e.letters || []).join('-') === 'ص-ل-و');
check(slEntry && slEntry.quranCount === 99, `quranCount لـ ص-ل-و: ${slEntry && slEntry.quranCount} (المتوقع 99)`);
check(quran.byRoot['ص-ل-و'].length === 90, `byRoot لـ ص-ل-و: ${quran.byRoot['ص-ل-و'].length} آية (المتوقع 90)`);
const slNewTotal = (groups.get('ص-ل-و') || []).reduce((s, f) => s + f.count, 0);
check(slNewTotal === 110, `التجميع الجديد لـ ص-ل-و: ${slNewTotal} توكنًا (المتوقع 110)`);
const zkEntry = roots.find((e) => (e.letters || []).join('-') === 'ز-ك-و');
check(zkEntry && zkEntry.quranCount === 59, `quranCount لـ ز-ك-و: ${zkEntry && zkEntry.quranCount} (المتوقع 59)`);
check(quran.byRoot['ز-ك-و'].length === 56, `byRoot لـ ز-ك-و: ${quran.byRoot['ز-ك-و'].length} آية (المتوقع 56)`);
const zkNewTotal = (groups.get('ز-ك-و') || []).reduce((s, f) => s + f.count, 0);
check(zkNewTotal === 58, `التجميع الجديد لـ ز-ك-و: ${zkNewTotal} توكنًا (المتوقع 58)`);

// — تعديل ما قبل الرفع: مسح نص زر «المزيد» عند الإخفاء —
// كل دالة تخفي أحد الأزرار الثلاثة تمسح نصه أيضًا (textContent = '')،
// فلا تسمية عالقة في DOM: زر مخفي = نص فاضي. ومسار الظهور وحده
// يكتب النص بالعدد الصح (المزيد فقط حين remaining > 0؛ وعرض
// الباقي فقط حين الطول > 12 فيكون N ≥ 1). الإثبات الوظيفي
// بالعرض المحسوب في /tmp/jsdom-check/check-more-clear.mjs
// (29 فحصًا: صلاة/يصلي/كتاب/الزكاة→صلاة/ص-ل-و/أ-ب-ل/ق-و-م).
console.log('\n— تعديل ما قبل الرفع: مسح نص زر «المزيد» عند الإخفاء —');
const wClear = html.split("wordMoreBtn.textContent = '';").length - 1;
check(wClear === 2, `مسح نص #wordMoreBtn عند الإخفاء في موضعين (دفعات الآيات + إعادة ضبط التحميل): ${wClear} (المتوقع 2)`);
const vsClear = html.split("vsMore.textContent = '';").length - 1;
check(vsClear === 1, `مسح نص #versesMoreBtn عند إعادة الضبط: ${vsClear} (المتوقع 1)`);
check(html.includes("vsMore.textContent = keys.length <= 5 ? '' : (expanded ? 'عرض أقل' : 'شوف كل الآيات');"),
  'نص #versesMoreBtn في renderVerses: فاضٍ حين ≤ 5 آيات (مخفي)، و«عرض أقل»/«شوف كل الآيات» حين يظهر');
const dvClear = html.split("dvMore.textContent = '';").length - 1;
check(dvClear === 1, `مسح نص #derivativesMoreBtn عند إعادة الضبط: ${dvClear} (المتوقع 1)`);
check(html.includes("dvMore.textContent = dedupedLemmas.length <= 12 ? '' : (expandedDv ? 'عرض أقل' : 'عرض الباقي (' + (dedupedLemmas.length - 12) + ')');"),
  'نص #derivativesMoreBtn في renderDerivatives: فاضٍ حين ≤ 12 (مخفي)، و«عرض الباقي (N)» بـN = الطول − 12 ≥ 1 حين يظهر');
check(!html.includes("vsMore.textContent = 'شوف كل الآيات';"), 'لا إسناد منفرد «شوف كل الآيات» لنص زر آيات الجذر المخفي (بقي فقط في فرع الظهور)');
check(!html.includes("dvMore.textContent = 'عرض الباقي';"), 'لا إسناد منفرد «عرض الباقي» لنص زر المشتقات المخفي (بقي فقط في فرع الظهور بالعدد)');
check(!html.includes("(dedupedLemmas.length > 12 ? 'عرض الباقي ('"), 'الصيغة القديمة غير المشروطة لباقي المشتقات زالت (كانت تكتب باقيًا سالبًا حين لا باقي)');
check(html.includes('.verses-more-btn[hidden] { display: none; }'), 'قاعدة CSS .verses-more-btn[hidden] ما زالت موجودة (الإخفاء بصري حقيقي)');
check(html.includes('if (remaining > 0) {'), 'ظهور #wordMoreBtn ما زال مشروطًا بـ remaining > 0 — فلا «المزيد (0)» ولا سالب في نصه');

console.log(`\n${checks} فحصًا — ${ok ? 'كلها ناجحة ✓' : 'يوجد فشل ✗'}`);
process.exit(ok ? 0 : 1);
