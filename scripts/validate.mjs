// validate.mjs — نظام جودة بيانات «أرومة»
// يقرأ data/roots.json ويتحقق من اكتمال كل جذر، ويطبع تقريرًا بالأخطاء،
// ويوقف البناء (exit code 1) لو وُجد أي خطأ.
//
// مستويان للبيانات (tier):
// - "verified": الجذور الموثّقة المحتوى — تُفحص بالكامل (الفحوص أدناه).
// - "basic": جذور مستوردة من فهرس لسان العرب ولم تُوثَّق معانيها بعد —
//   تُفحص سلامة بنيتها فقط (root و letters و kind)، ويُمنع منعًا باتًّا
//   أن تحمل أي محتوى مولّد (gloss أو senses أو forms أو timeline أو
//   أمثلة): أي حقل غير موجود في مصدر الاستيراد يبقى فارغًا حتى
//   التوثيق اليدوي. الاستثناء الوحيد: quranCount — عدد ورود الجذر في
//   القرآن، وquranWords — كلمات الجذر في القرآن، وهما بيانات مستوردة
//   من «المدوّنة القرآنية» عبر scripts/import-quran.mjs و
//   scripts/import-quran-words.mjs لا محتوى مولّدًا، ويُشترط أن يكون
//   quranCount رقمًا وأن تكون quranWords مصفوفة {form, count} بحد
//   أقصى 12 كلمة مرتبة بالعدد تنازليًا.
//
// قاعدة النسبة الصارمة: لا يُنسب معنى أو محطة إلى معجم إلا بنصّ منقول
// (quote) من ذلك المعجم. أي sense أو محطة timeline مصدرها اسم
// معجم وquote بتاعها فاضي → خطأ يوقف البناء. البديل الصحيح في هذه
// الحالة أن يكون المصدر «مسودة — لم تُراجَع».
//
// وحقل quoteType يبيّن نوع النقل في كل مرة: «حرفي» = نصّ المعجم
// بكلماته، و«بالمعنى» = ملخّص حديث لمعناه لا يُدَّعى أنه لفظه.
// quoteType لازم يكون موجودًا في كل sense ومحطة، وقيمته واحدة من
// القيمتين فقط، وادّعاء «حرفي» بلا quote فاضي → خطأ يوقف البناء.
//
// التشغيل: node scripts/validate.mjs
// يُستدعى قبل البناء/النشر، فلا تصل بيانات ناقصة إلى المستخدمين.

import { readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const dataPath = join(__dirname, '..', 'data', 'roots.json');

const errors = [];

function isEmpty(value) {
  if (value === null || value === undefined) return true;
  if (typeof value === 'string') return value.trim() === '';
  if (Array.isArray(value)) return value.length === 0;
  return false;
}

function requireField(obj, field, where) {
  if (!(field in obj) || isEmpty(obj[field])) {
    errors.push(`${where}: الحقل «${field}» مفقود أو فارغ`);
    return false;
  }
  return true;
}

// — قاعدة النسبة الصارمة —
const DRAFT_SOURCE = 'مسودة — لم تُراجَع';
const DICTIONARY_SOURCES = [
  'مقاييس اللغة',
  'لسان العرب',
  'المعجم الوسيط',
  'معجم اللغة العربية المعاصرة',
];

function isDictionarySource(source) {
  if (typeof source !== 'string') return false;
  return DICTIONARY_SOURCES.some((name) => source.includes(name));
}

function hasQuote(obj) {
  return typeof obj.quote === 'string' && obj.quote.trim() !== '';
}

function checkAttribution(obj, where) {
  // حقل quote لازم يكون موجودًا أصلًا (يجوز أن يكون فارغًا لو المعنى مولّد/مسودة)
  if (!('quote' in obj)) {
    errors.push(`${where}: الحقل «quote» مفقود — كل sense ومحطة timeline لازم يكون فيها quote (نص منقول حرفيًا، أو فارغ لو مسودة)`);
    return;
  }
  if (typeof obj.quote !== 'string') {
    errors.push(`${where}: الحقل «quote» يجب أن يكون نصًا (القيمة الحالية: ${JSON.stringify(obj.quote)})`);
    return;
  }
  if (isDictionarySource(obj.source) && !hasQuote(obj)) {
    errors.push(`${where}: نسبة إلى معجم بدون نص منقول — المصدر «${obj.source}» اسم معجم لكن quote فارغ. إما املأ quote بالنص المنقول حرفيًا من المعجم، أو غيّر source إلى «${DRAFT_SOURCE}»`);
  }
}

// — نوع النقل: quoteType — «حرفي» أو «بالمعنى» فقط —
const QUOTE_TYPES = ['حرفي', 'بالمعنى'];

function checkQuoteType(obj, where) {
  if (!('quoteType' in obj)) {
    errors.push(`${where}: الحقل «quoteType» مفقود — كل sense ومحطة timeline لازم يبيّن نوع النقل: «حرفي» (نصّ المعجم بكلماته) أو «بالمعنى» (ملخّص لمعناه)`);
    return;
  }
  if (!QUOTE_TYPES.includes(obj.quoteType)) {
    errors.push(`${where}: الحقل «quoteType» قيمته «${obj.quoteType}» غير صالحة — القيم المسموحة: «حرفي» أو «بالمعنى» فقط`);
    return;
  }
  if (obj.quoteType === 'حرفي' && !hasQuote(obj)) {
    errors.push(`${where}: quoteType «حرفي» لكن quote فارغ — ادّعاء النقل الحرفي يستلزم نصًّا منقولًا؛ إما املأ quote بنصّ المعجم بكلماته، أو غيّر quoteType إلى «بالمعنى»`);
  }
}

// — كلمات الجذر في القرآن: بيانات مستوردة من «المدوّنة القرآنية»
// (scripts/import-quran-words.mjs) لا محتوى مولّد — مصفوفة من
// {form, count}، بحد أقصى 12 كلمة، مرتبة بالعدد تنازليًا
function checkQuranWords(entry, where) {
  if (!('quranWords' in entry) || entry.quranWords === undefined) return;
  if (!Array.isArray(entry.quranWords)) {
    errors.push(`${where}: الحقل «quranWords» يجب أن يكون مصفوفة (القيمة الحالية: ${JSON.stringify(entry.quranWords)})`);
    return;
  }
  if (entry.quranWords.length > 12) {
    errors.push(`${where}: عدد كلمات «quranWords» هو ${entry.quranWords.length} — الحد الأقصى 12 كلمة`);
  }
  let prev = Infinity;
  entry.quranWords.forEach((w, j) => {
    const ww = `${where} — quranWord رقم ${j + 1}`;
    if (!w || typeof w !== 'object') {
      errors.push(`${ww}: إدخال غير صالح (ليس كائنًا)`);
      return;
    }
    if (typeof w.form !== 'string' || w.form.trim() === '') {
      errors.push(`${ww}: الحقل «form» يجب أن يكون نصًا غير فارغ (القيمة الحالية: ${JSON.stringify(w.form)})`);
    }
    if (typeof w.count !== 'number' || Number.isNaN(w.count) || w.count < 0) {
      errors.push(`${ww}: الحقل «count» يجب أن يكون رقمًا غير سالب (القيمة الحالية: ${JSON.stringify(w.count)})`);
    } else if (w.count > prev) {
      errors.push(`${ww}: الكلمات ليست مرتبة بالعدد تنازليًا (${w.count} بعد ${prev})`);
    } else {
      prev = w.count;
    }
  });
}

let raw;
try {
  raw = readFileSync(dataPath, 'utf8');
} catch (e) {
  console.error(`✗ تعذّر قراءة ملف البيانات: ${dataPath}`);
  console.error(`  ${e.message}`);
  process.exit(1);
}

let roots;
try {
  roots = JSON.parse(raw);
} catch (e) {
  console.error('✗ ملف data/roots.json ليس JSON صالحًا:');
  console.error(`  ${e.message}`);
  process.exit(1);
}

if (!Array.isArray(roots) || roots.length === 0) {
  console.error('✗ data/roots.json يجب أن يكون مصفوفة غير فارغة من الجذور');
  process.exit(1);
}

roots.forEach((entry, i) => {
  const label = entry && entry.root ? `الجذر «${entry.root}»` : `الجذر رقم ${i + 1}`;
  const where = label;

  if (!entry || typeof entry !== 'object') {
    errors.push(`${where}: إدخال غير صالح (ليس كائنًا)`);
    return;
  }

  // — جذور أساسية (tier: "basic"): فحص البنية فقط + منع أي محتوى مولّد —
  if (entry.tier === 'basic') {
    requireField(entry, 'root', where);
    if (!Array.isArray(entry.letters) || entry.letters.length === 0) {
      errors.push(`${where}: الحقل «letters» مفقود أو فارغ`);
    } else if (typeof entry.root === 'string' && entry.letters.join('') !== entry.root) {
      errors.push(`${where}: letters لا تطابق حروف root`);
    }
    if (!['ثلاثي', 'رباعي', 'خماسي'].includes(entry.kind)) {
      errors.push(`${where}: الحقل «kind» يجب أن يكون «ثلاثي» أو «رباعي» أو «خماسي» (القيمة الحالية: ${JSON.stringify(entry.kind)})`);
    }
    if (entry.verifiedBy !== '') {
      errors.push(`${where}: جذر أساسي وverifiedBy معبّأ — إما وثّقه بالكامل واجعله tier:"verified" أو اترك verifiedBy فارغًا`);
    }
    if ('gloss' in entry && !isEmpty(entry.gloss)) {
      errors.push(`${where}: جذر أساسي يحمل «gloss» — ممنوع توليد محتوى للجذور الأساسية؛ يبقى الحقل فارغًا حتى التوثيق من المعاجم`);
    }
    // quranCount مسموح للجذر الأساسي: عدد مستورد من «المدوّنة القرآنية»
    // (scripts/import-quran.mjs) لا محتوى مولّد — بشرط أن يكون رقمًا
    if ('quranCount' in entry && entry.quranCount !== undefined &&
        (typeof entry.quranCount !== 'number' || Number.isNaN(entry.quranCount) || entry.quranCount < 0)) {
      errors.push(`${where}: الحقل «quranCount» يجب أن يكون رقمًا غير سالب (القيمة الحالية: ${JSON.stringify(entry.quranCount)})`);
    }
    // quranWords مسموحة للجذر الأساسي: كلمات مستوردة من «المدوّنة القرآنية»
    // (scripts/import-quran-words.mjs) لا محتوى مولّد — بحد أقصى 12 كلمة مرتبة تنازليًا
    checkQuranWords(entry, where);
    ['senses', 'forms', 'examples', 'timeline'].forEach((f) => {
      if (f in entry && !(Array.isArray(entry[f]) && entry[f].length === 0)) {
        errors.push(`${where}: جذر أساسي يحمل «${f}» غير فارغ — ممنوع توليد محتوى للجذور الأساسية؛ يبقى الحقل فارغًا حتى التوثيق من المعاجم`);
      }
    });
    return;
  }

  // — الحقول الأساسية —
  requireField(entry, 'root', where);
  requireField(entry, 'gloss', where);
  if (!Array.isArray(entry.letters) || entry.letters.length === 0) {
    errors.push(`${where}: الحقل «letters» مفقود أو فارغ`);
  } else {
    entry.letters.forEach((ch, j) => {
      if (isEmpty(ch)) errors.push(`${where}: letters[${j}] فارغ`);
    });
  }

  // — quranCount رقم —
  if (typeof entry.quranCount !== 'number' || Number.isNaN(entry.quranCount)) {
    errors.push(`${where}: الحقل «quranCount» يجب أن يكون رقمًا (القيمة الحالية: ${JSON.stringify(entry.quranCount)})`);
  }

  // — quranWords: كلمات الجذر في القرآن (مستوردة، بحد أقصى 12، مرتبة تنازليًا) —
  checkQuranWords(entry, where);

  // — senses: ٣ معانٍ على الأقل، وكل sense فيه source و text و quote —
  // text = نص المعنى، quote = النص المنقول حرفيًا من المعجم أو فارغ لو مولّد
  if (!Array.isArray(entry.senses)) {
    errors.push(`${where}: الحقل «senses» مفقود — كل جذر يحتاج 3 معانٍ (senses) على الأقل`);
  } else {
    if (entry.senses.length < 3) {
      errors.push(`${where}: عدد senses هو ${entry.senses.length} — المطلوب 3 على الأقل`);
    }
    entry.senses.forEach((sense, j) => {
      const sw = `${where} — sense رقم ${j + 1}`;
      if (!sense || typeof sense !== 'object') {
        errors.push(`${sw}: sense غير صالح`);
        return;
      }
      requireField(sense, 'text', sw);
      requireField(sense, 'source', sw);
      checkAttribution(sense, sw);
      checkQuoteType(sense, sw);
    });
  }

  // — forms: كل مشتق فيه word و pattern و type و meaning —
  if (!Array.isArray(entry.forms) || entry.forms.length === 0) {
    errors.push(`${where}: الحقل «forms» مفقود أو فارغ`);
  } else {
    entry.forms.forEach((form, j) => {
      const fw = `${where} — form رقم ${j + 1}${form && form.word ? ` «${form.word}»` : ''}`;
      if (!form || typeof form !== 'object') {
        errors.push(`${fw}: form غير صالح`);
        return;
      }
      ['word', 'pattern', 'type', 'meaning'].forEach((f) => requireField(form, f, fw));
    });
  }

  // — timeline: ٤ محطات بالضبط، وكل محطة فيها era و meaning و source و quote —
  if (!Array.isArray(entry.timeline)) {
    errors.push(`${where}: الحقل «timeline» مفقود — كل جذر يحتاج 4 محطات`);
  } else {
    if (entry.timeline.length !== 4) {
      errors.push(`${where}: عدد محطات timeline هو ${entry.timeline.length} — المطلوب 4 محطات بالضبط`);
    }
    entry.timeline.forEach((station, j) => {
      const tw = `${where} — محطة timeline رقم ${j + 1}${station && station.era ? ` «${station.era}»` : ''}`;
      if (!station || typeof station !== 'object') {
        errors.push(`${tw}: محطة غير صالحة`);
        return;
      }
      ['era', 'meaning', 'source'].forEach((f) => requireField(station, f, tw));
      checkAttribution(station, tw);
      checkQuoteType(station, tw);
    });
  }

  // — examples: لا أمثلة فارغة —
  if (Array.isArray(entry.examples)) {
    entry.examples.forEach((ex, j) => {
      if (isEmpty(ex)) errors.push(`${where}: examples[${j}] فارغ`);
    });
  }

  // ملحوظة: «verifiedBy» حقل اختياري بطبيعته — فارغًا يعني «مراجعة أولية»
  // ولم يُراجَع لغويًا بعد، فلا يُعدّ خطأ. أي قيمة غير فارغة تعني جذرًا مراجَعًا.
});

// — التقرير —
console.log(`فحص جودة البيانات — data/roots.json`);
console.log(`عدد الجذور المفحوصة: ${roots.length}`);

if (errors.length > 0) {
  console.error(`\n✗ فشل التحقق: وُجد ${errors.length} خطأ:`);
  errors.forEach((e, i) => console.error(`  ${i + 1}. ${e}`));
  console.error('\nأوقف البناء: صلّح الأخطاء أعلاه ثم أعد التشغيل.');
  process.exit(1);
}

const verifiedCount = roots.filter((r) => r && r.tier !== 'basic').length;
const basicCount = roots.length - verifiedCount;
console.log(`  منها ${verifiedCount} جذرًا موثّقًا (verified) و${basicCount} جذرًا أساسيًا (basic)`);
console.log('✓ صفر أخطاء — الجذور الموثّقة مكتملة: root و gloss، و3 senses (source/text/quote/quoteType) لكل جذر، وكل form مكتمل، وtimeline من 4 محطات (era/meaning/source/quote/quoteType)، وquranCount رقم، ولا حقل فارغ، ولا معنى أو محطة منسوبة لمعجم بدون quote، وكل quoteType قيمته «حرفي» أو «بالمعنى» ولا ادّعاء حرفي بلا نصّ. والجذور الأساسية سليمة البنية (root وletters وkind) بلا أي محتوى مولّد — وquranCount فيها، حيث وُجد، رقم مستورد من «المدوّنة القرآنية».');
process.exit(0);
