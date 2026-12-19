/* Stage 2 (2026-12-19): المختبر العام lab.html.
   محرك التحليل لا يُنسخ يدويًا: يُستخرج هنا حرفيًا من index.html بين
   ANALYZER-START/END إلى assets/analyzer-core.js، فالمصدر واحد دائمًا،
   والاختبار يتحقق من تطابق المقطع بايت ببايت. الأمثلة الجاهزة تُشغَّل
   على المحرك نفسه وقت البناء، ولا يدخل مثال لا ينتج ما تدّعيه تسميته. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm'; import crypto from 'node:crypto';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const j = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
const m = html.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//);
if (!m) throw new Error('analyzer markers missing');
const core = '/* مولّد آليًا بـscripts/build-public-lab.mjs: نواة محلّل أرومة حرفيًا\n   من index.html بين ANALYZER-START/END — لا تحرّره يدويًا أبدًا. */\n/* ANALYZER-START */' + m[1] + '/* ANALYZER-END */\n';
fs.writeFileSync(path.join(root, 'assets/analyzer-core.js'), core);

const ctx = { console }; vm.createContext(ctx); vm.runInContext(m[1], ctx);
const roots = j('data/roots.json');
const ri = ctx.analyzerBuildRootIndex(roots);
const an = t => ctx.analyzeText(t, j('data/word-index.json'), ri, j('data/analyzer-lemmas.json'));
const examples = [
  { text: 'مكتبتي فيها كتاب ومكتوب وكاتب', check: r => r.roots.length === 1 && r.roots[0].root === 'ك-ت-ب', claim: 'أربع كلمات من جذر واحد' },
  { text: 'استخرج الباحثون معاني الكلمات من المعاجم القديمة', check: r => r.analyses.filter(a => a.root).length >= 5, claim: 'جملة كاملة' },
  { text: 'يبكون', check: r => r.analyses[0].root === 'ب-ك-و', claim: 'خلاف معروض بطرفيه' },
  { text: 'منا منّا', check: r => r.analyses.every(a => a.root === 'م-ن-ن'), claim: 'الشدة لا تضلّل' },
  { text: 'سأل الطالب معلمه', check: r => r.analyses.some(a => a.root === 'س-أ-ل'), claim: 'همزة أصلية' },
  { text: 'كمبيوتر', check: r => !r.analyses[0].root, claim: 'المجهول يبقى مجهولًا' },
];
const verified = examples.map(e => {
  const r = an(e.text);
  if (!e.check(r)) throw new Error('example failed its claim: ' + e.text);
  return { text: e.text, claim: e.claim, roots: r.analyses.map(a => a.root || a.kind) };
});
const ar = n => n.toLocaleString('ar-EG');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/"/g, '&quot;');
const desc = `مختبر أرومة: حلّل أي كلمة أو جملة عربية فورًا بلا تسجيل — الجذر والوزن والتقطيع والمعنى الموثّق ومقتطفات المعاجم، من قاموس فيه ${ar(roots.length)} جذرًا. المجهول يبقى مجهولًا، ولا يُرسل نصك إلى أي خادم.`;
const page = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="color-scheme" content="light dark" />
<title>مختبر أرومة — حلّل كلمة أو جملة عربية فورًا</title>
<meta name="description" content="${esc(desc)}" />
<link rel="canonical" href="https://arumah.vercel.app/lab.html" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="أرومة" />
<meta property="og:title" content="مختبر أرومة — تحليل جذور عربية مباشر" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="https://arumah.vercel.app/lab.html" />
<meta property="og:image" content="https://arumah.vercel.app/assets/icon-512.png" />
<meta property="og:locale" content="ar_EG" />
<meta name="twitter:card" content="summary" />
<link rel="icon" type="image/png" sizes="192x192" href="assets/icon-192.png" />
<link rel="stylesheet" href="assets/about.css" />
<link rel="stylesheet" href="assets/stages.css" />
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'مختبر أرومة', url: 'https://arumah.vercel.app/lab.html', applicationCategory: 'EducationalApplication', inLanguage: ['ar', 'en'], isAccessibleForFree: true, author: { '@type': 'Person', name: 'Eng. Ahmed AbdelMaksoud', alternateName: 'مهندس أحمد عبد المقصود' } })}</script>
</head>
<body>
<header class="hero"><div class="wrap">
  <div class="topbar"><a class="brand" href="./">أرومة</a>
    <div class="actions"><button type="button" class="btn" id="langBtn">English</button>
    <a class="btn solid" href="./" data-i18n="tryApp">افتح أرومة كاملة</a></div></div>
  <p class="kicker" data-i18n="kicker">تجربة مباشرة، بلا تسجيل وبلا حساب</p>
  <h1 data-i18n="title">مختبر أرومة</h1>
  <p class="motif">ك ـ ت ـ ب</p>
  <p class="lead" data-i18n="lead">الصق كلمة أو جملة عربية، فيستخرج المحلّل نفسه الذي يعمل داخل أرومة جذر كل كلمة ووزنها وتقطيعها، ثم يعرض المعنى الموثّق ومقتطفات المعاجم.</p>
  <nav class="navlinks"><a href="about.html" data-i18n="about">تعريف بأرومة</a>${fs.existsSync(path.join(root,'methodology.html'))?'<a href="methodology.html" data-i18n="method">المنهجية والدقة</a>':''}${fs.existsSync(path.join(root,'tools.html'))?'<a href="tools.html" data-i18n="tools">الأدوات</a>':''}</nav>
</div></header>
<main class="wrap">
  <div class="panel">
    <label for="labInput" data-i18n="input">الكلمة أو الجملة</label>
    <textarea id="labInput" data-i18n-ph="ph" placeholder="مثال: مكتبتي فيها كتاب ومكتوب وكاتب" lang="ar" dir="rtl"></textarea>
    <div class="row">
      <button type="button" class="btn dark solid" id="labGo" data-i18n="analyze">حلّل الآن</button>
      <button type="button" class="btn dark" id="labShare" data-i18n="share">انسخ رابط هذه التجربة</button>
      <button type="button" class="btn dark" id="labClear" data-i18n="clear">امسح</button>
    </div>
    <p class="meta" data-i18n="examples">أمثلة جاهزة — اضغط أي مثال:</p>
    <div class="chips">
${verified.map(e => `      <button type="button" class="chip" data-example="${esc(e.text)}" title="${esc(e.claim)}">${esc(e.text)}</button>`).join('\n')}
    </div>
    <p class="status" id="labStatus" role="status"></p>
  </div>
  <div id="labOut" aria-live="polite"></div>
  <section><h2 data-i18n="how">كيف يقرأ المحلّل؟</h2>
    <p data-i18n="howText">يبدأ من فهرس كلمات مسجّل في البيانات، فإن لم يجد الكلمة جرّب قواعد صرفية معلنة على جذور مسجّلة فقط.</p>
    <p class="note">كل مثال في هذه الصفحة شُغِّل على المحلّل نفسه وقت بناء الصفحة، ولا يدخل مثال لا ينتج ما تدّعيه تسميته. الرابط المشترك يحمل النص في عنوانه فقط، فلا يحتاج خادمًا ولا حسابًا.</p>
  </section>
</main>
<footer>
  <p>Designed &amp; Developed by</p>
  <p class="name">مهندس أحمد عبد المقصود</p>
  <p>Eng. Ahmed AbdelMaksoud — Developer and Designer · صانع البرنامج كاملًا</p>
  <p><a href="tel:+201202224118">01202224118</a></p>
</footer>
<script src="assets/analyzer-core.js"></script>
<script src="assets/public-core.js"></script>
<script src="assets/lab.js"></script>
</body>
</html>
`;
fs.writeFileSync(path.join(root, 'lab.html'), page);
console.log(JSON.stringify({ analyzerSha: crypto.createHash('sha256').update(m[1]).digest('hex'), analyzerBytes: Buffer.byteLength(m[1]), labBytes: Buffer.byteLength(page), verified }, null, 1));
