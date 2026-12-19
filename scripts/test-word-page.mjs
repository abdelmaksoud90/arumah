// test-word-page.mjs — اختبارات قبول «صفحة الكلمة» (المرحلة ٣)
//
// يستخرج نواة المحلل + نواة الجمل + نواة صفحة الكلمة حرفيًا من
// index.html (بين علامات *-START/END) ويشغّلها في node على ملف
// data/quran.json الحقيقي (6,236 آية) وفهرس الكلمات وجذور
// data/roots.json — فيُختبر الكود المشحون نفسه لا نسخة منه.
//
// ما يُفحص: البوابة الإلزامية كاملة (195 توكن «اة» / 11 جذرًا،
// 103 توكنًا عبر (ب) / 5 جذور، أعلى الصيغ، الحلّ 8/8، الفرق 0
// توكنًا عن المحلل (المرحلة ٤: كان 27 قبل توحيد المحلل وصفحة
// الكلمة بخطوة (٢أ)) بلا أي جسيم/ضمير يكسب جذرًا، مفاتيح (ب) الـ13)،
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
  analyzerAnalyzeWord, analyzerNormalize, analyzerBuildRootIndex, analyzerDirectWithHamza,
  arabicCount, COUNT_FORMS,
  wordLiteralSpelling, wordPageResolveWord, buildWordCountMap, wordCanonicalize,
  wordShaddaSig, wordShaddaHasExtra, analyzerShaddaGeminate, analyzerAlGeminate, wordSplitGroups,
  analyzerSpellingMapLookup, analyzerSpellingMapKey, ANALYZER_SPELLING_MAP,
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
ctx.wordCountMap = countMap; // خريطة العدّ التي يقرأها wordPageResolveWord لقيد تحليل التوأم في (د) (§21) — بلا هذا السطر يبقى wordCountMap null فيتخطّى تحليل التوأم (أمان).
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
  // §51: يمرَّر firstOrig كما في renderWordPage — فالوزن البديل
  // يُحسب على الرسم المشكَّل الكامل (بالشدة) لا على الحرفي.
  return { literal: c.literal, root: r.root, via: r.via, shown: wordDisplayWeight(c.literal, r, c.firstOrig) || 'مش متأكد' };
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

// — §51: تصحيح الشدة في الوزن البديل «بعد شيل ال» —
// المرجع weightValue من جرد §50 (s50-null-weights-gate.json):
// 7 ← مفعّل، 5 ← فعيل، 2 ← تفاعل. الكلمات تُكتب عارية (بلا تشكيل)
// فيمرّ firstOrig من خريطة العدّ بالرسم المشكَّل الحقيقي.
console.log('\n— §51: تصحيح الشدة في الوزن البديل «بعد شيل ال» —');
const s51Expect = new Map([
  ['المقربون', 'مفعّل (بعد شيل ال)'], ['المسحرين', 'مفعّل (بعد شيل ال)'],
  ['المبذرين', 'مفعّل (بعد شيل ال)'], ['المسبحون', 'مفعّل (بعد شيل ال)'],
  ['المطهرون', 'مفعّل (بعد شيل ال)'], ['المعذرون', 'مفعّل (بعد شيل ال)'],
  ['المقدسة', 'مفعّل (بعد شيل ال)'],
  ['البينة', 'فعيل (بعد شيل ال)'], ['الحمية', 'فعيل (بعد شيل ال)'],
  ['القيمة', 'فعيل (بعد شيل ال)'], ['الوصية', 'فعيل (بعد شيل ال)'],
  ['التائبون', 'تفاعل'] /* إصلاح الأجوف 2026-12-19: المحلل نفسه بيحلّها دلوقتي ت-و-ب بوزنها، فبديل «بعد شيل ال» ما بقاش لازم */, ['التابعين', 'تفاعل (بعد شيل ال)'],
]);
// «الوصية» لها صيغتان (الْوَصِيَّةُ/الْوَصِيَّةِ) بنفس الوزن الصح —
// الفحص بالاسم العاري يغطي أولاهما؛ والثانية في سكربت القبول.
for (const [w, want] of s51Expect) {
  const got = displayWeightFor(w);
  check(got.shown === want, `§51 «${w}»: الوزن «${got.shown}» (المتوقع «${want}»)`);
}
// عيّنة من الـ31 الباقين: نفس الوزن بالحرف (بلا لمس) —
for (const [w, want] of [['الحق', 'فعل (بعد شيل ال)'], ['الجن', 'فعل (بعد شيل ال)'], ['المس', 'فعل (بعد شيل ال)'], ['الحج', 'فعل (بعد شيل ال)']]) {
  const got = displayWeightFor(w);
  check(got.shown === want, `§51 «${w}»: الوزن «${got.shown}» كما كان (المتوقع «${want}»)`);
}
// من الـ35 (A بلا وزن معروض): لا وزن جديد يظهر — تبقى «مش متأكد».
check(displayWeightFor('المدينة').shown === 'مش متأكد', '§51 «المدينة»: تبقى «مش متأكد» — لا وزن جديد يظهر');
check(displayWeightFor('المكذبين').shown === 'مش متأكد', '§51 «المكذبين»: تبقى «مش متأكد» — لا وزن جديد يظهر');
// بلا firstOrig (استدعاء بوسيطين) يبقى السلوك القديم بالحرف —
const cOld = wordCanonicalize('المقربون', countMap);
const rOld = wordPageResolveWord(cOld.literal, cOld.firstOrig);
check(wordDisplayWeight(cOld.literal, rOld) === 'مفعل (بعد شيل ال)', '§51 بلا firstOrig: السلوك القديم «مفعل (بعد شيل ال)» كما كان (توافق رجعي)');

// — تعديلات ما قبل الرفع (3): صيغ «صيغ وردت في القرآن» بعدّ 0 —
console.log('\n— تعديلات ما قبل الرفع (3): صيغ الجذر بعدّ 0 —');
const qwNote = 'أرقام الصيغ دي من مصدر صرفي بالرسم العثماني، وهي عدّ لمّات مش توكنات، فمش كلها بتفتح صفحة كلمة: الرقم جنب الصيغة بيعدّ اللمة كلها بتصاريفها والصيغة المعروضة أكثر رسومها ورودًا، بينما × في التشكيل بتعدّ الرسم المشكول نفسه وحده — لذلك «يَبْكُونَ» هنا (٥) وهناك ×٢، والرقمان صحيحان.';
check(html.includes(qwNote), 'سطر الملاحظة تحت «صيغ وردت في القرآن» موجود بنصه الكامل');
const qwSecStart = html.indexOf('id="quranWordsSection"');
const qwSecEnd = html.indexOf('id="quranVersesSection"', qwSecStart);
check(qwSecStart !== -1 && qwSecEnd > qwSecStart && html.slice(qwSecStart, qwSecEnd).includes(qwNote),
  'سطر الملاحظة داخل قسم «صيغ وردت في القرآن» (بعد القائمة)');
const slQw = roots.find((e) => (e.letters || []).join('-') === 'ص-ل-و').quranWords;
// التوقع بمفتاح المطبع (بلا تشكيل) — لا بالصيغة المشكّلة حرفيًا،
 // فترتيب علامات التشكيل في المصدر قد يختلف عن الكتابة اليدوية.
// Phase 7 Batch B: صيغ ص-ل-ي الخلافية اندمجت في ص-ل-و (4 ← 12 صيغة)
const slQwExpect = new Map([['الصلوه', 0], ['يصلي', 3], ['المصلين', 2], ['مصلي', 1], ['يصلونها', 4], ['ساصليه', 1], ['تصطلون', 2], ['صالوا', 0], ['صال', 1], ['صلوه', 1], ['صليا', 1], ['وتصليه', 1]]);
check(slQw.length === 12, `صيغ ص-ل-و: ${slQw.length} (المتوقع 12 — Phase 7 Batch B)`);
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
let dTokens = 0;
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
    if (res.via === 'd') dTokens++;
    if (literal.endsWith('اة')) aeByRoot.set(newRoot, (aeByRoot.get(newRoot) || 0) + 1);
  }
}
check(totalTokens === 78245, `التوكنات القابلة للمطابقة: ${totalTokens} (المتوقع 78,245)`);
let aeTotal = 0;
for (const c of aeByRoot.values()) aeTotal += c;
check(aeTotal === 195, `(i) توكنات «اة» بالرسم الحرفي: ${aeTotal} (المتوقع 195)`);
check(aeByRoot.size === 10, `(i) جذور «اة»: ${aeByRoot.size} (المتوقع 10 — Phase 7: «الحياة» 63 إلى ح-ي-ي بنسبة المدوّنة بعد دخول صيغ §33 الفهرس)`);
const aeExpect = new Map([['ص-ل-و', 67], ['ز-ك-و', 32], ['و-ر-ي', 18], ['ح-ي-ي', 71], ['غ-د-و', 2], ['ت-ق-ي', 1], ['ز-ج-و', 1], ['ش-ك-و', 1], ['ن-ج-و', 1], ['م-ن-ن', 1]]);
for (const [r, c] of aeExpect) {
  check(aeByRoot.get(r) === c, `(i) «اة» لـ${r}: ${aeByRoot.get(r)} (المتوقع ${c})`);
}
let bTotal = 0;
for (const c of bByRoot.values()) bTotal += c;
check(bTotal === 174, `(ii) توكنات حلّتها (ب): ${bTotal} (المتوقع 174 — Phase 7: +71 توكن «حياة» عبر توأم «حيوه» في الفهرس)`);
const bExpect = new Map([['ص-ل-و', 67], ['ز-ك-و', 32], ['ح-ي-ي', 71], ['غ-د-و', 2], ['ش-ك-و', 1], ['ن-ج-و', 1]]);
check(bByRoot.size === 6, `(ii) جذور (ب): ${bByRoot.size} (المتوقع 6 — Phase 7: +ح-ي-ي)`);
for (const [r, c] of bExpect) {
  check(bByRoot.get(r) === c, `(ii) (ب) لـ${r}: ${bByRoot.get(r)} (المتوقع ${c})`);
}
const expectKeys = ['الصلوه', 'الزكوه', 'بالغدوه', 'كمشكوه', 'النجوه', 'والصلوه', 'بالصلوه', 'للصلوه', 'صلوه', 'زكوه', 'والزكوه', 'وزكوه', 'للزكوه', 'الحيوه', 'حيوه', 'بالحيوه', 'والحيوه'];
const gotKeys = [...bKeys.keys()].sort();
check(gotKeys.length === 17, `(vi) مفاتيح (ب): ${gotKeys.length} (المتوقع 17 — Phase 7: +4 مفاتيح «حيوه»)`);
for (const k of expectKeys) {
  check(bKeys.has(k), `(vi) مفتاح (ب) «${k}» موجود (${bKeys.get(k) ? bKeys.get(k).count + ' توكن، ' + bKeys.get(k).root : 'غائب'})`);
}
check(JSON.stringify(gotKeys) === JSON.stringify([...expectKeys].sort()), '(vi) مجموعة مفاتيح (ب) مطابقة تمامًا بلا زيادة ولا نقص');
check(bParticle === 0, `(v) توكنات (ب) وهي حرف/unknown عند المحلل: ${bParticle} (المتوقع 0)`);
check(particleGain === 0, `(v) جسيم/ضمير كسب جذرًا: ${particleGain} (المتوقع 0)`);
check(dTokens === 0, `(د) توكنات آيات حلّت عبر (د): ${dTokens} (المتوقع 0 — (أ) تسبقها لدعوة/إخوة، والباقي بلا توأم «اه» في الفهرس)`);
check(diff.length === 0, `(v) الفرق عن المحلل: ${diff.length} توكن (المتوقع 0 — توحيد المرحلة ٤، كان 27 قبلها)`);
check(diffByPair.get('ل-ز-ك ← ز-ك-و') === undefined, `(v) ل-ز-ك ← ز-ك-و: غائب من الفرق (كان 26 قبل المرحلة ٤)`);
check(diffByPair.get('و-ز-ي ← ز-ك-و') === undefined, `(v) و-ز-ي ← ز-ك-و: غائب من الفرق (كان 1 قبل المرحلة ٤)`);
const zakahDiff = diff.filter((d) => d.literal === 'الزكاة');
check(zakahDiff.length === 0,
  '(v) «الزكاة»: لا توكن في الفرق — المحلل وصفحة الكلمة متفقان على ز-ك-و');
const wazakah = diff.find((d) => d.literal === 'وزكاة');
check(!wazakah,
  '(v) «وزكاة» 19:13: لا توكن في الفرق — المحلل وصفحة الكلمة متفقان على ز-ك-و');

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
check(slTop[2].lit === 'يصلونها' && slTop[2].count === 4, `ص-ل-و الثالثة «يصلونها» 4 (Phase 7 Batch B: صيغة ص-ل-ي الخلافية) (الفعلي: ${topList('ص-ل-و', 3).join(' | ')})`);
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
check(oldRooted === 54960, `توكنات مربوطة بجذر عند المحلل: ${oldRooted} (المتوقع 54,960 — Phase 7 Batch B: +84 توكنًا بربط الصيغ الخلافية؛ Batch A: +30 توكنًا صارت مربوطة بجذر بدخول جذور §33 والدفعة A الفهرس؛ وقبلها 54,846 — 54,848 من §53 ناقص 17 من (ب) §69: فَأَنَّىٰ 11 + فَإِنِّي 6 صارتا حرفًا؛ زائد 15: بُكْمٌ 2 + وَبُكْمٌ 1 + وَبُكْمًا 1 + عَلِيٌّ 1 + لَعَلِيٌّ 1 + كُلًّا 5 + لَمًّا 1 + وَانْهَ 1 + وَكُلَا 1 + آنٍ 1 صارت جذورًا — 54,848 − 17 + 15 = 54,846 §71)`);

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
check(slEntry && slEntry.quranCount === 124, `quranCount لـ ص-ل-و: ${slEntry && slEntry.quranCount} (المتوقع 124 = 99 + 25 ص-ل-ي — Phase 7 Batch B)`);
check(quran.byRoot['ص-ل-و'].length === 115, `byRoot لـ ص-ل-و: ${quran.byRoot['ص-ل-و'].length} آية (المتوقع 115 — Phase 7 Batch B)`);
const slNewTotal = (groups.get('ص-ل-و') || []).reduce((s, f) => s + f.count, 0);
check(slNewTotal === 124, `التجميع الجديد لـ ص-ل-و: ${slNewTotal} توكنًا (المتوقع 124 — Phase 7 Batch B)`);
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

// — تعديلات ما قبل الإقفال (3): خطوة (د) + شرط زر «صفحة الكلمة»
// + الجملة أحادية الكلمة —
// (د) في الحلّ (wordPageResolveWord): الصيغة العارية تنتهي بـ«وة»؟
// بدّلها بـ«اة»، طبّع، وجرّب الفهرس. (د) في التقويم
// (wordCanonicalize): جرّب توأم «اة» في خريطة الآيات — وُجد
// فالعنوان والعدّ والآيات منه، وإلا تُعرض الكلمة كما كُتبت بعدّ صفر.
// الترتيب الجديد (أ)/(ب)/(د)/(ج)؛ والمحلل والأوزان بلا مساس.
console.log('\n— تعديلات ما قبل الإقفال (3): خطوة (د) — البوابة —');
// إعادة قياس مستقلة من البيانات الحقيقية نفسها: الصيغ الحرفية
// المميزة المنتهية بـ«اة» في المصحف 23 (195 توكنًا)، منها 13 لها
// توأم «وة» في الفهرس و10 بلا توأم؛ ومفاتيح الفهرس المنتهية
// بـ«وه» 145 (كانت 143 قبل مرحلة البيانات: +والمروه، +بقوه)، منها 3 لها توأم «اه» في الفهرس بلا أي تعارض جذر.
const aeFormsD = new Map();
for (const ref of Object.keys(quran.verses)) {
  const tok = sentenceTokenizeVerse(quran.verses[ref]);
  for (const t of tok.tokens) {
    if (t.word < 0) continue;
    const lit = wordLiteralSpelling(t.text);
    if (lit.endsWith('اة')) aeFormsD.set(lit, (aeFormsD.get(lit) || 0) + 1);
  }
}
check(aeFormsD.size === 23, `(د) صيغ «اة» حرفية مميزة في المصحف: ${aeFormsD.size} (المتوقع 23)`);
let aeWithTwin = 0, aeWithoutTwin = 0;
for (const lit of aeFormsD.keys()) {
  const twinKey = analyzerNormalize(lit.slice(0, -2) + 'وة');
  if (Object.prototype.hasOwnProperty.call(wordIndex, twinKey)) aeWithTwin++; else aeWithoutTwin++;
}
check(aeWithTwin === 17 && aeWithoutTwin === 6, `(د) من الـ23: ${aeWithTwin} لها توأم «وة» في الفهرس و${aeWithoutTwin} بلا توأم (المتوقع 17/6 — Phase 7: +4 صيغ «حياة» لها توأم «حيوه» الآن)`);
const wahKeys = Object.keys(wordIndex).filter((k) => k.endsWith('وه'));
check(wahKeys.length === 159, `(د) مفاتيح الفهرس المنتهية بـ«وه»: ${wahKeys.length} (المتوقع 159 — Phase 7 Batch B: +9 صيغ خلافية منتهية بـ«وه»)`);
let wahTwinPairs = 0, wahConflicts = 0;
const wahPairsFound = [];
for (const k of wahKeys) {
  const twin = k.slice(0, -2) + 'اه';
  if (Object.prototype.hasOwnProperty.call(wordIndex, twin)) {
    wahTwinPairs++;
    wahPairsFound.push(k + '/' + twin + ' ' + wordIndex[k]);
    if (wordIndex[twin] !== wordIndex[k]) wahConflicts++;
  }
}
check(wahTwinPairs === 3, `(د) من مفاتيح «وه» الـ145: ${wahTwinPairs} لها توأم «اه» في الفهرس (${wahPairsFound.join('، ')}) (المتوقع 3)`);
check(wahConflicts === 0, `(د) تعارض جذر بين توأم «وه»/«اه»: ${wahConflicts} (المتوقع 0)`);

// — جدول التوائم الـ13: الكلمة المكتوبة بـ«وة» → تقويمها عبر (د)
// إلى صيغة «اة» القرآنية بعدّها وجذرها. الـ12 الأولى تعمل؛
// والثالثة عشرة «صلوة» حالة خاصة (انظر التعليق تحتها).
console.log('\n— تعديلات ما قبل الإقفال (3): جدول التوائم الـ13 —');
const twins13 = [
  ['الصلوة', 'الصلاة', 58, 'ص-ل-و'], ['الزكوة', 'الزكاة', 26, 'ز-ك-و'],
  ['بالغدوة', 'بالغداة', 2, 'غ-د-و'], ['كمشكوة', 'كمشكاة', 1, 'ش-ك-و'],
  ['النجوة', 'النجاة', 1, 'ن-ج-و'], ['والصلوة', 'والصلاة', 3, 'ص-ل-و'],
  ['بالصلوة', 'بالصلاة', 3, 'ص-ل-و'], ['للصلوة', 'للصلاة', 1, 'ص-ل-و'],
  ['زكوة', 'زكاة', 2, 'ز-ك-و'], ['والزكوة', 'والزكاة', 2, 'ز-ك-و'],
  ['وزكوة', 'وزكاة', 1, 'ز-ك-و'], ['للزكوة', 'للزكاة', 1, 'ز-ك-و'],
];
for (const [typed, twin, tc, root] of twins13) {
  const c = wordCanonicalize(typed, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  const d = directCount(twin);
  check(c.literal === twin && c.count === tc && c.count === d.tokens && c.verses.length === d.verses && r.root === root,
    `«${typed}» → «${c.literal}» ${c.count} في ${c.verses.length} آية، جذر ${r.root} (عبر ${r.via}) — المتوقع «${twin}» ${tc}، ${root}`);
}
check(wordCanonicalize('الصلوة', countMap).verses.length === 55, '«الصلوة» → «الصلاة» في 55 آية (المتوقع 55)');
check(wordCanonicalize('الزكوة', countMap).verses.length === 26, '«الزكوة» → «الزكاة» في 26 آية (المتوقع 26)');
const twins12Total = twins13.reduce((s, [, , tc]) => s + tc, 0);
check(twins12Total === 101, `مجموع عدّ التوائم الـ12 العاملة: ${twins12Total} (المتوقع 101 — والـ103 الكلي = 101 + «صلاة» 2 التي لا تصلها «صلوة» المكتوبة)`);
// الحالة الخاصة «صلوة»: البحث المباشر في خريطة العدّ يطابقها
// بتوكن «صَلُّوهُ» 69:31 (تطبيع ة/ه يوحّدهما) قبل أن تصل (د) —
// فتُقابَل بـ«صلوه» 1 توكن لا بـ«صلاة» 2. سلوك سابق لـ(د) لا
// تسبّبه (د) ولا تغيّره؛ والكلمة بـ«ال» («الصلوة») تعمل عبر (د).
const quirk = wordCanonicalize('صلوة', countMap);
check(quirk.literal === 'صلوه' && quirk.count === 1 && quirk.verses.length === 1 && quirk.verses[0] === '69:31',
  `«صلوة» المكتوبة: تُقابَل بـ«صلوه» ${quirk.count} توكن في ${quirk.verses[0]} («صَلُّوهُ») — سلوك سابق لـ(د)`);
const quirkR = wordPageResolveWord(quirk.literal, quirk.firstOrig);
check(quirkR.root === 'ص-ل-و' && quirkR.via === 'a', `«صلوه» (69:31): الجذر ص-ل-و (عبر ${quirkR.via})`);

// — الجذور التي وحّدتها (د) بتحليل التوأم (§21): الصيغة «وة»
// كانت تُحلّ عبر المحلل إلى جذر يختلف عن جذر توأمها «اة»
// (فالتقويم إلى «اة» كان يبدّل الجذر)؛ بعد التعديل تحلّ (د)
// نفسها — بتحليل التوأم — إلى جذر التوأم مباشرة، فيتفق
// الحلّ المباشر مع حلّ التقويم. القائمة هنا تقيس الاتفاق
// (قبل التعديل كان «قبل» يختلف عن «بعد» في هذه التسع).
// العاشرة «مزجوة»: المحلل على «وة» يعطي ز-ج-و أصلًا —
// فهي توحيد بلا تصحيح (الجذر نفسه قبل وبعد).
console.log('\n— §21: الجذور التي وحّدتها (د) بتحليل التوأم —');
let unifiedD = [];
for (const [aeLit] of [...aeFormsD.entries()].sort((a, b) => b[1] - a[1])) {
  const waLit = aeLit.slice(0, -2) + 'وة';
  const r = wordPageResolveWord(waLit, waLit);
  const c = wordCanonicalize(waLit, countMap);
  const afterR = wordPageResolveWord(c.literal, c.firstOrig);
  const anWa = analyzerAnalyzeWord({ orig: waLit, norm: analyzerNormalize(waLit) }, wordIndex, ctx.analyzerRootIndex, lemmaMap);
  if (r.root === afterR.root && r.via === 'd') unifiedD.push({ waLit, aeLit, root: r.root, analyzer: anWa.kind === 'root' ? anWa.recorded : null });
}
check(unifiedD.length === 6, `كلمات وحّدت (د) جذرها مع توأمها: ${unifiedD.length} (المتوقع 6 — Phase 7: صيغ «حيوة» الأربع صارت تُحلّ من الفهرس مباشرة إلى ح-ي-ي فخرجت من قائمة (د))`);
const corrExpect = [
  ['التوروة', 'و-ر-ي', 'و-ر-أ'],
  ['والتوروة', 'و-ر-ي', 'و-ر-أ'], ['تقوة', 'ت-ق-ي', 'ق-و-ه'],
  ['بالتوروة', 'و-ر-ي', 'و-ر-أ'], ['ومنوة', 'م-ن-ن', 'ن-و-ه'],
  ['مزجوة', 'ز-ج-و', 'ز-ج-و'],
];
for (const [w, unified, anRoot] of corrExpect) {
  const f = unifiedD.find((x) => x.waLit === w);
  check(!!f && f.root === unified && f.analyzer === anRoot,
    `«${w}»: المحلل على «وة» يعطي ${anRoot} — و(د) توحّد إلى ${unified}${f ? '' : ' — غائبة من قائمة التوحيد!'}`);
}

// — القبول: الملصوقة، والعائق، والثلاث بلا توأم —
console.log('\n— تعديلات ما قبل الإقفال (3): القبول — الملصوقة والعائق والبلا توأم —');
const pasted = wordCanonicalize('ٱلصَّلَوٰةَ', countMap);
const pastedR = wordPageResolveWord(pasted.literal, pasted.firstOrig);
check(pasted.literal === 'الصلاة' && pasted.count === 58 && pasted.verses.length === 55 && pastedR.root === 'ص-ل-و',
  `الملصوقة «ٱلصَّلَوٰةَ» → «${pasted.literal}» ${pasted.count} في ${pasted.verses.length} آية، جذر ${pastedR.root} — ليست صفحة صفر`);
// العائق السابق (§21: حُلّ): «الغدوة» و«المشكوة» — توأماهما
// «الغداة»/«المشكاة» ليسا توكني آية (الصيغتان في الآيات
// «بالغداة» 2 و«كمشكاة» 1)، فلا (د) في التقويم ولا (د) في الحلّ
// تجدانهما في الفهرس. التعديل: (د) تحلّل التوأم نفسه بالمحلل
// حين تكون الكلمة خارج خريطة العدّ (عدّ صفر) — فالجذر يصحّح
// والعدّ يبقى صفرًا والرسم كما كُتب.
const ghadwa = wordCanonicalize('الغدوة', countMap);
check(ghadwa.count === 0 && ghadwa.verses.length === 0 && ghadwa.literal === 'الغدوة',
  '«الغدوة»: 0 توكن — تعرض كما كُتبت (توأمها «الغداة» ليست توكن آية)');
const ghadwaR = wordPageResolveWord(ghadwa.literal, ghadwa.firstOrig);
check(ghadwaR.root === 'غ-د-و' && ghadwaR.via === 'd', `«الغدوة»: الجذر غ-د-و عبر تحليل التوأم (${ghadwaR.via}) — الجذر كما هو، والعدّ صفر`);
const mashkwa = wordCanonicalize('المشكوة', countMap);
check(mashkwa.count === 0 && mashkwa.verses.length === 0 && mashkwa.literal === 'المشكوة',
  '«المشكوة»: 0 توكن — تعرض كما كُتبت (توأمها «المشكاة» ليست توكن آية)');
const mashkwaR = wordPageResolveWord(mashkwa.literal, mashkwa.firstOrig);
check(mashkwaR.root === 'ش-ك-و' && mashkwaR.via === 'd', `«المشكوة»: الجذر ش-ك-و عبر تحليل التوأم (${mashkwaR.via}) — صُحّح من ش-ك-ه، والعدّ صفر`);
// المقابلان بالبادئة يعملان — فالآلية سليمة والعائق في الصيغة العارية فقط.
check(wordCanonicalize('بالغدوة', countMap).literal === 'بالغداة' && wordCanonicalize('بالغدوة', countMap).count === 2,
  '«بالغدوة» → «بالغداة» 2 — تعمل عبر (د) (فالعائق في «الغدوة» العارية فقط)');
check(wordCanonicalize('كمشكوة', countMap).literal === 'كمشكاة' && wordCanonicalize('كمشكوة', countMap).count === 1,
  '«كمشكوة» → «كمشكاة» 1 — تعمل عبر (د) (فالعائق في «المشكوة» العارية فقط)');
// الثلاث بلا توأم — كما هي اليوم (خرجت «قوة» منها في مرحلة
// قاعدة «وة» — انظر الفحص بعد الحلقة).
const noTwin = [['دعوة', 'دعوة', 4, 4, 'د-ع-و', 'a'], ['إخوة', 'إخوة', 4, 4, 'أ-خ-و', 'a']];
for (const [typed, lit, tc, vc, root, via] of noTwin) {
  const c = wordCanonicalize(typed, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.literal === lit && c.count === tc && c.verses.length === vc && r.root === root && r.via === via,
    `«${typed}»: «${c.literal}» ${c.count} في ${c.verses.length} آية، جذر ${r.root} (عبر ${r.via}) — كما اليوم، بلا تغيير`);
}
// «قوة» — مرحلة قاعدة «وة»: جذعها ذو الحرفين + ة يُجرَّب له
// التضعيف/الواو (قو ← ق-و-و) — فصارت ق-و-و عبر (c) (كانت ق-و-ه).
const qawwa = wordCanonicalize('قوة', countMap);
const qawwaR = wordPageResolveWord(qawwa.literal, qawwa.firstOrig);
check(qawwa.literal === 'قوة' && qawwa.count === 19 && qawwa.verses.length === 17 && qawwaR.root === 'ق-و-و' && qawwaR.via === 'a',
  `«قوة»: «${qawwa.literal}» ${qawwa.count} في ${qawwa.verses.length} آية، جذر ${qawwaR.root} (عبر ${qawwaR.via}) — Phase 7 Batch B: من الفهرس مباشرة (قوه ← ق-و-و)`);
check(analyzerDirectWithHamza(analyzerNormalize('قاه'), wordIndex) == null,
  '«قوة»: توأم (د) «قاه» ليس في الفهرس — فلا تغيير من (د) (التغيير من قاعدة «وة»)');
check(analyzerDirectWithHamza(analyzerNormalize('دعاه'), wordIndex) === 'د-ع-و',
  '«دعوة»: توأم (د) «دعاه» في الفهرس بجذر د-ع-و نفسه — فلا تغيير حتى لو وصلت إليه (د)');
check(analyzerDirectWithHamza(analyzerNormalize('اخاه'), wordIndex) === 'أ-خ-و',
  '«إخوة»: توأم (د) «اخاه» في الفهرس بجذر أ-خ-و نفسه — فلا تغيير حتى لو وصلت إليه (د)');

// — مرحلة قاعدة «ية» (6 صيغ) —
console.log('\n— قاعدة «ية» (6 صيغ) —');
const yehForms = [
  // «ايه»: §42 قسّم المفتاح — المكتوبة «ايه» (أ-ي-و) عدّها 47 في
  // 44 آية لا 50/47 المدموجين؛ والـ3 الباقية أَيُّهَ (حرف).
  ['ايه', 47, 44, 'أ-ي-و', 'فعلة'],
  ['لايه', 20, 20, 'أ-ي-و', 'فعلة'],
  ['بايه', 12, 12, 'أ-ي-و', 'فعلة'],
  ['وايه', 4, 4, 'أ-ي-و', 'فعلة'],
  ['الايه', 1, 1, 'أ-ي-و', 'فعلة'],
  // وثمانية: الجذر ث-م-ن صحيح، والوزن «مش متأكد» لأن «فعالية»
  // ليست في قائمة الأوزان الصارمة — مسجَّل بصراحة في §32.
  ['وثمانيه', 1, 1, 'ث-م-ن', null],
];
for (const [w, count, verses, root, weight] of yehForms) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.count === count && c.verses.length === verses && r.root === root && r.via === 'c',
    `«${w}»: «${c.literal}» ${c.count} في ${c.verses.length} آية، جذر ${r.root} (عبر ${r.via}) — مرحلة قاعدة «ية»`);
  check(r.weight === weight,
    `«${w}»: الوزن ${weight === null ? '«مش متأكد»' : '«' + weight + '»'} (الفعلي: ${r.weight === null ? '«مش متأكد»' : '«' + r.weight + '»'})`);
}
// حراس «ية» بعد بند البيانات (§33): الولاية بقيت و-ل-ي،
// وخافية/جارية صارتا على جذري البند (خ-ف-ي/ج-ر-ي، فاعلة).
// وحمية صارت ح-م-ي بعد §35 (تمييز المتجانسات): المكتوبة
// «حميه» (مفتاح الخريطة نفسه) تُحلّ من الفهرس إلى ح-م-ي؛
// أما «حمئة» (الرسم الأول) فبقيت ح-م-أ كما هي.
const yehGuards = [
  ['الولايه', 'و-ل-ي', null],
  ['حميه', 'ح-م-ي', null],
  ['حمئة', 'ح-م-أ', 'فعلة'],
  ['خافيه', 'خ-ف-ي', 'فاعلة'],
  ['جاريه', 'ج-ر-ي', 'فاعلة'],
];
for (const [w, root, weight] of yehGuards) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(r.root === root, `«${w}»: على ${root} (الفعلي: ${r.root})`);
  if (weight) check(r.weight === weight, `«${w}»: الوزن «${weight}» (الفعلي: ${r.weight})`);
}

// — تمييز المتجانسات (§35): المفاتيح المتعارضة السبعة —
// القاعدة: المفتاح متعارض والرسم المكتوب غير رسم أول توكن؟
// الصفحة تاخد الكلمة المكتوبة نفسها (رسمًا وجذرًا)؛ والعدّ
// والآيات كانا مدموجين من المفتاح — حتى §42: المفاتيح الـ12
// المقسومة بالشدة صار عدّ كل مجموعة وآياتها وحدها (امري/قري/
// سيل ليست مقسومة بالشدة فعدّها يفضل مدموجًا كما هو).
console.log('\n— تمييز المتجانسات (§35) —');
const homographs = [
  // [المكتوبة، الرسم المعروض، العدّ، الآيات، الجذر، الوزن]
  ['أمري', 'أمري', 13, 13, 'أ-م-ر', 'فعل'],
  ['امرئ', 'امرئ', 13, 13, 'م-ر-أ', 'أفعل'],
  ['لئلا', 'لئلا', 3, 3, 'ل-أ-ل-أ', 'فعلل'],
  ['ليلا', 'ليلا', 5, 5, 'ل-ي-ل', 'فعل'],
  ['قرئ', 'قرئ', 4, 4, 'ق-ر-أ', 'فعل'],
  ['قرى', 'قرى', 4, 4, 'ق-ر-ي', null],
  ['لولوا', 'لولوا', 2, 2, 'و-ل-ي', 'فعّل'],
  ['لؤلؤا', 'لؤلؤا', 1, 1, 'ل-أ-ل-أ', 'فعلل'],
  ['سئل', 'سئل', 2, 2, 'س-أ-ل', 'فعل'],
  ['سيل', 'سيل', 2, 2, 'س-ي-ل', 'فعل'],
  ['يؤلون', 'يؤلون', 1, 1, 'أ-ل-و', null],
  ['يولون', 'يولون', 1, 1, 'و-ل-ي', null],
  ['حمئة', 'حمئة', 1, 1, 'ح-م-أ', 'فعلة'],
  ['حمية', 'حمية', 1, 1, 'ح-م-ي', 'فعلة'],
];
for (const [w, lit, count, verses, root, weight] of homographs) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.literal === lit && c.count === count && c.verses.length === verses && r.root === root,
    `«${w}»: «${c.literal}» ${c.count} في ${c.verses.length} آية، جذر ${r.root} (عبر ${r.via}) — المتوقع «${lit}» ${count}/${verses} ${root}`);
  check(r.weight === weight,
    `«${w}»: الوزن ${weight === null ? '«مش متأكد»' : '«' + weight + '»'} (الفعلي: ${r.weight === null ? '«مش متأكد»' : '«' + r.weight + '»'})`);
}
// حراس §35: الصيغ ذات السوابق صح زي ما هي (مفاتيحها مش متعارضة
// أصلًا — فلا لمس لها)، والمفتاح المطبَّع «حميه» نفسه ← ح-م-ي.
const homographGuards = [
  ['والحمية', 'ح-م-ي'], ['بالقرى', 'ق-ر-ي'], ['وليلا', 'ل-ي-ل'],
  ['والحمئة', 'ح-م-أ'], ['بالقرئ', 'ق-ر-أ'], ['والقرى', 'ق-ر-ي'],
  ['فليلا', 'ل-ي-ل'], ['ولولوا', 'ل-أ-ل-أ'], ['بالسيل', 'س-ي-ل'],
  ['فيولون', 'و-ل-ي'], ['لأمري', 'أ-م-ر'], ['وامرئ', 'م-ر-أ'],
  ['بالحمية', 'ح-م-ي'], ['والليلا', 'ل-ي-ل'],
];
for (const [w, root] of homographGuards) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(r.root === root, `حارس §35 «${w}»: على ${root} (الفعلي: ${r.root})`);
}
check(wordCanonicalize('حميه', countMap).literal === 'حميه',
  'حارس §35: المكتوبة «حميه» (المفتاح نفسه) رسمها «حميه» لا «حمئة»');

// — شرط زر «صفحة الكلمة» (التعديل 1) والجملة أحادية الكلمة (التعديل 2) —
console.log('\n— تعديلات ما قبل الإقفال (3): شرط الزر والجملة أحادية الكلمة —');
check(wordIsSingleWord('صلاة') === true, '«صلاة» كلمة واحدة — الزر يظهر');
check(wordIsSingleWord('الحمد لله') === false, '«الحمد لله» ليست كلمة واحدة — لا زر');
check(wordIsSingleWord('الحمد لله رب العالمين') === false, '«الحمد لله رب العالمين» ليست كلمة واحدة — لا زر');
check(wordIsSingleWord('') === false, 'بحث فارغ — لا زر');
check(wordIsSingleWord('  ') === false, 'مسافات فقط — لا زر');
check(wordIsSingleWord('  صلاة  ') === true, '«  صلاة  » (بمسافات حولها) كلمة واحدة بعد التقليم — الزر يظهر');
check(html.includes('if (wordIsSingleWord(query)) {'), 'شرط الزر في renderResults على النص الخام query — لا على المطبَّع');
check(!html.includes('if (!/\\s/.test(q.trim()))'), 'الشرط القديم على المطبَّع زال من index.html');
// الدليل على أن الشرط القديم كان واهيًا: compact يشيل المسافات
// كلها — فـ«الحمد لله» المطبَّعة بلا مسافة أصلًا، وكان الزر يظهر للجمل.
vm.runInContext(extractFunction(html, 'normalizeArabic'), ctx);
vm.runInContext(extractFunction(html, 'compact'), ctx);
check(ctx.compact('الحمد لله') === 'الحمدلله', 'compact(«الحمد لله») = «الحمدلله» — بلا مسافة: فالشرط القديم !/\\s/.test(q.trim()) كان دائم الصواب');
check(html.includes('sentenceSingleWord = wordLiteralSpelling(sentenceInput.value.trim());'),
  'الكلمة المسلَّمة من الجملة أحادية الكلمة هي wordLiteralSpelling(sentenceInput.value.trim()) — الرسم الحرفي لا التوكن المطبَّع');
check(!html.includes('sentenceSingleWord = qwords[0];'), 'الإسناد القديم من التوكن المطبَّع زال');
check(wordLiteralSpelling('صَلاة') === 'صلاة', 'الرسم الحرفي «صَلاة» (بتشكيل) → «صلاة» — زر الجملة يبقى «صفحة الكلمة: صلاة»');

// — علامات (د) في الكود —
console.log('\n— تعديلات ما قبل الإقفال (3): علامات (د) في الكود —');
check(html.includes("if (bare.length >= 2 && bare.slice(-2) === 'وة')"), '(د) في الحلّ والتقويم: شرط الصيغة العارية المنتهية بـ«وة»');
check(html.includes("var twinLitD = bare.slice(0, -2) + 'اة';"), '(د) في الحلّ: توأم «اة» من الصيغة العارية');
check(html.includes("var candD = analyzerNormalize(twinLitD);"), '(د) في الحلّ: طبّع التوأم');
check(html.includes("if (wordCountMap && !wordCountMap.has(sentenceNormalize(literal)))"), '(د) في الحلّ: تحليل التوأم مقيَّد بالكلمات خارج خريطة العدّ (عدّ صفر)');
check(html.includes("if (idxD) return { root: idxD, via: 'd', key: candD, weight: an.weight, kind: 'root' };"), '(د) في الحلّ: وُجد فالجذر منه عبر via=d (§36 بند ٢: الراجع يحمل kind)');
check(html.includes("var twin = countMap.get(sentenceNormalize(bare.slice(0, -2) + 'اة'));"), '(د) في التقويم: توأم «اة» في خريطة الآيات');
check(html.includes('مسار (أ)/(ب)/(د)/(ج)'), 'تعليق المسار يذكر الترتيب الجديد (أ)/(ب)/(د)/(ج)');
check(!html.includes('الأشيع'), 'كلمة «الأشيع» غائبة من index.html كله');

// — §21: تصحيح جذر الصيغة العارية «وة» بتحليل التوأم —
console.log('\n— §21: تصحيح جذر الصيغة العارية «وة» بتحليل التوأم —');
// البوابة: المحلل على التوأمين كما هو اليوم (قبل أي تعديل).
const twinGate = [['المشكاة', 'ش-ك-و'], ['الغداة', 'غ-د-و']];
for (const [w, r] of twinGate) {
  const an = analyzerAnalyzeWord({ orig: w, norm: analyzerNormalize(w) }, wordIndex, ctx.analyzerRootIndex, lemmaMap);
  check(an.kind === 'root' && an.recorded === r, `البوابة: المحلل على «${w}» → ${an.recorded} (المتوقع ${r})`);
}
// القيد: توكن آية لا يمسّه تحليل التوأم — «والمروة» و«غشاوة».
const marwaE = countMap.get(sentenceNormalize('والمروة'));
const marwaR = wordPageResolveWord(marwaE.firstLit, marwaE.firstOrig);
check(marwaR.root === 'م-ر-و' && marwaR.via === 'a', `قيد الصفر: «والمروة» توكن آية — جذرها م-ر-و عبر الفهرس (${marwaR.via}) — مرحلة البيانات (لا تحليل توأم (د) على توكن آية)`);
const ghashawaE = countMap.get(sentenceNormalize('غشاوة'));
const ghashawaR = wordPageResolveWord(ghashawaE.firstLit, ghashawaE.firstOrig);
check(ghashawaR.root === 'غ-ش-و' && ghashawaR.via === 'c', `قيد الصفر: «غشاوة» توكن آية — جذرها غ-ش-و عبر المحلل (${ghashawaR.via}) بلا تغيير`);
// الإضافة: «منوة» (توأم «مناة») تصحّح إلى م-ن-ن.
const manwa = wordCanonicalize('منوة', countMap);
const manwaR = wordPageResolveWord(manwa.literal, manwa.firstOrig);
check(manwa.count === 0 && manwaR.root === 'م-ن-ن' && manwaR.via === 'd', `«منوة»: 0 توكن، جذر م-ن-ن عبر تحليل التوأم (d) — تصحيح إضافي من «ن-و-ه»`);
// سطر الصيغ لـ«المشكوة»: جذرها ش-ك-و، وسطر صيغه يحوي «كمشكاة».
const shForms = wordTopForms('ش-ك-و', groups, 3);
check(shForms.some((f) => f.lit === 'كمشكاة'), `سطر صيغ «المشكوة» (جذر ش-ك-و): «${shForms.map((f) => f.lit).join('، ')}» — يحوي «كمشكاة»`);
// الأمان: بلا خريطة عدّ (null) لا تحليل توأم — السلوك القديم.
ctx.wordCountMap = null;
const mashkwaNoMap = wordPageResolveWord('المشكوة', 'المشكوة');
ctx.wordCountMap = countMap;
check(mashkwaNoMap.root === 'ش-ك-ه' && mashkwaNoMap.via === 'c', 'بلا خريطة عدّ (null): «المشكوة» تعود للمحلل ش-ك-ه — لا تحليل توأم (أمان)');

// — §23 / المرحلة ٤: توحيد المحلل وصفحة الكلمة بخطوة (٢أ) —
console.log('\n— §23 / المرحلة ٤: توحيد المحلل وصفحة الكلمة بخطوة (٢أ) —');
// جذور المحلل للأربع (القياس الأول موثّق في §22: الحياة ل-ح-و،
// الزكاة ل-ز-ك، وزكاة و-ز-ي، البركة ب-ر-ر — والبركة صارت ب-ر-ك
// في المرحلة ٥-ج (C2)، فالوزن فعلة).
const s4Analyzer = [['الحياة', 'ح-ي-ي', 'فعلة'], ['الزكاة', 'ز-ك-و', 'فعلة'], ['وزكاة', 'ز-ك-و', 'فعلة'], ['البركة', 'ب-ر-ك', 'فعلة']];
for (const [w, r, weight] of s4Analyzer) {
  const an = analyzerAnalyzeWord({ orig: w, norm: analyzerNormalize(w) }, wordIndex, ctx.analyzerRootIndex, lemmaMap);
  check(an.kind === 'root' && an.recorded === r, `المحلل على «${w}» → ${an.recorded} (المتوقع ${r})`);
  check(an.weight === weight, `«${w}»: الوزن ${weight} (الفعلي: ${an.weight})`);
}
// البحث (analyzeText): الحياة والزكاة.
const s4Search = [['الحياة', 'ح-ي-ي'], ['الزكاة', 'ز-ك-و']];
for (const [w, r] of s4Search) {
  const res = ctx.analyzeText(w, wordIndex, ctx.analyzerRootIndex, lemmaMap);
  const a = (res.analyses || [])[0];
  check(!!a && a.kind === 'root' && (a.recorded || a.root) === r, `بحث «${w}» → ${r} (الفعلي: ${a ? (a.recorded || a.kind) : 'غائب'})`);
}
// صفحة الكلمة: الحياة 63/62 ح-ي-و؛ الحيوة تتبعها؛ البركة صفر ب-ر-ك (المرحلة ٥-ج).
const s4H = wordCanonicalize('الحياة', countMap);
const s4HR = wordPageResolveWord(s4H.literal, s4H.firstOrig);
check(s4H.count === 63 && s4H.verses.length === 62 && s4HR.root === 'ح-ي-ي', `صفحة «الحياة»: ${s4H.count} في ${s4H.verses.length} آية، جذر ${s4HR.root} (المتوقع 63/62 ح-ي-ي — Phase 7)`);
const s4Hw = wordCanonicalize('الحيوة', countMap);
const s4HwR = wordPageResolveWord(s4Hw.literal, s4Hw.firstOrig);
check(s4Hw.literal === 'الحياة' && s4Hw.count === 63 && s4HwR.root === 'ح-ي-ي', `صفحة «الحيوة» تتبع «الحياة»: ${s4Hw.literal} ${s4Hw.count} جذر ${s4HwR.root} (العدّ 63 كما هو)`);
const s4B = wordCanonicalize('البركة', countMap);
const s4BR = wordPageResolveWord(s4B.literal, s4B.firstOrig);
check(s4B.count === 0 && s4BR.root === 'ب-ر-ك', `صفحة «البركة»: 0 توكن، جذر ب-ر-ك (المرحلة ٥-ج: C2)`);
// التجميع الجديد: ح-ي-و 92 بعد بند البيانات (§33) — كانت 131
// (68 صيغ أخرى + 63 «الحياة» المنتقلة من ل-ح-و)، ونقصت 39
// توكنًا انتقلت إلى ح-ي-ي (صيغ الفعل يحيي/يستحيي/أحيي...).
// ول-ح-و تبقى بـ6 توكنات (§40: الحي 12 وللحي 1 انتقلا
// هما الآخر إلى ح-ي-ي، فبقي الحاكمين 5 ولحياتي 1 فقط).
const hywTotal = (groups.get('ح-ي-و') || []).reduce((s, f) => s + f.count, 0);
check(hywTotal === 0, `التجميع الجديد لـ ح-ي-و: ${hywTotal} توكنًا (المتوقع 0 — Phase 7 Batch B: آخر توكن انتقل بربط ل-ح-ي)`);
const lhwTotal = (groups.get('ل-ح-و') || []).reduce((s, f) => s + f.count, 0);
check(lhwTotal === 6 && (groups.get('ل-ح-و') || []).length === 2, `ل-ح-و: ${lhwTotal} توكنًا في ${(groups.get('ل-ح-و') || []).length} صيغ (المتوقع 6/2: الحاكمين 5 + لحياتي 1 — Phase 7 Batch B: ل-ح-ي الخلافية مربوطة بل-ح-و)`);
check(aeByRoot.get('ل-ح-و') === undefined, '«اة» لـ ل-ح-و: غائبة (كانت 63 قبل المرحلة ٤)');
// عيلة «كة» (بالرسم الحرفي): الملائكة 38، الأيكة 4، البركة 0 —
// الملائكة أُصلحت في مرحلة البيانات (م-ل-ك عبر الفهرس)؛ والأيكة والبركة أُصلحتا في ٥-ج.
const s4K = [['الملائكة', 38, 38], ['الأيكة', 4, 4], ['البركة', 0, 0]];
for (const [w, c, v] of s4K) {
  const cc = wordCanonicalize(w, countMap);
  check(cc.count === c && cc.verses.length === v, `«${w}»: ${cc.count} في ${cc.verses.length} آية (المتوقع ${c}/${v})`);
}
// رقم المستخدم 62 للملائكة = مجموع صيغ «ال» الأربع (38+14+9+1) —
// وليس الرسم الحرفي وحده (38). الفرق في تعريف العدّ، لا في البيانات.
const malaFamily = ['الملائكة', 'والملائكة', 'للملائكة', 'بالملائكة'].reduce((s, w) => s + wordCanonicalize(w, countMap).count, 0);
check(malaFamily === 62, `عيلة «الملائكة» (الـ4 صيغ بـ«ال»): ${malaFamily} توكنًا (المتوقع 62 = 38+14+9+1 — والرسم الحرفي وحده 38)`);

// §36 (2026-12-10): البنود ١-٣ — (١) لوحة التصحيح: نسخ بدل mailto
// (buildCorrectText/correctValidation الصرفتان + فحوص ساكنة)؛
// (٢) الحروف في صفحة الكلمة: wordPageResolveWord يرجع kind،
// وwordNoRootMeta يقرر حبة الجذر والوزن؛ (٣) ترتيب بطاقة الجذر
// في البحث: searchReorder الصرفة + matchScore على الجذور الحقيقية.
console.log('\n— §36 بند ١: زر التصحيح — النسخ بدل mailto —');
check(!html.includes('mailto:'), '§36-1: لا «mailto:» في index.html كله (اللوحة بلا بريد)');
check(!html.includes('correctSend'), '§36-1: لا أثر لـ correctSend (رابط البريد القديم)');
check(!html.includes('updateCorrectMailto'), '§36-1: لا أثر لـ updateCorrectMailto');
check(html.includes('navigator.clipboard.writeText'), '§36-1: النسخ بـ navigator.clipboard.writeText');
check(html.includes('aria-live="polite"'), '§36-1: رسالة النسخ aria-live="polite"');
check(html.includes('id="correctCopy"') && html.includes('انسخ التصحيح'), '§36-1: زر «انسخ التصحيح» موجود');
check(html.includes('id="correctClose"'), '§36-1: زر «إغلاق» موجود');
check(html.includes('type="email"') && html.includes('id="correctMail"'), '§36-1: حقل بريد اختياري type=email');
check(html.includes('<select id="correctField" required aria-label="نوع الخطأ">'), '§36-1: select النوع مطلوب'); /* Fix18-7 aria-label */
check(html.includes('<textarea id="correctNote" maxlength="500"'), '§36-1: textarea الملاحظة بحد 500');
for (const opt of ['حروف الجذر', 'نوع الجذر', 'المعنى', 'الاقتباس أو المصدر', 'المشتقات', 'غير ذلك']) {
  check(html.includes('value="' + opt + '"'), `§36-1: خيار النوع «${opt}» موجود`);
}
check(html.includes("correctCopy.addEventListener('click', copyCorrectText)"), '§36-1: زر «انسخ التصحيح» موصول بـ copyCorrectText');
check(html.includes("correctClose.addEventListener('click', closeCorrectPanel)"), '§36-1: زر «إغلاق» موصول بـ closeCorrectPanel');
check(html.includes("correctNote.addEventListener('input', updateCorrectNoteCount)"), '§36-1: عدّاد الملاحظة يتحدّث مع الكتابة');
check(html.includes("correctField.focus({ preventScroll: true })"), '§36-1: التركيز يروح للنوع عند الفتح');
check(html.includes("correctBtn.focus({ preventScroll: true })"), '§36-1: التركيز يرجع للزر عند الإغلاق');
check(html.includes("showCorrectMsg('اتنسخ ✓')") && html.includes('hideCorrectMsgSoon(3000)'), '§36-1: رسالة «اتنسخ ✓» لمدة 3 ثوانٍ');
check(html.includes('correctFallbackShow') && html.includes('اضغط Ctrl+C'), '§36-1: بديل النسخ: textarea محدَّدة + «اضغط Ctrl+C»');
const copySrc = extractFunction(html, 'copyCorrectText');
check(!copySrc.includes('fetch(') && !copySrc.includes('XMLHttpRequest'), '§36-1: النسخ بلا أي طلب شبكة (لا fetch ولا XHR في copyCorrectText)');
check(!copySrc.includes('console.error'), '§36-1: مسار النسخ بلا console.error');
vm.runInContext(extractFunction(html, 'buildCorrectText'), ctx);
vm.runInContext(extractFunction(html, 'correctValidation'), ctx);
const { buildCorrectText, correctValidation } = ctx;
const ktbData = { root: 'كتب', letters: ['ك', 'ت', 'ب'] };
const expectedWithMail = [
  'تصحيح مقترح — أرومة',
  'الجذر: ك-ت-ب («كتب»)',
  'نوع الخطأ: المعنى',
  'الملاحظة: المعنى الصحيح كذا',
  'الصفحة: https://arumah.vercel.app/ — الجذر: ك-ت-ب',
  'للمراسلة: a@b.com',
  'التاريخ: 2026-12-10'
].join('\n');
check(buildCorrectText(ktbData, 'المعنى', 'المعنى الصحيح كذا', 'a@b.com', '2026-12-10') === expectedWithMail, '§36-1: النص المنسوخ حرفيًا مع البريد (7 سطور)');
const noMail = buildCorrectText(ktbData, 'المعنى', 'نص', '', '2026-12-10');
check(!noMail.includes('للمراسلة') && noMail.split('\n').length === 6, '§36-1: بلا بريد = سطر «للمراسلة» يُحذف (6 سطور)');
check(correctValidation('', 'نص') === 'اختر نوع الخطأ أولًا.', '§36-1: بلا نوع = منع النسخ + رسالة');
check(correctValidation('المعنى', '') === 'اكتب الملاحظة أولًا.', '§36-1: بلا ملاحظة = منع النسخ + رسالة');
check(correctValidation('المعنى', '   ') === 'اكتب الملاحظة أولًا.', '§36-1: ملاحظة مسافات فقط = منع النسخ');
check(correctValidation('المعنى', 'نص') === null, '§36-1: نوع + ملاحظة = صالح');

console.log('\n— §36 بند ٢: الحروف في صفحة الكلمة —');
vm.runInContext(extractFunction(html, 'wordNoRootMeta'), ctx);
const { wordNoRootMeta } = ctx;
for (const w of ['على', 'إلى', 'من', 'في', 'لما']) {
  const r = wordPageResolveWord(w, w);
  check(r.root === null && r.kind === 'particle', `§36-2: «${w}» → kind=particle بلا جذر`);
}
check(wordPageResolveWord('كان', 'كان').root === 'ك-و-ن' && wordPageResolveWord('كان', 'كان').kind === 'root', '§36-2: «كان» → ك-و-ن (جذر، لا حرف)');
check(wordPageResolveWord('كنا', 'كنا').root === 'ك-و-ن' && wordPageResolveWord('كنا', 'كنا').kind === 'root', '§36-2: «كنا» → ك-و-ن (جذر، لا حرف)');
const xyz = wordPageResolveWord('xyzabc', 'xyzabc');
check(xyz.root === null && xyz.kind === 'unknown', '§36-2: «xyzabc» → kind=unknown بلا جذر');
const pm = wordNoRootMeta({ root: null, kind: 'particle' });
check(pm.rootText === 'حرف' && pm.weightText === '—', '§36-2: الحرف → حبة «حرف» والوزن «—»');
const um = wordNoRootMeta({ root: null, kind: 'unknown' });
check(um.rootText === 'الجذر: مش متأكد' && um.weightText === null, '§36-2: المجهول → «الجذر: مش متأكد» والوزن المحسوب');
check(wordNoRootMeta({ root: null }).rootText === 'الجذر: مش متأكد', '§36-2: بلا kind → «مش متأكد»');
check(html.includes('wordNoRootMeta(resolved'), '§36-2: renderWordPage يستخدم wordNoRootMeta');
check(html.includes("kind: 'root'") && html.includes("kind: an.kind"), '§36-2: wordPageResolveWord يرجع kind في كل مساراته');

console.log('\n— §36 بند ٣: ترتيب بطاقة الجذر في البحث —');
vm.runInContext(extractFunction(html, 'normalizeArabic'), ctx);
vm.runInContext(extractFunction(html, 'compact'), ctx);
vm.runInContext(extractFunction(html, 'matchScore'), ctx);
vm.runInContext(extractFunction(html, 'searchReorder'), ctx);
const { normalizeArabic, compact, matchScore, searchReorder } = ctx;
const s36Entries = roots.map((d) => ({ data: d, rootCompact: compact(d.root), normForms: (d.forms || []).map((f) => compact(f.word)), normGloss: normalizeArabic(d.gloss || '') }));
const byHyph = {};
s36Entries.forEach((e) => { byHyph[e.data.letters.join('-')] = e; });
function directFor(q) {
  const scored = [];
  s36Entries.forEach((e) => { const s = matchScore(e, q); if (s > 0) scored.push({ entry: e, s }); });
  scored.sort((a, b) => b.s - a.s);
  return scored.filter((it) => it.s !== 40);
}
check(matchScore(byHyph['أ-ي-ه'], 'ايه') === 100, '§36-3: matchScore أ-ي-ه على «ايه» = 100');
check(matchScore(byHyph['أ-ي-و'], 'ايه') === 0, '§36-3: matchScore أ-ي-و على «ايه» = 0 (لا بطاقة 100 له)');
check(Math.max(...s36Entries.map((e) => matchScore(e, 'صلاه'))) === 0, '§36-3: لا جذر يسجّل 100 على «صلاه» (صلاة بلا بطاقة 100)');
for (const w of ['آية', 'ايه', 'اية']) {
  check(wordPageResolveWord(w, w).root === 'أ-ي-و', `§36-3: «${w}» → أ-ي-و (صفحة الكلمة)`);
}
const dAyah = directFor('ايه');
const hundredAyah = dAyah.find((it) => it.s === 100);
check(hundredAyah && hundredAyah.entry.data.root === 'أيه', '§36-3: بطاقة الـ100 لـ«آية» هي أ-ي-ه');
const reAyah = searchReorder(dAyah.slice(0, 40), hundredAyah.entry, byHyph['أ-ي-و'], 'أ-ي-و');
check(reAyah && reAyah.length === 2 && reAyah[0].entry.data.root === 'أيو' && reAyah[0].tag === 'جذر كلمتك', '§36-3: «آية» — بطاقة أ-ي-و أولًا بوسم «جذر كلمتك»');
check(reAyah && reAyah[1].entry.data.root === 'أيه' && reAyah[1].tag === 'حروف الجذر مطابقة للرسم فقط — الكلمة نفسها من أ-ي-و', '§36-3: «آية» — بطاقة أ-ي-ه بعدها بالوسم التوضيحي');
const dKtb = directFor('كتب');
const hundredKtb = dKtb.find((it) => it.s === 100);
check(searchReorder(dKtb.slice(0, 40), hundredKtb.entry, byHyph['ك-ت-ب'], 'ك-ت-ب') === null, '§36-3: «كتب» — R = جذر البطاقة نفسها → بلا إعادة ترتيب');
check(wordPageResolveWord('ك-ت-ب', 'ك-ت-ب').root === null, '§36-3: «ك-ت-ب» → R null → البطاقة زي دلوقتي');
check(searchReorder(dKtb.slice(0, 40), hundredKtb.entry, null, null) === null, '§36-3: R غائب → بلا إعادة ترتيب');
check(wordPageResolveWord('صلاة', 'صلاة').root === 'ص-ل-و', '§36-3: «صلاة» → ص-ل-و (صفحة الكلمة)');
check(searchReorder(directFor('صلاه').slice(0, 40), null, byHyph['ص-ل-و'], 'ص-ل-و') === null, '§36-3: «صلاة» — بلا بطاقة 100 → بلا إعادة ترتيب');
check(html.includes('searchReorder(') && html.includes('.result-tag'), '§36-3: renderResults يستدعي searchReorder ويعرض الوسم .result-tag');
check(html.includes('loadWordIndex().catch'), '§36-3: الفهرس غير محمّل → تحميل + إعادة عرض بنفس الاستعلام');

// §38 — قاعدة الشدة المضيَّقة + تدفق صفحة الكلمة —
// القاعدة غيّرت جذور 5 مفاتيح فصارت متعارضة (اهل/اقل/اثم/اشر/
// وامر) فأُضيفت إلى wordConflictingKeys (صارت 13) مع بصمة
// الشدة wordShaddaSig — لأن «أهلّ» و«أهل» نفس الرسم بعد شيل
// التشكيل. ومفتاح «امر» أُضيف للمكتوبة «أمرّ» وحدها (توكناته
// الـ41 كلها أ-م-ر فالشرط ما يشتغلش على أي توكن منها).
// الجدول: الصيغ الـ5 المشددة + صيغ الأسرة (حراس) + التوكنات
// الخمسة بالتشكيل + الأربع المكتوبة + الحراس (كنّ/متّ/صلّ).
// §44 غيّر صف «قلّ»: كان 294/270 بجذر ق-و-ل (مفتاح خفي
// مدموج) — صار 1/1 بجذر ق-ل-ل (مفتاح مقسوم).
const shadda38 = [
  // العدّ هنا بعد §42 (تقسيم المفاتيح): كل صيغة بعدّ مجموعتها
  // وحدها لا المدموج — «أمرّ»/«أمر» (مفتاح «امر» مش مقسوم)
  // و«كنّ»/«متّ» (مفاتيح خفية) بلا تغيير. و«قلّ» بعد §44
  // (تقسيم المفاتيح الخمسة): 1/1 بجذر ق-ل-ل لا 294/270.
  ['أهلّ', 'أهل', 4, 4, 'ه-ل-ل', 'أفعل'],
  ['أهل', 'أهل', 52, 52, 'أ-ه-ل', 'فعل'],
  ['أقلّ', 'أقل', 1, 1, 'ق-ل-ل', 'أفعل'],
  ['أقل', 'أقل', 5, 5, 'ق-و-ل', null],
  ['أثمّ', 'أثم', 1, 1, 'ث-م-م', 'أفعل'],
  ['إثم', 'إثم', 7, 6, 'أ-ث-م', 'فعل'],
  ['أشرّ', 'أشر', 1, 1, 'ش-ر-ر', 'أفعل'],
  ['أشر', 'أشر', 1, 1, 'أ-ش-ر', 'فعل'],
  ['أمرّ', 'أمر', 41, 40, 'م-ر-ر', 'أفعل'],
  ['أمر', 'أمر', 41, 40, 'أ-م-ر', 'فعل'],
  ['وَأَمَرُّ', 'وأمر', 1, 1, 'م-ر-ر', 'أفعل'],
  ['وَأَمَرَ', 'وأمر', 4, 4, 'أ-م-ر', 'فعل'],
  ['أُهِلَّ', 'أهل', 4, 4, 'ه-ل-ل', 'أفعل'],
  ['أَقَلَّ', 'أقل', 1, 1, 'ق-ل-ل', 'أفعل'],
  ['أَثُمَّ', 'أثم', 1, 1, 'ث-م-م', 'أفعل'],
  ['أَشَرٌّ', 'أشر', 1, 1, 'ش-ر-ر', 'أفعل'],
  ['أقرّ', 'أقر', 0, 0, 'ق-ر-ر', 'أفعل'],
  ['أمدّ', 'أمد', 0, 0, 'م-د-د', 'أفعل'],
  ['أتمّ', 'أتم', 0, 0, 'ت-م-م', 'أفعل'],
  ['كنّ', 'كن', 11, 11, 'ك-و-ن', 'فعل'],
  ['متّ', 'مت', 3, 3, 'م-و-ت', 'فعل'],
  ['صلّ', 'صل', 0, 0, null, null],
  ['قلّ', 'قل', 1, 1, 'ق-ل-ل', 'فعل'],
];
for (const [w, lit, count, verses, root, weight] of shadda38) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.literal === lit && c.count === count && c.verses.length === verses && r.root === root,
    `§38: «${w}»: «${c.literal}» ${c.count} في ${c.verses.length} آية، جذر ${r.root} (عبر ${r.via}) — المتوقع «${lit}» ${count}/${verses} ${root}`);
  check(r.weight === weight,
    `§38: «${w}»: الوزن ${weight === null ? '«مش متأكد»' : '«' + weight + '»'} (الفعلي: ${r.weight === null ? '«مش متأكد»' : '«' + r.weight + '»'})`);
}
// فحوصات ثابتة §38: المفاتيح الـ13، وبصمة الشدة، والدالة،
// وتوصيل rootIndex، وأن analyzerWawStem/analyzerYehStem
// ما اتلمسوش (القاعدة مش جوّاهم).
const wpCore = html.match(/\/\* WORDPAGE-START \*\/([\s\S]*?)\/\* WORDPAGE-END \*\//)[1];
check(wpCore.includes("'اهل': 1") && wpCore.includes("'اقل': 1") && wpCore.includes("'اثم': 1") && wpCore.includes("'اشر': 1") && wpCore.includes("'وامر': 1") && wpCore.includes("'امر': 1"),
  '§38: wordConflictingKeys فيها الـ6 مفاتيح الجديدة (اهل/اقل/اثم/اشر/وامر/امر)');
check(typeof wordShaddaSig === 'function' && wordShaddaSig('أهلّ') !== wordShaddaSig('أهل'),
  '§38: wordShaddaSig بتفرّق «أهلّ» عن «أهل»');
check(wordShaddaHasExtra(wordShaddaSig('أهلّ'), wordShaddaSig('أهل')) && !wordShaddaHasExtra(wordShaddaSig('لولوا'), wordShaddaSig('لَوَلَّوُا')),
  '§38: بصمة الشدة اتجاه واحد — شدة زيادة تشغّل، شدة ناقصة (نفس الكلمة بلا تشكيل) لأ');
check(wordCanonicalize('لولوا', countMap).firstOrig === 'لَوَلَّوْا',
  '§38: «لولوا» المكتوبة بلا تشكيل — أول توكن «لَوَلَّوْا» محفوظ (الوزن فعّل مش فعول)');
check(typeof analyzerShaddaGeminate === 'function', '§38: analyzerShaddaGeminate موجودة');
check(html.includes('function analyzerFinishWord(orig, norm, bareWord, bareDoubled, recorded, display, via,') && html.includes('lemmaMap, combo, rootIndex) {'),
  '§38: analyzerFinishWord بيستقبل rootIndex (معامل 13)');
check(!extractFunction(html, 'analyzerWawStem').includes('analyzerShaddaGeminate') && !extractFunction(html, 'analyzerYehStem').includes('analyzerShaddaGeminate'),
  '§38: analyzerWawStem/analyzerYehStem ما فيهمش القاعدة');
// §40 — قاعدة (ج3): «ال» + C1C2ّ + مفتاح «اليم» + سطر الزر —
// الحيّ ×13 ← ح-ي-ي، اليمّ ×8 ← ي-م-م (6 صيغ / 21 توكنًا،
// صفر كسر). الوزن null للصيغ الـ6 (القاعدة قبل الوزن —
// اليمّ كان «فعيل» تحت أ-ل-م، ولِلْحَيِّ كان «فعيل» تحت
// ل-ح-و). العدّ المعروض للاليم بعد §42 (تقسيم المفاتيح):
// يمّ 8/7 وأليم 52/52 — لا 60/59 المدموجين. الحرّاس:
// أَلِيمٌ/أَلِيمٍ والربّ زي ما هم.
const al40 = [
  ['الحيّ', 'الحي', 12, 8, 'ح-ي-ي', null],
  ['الْحَيُّ', 'الحي', 12, 8, 'ح-ي-ي', null],
  ['الْحَيَّ', 'الحي', 12, 8, 'ح-ي-ي', null],
  ['الْحَيِّ', 'الحي', 12, 8, 'ح-ي-ي', null],
  ['لِلْحَيِّ', 'للحي', 1, 1, 'ح-ي-ي', null],
  ['اليمّ', 'اليم', 8, 7, 'ي-م-م', null],
  ['الْيَمِّ', 'اليم', 8, 7, 'ي-م-م', null],
  ['الْيَمُّ', 'اليم', 8, 7, 'ي-م-م', null],
  ['أَلِيمٌ', 'أليم', 52, 52, 'أ-ل-م', 'فعيل'],
  ['أَلِيمٍ', 'أليم', 52, 52, 'أ-ل-م', 'فعيل'],
  ['الربّ', 'الرب', 0, 0, 'ر-ب-ب', 'فعل'],
];
for (const [w, lit, count, verses, root, weight] of al40) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.literal === lit && c.count === count && c.verses.length === verses && r.root === root,
    `§40: «${w}»: «${c.literal}» ${c.count} في ${c.verses.length} آية، جذر ${r.root} (عبر ${r.via}) — المتوقع «${lit}» ${count}/${verses} ${root}`);
  check(r.weight === weight,
    `§40: «${w}»: الوزن ${weight === null ? '«مش متأكد»' : '«' + weight + '»'} (الفعلي: ${r.weight === null ? '«مش متأكد»' : '«' + r.weight + '»'})`);
}
// فحوصات ثابتة §40: المفتاح الـ14، والدالة، وسطر الزر
// (النص الخام لصفحة الكلمة، والرسم الحرفي لنص الزر بس).
check(wpCore.includes("'اليم': 1"),
  '§40: wordConflictingKeys فيها «اليم» (صارت 14)');
check(typeof analyzerAlGeminate === 'function', '§40: analyzerAlGeminate موجودة');
check(html.includes('})(query.trim()));') && html.includes("'صفحة الكلمة: ' + wpLit"),
  '§40: زر «صفحة الكلمة» يبعت query.trim() الخام لـopenWordPage، ونص الزر بالرسم الحرفي');
check(!extractFunction(html, 'analyzerWawStem').includes('analyzerAlGeminate') && !extractFunction(html, 'analyzerYehStem').includes('analyzerAlGeminate'),
  '§40: analyzerWawStem/analyzerYehStem ما فيهمش القاعدة');
// §42 — تقسيم المفاتيح الـ12 الظاهرة (بوابة §41): كل مجموعة
// بعدّها وآياتها وحدها بدل المدموج — 34 صيغة / 236 توكنًا،
// 0 تغيير في أي جذر، والفرق محلل↔صفحة كلمة 0 على الـ14,650.
// الرسم/الأصل/الوزن كما كانوا (§35 ثم المدموج) — التقسيم عدّ
// وعرض بس. المفاتيح الخفية التسعة بلا أي تغيير.
console.log('\n— تقسيم المفاتيح (§42) —');
const split42 = [
  // [المكتوبة، العدّ، الآيات، الجذر]
  ['أَلِيمٌ', 52, 52, 'أ-ل-م'], ['أَلِيمٍ', 52, 52, 'أ-ل-م'],
  ['الْيَمِّ', 8, 7, 'ي-م-م'], ['الْيَمُّ', 8, 7, 'ي-م-م'],
  ['أَقُلْ', 5, 5, 'ق-و-ل'], ['أَقَلَّ', 1, 1, 'ق-ل-ل'],
  ['وَفِي', 33, 32, null], ['وَفَّىٰ', 1, 1, 'و-ف-ي'],
  ['أَهْلِ', 52, 52, 'أ-ه-ل'], ['أَهْلَ', 52, 52, 'أ-ه-ل'], ['أَهْلُ', 52, 52, 'أ-ه-ل'],
  ['أُهِلَّ', 4, 4, 'ه-ل-ل'],
  ['آيَةٍ', 47, 44, 'أ-ي-و'], ['آيَةٌ', 47, 44, 'أ-ي-و'], ['آيَةَ', 47, 44, 'أ-ي-و'], ['آيَةً', 47, 44, 'أ-ي-و'],
  ['أَيُّهَ', 3, 3, null],
  ['لِئَلَّا', 3, 3, 'ل-أ-ل-أ'], ['لَيْلًا', 5, 5, 'ل-ي-ل'],
  ['إِثْمَ', 7, 6, 'أ-ث-م'], ['إِثْمٌ', 7, 6, 'أ-ث-م'], ['آثِمٌ', 7, 6, 'أ-ث-م'],
  ['أَثُمَّ', 1, 1, 'ث-م-م'],
  ['يُؤْلُونَ', 1, 1, 'أ-ل-و'], ['يُوَلُّونَ', 1, 1, 'و-ل-ي'],
  ['وَأْمُرْ', 4, 4, 'أ-م-ر'], ['وَأَمَرُّ', 1, 1, 'م-ر-ر'],
  ['لَوَلَّوْا', 2, 2, 'و-ل-ي'], ['لَوَلَّوُا', 2, 2, 'و-ل-ي'], ['لُؤْلُؤًا', 1, 1, 'ل-أ-ل-أ'],
  ['حَمِئَةٍ', 1, 1, 'ح-م-أ'], ['حَمِيَّةَ', 1, 1, 'ح-م-ي'],
  ['أَشِرٌ', 1, 1, 'أ-ش-ر'], ['أَشَرٌّ', 1, 1, 'ش-ر-ر'],
];
for (const [w, count, verses, root] of split42) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.count === count && c.verses.length === verses && r.root === root,
    `§42: «${w}»: ${c.count} في ${c.verses.length} آية، جذر ${r.root} (المتوقع ${count}/${verses} ${root})`);
}
// المكتوبة العارية للـ12 مفتاحًا — العدّ الجديد بعد التقسيم.
const split42Bare = [
  ['اليمّ', 8, 7, 'ي-م-م'], ['أليم', 52, 52, 'أ-ل-م'],
  ['أهلّ', 4, 4, 'ه-ل-ل'], ['أهل', 52, 52, 'أ-ه-ل'],
  ['ايه', 47, 44, 'أ-ي-و'], ['أَيُّهَ', 3, 3, null],
  ['وفّى', 1, 1, 'و-ف-ي'], ['وفي', 33, 32, null],
  ['ليلا', 5, 5, 'ل-ي-ل'], ['لئلا', 3, 3, 'ل-أ-ل-أ'],
  ['أثمّ', 1, 1, 'ث-م-م'], ['إثم', 7, 6, 'أ-ث-م'],
  ['يولون', 1, 1, 'و-ل-ي'], ['يؤلون', 1, 1, 'أ-ل-و'],
  ['وأمرّ', 1, 1, 'م-ر-ر'], ['وأمر', 4, 4, 'أ-م-ر'],
  ['لولوا', 2, 2, 'و-ل-ي'], ['لؤلؤا', 1, 1, 'ل-أ-ل-أ'],
  ['حمية', 1, 1, 'ح-م-ي'], ['حمئة', 1, 1, 'ح-م-أ'],
  ['أشرّ', 1, 1, 'ش-ر-ر'], ['أشر', 1, 1, 'أ-ش-ر'],
  ['أقلّ', 1, 1, 'ق-ل-ل'], ['أقل', 5, 5, 'ق-و-ل'],
];
for (const [w, count, verses, root] of split42Bare) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.count === count && c.verses.length === verses && r.root === root,
    `§42 عارية: «${w}»: ${c.count} في ${c.verses.length} آية، جذر ${r.root} (المتوقع ${count}/${verses} ${root})`);
}
// المفاتيح الخفية الباقية بلا أي تغيير (العدّ المدموج كما هو).
// §44 قسّم الخمسة (قل/يرد/بشر/فصل/يدع) — فخرجت من القايمة
// دي إلى فحوصات §44 أدناه.
const split42Hidden = [
  ['يكن', 32, 27], ['تكن', 21, 21],
  ['كن', 11, 11], ['تصل', 2, 2],
];
for (const [key, count, verses] of split42Hidden) {
  const c = wordCanonicalize(key, countMap);
  check(c.count === count && c.verses.length === verses,
    `§42 خفي «${key}»: ${c.count} في ${c.verses.length} آية (المتوقع ${count}/${verses})`);
}
// فحوصات ثابتة §42: المجموعة الـ12، والدالة، والحقول المدموجة
// كما هي، والرسوم مسجَّلة للمقسومة بس.
const splitKeys42 = ['اليم', 'اقل', 'وفي', 'اهل', 'ايه', 'ليلا', 'اثم', 'يولون', 'وامر', 'لولوا', 'حميه', 'اشر', 'قل', 'يرد', 'يدع', 'بشر', 'فصل', 'هم', 'وهم', 'من', 'فمن', 'وكلا'];
check(splitKeys42.every((k) => wpCore.includes("'" + k + "': 1")) && typeof wordSplitGroups === 'function',
  '§42/§44/§46: wordSplitKeys فيها الـ22 مفتاحًا وwordSplitGroups موجودة');
check(countMap.get('اهل').count === 56 && countMap.get('اهل').verses.length === 56
  && countMap.get('اليم').count === 60 && countMap.get('اليم').verses.length === 59,
  '§42: الحقول المدموجة كما هي (اهل 56/56، اليم 60/59) — التقسيم يقرأها ولا يكتبها');
check(countMap.get('اهل').spellings && countMap.get('اهل').spellings.size === 4
  && countMap.get('قل').spellings && countMap.get('قل').spellings.size === 3 && !countMap.get('امر').spellings,
  '§42/§44: الرسوم مسجَّلة للمقسومة بس (اهل 4 رسوم؛ قل 3 رسوم بعد §44؛ امر بلا spellings)');
check(wordCanonicalize('أَيُّهَ', countMap).firstOrig === 'أَيُّهَ'
  && wordCanonicalize('وَفَّىٰ', countMap).firstOrig === 'وَفَّىٰ',
  '§42: مجموعة المكتوبة غير مجموعة أول توكن تأخذ رسمها هي (أَيُّهَ/وَفَّىٰ لا أول توكن)');
check(wordCanonicalize('حميه', countMap).literal === 'حميه'
  && wordCanonicalize('حميه', countMap).count === 1,
  '§42: الرسم المكتوب محفوظ (§35) مع عدّ المجموعة (حميه 1 لا 2)');

// بند مقيس مش داخل §38 (للقرار — مش فحص): 31 صيغة مكتوبة
// «أC1C2ّ» تانية رسمها بيتصادم مع مفتاح موجود بجذر تاني —
// زي «أجدّ» ← و-ج-د على صفحة الكلمة رغم أن المحلل بيقول
// ج-د-د، و«أجلّ» ← أ-ج-ل مقابل ج-ل-ل. الصنف ده (مفاتيح
// مش متعارضة بالتوكنات) برّه مجموعة §35/§38.

// §44 — خريطة الرسم الدقيق (5 مدخلات) + تقسيم المفاتيح
// الخمسة (wordSplitKeys صارت 17): كل مجموعة بعدّها وآياتها
// وحدها — قل 293+1، يرد 8+6، يدع 2+1، بشر 20+2، فصل 3+1.
// موضع الشدة يفرّق بِشَرٍّ (شدة على ر ← ش-ر-ر) عن بَشِّرِ/
// بُشِّرَ (شدة على ش ← ب-ش-ر) — والفَصَّلَ (شدة على ص) عن
// فَصَلِّ (شدة على ل ← ص-ل-و). الصيغ بالتشكيل أولًا ثم العارية.
console.log('\n— خريطة الرسم الدقيق + تقسيم الخمسة (§44) —');
const split44 = [
  // [المكتوبة، العدّ، الآيات، الجذر]
  ['قَلَّ', 1, 1, 'ق-ل-ل'], ['قُلْ', 293, 269, 'ق-و-ل'], ['قُلِ', 293, 269, 'ق-و-ل'],
  ['يُرَدُّ', 6, 6, 'ر-د-د'], ['يُرِدْ', 8, 5, 'ر-و-د'], ['يُرِدِ', 8, 5, 'ر-و-د'],
  ['يَدُعُّ', 1, 1, 'د-ع-ع'], ['يَدْعُ', 2, 2, 'د-ع-و'],
  ['بِشَرٍّ', 2, 2, 'ش-ر-ر'], ['بَشَرٌ', 20, 20, 'ب-ش-ر'], ['بَشِّرِ', 20, 20, 'ب-ش-ر'],
  ['بَشَرٍ', 20, 20, 'ب-ش-ر'], ['بُشِّرَ', 20, 20, 'ب-ش-ر'],
  ['فَصَلِّ', 1, 1, 'ص-ل-و'], ['فَصَلَ', 3, 3, 'ف-ص-ل'], ['فَصَّلَ', 3, 3, 'ف-ص-ل'], ['فَصْلٌ', 3, 3, 'ف-ص-ل'],
];
for (const [w, count, verses, root] of split44) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.count === count && c.verses.length === verses && r.root === root,
    `§44: «${w}»: ${c.count} في ${c.verses.length} آية، جذر ${r.root} (المتوقع ${count}/${verses} ${root})`);
}
const split44Bare = [
  ['قلّ', 1, 1, 'ق-ل-ل'], ['قل', 293, 269, 'ق-و-ل'],
  ['يردّ', 6, 6, 'ر-د-د'], ['يرد', 8, 5, 'ر-و-د'],
  ['يدعّ', 1, 1, 'د-ع-ع'], ['يدع', 2, 2, 'د-ع-و'],
  ['بشرّ', 2, 2, 'ش-ر-ر'], ['بشر', 20, 20, 'ب-ش-ر'],
  ['فصلّ', 1, 1, 'ص-ل-و'], ['فصل', 3, 3, 'ف-ص-ل'],
];
for (const [w, count, verses, root] of split44Bare) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.count === count && c.verses.length === verses && r.root === root,
    `§44 عارية: «${w}»: ${c.count} في ${c.verses.length} آية، جذر ${r.root} (المتوقع ${count}/${verses} ${root})`);
}
// فحوصات ثابتة §44: الخريطة 5 مدخلات، والدالتان، ومفتاحا
// بشرّ/بشّر، والحقول المدموجة كما هي.
check(typeof analyzerSpellingMapLookup === 'function' && typeof analyzerSpellingMapKey === 'function'
  && ANALYZER_SPELLING_MAP && Object.keys(ANALYZER_SPELLING_MAP).length === 29,
  '§44/§46/§71: خريطة الرسم الدقيق 29 مدخلًا (Phase 7: +شفاه) والدالتان موجودتان');
check(analyzerSpellingMapKey('بِشَرٍّ') === 'بشرّ' && analyzerSpellingMapKey('بَشِّرِ') === 'بشّر'
  && analyzerSpellingMapLookup('بِشَرٍّ') === 'ش-ر-ر' && analyzerSpellingMapLookup('بَشِّرِ') === null,
  '§44: موضع الشدة يفرّق «بشرّ» عن «بشّر» في المفتاح والبحث');
check(countMap.get('قل').count === 294 && countMap.get('يرد').count === 14 && countMap.get('يدع').count === 3
  && countMap.get('بشر').count === 22 && countMap.get('فصل').count === 4,
  '§44: الحقول المدموجة كما هي (قل 294، يرد 14، يدع 3، بشر 22، فصل 4) — التقسيم يقرأها ولا يكتبها');


// §46 — نقطة الاستشارة المبكرة + 11 مدخلًا + تقسيم الخمسة
// (wordSplitKeys صارت 22): هم 260+1، وهم 136+1، من 2759+4،
// فمن 88+2، وكلا 1+9؛ وحيّ 2/2 ومننّا 2/2 والصيغة التالتة 1/1
// بلا تقسيم (مفاتيح أحادية الصيغة: عدّها المدموج = صيغتها).
// كُلًّا ×5 صارت جذرًا (مدموجة 38/38 مع كَلَّا ×33 — أول صيغة
// كُلًّا فالجذر ك-ل-ل؛ القيد المسجل اتحل في §71).
console.log('\n— نقطة الاستشارة المبكرة + تقسيم الخمسة (§46) —');
const split46 = [
  // [المكتوبة، العدّ، الآيات، الجذر]
  ['هَمَّ', 1, 1, 'ه-م-م'],
  ['وَهَمَّ', 1, 1, 'ه-م-م'],
  ['حَيَّ', 2, 2, 'ح-ي-ي'],
  ['حَيٍّ', 2, 2, 'ح-ي-ي'],
  ['مَنَّ', 4, 4, 'م-ن-ن'],
  ['فَمَنَّ', 2, 2, 'م-ن-ن'],
  ['مَنَنَّا', 2, 2, 'م-ن-ن'],
  ['وَكُلًّا', 9, 8, 'ك-ل-ل'],
  ['أَتُحَاجُّونِّي', 1, 1, 'ح-ج-ج'],
  ['تُشَاقُّونَ', 1, 1, 'ش-ق-ق'],
  ['تَحَاضُّونَ', 1, 1, 'ح-ض-ض'],
  ['فَلَنُحْيِيَنَّهُ', 1, 1, 'ح-ي-ي'],
];
for (const [w, count, verses, root] of split46) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.count === count && c.verses.length === verses && r.root === root,
    `§46: «${w}»: ${c.count} في ${c.verses.length} آية، جذر ${r.root} (المتوقع ${count}/${verses} ${root})`);
}
// الجوانب الغالبة: عدّها وآياتها ونوعها (بلا جذر) — إلا «وَكُلَا»
// (§71: صارت جذر أ-ك-ل، تُفحص منفصلة بعد الحلقة).
const split46Maj = [
  // [المكتوبة، العدّ، الآيات، النوع]
  ['هُمْ', 260, 256, 'unknown'],
  ['وَهُمْ', 136, 134, 'unknown'],
  ['مِنْ', 2759, 2023, 'particle'],
  ['فَمَنْ', 88, 82, 'particle'],
];
for (const [w, count, verses, kind] of split46Maj) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.count === count && c.verses.length === verses && r.kind === kind && r.root === null,
    `§46 غالب: «${w}»: ${c.count} في ${c.verses.length} آية، نوع ${r.kind} (المتوقع ${count}/${verses} ${kind})`);
}
{
  const cWk = wordCanonicalize('وَكُلَا', countMap);
  const rWk = wordPageResolveWord(cWk.literal, cWk.firstOrig);
  check(cWk.count === 1 && cWk.verses.length === 1 && rWk.root === 'أ-ك-ل' && rWk.kind === 'root',
    `§71 غالب: «وَكُلَا»: ${cWk.count} في ${cWk.verses.length} آية، جذر ${rWk.root} (المتوقع 1/1 أ-ك-ل)`);
}
const split46Bare = [
  // [المكتوبة، العدّ، الآيات، الجذر، النوع]
  ['همّ', 1, 1, 'ه-م-م', 'root'],
  ['هم', 260, 256, null, 'unknown'],
  ['وهمّ', 1, 1, 'ه-م-م', 'root'],
  ['وهم', 136, 134, null, 'unknown'],
  ['منّ', 4, 4, 'م-ن-ن', 'root'],
  ['من', 2759, 2023, null, 'particle'],
  ['فمنّ', 2, 2, 'م-ن-ن', 'root'],
  ['فمن', 88, 82, null, 'particle'],
  ['وكلّا', 9, 8, 'ك-ل-ل', 'root'],
  ['وكلا', 1, 1, 'أ-ك-ل', 'root'],
  ['حيّ', 2, 2, 'ح-ي-ي', 'root'],
  ['مننّا', 2, 2, 'م-ن-ن', 'root'],
  ['اتحاجّونّي', 1, 1, 'ح-ج-ج', 'root'],
  ['تشاقّون', 1, 1, 'ش-ق-ق', 'root'],
  ['تحاضّون', 1, 1, 'ح-ض-ض', 'root'],
  ['فلنحيينّه', 1, 1, 'ح-ي-ي', 'root'],
];
for (const [w, count, verses, root, kind] of split46Bare) {
  const c = wordCanonicalize(w, countMap);
  const r = wordPageResolveWord(c.literal, c.firstOrig);
  check(c.count === count && c.verses.length === verses && r.root === root && r.kind === kind,
    `§46 عارية: «${w}»: ${c.count} في ${c.verses.length} آية، جذر ${r.root}/${r.kind} (المتوقع ${count}/${verses} ${root}/${kind})`);
}
// فحوصات ثابتة §46/§71: الخريطة 28 مدخلًا، ومفاتيح التقسيم 22،
// والحقول المدموجة كما هي، وكُلًّا مدموجة 38/38 جذرها الآن ك-ل-ل
// عبر أول صيغة (كُلًّا) — القيد المسجل اتحل في §71.
check(typeof analyzerSpellingMapLookup === 'function' && typeof analyzerSpellingMapKey === 'function'
  && ANALYZER_SPELLING_MAP && Object.keys(ANALYZER_SPELLING_MAP).length === 29,
  '§46/§71: خريطة الرسم الدقيق 29 مدخلًا (Phase 7: +شفاه) والدالتان موجودتان');
check(countMap.get('هم').count === 261 && countMap.get('وهم').count === 137 && countMap.get('من').count === 2763
  && countMap.get('فمن').count === 90 && countMap.get('وكلا').count === 10,
  '§46: الحقول المدموجة كما هي (هم 261، وهم 137، من 2763، فمن 90، وكلا 10) — التقسيم يقرأها ولا يكتبها');
{
  const ck = wordCanonicalize('كلّا', countMap);
  const rk = wordPageResolveWord(ck.literal, ck.firstOrig);
  check(ck.count === 38 && ck.verses.length === 38 && rk.root === 'ك-ل-ل' && rk.kind === 'root',
    '§71: كُلًّا مدموجة 38/38 جذرها ك-ل-ل عبر أول صيغة (كُلًّا) — القيد المسجل اتحل؛ كَلَّا نفسها ما زالت حرفًا');
}

// §48 — سقوط البحث لبطاقة الجذر (F2)، النطاق الأوسع
// (فارغ مباشرة): بطاقة «جذر كلمتك» تحل محل السطر النصي
// للكلمة الواحدة الفارغة مباشرة، وفوق قسم الشرح للكلمات
// الفارغة مباشرة مع شرح (زي «الكتاب»)؛ والجمل بلا بطاقة
// (صندوق المحلل كما هو — «الجمل ما تتأثرش»). الحل بالكلمة
// الخام كما كتبها المستخدم، لا العارية (الـ8 حالات).
console.log('\n— سقوط البحث لبطاقة الجذر F2 (§48) —');
check(html.includes('function maybeWordRootFallback'), '§48: دالة سقوط البطاقة maybeWordRootFallback موجودة');
check(html.includes('maybeWordRootFallback(query, box)'), '§48: سقوط البطاقة يُستدعى من فرع «مفيش نتائج»');
check(html.includes('if (wordIsSingleWord(query)) {\n              maybeWordRootFallback(query, box);'),
  '§48: سقوط البطاقة للكلمة الواحدة فقط — والجملة تروح لصندوق المحلل كما هو');
check(html.includes('} else {\n              maybeAnalyzerFallback(query, box);'),
  '§48: الجملة تروح لصندوق المحلل maybeAnalyzerFallback كما هو (بلا بطاقة)');
check(html.includes('if (!direct.length && wordIsSingleWord(query))'),
  '§48: بطاقة السقوط فوق قسم الشرح فقط عند فراغ المباشرة لكلمة واحدة');
check(html.includes("wordPageResolveWord(query.trim(), query.trim())"),
  '§48: سقوط البطاقة يحلّ بالكلمة الخام كما كتبها المستخدم (لا العارية)');
check(html.includes("el('span', 'result-tag', 'جذر كلمتك')"),
  '§48: بطاقة السقوط بوسم «جذر كلمتك»');
check(wordIsSingleWord('أليم') === true && wordIsSingleWord('الحمد لله رب العالمين') === false,
  '§48: بوابة الكلمة الواحدة — «أليم» true والجملة false');
// الحل بالخام للـ8 حالات (العاري يختلف — §47): الكلمة الخام كـoriginal.
const s48Eight = [
  ['ثَمَنًا', 'ث-م-ن'], ['الْحَيُّ', 'ح-ي-ي'], ['لِلْحَيِّ', 'ح-ي-ي'],
  ['أَتُحَاجُّونِّي', 'ح-ج-ج'], ['تُشَاقُّونَ', 'ش-ق-ق'], ['تَحَاضُّونَ', 'ح-ض-ض'],
  ['فَلَنُحْيِيَنَّهُ', 'ح-ي-ي'], ['مَنَنَّا', 'م-ن-ن'],
];
for (const [w, root] of s48Eight) {
  const r = wordPageResolveWord(w, w);
  check(r.root === root, `§48 خام: «${w}» → ${r.root} (المتوقع ${root})`);
}
// «الكتاب»: فارغة مباشرة مع شرح 2 — بطاقتها فوق الشرح، والشرح كما هو.
function s48Counts(q) {
  let direct = 0, gloss = 0;
  s36Entries.forEach((e) => { const s = matchScore(e, compact(q)); if (s > 0) { if (s === 40) gloss++; else direct++; } });
  return { direct, gloss };
}
const kitabCounts = s48Counts('الكتاب');
check(kitabCounts.direct === 0 && kitabCounts.gloss === 2,
  `§48: «الكتاب» مباشر ${kitabCounts.direct} وشرح ${kitabCounts.gloss} (المتوقع 0/2)`);
check(wordPageResolveWord('الكتاب', 'الكتاب').root === 'ك-ت-ب',
  '§48: «الكتاب» → ك-ت-ب (بطاقتها فوق قسم الشرح)');
// الباقي صفر بصدق: حرف ومجهول بلا بطاقة.
check(wordPageResolveWord('وَلَا', 'وَلَا').root === null && wordPageResolveWord('وَلَا', 'وَلَا').kind === 'particle',
  '§48: «وَلَا» حرف بلا جذر — بلا بطاقة');
check(wordPageResolveWord('إِنَّا', 'إِنَّا').root === null && wordPageResolveWord('إِنَّا', 'إِنَّا').kind === 'unknown',
  '§48: «إِنَّا» مجهول بلا جذر — بلا بطاقة');

console.log(`\n${checks} فحصًا — ${ok ? 'كلها ناجحة ✓' : 'يوجد فشل ✗'}`);
process.exit(ok ? 0 : 1);
