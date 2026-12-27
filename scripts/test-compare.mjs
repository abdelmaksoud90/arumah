// test-compare.mjs — اختبارات واجهة المقارنة («قارن جذرين»)
//
// يستخرج كود المقارنة حرفيًا من index.html (دوال المقارنة +
// محمّلات المعاجم/المشتقات + el + isBasicData +
// LEXICON_BOOK_SHORT) ويشغّلها في node على ملفات البيانات
// الحقيقية — فيُختبر الكود المشحون نفسه لا نسخة منه.
// fetch مُستبدَل بقراءة الملفات المحلية، وdocument مُستبدَل
// بنموذج DOM أدنى يكفي لقراءة البطاقات الناتجة.
//
// التشغيل: node scripts/test-compare.mjs
// يخرج بنجاح (0) فقط إذا نجحت كل الاختبارات.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

const html = readFileSync(join(projectRoot, 'index.html'), 'utf8');

// — استخراج كود حرفي من index.html مع مطابقة الأقواس
//   (يتخطى النصوص والتعليقات حتى لا تكسر العد) —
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

const compareStart = html.indexOf('/* المقارنة بين جذرين');
if (compareStart === -1) throw new Error('compare block comment not found in index.html');
const openCompareIdx = html.indexOf('function openCompare()', compareStart);
if (openCompareIdx === -1) throw new Error('function openCompare not found in index.html');
const compareCode = html.slice(compareStart, openCompareIdx) + extractFrom(html, openCompareIdx);

const code = [
  extractFunction(html, 'el'),
  extractFunction(html, 'isBasicData'),
  extractFunction(html, 'arabicCount'),
  extractVar(html, 'COUNT_FORMS'),
  extractFunction(html, 'isMostlyLatin'),
  extractFunction(html, 'applyBidi'),
  extractVar(html, 'LEXICON_BOOK_SHORT'),
  // متغيرات التخزين المؤقت للمحمّلات (var … = …؛ بدونها تصبح
  // عامة ضمنية — نستخرجها حرفيًا ليشبه الاختبار التطبيق)
  'var lexiconsIndexData = null;',
  'var lexiconsIndexPromise = null;',
  'var lexiconFiles = {};',
  'var derivativesIndexData = null;',
  'var derivativesIndexPromise = null;',
  'var derivativeFiles = {};',
  extractFunction(html, 'decodeLexiconsIndex'),
  extractFunction(html, 'decodeLexiconShard'),
  extractFunction(html, 'loadLexiconsIndex'),
  extractFunction(html, 'loadLexiconFile'),
  extractFunction(html, 'loadDerivativesIndex'),
  extractFunction(html, 'loadDerivativeFile'),
  compareCode,
].join('\n\n');

// — نموذج DOM أدنى —
function makeElement(tag) {
  const node = {
    tagName: String(tag || 'div').toUpperCase(),
    className: '',
    children: [],
    value: '',
    disabled: false,
    hidden: false,
    attrs: {},
    style: {},
    _text: '',
    get textContent() { return this._text; },
    set textContent(v) { this._text = String(v == null ? '' : v); },
    set innerHTML(_v) { this.children = []; },
    get innerHTML() { return ''; },
    appendChild(child) {
      if (child && child.__isFragment) child.children.forEach((c) => this.children.push(c));
      else this.children.push(child);
      return child;
    },
    removeChild(child) {
      const i = this.children.indexOf(child);
      if (i >= 0) this.children.splice(i, 1);
      return child;
    },
    setAttribute(k, v) { this.attrs[k] = String(v); },
    getAttribute(k) { return this.attrs[k]; },
    addEventListener() {},
    focus() {},
  };
  return node;
}

const compareSelectA = makeElement('select');
const compareSelectB = makeElement('select');
const compareGrid = makeElement('div');
const compareDiff = makeElement('p');
compareDiff.hidden = true;

const fakeDocument = {
  createElement: (tag) => makeElement(tag),
  createDocumentFragment: () => ({
    __isFragment: true,
    children: [],
    appendChild(c) { this.children.push(c); return c; },
  }),
  getElementById: (id) => {
    if (id === 'compareSelectA') return compareSelectA;
    if (id === 'compareSelectB') return compareSelectB;
    if (id === 'compareGrid') return compareGrid;
    if (id === 'compareDiff') return compareDiff;
    return makeElement('div');
  },
};

function stubFetch(url) {
  const p = join(projectRoot, String(url));
  return Promise.resolve({
    ok: true,
    json: () => Promise.resolve(JSON.parse(readFileSync(p, 'utf8'))),
  });
}

// — ROOTS من data/roots.json مع نفس تطبيع pushData في التطبيق —
const rawRoots = JSON.parse(readFileSync(join(projectRoot, 'data', 'roots.json'), 'utf8'));
const ROOTS = rawRoots.map((d) => {
  const dd = { ...d };
  dd.gloss = dd.gloss || '';
  dd.forms = dd.forms || [];
  dd.senses = dd.senses || [];
  dd.examples = dd.examples || [];
  dd.timeline = dd.timeline || [];
  if (!dd.letters || !dd.letters.length) dd.letters = dd.root.split('');
  return { data: dd };
});

const ctx = {
  console,
  document: fakeDocument,
  fetch: stubFetch,
  ROOTS,
  compareSelectA,
  compareSelectB,
  compareGrid,
  compareDiff,
  window: {},
  showOnly: () => {},
};
vm.createContext(ctx);
vm.runInContext(code, ctx);
const fillCompareSelects = ctx.fillCompareSelects;
const renderCompare = ctx.renderCompare;
if (typeof fillCompareSelects !== 'function' || typeof renderCompare !== 'function') {
  console.error('✗ دوال المقارنة غير معرّفة بعد الاستخراج');
  process.exit(1);
}

// — مساعدات الاختبار —
let ok = true;
function check(cond, msg) {
  if (cond) console.log(`✓ ${msg}`);
  else { console.error(`✗ ${msg}`); ok = false; }
}

async function waitFor(cond, label, timeoutMs = 8000) {
  const start = Date.now();
  while (Date.now() - start < timeoutMs) {
    if (cond()) return true;
    await new Promise((r) => setTimeout(r, 10));
  }
  throw new Error('timeout waiting for ' + label);
}

function walk(node, fn) {
  fn(node);
  (node.children || []).forEach((c) => walk(c, fn));
}

function findAll(node, pred) {
  const out = [];
  walk(node, (n) => { if (pred(n)) out.push(n); });
  return out;
}

function serialize(node, depth = 0) {
  const pad = '  '.repeat(depth);
  const cls = node.className ? '.' + node.className : '';
  const txt = node.textContent ? ' "' + node.textContent + '"' : '';
  const val = node.tagName === 'OPTION' ? ' [value=' + node.value + ']' : '';
  let out = pad + node.tagName + cls + txt + val + '\n';
  (node.children || []).forEach((c) => { out += serialize(c, depth + 1); });
  return out;
}

function optionValues(sel) {
  return (sel.children || []).filter((c) => c.tagName === 'OPTION').map((c) => c.value);
}

// — الاختبار 1: القائمة الموسّعة —
const t0 = Date.now();
fillCompareSelects();
await waitFor(() => compareSelectA.children.length > 1, 'selects populated');
const fillMs = Date.now() - t0;
console.log(`  (ملء القائمتين استغرق ${fillMs}ms)`);
const valuesA = optionValues(compareSelectA);
const valuesB = optionValues(compareSelectB);
check(valuesA.length === 9290, `القائمة الأولى فيها 9,269 جذرًا (فعليًا ${valuesA.length})`);
check(valuesB.length === 9290, `القائمة الثانية فيها 9,269 جذرًا (فعليًا ${valuesB.length})`);
check(valuesA.includes('بطو'), 'ب-ط-و (جذر أساسي بمحتوى) موجود في القائمة');
check(valuesA.includes('قوم'), 'ق-و-م (جذر أساسي بمحتوى) موجود في القائمة');
check(valuesA.includes('كتب') && valuesA.includes('علم'), 'ك-ت-ب وع-ل-م موجودان في القائمة');
const excludedCompact = ['احو', 'تيو', 'دكو', 'ذيو', 'سهه', 'شسو', 'ششو', 'كيو', 'لنب', 'نند', 'هيو', 'يبو', 'وورغم'];
check(!excludedCompact.some((v) => valuesA.includes(v)), 'الجذور الـ13 بلا أي محتوى مستبعَدة من القائمة');
check(compareSelectA.value === 'كتب', `الافتراضي الأول ك-ت-ب (فعليًا ${compareSelectA.value})`);
check(compareSelectB.value === 'علم', `الافتراضي الثاني ع-ل-م (فعليًا ${compareSelectB.value})`);
check(!compareSelectA.disabled && !compareSelectB.disabled, 'القائمتان مفعّلتان بعد التحميل');

// — الاختبار 2: ب-ط-و (جذر أساسي بأدنى محتوى: اقتباس إنجليزي فقط) —
compareSelectA.value = 'بطو';
compareSelectB.value = 'بطو';
const r0 = Date.now();
renderCompare();
await waitFor(() => compareGrid.children.length === 2, 'بطو cards rendered');
console.log(`  (رسم بطاقتَي ب-ط-و استغرق ${Date.now() - r0}ms)`);
const btwCards = compareGrid.children.filter((c) => c.className === 'compare-card');
check(btwCards.length === 2, 'بطاقتا ب-ط-و مرسومتان (الجذر نفسه في الجانبين)');
btwCards.forEach((card, ci) => {
  const label = `بطاقة ب-ط-و رقم ${ci + 1}`;
  check(findAll(card, (n) => n.className === 'cmp-gloss').length === 0, `${label}: لا عنصر cmp-gloss إطلاقًا (لا سطر فارغ للمعنى)`);
  const emptyPs = findAll(card, (n) => n.tagName === 'P' && n.textContent.trim() === '');
  check(emptyPs.length === 0, `${label}: لا فقرة <p> فارغة (لا سطور فارغة)`);
  const quotes = findAll(card, (n) => n.className === 'cmp-quote-text');
  check(quotes.length === 1, `${label}: الاقتباس موجود`);
  if (quotes.length === 1) {
    check(quotes[0].textContent.startsWith('«بطو or بطى'), `${label}: الاقتباس يبدأ بنص الاقتباس الإنجليزي الحقيقي`);
    check(quotes[0].textContent.endsWith('»') && quotes[0].textContent.includes('…'), `${label}: الاقتباس مقصوص بـ«…»`);
    check(quotes[0].textContent.length <= 104, `${label}: الاقتباس ≤ 100 حرف + «» + «…» (فعليًا ${quotes[0].textContent.length})`);
    check(quotes[0].getAttribute('dir') === 'ltr', `${label}: الاقتباس الإنجليزي dir="ltr" (فعليًا ${quotes[0].getAttribute('dir') || 'بلا اتجاه'})`);
    check(quotes[0].style.textAlign === 'start', `${label}: الاقتباس الإنجليزي text-align:start منطقيًا`);
  }
  const books = findAll(card, (n) => n.className === 'cmp-quote-book');
  check(books.length === 1 && books[0].textContent.includes('المعجم العربي الإنجليزي'), `${label}: اسم الكتاب تحت الاقتباس (المعجم العربي الإنجليزي)`);
  const statLabels = findAll(card, (n) => n.className === 'stat-label').map((n) => n.textContent);
  check(statLabels.length === 1 && statLabels[0] === 'عدد المعاجم', `${label}: إحصاء واحد فقط (عدد المعاجم) — بلا قرآن وبلا مشتقات`);
  const statValues = findAll(card, (n) => n.className === 'stat-value').map((n) => n.textContent);
  check(statValues.length === 1 && statValues[0] === 'معجم واحد', `${label}: عدد المعاجم = معجم واحد (فعليًا ${statValues[0] || '—'})`);
});
check(!compareDiff.hidden && compareDiff.textContent.includes('اخترتَ الجذر نفسه'), 'تنبيه الجذر نفسه يظهر عند اختيار الجذر نفسه في الجانبين');

// — الاختبار 3: ك-ت-ب مقابل ع-ل-م (المحتوى الكامل للبطاقتين) —
compareSelectA.value = 'كتب';
compareSelectB.value = 'علم';
renderCompare();
await waitFor(() => compareGrid.children.length === 2, 'كتب/علم cards rendered');
const [cardA, cardB] = compareGrid.children.filter((c) => c.className === 'compare-card');
check(cardA && cardB, 'بطاقتا ك-ت-ب وع-ل-م مرسومتان');
function cardText(card, cls) {
  const n = findAll(card, (x) => x.className === cls);
  return n.length ? n[0].textContent : null;
}
function cardStats(card) {
  const out = {};
  findAll(card, (x) => x.tagName === 'LI').forEach((li) => {
    const l = findAll(li, (x) => x.className === 'stat-label')[0];
    const v = findAll(li, (x) => x.className === 'stat-value')[0];
    if (l && v) out[l.textContent] = v.textContent;
  });
  return out;
}
if (cardA) {
  check(cardText(cardA, 'cmp-root') === 'كتب', 'ك-ت-ب: الجذر');
  check(cardText(cardA, 'cmp-letters') === 'الحروف: ك - ت - ب', 'ك-ت-ب: الحروف');
  const st = cardStats(cardA);
  check(st['وروده في القرآن'] === '319 مرة', `ك-ت-ب: وروده في القرآن 319 مرة (فعليًا ${st['وروده في القرآن'] || '—'})`);
  check(st['عدد المشتقات'] === '6 مشتقات', `ك-ت-ب: عدد المشتقات 6 (فعليًا ${st['عدد المشتقات'] || '—'})`);
  check(st['عدد المعاجم'] === '5 معاجم', `ك-ت-ب: عدد المعاجم 5 (فعليًا ${st['عدد المعاجم'] || '—'})`);
  check(cardText(cardA, 'cmp-gloss') === 'الكتابة والتدوين والفرض', 'ك-ت-ب: المعنى الموثّق');
  const q = cardText(cardA, 'cmp-quote-text');
  check(q && q.includes('الكِتابُ: معروف'), 'ك-ت-ب: الاقتباس من لسان العرب');
  check(cardText(cardA, 'cmp-quote-book') === 'المصدر: لسان العرب', 'ك-ت-ب: اسم الكتاب تحت الاقتباس');
  const qEl = findAll(cardA, (x) => x.className === 'cmp-quote-text')[0];
  check(qEl && qEl.getAttribute('dir') === 'auto', 'ك-ت-ب: الاقتباس العربي dir="auto" معزول — يبقى RTL');
  console.log('--- بطاقة ك-ت-ب ---\n' + serialize(cardA));
}
if (cardB) {
  check(cardText(cardB, 'cmp-root') === 'علم', 'ع-ل-م: الجذر');
  check(cardText(cardB, 'cmp-letters') === 'الحروف: ع - ل - م', 'ع-ل-م: الحروف');
  const st = cardStats(cardB);
  check(st['وروده في القرآن'] === '854 مرة', `ع-ل-م: وروده في القرآن 854 مرة (فعليًا ${st['وروده في القرآن'] || '—'})`);
  check(st['عدد المشتقات'] === '12 مشتقًا', `ع-ل-م: عدد المشتقات 12 (فعليًا ${st['عدد المشتقات'] || '—'})`);
  check(st['عدد المعاجم'] === '5 معاجم', `ع-ل-م: عدد المعاجم 5 (فعليًا ${st['عدد المعاجم'] || '—'})`);
  check(cardText(cardB, 'cmp-gloss') === 'المعرفة والإدراك واليقين', 'ع-ل-م: المعنى الموثّق');
  const q = cardText(cardB, 'cmp-quote-text');
  check(q && q.includes('من صفات الله'), 'ع-ل-م: الاقتباس من لسان العرب');
  check(cardText(cardB, 'cmp-quote-book') === 'المصدر: لسان العرب', 'ع-ل-م: اسم الكتاب تحت الاقتباس');
  console.log('--- بطاقة ع-ل-م ---\n' + serialize(cardB));
}
check(!compareDiff.hidden, 'سطر الفرق يظهر عند اختيار جذرين مختلفين (ك-ت-ب/ع-ل-م)');
check(compareDiff.textContent === 'الفرق: علم أكثر ورودًا في القرآن (854 مرة مقابل 319 مرة)، ومشتقاته أكثر (12 مشتقًا مقابل 6 مشتقات)، والمعاجم متساوية (5 معاجم لكل جذر).', `سطر الفرق ك-ت-ب/ع-ل-م حرفيًا (فعليًا ${compareDiff.textContent || '—'})`);

// — الاختبار 4: لا جملة «الفرق الدلالي» مولّدة في الكود —
check(!html.includes("el('span', 'diff-label', 'الفرق الدلالي')"), 'لا تسمية «الفرق الدلالي» مولّدة في index.html');
check(!html.includes('يدور جذر '), 'لا قالب «يدور جذر …» مولّد في index.html');

// — الاختبار 5: ع-ل-م مقابل ح-ك-م (فائز واحد في الورود والمشتقات، والمعاجم متساوية) —
compareSelectA.value = 'علم';
compareSelectB.value = 'حكم';
renderCompare();
await waitFor(() => compareGrid.children.length === 2, 'علم/حكم cards rendered');
check(!compareDiff.hidden, 'سطر الفرق يظهر عند اختيار ع-ل-م/ح-ك-م');
check(compareDiff.textContent === 'الفرق: علم أكثر ورودًا في القرآن (854 مرة مقابل 210 مرة)، ومشتقاته أكثر (12 مشتقًا مقابل 11 مشتقًا)، والمعاجم متساوية (5 معاجم لكل جذر).', `سطر الفرق ع-ل-م/ح-ك-م حرفيًا (فعليًا ${compareDiff.textContent || '—'})`);

// — الاختبار 6: أ-ب-ق مقابل أ-ث-ل (الأرقام الثلاثة متساوية: ورود 1، مشتقات 1، معاجم 5) —
compareSelectA.value = 'أبق';
compareSelectB.value = 'أثل';
renderCompare();
await waitFor(() => compareGrid.children.length === 2, 'أبق/أثل cards rendered');
check(!compareDiff.hidden, 'سطر المساواة يظهر عند اختيار جذرين بأرقام متساوية');
check(compareDiff.textContent === 'الجذران متساويان في الورود والمشتقات وعدد المعاجم — الفرق في المعنى والاقتباسات.', `سطر المساواة حرفيًا (فعليًا ${compareDiff.textContent || '—'})`);

// — الاختبار 7: الجذر نفسه مرة أخرى بعد جذرين مختلفين (لا يبقى أي سطر فرق) —
compareSelectA.value = 'كتب';
compareSelectB.value = 'كتب';
renderCompare();
await waitFor(() => compareGrid.children.length === 2, 'كتب/كتب cards rendered');
check(!compareDiff.hidden && compareDiff.textContent === 'اخترتَ الجذر نفسه في الجانبين؛ اختر جذرًا مختلفًا لعرض الفرق الدلالي بينهما.', 'اختيار الجذر نفسه بعد جذرين مختلفين يعيد التنبيه حرفيًا بلا أي سطر فرق');

if (!ok) {
  console.error('\n✗ فشل اختبار المقارنة');
  process.exit(1);
}
console.log('\n✓ كل اختبارات المقارنة نجحت');
process.exit(0);

// trigger: redeploy — Vercel missed the 6a768ed push webhook (2026-12-05); no-op change to re-trigger the deployment
