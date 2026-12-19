/* Stage 3 (2026-12-19): المنهجية والدقة methodology.html.
   كل رقم محسوب من البيانات، وادعاء «حرفي» يُعاد إثباته هنا فعلًا:
   كل اقتباس معنى يُفحص بوصفه جزءًا حرفيًا متصلًا من مقتطف معروض
   أو من النص المعجمي الكامل. الداخلي لا يخرج: لا نسب اكتمال ولا
   درجات جودة ولا قوائم فجوات ولا عدد متبقٍ ولا إصدارات ولا API. */
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const j = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const roots = j('data/roots.json');
const entries = {};
for (const s of j('data/meanings/index.json').shards)
  for (const e of j('data/meanings/' + s.file).meanings) entries[e.root] = e;
/* المقتبس غير اليدوي غير التحريري غير الأساسي — جمعهم في
   «موثّق باقتباس» كان بيقول أكتر من البيانات، لأن اليدويين
   ما لهمش مدخل معاني أصلًا (التحقق المستقل 2026-12-19). */
let quoted = 0, hand = 0, editorial = 0, basic = 0;
for (const d of roots) {
  const e = entries[d.letters.join('-')];
  if (e && e.summaryType === 'editorial') editorial++;
  else if (e && e.quote && e.book && e.source) quoted++;
  else if (e) editorial++;
  else if (d.tier === 'verified') hand++;
  else basic++;
}
const lexBy = {};
for (const f of fs.readdirSync(path.join(root, 'data/lexicons')).filter(f => f !== 'index.json'))
  for (const e of j('data/lexicons/' + f)) lexBy[e.root] = e.excerpts;
const quotes = Object.values(entries).filter(e => e.quote);
let inShown = 0; const deeper = [];
for (const e of quotes) {
  const q = e.quote.replace(/…$/, '');
  if ((lexBy[e.root] || []).some(x => x.text.includes(q))) inShown++; else deeper.push({ q, e });
}
/* الاقتباس العميق لازم يتلقى في مدخل رابطه هو مصدر المدخل
   وكتابه هو كتابه — مش في أي مدخل خام في المجموعة كلها.
   الفحص الأوسع كان ممكن يعدّي اقتباسًا منسوبًا لغير كتابه. */
const rawBy = {};
for (const e of j('data/raw/arabic-roots.json')) {
  const k = (e.url || '') + '|' + (e.book_name || '');
  (rawBy[k] = rawBy[k] || []).push(e.definition || '');
}
const inRaw = deeper.filter(({ q, e }) =>
  (rawBy[(e.source || '') + '|' + (e.book || '')] || []).some(t => t.includes(q))).length;
if (inShown + inRaw !== quotes.length) throw new Error(`verbatim proof failed ${inShown}+${inRaw}/${quotes.length}`);
const corpus = Object.fromEntries(j('data/corpus/index.json').meta.registry.map(x => [x.id, x.size]));
const lex = j('data/lexicons/index.json').meta;
const books = j('data/dictionary/index.json').meta.books;
const lit = j('data/literature/index.json');
const cmp = j('data/comparison/index.json').meta;
const hi = j('data/hadith-inscription.json');
const S = { roots: roots.length, withMeaning: Object.keys(entries).length, quoted, hand, editorial, basic,
  quotes: quotes.length, inShown, inRaw, books: books.length, excerpts: lex.displayedExcerpts,
  raw: lex.rawDatasetEntries, verses: corpus['CORPUS-QURAN'].verses,
  quranRoots: corpus['CORPUS-QURAN'].rootsLinked, links: corpus['CORPUS-QURAN'].rootVerseLinks,
  poetry: lit.meta.totals.verses, prose: lit.meta.totals.passages, works: lit.works.map(w => w.title),
  compared: cmp.rootsCompared, disagreements: cmp.disagreements, hadith: hi.hadith.length, inscr: hi.inscriptions.length };
const ar = n => n.toLocaleString('ar-EG'), en = n => n.toLocaleString('en-US');
const esc = s => String(s).replace(/&/g, '&amp;').replace(/</g, '&lt;');
const rows = f => books.map((b, i) => `        <tr><td>${f(i + 1)}</td><td><strong>${esc(b.book)}</strong></td><td>${esc(b.author)}</td><td>${f(b.digitalSource.rawEntries)}</td><td>${b.edition ? esc(b.edition) : (f === ar ? 'غير مثبتة في المصدر الرقمي — تُترك فارغة صراحة' : 'Not proven in the digital source — left explicitly blank')}</td></tr>`).join('\n');
const desc = `منهجية أرومة ودقتها: ${ar(S.roots)} جذرًا، و${ar(S.quotes)} اقتباس معنى أُعيد إثبات حرفيته آليًا كلها، وتسعة معاجم مسمّاة، وحدود معلنة بلا تجميل، وصيغة اقتباس أكاديمية جاهزة.`;
const toolsLink = fs.existsSync(path.join(root, 'tools.html')) ? '<a href="tools.html">الأدوات</a>' : '';
const toolsLinkEn = fs.existsSync(path.join(root, 'tools.html')) ? '<a href="tools.html">Tools</a>' : '';
const html = `<!doctype html>
<html lang="ar" dir="rtl">
<head>
<meta charset="utf-8" />
<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />
<meta name="color-scheme" content="light dark" />
<title>منهجية أرومة ودقتها — المصادر والتحقق والحدود</title>
<meta name="description" content="${esc(desc)}" />
<link rel="canonical" href="https://arumah.vercel.app/methodology.html" />
<meta property="og:type" content="article" />
<meta property="og:site_name" content="أرومة" />
<meta property="og:title" content="منهجية أرومة ودقتها" />
<meta property="og:description" content="${esc(desc)}" />
<meta property="og:url" content="https://arumah.vercel.app/methodology.html" />
<meta property="og:image" content="https://arumah.vercel.app/assets/icon-512.png" />
<meta property="og:locale" content="ar_EG" />
<meta name="twitter:card" content="summary" />
<link rel="icon" type="image/png" sizes="192x192" href="assets/icon-192.png" />
<link rel="stylesheet" href="assets/about.css" />
<link rel="stylesheet" href="assets/stages.css" />
<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'Article', headline: 'منهجية أرومة ودقتها', url: 'https://arumah.vercel.app/methodology.html', inLanguage: ['ar', 'en'], author: { '@type': 'Person', name: 'Eng. Ahmed AbdelMaksoud', alternateName: 'مهندس أحمد عبد المقصود' }, about: { '@type': 'WebApplication', name: 'أرومة', url: 'https://arumah.vercel.app/' } })}</script>
</head>
<body>
<div id="pageAr">
<header class="hero"><div class="wrap">
  <div class="topbar"><a class="brand" href="./">أرومة</a>
    <div class="actions"><button type="button" class="btn" id="langBtn">English</button><a class="btn solid" href="lab.html">جرّب المختبر</a></div></div>
  <p class="kicker">إثبات الدقة، لا ادعاؤها</p>
  <h1>المنهجية والدقة</h1>
  <p class="motif">ك ـ ت ـ ب</p>
  <p class="lead">قاموس يُبنى على النقل قبل الرأي: كل معنى موثّق يقف على اقتباس حرفي من معجم مسمّى، وكل رقم في هذه الصفحة محسوب آليًا من ملفات البيانات وقت بنائها — ومنها إعادة إثبات حرفية الاقتباسات كلها، لا عينة منها.</p>
  <nav class="navlinks"><a href="about.html">تعريف بأرومة</a><a href="lab.html">المختبر</a>${toolsLink}</nav>
</div></header>
<main class="wrap">
  <div class="stats">
    <div class="stat"><b>${ar(S.roots)}</b><span>جذر في القاموس</span></div>
    <div class="stat"><b>${ar(S.quotes)}</b><span>اقتباس معنى أُثبتت حرفيته آليًا، كلها بلا استثناء</span></div>
    <div class="stat"><b>${ar(S.excerpts)}</b><span>مقتطفًا معجميًا حرفيًا معروضًا من ${ar(S.books)} معاجم</span></div>
    <div class="stat"><b>${ar(S.verses)}</b><span>آية بنصها الحرفي، ${ar(S.quranRoots)} جذرًا مربوطًا بآياته</span></div>
    <div class="stat"><b>${ar(S.compared)}</b><span>جذرًا قورنت معاجمه بعضها ببعض</span></div>
    <div class="stat"><b>${ar(S.poetry + S.prose)}</b><span>شاهد شعر ونثر كلاسيكي منسوب</span></div>
  </div>
  <section><h2><span class="no">١</span>كيف يُتحقق من «حرفي»؟</h2>
    <p>الاقتباس عندنا ليس وصفًا تسويقيًا. وقت بناء هذه الصفحة فحص البرنامج ${ar(S.quotes)} اقتباس معنى واحدًا واحدًا: ${ar(S.inShown)} منها جزء حرفي متصل من مقتطف معروض أمامك في البرنامج نفسه، والباقي جزء حرفي متصل من مدخل النص الخام الذي رابطه هو مصدره وكتابه هو كتابه — لا من أي مدخل في المجموعة — لما كان المقتطف المعروض مقصوصًا للعرض. لم يسقط اقتباس واحد، ولو سقط لرفض الباني إخراج الصفحة أصلًا.</p>
    <ul>
      <li><strong>الملخّص بالمعنى موسوم:</strong> فوق النقل قد يقف ملخّص قصير، وهو موسوم «مسودة — لم تُراجَع» ما لم يراجعه إنسان. الوسم لا يُرفع إلا بمراجعة حقيقية.</li>
      <li><strong>المولّد مفصول تمامًا:</strong> الصيغ وخلايا التصريف المولّدة بقاعدة موسومة «مولّدة — غير مثبتة» في مواضعها، ولا تدخل عدّ الأدلة ولا تُقدَّم شاهدًا.</li>
      <li><strong>الخلاف بطرفيه:</strong> في البيانات ${ar(S.disagreements)} خلافًا مسجلًا بين المصادر؛ يُعرض الطرفان بأدلتهما، مثل «يبكون» تحت ب-ك-و مع بيان أن صيغة المعاجم الحاكمة ب-ك-ي، بدل اختراع رابح.</li>
      <li><strong>النص القرآني لا يُمس:</strong> ${ar(S.verses)} آية كما وردت، بعلامات وقفها وتشكيلها، وبـ${ar(S.links)} رابط جذر–آية. التطبيع يجري في الذاكرة لمفتاح البحث فقط، ولا يصل إلى النص المعروض أبدًا.</li>
      <li><strong>المجهول يبقى مجهولًا:</strong> المحلّل يبدأ من فهرس كلمات مسجّل ثم قواعد معلنة على جذور مسجّلة، فإن لم يجد قال «غير معروفة» — جرّب «كمبيوتر» في المختبر.</li>
    </ul>
  </section>
  <section><h2><span class="no">٢</span>المصادر التسعة بأسمائها</h2>
    <p>بترتيب اعتمادها الحاكم في البرنامج، من مجموعة رقمية خام قدرها ${ar(S.raw)} مدخلًا، كل مدخل فيها يحمل رابط مصدره الرقمي:</p>
    <div class="tablewrap"><table><thead><tr><th>الترتيب</th><th>الكتاب</th><th>المؤلف</th><th>مداخله الخام</th><th>الطبعة</th></tr></thead><tbody>
${rows(ar)}
    </tbody></table></div>
    <p>والشواهد الأدبية من ويكي مصدر العربية بمراجعات مثبّتة: ${esc(S.works.join('، '))} — ${ar(S.poetry)} بيتًا و${ar(S.prose)} مقطع نثر، إضافة إلى ${ar(S.hadith)} أحاديث و${ar(S.inscr)} نقشين من مصادر مرخّصة منسوبة. الترخيص طبقي بحسب كل مصدر، فلا يُدّعى ترخيص واحد للكل.</p>
  </section>
  <section><h2><span class="no">٣</span>تصنيف كل جذر محسوب، لا مُدّعى</h2>
    <p>${ar(S.quoted)} جذرًا له مدخل معنى باقتباس حرفي وكتاب ومصدر، وملخّصه بالمعنى موسوم «مسودة — لم تُراجَع»؛ و${ar(S.hand)} جذور موثّقة يدويًا بلا مدخل معاني بعد، فلا تُحسب مقتبسة؛ و${ar(S.editorial)} جذور بملخّص تحريري من الاستخدام القرآني. مجموع مداخل المعاني ${ar(S.withMeaning)} مدخلًا، والباقي لا مدخل له في نصوص المعاجم المتاحة، فبقي ببياناته الأساسية بدل اختراع معنى له. التصنيف يُعاد حسابه من البيانات نفسها، فلا يستطيع أحد تجميله برقم مكتوب باليد.</p>
  </section>
  <section><h2><span class="no">٤</span>الحدود، بلا تجميل</h2>
    <div class="limits"><ul>
      <li>التغطية نسبية إلى المصادر المعتمدة المسمّاة أعلاه؛ لا ندّعي «كل جذور العربية»، فلا أحد يملك هذا الادعاء بصدق.</li>
      <li>الملخصات بالمعنى لم تُراجَع كلها تحريريًا بعد، وهي موسومة بذلك في مواضعها.</li>
      <li>طبعات المعاجم العربية الثمانية وأرقام صفحاتها غير مثبتة في المصدر الرقمي، فتُترك فارغة صراحة؛ Lane وحده طبعته مثبتة.</li>
      <li>لا إعراب سياقي مخترع: تلميحات الجملة إشارات أدوات، والوظيفة النحوية لكل كلمة تحتاج سياقًا ومصدر إعراب موثّقًا.</li>
      <li>التشكيل استرجاع من صيغ مسجّلة فقط، لا توليد؛ وما لم يُسجَّل يُقال إنه غير مسجّل.</li>
      <li>العمل دون اتصال جزئي بصدق، ولا حسابات ولا مزامنة بين الأجهزة.</li>
    </ul></div>
  </section>
  <section><h2><span class="no">٥</span>اقتبس أرومة في بحثك</h2>
    <p>صيغة جاهزة — ضع تاريخ اطلاعك مكان القوسين، واذكر الجذر أو الكلمة التي نقلت عنها:</p>
    <p class="cite" id="citeAr">عبد المقصود، مهندس أحمد. «أرومة: قاموس ومستكشف لجذور الكلمات العربية». برنامج ويب، https://arumah.vercel.app/ — مدخل الجذر «[الجذر]»، اطُّلع عليه في [تاريخ الاطلاع]. المنهجية والمصادر: https://arumah.vercel.app/methodology.html</p>
    <div class="row"><button type="button" class="btn dark" data-copy="citeAr" data-done="اتنسخت ✓">انسخ صيغة الاقتباس</button></div>
    <p class="note">حين تنقل معنى موثّقًا، فالأدق أكاديميًا أن تنسب النقل إلى معجمه الأصلي المسمّى في المدخل، وأن تذكر أرومة بوصفها الوسيط الرقمي الذي وصلت منه إليه.</p>
  </section>
</main>
<footer><p>Designed &amp; Developed by</p><p class="name">مهندس أحمد عبد المقصود</p>
  <p>Eng. Ahmed AbdelMaksoud — Developer and Designer · صانع البرنامج كاملًا</p>
  <p><a href="tel:+201202224118">01202224118</a></p></footer>
</div>
<div id="pageEn" hidden>
<header class="hero"><div class="wrap">
  <div class="topbar"><a class="brand" href="./">Arumah</a>
    <div class="actions"><button type="button" class="btn" id="langBtnEn">العربية</button><a class="btn solid" href="lab.html">Try the Lab</a></div></div>
  <p class="kicker">Proving accuracy, not claiming it</p>
  <h1>Methodology &amp; Accuracy</h1>
  <p class="lead">A dictionary built on quotation before opinion. Every number here is computed from the data files when this page is built — including a fresh proof that every single meaning quotation is verbatim, not a sample of them.</p>
  <nav class="navlinks"><a href="about.html">About</a><a href="lab.html">Lab</a>${toolsLinkEn}</nav>
</div></header>
<main class="wrap">
  <div class="stats">
    <div class="stat"><b>${en(S.roots)}</b><span>Arabic roots</span></div>
    <div class="stat"><b>${en(S.quotes)}</b><span>meaning quotations proven verbatim, all of them</span></div>
    <div class="stat"><b>${en(S.excerpts)}</b><span>verbatim lexicon excerpts from ${en(S.books)} dictionaries</span></div>
    <div class="stat"><b>${en(S.verses)}</b><span>Qur'anic verses, text untouched</span></div>
    <div class="stat"><b>${en(S.compared)}</b><span>roots whose lexicons were compared</span></div>
    <div class="stat"><b>${en(S.poetry + S.prose)}</b><span>attributed classical poetry and prose witnesses</span></div>
  </div>
  <section><h2><span class="no">1</span>How "verbatim" is checked</h2>
    <p>When this page was built, the program checked all ${en(S.quotes)} meaning quotations one by one: ${en(S.inShown)} are exact contiguous parts of an excerpt displayed in the program itself, and the rest are exact contiguous parts of the very raw entry whose link is their source and whose book is their book — not just any entry in the collection — where the displayed excerpt was trimmed for reading. None failed — and if one had, the builder would have refused to produce this page.</p>
    <ul>
      <li><strong>Paraphrases are labelled</strong> as unreviewed drafts (مسودة — لم تُراجَع) until a human reviews them.</li>
      <li><strong>Generated forms stay separate</strong> (مولّدة — غير مثبتة): rule-generated forms and conjugation cells are never counted as evidence.</li>
      <li><strong>Disagreement is shown on both sides:</strong> ${en(S.disagreements)} recorded disagreements, with evidence, rather than an invented winner.</li>
      <li><strong>The Qur'anic text is never touched:</strong> ${en(S.verses)} verses as received, waqf marks included, with ${en(S.links)} root–verse links.</li>
      <li><strong>Unknown stays unknown:</strong> the analyzer says so instead of forcing a root.</li>
    </ul>
  </section>
  <section><h2><span class="no">2</span>The nine sources, by name</h2>
    <div class="tablewrap"><table><thead><tr><th>Order</th><th>Book</th><th>Author</th><th>Raw entries</th><th>Edition</th></tr></thead><tbody>
${rows(en)}
    </tbody></table></div>
    <p>Literary witnesses come from pinned revisions of Arabic Wikisource — three mu'allaqat, al-Adab al-Saghir, and Kalila wa Dimna — plus a small licensed starter of hadith and inscriptions. Licensing is layered by source.</p>
  </section>
  <section><h2><span class="no">3</span>Limits, stated plainly</h2>
    <div class="limits"><ul>
      <li>Coverage is relative to the named approved sources; we don't claim "all Arabic roots".</li>
      <li>${en(S.quoted)} roots have a meaning entry with a verbatim quotation, book and source, its paraphrase labelled an unreviewed draft; ${en(S.hand)} are hand-verified with no meaning entry yet and aren't counted as quoted; ${en(S.editorial)} have an editorial summary; the rest have no entry in the available lexicon texts, so they keep their basic data rather than an invented meaning.</li>
      <li>Print editions and page numbers for the eight Arabic lexicons aren't proven in the digital source, so they stay explicitly blank. Only Lane's edition is proven.</li>
      <li>No invented contextual parsing, and diacritization is retrieval from recorded forms only.</li>
      <li>Offline use is honestly partial, and there are no accounts or cross-device sync.</li>
    </ul></div>
  </section>
  <section><h2><span class="no">4</span>How to cite Arumah</h2>
    <p class="cite" id="citeEn">AbdelMaksoud, Eng. Ahmed. "Arumah: A Dictionary and Explorer of Arabic Word Roots." Web application, https://arumah.vercel.app/ — entry for the root "[root]", accessed [date]. Methodology and sources: https://arumah.vercel.app/methodology.html</p>
    <div class="row"><button type="button" class="btn dark" data-copy="citeEn" data-done="Copied ✓">Copy citation</button></div>
    <p class="note">When you quote a documented meaning, the academically precise move is to attribute the quotation to its named lexicon and cite Arumah as the digital medium you reached it through.</p>
  </section>
</main>
<footer><p>Designed &amp; Developed by</p><p class="name" lang="ar">مهندس أحمد عبد المقصود</p>
  <p>Eng. Ahmed AbdelMaksoud — Developer and Designer</p>
  <p><a href="tel:+201202224118">01202224118</a></p></footer>
</div>
<script src="assets/about.js"></script>
<script src="assets/copy.js"></script>
</body>
</html>
`;
fs.writeFileSync(path.join(root, 'methodology.html'), html);
console.log(JSON.stringify(S, null, 1));
console.log('methodology.html bytes', Buffer.byteLength(html));
