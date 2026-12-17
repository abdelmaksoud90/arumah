/* Phase 34 — بناء سجل التصدير الأكاديمي.
   صيغ وأنواع وكتب مسجلة فقط؛ الطبعة والمجلد والصفحة null صريحة
   حيث لا سجل، ولا تاريخ نشر أو مؤلف يُخترع. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const hash = (p) => crypto.createHash('sha256')
  .update(fs.readFileSync(path.join(root, p))).digest('hex');

const roots = read('data/roots.json');
const quran = read('data/quran.json');
const rawQuran = read('data/raw/quran-text-simple.json').quran;
const dict = read('data/dictionary/index.json');
const advanced = read('data/advanced-search/index.json');
const workspace = read('data/research-workspace/index.json');
const graph = read('data/knowledge-graph/index.json').meta.inventory;
const coverage = read('data/analyzer-coverage.json');

let quranMismatch = 0;
const rawMap = new Map(rawQuran.map((x) => [x.chapter + ':' + x.verse, x.text]));
for (const [ref, text] of Object.entries(quran.verses)) {
  if (rawMap.get(ref) !== text) quranMismatch++;
}
const ktb = (quran.byRoot['ك-ت-ب'] || []).length;
const elm = (quran.byRoot['ع-ل-م'] || []).length;
const inv = advanced.meta.inventory;
const gold = inv.gold;
if (roots.length !== 9302 || Object.keys(quran.verses).length !== 6236 ||
    quranMismatch !== 0 || ktb !== 279 || elm !== 728 ||
    inv.records !== 30215 || gold.correctDistinct !== 14529 ||
    gold.coveredDistinct !== 14544 || gold.wrongDistinct !== 12 ||
    gold.wrongTokens !== 27 || inv.coveragePct !== 98.53) {
  throw new Error('baseline differs');
}

const formats = [
  { id: 'plain', label: 'استشهاد عربي نصي', ext: 'txt', mime: 'text/plain;charset=utf-8',
    method: 'سطر استشهاد لكل عنصر بمصدره وموضعه المسجلين وحواشٍ مرقمة' },
  { id: 'bibtex', label: 'BibTeX', ext: 'bib', mime: 'application/x-bibtex;charset=utf-8',
    method: '@book للكتب المسجلة بمؤلفها و@misc لغيرها؛ حقول فارغة محذوفة لا مخترعة' },
  { id: 'ris', label: 'RIS', ext: 'ris', mime: 'application/x-research-info-systems;charset=utf-8',
    method: 'TY/AU/TI/T2/N1/UR/ER لكل عنصر؛ بلا PY أو SP مخترعين' },
  { id: 'csl-json', label: 'CSL-JSON', ext: 'json', mime: 'application/vnd.citationstyles.csl+json;charset=utf-8',
    method: 'مصفوفة CSL بمعرف ونوع وعنوان ومؤلف حيث سُجل' },
  { id: 'txt', label: 'TXT بحث كامل', ext: 'txt', mime: 'text/plain;charset=utf-8',
    method: 'عنوان وملخص عناصر وقائمة مراجع وحواشٍ، UTF-8 وRTL منطقي' },
  { id: 'csv', label: 'CSV', ext: 'csv', mime: 'text/csv;charset=utf-8',
    method: 'صف لكل عنصر بأعمدة صريحة وnull مكتوبة غير مسجل' },
  { id: 'json', label: 'JSON كامل', ext: 'json', mime: 'application/json;charset=utf-8',
    method: 'حزمة تصدير بمخطط معلن تصلح للاستيراد والتحقق ذهابًا وعودة' },
  { id: 'docx', label: 'DOCX', ext: 'docx',
    mime: 'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
    method: 'OOXML حقيقي مولّد محليًا بفقرات RTL وحواشٍ في متن المستند' },
  { id: 'pdf', label: 'PDF بطباعة المتصفح', ext: 'pdf', mime: 'application/pdf',
    method: 'عرض طباعة RTL ثم حفظ PDF من المتصفح — لا مولّد PDF خادمي ولا خط مضمّن مدّعى' }
];
const entityTypes = [
  { id: 'root', label: 'جذر', source: 'data/roots.json وطبقات المعاني والأدلة المسجلة' },
  { id: 'word', label: 'كلمة/لمّة/صيغة', source: 'السجل المعجمي والبحث المتقدم المسجلان' },
  { id: 'book', label: 'كتاب معجمي', source: 'سجل معاجم Phase 17 بترتيبه الحاكم' },
  { id: 'verse', label: 'آية', source: 'نص المصحف الحرفي وموضع سورة:آية' },
  { id: 'workspace', label: 'عنصر مساحة بحث', source: 'حالة مساحة البحث المحلية كما سجلها الباحث' },
  { id: 'citation', label: 'استشهاد مساحة بحث', source: 'استشهادات مساحة البحث المحلية كما سجلها الباحث' }
];
const books = dict.meta.books.map((b) => ({
  id: b.id, title: b.short, fullTitle: b.book, author: b.author,
  authorDeath: b.authorDeath, governingOrder: b.governingOrder,
  edition: b.edition ?? null, volume: null, page: null,
  locationStatus: b.locationStatus, datasetLicense: b.datasetLicense
}));
if (books.length !== 9 ||
    books.filter((b) => b.edition !== null).length !== 1 ||
    books.find((b) => b.edition !== null).id !== 'SRC-DICT-ENGLISH' ||
    books.some((b) => b.volume !== null || b.page !== null)) {
  throw new Error('books registry differs');
}
const cases = [
  { id: 'root-plain', label: 'جذر ك-ت-ب باستشهاد عربي وحواشٍ' },
  { id: 'book-bibtex', label: 'لسان العرب BibTeX بلا سنة أو طبعة مخترعة' },
  { id: 'verse-ris', label: 'آية 2:2 RIS بنص حرفي وموضع' },
  { id: 'word-csl', label: 'كلمة كتاب CSL-JSON' },
  { id: 'workspace-bibliography', label: 'قائمة مراجع من عناصر مساحة البحث' },
  { id: 'csv-roundtrip', label: 'CSV ذهاب وعودة بعدد الصفوف والأعمدة' },
  { id: 'json-roundtrip', label: 'JSON ذهاب وعودة بمطابقة العناصر' },
  { id: 'docx-zip', label: 'DOCX حزمة OOXML قابلة للفتح والتحقق' },
  { id: 'pdf-print', label: 'PDF بعرض طباعة RTL معلن' },
  { id: 'null-fields', label: 'المجلد والصفحة null صريحة، وطبعة Lane المثبتة وحدها تظهر' }
];

const data = {
  meta: {
    phase: 34,
    name: 'ACADEMIC EXPORT',
    schemaVersion: 1,
    builtAt: new Date().toISOString(),
    declaration: 'تصدير أكاديمي من حقول مسجلة فقط — استشهادات وقائمة مراجع وحواشٍ عربية RTL بـUTF-8؛ الطبعة والمجلد والصفحة وسنة النشر غير المسجلة تبقى صريحة الغياب ولا تُخترع، وPDF بطباعة المتصفح معلنًا.',
    method: 'نواة تصدير نقية تحوّل عناصر موحدة (جذر/كلمة/كتاب/آية/عنصر أو استشهاد مساحة بحث) إلى تسع صيغ، مع تحقق محللات وذهاب وعودة في الاختبارات.',
    formats,
    entityTypes,
    books,
    cases,
    inventory: {
      roots: roots.length,
      records: inv.records,
      lemmas: inv.lemmas,
      forms: inv.forms,
      verses: Object.keys(quran.verses).length,
      books: books.length,
      formats: formats.length,
      entityTypes: entityTypes.length,
      meanings: graph.meanings,
      senses: graph.senses,
      evidence: graph.evidence,
      patterns: graph.canonicalPatterns,
      workspaceCaps: workspace.meta.caps,
      quranMismatch,
      ktbVerses: ktb,
      elmVerses: elm,
      gold,
      coveragePct: inv.coveragePct
    },
    limitations: [
      'طبعة Lane وحدها مثبتة في سجل المصادر وتُصدَّر كما سُجلت؛ طبعات المعاجم العربية الثمانية غير معلنة من مصدرها الرقمي، والمجلد والصفحة غير مسجلين لأي كتاب — تظهر «غير مسجل» ولا تُستكمل من الذاكرة.',
      'سنة وفاة المؤلف حيث ثبتت ليست سنة نشر الطبعة، ولا تُصدَّر حقل سنة نشر.',
      'PDF يولّده متصفح المستخدم من عرض طباعة RTL؛ لا خط عربي مضمّن من أرومة ولا ادعاء تطابق بصري بين المتصفحات.',
      'حواشي DOCX فقرات مرقمة في نهاية المستند، لا حواشي Word سفلية أصلية.',
      'عناصر مساحة البحث تُصدَّر كما سجلها الباحث محليًا؛ أرومة لا تتحقق من مصدر خارجي أدخله.'
    ],
    entryCriteria: [
      'أي طبعة أو مجلد أو صفحة تدخل التصدير فقط بسجل مصدر موثق يثبتها.',
      'أي صيغة جديدة تحتاج محلل تحقق واختبار ذهاب وعودة قبل إعلان دعمها.'
    ],
    sources: [
      'data/roots.json', 'data/quran.json', 'data/dictionary/index.json',
      'data/advanced-search/index.json', 'data/research-workspace/index.json',
      'data/analyzer-coverage.json'
    ].map((p) => ({ path: p, sha256: hash(p) }))
  }
};

const outDir = path.join(root, 'data', 'academic-export');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.json'),
  JSON.stringify(data, null, 1) + '\n');
console.log('academic-export index written:', formats.length, 'formats,',
  books.length, 'books,', entityTypes.length, 'entity types');
