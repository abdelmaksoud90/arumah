/* Phase 33 — بناء سجل مساحة البحث العلمي.
   لا بيانات مستخدم هنا: تعريف المخطط والحدود والقدرات فقط،
   بأعداد مقيسة من طبقات أرومة المسجلة وبصمات مصادرها. */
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
const advanced = read('data/advanced-search/index.json');
const graph = read('data/knowledge-graph/index.json');
const zero = read('data/zero-result/index.json');
const coverage = read('data/analyzer-coverage.json');
const patterns = read('data/patterns.json');

const verseText = (ref) => {
  const [s, a] = ref.split(':').map(Number);
  const row = rawQuran.find((x) => x.chapter === s && x.verse === a);
  return row ? row.text : null;
};
let quranMismatch = 0;
for (const [ref, text] of Object.entries(quran.verses)) {
  if (verseText(ref) !== text) quranMismatch++;
}
const byRoot = quran.byRoot || {};
const ktb = (byRoot['ك-ت-ب'] || []).length;
const elm = (byRoot['ع-ل-م'] || []).length;
if (roots.length !== 9302 || Object.keys(quran.verses).length !== 6236 ||
    quranMismatch !== 0 || ktb !== 279 || elm !== 728) {
  throw new Error('baseline differs: roots/quran mismatch');
}
const inv = advanced.meta.inventory;
const graphInv = graph.meta.inventory;
const summary = coverage.summary || {};
const gold = inv.gold;
if (inv.records !== 30215 || graphInv.totalNodes !== 140394 ||
    graphInv.totalEdges !== 616245 || gold.correctDistinct !== 14529 ||
    gold.coveredDistinct !== 14544 || gold.wrongDistinct !== 12 ||
    gold.wrongTokens !== 27 || inv.coveragePct !== 98.54) {
  throw new Error('baseline differs: records/graph/gold/coverage mismatch');
}

const caps = {
  collections: 100,
  items: 5000,
  notes: 2000,
  highlights: 2000,
  questions: 1000,
  citations: 2000,
  history: 500,
  titleChars: 120,
  descriptionChars: 1000,
  bodyChars: 5000,
  quoteChars: 2000,
  queryChars: 2000,
  sourceChars: 1000,
  citationChars: 2000,
  serializedChars: 4500000,
  shareUrlChars: 12000
};
const features = [
  { id: 'collections', label: 'المجموعات والمجلدات', status: 'supported',
    method: 'إنشاء وإعادة تسمية وحذف متسلسل معلن محليًا' },
  { id: 'saved', label: 'الجذور والكلمات والآيات والبحوث والمصادر المحفوظة', status: 'supported',
    method: 'عناصر بمرجع ونوع ومصدر واستشهاد اختياري، ومنع تكرار داخل المجموعة' },
  { id: 'notes', label: 'الملاحظات ودفتر عابر للكتب', status: 'supported',
    method: 'ملاحظات مرتبطة بمجموعة أو عنصر أو حرة في الدفتر، بحث نصي محلي' },
  { id: 'highlights', label: 'التظليلات', status: 'supported',
    method: 'اقتباس وسياق ومصدر كما يدخلها الباحث، بلا توليد أو نسبة آلية' },
  { id: 'questions', label: 'أسئلة البحث', status: 'supported',
    method: 'سؤال مفتوح أو مُجاب داخل مجموعة أو الدفتر' },
  { id: 'citations', label: 'الاستشهادات', status: 'supported',
    method: 'نص استشهاد ومصدر وموضع كما سجلها الباحث، بلا اختراع طبعة أو صفحة' },
  { id: 'history', label: 'السجل المحلي', status: 'supported',
    method: 'فتح جذر أو كلمة وحفظ بحث داخل مساحة البحث، بسقف معلن وأقدم قيود تُزال من السجل فقط' },
  { id: 'export-import', label: 'التصدير والاستيراد JSON', status: 'supported',
    method: 'تحقق مخطط كامل قبل أي كتابة؛ استيراد مدمج يعيد ترقيم المعرفات المتعارضة أو استبدال صريح' },
  { id: 'share-link', label: 'مشاركة مجموعة برابط', status: 'partial',
    method: 'حالة مجموعة واحدة في هاش الرابط بسقف طول معلن، وتأكيد استيراد قبل الدمج' },
  { id: 'accounts-sync', label: 'الحسابات والمزامنة السحابية', status: 'unsupported',
    method: 'لا خادم ولا حسابات في أرومة حاليًا — لا مزامنة وهمية، والنقل بالتصدير/الاستيراد أو رابط مجموعة' }
];
const cases = [
  { id: 'crud-collection', label: 'إنشاء مجموعة وإعادة تسميتها وحذفها متسلسلًا' },
  { id: 'saved-kinds', label: 'حفظ جذر وكلمة وآية وبحث ومصدر ومنع التكرار' },
  { id: 'notebook', label: 'ملاحظة مرتبطة وملاحظة دفتر حرة وتعديل وحذف' },
  { id: 'highlight-question-citation', label: 'تظليل وسؤال بحث واستشهاد بمصدر وموضع' },
  { id: 'history-cap', label: 'سجل محلي بسقف معلن وإزالة الأقدم من السجل فقط' },
  { id: 'export-roundtrip', label: 'تصدير JSON ثم استيراد واستعادة مطابقة' },
  { id: 'merge-remap', label: 'استيراد مدمج بمعرفات متعارضة وإعادة ترقيم حتمية' },
  { id: 'invalid-import', label: 'استيراد تالف أو فوق السقف مرفوض كليًا بلا كتابة جزئية' },
  { id: 'share-roundtrip', label: 'رابط مجموعة عربي UTF-8 ذهابًا وعودة' },
  { id: 'corrupt-storage', label: 'تخزين محلي تالف لا يُكتب فوقه صامتًا' }
];

const data = {
  meta: {
    phase: 33,
    name: 'RESEARCH WORKSPACE',
    schemaVersion: 1,
    builtAt: new Date().toISOString(),
    declaration: 'مساحة بحث محلية على جهاز المستخدم فقط — لا حسابات ولا خادم ولا مزامنة وهمية؛ التصدير والاستيراد ورابط مجموعة واحدة هي وسائل النقل، ولا مصدر أو استشهاد أو طبعة أو صفحة تُخترع.',
    method: 'حالة JSON بمخطط معلن في localStorage، تحقق كامل قبل الحفظ والاستيراد، حدود صريحة بلا إسقاط صامت عدا سجل الفتح المحلي، وروابط فتح للجذر والكلمة حيث المرجع مسجل.',
    storageKey: 'arumah-research-workspace-v1',
    caps,
    features,
    cases,
    inventory: {
      roots: roots.length,
      records: inv.records,
      lemmas: inv.lemmas,
      forms: inv.forms,
      verses: Object.keys(quran.verses).length,
      verseLinks: Object.values(byRoot).reduce((a, x) => a + x.length, 0),
      ktbVerses: ktb,
      elmVerses: elm,
      quranMismatch,
      graphNodes: graphInv.totalNodes,
      graphEdges: graphInv.totalEdges,
      evidence: graphInv.evidence,
      meanings: graphInv.meanings,
      senses: graphInv.senses,
      patterns: patterns.patterns.length,
      zeroCases: zero.meta.inventory.declaredCases,
      gold,
      coveragePct: inv.coveragePct,
      coverageSummaryKeys: Object.keys(summary).sort()
    },
    limitations: [
      'البيانات على هذا المتصفح والجهاز فقط؛ مسح بيانات المتصفح يمحوها إن لم تُصدَّر.',
      'لا حسابات ولا مزامنة بين الأجهزة ولا نسخ احتياطي سحابي — لا خادم في أرومة حاليًا.',
      'رابط المشاركة لمجموعة واحدة وبسقف طول معلن؛ المجموعات الكبيرة تُنقل بملف JSON.',
      'الملاحظات والتظليلات والاستشهادات نصوص يدخلها الباحث؛ أرومة لا تتحقق من نسبتها ولا تولّدها.',
      'سجل الفتح المحلي وحده يُقص عند سقفه المعلن؛ المجموعات والعناصر والملاحظات لا تُسقط صامتًا بل تُرفض الإضافة فوق السقف.',
      'لا فحص بصري في صندوق البناء؛ الدليل بنيوي وكود واختبارات، والفحص على هاتف المستخدم بعد النشر المؤجل.'
    ],
    entryCriteria: [
      'أي مزامنة مستقبلية تحتاج خادمًا وحسابات وسياسة خصوصية معلنة قبل ادعائها.',
      'أي استشهاد آلي يحتاج مصدرًا وطبعة وموضعًا مسجلين، وإلا بقي نص الباحث كما أدخله.'
    ],
    sources: [
      'data/roots.json', 'data/quran.json', 'data/raw/quran-text-simple.json',
      'data/advanced-search/index.json', 'data/knowledge-graph/index.json',
      'data/zero-result/index.json', 'data/analyzer-coverage.json',
      'data/patterns.json'
    ].map((p) => ({ path: p, sha256: hash(p) }))
  }
};
const outDir = path.join(root, 'data/research-workspace');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(data, null, 1) + '\n');
console.log('research-workspace index written');
