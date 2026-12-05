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

import { readFileSync, readdirSync } from 'node:fs';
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

// — فهرس آيات القرآن (data/quran.json): يُبنى بـ scripts/build-quran.mjs —
// verses: {"سورة:آية": "<نص الآية حرفيًا>"}، وbyRoot: {"ك-ت-ب": ["2:2", ...]}
// بقوائم مرتبة ترتيبًا قانونيًا. الفحص: 6,236 آية، وكل مفتاح byRoot
// جذر موجود في roots.json، وكل آية في القوائم موجودة في verses،
// وكل قائمة غير فارغة ومرتبة بلا تكرار.
const quranPath = join(__dirname, '..', 'data', 'quran.json');
let quranRaw;
try {
  quranRaw = readFileSync(quranPath, 'utf8');
} catch (e) {
  errors.push(`ملف data/quran.json غير موجود — شغّل node scripts/build-quran.mjs أولًا (${e.message})`);
}
let quran = null;
if (quranRaw !== undefined) {
  try {
    quran = JSON.parse(quranRaw);
  } catch (e) {
    errors.push(`ملف data/quran.json ليس JSON صالحًا: ${e.message}`);
  }
}
if (quran) {
  const qwhere = 'فهرس الآيات (data/quran.json)';
  if (!quran.verses || typeof quran.verses !== 'object' || Array.isArray(quran.verses)) {
    errors.push(`${qwhere}: الحقل «verses» مفقود أو ليس كائنًا`);
  } else if (Object.keys(quran.verses).length !== 6236) {
    errors.push(`${qwhere}: عدد الآيات هو ${Object.keys(quran.verses).length} — المتوقع 6,236 آية`);
  }
  if (!quran.byRoot || typeof quran.byRoot !== 'object' || Array.isArray(quran.byRoot)) {
    errors.push(`${qwhere}: الحقل «byRoot» مفقود أو ليس كائنًا`);
  } else {
    // جذورنا بالصيغة بشرطة (حروف letters مفصولة بـ «-»)
    const ourHyphenated = new Set();
    roots.forEach((entry) => {
      if (!entry || typeof entry.root !== 'string') return;
      const letters = Array.isArray(entry.letters) && entry.letters.length
        ? entry.letters
        : entry.root.split('');
      ourHyphenated.add(letters.join('-'));
    });
    const verseKeyRe = /^\d+:\d+$/;
    Object.entries(quran.byRoot).forEach(([root, keys]) => {
      const rw = `${qwhere} — الجذر «${root}»`;
      if (!ourHyphenated.has(root)) {
        errors.push(`${rw}: الجذر غير موجود في data/roots.json — الفهرس يجب أن يشمل جذورنا فقط`);
      }
      if (!Array.isArray(keys) || keys.length === 0) {
        errors.push(`${rw}: قائمة الآيات مفقودة أو فارغة`);
        return;
      }
      let prev = null;
      const seenKeys = new Set();
      keys.forEach((k) => {
        if (typeof k !== 'string' || !verseKeyRe.test(k)) {
          errors.push(`${rw}: مفتاح آية غير صالح «${k}» — الصيغة «سورة:آية» (مثال «2:2»)`);
          return;
        }
        if (quran.verses && !(k in quran.verses)) {
          errors.push(`${rw}: الآية «${k}» غير موجودة في verses`);
        }
        if (seenKeys.has(k)) {
          errors.push(`${rw}: الآية «${k}» مكررة في القائمة`);
        }
        seenKeys.add(k);
        if (prev !== null) {
          const [ps, pv] = prev.split(':').map(Number);
          const [s, v] = k.split(':').map(Number);
          if (s < ps || (s === ps && v <= pv)) {
            errors.push(`${rw}: القائمة ليست مرتبة ترتيبًا قانونيًا («${k}» بعد «${prev}»)`);
          }
        }
        prev = k;
      });
    });
    // كل آية في verses يجب أن تكون نصًا غير فارغ
    if (quran.verses && typeof quran.verses === 'object') {
      Object.entries(quran.verses).forEach(([k, text]) => {
        if (typeof text !== 'string' || text.trim() === '') {
          errors.push(`${qwhere}: نص الآية «${k}» فارغ أو ليس نصًا`);
        }
      });
    }
  }
}

// — فهرس صيغ الكلمات القرآنية (data/word-index.json): يُبنى بـ
// scripts/build-word-index.mjs من ملفات التحليل الصرفي — كائن مسطّح
// { "صيغة مطبّعة": "جذر-بشرطة" }، صيغة واحدة ← جذر واحد (الأكثر
// ورودًا عند التعارض). الفحص: كل مفتاح نص غير فارغ، وكل قيمة جذر
// موجود في roots.json، ولا صيغة تكررت (مفاتيح JSON فريدة بطبيعتها).
const wordIndexPath = join(__dirname, '..', 'data', 'word-index.json');
let wordIndexRaw;
try {
  wordIndexRaw = readFileSync(wordIndexPath, 'utf8');
} catch (e) {
  errors.push(`ملف data/word-index.json غير موجود — شغّل node scripts/build-word-index.mjs أولًا (${e.message})`);
}
let wordIndex = null;
if (wordIndexRaw !== undefined) {
  try {
    wordIndex = JSON.parse(wordIndexRaw);
  } catch (e) {
    errors.push(`ملف data/word-index.json ليس JSON صالحًا: ${e.message}`);
  }
}
if (wordIndex) {
  const wwhere = 'فهرس صيغ الكلمات (data/word-index.json)';
  if (!wordIndex || typeof wordIndex !== 'object' || Array.isArray(wordIndex)) {
    errors.push(`${wwhere}: يجب أن يكون كائنًا مسطّحًا {صيغة: جذر}`);
  } else {
    const ourHyphenated = new Set();
    roots.forEach((entry) => {
      if (!entry || typeof entry.root !== 'string') return;
      const letters = Array.isArray(entry.letters) && entry.letters.length
        ? entry.letters
        : entry.root.split('');
      ourHyphenated.add(letters.join('-'));
    });
    const wiEntries = Object.entries(wordIndex);
    if (wiEntries.length === 0) {
      errors.push(`${wwhere}: الفهرس فارغ`);
    }
    wiEntries.forEach(([form, root]) => {
      if (typeof form !== 'string' || form.trim() === '') {
        errors.push(`${wwhere}: مفتاح صيغة فارغ أو ليس نصًا (القيمة: ${JSON.stringify(root)})`);
      }
      if (typeof root !== 'string' || root.trim() === '') {
        errors.push(`${wwhere}: الصيغة «${form}» قيمتها فارغة أو ليست نصًا`);
      } else if (!ourHyphenated.has(root)) {
        errors.push(`${wwhere}: الصيغة «${form}» تشير إلى جذر «${root}» غير موجود في data/roots.json`);
      }
    });
  }
}

// — المعاجم (data/lexicons/): تُبنى بـ scripts/build-lexicons.mjs من
//   مجموعة MohamedRashad/arabic-roots — 28 ملف حرف + index.json
//   { meta, roots }. الفحص: meta فيها totalEntries وتاريخ البناء
//   ومصدر الداتا واسم الملف الأصلي؛ كل مدخل جذره موجود في
//   roots.json؛ ≤4 اقتباسات عربية + اقتباس إنجليزي اختياري واحد؛
//   لا تكرار لكتاب في الجذر نفسه؛ الكتب العربية بترتيب العرض؛
//   نص الاقتباس ≤400 حرف + «…»؛ رابط المصدر موجود؛ خريطة الفهرس
//   تطابق ملفات الحروف؛ ولا كلمة «مراجَع» في واجهة المعاجم (نقل
//   آلي موثّق من المصادر، ليست مراجعة بشرية).
const LEXICON_DIR = join(__dirname, '..', 'data', 'lexicons');
const LEXICON_SOURCE_URL = 'https://huggingface.co/datasets/MohamedRashad/arabic-roots/resolve/main/data/train-00000-of-00001.parquet';
const LEXICON_SOURCE_FILE = 'train-00000-of-00001.parquet';
const LEXICON_BOOKS_AR = [
  'لسان العرب لابن منظور',
  'تاج العروس لمرتضى الزبيدي',
  'القاموس المحيط للفيروزآبادي',
  'المحكم والمحيط الأعظم لابن سيده الأندلسي',
  'تاج اللغة وصِحاح العربية للجوهري',
  'أساس البلاغة للزمخشري',
  'كتاب العين للخليل بن أحمد الفراهيدي',
  'المفردات في غريب القرآن للراغب الأصفهاني',
];
const LEXICON_BOOK_EN = 'المعجم العربي الإنجليزي';
const LEXICON_BOOKS = new Set([...LEXICON_BOOKS_AR, LEXICON_BOOK_EN]);

let lexiconIndex = null;
const lexiconStats = { roots: 0, excerpts: 0, truncated: 0, english: 0, files: 0 };
{
  const lxWhere = 'المعاجم (data/lexicons)';
  const lxHyphenated = new Set();
  roots.forEach((entry) => {
    if (!entry || typeof entry.root !== 'string') return;
    const letters = Array.isArray(entry.letters) && entry.letters.length
      ? entry.letters
      : entry.root.split('');
    lxHyphenated.add(letters.join('-'));
  });
  let lxRaw;
  try {
    lxRaw = readFileSync(join(LEXICON_DIR, 'index.json'), 'utf8');
  } catch (e) {
    errors.push(`${lxWhere}: ملف index.json غير موجود — شغّل node scripts/build-lexicons.mjs أولًا (${e.message})`);
  }
  if (lxRaw !== undefined) {
    try {
      lexiconIndex = JSON.parse(lxRaw);
    } catch (e) {
      errors.push(`${lxWhere}: ملف index.json ليس JSON صالحًا: ${e.message}`);
    }
  }
  if (lexiconIndex) {
    // — meta: عدد المداخل + تاريخ البناء + مصدر الداتا + اسم الملف الأصلي —
    const meta = lexiconIndex.meta;
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
      errors.push(`${lxWhere}: الحقل «meta» مفقود في index.json — لازم يسجّل عدد المداخل وتاريخ البناء ومصدر الداتا واسم الملف الأصلي`);
    } else {
      if (meta.totalEntries !== 56606) {
        errors.push(`${lxWhere}: meta.totalEntries هو ${meta.totalEntries} — المتوقع 56,606 مدخلًا`);
      }
      if (typeof meta.builtAt !== 'string' || Number.isNaN(Date.parse(meta.builtAt))) {
        errors.push(`${lxWhere}: meta.builtAt «${meta.builtAt}» ليس تاريخًا صالحًا بصيغة ISO`);
      }
      if (meta.sourceUrl !== LEXICON_SOURCE_URL) {
        errors.push(`${lxWhere}: meta.sourceUrl لا يطابق رابط مصدر الداتا`);
      }
      if (meta.sourceFile !== LEXICON_SOURCE_FILE) {
        errors.push(`${lxWhere}: meta.sourceFile «${meta.sourceFile}» لا يطابق اسم الملف الأصلي`);
      }
    }
    // — خريطة الجذر ← ملف الحرف —
    const map = lexiconIndex.roots;
    const mapRoots = new Set();
    if (!map || typeof map !== 'object' || Array.isArray(map)) {
      errors.push(`${lxWhere}: الحقل «roots» مفقود أو ليس خريطة جذر ← ملف حرف في index.json`);
    } else {
      Object.entries(map).forEach(([root, file]) => {
        const rw = `${lxWhere} — خريطة الجذر «${root}»`;
        if (!lxHyphenated.has(root)) {
          errors.push(`${rw}: الجذر غير موجود في data/roots.json`);
        }
        const expectedFile = `${root.split('-')[0]}.json`;
        if (file !== expectedFile) {
          errors.push(`${rw}: ملف الحرف «${file}» لا يطابق الحرف الأول للجذر (المتوقع «${expectedFile}»)`);
        }
        mapRoots.add(root);
      });
      if (mapRoots.size === 0) errors.push(`${lxWhere}: خريطة «roots» في index.json فارغة`);
    }
    // — ملفات الحروف الـ28 —
    let files = null;
    try {
      files = readdirSync(LEXICON_DIR);
    } catch (e) {
      errors.push(`${lxWhere}: تعذّر قراءة مجلد data/lexicons (${e.message})`);
    }
    if (files) {
      const letterFiles = files.filter((f) => f !== 'index.json');
      lexiconStats.files = letterFiles.length;
      const expectedLetters = new Set();
      roots.forEach((entry) => {
        if (!entry || !Array.isArray(entry.letters) || !entry.letters.length) return;
        expectedLetters.add(entry.letters[0]);
      });
      if (letterFiles.length !== 28 || expectedLetters.size !== 28) {
        errors.push(`${lxWhere}: عدد ملفات الحروف هو ${letterFiles.length} (وحروف جذورنا ${expectedLetters.size}) — المتوقع 28 ملفًا`);
      }
      const seenInFiles = new Map(); // root → file
      letterFiles.forEach((file) => {
        const fw = `${lxWhere} — ملف «${file}»`;
        if (!/^[^\s]+\.json$/.test(file)) {
          errors.push(`${fw}: اسم ملف غير متوقع`);
          return;
        }
        let list;
        try {
          list = JSON.parse(readFileSync(join(LEXICON_DIR, file), 'utf8'));
        } catch (e) {
          errors.push(`${fw}: ليس JSON صالحًا (${e.message})`);
          return;
        }
        if (!Array.isArray(list)) {
          errors.push(`${fw}: يجب أن يكون مصفوفة مداخل`);
          return;
        }
        let prevRoot = null;
        list.forEach((entry, j) => {
          const ew = `${fw} — مدخل رقم ${j + 1}${entry && entry.root ? ` «${entry.root}»` : ''}`;
          if (!entry || typeof entry !== 'object') {
            errors.push(`${ew}: مدخل غير صالح`);
            return;
          }
          if (typeof entry.root !== 'string' || entry.root.trim() === '') {
            errors.push(`${ew}: الحقل «root» مفقود أو فارغ`);
            return;
          }
          if (!lxHyphenated.has(entry.root)) {
            errors.push(`${ew}: الجذر غير موجود في data/roots.json`);
          }
          if (entry.root.split('-')[0] + '.json' !== file) {
            errors.push(`${ew}: الجذر في ملف حرف لا يطابق حرفه الأول (الملف «${file}»)`);
          }
          if (seenInFiles.has(entry.root)) {
            errors.push(`${ew}: الجذر مكرر — ورد أيضًا في «${seenInFiles.get(entry.root)}»`);
          }
          seenInFiles.set(entry.root, file);
          if (prevRoot !== null && entry.root < prevRoot) {
            errors.push(`${ew}: المداخل ليست مرتبة أبجديًا بالجذر («${entry.root}» بعد «${prevRoot}»)`);
          }
          prevRoot = entry.root;
          lexiconStats.roots++;
          if (!Array.isArray(entry.excerpts) || entry.excerpts.length === 0) {
            errors.push(`${ew}: الحقل «excerpts» مفقود أو فارغ`);
            return;
          }
          if (entry.excerpts.length > 5) {
            errors.push(`${ew}: عدد الاقتباسات ${entry.excerpts.length} — الحد الأقصى 5 (4 عربية + 1 إنجليزي)`);
          }
          const seenBooks = new Set();
          let arabicCount = 0;
          let englishCount = 0;
          let prevOrder = -1;
          entry.excerpts.forEach((ex, k) => {
            const xw = `${ew} — اقتباس رقم ${k + 1}`;
            if (!ex || typeof ex !== 'object') {
              errors.push(`${xw}: اقتباس غير صالح`);
              return;
            }
            if (typeof ex.text !== 'string' || ex.text.trim() === '') {
              errors.push(`${xw}: نص الاقتباس «text» مفقود أو فارغ`);
            } else if (ex.text.length > 401) {
              errors.push(`${xw}: نص الاقتباس طوله ${ex.text.length} حرفًا — الحد الأقصى 400 حرف + «…»`);
            }
            if (typeof ex.book !== 'string' || !LEXICON_BOOKS.has(ex.book)) {
              errors.push(`${xw}: الكتاب «${ex.book}» غير معروف — الكتب المسموحة 9 فقط`);
            } else {
              if (seenBooks.has(ex.book)) {
                errors.push(`${xw}: الكتاب «${ex.book}» مكرر لنفس الجذر — اقتباس واحد لكل كتاب لكل جذر`);
              }
              seenBooks.add(ex.book);
              if (ex.book === LEXICON_BOOK_EN) {
                englishCount++;
                lexiconStats.english++;
              } else {
                arabicCount++;
                const order = LEXICON_BOOKS_AR.indexOf(ex.book);
                if (order <= prevOrder) {
                  errors.push(`${xw}: الكتب العربية ليست بترتيب العرض (لسان العرب أولًا ثم تاج العروس ثم القاموس ثم المحكم ثم الصحاح ثم أساس البلاغة ثم كتاب العين ثم المفردات)`);
                }
                prevOrder = order;
              }
            }
            if (typeof ex.source !== 'string' || !/^https?:\/\//.test(ex.source)) {
              errors.push(`${xw}: رابط المصدر «source» مفقود أو ليس رابطًا (القيمة: ${JSON.stringify(ex.source)})`);
            }
            if (typeof ex.text === 'string' && ex.text.endsWith('…')) lexiconStats.truncated++;
            lexiconStats.excerpts++;
          });
          if (arabicCount > 4) {
            errors.push(`${ew}: عدد الاقتباسات العربية ${arabicCount} — الحد الأقصى 4 كتب عربية`);
          }
          if (englishCount > 1) {
            errors.push(`${ew}: أكثر من اقتباس إنجليزي واحد للجذر نفسه`);
          }
        });
      });
      // — تطابق الخريطة مع ملفات الحروف —
      if (map && typeof map === 'object' && !Array.isArray(map)) {
        mapRoots.forEach((root) => {
          if (!seenInFiles.has(root)) {
            errors.push(`${lxWhere}: الجذر «${root}» في خريطة index.json بلا مدخل في ملف حرفه`);
          } else if (seenInFiles.get(root) !== map[root]) {
            errors.push(`${lxWhere}: الجذر «${root}» في ملف «${seenInFiles.get(root)}» لكن الخريطة تشير إلى «${map[root]}»`);
          }
        });
        seenInFiles.forEach((file, root) => {
          if (!mapRoots.has(root)) {
            errors.push(`${lxWhere}: الجذر «${root}» في ملف «${file}» بلا إدخال في خريطة index.json`);
          }
        });
      }
    }
  }
  // — واجهة المعاجم في index.html: لا كلمة «مراجَع» فيها، وشارة «موثّق من المصادر» موجودة —
  try {
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    const start = html.indexOf('<!-- المعاجم — بداية');
    const end = html.indexOf('<!-- المعاجم — نهاية -->');
    if (start === -1 || end === -1 || end <= start) {
      errors.push(`${lxWhere}: علامتا بداية/نهاية قسم المعاجم مفقودتان في index.html — الفحص لا يستطيع تحديد نطاق واجهة المعاجم`);
    } else {
      const block = html.slice(start, end);
      if (block.includes('مراجَع')) {
        errors.push(`${lxWhere}: كلمة «مراجَع» موجودة في واجهة المعاجم — ممنوعة؛ الاقتباسات نقل آلي موثّق من المصادر، ليست مراجعة بشرية`);
      }
      if (!html.includes('موثّق من المصادر')) {
        errors.push(`${lxWhere}: شارة «موثّق من المصادر» مفقودة من صفحة الجذر`);
      }
      if (!block.includes('ترجمة إنجليزي')) {
        errors.push(`${lxWhere}: عنوان «ترجمة إنجليزي» مفقود من قسم المعاجم`);
      }
    }
  } catch (e) {
    errors.push(`${lxWhere}: تعذّر قراءة index.html لفحص واجهة المعاجم (${e.message})`);
  }
}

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
console.log(`  فهرس الآيات: ${quran ? Object.keys(quran.verses || {}).length : 0} آية و${quran ? Object.keys(quran.byRoot || {}).length : 0} جذرًا مفهرسًا — كل مفتاح byRoot جذر موجود، وكل آية في القوائم موجودة في verses، وكل قائمة مرتبة ترتيبًا قانونيًا بلا تكرار.`);
console.log(`  فهرس صيغ الكلمات: ${wordIndex ? Object.keys(wordIndex).length : 0} صيغة — كل صيغة تشير إلى جذر واحد موجود في roots.json.`);
console.log(`  المعاجم: ${lexiconStats.roots} جذرًا في ${lexiconStats.files} ملف حرف — ${lexiconStats.excerpts} اقتباسًا (${lexiconStats.truncated} مقصوصًا بـ«…»، ${lexiconStats.english} إنجليزيًا) — كل اقتباس من كتاب معروف بلا تكرار، ونصه ≤400 حرف + «…»، ومصدره رابط أصلي، والكتب العربية بترتيب العرض، ولا «مراجَع» في واجهة المعاجم.`);
console.log('✓ صفر أخطاء — الجذور الموثّقة مكتملة: root و gloss، و3 senses (source/text/quote/quoteType) لكل جذر، وكل form مكتمل، وtimeline من 4 محطات (era/meaning/source/quote/quoteType)، وquranCount رقم، ولا حقل فارغ، ولا معنى أو محطة منسوبة لمعجم بدون quote، وكل quoteType قيمته «حرفي» أو «بالمعنى» ولا ادّعاء حرفي بلا نصّ. والجذور الأساسية سليمة البنية (root وletters وkind) بلا أي محتوى مولّد — وquranCount فيها، حيث وُجد، رقم مستورد من «المدوّنة القرآنية».');
process.exit(0);
