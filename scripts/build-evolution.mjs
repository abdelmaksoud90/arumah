// build-evolution.mjs — التطور الدلالي Phase 16
// (data/evolution/<حرف-الجذر-الأول>.json + index.json)
//
// طبقة تاريخية من البيانات المصدَّرة الموجودة فقط:
// - شاهد قرآني: ورود الجذر وآياته المربوطة من data/quran.json،
//   أو عدّ غير مربوط صريح حيث لا ربط (غ-ش-ي).
// - سجل معجمي: مقتطف كل كتاب من الكتب التسعة كما هو في
//   data/lexicons/. التأريخ فقط بوفاة المؤلف حيث يثبتها سجل
//   المصادر (المحكم 1066م، لسان العرب 711هـ/1311م، تاج
//   العروس 1790م)؛ الطبعة غير معروفة للجميع، وباقي الكتب
//   «غير مؤرخ في سجل المصادر» — لا قرن مخترع.
// - معنى موثق: ملخصات data/meanings/index.json (501 بالمعنى =
//   استعمال معجمي مثبت بملخصه واقتباسه؛ 6 تحريري = فرضية/
//   تحرير موسوم لا يُرقّى).
// - حس لمّة سياقي: 60 حسًا من Phase 15؛ ما له أول آية شاهد
//   استعمال قرآني، وما لا آية له سجل مشروع غير مؤرخ.
// - نواة دلالية: 40 إعادة بناء موسومة بطريقتها، لا شاهد
//   تاريخي مباشر ولا نسبة لمقاييس اللغة (غير موجود).
// - محطات يدوية: 40 كما هي؛ 39 مسودة = فرضية بفترة مقترحة
//   بلا مصدر، وواحدة باقتباس لسان العرب = إعادة بناء لأن
//   الاقتباس المتأخر لا يثبت وحده استعمال «قبل الإسلام».
// - حسس يدوية: 30 كما هي؛ واحدة باقتباس بالمعنى من لسان
//   العرب، و29 مسودة فرضية غير مؤرخة.
// تعدد الشواهد لا يُعرض كإثبات لاتجاه تغير دلالي؛ تقييم كل
// جذر يقول ذلك صراحة ما لم توجد محطات فرضية/إعادة بناء.
//
// التشغيل: node scripts/build-evolution.mjs
// يُستدعى بعد build-lexical + build-meanings + build-semantic.

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const dataDir = join(projectRoot, 'data');
const outDir = join(dataDir, 'evolution');

function readJson(path) { return JSON.parse(readFileSync(path, 'utf8')); }
function fail(msg) { console.error('خطأ: ' + msg); process.exit(1); }
function snippet(text, max) {
  const t = String(text || '');
  return { text: t.slice(0, max), truncated: t.length > max };
}

// بيانات الكتب من سجل المصادر Phase 5 فقط. death=null يعني
// أن السجل لا يثبت وفاة المؤلف، فلا تأريخ.
const BOOKS = {
  'المفردات في غريب القرآن للراغب الأصفهاني': {
    id: 'SRC-DICT-MUFRADAT', short: 'المفردات في غريب القرآن',
    author: 'الراغب الأصفهاني', death: null, deathBasis: null, sortYear: null,
  },
  'تاج العروس لمرتضى الزبيدي': {
    id: 'SRC-DICT-TAJ', short: 'تاج العروس',
    author: 'مرتضى الزبيدي', death: '1790م',
    deathBasis: 'وفاة المؤلف 1790م في شاهد §33 كما سجلها سجل المصادر',
    sortYear: 1790,
  },
  'لسان العرب لابن منظور': {
    id: 'SRC-DICT-LISAN', short: 'لسان العرب',
    author: 'محمد بن مكرم بن علي بن منظور الأنصاري',
    death: '711هـ/1311م',
    deathBasis: 'وفاة المؤلف 711هـ/1311م في صفحة المصادر كما سجلها سجل المصادر',
    sortYear: 1311,
  },
  'المحكم والمحيط الأعظم لابن سيده الأندلسي': {
    id: 'SRC-DICT-MUHKAM', short: 'المحكم والمحيط الأعظم',
    author: 'ابن سيده الأندلسي', death: '1066م',
    deathBasis: 'وفاة المؤلف 1066م في شاهد §33 كما سجلها سجل المصادر',
    sortYear: 1066,
  },
  'تاج اللغة وصِحاح العربية للجوهري': {
    id: 'SRC-DICT-SIHAH', short: 'تاج اللغة وصحاح العربية',
    author: 'الجوهري', death: null, deathBasis: null, sortYear: null,
  },
  'أساس البلاغة للزمخشري': {
    id: 'SRC-DICT-ASAS', short: 'أساس البلاغة',
    author: 'الزمخشري', death: null, deathBasis: null, sortYear: null,
  },
  'القاموس المحيط للفيروزآبادي': {
    id: 'SRC-DICT-QAMUS', short: 'القاموس المحيط',
    author: 'الفيروزآبادي', death: null, deathBasis: null, sortYear: null,
  },
  'كتاب العين للخليل بن أحمد الفراهيدي': {
    id: 'SRC-DICT-AYN', short: 'كتاب العين',
    author: 'الخليل بن أحمد الفراهيدي', death: null, deathBasis: null, sortYear: null,
  },
  'المعجم العربي الإنجليزي': {
    id: 'SRC-DICT-ENGLISH', short: 'المعجم العربي الإنجليزي',
    author: null, death: null, deathBasis: null, sortYear: null,
  },
};
const BOOK_ORDER = Object.keys(BOOKS);

function bookDating(book) {
  const meta = BOOKS[book];
  if (!meta) fail('كتاب غير معروف في سجل المصادر: ' + book);
  if (meta.death) {
    return {
      status: 'dated-by-author-death',
      label: 'سجل معجمي بحلول وفاة المؤلف ' + meta.death,
      basis: meta.deathBasis + '؛ طبعة النسخة الرقمية وتاريخها غير معروفين، فالتأريخ حدّ أقصى لتسجيل المدخل لا تاريخ نشأة المعنى',
      sortYear: meta.sortYear,
    };
  }
  return {
    status: 'undated',
    label: 'غير مؤرخ في سجل المصادر',
    basis: 'سجل المصادر لا يثبت وفاة المؤلف ولا طبعة النسخة الرقمية لهذا الكتاب، فلا يُنسب المدخل إلى قرن أو عصر',
    sortYear: null,
  };
}
function bookSource(book, url) {
  const meta = BOOKS[book];
  return {
    id: meta.id, name: meta.short, fullName: book,
    author: meta.author, death: meta.death, url: url || null,
  };
}

const roots = readJson(join(dataDir, 'roots.json'));
const quran = readJson(join(dataDir, 'quran.json'));
const meanings = loadMeaningsData().meanings || [];
const meaningByRoot = new Map(meanings.map((m) => [m.root, m]));

const lexByRoot = new Map();
for (const file of readdirSync(join(dataDir, 'lexicons'))
  .filter((f) => f.endsWith('.json') && f !== 'index.json').sort()) {
  for (const rec of readJson(join(dataDir, 'lexicons', file))) {
    lexByRoot.set(rec.root, rec.excerpts || []);
  }
}
const semanticByRoot = new Map();
for (const file of readdirSync(join(dataDir, 'semantic'))
  .filter((f) => f.endsWith('.json') && f !== 'index.json').sort()) {
  for (const rec of readJson(join(dataDir, 'semantic', file)).roots || []) {
    semanticByRoot.set(rec.root, rec);
  }
}

const ERA_ORDER = {
  'قبل الإسلام': 10,
  'العصر الوسيط': 35,
  'العصر الحديث': 60,
  'المعاصر': 70,
};

function entrySort(a, b) {
  if (a.periodOrder !== b.periodOrder) return a.periodOrder - b.periodOrder;
  const ay = a.dating.sortYear == null ? 9999 : a.dating.sortYear;
  const by = b.dating.sortYear == null ? 9999 : b.dating.sortYear;
  if (ay !== by) return ay - by;
  return a.id.localeCompare(b.id, 'ar');
}

const records = [];
const totals = {
  entries: 0, rootsWithEntries: 0, rootsWithoutEntries: 0,
  byClass: {}, byKind: {}, byPeriod: {}, byDating: {},
  quranAttestedRoots: 0, quranUnlinkedRoots: 0,
  dictionaryEntries: 0, dictionaryDated: 0, dictionaryUndated: 0,
  documentedMeanings: 0, editorialMeanings: 0,
  lemmaContextual: 0, lemmaUndated: 0, cores: 0,
  timelineStations: 0, draftStations: 0, reconstructionStations: 0,
  handSenses: 0, draftHandSenses: 0,
  rootsWithHypothesisTimeline: 0, rootsAttestedOnly: 0,
};
function bump(obj, key) { obj[key] = (obj[key] || 0) + 1; }

for (const root of roots) {
  const hyphen = (root.letters || []).join('-');
  const entries = [];

  // ——— شاهد قرآني ———
  const verseRefs = (quran.byRoot && quran.byRoot[hyphen]) || [];
  if (verseRefs.length) {
    const firstRef = verseRefs[0];
    const verseText = quran.verses[firstRef];
    if (!verseText) fail('آية مربوطة غير موجودة: ' + hyphen + ' ' + firstRef);
    const sn = snippet(verseText, 200);
    entries.push({
      id: 'evolution:' + hyphen + ':quran',
      kind: 'quran-attestation',
      claimClass: 'attested',
      periodLabel: 'النص القرآني',
      periodOrder: 20,
      title: 'استعمال قرآني مثبت',
      text: 'ورد الجذر في النص القرآني، وآياته المربوطة في بياناتنا ' +
        verseRefs.length + ' آية؛ أولها ' + firstRef + '.' +
        (typeof root.quranCount === 'number'
          ? ' الورود المسجل في المدوّنة ' + root.quranCount + ' مرة.'
          : ''),
      source: {
        id: 'SRC-QURAN-TEXT-SIMPLE + SRC-QURAN-CORPUS-DD',
        name: 'النص القرآني والمدوّنة القرآنية',
        author: null, death: null, url: null,
      },
      dating: {
        status: 'period-text',
        label: 'شاهد نصي قرآني',
        basis: 'الآية وربط الجذر مسجلان في data/quran.json؛ لا سنة أو قرن مضاف من خارج سجل المصادر',
        sortYear: null,
      },
      evidence: {
        snippet: sn.text, truncated: sn.truncated,
        quoteType: 'نص قرآني حرفي', verseRef: firstRef,
        note: 'أول آية مربوطة بالجذر في المدوّنة؛ الورود يثبت الاستعمال في هذا السياق، ولا يثبت وحده أصل المعنى أو اتجاه تغيره',
      },
      uncertainty: 'ربط الجذر بالآية من المدوّنة الصرفية؛ معنى كل موضع يحتاج قراءة سياقه',
      method: 'ربط byRoot المسجل + نص الآية الحرفي',
    });
    totals.quranAttestedRoots++;
  } else if (typeof root.quranCount === 'number' && root.quranCount > 0) {
    const forms = (root.quranWords || [])
      .map((w) => w.form + ' (' + w.count + ')').join('، ');
    entries.push({
      id: 'evolution:' + hyphen + ':quran-unlinked',
      kind: 'quran-occurrence-unlinked',
      claimClass: 'attested',
      periodLabel: 'النص القرآني — ورود غير مربوط بآية',
      periodOrder: 20,
      title: 'ورود قرآني مسجل بلا ربط آية',
      text: 'المدوّنة تسجل ورود الجذر ' + root.quranCount +
        ' مرة' + (forms ? ' بصيغ: ' + forms : '') +
        '، لكن آياته غير مربوطة في بياناتنا بعد.',
      source: {
        id: 'SRC-QURAN-CORPUS-DD', name: 'المدوّنة القرآنية',
        author: null, death: null, url: null,
      },
      dating: {
        status: 'period-text-unlinked',
        label: 'شاهد ورود قرآني غير مربوط',
        basis: 'العدد والصيغ مسجلة في data/roots.json؛ لا آية مربوطة في byRoot فلا يُعرض موضع غير مثبت',
        sortYear: null,
      },
      evidence: {
        snippet: forms, truncated: false,
        quoteType: 'صيغ مسجلة', verseRef: null,
        note: 'فجوة ربط معلنة، لا شاهد آية مخترع',
      },
      uncertainty: 'الموضع والسياق غير مربوطين بعد',
      method: 'عدّ المدوّنة المسجل كما هو',
    });
    totals.quranUnlinkedRoots++;
  }

  // ——— سجلات المعاجم ———
  const excerpts = lexByRoot.get(hyphen) || [];
  const excerptByBook = new Map();
  for (const ex of excerpts) {
    if (!BOOKS[ex.book]) fail('كتاب مقتطف غير معروف: ' + ex.book + ' في ' + hyphen);
    if (excerptByBook.has(ex.book)) {
      fail('مقتطفان لنفس الجذر والكتاب: ' + hyphen + ' / ' + ex.book);
    }
    excerptByBook.set(ex.book, ex);
  }
  for (const book of BOOK_ORDER) {
    const ex = excerptByBook.get(book);
    if (!ex) continue;
    const dating = bookDating(book);
    const sn = snippet(ex.text, 100);
    entries.push({
      id: 'evolution:' + hyphen + ':dictionary:' + BOOKS[book].id,
      kind: 'dictionary-attestation',
      claimClass: 'attested',
      periodLabel: dating.status === 'undated'
        ? 'سجل معجمي غير مؤرخ'
        : 'سجل معجمي بحلول ' + BOOKS[book].death,
      periodOrder: dating.status === 'undated' ? 90 : 30,
      title: 'مدخل مسجل في ' + BOOKS[book].short,
      text: 'للكتاب مدخل/مقتطف مسجل لهذا الجذر في بياناتنا. ' +
        'هذا يثبت التسجيل المعجمي في مصدره، ولا يثبت وحده أن المعنى نشأ في زمن المؤلف أو تغيّر بعده.',
      source: bookSource(book, ex.source),
      dating,
      evidence: {
        snippet: sn.text, truncated: sn.truncated,
        quoteType: 'مقتطف معجمي حرفي', verseRef: null,
        note: 'بداية المقتطف المسجل؛ النص الكامل المعروض في قسم «المعاجم»',
      },
      uncertainty: dating.status === 'undated'
        ? 'المؤلف/الوفاة والطبعة غير مثبتة في سجل المصادر لهذا الكتاب'
        : 'الطبعة والمجلد والصفحة غير مسجلة؛ المقتطف قد ينقل عن مصادر أقدم',
      method: 'مقتطف data/lexicons كما هو + تأريخ سجل المصادر',
    });
    totals.dictionaryEntries++;
    if (dating.status === 'undated') totals.dictionaryUndated++;
    else totals.dictionaryDated++;
  }

  // ——— معنى موثق / تحريري ———
  const meaning = meaningByRoot.get(hyphen);
  if (meaning) {
    const dating = bookDating(meaning.book);
    const editorial = meaning.summaryType !== 'quoted';
    const sn = snippet(meaning.quote, 160);
    entries.push({
      id: 'evolution:' + hyphen + ':documented-meaning',
      kind: editorial ? 'editorial-meaning' : 'documented-meaning',
      claimClass: editorial ? 'hypothesis' : 'attested',
      periodLabel: dating.status === 'undated'
        ? 'معنى مسجل غير مؤرخ'
        : 'معنى مسجل بحلول ' + BOOKS[meaning.book].death,
      periodOrder: dating.status === 'undated' ? 91 : 31,
      title: editorial ? 'ملخص تحريري للمعنى' : 'معنى موثق بملخص بالمعنى',
      text: meaning.summary,
      source: bookSource(meaning.book, meaning.source),
      dating,
      evidence: {
        snippet: sn.text, truncated: sn.truncated,
        quoteType: editorial ? 'اقتباس مرافق لملخص تحريري' : 'اقتباس معجمي مرافق',
        verseRef: null,
        note: editorial
          ? 'الملخص تحريري موسوم؛ الاقتباس المرافق لا يحوّله إلى نقل حرفي'
          : 'الملخص بالمعنى من الاقتباس المرافق، وليس لفظ المعجم نفسه',
      },
      uncertainty: editorial
        ? 'صياغة تحريرية لم تُراجَع كشاهد تاريخي مستقل'
        : 'الطبعة والمجلد والصفحة غير مسجلة',
      method: editorial
        ? 'ملخص تحريري مسجل في data/meanings/index.json'
        : 'ملخص بالمعنى من اقتباس الكتاب المسمى في data/meanings/index.json',
    });
    if (editorial) totals.editorialMeanings++;
    else totals.documentedMeanings++;
  }

  // ——— حسس دلالية: لمّات سياقية + نواة + حسس يدوية ———
  const semantic = semanticByRoot.get(hyphen);
  if (semantic && semantic.core) {
    const core = semantic.core;
    const coreBook = BOOKS[core.source] ? core.source : null;
    entries.push({
      id: 'evolution:' + hyphen + ':semantic-core',
      kind: 'semantic-core',
      claimClass: 'reconstruction',
      periodLabel: 'إعادة بناء دلالية غير مؤرخة',
      periodOrder: 92,
      title: 'نواة دلالية معاد بناؤها',
      text: core.text,
      source: coreBook
        ? bookSource(coreBook, core.sourceUrl)
        : {
          id: 'SRC-PROJECT-ORIGINAL', name: 'محتوى مشروع أرومة',
          author: null, death: null, url: null,
        },
      dating: {
        status: 'undated-reconstruction',
        label: 'غير مؤرخة كاستعمال تاريخي',
        basis: 'النواة مستخرجة/موجزة في طبقة Phase 15؛ تاريخ مصدر الملخص لا يجعل النواة شاهد استعمال في ذلك التاريخ',
        sortYear: null,
      },
      evidence: {
        snippet: core.evidenceSnippet || '', truncated: false,
        quoteType: core.status, verseRef: null,
        note: core.note || 'إعادة بناء موسومة بطريقتها',
      },
      uncertainty: 'ليست نصًا تاريخيًا مباشرًا ولا نسبة لمقاييس اللغة',
      method: core.status === 'extracted-from-summary'
        ? 'استخراج صياغة «أصل الجذر يدل على…» من ملخص موثق'
        : 'موجز مشروع للجذر الموثّق',
    });
    totals.cores++;
  }
  for (const sense of (semantic && semantic.senses) || []) {
    if (sense.level === 'lemma') {
      const firstVerse = sense.evidence && sense.evidence.firstVerse;
      const verseText = firstVerse ? quran.verses[firstVerse] : null;
      if (firstVerse && !verseText) {
        fail('أول آية لحس لمّة غير موجودة: ' + hyphen + ' ' + firstVerse);
      }
      const sn = verseText ? snippet(verseText, 180) : { text: sense.lemma, truncated: false };
      entries.push({
        id: 'evolution:' + hyphen + ':lemma-sense:' + sense.lemma,
        kind: firstVerse ? 'lemma-contextual-sense' : 'lemma-recorded-sense',
        claimClass: 'attested',
        periodLabel: firstVerse ? 'النص القرآني — حس سياقي' : 'حس لمّة مسجل غير مؤرخ',
        periodOrder: firstVerse ? 21 : 93,
        title: 'حس لمّة «' + sense.lemma + '»',
        text: sense.text,
        source: {
          id: sense.source,
          name: sense.source === 'SRC-PROJECT-ORIGINAL'
            ? 'محتوى مشروع أرومة'
            : 'المدوّنة القرآنية + محتوى مشروع أرومة',
          author: null, death: null, url: sense.sourceUrl || null,
        },
        dating: firstVerse
          ? {
            status: 'period-text',
            label: 'شاهد سياقي قرآني',
            basis: 'أول ورود مسجل لللمّة ' + firstVerse + ' في طبقة Phase 15',
            sortYear: null,
          }
          : {
            status: 'undated',
            label: 'غير مؤرخ',
            basis: 'معنى لمّة من صيغ الجذر الموثّق اليدوية بلا شاهد آية مسجل',
            sortYear: null,
          },
        evidence: {
          snippet: sn.text, truncated: sn.truncated,
          quoteType: firstVerse ? 'نص قرآني حرفي' : 'سجل مشروع',
          verseRef: firstVerse || null,
          note: sense.evidence && sense.evidence.note
            ? sense.evidence.note : 'حس لمّة مسجل',
        },
        uncertainty: firstVerse
          ? 'الحس مسجل لللمّة؛ تعميمه على كل مواضع الجذر غير مدعى'
          : 'لا شاهد استعمال مؤرخ لهذا الحس في بياناتنا',
        method: 'حس لمّة Phase 15 كما هو',
      });
      if (firstVerse) totals.lemmaContextual++;
      else totals.lemmaUndated++;
    } else if (sense.status === 'hand-sense-quoted' ||
               sense.status === 'draft-unreviewed') {
      const draft = sense.status === 'draft-unreviewed';
      const dating = draft
        ? {
          status: 'undated-draft',
          label: 'غير مؤرخ — مسودة',
          basis: 'حس يدوي بلا اقتباس؛ لا مصدر ولا تاريخ',
          sortYear: null,
        }
        : bookDating('لسان العرب لابن منظور');
      entries.push({
        id: 'evolution:' + hyphen + ':hand-sense:' + sense.id.split(':').pop(),
        kind: draft ? 'hand-sense-draft' : 'hand-sense',
        claimClass: draft ? 'hypothesis' : 'attested',
        periodLabel: draft ? 'حس يدوي مسودة غير مؤرخ' : 'حس مسجل بحلول 711هـ/1311م',
        periodOrder: draft ? 94 : 32,
        title: draft ? 'حس يدوي مسودة' : 'حس يدوي باقتباس بالمعنى',
        text: sense.text,
        source: draft
          ? {
            id: 'SRC-PROJECT-VERIFIED', name: 'مسودة — لم تُراجَع',
            author: null, death: null, url: null,
          }
          : bookSource('لسان العرب لابن منظور', null),
        dating,
        evidence: {
          snippet: sense.quote || '', truncated: false,
          quoteType: sense.quoteType || 'بالمعنى', verseRef: null,
          note: sense.evidence && sense.evidence.note
            ? sense.evidence.note : 'حس يدوي مسجل',
        },
        uncertainty: draft
          ? 'مسودة — لم تُراجَع؛ لا تُعرض كموثّقة'
          : 'اقتباس بالمعنى بلا طبعة أو صفحة',
        method: 'حس يدوي Phase 15 كما هو',
      });
      totals.handSenses++;
      if (draft) totals.draftHandSenses++;
    }
  }

  // ——— محطات يدوية ———
  for (const [i, st] of (root.timeline || []).entries()) {
    const hasQuote = typeof st.quote === 'string' && st.quote.trim() !== '';
    const draft = !hasQuote;
    if (draft && st.source !== 'مسودة — لم تُراجَع') {
      fail('محطة بلا اقتباس ومصدرها ليس مسودة: ' + hyphen + ' ' + st.era);
    }
    entries.push({
      id: 'evolution:' + hyphen + ':timeline:' + i,
      kind: draft ? 'timeline-draft' : 'timeline-reconstruction',
      claimClass: draft ? 'hypothesis' : 'reconstruction',
      periodLabel: st.era + (draft ? ' — فترة مقترحة في مسودة' : ' — إعادة بناء موسومة'),
      periodOrder: ERA_ORDER[st.era] == null ? 95 : ERA_ORDER[st.era],
      title: 'محطة «' + st.era + '»',
      text: st.meaning,
      source: draft
        ? {
          id: 'SRC-PROJECT-VERIFIED', name: 'مسودة — لم تُراجَع',
          author: null, death: null, url: null,
        }
        : bookSource('لسان العرب لابن منظور', null),
      dating: draft
        ? {
          status: 'proposed-period-undated',
          label: 'فترة مقترحة بلا مصدر مؤرخ',
          basis: 'المحطة مسودة مشروع؛ اسم العصر إطار عرض مقترح لا تأريخ مثبت',
          sortYear: null,
        }
        : {
          status: 'reconstruction-from-later-source',
          label: 'إعادة بناء من مصدر متأخر',
          basis: 'الاقتباس من لسان العرب (وفاة المؤلف 711هـ/1311م في سجل المصادر)؛ لا شاهد مباشر على فترة «' +
            st.era + '» في بياناتنا، فالمحطة إعادة بناء لا استعمال مثبت في تلك الفترة',
          sortYear: 1311,
        },
      evidence: {
        snippet: st.quote || '', truncated: false,
        quoteType: st.quoteType || 'بالمعنى', verseRef: null,
        note: draft
          ? 'مسودة — لم تُراجَع: بلا اقتباس، لا تُعرض كموثّقة'
          : 'اقتباس حرفي مسجل من لسان العرب؛ تفسيره كأصل حسي إعادة بناء المشروع',
      },
      uncertainty: draft
        ? 'فرضية مسودة؛ تحتاج شاهدًا مؤرخًا قبل اعتمادها تاريخًا للمعنى'
        : 'الاقتباس يثبت التسجيل في لسان العرب، لا زمن نشأة المعنى',
      method: draft
        ? 'محطة يدوية مسودة كما هي'
        : 'ربط اقتباس لسان العرب بأصل حسي في محطة المشروع',
    });
    totals.timelineStations++;
    if (draft) totals.draftStations++;
    else totals.reconstructionStations++;
  }

  entries.sort(entrySort);
  const byClass = {};
  const byKind = {};
  for (const e of entries) {
    bump(byClass, e.claimClass);
    bump(byKind, e.kind);
    bump(totals.byClass, e.claimClass);
    bump(totals.byKind, e.kind);
    bump(totals.byPeriod, e.periodLabel);
    bump(totals.byDating, e.dating.status);
  }
  const hasTimeline = entries.some((e) => e.kind.startsWith('timeline-'));
  let assessment;
  if (!entries.length) {
    assessment = {
      status: 'no-documented-evidence',
      text: 'لا توجد بيانات تاريخية موثقة بعد لهذا الجذر في مصادرنا — لا شاهد قرآني مربوط ولا سجل معجمي ولا محطة مسجلة، فلا يُخترع له خط زمني.',
    };
    totals.rootsWithoutEntries++;
  } else if (hasTimeline) {
    assessment = {
      status: 'hypothesis-timeline',
      text: 'لدى الجذر محطات يدوية موسومة فرضية/إعادة بناء، إلى جانب شواهد مثبتة بمصادرها. المحطات لا تُعرض كتاريخ مثبت حتى تُدعم بشواهد مؤرخة.',
    };
    totals.rootsWithHypothesisTimeline++;
    totals.rootsWithEntries++;
  } else {
    assessment = {
      status: 'attested-records-only',
      text: 'الشواهد المسجلة تثبت الاستعمال أو التسجيل المعجمي في مصادرها، لكنها لا تثبت وحدها اتجاه تغير دلالي أو زمن نشأة معنى؛ ما لا تأريخ له مكتوب غير مؤرخ.',
    };
    totals.rootsAttestedOnly++;
    totals.rootsWithEntries++;
  }

  // ضغط المخطط: 36,901 سجلًا؛ الأساس والuncertainty والطريقة
  // تُشتق في الواجهة من النوع وحالة التأريخ وفق تعريفات الفهرس،
  // ولا تُكرر نصيًا في كل سجل. المفاتيح موثقة في meta.schema.
  const BOOK_IDS = new Set(Object.values(BOOKS).map((b) => b.id));
  const compactEntries = entries.map((e) => {
    const out = {
      id: e.id.replace('evolution:' + hyphen + ':', '')
        .replace('dictionary:', 'dict:'),
      k: e.kind, c: e.claimClass, o: e.periodOrder,
    };
    if (e.kind.startsWith('timeline-')) out.p = e.periodLabel;
    if (e.kind !== 'dictionary-attestation') {
      out.t = e.title;
      out.x = e.text;
    }
    out.s = { id: e.source.id };
    if (!BOOK_IDS.has(e.source.id)) {
      out.s.n = e.source.name;
      if (e.source.author) out.s.a = e.source.author;
      if (e.source.death) out.s.death = e.source.death;
    }
    if (e.source.url && e.kind !== 'dictionary-attestation') {
      out.s.u = e.source.url;
    }
    out.d = { st: e.dating.status };
    if (e.dating.sortYear != null) out.d.y = e.dating.sortYear;
    out.e = { sn: e.evidence.snippet, tr: e.evidence.truncated };
    if (e.kind.startsWith('timeline-') || e.kind.startsWith('hand-sense')) {
      out.e.qt = e.evidence.quoteType;
    }
    if (e.evidence.verseRef) out.e.vr = e.evidence.verseRef;
    return out;
  });
  totals.entries += entries.length;
  records.push({
    root: hyphen,
    letters: root.letters,
    tier: root.tier || (root.timeline ? 'verified' : 'basic'),
    assessment,
    counts: { entries: entries.length, byClass, byKind },
    entries: compactEntries,
  });
}

if (records.length !== roots.length) fail('عدد سجلات التطور لا يطابق الجذور');
mkdirSync(outDir, { recursive: true });
const byLetter = new Map();
for (const rec of records) {
  const letter = rec.letters[0];
  if (!byLetter.has(letter)) byLetter.set(letter, []);
  byLetter.get(letter).push(rec);
}
const shards = [];
let totalBytes = 0;
for (const letter of [...byLetter.keys()].sort()) {
  const shard = {
    letter, count: byLetter.get(letter).length,
    meta: {
      books: Object.fromEntries(Object.entries(BOOKS).map(([book, meta]) => [
        meta.id,
        { n: meta.short, full: book, a: meta.author, death: meta.death },
      ])),
    },
    roots: byLetter.get(letter),
  };
  const text = JSON.stringify(shard);
  writeFileSync(join(outDir, letter + '.json'), text);
  const bytes = Buffer.byteLength(text);
  totalBytes += bytes;
  shards.push({
    letter, file: letter + '.json', roots: shard.count, bytes,
    sha256: createHash('sha256').update(text).digest('hex'),
  });
}
const index = {
  meta: {
    phase: 16,
    name: 'SEMANTIC EVOLUTION',
    schemaVersion: 1,
    builtAt: new Date().toISOString(),
    shardKey: 'first root letter',
    roots: records.length,
    ...totals,
    schema: {
      entry: 'id, k=kind, c=claimClass, p=periodLabel, o=periodOrder, t=title, x=text, s=source, d=dating, e=evidence',
      source: 'id, n=name, a=author, death, u=url',
      dating: 'st=status, l=label, y=sortYear (author death year, sorting only)',
      evidence: 'sn=snippet, tr=truncated, qt=quoteType, vr=verseRef',
      note: 'dictionary-attestation entries omit t/x and source url (url lives in data/lexicons): title, period label, dating label/basis, uncertainty and method are generated in UI from k + d.st + shard meta.books per definitions below; p stored only for timeline entries',
    },
    datingBasis: {
      'dated-by-author-death': 'وفاة المؤلف في سجل المصادر؛ طبعة النسخة الرقمية وتاريخها غير معروفين، فالتأريخ حدّ أقصى لتسجيل المدخل لا تاريخ نشأة المعنى',
      undated: 'سجل المصادر لا يثبت وفاة المؤلف ولا طبعة النسخة الرقمية، فلا يُنسب السجل إلى قرن أو عصر',
      'period-text': 'الشاهد وربطه مسجلان في بياناتنا؛ لا سنة أو قرن مضاف من خارج سجل المصادر',
      'period-text-unlinked': 'العدد والصيغ مسجلة؛ لا آية مربوطة فلا يُعرض موضع غير مثبت',
      'proposed-period-undated': 'المحطة مسودة مشروع؛ اسم العصر إطار عرض مقترح لا تأريخ مثبت',
      'reconstruction-from-later-source': 'الاقتباس من لسان العرب (وفاة المؤلف 711هـ/1311م في سجل المصادر)؛ لا شاهد مباشر على الفترة المقترحة في بياناتنا',
      'undated-reconstruction': 'النواة مستخرجة/موجزة في Phase 15؛ تاريخ مصدر الملخص لا يجعلها شاهد استعمال في ذلك التاريخ',
      'undated-draft': 'حس يدوي بلا اقتباس؛ لا مصدر ولا تاريخ',
    },
    definitions: {
      attested: 'استعمال أو تسجيل مثبت بنص/مقتطف ومصدر مسجل؛ لا يعني نشأة المعنى في تاريخ المصدر',
      reconstruction: 'إعادة بناء موسومة بطريقتها من شاهد أو ملخص؛ ليست شاهد استعمال مباشر في الفترة المقترحة',
      hypothesis: 'فرضية أو مسودة أو ملخص تحريري موسوم؛ يحتاج شاهدًا مؤرخًا قبل اعتماده تاريخًا',
      dating: 'التأريخ فقط بوفاة مؤلف يثبتها سجل المصادر أو بكون الشاهد نصًا قرآنيًا؛ الطبعات غير معروفة وباقي الكتب غير مؤرخة',
      change: 'تعدد الشواهد لا يثبت وحده اتجاه تغير دلالي؛ لا ادعاء تغير بلا محطات موسومة وشواهد مؤرخة',
    },
    sources: [
      'SRC-QURAN-TEXT-SIMPLE', 'SRC-QURAN-CORPUS-DD',
      'SRC-LEXICON-DATASET-HF', 'SRC-PROJECT-VERIFIED',
      'SRC-PROJECT-MEANING-SUMMARIES',
    ],
    bookDating: Object.fromEntries(Object.entries(BOOKS).map(([book, meta]) => [
      book,
      {
        id: meta.id, author: meta.author, death: meta.death,
        deathBasis: meta.deathBasis, edition: 'غير معروف',
      },
    ])),
  },
  shards,
};
const indexText = JSON.stringify(index, null, 2);
writeFileSync(join(outDir, 'index.json'), indexText);
totalBytes += Buffer.byteLength(indexText);
console.log('build-evolution: ' + records.length + ' جذرًا، ' + totals.entries +
  ' سجلًا تاريخيًا، ' + shards.length + ' شظية، ' + totalBytes + ' بايت');
console.log('  بلا سجل: ' + totals.rootsWithoutEntries +
  '، شواهد فقط: ' + totals.rootsAttestedOnly +
  '، محطات فرضية/إعادة بناء: ' + totals.rootsWithHypothesisTimeline);
console.log('  أصناف: ' + JSON.stringify(totals.byClass));
