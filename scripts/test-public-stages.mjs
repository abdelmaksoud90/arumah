/* Stages 2-4: الصفحات العامة — محرك واحد، أرقام من البيانات، بلا تسريب داخلي */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const j = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const exists = p => fs.existsSync(path.join(root, p));
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)) };
const index = read('index.html');
const LEAKS = ['٩٨٫٥٣','98.54','14,529','١٤٬٥٢٩','14529','openapi','لوحة التحكم','قائمة الفجوات','نسبة الاكتمال','47.66','89.52','?owner','arumah-static-v'];
function pageChecks(file, extra) {
  const html = read(file);
  ok(html.includes('مهندس أحمد عبد المقصود') && html.includes('01202224118') && html.includes('Developer and Designer'), file + ' credit');
  ok(html.includes('rel="canonical"') && html.includes('og:title'), file + ' seo');
  ok(!/<style/.test(html) && !/\sstyle=/.test(html) && !/\son\w+=/.test(html), file + ' strict CSP shape');
  for (const bad of LEAKS) ok(!html.includes(bad), file + ' no leak ' + bad);
  ok(!/https?:\/\/(?!arumah\.vercel\.app|schema\.org)/.test(html), file + ' no external');
  ok(read('sitemap.xml').includes(file), file + ' sitemap');
  ok(index.includes('href="' + file + '"'), file + ' linked from app');
  if (extra) extra(html);
  return html;
}
/* Stage 2 — المختبر: النواة حرفيًا من index.html، لا نسخة ثانية */
const seg = s => s.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//)[1];
ok(seg(read('assets/analyzer-core.js')) === seg(index), 'analyzer core byte-identical to index');
pageChecks('lab.html', h => {
  ok(h.includes('assets/analyzer-core.js') && h.includes('data-example='), 'lab engine+examples');
  ok((h.match(/data-example=/g) || []).length >= 6, 'lab examples count');
});
const ctx = { console }; vm.createContext(ctx); vm.runInContext(seg(index), ctx);
const roots = j('data/roots.json'), ri = ctx.analyzerBuildRootIndex(roots);
const an = t => ctx.analyzeText(t, j('data/word-index.json'), ri, j('data/analyzer-lemmas.json'));
ok(an('مكتبتي فيها كتاب ومكتوب وكاتب').roots[0].root === 'ك-ت-ب', 'control ktb');
ok(an('يبكون').analyses[0].root === 'ب-ك-و' && roots.find(r => r.letters.join('-') === 'ب-ك-و').variants[0].form === 'ب-ك-ي', 'control disputed');
ok(!an('كمبيوتر').analyses[0].root, 'control unknown');
ok(an('منا منّا').analyses.every(a => a.root === 'م-ن-ن'), 'control manna');
ok(read('assets/lab.js').includes('#q=') && read('assets/lab.js').includes('clipboard'), 'lab shareable link');
ok(!JSON.stringify(j('vercel.json')).includes('unsafe-inline'), 'CSP strict');
if (exists('methodology.html')) {
  pageChecks('methodology.html', h => {
    const ar = n => n.toLocaleString('ar-EG');
    ok(h.includes(ar(roots.length)), 'method roots from data');
    ok(h.includes(ar(j('data/lexicons/index.json').meta.displayedExcerpts)), 'method excerpts');
    for (const b of j('data/dictionary/index.json').meta.books) ok(h.includes(b.book), 'method book ' + b.book);
    ok(h.includes('مسودة — لم تُراجَع') && h.includes('مولّدة — غير مثبتة'), 'method honesty labels');
    ok(h.includes('id="citeAr"') && h.includes('AbdelMaksoud'), 'method citation');
    ok(!h.includes(ar(12) + ' جذر'), 'method no remaining count phrasing');
  });
}
if (exists('tools.html')) {
  pageChecks('tools.html', h => {
    ok(h.includes('مولّدة — غير مثبتة'), 'tools generated label');
    for (const id of ['tabConj','tabDiac','tabText','tabCompare']) ok(h.includes(id), 'tools ' + id);
  });
  ok(exists('assets/tools.js') && !/innerHTML\s*=\s*[^'"]/.test(read('assets/tools.js')), 'tools safe dom');
}
console.log(`public-stages ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
