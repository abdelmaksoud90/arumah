// test-evolution.mjs — اختبارات التطور الدلالي Phase 16
// يستخرج المحرك المشحون من index.html حرفيًا ويختبره على
// شظايا data/evolution الحقيقية: شاهد قرآني، سجل معجمي
// مؤرخ/غير مؤرخ، محطة مسودة وإعادة بناء، جذر عارٍ، ورود
// غير مربوط، وملخص تحريري لا يُرقّى.
// التشغيل: node scripts/test-evolution.mjs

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
const m = html.match(/\/\* EVOLUTION-START \*\/([\s\S]*?)\/\* EVOLUTION-END \*\//);
check(!!m, 'علامتا EVOLUTION-START/EVOLUTION-END موجودتان');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const { evolutionEntryView, evolutionSummary } = ctx;
check(typeof evolutionEntryView === 'function', 'evolutionEntryView معرّفة');
check(typeof evolutionSummary === 'function', 'evolutionSummary معرّفة');

const index = JSON.parse(readFileSync(join(ROOT, 'data/evolution/index.json'), 'utf8'));
check(index.meta.roots === 9302, 'فهرس التطور: 9302 جذرًا');
check(index.shards.length === 28, '28 شظية بحرف الجذر الأول');
check(index.meta.entries === 45959, '45959 سجلًا تاريخيًا');
check(index.meta.byClass.attested === 45844 &&
  index.meta.byClass.reconstruction === 41 &&
  index.meta.byClass.hypothesis === 74,
  'الأصناف: مثبت 45844، إعادة بناء 41، فرضية 74');
check(index.meta.draftStations === 39 && index.meta.reconstructionStations === 1,
  'محطات: 39 مسودة و1 إعادة بناء');
check(index.meta.rootsWithoutEntries === 11, '11 جذرًا بلا سجل');
check(index.meta.dictionaryDated === 23147 && index.meta.dictionaryUndated === 11737,
  'سجلات المعاجم: 23147 مؤرخة بوفاة مؤلف و11737 غير مؤرخة');

const recordByRoot = new Map();
let books = {};
for (const file of readdirSync(join(ROOT, 'data/evolution'))
  .filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  const shard = JSON.parse(readFileSync(join(ROOT, 'data/evolution', file), 'utf8'));
  books = shard.meta.books;
  for (const rec of shard.roots) recordByRoot.set(rec.root, rec);
}
check(recordByRoot.size === 9302, 'كل جذر له سجل تطور واحد');
check(books['SRC-DICT-LISAN'].death === '711هـ/1311م', 'لسان العرب: وفاة مثبتة في سجل المصادر');
check(books['SRC-DICT-AYN'].death === null, 'كتاب العين: لا وفاة مثبتة في سجل المصادر فلا تأريخ');

// ك-ت-ب: محطة إعادة بناء لا استعمال قبل إسلام مثبت + مسودات
{
  const sum = evolutionSummary(recordByRoot.get('ك-ت-ب'), books);
  check(sum.entries.length === 21, 'ك-ت-ب: 21 سجلًا');
  const station = sum.entries.find((v) => v.kind === 'timeline-reconstruction');
  check(!!station && station.claimClass === 'reconstruction' &&
    station.periodLabel.includes('قبل الإسلام') &&
    station.datingBasis.includes('لا شاهد مباشر'),
    'ك-ت-ب: محطة قبل الإسلام إعادة بناء موسومة لا شاهد مباشر');
  check(sum.entries.filter((v) => v.kind === 'timeline-draft').length === 3 &&
    sum.entries.filter((v) => v.kind === 'timeline-draft')
      .every((v) => v.claimClass === 'hypothesis' &&
        v.sourceName === 'مسودة — لم تُراجَع'),
    'ك-ت-ب: 3 محطات مسودة فرضية بوسمها');
  const quran = sum.entries.find((v) => v.kind === 'quran-attestation');
  check(!!quran && quran.verseRef === '2:2' && quran.dated,
    'ك-ت-ب: شاهد قرآني مربوط 2:2');
  check(sum.byClass.attested === 14 && sum.byClass.reconstruction === 2 &&
    sum.byClass.hypothesis === 5, 'ك-ت-ب: عدّ الأصناف 14/2/5');
}

// أ-ل-ه: معنى موثق + نواة إعادة بناء
{
  const sum = evolutionSummary(recordByRoot.get('أ-ل-ه'), books);
  const meaning = sum.entries.find((v) => v.kind === 'documented-meaning');
  check(!!meaning && meaning.claimClass === 'attested' && meaning.dated,
    'أ-ل-ه: معنى موثق مؤرخ بوفاة مؤلف كتابه');
  const core = sum.entries.find((v) => v.kind === 'semantic-core');
  check(!!core && core.claimClass === 'reconstruction' && !core.dated &&
    core.uncertainty.includes('مقاييس اللغة'),
    'أ-ل-ه: نواة إعادة بناء غير مؤرخة بلا نسبة لمقاييس اللغة');
}

// س-أ-ل: ملخص تحريري فرضية لا يُرقّى
{
  const sum = evolutionSummary(recordByRoot.get('س-أ-ل'), books);
  const ed = sum.entries.find((v) => v.kind === 'editorial-meaning');
  check(!!ed && ed.claimClass === 'hypothesis' &&
    ed.classLabel === 'فرضية',
    'س-أ-ل: الملخص التحريري فرضية موسومة');
}

// غ-ش-ي: ورود غير مربوط بلا آية مخترعة
{
  const sum = evolutionSummary(recordByRoot.get('غ-ش-ي'), books);
  const un = sum.entries.find((v) => v.kind === 'quran-occurrence-unlinked');
  check(!!un && un.verseRef === null &&
    un.text.includes('غير مربوطة'),
    'غ-ش-ي: ورود مسجل بلا ربط آية وبلا موضع مخترع');
}

// ت-ي-و عارٍ: حالة فارغة صريحة (أ-ح-و صار له معنى موثق)
{
  const sum = evolutionSummary(recordByRoot.get('ت-ي-و'), books);
  check(sum.empty && sum.assessment.status === 'no-documented-evidence' &&
    sum.assessment.text.includes('لا توجد بيانات تاريخية موثقة بعد'),
    'ت-ي-و: لا بيانات تاريخية موثقة بعد — بلا خط زمني مخترع');
}

// ب-ط-و: سجلات غير مؤرخة فقط
{
  const sum = evolutionSummary(recordByRoot.get('ب-ط-و'), books);
  check(sum.entries.length > 0 && sum.dated === 0 &&
    sum.entries.every((v) => v.datingLabel.includes('غير مؤرخ')),
    'ب-ط-و: كل السجلات غير مؤرخة ومكتوبة كذلك');
}

// ب-ك-و خلافية: شواهد مثبتة فقط بلا محطة مخترعة
{
  const sum = evolutionSummary(recordByRoot.get('ب-ك-و'), books);
  check(sum.byClass.hypothesis === 0 && sum.byClass.reconstruction === 0 &&
    sum.assessment.status === 'attested-records-only',
    'ب-ك-و: شواهد فقط وتقييم بلا ادعاء اتجاه تغير');
}

// واجهة وكسول وSW
check(html.includes('evolutionSection') && html.includes('تطوّر المعنى والشواهد المؤرخة'),
  'قسم التطور في صفحة الجذر');
check(html.includes("fetch('data/evolution/'") && html.includes('IntersectionObserver'),
  'شظية التطور كسولة عند الاقتراب من القسم');
check(!html.includes('المحطات مبنية على المعاجم'), 'ادعاء المحطات القديم محذوف');
check(!html.includes('وعليه اعتمدنا في محطة'), 'نسبة المحطات لمقاييس/الوسيط/المعاصرة محذوفة');
check(!html.includes('العصر العباسي'), 'لا «العصر العباسي» في الواجهة');
const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const swAssets = readFileSync(join(ROOT, 'assets/sw.js'), 'utf8');
check(sw.includes('arumah-static-v148') && swAssets.includes('arumah-static-v148'),
  'SW v68 في المسارين (Phase 19)');
check(!sw.includes('data/evolution') && !swAssets.includes('data/evolution'),
  'شظايا التطور غير محفوظة مسبقًا');

console.log('test-evolution: ' + passed + '/' + (passed + failed) + ' ناجح');
if (failed) process.exit(1);
