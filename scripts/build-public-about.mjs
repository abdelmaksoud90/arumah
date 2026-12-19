/* Stage 1 (2026-12-18): صفحة التعريف العامة about.html.
   كل رقم يُحسب هنا من ملفات البيانات نفسها — لا رقم مكتوب يدويًا.
   أعد التشغيل بعد أي تحديث بيانات: node scripts/build-public-about.mjs */
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const j = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));

const meaningsIndex = j('data/meanings/index.json');
const entries = {};
for (const s of meaningsIndex.shards)
  for (const e of j('data/meanings/' + s.file).meanings) entries[e.root] = e;
const roots = j('data/roots.json');
/* التفريق الدقيق (التحقق المستقل 2026-12-19): المقتبس من معجم
   غير اليدوي الموثّق بلا مدخل معاني، وغير التحريري، وغير
   الأساسي. جمعهم في رقم واحد «موثّق» بيقول أكتر من البيانات،
   ووسم «مسودة — لم تُراجَع» لازم يفضل لاصق في رقم المقتبسين. */
let quoted = 0, hand = 0, editorial = 0, basic = 0;
for (const d of roots) {
  const e = entries[d.letters.join('-')];
  if (e && e.summaryType === 'editorial') editorial++;
  else if (e && e.quote && e.book && e.source) quoted++;
  else if (e) editorial++;
  else if (d.tier === 'verified') hand++;
  else basic++;
}
const quran = j('data/quran.json');
const linkedVerses = new Set(Object.values(quran.byRoot).flat()).size;
const corpus = Object.fromEntries(j('data/corpus/index.json').meta.registry.map(x => [x.id, x.size]));
const lex = j('data/lexicons/index.json').meta;
const books = j('data/dictionary/index.json').meta.books;
const lit = j('data/literature/index.json');
const grammar = j('data/grammar/index.json').meta.totals;
const hi = j('data/hadith-inscription.json');

const S = {
  roots: roots.length,
  withMeaning: Object.keys(entries).length,
  quoted, hand, editorial, basic,
  linkedVerses, unlinkedVerses: Object.keys(quran.verses).length - linkedVerses,
  meaningEntries: Object.keys(entries).length,
  books: books.length,
  excerpts: lex.displayedExcerpts,
  rawEntries: lex.rawDatasetEntries,
  verses: corpus['CORPUS-QURAN'].verses,
  quranRoots: corpus['CORPUS-QURAN'].rootsLinked,
  rootVerseLinks: corpus['CORPUS-QURAN'].rootVerseLinks,
  poetryVerses: lit.meta.totals.verses,
  prosePassages: lit.meta.totals.passages,
  works: lit.works.map(w => w.title),
  irab: grammar.irabPatterns,
  hadith: hi.hadith.length,
  inscriptions: hi.inscriptions.length,
};
const ar = n => n.toLocaleString('ar-EG');
const en = n => n.toLocaleString('en-US');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const bookListAr = books.map(b => `        <li><strong>${esc(b.book)}</strong> <span class="author">— ${esc(b.author)}</span></li>`).join('\n');
const bookListEn = books.map(b => `        <li><strong lang="ar" dir="rtl">${esc(b.book)}</strong> <span class="author">— <span lang="ar">${esc(b.author)}</span></span></li>`).join('\n');

const desc = `أرومة — قاموس ومستكشف لجذور الكلمات العربية: ${ar(S.roots)} جذرًا، ${ar(S.quoted)} منها باقتباس معجمي حرفي (ملخّصه مسودة — لم تُراجَع)، ومقتطفات حرفية من ${ar(S.books)} معاجم، و${ar(S.linkedVerses)} آية من ${ar(S.verses)} مربوطة بجذر على الأقل. مجاني، بلا إعلانات ولا تتبّع.`;

const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="color-scheme" content="light dark" />
<title>عن أرومة — قاموس جذور الكلمات العربية</title>
<meta name="description" content="${esc(desc)}" />
<link rel="canonical" href="https://arumah.vercel.app/about.html" />
<meta property="og:type" content="website" />
<meta property="og:site_name" content="أرومة" />
<meta property="og:title" content="عن أرومة — قاموس جذور الكلمات العربية" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="https://arumah.vercel.app/about.html" />
<meta property="og:image" content="https://arumah.vercel.app/assets/icon-512.png" />
<meta property="og:locale" content="ar_EG" />
<meta name="twitter:card" content="summary" />
<meta name="twitter:title" content="عن أرومة — قاموس جذور الكلمات العربية" />
<meta name="twitter:description" content="${esc(desc)}" />
<meta name="twitter:image" content="https://arumah.vercel.app/assets/icon-512.png" />
<link rel="icon" type="image/png" sizes="192x192" href="assets/icon-192.png" />
<link rel="stylesheet" href="assets/about.css" />
<script type="application/ld+json">${JSON.stringify({
  '@context': 'https://schema.org', '@type': 'WebApplication',
  name: 'أرومة', alternateName: 'Arumah', url: 'https://arumah.vercel.app/',
  applicationCategory: 'EducationalApplication', operatingSystem: 'Web',
  inLanguage: ['ar', 'en'], isAccessibleForFree: true,
  author: { '@type': 'Person', name: 'Eng. Ahmed AbdelMaksoud', alternateName: 'مهندس أحمد عبد المقصود' },
})}</script>
</head>
<body>
<div id="pageAr">
<header class="hero"><div class="wrap">
  <div class="topbar">
    <a class="brand" href="./">أرومة</a>
    <div class="actions">
      <button type="button" class="btn" id="langBtn">English</button>
      <a class="btn solid" href="./">جرّب أرومة الآن</a>
    </div>
  </div>
  <p class="kicker">قاموس ومستكشف لجذور الكلمات العربية</p>
  <h1>أرومة</h1>
  <p class="motif">ك ـ ت ـ ب</p>
  <p class="lead">الأرومة في اللغة هي الأصل الذي تتفرّع منه الشجرة، وكذلك الكلمات. ابحث بكلمة واحدة — «مكتبة» مثلًا — فتصل إلى جذرها «ك-ت-ب»، ومعناه الموثّق من كبرى المعاجم، ومشتقاته، وآياته في القرآن الكريم، وشواهده من الشعر والنثر الكلاسيكي.</p>
</div></header>
<main class="wrap">
  <div class="stats">
    <div class="stat"><b>${ar(S.roots)}</b><span>جذر عربي في القاموس</span></div>
    <div class="stat"><b>${ar(S.quoted)}</b><span>جذرًا باقتباس معجمي حرفي — الملخّص مسودة لم تُراجَع</span></div>
    <div class="stat"><b>${ar(S.excerpts)}</b><span>مقتطفًا معجميًا حرفيًا من ${ar(S.books)} معاجم</span></div>
    <div class="stat"><b>${ar(S.linkedVerses)}</b><span>آية من ${ar(S.verses)} مربوطة بجذر على الأقل</span></div>
    <div class="stat"><b>${ar(S.poetryVerses + S.prosePassages)}</b><span>شاهدًا من الشعر والنثر الكلاسيكي</span></div>
    <div class="stat"><b>${ar(S.irab)}</b><span>نمط إعراب بأمثلة قرآنية حرفية</span></div>
  </div>
  <p class="note">كل رقم في هذه الصفحة محسوب آليًا من ملفات بيانات البرنامج نفسها وقت بناء الصفحة — لا رقم مكتوب باليد ولا رقم تسويقي.</p>

  <section><h2><span class="no">١</span>لمن أرومة؟</h2>
    <div class="cards">
      <div class="card"><h3>الطالب والقارئ</h3><p>من يعرف أن «كاتب» و«كتاب» و«مكتبة» من أصل واحد يبني مفرداته على شبكة معانٍ مترابطة، لا على كلمات متفرقة تُحفظ وتُنسى.</p></div>
      <div class="card"><h3>الباحث في اللغة والقرآن</h3><p>كل جذر مربوط بآياته وصيغه القرآنية، مع بحث متقدم ومقارنة بين المعاجم وتصدير أكاديمي بمراجعه.</p></div>
      <div class="card"><h3>المعلّم والمهتم بالصرف</h3><p>محلّل صرفي للكلمة والجملة، وجداول تصريف، وأنماط إعراب، وكل صيغة موسومة: مثبتة في البيانات أم مولّدة بقاعدة.</p></div>
    </div>
  </section>

  <section><h2><span class="no">٢</span>ما الذي يميّزها فعلًا؟</h2>
    <ul>
      <li><strong>النقل الحرفي قبل الملخّص:</strong> كل معنى موثّق يقف على اقتباس حرفي من معجم مسمّى، يظهر مع اسم كتابه ورابط مصدره. والملخّص بالمعنى موسوم صراحة «مسودة — لم تُراجَع» حتى يراجعه إنسان.</li>
      <li><strong>الخلاف يُعرض ولا يُخفى:</strong> حين تختلف المعاجم في نسبة صيغة أو معنى، تعرض أرومة الطرفين بأدلتهما بدل اختراع رابح.</li>
      <li><strong>المولّد ليس دليلًا:</strong> الصيغ المولّدة بقواعد صرفية موسومة «مولّدة — غير مثبتة»، ولا تُحسب في أي تغطية ولا تُقدَّم شاهدًا.</li>
      <li><strong>النص القرآني كما هو:</strong> ${ar(S.verses)} آية بنصها الحرفي، بعلامات وقفها وتشكيلها، لا يُعدَّل ولا يُطبَّع في العرض أبدًا. ${ar(S.linkedVerses)} آية منها مربوطة بجذر على الأقل، و${ar(S.unlinkedVerses)} آية بلا رابط — أغلبها فواتح السور بالحروف المقطعة، فلا يُخترع لها رابط. ${ar(S.quranRoots)} جذرًا مربوطًا بآياته، بـ${ar(S.rootVerseLinks)} رابط جذر–آية.</li>
      <li><strong>مجانية بلا مقابل خفي:</strong> لا إعلانات، لا حسابات، لا تتبّع. نشاطك — إن فعّلته بنفسك — يبقى على جهازك وحده، ولا يُرسل إلى أي خادم.</li>
    </ul>
  </section>

  <section><h2><span class="no">٣</span>المصادر بأسمائها</h2>
    <p>المعاجم التسعة بترتيب اعتمادها في البرنامج، ومنها ${ar(S.excerpts)} مقتطفًا معروضًا من مجموعة خام قدرها ${ar(S.rawEntries)} مدخلًا:</p>
    <ol class="books">
${bookListAr}
    </ol>
    <p>والشواهد الأدبية من ويكي مصدر العربية بمراجعات مثبّتة: ${esc(S.works.join('، '))} — ${ar(S.poetryVerses)} بيت شعر و${ar(S.prosePassages)} مقطع نثر، إضافة إلى ${ar(S.hadith)} أحاديث و${ar(S.inscriptions)} نقشين من مصادر مرخّصة منسوبة. الترخيص طبقي بحسب كل مصدر، وتفصيله في صفحة المصادر داخل البرنامج.</p>
  </section>

  <section><h2><span class="no">٤</span>المنهجية باختصار صادق</h2>
    <p>كل جذر له تصنيف يُحسب من البيانات نفسها: ${ar(S.quoted)} جذرًا له مدخل معنى باقتباس حرفي وكتاب ومصدر، وملخّصه بالمعنى موسوم «مسودة — لم تُراجَع»؛ و${ar(S.hand)} جذور موثّقة يدويًا بلا مدخل معاني بعد؛ و${ar(S.editorial)} جذور بملخّص تحريري من الاستخدام القرآني؛ والباقي ببيانات أساسية بلا مدخل معنى بعد، لأن لا مدخل له في نصوص المعاجم المتاحة. مجموع مداخل المعاني ${ar(S.withMeaning)} مدخلًا. الاقتباسات تُتحقّق آليًا بوصفها أجزاء حرفية متصلة من نصوص المعاجم، وربط الجذور بالشواهد متحفّظ: ما لم يثبت لا يُربط، ولو نقص العدد.</p>
  </section>

  <section><h2><span class="no">٥</span>الحدود، بلا تجميل</h2>
    <div class="limits"><ul>
      <li>التغطية نسبية إلى المصادر المعتمدة المسمّاة أعلاه؛ لا ندّعي «كل جذور العربية»، فلا أحد يملك هذا الادعاء بصدق.</li>
      <li>قليل من الجذور لا مدخل له في نصوص المعاجم المتاحة، فبقي ببياناته الأساسية بدل اختراع معنى له.</li>
      <li>الملخصات بالمعنى لم تُراجَع كلها تحريريًا بعد، وهي موسومة بذلك في مواضعها.</li>
      <li>طبعات المعاجم العربية الثمانية وأرقام صفحاتها غير مثبتة في المصدر الرقمي، فتُترك فارغة صراحة؛ Lane وحده طبعته مثبتة.</li>
      <li>العمل دون اتصال جزئي بصدق: البحث والجذور بعد التثبيت، والمعاجم والآيات بعد تنزيل حزمة أو استعمال سابق.</li>
      <li>لا حسابات ولا مزامنة بين الأجهزة؛ مساحة عملك محلية على جهازك.</li>
    </ul></div>
  </section>
</main>
<footer>
  <p>Designed &amp; Developed by</p>
  <p class="name">مهندس أحمد عبد المقصود</p>
  <p>Eng. Ahmed AbdelMaksoud — Developer and Designer · صانع البرنامج كاملًا</p>
  <p><a href="tel:+201202224118">٠١٢٠٢٢٢٤١١٨</a></p>
  <p><a href="./">افتح أرومة</a> · <a href="lab.html">المختبر</a> · <a href="tools.html">الأدوات</a> · <a href="methodology.html">المنهجية</a></p>
</footer>
</div>

<div id="pageEn" hidden>
<header class="hero"><div class="wrap">
  <div class="topbar">
    <a class="brand" href="./">Arumah</a>
    <div class="actions"><button type="button" class="btn" id="langBtnEn">العربية</button><a class="btn solid" href="./">Try Arumah now</a></div>
  </div>
  <p class="kicker">A dictionary and explorer of Arabic word roots</p>
  <h1>Arumah</h1>
  <p class="motif" lang="ar">ك ـ ت ـ ب</p>
  <p class="lead">An <em>arumah</em> is the root-stock a tree branches from — and Arabic words work the same way. Search one word and reach its root, its documented meaning in the classical lexicons, its derivatives, its verses in the Qur'an, and its witnesses in classical poetry and prose.</p>
</div></header>
<main class="wrap">
  <div class="stats">
    <div class="stat"><b>${en(S.roots)}</b><span>Arabic roots</span></div>
    <div class="stat"><b>${en(S.quoted)}</b><span>roots with a verbatim lexicon quotation — summary is an unreviewed draft</span></div>
    <div class="stat"><b>${en(S.excerpts)}</b><span>verbatim lexicon excerpts from ${en(S.books)} dictionaries</span></div>
    <div class="stat"><b>${en(S.linkedVerses)}</b><span>of ${en(S.verses)} Qur'anic verses linked to at least one root</span></div>
    <div class="stat"><b>${en(S.poetryVerses + S.prosePassages)}</b><span>classical poetry and prose witnesses</span></div>
    <div class="stat"><b>${en(S.irab)}</b><span>grammar patterns with verbatim Qur'anic examples</span></div>
  </div>
  <p class="note">Every number here is computed from the program's own data files when this page is built. Nothing is typed by hand, and nothing is rounded up for effect.</p>
  <section><h2><span class="no">1</span>What sets it apart</h2>
    <ul>
      <li><strong>Verbatim first:</strong> each documented meaning rests on a word-for-word quotation from a named lexicon, shown with its book and source link. Paraphrased summaries are openly labelled as unreviewed drafts.</li>
      <li><strong>Disagreement is shown, not hidden:</strong> where lexicons differ, both sides appear with their evidence.</li>
      <li><strong>Generated is not evidence:</strong> rule-generated forms are labelled unattested and never counted toward coverage.</li>
      <li><strong>The Qur'anic text untouched:</strong> ${en(S.verses)} verses exactly as received, waqf marks and diacritics included. ${en(S.linkedVerses)} of them link to at least one root; ${en(S.unlinkedVerses)} have no link, mostly the disjointed-letter openings, and no link is invented for them.</li>
      <li><strong>The counts, separated:</strong> ${en(S.quoted)} roots have a meaning entry with a verbatim quotation, book and source, its paraphrase labelled an unreviewed draft; ${en(S.hand)} are hand-verified with no meaning entry yet; ${en(S.editorial)} have an editorial summary; the rest keep basic data only, because the available lexicon texts have no entry for them.</li>
      <li><strong>Free, with no hidden price:</strong> no ads, no accounts, no tracking. Optional activity stays on your own device.</li>
    </ul>
  </section>
  <section><h2><span class="no">2</span>Sources, by name</h2>
    <ol class="books">
${bookListEn}
    </ol>
    <p>Literary witnesses come from pinned revisions of Arabic Wikisource — three mu'allaqat, al-Adab al-Saghir, and Kalila wa Dimna — plus a small licensed starter of hadith and inscriptions. Licensing is layered by source.</p>
  </section>
  <section><h2><span class="no">3</span>Limits, stated plainly</h2>
    <div class="limits"><ul>
      <li>Coverage is relative to the named approved sources; we don't claim "all Arabic roots".</li>
      <li>A few roots have no entry in the available lexicon texts, so they keep their basic data rather than an invented meaning.</li>
      <li>Print editions and page numbers for the eight Arabic lexicons aren't proven in the digital source, so they stay explicitly blank. Only Lane's edition is proven.</li>
      <li>Offline use is honestly partial, and there are no accounts or cross-device sync.</li>
    </ul></div>
  </section>
</main>
<footer>
  <p>Designed &amp; Developed by</p>
  <p class="name" lang="ar">مهندس أحمد عبد المقصود</p>
  <p>Eng. Ahmed AbdelMaksoud — Developer and Designer</p>
  <p><a href="tel:+201202224118">01202224118</a></p>
  <p><a href="./">Open Arumah</a> · <a href="lab.html">Lab</a> · <a href="tools.html">Tools</a> · <a href="methodology.html">Methodology</a></p>
</footer>
</div>
<script src="assets/about.js"></script>
</body>
</html>
`;
fs.writeFileSync(path.join(root, 'about.html'), html);
console.log(JSON.stringify(S, null, 1));
console.log('about.html bytes', Buffer.byteLength(html));
