// test-generator.mjs — اختبارات مولّد الصيغ Phase 13
// يستخرج morphGenerate المشحونة من index.html حرفيًا ويشغّلها:
// التسميات، الرفض بلا صيغة، الإثبات بسجل فقط، ودقة التوليد
// على أزواج الجذر×الوزن المثبتة بلمّات Phase 12.
// التشغيل: node scripts/test-generator.mjs

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function check(cond, label) {
  if (cond) { passed++; } else { failed++; console.error('  ✗ ' + label); }
}
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const m = html.match(/\/\* GENERATOR-START \*\/([\s\S]*?)\/\* GENERATOR-END \*\//);
check(!!m, 'علامتا GENERATOR-START/END موجودتان');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const { morphGenerate, genBare, GEN_SUPPORTED_PATTERNS } = ctx;
check(typeof morphGenerate === 'function', 'morphGenerate معرّفة');
check(GEN_SUPPORTED_PATTERNS.length === 41, '41 وزنًا مدعومًا');

const patterns = JSON.parse(readFileSync(join(ROOT, 'data/patterns.json'), 'utf8'));
const roots = JSON.parse(readFileSync(join(ROOT, 'data/roots.json'), 'utf8'));
const rootSet = new Set(roots.map((r) => r.letters.join('-')));
check(JSON.stringify([...GEN_SUPPORTED_PATTERNS].sort()) ===
  JSON.stringify(patterns.patterns.map((p) => p.name).sort()),
  'الأوزان المدعومة = أوزان Phase 12 القانونية حرفيًا');

function gen(root, pattern) {
  const pat = patterns.patterns.find((p) => p.name === pattern);
  return morphGenerate(root, pattern, pat ? pat.derivedForms : [],
    { rootKnown: rootSet.has(root) });
}
// عينات مثبتة: المرشح يطابق سجلًا فيوسم مثبتة بمصدر
for (const [root, pattern] of [
  ['ك-ت-ب', 'فعال'], ['ق-و-ل', 'فاعل'], ['د-ع-و', 'فعل'],
  ['س-أ-ل', 'مفعول'], ['س-م-و', 'فعال'], ['ق-و-م', 'مستفعل'],
  ['ح-ي-ي', 'فعل'], ['غ-ف-ر', 'استفعل'], ['ع-ل-م', 'فعيل'],
  ['ن-ص-ر', 'فاعل'], ['ك-ت-ب', 'مفعول'], ['ر-ح-م', 'فعيل'],
]) {
  const res = gen(root, pattern);
  check(res.status === 'ok' && res.candidates.some((c) => c.label === 'attested' && c.attested && c.attested.source.length),
    root + ' + ' + pattern + ' فيه مرشح مثبت بمصدر');
}
// عينات مولّدة غير مثبتة: لا وسم إثبات بلا سجل
for (const [root, pattern] of [['ك-ت-ب', 'مستفعل'], ['ع-ل-م', 'استفعال'], ['ن-ص-ر', 'مفاعيل']]) {
  const res = gen(root, pattern);
  check(res.status === 'ok' && res.candidates.every((c) => c.label !== 'attested' && !c.attested),
    root + ' + ' + pattern + ' مولّدة بلا ادعاء إثبات');
  check(res.candidates.every((c) => /غير مثبتة/.test(c.labelAr) && c.steps.length >= 1),
    root + ' + ' + pattern + ' موسومة غير مثبتة بخطوات');
}
// التباس: بدائل نظرية موسومة
{
  const res = gen('ق-و-ل', 'فعل');
  check(res.candidates.length >= 2, 'ق-و-ل + فعل بدائل متعددة');
  check(res.candidates.filter((c) => c.label !== 'attested').every((c) => c.theoretical),
    'بدائل ق-و-ل غير المثبتة نظرية موسومة');
}
// رفض بلا صيغة
for (const [root, pattern, why] of [
  ['ك-ت-ب', 'أفعلاء', 'وزن غير مثبت'],
  ['ك-ت-ب', 'فعالية', 'مرشح غير مدرج'],
  ['ك-ت-ب', 'افعلّ', 'باب IX غير مدعوم'],
  ['ك-ت-ب', 'IX', 'باب IX'],
  ['ك-ت-ب', 'XV', 'أبواب XI–XV'],
  ['د-ح-ر-ج', 'فعل', 'جذر رباعي'],
  ['ب-ر-ه-ن', 'فعلان', 'استثناء رباعي لا يُعمم'],
  ['ك-ت-ب-ا-ب', 'فعل', 'جذر خماسي'],
  ['ز-ز-ز', 'فعل', 'جذر غير مسجل'],
  ['ك-ت', 'فعل', 'جذر ناقص الحروف'],
  ['', 'فعل', 'بلا جذر'],
  ['ك-ت-ب', 'وزن-مخترع', 'وزن خارج القاعدة'],
]) {
  const res = gen(root, pattern);
  check(res.status === 'invalid' && res.candidates.length === 0 && !!res.reason,
    'مرفوض بلا صيغة: ' + why);
}
// سلامة الوسم على كل أزواج اللمّات المثبتة + الدقة
let pairs = 0, primary = 0, any = 0, labelViolations = 0;
for (const pat of patterns.patterns) {
  const byRoot = new Map();
  for (const rec of pat.derivedForms) {
    if (!byRoot.has(rec.root)) byRoot.set(rec.root, []);
    byRoot.get(rec.root).push(rec);
  }
  for (const [root, recs] of byRoot) {
    pairs++;
    const res = morphGenerate(root, pat.name, pat.derivedForms, { rootKnown: true });
    const words = new Set(recs.flatMap((r) =>
      [genBare(r.word), r.vocalizedForm ? genBare(r.vocalizedForm) : null].filter(Boolean)));
    if (res.candidates[0] && words.has(res.candidates[0].bare)) primary++;
    if (res.candidates.some((c) => words.has(c.bare))) any++;
    for (const c of res.candidates) {
      if (c.label === 'attested' && !(c.attested && words.has(c.bare) && c.attested.source.length)) labelViolations++;
      if (c.label !== 'attested' && !/غير مثبتة/.test(c.labelAr)) labelViolations++;
      if (!c.steps.length) labelViolations++;
    }
  }
}
check(pairs === 2968, 'أزواج جذر×وزن بلمّات مثبتة = 2968 (الفعلي ' + pairs + ')');
check(labelViolations === 0, 'صفر مخالفات وسم على كل الأزواج');
check(primary / pairs >= 0.89, 'دقة المرشح الأول ≥89% (الفعلي ' + (100 * primary / pairs).toFixed(2) + '%)');
check(any / pairs >= 0.97, 'دقة أي بديل موسوم ≥97% (الفعلي ' + (100 * any / pairs).toFixed(2) + '%)');
// واجهة: الوسم في كل مسار عرض ونسخ
for (const marker of ['generatorPanel', 'مولّدة — غير مثبتة', 'مولّدة نظرية — غير مثبتة',
  'مثبتة في البيانات', 'مرفوضة — Invalid', 'انسخ مع الوسم',
  'ليست دليلًا معجميًا ولا تُحسب في الاكتمال أو التغطية', 'ولّد صيغًا مرشحة لهذا الجذر']) {
  check(html.includes(marker), 'علامة واجهة المولّد: ' + marker);
}
check(!html.includes('data/patterns.json') || html.includes("fetch('data/patterns.json')"),
  'قاعدة الأوزان جلب كسول قائم بلا جلب جديد للمُولّد');

console.log('test-generator: ' + passed + '/' + (passed + failed) +
  ' — أزواج ' + pairs + '، أول مرشح ' + primary + ' (' + (100 * primary / pairs).toFixed(2) +
  '%)، أي بديل ' + any + ' (' + (100 * any / pairs).toFixed(2) + '%)');
if (failed) process.exit(1);
