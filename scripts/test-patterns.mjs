// test-patterns.mjs — اختبارات قاعدة الأوزان Phase 12
// يعيد حساب الأوزان القانونية والمصفوفة والإنتاجية من سجلات
// Phase 9 المعجمية وdata/weights.json، ويتحقق أن لا وزن بلا
// مثال مثبت، وأن «أفعلاء» غير المثبت خارج البطاقات، وأن
// الوظيفة unknown حيث لا معنى عام واحد مؤكد.
// التشغيل: node scripts/test-patterns.mjs

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { STRICT_WEIGHTS } from './strict-weights.mjs';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function check(cond, label) {
  if (cond) { passed++; } else { failed++; console.error('  ✗ ' + label); }
}
const canonical = (label) => {
  if (!label) return null;
  const skeleton = String(label).replace(/[ًٌٍَُِْٰٓـ]/g, '');
  return skeleton === 'يفعل' ? 'يفعل (مضارع)' : skeleton;
};

const patterns = JSON.parse(readFileSync(join(ROOT, 'data/patterns.json'), 'utf8'));
const weights = JSON.parse(readFileSync(join(ROOT, 'data/weights.json'), 'utf8'));
const roots = JSON.parse(readFileSync(join(ROOT, 'data/roots.json'), 'utf8'));
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const swAssets = readFileSync(join(ROOT, 'assets/sw.js'), 'utf8');
const rootSet = new Set(roots.map((r) => r.letters.join('-')));
const triliteralRoots = roots.filter((r) => r.letters.length === 3).length;

check(patterns.meta.phase === 12, 'meta.phase = 12');
check(patterns.meta.strictPatterns === STRICT_WEIGHTS.length, 'عدد الجدول الصارم يطابق strict-weights');
check(patterns.patterns.length === 41, '41 وزنًا قانونيًا مثبتًا');
check(patterns.unattestedStrictPatterns.length === 1 &&
  patterns.unattestedStrictPatterns[0].name === 'أفعلاء' &&
  patterns.unattestedStrictPatterns[0].status === 'unsupported-unattested',
  'أفعلاء وحده غير مثبت وموسوم');
check(!patterns.patterns.some((p) => p.name === 'أفعلاء'), 'أفعلاء ليس بطاقة نشطة');

const unknown = patterns.patterns.filter((p) => p.semanticFunction.value === null).map((p) => p.name).sort();
check(JSON.stringify(unknown) === JSON.stringify(['فعال', 'فعالة', 'فعلة', 'فعول', 'مفعال'].sort()),
  'الوظيفة unknown في خمسة أوزان متعددة الوظائف فقط');
check(patterns.patterns.filter((p) => p.semanticFunction.value).length === 36, '36 وظيفة موثقة من weights.json');

for (const p of patterns.patterns) {
  check(STRICT_WEIGHTS.includes(p.name), 'وزن داخل الجدول الصارم: ' + p.name);
  for (const f of ['id','name','template','structure','rootLength','verbForms','pos','semanticFunction','examples','roots','derivedForms','meanings','frequency','productivity','restrictions','exceptions','ambiguity','variants','sources','provenance']) {
    check(f in p, p.name + ' فيه الحقل ' + f);
  }
  check(p.examples.length >= 1 && p.derivedForms.length >= 1 && p.roots.length >= 1, p.name + ' له مثال ومشتقات وجذور مثبتة');
  check(p.sources.length >= 1 && p.restrictions.length >= 1, p.name + ' له مصادر وقيود');
  check(p.derivedForms.length === p.frequency.lemmaCount, p.name + ' مشتقاته = عدد لمّاته');
  check(p.roots.length === p.frequency.distinctRoots, p.name + ' جذوره = العدد المميز');
  check(p.examples.every((x) => rootSet.has(x.root)), p.name + ' أمثلته بجذور موجودة');
  check(p.derivedForms.every((x) => rootSet.has(x.root) && canonical(x.patternLabel) === p.name),
    p.name + ' كل مشتقاته تتوحد إليه هيكليًا');
  check(p.variants.every((v) => canonical(v.label) === p.name), p.name + ' متغيراته المشكولة تتوحد إليه');
  const triRoots = p.roots.filter((r) => r.root.split('-').length === 3).length;
  check(p.productivity.attestedTriliteralRoots === triRoots, p.name + ' إنتاجيته: جذور ثلاثية معادة');
  check(p.productivity.applicableRoots === triliteralRoots, p.name + ' إنتاجيته: مقام الجذور الثلاثية');
  check(Math.abs(p.productivity.ratio - triRoots / triliteralRoots) < 1e-12, p.name + ' إنتاجيته: النسبة معادة');
  const w = weights.weights.find((x) => x.weight === p.name);
  check(!!w && w.count === p.frequency.derivativeLemmaCount, p.name + ' عدد مشتقاته الأصلية يطابق weights.json');
}
check(patterns.patterns.reduce((n, p) => n + p.variants.length, 0) === 31, '31 متغيرًا مشكولًا يدويًا');
check(patterns.patterns.reduce((n, p) => n + p.variants.reduce((m, v) => m + v.count, 0), 0) === 70,
  '70 صيغة يدوية تحت متغيراتها');
check(patterns.ambiguities.length === 23, '23 وزنًا بملاحظة غموض موثقة');
check(patterns.ambiguities.every((a) => a.resolutionRule), 'كل غموض له قاعدة حسم/إعلان');

// إعادة حساب مستقلة من سجلات Phase 9
const lxIndex = JSON.parse(readFileSync(join(ROOT, 'data/lexical/index.json'), 'utf8'));
const lemmaByPattern = new Map(), formByPattern = new Map();
for (const letter of Object.keys(lxIndex.shards.lemmas)) {
  const shard = JSON.parse(readFileSync(join(ROOT, 'data/lexical/lemmas', letter + '.json'), 'utf8'));
  for (const rec of shard.records) {
    const c = canonical(rec.pattern);
    if (!c) continue;
    if (!lemmaByPattern.has(c)) lemmaByPattern.set(c, []);
    lemmaByPattern.get(c).push(rec);
  }
}
for (const key of Object.keys(lxIndex.shards.forms)) {
  const shard = JSON.parse(readFileSync(join(ROOT, 'data/lexical/forms', key + '.json'), 'utf8'));
  for (const rec of shard.records) {
    const c = canonical(rec.pattern);
    if (!c) continue;
    if (!formByPattern.has(c)) formByPattern.set(c, []);
    formByPattern.get(c).push(rec);
  }
}
check(lemmaByPattern.size === 41 && formByPattern.size === 41, 'إعادة الحساب: 41 وزنًا في اللمّات والصيغ');
for (const p of patterns.patterns) {
  const lemmas = lemmaByPattern.get(p.name) || [];
  const forms = formByPattern.get(p.name) || [];
  check(lemmas.length === p.frequency.lemmaCount, p.name + ' لمّاته معادة من Phase 9');
  check(forms.length === p.frequency.formCount, p.name + ' صيغه معادة من Phase 9');
  check(new Set([...lemmas, ...forms].map((x) => x.root)).size === p.frequency.distinctRoots,
    p.name + ' جذوره المميزة معادة');
  check(lemmas.reduce((n, x) => n + (x.frequency || 0), 0) === p.frequency.lemmaTokenFrequency,
    p.name + ' تكرار لمّاته معاد');
  check(forms.reduce((n, x) => n + (x.frequency || 0), 0) === p.frequency.formTokenFrequency,
    p.name + ' تكرار صيغه معاد');
}

// المصفوفة
const entries = patterns.matrix.entries;
check(entries.length === patterns.matrix.entryCount && entries.length === patterns.meta.matrixEntries,
  'عدد المصفوفة متسق');
check(new Set(entries.map((e) => e.root + '|' + e.pattern)).size === entries.length, 'لا إدخال مصفوفة مكرر');
check(new Set(entries.map((e) => e.root)).size === patterns.matrix.rootCount, 'جذور المصفوفة معادة');
check(entries.every((e) => rootSet.has(e.root) && (e.lemmaCount > 0 || e.formCount > 0)),
  'كل إدخال مصفوفة بجذر موجود وإثبات واحد على الأقل');
for (const p of patterns.patterns) {
  check(entries.filter((e) => e.pattern === p.name).length === p.roots.length,
    p.name + ' إدخالات مصفوفته = جذوره');
}

// واجهة الأوزان والتحميل الكسول
for (const marker of ["fetch('data/patterns.json')", 'function canonicalPatternName', 'weightsSummary',
  'weightsFilter', 'مصفوفة جذر × وزن', 'إنتاجية الإثبات', 'الغموض الموثق', 'كل المشتقات المثبتة',
  'الجذور المثبتة على الوزن', 'المتغيرات المشكولة اليدوية']) {
  check(html.includes(marker), 'علامة واجهة الأوزان: ' + marker);
}
check(!html.includes("fetch('data/weights.json')"), 'صفحة الأوزان لا تجلب weights.json القديم');
check((html.match(/clickablePatterns: true/g) || []).length >= 2, 'شرائح الأوزان اليدوية والمشتقة قابلة للنقر');
check(!html.includes('clickablePatterns: false'), 'لا شريحة وزن يدوية ميتة');
check(sw.includes('arumah-static-v69') && swAssets.includes('arumah-static-v69'), 'SW v68 في المسارين (Phase 19)');
check(!sw.includes('data/patterns.json') && !swAssets.includes('data/patterns.json'),
  'patterns.json غير محفوظة مسبقًا — تحميل كسول فقط');
check(canonical('يَفْعُلُ') === 'يفعل (مضارع)', 'توحيد يفعل المشكول');
check(canonical('فَعَّلَ') === 'فعّل', 'توحيد فعّل مع حفظ الشدة');

console.log(`اختبارات قاعدة الأوزان (Phase 12): ${passed} ناجح، ${failed} فاشل`);
if (failed) process.exit(1);
console.log('✓ قاعدة الأوزان سليمة: 41 وزنًا مثبتًا، مصفوفة ' + entries.length + ' رابطًا، لا وزن مخترع.');
