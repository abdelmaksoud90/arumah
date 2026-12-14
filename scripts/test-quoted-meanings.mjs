#!/usr/bin/env node
// Test the Stage 2 quoted meaning (المعنى المقتبس):
//   - extractQuotedMeaning from index.html (extracted verbatim, run in a vm):
//       * first Arabic quote only (strict — no fallback to the next quote);
//       * «word: …» pattern: an Arabic word of 2-25 letters (diacritics
//         stripped for counting) followed by a colon within the first
//         40 characters; the displayed text starts at the beginning of
//         the quote (headword + colon + meaning) up to the first «.»
//         or «؛» or footnote marker («(1» / «[1») or «،قال» / «قال:»
//         (matched on the diacritic-stripped text, sliced from the
//         original), max 160 chars for the whole displayed text,
//         «…» appended when cut;
//       * forbidden cases: starts with «في أسماء الله» / «من صفات
//         الله» / «قال الشيخ» / «قال ابن», or starts with «(» / «{»;
//       * every displayed meaning (before a trailing «…») is a literal
//         substring of the trimmed quote text.
//   - full-data pass over data/lexicons: the actual counts (measured
//     from the data with the rule as written — 4,264 roots pass the
//     rule, 4,103 of them display a quoted meaning because 156 have an
//     edited meaning in data/meanings/index.json and 5 are verified roots),
//     the substring proof for every displayed meaning, the five report
//     roots, and the unchanged edited meanings of كتب and حكم.
//   - wiring: the quoted section, the «اقرأ النص كامل» link target
//     (lexicon-card-<index>), and the SW v33 bump (Stage 3 word page, published as v33).
// Usage: node scripts/test-quoted-meanings.mjs — exit 0 on success.
import { readFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

let checks = 0;
let failures = 0;
function check(cond, label) {
  checks++;
  if (!cond) { failures++; console.error('FAIL: ' + label); }
}
function eq(got, want, label) {
  checks++;
  if (got !== want) { failures++; console.error(`FAIL: ${label} — got «${got}» want «${want}»`); }
}

// — extract the shipped functions verbatim from index.html —
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
function extractFrom(src, startIdx) {
  let i = src.indexOf('{', startIdx);
  if (i === -1) throw new Error('no opening brace');
  let depth = 0, inStr = null, inLineComment = false, inBlockComment = false;
  for (; i < src.length; i++) {
    const ch = src[i], nx = src[i + 1];
    if (inLineComment) { if (ch === '\n') inLineComment = false; continue; }
    if (inBlockComment) { if (ch === '*' && nx === '/') { inBlockComment = false; i++; } continue; }
    if (inStr) { if (ch === '\\') { i++; continue; } if (ch === inStr) inStr = null; continue; }
    if (ch === '/' && nx === '/') { inLineComment = true; i++; continue; }
    if (ch === '/' && nx === '*') { inBlockComment = true; i++; continue; }
    if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; continue; }
    if (ch === '{') depth++;
    else if (ch === '}') { depth--; if (depth === 0) return src.slice(startIdx, i + 1); }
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
const ctx = { console };
vm.createContext(ctx);
vm.runInContext([
  extractVar(html, 'QUOTED_MEANING_MAX'),
  extractVar(html, 'QUOTED_MEANING_FORBIDDEN'),
  extractFunction(html, 'stripArabicDiacritics'),
  extractFunction(html, 'stripDiacriticsWithMap'),
  extractFunction(html, 'isMostlyLatin'),
  extractFunction(html, 'extractQuotedMeaning'),
].join('\n\n'), ctx);
const { extractQuotedMeaning, isMostlyLatin } = ctx;

const L = (text, book) => ({ text, book: book || 'لسان العرب لابن منظور' });
const EN = (text) => ({ text, book: 'المعجم العربي الإنجليزي' });
// The trimmed first Arabic quote of an excerpt list, for the substring proof.
function firstArabicText(excerpts) {
  for (const ex of excerpts) {
    const t = ex && typeof ex.text === 'string' ? ex.text : '';
    if (!isMostlyLatin(t)) return t.trim();
  }
  return null;
}
function checkSubstring(q, excerpts, label) {
  if (!q) { check(false, label + ' — لا معنى للتحقق من كونه substring'); return; }
  const text = firstArabicText(excerpts);
  const core = q.meaning.endsWith('…') ? q.meaning.slice(0, -1) : q.meaning;
  check(text !== null && text.includes(core), label + ' — المعنى جزء حرفي من المقتبس');
}

// — unit cases: the pattern —
{
  const q = extractQuotedMeaning([L('القَلْبُ: تَحْويلُ الشيءِ عن وجهه.قَلَبه يَقْلِـبُه قَلْباً.')]);
  eq(q && q.meaning, 'القَلْبُ: تَحْويلُ الشيءِ عن وجهه', 'معنى قلب الأساسي (يبدأ بالرأس)');
  eq(q && q.book, 'لسان العرب لابن منظور', 'كتاب قلب');
  eq(q && q.truncated, false, 'قلب غير مقطوع');
  eq(q && q.excerptIndex, 0, 'قلب فهرس المقتبس');
  checkSubstring(q, [L('القَلْبُ: تَحْويلُ الشيءِ عن وجهه.قَلَبه يَقْلِـبُه قَلْباً.')], 'قلب');

  eq(extractQuotedMeaning([L('الكِتابُ: معروف؛ والجمع كُتُبٌ.')]).meaning, 'الكِتابُ: معروف', 'الفاصلة المنقوطة «؛» تنهي المعنى');
  eq(extractQuotedMeaning([L('الكلمةُ: شرح طويل (1) ثم حاشية.')]).meaning, 'الكلمةُ: شرح طويل', 'علامة الحاشية «(1» تنهي المعنى');
  eq(extractQuotedMeaning([L('الكلمةُ: شرح طويل [1] ثم حاشية.')]).meaning, 'الكلمةُ: شرح طويل', 'علامة الحاشية «[1» تنهي المعنى');
  eq(extractQuotedMeaning([L('الكلمةُ: معنى بلا نقطة نهائية')]).meaning, 'الكلمةُ: معنى بلا نقطة نهائية', 'بلا نقطة نهاية: المعنى حتى آخر النص');
  check(extractQuotedMeaning([L('الكلمةُ:.')]) === null, 'معنى فارغ بعد النقطتين = لا معنى');
  check(extractQuotedMeaning([L('الكلمةُ: ؛ باقي.')]) === null, 'معنى فارغ قبل «؛» = لا معنى');
  check(extractQuotedMeaning([L('الكلمة معنى بلا نقطتين.')]) === null, 'بلا نقطتين = لا معنى');
  check(extractQuotedMeaning([L('اب: معنى.')]) !== null, 'كلمة من حرفين تقبل');
  eq(extractQuotedMeaning([L('اب: معنى.')]).meaning, 'اب: معنى', 'كلمة من حرفين: المعنى (يبدأ بالرأس)');
  check(extractQuotedMeaning([L('ب: معنى.')]) === null, 'كلمة من حرف واحد تُرفض');
  check(extractQuotedMeaning([L('أ'.repeat(25) + ': معنى.')]) !== null, 'كلمة من 25 حرفًا تقبل');
  check(extractQuotedMeaning([L('أ'.repeat(26) + ': معنى.')]) === null, 'كلمة من 26 حرفًا تُرفض');
  check(extractQuotedMeaning([L('الجَهْدُ والجُهْدُ: الطاقة.')]) === null, 'كلمة فيها مسافة تُرفض');
  check(extractQuotedMeaning([L('قلب1: معنى.')]) === null, 'كلمة فيها رقم لاتيني تُرفض');
  // كلمة صحيحة من 25 حرفًا لكن مشكَّلة فتتجاوز النقطتان الحرف الـ40
  check(extractQuotedMeaning([L('أَ'.repeat(25) + ': معنى.')]) === null, 'نقطتان بعد الحرف الـ40 تُرفض ولو الكلمة صحيحة');
  check(extractQuotedMeaning([L('[قلب] القَلْب: الفؤاد.')]) === null, 'يبدأ بقوس معقوف: ليس نمط «كلمة:»');
}

// — unit cases: stop markers «،قال» / «قال:» (أقرب علامة وقف تفوز) —
{
  // «كدِّ» في الداتا شدة ثم كسرة (U+0651 ثم U+0650) — الترتيب مهم.
  eq(extractQuotedMeaning([L('الإباقُ: هرَبُ العبيد وذَهابهم من غير خوف ولا كد' + 'ّ' + 'ِ' + ' عمل ،قال:وهذا الحكم فيه أَن يُردّ.')]).meaning, 'الإباقُ: هرَبُ العبيد وذَهابهم من غير خوف ولا كد' + 'ّ' + 'ِ' + ' عمل', '«،قال» تنهي المعنى (جملة أبق من الداتا)');
  eq(extractQuotedMeaning([L('الكلمةُ: معنى أول ،قال: وهذا حكم.')]).meaning, 'الكلمةُ: معنى أول', '«،قال» تنهي المعنى');
  eq(extractQuotedMeaning([L('الكلمةُ: معنى أول قال: وهذا حكم.')]).meaning, 'الكلمةُ: معنى أول', '«قال:» بلا فاصلة قبلها تنهي المعنى');
  eq(extractQuotedMeaning([L('الكلمةُ: معنى أول ،قالَ: وهذا حكم.')]).meaning, 'الكلمةُ: معنى أول', '«،قالَ» المشكَّلة تطابق «،قال» (المطابقة بعد شيل التشكيل)');
  eq(extractQuotedMeaning([L('الكلمةُ: معنى أول قالَ: وهذا حكم.')]).meaning, 'الكلمةُ: معنى أول', '«قالَ:» المشكَّلة تطابق «قال:»');
  eq(extractQuotedMeaning([L('الكلمةُ: معنى أول. قال: وهذا حكم.')]).meaning, 'الكلمةُ: معنى أول', 'أقرب علامة وقف تفوز («.» قبل «قال:»)');
  check(extractQuotedMeaning([L('الكلمةُ: قال: وهذا حكم.')]) === null, 'معنى فارغ قبل «قال:» = لا معنى');
  check(extractQuotedMeaning([L('الكلمةُ: ،قال: وهذا حكم.')]) === null, 'معنى فارغ قبل «،قال» = لا معنى');
}

// — unit cases: forbidden —
for (const t of [
  'في أسماء الله تعالى: الصَّبُور تعالى وتقدَّس.',
  'في أَسماء الله تعالى: الصَّبُور تعالى وتقدَّس.',
  'من صفات الله عز وجل: العليم والعالم.',
  'من صِفات الله عز وجل: العليم والعالم.',
  'قال الشيخ أبو محمد بن بَرّي: الأَبَاءة لأَجَمة القصب.',
  'قال ابن بري: أَبِكَ الشيءُ يَأْبَك كثر.',
  '(قَلَبَه، يَقْلِبُهُ) ، قَلْباً: حوّله عن وجهه.',
  '{قَأَب الطَّعَامَ) ودأَبَه: أَكَلَه.',
]) {
  check(extractQuotedMeaning([L(t)]) === null, 'ممنوع: «' + t.slice(0, 24) + '…»');
}

// — unit cases: the 160-char cap —
{
  const long = extractQuotedMeaning([L('الكلمةُ: ' + 'أ'.repeat(200) + '.')]);
  eq(long && long.truncated, true, 'نص أطول من 160 يُقطع');
  eq(long && long.meaning.length, 161, 'المقطوع = 160 حرفًا + «…»');
  check(long && long.meaning.endsWith('…'), 'المقطوع ينتهي بـ«…»');
  checkSubstring(long, [L('الكلمةُ: ' + 'أ'.repeat(200) + '.')], 'المقطوع');
  // الحد 160 حرفًا على النص المعروض كله (الرأس «الكلمةُ: » = 9 أحرف
  // + المعنى) — فالنص الكامل 160 يعني معنى من 151 حرفًا.
  const exact = extractQuotedMeaning([L('الكلمةُ: ' + 'ب'.repeat(151) + '.')]);
  eq(exact && exact.truncated, false, 'نص 160 حرفًا بالضبط لا يُقطع');
  eq(exact && exact.meaning.length, 160, 'نص 160 حرفًا بلا «…»');
  const under = extractQuotedMeaning([L('الكلمةُ: ' + 'ج'.repeat(150) + '.')]);
  eq(under && under.truncated, false, 'نص 159 حرفًا لا يُقطع');
}

// — unit cases: English lexicon excluded, strict first-quote reading —
{
  const q = extractQuotedMeaning([
    EN('قلب1 قَلَبَهُ, (S, A, Mgh, O, Msb, K,) aor. ـِ (Msb, K.) inf. n. قَلْبٌ, (Msb,) He altered.'),
    L('القَلْبُ: تَحْويلُ الشيءِ عن وجهه.'),
  ]);
  eq(q && q.meaning, 'القَلْبُ: تَحْويلُ الشيءِ عن وجهه', 'المعجم الإنجليزي يُتخطَّى ويُؤخذ أول مقتبس عربي');
  eq(q && q.excerptIndex, 1, 'فهرس المقتبس العربي بعد الإنجليزي');
  check(extractQuotedMeaning([
    L('(قَلَبَه: حوّله عن وجهه.'),
    L('القَلْبُ: تَحْويلُ الشيءِ عن وجهه.'),
  ]) === null, 'قراءة صارمة: أول مقتبس عربي فاشل = لا معنى ولو الثاني صالح');
  check(extractQuotedMeaning([]) === null, 'بلا مقتبسات = لا معنى');
  check(extractQuotedMeaning(null) === null, 'مدخل غير مصفوفة = لا معنى');
  check(extractQuotedMeaning([EN('see art. ولد.')]) === null, 'مقتبس إنجليزي فقط = لا معنى');
}

// — full-data pass over data/lexicons —
const meaningsData = loadMeaningsData();
const meaningsRoots = new Set(meaningsData.meanings.map((m) => m.root));
const rootsData = JSON.parse(readFileSync(join(ROOT, 'data', 'roots.json'), 'utf8'));
const rootByKey = new Map(rootsData.map((r) => [r.letters.join('-'), r]));
const verifiedRoots = new Set(rootsData.filter((r) => r.tier === 'verified').map((r) => r.letters.join('-')));
const lexFiles = readdirSync(join(ROOT, 'data', 'lexicons')).filter((f) => f !== 'index.json' && f.endsWith('.json'));

let totalRoots = 0;
let passing = 0;
let displayed = 0;
let cut = 0;
let substringFails = 0;
let englishBookSelected = 0;
const byRoot = new Map();
for (const f of lexFiles) {
  const entries = JSON.parse(readFileSync(join(ROOT, 'data', 'lexicons', f), 'utf8'));
  for (const e of entries) {
    totalRoots++;
    byRoot.set(e.root, e.excerpts || []);
    const q = extractQuotedMeaning(e.excerpts || []);
    if (!q) continue;
    passing++;
    if (q.book === 'المعجم العربي الإنجليزي') englishBookSelected++;
    if (q.truncated) cut++;
    const core = q.meaning.endsWith('…') ? q.meaning.slice(0, -1) : q.meaning;
    const text = firstArabicText(e.excerpts || []);
    if (text === null || !text.includes(core)) substringFails++;
    if (!meaningsRoots.has(e.root) && !verifiedRoots.has(e.root)) displayed++;
  }
}
eq(totalRoots, 9269, 'عدد الجذور ذات المعاجم');
eq(passing, 4265, 'عدد الجذور التي يجتاز أول مقتبس عربي فيها القاعدة');
eq(displayed, 127, 'عدد الجذور التي يُعرض لها معنى مقتبس (أساسي بلا معنى محرَّر)');
eq(cut, 177, 'عدد المعاني المقطوعة بـ«…»');
eq(substringFails, 0, 'كل معنى معروض جزء حرفي من مقتبسه (0 فشل)');
eq(englishBookSelected, 0, 'لا معنى مُختار من المعجم الإنجليزي');

// — the five report roots —
{
  const abq = extractQuotedMeaning(byRoot.get('أ-ب-ق'));
  // نص المعنى حرفيًا من الداتا — يبدأ بالرأس نفسه «الإباقُ:» وينتهي
  // عند «،قال» فلا يدخل «،قال:وهذا الحكم…». «كدِّ» هنا شدة ثم
  // كسرة (U+0651 ثم U+0650) كما في المقتبس؛ الترتيب مهم فلا يُكتب
  // بالتشكيل المعتاد.
  eq(abq && abq.meaning, 'الإباقُ: هرَبُ العبيد وذَهابهم من غير خوف ولا كد' + 'ّ' + 'ِ' + ' عمل', 'معنى أبق المقتبس');
  eq(abq && abq.book, 'لسان العرب لابن منظور', 'كتاب أبق');
  eq(abq && abq.meaning.length, 54, 'طول معنى أبق');
  eq(abq && abq.truncated, false, 'أبق غير مقطوع');
  check(abq && !abq.meaning.includes('قال'), 'أبق: لا «قال» في المعنى المعروض');
  check(meaningsRoots.has('أ-ب-ق'), 'أبق بمعنى موثق في meanings.json بعد التوسع');
  checkSubstring(abq, byRoot.get('أ-ب-ق'), 'أبق');

  const qlb = meaningsData.meanings.find((m) => m.root === 'ق-ل-ب');
  check(!!qlb, 'قلب له معنى محرَّر في meanings.json — يُعرض المحرَّر لا المقتبس');
  eq(qlb && qlb.summaryType, 'quoted', 'قلب ملخّص بالمعنى');
  eq(qlb && qlb.summary, 'القلب: الفؤاد، وقد يعبر به عن العقل؛ قال الفراء في قوله تعالى «إن في ذلك لذكرى لمن كان له قلب»: أي عقل. وقلب الشيء فانقلب: حوله ظهرا لبطن. والمنقلب: المكان والمصدر.', 'ملخّص قلب المحرَّر');
  const qlbQuote = extractQuotedMeaning(byRoot.get('ق-ل-ب'));
  eq(qlbQuote && qlbQuote.meaning, 'القَلْبُ: تَحْويلُ الشيءِ عن وجهه', 'مقتبس قلب موجود في الداتا لكنه لا يُعرض (المحرَّر أولى)');

  const jhd = meaningsData.meanings.find((m) => m.root === 'ج-ه-د');
  check(!!jhd, 'جهد له معنى محرَّر في meanings.json');
  eq(jhd && jhd.summary, 'الجهد هو الطاقة والوسع، وقيل المشقة والتعب من أمر شاق.', 'ملخّص جهد المحرَّر');
  check(extractQuotedMeaning(byRoot.get('ج-ه-د')) === null, 'مقتبس جهد الأول يفشل القاعدة أصلًا (كلمة فيها مسافة)');

  const sbr = meaningsData.meanings.find((m) => m.root === 'ص-ب-ر');
  check(!!sbr, 'صبر له معنى محرَّر في meanings.json');
  eq(sbr && sbr.summary, 'الصبر: حبس النفس عن الجزع؛ وصبر: حبس نفسه. والصابرون: الذين يحبسون أنفسهم على الطاعة. ومنه قوله تعالى «واصبر نفسك مع الذين يدعون ربهم».', 'ملخّص صبر المحرَّر');
  check(extractQuotedMeaning(byRoot.get('ص-ب-ر')) === null, 'مقتبس صبر الأول ممنوع («في أسماء الله»)');

  const alm = rootByKey.get('ع-ل-م');
  eq(alm && alm.tier, 'verified', 'علم جذر موثَّق (من العشرة)');
  eq(alm && alm.gloss, 'المعرفة والإدراك واليقين', 'معنى علم المحرَّر (gloss)');
  check(extractQuotedMeaning(byRoot.get('ع-ل-م')) === null, 'مقتبس علم الأول ممنوع («من صفات الله»)');
  check(!meaningsRoots.has('ع-ل-م'), 'علم بلا مدخل في meanings.json (موثَّق من العشرة)');
}

// — كتب and حكم: edited meanings unchanged —
{
  const ktb = rootByKey.get('ك-ت-ب');
  eq(ktb && ktb.gloss, 'الكتابة والتدوين والفرض', 'gloss كتب لم يتغيّر');
  eq(ktb && ktb.senses[0].text, 'كتب الشيء أي جمعه وضمّ بعضه إلى بعض', 'معنى كتب الأول لم يتغيّر');
  eq(ktb && ktb.senses[0].source, 'لسان العرب', 'مصدر معنى كتب لم يتغيّر');
  eq(ktb && ktb.senses[0].quote, 'كتب الشيء أي جمعه وضمّ بعضه إلى بعض', 'نقل كتب لم يتغيّر');
  eq(ktb && ktb.senses[0].quoteType, 'بالمعنى', 'نوع نقل كتب لم يتغيّر');
  const hkm = rootByKey.get('ح-ك-م');
  eq(hkm && hkm.gloss, 'الإتقان والقضاء والمنع من الفساد', 'gloss حكم لم يتغيّر');
  eq(hkm && hkm.senses[0].text, 'المنع والردع عن الفساد', 'معنى حكم الأول لم يتغيّر');
}

// — roots with no Arabic excerpt at all: no meaning —
for (const r of ['ب-ط-و', 'س-و-س-ن', 'س-ي-و', 'ظ-م-و', 'ف-ت-و']) {
  check(extractQuotedMeaning(byRoot.get(r)) === null, 'الجذر ' + r + ' بلا مقتبس عربي أصلًا = لا معنى');
}

// — wiring in index.html —
for (const [marker, label] of [
  ['id="quotedMeaningSection"', 'بلوك المعنى المقتبس'],
  ['id="quotedMeaningText"', 'عنصر نص المعنى المقتبس'],
  ['id="quotedMeaningBook"', 'عنصر اسم الكتاب'],
  ['id="quotedMeaningLink"', 'لينك «اقرأ النص كامل»'],
  ['مقتبس من', 'سطر «مقتبس من»'],
  ['اقرأ النص كامل', 'نص اللينك «اقرأ النص كامل»'],
  ["card.id = 'lexicon-card-' + i", 'معرّف بطاقة المعجم'],
  ['extractQuotedMeaning(found.excerpts)', 'استدعاء الاستخراج من المقتبسات المحمّلة'],
  ['renderQuotedMeaning', 'استدعاء العرض'],
  ['if (!hasEdited) quotedShown = renderQuotedMeaning', 'المحرَّر يمنع المقتبس'],
  ["document.getElementById('quotedMeaningSection').hidden = true", 'تصفير بلوك المقتبس عند فتح جذر'],
  ['scrollIntoView', 'اللينك يمرّر إلى البطاقة'],
]) {
  check(html.includes(marker), 'ربط الواجهة: ' + label + ' مفقود (' + marker + ')');
}
for (const f of ['sw.js', 'assets/sw.js']) {
  check(readFileSync(join(ROOT, f), 'utf8').includes('arumah-static-v136'), f + ' على v68 (Phase 19)');
}

console.log(`test-quoted-meanings: ${checks} checks, ${failures} failures`);
console.log(`counts: total=${totalRoots} passing=${passing} displayed=${displayed} cut=${cut} substringFails=${substringFails}`);
if (failures > 0) process.exit(1);
