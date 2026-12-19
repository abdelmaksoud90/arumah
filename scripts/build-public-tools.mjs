/* Stage 4 (2026-12-19): tools.html. الأرقام من البيانات، وحدود كل
   أداة مكتوبة عليها؛ اختبارات الدقة في arumah-gates/stage4-accuracy.json */
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const j = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const roots = j('data/roots.json');
const sound = roots.filter(r => r.letters.length === 3 && new Set(r.letters).size === 3 && !r.letters.some(c => 'ويأؤئءآ'.includes(c))).length;
const diac = j('data/diacritization/index.json').meta.inventory;
const cmp = j('data/comparison/index.json').meta;
const ar = n => n.toLocaleString('ar-EG');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const desc = `أدوات أرومة: تصريف كامل لـ${ar(sound)} جذرًا ثلاثيًا سالمًا، وتشكيل مسجّل من ${ar(diac.keys)} مفتاحًا بلا اختراع، وتحليل نصوص كبيرة، ومقارنة تسعة معاجم لـ${ar(cmp.rootsCompared)} جذرًا.`;
const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="color-scheme" content="light dark" />
<title>أدوات أرومة — تصريف وتشكيل ونصوص كبيرة ومقارنة معاجم</title>
<meta name="description" content="${esc(desc)}" />
<link rel="canonical" href="https://arumah.vercel.app/tools.html" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="أرومة" />
<meta property="og:title" content="أدوات أرومة" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="https://arumah.vercel.app/tools.html" />
<meta property="og:image" content="https://arumah.vercel.app/assets/icon-512.png" />
<meta property="og:locale" content="ar_EG" />
<meta name="twitter:card" content="summary" />
<link rel="icon" type="image/png" sizes="192x192" href="assets/icon-192.png" />
<link rel="stylesheet" href="assets/about.css" />
<link rel="stylesheet" href="assets/stages.css" />
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'WebApplication', name: 'أدوات أرومة', url: 'https://arumah.vercel.app/tools.html', applicationCategory: 'EducationalApplication', inLanguage: ['ar', 'en'], isAccessibleForFree: true, author: { '@type': 'Person', name: 'Eng. Ahmed AbdelMaksoud', alternateName: 'مهندس أحمد عبد المقصود' } })}</script>
</head>
<body>
<header class="hero"><div class="wrap">
  <div class="topbar"><a class="brand" href="./">أرومة</a>
    <div class="actions"><button type="button" class="btn" id="langBtn">English</button><a class="btn solid" href="lab.html" data-i18n="lab">المختبر</a></div></div>
  <p class="kicker" data-i18n="kicker">أدوات تعمل على جهازك، وحدودها مكتوبة عليها</p>
  <h1 data-i18n="title">أدوات أرومة</h1>
  <p class="motif">ك ـ ت ـ ب</p>
  <p class="lead" data-i18n="lead">تصريف، وتشكيل مسجّل، وتحليل نصوص كبيرة، ومقارنة معاجم.</p>
  <nav class="navlinks"><a href="about.html" data-i18n="about">تعريف بأرومة</a><a href="lab.html" data-i18n="lab">المختبر</a><a href="methodology.html" data-i18n="method">المنهجية والدقة</a></nav>
</div></header>
<main class="wrap">
  <div class="tabs" role="tablist">
    <button type="button" id="tabConj" role="tab" aria-selected="true" data-i18n="conj">التصريف</button>
    <button type="button" id="tabDiac" role="tab" aria-selected="false" data-i18n="diac">التشكيل المسجّل</button>
    <button type="button" id="tabText" role="tab" aria-selected="false" data-i18n="text">النصوص الكبيرة</button>
    <button type="button" id="tabCompare" role="tab" aria-selected="false" data-i18n="compare">مقارنة المعاجم</button>
  </div>
  <section id="paneConj">
    <div class="panel"><p data-i18n="conjNote">التصريف الكامل هنا للجذر الثلاثي السالم.</p>
      <p class="note">${ar(sound)} جذرًا ثلاثيًا سالمًا في البيانات، وكل خلية مولّدة موسومة «مولّدة — غير مثبتة».</p>
      <label for="conjInput" data-i18n="rootInput">جذر أو كلمة</label>
      <input type="text" id="conjInput" lang="ar" dir="rtl" />
      <div class="row"><button type="button" class="btn dark solid" id="conjGo" data-i18n="go">اعرض</button></div>
      <div class="chips">
        <button type="button" class="chip" data-fill="conjInput|كتب">كتب</button>
        <button type="button" class="chip" data-fill="conjInput|مكتبة">مكتبة</button>
        <button type="button" class="chip" data-fill="conjInput|قال">قال</button>
        <button type="button" class="chip" data-fill="conjInput|يبكون">يبكون</button>
      </div></div>
    <div id="conjOut" aria-live="polite"></div>
    <h2 data-i18n="paradigms">نماذج الطبقات التسع المسجّلة</h2>
    <div id="paradigms"></div>
  </section>
  <section id="paneDiac" hidden>
    <div class="panel"><p data-i18n="diacNote">لا نخترع تشكيلًا.</p>
      <p class="note">${ar(diac.keys)} مفتاحًا و${ar(diac.candidates)} صيغة مسجّلة في البيانات.</p>
      <label for="diacInput" data-i18n="diacInput">نص عربي بلا تشكيل</label>
      <textarea id="diacInput" lang="ar" dir="rtl"></textarea>
      <div class="row"><button type="button" class="btn dark solid" id="diacGo" data-i18n="go">اعرض</button></div>
      <div class="chips"><button type="button" class="chip" data-fill="diacInput|كاتب كتاب علم كمبيوتر">كاتب كتاب علم كمبيوتر</button></div></div>
    <div id="diacOut" aria-live="polite"></div>
  </section>
  <section id="paneText" hidden>
    <div class="panel"><p data-i18n="textNote">الصق نصًا كبيرًا.</p>
      <label for="textInput" data-i18n="textInput">النص</label>
      <textarea id="textInput" lang="ar" dir="rtl"></textarea>
      <div class="row"><button type="button" class="btn dark solid" id="textGo" data-i18n="analyze">حلّل النص</button>
        <button type="button" class="btn dark" id="textCsv" data-i18n="csv" disabled>نزّل CSV</button>
        <input type="file" id="textFile" accept=".txt,text/plain" /></div>
      <p class="status" id="textStatus" role="status"></p></div>
    <div id="textOut"></div>
  </section>
  <section id="paneCompare" hidden>
    <div class="panel"><p data-i18n="compareNote">أين يرد الجذر في المعاجم التسعة.</p>
      <p class="note">${ar(cmp.rootsCompared)} جذرًا قورنت معاجمه في البيانات.</p>
      <label for="compareInput" data-i18n="rootInput">جذر أو كلمة</label>
      <input type="text" id="compareInput" lang="ar" dir="rtl" />
      <div class="row"><button type="button" class="btn dark solid" id="compareGo" data-i18n="go">اعرض</button></div>
      <div class="chips">
        <button type="button" class="chip" data-fill="compareInput|كتب">كتب</button>
        <button type="button" class="chip" data-fill="compareInput|علم">علم</button>
        <button type="button" class="chip" data-fill="compareInput|سأل">سأل</button>
      </div></div>
    <div id="compareOut" aria-live="polite"></div>
  </section>
</main>
<footer><p>Designed &amp; Developed by</p><p class="name">مهندس أحمد عبد المقصود</p>
  <p>Eng. Ahmed AbdelMaksoud — Developer and Designer · صانع البرنامج كاملًا</p>
  <p><a href="tel:+201202224118">01202224118</a></p></footer>
<script src="assets/analyzer-core.js"></script>
<script src="assets/public-core.js"></script>
<script src="assets/tools.js"></script>
</body>
</html>
`;
fs.writeFileSync(path.join(root, 'tools.html'), html);
console.log(JSON.stringify({ sound, diacKeys: diac.keys, diacCandidates: diac.candidates, compared: cmp.rootsCompared, bytes: Buffer.byteLength(html) }));
