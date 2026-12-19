/* Stage 1: صفحة التعريف العامة — الأرقام من البيانات، بلا تسريب داخلي */
import fs from 'node:fs'; import path from 'node:path';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const j=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const read=p=>fs.readFileSync(path.join(root,p),'utf8');
let pass=0,fail=0; const ok=(c,m)=>{c?pass++:(fail++,console.log('FAIL',m))};
const html=read('about.html'), index=read('index.html');
const roots=j('data/roots.json');
const ar=n=>n.toLocaleString('ar-EG'), en=n=>n.toLocaleString('en-US');
ok(html.includes(ar(roots.length))&&html.includes(en(roots.length)),'roots count from data');
const lex=j('data/lexicons/index.json').meta;
ok(html.includes(ar(lex.displayedExcerpts)),'excerpts count');
const corpus=Object.fromEntries(j('data/corpus/index.json').meta.registry.map(x=>[x.id,x.size]));
ok(html.includes(ar(corpus['CORPUS-QURAN'].verses)),'verses count');
for(const b of j('data/dictionary/index.json').meta.books) ok(html.includes(b.book),'book '+b.book);
ok(html.includes('مهندس أحمد عبد المقصود')&&html.includes('01202224118')&&html.includes('Developer and Designer'),'owner credit');
ok(html.includes('مسودة — لم تُراجَع'),'honesty label visible');
for(const bad of ['٩٨٫٥٣','98.54','14,529','١٤٬٥٢٩','v149','v150','openapi','لوحة التحكم','قائمة الفجوات','نسبة الاكتمال','47.66','89.52','?owner'])
  ok(!html.includes(bad),'no internal leak: '+bad);
ok(!/https?:\/\/(?!arumah\.vercel\.app|schema\.org)/.test(html.replace(/href="tel:[^"]*"/g,'')),'no external resources/trackers');
ok(!/google-analytics|gtag|plausible|umami|mixpanel/i.test(html+read('assets/about.js')),'no tracker');
ok(read('assets/about.js').includes("st.enabled"),'local analytics opt-in only');
ok(html.includes('rel="canonical"')&&html.includes('og:title')&&html.includes('application/ld+json'),'SEO metadata');
ok(read('sitemap.xml').includes('about.html'),'sitemap includes about');
ok(index.includes('href="about.html"'),'index links to about');
ok(html.includes('assets/about.css')&&html.includes('assets/about.js')&&!/<style/.test(html),'external self assets, no inline style');
ok(!JSON.stringify(j('vercel.json')).includes('unsafe-inline'),'CSP strict');
console.log(`public-about ${pass}/${pass+fail}`);
process.exit(fail?1:0);
