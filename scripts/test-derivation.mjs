// test-derivation.mjs — اختبارات نظام الاشتقاق Phase 14
// يستخرج محرك الشجرة والمولّد المشحونين من index.html حرفيًا
// ويختبرهما على شظايا data/derivation الحقيقية: المسارات،
// تعدد اللمّات، الفرع المباشر، الجذر العاري، الخلافي،
// الموثّق اليدوي، ووسم الأوراق المولّدة.
// التشغيل: node scripts/test-derivation.mjs

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function check(cond, label) {
  if (cond) { passed++; } else { failed++; console.error('  ✗ ' + label); }
}
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
function loadBlock(start, end) {
  const m = html.match(new RegExp('/\\* ' + start + ' \\*/([\\s\\S]*?)\\/\\* ' + end + ' \\*/'));
  check(!!m, 'علامتا ' + start + '/' + end + ' موجودتان');
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(m[1], ctx);
  return ctx;
}
const der = loadBlock('DERIVATION-START', 'DERIVATION-END');
const gen = loadBlock('GENERATOR-START', 'GENERATOR-END');
const { buildDerivationTree, derivationPathsForForm, derivationGeneratedLeaves } = der;
check(typeof buildDerivationTree === 'function', 'buildDerivationTree معرّفة');
check(typeof derivationPathsForForm === 'function', 'derivationPathsForForm معرّفة');
check(typeof derivationGeneratedLeaves === 'function', 'derivationGeneratedLeaves معرّفة');

const index = JSON.parse(readFileSync(join(ROOT, 'data/derivation/index.json'), 'utf8'));
check(index.meta.roots === 9302, 'فهرس الاشتقاق: 9302 جذرًا');
check(index.meta.generatedFormsIncluded === false, 'لا صيغ مولّدة داخل بيانات الاشتقاق');
check(index.shards.length === 28, '28 شظية بحرف الجذر الأول');

const recordByRoot = new Map();
for (const file of readdirSync(join(ROOT, 'data/derivation')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  const shard = JSON.parse(readFileSync(join(ROOT, 'data/derivation', file), 'utf8'));
  for (const rec of shard.roots) recordByRoot.set(rec.root, rec);
}
check(recordByRoot.size === 9302, 'كل جذر له سجل شجرة واحد');

// شائع موثّق يدويًا: ك-ت-ب من صيغه اليدوية فقط
{
  const rec = recordByRoot.get('ك-ت-ب');
  const tree = buildDerivationTree(rec, { useHandForms: true });
  check(tree.counts.handForms === 7 && tree.counts.lemmas === 7, 'ك-ت-ب: 7 صيغ يدوية موثّقة');
  check(tree.counts.forms === 0, 'ك-ت-ب: لا صيغ قرآنية في شجرة الموثّق (قسم المشتقات مخفي كما هو)');
  check(tree.branches.some((b) => b.pattern === 'فعال' &&
    b.lemmas.some((l) => l.lemma.meaning && l.semantic.status === 'both-recorded')),
    'ك-ت-ب: فرع فعال بمعنى جذر ولمّة مسجلين');
}
// كثير المشتقات: ق-و-م
{
  const rec = recordByRoot.get('ق-و-م');
  const tree = buildDerivationTree(rec);
  check(tree.counts.lemmas >= 15 && tree.counts.forms >= 50, 'ق-و-م: شجرة غنية بلمّات وصيغ مثبتة');
  check(tree.counts.orphanLinks === 0, 'ق-و-م: صفر روابط يتيمة');
  check(tree.branches.every((b) => b.lemmas.every((l) =>
    l.confidence.level && l.sourceLabel && l.semantic.note)),
    'ق-و-م: كل لمّة بثقة ومصدر وملاحظة دلالية صريحة');
}
// خلافي: ب-ك-و يحمل متغير ب-ك-ي
{
  const rec = recordByRoot.get('ب-ك-و');
  const tree = buildDerivationTree(rec);
  check(tree.variants.some((v) => v.form === 'ب-ك-ي'), 'ب-ك-و: متغير ب-ك-ي الخلافي محفوظ في الشجرة');
  const paths = derivationPathsForForm(rec, 'يبكون');
  check(paths.length >= 1 && paths[0].root === 'ب-ك-و', 'يبكون: مسار اشتقاق إلى ب-ك-و');
}
// جديد Phase 7: أ-ب-و
{
  const tree = buildDerivationTree(recordByRoot.get('أ-ب-و'));
  check(tree.counts.lemmas >= 1 && tree.counts.forms >= 1, 'أ-ب-و: لمّات وصيغ مثبتة في الشجرة');
}
// رباعي مكرر: و-س-و-س بلا أوراق مولّدة
{
  const rec = recordByRoot.get('و-س-و-س');
  const tree = buildDerivationTree(rec);
  check(tree.counts.lemmas + tree.counts.forms >= 1, 'و-س-و-س: شجرة مثبتة موجودة');
  const leaves = derivationGeneratedLeaves(rec, gen.morphGenerate, gen.GEN_SUPPORTED_PATTERNS, false);
  check(leaves.status === 'unsupported' && leaves.leaves.length === 0,
    'و-س-و-س: لا أوراق مولّدة لغير الثلاثي بصراحة');
}
// عارٍ: جذر بلا لمّة/صيغة — شجرة فارغة صريحة
{
  let bare = null;
  for (const rec of recordByRoot.values()) {
    if (!rec.lemmas.length && !rec.forms.length && rec.letters.length === 3) { bare = rec; break; }
  }
  check(!!bare, 'يوجد جذر عارٍ ثلاثي للعينة');
  const tree = buildDerivationTree(bare);
  check(tree.empty && tree.branches.length === 0, 'العارٍ: شجرة فارغة بلا محتوى مخترع');
  const leaves = derivationGeneratedLeaves(bare, gen.morphGenerate, gen.GEN_SUPPORTED_PATTERNS, false);
  check(leaves.status === 'ok' && leaves.leaves.length > 0 &&
    leaves.leaves.every((l) => /غير مثبتة/.test(l.labelAr) && l.label !== 'attested'),
    'العارٍ: أوراقه المولّدة كلها موسومة غير مثبتة');
}
// تعدد اللمّات: كل المسارات محفوظة
{
  let multi = null;
  for (const rec of recordByRoot.values()) {
    const f = rec.forms.find((x) => (x.lemmaLinks || []).length > 1);
    if (f) { multi = { rec, f }; break; }
  }
  check(!!multi, 'توجد صيغة متعددة اللمّات للعينة');
  const paths = derivationPathsForForm(multi.rec, multi.f.id);
  check(paths.length === multi.f.lemmaLinks.length &&
    paths.every((p) => p.lemma && p.confidence.level === 'بديل موثق'),
    'متعددة اللمّات: كل المسارات بدائل موثقة بلا حسم مخترع');
}
// فرع مباشر: صيغة ذات جذر بلا رابط لمّة
{
  let direct = null;
  for (const rec of recordByRoot.values()) {
    const f = rec.forms.find((x) => !(x.lemmaLinks || []).length);
    if (f) { direct = { rec, f }; break; }
  }
  check(!!direct, 'توجد صيغة مباشرة بلا لمّة للعينة');
  const paths = derivationPathsForForm(direct.rec, direct.f.id);
  check(paths.length === 1 && paths[0].lemma === null,
    'المباشرة: مسار واحد بلا لمّة مخترعة');
}
// أوراق مولّدة لجذر غني: لا مثبتة بينها، والمستبعدة محسوبة
{
  const rec = recordByRoot.get('ك-ت-ب');
  const leaves = derivationGeneratedLeaves(rec, gen.morphGenerate, gen.GEN_SUPPORTED_PATTERNS, true);
  check(leaves.status === 'ok' && leaves.leaves.every((l) =>
    l.label !== 'attested' && /غير مثبتة/.test(l.labelAr) && l.steps.length >= 1),
    'ك-ت-ب: كل ورقة مولّدة موسومة غير مثبتة بخطواتها');
  check(leaves.attestedExcluded >= 1, 'ك-ت-ب: المثبتة مستبعدة من الأوراق لأنها في الشجرة');
}
// واجهة: علامات الشجرة والمسار والوسم
for (const marker of ['derivationSection', 'شجرة الاشتقاق', 'wordDerivationSection',
  'مسار الاشتقاق', 'أوراق مولّدة — غير مثبتة', 'لا تُحسب في الشجرة',
  'فرع مباشر', 'لا شجرة جذر لهذه الصيغة', "fetch('data/derivation/'"]) {
  check(html.includes(marker), 'علامة واجهة الاشتقاق: ' + marker);
}
const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
check(sw.includes('arumah-static-v148'), 'SW v68');
check(!sw.includes('data/derivation'), 'شظايا الاشتقاق غير محفوظة مسبقًا — كسولة فقط');

console.log('test-derivation: ' + passed + '/' + (passed + failed));
if (failed) process.exit(1);
