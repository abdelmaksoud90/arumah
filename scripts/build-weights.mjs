// build-weights.mjs — صفحة «الأوزان» (data/weights.json)
//
// يقرأ ملفات data/derivatives/ (بعد أن يضيف لها
// scripts/build-derivatives.mjs حقل pattern بالمطابِق الصارم
// في scripts/strict-weights.mjs) ويبني ملفًا مجمّعًا صغيرًا واحدًا
// data/weights.json تفتحه صفحة «الأوزان» كسولًا — فلا تحمّل
// الصفحة ملفات المشتقات الـ28 كلها.
//
// المخرج: { meta, weights } حيث weights مصفوفة مرتبة بالأكثر
// كلمات أولًا (وعند التعادل بترتيب جدول الأوزان)، وكل عنصر:
//   { weight, meaning, count, examples: [{word, root}] }
// - meaning: سطر واحد بالمعنى العام للوزن — التعريفات الصرفية
//   المعروفة فقط. الوزن الذي لا معنى عامًا مؤكدًا له يُترك بلا
//   meaning إطلاقًا (لا يُخترع معنى). القاعدة هنا:
//   * فعال، فعالة، فعول، مفعال، فعلة بلا معنى: كل
//     منها يغطي أكثر من وظيفة صرفية (مصدر واسم وجمع
//     ومبالغة) فلا سطر واحد مؤكد يجمعها — تُترك بلا معنى.
//     (فعلة لنفس السبب القديم: اسم المرّة واسم الهيئة واسم
//     عادي.)
//   * فعلان معناها من المستخدم نفسه: «صيغة للمبالغة أو
//     الصفة المشبهة» (نفس وصف فعيل) — تُكتب كما وردت.
//   * باقي الأوزان المستخدمة لها معنى صرفي معروف واحد:
//     فعل/يفعل (مضارع) = الفعل الثلاثي المجرّد وعائلة مضارعه
//     (يُفْعِل، يَفْعُل، يَفْعِل، يَفْعَل)؛ فعّل/يفعّل =
//     المزيد بتضعيف العين ومضارعه؛ فاعل/يفاعل = اسم الفاعل
//     ومضارع فاعلَ؛ أفعل/تفعّل/تفاعل/انفعل/افتعل/استفعل =
//     صيغ الأفعال المزيدة؛ مستفعل = اسم المفعول من استفعلَ؛
//     فاعلة/فاعلون/فاعلين/مفعولة = صيغ اسم الفاعل والمفعول؛
//     مفعول = اسم المفعول؛ مفعّل = اسم الفاعل من (فعَّلَ)؛
//     فعّال = صيغة مبالغة؛ فعيل = مبالغة أو صفة مشبهة؛
//     مفعل/مفعلة = اسم المكان أو الزمان أو الآلة؛ تفعل =
//     الفعل الخماسي (تفعّل) للمطاوعة أو التكلّف؛ أفعال
//     ومفاعل وفواعل وفعائل ومفاعيل وأفاعل = جمع تكسير؛
//     تفعيل/افتعال/استفعال/انفعال/مفاعلة = مصادر الأفعال
//     (فعّل/افتعلَ/استفعلَ/انفعلَ/فاعلَ).
//   * أفعلاء لها معنى معروف (جمع تكسير لفعيل) لكن بلا كلمات
//     في البيانات، فلا تظهر في المخرج أصلًا.
// - count: عدد الكلمات على الوزن ده في الموقع كله.
// - examples: أعلى 3 كلمات على الوزن (بالعدد تنازليًا، ثم أبجديًا
//   عند التعادل) — كل مثال {word, root} حقيقي من البيانات،
//   وكل مثال لينك يفتح صفحة جذره. لو الوزن له أقل من 3 كلمات
//   يظهر الموجود فقط — لا يُخترع مثال.
//
// الفحص قبل الكتابة: مجموع counts = كلمات ذات الوزن في
// derivatives/index.json؛ وكل مثال كلمة حقيقية في مشتقات جذره
// ووزنها هو الوزن نفسه؛ ولا وزن خارج جدول الأوزان الصارم؛ والترتيب
// بالأكثر كلمات أولًا.
//
// التشغيل: node scripts/build-weights.mjs
// يُستدعى بعد node scripts/build-derivatives.mjs.

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const derivDir = join(projectRoot, 'data', 'derivatives');
const outPath = join(projectRoot, 'data', 'weights.json');

// ترتيب جدول الأوزان الصارم (الأطول أولًا، ثم الأكثر حروفًا
// ثابتة، ثم الأكثر مطابقة حرفية، ثم ترتيب القائمة) — للتعادل
// فقط في ترتيب الملف المجمّع.
const WEIGHT_ORDER = [
  'استفعال', 'استفعل', 'مستفعل', 'فاعلون', 'فاعلين', 'مفعولة',
  'مفاعيل', 'مفاعلة', 'افتعال', 'انفعال', 'أفعلاء',
  'يفاعل', 'تفاعل', 'انفعل', 'افتعل', 'فاعلة', 'مفعول', 'مفعّل', 'فعالة',
  'فعّال', 'مفعال', 'مفعلة', 'أفعال', 'فعلان', 'فواعل', 'فعائل', 'أفاعل',
  'مفاعل', 'تفعيل', 'يفعّل', 'تفعّل',
  'فاعل', 'يفعل (مضارع)', 'أفعل', 'فعيل', 'فعال', 'فعول', 'مفعل', 'تفعل',
  'فعلة', 'فعّل', 'فعل',
];

// المعاني العامة — سطر واحد لكل وزن، التعريفات الصرفية المعروفة
// فقط. الأوزان الخمسة الغائبة عمدًا (فعال، فعالة، فعول، مفعال،
// فعلة) بلا معنى عام واحد مؤكد: كل منها يغطي أكثر من
// وظيفة صرفية (مصدر واسم وجمع ومبالغة) فلا سطر واحد يجمعها —
// فتُترك بلا meaning (صفحة الأوزان تخفي سطر المعنى حينها).
// فعلة غائبة لنفس السبب القديم (اسم المرّة واسم الهيئة واسم
// عادي). معنى «فعلان» من المستخدم نفسه («صيغة للمبالغة أو
// الصفة المشبهة» — نفس وصف فعيل). باقي الأوزان المستخدمة لها
// معنى صرفي معروف واحد.
// أفعلاء لها معنى معروف (جمع تكسير لفعيل) لكن بلا كلمات في
// البيانات، فلا تظهر في المخرج أصلًا.
const WEIGHT_MEANINGS = {
  'فعل': 'صيغة الفعل الثلاثي المجرّد',
  'فعّل': 'صيغة الفعل المزيد بتضعيف العين (فعَّلَ)',
  'فاعل': 'اسم الفاعل؛ من قام بالفعل',
  'يفعل (مضارع)': 'المضارع — عائلة صيغ المضارع (يُفْعِل، يَفْعُل، يَفْعِل، يَفْعَل)',
  'يفعّل': 'المضارع من الفعل المزيد بتضعيف العين (فعَّلَ)',
  'يفاعل': 'المضارع من الفعل المزيد بالألف (فاعلَ)',
  'أفعل': 'صيغة الفعل المزيد بالهمزة (أفعلَ)',
  'تفعّل': 'صيغة الفعل المزيد بالتاء والتضعيف (تفعَّلَ)',
  'تفاعل': 'صيغة الفعل المزيد بالتاء والألف (تفاعلَ)؛ للمشاركة',
  'انفعل': 'صيغة الفعل المزيد بالنون (انفعلَ)؛ للمطاوعة',
  'افتعل': 'صيغة الفعل المزيد بالهمزة والتاء (افتعلَ)',
  'استفعل': 'صيغة الفعل المزيد بالسين والتاء (استفعلَ)؛ للطلب أو التحوّل',
  'مستفعل': 'اسم المفعول من الفعل (استفعلَ)',
  'فاعلة': 'اسم الفاعل بصيغة المؤنث',
  'فاعلون': 'جمع اسم الفاعل (جمع المذكر السالم)',
  'فاعلين': 'جمع اسم الفاعل (نصبًا وجرًا)',
  'مفعول': 'اسم المفعول؛ من وقع عليه الفعل',
  'مفعولة': 'اسم المفعول بصيغة المؤنث',
  'مفعّل': 'اسم الفاعل من الفعل (فعَّلَ)',
  'فعيل': 'صيغة للمبالغة أو الصفة المشبهة',
  'فعلان': 'صيغة للمبالغة أو الصفة المشبهة',
  'فعّال': 'صيغة مبالغة؛ لمن يكثر منه الفعل',
  'مفعل': 'اسم المكان أو الزمان أو الآلة',
  'مفعلة': 'اسم المكان أو الآلة',
  'تفعل': 'الفعل الخماسي (تفعّل)؛ للمطاوعة أو التكلّف',
  'أفعال': 'جمع تكسير',
  'أفعلاء': 'جمع تكسير (جمع فعيل)',
  'مفاعل': 'جمع تكسير (جمع مفعَل)',
  'فواعل': 'جمع تكسير',
  'فعائل': 'جمع تكسير',
  'مفاعيل': 'جمع تكسير',
  'أفاعل': 'جمع تكسير',
  'تفعيل': 'مصدر الفعل (فعَّل)',
  'افتعال': 'مصدر الفعل (افتعلَ)',
  'استفعال': 'مصدر الفعل (استفعلَ)؛ للطلب أو التحوّل',
  'انفعال': 'مصدر الفعل (انفعلَ)؛ للمطاوعة',
  'مفاعلة': 'مصدر الفعل (فاعلَ)؛ للمشاركة',
};

function fail(msg) {
  console.error(`خطأ: ${msg}`);
  process.exit(1);
}

const derivIndex = JSON.parse(readFileSync(join(derivDir, 'index.json'), 'utf8'));
const meta = derivIndex.meta || {};
const expectedWith = meta.wordsWithPattern;
const expectedWithout = meta.wordsWithoutPattern;
const expectedTotal = meta.totalLemmas;
if (typeof expectedWith !== 'number' || typeof expectedWithout !== 'number' || typeof expectedTotal !== 'number') {
  fail('meta المشتقات بلا إحصاءات الأوزان (wordsWithPattern/wordsWithoutPattern/totalLemmas) — شغّل node scripts/build-derivatives.mjs أولًا');
}

const perWeight = new Map(); // weight -> [{word, root, count}]
const seen = new Set(); // word|root — الكلمة الواحدة لجذر واحد فقط
for (const file of readdirSync(derivDir).filter((f) => f !== 'index.json').sort()) {
  const list = JSON.parse(readFileSync(join(derivDir, file), 'utf8'));
  for (const entry of list) {
    for (const lm of entry.lemmas) {
      if (!lm.pattern) continue;
      if (!WEIGHT_ORDER.includes(lm.pattern)) {
        fail(`الكلمة «${lm.word}» (جذر ${entry.root}) وزنها «${lm.pattern}» ليس في جدول الأوزان الصارم`);
      }
      const key = `${lm.word}|${entry.root}`;
      if (seen.has(key)) fail(`الكلمة «${lm.word}» مكررة للجذر ${entry.root} في ملفات المشتقات`);
      seen.add(key);
      if (!perWeight.has(lm.pattern)) perWeight.set(lm.pattern, []);
      perWeight.get(lm.pattern).push({ word: lm.word, root: entry.root, count: lm.count });
    }
  }
}

const weights = [...perWeight.entries()].map(([weight, items]) => {
  const sorted = [...items].sort((a, b) => (b.count - a.count) || (a.word < b.word ? -1 : a.word > b.word ? 1 : 0));
  return {
    weight,
    meaning: Object.prototype.hasOwnProperty.call(WEIGHT_MEANINGS, weight) ? WEIGHT_MEANINGS[weight] : null,
    count: items.length,
    examples: sorted.slice(0, 3).map(({ word, root }) => ({ word, root })),
  };
});
weights.sort((a, b) => (b.count - a.count) || (WEIGHT_ORDER.indexOf(a.weight) - WEIGHT_ORDER.indexOf(b.weight)));

const totalWith = weights.reduce((n, w) => n + w.count, 0);
if (totalWith !== expectedWith) {
  fail(`مجموع كلمات الأوزان ${totalWith} لا يساوي كلمات ذات الوزن في meta المشتقات ${expectedWith}`);
}
if (expectedWith + expectedWithout !== expectedTotal) {
  fail(`أعداد الأوزان في meta المشتقات لا تجمع: ${expectedWith} + ${expectedWithout} ≠ ${expectedTotal}`);
}
let biggestWeight = null;
let biggestCount = 0;
for (const w of weights) {
  if (w.count > biggestCount) { biggestCount = w.count; biggestWeight = w.weight; }
}
if (biggestWeight !== meta.biggestWeight || biggestCount !== meta.biggestCount) {
  fail(`أكبر وزن في المجمّع («${biggestWeight}» ${biggestCount}) لا يطابق meta المشتقات («${meta.biggestWeight}» ${meta.biggestCount})`);
}
for (const w of weights) {
  if (w.examples.length === 0 || w.examples.length > 3) {
    fail(`الوزن «${w.weight}» له ${w.examples.length} أمثلة — المطلوب 1 إلى 3 أمثلة حقيقية`);
  }
  for (const ex of w.examples) {
    if (typeof ex.word !== 'string' || ex.word.trim() === '' || typeof ex.root !== 'string' || ex.root.trim() === '') {
      fail(`مثال غير صالح في الوزن «${w.weight}»: ${JSON.stringify(ex)}`);
    }
  }
  if (w.meaning !== null && (typeof w.meaning !== 'string' || w.meaning.trim() === '' || w.meaning.includes('\n'))) {
    fail(`معنى الوزن «${w.weight}» يجب أن يكون سطرًا واحدًا غير فارغ أو غائبًا تمامًا`);
  }
}

const out = {
  meta: {
    totalWords: expectedTotal,
    withPattern: expectedWith,
    withoutPattern: expectedWithout,
    weightsUsed: weights.length,
    biggestWeight,
    biggestCount,
    builtAt: new Date().toISOString(),
  },
  weights,
};
writeFileSync(outPath, JSON.stringify(out, null, 2) + '\n', 'utf8');

console.log('الأوزان (data/weights.json):');
console.log(`  كلمات: ${expectedTotal} — لها وزن: ${expectedWith} — بلا وزن: ${expectedWithout}`);
console.log(`  أوزان مستخدمة: ${weights.length} — أكبرها «${biggestWeight}» (${biggestCount} كلمة)`);
weights.forEach((w) => {
  console.log(`  ${w.weight}: ${w.count} كلمة — أمثلة: ${w.examples.map((e) => `${e.word} (${e.root})`).join('، ')}${w.meaning ? '' : ' — بلا معنى'}`);
});
