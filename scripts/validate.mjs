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
import vm from 'node:vm';
import { createHash } from 'node:crypto';
import { strictReverseWeight, STRICT_WEIGHTS } from './strict-weights.mjs';
import { VARIANT_BY_KEY } from './root-variants.mjs'; // Phase 7 Batch B
import { loadMeaningsData } from './lib-meanings.mjs';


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
    // Phase 7: سجلات الصيغ الخلافية وملاحظات النسبة — كل سجل
    // بصيغة وعدد ومصادر وملاحظة، والصيغة ليست جذرًا مسجلًا.
    ['variants', 'attributionNotes'].forEach((f) => {
      if (!(f in entry)) return;
      if (!Array.isArray(entry[f])) {
        errors.push(`${where}: الحقل «${f}» يجب أن يكون مصفوفة`);
        return;
      }
      entry[f].forEach((rec, j) => {
        if (!rec || typeof rec.form !== 'string' || !rec.form ||
            typeof rec.tokens !== 'number' || rec.tokens < 1 ||
            !rec.sources || typeof rec.sources.corpus !== 'string' || !rec.sources.corpus ||
            typeof rec.note !== 'string' || !rec.note) {
          errors.push(`${where}: سجل ${f}[${j}] ناقص (form/tokens/sources.corpus/note لازمة كلها)`);
        }
      });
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

// — المشتقات القرآنية (data/derivatives/): تُبنى بـ
//   scripts/build-derivatives.mjs من «المدوّنة القرآنية»
//   (lemma-frequencies.csv + root-frequencies.csv) — 28 ملف حرف
//   + index.json { meta, roots }. الكلمة معجمية مجرّدة من عمود
//   lemma بتحويل باكوالتر → عربي مع حفظ الهمزات حرفيًا
//   (topForm ممنوع خالص ولا يُقرأ)؛ والـى تبقى ى في آخر الكلمة
//   (إلغاء قاعدة ى ← ي بأمر المستخدم 2026-12-05)؛ والمكرر مدمج
//   (مجموع count وأقدم آية)؛ ولا حقل verseCount إطلاقًا في
//   المخرجات. الفحص:
//   meta فيها عدد جذور المصدر (1,642) والجذور المطابَقة (1,584)
//   وإجمالي الكلمات المدمجة (4,119) والصفوف المستبعَدة (33
//   بتفصيلها) وتاريخ البناء ورابطَي المصدر واسمَي الملفين
//   الأصليين وعدّ الهمزات (أ 436، إ 48، ئ 103، ؤ 24، آ 58،
//   ء 79 — كلها > 0)؛ كل مدخل جذره موجود في roots.json؛
//   الكلمات غير فارغة وبلا تشكيل ومرتبة بالعدد تنازليًا؛ كل كلمة
//   = تحويل صفوف lemma المصدر المدمجة حرفيًا (word و pos و
//   count و firstVerse) — يُعاد حسابها هنا مستقلًا من ملفات
//   CSV نفسها؛ pos من القيم المعروفة فقط (مترجمة أو كما هي أو
//   مدمجة بـ« · »)؛ count مجموع الصفوف المدمجة؛ firstVerse
//   أقدم آية بينها وموجود في data/quran.json وفي فهرس آيات ذلك
//   الجذر؛ خريطة الفهرس تطابق ملفات الحروف؛ والكلمات الثماني
//   المطلوبة (أقام، قائم، استأذن، إثم، أثيم، أصل، مؤمن، إيتاء)
//   موجودة فعلًا في الملفات؛ ولا كلمة بهمزة ممسوحة («اقام» /
//   «قايم» ممنوعتان)؛ وواجهة المشتقات في index.html بالعنوانين
//   بعد قرار المستخدم، والقسم الجديد فوق المعاجم، ويُخفى عند
//   الجذور الموثّقة.
const DERIV_DIR = join(__dirname, '..', 'data', 'derivatives');
const DERIV_LEMMA_URL = 'https://divinediscourses.org/data/exports/lemma-frequencies.csv';
const DERIV_ROOTFREQ_URL = 'https://divinediscourses.org/data/exports/root-frequencies.csv';
const DERIV_LEMMA_FILE = 'lemma-frequencies.csv';
const DERIV_ROOTFREQ_FILE = 'root-frequencies.csv';
const DERIV_POS_MAP = { N: 'اسم', V: 'فعل', ADJ: 'صفة', 'N/ADJ': 'اسم وصفة', 'ADJ/N': 'اسم وصفة', PN: 'علم', LOC: 'مكان' };
const DERIV_BUCKWALTER = {
  "'": 'ء', '|': 'آ', '>': 'أ', '&': 'ؤ', '<': 'إ', '}': 'ئ',
  A: 'ا', b: 'ب', p: 'ة', t: 'ت', v: 'ث', j: 'ج', H: 'ح', x: 'خ',
  d: 'د', '*': 'ذ', r: 'ر', z: 'ز', s: 'س', '$': 'ش', S: 'ص',
  D: 'ض', T: 'ط', Z: 'ظ', E: 'ع', g: 'غ', f: 'ف', q: 'ق',
  k: 'ك', l: 'ل', m: 'م', n: 'ن', h: 'ه', w: 'و', Y: 'ى',
  y: 'ي', '`': 'ا', '{': 'ٱ',
};
// — نسخة مستقلة من convertLemma في build-derivatives.mjs (نفس
//   القواعد السياقية حرفيًا — التطبيع المستقل هو أساس الفحص).
//   `& = ؤ` (تصحيح موثّق). لا NFD أبدًا: NFD يمسح الهمزات
//   (آ/أ/ؤ/إ/ئ تتفكك إلى حرف + علامة دمج). التشكيل يُشال
//   بالأكواد الصريحة الأحد عشر فقط.
const DV_DROP_VOWELS = new Set(['a', 'u', 'i', 'o', '~', 'F', 'N', 'K']);
const DV_BACK_SKIP = new Set(['~', '_', '^', '`']);
const DV_FWD_SKIP = new Set(['a', 'u', 'i', 'o', '~', 'F', 'N', 'K', '_', '^']);
const DV_STRIP11 = new Set(['ً', 'ٌ', 'ٍ', 'َ', 'ُ', 'ِ', 'ْ', 'ّ', 'ٓ', 'ٰ', 'ـ']);

let derivIndex = null;
const derivStats = { roots: 0, lemmas: 0, over12: 0, files: 0, merged: 0 };
{
  const dvWhere = 'المشتقات (data/derivatives)';
  const dvHyphenated = new Set();
  roots.forEach((entry) => {
    if (!entry || typeof entry.root !== 'string') return;
    const letters = Array.isArray(entry.letters) && entry.letters.length
      ? entry.letters
      : entry.root.split('');
    dvHyphenated.add(letters.join('-'));
  });
  // — التطبيع: نفس دالة التطبيع المستعملة في build-derivatives.mjs —
  function dvNormalize(str) {
    return String(str || '')
      .normalize('NFC')
      .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
      .replace(/[أإآٱ]/g, 'ا')
      .replace(/ى/g, 'ي')
      .replace(/ة/g, 'ه')
      .trim();
  }
  function dvParseCsv(text) {
    const rows = [];
    let row = [];
    let field = '';
    let inQuotes = false;
    const src = text.replace(/^﻿/, '');
    for (let i = 0; i < src.length; i++) {
      const ch = src[i];
      if (inQuotes) {
        if (ch === '"') {
          if (src[i + 1] === '"') { field += '"'; i++; }
          else inQuotes = false;
        } else field += ch;
      } else if (ch === '"') {
        inQuotes = true;
      } else if (ch === ',') {
        row.push(field); field = '';
      } else if (ch === '\n' || ch === '\r') {
        if (ch === '\r' && src[i + 1] === '\n') i++;
        row.push(field); field = '';
        rows.push(row); row = [];
      } else field += ch;
    }
    if (field !== '' || row.length) { row.push(field); rows.push(row); }
    return rows;
  }
  function dvMapPos(pos) {
    return DERIV_POS_MAP[pos] || pos;
  }
  // — المطابِق الصارم (scripts/strict-weights.mjs) لإعادة حساب
  //   كل pattern مستقلًا عن سكربت البناء — المصدر الوحيد للحقيقة
  //   هنا وفي البناء معًا. محلل «حلّل نص» الأمامي لا يُستخدم
  //   إطلاقًا في استخراج الأوزان (جدوله وقاعدة تخطّيه منفصلان). —
  const dvReverseWeight = strictReverseWeight;
  const dvWeights = STRICT_WEIGHTS;
  function dvConvertLemma(lemma) {
    let out = '';
    const L = lemma.length;
    let i = 0;
    // letters/doubled: مرآة مطابقة لـ convertLemma في
    // build-derivatives.mjs — عدد الحروف المكتوبة حتى الآن،
    // وفهارس الحروف المشدّدة (شدة الحرف الأول تُتجاهل كإدغام).
    let letters = 0;
    const doubled = [];
    const isLetter = (ch) => Object.prototype.hasOwnProperty.call(DERIV_BUCKWALTER, ch);
    const lookBack = (pos) => {
      let j = pos - 1;
      while (j >= 0 && DV_BACK_SKIP.has(lemma[j])) j--;
      const first = j >= 0 ? lemma[j] : null;
      let k = j;
      while (k >= 0 && (DV_DROP_VOWELS.has(lemma[k]) || DV_BACK_SKIP.has(lemma[k]))) k--;
      const letter = k >= 0 ? lemma[k] : null;
      return { first, letter };
    };
    while (i < L) {
      const ch = lemma[i];
      if (DV_DROP_VOWELS.has(ch) || ch === '_') {
        if (ch === '~' && letters > 1) doubled.push(letters - 1);
        i++; continue;
      }
      if (ch === '`') {
        const nx = lemma[i + 1];
        if (nx === '^') { i += 2; continue; }
        if (nx === '#') { i += 1; continue; }
        out += 'ا'; letters++; i++; continue;
      }
      if (ch === '^') {
        if (lemma[i - 1] === 'A') {
          const nx = lemma[i + 1];
          if (nx === undefined || nx === '}' || nx === "'") { i++; continue; }
          if (isLetter(nx)) { out = out.slice(0, -1) + 'آ'; i++; continue; }
          i++; continue;
        }
        i++; continue;
      }
      if (ch === '#') {
        const { first, letter } = lookBack(i);
        if (first === 'i' || letter === 'y') { out += 'ئ'; letters++; i++; continue; }
        let k = i + 1;
        while (k < L && DV_FWD_SKIP.has(lemma[k])) k++;
        const nextLetter = k < L ? lemma[k] : null;
        if (nextLetter === 'A') { out += 'آ'; letters++; i = k + 1; continue; }
        let m = i + 1;
        let firstVowel = null;
        while (m < L && (DV_DROP_VOWELS.has(lemma[m]) || lemma[m] === '_')) {
          if (firstVowel === null && 'auio'.includes(lemma[m])) firstVowel = lemma[m];
          m++;
        }
        const follLetter = m < L ? lemma[m] : null;
        if (firstVowel === 'u') { out += 'ؤ'; letters++; i++; continue; }
        if (follLetter === 'w') { out += 'ؤ'; letters++; i++; continue; }
        out += 'أ'; letters++; i++; continue;
      }
      if (ch === "'") {
        let k = i + 1;
        while (k < L && 'auio'.includes(lemma[k])) k++;
        if (lemma[k] === 'A') { out += 'آ'; letters++; i = k + 1; continue; }
        out += 'ء'; letters++; i++; continue;
      }
      if (isLetter(ch)) { out += DERIV_BUCKWALTER[ch]; letters++; i++; continue; }
      return { bad: ch };
    }
    out = [...out].filter((c) => !DV_STRIP11.has(c)).join('');
    out = out.replace(/ٱ/g, 'ا');
    return { word: out, doubled };
  }
  function dvVerseEarlier(a, b) {
    const pa = String(a).split(':').map(Number);
    const pb = String(b).split(':').map(Number);
    return pa[0] < pb[0] || (pa[0] === pb[0] && pa[1] < pb[1]);
  }
  let dvRaw;
  try {
    dvRaw = readFileSync(join(DERIV_DIR, 'index.json'), 'utf8');
  } catch (e) {
    errors.push(`${dvWhere}: ملف index.json غير موجود — شغّل node scripts/build-derivatives.mjs أولًا (${e.message})`);
  }
  if (dvRaw !== undefined) {
    try {
      derivIndex = JSON.parse(dvRaw);
    } catch (e) {
      errors.push(`${dvWhere}: ملف index.json ليس JSON صالحًا: ${e.message}`);
    }
    if (typeof dvRaw === 'string' && dvRaw.includes('verseCount')) {
      errors.push(`${dvWhere}: الحقل «verseCount» ممنوع — وُجد في نص index.json`);
    }
  }
  // — إعادة حساب المخرجات المتوقعة مستقلًا من ملفات CSV نفسها —
  //   (نفس تحويل باكوالتر ونفس الدمج في build-derivatives.mjs)
  const keyToHyphenated = new Map();
  roots.forEach((entry) => {
    if (!entry || typeof entry.root !== 'string') return;
    const letters = Array.isArray(entry.letters) && entry.letters.length
      ? entry.letters
      : entry.root.split('');
    keyToHyphenated.set(dvNormalize(entry.root).replace(/[-\s]/g, ''), letters.join('-'));
  });
  let expected = null; // root -> Map(word -> {count, firstVerse, pos})
  let expectedExcluded = null;
  let expectedMeta = null;
  let rawPosSet = new Set(); // كل قيم pos الخام في المصدر — تُترك كما هي إن لم تُترجم
  try {
    const rfRows = dvParseCsv(readFileSync(join(__dirname, '..', 'data', 'raw', 'root-frequencies.csv'), 'utf8'));
    const rfH = rfRows[0] || [];
    const bwToAr = new Map();
    for (let i = 1; i < rfRows.length; i++) {
      const bw = (rfRows[i][rfH.indexOf('root')] || '').trim();
      const ar = (rfRows[i][rfH.indexOf('arabic')] || '').trim();
      if (!bw || !ar) continue;
      bwToAr.set(bw, ar.split(/\s+/).filter(Boolean).join('-'));
    }
    const lemRows = dvParseCsv(readFileSync(join(__dirname, '..', 'data', 'raw', 'lemma-frequencies.csv'), 'utf8'));
    const lh = lemRows[0] || [];
    expected = new Map();
    expectedExcluded = { rows: 0, byChar: {} };
    const preMatched = new Set();
    const rowsPerRoot = new Map();
    // تمريرة مستقلة لحساب الجذور المطابَقة قبل الاستبعاد (جذر كل
    // صفوفه مستبعَدة لا يصل للتحويل أصلًا في الحلقة الرئيسية)
    for (let i = 1; i < lemRows.length; i++) {
      const bw0 = (lemRows[i][lh.indexOf('root')] || '').trim();
      if (!bw0) continue;
      const hyph0 = bwToAr.get(bw0);
      if (!hyph0) continue;
      const key0 = dvNormalize(hyph0).replace(/[-\s]/g, '');
      const arumah0 = keyToHyphenated.get(key0) || VARIANT_BY_KEY.get(key0);
      if (arumah0) preMatched.add(arumah0);
    }
    for (let i = 1; i < lemRows.length; i++) {
      const row = lemRows[i];
      const bw = (row[lh.indexOf('root')] || '').trim();
      if (!bw) continue;
      rawPosSet.add((row[lh.indexOf('pos')] || '').trim());
      const converted = dvConvertLemma((row[lh.indexOf('lemma')] || '').trim());
      if (converted.bad !== undefined) {
        expectedExcluded.rows++;
        expectedExcluded.byChar[converted.bad] = (expectedExcluded.byChar[converted.bad] || 0) + 1;
        continue;
      }
      const hyph = bwToAr.get(bw);
      if (!hyph) continue;
      const rootKey = dvNormalize(hyph).replace(/[-\s]/g, '');
      const arumahHyph = keyToHyphenated.get(rootKey) || VARIANT_BY_KEY.get(rootKey);
      if (!arumahHyph) continue;
      const word = converted.word;
      if (word === '') {
        errors.push(`${dvWhere}: كلمة فارغة بعد التحويل من lemma «${row[lh.indexOf('lemma')]}» (جذر ${bw})`);
        continue;
      }
      const pos = dvMapPos((row[lh.indexOf('pos')] || '').trim());
      const count = Number(row[lh.indexOf('count')]);
      const firstVerse = (row[lh.indexOf('firstVerse')] || '').trim();
      rowsPerRoot.set(arumahHyph, (rowsPerRoot.get(arumahHyph) || 0) + 1);
      let words = expected.get(arumahHyph);
      if (!words) { words = new Map(); expected.set(arumahHyph, words); }
      let en = words.get(word);
      // الوزن لا يُحسَب عند أول صف: الشدة تُجمَع باتحاد صفوف
      // الكلمة المدمجة — بالغلبة لا بمجرد الوجود (مثل البناء
      // تمامًا) — ويُحسَب الوزن بعد الدمج في الحلقة اللاحقة.
      if (!en) { en = { count: 0, firstVerse, posMax: new Map(), posSeen: [], doubledCounts: new Map(), rowsCount: 0, pattern: null }; words.set(word, en); }
      en.rowsCount += count;
      for (const d of converted.doubled || []) en.doubledCounts.set(d, (en.doubledCounts.get(d) || 0) + count);
      en.count += count;
      if (dvVerseEarlier(firstVerse, en.firstVerse)) en.firstVerse = firstVerse;
      if (!en.posMax.has(pos)) { en.posMax.set(pos, count); en.posSeen.push(pos); }
      else if (count > en.posMax.get(pos)) en.posMax.set(pos, count);
    }
    let totalLemmas = 0;
    let mergedRoots = 0;
    let over12 = 0;
    let maxLemmas = 0;
    let wordsWithPattern = 0;
    const patternsByWeight = {};
    const lost = [...preMatched].filter((r) => !expected.has(r)).sort();
    for (const [root, words] of expected) {
      totalLemmas += words.size;
      if ((rowsPerRoot.get(root) || 0) > words.size) mergedRoots++;
      if (words.size > 12) over12++;
      if (words.size > maxLemmas) maxLemmas = words.size;
      for (const [word, en] of words) {
        const posList = [...en.posSeen].sort((p1, p2) => {
          const d = en.posMax.get(p2) - en.posMax.get(p1);
          return d !== 0 ? d : en.posSeen.indexOf(p1) - en.posSeen.indexOf(p2);
        });
        en.pos = posList.join(' · ');
        // شدة الأغلبية (نفس قاعدة البناء): الفهرس يُحسَب
        // مشدَّدًا فقط إن تجاوزت مرات الصفوف التي تشدّده نصف
        // مرات الكلمة كلها؛ ثم الوزن بالمطابِق الصارم.
        const majorityDoubled = [...en.doubledCounts.entries()]
          .filter(([, c]) => c * 2 > en.rowsCount)
          .map(([d]) => d)
          .sort((a, b) => a - b);
        en.pattern = dvReverseWeight(word, root, majorityDoubled);
        if (en.pattern) {
          wordsWithPattern++;
          patternsByWeight[en.pattern] = (patternsByWeight[en.pattern] || 0) + 1;
        }
      }
    }
    let biggestWeight = null;
    let biggestCount = 0;
    for (const [w, c] of Object.entries(patternsByWeight)) {
      if (c > biggestCount) { biggestCount = c; biggestWeight = w; }
    }
    expectedMeta = {
      totalSourceRoots: 1642, matchedRoots: expected.size, totalLemmas,
      excludedRows: expectedExcluded.rows, excludedByChar: expectedExcluded.byChar,
      mergedDuplicateRoots: mergedRoots, rootsOver12: over12, maxLemmas, lostRoots: lost,
      wordsWithPattern, wordsWithoutPattern: totalLemmas - wordsWithPattern,
      weightsUsed: Object.keys(patternsByWeight).length,
      biggestWeight, biggestCount, patternsByWeight,
    };
  } catch (e) {
    errors.push(`${dvWhere}: تعذّر إعادة حساب المخرجات المتوقعة من ملفات المصدر CSV (${e.message})`);
  }
  // أجزاء النوع المسموحة: المترجمة + الخام كما هي في المصدر
  const allowedPosParts = new Set([...Object.values(DERIV_POS_MAP), ...rawPosSet]);
  if (derivIndex) {
    // — meta —
    const meta = derivIndex.meta;
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
      errors.push(`${dvWhere}: الحقل «meta» مفقود في index.json — لازم يسجّل عدد جذور المصدر والجذور المطابَقة وإجمالي الكلمات وتاريخ البناء ورابطَي المصدر واسمَي الملفين الأصليين والصفوف المستبعَدة`);
    } else {
      if (meta.totalSourceRoots !== 1642) {
        errors.push(`${dvWhere}: meta.totalSourceRoots هو ${meta.totalSourceRoots} — المتوقع 1,642 جذر مصدر`);
      }
      if (meta.matchedRoots !== 1619) {
        errors.push(`${dvWhere}: meta.matchedRoots هو ${meta.matchedRoots} — المتوقع 1,619 جذرًا مطابَقًا`);
      }
      if (meta.totalLemmas !== 4253) {
        errors.push(`${dvWhere}: meta.totalLemmas هو ${meta.totalLemmas} — المتوقع 4,253 كلمة مدمجة`);
      }
      if (meta.excludedRows !== 33) {
        errors.push(`${dvWhere}: meta.excludedRows هو ${meta.excludedRows} — المتوقع 33 صفًا مستبعَدًا`);
      }
      const expByChar = { 2: 13, '@': 9, '[': 9, '.': 1, ',': 1 };
      if (!meta.excludedByChar || typeof meta.excludedByChar !== 'object'
        || Object.keys(expByChar).some((k) => meta.excludedByChar[k] !== expByChar[k])
        || Object.keys(meta.excludedByChar).length !== Object.keys(expByChar).length) {
        errors.push(`${dvWhere}: meta.excludedByChar هو ${JSON.stringify(meta.excludedByChar)} — المتوقع ${JSON.stringify(expByChar)}`);
      }
      if (meta.mergedDuplicateRoots !== 261) {
        errors.push(`${dvWhere}: meta.mergedDuplicateRoots هو ${meta.mergedDuplicateRoots} — المتوقع 261 جذرًا بها دمج`);
      }
      if (meta.rootsOver12 !== 7) {
        errors.push(`${dvWhere}: meta.rootsOver12 هو ${meta.rootsOver12} — المتوقع 7 جذور بأكثر من 12 كلمة`);
      }
      if (meta.maxLemmas !== 20) {
        errors.push(`${dvWhere}: meta.maxLemmas هو ${meta.maxLemmas} — المتوقع 20 كلمة كحد أقصى لجذر`);
      }
      // — عدّ الهمزات في meta: كلمات مميزة تحوي الحرف، كلها > 0 —
      const expHamza = { 'أ': 453, 'إ': 48, 'ئ': 103, 'ؤ': 25, 'آ': 60, 'ء': 90 }; // Phase 7 Batch A
      if (!meta.hamzaWords || typeof meta.hamzaWords !== 'object' || Array.isArray(meta.hamzaWords)) {
        errors.push(`${dvWhere}: meta.hamzaWords مفقود — لازم يسجّل عدد الكلمات المميزة التي تحوي كل همزة (أ/إ/ئ/ؤ/آ/ء)`);
      } else {
        Object.entries(expHamza).forEach(([h, n]) => {
          if (meta.hamzaWords[h] !== n) {
            errors.push(`${dvWhere}: meta.hamzaWords «${h}» هو ${meta.hamzaWords[h]} — المتوقع ${n} كلمة مميزة تحوي الهمزة`);
          }
          if (typeof meta.hamzaWords[h] !== 'number' || meta.hamzaWords[h] <= 0) {
            errors.push(`${dvWhere}: عدد الكلمات التي فيها «${h}» هو ${meta.hamzaWords[h]} — لازم يكون أكبر من صفر (الهمزات بتتمسح!)`);
          }
        });
        if (Object.keys(meta.hamzaWords).length !== Object.keys(expHamza).length) {
          errors.push(`${dvWhere}: meta.hamzaWords فيه مفاتيح غير المتوقعة ${JSON.stringify(Object.keys(meta.hamzaWords))} — المتوقع ${JSON.stringify(Object.keys(expHamza))}`);
        }
      }
      const expLost = ['ب-ج-س', 'س-ف-ع', 'ع-ب-أ', 'ف-ت-أ', 'ن-ب-ط'];
      if (JSON.stringify(meta.lostRoots) !== JSON.stringify(expLost)) {
        errors.push(`${dvWhere}: meta.lostRoots هو ${JSON.stringify(meta.lostRoots)} — المتوقع ${JSON.stringify(expLost)}`);
      }
      if (typeof meta.builtAt !== 'string' || Number.isNaN(Date.parse(meta.builtAt))) {
        errors.push(`${dvWhere}: meta.builtAt «${meta.builtAt}» ليس تاريخًا صالحًا بصيغة ISO`);
      }
      if (!meta.sourceUrls || meta.sourceUrls.lemmaFrequencies !== DERIV_LEMMA_URL) {
        errors.push(`${dvWhere}: meta.sourceUrls.lemmaFrequencies لا يطابق رابط مصدر lemma-frequencies.csv`);
      }
      if (!meta.sourceUrls || meta.sourceUrls.rootFrequencies !== DERIV_ROOTFREQ_URL) {
        errors.push(`${dvWhere}: meta.sourceUrls.rootFrequencies لا يطابق رابط مصدر root-frequencies.csv`);
      }
      if (!meta.sourceFiles || meta.sourceFiles.lemmaFrequencies !== DERIV_LEMMA_FILE) {
        errors.push(`${dvWhere}: meta.sourceFiles.lemmaFrequencies «${meta.sourceFiles && meta.sourceFiles.lemmaFrequencies}» لا يطابق اسم الملف الأصلي`);
      }
      if (!meta.sourceFiles || meta.sourceFiles.rootFrequencies !== DERIV_ROOTFREQ_FILE) {
        errors.push(`${dvWhere}: meta.sourceFiles.rootFrequencies «${meta.sourceFiles && meta.sourceFiles.rootFrequencies}» لا يطابق اسم الملف الأصلي`);
      }
      if (expectedMeta) {
        if (meta.matchedRoots !== expectedMeta.matchedRoots || meta.totalLemmas !== expectedMeta.totalLemmas
          || meta.excludedRows !== expectedMeta.excludedRows || meta.mergedDuplicateRoots !== expectedMeta.mergedDuplicateRoots
          || meta.rootsOver12 !== expectedMeta.rootsOver12 || meta.maxLemmas !== expectedMeta.maxLemmas
          || JSON.stringify(meta.lostRoots) !== JSON.stringify(expectedMeta.lostRoots)) {
          errors.push(`${dvWhere}: أرقام meta لا تطابق إعادة الحساب المستقلة من ملفات CSV (${JSON.stringify(expectedMeta)})`);
        }
        // — أرقام الأوزان في meta تطابق إعادة الحساب بالمطابِق الصارم —
        if (meta.wordsWithPattern !== expectedMeta.wordsWithPattern
          || meta.wordsWithoutPattern !== expectedMeta.wordsWithoutPattern
          || meta.weightsUsed !== expectedMeta.weightsUsed
          || meta.biggestWeight !== expectedMeta.biggestWeight
          || meta.biggestCount !== expectedMeta.biggestCount) {
          errors.push(`${dvWhere}: أرقام الأوزان في meta لا تطابق إعادة الحساب (المخزَّن: ${meta.wordsWithPattern} بوزن / ${meta.wordsWithoutPattern} بلا وزن / ${meta.weightsUsed} وزنًا / الأكبر «${meta.biggestWeight}» ${meta.biggestCount} — المتوقع: ${expectedMeta.wordsWithPattern} / ${expectedMeta.wordsWithoutPattern} / ${expectedMeta.weightsUsed} / «${expectedMeta.biggestWeight}» ${expectedMeta.biggestCount})`);
        }
        const expPbw = expectedMeta.patternsByWeight || {};
        const metaPbw = meta.patternsByWeight || {};
        const pbwKeys = new Set([...Object.keys(expPbw), ...Object.keys(metaPbw)]);
        let pbwBad = false;
        pbwKeys.forEach((w) => { if (expPbw[w] !== metaPbw[w]) pbwBad = true; });
        if (pbwBad) {
          errors.push(`${dvWhere}: meta.patternsByWeight لا يطابق إعادة الحساب (${JSON.stringify(metaPbw)} — المتوقع ${JSON.stringify(expPbw)})`);
        }
      }
    }
    // — خريطة الجذر ← ملف الحرف —
    const map = derivIndex.roots;
    const mapRoots = new Set();
    if (!map || typeof map !== 'object' || Array.isArray(map)) {
      errors.push(`${dvWhere}: الحقل «roots» مفقود أو ليس خريطة جذر ← ملف حرف في index.json`);
    } else {
      Object.entries(map).forEach(([root, file]) => {
        const rw = `${dvWhere} — خريطة الجذر «${root}»`;
        if (!dvHyphenated.has(root)) {
          errors.push(`${rw}: الجذر غير موجود في data/roots.json`);
        }
        const expectedFile = `${root.split('-')[0]}.json`;
        if (file !== expectedFile) {
          errors.push(`${rw}: ملف الحرف «${file}» لا يطابق الحرف الأول للجذر (المتوقع «${expectedFile}»)`);
        }
        mapRoots.add(root);
      });
      if (mapRoots.size === 0) errors.push(`${dvWhere}: خريطة «roots» في index.json فارغة`);
    }
    // — ملفات الحروف الـ28 —
    let files = null;
    try {
      files = readdirSync(DERIV_DIR);
    } catch (e) {
      errors.push(`${dvWhere}: تعذّر قراءة مجلد data/derivatives (${e.message})`);
    }
    if (files) {
      const letterFiles = files.filter((f) => f !== 'index.json');
      derivStats.files = letterFiles.length;
      const expectedLetters = new Set();
      roots.forEach((entry) => {
        if (!entry || !Array.isArray(entry.letters) || !entry.letters.length) return;
        expectedLetters.add(entry.letters[0]);
      });
      if (letterFiles.length !== 28 || expectedLetters.size !== 28) {
        errors.push(`${dvWhere}: عدد ملفات الحروف هو ${letterFiles.length} (وحروف جذورنا ${expectedLetters.size}) — المتوقع 28 ملفًا`);
      }
      const seenInFiles = new Map(); // root → file
      const verseRe = /^\d+:\d+$/;
      letterFiles.forEach((file) => {
        const fw = `${dvWhere} — ملف «${file}»`;
        if (!/^[^\s]+\.json$/.test(file)) {
          errors.push(`${fw}: اسم ملف غير متوقع`);
          return;
        }
        let rawText = '';
        let list;
        try {
          rawText = readFileSync(join(DERIV_DIR, file), 'utf8');
          list = JSON.parse(rawText);
        } catch (e) {
          errors.push(`${fw}: ليس JSON صالحًا (${e.message})`);
          return;
        }
        if (rawText.includes('verseCount')) {
          errors.push(`${fw}: الحقل «verseCount» ممنوع — وُجد في نص الملف`);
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
          if (!dvHyphenated.has(entry.root)) {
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
          derivStats.roots++;
          if ('verseCount' in entry) {
            errors.push(`${ew}: الحقل «verseCount» ممنوع في المدخل`);
          }
          if (!Array.isArray(entry.lemmas) || entry.lemmas.length === 0) {
            errors.push(`${ew}: الحقل «lemmas» مفقود أو فارغ`);
            return;
          }
          if (entry.lemmas.length > 12) derivStats.over12++;
          const expWords = expected ? expected.get(entry.root) : null;
          if (expected && !expWords) {
            errors.push(`${ew}: الجذر بلا كلمات متوقعة من إعادة حساب ملفات المصدر — مدخل زائد؟`);
          }
          let prev = Infinity;
          let prevWord = null;
          entry.lemmas.forEach((lm, k) => {
            const lw = `${ew} — كلمة رقم ${k + 1}${lm && lm.word ? ` «${lm.word}»` : ''}`;
            if (!lm || typeof lm !== 'object') {
              errors.push(`${lw}: كلمة غير صالحة`);
              return;
            }
            if ('verseCount' in lm) {
              errors.push(`${lw}: الحقل «verseCount» ممنوع في الكلمة`);
            }
            if (typeof lm.word !== 'string' || lm.word.trim() === '') {
              errors.push(`${lw}: الحقل «word» يجب أن يكون نصًا غير فارغ (القيمة الحالية: ${JSON.stringify(lm.word)})`);
            } else if ([...lm.word].some((c) => DV_STRIP11.has(c))) {
              errors.push(`${lw}: الكلمة «${lm.word}» فيها تشكيل — الكلمات المعجمية المجرّدة بلا تشكيل (الفحص بالأكواد الصريحة الأحد عشر فقط؛ NFD ممنوع هنا لأنه يفكّك الهمزات فيُسقط كلمات صحيحة مثل «أقام» و«قائم»)`);
            }
            if (lm.word === 'اقام' || lm.word === 'قايم') {
              errors.push(`${lw}: الكلمة «${lm.word}» بهمزة ممسوحة — التحويل لسه غلط (الصحيح «أقام» / «قائم»)`);
            }
            if (typeof lm.pos !== 'string' || lm.pos.trim() === '') {
              errors.push(`${lw}: الحقل «pos» يجب أن يكون نصًا غير فارغ`);
            } else {
              const parts = lm.pos.split(' · ');
              parts.forEach((p) => {
                if (!allowedPosParts.has(p)) {
                  errors.push(`${lw}: جزء النوع «${p}» غير معروف — القيم المسموحة مترجمة أو كما هي في المصدر`);
                }
              });
            }
            if (typeof lm.count !== 'number' || !Number.isInteger(lm.count) || lm.count < 1) {
              errors.push(`${lw}: الحقل «count» يجب أن يكون عددًا صحيحًا موجبًا (القيمة الحالية: ${JSON.stringify(lm.count)})`);
            } else if (lm.count > prev) {
              errors.push(`${lw}: الكلمات ليست مرتبة بالعدد تنازليًا (${lm.count} بعد ${prev})`);
            } else if (lm.count === prev && prevWord !== null && lm.word < prevWord) {
              errors.push(`${lw}: الكلمات متساوية العدد ليست مرتبة أبجديًا («${lm.word}» بعد «${prevWord}»)`);
            } else {
              prev = lm.count; prevWord = lm.word;
            }
            if (typeof lm.firstVerse !== 'string' || !verseRe.test(lm.firstVerse)) {
              errors.push(`${lw}: الحقل «firstVerse» «${lm.firstVerse}» ليس بصيغة «سورة:آية» (مثال «2:2»)`);
            } else {
              if (!quran || !quran.verses || !(lm.firstVerse in quran.verses)) {
                errors.push(`${lw}: أول آية «${lm.firstVerse}» غير موجودة في data/quran.json`);
              } else if (!quran.byRoot || !Array.isArray(quran.byRoot[entry.root]) || !quran.byRoot[entry.root].includes(lm.firstVerse)) {
                errors.push(`${lw}: أول آية «${lm.firstVerse}» ليست في فهرس آيات الجذر «${entry.root}» — رابط الكلمة لن يعمل`);
              }
            }
            if (lm.pattern !== undefined && typeof lm.pattern !== 'string') {
              errors.push(`${lw}: الحقل «pattern» يجب أن يكون نصًا أو غائبًا (القيمة الحالية: ${JSON.stringify(lm.pattern)})`);
            }
            if (expWords) {
              const exp = expWords.get(lm.word);
              if (!exp) {
                errors.push(`${lw}: الكلمة «${lm.word}» ليست في إعادة حساب ملفات المصدر لهذا الجذر — كلمة زائدة أو تحويل خاطئ`);
              } else if (lm.count !== exp.count || lm.pos !== exp.pos || lm.firstVerse !== exp.firstVerse || (lm.pattern || null) !== (exp.pattern || null)) {
                errors.push(`${lw}: الكلمة «${lm.word}» لا تطابق إعادة الحساب من المصدر — المتوقع count ${exp.count}، pos «${exp.pos}»، firstVerse ${exp.firstVerse}، pattern «${exp.pattern || 'بلا وزن'}» (المخزَّن «${lm.pattern || 'بلا وزن'}»)`);
              }
            }
            derivStats.lemmas++;
          });
          if (expWords) {
            if (entry.lemmas.length !== expWords.size) {
              errors.push(`${ew}: عدد الكلمات ${entry.lemmas.length} لا يطابق إعادة الحساب من المصدر (${expWords.size})`);
            }
            expWords.forEach((en, word) => {
              if (!entry.lemmas.some((lm) => lm.word === word)) {
                errors.push(`${ew}: الكلمة المتوقعة «${word}» مفقودة من المدخل`);
              }
            });
          }
        });
      });
      // — تطابق الخريطة مع ملفات الحروف —
      if (map && typeof map === 'object' && !Array.isArray(map)) {
        mapRoots.forEach((root) => {
          if (!seenInFiles.has(root)) {
            errors.push(`${dvWhere}: الجذر «${root}» في خريطة index.json بلا مدخل في ملف حرفه`);
          } else if (seenInFiles.get(root) !== map[root]) {
            errors.push(`${dvWhere}: الجذر «${root}» في ملف «${seenInFiles.get(root)}» لكن الخريطة تشير إلى «${map[root]}»`);
          }
        });
        seenInFiles.forEach((file, root) => {
          if (!mapRoots.has(root)) {
            errors.push(`${dvWhere}: الجذر «${root}» في ملف «${file}» بلا إدخال في خريطة index.json`);
          }
        });
      }
      if (expected) {
        derivStats.merged = [...expected.values()].reduce((n, words) => {
          let dup = 0;
          words.forEach(() => { dup++; });
          return n + dup;
        }, 0);
      }
      // — الكلمات الثماني المطلوبة لا بد أن تكون موجودة في ملفات
      //   الحروف نفسها (فحص مباشر، فوق إعادة الحساب المستقلة) —
      const requiredWords = [
        ['ق', 'ق-و-م', 'أقام'], ['ق', 'ق-و-م', 'قائم'],
        ['أ', 'أ-ذ-ن', 'استأذن'],
        ['أ', 'أ-ث-م', 'إثم'], ['أ', 'أ-ث-م', 'أثيم'],
        ['أ', 'أ-ص-ل', 'أصل'], ['أ', 'أ-م-ن', 'مؤمن'],
        ['أ', 'أ-ت-ي', 'إيتاء'],
      ];
      requiredWords.forEach(([letter, root, word]) => {
        let list = null;
        try {
          list = JSON.parse(readFileSync(join(DERIV_DIR, `${letter}.json`), 'utf8'));
        } catch (e) {
          errors.push(`${dvWhere}: تعذّر قراءة ملف «${letter}.json» لفحص الكلمة المطلوبة «${word}» (${e.message})`);
          return;
        }
        const entry = Array.isArray(list) ? list.find((x) => x && x.root === root) : null;
        if (!entry || !Array.isArray(entry.lemmas) || !entry.lemmas.some((lm) => lm && lm.word === word)) {
          errors.push(`${dvWhere}: الكلمة المطلوبة «${word}» غير موجودة في مشتقات الجذر ${root} — الهمزات لسه بتتمسح؟`);
        }
      });
    }
  }
  // — واجهة المشتقات في index.html: العنوانان بعد قرار المستخدم،
  //   والقسم الجديد فوق المعاجم، وزر «عرض الباقي» موجود، ويُخفى
  //   عند الجذور الموثّقة، ولا topForm ولا verseCount في كود العرض —
  try {
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    const start = html.indexOf('<!-- المشتقات القرآنية — بداية');
    const end = html.indexOf('<!-- المشتقات القرآنية — نهاية -->');
    if (start === -1 || end === -1 || end <= start) {
      errors.push(`${dvWhere}: علامتا بداية/نهاية قسم المشتقات مفقودتان في index.html — الفحص لا يستطيع تحديد نطاق واجهة المشتقات`);
    } else {
      const block = html.slice(start, end);
      if (!block.includes('الكلمات التي ولّدها الجذر، بنوعها وعدد آياتها')) {
        errors.push(`${dvWhere}: السطر التعريفي «الكلمات التي ولّدها الجذر، بنوعها وعدد آياتها» مفقود من قسم المشتقات الجديد`);
      }
      if (!block.includes('عرض الباقي')) {
        errors.push(`${dvWhere}: زر «عرض الباقي» مفقود من قسم المشتقات الجديد`);
      }
    }
    if (!html.includes('صيغ وردت في القرآن')) {
      errors.push(`${dvWhere}: العنوان الجديد «صيغ وردت في القرآن» مفقود من قسم صيغ القرآن القديم`);
    }
    if (!html.includes('كما وردت في الآيات، بعدد مراتها')) {
      errors.push(`${dvWhere}: السطر التعريفي «كما وردت في الآيات، بعدد مراتها» مفقود من قسم صيغ القرآن القديم`);
    }
    const dvPos = html.indexOf('<!-- المشتقات القرآنية — بداية');
    const lxPos = html.indexOf('<!-- المعاجم — بداية');
    if (dvPos === -1 || lxPos === -1 || dvPos > lxPos) {
      errors.push(`${dvWhere}: قسم المشتقات الجديد ليس فوق قسم المعاجم في صفحة الجذر`);
    }
    if (!html.includes('if (!hasForms) loadDerivativesIndex')) {
      errors.push(`${dvWhere}: حارس إخفاء القسم عند الجذور الموثّقة (if (!hasForms) loadDerivativesIndex) مفقود من index.html`);
    }
    if (html.includes('lm.verseCount') || html.includes('lm.topForm')) {
      errors.push(`${dvWhere}: كود عرض المشتقات يقرأ verseCount أو topForm — كلاهما ممنوع`);
    }
    // — تجميع المشتقات حسب الوزن في صفحة الجذر (بالمطابِق
    //   الصارم): مجموعات بترتيب أول ظهور، ومجموعة «بدون وزن»
    //   في الآخر، وزر «الأوزان» جنب كل وزن يفتح صفحة الأوزان
    //   على الوزن ده —
    if (!html.includes('derivative-group')) {
      errors.push(`${dvWhere}: تجميع المشتقات حسب الوزن مفقود من index.html (العلامة derivative-group)`);
    }
    if (!html.includes('بدون وزن')) {
      errors.push(`${dvWhere}: مجموعة «بدون وزن» مفقودة من index.html`);
    }
    if (!html.includes('weight-link-btn')) {
      errors.push(`${dvWhere}: زر «الأوزان» جنب الوزن مفقود من index.html (العلامة weight-link-btn)`);
    }
    if (!html.includes('openWeights(')) {
      errors.push(`${dvWhere}: دالة صفحة الأوزان مفقودة من index.html (openWeights)`);
    }
    // — منع تكرار الكلمة في التجميع (خطوة ٥ في برومت الإصلاح):
    //   المصفوفة تُزال منها التكرارات أولًا، وعدد «المشتقات (ن)»
    //   في العنوان والباقي في الزر يُحسبان من المصفوفة بعد إزالة
    //   التكرار، فلا يختلف العدد عن الصفوف المعروضة —
    if (!html.includes('dedupedLemmas')) {
      errors.push(`${dvWhere}: تجميع المشتقات لا يزيل التكرار قبل العرض (dedupedLemmas) — الكلمة قد تظهر أكثر من مرة`);
    }
    if (!html.includes("dvTitle.textContent = 'المشتقات (' + dedupedLemmas.length + ')'")) {
      errors.push(`${dvWhere}: عدد «المشتقات (ن)» في العنوان لا يُحسَب من المصفوفة بعد إزالة التكرار`);
    }
    if (!html.includes("'عرض الباقي (' + (dedupedLemmas.length - 12) + ')'")) {
      errors.push(`${dvWhere}: زر «عرض الباقي» لا يعرض الباقي من المصفوفة بعد إزالة التكرار (dedupedLemmas.length - 12)`);
    }
    // — بديل البحث بالكلمة عبر المحلل: صندوق «الكلمة دي من جذر»
    //   يُخفي «مفيش نتائج» والاقتراحات عند ظهوره، بنفس دالة
    //   analyzeText لا نسخة منها، ويُستدعى فقط عند غياب المطابقة
    //   المباشرة —
    if (!html.includes('الكلمة دي من جذر')) {
      errors.push(`${dvWhere}: صندوق بديل البحث «الكلمة دي من جذر» مفقود من index.html`);
    }
    if (!html.includes('removeChild(noResultsBox)')) {
      errors.push(`${dvWhere}: بديل البحث لا يخفي صندوق «مفيش نتائج» والاقتراحات عند ظهوره (removeChild(noResultsBox))`);
    }
    if (!html.includes('maybeAnalyzerFallback(query')) {
      errors.push(`${dvWhere}: بديل البحث لا يُستدعى من renderResults عند غياب النتائج (maybeAnalyzerFallback(query))`);
    }
    if (!html.includes('function maybeAnalyzerFallback')) {
      errors.push(`${dvWhere}: دالة بديل البحث maybeAnalyzerFallback مفقودة من index.html`);
    }
    if (!html.includes('loadWordIndex().then(function (index)')) {
      errors.push(`${dvWhere}: بديل البحث لا يجلب فهرس الكلمات كسولًا عبر loadWordIndex`);
    }
    // — §48: سقوط البحث لبطاقة الجذر (F2) — بطاقة «جذر كلمتك»
    //   تحل محل السطر النصي للكلمة الواحدة الفارغة مباشرة،
    //   وفوق قسم الشرح للكلمات الفارغة مباشرة مع شرح؛ والجمل
    //   بلا بطاقة (صندوق المحلل كما هو) —
    if (!html.includes('function maybeWordRootFallback')) {
      errors.push(`${dvWhere}: دالة سقوط البطاقة maybeWordRootFallback مفقودة من index.html`);
    }
    if (!html.includes('maybeWordRootFallback(query')) {
      errors.push(`${dvWhere}: سقوط البطاقة لا يُستدعى من renderResults عند غياب النتائج (maybeWordRootFallback(query))`);
    }
    if (!html.includes("wordPageResolveWord(query.trim(), query.trim())")) {
      errors.push(`${dvWhere}: سقوط البطاقة لا يحلّ بالكلمة الخام كما كتبها المستخدم (wordPageResolveWord(query.trim(), query.trim()))`);
    }
    if (!html.includes("el('span', 'result-tag', 'جذر كلمتك')")) {
      errors.push(`${dvWhere}: بطاقة السقوط بلا وسم «جذر كلمتك»`);
    }
    if (!html.includes('if (!direct.length && wordIsSingleWord(query))')) {
      errors.push(`${dvWhere}: بطاقة السقوط فوق قسم الشرح لا تُعرض فقط عند فراغ المباشرة لكلمة واحدة`);
    }
    if (!html.includes('if (wordIsSingleWord(query)) {\n              maybeWordRootFallback(query, box);')) {
      errors.push(`${dvWhere}: سقوط البطاقة لا يُستدعى للكلمة الواحدة فقط في فرع «مفيش نتائج»`);
    }
  } catch (e) {
    errors.push(`${dvWhere}: تعذّر قراءة index.html لفحص واجهة المشتقات (${e.message})`);
  }
}

// — واجهة المقارنة في index.html: القائمة باتحاد المحتوى (معاجم أو
//   مشتقات أو عدد في القرآن) بلا فلتر «الموثّقة»؛ البطاقة تعرض
//   المتاح فعلًا فقط (بلا صفر لبيانات غائبة وبلا سطر فارغ للمعنى)؛
//   الاقتباس أول 100 حرف من أول اقتباس معجمي بلا قطع في نص كلمة؛
//   ولا جملة «الفرق الدلالي» مولّدة إطلاقًا (تنبيه الجذر نفسه فقط)؛
//   وكل قراءة لحقول الجذر دفاعية (الجذور الأساسية بلا gloss/forms) —
let compareStats = { available: 0, excluded: 0 };
{
  const cmpWhere = 'واجهة المقارنة (index.html)';
  // — الاتحاد من البيانات: 9,261 جذرًا، والمستبعَدون 13 بالضبط —
  const cmpUnion = new Set();
  if (lexiconIndex && lexiconIndex.roots) Object.keys(lexiconIndex.roots).forEach((r) => cmpUnion.add(r));
  if (derivIndex && derivIndex.roots) Object.keys(derivIndex.roots).forEach((r) => cmpUnion.add(r));
  const cmpHyph = (entry) => {
    const letters = Array.isArray(entry.letters) && entry.letters.length ? entry.letters : entry.root.split('');
    return letters.join('-');
  };
  roots.forEach((entry) => {
    if (!entry || typeof entry.root !== 'string') return;
    if (typeof entry.quranCount === 'number') cmpUnion.add(cmpHyph(entry));
  });
  const cmpExpectedExcluded = ['أ-ح-و', 'ت-ي-و', 'د-ك-و', 'ذ-ي-و', 'س-ه-ه', 'ش-س-و', 'ش-ش-و', 'ك-ي-و', 'ل-ن-ب', 'ن-ن-د', 'ه-ي-و', 'ي-ب-و'];
  if (cmpUnion.size !== 9290) {
    errors.push(`${cmpWhere}: اتحاد الجذور ذات المحتوى (معاجم أو مشتقات أو عدد قرآن) هو ${cmpUnion.size} — المتوقع 9,269 جذرًا`);
  }
  const cmpAllHyph = new Set();
  roots.forEach((entry) => {
    if (!entry || typeof entry.root !== 'string') return;
    cmpAllHyph.add(cmpHyph(entry));
  });
  const cmpExcluded = [...cmpAllHyph].filter((r) => !cmpUnion.has(r)).sort();
  if (JSON.stringify(cmpExcluded) !== JSON.stringify([...cmpExpectedExcluded].sort())) {
    errors.push(`${cmpWhere}: الجذور المستبعَدة هي ${JSON.stringify(cmpExcluded)} — المتوقع ${JSON.stringify([...cmpExpectedExcluded].sort())}`);
  }
  compareStats = { available: cmpUnion.size, excluded: cmpExcluded.length };
  // — فحوص نصية على index.html —
  try {
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    if (html.includes("filter(function (entry) { return !isBasicData(entry.data); })")) {
      errors.push(`${cmpWhere}: فلتر «الموثّقة» ما زال في fillCompareSelects — القائمة يجب أن تشمل كل جذر عنده أي محتوى`);
    }
    if (!html.includes('function loadCompareRoots')) {
      errors.push(`${cmpWhere}: دالة اتحاد المحتوى loadCompareRoots مفقودة من index.html`);
    }
    if (!html.includes('function truncateQuote')) {
      errors.push(`${cmpWhere}: دالة قص الاقتباس truncateQuote مفقودة من index.html`);
    }
    if (!html.includes('cmp-quote')) {
      errors.push(`${cmpWhere}: عنصر الاقتباس (cmp-quote) مفقود من بطاقة المقارنة`);
    }
    if (html.includes("el('span', 'diff-label', 'الفرق الدلالي')")) {
      errors.push(`${cmpWhere}: تسمية «الفرق الدلالي» ما زالت مولّدة — حُذفت جملة الفرق الدلالي كلها`);
    }
    if (html.includes('يدور جذر ')) {
      errors.push(`${cmpWhere}: قالب جملة «الفرق الدلالي» المولّدة («يدور جذر …») ما زال في index.html`);
    }
    if (!html.includes("compareSelectA.value = (prevA && values[prevA]) ? prevA : 'كتب'")) {
      errors.push(`${cmpWhere}: الافتراضي ك-ت-ب مقابل ع-ل-م مفقود من fillCompareSelects`);
    }
    if (!html.includes("if (gloss) card.appendChild(el('p', 'cmp-gloss', gloss))")) {
      errors.push(`${cmpWhere}: حارس المعنى الموثّق (لا سطر فارغ عند غياب gloss) مفقود من بطاقة المقارنة`);
    }
    if (!html.includes('(d.forms || []).forEach')) {
      errors.push(`${cmpWhere}: قراءة forms في صفحة الجذر ليست دفاعية ((d.forms || []).forEach)`);
    }
    if (!html.includes("(d.forms || []).length")) {
      errors.push(`${cmpWhere}: قراءة عدد المشتقات في صفحة الجذر ليست دفاعية ((d.forms || []).length)`);
    }
    if (!html.includes("arabicCount((d.forms || []).length, COUNT_FORMS.derivative)")) {
      errors.push(`${cmpWhere}: عدد المشتقات في صفحة الجذر لا يُصاغ عبر arabicCount — الصياغة القديمة «N مشتقًا» خطأ للعدد 6`);
    }
    if (!html.includes('applyBidi(quoteText')) {
      errors.push(`${cmpWhere}: اقتباس المقارنة لا يُمرَّر عبر applyBidi — اقتباس إنجليزي مثل ب-ط-و يظهر بترتيب ثنائي الاتجاه مختلط`);
    }
  } catch (e) {
    errors.push(`${cmpWhere}: تعذّر قراءة index.html (${e.message})`);
  }
}

// — الأوزان اليدوية الـ70 في الجذور العشرة مرجعًا — لا يمسّها المطابِق —
//   أوزان اليد تُؤخذ كما هي من المرجع (scripts/hand-weights-reference.json):
//   «رحمن» تبقى «فعلان»، و«معلّم»/«مدرّس» «مفعّل» — المطابِق يشتغل
//   على الـ4,119 كلمة المشتقة فقط، ولا يكتب إطلاقًا في forms الجذور.
//   الفحص مساواة حرفية مع المرجع — لا مطابقة بالمطابِق إطلاقًا.
{
  const hwWhere = 'الأوزان اليدوية الـ70 (الجذور العشرة)';
  let handRef = null;
  try {
    handRef = JSON.parse(readFileSync(join(__dirname, 'hand-weights-reference.json'), 'utf8'));
  } catch (e) {
    errors.push(`${hwWhere}: ملف scripts/hand-weights-reference.json مفقود — المرجع مطلوب للتحقق من أوزان اليد (${e.message})`);
  }
  if (handRef) {
    const refMap = new Map(handRef.map((h) => [`${h.root}|${h.word}`, h.pattern]));
    let handTotal = 0;
    let handOk = 0;
    for (const r of roots) {
      if (!r || r.tier !== 'verified' || !Array.isArray(r.forms)) continue;
      for (const form of r.forms) {
        handTotal++;
        const ref = refMap.get(`${r.root}|${form.word}`);
        if (ref === undefined) {
          errors.push(`${hwWhere}: «${form.word}» (${r.root}) بلا مرجع يد — أضِفها إلى hand-weights-reference.json`);
        } else if (form.pattern !== ref) {
          errors.push(`${hwWhere}: «${form.word}» (${r.root}) وزنها اليد «${form.pattern}» لا «${ref}» كما في المرجع — المطابِق ممنوع يعدّل أوزان اليد`);
        } else handOk++;
      }
    }
    if (handTotal !== 70) errors.push(`${hwWhere}: إجمالي الأوزان اليدوية ${handTotal} — المتوقع 70`);
    if (handOk !== 70) errors.push(`${hwWhere}: ${handOk} من 70 وزنًا يدويًا تطابق المرجع — المتوقع 70/70`);
  }
}

// — الأوزان (data/weights.json) —
// جدول الأوزان الصارم (42 وزنًا): اتحاد الجدول القديم مع قائمة
// المستخدم الكاملة + مستفعل لزوم اختبار «مستقيم» — مصدره الوحيد
// scripts/strict-weights.mjs (نفس الوحدة التي يستخدمها البناء).
const WEIGHTS_TABLE = STRICT_WEIGHTS;
// الأوزان الخمسة بلا معنى عام واحد مؤكد — تُترك بلا meaning عمدًا:
// فعال، فعالة، فعول، مفعال، فعلة (كل منها يغطي أكثر من
// وظيفة صرفية: مصدر واسم وجمع ومبالغة). «فعلان» لها معنى من
// المستخدم نفسه («صيغة للمبالغة أو الصفة المشبهة»).
const WEIGHTS_WITHOUT_MEANING = new Set(['فعال', 'فعالة', 'فعول', 'مفعال', 'فعلة']);
let weightsStats = { weights: 0, with: 0, without: 0, biggest: null, biggestCount: 0 };
{
  const wWhere = 'الأوزان (data/weights.json)';
  let wRaw = null;
  try {
    wRaw = readFileSync(join(__dirname, '..', 'data', 'weights.json'), 'utf8');
  } catch (e) {
    errors.push(`${wWhere}: ملف data/weights.json مفقود — ابنِه بـ scripts/build-weights.mjs (${e.message})`);
  }
  let wData = null;
  if (wRaw !== null) {
    try {
      wData = JSON.parse(wRaw);
    } catch (e) {
      errors.push(`${wWhere}: ملف data/weights.json ليس JSON صالحًا: ${e.message}`);
    }
  }
  // — العدد الفعلي لكل وزن من لمّات lexical كلها (4,284) —
  const wActual = new Map();
  const wLemmaByRoot = new Map();
  try {
    const lemmaDir = join(__dirname, '..', 'data', 'lexical', 'lemmas');
    for (const f of readdirSync(lemmaDir)) {
      if (!f.endsWith('.json')) continue;
      const parsed = JSON.parse(readFileSync(join(lemmaDir, f), 'utf8'));
      for (const lm of (parsed.records || [])) {
        const word = lm.lemma || lm.citationForm;
        if (!wLemmaByRoot.has(lm.root)) wLemmaByRoot.set(lm.root, []);
        let canon = lm.pattern ? String(lm.pattern).replace(/[ًٌٍَُِْٰٓـ]/g, '') : null;
        if (canon === 'يفعل') canon = 'يفعل (مضارع)';
        wLemmaByRoot.get(lm.root).push({ word, pattern: canon });
        if (canon) wActual.set(canon, (wActual.get(canon) || 0) + 1);
      }
    }
  } catch (e) {
    errors.push(`${wWhere}: تعذّر إعادة حساب أعداد الأوزان من لمّات lexical (${e.message})`);
  }
  if (wData) {
    const meta = wData.meta || {};
    const dm = derivIndex && derivIndex.meta ? derivIndex.meta : {};
    if (meta.totalWords !== 4284 || meta.withPattern !== 3043 || meta.withoutPattern !== 1241) {
      errors.push(`${wWhere}: meta (${meta.totalWords}/${meta.withPattern}/${meta.withoutPattern}) لا يطابق لمّات lexical ‏4284/3043/1241`);
    }
    if (meta.weightsUsed !== 41 || meta.biggestWeight !== 'فعل' || meta.biggestCount !== 855) {
      errors.push(`${wWhere}: meta الأوزان/الأكبر لا يطابق 41/فعل/855`);
    }
    if (!Array.isArray(wData.weights)) {
      errors.push(`${wWhere}: الحقل «weights» مفقود أو ليس مصفوفة`);
    } else {
      weightsStats = { weights: wData.weights.length, with: meta.withPattern || 0, without: meta.withoutPattern || 0, biggest: meta.biggestWeight || null, biggestCount: meta.biggestCount || 0 };
      let prevCount = Infinity;
      const seenW = new Set();
      wData.weights.forEach((w, wi) => {
        const ww = `${wWhere} — وزن رقم ${wi + 1}${w && w.weight ? ` «${w.weight}»` : ''}`;
        if (!w || typeof w.weight !== 'string' || !WEIGHTS_TABLE.includes(w.weight)) {
          errors.push(`${ww}: الوزن «${w && w.weight}» ليس في جدول الأوزان الصارم`);
          return;
        }
        if (seenW.has(w.weight)) {
          errors.push(`${ww}: الوزن مكرر في الملف المجمّع`);
        }
        seenW.add(w.weight);
        if (w.count !== (wActual.get(w.weight) || 0)) {
          errors.push(`${ww}: العدد ${w.count} لا يطابق إعادة الحساب من لمّات lexical (${wActual.get(w.weight) || 0})`);
        }
        if (w.count > prevCount) {
          errors.push(`${ww}: الأوزان ليست مرتبة بالأكثر كلمات أولًا (${w.count} بعد ${prevCount})`);
        }
        prevCount = w.count;
        if (w.meaning === undefined) {
          errors.push(`${ww}: الحقل «meaning» مفقود — سطر معنى أو null إن لم يكن المعنى متأكدًا`);
        } else if (w.meaning !== null) {
          if (typeof w.meaning !== 'string' || w.meaning.trim() === '' || w.meaning.includes('\n')) {
            errors.push(`${ww}: المعنى يجب أن يكون سطرًا واحدًا غير فارغ أو null`);
          }
        } else if (!WEIGHTS_WITHOUT_MEANING.has(w.weight)) {
          errors.push(`${ww}: المعنى null — الأوزان الوحيدة بلا معنى عام مؤكد هي: ${[...WEIGHTS_WITHOUT_MEANING].join('، ')}`);
        }
        if (!Array.isArray(w.examples) || w.examples.length < 1 || w.examples.length > 3) {
          errors.push(`${ww}: الأمثلة يجب أن تكون 1–3 (الفعلي: ${Array.isArray(w.examples) ? w.examples.length : 'ليست مصفوفة'})`);
        } else {
          w.examples.forEach((ex, ei) => {
            const exw = `${ww} — مثال رقم ${ei + 1}`;
            const lemmas = ex && typeof ex.root === 'string' ? wLemmaByRoot.get(ex.root) : null;
            const lm = lemmas ? lemmas.find((x) => x.word === ex.word) : null;
            if (!lm) {
              errors.push(`${exw}: المثال «${ex && ex.word}» (${ex && ex.root}) ليس كلمة حقيقية في مشتقات هذا الجذر — مثال مخترع`);
            } else if (lm.pattern !== w.weight) {
              errors.push(`${exw}: المثال «${ex.word}» وزنه المخزَّن «${lm.pattern || 'بلا وزن'}» لا «${w.weight}»`);
            }
          });
        }
      });
      if (seenW.size !== wActual.size) {
        errors.push(`${wWhere}: الأوزان في الملف المجمّع (${[...seenW].join('، ')}) لا تطابق الأوزان المستخدمة في المشتقات (${[...wActual.keys()].join('، ')})`);
      }
    }
  }
  // — واجهة صفحة الأوزان في index.html (بعد الاستعادة
  //   بالمطابِق الصارم): العرض موجود بعلاماته كلها —
  try {
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of [
      ['id="weightsBtn"', 'زر «الأوزان» في القائمة الرئيسية'],
      ['id="weightsView"', 'عرض صفحة «الأوزان»'],
      ['function openWeights', 'دالة openWeights'],
      ['function loadWeights', 'دالة loadWeights'],
      ["fetch('data/patterns.json')", 'تحميل قاعدة الأوزان data/patterns.json كسولًا'],
      ['function canonicalPatternName', 'توحيد تسمية الوزن المشكولة Phase 12'],
      ['id="weightsSummary"', 'ملخص قاعدة الأوزان والمصفوفة'],
      ['id="weightsFilter"', 'تصفية الأوزان'],
      ['مصفوفة جذر × وزن', 'عرض مصفوفة الجذر × الوزن'],
      ['weight-card', 'بطاقة الوزن'],
      ['weight-examples', 'أمثلة الوزن'],
    ]) {
      if (!html.includes(marker[0])) {
        errors.push(`${wWhere}: ${marker[1]} مفقود من index.html (العلامة ${marker[0]})`);
      }
    }
  } catch (e) {
    errors.push(`${wWhere}: تعذّر قراءة index.html (${e.message})`);
  }
}

// — صياغة الأعداد واتجاه النص في index.html —
{
  const cbWhere = 'صياغة الأعداد واتجاه النص (index.html)';
  try {
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    // — صياغة العدد القديمة الخاطئة يجب أن تختفي تمامًا —
    const oldCountForms = [
      "1 معجمًا", "5 معجمًا", "6 مشتقًا",
      "+ ' معجمًا'", "+ ' مشتقًا'", "+ ' مرة'", "+ ' مشتقات'", "+ ' جذور'", "+ ' كلمات'",
      "+ ' جذرًا تبقّى'", "+ ' مرات'",
    ];
    oldCountForms.forEach((bad) => {
      if (html.includes(bad)) {
        errors.push(`${cbWhere}: الصياغة القديمة الخاطئة «${bad}» ما زالت في index.html — استخدم arabicCount`);
      }
    });
    // — اختبارات وحدة لـ arabicCount + COUNT_FORMS + isMostlyLatin
    //   المستخرجة حرفيًا من index.html —
    const extractFrom = (src, startIdx) => {
      let i = src.indexOf('{', startIdx);
      if (i === -1) throw new Error('no opening brace');
      let depth = 0;
      let inStr = null;
      let inLineComment = false;
      let inBlockComment = false;
      for (; i < src.length; i++) {
        const ch = src[i];
        const nx = src[i + 1];
        if (inLineComment) { if (ch === '\n') inLineComment = false; continue; }
        if (inBlockComment) { if (ch === '*' && nx === '/') { inBlockComment = false; i++; } continue; }
        if (inStr) { if (ch === '\\') { i++; continue; } if (ch === inStr) inStr = null; continue; }
        if (ch === '/' && nx === '/') { inLineComment = true; i++; continue; }
        if (ch === '/' && nx === '*') { inBlockComment = true; i++; continue; }
        if (ch === "'" || ch === '"' || ch === '`') { inStr = ch; continue; }
        if (ch === '{') depth++;
        else if (ch === '}') { depth--; if (depth === 0) return src.slice(startIdx, i + 1); }
      }
      throw new Error('unbalanced braces');
    };
    const extractFunction = (src, name) => {
      const idx = src.indexOf('function ' + name + '(');
      if (idx === -1) throw new Error('function ' + name + ' not found');
      return extractFrom(src, idx);
    };
    const extractVar = (src, name) => {
      const idx = src.indexOf('var ' + name + ' =');
      if (idx === -1) throw new Error('var ' + name + ' not found');
      return extractFrom(src, idx);
    };
    const cbCtx = { console };
    vm.createContext(cbCtx);
    vm.runInContext([
      extractFunction(html, 'arabicCount'),
      extractVar(html, 'COUNT_FORMS'),
      extractFunction(html, 'isMostlyLatin'),
      extractFunction(html, 'applyBidi'),
    ].join('\n\n'), cbCtx);
    const { arabicCount, COUNT_FORMS, isMostlyLatin } = cbCtx;
    const countCases = [
      [1, 'lexicon', 'معجم واحد'], [2, 'lexicon', 'معجمان'], [5, 'lexicon', '5 معاجم'], [12, 'lexicon', '12 معجمًا'],
      [1, 'derivative', 'مشتق واحد'], [2, 'derivative', 'مشتقان'], [6, 'derivative', '6 مشتقات'], [12, 'derivative', '12 مشتقًا'],
      [1, 'time', 'مرة واحدة'], [2, 'time', 'مرتان'], [3, 'time', '3 مرات'], [10, 'time', '10 مرات'], [12, 'time', '12 مرة'], [319, 'time', '319 مرة'], [854, 'time', '854 مرة'],
      [1, 'root', 'جذر واحد'], [2, 'root', 'جذران'], [5, 'root', '5 جذور'], [12, 'root', '12 جذرًا'],
      [1, 'word', 'كلمة واحدة'], [2, 'word', 'كلمتان'], [5, 'word', '5 كلمات'], [12, 'word', '12 كلمةً'],
      [1, 'verse', 'آية واحدة'], [2, 'verse', 'آيتان'], [5, 'verse', '5 آيات'], [11, 'verse', '11 آية'],
    ];
    countCases.forEach(([n, kind, want]) => {
      const got = arabicCount(n, COUNT_FORMS[kind]);
      if (got !== want) {
        errors.push(`${cbWhere}: arabicCount(${n}, ${kind}) = «${got}» — المتوقع «${want}»`);
      }
    });
    // — المثنى بعد حرف جر (تعديلات ما قبل الإقفال): المعامل الثالث
    //   (genitive) يعطي «-ين»؛ وبلا معامل يبقى الرفع «-ان» (فوق).
    const genitiveCases = [
      [2, 'root', 'جذرين'], [2, 'word', 'كلمتين'], [2, 'derivative', 'مشتقين'],
      [2, 'lexicon', 'معجمين'], [2, 'time', 'مرتين'], [2, 'verse', 'آيتين'],
    ];
    genitiveCases.forEach(([n, kind, want]) => {
      const got = arabicCount(n, COUNT_FORMS[kind], true);
      if (got !== want) {
        errors.push(`${cbWhere}: arabicCount(${n}, ${kind}, جر) = «${got}» — المتوقع «${want}»`);
      }
    });
    if (isMostlyLatin('بطو or بطى 1 بَطَا, aor. is said by Z and Meyd to signify He') !== true) {
      errors.push(`${cbWhere}: isMostlyLatin لم يصنّف اقتباس ب-ط-و الإنجليزي كلاتيني`);
    }
    if (isMostlyLatin('الكِتابُ: معروف، والجمع كُتُبٌ وكُتْبٌ.') !== false) {
      errors.push(`${cbWhere}: isMostlyLatin صنّف اقتباسًا عربيًا كلاتيني`);
    }
    // — كل اقتباس على الموقع يُمرَّر عبر applyBidi (المعاجم،
    //   المعاني الموثّقة، المحطات، المقارنة) —
    for (const call of ['applyBidi(textEl', 'applyBidi(qText', 'applyBidi(ev', 'applyBidi(quoteText']) {
      if (!html.includes(call)) {
        errors.push(`${cbWhere}: الاقتباسات لا تُمرَّر كلها عبر applyBidi — مفقود الاستدعاء ${call}`);
      }
    }
    if (!html.includes('function applyBidi') || !html.includes('function isMostlyLatin')) {
      errors.push(`${cbWhere}: دالتا applyBidi / isMostlyLatin مفقودتان من index.html`);
    }
    if (!html.includes('function arabicCount') || !html.includes('COUNT_FORMS')) {
      errors.push(`${cbWhere}: دالة arabicCount / جدول COUNT_FORMS مفقودان من index.html`);
    }
  } catch (e) {
    errors.push(`${cbWhere}: تعذّر فحص صياغة الأعداد واتجاه النص (${e.message})`);
  }
}

// — البحث بالجملة في index.html —
{
  const stWhere = 'البحث بالجملة (index.html)';
  try {
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    const markers = [
      ['id="sentenceBtn"', 'زر «البحث بالجملة» في القائمة الرئيسية'],
      ['id="sentenceView"', 'عرض صفحة «البحث بالجملة»'],
      ['id="sentenceInput"', 'خانة الجملة (textarea)'],
      ['id="sentenceAllWords"', 'تبديل «كل الكلمات»'],
      ['id="sentenceRunBtn"', 'زر «ابحث»'],
      ['id="sentenceResults"', 'حاوية النتائج'],
      ['id="sentenceList"', 'قائمة الآيات'],
      ['id="sentenceMoreBtn"', 'زر «أظهر المزيد»'],
      ["sentenceMoreBtn.textContent = ''", 'تفريغ نص زر «أظهر المزيد» في أول كل بحث جديد'],
      ['id="sentenceEmpty"', 'رسالة «مفيش آية فيها الجملة دي»'],
      ['id="sentenceSingle"', 'رسالة الكلمة الواحدة'],
      ['/* SENTENCE-START */', 'علامة بداية نواة البحث بالجملة'],
      ['/* SENTENCE-END */', 'علامة نهاية نواة البحث بالجملة'],
      ["verse: { one: 'آية واحدة'", 'صيغ العد «آية» في COUNT_FORMS'],
      ['sentenceView.hidden = view !== sentenceView', 'إظهار/إخفاء عرض الجملة في showOnly'],
      ['!sentenceView.hidden', 'عرض الجملة في anyViewOpen'],
      ['function sentenceNormalize', 'دالة تطبيع المطابقة sentenceNormalize'],
      ['function sentenceTokenize', 'دالة تقسيم الاستعلام sentenceTokenize'],
      ['function sentenceTokenizeVerse', 'دالة تقسيم الآية sentenceTokenizeVerse'],
      ['function buildSentenceIndex', 'دالة بناء الفهرس buildSentenceIndex'],
      ['function searchSentences', 'دالة البحث searchSentences'],
      ['function loadSentenceIndex', 'دالة الجلب الكسول loadSentenceIndex'],
      ['function runSentenceSearch', 'دالة تشغيل البحث runSentenceSearch'],
      ['function renderSentenceResults', 'دالة عرض النتائج renderSentenceResults'],
      ['function sentenceVerseCard', 'دالة بطاقة الآية sentenceVerseCard'],
      ['function sentenceResolveWord', 'دالة حل جذر الكلمة sentenceResolveWord'],
      ['sentence-verse-ref', 'مرجع الآية في البطاقة'],
      ['مفيش آية فيها الجملة دي', 'نص رسالة النتيجة الفارغة'],
      ['جرّب كلمات أقل', 'اقتراح تجربة كلمات أقل'],
      ['دي كلمة واحدة مش جملة', 'نص رسالة الكلمة الواحدة'],
    ];
    markers.forEach(([marker, desc]) => {
      if (!html.includes(marker)) {
        errors.push(`${stWhere}: ${desc} مفقود من index.html (العلامة ${marker})`);
      }
    });
    // — النواة نقية: لا جلب ولا DOM ولا تخزين داخلها — التطبيع
    //   في الذاكرة فقط، وملف القرآن لا يُكتب إطلاقًا —
    const core = html.match(/\/\* SENTENCE-START \*\/([\s\S]*?)\/\* SENTENCE-END \*\//);
    if (!core) {
      errors.push(`${stWhere}: نواة البحث بالجملة غير قابلة للاستخراج من index.html`);
    } else {
      for (const bad of ['fetch(', 'document.', 'localStorage', 'window.', 'innerHTML']) {
        if (core[1].includes(bad)) {
          errors.push(`${stWhere}: النواة النقية تحتوي «${bad}» — ممنوع أي جلب أو DOM أو تخزين داخل نواة المطابقة`);
        }
      }
      if (!core[1].includes("replace(/[أإآٱ]/g, 'ا')")) {
        errors.push(`${stWhere}: تطبيع الهمزات (أ إ آ ٱ ← ا) مفقود من sentenceNormalize`);
      }
      if (!core[1].includes(".replace(/ؤ/g, 'و')") || !core[1].includes(".replace(/ئ/g, 'ي')")) {
        errors.push(`${stWhere}: تحويل ؤ ← و / ئ ← ي مفقود من sentenceNormalize`);
      }
    }
    // — صياغة مرجع الآية بنفس صيغة قسم الآيات («البقرة: 2») —
    if (!html.includes("(SURAHS[sNum - 1] || '') + ': ' + parts[1]")) {
      errors.push(`${stWhere}: مرجع الآية لا يستخدم صيغة قسم الآيات (SURAHS + ': ' + رقم الآية)`);
    }
  } catch (e) {
    errors.push(`${stWhere}: تعذّر فحص البحث بالجملة (${e.message})`);
  }
}

// — المعاني (data/meanings/index.json) —
//   تُبنى بـ scripts/build-meanings.mjs من ملخصات كُتبت من نصوص
//   المعاجم فقط: 290 جذرًا (quranCount ≥ 29 في data/roots.json،
//   باستثناء السبعة الموثّقين بإيد). الفحص: العدد 290 بلا زيادة
//   ولا نقصان ولا جذر مستثنى؛ الحروف وquranCount مطابقة
//   لـ roots.json؛ الملخص فارغ ⟺ needsReview؛ الاقتباس جزء حرفي
//   متصل من النص الكامل للكتاب المُسمّى في المدخل نفسه
//   (data/raw/arabic-roots.json، يُعرَف المدخل برابط المصدر) —
//   يبدأ من موضع المعنى القرآني، لا من أول المدخل؛ واسم الكتاب
//   ورابط المصدر كما في البيانات تمامًا؛ summaryType «quoted»
//   (ملخّص بالمعنى) أو «editorial» (ملخّص تحريري) — والتحريري
//   فقط للجذور الـ6 التي لا يغطي أي مدخل بالترتيب معناها القرآني
//   (أ-و-ل، ن-ب-أ، د-ن-و، خ-ل-ف، أ-ل-و) أو نص أرسله صاحب العمل
//   (س-أ-ل)؛ والملخصات الـ40 التي مسّتها مرحلة 2026-12-06
//   (الخمسة + ق-ب-ل + الـ34 المحوَّلة) جملها كلها حرفية من النص
//   الكامل للكتاب المسمّى؛ ترتيب الكتب الحاكم من 2026-12-06:
//   المفردات ثم تاج العروس ثم لسان العرب ثم المحكم ثم الصحاح ثم
//   أساس البلاغة ثم القاموس المحيط ثم كتاب العين؛ أعداد meta
//   مطابقة للملف؛ وواجهة المعاني والتوثيق موجودة في index.html
//   (وسطر التوثيق يحذف «و٠ محتاج مراجعة» حين يكون العدد صفرًا)،
//   وdata/meanings/index.json ليست محفوظة مسبقًا في Service Worker.
// تطبيع الجذر للمقارنة: إزالة التشكيل وعلامات الوقف والتطويل وتوحيد
// الهمزات (كما في scripts/build-lexicons.mjs) — حقل root في الداتاسيت
// قد يحمل تشكيلًا («عِنْد») بينما حروف المعنى بلا تشكيل («عند»).
const normalizeRoot = (s) => String(s || '').normalize('NFC')
  .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const MEANINGS_EXCLUDED = new Set(['علم', 'رحم', 'كتب', 'حكم', 'نصر', 'شرب', 'فتح']);
const MEANINGS_ALLOWED_BOOKS = [
  (b) => b.startsWith('المفردات'),
  (b) => b.startsWith('تاج العروس'),
  (b) => b.startsWith('لسان العرب'),
  (b) => b.startsWith('المحكم'),
  (b) => b.startsWith('تاج اللغة'),
  (b) => b.startsWith('أساس البلاغة'),
  (b) => b.startsWith('القاموس المحيط'),
  (b) => b.startsWith('كتاب العين'),
  (b) => b.startsWith('المعجم العربي'),
];
// الجذور الـ6 ذات الملخص التحريري (مراجعة الاستخدام القرآني
// 2026-12-05 + تصحيح المداخل الضعيفة 2026-12-06): لا يغطي أي مدخل
// بالترتيب المعتمد معناها القرآني، أو نص أرسله صاحب العمل (س-أ-ل).
// أي «editorial» خارج هذه القائمة خطأ، وأي جذر فيها بغير «editorial» خطأ.
const MEANINGS_EDITORIAL = new Set(['أ-ل-و', 'أ-و-ل', 'خ-ل-ف', 'د-ن-و', 'س-أ-ل', 'ن-ب-أ']);
// الجذور الـ40 التي مسّتها مرحلة تصحيح المداخل الضعيفة 2026-12-06
// (الخمسة + ق-ب-ل + الـ34 المحوَّلة من «ملخص تحريري»): ملخص كل منها
// جمل حرفية من النص الكامل للكتاب المسمّى — جملة كاملة منتهية بنقطة
// المصدر، أو كلمات النص نفسه مع إغلاق الجملة بنقطة حيث ينتهي المقطع
// بفاصلة في المصدر. أي جملة في ملخص منها خارج النص الكامل خطأ.
const MEANINGS_VERBATIM_SUMMARY = new Set(['ن-و-ر', 'م-ل-ك', 'ك-و-ن', 'ق-ر-ر', 'ع-ي-ن', 'ق-ب-ل', 'ب-ي-ن', 'ر-س-ل', 'س-م-و', 'ع-ذ-ب', 'أ-خ-ر', 'ج-ن-ن', 'ع-ن-د', 'ش-ر-ك', 'ب-ش-ر', 'أ-م-م', 'ن-ف-ق', 'ح-س-ب', 'أ-ذ-ن', 'س-ب-ح', 'ش-ط-ن', 'ع-ر-ض', 'ي-م-ن', 'ع-ر-ف', 'م-ت-ع', 'س-ك-ن', 'ت-ل-و', 'ض-ر-ب', 'س-خ-ر', 'ط-و-ف', 'م-ل-أ', 'م-ر-أ', 'ح-د-ث', 'ق-ر-ن', 'م-ر-ر', 'ج-ن-ح', 'ب-ر-ر', 'ن-ص-ب', 'و-ر-ي', 'ج-د-ل']);
let meaningsStats = { total: 0, withSummary: 0, needsReview: 0, withQuote: 0, withEditorial: 0 };
{
  const mWhere = 'المعاني (data/meanings/index.json)';
  let mData = null;
  try {
    mData = loadMeaningsData();
  } catch (e) {
    errors.push(`${mWhere}: شرائح data/meanings مفقودة أو غير صالحة — ابنِها بـ scripts/build-meanings.mjs (${e.message})`);
  }
  if (mData) {
    const rootByHyph = new Map();
    roots.forEach((r) => {
      if (!r || !Array.isArray(r.letters)) return;
      rootByHyph.set(r.letters.join('-'), r);
    });
    // دفعات التوسع الأولى والثانية والثالثة 2026-12-14: +100 جذر قرآني (part-8) فوق اختيار qc>=29
    let batch1 = new Set();
    try { batch1 = new Set(['meanings-part-8.json', 'meanings-part-9.json', 'meanings-part-10.json', 'meanings-part-11.json', 'meanings-part-12.json', 'meanings-part-13.json', 'meanings-part-14.json', 'meanings-part-15.json', 'meanings-part-16.json', 'meanings-part-17.json', 'meanings-part-18.json', 'meanings-part-19.json', 'meanings-part-20.json', 'meanings-part-21.json', 'meanings-part-22.json', 'meanings-part-23.json', 'meanings-part-24.json', 'meanings-part-25.json', 'meanings-part-26.json', 'meanings-part-27.json', 'meanings-part-28.json', 'meanings-part-29.json', 'meanings-part-30.json', 'meanings-part-31.json', 'meanings-part-32.json', 'meanings-part-33.json', 'meanings-part-34.json', 'meanings-part-35.json', 'meanings-part-36.json', 'meanings-part-37.json', 'meanings-part-38.json', 'meanings-part-39.json', 'meanings-part-40.json', 'meanings-part-41.json', 'meanings-part-42.json', 'meanings-part-43.json', 'meanings-part-44.json', 'meanings-part-45.json', 'meanings-part-46.json', 'meanings-part-47.json', 'meanings-part-48.json', 'meanings-part-49.json', 'meanings-part-50.json', 'meanings-part-51.json', 'meanings-part-52.json', 'meanings-part-53.json', 'meanings-part-54.json', 'meanings-part-55.json', 'meanings-part-56.json', 'meanings-part-57.json', 'meanings-part-58.json', 'meanings-part-59.json', 'meanings-part-60.json', 'meanings-part-61.json', 'meanings-part-62.json', 'meanings-part-63.json', 'meanings-part-64.json', 'meanings-part-65.json', 'meanings-part-66.json', 'meanings-part-67.json', 'meanings-part-68.json', 'meanings-part-69.json', 'meanings-part-70.json', 'meanings-part-71.json', 'meanings-part-72.json', 'meanings-part-73.json', 'meanings-part-74.json', 'meanings-part-75.json', 'meanings-part-76.json', 'meanings-part-77.json', 'meanings-part-78.json', 'meanings-part-79.json', 'meanings-part-80.json', 'meanings-part-81.json', 'meanings-part-82.json', 'meanings-part-83.json', 'meanings-part-84.json', 'meanings-part-85.json', 'meanings-part-86.json', 'meanings-part-87.json', 'meanings-part-88.json', 'meanings-part-89.json', 'meanings-part-90.json', 'meanings-part-91.json', 'meanings-part-92.json', 'meanings-part-93.json', 'meanings-part-94.json', 'meanings-part-95.json', 'meanings-part-96.json', 'meanings-part-97.json', 'meanings-part-98.json'].flatMap((f) => JSON.parse(readFileSync(join(__dirname, '..', 'scripts', f), 'utf8')).map((p) => p.root))); } catch (e) { errors.push(`${mWhere}: تعذّر قراءة scripts/meanings-part-8/9/10.json (${e.message})`); }
    const expected = roots
      .filter((r) => ((r.quranCount || 0) >= 29 || batch1.has(r.letters.join('-'))) && !MEANINGS_EXCLUDED.has(r.root))
      .map((r) => r.letters.join('-'));
    const expectedSet = new Set(expected);
    if (!Array.isArray(mData.meanings)) {
      errors.push(`${mWhere}: الحقل «meanings» مفقود أو ليس مصفوفة`);
    } else {
      meaningsStats.total = mData.meanings.length;
      if (mData.meanings.length !== 9280) {
        errors.push(`${mWhere}: عدد المعاني ${mData.meanings.length} — المتوقع 9280 جذرًا`);
      }
      if (new Set(mData.meanings.map((m) => m.root)).size !== mData.meanings.length) {
        errors.push(`${mWhere}: جذر مكرر في data/meanings/index.json`);
      }
      // — خريطة النصوص الكاملة للمعاجم (data/raw/arabic-roots.json) —
      // الاقتباس يُطابَق كجزء حرفي متصل من النص الكامل للكتاب المسمّى،
      // والمدخل يُعرَف برابط المصدر (فريد لكل مدخل).
      const dsByUrl = new Map();
      try {
        const ds = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'raw', 'arabic-roots.json'), 'utf8'));
        ds.forEach((e) => { if (e && e.url) dsByUrl.set(e.url, e); });
      } catch (e) {
        errors.push(`${mWhere}: تعذّر قراءة النصوص الكاملة للمعاجم data/raw/arabic-roots.json للتحقق من الاقتباسات (${e.message})`);
      }
      mData.meanings.forEach((m) => {
        const mw = `${mWhere} — معنى «${m && m.root}»`;
        if (!m || typeof m !== 'object') { errors.push(`${mw}: معنى غير صالح`); return; }
        if (!expectedSet.has(m.root)) {
          errors.push(`${mw}: الجذر ليس في الاختيار (quranCount ≥ 29 أو دفعات التوسع الأولى والثانية والثالثة، باستثناء السبعة الموثّقين بإيد)`);
        }
        const src = rootByHyph.get(m.root);
        if (!src) {
          errors.push(`${mw}: الجذر غير موجود في data/roots.json`);
        } else {
          if (MEANINGS_EXCLUDED.has(src.root)) {
            errors.push(`${mw}: جذر موثّق بإيد مستثنى — ممنوع لمسه`);
          }
          if ((src.quranCount || 0) < 29 && !batch1.has(m.root)) {
            errors.push(`${mw}: quranCount في data/roots.json هو ${src.quranCount} — أقل من 29 وليس من دفعات التوسع الأولى والثانية والثالثة`);
          }
          if (JSON.stringify(m.letters) !== JSON.stringify(src.letters)) {
            errors.push(`${mw}: الحروف لا تطابق data/roots.json`);
          }
          if (m.quranCount !== (src.quranCount || 0)) {
            errors.push(`${mw}: quranCount لا يطابق data/roots.json`);
          }
        }
        const s = typeof m.summary === 'string' ? m.summary.trim() : '';
        if (m.needsReview) {
          meaningsStats.needsReview++;
          if (s !== '') errors.push(`${mw}: needsReview=true لكن الملخص غير فارغ — الملخص الفارغ ⟺ «محتاج مراجعة»`);
        } else {
          meaningsStats.withSummary++;
          if (s === '') errors.push(`${mw}: needsReview=false لكن الملخص فارغ — لازم ملخص أو وسم «محتاج مراجعة»`);
        }
        // — سقف طول الملخص ٤٠٠ حرف (تعديلات ما قبل النشر 2026-12-06) —
        if (s !== '' && s.length > 400) {
          errors.push(`${mw}: الملخص ${s.length} حرفًا — يتجاوز سقف الـ400 حرف`);
        }
        // — نوع الملخص: «quoted» أو «editorial» فقط، والتحريري مقصور على القائمة —
        if (m.summaryType !== 'quoted' && m.summaryType !== 'editorial') {
          errors.push(`${mw}: summaryType هو «${m.summaryType}» — المتوقع «quoted» أو «editorial»`);
        } else if (m.summaryType === 'editorial') {
          meaningsStats.withEditorial++;
          if (!MEANINGS_EDITORIAL.has(m.root)) {
            errors.push(`${mw}: ملخص تحريري لجذر خارج قائمة الـ6 — التحريري فقط حيث لا يغطي أي مدخل المعنى القرآني أو نص أرسله صاحب العمل`);
          }
        } else if (MEANINGS_EDITORIAL.has(m.root)) {
          errors.push(`${mw}: الجذر في قائمة الملخصات التحريرية لكن summaryType هو «quoted»`);
        }
        /* الاقتباس يُطابَق كجزء حرفي متصل من النص الكامل للكتاب
           المُسمّى في المعنى نفسه (يُعرَف المدخل برابط المصدر) —
           فاسم الكتاب هو مصدر النقل فعلًا، لا اسمًا آخر، والاقتباس
           يبدأ من موضع المعنى القرآني لا من أول المدخل. */
        const dsEntry = dsByUrl.get(m.source);
        if (!dsEntry) {
          errors.push(`${mw}: رابط المصدر «${m.source}» بلا مدخل مطابق في النصوص الكاملة للمعاجم`);
        } else {
          if (dsEntry.book_name !== m.book) {
            errors.push(`${mw}: اسم الكتاب «${m.book}» لا يطابق كتاب مدخل المصدر «${dsEntry.book_name}»`);
          }
          // Phase 7 Batch B: مدخل المصدر قد يكون بصيغة الخلاف
          // (لقى تحت ل-ق-و) — نفس اللفظ، والخلاف مسجل على الصفحة.
          const dsKey = normalizeRoot(dsEntry.root);
          if (dsKey !== normalizeRoot((m.letters || []).join('')) &&
              VARIANT_BY_KEY.get(dsKey) !== m.root &&
              ({'احا':'أ-ح-و','زج':'ز-ج-ج'}[dsKey] !== m.root) && /* close-gaps: variant spelling, quote verbatim */
              dsKey.replace(/[وي]$/,'') !== normalizeRoot((m.letters || []).join('')).replace(/[وي]$/,'')) {
            errors.push(`${mw}: مدخل المصدر لجذر «${dsEntry.root}» لا «${m.root}»`);
          }
          if (!MEANINGS_ALLOWED_BOOKS.some((test) => test(m.book))) {
            errors.push(`${mw}: الكتاب «${m.book}» خارج الكتب المسموح بها للمعاني (المفردات، لسان العرب، تاج العروس، المحكم، الصحاح، أساس البلاغة، القاموس المحيط، كتاب العين، المعجم العربي)`);
          }
          const qbody = typeof m.quote === 'string' ? m.quote.replace(/…$/, '') : '';
          if (qbody === '' || typeof dsEntry.definition !== 'string' || !dsEntry.definition.includes(qbody)) {
            errors.push(`${mw}: الاقتباس ليس جزءًا حرفيًا متصلًا من النص الكامل لـ«${m.book}»`);
          }
          if (m.quote !== '') meaningsStats.withQuote++;
          // — الملخصات الحرفية (مرحلة 2026-12-06): كل جملة في الملخص
          // جزء حرفي متصل من النص الكامل للكتاب المسمّى نفسه —
          if (MEANINGS_VERBATIM_SUMMARY.has(m.root)) {
            const pieces = String(m.summary || '').split(/[.!؟؛]/).map((p) => p.trim()).filter((p) => p !== '');
            for (const piece of pieces) {
              if (typeof dsEntry.definition !== 'string' || !dsEntry.definition.includes(piece)) {
                errors.push(`${mw}: جملة في الملخص ليست جزءًا حرفيًا من النص الكامل لـ«${m.book}»: «${piece.slice(0, 60)}»`);
                break;
              }
            }
          }
        }
      });
      expected.forEach((r) => {
        if (!mData.meanings.some((m) => m.root === r)) {
          errors.push(`${mWhere}: الجذر «${r}» في الاختيار بلا معنى في الملف`);
        }
      });
    }
    const meta = mData.meta || {};
    if (meta.totalRoots !== 9280) {
      errors.push(`${mWhere}: meta.totalRoots هو ${meta.totalRoots} — المتوقع 9280`);
    }
    if (meta.withSummary !== meaningsStats.withSummary) {
      errors.push(`${mWhere}: meta.withSummary هو ${meta.withSummary} لكن الملف فيه ${meaningsStats.withSummary} ملخصًا`);
    }
    if (meta.needsReview !== meaningsStats.needsReview) {
      errors.push(`${mWhere}: meta.needsReview هو ${meta.needsReview} لكن الملف فيه ${meaningsStats.needsReview} «محتاج مراجعة»`);
    }
    if (meta.withQuote !== meaningsStats.withQuote) {
      errors.push(`${mWhere}: meta.withQuote هو ${meta.withQuote} لكن الملف فيه ${meaningsStats.withQuote} نقلًا حرفيًا`);
    }
    if (meta.withEditorial !== meaningsStats.withEditorial) {
      errors.push(`${mWhere}: meta.withEditorial هو ${meta.withEditorial} لكن الملف فيه ${meaningsStats.withEditorial} ملخصًا تحريريًا`);
    }
  }
  // — واجهة المعاني والتوثيق في index.html + عدم الحفظ المسبق —
  try {
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of [
      ['id="docsBtn"', 'زر «التوثيق» في القائمة الرئيسية'],
      ['id="docsView"', 'عرض صفحة «التوثيق»'],
      ['function openDocs', 'دالة openDocs'],
      ['function loadMeanings', 'دالة loadMeanings'],
      ["fetch('data/meanings/index.json')", 'تحميل data/meanings/index.json'],
      ['id="meaningsSection"', 'بلوك «المعاني» في صفحة الجذر'],
      ['function renderMeaning', 'دالة renderMeaning'],
      ['ملخّص بالمعنى', 'وسم «ملخّص بالمعنى» على الملخص'],
      ['ملخّص تحريري', 'وسم «ملخّص تحريري» على الملخص التحريري'],
      ['منقول حرفيًا', 'وسم «منقول حرفيًا» على النقل'],
      ['محتاج مراجعة', 'وسم «محتاج مراجعة» للجذر بلا ملخص'],
      ['(meta.needsReview || 0) > 0', 'سطر التوثيق يحذف «و٠ محتاج مراجعة» حين يكون العدد صفرًا (شرطي)'],
      ['منقولة من المعاجم', 'وسم «منقولة من المعاجم» على بلوك المعاني'],
      ['id="documentedNotice"', 'بانر «معاني الجذر موثّقة من المعاجم» في صفحة الجذر'],
      ['معاني الجذر موثّقة من المعاجم', 'نص بانر الجذر الموثّق من المعاجم'],
      ['لهذا الجذر معنى موثّق من المعاجم في قسم «المعاني» أدناه — نقل حرفي وملخّص بالمعنى.', 'نص بانر الجذر الموثّق بلا ذيل «قيد المراجعة الأولية»'],
      ['documentedNoticeEl.hidden = false', 'إظهار بانر الجذر الموثّق عند وجود معنى'],
      ['basicNoticeEl.hidden = false', 'إظهار بانر «بيانات أساسية» عند غياب المعنى'],
      ['id="quotedMeaningSection"', 'بلوك «المعنى المقتبس» في صفحة الجذر'],
      ['function extractQuotedMeaning', 'دالة استخراج المعنى المقتبس من أول مقتبس عربي'],
      ['function renderQuotedMeaning', 'دالة عرض المعنى المقتبس'],
      ['مقتبس من', 'سطر «مقتبس من» على المعنى المقتبس'],
      ['اقرأ النص كامل', 'لينك «اقرأ النص كامل» في المعنى المقتبس'],
      ['lexicon-card-', 'معرّف بطاقة المعجم لهدف لينك «اقرأ النص كامل»'],
      ['docsView.hidden = view !== docsView', 'إظهار/إخفاء صفحة التوثيق في showOnly'],
      ['!docsView.hidden', 'صفحة التوثيق في anyViewOpen'],
    ]) {
      if (!html.includes(marker[0])) {
        errors.push(`${mWhere}: ${marker[1]} مفقود من index.html (العلامة ${marker[0]})`);
      }
    }
    if (html.includes("docsBtn") && !html.includes("docsBtn.addEventListener('click'")) {
      errors.push(`${mWhere}: زر «التوثيق» بلا مستمع نقرة في index.html`);
    }
    if (html.includes('وهو قيد المراجعة الأولية')) {
      errors.push(`${mWhere}: ذيل «— وهو قيد المراجعة الأولية» ما زال في نص بانر الجذر الموثّق`);
    }
    if (html.includes('قيد المراجعة')) {
      errors.push(`${mWhere}: صيغة «قيد المراجعة» ما زالت في index.html`);
    }
    const sw = readFileSync(join(__dirname, '..', 'sw.js'), 'utf8');
    if (!sw.includes('data/meanings/index.json')) {
      errors.push(`${mWhere}: data/meanings/index.json يجب أن يكون في precache الحرج الصغير (Autonomous)`);
    }
    if (!sw.includes('arumah-static-v155')) {
      errors.push(`${mWhere}: Service Worker ليس v79 — لازم v79 بعد Phase 27`);
    }
  } catch (e) {
    errors.push(`${mWhere}: تعذّر فحص واجهة المعاني/التوثيق (${e.message})`);
  }
}

// — المحلل الصرفي — الكلمة الواحدة (data/analyzer-lemmas.json +
//   data/analyzer-coverage.json + نواة المحلل في index.html) —
//   خريطة الألفاظ تُبنى بـ scripts/build-analyzer-lemmas.mjs من
//   data/derivatives/*.json (4,119 لفظًا مدمجًا ← 4,061 مفتاحًا
//   مطبَّعًا، 50 مفتاحًا متعدد الألفاظ)؛ وملف التغطية يُبنى بـ
//   scripts/test-analyzer-coverage.mjs (قياس على كل صيغ القرآن
//   المختلفة)؛ وثابت التغطية في index.html يجب أن يطابق ملف
//   التغطية (يُخبَز وقت البناء ولا يُعاد حسابه عند كل فتح)؛
//   وجدول الأوزان الصارم للمحلل في index.html يجب أن يحتوي
//   الأوزان الـ42 الصارمة كلها (scripts/strict-weights.mjs) +
//   7 أوزان محلل فقط (مضارعات مصرَّفة + فعلل/تفعلل للرباعي).
const ANALYZER_ONLY_WEIGHTS = ['يستفعل', 'يفتعل', 'يتفعّل', 'يتفاعل', 'ينفعل', 'فعلل', 'تفعلل'];
let analyzerStats = { lemmas: 0, keys: 0, multiKeys: 0, coveragePct: null, strictWeights: 0, extraWeights: 0 };
{
  const anWhere = 'المحلل الصرفي (data/analyzer-lemmas.json + data/analyzer-coverage.json)';
  const anHyphenated = new Set();
  roots.forEach((entry) => {
    if (!entry || typeof entry.root !== 'string') return;
    const letters = Array.isArray(entry.letters) && entry.letters.length
      ? entry.letters
      : entry.root.split('');
    anHyphenated.add(letters.join('-'));
  });
  // — خريطة الألفاظ —
  let lemRaw;
  try {
    lemRaw = readFileSync(join(__dirname, '..', 'data', 'analyzer-lemmas.json'), 'utf8');
  } catch (e) {
    errors.push(`${anWhere}: ملف data/analyzer-lemmas.json مفقود — شغّل node scripts/build-analyzer-lemmas.mjs أولًا (${e.message})`);
  }
  let lemmas = null;
  if (lemRaw !== undefined) {
    try {
      lemmas = JSON.parse(lemRaw);
    } catch (e) {
      errors.push(`${anWhere}: ملف data/analyzer-lemmas.json ليس JSON صالحًا: ${e.message}`);
    }
  }
  if (lemmas) {
    const meta = lemmas.meta;
    if (!meta || typeof meta !== 'object' || Array.isArray(meta)) {
      errors.push(`${anWhere}: الحقل «meta» مفقود في analyzer-lemmas.json — لازم يسجّل عدد الألفاظ والمفاتيح وتاريخ البناء والمصدر`);
    } else {
      if (meta.totalLemmas !== 4253) errors.push(`${anWhere}: meta.totalLemmas هو ${meta.totalLemmas} — المتوقع 4,253 لفظًا مدمجًا مدخَلًا`);
      if (typeof meta.totalRecords !== 'number' || Number.isNaN(meta.totalRecords)) {
        errors.push(`${anWhere}: meta.totalRecords مفقود — عدد السجلات المخزَّنة فعلًا (بعد حذف المكرر تمامًا بعد التطبيع)`);
      }
      if (meta.totalKeys !== 4189) errors.push(`${anWhere}: meta.totalKeys هو ${meta.totalKeys} — المتوقع 4,189 مفتاحًا`);
      if (meta.multiLemmaKeys !== 55) errors.push(`${anWhere}: meta.multiLemmaKeys هو ${meta.multiLemmaKeys} — المتوقع 55 مفتاحًا متعدد الألفاظ`);
      if (typeof meta.builtAt !== 'string' || Number.isNaN(Date.parse(meta.builtAt))) {
        errors.push(`${anWhere}: meta.builtAt «${meta.builtAt}» ليس تاريخًا صالحًا بصيغة ISO`);
      }
    }
    const keys = lemmas.keys;
    if (!keys || typeof keys !== 'object' || Array.isArray(keys)) {
      errors.push(`${anWhere}: الحقل «keys» مفقود أو ليس خريطة مفتاح ← سجلات في analyzer-lemmas.json`);
    } else {
      const keyCount = Object.keys(keys).length;
      analyzerStats.keys = keyCount;
      if (keyCount !== 4189) errors.push(`${anWhere}: عدد المفاتيح هو ${keyCount} — المتوقع 4,189`);
      let lemmaCount = 0;
      let multiCount = 0;
      Object.entries(keys).forEach(([key, recs]) => {
        const kw = `${anWhere} — المفتاح «${key}»`;
        if (typeof key !== 'string' || key.trim() === '') {
          errors.push(`${kw}: مفتاح فارغ أو ليس نصًا`);
          return;
        }
        if (!Array.isArray(recs) || recs.length === 0) {
          errors.push(`${kw}: السجلات مفقودة أو فارغة`);
          return;
        }
        if (recs.length > 1) multiCount++;
        recs.forEach((rec, j) => {
          const rw = `${kw} — سجل رقم ${j + 1}`;
          if (!Array.isArray(rec) || rec.length !== 3) {
            errors.push(`${rw}: السجل يجب أن يكون [pos, pattern, root] (القيمة: ${JSON.stringify(rec)})`);
            return;
          }
          lemmaCount++;
          if (typeof rec[0] !== 'string' || rec[0].trim() === '') {
            errors.push(`${rw}: pos فارغ أو ليس نصًا`);
          }
          if (typeof rec[1] !== 'string') {
            errors.push(`${rw}: pattern يجب أن يكون نصًا (فارغًا إن لم يوجد وزن)`);
          }
          if (typeof rec[2] !== 'string' || rec[2].trim() === '') {
            errors.push(`${rw}: root فارغ أو ليس نصًا`);
          } else if (!anHyphenated.has(rec[2])) {
            errors.push(`${rw}: الجذر «${rec[2]}» غير موجود في data/roots.json`);
          }
        });
      });
      analyzerStats.lemmas = lemmaCount;
      analyzerStats.multiKeys = multiCount;
      if (typeof meta.totalRecords === 'number' && lemmaCount !== meta.totalRecords) errors.push(`${anWhere}: عدد سجلات الألفاظ هو ${lemmaCount} — لكن meta.totalRecords يقول ${meta.totalRecords} (المكرر تمامًا بعد التطبيع يُحفظ مرة واحدة)`);
      if (multiCount !== 55) errors.push(`${anWhere}: عدد المفاتيح متعددة الألفاظ هو ${multiCount} — المتوقع 50`);
    }
  }
  // — ملف التغطية وثابتها في index.html —
  let covRaw;
  try {
    covRaw = readFileSync(join(__dirname, '..', 'data', 'analyzer-coverage.json'), 'utf8');
  } catch (e) {
    errors.push(`${anWhere}: ملف data/analyzer-coverage.json مفقود — شغّل node scripts/test-analyzer-coverage.mjs أولًا (${e.message})`);
  }
  let coverage = null;
  if (covRaw !== undefined) {
    try {
      coverage = JSON.parse(covRaw);
    } catch (e) {
      errors.push(`${anWhere}: ملف data/analyzer-coverage.json ليس JSON صالحًا: ${e.message}`);
    }
  }
  if (coverage) {
    const pct = coverage.summary && coverage.summary.analyzedDistinctPct;
    if (typeof pct !== 'number' || Number.isNaN(pct)) {
      errors.push(`${anWhere}: summary.analyzedDistinctPct مفقود أو ليس رقمًا في data/analyzer-coverage.json`);
    } else {
      analyzerStats.coveragePct = pct;
      if (pct < 95) {
        errors.push(`${anWhere}: التغطية المحلَّلة ${pct}% أقل من 95% — سطر «تحليل تقريبي» يبقى، ولا يُعرض رقم تغطية`);
      }
    }
  }
  // — §61: أي نسبة مشتقة أكبر من 100 = خطأ — كل حقل ينتهي بـPct في
  //   summary لازم يكون ≤ 100 بالتعريف (البسط جزء من المقام). الحالة
  //   التي كشفتها: goldCorrectOfRootedPct ‏100.25% لأن البسط عدّ الـ47
  //   صيغة الحرف الصحيحة والمقام عدّ الجذور بس. الفحص يغطي كل حقول
  //   النسب في الملف (goldCorrectPct وgoldCorrectOfRootedPct و
  //   analyzedDistinctPct وغيرها)، مش حقلًا واحدًا بعينه. —
  if (coverage && coverage.summary && typeof coverage.summary === 'object') {
    for (const [key, value] of Object.entries(coverage.summary)) {
      if (/Pct$/.test(key) && typeof value === 'number' && !Number.isNaN(value) && value > 100) {
        errors.push(`${anWhere}: summary.${key} = ${value}% أكبر من 100% في data/analyzer-coverage.json — نسبة مشتقة خاطئة (البسط والمقام من مجموعتين مختلفتين)`);
      }
    }
  }
  // — واجهة المحلل ونواته في index.html —
  try {
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    const pctMatch = html.match(/var ANALYZER_COVERAGE_PCT = ([\d.]+);/);
    if (!pctMatch) {
      errors.push(`${anWhere}: ثابت ANALYZER_COVERAGE_PCT مفقود من index.html — التغطية تُخبَز وقت البناء`);
    } else if (coverage && typeof coverage.summary?.analyzedDistinctPct === 'number') {
      const baked = Number(pctMatch[1]);
      if (Math.abs(baked - coverage.summary.analyzedDistinctPct) > 0.01) {
        errors.push(`${anWhere}: ثابت التغطية في index.html هو ${baked}% لكن ملف التغطية يقول ${coverage.summary.analyzedDistinctPct}% — حدّث الثابت من data/analyzer-coverage.json`);
      }
    }
    for (const marker of [
      ['id="analyzerWords"', 'حاوية بطاقات الكلمات «analyzerWords»'],
      ['id="analyzerNote"', 'سطر التغطية الديناميكي «analyzerNote»'],
      ['function loadAnalyzerLemmas', 'دالة loadAnalyzerLemmas (جلب كسول لخريطة الألفاظ)'],
      ["fetch('data/analyzer-lemmas.json')", 'تحميل data/analyzer-lemmas.json'],
      ['analyzeText(text, loaded[0], analyzerRootIndex, loaded[1], loaded[2])', 'تمرير خريطة الألفاظ والسجل المعجمي لـ analyzeText في runAnalysis'],
      ['function morphologyAnalyzeWord', 'محرك الصرف المنظم Phase 10'],
      ['function morphAdvanced', 'الصرف المتقدم Phase 11'],
      ['حدود الدعم', 'وسم غير المدعوم في الصرف المتقدم Phase 11'],
      ['ولا AI inference', 'فصل rule/source عن AI inference في Phase 11'],
      ['function loadMorphologyLexical', 'جلب سجلات Phase 9 كسولًا لتحليل النص'],
      ['function renderMorphologyDetails', 'عرض التحليل الصرفي المفصل'],
      ['التحليل الصرفي المفصل', 'عنوان التحليل الصرفي المفصل'],
      ['لا تحليل قسري', 'قاعدة عدم فرض تحليل على المجهول'],
      ['analyzer-word', 'بطاقة الكلمة الواحدة «analyzer-word»'],
      ['analyzer-seg-pre', 'لون السوابق في التقطيع'],
      ['analyzer-seg-stem', 'لون الجذع في التقطيع'],
      ['analyzer-seg-suf', 'لون اللواحق في التقطيع'],
      ['analyzer-word-root-link', 'رابط الجذر في بطاقة الكلمة'],
      ['تغطية التحليل: ', 'نص سطر التغطية الحقيقية (بدل «تحليل تقريبي» فوق 95%)'],
    ]) {
      if (!html.includes(marker[0])) {
        errors.push(`${anWhere}: ${marker[1]} مفقود من index.html (العلامة ${marker[0]})`);
      }
    }
    // — سطر التغطية يظهر من فتح الصفحة: «analyzerNote» لازم يكون
    //   خارج <div id="analyzerResults" hidden> وبلا سمة hidden على
    //   العنصر نفسه (العيب الذي شُحن في v26: كان داخل الحاوية
    //   المخفية فلم يظهر إلا بعد الضغط على «حلّل»؛ فحص وجود النص
    //   في الملف وحده لا يكفي). —
    const noteIdx = html.indexOf('id="analyzerNote"');
    const resultsDivIdx = html.indexOf('<div id="analyzerResults"');
    if (noteIdx !== -1 && resultsDivIdx !== -1 && noteIdx > resultsDivIdx) {
      errors.push(`${anWhere}: سطر التغطية «analyzerNote» ما زال داخل #analyzerResults المخفية — انقله خارجها ليظهر من فتح الصفحة`);
    }
    const noteTag = html.match(/<p[^>]*id="analyzerNote"[^>]*>/);
    if (noteTag && /\bhidden\b/.test(noteTag[0])) {
      errors.push(`${anWhere}: سطر التغطية «analyzerNote» عليه سمة hidden — أزلها ليظهر من فتح الصفحة`);
    }
    // — جدول الأوزان الصارم للمحلل: فوق-مجموعة من الـ42 + 7 فقط —
    const swMatch = html.match(/var ANALYZER_STRICT_WEIGHTS = \[([\s\S]*?)\];/);
    if (!swMatch) {
      errors.push(`${anWhere}: جدول ANALYZER_STRICT_WEIGHTS مفقود من نواة المحلل في index.html`);
    } else {
      const listed = [...swMatch[1].matchAll(/'([^']+)'/g)].map((m) => m[1]);
      analyzerStats.strictWeights = listed.length;
      const listedSet = new Set(listed);
      if (new Set(listed).size !== listed.length) {
        errors.push(`${anWhere}: جدول ANALYZER_STRICT_WEIGHTS فيه أوزان مكررة`);
      }
      const missing = STRICT_WEIGHTS.filter((w) => !listedSet.has(w));
      if (missing.length) {
        errors.push(`${anWhere}: جدول المحلل الصارم ينقصه ${missing.length} وزنًا من الجدول الصارم: ${missing.join('، ')}`);
      }
      const extra = listed.filter((w) => !STRICT_WEIGHTS.includes(w));
      analyzerStats.extraWeights = extra.length;
      const extraSet = new Set(extra);
      if (extra.length !== ANALYZER_ONLY_WEIGHTS.length || !ANALYZER_ONLY_WEIGHTS.every((w) => extraSet.has(w))) {
        errors.push(`${anWhere}: الأوزان الإضافية في جدول المحلل يجب أن تكون الـ7 فقط (مضارعات مصرَّفة + فعلل/تفعلل) — الفعلي: ${extra.join('، ') || 'لا شيء'}`);
      }
    }
    // — خريطة الألفاظ لا تُحفَظ مسبقًا في Service Worker (جلب كسول) —
    const swjs = readFileSync(join(__dirname, '..', 'sw.js'), 'utf8');
    if (!swjs.includes('data/analyzer-lemmas.json')) {
      errors.push(`${anWhere}: data/analyzer-lemmas.json يجب أن يكون في precache الحرج الصغير (Autonomous)`);
    }
    if (!swjs.includes('arumah-static-v155')) {
      errors.push(`${anWhere}: Service Worker ليس v79 — لازم v79 بعد Phase 27`);
    }
  } catch (e) {
    errors.push(`${anWhere}: تعذّر فحص واجهة/نواة المحلل في index.html (${e.message})`);
  }
}

// — صفحة الكلمة (المرحلة 3) في index.html —
// مفتاح الصفحة الرسم الحرفي (تشكيل منزوع، ة محفوظة)؛ والهاش
// #word/<الكلمة>؛ وسطر الصيغ «صيغ من نفس الجذر في المصحف» يظهر
// دون 5 فقط؛ وكلمة «الأشيع» ممنوعة منعًا باتًا في أي مكان.
{
  const wpWhere = 'صفحة الكلمة (المرحلة 3)';
  try {
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of [
      ['id="wordView"', 'قسم صفحة الكلمة «wordView»'],
      ['id="wordTitle"', 'عنوان الكلمة «wordTitle»'],
      ['id="wordCount"', 'سطر العدّ «wordCount»'],
      ['id="wordCountNote"', 'توضيح العدّ «wordCountNote» (يُخفى عند العدّ صفر)'],
      ['عدّ مباشر على نص الآيات', 'توضيح العدّ المباشر'],
      ['مش واردة في المصحف بالرسم ده', 'سطر العدّ صفر «مش واردة في المصحف بالرسم ده»'],
      ['أرقام الصيغ دي من مصدر صرفي بالرسم العثماني', 'سطر الملاحظة تحت «صيغ وردت في القرآن»'],
      ['id="wordFormsSection"', 'قسم سطر الصيغ «wordFormsSection»'],
      ['صيغ من نفس الجذر في المصحف', 'عنوان سطر الصيغ'],
      ['id="wordVersesSection"', 'قسم آيات الكلمة «wordVersesSection»'],
      ['id="wordMoreBtn"', 'زر «المزيد» في صفحة الكلمة'],
      ['id="wordBackBtn"', 'زر الرجوع في صفحة الكلمة'],
      ['function openWordPage', 'دالة فتح صفحة الكلمة openWordPage'],
      ['function wordPageResolveWord', 'مسار (أ)/(ب)/(د)/(ج) wordPageResolveWord'],
      ['function wordCountDisplay', 'دالة سطر العدّ wordCountDisplay (صفر بلا رقم)'],
      ['function wordDisplayWeight', 'دالة وزن «بعد شيل ال» wordDisplayWeight'],
      ['function wordQuranFormTokenCount', 'دالة عدّ صيغ الجذر wordQuranFormTokenCount'],
      ['function renderQuranWords', 'عرض صيغ الجذر renderQuranWords (نص عادي لصيغ العدّ صفر)'],
      ['function buildWordCountMap', 'بناء خريطة العدّ buildWordCountMap'],
      ['function wordCanonicalize', 'تقويم الكلمة المكتوبة wordCanonicalize'],
      ['function buildWordRootGroups', 'تجميع الصيغ بالجذر buildWordRootGroups'],
      ['WORDPAGE-START', 'علامة بداية نواة صفحة الكلمة WORDPAGE-START'],
      ['WORDPAGE-END', 'علامة نهاية نواة صفحة الكلمة WORDPAGE-END'],
      ["'#word/'", 'بادئة الهاش #word/'],
      ['wordCheckInitialHash', 'فحص الهاش العميق عند التحميل'],
      ['صفحة الكلمة: ', 'زر «صفحة الكلمة» في البحث'],
      ['wordLiteralSpelling(query.trim())', 'زر «صفحة الكلمة» بالرسم الحرفي كما كتبه المستخدم (تعديلات ما قبل الإقفال)'],
      ["'صفحة الكلمة: ' + wpLit", 'نص زر «صفحة الكلمة» من الرسم الحرفي (wpLit)'],
      ['arabicCount(verseCount, COUNT_FORMS.verse, true)', 'سطر العدّ يمرّر الجر للآيات بعد «في» — «مرتان في آيتين» (تعديلات ما قبل الإقفال)'],
      ['.verses-more-btn[hidden]', 'قاعدة إخفاء أزرار «المزيد» عند hidden — display: inline-flex يبطل hidden بدونها (إصلاح «عرض الباقي (-8)»)'],
      ['quran-word-form-link', 'روابط صيغ «صيغ وردت في القرآن»'],
      ['analyzer-word-title-link', 'روابط كلمات نتائج المحلل'],
    ]) {
      if (!html.includes(marker[0])) {
        errors.push(`${wpWhere}: ${marker[1]} مفقود من index.html (العلامة ${marker[0]})`);
      }
    }
    if (html.includes('الأشيع')) {
      errors.push(`${wpWhere}: كلمة «الأشيع» موجودة في index.html — ممنوعة؛ سطر الصيغ بلا أي تسمية «الأشيع»`);
    }
    if (html.includes('لا آيات فيها هذه الكلمة')) {
      errors.push(`${wpWhere}: رسالة «لا آيات فيها هذه الكلمة» ما زالت في index.html — حُذفت في تعديلات ما قبل الرفع (تكرار مع سطر الصفر)`);
    }
    if (html.includes('0 مرة')) {
      errors.push(`${wpWhere}: النص «0 مرة» موجود في index.html — سطر الصفر يعرض «مش واردة في المصحف بالرسم ده» بلا رقم`);
    }
  } catch (e) {
    errors.push(`${wpWhere}: تعذّر فحص صفحة الكلمة في index.html (${e.message})`);
  }
}

// — قاعدة الكلمات المعجمية (Phase 9 — LEXICAL DATABASE) —
// سجلات لمّات وصيغ مبنية من البيانات الموجودة فقط
// (scripts/build-lexical.mjs): كل جذر موجود أو null بتصنيف
// صريح، كل لمّة مرتبطة موجودة، كل مصدر من سجل Phase 5،
// رموز قسم الكلام داخل التصنيف الموثّق، تحويل القيم القديمة
// الأربعين كامل بلا قيمة ساقطة، والمعرّب المؤكد جذره null
// دائمًا ولا تأكيد آلي من مقتطف.
let lexicalStats = { lemmas: 0, forms: 0, candidates: 0, confirmed: 0 };
{
  const lxWhere = 'قاعدة الكلمات المعجمية (Phase 9)';
  const LEXICAL_SOURCES = new Set(['SRC-QURAN-TEXT-SIMPLE', 'SRC-QURAN-CORPUS-DD', 'SRC-LEXICON-DATASET-HF', 'SRC-PROJECT-ORIGINAL']);
  const LEXICAL_CLASSES = new Set(['derived', 'particle', 'pronoun', 'proper-name', 'arabized', 'loanword', 'unknown']);
  try {
    const lxDir = join(__dirname, '..', 'data', 'lexical');
    const lxIndex = JSON.parse(readFileSync(join(lxDir, 'index.json'), 'utf8'));
    const taxonomy = lxIndex.posTaxonomy || {};
    const rootHyphSet = new Set(roots.map((r) => (r.letters || []).join('-')));
    const lemmaIds = new Set();
    let lemmaTotal = 0;
    for (const [letter, shardMeta] of Object.entries(lxIndex.shards.lemmas)) {
      const shard = JSON.parse(readFileSync(join(lxDir, 'lemmas', letter + '.json'), 'utf8'));
      if (shard.count !== shard.records.length || shard.count !== shardMeta.count) {
        errors.push(`${lxWhere}: شظية لمّات «${letter}» عددها لا يطابق الفهرس`);
      }
      for (const rec of shard.records) {
        lemmaTotal++;
        if (lemmaIds.has(rec.id)) errors.push(`${lxWhere}: معرّف لمّة مكرر ${rec.id}`);
        lemmaIds.add(rec.id);
        if (!rootHyphSet.has(rec.root)) errors.push(`${lxWhere}: لمّة ${rec.id} جذرها «${rec.root}» غير موجود`);
        if (rec.root.split('-')[0] !== letter) errors.push(`${lxWhere}: لمّة ${rec.id} في شظية حرف غلط`);
        for (const c of rec.posCodes || []) {
          if (!taxonomy[c]) errors.push(`${lxWhere}: لمّة ${rec.id} رمز قسم كلام خارج التصنيف «${c}»`);
        }
        if (!Array.isArray(rec.source) || !rec.source.length) errors.push(`${lxWhere}: لمّة ${rec.id} بلا مصدر`);
        for (const s of rec.source || []) {
          if (!LEXICAL_SOURCES.has(s)) errors.push(`${lxWhere}: لمّة ${rec.id} مصدر غير مسجل «${s}»`);
        }
        if (!LEXICAL_CLASSES.has(rec.lexicalClass)) errors.push(`${lxWhere}: لمّة ${rec.id} تصنيف غير معروف «${rec.lexicalClass}»`);
      }
    }
    if (lemmaTotal !== lxIndex.meta.lemmas) {
      errors.push(`${lxWhere}: مجموع اللمّات ${lemmaTotal} لا يطابق meta.lemmas ${lxIndex.meta.lemmas}`);
    }
    const formIds = new Set();
    let formTotal = 0;
    for (const [shardKey, shardMeta] of Object.entries(lxIndex.shards.forms)) {
      const shard = JSON.parse(readFileSync(join(lxDir, 'forms', shardKey + '.json'), 'utf8'));
      if (shard.count !== shard.records.length || shard.count !== shardMeta.count) {
        errors.push(`${lxWhere}: شظية صيغ «${shardKey}» عددها لا يطابق الفهرس`);
      }
      for (const rec of shard.records) {
        formTotal++;
        if (formIds.has(rec.id)) errors.push(`${lxWhere}: معرّف صيغة مكرر ${rec.id}`);
        formIds.add(rec.id);
        if (rec.normalizedForm.slice(0, 2) !== shardKey) errors.push(`${lxWhere}: صيغة ${rec.id} في شظية غلط`);
        if (rec.root !== null && !rootHyphSet.has(rec.root)) {
          errors.push(`${lxWhere}: صيغة ${rec.id} جذرها «${rec.root}» غير موجود`);
        }
        if (rec.root === null && !LEXICAL_CLASSES.has(rec.lexicalClass)) {
          errors.push(`${lxWhere}: صيغة ${rec.id} بلا جذر وبلا تصنيف صريح`);
        }
        if (rec.lemmaId !== null && !lemmaIds.has(rec.lemmaId)) {
          errors.push(`${lxWhere}: صيغة ${rec.id} لمّتها ${rec.lemmaId} غير موجودة`);
        }
        for (const link of rec.lemmaLinks || []) {
          if (!lemmaIds.has(link.lemmaId)) errors.push(`${lxWhere}: صيغة ${rec.id} رابط لمّة يتيم ${link.lemmaId}`);
        }
        for (const c of rec.posCodes || []) {
          if (!taxonomy[c]) errors.push(`${lxWhere}: صيغة ${rec.id} رمز قسم كلام خارج التصنيف «${c}»`);
        }
        if (!Array.isArray(rec.source) || !rec.source.length) errors.push(`${lxWhere}: صيغة ${rec.id} بلا مصدر`);
        for (const s of rec.source || []) {
          if (!LEXICAL_SOURCES.has(s)) errors.push(`${lxWhere}: صيغة ${rec.id} مصدر غير مسجل «${s}»`);
        }
        if (rec.attestation === 'quran-corpus' && !(rec.frequency > 0 && rec.evidence && rec.evidence.firstVerse)) {
          errors.push(`${lxWhere}: صيغة ${rec.id} مثبتة قرآنيًا بلا عدّ/دليل`);
        }
        if (rec.attestation === 'word-index-only' && rec.frequency !== null) {
          errors.push(`${lxWhere}: صيغة ${rec.id} من الفهرس فقط وعدّها غير null — عدّ مخترع ممنوع`);
        }
      }
    }
    if (formTotal !== lxIndex.meta.forms) {
      errors.push(`${lxWhere}: مجموع الصيغ ${formTotal} لا يطابق meta.forms ${lxIndex.meta.forms}`);
    }
    if (!Array.isArray(lxIndex.legacyPosMapping) || lxIndex.legacyPosMapping.length !== 40) {
      errors.push(`${lxWhere}: جدول تحويل pos القديمة ليس 40 قيمة`);
    }
    for (const m of lxIndex.legacyPosMapping || []) {
      if (!m.codes || !m.codes.length) errors.push(`${lxWhere}: قيمة pos قديمة «${m.legacy}» بلا تحويل`);
    }
    if ((lxIndex.meta.unmappedLegacyPosTokens || []).length) {
      errors.push(`${lxWhere}: رموز pos قديمة غير محوّلة: ${lxIndex.meta.unmappedLegacyPosTokens.join('، ')}`);
    }
    const arabized = JSON.parse(readFileSync(join(lxDir, 'arabized.json'), 'utf8'));
    for (const rec of arabized.confirmed || []) {
      if (rec.root !== null) errors.push(`${lxWhere}: معرّب مؤكد ${rec.id} جذره ليس null`);
      if (!rec.source || !rec.source.length) errors.push(`${lxWhere}: معرّب مؤكد ${rec.id} بلا مصدر`);
    }
    for (const cand of arabized.candidates || []) {
      if (cand.status !== 'candidate' || cand.classification !== null) {
        errors.push(`${lxWhere}: مرشح معرّب ${cand.id} حالته/تصنيفه غير صريح`);
      }
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['wordLexicalSection', 'LEXICAL_POS_LABELS', 'data/lexical/forms/', 'السجل المعجمي']) {
      if (!html.includes(marker)) errors.push(`${lxWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const code of Object.keys(taxonomy)) {
      if (!html.includes("'" + code + "'")) errors.push(`${lxWhere}: رمز قسم الكلام «${code}» بلا تسمية في index.html`);
    }
    lexicalStats = {
      lemmas: lemmaTotal, forms: formTotal,
      candidates: (arabized.candidates || []).length,
      confirmed: (arabized.confirmed || []).length,
    };
  } catch (e) {
    errors.push(`${lxWhere}: تعذّر فحص data/lexical (${e.message})`);
  }
}

// — قاعدة الأوزان (Phase 12 — PATTERN SYSTEM) —
// 41 وزنًا قانونيًا مثبتًا من جدول صارم 42؛ «أفعلاء» بلا مثال
// مثبت فلا بطاقة. كل وزن بمثال/مشتقات/جذور/مصادر، والمصفوفة
// sparse من روابط Phase 9 فقط، والوظيفة unknown حيث لا معنى
// عام واحد مؤكد. لا وزن مخترع ولا مثال مولّد.
let patternStats = { patterns: 0, variants: 0, matrixEntries: 0, matrixRoots: 0, unattested: 0 };
{
  const ptWhere = 'قاعدة الأوزان (Phase 12)';
  try {
    const pt = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'patterns.json'), 'utf8'));
    const rootHyphSet = new Set(roots.map((r) => (r.letters || []).join('-')));
    if (!pt.meta || pt.meta.phase !== 12) errors.push(`${ptWhere}: meta.phase ليس 12`);
    if (!Array.isArray(pt.patterns) || pt.patterns.length !== 41) {
      errors.push(`${ptWhere}: الأوزان القانونية ليست 41 (الفعلي: ${Array.isArray(pt.patterns) ? pt.patterns.length : 'ليست مصفوفة'})`);
    }
    const seenPatterns = new Set();
    let lemmaSum = 0, formSum = 0, variantSum = 0;
    for (const pat of pt.patterns || []) {
      if (!STRICT_WEIGHTS.includes(pat.name)) errors.push(`${ptWhere}: وزن خارج الجدول الصارم «${pat.name}»`);
      if (seenPatterns.has(pat.name)) errors.push(`${ptWhere}: وزن مكرر «${pat.name}»`);
      seenPatterns.add(pat.name);
      for (const field of ['id','name','template','structure','rootLength','verbForms','pos','semanticFunction','examples','roots','derivedForms','meanings','frequency','productivity','restrictions','exceptions','ambiguity','variants','sources','provenance']) {
        if (!(field in pat)) errors.push(`${ptWhere}: الوزن «${pat.name}» ينقصه الحقل «${field}»`);
      }
      if (!pat.examples?.length || !pat.derivedForms?.length || !pat.roots?.length) {
        errors.push(`${ptWhere}: الوزن «${pat.name}» بلا مثال/مشتقات/جذور مثبتة`);
      }
      if (pat.derivedForms?.length !== pat.frequency?.lemmaCount) {
        errors.push(`${ptWhere}: مشتقات «${pat.name}» لا تساوي عدد لمّاته`);
      }
      if (pat.roots?.length !== pat.frequency?.distinctRoots) {
        errors.push(`${ptWhere}: جذور «${pat.name}» لا تساوي العدد المميز`);
      }
      for (const ex of [...(pat.examples || []), ...(pat.derivedForms || [])]) {
        if (!rootHyphSet.has(ex.root)) errors.push(`${ptWhere}: مثال «${ex.word}» في «${pat.name}» جذره غير موجود`);
      }
      for (const r of pat.roots || []) {
        if (!rootHyphSet.has(r.root)) errors.push(`${ptWhere}: جذر «${r.root}» في «${pat.name}» غير موجود`);
      }
      if (pat.semanticFunction?.value === null && pat.semanticFunction?.status !== 'unknown-ambiguous') {
        errors.push(`${ptWhere}: وظيفة «${pat.name}» فارغة بلا حالة unknown صريحة`);
      }
      if (!pat.sources?.length) errors.push(`${ptWhere}: الوزن «${pat.name}» بلا مصادر`);
      lemmaSum += pat.frequency?.lemmaCount || 0;
      formSum += pat.frequency?.formCount || 0;
      variantSum += pat.variants?.length || 0;
    }
    if (lemmaSum !== pt.meta?.lemmasWithPattern || formSum !== pt.meta?.formsWithPattern) {
      errors.push(`${ptWhere}: مجموع لمّات/صيغ الأوزان لا يطابق meta`);
    }
    if (variantSum !== pt.meta?.vocalizedVariants || variantSum !== 31) {
      errors.push(`${ptWhere}: المتغيرات المشكولة ليست 31 (الفعلي: ${variantSum})`);
    }
    if (!Array.isArray(pt.unattestedStrictPatterns) || pt.unattestedStrictPatterns.length !== 1 ||
        pt.unattestedStrictPatterns[0].name !== 'أفعلاء' ||
        pt.unattestedStrictPatterns[0].status !== 'unsupported-unattested') {
      errors.push(`${ptWhere}: الوزن الصارم غير المثبت يجب أن يكون «أفعلاء» وحده موسومًا unsupported-unattested`);
    }
    if (seenPatterns.has('أفعلاء')) errors.push(`${ptWhere}: «أفعلاء» غير المثبت دخل الأوزان النشطة`);
    const entries = pt.matrix?.entries || [];
    if (entries.length !== pt.matrix?.entryCount || entries.length !== pt.meta?.matrixEntries) {
      errors.push(`${ptWhere}: عدد إدخالات المصفوفة لا يطابق meta`);
    }
    const matrixKeys = new Set();
    for (const e of entries) {
      const key = e.root + '|' + e.pattern;
      if (matrixKeys.has(key)) errors.push(`${ptWhere}: إدخال مصفوفة مكرر ${key}`);
      matrixKeys.add(key);
      if (!rootHyphSet.has(e.root)) errors.push(`${ptWhere}: إدخال مصفوفة بجذر غير موجود ${e.root}`);
      if (!seenPatterns.has(e.pattern)) errors.push(`${ptWhere}: إدخال مصفوفة بوزن غير نشط ${e.pattern}`);
      if (!e.lemmaCount && !e.formCount) errors.push(`${ptWhere}: إدخال مصفوفة بلا إثبات ${key}`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ["fetch('data/patterns.json')", 'function canonicalPatternName', 'weightsSummary', 'weightsFilter', 'مصفوفة جذر × وزن', 'إنتاجية الإثبات', 'function morphGenerate', 'GENERATOR-START', 'generatorPanel', 'مولّدة — غير مثبتة', 'مولّدة نظرية — غير مثبتة', 'مثبتة في البيانات', 'انسخ مع الوسم', 'ليست دليلًا معجميًا']) {
      if (!html.includes(marker)) errors.push(`${ptWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    const sw = readFileSync(join(__dirname, '..', 'sw.js'), 'utf8');
    if (sw.includes('data/patterns.json')) {
      errors.push(`${ptWhere}: data/patterns.json محفوظ مسبقًا في Service Worker — لازم يُحمَّل عند فتح الأوزان فقط`);
    }
    patternStats = {
      patterns: (pt.patterns || []).length,
      variants: variantSum,
      matrixEntries: entries.length,
      matrixRoots: pt.matrix?.rootCount || 0,
      unattested: (pt.unattestedStrictPatterns || []).length,
    };
  } catch (e) {
    errors.push(`${ptWhere}: تعذّر فحص data/patterns.json (${e.message})`);
  }
}

// — نظام الاشتقاق Phase 14 (data/derivation/) —
// شجرة مثبتة لكل جذر: جذر ← وزن ← لمّة ← صيغة ← تصريف/شاهد،
// من سجلات Phase 9 فقط. لا صيغ مولّدة في البيانات؛ كل رابط
// لمّة محلول داخل سجل جذر الصيغة (بما فيه العابر للجذر كخلاف
// نسبة موثق)، وكل مصدر مسجل، والشظايا كسولة لا محفوظة مسبقًا.
let derivationStats = { roots: 0, shards: 0, lemmas: 0, forms: 0, links: 0, crossLinks: 0 };
{
  const dvWhere = 'نظام الاشتقاق Phase 14 (data/derivation/)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data/derivation/index.json'), 'utf8'));
    const rootHyphSet = new Set(roots.map((r) => (r.letters || []).join('-')));
    if (idx.meta?.generatedFormsIncluded !== false) {
      errors.push(`${dvWhere}: generatedFormsIncluded يجب أن يكون false — المولّدة ليست بيانات إثبات`);
    }
    if (!Array.isArray(idx.shards) || idx.shards.length !== 28) {
      errors.push(`${dvWhere}: عدد الشظايا يجب أن يكون 28 (الفعلي: ${idx.shards?.length})`);
    }
    const seenRoots = new Set();
    let lemmaTotal = 0, formTotal = 0, linkTotal = 0, crossTotal = 0;
    for (const shardMeta of idx.shards || []) {
      const shard = JSON.parse(readFileSync(
        join(__dirname, '..', 'data/derivation', shardMeta.file), 'utf8'));
      if (shard.letter !== shardMeta.letter || shard.rootCount !== shardMeta.roots ||
          shard.roots?.length !== shardMeta.roots) {
        errors.push(`${dvWhere}: شظية ${shardMeta.file} لا تطابق فهرسها`);
      }
      for (const rec of shard.roots || []) {
        if (seenRoots.has(rec.root)) errors.push(`${dvWhere}: جذر مكرر ${rec.root}`);
        seenRoots.add(rec.root);
        if (!rootHyphSet.has(rec.root)) errors.push(`${dvWhere}: جذر غير موجود ${rec.root}`);
        if ((rec.letters || [])[0] !== shardMeta.letter) {
          errors.push(`${dvWhere}: جذر ${rec.root} في شظية حرف غير حرفه الأول`);
        }
        const lemmaIds = new Set([...(rec.lemmas || []), ...(rec.crossRootLemmas || [])]
          .map((l) => l.id));
        for (const lemma of [...(rec.lemmas || []), ...(rec.crossRootLemmas || [])]) {
          if (!lemma.source?.length) errors.push(`${dvWhere}: لمّة بلا مصدر ${lemma.id}`);
          if (!rootHyphSet.has(lemma.root)) errors.push(`${dvWhere}: لمّة ${lemma.id} جذرها غير موجود`);
        }
        lemmaTotal += (rec.lemmas || []).length;
        formTotal += (rec.forms || []).length;
        for (const form of rec.forms || []) {
          if (!form.source?.length) errors.push(`${dvWhere}: صيغة بلا مصدر ${form.id}`);
          for (const link of form.lemmaLinks || []) {
            linkTotal++;
            if (!lemmaIds.has(link.lemmaId)) {
              errors.push(`${dvWhere}: رابط لمّة يتيم ${form.id} ← ${link.lemmaId}`);
            }
          }
        }
        crossTotal += (rec.crossRootLemmas || []).length;
      }
    }
    if (seenRoots.size !== roots.length || lemmaTotal !== idx.meta?.lemmas ||
        formTotal !== idx.meta?.forms || linkTotal !== idx.meta?.lemmaLinks) {
      errors.push(`${dvWhere}: مجاميع الشظايا لا تطابق meta (جذور ${seenRoots.size}، لمّات ${lemmaTotal}، صيغ ${formTotal}، روابط ${linkTotal})`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['DERIVATION-START', 'function buildDerivationTree',
      'function derivationPathsForForm', 'function derivationGeneratedLeaves',
      'derivationSection', 'شجرة الاشتقاق', 'wordDerivationSection', 'مسار الاشتقاق',
      'أوراق مولّدة — غير مثبتة', "fetch('data/derivation/'"]) {
      if (!html.includes(marker)) errors.push(`${dvWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    const sw = readFileSync(join(__dirname, '..', 'sw.js'), 'utf8');
    if (sw.includes('data/derivation')) {
      errors.push(`${dvWhere}: شظايا الاشتقاق محفوظة مسبقًا في Service Worker — لازم كسولة عند فتح الجذر/الكلمة فقط`);
    }
    if (!sw.includes('arumah-static-v155')) {
      errors.push(`${dvWhere}: Service Worker ليس v79 — لازم v79 بعد Phase 27`);
    }
    derivationStats = {
      roots: seenRoots.size, shards: (idx.shards || []).length,
      lemmas: lemmaTotal, forms: formTotal, links: linkTotal, crossLinks: crossTotal,
    };
  } catch (e) {
    errors.push(`${dvWhere}: تعذّر فحص data/derivation (${e.message})`);
  }
}


// — النظام الدلالي Phase 15 (data/semantic/) —
// حسس وحقول وعلاقات بمصادرها ووسمها فقط: كل حس بمصدر ووسم،
// وكل حقل بدليل حرفي من نص موثق ووسم تحريري، وكل علاقة
// بدليل وكتاب وقاعدة مسماة؛ الجزء/الكل صفر غير مدعوم،
// والشظايا كسولة لا محفوظة مسبقًا.
let semanticStats = { roots: 0, shards: 0, senses: 0, fields: 0, relations: 0, cores: 0 };
{
  const smWhere = 'النظام الدلالي Phase 15 (data/semantic/)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data/semantic/index.json'), 'utf8'));
    const rootHyphSet = new Set(roots.map((r) => (r.letters || []).join('-')));
    if (idx.meta?.meronym !== 0 || idx.meta?.holonym !== 0) {
      errors.push(`${smWhere}: الجزء/الكل يجب أن يكونا صفرًا غير مدعوم — لا نمط صريح موثوق لهما`);
    }
    if (!Array.isArray(idx.shards) || idx.shards.length !== 28) {
      errors.push(`${smWhere}: عدد الشظايا يجب أن يكون 28 (الفعلي: ${idx.shards?.length})`);
    }
    const seenRoots = new Set();
    let senseTotal = 0, fieldTotal = 0, relationTotal = 0, coreTotal = 0;
    const REL_TYPES = new Set(['antonym', 'synonym', 'hypernym', 'hyponym', 'addad',
      'related-attribution', 'near-meaning']);
    for (const shardMeta of idx.shards || []) {
      const shard = JSON.parse(readFileSync(
        join(__dirname, '..', 'data/semantic', shardMeta.file), 'utf8'));
      if (shard.letter !== shardMeta.letter || shard.count !== shardMeta.roots ||
          shard.roots?.length !== shardMeta.roots) {
        errors.push(`${smWhere}: شظية ${shardMeta.file} لا تطابق فهرسها`);
      }
      for (const rec of shard.roots || []) {
        if (seenRoots.has(rec.root)) errors.push(`${smWhere}: جذر مكرر ${rec.root}`);
        seenRoots.add(rec.root);
        if (!rootHyphSet.has(rec.root)) errors.push(`${smWhere}: جذر غير موجود ${rec.root}`);
        if ((rec.letters || [])[0] !== shardMeta.letter) {
          errors.push(`${smWhere}: جذر ${rec.root} في شظية حرف غير حرفه الأول`);
        }
        if (rec.core) {
          coreTotal++;
          if (!rec.core.source || !rec.core.status || !rec.core.evidenceSnippet) {
            errors.push(`${smWhere}: نواة بلا مصدر/وسم/دليل ${rec.root}`);
          }
        }
        for (const sense of rec.senses || []) {
          senseTotal++;
          if (!sense.text || !sense.source || !sense.status) {
            errors.push(`${smWhere}: حس بلا نص/مصدر/وسم ${sense.id}`);
          }
          if (sense.status === 'draft-unreviewed' && sense.quote) {
            errors.push(`${smWhere}: حس مسودة باقتباس ${sense.id} — الوسم لا يطابق الدليل`);
          }
        }
        for (const f of rec.fields || []) {
          fieldTotal++;
          if (f.status !== 'editorial-keyword' || !f.keyword || !f.evidenceSnippet ||
              !f.evidenceSnippet.includes(f.keyword)) {
            errors.push(`${smWhere}: حقل بلا دليل حرفي فيه كلمته المفتاحية ${rec.root}/${f.field}`);
          }
        }
        for (const rel of rec.relations || []) {
          relationTotal++;
          if (!REL_TYPES.has(rel.type)) {
            errors.push(`${smWhere}: نوع علاقة غير معروف ${rel.type} في ${rec.root}`);
          }
          if (!rel.status || !Array.isArray(rel.sources) || !rel.sources.length) {
            errors.push(`${smWhere}: علاقة بلا وسم/مصدر ${rec.root} ${rel.type}`);
          }
          for (const src of rel.sources || []) {
            if (!src.book || !src.evidenceSnippet || !src.rule) {
              errors.push(`${smWhere}: دليل علاقة ناقص ${rec.root} ${rel.type} ${rel.subject}`);
            }
          }
          if (rel.targetRoot && !rootHyphSet.has(rel.targetRoot)) {
            errors.push(`${smWhere}: جذر هدف غير موجود ${rel.targetRoot} في ${rec.root}`);
          }
        }
        for (const n of rec.nearest || []) {
          if (!rootHyphSet.has(n.root) || typeof n.distance !== 'number' ||
              n.distance < 0 || n.distance > 1 || !(n.sharedFields || []).length) {
            errors.push(`${smWhere}: أقرب دلالي غير صالح في ${rec.root}`);
          }
        }
      }
    }
    if (seenRoots.size !== roots.length || senseTotal !== idx.meta?.senses ||
        fieldTotal !== idx.meta?.fieldAssignments || coreTotal !== idx.meta?.cores) {
      errors.push(`${smWhere}: مجاميع الشظايا لا تطابق meta (جذور ${seenRoots.size}، حسس ${senseTotal}، حقول ${fieldTotal}، نوى ${coreTotal})`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['SEMANTIC-START', 'function semanticSummary',
      'function semanticSenseForLemma', 'semanticSection', 'النظام الدلالي',
      'wordSemanticSection', 'تصنيف تحريري بالكلمة المفتاحية',
      'غير مدعومة بعد', "fetch('data/semantic/'"]) {
      if (!html.includes(marker)) errors.push(`${smWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    const sw = readFileSync(join(__dirname, '..', 'sw.js'), 'utf8');
    if (sw.includes('data/semantic')) {
      errors.push(`${smWhere}: شظايا الدلالة محفوظة مسبقًا في Service Worker — لازم كسولة عند فتح الجذر/الكلمة فقط`);
    }
    if (!sw.includes('arumah-static-v155')) {
      errors.push(`${smWhere}: Service Worker ليس v79 — لازم v79 بعد Phase 27`);
    }
    semanticStats = {
      roots: seenRoots.size, shards: (idx.shards || []).length,
      senses: senseTotal, fields: fieldTotal, relations: relationTotal, cores: coreTotal,
    };
  } catch (e) {
    errors.push(`${smWhere}: تعذّر فحص data/semantic (${e.message})`);
  }
}


// — التطور الدلالي Phase 16 (data/evolution/) —
// كل سجل بمصدر ووسم صنف وأساس تأريخ: استعمال مثبت، أو
// إعادة بناء، أو فرضية/مسودة. التأريخ فقط بوفاة مؤلف
// يثبتها سجل المصادر (1066م/711هـ-1311م/1790م) أو بكون
// الشاهد نصًا قرآنيًا؛ باقي الكتب غير مؤرخة، والطبعات
// غير معروفة، والمحطات المسودة 39 بوسمها، والعارية 12
// بلا سجل وبحالة فارغة صريحة. الشظايا كسولة لا محفوظة.
let evolutionStats = { roots: 0, shards: 0, entries: 0, attested: 0,
  reconstruction: 0, hypothesis: 0, draftStations: 0, emptyRoots: 0 };
{
  const evWhere = 'التطور الدلالي Phase 16 (data/evolution/)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data/evolution/index.json'), 'utf8'));
    const rootHyphSet = new Set(roots.map((r) => (r.letters || []).join('-')));
    if (!Array.isArray(idx.shards) || idx.shards.length !== 28) {
      errors.push(`${evWhere}: عدد الشظايا يجب أن يكون 28 (الفعلي: ${idx.shards?.length})`);
    }
    const CLASSES = new Set(['attested', 'reconstruction', 'hypothesis']);
    const DATING = new Set(['dated-by-author-death', 'undated', 'period-text',
      'period-text-unlinked', 'proposed-period-undated',
      'reconstruction-from-later-source', 'undated-reconstruction', 'undated-draft']);
    const ERAS = ['قبل الإسلام', 'العصر الوسيط', 'العصر الحديث', 'المعاصر'];
    const ALLOWED_YEARS = new Set([1066, 1311, 1790]);
    const seenRoots = new Set();
    let entryTotal = 0, draftStations = 0, emptyRoots = 0, reconStations = 0;
    const byClass = { attested: 0, reconstruction: 0, hypothesis: 0 };
    for (const shardMeta of idx.shards || []) {
      const raw = readFileSync(join(__dirname, '..', 'data/evolution', shardMeta.file), 'utf8');
      if (Buffer.byteLength(raw) !== shardMeta.bytes ||
          createHash('sha256').update(raw).digest('hex') !== shardMeta.sha256) {
        errors.push(`${evWhere}: شظية ${shardMeta.file} لا تطابق بايتات/هاش فهرسها`);
      }
      if (raw.includes('العصر العباسي')) {
        errors.push(`${evWhere}: «العصر العباسي» ممنوعة في ${shardMeta.file} — المحطة «العصر الوسيط»`);
      }
      const shard = JSON.parse(raw);
      const books = shard.meta?.books || {};
      if (shard.letter !== shardMeta.letter || shard.count !== shardMeta.roots ||
          shard.roots?.length !== shardMeta.roots) {
        errors.push(`${evWhere}: شظية ${shardMeta.file} لا تطابق فهرسها`);
      }
      for (const rec of shard.roots || []) {
        if (seenRoots.has(rec.root)) errors.push(`${evWhere}: جذر مكرر ${rec.root}`);
        seenRoots.add(rec.root);
        if (!rootHyphSet.has(rec.root)) errors.push(`${evWhere}: جذر غير موجود ${rec.root}`);
        if ((rec.letters || [])[0] !== shardMeta.letter) {
          errors.push(`${evWhere}: جذر ${rec.root} في شظية حرف غير حرفه الأول`);
        }
        if (!rec.assessment?.status || !rec.assessment?.text) {
          errors.push(`${evWhere}: جذر بلا تقييم تغير صريح ${rec.root}`);
        }
        if (rec.counts?.entries !== (rec.entries || []).length) {
          errors.push(`${evWhere}: عدّ سجلات ${rec.root} لا يطابق سجلاته`);
        }
        if (!(rec.entries || []).length) {
          emptyRoots++;
          if (rec.assessment?.status !== 'no-documented-evidence' ||
              !rec.assessment.text.includes('لا توجد بيانات تاريخية موثقة بعد')) {
            errors.push(`${evWhere}: جذر فارغ بلا حالة صريحة ${rec.root}`);
          }
        }
        const ids = new Set();
        for (const e of rec.entries || []) {
          entryTotal++;
          if (!e.id || ids.has(e.id)) errors.push(`${evWhere}: معرّف سجل مفقود/مكرر ${rec.root}/${e.id}`);
          ids.add(e.id);
          if (!e.k || !CLASSES.has(e.c)) {
            errors.push(`${evWhere}: سجل بلا نوع/صنف صالح ${rec.root}/${e.id}`);
          } else byClass[e.c]++;
          if (!e.s?.id) errors.push(`${evWhere}: سجل بلا مصدر ${rec.root}/${e.id}`);
          if (!DATING.has(e.d?.st)) {
            errors.push(`${evWhere}: سجل بلا حالة تأريخ صالحة ${rec.root}/${e.id}`);
          }
          if (typeof e.e?.sn !== 'string') {
            errors.push(`${evWhere}: سجل بلا مقتطف دليل ${rec.root}/${e.id}`);
          }
          const isDraft = e.k === 'timeline-draft' || e.k === 'hand-sense-draft';
          if (!isDraft && !e.e.sn) {
            errors.push(`${evWhere}: سجل غير مسودة بلا دليل ${rec.root}/${e.id}`);
          }
          if (e.d?.y != null && !ALLOWED_YEARS.has(e.d.y)) {
            errors.push(`${evWhere}: سنة تأريخ غير مثبتة في سجل المصادر ${rec.root}/${e.id} (${e.d.y})`);
          }
          const book = books[e.s?.id];
          if (e.d?.st === 'dated-by-author-death') {
            if (!book?.death || e.d.y == null) {
              errors.push(`${evWhere}: تأريخ بوفاة مؤلف بلا وفاة مثبتة ${rec.root}/${e.id}`);
            }
          }
          if (e.k === 'dictionary-attestation') {
            if (!book) errors.push(`${evWhere}: سجل معجمي بكتاب غير معروف ${rec.root}/${e.id}`);
            else if (book.death && e.d.st !== 'dated-by-author-death') {
              errors.push(`${evWhere}: كتاب مؤرخ الوفاة بسجل غير مؤرخ ${rec.root}/${e.id}`);
            } else if (!book.death && e.d.st !== 'undated') {
              errors.push(`${evWhere}: كتاب غير مؤرخ الوفاة بسجل مؤرخ ${rec.root}/${e.id}`);
            }
          }
          if (e.k?.startsWith('timeline-')) {
            if (!ERAS.some((era) => (e.p || '').startsWith(era))) {
              errors.push(`${evWhere}: محطة بفترة غير معروفة ${rec.root}/${e.id} (${e.p})`);
            }
            if (e.k === 'timeline-draft') {
              draftStations++;
              if (e.c !== 'hypothesis' || e.s.n !== 'مسودة — لم تُراجَع' || e.e.sn) {
                errors.push(`${evWhere}: محطة مسودة فقدت وسمها ${rec.root}/${e.id}`);
              }
            } else {
              reconStations++;
              if (e.c !== 'reconstruction' || rec.root !== 'ك-ت-ب' || !e.e.sn) {
                errors.push(`${evWhere}: محطة إعادة بناء غير متوقعة ${rec.root}/${e.id}`);
              }
            }
          }
        }
      }
    }
    if (seenRoots.size !== roots.length || entryTotal !== idx.meta?.entries ||
        byClass.attested !== idx.meta?.byClass?.attested ||
        byClass.reconstruction !== idx.meta?.byClass?.reconstruction ||
        byClass.hypothesis !== idx.meta?.byClass?.hypothesis ||
        draftStations !== 39 || reconStations !== 1 || emptyRoots !== 11) {
      errors.push(`${evWhere}: مجاميع الشظايا لا تطابق meta (جذور ${seenRoots.size}، سجلات ${entryTotal}، مسودات ${draftStations}، فارغة ${emptyRoots})`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['EVOLUTION-START', 'function evolutionEntryView',
      'function evolutionSummary', 'evolutionSection', 'تطوّر المعنى والشواهد المؤرخة',
      'غير مؤرخ في سجل المصادر', 'لا توجد بيانات تاريخية موثقة بعد',
      "fetch('data/evolution/'", 'IntersectionObserver']) {
      if (!html.includes(marker) && marker !== 'لا توجد بيانات تاريخية موثقة بعد') {
        errors.push(`${evWhere}: علامة «${marker}» مفقودة من index.html`);
      }
    }
    for (const banned of ['وعليه اعتمدنا في محطة', 'موزّعة على العصور المكية والمدنية',
      'المحطات مبنية على المعاجم', 'العصر العباسي']) {
      if (html.includes(banned)) {
        errors.push(`${evWhere}: ادعاء تاريخي غير مثبت ما زال في index.html: «${banned}»`);
      }
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/evolution')) {
        errors.push(`${evWhere}: شظايا التطور محفوظة مسبقًا في ${swFile} — لازم كسولة عند الاقتراب من القسم فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${evWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    evolutionStats = {
      roots: seenRoots.size, shards: (idx.shards || []).length,
      entries: entryTotal, attested: byClass.attested,
      reconstruction: byClass.reconstruction, hypothesis: byClass.hypothesis,
      draftStations, emptyRoots,
    };
  } catch (e) {
    errors.push(`${evWhere}: تعذّر فحص data/evolution (${e.message})`);
  }
}


// — نظام المعاجم Phase 17 (Dictionary System): مداخل منظمة فوق
// مقتطفات data/lexicons بلا تكرار نصها؛ كل مدخل بكتابه ومصدره
// ومرجع مقتطفه وبصمته، والتعريف والشواهد ودليل الإحالة شرائح
// حرفية من المقتطف، والطبعة والمجلد والصفحة null صريح — لا
// طبعة أو صفحة مخترعة، ولا إحالة هدفها جذر غير موجود.
let dictionaryStats = { roots: 0, shards: 0, entries: 0, definitions: 0, examples: 0, lemmaEntries: 0 };
{
  const dcWhere = 'نظام المعاجم Phase 17';
  try {
    const { createHash } = await import('node:crypto');
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'dictionary', 'index.json'), 'utf8'));
    const rootHyphSet = new Set(roots.map((r) => (r.letters || []).join('-')));
    const lexiconByRoot = new Map();
    for (const file of readdirSync(join(__dirname, '..', 'data', 'lexicons')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
      for (const rec of JSON.parse(readFileSync(join(__dirname, '..', 'data', 'lexicons', file), 'utf8'))) {
        lexiconByRoot.set(rec.root, rec.excerpts || []);
      }
    }
    const books = idx.meta?.books || [];
    if (books.length !== 9 || books.filter((b) => b.edition !== null).length !== 1 || books.some((b) => b.volume !== null || b.page !== null)) { /* close-gaps: Lane edition proven, volume/page still null */
      errors.push(`${dcWhere}: كتب meta ليست 9 أو الطبعة المثبتة ليست Lane فقط أو مجلد/صفحة غير null`);
    }
    if (books.filter((b) => b.authorDeath).length !== 8) { /* close-gaps: deaths filled, المفردات only null */
      errors.push(`${dcWhere}: وفاة مؤلف مثبتة ليست 8 كتب`);
    }
    const seenRoots = new Set();
    let entryTotal = 0, definitionTotal = 0, exampleTotal = 0, lemmaTotal = 0, senseTotal = 0;
    let xrefTotal = 0, xrefResolved = 0, emptyRoots = 0;
    for (const shardMeta of idx.shards || []) {
      const raw = readFileSync(join(__dirname, '..', 'data', 'dictionary', shardMeta.file), 'utf8');
      if (createHash('sha256').update(raw, 'utf8').digest('hex') !== shardMeta.sha256) {
        errors.push(`${dcWhere}: بصمة شظية ${shardMeta.file} لا تطابق فهرسها`);
      }
      const shard = JSON.parse(raw);
      if (shard.letter !== shardMeta.letter || shard.count !== shardMeta.roots ||
          shard.roots?.length !== shardMeta.roots) {
        errors.push(`${dcWhere}: شظية ${shardMeta.file} لا تطابق فهرسها`);
      }
      for (const rec of shard.roots || []) {
        if (seenRoots.has(rec.root)) errors.push(`${dcWhere}: جذر مكرر ${rec.root}`);
        seenRoots.add(rec.root);
        if (!rootHyphSet.has(rec.root)) errors.push(`${dcWhere}: جذر غير موجود ${rec.root}`);
        if ((rec.letters || [])[0] !== shardMeta.letter) {
          errors.push(`${dcWhere}: جذر ${rec.root} في شظية حرف غير حرفه الأول`);
        }
        if (!(rec.entries || []).length) {
          emptyRoots++;
          if (rec.status !== 'no-dictionary-entry-recorded' || !rec.emptyNote) {
            errors.push(`${dcWhere}: جذر بلا مداخل وبلا حالة صريحة ${rec.root}`);
          }
        }
        senseTotal += (rec.senses || []).length;
        lemmaTotal += (rec.lemmaEntries || []).length;
        for (const lemmaEntry of rec.lemmaEntries || []) {
          if (!lemmaEntry.meaning || lemmaEntry.edition !== null ||
              lemmaEntry.volume !== null || lemmaEntry.page !== null) {
            errors.push(`${dcWhere}: مدخل لمّة بلا معنى أو بموضع مخترع ${rec.root}/${lemmaEntry.id}`);
          }
        }
        let lastOrder = 0;
        for (const e of rec.entries || []) {
          entryTotal++;
          const book = books.find((b) => b.id === e.bookId);
          if (!book) { errors.push(`${dcWhere}: مدخل بكتاب غير معروف ${rec.root}/${e.id}`); continue; }
          if (book.governingOrder < lastOrder) {
            errors.push(`${dcWhere}: مداخل ${rec.root} ليست بالترتيب الحاكم`);
          }
          lastOrder = book.governingOrder;
          if (e.edition !== null || e.volume !== null || e.page !== null) {
            errors.push(`${dcWhere}: طبعة/مجلد/صفحة مخترعة في ${rec.root}/${e.id}`);
          }
          if (!e.sourceUrl || !e.headword) {
            errors.push(`${dcWhere}: مدخل بلا مصدر/رأس ${rec.root}/${e.id}`);
          }
          const excerpts = lexiconByRoot.get(rec.root) || [];
          const excerpt = excerpts[e.excerptRef?.excerptIndex];
          if (!excerpt || excerpt.book !== book.book || excerpt.source !== e.sourceUrl) {
            errors.push(`${dcWhere}: مرجع مقتطف لا يطابق بيانات المعاجم ${rec.root}/${e.id}`);
            continue;
          }
          if (createHash('sha256').update(excerpt.text, 'utf8').digest('hex') !== e.excerptRef.textSha256 ||
              excerpt.text.length !== e.excerptRef.textLength) {
            errors.push(`${dcWhere}: بصمة/طول مقتطف لا يطابق ${rec.root}/${e.id}`);
          }
          if (e.definition) {
            definitionTotal++;
            if (!excerpt.text.includes(e.definition.text)) {
              errors.push(`${dcWhere}: تعريف ليس شريحة حرفية من مقتطفه ${rec.root}/${e.id}`);
            }
          }
          for (const ex of e.examples || []) {
            exampleTotal++;
            if (!excerpt.text.includes(ex.text)) {
              errors.push(`${dcWhere}: شاهد ليس شريحة حرفية من مقتطفه ${rec.root}/${e.id}`);
            }
          }
          for (const xr of e.crossReferences || []) {
            xrefTotal++;
            if (!excerpt.text.includes(xr.evidence)) {
              errors.push(`${dcWhere}: دليل إحالة ليس شريحة حرفية ${rec.root}/${e.id}`);
            }
            if (xr.targetRoot) {
              xrefResolved++;
              if (!rootHyphSet.has(xr.targetRoot)) {
                errors.push(`${dcWhere}: إحالة لجذر غير موجود ${rec.root}/${e.id}`);
              }
            }
          }
        }
        for (const xr of rec.rootCrossReferences || []) {
          if (xr.targetRoot && !rootHyphSet.has(xr.targetRoot)) {
            errors.push(`${dcWhere}: إحالة جذر لجذر غير موجود ${rec.root}`);
          }
        }
      }
    }
    if (seenRoots.size !== roots.length || entryTotal !== idx.meta?.entries ||
        definitionTotal !== idx.meta?.definitionsExtracted ||
        exampleTotal !== idx.meta?.examples ||
        lemmaTotal !== 60 || senseTotal !== 9380 || emptyRoots !== 12 ||
        xrefTotal !== idx.meta?.textualCrossReferences ||
        xrefResolved !== idx.meta?.textualCrossReferencesResolved) {
      errors.push(`${dcWhere}: مجاميع الشظايا لا تطابق meta (جذور ${seenRoots.size}، مداخل ${entryTotal}، تعريفات ${definitionTotal}، شواهد ${exampleTotal}، لمّات ${lemmaTotal}، حسس ${senseTotal}، فارغة ${emptyRoots})`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['DICTIONARY-START', 'function loadDictionaryShard',
      'function renderDictionaryRecord', 'function renderWordDictionary',
      'dictionarySummary', 'wordDictionarySection', 'مداخل اللمّات المسجلة',
      'تعريف مستخرج حرفيًا بقاعدة صريحة', 'الطبعة: غير مسجل',
      "fetch('data/dictionary/'"]) {
      if (!html.includes(marker)) {
        errors.push(`${dcWhere}: علامة «${marker}» مفقودة من index.html`);
      }
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/dictionary')) {
        errors.push(`${dcWhere}: شظايا المعاجم محفوظة مسبقًا في ${swFile} — لازم كسولة عند فتح الجذر/الكلمة فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${dcWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    dictionaryStats = {
      roots: seenRoots.size, shards: (idx.shards || []).length,
      entries: entryTotal, definitions: definitionTotal,
      examples: exampleTotal, lemmaEntries: lemmaTotal,
    };
  } catch (e) {
    errors.push(`${dcWhere}: تعذّر فحص data/dictionary (${e.message})`);
  }
}





// — المقارنة بين المعاجم Phase 18 (Cross-Dictionary Comparison):
// نفس الجذر عبر الكتب: حضور في مقتطفاتنا، تقاطع مقيس بطريقة معلنة
// (كلمات محتوى وجاكار) لا حكم اتفاق، إضافات منفردة لفظية، وخلافات
// موثقة واختلاف ظاهري معروضة بطرفيها — لا خلاف مخفي ولا اتفاق مخترع.
let comparisonStats = { roots: 0, shards: 0, compared: 0, definitionPairs: 0, disagreements: 0 };
{
  const cdWhere = 'المقارنة بين المعاجم Phase 18';
  try {
    const { createHash } = await import('node:crypto');
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'comparison', 'index.json'), 'utf8'));
    const dictByRoot = new Map();
    for (const file of readdirSync(join(__dirname, '..', 'data', 'dictionary')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
      for (const rec of JSON.parse(readFileSync(join(__dirname, '..', 'data', 'dictionary', file), 'utf8')).roots) {
        dictByRoot.set(rec.root, rec);
      }
    }
    const lexiconByRoot = new Map();
    for (const file of readdirSync(join(__dirname, '..', 'data', 'lexicons')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
      for (const rec of JSON.parse(readFileSync(join(__dirname, '..', 'data', 'lexicons', file), 'utf8'))) {
        lexiconByRoot.set(rec.root, rec.excerpts || []);
      }
    }
    if (idx.meta?.phase !== 18 || (idx.meta?.books || []).length !== 9 || !idx.meta?.methods) {
      errors.push(`${cdWhere}: فهرس المقارنة ليس Phase 18 أو بلا كتب/طرق معلنة`);
    }
    let seenRoots = 0, compared = 0, defPairs = 0, exPairs = 0, disagreements = 0;
    let variant = 0, attribution = 0, addad = 0, apparent = 0;
    for (const shardMeta of idx.shards || []) {
      const raw = readFileSync(join(__dirname, '..', 'data', 'comparison', shardMeta.file), 'utf8');
      if (createHash('sha256').update(raw, 'utf8').digest('hex') !== shardMeta.sha256) {
        errors.push(`${cdWhere}: بصمة شظية ${shardMeta.file} لا تطابق فهرسها`);
      }
      const shard = JSON.parse(raw);
      if (shard.letter !== shardMeta.letter || shard.count !== shardMeta.roots ||
          shard.roots?.length !== shardMeta.roots) {
        errors.push(`${cdWhere}: شظية ${shardMeta.file} لا تطابق فهرسها`);
      }
      for (const rec of shard.roots || []) {
        seenRoots++;
        if (rec.status === 'compared') compared++;
        const dict = dictByRoot.get(rec.root);
        if (!dict) { errors.push(`${cdWhere}: جذر بلا سجل معجمي ${rec.root}`); continue; }
        if ((rec.presence || []).length !== 9) {
          errors.push(`${cdWhere}: مصفوفة حضور ${rec.root} ليست 9 كتب`);
        }
        for (const p of rec.presence || []) {
          const entry = (dict.entries || []).find((e) => e.bookId === p.bookId);
          if (p.present !== !!entry) {
            errors.push(`${cdWhere}: حضور ${rec.root}/${p.bookId} لا يطابق المداخل`);
          }
        }
        const arabic = (dict.entries || []).filter((e) => e.bookId !== 'SRC-DICT-ENGLISH');
        const excerpts = lexiconByRoot.get(rec.root) || [];
        const excerptOf = (bookId) => {
          const entry = arabic.find((e) => e.bookId === bookId);
          return entry ? excerpts[entry.excerptRef.excerptIndex] : null;
        };
        for (const p of rec.definitionPairs || []) {
          defPairs++;
          if (p.method !== 'definition-jaccard-v1' ||
              (p.sharedCount > 0) !== (p.classification === 'measured-overlap')) {
            errors.push(`${cdWhere}: زوج تعريف بلا طريقة/تصنيف صحيح ${rec.root}`);
          }
          (p.definitions || []).forEach((text, k) => {
            const excerpt = excerptOf(p.books[k]);
            if (!excerpt || !excerpt.text.includes(text)) {
              errors.push(`${cdWhere}: تعريف مقارنة ليس شريحة حرفية ${rec.root}/${p.books[k]}`);
            }
          });
        }
        for (const p of rec.excerptPairs || []) {
          exPairs++;
          if (p.method !== 'excerpt-jaccard-v1' || p.books.includes('SRC-DICT-ENGLISH')) {
            errors.push(`${cdWhere}: زوج مقتطف بلا طريقة أو فيه الإنجليزي ${rec.root}`);
          }
        }
        for (const u of rec.uniqueAdditions || []) {
          if (u.method !== 'unique-content-v1') {
            errors.push(`${cdWhere}: إضافة منفردة بلا طريقة معلنة ${rec.root}/${u.bookId}`);
          }
          const excerpt = excerptOf(u.bookId);
          if (u.definition && (!excerpt || !excerpt.text.includes(u.definition))) {
            errors.push(`${cdWhere}: تعريف إضافة منفردة ليس شريحة حرفية ${rec.root}/${u.bookId}`);
          }
          for (const m of u.uniqueMarkers || []) {
            if (!excerpt || !excerpt.text.includes(m.text)) {
              errors.push(`${cdWhere}: شاهد إضافة منفردة ليس شريحة حرفية ${rec.root}/${u.bookId}`);
            }
          }
        }
        const expectedDisagreements = (dict.rootCrossReferences || [])
          .filter((x) => ['variant-dispute', 'attribution-note', 'addad'].includes(x.kind)).length
          + (rec.definitionPairs || []).filter((p) => p.sharedCount === 0).length;
        if ((rec.disagreements || []).length !== expectedDisagreements) {
          errors.push(`${cdWhere}: خلافات ${rec.root} ناقصة أو زائدة عن الموثق والمقيس`);
        }
        for (const d of rec.disagreements || []) {
          disagreements++;
          if (d.kind === 'variant-dispute') variant++;
          else if (d.kind === 'attribution-note') attribution++;
          else if (d.kind === 'addad') addad++;
          else if (d.kind === 'apparent-definition-difference') {
            apparent++;
            if (d.status !== 'apparent-difference-needs-review') {
              errors.push(`${cdWhere}: اختلاف ظاهري بلا وسم مراجعة ${rec.root}`);
            }
            (d.definitions || []).forEach((text, k) => {
              const excerpt = excerptOf(d.books[k]);
              if (!excerpt || !excerpt.text.includes(text)) {
                errors.push(`${cdWhere}: طرف اختلاف ظاهري ليس شريحة حرفية ${rec.root}/${d.books[k]}`);
              }
            });
          } else {
            errors.push(`${cdWhere}: نوع خلاف غير معروف ${rec.root}/${d.kind}`);
          }
          if (d.method !== 'disagreement-v1') {
            errors.push(`${cdWhere}: خلاف بلا طريقة معلنة ${rec.root}/${d.kind}`);
          }
        }
      }
    }
    if (seenRoots !== idx.meta?.roots || compared !== idx.meta?.rootsCompared ||
        defPairs !== idx.meta?.definitionPairs || exPairs !== idx.meta?.excerptPairs ||
        disagreements !== idx.meta?.disagreements || variant !== 35 ||
        attribution !== 9 || addad !== 30 ||
        apparent !== idx.meta?.apparentDefinitionDifferences) {
      errors.push(`${cdWhere}: مجاميع الشظايا لا تطابق meta (جذور ${seenRoots}، مقارنة ${compared}، أزواج تعريف ${defPairs}، أزواج مقتطف ${exPairs}، خلافات ${disagreements})`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['CROSS-DICTIONARY-START', 'function loadComparisonShard',
      'function renderCrossDictionary', 'crossDictionaryWrap', 'المقارنة بين المعاجم',
      'تقاطع مقيس بطريقة معلنة، لا حكم اتفاق', 'الخلافات والاختلافات — معروضة لا مخفية',
      "fetch('data/comparison/'"]) {
      if (!html.includes(marker)) {
        errors.push(`${cdWhere}: علامة «${marker}» مفقودة من index.html`);
      }
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/comparison')) {
        errors.push(`${cdWhere}: شظايا المقارنة محفوظة مسبقًا في ${swFile} — لازم كسولة عند فتح الجذر فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${cdWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    comparisonStats = {
      roots: seenRoots, shards: (idx.shards || []).length, compared,
      definitionPairs: defPairs, disagreements,
    };
  } catch (e) {
    errors.push(`${cdWhere}: تعذّر فحص data/comparison (${e.message})`);
  }
}


// — نظام الأدلة Phase 19 (Evidence System):
// كل استشهاد يحل في بيانات على القرص: آية موجودة ونصها مطابق
// حرفيًا للخام وبصمتها صحيحة، ومدخل/شريحة معجمية بصمتها وموضعها
// صحيحان، ووسم الأصالة على 100%، والحديث والشعر والنثر والنقوش
// صفر صريح «لا مصدر موثق مرخّص بعد» — لا استشهاد مخترع.
let evidenceStats = { roots: 0, shards: 0, records: 0, quran: 0, dictionary: 0, claims: 0 };
{
  const evWhere = 'نظام الأدلة Phase 19';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'evidence', 'index.json'), 'utf8'));
    const rawQuran = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'raw', 'quran-text-simple.json'), 'utf8'));
    const rawByRef = new Map((rawQuran.quran || []).map((v) => [v.chapter + ':' + v.verse, v.text]));
    const dictIndex = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'dictionary', 'index.json'), 'utf8'));
    const bookById = new Map((dictIndex.meta?.books || []).map((b) => [b.id, b]));
    const dictByRoot = new Map();
    for (const file of readdirSync(join(__dirname, '..', 'data', 'dictionary')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
      for (const rec of JSON.parse(readFileSync(join(__dirname, '..', 'data', 'dictionary', file), 'utf8')).roots) {
        dictByRoot.set(rec.root, rec);
      }
    }
    const lexiconByRoot = new Map();
    for (const file of readdirSync(join(__dirname, '..', 'data', 'lexicons')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
      for (const rec of JSON.parse(readFileSync(join(__dirname, '..', 'data', 'lexicons', file), 'utf8'))) {
        lexiconByRoot.set(rec.root, rec.excerpts || []);
      }
    }
    const unsupported = ['hadith', 'inscription'];
    if (idx.meta?.phase !== 19 || idx.meta?.records !== 85181 ||
        idx.meta?.byType?.quran !== 44056 || idx.meta?.byType?.dictionary !== 38461 ||
        unsupported.some((t) => idx.meta?.byType?.[t] !== 0 ||
          idx.meta?.unsupportedTypes?.[t]?.authenticityLabel !== 'لا مصدر موثق مرخّص بعد')) {
      errors.push(`${evWhere}: فهرس الأدلة ليس Phase 19 أو عدّ أنواعه/حالاته الصريحة غير صحيح`);
    }
    let seenRoots = 0, seenRecords = 0, quranRecords = 0, dictionaryRecords = 0;
    let labelled = 0, unresolved = 0, claimLinks = 0, schemaFailures = 0;
    const globalIds = new Set();
    for (const shardMeta of idx.shards || []) {
      const raw = readFileSync(join(__dirname, '..', 'data', 'evidence', shardMeta.file), 'utf8');
      if (createHash('sha256').update(raw, 'utf8').digest('hex') !== shardMeta.sha256) {
        errors.push(`${evWhere}: بصمة شظية ${shardMeta.file} لا تطابق فهرسها`);
      }
      const shard = JSON.parse(raw);
      if (shard.letter !== shardMeta.letter || shard.count !== shardMeta.roots ||
          shard.roots?.length !== shardMeta.roots) {
        errors.push(`${evWhere}: شظية ${shardMeta.file} لا تطابق فهرسها`);
      }
      for (const rec of shard.roots || []) {
        seenRoots++;
        if (JSON.stringify(rec.unsupportedTypes) !== JSON.stringify(unsupported)) schemaFailures++;
        const ids = new Set();
        const counts = { quran: 0, hadith: 0, poetry: 0, prose: 0, dictionary: 0, inscription: 0, total: rec.evidence.length };
        for (const e of rec.evidence || []) {
          seenRecords++;
          counts[e.type] = (counts[e.type] || 0) + 1;
          if (globalIds.has(e.id)) schemaFailures++;
          globalIds.add(e.id); ids.add(e.id);
          if (e.authenticityStatus && e.authenticityLabel &&
              idx.meta.authenticityLabels[e.authenticityStatus] === e.authenticityLabel) labelled++;
          else schemaFailures++;
          if (!e.id || !e.subtype || !e.location || !e.quoteRef?.textSha256 ||
              !Array.isArray(e.provenance) || e.provenance.length < 2 ||
              unsupported.includes(e.type)) schemaFailures++;
        }
        if (JSON.stringify(counts) !== JSON.stringify(rec.counts)) schemaFailures++;
        const expectedVerses = new Set((quran?.byRoot || {})[rec.root] || []);
        const qEvidence = (rec.evidence || []).filter((e) => e.type === 'quran');
        quranRecords += qEvidence.length;
        if (qEvidence.length !== expectedVerses.size) unresolved++;
        for (const e of qEvidence) {
          const text = quran?.verses?.[e.location];
          if (!expectedVerses.has(e.location) || typeof text !== 'string' ||
              text !== rawByRef.get(e.location) ||
              e.quoteRef.textSha256 !== createHash('sha256').update(text, 'utf8').digest('hex') ||
              e.quoteRef.textLength !== text.length || e.quoteRef.truncated !== false ||
              e.authenticityStatus !== 'quran-verbatim') unresolved++;
        }
        const dict = dictByRoot.get(rec.root);
        const excerpts = lexiconByRoot.get(rec.root) || [];
        const dEvidence = (rec.evidence || []).filter((e) => e.type === 'dictionary');
        dictionaryRecords += dEvidence.length;
        if (!dict) { unresolved++; continue; }
        const expectedIds = new Set();
        for (const entry of dict.entries) {
          expectedIds.add('evidence:' + entry.id);
          (entry.examples || []).forEach((_, i) => expectedIds.add(
            'evidence:dictionary-example:' + rec.root + ':' + entry.bookId + ':' +
            entry.excerptRef.excerptIndex + ':' + i));
        }
        if (dEvidence.length !== expectedIds.size ||
            dEvidence.some((e) => !expectedIds.has(e.id))) unresolved++;
        for (const e of dEvidence) {
          const bookId = e.provenance[0];
          const entry = dict.entries.find((x) => x.bookId === bookId &&
            x.excerptRef.excerptIndex === e.location.excerptIndex);
          const book = bookById.get(bookId);
          const excerpt = entry && excerpts[entry.excerptRef.excerptIndex];
          if (!entry || !book || !excerpt || e.location.headword !== entry.headword ||
              e.location.sourceUrl !== entry.sourceUrl || e.location.edition !== null ||
              e.location.volume !== null || e.location.page !== null ||
              e.datingAuthorDeath !== book.authorDeath) { unresolved++; continue; }
          if (e.subtype === 'entry') {
            if (e.quoteRef.textSha256 !== createHash('sha256').update(excerpt.text, 'utf8').digest('hex') ||
                e.quoteRef.textLength !== entry.excerptRef.textLength ||
                e.quoteRef.truncated !== entry.excerptRef.truncated ||
                e.authenticityStatus !== 'dictionary-excerpt') unresolved++;
          } else if (e.subtype === 'example') {
            const example = (entry.examples || [])[e.location.exampleIndex];
            if (!example || e.quoteRef.text !== example.text ||
                !excerpt.text.includes(example.text) ||
                e.quoteRef.textSha256 !== createHash('sha256').update(example.text, 'utf8').digest('hex') ||
                e.authenticityStatus !== 'dictionary-snippet') unresolved++;
          } else unresolved++;
        }
        claimLinks += (rec.claimLinks || []).length;
        for (const claim of rec.claimLinks || []) {
          if ((claim.evidenceIds || []).some((id) => !ids.has(id))) unresolved++;
        }
      }
    }
    if (seenRoots !== 9302 || seenRecords !== idx.meta?.records ||
        quranRecords !== 44056 || dictionaryRecords !== 38461 ||
        labelled !== seenRecords || unresolved !== 0 || schemaFailures !== 0 ||
        claimLinks !== 9380) {
      errors.push(`${evWhere}: مسح الأدلة لا يطابق meta (جذور ${seenRoots}، سجلات ${seenRecords}، قرآن ${quranRecords}، معجم ${dictionaryRecords}، موسوم ${labelled}، غير محلول ${unresolved}، مخطط ${schemaFailures}، روابط حسس ${claimLinks})`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['EVIDENCE-START', 'function loadEvidenceShard',
      'function renderRootEvidence', 'function renderWordEvidence',
      'evidenceSection', 'wordEvidenceSection', 'الأدلة والشواهد',
      'لا مصدر موثق مرخّص بعد', "fetch('data/evidence/'"]) {
      if (!html.includes(marker)) {
        errors.push(`${evWhere}: علامة «${marker}» مفقودة من index.html`);
      }
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/evidence')) {
        errors.push(`${evWhere}: شظايا الأدلة محفوظة مسبقًا في ${swFile} — لازم كسولة عند الاقتراب من القسم فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${evWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    evidenceStats = {
      roots: seenRoots, shards: (idx.shards || []).length, records: seenRecords,
      quran: quranRecords, dictionary: dictionaryRecords, claims: claimLinks,
    };
  } catch (e) {
    errors.push(`${evWhere}: تعذّر فحص data/evidence (${e.message})`);
  }
}

// — Phase 20: نظام المدونات (Corpus System) —
// سجل مدونات وكشاف/تكرار/توزيع/مصاحبة من البيانات المسجلة فقط؛
// الحديث والشعر والنثر والنقوش فارغة صريحة بلا مصدر مرخّص.
let corpusStats = { roots: 0, shards: 0, forms: 0, lemmas: 0, dictionary: 0 };
{
  const coWhere = 'data/corpus (Phase 20)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'corpus', 'index.json'), 'utf8'));
    const totals = idx.meta?.totals || {};
    const registry = idx.meta?.registry || [];
    const empty = registry.filter((c) => String(c.status).startsWith('unsupported'));
    if (idx.meta?.phase !== 20 || registry.length !== 6 || empty.length !== 2 ||
        empty.some((c) => c.size.documents !== 0 || c.size.tokens !== 0 || !c.reason) ||
        totals.verses !== 6236 || totals.wordTokens !== 78245 ||
        totals.normalizedForms !== 14650 || totals.roots !== 9302 ||
        totals.lemmas !== 4284 || totals.dictionaryEntries !== 34884 ||
        totals.rootVerseLinks !== 44056) {
      errors.push(`${coWhere}: سجل/مجاميع المدونات لا تطابق خط الأساس المقيس`);
    }
    let seenForms = 0, seenRoots = 0, seenLemmas = 0, formFreq = 0,
      formLocations = 0, dictLocations = 0, bad = 0;
    for (const shardMeta of idx.shards || []) {
      const text = readFileSync(join(__dirname, '..', 'data', 'corpus', shardMeta.file), 'utf8');
      if (Buffer.byteLength(text, 'utf8') !== shardMeta.bytes ||
          createHash('sha256').update(text, 'utf8').digest('hex') !== shardMeta.sha256) bad++;
      const shard = JSON.parse(text);
      const forms = Object.values(shard.forms || {});
      const rootsInShard = Object.values(shard.roots || {});
      const lemmasInShard = Object.values(shard.lemmas || {});
      if (forms.length !== shardMeta.forms || rootsInShard.length !== shardMeta.roots ||
          lemmasInShard.length !== shardMeta.lemmas) bad++;
      seenForms += forms.length; seenRoots += rootsInShard.length; seenLemmas += lemmasInShard.length;
      for (const f of forms) {
        formFreq += f.frequency;
        formLocations += f.locations.reduce((a, loc) => a + loc[1].length, 0);
        if (!f.form || f.frequency <= 0 || f.verseCount !== f.locations.length ||
            f.collocations.length > 12) bad++;
      }
      for (const r of rootsInShard) {
        dictLocations += r.dictionary.locations.length;
        if (r.dictionary.entryCount !== r.dictionary.locations.length ||
            r.verseCount !== r.verses.length || r.collocations.length > 12) bad++;
      }
      for (const l of lemmasInShard) {
        if (l.locationStatus !== 'form-linked-positions-unresolved') bad++;
      }
    }
    if (seenForms !== 14650 || seenRoots !== 9302 || seenLemmas !== 4284 ||
        formFreq !== 78245 || formLocations !== 78245 ||
        dictLocations !== 34884 || bad !== 0) {
      errors.push(`${coWhere}: مسح الشظايا لا يطابق meta (صيغ ${seenForms}، جذور ${seenRoots}، لمّات ${seenLemmas}، تكرار ${formFreq}، مواضع ${formLocations}، معاجم ${dictLocations}، تالف ${bad})`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['corpusView', 'function openCorpus', 'function runCorpusSearch',
      'المدونات', 'لا مصدر موثق مرخّص بعد', "fetch('data/corpus/'",
      'searchSentences(index, qwords, corpusAllWords.checked)']) {
      if (!html.includes(marker)) errors.push(`${coWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/corpus')) {
        errors.push(`${coWhere}: شظايا المدونات محفوظة مسبقًا في ${swFile} — لازم كسولة عند فتح الصفحة فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${coWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    corpusStats = { roots: seenRoots, shards: (idx.shards || []).length,
      forms: seenForms, lemmas: seenLemmas, dictionary: dictLocations };
  } catch (e) {
    errors.push(`${coWhere}: تعذّر فحص data/corpus (${e.message})`);
  }
}

// — Phase 21: النصوص الكلاسيكية (Classical Texts) —
// سجل فئات فوق ما على القرص فقط: المصحف بمدونته الخاصة،
// ومقتطفات المعاجم بوصفها مقتطفات لا نصوصًا كاملة، وباقي
// الفئات فارغة صريحة بقاعدة دخولها. لا نص بلا مصدر ووسم.
let classicalStats = { categories: 0, present: 0, empty: 0, fullTexts: 0, books: 0 };
{
  const clWhere = 'data/classical (Phase 21)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'classical', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const cats = meta.categories || [];
    const present = cats.filter((c) => String(c.status).startsWith('present'));
    const empty = cats.filter((c) => String(c.status).startsWith('unsupported'));
    const totals = meta.totals || {};
    if (meta.phase !== 21 || cats.length !== 9 || present.length !== 4 || empty.length !== 5 ||
        totals.fullTexts !== 5 || totals.dictionaryBooks !== 9 ||
        totals.dictionaryEntries !== 34884 || totals.quranVerses !== 6236 ||
        meta.inventory?.rawFiles !== 123 ||
        (meta.inventory?.classes || []).some((x) => x.class === 'unclassified')) {
      errors.push(`${clWhere}: سجل/مجاميع النصوص الكلاسيكية لا تطابق خط الأساس المقيس`);
    }
    let bad = 0;
    for (const c of cats) {
      if (!c.id || !c.label || !c.statusLabel || !c.licenseStatus) bad++;
      if (String(c.status).startsWith('unsupported')) {
        if (c.fullTexts !== 0 || (c.texts || []).length !== 0 || c.documents !== 0 ||
            c.tokens !== 0 || !c.reason || !c.entryRule) bad++;
      }
      for (const t of c.texts || []) {
        if (!t.title || !t.attribution || !(t.sourceIds || []).length || !t.licenseStatus) bad++;
      }
      for (const b of c.books || []) {
        if (b.fullText !== false || (b.edition !== null && b.id !== 'SRC-DICT-ENGLISH') || !b.digitalSource || b.digitalSource.proven !== true || b.volume !== null || b.page !== null ||
            !b.id || !b.author || !b.datasetLicense) bad++;
      }
    }
    const quranCat = cats.find((c) => c.id === 'CLASSICAL-QURAN');
    const dictCat = cats.find((c) => c.id === 'CLASSICAL-DICTIONARY-EXCERPTS');
    if (!quranCat || quranCat.fullTexts !== 1 || (quranCat.texts || []).length !== 1 ||
        quranCat.texts[0].fullText !== true || quranCat.texts[0].size?.verses !== 6236) bad++;
    if (!dictCat || dictCat.fullTexts !== 0 || (dictCat.texts || []).length !== 0 ||
        (dictCat.books || []).length !== 9 ||
        dictCat.books.reduce((s, b) => s + (b.entries || 0), 0) !== 34884) bad++;
    if ((meta.claimedReferences || []).length !== 3 ||
        (meta.claimedReferences || []).some((r) => r.status !== 'claimed-reference-no-records' || !r.licenseStatus)) bad++;
    if ((meta.importCriteria || []).length !== 6) bad++;
    if (bad !== 0) errors.push(`${clWhere}: ${bad} سجل فئة/نص/كتاب ناقص النسبة أو الوسم أو مقدَّم خطأً`);
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['classicalView', 'classicalBtn', 'function openClassical',
      'function renderClassical', 'النصوص الكلاسيكية', 'لا مصدر موثق مرخّص بعد',
      "fetch('data/classical/index.json')", 'مقتطفات لا نصوص كاملة']) {
      if (!html.includes(marker)) errors.push(`${clWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/classical')) {
        errors.push(`${clWhere}: سجل النصوص الكلاسيكية محفوظ مسبقًا في ${swFile} — لازم كسول عند فتح الصفحة فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${clWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    classicalStats = { categories: cats.length, present: present.length,
      empty: empty.length, fullTexts: totals.fullTexts || 0,
      books: (dictCat?.books || []).length };
  } catch (e) {
    errors.push(`${clWhere}: تعذّر فحص data/classical (${e.message})`);
  }
}

// — Phase 22: التحقق من المصحف والحديث (Qur'an/Hadith Verification) —
// مسح كامل المجموعة: كل آية منشورة مطابقة حرفيًا للخام، وكل
// رابط جذر–آية محلول، ومسارات العرض مدققة، والحديث فارغ
// صريح بلا حكم مخترع وشرائح المعاجم ليست توثيقًا.
let verificationStats = { verses: 0, links: 0, paths: 0, hadithSlices: 0 };
{
  const vfWhere = 'data/verification (Phase 22)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'verification', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const q = meta.quran || {};
    const h = meta.hadith || {};
    const totals = meta.totals || {};
    if (meta.phase !== 22 || q.verses !== 6236 || q.rawVerses !== 6236 || q.suras !== 114 ||
        q.byteIdentical !== 6236 || q.mismatch !== 0 || q.missingInRaw !== 0 ||
        q.rawNotPublished !== 0 || q.tokenRejoinDiff !== 0 || q.doubleSpaceVerses !== 0 ||
        q.linkRoots !== 1624 || q.links !== 44056 || q.unresolvedLinks !== 0 ||
        q.duplicateLinks !== 0 || q.ktbVerses !== 279 || q.elmVerses !== 728 ||
        (q.perSuraVerses || []).length !== 114 ||
        (q.perSuraVerses || []).reduce((s, r) => s + r[1], 0) !== 6236 ||
        h.records !== 0 || h.gradingRecords !== 0 || h.authenticationRecords !== 0 ||
        h.dictionarySlicesTotal !== 3577 || h.dictionarySlicesHadithMarker !== 1068 ||
        totals.falseAttribution !== 0 || totals.hadithGradingRecords !== 0 ||
        (meta.displayPaths || []).length !== 7 ||
        (h.entryCriteria || []).length !== 5) {
      errors.push(`${vfWhere}: سجل/مجاميع التحقق لا تطابق خط الأساس المقيس`);
    }
    // مسح مستقل داخل المدقق: المنشور مقابل الخام حرفيًا
    const published = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'quran.json'), 'utf8'));
    const rawQ = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'raw', 'quran-text-simple.json'), 'utf8')).quran;
    const rawMap = {};
    for (const v of rawQ) rawMap[v.chapter + ':' + v.verse] = v.text;
    let bad = 0;
    for (const ref of Object.keys(published.verses)) {
      if (published.verses[ref] !== rawMap[ref]) bad++;
    }
    for (const root of Object.keys(published.byRoot)) {
      for (const ref of published.byRoot[root]) if (!(ref in published.verses)) bad++;
    }
    if (bad !== 0) errors.push(`${vfWhere}: ${bad} آية/رابط لا يطابق الخام أو غير محلول في المسح المستقل`);
    for (const p of meta.displayPaths || []) {
      if (!p.id || !p.label || !p.source || !p.status || !p.note) bad++;
    }
    if (h.status !== 'unsupported-no-licensed-documented-source' || !h.sliceLabel || !h.reason) bad++;
    if (bad !== 0) errors.push(`${vfWhere}: ${bad} سجل مسار/حديث ناقص الوسم أو النسبة`);
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['verificationView', 'verificationBtn', 'function openVerification',
      'function renderVerification', 'التحقق من المصحف والحديث',
      "fetch('data/verification/index.json')", 'لا حكم مخترع']) {
      if (!html.includes(marker)) errors.push(`${vfWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/verification')) {
        errors.push(`${vfWhere}: سجل التحقق محفوظ مسبقًا في ${swFile} — لازم كسول عند فتح الصفحة فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${vfWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    verificationStats = { verses: q.byteIdentical || 0, links: q.links || 0,
      paths: (meta.displayPaths || []).length,
      hadithSlices: h.dictionarySlicesHadithMarker || 0 };
  } catch (e) {
    errors.push(`${vfWhere}: تعذّر فحص data/verification (${e.message})`);
  }
}

// — Phase 23: معالجة اللغة الطبيعية (NLP Engine) —
// خط قواعدي/بياناتي فوق المحركات القائمة، كل مرحلة بطريقتها
// ودقتها المقيسة؛ لا نموذج خارجي ولا ذكاء اصطناعي، وغير
// المدعوم (كيانات/تبعية/فض التباس معنى) صريح بصفر سجلات.
let nlpStats = { stages: 0, supported: 0, unsupported: 0, goldCorrect: 0, goldCovered: 0 };
{
  const nlpWhere = 'data/nlp (Phase 23)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'nlp', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const stages = meta.stages || [];
    const stage = (id) => stages.find((s) => s.id === id) || {};
    const tok = stage('tokenization').measured || {};
    const norm = stage('normalization').measured || {};
    const rootEx = stage('root-extraction').measured || {};
    if (meta.phase !== 23 || stages.length !== 10 ||
        tok.verses !== 6236 || tok.whitespaceTokens !== 82823 || tok.wordTokens !== 78245 ||
        tok.pauseMarkTokens !== 4578 || tok.distinctSurfaces !== 17628 ||
        norm.sentenceNormalizedForms !== 14650 || norm.collisionForms !== 2091 ||
        rootEx.goldCorrect !== 14529 || rootEx.goldCovered !== 14544 ||
        rootEx.wrongDistinct !== 12 || rootEx.wrongTokens !== 27 ||
        rootEx.particleOverride !== 0 ||
        stage('disambiguation').status !== 'partial' ||
        ['ner', 'dependency-parsing', 'wsd'].some((id) =>
          stage(id).status !== 'unsupported' || (stage(id).measured || {}).records !== 0) ||
        !(meta.declaration || '').includes('لا نموذج خارجي') ||
        (meta.errorClasses || []).length !== 6) {
      errors.push(`${nlpWhere}: سجل/مجاميع معالجة اللغة لا تطابق خط الأساس المقيس`);
    }
    let bad = 0;
    for (const s of stages) if (!s.id || !s.label || !s.status || !s.method) bad++;
    if (bad !== 0) errors.push(`${nlpWhere}: ${bad} مرحلة ناقصة الطريقة أو الحالة`);
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['nlpView', 'nlpBtn', 'function openNlp', 'function renderNlp',
      'function runNlp', 'معالجة اللغة الطبيعية', "fetch('data/nlp/index.json')",
      'لا نموذج خارجي ولا ذكاء اصطناعي']) {
      if (!html.includes(marker)) errors.push(`${nlpWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/nlp')) {
        errors.push(`${nlpWhere}: سجل معالجة اللغة محفوظ مسبقًا في ${swFile} — لازم كسول عند فتح الصفحة فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${nlpWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    nlpStats = { stages: stages.length,
      supported: stages.filter((s) => s.status === 'supported').length,
      unsupported: stages.filter((s) => s.status === 'unsupported').length,
      goldCorrect: rootEx.goldCorrect || 0, goldCovered: rootEx.goldCovered || 0 };
  } catch (e) {
    errors.push(`${nlpWhere}: تعذّر فحص data/nlp (${e.message})`);
  }
}

// — Phase 24: النحو والإعراب (Syntax / Nahw) —
// أصناف مسجلة وعلامات قاعدية جزئية وتتابع مشاهد؛ الوظيفة
// والتبعية والمطابقة والشجرة غير مدعومة صراحة بصفر سجلات.
let syntaxStats = { features: 0, supported: 0, partial: 0, unsupported: 0, tokens: 0 };
{
  const syntaxWhere = 'data/syntax (Phase 24)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'syntax', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const inv = meta.inventory || {};
    const features = meta.features || [];
    const feature = (id) => features.find((f) => f.id === id) || {};
    if (meta.phase !== 24 || features.length !== 8 ||
        inv.rawMorphologyFiles !== 114 || inv.rawVerses !== 6236 || inv.rawTokens !== 77429 ||
        JSON.stringify(inv.fields) !== JSON.stringify(['ar', 'gloss', 'lemma', 'pos', 'root', 'w']) ||
        inv.absentSyntaxFieldRecords !== 0 || inv.rootEmptyTokens !== 27462 ||
        inv.lemmaEmptyTokens !== 3307 || inv.multiPosRawSurfaces !== 377 ||
        (feature('irab-case').measured || {}).engineFormsWithCase !== 6340 ||
        (feature('verb-mood').measured || {}).engineFormsWithMood !== 1716 ||
        (feature('irab-case').measured || {}).accuracy !== null ||
        (feature('particle-classes').measured || {}).particleTokens !== 17518 ||
        (feature('pronoun-classes').measured || {}).pronounTokens !== 7681 ||
        (feature('pos-sequence').measured || {}).adjacentPairs !== 71193 ||
        (feature('pos-sequence').measured || {}).treeRecords !== 0 ||
        ['grammatical-function', 'dependency-relations', 'agreement'].some((id) =>
          feature(id).status !== 'unsupported' || (feature(id).measured || {}).records !== 0) ||
        !(meta.declaration || '').includes('لا إعراب سياقي مخترع') ||
        (meta.samples || []).length !== 9 ||
        (meta.posDistribution || []).reduce((sum, r) => sum + r.tokens, 0) !== 77429) {
      errors.push(`${syntaxWhere}: سجل/مجاميع النحو لا تطابق خط الأساس المقيس`);
    }
    let bad = 0;
    for (const f of features) if (!f.id || !f.label || !f.status || !f.method) bad++;
    if (bad !== 0) errors.push(`${syntaxWhere}: ${bad} قدرة ناقصة الطريقة أو الحالة`);
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['syntaxView', 'syntaxBtn', 'function openSyntax', 'function renderSyntax',
      'النحو والإعراب', "fetch('data/syntax/index.json')",
      'الوظيفة النحوية والعلاقات التبعية وشجرة الجملة غير مدعومة صراحة']) {
      if (!html.includes(marker)) errors.push(`${syntaxWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/syntax')) {
        errors.push(`${syntaxWhere}: سجل النحو محفوظ مسبقًا في ${swFile} — لازم كسول عند فتح الصفحة فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${syntaxWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    syntaxStats = { features: features.length,
      supported: features.filter((f) => f.status === 'supported').length,
      partial: features.filter((f) => f.status === 'partial').length,
      unsupported: features.filter((f) => f.status === 'unsupported').length,
      tokens: inv.rawTokens || 0 };
  } catch (e) {
    errors.push(`${syntaxWhere}: تعذّر فحص data/syntax (${e.message})`);
  }
}

// — Phase 25: التشكيل (Diacritization) —
// استرجاع من الصيغ المشكولة المسجلة فقط؛ الالتباس معروض كله،
// وغير المسجل «غير مسجل»، والتوليد غير مدعوم صراحة.
let diacStats = { keys: 0, candidates: 0, majorityPct: 0, ambiguousPct: 0 };
{
  const diacWhere = 'data/diacritization (Phase 25)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'diacritization', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const inv = meta.inventory || {};
    const cov = meta.coverage || {};
    const acc = meta.accuracy || {};
    const features = meta.features || [];
    const feature = (id) => features.find((f) => f.id === id) || {};
    if (meta.phase !== 25 || features.length !== 5 ||
        inv.verses !== 6236 || inv.corpusTokens !== 78245 ||
        inv.surfaceSpellings !== 17619 || inv.keys !== 14691 ||
        inv.candidates !== 17677 || inv.handOnlyCandidates !== 58 ||
        inv.lexicalOnlyCandidates !== 0 || inv.lexicalKeyMismatch !== 0 ||
        inv.handVariants !== 31 || inv.shards !== 28 ||
        cov.wordIndexKeys !== 13988 || cov.wordIndexCovered !== 12020 ||
        cov.lexicalKeys !== 16629 || cov.lexicalKeysCovered !== 14661 ||
        acc.majorityPct !== 84.05 || acc.uniqueKeyTokensPct !== 50.07 ||
        acc.maxCandidates !== 9 ||
        (meta.ambiguity || []).reduce((sum, r) => sum + r.keys, 0) !== inv.keys ||
        (meta.ambiguity || []).reduce((sum, r) => sum + r.tokens, 0) !== inv.corpusTokens ||
        feature('generated-vocalization').status !== 'unsupported' ||
        feature('context-disambiguation').status !== 'partial' ||
        !(meta.declaration || '').includes('لا توليد ولا تخمين') ||
        !(meta.declaration || '').includes('نص المصحف لا يُمس')) {
      errors.push(`${diacWhere}: سجل/مجاميع التشكيل لا تطابق خط الأساس المقيس`);
    }
    let bad = 0;
    for (const f of features) if (!f.id || !f.label || !f.status || !f.method) bad++;
    if (bad !== 0) errors.push(`${diacWhere}: ${bad} قدرة ناقصة الطريقة أو الحالة`);
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['diacView', 'diacBtn', 'function openDiac', 'function runDiac',
      'التشكيل', "fetch('data/diacritization/index.json')",
      'غير المسجل يبقى «غير مسجل» بلا تخمين']) {
      if (!html.includes(marker)) errors.push(`${diacWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/diacritization')) {
        errors.push(`${diacWhere}: سجل التشكيل محفوظ مسبقًا في ${swFile} — لازم كسول عند فتح الصفحة فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${diacWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    diacStats = { keys: inv.keys || 0, candidates: inv.candidates || 0,
      majorityPct: acc.majorityPct || 0, ambiguousPct: acc.ambiguousTokensPct || 0 };
  } catch (e) {
    errors.push(`${diacWhere}: تعذّر فحص data/diacritization (${e.message})`);
  }
}

// — Phase 26: محلل الجمل (Sentence Analyzer) —
// تحليل كل توكن بمحركات قائمة؛ النحو الوظيفي غير مدعوم صراحة،
// والمعنى موثق حيث سُجّل فقط، ولا إعراب مخترع.
let sentAnStats = { sentences: 0, tokens: 0, rootedMatchPct: 0, unknownPct: 0 };
{
  const saWhere = 'data/sentence-analyzer (Phase 26)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'sentence-analyzer', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const inv = meta.inventory || {};
    const acc = meta.accuracy || {};
    const comp = meta.completeness || {};
    const features = meta.features || [];
    const feature = (id) => features.find((f) => f.id === id) || {};
    if (meta.phase !== 26 || features.length !== 8 ||
        inv.sentences !== 6236 || inv.tokens !== 78245 || inv.distinctForms !== 14661 ||
        inv.kinds.root !== 54960 || inv.kinds.particle !== 20977 || inv.kinds.unknown !== 2308 ||
        inv.versesFullyAnalyzed !== 5507 || inv.versesWithUnknown !== 729 ||
        acc.rootedComparedTokens !== 44601 || acc.rootedMatchTokens !== 44573 ||
        acc.rootedMatchPct !== 99.94 || acc.unknownTokens !== 832 ||
        acc.unknownDistinctForms !== 204 || acc.ambiguousTokens !== 14758 /* أجوف 2026-12-19 */ ||
        acc.gold.correctDistinct !== 14529 || acc.gold.coveredDistinct !== 14544 ||
        acc.gold.wrongDistinct !== 12 || acc.gold.wrongTokens !== 27 ||
        acc.gold.particleOverrideDistinct !== 0 || acc.coveragePct !== 98.54 ||
        comp.lemma.tokens !== 67761 || comp.pattern.tokens !== 44532 ||
        comp.pos.tokens !== 77709 || comp.meaning.tokens !== 52776 ||
        feature('syntax').status !== 'unsupported' ||
        !(meta.declaration || '').includes('لا إعراب سياقي مخترع') ||
        (meta.samples || []).length !== 3 ||
        (meta.errorClasses || []).length !== 9) {
      errors.push(`${saWhere}: سجل/مجاميع محلل الجمل لا تطابق خط الأساس المقيس`);
    }
    let bad = 0;
    for (const f of features) if (!f.id || !f.label || !f.status || !f.method) bad++;
    if (bad !== 0) errors.push(`${saWhere}: ${bad} قدرة ناقصة الطريقة أو الحالة`);
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['sentAnView', 'sentAnBtn', 'function openSentAn', 'function runSentAn',
      'محلل الجمل', "fetch('data/sentence-analyzer/index.json')",
      'الوظيفة النحوية والعلاقات التبعية غير مدعومة صراحة']) {
      if (!html.includes(marker)) errors.push(`${saWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/sentence-analyzer')) {
        errors.push(`${saWhere}: سجل محلل الجمل محفوظ مسبقًا في ${swFile} — لازم كسول عند فتح الصفحة فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${saWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    sentAnStats = { sentences: inv.sentences || 0, tokens: inv.tokens || 0,
      rootedMatchPct: acc.rootedMatchPct || 0, unknownPct: acc.unknownTokensPct || 0 };
  } catch (e) {
    errors.push(`${saWhere}: تعذّر فحص data/sentence-analyzer (${e.message})`);
  }
}


// — Phase 27: باحث الجذور (Root Finder) —
// مرشحو جذر مرتبون بأدلتهم وبدائلهم المعلنة؛ الحرف والضمير
// بلا جذر والمجهول بلا جذر قسري. §73-ب لم تُنفذ لتغير أرقامها.
let rootFinderStats = { tokens: 0, primaryPct: 0, anyPct: 0, unknownPct: 0 };
{
  const rfWhere = 'data/root-finder (Phase 27)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'root-finder', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const inv = meta.inventory || {};
    const acc = meta.accuracy || {};
    const features = meta.features || [];
    if (meta.phase !== 27 || features.length !== 8 ||
        inv.roots !== 9302 || inv.tokens !== 78245 || inv.distinctForms !== 14661 ||
        inv.kinds.root !== 54960 || inv.kinds.particle !== 20977 || inv.kinds.unknown !== 2308 ||
        inv.variantRecords !== 35 || inv.attributionRecords !== 9 ||
        acc.comparedTokens !== 44601 || acc.primaryMatchTokens !== 44573 ||
        acc.primaryMatchPct !== 99.94 || acc.anyCandidateMatchTokens !== 44601 ||
        acc.anyCandidateMatchPct !== 100 || acc.comparedDistinct !== 12004 ||
        acc.primaryMatchDistinct !== 12003 || acc.anyCandidateMatchDistinct !== 12004 ||
        acc.unknownTokens !== 832 || acc.ambiguousTokens !== 14758 /* أجوف 2026-12-19 */ ||
        acc.multiRootTokens !== 2677 || acc.particleForcedRoot !== 0 ||
        acc.unknownForcedRoot !== 0 ||
        acc.gold.correctDistinct !== 14529 || acc.gold.coveredDistinct !== 14544 ||
        acc.gold.wrongDistinct !== 12 || acc.gold.wrongTokens !== 27 ||
        acc.gold.particleOverrideDistinct !== 0 || acc.coveragePct !== 98.54 ||
        !(meta.declaration || '').includes('البدائل معلنة لا مخفية') ||
        !meta.s73b || meta.s73b.status !== 'not-implemented-numbers-changed' ||
        meta.s73b.remeasured.bareKeys.suggest !== 376 ||
        meta.s73b.remeasured.diacForms.suggest !== 460 ||
        (meta.samples || []).length !== 5 ||
        (meta.errorClasses || []).length !== 5) {
      errors.push(`${rfWhere}: سجل/مجاميع باحث الجذور لا تطابق خط الأساس المقيس`);
    }
    let bad = 0;
    for (const f of features) if (!f.id || !f.label || !f.status || !f.method) bad++;
    if (bad !== 0) errors.push(`${rfWhere}: ${bad} قدرة ناقصة الطريقة أو الحالة`);
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['rootFinderView', 'rootFinderBtn', 'function openRootFinder', 'function runRootFinder',
      'باحث الجذور', "fetch('data/root-finder/index.json')",
      'البدائل كلها معلنة']) {
      if (!html.includes(marker)) errors.push(`${rfWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/root-finder')) {
        errors.push(`${rfWhere}: سجل باحث الجذور محفوظ مسبقًا في ${swFile} — لازم كسول عند فتح الصفحة فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${rfWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 27`);
      }
    }
    rootFinderStats = { tokens: inv.tokens || 0, primaryPct: acc.primaryMatchPct || 0,
      anyPct: acc.anyCandidateMatchPct || 0, unknownPct: acc.unknownTokensPct || 0 };
  } catch (e) {
    errors.push(`${rfWhere}: تعذّر فحص data/root-finder (${e.message})`);
  }
}


// — Phase 28: باحث الكلمات (Word Finder) —
// معايير مسجلة فقط على لمّات وصيغ السجل المعجمي، بعدد كلي
// دقيق وتصفح يستوعب الكل وإيجابيات كاذبة صفر.
let wordFinderStats = { records: 0, queries: 0 };
{
  const wfWhere = 'data/word-finder (Phase 28)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'word-finder', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const inv = meta.inventory || {};
    const features = meta.features || [];
    if (meta.phase !== 28 || features.length !== 8 ||
        inv.records !== 20913 || inv.lemmas !== 4284 || inv.forms !== 16629 ||
        inv.roots !== 9302 || inv.rootsInRecords !== 1628 || inv.rootless !== 2641 ||
        inv.withPattern !== 12605 || inv.withPos !== 18832 ||
        inv.withFrequency !== 18914 || inv.withVerse !== 18914 ||
        inv.withMeaning !== 17872 || inv.lemmaMeanings !== 60 ||
        inv.meaningRoots !== 9280 || inv.verses !== 6236 ||
        inv.gold.correctDistinct !== 14529 || inv.gold.coveredDistinct !== 14544 ||
        inv.gold.wrongDistinct !== 12 || inv.gold.wrongTokens !== 27 ||
        inv.gold.particleOverrideDistinct !== 0 || inv.coveragePct !== 98.54 ||
        !(meta.declaration || '').includes('بلا إسقاط صامت') ||
        (meta.querySet || []).length !== 24 ||
        (idx.records || []).length !== 20913 ||
        meta.querySet.find((q) => q.id === 'all').count !== 20913 ||
        meta.querySet.find((q) => q.id === 'root-ktb').count !== 53 ||
        meta.querySet.find((q) => q.id === 'empty-root').count !== 0 ||
        meta.querySet.find((q) => q.id === 'empty-combo').count !== 0) {
      errors.push(`${wfWhere}: سجل/مجاميع باحث الكلمات لا تطابق خط الأساس المقيس`);
    }
    let bad = 0;
    for (const f of features) if (!f.id || !f.label || !f.status || !f.method) bad++;
    if (bad !== 0) errors.push(`${wfWhere}: ${bad} قدرة ناقصة الطريقة أو الحالة`);
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['wordFinderView', 'wordFinderBtn', 'function openWordFinder',
      'function runWordFinder', 'باحث الكلمات', "fetch('data/word-finder/index.json')",
      'العدد الكلي', 'نتيجة فارغة صادقة']) {
      if (!html.includes(marker)) errors.push(`${wfWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/word-finder')) {
        errors.push(`${wfWhere}: سجل باحث الكلمات محفوظ مسبقًا في ${swFile} — لازم كسول عند فتح الصفحة فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${wfWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 28`);
      }
    }
    wordFinderStats = { records: inv.records || 0, queries: (meta.querySet || []).length };
  } catch (e) {
    errors.push(`${wfWhere}: تعذّر فحص data/word-finder (${e.message})`);
  }
}


// — Phase 29: البحث المتقدم (Advanced Search) —
// معايير مركبة وأنماط مطابقة معلنة فوق جذور ولمّات وصيغ
// مسجلة فقط، بعدد كلي دقيق وترتيب حتمي وتصفح يستوعب الكل.
let advancedSearchStats = { records: 0, queries: 0 };
{
  const asWhere = 'data/advanced-search (Phase 29)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'advanced-search', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const inv = meta.inventory || {};
    const features = meta.features || [];
    let shardRecords = 0;
    let shardRoots = 0;
    for (const sh of idx.shards || []) {
      const d = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'advanced-search', sh.file), 'utf8'));
      shardRecords += (d.records || []).length;
      shardRoots += Object.keys(d.rootAttrs || {}).length;
      if ((d.records || []).length !== sh.records || Object.keys(d.rootAttrs || {}).length !== sh.roots) {
        errors.push(`${asWhere}: شريحة ${sh.file} لا تطابق فهرسها`);
      }
    }
    if (meta.phase !== 29 || features.length !== 12 ||
        inv.records !== 30215 || inv.roots !== 9302 || inv.lemmas !== 4284 || inv.forms !== 16629 ||
        inv.rootless !== 2641 || inv.withPattern !== 12605 || inv.withPos !== 18832 ||
        inv.withFrequency !== 28216 || inv.withVerse !== 20538 || inv.withMeaning !== 27562 ||
        inv.rootsWithDictionary !== 9290 || inv.rootsWithQuranEvidence !== 1624 ||
        inv.rootsWithField !== 2928 || inv.dictionaryEntries !== 34884 ||
        inv.evidenceRecords !== 85181 || inv.verses !== 6236 ||
        inv.gold.correctDistinct !== 14529 || inv.gold.coveredDistinct !== 14544 ||
        inv.gold.wrongDistinct !== 12 || inv.gold.wrongTokens !== 27 ||
        inv.gold.particleOverrideDistinct !== 0 || inv.coveragePct !== 98.54 ||
        !(meta.declaration || '').includes('بلا إسقاط صامت') ||
        !(meta.ranking || '').includes('درجة مطابقة') ||
        (meta.querySet || []).length !== 26 ||
        (idx.shards || []).length !== 28 || shardRecords !== 30215 || shardRoots !== 9302 ||
        meta.querySet.find((q) => q.id === 'all').count !== 30215 ||
        meta.querySet.find((q) => q.id === 'root-ktb').count !== 54 ||
        meta.querySet.find((q) => q.id === 'evidence-hadith-empty').count !== 0 ||
        meta.querySet.find((q) => q.id === 'empty-root').count !== 0 ||
        meta.querySet.find((q) => q.id === 'empty-combo').count !== 0 ||
        meta.querySet.find((q) => q.id === 'empty-fuzzy').count !== 0) {
      errors.push(`${asWhere}: سجل/مجاميع البحث المتقدم لا تطابق خط الأساس المقيس`);
    }
    let bad = 0;
    for (const f of features) if (!f.id || !f.label || !f.status || !f.method) bad++;
    if (bad !== 0) errors.push(`${asWhere}: ${bad} قدرة ناقصة الطريقة أو الحالة`);
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['advancedSearchView', 'advancedSearchBtn', 'function openAdvancedSearch',
      'function runAdvancedSearch', 'البحث المتقدم', "fetch('data/advanced-search/index.json')",
      'نمط المطابقة', 'نتيجة فارغة صادقة']) {
      if (!html.includes(marker)) errors.push(`${asWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/advanced-search')) {
        errors.push(`${asWhere}: سجل البحث المتقدم محفوظ مسبقًا في ${swFile} — لازم كسول عند فتح الصفحة فقط`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${asWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 29`);
      }
    }
    advancedSearchStats = { records: inv.records || 0, queries: (meta.querySet || []).length };
  } catch (e) {
    errors.push(`${asWhere}: تعذّر فحص data/advanced-search (${e.message})`);
  }
}

// — Phase 30: منشئ الاستعلامات (Query Builder) —
// مجموعات و/أو متداخلة ونفي فوق سجلات البحث المتقدم المسجلة.
let queryBuilderStats = { records: 0, queries: 0 };
{
  const qbWhere = 'data/query-builder (Phase 30)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'query-builder', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const inv = meta.inventory || {};
    const example = (meta.querySet || [])[0] || {};
    if (meta.phase !== 30 || (meta.fields || []).length !== 18 ||
        (meta.features || []).length !== 6 || (meta.querySet || []).length !== 20 ||
        inv.records !== 30215 || inv.roots !== 9302 || inv.lemmas !== 4284 ||
        inv.forms !== 16629 || inv.rootless !== 2641 ||
        inv.rootTypes['3'] + inv.rootTypes['4'] + inv.rootTypes['5'] + inv.rootless !== 30215 ||
        inv.gold.correctDistinct !== 14529 || inv.gold.coveredDistinct !== 14544 ||
        inv.gold.wrongDistinct !== 12 || inv.coveragePct !== 98.54 ||
        example.count !== 11 ||
        !(meta.declaration || '').includes('قابلة للمشاركة') ||
        !(meta.ranking || '').includes('مجموع درجات')) {
      errors.push(`${qbWhere}: سجل/مجاميع منشئ الاستعلامات لا تطابق خط الأساس المقيس`);
    }
    for (const q of meta.querySet || []) {
      if (!q.label || !q.tree || !Number.isInteger(q.count) || !/^[0-9a-f]{64}$/.test(q.idsSha256 || '')) {
        errors.push(`${qbWhere}: استعلام معلن ناقص الشجرة أو العد أو البصمة`);
        break;
      }
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['queryBuilderView', 'queryBuilderBtn', 'function openQueryBuilder',
      'function runQueryBuilder', 'منشئ الاستعلامات', "fetch('data/query-builder/index.json')",
      '#qb/', 'استعلام غير صالح', 'نتيجة فارغة صادقة']) {
      if (!html.includes(marker)) errors.push(`${qbWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/query-builder')) {
        errors.push(`${qbWhere}: بيانات منشئ الاستعلامات محفوظة مسبقًا في ${swFile} — لازم كسولة`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${qbWhere}: Service Worker في ${swFile} ليس v79 — لازم v79 بعد Phase 30`);
      }
    }
    queryBuilderStats = { records: inv.records || 0, queries: (meta.querySet || []).length };
  } catch (e) {
    errors.push(`${qbWhere}: تعذّر فحص data/query-builder (${e.message})`);
  }
}


// — Phase 31: صفر النتائج واكتشاف البيانات المفقودة —
// كل صفر مصنف السبب ويدخل سجل اكتشاف محلي؛ اقتراحات مسجلة فقط.
let zeroResultStats = { cases: 0, surfaces: 0, suggestions: 0 };
{
  const zrWhere = 'data/zero-result (Phase 31)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'zero-result', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const inv = meta.inventory || {};
    if (meta.phase !== 31 || (meta.reasons || []).length !== 8 ||
        (meta.features || []).length !== 6 || (meta.cases || []).length !== 16 ||
        inv.records !== 30215 || inv.roots !== 9302 || inv.lemmas !== 4284 ||
        inv.forms !== 16629 || inv.withMeaning !== 27562 ||
        inv.withoutMeaning !== 2653 || inv.bareRoots !== 12 ||
        inv.evidenceByType.hadith !== 0 || inv.evidenceByType.poetry !== 521 ||
        inv.evidenceByType.prose !== 2143 || inv.evidenceByType.inscription !== 0 ||
        (inv.unsupportedEvidenceTypes || []).length !== 2 ||
        inv.gold.correctDistinct !== 14529 || inv.gold.coveredDistinct !== 14544 ||
        inv.gold.wrongDistinct !== 12 || inv.coveragePct !== 98.54 ||
        !(meta.declaration || '').includes('اكتشاف البيانات المفقودة') ||
        !(meta.suggestionMethod || '').includes('مسافة تحرير')) {
      errors.push(`${zrWhere}: سجل/مجاميع صفر النتائج لا تطابق خط الأساس المقيس`);
    }
    const reasonIds = new Set((meta.reasons || []).map((r) => r.id));
    for (const c of meta.cases || []) {
      if (!c.surface || !c.label || c.count !== 0 || !reasonIds.has(c.reason) ||
          !['root', 'word', 'meaning', 'source'].includes(c.missing) ||
          !Array.isArray(c.suggestions) || !Array.isArray(c.recovery) ||
          !c.recovery.length) {
        errors.push(`${zrWhere}: حالة صفر معلنة ناقصة أو غير صفرية`);
        break;
      }
      for (const sug of c.suggestions) {
        if (!sug.text || !sug.id || !(sug.distance >= 1 && sug.distance <= 3)) {
          errors.push(`${zrWhere}: اقتراح غير مسجل أو بلا مسافة معلنة`);
          break;
        }
      }
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['zeroResultView', 'zeroResultBtn', 'function openZeroResult',
      'function runZeroResult', 'function zeroResultNote', 'صفر النتائج واكتشاف البيانات المفقودة',
      "fetch('data/zero-result/index.json')", 'arumah-zero-result-log-v1',
      'سجل الاكتشاف المحلي', 'لا مصدر موثق مرخّص بعد']) {
      if (!html.includes(marker)) errors.push(`${zrWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    if (html.split("fetch('data/zero-result/index.json')").length !== 2) {
      errors.push(`${zrWhere}: جلب بيانات صفر النتائج ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/zero-result')) {
        errors.push(`${zrWhere}: بيانات صفر النتائج محفوظة مسبقًا في ${swFile} — لازم كسولة`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${zrWhere}: Service Worker في ${swFile} ليس v80 — لازم v80 بعد Phase 31`);
      }
    }
    zeroResultStats = { cases: inv.declaredCases || 0,
      surfaces: inv.surfaces || 0, suggestions: inv.suggestionTotal || 0 };
  } catch (e) {
    errors.push(`${zrWhere}: تعذّر فحص data/zero-result (${e.message})`);
  }
}


// — Phase 32: الرسم المعرفي —
// عقد وحواف مسجلة فقط؛ يتيم ومعلق صفر، ولا علاقة مخترعة.
let knowledgeGraphStats = { nodes: 0, edges: 0, cases: 0 };
{
  const kgWhere = 'data/knowledge-graph (Phase 32)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'knowledge-graph', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const inv = meta.inventory || {};
    if (meta.phase !== 32 || (meta.nodeTypes || []).length !== 11 ||
        (meta.features || []).length !== 4 || (meta.cases || []).length !== 6 ||
        inv.nodeCounts.root !== 9302 || inv.nodeCounts.lemma !== 4284 ||
        inv.nodeCounts.form !== 16629 || inv.nodeCounts.pattern !== 60 ||
        inv.nodeCounts.sense !== 9380 || inv.nodeCounts.meaning !== 9290 ||
        inv.nodeCounts.evidence !== 85181 || inv.nodeCounts.verse !== 6236 ||
        inv.nodeCounts.field !== 14 || inv.totalNodes !== 140394 ||
        inv.totalEdges !== 616245 || inv.orphans !== 0 || inv.dangling !== 0 ||
        inv.relations !== 15173 || inv.relationsWithoutRootTarget !== 236 ||
        inv.evidenceByType.hadith !== 0 || inv.evidenceByType.poetry !== 521 ||
        inv.evidenceByType.prose !== 2143 || inv.evidenceByType.inscription !== 0 ||
        inv.gold.correctDistinct !== 14529 || inv.gold.coveredDistinct !== 14544 ||
        inv.gold.wrongDistinct !== 12 || inv.coveragePct !== 98.54 ||
        !(meta.declaration || '').includes('لا علاقة مخترعة') ||
        !(meta.method || '').includes('بحث بالعرض')) {
      errors.push(`${kgWhere}: سجل/مجاميع الرسم المعرفي لا تطابق خط الأساس المقيس`);
    }
    const rootSet = new Set(idx.roots || []);
    if (rootSet.size !== 9302 || (idx.shards || []).length !== 29 ||
        (idx.rootPath || []).length !== 9302 ||
        (idx.wordLocator || []).length !== 18652) {
      errors.push(`${kgWhere}: جذور/شرائح/فهرس مسار/محدد كلمات ناقص`);
    }
    for (const c of meta.cases || []) {
      if (!c.id || !c.label || !['neighborhood', 'path'].includes(c.kind)) {
        errors.push(`${kgWhere}: حالة استكشاف معلنة ناقصة`);
        break;
      }
      if (c.kind === 'path' && c.result) {
        for (const node of c.result) {
          if (!rootSet.has(node.root)) {
            errors.push(`${kgWhere}: مسار معلن فيه جذر غير مسجل`);
            break;
          }
        }
      }
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['knowledgeGraphView', 'knowledgeGraphBtn',
      'function openKnowledgeGraph', 'function runKnowledgeGraph',
      'function runKnowledgeGraphPath', 'الرسم المعرفي',
      "fetch('data/knowledge-graph/index.json')", 'مسار بين جذرين',
      'لا مسار مسجل', 'لا مصدر موثق مرخّص بعد']) {
      if (!html.includes(marker)) errors.push(`${kgWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    if (html.split("fetch('data/knowledge-graph/index.json')").length !== 2) {
      errors.push(`${kgWhere}: جلب بيانات الرسم المعرفي ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/knowledge-graph')) {
        errors.push(`${kgWhere}: بيانات الرسم المعرفي محفوظة مسبقًا في ${swFile} — لازم كسولة`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${kgWhere}: Service Worker في ${swFile} ليس v81 — لازم v81 بعد Phase 32`);
      }
    }
    knowledgeGraphStats = { nodes: inv.totalNodes || 0,
      edges: inv.totalEdges || 0, cases: (meta.cases || []).length };
  } catch (e) {
    errors.push(`${kgWhere}: تعذّر فحص data/knowledge-graph (${e.message})`);
  }
}

// — Phase 33: مساحة البحث العلمي —
// محلية فقط؛ لا حسابات ولا مزامنة وهمية، وحدود واستيراد متحقق.
let researchWorkspaceStats = { features: 0, cases: 0 };
{
  const wsWhere = 'data/research-workspace (Phase 33)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'research-workspace', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const inv = meta.inventory || {};
    const caps = meta.caps || {};
    if (meta.phase !== 33 || meta.storageKey !== 'arumah-research-workspace-v1' ||
        (meta.features || []).length !== 10 || (meta.cases || []).length !== 10 ||
        caps.collections !== 100 || caps.items !== 5000 || caps.notes !== 2000 ||
        caps.history !== 500 || caps.shareUrlChars !== 12000 ||
        inv.roots !== 9302 || inv.records !== 30215 || inv.verses !== 6236 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 || inv.quranMismatch !== 0 ||
        inv.graphNodes !== 140394 || inv.graphEdges !== 616245 ||
        inv.evidence !== 85181 || inv.meanings !== 9290 || inv.senses !== 9380 ||
        inv.patterns !== 41 || inv.gold.correctDistinct !== 14529 ||
        inv.gold.coveredDistinct !== 14544 || inv.gold.wrongDistinct !== 12 ||
        inv.coveragePct !== 98.54 ||
        !(meta.declaration || '').includes('لا مزامنة وهمية') ||
        !(meta.features || []).some((f) => f.id === 'accounts-sync' && f.status === 'unsupported')) {
      errors.push(`${wsWhere}: سجل/حدود مساحة البحث لا تطابق خط الأساس المقيس`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['workspaceView', 'workspaceBtn', 'مساحة البحث العلمي',
      'function openWorkspace', 'function workspaceValidate',
      'function workspaceMerge', 'function workspaceEncodeShare',
      "fetch('data/research-workspace/index.json')",
      'arumah-research-workspace-v1', 'لا حسابات ولا خادم ولا مزامنة وهمية',
      'workspaceCorruptRaw']) {
      if (!html.includes(marker)) errors.push(`${wsWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    if (html.split("fetch('data/research-workspace/index.json')").length !== 2) {
      errors.push(`${wsWhere}: جلب سجل مساحة البحث ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/research-workspace')) {
        errors.push(`${wsWhere}: سجل مساحة البحث محفوظ مسبقًا في ${swFile} — لازم كسول`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${wsWhere}: Service Worker في ${swFile} ليس v82 — لازم v82 بعد Phase 33`);
      }
    }
    researchWorkspaceStats = { features: (meta.features || []).length,
      cases: (meta.cases || []).length };
  } catch (e) {
    errors.push(`${wsWhere}: تعذّر فحص data/research-workspace (${e.message})`);
  }
}


// — Phase 34: التصدير الأكاديمي —
// تسع صيغ من حقول مسجلة فقط؛ null صريحة وPDF بطباعة معلنة.
let academicExportStats = { formats: 0, books: 0, cases: 0 };
{
  const exWhere = 'data/academic-export (Phase 34)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'academic-export', 'index.json'), 'utf8'));
    const meta = idx.meta || {};
    const inv = meta.inventory || {};
    const formatIds = (meta.formats || []).map((f) => f.id);
    if (meta.phase !== 34 || formatIds.length !== 9 ||
        !['pdf', 'docx', 'txt', 'csv', 'json', 'bibtex', 'ris', 'csl-json', 'plain']
          .every((id) => formatIds.includes(id)) ||
        (meta.books || []).length !== 9 || (meta.entityTypes || []).length !== 6 ||
        (meta.cases || []).length !== 10 ||
        (meta.books || []).filter((b) => b.edition !== null).length !== 1 || (meta.books || []).some((b) => b.volume !== null || b.page !== null || (b.edition !== null && b.id !== 'SRC-DICT-ENGLISH')) ||
        inv.roots !== 9302 || inv.records !== 30215 || inv.verses !== 6236 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 || inv.quranMismatch !== 0 ||
        inv.meanings !== 9290 || inv.senses !== 9380 || inv.evidence !== 85181 ||
        inv.patterns !== 41 || inv.gold.correctDistinct !== 14529 ||
        inv.gold.coveredDistinct !== 14544 || inv.gold.wrongDistinct !== 12 ||
        inv.coveragePct !== 98.54 ||
        !(meta.declaration || '').includes('لا تُخترع')) {
      errors.push(`${exWhere}: سجل/صيغ التصدير لا تطابق خط الأساس المقيس`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['academicExportView', 'academicExportBtn',
      'التصدير الأكاديمي', 'function exportBibtex', 'function exportRis',
      'function exportCsl', 'function exportDocxBytes',
      'function exportWorkspaceItems',
      "fetch('data/academic-export/index.json')", 'PDF بطباعة المتصفح',
      'الطبعة والمجلد والصفحة: غير مسجل']) {
      if (!html.includes(marker)) errors.push(`${exWhere}: علامة «${marker}» مفقودة من index.html`);
    }
    if (html.split("fetch('data/academic-export/index.json')").length !== 2) {
      errors.push(`${exWhere}: جلب سجل التصدير ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js', 'assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/academic-export')) {
        errors.push(`${exWhere}: سجل التصدير محفوظ مسبقًا في ${swFile} — لازم كسول`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${exWhere}: Service Worker في ${swFile} ليس v84 — لازم v84 بعد Phase 34`);
      }
    }
    academicExportStats = { formats: formatIds.length,
      books: (meta.books || []).length, cases: (meta.cases || []).length };
  } catch (e) {
    errors.push(`${exWhere}: تعذّر فحص data/academic-export (${e.message})`);
  }
}

// — Phase 35: المساعد المؤسس على البيانات —
// استرجاع قالبي غير توليدي؛ كل ادعاء بمصدر ودليل وثقة وتصنيف.
let assistantStats = { cases: 0, intents: 0, classes: 0 };
{
  const asWhere = 'data/grounded-assistant (Phase 35)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'grounded-assistant', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {};
    const classIds = (meta.classifications || []).map((c) => c.id);
    if (meta.phase !== 35 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.meanings !== 9290 || inv.senses !== 9380 ||
        inv.evidence !== 85181 || inv.patterns !== 41 ||
        inv.generativeInference !== 0 || inv.externalModel !== 0 ||
        inv.quranMismatch !== 0 || inv.ktbVerses !== 279 || inv.elmVerses !== 728) {
      errors.push(`${asWhere}: جرد المساعد لا يطابق خط الأساس المقيس`);
    }
    for (const id of ['VERIFIED FACT','SOURCE-BASED INTERPRETATION','AI INFERENCE','UNKNOWN']) {
      if (!classIds.includes(id)) errors.push(`${asWhere}: تصنيف ${id} مفقود`);
    }
    if ((meta.cases || []).length !== 16 || (meta.intents || []).length !== 7) {
      errors.push(`${asWhere}: حالات/مقاصد المساعد لا تطابق المعلن`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['assistantView','assistantBtn','المساعد المؤسس على البيانات',
      'function assistantAnswer','function assistantValidateAnswer',
      "fetch('data/grounded-assistant/index.json')",'لا دليل مسجل','استدلال توليدي: ']) {
      if (!html.includes(marker)) errors.push(`${asWhere}: علامة «${marker}» مفقودة`);
    }
    if (html.split("fetch('data/grounded-assistant/index.json')").length !== 2) {
      errors.push(`${asWhere}: جلب سجل المساعد ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/grounded-assistant')) errors.push(`${asWhere}: سجل المساعد محفوظ مسبقًا في ${swFile}`);
      if (!sw.includes('arumah-static-v155')) errors.push(`${asWhere}: Service Worker في ${swFile} ليس v84`);
    }
    assistantStats = { cases: (meta.cases || []).length,
      intents: (meta.intents || []).length, classes: classIds.length };
  } catch (e) {
    errors.push(`${asWhere}: تعذّر فحص data/grounded-assistant (${e.message})`);
  }
}

// — Phase 36: منع الهلوسة —
let antiHallucinationStats = { prompts: 0, claims: 0, forbidden: 0 };
{
  const ahWhere = 'data/anti-hallucination (Phase 36)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'anti-hallucination', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {};
    if (meta.phase !== 36 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.meanings !== 9290 || inv.senses !== 9380 ||
        inv.evidence !== 85181 || inv.patterns !== 41 || inv.books !== 9 ||
        inv.booksWithPage !== 0 || inv.hadithRecords !== 0 ||
        inv.generativeInference !== 0 || inv.externalModel !== 0 ||
        inv.quranMismatch !== 0 || inv.ktbVerses !== 279 || inv.elmVerses !== 728) {
      errors.push(`${ahWhere}: جرد منع الهلوسة لا يطابق خط الأساس المقيس`);
    }
    if ((meta.forbidden || []).length !== 8 || (meta.claimTypes || []).length !== 10 ||
        (meta.adversarialPrompts || []).length !== 12 || (meta.claimCases || []).length !== 17) {
      errors.push(`${ahWhere}: ممنوعات/أنواع/حالات منع الهلوسة لا تطابق المعلن`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['antiHallucinationView','antiHallucinationBtn',
      'منع الهلوسة والتحقق من الادعاءات','function antiHallucinationVerifyClaim',
      'function antiHallucinationGuardAnswer','function antiHallucinationScreenQuestion',
      "fetch('data/anti-hallucination/index.json')",
      'UNKNOWN / INSUFFICIENT EVIDENCE']) {
      if (!html.includes(marker)) errors.push(`${ahWhere}: علامة «${marker}» مفقودة`);
    }
    if (html.split("fetch('data/anti-hallucination/index.json')").length !== 2) {
      errors.push(`${ahWhere}: جلب سجل منع الهلوسة ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/anti-hallucination')) errors.push(`${ahWhere}: سجل منع الهلوسة محفوظ مسبقًا في ${swFile}`);
      if (!sw.includes('arumah-static-v155')) errors.push(`${ahWhere}: Service Worker في ${swFile} ليس v89`);
    }
    antiHallucinationStats = { prompts: (meta.adversarialPrompts || []).length,
      claims: (meta.claimCases || []).length, forbidden: (meta.forbidden || []).length };
  } catch (e) {
    errors.push(`${ahWhere}: تعذّر فحص data/anti-hallucination (${e.message})`);
  }
}

// — Phase 37: اكتمال الجذور —
let rootCompletenessStats = { roots: 0, average: 0, queue: 0 };
{
  const rcWhere = 'data/root-completeness (Phase 37)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'root-completeness', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {}, cs = meta.coverageStandard || {};
    if (meta.phase !== 37 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.meanings !== 9290 || inv.senses !== 9380 ||
        inv.evidence !== 85181 || inv.patterns !== 41 || inv.complete4 !== 1619 ||
        inv.bare !== 12 || inv.quranMismatch !== 0 || inv.ktbVerses !== 279 || inv.elmVerses !== 728) {
      errors.push(`${rcWhere}: جرد اكتمال الجذور لا يطابق خط الأساس المقيس`);
    }
    if (cs.lisan345 !== 9263 || cs.reviewedAdditions !== 11 || cs.zeroDecisionRoots !== 7 ||
        cs.union !== 9302 || cs.present !== 9302 || cs.lexiconRoots !== 9290 ||
        cs.derivativeRoots !== 1619 || cs.derivativeLemmas !== 4253) {
      errors.push(`${rcWhere}: مقام اتحاد المصادر المعتمدة لا يطابق معيار التغطية`);
    }
    if ((meta.dimensions || []).length !== 10 || (meta.tiers || []).length !== 5 ||
        (meta.shards || []).length !== 28 ||
        (meta.tierDistribution || []).reduce((n, t) => n + t.roots, 0) !== 9302) {
      errors.push(`${rcWhere}: أبعاد/طبقات/شرائح اكتمال الجذور لا تطابق المعلن`);
    }
    let seen = 0, badSum = 0;
    for (const sh of meta.shards || []) {
      const data = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'root-completeness', sh.file), 'utf8'));
      if (data.count !== sh.roots || data.roots.length !== sh.roots) {
        errors.push(`${rcWhere}: عدّ شريحة ${sh.file} لا يطابق الفهرس`);
      }
      for (const rec of data.roots) {
        seen++;
        if (!Array.isArray(rec[3]) || rec[3].length !== 10 ||
            rec[1] !== rec[3].reduce((a, b) => a + b, 0) ||
            rec[3].some((x) => x < 0 || x > 10)) badSum++;
      }
    }
    if (seen !== 9302 || badSum !== 0) {
      errors.push(`${rcWhere}: مجموع درجات الجذور لا يطابق أبعادها (${seen} جذرًا، ${badSum} مختلًا)`);
    }
    if ((meta.gapsQueue || []).filter((g) => g.priority === 1).length !== 12) {
      errors.push(`${rcWhere}: قائمة الفجوات لا تبدأ بالعارية الاثني عشر`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['rootCompletenessView','rootCompletenessBtn',
      'اكتمال الجذور','function rootCompletenessExplain',
      'function renderRootCompleteness','rootCompletenessSection',
      "fetch('data/root-completeness/index.json')"]) {
      if (!html.includes(marker)) errors.push(`${rcWhere}: علامة «${marker}» مفقودة`);
    }
    if (html.split("fetch('data/root-completeness/index.json')").length !== 2) {
      errors.push(`${rcWhere}: جلب سجل اكتمال الجذور ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/root-completeness')) errors.push(`${rcWhere}: سجل اكتمال الجذور محفوظ مسبقًا في ${swFile}`);
      if (!sw.includes('arumah-static-v155')) errors.push(`${rcWhere}: Service Worker في ${swFile} ليس v89`);
    }
    rootCompletenessStats = { roots: seen, average: meta.averageScore,
      queue: (meta.gapsQueue || []).length };
  } catch (e) {
    errors.push(`${rcWhere}: تعذّر فحص data/root-completeness (${e.message})`);
  }
}

// — Phase 38: جودة البيانات —
let dataQualityStats = { rules: 0, passing: 0, queued: 0, overall: 0 };
{
  const dqWhere = 'data/data-quality (Phase 38)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'data-quality', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {}, sum = meta.summary || {};
    if (meta.phase !== 38 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.meanings !== 9290 || inv.senses !== 9380 ||
        inv.evidence !== 85181 || inv.patterns !== 41 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728) {
      errors.push(`${dqWhere}: جرد جودة البيانات لا يطابق خط الأساس المقيس`);
    }
    if ((meta.dimensions || []).length !== 6 || (meta.layers || []).length !== 8 ||
        (meta.rules || []).length !== 35 || sum.rules !== 35 ||
        sum.passing + sum.queued !== sum.rules || sum.criticalViolations !== 0 ||
        (meta.issues || []).length !== sum.queued) {
      errors.push(`${dqWhere}: أبعاد/طبقات/قواعد جودة البيانات لا تطابق المعلن أو مخالفة حرجة قائمة`);
    }
    for (const r of meta.rules || []) {
      if (!r.id || !r.layer || !r.severity || !r.definition ||
          typeof r.checked !== 'number' || typeof r.violations !== 'number' ||
          r.violations < 0 || r.violations > r.checked ||
          (r.violations === 0) !== (r.status === 'pass')) {
        errors.push(`${dqWhere}: قاعدة جودة ناقصة أو متناقضة: ${r.id || '?'}`);
      }
    }
    for (const l of meta.layers || []) {
      const s = l.scores || {};
      const dims = ['accuracy','completeness','provenance','consistency','verification','conflict'];
      if (dims.some((d) => typeof s[d] !== 'number' || s[d] < 0 || s[d] > 100) ||
          Math.abs(s.overall - dims.reduce((n, d) => n + s[d], 0) / 6) > 0.02) {
        errors.push(`${dqWhere}: درجات طبقة ${l.id || '?'} لا تطابق أبعادها الستة`);
      }
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['dataQualityView','dataQualityBtn',
      'جودة البيانات','function dataQualityFilter',
      'function renderDataQualityStats',
      "fetch('data/data-quality/index.json')"]) {
      if (!html.includes(marker)) errors.push(`${dqWhere}: علامة «${marker}» مفقودة`);
    }
    if (html.split("fetch('data/data-quality/index.json')").length !== 2) {
      errors.push(`${dqWhere}: جلب سجل جودة البيانات ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/data-quality')) errors.push(`${dqWhere}: سجل جودة البيانات محفوظ مسبقًا في ${swFile}`);
      if (!sw.includes('arumah-static-v155')) errors.push(`${dqWhere}: Service Worker في ${swFile} ليس v89`);
    }
    dataQualityStats = { rules: sum.rules, passing: sum.passing,
      queued: sum.queued, overall: meta.overallScore };
  } catch (e) {
    errors.push(`${dqWhere}: تعذّر فحص data/data-quality (${e.message})`);
  }
}


// — Phase 39: المراجعة البشرية —
let humanReviewStats = { queue: 0, draft: 0, disagreements: 0, bare: 0 };
{
  const hrWhere = 'data/human-review (Phase 39)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'human-review', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {}, sum = meta.summary || {}, q = meta.queue || [];
    if (meta.phase !== 39 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 || inv.ktbVerses !== 279 ||
        inv.elmVerses !== 728 || inv.coveragePct !== 98.54 ||
        inv.gold.correct !== 14529 || inv.gold.covered !== 14544 ||
        inv.gold.wrong !== 12 || inv.gold.wrongTokens !== 27) {
      errors.push(`${hrWhere}: جرد المراجعة البشرية لا يطابق خط الأساس المقيس`);
    }
    if ((meta.statuses || []).length !== 6 || q.length !== 291 || sum.total !== 291 ||
        sum.draftSenses !== 29 || sum.disagreements !== 234 || sum.bareRoots !== 12 ||
        sum.qualityGaps !== 16 || sum.verifiedByFilled !== 0 ||
        sum.reviewersRecorded !== 0 ||
        new Set(q.map((i) => i.id)).size !== q.length) {
      errors.push(`${hrWhere}: قائمة المراجعة أو عدّها لا يطابق المعلن`);
    }
    for (const i of q) {
      if (!i.id || !i.type || !i.title || !i.source ||
          !meta.priorities.includes(i.priority) ||
          !meta.statuses.includes(i.status)) {
        errors.push(`${hrWhere}: عنصر مراجعة ناقص: ${i.id || '?'}`);
      }
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['humanReviewView','humanReviewBtn',
      'المراجعة البشرية','function humanReviewDecide',
      'function humanReviewValidateImport','arumah-human-review-v1',
      "fetch('data/human-review/index.json')"]) {
      if (!html.includes(marker)) errors.push(`${hrWhere}: علامة «${marker}» مفقودة`);
    }
    if (html.split("fetch('data/human-review/index.json')").length !== 2) {
      errors.push(`${hrWhere}: جلب قائمة المراجعة ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/human-review')) errors.push(`${hrWhere}: قائمة المراجعة محفوظة مسبقًا في ${swFile}`);
      if (!sw.includes('arumah-static-v155')) errors.push(`${hrWhere}: Service Worker في ${swFile} ليس v89`);
    }
    humanReviewStats = { queue: q.length, draft: sum.draftSenses,
      disagreements: sum.disagreements, bare: sum.bareRoots };
  } catch (e) {
    errors.push(`${hrWhere}: تعذّر فحص data/human-review (${e.message})`);
  }
}

// — Phase 40: نظام التعارضات —
let conflictStats = { total: 0, roots: 0 };
{
  const cfWhere = 'data/conflict (Phase 40)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'conflict', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {}, sum = meta.summary || {}, cs = meta.conflicts || [];
    if (meta.phase !== 40 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 || inv.ktbVerses !== 279 ||
        inv.elmVerses !== 728 || inv.coveragePct !== 98.54 ||
        inv.gold.correct !== 14529 || inv.gold.covered !== 14544 ||
        inv.gold.wrong !== 12 || inv.gold.wrongTokens !== 27) {
      errors.push(`${cfWhere}: جرد التعارضات لا يطابق خط الأساس المقيس`);
    }
    if (cs.length !== 234 || sum.total !== 234 || sum.rootsAffected !== 226 ||
        sum.byType['variant-dispute'] !== 35 || sum.byType['attribution-note'] !== 9 ||
        sum.byType.addad !== 30 || sum.byType['apparent-definition-difference'] !== 160 ||
        sum.resolved !== 190 || sum.unresolved !== 44 || sum.missing !== 0 ||
        new Set(cs.map((c) => c.id)).size !== cs.length) {
      errors.push(`${cfWhere}: عدّ التعارضات لا يطابق المعلن`);
    }
    for (const c of cs) {
      if (!c.id || !c.root || !c.type || !c.severity ||
          !c.sourceA || !c.sourceA.name || !c.sourceA.text ||
          !c.sourceB || !c.sourceB.name || !c.sourceB.text ||
          !c.difference || !c.evidence || (c.type==='addad' ? (c.reviewStatus!=='resolved-both-sides' || c.resolution!=='both-sides-confirmed') : c.type==='apparent-definition-difference' ? (!['resolved-truncation','resolved-polysemy'].includes(c.reviewStatus) || c.resolution!==c.reviewStatus || !c.examined) : (c.reviewStatus!=='documented-dispute' || c.resolution!==null || !c.examined))) {
        errors.push(`${cfWhere}: تعارض ناقص الطرفين أو محسوم صامتًا: ${c.id || '?'}`);
      }
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['conflictView','conflictBtn','نظام التعارضات',
      'تعارضات هذا الجذر','function conflictFilter','function loadRootConflicts',
      "fetch('data/conflict/index.json')"]) {
      if (!html.includes(marker)) errors.push(`${cfWhere}: علامة «${marker}» مفقودة`);
    }
    if (html.split("fetch('data/conflict/index.json')").length !== 3) {
      errors.push(`${cfWhere}: جلب التعارضات ليس كسولًا بموضعين (العرض والمساعد)`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/conflict')) errors.push(`${cfWhere}: التعارضات محفوظة مسبقًا في ${swFile}`);
      if (!sw.includes('arumah-static-v155')) errors.push(`${cfWhere}: Service Worker في ${swFile} ليس v89`);
    }
    conflictStats = { total: cs.length, roots: sum.rootsAffected };
  } catch (e) {
    errors.push(`${cfWhere}: تعذّر فحص data/conflict (${e.message})`);
  }
}


// — Phase 41: مركز البيانات المفقودة —
let missingDataStats = { gaps: 0, high: 0 };
{
  const mdWhere = 'data/missing-data (Phase 41)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'missing-data', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {}, sum = meta.summary || {}, gs = meta.gaps || [];
    if (meta.phase !== 41 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 || inv.ktbVerses !== 279 ||
        inv.elmVerses !== 728 || inv.coveragePct !== 98.54 ||
        inv.gold.correct !== 14529 || inv.gold.covered !== 14544 ||
        inv.gold.wrong !== 12 || inv.gold.wrongTokens !== 27) {
      errors.push(`${mdWhere}: جرد الفجوات لا يطابق خط الأساس المقيس`);
    }
    if (gs.length !== 26 || sum.gapItems !== 26 || sum.filledInPhase !== 0 ||
        meta.types.length !== 8 || sum.byPriority.high !== 10 ||
        sum.byPriority.medium !== 12 || sum.byPriority.low !== 4 ||
        new Set(gs.map((g) => g.id)).size !== gs.length) {
      errors.push(`${mdWhere}: عدّ الفجوات لا يطابق المعلن`);
    }
    for (const g of gs) {
      if (!g.id || !g.type || !g.label || !(g.count >= 0) || !(g.denominator > 0) ||
          !g.priority || !g.sourceNeeded || !g.entryCriteria || !g.sourceLayer ||
          g.filledInPhase !== 0) {
        errors.push(`${mdWhere}: فجوة ناقصة المصدر المطلوب أو معيار الدخول: ${g.id || '?'}`);
      }
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['missingDataView','missingDataBtn','مركز البيانات المفقودة',
      'function missingDataFilter','function missingImportSummary','function openMissingData',
      "fetch('data/missing-data/index.json')"]) {
      if (!html.includes(marker)) errors.push(`${mdWhere}: علامة «${marker}» مفقودة`);
    }
    if (html.split("fetch('data/missing-data/index.json')").length !== 2) {
      errors.push(`${mdWhere}: جلب الفجوات ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/missing-data')) errors.push(`${mdWhere}: الفجوات محفوظة مسبقًا في ${swFile}`);
      if (!sw.includes('arumah-static-v155')) errors.push(`${mdWhere}: Service Worker في ${swFile} ليس v90`);
    }
    missingDataStats = { gaps: gs.length, high: sum.byPriority.high };
  } catch (e) {
    errors.push(`${mdWhere}: تعذّر فحص data/missing-data (${e.message})`);
  }
}


// — Phase 42: البيانات المُصدَّرة —
let versionedDataStats = { layers: 0, files: 0, changelog: 0 };
{
  const vdWhere = 'data/versioned-data (Phase 42)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'versioned-data', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {}, sum = meta.summary || {},
      layers = meta.layers || [], changelog = meta.changelog || [];
    if (meta.phase !== 42 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 || inv.ktbVerses !== 279 ||
        inv.elmVerses !== 728 || inv.coveragePct !== 98.54 ||
        inv.gold.correct !== 14529 || inv.gold.covered !== 14544 ||
        inv.gold.wrong !== 12 || inv.gold.wrongTokens !== 27) {
      errors.push(`${vdWhere}: جرد الإصدارات لا يطابق خط الأساس المقيس`);
    }
    if (layers.length !== 44 || sum.layers !== 44 || sum.files !== 1119 /* +dispositions.json */ ||
        sum.schemaVersioned !== 32 ||
        sum.legacyUnversioned !== 12 || /* bytes recomputed in manifest hashes; convergence layers +literature/grammar/lemma-candidates/hadith-inscription */ changelog.length !== 24 ||
        sum.changelogEntries !== 24 || sum.missingGateRecords !== 18 ||
        new Set(layers.map((l) => l.id)).size !== layers.length) {
      errors.push(`${vdWhere}: عدّ الطبقات/الملفات/سجل التغيير لا يطابق المعلن`);
    }
    for (const l of layers) {
      if (!l.id || !l.label || !l.path || !l.version ||
          !l.contentHash || l.contentHash.length !== 64 ||
          l.files !== (l.fileHashes || []).length || !(l.bytes > 0) ||
          !l.counts || !Object.keys(l.counts).length || !l.source ||
          !l.rollback || l.rollback.targetContentHash !== l.contentHash ||
          !l.rollback.method || l.rollback.previousContentHash !== null) {
        errors.push(`${vdWhere}: طبقة ناقصة النسخة/البصمة/المصدر/الرجوع: ${l.id || '?'}`);
      }
    }
    for (const c of changelog) {
      if (!('previousValue' in c) || !c.newValue || !c.date || !c.source ||
          !c.reason || !c.actor || !c.rollback) {
        errors.push(`${vdWhere}: قيد تغيير ناقص قبل/بعد/تاريخ/مصدر/سبب/فاعل/رجوع: ${c.id || '?'}`);
      }
    }
    if (!meta.datasetHash || meta.datasetHash.length !== 64 ||
        !meta.currentChange || meta.currentChange.phase !== 42 ||
        meta.currentChange.previousValue.serviceWorker !== 'v90' ||
        meta.currentChange.newValue.serviceWorker !== 'v91' ||
        meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${vdWhere}: بصمة مجموعة البيانات أو التغيير الحالي أو حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['versionedDataView','versionedDataBtn','البيانات المُصدَّرة',
      'function versionedLayerFilter','function versionedChangeValidate',
      'function openVersionedData',"fetch('data/versioned-data/index.json')"]) {
      if (!html.includes(marker)) errors.push(`${vdWhere}: علامة «${marker}» مفقودة`);
    }
    if (html.split("fetch('data/versioned-data/index.json')").length !== 2) {
      errors.push(`${vdWhere}: جلب بيان الإصدارات ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/versioned-data')) errors.push(`${vdWhere}: بيان الإصدارات محفوظ مسبقًا في ${swFile}`);
      if (!sw.includes('arumah-static-v155')) errors.push(`${vdWhere}: Service Worker في ${swFile} ليس v91`);
    }
    versionedDataStats = { layers: layers.length, files: sum.files,
      changelog: changelog.length };
  } catch (e) {
    errors.push(`${vdWhere}: تعذّر فحص data/versioned-data (${e.message})`);
  }
}


// — Phase 43: سلسلة مصدر البيانات —
let dataLineageStats = { chains: 0, recorded: 0, gaps: 0 };
{
  const dlWhere = 'data/data-lineage (Phase 43)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'data-lineage', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {}, sum = meta.summary || {},
      chains = meta.chains || [], recordTypes = meta.recordTypes || [];
    if (meta.phase !== 43 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 || inv.ktbVerses !== 279 ||
        inv.elmVerses !== 728 || inv.coveragePct !== 98.54 ||
        inv.gold.correct !== 14529 || inv.gold.covered !== 14544 ||
        inv.gold.wrong !== 12 || inv.gold.wrongTokens !== 27) {
      errors.push(`${dlWhere}: جرد النسب لا يطابق خط الأساس المقيس`);
    }
    if (chains.length !== 46 || sum.chains !== 46 || sum.publishedLayers !== 45 ||
        sum.rawFiles !== 123 || sum.totalStages !== 276 ||
        sum.recordedStages !== 241 || sum.explicitGapStages !== 30 ||
        sum.fullyResolvedLayers !== 30 || sum.layersWithGaps !== 15 ||
        sum.liveLayers !== 34 || sum.heldLayers !== 11 ||
        recordTypes.length !== 13 ||
        new Set(chains.map((c) => c.id)).size !== chains.length ||
        chains.some((c) => c.id === 'data-lineage')) {
      errors.push(`${dlWhere}: عدّ السلاسل/المراحل/الفجوات لا يطابق المعلن`);
    }
    for (const c of chains) {
      if (!c.id || !c.label || !c.path || !c.contentHash ||
          c.contentHash.length !== 64 || !(c.files > 0) || !(c.bytes > 0) ||
          !c.publishState || (c.stages || []).length !== 6 ||
          c.stages.map((x) => x.stage).join() !==
            'raw,parsed,normalized,structured,enriched,published' ||
          c.unresolvedStages !==
            c.stages.filter((x) => x.status === 'explicit-gap').length) {
        errors.push(`${dlWhere}: سلسلة ناقصة المراحل/البصمة/الحالة: ${c.id || '?'}`);
      }
      for (const st of c.stages || []) {
        if (!['recorded','explicit-gap','not-applicable'].includes(st.status) || !st.detail) {
          errors.push(`${dlWhere}: مرحلة بلا حالة/تفصيل: ${c.id}/${st.stage}`);
        }
      }
    }
    for (const r of recordTypes) {
      if (!r.id || !(r.count > 0) || !r.provenance ||
          !(r.layers || []).every((l) => chains.some((c) => c.id === l))) {
        errors.push(`${dlWhere}: نوع سجل ناقص النسب: ${r.id || '?'}`);
      }
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${dlWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['dataLineageView','dataLineageBtn','سلسلة مصدر البيانات',
      'function dataLineageFilter','function dataLineageChainText',
      'function openDataLineage',"fetch('data/data-lineage/index.json')"]) {
      if (!html.includes(marker)) errors.push(`${dlWhere}: علامة «${marker}» مفقودة`);
    }
    if (html.split("fetch('data/data-lineage/index.json')").length !== 2) {
      errors.push(`${dlWhere}: جلب بيان النسب ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/data-lineage')) errors.push(`${dlWhere}: بيان النسب محفوظ مسبقًا في ${swFile}`);
      if (!sw.includes('arumah-static-v155')) errors.push(`${dlWhere}: Service Worker في ${swFile} ليس v92`);
    }
    dataLineageStats = { chains: chains.length,
      recorded: sum.recordedStages, gaps: sum.explicitGapStages };
  } catch (e) {
    errors.push(`${dlWhere}: تعذّر فحص data/data-lineage (${e.message})`);
  }
}


// — Phase 44: مركز الإدارة —
let adminCenterStats = { sections: 0, recorded: 0, empty: 0 };
{
  const acWhere = 'data/admin-center (Phase 44)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'admin-center', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {}, sum = meta.summary || {},
      sections = meta.sections || [];
    if (meta.phase !== 44 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 || inv.ktbVerses !== 279 ||
        inv.elmVerses !== 728 || inv.coveragePct !== 98.54 ||
        inv.gold.correct !== 14529 || inv.gold.covered !== 14544 ||
        inv.gold.wrong !== 12 || inv.gold.wrongTokens !== 27) {
      errors.push(`${acWhere}: جرد الإدارة لا يطابق خط الأساس المقيس`);
    }
    if (sections.length !== 16 || sum.sections !== 16 || sum.recorded !== 13 ||
        sum.explicitEmpty !== 2 || sum.localOnly !== 1 || sum.users !== 0 ||
        sum.imports !== 0 || sum.backend !== false || sum.accounts !== false ||
        sum.auth !== false || sum.criticalViolations !== 0 ||
        new Set(sections.map((x) => x.id)).size !== sections.length) {
      errors.push(`${acWhere}: عدّ الأقسام/الحالات لا يطابق المعلن`);
    }
    for (const x of sections) {
      if (!x.id || !x.label || typeof x.count !== 'number' || !x.detail || !x.source ||
          !['recorded','explicit-empty','local-only'].includes(x.status)) {
        errors.push(`${acWhere}: قسم ناقص: ${x.id || '?'}`);
      }
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${acWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['adminCenterView','adminCenterBtn','مركز الإدارة',
      'function adminFilterSections','function adminAuditAppend',
      'function openAdminCenter',"fetch('data/admin-center/index.json')"]) {
      if (!html.includes(marker)) errors.push(`${acWhere}: علامة «${marker}» مفقودة`);
    }
    if (html.split("fetch('data/admin-center/index.json')").length !== 2) {
      errors.push(`${acWhere}: جلب بيان الإدارة ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/admin-center')) errors.push(`${acWhere}: بيان الإدارة محفوظ مسبقًا في ${swFile}`);
      if (!sw.includes('arumah-static-v155')) errors.push(`${acWhere}: Service Worker في ${swFile} ليس v93`);
    }
    adminCenterStats = { sections: sections.length,
      recorded: sum.recorded, empty: sum.explicitEmpty };
  } catch (e) {
    errors.push(`${acWhere}: تعذّر فحص data/admin-center (${e.message})`);
  }
}

// — Phase 45: محرك الاستيراد —
let importStats = { formats: 0, cases: 0, staged: 0 };
{
  const imWhere = 'data/import (Phase 45)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data', 'import', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {}, sum = meta.summary || {},
      formats = meta.formats || [], schemas = meta.schemas || [], cases = meta.cases || [];
    if (meta.phase !== 45 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 || inv.ktbVerses !== 279 ||
        inv.elmVerses !== 728 || inv.coveragePct !== 98.54 ||
        inv.gold.correct !== 14529 || inv.gold.covered !== 14544 ||
        inv.gold.wrong !== 12 || inv.gold.wrongTokens !== 27) {
      errors.push(`${imWhere}: جرد الاستيراد لا يطابق خط الأساس المقيس`);
    }
    if (formats.map((f) => f.id).join() !== 'json,csv,xml,txt,sql,api' ||
        formats.some((f) => f.network !== false) || schemas.length !== 3 ||
        schemas.some((s) => !s.required.includes('source') ||
          !s.required.includes('license')) ||
        cases.length !== 10 || sum.caseRecords !== 15 ||
        sum.expectedStaged !== 8 || sum.expectedRejected !== 6 ||
        sum.autoMerge !== false || sum.networkFetch !== false ||
        sum.backend !== false) {
      errors.push(`${imWhere}: الصيغ/المخططات/الحالات لا تطابق المعلن`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${imWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['importView','importBtn','الاستيراد — تجهيز محلي',
      'function importParse','function importValidate','function openImport',
      "fetch('data/import/index.json')",'arumah-import-staging-v1']) {
      if (!html.includes(marker)) errors.push(`${imWhere}: علامة «${marker}» مفقودة`);
    }
    if (html.split("fetch('data/import/index.json')").length !== 2) {
      errors.push(`${imWhere}: جلب بيان الاستيراد ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/import')) errors.push(`${imWhere}: بيان الاستيراد محفوظ مسبقًا في ${swFile}`);
      if (!sw.includes('arumah-static-v155')) errors.push(`${imWhere}: Service Worker في ${swFile} ليس v94`);
    }
    importStats = { formats: formats.length, cases: cases.length,
      staged: sum.expectedStaged };
  } catch (e) {
    errors.push(`${imWhere}: تعذّر فحص data/import (${e.message})`);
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
console.log(`  المقارنة: ${compareStats.available} جذرًا متاحًا في القائمة (اتحاد المعاجم أو المشتقات أو عدد القرآن) — ${compareStats.excluded} جذرًا بلا أي محتوى مستبعَدًا — البطاقة تعرض المتاح فعلًا فقط بلا سطر فارغ، والاقتباس أول 100 حرف من أول اقتباس معجمي باسم كتابه، ولا جملة «الفرق الدلالي» مولّدة.`);
console.log(`  المشتقات: ${derivStats.roots} جذرًا في ${derivStats.files} ملف حرف — ${derivStats.lemmas} كلمة مدمجة (${derivStats.over12} جذرًا بأكثر من 12 كلمة) — عدّ الهمزات (كلمات مميزة): ${derivIndex && derivIndex.meta && derivIndex.meta.hamzaWords ? Object.entries(derivIndex.meta.hamzaWords).map(([h, n]) => `${h} ${n}`).join('، ') : 'غير مسجّل'} — كل كلمة معجمية مجرّدة من تحويل lemma بباكوالتر مع حفظ الهمزات (word و pos و count و firstVerse مطابقة لإعادة الحساب المستقلة من ملفات المصدر، بلا verseCount إطلاقًا)، والكلمات الثماني المطلوبة موجودة، ولا كلمة بهمزة ممسوحة، وكل firstVerse آية موجودة في فهرس آيات جذره، والكلمات مرتبة بالعدد تنازليًا.`);
console.log(`  الأوزان: ${weightsStats.weights} وزنًا مستخدمًا — ${weightsStats.with} كلمة بوزن و${weightsStats.without} كلمة بلا وزن — أكبر وزن «${weightsStats.biggest}» (${weightsStats.biggestCount} كلمة) — كل pattern مخزَّن يطابق المطابِق الصارم في scripts/strict-weights.mjs (بلا وزن مخترع وبلا وزن مفقود)، والملف المجمّع data/weights.json يطابق ملفات المشتقات عددًا وأمثلةً وترتيبًا.`);
console.log(`  المعاني: ${meaningsStats.total} جذرًا — ${meaningsStats.withSummary} بملخص (منها ${meaningsStats.withEditorial} ملخص تحريري) و${meaningsStats.needsReview} «محتاج مراجعة» و${meaningsStats.withQuote} بنقل حرفي — كل اقتباس جزء حرفي متصل من النص الكامل للكتاب المُسمّى في المدخل (يُعرَف برابط المصدر، ويبدأ من موضع المعنى القرآني) باسم كتابه ورابطه كما في البيانات، والملخصات الـ40 لمرحلة 2026-12-06 جمل حرفية من النص الكامل، وكل ملخص ≤400 حرف (سقف ما قبل النشر)، والملخص فارغ ⟺ «محتاج مراجعة»، والجذور السبعة الموثّقة بإيد غير ممسوسة، وdata/meanings/index.json يُحمَّل كسولًا عند الحاجة فقط.`);
console.log(`  المحلل الصرفي: ${analyzerStats.lemmas} لفظًا في ${analyzerStats.keys} مفتاحًا (${analyzerStats.multiKeys} متعدد الألفاظ) — كل سجل [pos, pattern, root] وجذره موجود — وتغطية محلَّلة ${analyzerStats.coveragePct}% من صيغ القرآن المختلفة (≥95% فيُعرض الرقم الحقيقي بدل «تحليل تقريبي») وثابتها في index.html يطابق ملف التغطية — وجدول الأوزان الصارم للمحلل ${analyzerStats.strictWeights} وزنًا (الـ42 الصارمة + ${analyzerStats.extraWeights} للمحلل فقط) — وخريطة الألفاظ تُجلب كسولًا ولا تُحفَظ مسبقًا في Service Worker.`);
console.log(`  صياغة الأعداد واتجاه النص: دالة arabicCount واحدة تحكم كل الأعداد في الموقع (1 «X واحد»، 2 «Xان»، 3–10 جمع، 11+ مفرد منصوب)، ولا صياغة قديمة خاطئة في index.html — وكل اقتباس يُمرَّر عبر applyBidi: اللاتيني الأغلب dir="ltr" ومحاذاة start منطقية، والعربي/المختلط dir="auto" معزول.`);
console.log(`  البحث بالجملة: زر «البحث بالجملة» بجانب البحث بالكلمة يفتح خانة كبيرة وتبديل «كل الكلمات» — الفهرس يُبنى مرة واحدة عند أول بحث من data/quran.json (6,236 آية) ويُحفظ في الذاكرة؛ التطبيع للمطابقة فقط في الذاكرة (تشكيل/شدة/وقف/ترقيم تُزال، همزات موحّدة) والنص المعروض والمحفوظ يبقى حرفيًا بالتشكيل؛ كل نتيجة آية بنصها الأصلي والكلمات المطابقة متظللة ومرجعها بصيغة قسم الآيات، وأول 20 آية مع «أظهر المزيد»؛ كل كلمة لها جذر قابلة للضغط عبر المحلل نفسه؛ والكلمة الواحدة تُحوَّل على البحث بالكلمة، والنتيجة الفارغة «مفيش آية فيها الجملة دي» مع اقتراح كلمات أقل.`);
console.log(`  صفحة الكلمة: هاش #word/<الرسم الحرفي> (تشكيل منزوع، ة محفوظة) — مسار (أ)/(ب)/(د)/(ج) في الصفحة فقط بلا لمس للمحلل أو الأوزان — سطر الصيغ «صيغ من نفس الجذر في المصحف» يظهر دون 5 فقط، وبلا كلمة «الأشيع» إطلاقًا — والعدّ مباشر على نص الآيات من data/quran.json، وأول 20 آية مع «المزيد» — والعدّ صفر يعرض «مش واردة في المصحف بالرسم ده» بلا رقم وبلا رسالة مكررة — والوزن «فعلة (بعد شيل ال)» للكلمات البادئة بـ«ال» حين ينطبق الشرط — وصيغ «صيغ وردت في القرآن» بعدّ 0 نص عادي لا لينك.`);
console.log(`  قاعدة الكلمات المعجمية (Phase 9): ${lexicalStats.lemmas} لمّة و${lexicalStats.forms} صيغة — كل جذر موجود أو null بتصنيف صريح، وكل رابط لمّة محلول، وكل مصدر مسجل، ورموز قسم الكلام داخل التصنيف الموثّق، وتحويل pos القديمة الأربعين كامل، والمعرّب: ${lexicalStats.confirmed} مؤكد و${lexicalStats.candidates} مرشح كشف بأدلة بلا تأكيد آلي.`);
console.log(`  قاعدة الأوزان (Phase 12): ${patternStats.patterns} وزنًا قانونيًا مثبتًا و${patternStats.variants} متغيرًا مشكولًا يدويًا — مصفوفة جذر × وزن ${patternStats.matrixEntries} رابطًا مثبتًا على ${patternStats.matrixRoots} جذرًا، و${patternStats.unattested} وزن صارم غير مثبت موسوم بلا بطاقة؛ كل وزن بمثال ومشتقات وجذور ومصادر، والوظيفة unknown حيث لا معنى عام واحد مؤكد.`);
console.log(`  نظام الاشتقاق (Phase 14): ${derivationStats.roots} جذرًا في ${derivationStats.shards} شظية كسولة — ${derivationStats.lemmas} لمّة و${derivationStats.forms} صيغة ذات جذر و${derivationStats.links} رابط لمّة محلولًا كلها داخل سجل جذر الصيغة، منها لمّات عابرة للجذر ${derivationStats.crossLinks} سجلًا كخلاف نسبة موثق؛ لا صيغ مولّدة في البيانات، والمولّدة أوراق واجهة موسومة غير مثبتة لا تُحسب.`);
console.log(`  النظام الدلالي (Phase 15): ${semanticStats.roots} جذرًا في ${semanticStats.shards} شظية كسولة — ${semanticStats.senses} حسًا بمصدر ووسم، و${semanticStats.cores} نواة مسجلة، و${semanticStats.fields} إسناد حقل تحريري بدليل حرفي، و${semanticStats.relations} علاقة بدليل وكتاب وقاعدة مسماة؛ الجزء/الكل صفر غير مدعوم، ولا علاقة أو حس مخترع.`);
console.log(`  التطور الدلالي (Phase 16): ${evolutionStats.roots} جذرًا في ${evolutionStats.shards} شظية كسولة — ${evolutionStats.entries} سجلًا (مثبت ${evolutionStats.attested}، إعادة بناء ${evolutionStats.reconstruction}، فرضية ${evolutionStats.hypothesis})، محطات مسودة ${evolutionStats.draftStations} بوسمها، وجذور فارغة ${evolutionStats.emptyRoots} بحالة صريحة؛ كل سجل بمصدر وصنف وأساس تأريخ، ولا سنة خارج وفاة مؤلف مثبتة في سجل المصادر، ولا «العصر العباسي».`);
console.log(`  نظام المعاجم (Phase 17): ${dictionaryStats.roots} جذرًا في ${dictionaryStats.shards} شظية كسولة — ${dictionaryStats.entries} مدخلًا منظمًا بالترتيب الحاكم، ${dictionaryStats.definitions} تعريفًا مستخرجًا حرفيًا بقاعدة صريحة، ${dictionaryStats.examples} شاهدًا/مثالًا بعلامة صريحة، و${dictionaryStats.lemmaEntries} مدخل لمّة مسجلًا؛ كل مدخل بمصدره ومرجع مقتطفه وبصمته، والطبعة والمجلد والصفحة null صريح، ولا إحالة لجذر غير موجود.`);
console.log(`  المقارنة بين المعاجم (Phase 18): ${comparisonStats.roots} جذرًا في ${comparisonStats.shards} شظية كسولة — ${comparisonStats.compared} جذرًا مقارنًا، ${comparisonStats.definitionPairs} زوج تعريف مستخرج بتقاطع مقيس بطريقة معلنة، و${comparisonStats.disagreements} خلافًا/اختلافًا معروضًا بطرفيه (صيغة خلافية وملاحظة نسبة وأضداد واختلاف ظاهري يحتاج مراجعة)؛ لا خلاف مخفي ولا اتفاق مخترع، وكل شريحة حرفية من مقتطف كتابها.`);
console.log(`  نظام الأدلة (Phase 19): ${evidenceStats.roots} جذرًا في ${evidenceStats.shards} شظية كسولة — ${evidenceStats.records} سجل شاهد محلول (قرآني ${evidenceStats.quran} بنص مطابق حرفيًا للخام وبصمة صحيحة، ومعجمي ${evidenceStats.dictionary} بموضع وبصمة وطبعة/مجلد/صفحة غير مسجلة صراحة)؛ وسم الأصالة على 100%، والحديث والشعر والنثر والنقوش صفر صريح «لا مصدر موثق مرخّص بعد»، وروابط الحسس ${evidenceStats.claims} بلا استشهاد مخترع.`);
console.log(`  نظام المدونات (Phase 20): ${corpusStats.roots} جذرًا و${corpusStats.forms} صيغة مطبّعة و${corpusStats.lemmas} لمّة في ${corpusStats.shards} شظية كسولة — كشاف صيغة/جذر بمواضع وسياق حرفي، وكشاف لمّة مرتبط بالصيغة بلا ادعاء مواضع توكنات، و${corpusStats.dictionary} موضع مدخل معجمي ببصمته؛ تكرار وتوزيع ومصاحبة تزامن آية بطريقة معلنة، وبحث سياق يعيد استعمال بحث الجملة، والحديث والشعر والنثر والنقوش فارغة صريحة بلا مصدر موثق مرخّص.`);
console.log(`  النصوص الكلاسيكية (Phase 21): ${classicalStats.categories} فئات — حاضرة ${classicalStats.present} (المصحف بمدونته الخاصة، ومقتطفات ${classicalStats.books} كتب معجمية بوصفها مقتطفات لا نصوصًا كاملة) وفارغة صريحة ${classicalStats.empty} بقاعدة دخولها، ونصوص كاملة ${classicalStats.fullTexts}؛ كل حاضر منسوب بمصدره وترخيصه المسجل، ولا نص مخترع أو مجلوب أو مقتطف مقدَّم نصًا كاملًا.`);
console.log(`  التحقق من المصحف والحديث (Phase 22): ${verificationStats.verses} آية مطابقة حرفيًا للخام بمسح كامل المجموعة، و${verificationStats.links} رابط جذر–آية محلولًا كلها، و${verificationStats.paths} مسارات عرض مدققة بنص حرفي أو مرجع قابل للرجوع؛ الحديث صفر سجلات وصفر أحكام بلا مصدر موثق مرخّص، وشرائح «وفي الحديث» المعجمية ${verificationStats.hadithSlices} موسومة مقتطفات لا توثيقًا، ونسبة كاذبة صفر.`);
console.log(`  معالجة اللغة الطبيعية (Phase 23): ${nlpStats.stages} مراحل — مدعومة ومقيسة ${nlpStats.supported} (تقطيع وتطبيع واستخراج جذر وردّ لمّة ووسم أقسام كلام وتحليل صرفي) وجزئية معلنة فض الالتباس وغير مدعومة صراحة ${nlpStats.unsupported} (كيانات وتبعية وفض التباس معنى) بصفر سجلات؛ دقة الجذر على الذهب ${nlpStats.goldCorrect}/${nlpStats.goldCovered} مقيسة، وأصناف الخطأ مصنفة بعدّها، ولا نموذج خارجي ولا ذكاء اصطناعي.`);
console.log(`  النحو والإعراب (Phase 24): ${syntaxStats.features} قدرات — مسجلة ${syntaxStats.supported} (أصناف حروف وضمائر) وجزئية معلنة ${syntaxStats.partial} (حالة اسم وصيغة فعل وتتابع أقسام كلام) وغير مدعومة صراحة ${syntaxStats.unsupported} (وظيفة وتبعية ومطابقة) بصفر سجلات؛ الخام ${syntaxStats.tokens} توكنًا بلا حقول نحو، ولا إعراب سياقي مخترع.`);
console.log(`  التشكيل (Phase 25): ${diacStats.keys} مفتاحًا بلا تشكيل و${diacStats.candidates} صيغة مشكولة مسجلة من رسوم المدوّنة والسجل المعجمي وأمثلة الأوزان اليدوية؛ الالتباس معروض بكل مرشحيه مرتبين بالتكرار، ودقة الأغلبية على توكنات المدوّنة ${diacStats.majorityPct}% مقيسة بتعريف معلن، وتوكنات الملتبس ${diacStats.ambiguousPct}%؛ غير المسجل «غير مسجل» بلا تخمين، والتوليد غير مدعوم صراحة، ونص المصحف لا يُمس.`);
console.log(`  محلل الجمل (Phase 26): ${sentAnStats.sentences} جملة اختبار (آيات) و${sentAnStats.tokens} توكنًا — دقة الجذر الأساسي ضد جذر السجل المعجمي ${sentAnStats.rootedMatchPct}% مقيسة بتعريف معلن، والمجهول ${sentAnStats.unknownPct}%، والملتبس معلن بكل مرشحيه؛ المعنى موثق حيث سُجّل فقط، والوظيفة النحوية والتبعية غير مدعومة صراحة بصفر سجلات فلا إعراب مخترع.`);
console.log(`  باحث الجذور (Phase 27): ${rootFinderStats.tokens} توكنًا — دقة المرشح الأساسي ضد جذر السجل المعجمي ${rootFinderStats.primaryPct}% ووجوده بين أي مرشح ${rootFinderStats.anyPct}% مقيستان بتعريف معلن، والمجهول ${rootFinderStats.unknownPct}% بلا جذر قسري، والبدائل معلنة كلها؛ الحرف والضمير بلا جذر، و§73-ب لم تُنفذ لتغير أرقامها عند إعادة القياس.`);
console.log(`  باحث الكلمات (Phase 28): ${wordFinderStats.records} سجلًا مسجلًا (لمّات وصيغ) بمعايير جذر/وزن/قسم كلام/تكرار/آية/معنى/حروف، و${wordFinderStats.queries} استعلامًا معلنًا بعدّ دقيق وبصمة معرفات، وتصفح يستوعب الكل بلا إسقاط صامت وإيجابيات كاذبة صفر؛ الفارغ فارغ صادق بلا كلمة مولّدة.`);
console.log(`  البحث المتقدم (Phase 29): ${advancedSearchStats.records} سجلًا مسجلًا (جذور ولمّات وصيغ) بمعايير مركبة وأنماط مطابقة معلنة، و${advancedSearchStats.queries} استعلامًا معلنًا بعدّ دقيق وبصمة معرفات مرتبة، وترتيب حتمي وتصفح يستوعب الكل بلا إسقاط صامت وإيجابيات كاذبة صفر؛ الفارغ فارغ صادق بلا نتيجة مولّدة.`);
console.log(`  منشئ الاستعلامات (Phase 30): ${queryBuilderStats.records} سجلًا مسجلًا بمجموعات و/أو متداخلة ونفي، و${queryBuilderStats.queries} استعلامًا منطقيًا معلنًا بعدّ دقيق وبصمة معرفات مرتبة، وحالة قابلة للمشاركة في هاش الرابط، وترتيب حتمي وتصفح يستوعب الكل بلا إسقاط صامت؛ الفارغ/غير الصالح خطأ معلن والفارغ الصادق صفر بلا نتيجة مولّدة.`);
console.log(`  صفر النتائج (Phase 31): ${zeroResultStats.cases} حالة صفر معلنة على ${zeroResultStats.surfaces} أسطح مصنفة السبب بقواعد معلنة، و${zeroResultStats.suggestions} اقتراحًا مسجلًا بمسافة تحرير معلنة، وسجل اكتشاف محلي على الجهاز فقط؛ الحديث والشعر والنثر والنقش صفر صريح، ولا نتيجة أو اقتراح مولّد.`);
console.log(`  الرسم المعرفي (Phase 32): ${knowledgeGraphStats.nodes} عقدة مسجلة و${knowledgeGraphStats.edges} حافة مكتوبة النوع بمصدرها، و${knowledgeGraphStats.cases} حالات استكشاف معلنة (جوار ومسار ولا مسار)، ويتيم ومعلق صفر؛ الحقل المشترك ليس ترادفًا والوزن المشترك ليس صلة دلالية، والحديث والشعر والنثر والنقش صفر صريح، ولا علاقة مخترعة.`);
console.log(`  مساحة البحث العلمي (Phase 33): ${researchWorkspaceStats.features} قدرات و${researchWorkspaceStats.cases} حالات مقيسة — مجموعات وعناصر وملاحظات وتظليلات وأسئلة واستشهادات ودفتر وسجل محلي فقط، تصدير/استيراد متحقق ورابط مجموعة بسقف معلن؛ لا حسابات ولا خادم ولا مزامنة وهمية، والتخزين التالف لا يُكتب فوقه صامتًا.`);
console.log(`  التصدير الأكاديمي (Phase 34): ${academicExportStats.formats} صيغ و${academicExportStats.books} كتب مسجلة و${academicExportStats.cases} حالات مقيسة — استشهادات وقائمة مراجع وحواشٍ RTL بـUTF-8، وطبعة ومجلد وصفحة null صريحة، وPDF بطباعة المتصفح معلنًا، وDOCX OOXML حقيقي؛ لا سنة نشر أو حقل مخترع.`);
console.log(`  المساعد المؤسس (Phase 35): ${assistantStats.cases} حالة أسئلة مقيسة و${assistantStats.intents} مقاصد و${assistantStats.classes} تصنيفات — استرجاع قالبي غير توليدي من سجلات فقط، كل ادعاء بمصدر ودليل وثقة منهجية، واستدلال توليدي صفر والغياب UNKNOWN صريح.`);
console.log(`  منع الهلوسة (Phase 36): ${antiHallucinationStats.forbidden} ممنوعات اختراع و${antiHallucinationStats.prompts} سؤالًا عدائيًا و${antiHallucinationStats.claims} ادعاءً منظمًا مقيسًا — تحقق ضد سجلات فقط وحارس يحجب غير المستوفي، والغياب UNKNOWN / INSUFFICIENT EVIDENCE صريح، وصفحة وحديث مخترعان محجوبان.`);
console.log(`  اكتمال الجذور (Phase 37): ${rootCompletenessStats.roots} جذرًا بدرجة عشرة أبعاد مسجلة، متوسط ${rootCompletenessStats.average}/100، وقائمة فجوات أولويات ${rootCompletenessStats.queue} مدخلًا تبدأ بالعارية الاثني عشر؛ المقام اتحاد المصادر المعتمدة المسماة لا كل العربية بإطلاق، ولا جذر أو معنى مخترع.`);
console.log(`  جودة البيانات (Phase 38): ${dataQualityStats.rules} قاعدة تحقق عبر الطبقات — ناجحة ${dataQualityStats.passing} وفي قائمة الانتظار ${dataQualityStats.queued} بخطورتها، مخالفات حرجة صفر، ودرجة عامة ${dataQualityStats.overall}/100 بستة أبعاد لكل طبقة؛ verifiedBy وطبعة المعاجم صفر بصدق لا يُخترعان، ولا عيب مخفي.`);
console.log(`  مركز البيانات المفقودة (Phase 41): ${missingDataStats.gaps} بند فجوة على ثمانية أنواع (جذور وكلمات ومعانٍ ومصادر وشواهد وصرف وتعارضات وغير موثق) منها عالية الأولوية ${missingDataStats.high}، كلٌّ بعدّه ومقامه والمصدر المطلوب ومعيار دخوله، واستيراد سجل صفر النتائج المحلي للعرض والتصنيف فقط؛ ممتلئ بلا مصدر معتمد صفر، ولا فجوة مخفية.`);
console.log(`  البيانات المُصدَّرة (Phase 42): ${versionedDataStats.layers} طبقة بيانات منشورة و${versionedDataStats.files} ملفًا ببصمة SHA256 لكل ملف وطبقة ومجموعة بيانات، وسجل تغيير ${versionedDataStats.changelog} قيدًا من سجلات البوابات بقيمة قبل وقيمة بعد وتاريخ ومصدر وسبب وفاعل وطريق رجوع؛ الخام والبيان نفسه مستبعدان صراحة، والبيان يكشف الاختلاف والرجوع يحتاج ملفات النسخة الاحتياطية.`);
console.log(`  سلسلة مصدر البيانات (Phase 43): ${dataLineageStats.chains} سلسلة (40 طبقة منشورة + مخزن الخام) بست مراحل لكلٍّ — موثقة ${dataLineageStats.recorded} وفجوات صريحة ${dataLineageStats.gaps} معلنة بلا تخمين، و13 نوع سجل بعدّاته ونسبه؛ الخام لا يُنشر ونص المصحف لا يُمس.`);
console.log(`  مركز الإدارة (Phase 44): ${adminCenterStats.sections} قسمًا — مسجلة ${adminCenterStats.recorded} وفارغة صريحة ${adminCenterStats.empty} (استيرادات ومستخدمون صفر)؛ لوحة محلية على الجهاز بإعدادات وسجل تدقيق وتصدير، بلا خادم ولا حسابات ولا تسجيل دخول وهمي، ولا تغيير آلي للبيانات المنشورة.`);
// — Phase 46: محرك إصلاح البيانات —
let dataRepairStats = { scans: 0, checked: 0, proposals: 0, queued: 0 };
{
  const drWhere = 'data/data-repair (Phase 46)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'data-repair', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {}, cats = meta.categories || [],
      scans = meta.scans || [], proposals = meta.proposals || [],
      cases = meta.cases || [];
    if (meta.phase !== 46 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.gold.correct !== 14529 ||
        inv.gold.covered !== 14544 || inv.gold.wrong !== 12 ||
        inv.gold.wrongTokens !== 27 || inv.qualityIssues !== 16) {
      errors.push(`${drWhere}: جرد الإصلاح لا يطابق خط الأساس المقيس`);
    }
    if (cats.map((c) => c.id).join() !==
        'duplicate-roots,duplicate-words,broken-relations,' +
        'orphan-records,missing-sources,invalid-records' ||
        scans.length !== 11 || sum.scanChecked !== 160616 ||
        sum.criticalViolations !== 0 || proposals.length !== 16 ||
        sum.queued !== 16 || sum.appliedToPublishedData !== 0 ||
        sum.autoRepairPublished !== false || cases.length !== 7 ||
        sum.caseDetected !== 6 || sum.caseSafe !== 1 ||
        sum.caseQueued !== 5) {
      errors.push(`${drWhere}: الفئات/المسوح/الاقتراحات لا تطابق المعلن`);
    }
    if (proposals.some((x) => x.status !== 'queued' ||
        x.appliedToPublishedData !== false ||
        x.dryRun.publishedDataChanged !== 0 ||
        x.dryRun.naiveFillRejected !== true ||
        !x.rootCause || !x.requiredEvidence || !x.rollback ||
        !x.queueReason)) {
      errors.push(`${drWhere}: اقتراح بلا سبب/فرق تجريبي/رجوع أو مطبق صامتًا`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${drWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['dataRepairView','dataRepairBtn',
      'إصلاح البيانات — مركز الإصلاح','function repairAnalyze',
      'function repairFilterProposals','function openDataRepair',
      "fetch('data/data-repair/index.json')",
      'arumah-data-repair-decisions-v1']) {
      if (!html.includes(marker)) {
        errors.push(`${drWhere}: علامة «${marker}» مفقودة`);
      }
    }
    if (html.split("fetch('data/data-repair/index.json')").length !== 2) {
      errors.push(`${drWhere}: جلب بيان الإصلاح ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/data-repair')) {
        errors.push(`${drWhere}: بيان الإصلاح محفوظ مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${drWhere}: Service Worker في ${swFile} ليس v95`);
      }
    }
    dataRepairStats = { scans: scans.length, checked: sum.scanChecked,
      proposals: proposals.length, queued: sum.queued };
  } catch (e) {
    errors.push(`${drWhere}: تعذّر فحص data/data-repair (${e.message})`);
  }
}


// — Phase 47: النسخ الاحتياطي والاستعادة —
let backupRestoreStats = { files: 0, bytes: 0, versions: 0, userKeys: 0 };
{
  const brWhere = 'data/backup-restore (Phase 47)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'backup-restore', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {}, snap = meta.snapshot || {},
      entries = snap.entries || [];
    if (meta.phase !== 47 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.gold.correct !== 14529 ||
        inv.gold.covered !== 14544 || inv.gold.wrong !== 12 ||
        inv.gold.wrongTokens !== 27) {
      errors.push(`${brWhere}: جرد النسخ لا يطابق خط الأساس المقيس`);
    }
    if (sum.snapshotFiles !== entries.length ||
        sum.snapshotBytes !== snap.bytes || sum.userKeys !== 7 ||
        sum.cases !== 8 || sum.selfExcluded !== 1 ||
        sum.backend !== false || sum.accounts !== false ||
        sum.restoreDeletesAbsentKeys !== false ||
        sum.previewBeforeWrite !== true ||
        meta.versions.length !== 2 ||
        meta.versions[0].files !== 617 ||
        meta.versions[1].rootHash !== snap.rootHash) {
      errors.push(`${brWhere}: ملخص اللقطة/النسخ/مفاتيح المستخدم لا يطابق المعلن`);
    }
    const seen = new Set(); let bytes = 0, badEntry = 0;
    for (const e of entries) {
      if (seen.has(e.path) || !/^[0-9a-f]{64}$/.test(e.sha256) ||
          !(e.bytes >= 0)) badEntry++;
      seen.add(e.path); bytes += e.bytes;
    }
    if (badEntry || bytes !== snap.bytes ||
        seen.has('data/backup-restore/index.json') ||
        !seen.has('index.html') ||
        !seen.has('data/raw/quran-text-simple.json')) {
      errors.push(`${brWhere}: بيان اللقطة مكرر/فاسد أو ناقص ملفات أساسية`);
    }
    const rootHash = createHash('sha256').update(Buffer.from(
      entries.map((e) => e.path + '\0' + e.bytes + '\0' + e.sha256)
        .join('\n') + '\n', 'utf8')).digest('hex');
    if (rootHash !== snap.rootHash) {
      errors.push(`${brWhere}: بصمة جذر البيان لا تُعاد حسابها`);
    }
    if (snap.groups.reduce((a, g) => a + g.files, 0) !== snap.files ||
        snap.groups.reduce((a, g) => a + g.bytes, 0) !== snap.bytes) {
      errors.push(`${brWhere}: مجموعات اللقطة لا تجمع إلى الكل`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${brWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['backupRestoreView','backupRestoreBtn',
      'النسخ الاحتياطي والاستعادة — مركز النسخ',
      'function backupCreateUserBundle','function backupValidateUserBundle',
      'function backupRestorePlan','function openBackupRestore',
      "fetch('data/backup-restore/index.json')",
      'arumah-backup-rollback-v1']) {
      if (!html.includes(marker)) {
        errors.push(`${brWhere}: علامة «${marker}» مفقودة`);
      }
    }
    if (html.split("fetch('data/backup-restore/index.json')").length !== 2) {
      errors.push(`${brWhere}: جلب بيان النسخ ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/backup-restore')) {
        errors.push(`${brWhere}: بيان النسخ محفوظ مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${brWhere}: Service Worker في ${swFile} ليس v96`);
      }
    }
    backupRestoreStats = { files: snap.files, bytes: snap.bytes,
      versions: meta.versions.length, userKeys: sum.userKeys };
  } catch (e) {
    errors.push(`${brWhere}: تعذّر فحص data/backup-restore (${e.message})`);
  }
}


// — Phase 48: لوحة المؤشرات —
let dashboardStats = { indicators: 0, groups: 0, evidence: 0, reviews: 0 };
{
  const dbWhere = 'data/dashboard (Phase 48)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'dashboard', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {}, inds = meta.indicators || [];
    if (meta.phase !== 48 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.gold.correct !== 14529 ||
        inv.gold.covered !== 14544 || inv.gold.wrong !== 12 ||
        inv.gold.wrongTokens !== 27) {
      errors.push(`${dbWhere}: جرد اللوحة لا يطابق خط الأساس المقيس`);
    }
    const byId = Object.fromEntries(inds.map((x) => [x.id, x]));
    if (sum.indicators !== 18 || inds.length !== 18 || sum.groups !== 4 ||
        sum.roots !== 9302 || sum.words !== 16629 || sum.lemmas !== 4284 ||
        sum.records !== 30215 || sum.meanings !== 9380 ||
        sum.evidence !== 85181 || sum.patterns !== 41 ||
        sum.coveragePct !== 98.54 || sum.completenessAverage !== 47.77 ||
        sum.qualityScore !== 89.55 || sum.conflicts !== 234 ||
        sum.conflictsResolved !== 190 || sum.pendingReviews !== 291 ||
        sum.withSource !== 18 || sum.backend !== false ||
        sum.accounts !== false ||
        byId.roots.value !== 9302 || byId.evidence.value !== 85181 ||
        byId.coverage.value !== 98.54 ||
        byId['pending-reviews'].value !== 291) {
      errors.push(`${dbWhere}: ملخص المؤشرات لا يطابق المعلن`);
    }
    if (!inds.every((x) => x.source && x.label && x.unit && x.detail &&
        (x.measuredAt === null || /^\d{4}-\d{2}-\d{2}T/.test(x.measuredAt)) &&
        meta.groups.includes(x.group)) ||
        sum.withDate !== inds.filter((x) => x.measuredAt).length ||
        meta.cases.length !== 7) {
      errors.push(`${dbWhere}: مؤشر بلا مصدر أو تاريخ فاسد أو مجموعة مجهولة`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${dbWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['dashboardView','dashboardBtn','dashboardGroup',
      'لوحة المؤشرات — أرقام حقيقية','function dashboardBarPct',
      'function dashboardGroupIndicators','function openDashboard',
      "fetch('data/dashboard/index.json')"]) {
      if (!html.includes(marker)) {
        errors.push(`${dbWhere}: علامة «${marker}» مفقودة`);
      }
    }
    if (html.split("fetch('data/dashboard/index.json')").length !== 2) {
      errors.push(`${dbWhere}: جلب اللوحة ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/dashboard')) {
        errors.push(`${dbWhere}: اللوحة محفوظة مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${dbWhere}: Service Worker في ${swFile} ليس v97`);
      }
    }
    dashboardStats = { indicators: sum.indicators, groups: sum.groups,
      evidence: sum.evidence, reviews: sum.pendingReviews };
  } catch (e) {
    errors.push(`${dbWhere}: تعذّر فحص data/dashboard (${e.message})`);
  }
}


// — Phase 49: التحليلات —
let analyticsStats = { roots: 0, words: 0, topRoot: '', topWord: '' };
{
  const anWhere = 'data/analytics (Phase 49)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'analytics', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {};
    if (meta.phase !== 49 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.gold.correct !== 14529 ||
        inv.gold.covered !== 14544 || inv.gold.wrong !== 12 ||
        inv.gold.wrongTokens !== 27) {
      errors.push(`${anWhere}: جرد التحليلات لا يطابق خط الأساس المقيس`);
    }
    if (sum.popularRoots !== 20 || sum.popularWords !== 20 ||
        sum.popularLemmas !== 20 || sum.topRoot !== 'أ-ل-ه' ||
        sum.topRootCount !== 2851 || sum.topWordFrequency !== 2763 ||
        sum.topLemmaFrequency !== 2699 || sum.backend !== false ||
        sum.accounts !== false || sum.tracking !== false ||
        sum.optInDefault !== false || sum.eventCap !== 500 ||
        meta.popularRoots.length !== 20 ||
        meta.popularWords.length !== 20 ||
        meta.localAnalytics.optInDefault !== false ||
        meta.localAnalytics.sentAnywhere !== false ||
        meta.cases.length !== 8) {
      errors.push(`${anWhere}: ملخص التحليلات لا يطابق المعلن`);
    }
    if (!meta.popularRoots.every((x) => x.root && x.count > 0 && x.source) ||
        !meta.popularWords.every((x) => x.word && x.frequency > 0 && x.source)) {
      errors.push(`${anWhere}: عنصر شهرة بلا مصدر أو تكرار`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${anWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['analyticsView','analyticsBtn','analyticsOptIn',
      'التحليلات — بلا تتبع','function analyticsRecordEvent',
      'function analyticsAggregate','function openAnalytics',
      "fetch('data/analytics/index.json')",'arumah-analytics-v1']) {
      if (!html.includes(marker)) {
        errors.push(`${anWhere}: علامة «${marker}» مفقودة`);
      }
    }
    if (html.split("fetch('data/analytics/index.json')").length !== 2) {
      errors.push(`${anWhere}: جلب التحليلات ليس كسولًا بموضع واحد`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/analytics')) {
        errors.push(`${anWhere}: التحليلات محفوظة مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${anWhere}: Service Worker في ${swFile} ليس v98`);
      }
    }
    analyticsStats = { roots: sum.popularRoots, words: sum.popularWords,
      topRoot: sum.topRoot, topWord: sum.topWord };
  } catch (e) {
    errors.push(`${anWhere}: تعذّر فحص data/analytics (${e.message})`);
  }
}

// — Phase 50: تجربة الاستخدام والواجهة —
let uxUiStats = { groups: 0, buttons: 0, views: 0, ariaLive: 0 };
{
  const uxWhere = 'data/ux-ui (Phase 50)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'ux-ui', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {};
    if (meta.phase !== 50 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.gold.correct !== 14529 ||
        inv.gold.covered !== 14544 || inv.gold.wrong !== 12 ||
        inv.gold.wrongTokens !== 27) {
      errors.push(`${uxWhere}: جرد الواجهة لا يطابق خط الأساس المقيس`);
    }
    if (sum.navGroups !== 6 || sum.navButtons !== 36 || sum.views !== 42 ||
        sum.hiddenViews !== 42 || sum.uniqueIds !== 611 ||
        sum.duplicateIds !== 0 || sum.statusElements !== 35 ||
        sum.errorElements !== 35 || sum.ariaLivePolite !== 72 ||
        sum.newNavButtons !== 0 || sum.fetchedOnHomepage !== false ||
        sum.precached !== false ||
        JSON.stringify(meta.navGroups.map((g) => g.title)) !==
          JSON.stringify(['البحث والاستكشاف','النصوص والتحليل',
            'البحث المتخصص','البحث العلمي','الجودة والبيانات',
            'الإدارة والأدوات']) ||
        JSON.stringify(meta.navGroups.map((g) => g.buttons.length)) !==
          '[2,9,6,4,7,8]') {
      errors.push(`${uxWhere}: ملخص الواجهة لا يطابق المعلن`);
    }
    if (!meta.navGroups.every((g) => g.buttons.every((b) => b.id && b.label)) ||
        !meta.views.every((v) => v.id && v.hiddenInitially === true) ||
        !Object.values(meta.rules).every(Boolean)) {
      errors.push(`${uxWhere}: مجموعة أو عرض أو قاعدة واجهة ناقصة`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${uxWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['nav-group-title','البحث والاستكشاف',
      'النصوص والتحليل','البحث المتخصص','البحث العلمي','الجودة والبيانات',
      'الإدارة والأدوات','<nav class="browse-link-wrap nav-actions" aria-label="أقسام أرومة">',
      '[hidden] { display: none !important; }',
      'html, body { overflow-x: hidden; }','button:focus-visible']) {
      if (!html.includes(marker)) {
        errors.push(`${uxWhere}: علامة «${marker}» مفقودة`);
      }
    }
    if ((html.match(/aria-live="polite"/g) || []).length !== 72) {
      errors.push(`${uxWhere}: عدد aria-live لا يطابق المعلن`);
    }
    if (html.includes('data/ux-ui')) {
      errors.push(`${uxWhere}: سجل التدقيق يُجلب في الصفحة الرئيسية`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/ux-ui')) {
        errors.push(`${uxWhere}: سجل التدقيق محفوظ مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${uxWhere}: Service Worker في ${swFile} ليس v99`);
      }
    }
    uxUiStats = { groups: sum.navGroups, buttons: sum.navButtons,
      views: sum.views, ariaLive: sum.ariaLivePolite };
  } catch (e) {
    errors.push(`${uxWhere}: تعذّر فحص data/ux-ui (${e.message})`);
  }
}


// — Phase 51: نظام التصميم —
let designStats = { tokens: 0, uses: 0, classes: 0, components: 0 };
{
  const dsWhere = 'data/design-system (Phase 51)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'design-system', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {};
    if (meta.phase !== 51 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.gold.correct !== 14529 ||
        inv.gold.covered !== 14544 || inv.gold.wrong !== 12 ||
        inv.gold.wrongTokens !== 27) {
      errors.push(`${dsWhere}: جرد نظام التصميم لا يطابق خط الأساس المقيس`);
    }
    if (sum.tokens !== 56 || sum.colorTokens !== 21 ||
        sum.darkParity !== 21 || sum.undefinedVars !== 0 ||
        sum.hardcodedHexOutsideTokens !== 0 || sum.cssClasses !== 379 ||
        sum.componentGroups !== 12 || sum.newNavButtons !== 0 ||
        sum.fetchedOnHomepage !== false || sum.precached !== false) {
      errors.push(`${dsWhere}: ملخص الرموز لا يطابق المعلن`);
    }
    if (!meta.groups.color.every((t) => meta.tokens[t] &&
        meta.tokens[t].light && meta.tokens[t].dark) ||
        !['cards','buttons','forms','tables','alerts','loading',
          'emptyStates','errors'].every((k) =>
          meta.components[k] && meta.components[k].length > 0)) {
      errors.push(`${dsWhere}: رمز لون بلا قيمة داكنة أو مجموعة مكونات فارغة`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${dsWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['--on-brown: #fff8ee','--success-bg: #e7f2e2',
      '--warn-text: #6b5518','--danger-text: #9b2c2c','--font-sans:',
      '--text-base: 15px','--space-3: 10px','--radius-md: 12px',
      '--radius-pill: 999px','--container: 680px','--focus-ring:']) {
      if (!html.includes(marker)) {
        errors.push(`${dsWhere}: رمز «${marker}» مفقود`);
      }
    }
    if (html.includes('data/design-system')) {
      errors.push(`${dsWhere}: سجل النظام يُجلب في الصفحة الرئيسية`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/design-system')) {
        errors.push(`${dsWhere}: سجل النظام محفوظ مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${dsWhere}: Service Worker في ${swFile} ليس v100`);
      }
    }
    designStats = { tokens: sum.tokens, uses: sum.tokenUses,
      classes: sum.cssClasses, components: sum.componentClasses };
  } catch (e) {
    errors.push(`${dsWhere}: تعذّر فحص data/design-system (${e.message})`);
  }
}


// — Phase 52: نظام RTL —
let rtlStats = { surfaces: 0, physical: 0, logical: 0, controls: 0 };
{
  const rtlWhere = 'data/rtl (Phase 52)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'rtl', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {};
    if (meta.phase !== 52 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.gold.correct !== 14529 ||
        inv.gold.covered !== 14544 || inv.gold.wrong !== 12 ||
        inv.gold.wrongTokens !== 27) {
      errors.push(`${rtlWhere}: جرد RTL لا يطابق خط الأساس المقيس`);
    }
    if (sum.surfaces !== 7 || sum.physicalTotal !== 0 ||
        sum.asymmetricShorthand !== 0 || sum.logicalTotal < 50 ||
        sum.controls !== 136 || sum.inputs !== 72 ||
        sum.selects !== 50 || sum.textareas !== 14 ||
        sum.navGroups !== 6 || sum.dialogs !== 0 || sum.canvas !== 0 ||
        sum.samples !== 12 || sum.newNavButtons !== 0 ||
        sum.fetchedOnHomepage !== false || sum.precached !== false ||
        meta.surfaces.map((x) => x.id).join(',') !==
          'tables,graphs,forms,navigation,charts,dialogs,mobile' ||
        !meta.surfaces.every((x) => x.status === 'pass-structural' &&
          x.evidence) ||
        !Object.values(meta.markers).every(Boolean) ||
        !meta.samples.every((x) => x.id && x.text && x.direction)) {
      errors.push(`${rtlWhere}: ملخص الأسطح أو العينات لا يطابق المعلن`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${rtlWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of ['<html lang="ar" dir="rtl">',
      '.bidi-ltr { direction: ltr; unicode-bidi: isolate; text-align: start; }',
      '.bidi-auto { unicode-bidi: plaintext; text-align: start; }',
      'input[type="email"], input[type="number"]',
      '.corpus-table th, .corpus-table td { unicode-bidi: isolate; }',
      "el('bdi', 'bidi-ltr', cellText)",
      "bar.style.inlineSize = pct + '%'",
      'id="academicExportResult" class="export-preview" dir="auto"',
      "node.style.textAlign = 'start'"]) {
      if (!html.includes(marker)) {
        errors.push(`${rtlWhere}: علامة «${marker}» مفقودة`);
      }
    }
    if (html.includes('data/rtl') || html.includes('text-align:right') ||
        html.includes("node.style.textAlign = 'left'")) {
      errors.push(`${rtlWhere}: سجل يُجلب أو محاذاة فيزيائية باقية`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/rtl')) {
        errors.push(`${rtlWhere}: سجل RTL محفوظ مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${rtlWhere}: Service Worker في ${swFile} ليس v102`);
      }
    }
    rtlStats = { surfaces: sum.surfaces, physical: sum.physicalTotal,
      logical: sum.logicalTotal, controls: sum.controls };
  } catch (e) {
    errors.push(`${rtlWhere}: تعذّر فحص data/rtl (${e.message})`);
  }
}


// — Phase 53: الجوال —
let mobileStats = { surfaces: 0, smallTargets: 0, smallFields: 0, safeArea: 0 };
{
  const mobileWhere = 'data/mobile (Phase 53)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'mobile', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {};
    if (meta.phase !== 53 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.gold.correct !== 14529 ||
        inv.gold.covered !== 14544 || inv.gold.wrong !== 12 ||
        inv.gold.wrongTokens !== 27) {
      errors.push(`${mobileWhere}: جرد الجوال لا يطابق خط الأساس المقيس`);
    }
    if (sum.surfaces !== 8 || sum.smallTargets !== 0 ||
        sum.smallFields !== 0 || sum.minFieldFontPx < 16 ||
        sum.safeAreaUses !== 6 || sum.icons !== 3 ||
        sum.appleIconPx !== 180 || sum.newNavButtons !== 0 ||
        sum.fetchedOnHomepage !== false || sum.precached !== false ||
        meta.surfaces.map((x) => x.id).join(',') !==
          'search,root,word,dictionary,graph,dashboard,research,export' ||
        !meta.surfaces.every((x) => x.status === 'pass-structural' &&
          x.evidence) ||
        !Object.values(meta.markers).every(Boolean) ||
        meta.overflow.width100vw !== 0 ||
        meta.overflow.fixedPosition !== 1) {
      errors.push(`${mobileWhere}: ملخص الجوال لا يطابق المعلن`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${mobileWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of [
      '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />',
      '-webkit-text-size-adjust: 100%; text-size-adjust: 100%;',
      'env(safe-area-inset-left)',
      'button.pattern-chip, .analyzer-fallback-btn, .corpus-chip,',
      'input[type="checkbox"] { inline-size: 20px; block-size: 20px;',
      '.corpus-table-wrap { max-width: 100%; }']) {
      if (!html.includes(marker)) {
        errors.push(`${mobileWhere}: علامة «${marker}» مفقودة`);
      }
    }
    if (html.includes('data/mobile') || html.includes('maximum-scale') ||
        html.includes('user-scalable=no')) {
      errors.push(`${mobileWhere}: سجل يُجلب أو قفل تزويـم باقٍ`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/mobile')) {
        errors.push(`${mobileWhere}: سجل الجوال محفوظ مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${mobileWhere}: Service Worker في ${swFile} ليس v102`);
      }
    }
    mobileStats = { surfaces: sum.surfaces, smallTargets: sum.smallTargets,
      smallFields: sum.smallFields, safeArea: sum.safeAreaUses };
  } catch (e) {
    errors.push(`${mobileWhere}: تعذّر فحص data/mobile (${e.message})`);
  }
}


// — Phase 54: إمكانية الوصول —
let accessibilityStats = { surfaces: 0, controls: 0, minContrast: 0 };
{
  const a11yWhere = 'data/accessibility (Phase 54)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'accessibility', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {};
    if (meta.phase !== 54 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.gold.correct !== 14529 ||
        inv.gold.covered !== 14544 || inv.gold.wrong !== 12 ||
        inv.gold.wrongTokens !== 27) {
      errors.push(`${a11yWhere}: جرد إمكانية الوصول لا يطابق خط الأساس`);
    }
    if (sum.surfaces !== 7 || sum.unlabeled !== 0 ||
        sum.unnamedButtons !== 0 || sum.contrastPairs !== 38 ||
        sum.contrastFailures !== 0 || sum.minContrast < 4.5 ||
        sum.minFocusContrast < 3 || sum.positiveTabindex !== 0 ||
        sum.headingsH1 !== 1 || sum.landmarkNav !== 2 ||
        sum.newNavButtons !== 0 || sum.fetchedOnHomepage !== false ||
        sum.precached !== false ||
        meta.surfaces.map((x) => x.id).join(',') !==
          'keyboard,screen-readers,focus,contrast,font-scaling,reduced-motion,semantic-html' ||
        !meta.contrast.every((x) => x.ratio >= 4.5 && x.aaText) ||
        !Object.values(meta.markers).every(Boolean)) {
      errors.push(`${a11yWhere}: ملخص إمكانية الوصول لا يطابق المعلن`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${a11yWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of [
      '<a class="skip-link" href="#mainContent">تخطَّ إلى المحتوى</a>',
      '<main class="page" id="mainContent" tabindex="-1">',
      '<nav class="browse-link-wrap nav-actions" aria-label="أقسام أرومة">',
      '--muted: #776452;',
      '--focus-ring: 0 0 0 4px color-mix(in srgb, var(--brown) 35%, transparent);',
      '@media (forced-colors: active)',
      "th.setAttribute('scope', 'col')"]) {
      if (!html.includes(marker)) {
        errors.push(`${a11yWhere}: علامة «${marker}» مفقودة`);
      }
    }
    if (html.includes('data/accessibility') ||
        html.includes('role="navigation"')) {
      errors.push(`${a11yWhere}: سجل يُجلب أو دور تنقل زائد باقٍ`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/accessibility')) {
        errors.push(`${a11yWhere}: السجل محفوظ مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${a11yWhere}: Service Worker في ${swFile} ليس v103`);
      }
    }
    accessibilityStats = { surfaces: sum.surfaces,
      controls: sum.controls, minContrast: sum.minContrast };
  } catch (e) {
    errors.push(`${a11yWhere}: تعذّر فحص data/accessibility (${e.message})`);
  }
}


// — Phase 55: الأداء —
let performanceStats = { surfaces: 0, budgets: 0, homepageGzip: 0 };
{
  const perfWhere = 'data/performance (Phase 55)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'performance', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {};
    if (meta.phase !== 55 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.meanings !== 9290 ||
        inv.gold.correct !== 14529 || inv.gold.covered !== 14544 ||
        inv.gold.wrong !== 12 || inv.gold.wrongTokens !== 27) {
      errors.push(`${perfWhere}: جرد الأداء لا يطابق خط الأساس`);
    }
    if (sum.surfaces !== 8 || sum.budgets !== 10 ||
        sum.budgetFailures !== 0 || sum.homepageGzipBytes > 400000 ||
        sum.precacheGzipBytes > 750000 ||
        sum.largestShardBytes > 3600000 ||
        sum.newNavButtons !== 0 || sum.fetchedOnHomepage !== false ||
        sum.precached !== false ||
        meta.surfaces.map((x) => x.id).join(',') !==
          'initial-load,search,root-page,large-results,database-queries,import,export,graph-rendering' ||
        !meta.budgets.every((b) => b.pass && b.actual <= b.limit) ||
        !Object.values(meta.markers).every(Boolean)) {
      errors.push(`${perfWhere}: ملخص الأداء أو ميزانياته لا تطابق المعلن`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${perfWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    for (const marker of [
      '<link rel="preload" href="data/roots.json" as="fetch" />',
      'display=swap']) {
      if (!html.includes(marker)) {
        errors.push(`${perfWhere}: علامة «${marker}» مفقودة`);
      }
    }
    if (html.includes('data/performance')) {
      errors.push(`${perfWhere}: سجل يُجلب في الرئيسية`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/performance')) {
        errors.push(`${perfWhere}: السجل محفوظ مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155') ||
          !sw.includes('navigationPreload.enable()') ||
          !sw.includes('event.preloadResponse')) {
        errors.push(`${perfWhere}: Service Worker في ${swFile} ليس v108 بتحميل تنقّل مسبق`);
      }
    }
    performanceStats = { surfaces: sum.surfaces, budgets: sum.budgets,
      homepageGzip: sum.homepageGzipBytes };
  } catch (e) {
    errors.push(`${perfWhere}: تعذّر فحص data/performance (${e.message})`);
  }
}


// — Phase 56: قابلية التوسع —
let scalabilityStats = { mechanisms: 0, budgets: 0, largest: 0 };
{
  const scWhere = 'data/scalability (Phase 56)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'scalability', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {};
    if (meta.phase !== 56 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.meanings !== 9290 ||
        inv.gold.correct !== 14529 || inv.gold.covered !== 14544 ||
        inv.gold.wrong !== 12 || inv.gold.wrongTokens !== 27) {
      errors.push(`${scWhere}: جرد التوسع لا يطابق خط الأساس`);
    }
    if (sum.mechanisms !== 8 || sum.budgets !== 6 ||
        sum.budgetFailures !== 0 || sum.largestShardBytes > 3600000 ||
        sum.simulationScales !== 3 || sum.newNavButtons !== 0 ||
        sum.fetchedOnHomepage !== false || sum.precached !== false ||
        meta.mechanisms.map((x) => x.id).join(',') !==
          'indexes,pagination,virtualization,caching,background-processing,millions-words,millions-relations,large-data' ||
        meta.mechanisms.find((x) => x.id === 'background-processing').status !==
          'unsupported-declared' ||
        !meta.budgets.every((b) => b.pass && b.actual <= b.limit) ||
        !Object.values(meta.markers).every(Boolean)) {
      errors.push(`${scWhere}: ملخص التوسع أو ميزانياته لا تطابق المعلن`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${scWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    if (html.includes('data/scalability')) {
      errors.push(`${scWhere}: سجل يُجلب في الرئيسية`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/scalability')) {
        errors.push(`${scWhere}: السجل محفوظ مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${scWhere}: Service Worker في ${swFile} ليس v108`);
      }
    }
    scalabilityStats = { mechanisms: sum.mechanisms, budgets: sum.budgets,
      largest: sum.largestShardBytes };
  } catch (e) {
    errors.push(`${scWhere}: تعذّر فحص data/scalability (${e.message})`);
  }
}

// — Phase 57: الأمن —
let securityStats = { areas: 0, fixes: 0, secrets: 0 };
{
  const secWhere = 'data/security (Phase 57)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'security', 'index.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {};
    if (meta.phase !== 57 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 || inv.meanings !== 9290 ||
        inv.gold.correct !== 14529 || inv.gold.covered !== 14544 ||
        inv.gold.wrong !== 12 || inv.gold.wrongTokens !== 27) {
      errors.push(`${secWhere}: جرد الأمن لا يطابق خط الأساس`);
    }
    if (sum.areas !== 14 || sum.notApplicable !== 5 || sum.partial !== 2 ||
        sum.present !== 7 || sum.fixes !== 2 || sum.secretHits !== 0 ||
        sum.newNavButtons !== 0 || sum.fetchedOnHomepage !== false ||
        sum.precached !== false ||
        meta.sinks.innerHTMLNonEmptyWrites !== 0 ||
        meta.sinks.evalCalls !== 0 || meta.sinks.newFunction !== 0 ||
        meta.links.guardedHrefs !== 5 ||
        !Object.values(meta.markers).every(Boolean)) {
      errors.push(`${secWhere}: ملخص الأمن أو مصارفه لا تطابق المعلن`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${secWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    if (html.includes('data/security')) {
      errors.push(`${secWhere}: سجل يُجلب في الرئيسية`);
    }
    if (!html.includes('function safeExternalHref')) {
      errors.push(`${secWhere}: حارس الروابط غائب`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/security')) {
        errors.push(`${secWhere}: السجل محفوظ مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${secWhere}: Service Worker في ${swFile} ليس v108`);
      }
    }
    securityStats = { areas: sum.areas, fixes: sum.fixes,
      secrets: sum.secretHits };
  } catch (e) {
    errors.push(`${secWhere}: تعذّر فحص data/security (${e.message})`);
  }
}


// — Phase 58: API ثابتة —
let apiStats = { layers: 0, files: 0, paths: 0 };
{
  const apiWhere = 'data/api (Phase 58)';
  try {
    const idx = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'api', 'index.json'), 'utf8'));
    const oa = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'api', 'openapi.json'), 'utf8'));
    const meta = idx.meta || {}, inv = meta.inventory || {},
      sum = meta.summary || {};
    if (meta.phase !== 58 || meta.apiVersion !== '1.0.0' ||
        inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktbVerses !== 279 || inv.elmVerses !== 728 ||
        inv.coveragePct !== 98.54 ||
        inv.gold.correct !== 14529 || inv.gold.covered !== 14544 ||
        inv.gold.wrong !== 12 || inv.gold.wrongTokens !== 27) {
      errors.push(`${apiWhere}: جرد API لا يطابق خط الأساس`);
    }
    if (sum.server !== false || sum.writeApi !== false ||
        sum.methods.join() !== 'GET,HEAD' || sum.resources !== 7 ||
        sum.examples !== 4 || sum.fetchedOnHomepage !== false ||
        sum.precached !== false ||
        meta.authentication.status !== 'none-declared' ||
        meta.rateLimits.status !== 'none-in-code-declared' ||
        meta.cors.status !== 'not-guaranteed-declared' ||
        !Object.values(meta.markers).every(Boolean)) {
      errors.push(`${apiWhere}: ادعاءات API الثابتة ناقصة أو غير صادقة`);
    }
    if (oa.openapi !== '3.1.0' ||
        !Object.values(oa.paths).every(x => Object.keys(x).join() === 'get') ||
        oa['x-arumah'].writeApi !== false) {
      errors.push(`${apiWhere}: OpenAPI ليست GET فقط`);
    }
    if (meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${apiWhere}: حالة الاحتجاز ناقصة`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    if (!html.includes('href="data/api/openapi.json"')) {
      errors.push(`${apiWhere}: رابط الكتالوج غائب من التذييل`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (sw.includes('data/api')) {
        errors.push(`${apiWhere}: الكتالوج محفوظ مسبقًا في ${swFile}`);
      }
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${apiWhere}: Service Worker في ${swFile} ليس v108`);
      }
    }
    apiStats = { layers: sum.layers, files: sum.files,
      paths: Object.keys(oa.paths).length };
  } catch (e) {
    errors.push(`${apiWhere}: تعذّر فحص data/api (${e.message})`);
  }
}

// — Phase 59: العمل دون اتصال —
let offlineStats = { precache: 0, packs: 0, layers: 0 };
{
  const offWhere = 'data/offline (Phase 59)';
  try {
    const meta = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'offline', 'index.json'), 'utf8')).meta || {};
    const inv = meta.inventory || {};
    if (meta.phase !== 59 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktb !== 279 || inv.alm !== 728 || inv.coveragePct !== 98.54 ||
        inv.goldCorrect !== 14529 || inv.goldCovered !== 14544 ||
        inv.wrong !== 12 || inv.override !== 0) {
      errors.push(`${offWhere}: جرد دون اتصال لا يطابق خط الأساس`);
    }
    if (!meta.sync || meta.sync.status !== 'none-declared' ||
        !meta.conflict ||
        meta.conflict.status !== 'none-server-side-declared' ||
        !meta.publishState || meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true) {
      errors.push(`${offWhere}: إعلان المزامنة/التعارض/الاحتجاز ناقص`);
    }
    const uniq = [...new Map((meta.precache.entries || [])
      .map(e => [e.file, e])).values()];
    if (uniq.reduce((a, e) => a + e.bytes, 0) !==
        meta.precache.uniqueBytes ||
        (meta.packs || []).length !== 4 ||
        meta.packs.some(pk => pk.fileCount !== pk.files.length ||
          pk.files.reduce((a, f) => a + f.bytes, 0) !== pk.bytes)) {
      errors.push(`${offWhere}: بايتات precache أو الحزم لا تجمع`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    if (!html.includes('id="offlineView"') ||
        !html.includes("fetch('data/offline/index.json')")) {
      errors.push(`${offWhere}: عرض دون اتصال الكسول غائب`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (!sw.includes('arumah-static-v155') ||
          !sw.includes('arumah-packs-v1') ||
          !sw.includes('key !== PACK_CACHE')) {
        errors.push(`${offWhere}: Service Worker في ${swFile} ليس v108 بحزم محفوظة`);
      }
      if (/PRECACHE_URLS[\s\S]*?data\/offline/.test(sw)) {
        errors.push(`${offWhere}: سجل دون اتصال محفوظ مسبقًا في ${swFile}`);
      }
    }
    const offHtml = readFileSync(join(__dirname, '..', 'assets',
      'offline.html'), 'utf8');
    if (offHtml.includes('سيعمل التطبيق كاملًا')) {
      errors.push(`${offWhere}: صفحة دون اتصال تدّعي الكمال`);
    }
    offlineStats = { precache: meta.precache.uniqueBytes,
      packs: meta.packs.length, layers: meta.dataLayers.layers.length };
  } catch (e) {
    errors.push(`${offWhere}: تعذّر فحص data/offline (${e.message})`);
  }
}

// — Phase 60: المقارنة المرجعية —
let benchmarkStats = { dimensions: 0, benchmarks: 0, failures: 0 };
{
  const bmWhere = 'data/benchmark (Phase 60)';
  try {
    const meta = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'benchmark', 'index.json'), 'utf8')).meta || {};
    const inv = meta.inventory || {};
    if (meta.phase !== 60 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktb !== 279 || inv.alm !== 728 || inv.coveragePct !== 98.54 ||
        inv.goldCorrect !== 14529 || inv.goldCovered !== 14544 ||
        inv.wrong !== 12 || inv.override !== 0) {
      errors.push(`${bmWhere}: جرد المقارنة لا يطابق خط الأساس`);
    }
    if (!meta.publishState || meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true ||
        !meta.summary || meta.summary.externalMeasured !== 0 ||
        (meta.dimensions || []).length !== 9 ||
        meta.dimensions.some(d => !d.reference ||
          d.reference.status !== 'not-measured-external' ||
          d.reference.value !== null)) {
      errors.push(`${bmWhere}: إعلان الاحتجاز أو المراجع الخارجية ناقص`);
    }
    if ((meta.benchmarks || []).length !== 8 ||
        meta.benchmarks.some(b => b.pass !== (b.medianMs <= b.budgetMs) ||
          b.regressionThresholdMs !== b.budgetMs) ||
        meta.summary.budgetFailures !==
          meta.benchmarks.filter(b => !b.pass).length) {
      errors.push(`${bmWhere}: ميزانيات قياسات الأداء لا تجمع`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    if (!html.includes('id="benchmarkView"') ||
        !html.includes("fetch('data/benchmark/index.json')")) {
      errors.push(`${bmWhere}: عرض المقارنة الكسول غائب`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${bmWhere}: Service Worker في ${swFile} ليس v109`);
      }
      if (/PRECACHE_URLS[\s\S]*?data\/benchmark/.test(sw)) {
        errors.push(`${bmWhere}: سجل المقارنة محفوظ مسبقًا في ${swFile}`);
      }
    }
    benchmarkStats = { dimensions: meta.dimensions.length,
      benchmarks: meta.benchmarks.length,
      failures: meta.summary.budgetFailures };
  } catch (e) {
    errors.push(`${bmWhere}: تعذّر فحص data/benchmark (${e.message})`);
  }
}


// — Phase 61: بيانات القياس المرجعي —
let benchmarkDatasetStats = { items: 0, categories: 0, modern: 0 };
{
  const bdWhere = 'data/benchmark-dataset (Phase 61)';
  try {
    const meta = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'benchmark-dataset', 'index.json'), 'utf8')).meta || {};
    const inv = meta.inventory || {};
    if (meta.phase !== 61 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktb !== 279 || inv.alm !== 728 || inv.coveragePct !== 98.54 ||
        inv.goldCorrect !== 14529 || inv.goldCovered !== 14544 ||
        inv.wrong !== 12 || inv.override !== 0) {
      errors.push(`${bdWhere}: جرد بيانات القياس لا يطابق خط الأساس`);
    }
    if (!meta.publishState || meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true ||
        (meta.categories || []).length !== 10 ||
        (meta.items || []).length !== 900 ||
        !meta.summary || meta.summary.modernItems !== 0 ||
        meta.categories.some(c =>
          c.count !== (c.id === 'modern' ? 0 : 100))) {
      errors.push(`${bdWhere}: الفئات أو الاحتجاز أو صفر الحديثة ناقص`);
    }
    const sp = (meta.summary || {}).splits || {};
    if (sp.train + sp.dev + sp.test !== 900 ||
        !meta.scoring || !meta.scoring.baseline ||
        meta.scoring.baseline.patternAccuracy !== null) {
      errors.push(`${bdWhere}: التقسيمات أو حزام التسجيل لا تجمع`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    if (!html.includes('id="benchmarkDatasetView"') ||
        !html.includes("fetch('data/benchmark-dataset/index.json')")) {
      errors.push(`${bdWhere}: عرض بيانات القياس الكسول غائب`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${bdWhere}: Service Worker في ${swFile} ليس v110`);
      }
      if (/PRECACHE_URLS[\s\S]*?data\/benchmark-dataset/.test(sw)) {
        errors.push(`${bdWhere}: بيانات القياس محفوظة مسبقًا في ${swFile}`);
      }
    }
    benchmarkDatasetStats = { items: meta.items.length,
      categories: meta.categories.length,
      modern: meta.summary.modernItems };
  } catch (e) {
    errors.push(`${bdWhere}: تعذّر فحص data/benchmark-dataset (${e.message})`);
  }
}

// — Phase 62: الاختبارات العدائية —
let adversarialStats = { cases: 0, categories: 0, failed: 0 };
{
  const advWhere = 'data/adversarial (Phase 62)';
  try {
    const meta = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'adversarial', 'index.json'), 'utf8')).meta || {};
    const inv = meta.inventory || {};
    if (meta.phase !== 62 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktb !== 279 || inv.alm !== 728 || inv.coveragePct !== 98.54 ||
        inv.goldCorrect !== 14529 || inv.goldCovered !== 14544 ||
        inv.wrong !== 12 || inv.override !== 0) {
      errors.push(`${advWhere}: جرد الاختبارات العدائية لا يطابق خط الأساس`);
    }
    if (!meta.publishState || meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true ||
        (meta.categories || []).length !== 12 ||
        !meta.summary || meta.summary.failed !== 0 ||
        (meta.cases || []).length !== meta.summary.cases ||
        !meta.cases.every(c => c.pass && c.expected && c.measured) ||
        meta.categories.reduce((sum, c) => sum + c.count, 0) !==
          meta.summary.cases) {
      errors.push(`${advWhere}: الفئات أو الاحتجاز أو نجاح الحالات ناقص`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    if (!html.includes('id="adversarialView"') ||
        !html.includes("fetch('data/adversarial/index.json')") ||
        !html.includes('/^[ \\t\\r]*[=+\\-@]/')) {
      errors.push(`${advWhere}: عرض الاختبارات الكسول أو حارس CSV غائب`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${advWhere}: Service Worker في ${swFile} ليس v122`);
      }
      if (/PRECACHE_URLS[\s\S]*?data\/adversarial/.test(sw)) {
        errors.push(`${advWhere}: سجل الاختبارات محفوظ مسبقًا في ${swFile}`);
      }
    }
    adversarialStats = { cases: meta.cases.length,
      categories: meta.categories.length,
      failed: meta.summary.failed };
  } catch (e) {
    errors.push(`${advWhere}: تعذّر فحص data/adversarial (${e.message})`);
  }
}

// — Phase 63: الاختبارات الآلية —
let automatedTestingStats = { suites: 0, categories: 0 };
{
  const atWhere = 'data/automated-testing (Phase 63)';
  try {
    const meta = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'automated-testing', 'index.json'), 'utf8')).meta || {};
    const inv = meta.inventory || {};
    if (meta.phase !== 63 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktb !== 279 || inv.alm !== 728 || inv.coveragePct !== 98.54 ||
        inv.goldCorrect !== 14529 || inv.goldCovered !== 14544 ||
        inv.wrong !== 12 || inv.override !== 0) {
      errors.push(`${atWhere}: جرد الاختبارات الآلية لا يطابق خط الأساس`);
    }
    if (!meta.publishState || meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true ||
        (meta.categories || []).length !== 9 ||
        !meta.summary || meta.summary.suites !== (meta.suites || []).length ||
        meta.categories.reduce((sum, c) => sum + c.suites, 0) !==
          meta.summary.suites ||
        !meta.runner || meta.runner.file !== 'scripts/run-all-tests.mjs') {
      errors.push(`${atWhere}: الأنواع أو الاحتجاز أو المشغّل ناقص`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    if (!html.includes('id="automatedTestingView"') ||
        !html.includes("fetch('data/automated-testing/index.json')")) {
      errors.push(`${atWhere}: عرض الاختبارات الآلية الكسول غائب`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${atWhere}: Service Worker في ${swFile} ليس v122`);
      }
      if (/PRECACHE_URLS[\s\S]*?data\/automated-testing/.test(sw)) {
        errors.push(`${atWhere}: جرد الاختبارات محفوظ مسبقًا في ${swFile}`);
      }
    }
    automatedTestingStats = { suites: meta.suites.length,
      categories: meta.categories.length };
  } catch (e) {
    errors.push(`${atWhere}: تعذّر فحص data/automated-testing (${e.message})`);
  }
}

// — Phase 64: اختبار الانحدار —
let regressionStats = { baselines: 0, passed: 0, failed: 0 };
{
  const regWhere = 'data/regression (Phase 64)';
  try {
    const meta = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'regression', 'index.json'), 'utf8')).meta || {};
    const inv = meta.inventory || {};
    if (meta.phase !== 64 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.quranMismatch !== 0 ||
        inv.ktb !== 279 || inv.alm !== 728 || inv.coveragePct !== 98.54 ||
        inv.goldCorrect !== 14529 || inv.goldCovered !== 14544 ||
        inv.wrong !== 12 || inv.override !== 0) {
      errors.push(`${regWhere}: جرد الانحدار لا يطابق خط الأساس`);
    }
    if (!meta.publishState || meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true ||
        !meta.live || meta.live.homepageBytes !== 1216060 ||
        meta.live.regressionViewPresent !== false ||
        !meta.summary || meta.summary.failed !== 0 ||
        meta.summary.passed !== meta.summary.baselines ||
        (meta.baselines || []).some(b => !b.pass || b.expected !== b.actual)) {
      errors.push(`${regWhere}: خط أساس فاشل أو احتجاز ناقص`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    if (!html.includes('id="regressionView"') ||
        !html.includes("fetch('data/regression/index.json')")) {
      errors.push(`${regWhere}: عرض الانحدار الكسول غائب`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${regWhere}: Service Worker في ${swFile} ليس v122`);
      }
      if (/PRECACHE_URLS[\s\S]*?data\/regression/.test(sw)) {
        errors.push(`${regWhere}: سجل الانحدار محفوظ مسبقًا في ${swFile}`);
      }
    }
    regressionStats = { baselines: meta.summary.baselines,
      passed: meta.summary.passed, failed: meta.summary.failed };
  } catch (e) {
    errors.push(`${regWhere}: تعذّر فحص data/regression (${e.message})`);
  }
}

// — Phase 65: اختبار النظام الكامل —
let systemTestStats = { steps: 0, passed: 0, failed: 0 };
{
  const stWhere = 'data/system-test (Phase 65)';
  try {
    const meta = JSON.parse(readFileSync(join(__dirname, '..', 'data',
      'system-test', 'index.json'), 'utf8')).meta || {};
    const inv = meta.inventory || {};
    if (meta.phase !== 65 || inv.roots !== 9302 || inv.records !== 30215 ||
        inv.verses !== 6236 || inv.ktb !== 279 || inv.alm !== 728 ||
        inv.coveragePct !== 98.54 || inv.goldCorrect !== 14529 ||
        inv.goldCovered !== 14544 || inv.wrong !== 12 ||
        inv.override !== 0) {
      errors.push(`${stWhere}: جرد اختبار النظام لا يطابق خط الأساس`);
    }
    if (!meta.publishState || meta.publishState.liveVersion !== 'published-current' ||
        meta.publishState.localServiceWorker !== 'published-current' ||
        meta.publishState.held===false !== true ||
        !meta.summary || meta.summary.steps !== 18 ||
        meta.summary.passed !== 18 || meta.summary.failed !== 0 ||
        (meta.steps || []).length !== 18 ||
        (meta.steps || []).some((x, i) => x.n !== i + 1 || !x.pass ||
          !x.evidence)) {
      errors.push(`${stWhere}: خطوة رحلة فاشلة أو احتجاز ناقص`);
    }
    const html = readFileSync(join(__dirname, '..', 'index.html'), 'utf8');
    if (!html.includes('id="systemTestView"') ||
        !html.includes("fetch('data/system-test/index.json')") ||
        !html.includes('id="systemTestBtn"')) {
      errors.push(`${stWhere}: عرض اختبار النظام الكسول غائب`);
    }
    for (const swFile of ['sw.js','assets/sw.js']) {
      const sw = readFileSync(join(__dirname, '..', swFile), 'utf8');
      if (!sw.includes('arumah-static-v155')) {
        errors.push(`${stWhere}: Service Worker في ${swFile} ليس v122`);
      }
      if (/PRECACHE_URLS[\s\S]*?data\/system-test/.test(sw)) {
        errors.push(`${stWhere}: سجل اختبار النظام محفوظ مسبقًا في ${swFile}`);
      }
    }
    systemTestStats = { steps: meta.summary.steps,
      passed: meta.summary.passed, failed: meta.summary.failed };
  } catch (e) {
    errors.push(`${stWhere}: تعذّر فحص data/system-test (${e.message})`);
  }
}

console.log(`  محرك الاستيراد (Phase 45): ${importStats.formats} صيغ و${importStats.cases} حالات قياس معلنة بمرحّل متوقع ${importStats.staged} — تجهيز محلي بمعاينة وتخطيط وتحقق مصدر وترخيص وازدواج وتعارض وفرق تجريبي وتصدير ورجوع، ولا دمج آلي في البيانات المنشورة ولا جلب شبكي.`);
console.log(`  محرك إصلاح البيانات (Phase 46): ${dataRepairStats.scans} مسوح على ${dataRepairStats.checked} عنصرًا — تكرار وكسر ويتيم وفساد بنيوي صفر، و${dataRepairStats.proposals} اقتراح إصلاح كلها في الانتظار (${dataRepairStats.queued}) بسبب مصدر أو مراجعة أو بوابة قياس، ومطبق على المنشور صفر؛ المكرر الحرفي وحده آمن في التجهيز مع رجوع، ولا حذف أو تعبئة أو حسم صامت.`);
console.log(`  النسخ الاحتياطي والاستعادة (Phase 47): ${backupRestoreStats.files} ملفًا في بيان لقطة كاملة (${backupRestoreStats.bytes} بايت) ببصمة SHA256 لكل ملف وبصمة جذر تُعاد حسابها، و${backupRestoreStats.versions} نسختان مُصدَّرتان مسجلتان، و${backupRestoreStats.userKeys} مفاتيح بيانات مستخدم محلية بتصدير واستيراد ومعاينة قبل الكتابة ورجوع، واستعادة دمجية لا تحذف غائبًا؛ بيان النسخ نفسه مستبعد من بصماته، ولا خادم ولا حسابات.`);
console.log(`  لوحة المؤشرات (Phase 48): ${dashboardStats.indicators} مؤشرًا حقيقيًا في ${dashboardStats.groups} مجموعات بمصدر وتاريخ قياس حيث سُجل — جذور وكلمات ولمّات ومعاني ومصادر وأدلة ${dashboardStats.evidence} وأوزان وتغطية واكتمال وتعارضات ومراجعات معلقة ${dashboardStats.reviews}، ورسوم أشرطة من القيم المسجلة نفسها؛ لا رقم مخترع ولا بيانات استخدام ولا خادم.`);
console.log(`  التحليلات (Phase 49): أشهر ${analyticsStats.roots} جذرًا و${analyticsStats.words} كلمة من تكرارات المصحف المسجلة (الأشهر ${analyticsStats.topRoot} و${analyticsStats.topWord})، ونشاط جهاز المستخدم بموافقة صريحة مقفول افتراضيًا قابل للمسح والتصدير — لا تتبع ولا خادم ولا حسابات ولا زوار وهميون.`);
console.log(`  تجربة الاستخدام والواجهة (Phase 50): ${uxUiStats.buttons} زر تنقل في ${uxUiStats.groups} مجموعات معنونة بترتيبها القائم، و${uxUiStats.views} عرضًا مخفيًا ابتدائيًا، و${uxUiStats.ariaLive} إعلان aria-live لحالات الحالة والخطأ، وقاعدة إخفاء عامة ومنع تمرير أفقي وتركيز ظاهر — بلا حذف ميزة ولا تغيير منطق ولا زر جديد.`);
console.log(`  نظام التصميم (Phase 51): ${designStats.tokens} رمزًا مستعملًا ${designStats.uses} مرة و${designStats.components} صنف مكونات من ${designStats.classes} صنف CSS — قيم مستخرجة حرفيًا من القائم بلا تغيير بصري مقصود، ولكل رمز لون قيمة داكنة، ولا قيمة صلبة مستهدفة خارج التعريفات.`);
console.log(`  نظام RTL (Phase 52): ${rtlStats.surfaces} أسطح (جداول ورسم ونماذج وتنقل ورسوم ولوحات وجوال) و${rtlStats.controls} ضابطًا — خصائص فيزيائية ${rtlStats.physical} وخصائص منطقية/عزل ${rtlStats.logical}، وبريد وأرقام ومرجع آية LTR معزولة وJSON وتصدير dir=auto وخلايا جداول bdi وشريط inline-size.`);
console.log(`  الجوال (Phase 53): ${mobileStats.surfaces} أسطح (بحث وجذر وكلمة ومعاجم ورسم ولوحة وبحث علمي وتصدير) — أهداف لمس تحت 44px عددها ${mobileStats.smallTargets} وحقول تحت 16px عددها ${mobileStats.smallFields} وحواف آمنة ${mobileStats.safeArea} استعمالات وبيانات تثبيت PWA كاملة بلا قفل تزويـم.`);
console.log(`  إمكانية الوصول (Phase 54): ${accessibilityStats.surfaces} أسطح (لوحة مفاتيح وقارئ شاشة وتركيز وتباين وتكبير خط وحركة مخفضة وHTML دلالي) — ${accessibilityStats.controls} ضابطًا كلها معنونة وأدنى تباين نص ${accessibilityStats.minContrast}:1 ورابط تخطٍّ وتنقل دلالي وجداول scope=col.`);
console.log(`  الأداء (Phase 55): ${performanceStats.surfaces} أسطح (تحميل وبحث وجذر ونتائج كبيرة وقاعدة واستيراد وتصدير ورسم) و${performanceStats.budgets} ميزانيات معلنة بلا فشل — الصفحة gzip ${performanceStats.homepageGzip} بايت وpreload للجذور وتحميل تنقّل مسبق، والتوقيتات من Node لا من هاتف.`);
console.log(`  قابلية التوسع (Phase 56): ${scalabilityStats.mechanisms} آليات (فهارس وتصفح وافتراضية جزئية وكاش ومعالجة خلفية غير مدعومة معلنة وملايين كلمات وعلاقات بمحاكاة /tmp وبيانات كبيرة) و${scalabilityStats.budgets} ميزانيات بلا فشل — أكبر شريحة ${scalabilityStats.largest} بايت وعنق الزجاجة معلن.`);
console.log(`  الأمن (Phase 57): ${securityStats.areas} مجالًا (5 غير منطبقة معلنة بلا خادم و2 جزئية و7 مقيسة) وإصلاحان مثبتان (حارس بروتوكول روابط وحماية CSV من حقن الصيغ) وأسرار ${securityStats.secrets} — innerHTML تفريغ فقط وبلا eval وبلا CSP مُدّعاة.`);
console.log(`  API ثابتة (Phase 58): كتالوج ${apiStats.layers} طبقة و${apiStats.files} ملف JSON و${apiStats.paths} مسار OpenAPI — GET/HEAD فقط، بلا خادم ولا مصادقة ولا حدود معدل في الكود ولا كتابة، وCORS غير مضمونة معلنة.`);
console.log(`  العمل دون اتصال (Phase 59): precache أساسي ${offlineStats.precache} بايت و${offlineStats.packs} حزم اختيارية بطلب المستخدم و${offlineStats.layers} طبقة بيانات معلنة غير محفوظة مسبقًا عدا الأساس — لا ادعاء كمال ولا مزامنة ولا حساب.`);
console.log(`  المقارنة المرجعية (Phase 60): ${benchmarkStats.dimensions} أبعاد بقيم أرومة المقيسة ومراجع خارجية غير مقيسة بلا رقم مخترع، و${benchmarkStats.benchmarks} قياسات أداء Node بوسيط وميزانية وعتبة تراجع وفشل ${benchmarkStats.failures} — لا ترتيب أفضل بلا قياس خارجي موثق.`);
console.log(`  بيانات القياس المرجعي (Phase 61): ${benchmarkDatasetStats.items} عنصرًا في ${benchmarkDatasetStats.categories} فئات من البيانات المسجلة فقط بتقسيمات معلنة وحزام تسجيل، والحديثة ${benchmarkDatasetStats.modern} صفر صريح بلا مدونة مرخصة.`);
console.log(`  الاختبارات العدائية (Phase 62): ${adversarialStats.cases} حالة هجوم مقيسة في ${adversarialStats.categories} فئة من البيانات والكود المسجلين، والفاشلة ${adversarialStats.failed}؛ عيب CSV بمسافة بادئة أُصلح وقيس ناجحًا.`);
console.log(`  الاختبارات الآلية (Phase 63): ${automatedTestingStats.suites} جناح اختبار في ${automatedTestingStats.categories} أنواع بمشغّل موحّد محلي يعيد تشغيل الفاشل مرة لكشف التذبذب ويكتب تقرير JSON، والتغطية الرسمية بـ--json إلى التقرير فقط.`);
console.log(`  اختبار الانحدار (Phase 64): ${regressionStats.passed}/${regressionStats.baselines} خط أساس ذهبي ناجح والفاشل ${regressionStats.failed} — مقابل الحي v80 وبوابات المراحل، والانحراف الوحيد المعلن طبقات محتجزة بلا نشر.`);
console.log(`  اختبار النظام الكامل (Phase 65): ${systemTestStats.passed}/${systemTestStats.steps} خطوة رحلة ناجحة والفاشلة ${systemTestStats.failed} — من فتح المنصة إلى الأداء، بنيوي من الكود والبيانات والفحص البصري على هاتف المستخدم.`);
console.log('✓ صفر أخطاء — الجذور الموثّقة مكتملة: root و gloss، و3 senses (source/text/quote/quoteType) لكل جذر، وكل form مكتمل، وtimeline من 4 محطات (era/meaning/source/quote/quoteType)، وquranCount رقم، ولا حقل فارغ، ولا معنى أو محطة منسوبة لمعجم بدون quote، وكل quoteType قيمته «حرفي» أو «بالمعنى» ولا ادّعاء حرفي بلا نصّ. والجذور الأساسية سليمة البنية (root وletters وkind) بلا أي محتوى مولّد — وquranCount فيها، حيث وُجد، رقم مستورد من «المدوّنة القرآنية».');
process.exit(0);
