// test-weights.mjs — اختبارات قبول «الأوزان» (patterns) — المطابِق الصارم
//
// (١) حالات الاختبار الإلزامية الـ14 من برومت المستخدم الكامل
//     (من scripts/strict-weights.mjs)؛ (١-ب) الـ70 وزنًا المكتوبة
//     باليد في الجذور العشرة مرجعًا — تُؤخذ كما هي من
//     scripts/hand-weights-reference.json، والمطابِق لا يمسّها؛ (٢) إعادة حساب كل pattern مخزَّن في
//     data/derivatives/ مستقلًا من ملفات CSV نفسها — باستخراج
//     convertLemma حرفيًا من scripts/build-derivatives.mjs
//     وتكرار الدمج وقاعدة شدة الأغلبية — ثم مقارنته بالمطابِق
//     الصارم (بلا وزن مخترع وبلا وزن مفقود)؛ (٣) يتحقق أن
//     data/weights.json يطابق المشتقات (العدد والأمثلة والترتيب
//     والمعاني)؛ (٤) يختبر دالة arabicCount ودالة isMostlyLatin
//     المستخرجتين من index.html؛ (٥) يتحقق من علامات واجهة
//     الأوزان في index.html، ويشغّل كود تجميع المشتقات نفسه
//     (renderDerivatives المستخرج من index.html) تحت بدائل DOM
//     على كل الجذور — الصفوف المعروضة = الكلمات تمامًا بلا
//     تكرار، والعنوان والزر من المصفوفة بعد إزالة التكرار.
//
// التشغيل: node scripts/test-weights.mjs
// يخرج بنجاح (0) فقط إذا نجحت كل الاختبارات.

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';
import { strictReverseWeight, MANDATORY_TESTS } from './strict-weights.mjs';
import { VARIANT_BY_KEY } from './root-variants.mjs'; // Phase 7 Batch B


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

// — اختبار 1: حالات الاختبار الإلزامية الـ14 —
console.log('\n— اختبار 1: الحالات الإلزامية الـ14 (برومت المستخدم الكامل) —');
for (const t of MANDATORY_TESTS) {
  const got = strictReverseWeight(t.word, t.root, t.doubled || []);
  check(got === t.want, `«${t.word}» (${t.root}) → «${t.want}» (الفعلي: ${got === null ? 'بلا وزن' : '«' + got + '»'})`);
}

// — اختبار 1-ب: الـ70 وزنًا المكتوبة باليد في الجذور العشرة مرجعًا —
//   أوزان اليد تُؤخذ كما هي من المرجع
//   (scripts/hand-weights-reference.json) — المطابِق لا يعدّلها
//   ولا يرجعها فاضي؛ المطابِق يشتغل على الـ4,119 كلمة المشتقة
//   فقط. «رحمن» تبقى «فعلان» كما في المرجع، و«معلّم»/«مدرّس»
//   يأخذان «مفعّل» من المرجع مباشرة. الفحص هنا مساواة حرفية
//   مع المرجع — لا مطابقة بالمطابِق إطلاقًا.
console.log('\n— اختبار 1-ب: الـ70 وزنًا المكتوبة باليد (الجذور العشرة) مرجعًا —');
const HAND_REF = JSON.parse(readFileSync(join(projectRoot, 'scripts', 'hand-weights-reference.json'), 'utf8'));
const handRefMap = new Map(HAND_REF.map((h) => [`${h.root}|${h.word}`, h.pattern]));
const roots = JSON.parse(readFileSync(join(projectRoot, 'data', 'roots.json'), 'utf8'));
const verifiedRoots = roots.filter((r) => r && r.tier === 'verified');
let handTotal = 0;
let handMatch = 0;
for (const root of verifiedRoots) {
  for (const form of (root.forms || [])) {
    handTotal++;
    const ref = handRefMap.get(`${root.root}|${form.word}`);
    if (ref === undefined) {
      check(false, `«${form.word}» (${root.root}) بلا مرجع يد في hand-weights-reference.json — أضِفها إلى المرجع`);
      continue;
    }
    check(form.pattern === ref, `«${form.word}» (${root.root}) وزنها اليد «${ref}» (الفعلي: «${form.pattern}»)`);
    if (form.pattern === ref) handMatch++;
  }
}
check(handTotal === 70, `إجمالي الأوزان المكتوبة باليد 70 (الفعلي: ${handTotal})`);
check(handMatch === 70, `70 وزنًا يدويًا تحمل وزن المرجع بالظبط (الفعلي: ${handMatch})`);

// — اختبار 2: إعادة حساب كل pattern من ملفات CSV نفسها —
//   convertLemma مستخرَج حرفيًا من scripts/build-derivatives.mjs
//   (الثوابت + الدالة)، والدمج وقاعدة شدة الأغلبية مكرَّران كما
//   في البناء، والوزن بالمطابِق الصارم — ثم مقارنة المخزَّن.
console.log('\n— اختبار 2: كل كلمة مشتقة مخزَّنة تطابق إعادة الحساب من CSV —');
const buildSrc = readFileSync(join(projectRoot, 'scripts', 'build-derivatives.mjs'), 'utf8');
const bwStart = buildSrc.indexOf('const BUCKWALTER = {');
if (bwStart === -1) { console.error('✗ const BUCKWALTER غير موجود في build-derivatives.mjs'); process.exit(1); }
const convFnIdx = buildSrc.indexOf('function convertLemma(lemma) {');
if (convFnIdx === -1) { console.error('✗ function convertLemma غير موجود في build-derivatives.mjs'); process.exit(1); }
const buildSlice = buildSrc.slice(bwStart, extractFrom(buildSrc, convFnIdx).length + convFnIdx);
const bctx = { console };
vm.createContext(bctx);
vm.runInContext(buildSlice, bctx);
const { convertLemma, parseCsv, normalizeArabic } = bctx;
if (typeof convertLemma !== 'function' || typeof parseCsv !== 'function' || typeof normalizeArabic !== 'function') {
  console.error('✗ استخراج convertLemma/parseCsv/normalizeArabic من build-derivatives.mjs فشل');
  process.exit(1);
}
const keyToHyphenated = new Map();
for (const entry of roots) {
  if (!entry || typeof entry.root !== 'string') continue;
  const letters = Array.isArray(entry.letters) && entry.letters.length ? entry.letters : entry.root.split('');
  const hyph = letters.join('-');
  keyToHyphenated.set(normalizeArabic(hyph.replace(/-/g, '')), hyph);
}
const rfRows = parseCsv(readFileSync(join(projectRoot, 'data', 'raw', 'root-frequencies.csv'), 'utf8'));
const rfH = rfRows[0] || [];
const bwToHyph = new Map();
for (let i = 1; i < rfRows.length; i++) {
  const bw = (rfRows[i][rfH.indexOf('root')] || '').trim();
  const ar = (rfRows[i][rfH.indexOf('arabic')] || '').trim();
  if (!bw || !ar) continue;
  bwToHyph.set(bw, ar.split(/\s+/).filter(Boolean).join('-'));
}
const lemRows = parseCsv(readFileSync(join(projectRoot, 'data', 'raw', 'lemma-frequencies.csv'), 'utf8'));
const lemH = lemRows[0] || [];
const perRoot = new Map();
let excludedRows = 0;
for (let i = 1; i < lemRows.length; i++) {
  const row = lemRows[i];
  const bw = (row[lemH.indexOf('root')] || '').trim();
  if (!bw) continue;
  const converted = convertLemma((row[lemH.indexOf('lemma')] || '').trim());
  if (converted.bad !== undefined) { excludedRows++; continue; }
  const hyph = bwToHyph.get(bw);
  if (!hyph) continue;
  const rootKey = normalizeArabic(hyph.replace(/[-\s]/g, ''));
  const arumahHyph = keyToHyphenated.get(rootKey) || VARIANT_BY_KEY.get(rootKey);
  if (!arumahHyph) continue;
  const word = converted.word;
  if (word === '') continue;
  const count = Number(row[lemH.indexOf('count')]);
  let words = perRoot.get(arumahHyph);
  if (!words) { words = new Map(); perRoot.set(arumahHyph, words); }
  let entry = words.get(word);
  if (!entry) { entry = { count: 0, doubledCounts: new Map(), rowsCount: 0 }; words.set(word, entry); }
  entry.rowsCount += count;
  for (const d of converted.doubled || []) entry.doubledCounts.set(d, (entry.doubledCounts.get(d) || 0) + count);
  entry.count += count;
}
// — المخزَّن للمقارنة —
const derivDir = join(projectRoot, 'data', 'derivatives');
const storedByRoot = new Map();
for (const file of readdirSync(derivDir).filter((f) => f !== 'index.json').sort()) {
  for (const entry of JSON.parse(readFileSync(join(derivDir, file), 'utf8'))) {
    storedByRoot.set(entry.root, entry);
  }
}
let total = 0;
let withPattern = 0;
let mismatch = 0;
const perWeight = new Map();
for (const [rootHyph, words] of perRoot) {
  const stored = storedByRoot.get(rootHyph);
  if (!stored) { console.error(`  ✗ الجذر ${rootHyph} في إعادة الحساب بلا ملف مشتقات مخزَّن`); mismatch++; continue; }
  const storedMap = new Map(stored.lemmas.map((lm) => [lm.word, lm.pattern || null]));
  if (storedMap.size !== words.size) {
    console.error(`  ✗ الجذر ${rootHyph}: إعادة الحساب ${words.size} كلمة — المخزَّن ${storedMap.size}`);
    mismatch++;
  }
  for (const [word, e] of words) {
    total++;
    const majorityDoubled = [...e.doubledCounts.entries()]
      .filter(([, c]) => c * 2 > e.rowsCount)
      .map(([d]) => d)
      .sort((a, b) => a - b);
    const want = strictReverseWeight(word, rootHyph, majorityDoubled);
    if (want) {
      withPattern++;
      perWeight.set(want, (perWeight.get(want) || 0) + 1);
    }
    const storedPattern = storedMap.has(word) ? storedMap.get(word) : undefined;
    if (storedPattern !== want) {
      if (mismatch < 5) console.error(`  ✗ «${word}» (${rootHyph}): مخزَّن «${storedPattern === undefined ? 'الكلمة غائبة' : (storedPattern || 'بلا وزن')}» — المتوقع «${want || 'بلا وزن'}»`);
      mismatch++;
    }
  }
}
check(excludedRows === 33, `الصفوف المستبعَدة 33 (الفعلي: ${excludedRows})`);
check(total === 4253, `إجمالي كلمات المشتقات 4,253 (الفعلي: ${total})`);
check(withPattern === 3012, `كلمات المشتقات لها وزن 3,012 (الفعلي: ${withPattern})`);
check(total - withPattern === 1241, `كلمات بلا وزن 1,241 (الفعلي: ${total - withPattern})`);
check(perWeight.size === 41, `أوزان مستخدمة 41 (الفعلي: ${perWeight.size})`);
check((perWeight.get('فعل') || 0) === 855, `أكبر وزن «فعل» بعدد 855 (الفعلي: ${perWeight.get('فعل') || 0})`);
check(!perWeight.has('أفعلاء'), 'الوزن «أفعلاء» غير مستخدم (0 كلمة)');
check(mismatch === 0, `صفر اختلافات بين المخزَّن وإعادة الحساب (الفعلي: ${mismatch})`);

// — اختبار 3: data/weights.json يطابق المشتقات —
console.log('\n— اختبار 3: الملف المجمّع data/weights.json —');
const weights = JSON.parse(readFileSync(join(projectRoot, 'data', 'weights.json'), 'utf8'));
check(weights.meta.totalWords === 4284, `meta.totalWords = 4,284 (الفعلي: ${weights.meta.totalWords})`);
check(weights.meta.withPattern === 3043, `meta.withPattern = 3,043 (الفعلي: ${weights.meta.withPattern})`);
check(weights.meta.withoutPattern === 1241, `meta.withoutPattern = 1,241 (الفعلي: ${weights.meta.withoutPattern})`);
check(weights.meta.weightsUsed === 41, `meta.weightsUsed = 41 (الفعلي: ${weights.meta.weightsUsed})`);
check(weights.meta.biggestWeight === 'فعل' && weights.meta.biggestCount === 855, `أكبر وزن «فعل» (855) في meta`);
check(weights.weights.length === 41, `مصفوفة الأوزان 41 عنصرًا (الفعلي: ${weights.weights.length})`);
const WEIGHTS_WITHOUT_MEANING = new Set(['فعال', 'فعالة', 'فعول', 'مفعال', 'فعلة']);
let prev = Infinity;
let orderOk = true;
const derivByRoot = new Map();
const lexicalExample = new Set();
for (const file of readdirSync(join(projectRoot, 'data', 'lexical', 'lemmas')).filter((f) => f.endsWith('.json'))) {
  const parsed = JSON.parse(readFileSync(join(projectRoot, 'data', 'lexical', 'lemmas', file), 'utf8'));
  for (const lm of (parsed.records || [])) {
    const canon = String(lm.pattern || '').replace(/[ًٌٍَُِْٰٓـ]/g, '');
    lexicalExample.add((lm.lemma || lm.citationForm) + '|' + lm.root + '|' + (canon === 'يفعل' ? 'يفعل (مضارع)' : canon));
  }
}
for (const file of readdirSync(derivDir).filter((f) => f !== 'index.json')) {
  for (const entry of JSON.parse(readFileSync(join(derivDir, file), 'utf8'))) {
    derivByRoot.set(entry.root, entry);
  }
}
for (const w of weights.weights) {
  if (w.count > prev) orderOk = false;
  prev = w.count;
  check(w.count >= (perWeight.get(w.weight) || 0), `الوزن «${w.weight}» عدده ${w.count} يشمل المشتقات + الموثقة المضافة`);
  check(w.examples.length >= 1 && w.examples.length <= 3, `الوزن «${w.weight}» له ${w.examples.length} أمثلة (المطلوب 1–3)`);
  for (const ex of w.examples) {
    const entry = derivByRoot.get(ex.root);
    const lm = entry && entry.lemmas.find((x) => x.word === ex.word);
    check((!!lm && lm.pattern === w.weight) || lexicalExample.has(ex.word + '|' + ex.root + '|' + w.weight), `مثال «${ex.word}» (${ex.root}) كلمة حقيقية على وزن «${w.weight}»`);
  }
  if (w.meaning === null) {
    check(WEIGHTS_WITHOUT_MEANING.has(w.weight), `الوزن بلا معنى «${w.weight}» من الأوزان الخمسة بلا معنى عام مؤكد`);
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

// — اختبار 5: واجهة الأوزان موجودة في index.html + محاكاة تجميع
//   المشتقات بكود الصفحة نفسه —
console.log('\n— اختبار 5: واجهة الأوزان موجودة في index.html —');
for (const marker of [
  'id="weightsBtn"', 'id="weightsView"', 'function openWeights', 'function loadWeights', 'function renderWeights',
  "fetch('data/patterns.json')", 'weight-card', 'weight-link-btn', 'derivative-group', 'بدون وزن',
  'weightsList', 'weightsLoading', 'weightsSummary', 'weightsFilter', 'function canonicalPatternName', 'قاعدة الأوزان', 'مصفوفة جذر × وزن',
]) {
  check(html.includes(marker), `العلامة «${marker}» موجودة في index.html`);
}
check(html.includes('openWeights(g.pattern)'), 'زر «الأوزان» جنب الوزن يفتح صفحة الأوزان على الوزن');
check(!html.includes("lm.count + ' مرة'"), 'لا صياغة عدد قديمة «lm.count + مرة» في كود المشتقات');
check(!html.includes("cd.derivCount + ' مشتقًا'"), 'لا صياغة عدد قديمة «مشتقًا» في بطاقة المقارنة');
check(!html.includes("cd.lexCount + ' معجمًا'"), 'لا صياغة عدد قديمة «معجمًا» في بطاقة المقارنة');
check(!html.includes("cd.quranCount + ' مرة'"), 'لا صياغة عدد قديمة «مرة» في بطاقة المقارنة');

// — اختبار 5-ب: محاكاة تجميع المشتقات — كود renderDerivatives نفسه
//   من index.html تحت بدائل DOM، على كل الجذور: الصفوف المعروضة
//   = الكلمات تمامًا بلا تكرار، والعنوان والزر من المصفوفة بعد
//   إزالة التكرار.
console.log('\n— اختبار 5-ب: محاكاة تجميع المشتقات (كود الصفحة نفسه) —');
function makeStubEl(tag) {
  const node = {
    tag, children: [], className: '', textContent: '', hidden: false, onclick: null, type: '', href: '', _html: '',
    appendChild(child) { this.children.push(child); return child; },
    setAttribute(k, v) { this[k] = v; },
    addEventListener() {},
  };
  Object.defineProperty(node, 'innerHTML', {
    get() { return this._html; },
    set(v) { this._html = v; if (v === '') this.children.length = 0; },
    enumerable: true, configurable: true,
  });
  return node;
}
function collectRows(dvList) {
  const words = [];
  const groupNames = [];
  for (const group of dvList.children) {
    let headName = null;
    for (const child of group.children) {
      if (child.tag === 'div' && child.children.length) headName = child.children[0].textContent;
      if (child.tag === 'ul') {
        for (const row of child.children) {
          if (row.children.length) words.push(row.children[0].textContent);
        }
      }
    }
    groupNames.push(headName);
  }
  return { words, groupNames };
}
const dvStart = html.indexOf('var dedupedLemmas = [];');
if (dvStart === -1) { console.error('✗ كود التجميع (dedupedLemmas) غير موجود في index.html'); process.exit(1); }
const onclickLine = "dvMore.onclick = function () { expandedDv = !expandedDv; renderDerivatives(); };";
const onclickIdx = html.indexOf(onclickLine, dvStart);
if (onclickIdx === -1) { console.error('✗ سطر dvMore.onclick غير موجود في index.html'); process.exit(1); }
const renderCallIdx = html.indexOf('renderDerivatives();', onclickIdx + onclickLine.length);
if (renderCallIdx === -1) { console.error('✗ استدعاء renderDerivatives() الأول غير موجود في index.html'); process.exit(1); }
const dvBlock = html.slice(dvStart, renderCallIdx + 'renderDerivatives();'.length);
const simCtx = { console, document: { createElement: (tag) => makeStubEl(tag) } };
vm.createContext(simCtx);
vm.runInContext([
  extractFunction(html, 'el'),
  extractFunction(html, 'arabicCount'),
  extractVar(html, 'COUNT_FORMS'),
].join('\n\n'), simCtx);
let simRoots = 0;
let simBad = 0;
for (const entry of storedByRoot.values()) {
  simRoots++;
  const n = entry.lemmas.length;
  const uniqueWords = [...new Set(entry.lemmas.map((lm) => lm.word))];
  simCtx.found = entry;
  simCtx.expandedDv = false;
  simCtx.hasVerses = false;
  simCtx.dvList = makeStubEl('div');
  simCtx.dvTitle = makeStubEl('h3');
  simCtx.dvMore = makeStubEl('button');
  simCtx.goToFirstVerse = () => {};
  simCtx.openWeights = () => {};
  // Phase 8: كود التجميع المستخرج يُعلم ملف الجذر بالمشتقات — stub بلا أثر
  simCtx.profile = { setDerivatives() {} };
  vm.runInContext(dvBlock, simCtx);
  const collapsed = collectRows(simCtx.dvList);
  const headerCollapsed = simCtx.dvTitle.textContent;
  const btnCollapsed = simCtx.dvMore.textContent;
  const hiddenCollapsed = simCtx.dvMore.hidden;
  if (typeof simCtx.dvMore.onclick !== 'function') {
    console.error(`  ✗ الجذر ${entry.root}: dvMore.onclick ليس دالة بعد العرض`);
    simBad++;
    continue;
  }
  simCtx.dvMore.onclick();
  const expanded = collectRows(simCtx.dvList);
  const btnExpanded = simCtx.dvMore.textContent;
  const problems = [];
  if (headerCollapsed !== `المشتقات (${n})`) problems.push(`العنوان «${headerCollapsed}» لا «المشتقات (${n})»`);
  if (collapsed.words.length !== Math.min(12, n)) problems.push(`مطويًا ${collapsed.words.length} صفًا لا ${Math.min(12, n)}`);
  if (expanded.words.length !== n) problems.push(`موسَّعًا ${expanded.words.length} صفًا لا ${n}`);
  if (new Set(collapsed.words).size !== collapsed.words.length) problems.push('تكرار في الصفوف المطوية');
  if (new Set(expanded.words).size !== expanded.words.length) problems.push('تكرار في الصفوف الموسَّعة');
  if (JSON.stringify([...expanded.words].sort()) !== JSON.stringify([...uniqueWords].sort())) problems.push('الكلمات المعروضة لا تطابق كلمات الجذر');
  if (n > 12) {
    if (hiddenCollapsed !== false) problems.push('زر «عرض الباقي» مخفي مع أن الكلمات > 12');
    if (btnCollapsed !== `عرض الباقي (${n - 12})`) problems.push(`الزر مطويًا «${btnCollapsed}» لا «عرض الباقي (${n - 12})»`);
    if (btnExpanded !== 'عرض أقل') problems.push(`الزر موسَّعًا «${btnExpanded}» لا «عرض أقل»`);
  } else if (hiddenCollapsed !== true) {
    problems.push('زر «عرض الباقي» ظاهر مع أن الكلمات ≤ 12');
  }
  // «بدون وزن» آخر مجموعة إن وُجدت
  const hasNoWeight = entry.lemmas.some((lm) => !lm.pattern);
  if (hasNoWeight && expanded.groupNames[expanded.groupNames.length - 1] !== 'بدون وزن') {
    problems.push(`آخر مجموعة «${expanded.groupNames[expanded.groupNames.length - 1]}» لا «بدون وزن»`);
  }
  if (problems.length) {
    if (simBad < 5) console.error(`  ✗ الجذر ${entry.root} (${n} كلمة): ${problems.join('؛ ')}`);
    simBad++;
  }
}
check(simRoots === 1619, `المحاكاة غطّت 1,619 جذرًا بمشتقات (الفعلي: ${simRoots})`);
check(simBad === 0, `صفر جذور بمشكلة في التجميع (الفعلي: ${simBad})`);
// — الحالة المحددة ق-و-م (20 كلمة): العنوان (20)، الزر (8)،
const qwm = storedByRoot.get('ق-و-م');
if (!qwm) { console.error('✗ الجذر ق-و-م غائب من المشتقات المخزَّنة'); ok = false; }
else {
  simCtx.found = qwm;
  simCtx.expandedDv = false;
  simCtx.hasVerses = false;
  simCtx.dvList = makeStubEl('div');
  simCtx.dvTitle = makeStubEl('h3');
  simCtx.dvMore = makeStubEl('button');
  simCtx.goToFirstVerse = () => {};
  simCtx.openWeights = () => {};
  vm.runInContext(dvBlock, simCtx);
  const c = collectRows(simCtx.dvList);
  check(qwm.lemmas.length === 20, `ق-و-م: 20 كلمة في ملف المشتقات (الفعلي: ${qwm.lemmas.length})`);
  check(simCtx.dvTitle.textContent === 'المشتقات (20)', `ق-و-م: العنوان «المشتقات (20)» (الفعلي: «${simCtx.dvTitle.textContent}»)`);
  check(c.words.length === 12, `ق-و-م: مطويًا 12 صفًا (الفعلي: ${c.words.length})`);
  check(simCtx.dvMore.textContent === 'عرض الباقي (8)', `ق-و-م: الزر «عرض الباقي (8)» (الفعلي: «${simCtx.dvMore.textContent}»)`);
  simCtx.dvMore.onclick();
  const e = collectRows(simCtx.dvList);
  check(e.words.length === 20, `ق-و-م: موسَّعًا 20 صفًا (الفعلي: ${e.words.length})`);
  check(new Set(e.words).size === 20, 'ق-و-م: الصفوف الـ20 كلها كلمات مميزة بلا تكرار');
  check(e.words.filter((w) => w === 'قيم').length === 1, 'ق-و-م: «قيم» تظهر مرة واحدة فقط (كانت ×3 في البلاغ)');
  check(e.words.filter((w) => w === 'قوام').length === 1, 'ق-و-م: «قوام» تظهر مرة واحدة فقط (كانت ×2 في البلاغ)');
  check(simCtx.dvMore.textContent === 'عرض أقل', `ق-و-م: الزر موسَّعًا «عرض أقل» (الفعلي: «${simCtx.dvMore.textContent}»)`);
}

console.log('');
if (!ok) {
  console.error('✗ اختبارات الأوزان فشلت — راجع المطابقة قبل أي نشر');
  process.exit(1);
}
console.log('✓ كل اختبارات الأوزان ناجحة');
