/* Phase 31 — بناء طبقة صفر النتائج واكتشاف البيانات
   المفقودة: تصنيف سبب كل بحث بلا نتيجة، وفجوات مقيسة،
   ومجموعة حالات صفر معلنة باقتراحات مسجلة فقط. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const sha = (buf) => crypto.createHash('sha256').update(buf).digest('hex');

const adv = read('data/advanced-search/index.json');
const d = adv.dictionaries;
const rootAttrs = {};
let encoded = [];
for (const sh of adv.shards) {
  const s = read('data/advanced-search/' + sh.file);
  encoded = encoded.concat(s.records);
  Object.assign(rootAttrs, s.rootAttrs);
}
const strip = (s) => String(s == null ? '' : s).normalize('NFC')
  .replace(/[ً-ٰٟـۖ-ۭ]/g, '').trim();
const norm = (s) => strip(s).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي')
  .replace(/ة/g, 'ه').replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').trim();
const compact = (s) => norm(String(s == null ? '' : s).replace(/[-\s]/g, ''));
function lev(a, b) {
  const x = [...a], y = [...b];
  let prev = [0, ...y.map((_, j) => j + 1)];
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1,
        prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length];
}
const records = encoded.map((r) => {
  const rootName = r[3] >= 0 ? d.roots[r[3]] : null;
  const type = ['root', 'lemma', 'form'][r[0]];
  const normalized = r[2] || norm(r[1]);
  return {
    id: type === 'root' ? 'root:' + rootName :
      (type === 'lemma' ? 'lemma:' + rootName + ':' + r[4] : 'form:' + normalized),
    type, display: r[1], normalized, root: rootName, lemma: r[4],
    pattern: r[5] >= 0 ? d.patterns[r[5]] : null,
    frequency: r[7], firstVerse: r[8], meaning: r[10],
    sources: d.sources[r[13]] ? d.sources[r[13]].split('+') : [],
    lexicalClass: d.classes[r[15]]
  };
});
const meanings = loadMeaningsData();
const quran = read('data/quran.json');

/* اقتراحات مسجلة فقط: أقرب عرض/جذر مسجل بمسافة تحرير
   معلنة على الصيغة المطبّعة، مرتبة بالمسافة ثم التكرار. */
function suggestions(seed, limit = 5) {
  const q = compact(seed);
  if (!q) return [];
  const maxDist = [...q].length >= 8 ? 3 : 2;
  const seen = new Map();
  for (const r of records) {
    for (const cand of [r.display, r.root]) {
      if (!cand) continue;
      const c = compact(cand);
      if (!c || Math.abs([...c].length - [...q].length) > maxDist) continue;
      const dist = lev(q, c);
      if (dist === 0 || dist > maxDist) continue;
      const key = cand + '|' + (r.root || '');
      const prev = seen.get(key);
      if (!prev || dist < prev.distance) {
        seen.set(key, { text: cand, root: r.root, type: r.type,
          distance: dist, frequency: r.frequency, id: r.id });
      }
    }
  }
  return [...seen.values()]
    .sort((a, b) => a.distance - b.distance ||
      (b.frequency || 0) - (a.frequency || 0) ||
      a.text.localeCompare(b.text, 'ar') ||
      (a.id < b.id ? -1 : 1))
    .slice(0, limit);
}
const count = (f) => records.filter(f).length;
const wordCount = (w) => count((r) =>
  compact(r.display) === compact(w) || compact(r.lemma || '') === compact(w) ||
  compact(r.root || '') === compact(w));
const rootCount = (rt) => count((r) => r.root === rt);
const evidenceCount = (ev) => {
  const i = d.evidenceTypes.findIndex((x) => x[0] === ev);
  return count((r) => r.root && rootAttrs[r.root] && rootAttrs[r.root][1][i] > 0);
};
const sentenceCount = (phrase) => {
  const p = norm(phrase);
  return Object.values(quran.verses).filter((v) => norm(v).includes(p)).length;
};

const REASONS = [
  ['unknown-word', 'كلمة غير معروفة', 'الإدخال كلمة واحدة لا سجل معجمي لها ولا جذر محسوم — تبقى غير معروفة بلا جذر قسري'],
  ['missing-root', 'جذر مفقود من السجل', 'الجذر المطلوب غير موجود في جذور أرومة المسجلة — مرشح اكتشاف جذر مفقود يحتاج مصدرًا معجميًا مراجعًا قبل أي إضافة'],
  ['missing-word', 'كلمة/صيغة مفقودة من السجل', 'لا لمّة ولا صيغة مسجلة بهذا الرسم — مرشح اكتشاف كلمة مفقودة، ولا تُولّد صيغة'],
  ['missing-meaning', 'معنى مفقود', 'لا معنى مسجل يطابق المطلوب أو للسجل المطلوب — فجوة معنى موثقة لا تُملأ بالتخمين'],
  ['missing-source', 'مصدر مفقود', 'السجل موجود لكن لا مقتطف/مصدر مسجل له في المطلوب — فجوة مصدر صريحة'],
  ['unsupported-evidence', 'نوع شاهد غير مدعوم بعد', 'نوع الشاهد صفر صريح: لا مصدر موثق مرخّص بعد، والدخول بقاعدة المقام فقط'],
  ['filter-too-narrow', 'معايير أضيق من البيانات', 'كل معيار وحده له نتائج مسجلة واجتماعها صفر — وسّع معيارًا واحدًا'],
  ['no-record', 'لا سجل مطابق', 'لا سجل مسجل يطابق الطلب كما هو — فارغ صادق بلا نتيجة مولّدة']
];

const CASES = [
  { surface: 'main', label: 'بحث رئيسية: كمبيوتر', query: 'كمبيوتر',
    reason: 'unknown-word', missing: 'word',
    verify: () => wordCount('كمبيوتر'), seed: 'كمبيوتر',
    recovery: ['جرّب باحث الجذور — سيبقى مجهولًا بلا جذر قسري', 'تحقق من الرسم'] },
  { surface: 'main', label: 'بحث رئيسية: زززز', query: 'زززز',
    reason: 'missing-root', missing: 'root',
    verify: () => rootCount('ز-ز-ز-ز'), seed: 'زززز',
    recovery: ['تصفح الحروف', 'جرّب جذرًا مسجلًا قريب الرسم'] },
  { surface: 'root-finder', label: 'باحث الجذور: كمبيوتر', query: 'كمبيوتر',
    reason: 'unknown-word', missing: 'word',
    verify: () => wordCount('كمبيوتر'), seed: 'كمبيوتر',
    recovery: ['لا جذر قسري للمجهول', 'جرّب محلل الجمل إن كانت جملة'] },
  { surface: 'word-finder', label: 'باحث الكلمات: جذر ز-ز-ز', query: 'root=ز-ز-ز',
    reason: 'missing-root', missing: 'root',
    verify: () => rootCount('ز-ز-ز'), seed: 'ززز',
    recovery: ['صفّر معيار الجذر', 'جرّب جذرًا مسجلًا'] },
  { surface: 'word-finder', label: 'باحث الكلمات: تحتوي كمبيوتر', query: 'contains=كمبيوتر',
    reason: 'missing-word', missing: 'word',
    verify: () => count((r) => norm(r.display).includes(norm('كمبيوتر'))),
    seed: 'كمبيوتر', recovery: ['قصّر نص الاحتواء', 'صفّر المعايير'] },
  { surface: 'word-finder', label: 'باحث الكلمات: حرف بمعنى موثق', query: 'class=particle&meaning=has',
    reason: 'filter-too-narrow', missing: 'meaning',
    verify: () => count((r) => r.lexicalClass === 'particle' && r.meaning),
    parts: [['حروف مسجلة', count((r) => r.lexicalClass === 'particle')],
      ['بمعنى مسجل', count((r) => r.meaning)]],
    recovery: ['أسقط معيار المعنى', 'أسقط معيار الصنف'] },
  { surface: 'advanced', label: 'بحث متقدم: شاهد حديثي', query: 'evidence=hadith',
    reason: 'unsupported-evidence', missing: 'source',
    verify: () => evidenceCount('hadith'),
    recovery: ['جرّب الشواهد القرآنية أو المعجمية المسجلة'] },
  { surface: 'advanced', label: 'بحث متقدم: شاهد نقشي', query: 'evidence=inscription',
    reason: 'unsupported-evidence', missing: 'source',
    verify: () => evidenceCount('inscription'),
    recovery: ['جرّب الشواهد القرآنية أو المعجمية المسجلة'] },
  { surface: 'advanced', label: 'بحث متقدم: ب-ك-و على فاعل', query: 'root=ب-ك-و&pattern=فاعل',
    reason: 'filter-too-narrow', missing: 'word',
    verify: () => count((r) => r.root === 'ب-ك-و' && r.pattern === 'فاعل'),
    parts: [['سجلات ب-ك-و', rootCount('ب-ك-و')],
      ['سجلات فاعل', count((r) => r.pattern === 'فاعل')]],
    recovery: ['أسقط الوزن', 'أسقط الجذر'] },
  { surface: 'advanced', label: 'بحث متقدم: نوع جذر وصنف حرف', query: 'type=root&class=particle',
    reason: 'filter-too-narrow', missing: 'word',
    verify: () => count((r) => r.type === 'root' && r.lexicalClass === 'particle'),
    parts: [['جذور', count((r) => r.type === 'root')],
      ['حروف', count((r) => r.lexicalClass === 'particle')]],
    recovery: ['غيّر النوع إلى صيغة', 'أسقط الصنف'] },
  { surface: 'advanced', label: 'بحث متقدم: معنى نصه كمبيوتر', query: 'scope=meaning&q=كمبيوتر',
    reason: 'missing-meaning', missing: 'meaning',
    verify: () => count((r) => r.meaning && norm(r.meaning).includes(norm('كمبيوتر'))),
    seed: 'كمبيوتر', recovery: ['ابحث في مجال الكلمة', 'قصّر نص المعنى'] },
  { surface: 'advanced', label: 'بحث متقدم: أ-ح-و في لسان العرب', query: 'root=أ-ح-و&dictionary=SRC-DICT-LISAN',
    reason: 'missing-source', missing: 'source',
    verify: () => count((r) => r.root === 'أ-ح-و' && rootAttrs['أ-ح-و'] &&
      rootAttrs['أ-ح-و'][0].some((i) => d.books[i][0] === 'SRC-DICT-LISAN')),
    parts: [['سجلات أ-ح-و', rootCount('أ-ح-و')],
      ['مقتطفات معجمية للجذر', rootAttrs['أ-ح-و'] ? rootAttrs['أ-ح-و'][0].length : 0]],
    recovery: ['أسقط معيار المعجم', 'افتح صفحة الجذر لحالته الصريحة'] },
  { surface: 'advanced', label: 'بحث متقدم: أول ورود 999:1', query: 'verseRef=999:1',
    reason: 'no-record', missing: 'word',
    verify: () => count((r) => r.firstVerse === '999:1'),
    recovery: ['تحقق من مرجع الآية', 'أسقط معيار أول الورود'] },
  { surface: 'query-builder', label: 'منشئ الاستعلامات: حديثي أو نقشي', query: 'evidence=hadith OR evidence=inscription',
    reason: 'unsupported-evidence', missing: 'source',
    verify: () => count((r) => r.root && rootAttrs[r.root] &&
      (rootAttrs[r.root][1][2] > 0 || rootAttrs[r.root][1][5] > 0)),
    recovery: ['استبدل بنوع شاهد مسجل'] },
  { surface: 'query-builder', label: 'منشئ الاستعلامات: جذر غير موجود أو كمبيوتر', query: 'root=ز-ز-ز-ز OR text=كمبيوتر',
    reason: 'missing-root', missing: 'root',
    verify: () => count((r) => r.root === 'ز-ز-ز-ز' || compact(r.display) === compact('كمبيوتر')),
    seed: 'كمبيوتر', recovery: ['جرّب جذرًا مسجلًا', 'وسّع مجموعة أو'] },
  { surface: 'sentence', label: 'بحث الجملة: المواقف الصعبة', query: 'المواقف الصعبة',
    reason: 'no-record', missing: 'word',
    verify: () => sentenceCount('المواقف الصعبة'), seed: 'المواقف',
    recovery: ['قلّل كلمات الجملة', 'جرّب كلمة واحدة في البحث الرئيسي'] }
];

const cases = CASES.map((c) => {
  const n = c.verify();
  if (n !== 0) throw new Error('declared zero case not zero: ' + c.label + ' = ' + n);
  return {
    surface: c.surface, label: c.label, query: c.query,
    reason: c.reason, missing: c.missing, count: 0,
    parts: (c.parts || []).map(([label, partCount]) => ({ label, count: partCount })),
    suggestions: c.seed ? suggestions(c.seed) : [],
    recovery: c.recovery
  };
});
const suggestionTotal = cases.reduce((a, c) => a + c.suggestions.length, 0);
const reasonCounts = {};
for (const c of cases) reasonCounts[c.reason] = (reasonCounts[c.reason] || 0) + 1;

const inv = adv.meta.inventory;
const bareRoots = Object.keys(rootAttrs).filter((k) => rootAttrs[k][0].length === 0).sort();
const meta = {
  phase: 31, name: 'ZERO RESULT ENGINE', schemaVersion: 1,
  builtAt: new Date().toISOString(),
  declaration: 'كل بحث بلا نتيجة يدخل اكتشاف البيانات المفقودة: سبب مصنف بقاعدة معلنة (كلمة غير معروفة، جذر/كلمة/معنى/مصدر مفقود، نوع شاهد غير مدعوم بعد، معايير أضيق من البيانات، أو لا سجل مطابق)، واقتراحات من سجلات مسجلة فقط بمسافة تحرير معلنة، ومسارات استرداد، وسجل اكتشاف محلي على جهاز المستخدم فقط قابل للتصدير والمسح — بلا إرسال وبلا حساب وبلا نتيجة مولّدة. الاستعلام الفارغ أو غير الصالح خطأ معلن مستقل، لا صفر نتيجة.',
  method: 'التصنيف بقواعد معلنة على مدخلات السطح: نوع شاهد صفر في السجل = غير مدعوم؛ جذر مطلوب غير موجود = جذر مفقود؛ كلمة بلا سجل معجمي = غير معروفة/مفقودة بحسب السطح؛ نص معنى بلا مطابقة = معنى مفقود؛ جذر موجود بلا مقتطف في المعجم المطلوب = مصدر مفقود؛ كل معيار وحده موجب واجتماعه صفر = معايير أضيق؛ غير ذلك لا سجل مطابق. الاقتراحات أقرب عرض أو جذر مسجل بمسافة تحرير على الصيغة المطبّعة (≤2، و≤3 لطول ≥8) مرتبة بالمسافة ثم التكرار المسجل ثم أبجديًا، وكل اقتراح سجل حقيقي بمعرفه. سجل الاكتشاف المحلي يحفظ السطح والاستعلام والسبب والوقت على الجهاز فقط بسقف معلن، ولا يغيّر أي بيانات ولا سلوك اقتراحات البحث الرئيسي القائم (§73-ب و§74 بلا مساس).',
  suggestionMethod: 'مسافة تحرير على الصيغة المطبّعة بين الاستعلام وكل عرض/جذر مسجل؛ قبول ≤2 (≤3 إن كان طول الاستعلام المطبّع ≥8)؛ ترتيب: المسافة، التكرار المسجل تنازليًا، العرض أبجديًا، المعرف؛ حد أقصى 5.',
  sources: [
    { id: 'advanced-search-index', file: 'data/advanced-search/index.json',
      sha256: sha(fs.readFileSync(path.join(root, 'data/advanced-search/index.json'))) },
    { id: 'query-builder-index', file: 'data/query-builder/index.json',
      sha256: sha(fs.readFileSync(path.join(root, 'data/query-builder/index.json'))) }
  ],
  inventory: {
    records: records.length, roots: inv.roots, lemmas: inv.lemmas, forms: inv.forms,
    rootless: inv.rootless, withMeaning: inv.withMeaning,
    withoutMeaning: records.length - inv.withMeaning,
    rootsWithMeaningSummary: meanings.meanings.length,
    rootsWithoutMeaningSummary: inv.roots - meanings.meanings.length,
    rootsWithDictionary: inv.rootsWithDictionary,
    bareRoots: bareRoots.length, bareRootList: bareRoots,
    evidenceByType: inv.evidenceByType,
    unsupportedEvidenceTypes: d.evidenceTypes
      .filter((x, i) => !Object.values(rootAttrs).some((a) => a[1][i] > 0))
      .map((x) => x[0]),
    gold: inv.gold, coveragePct: inv.coveragePct,
    declaredCases: cases.length, suggestionTotal,
    surfaces: [...new Set(cases.map((c) => c.surface))].length,
    reasonCounts
  },
  reasons: REASONS.map(([id, label, rule]) => ({ id, label, rule })),
  features: [
    { id: 'reason-classification', label: 'تصنيف سبب الصفر', status: 'supported',
      method: 'ثمانية أسباب بقواعد معلنة على أسطح البحث الرئيسي وباحث الجذور وباحث الكلمات والبحث المتقدم ومنشئ الاستعلامات وبحث الجملة' },
    { id: 'missing-discovery', label: 'اكتشاف البيانات المفقودة', status: 'supported',
      method: 'كل صفر يُسجل محليًا على الجهاز (سطح/استعلام/سبب/نوع مفقود/وقت) بسقف 200 قيدًا، قابل للعرض والتصدير JSON والمسح؛ لا إرسال ولا حساب' },
    { id: 'recorded-suggestions', label: 'اقتراحات مسجلة فقط', status: 'supported',
      method: 'أقرب عرض/جذر مسجل بمسافة تحرير معلنة؛ كل اقتراح سجل حقيقي، ولا اقتراح مولّد' },
    { id: 'recovery-paths', label: 'مسارات الاسترداد', status: 'supported',
      method: 'توسيع معيار، تصفير، روابط باحث الجذور/الكلمات والبحث المتقدم ومنشئ الاستعلامات' },
    { id: 'gap-inventory', label: 'جرد الفجوات المقيس', status: 'supported',
      method: 'معانٍ ومصادر وشواهد صفر وجذور عارية بعدّها من السجلات نفسها' },
    { id: 'auto-add-missing', label: 'إضافة المفقود آليًا', status: 'unsupported',
      method: 'غير مدعومة صراحة: لا جذر أو كلمة أو معنى يدخل بلا مصدر مراجع وقاعدة المقام' }
  ],
  cases,
  limitations: [
    'التصنيف قاعدي معلن على مدخلات السطح، لا حكم لغوي على غياب الكلمة من العربية — الغياب من سجل أرومة فقط.',
    'سجل الاكتشاف محلي على جهاز المستخدم فقط ولا يصل إلى أي خادم؛ مسح بيانات المتصفح يمحوه، والتصدير يدوي.',
    'الاقتراحات قرب رسمي بمسافة تحرير، لا ادعاء صلة دلالية أو اشتقاقية.',
    'الحديث والنقش صفر صريح بلا مصدر موثق مرخّص بعد؛ الشعر والنثر مسجلان من ويكي مصدر العربية CC BY-SA 4.0.',
    '§73-ب و§74 بلا مساس: سلوك اقتراحات البحث الرئيسي القائم لم يتغير.',
    'لا فحص بصري: Chromium بلا رأس لا يعمل في الصندوق، والدليل بنيوي/كود/اختبار والفحص على هاتف المستخدم بعد النشر.'
  ],
  entryCriteria: [
    'جذر مفقود لا يدخل إلا بمصدر معجمي مراجع بترتيب الكتب الحاكم وحالة موثقة، لا من سجل الاكتشاف وحده.',
    'كلمة/معنى مفقود لا يدخل إلا بسجل مصدر صريح ووسم حالة، بلا توليد.',
    'نوع شاهد جديد لا يدخل إلا بمصدر موثق مرخّص بقاعدة المقام في معيار التغطية.'
  ]
};
fs.mkdirSync(path.join(root, 'data/zero-result'), { recursive: true });
fs.writeFileSync(path.join(root, 'data/zero-result/index.json'),
  JSON.stringify({ meta }, null, 1) + '\n');
console.log('zero-result: cases', cases.length, 'suggestions', suggestionTotal,
  'bare', bareRoots.length, 'unsupported', meta.inventory.unsupportedEvidenceTypes.join(','));
