/* Phase 30 — بناء طبقة منشئ الاستعلامات: كتالوج حقول
   ومعاملات ومجموعة استعلامات منطقية معلنة تُحسب من سجلات
   البحث المتقدم المسجلة نفسها، بلا بيانات جديدة وبلا توليد. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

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
  for (const r of Object.keys(s.rootAttrs)) rootAttrs[r] = s.rootAttrs[r];
}
const stripMarks = (s) => String(s == null ? '' : s).normalize('NFC')
  .replace(/[ً-ٰٟـۖ-ۭ]/g, '').trim();
const norm = (s) => stripMarks(s).replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه').trim();
const compact = (s) => norm(String(s == null ? '' : s).replace(/[-\s]/g, ''));
const tokens = (s) => norm(s).split(/[^\p{L}\p{N}]+/u).filter(Boolean);
function lev(a, b) {
  const x = Array.from(a), y = Array.from(b);
  let prev = y.map((_, j) => j + 1); prev.unshift(0);
  for (let i = 1; i <= x.length; i++) {
    const cur = [i];
    for (let j = 1; j <= y.length; j++) {
      cur[j] = Math.min(prev[j] + 1, cur[j - 1] + 1, prev[j - 1] + (x[i - 1] === y[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[y.length];
}
const records = encoded.map((r) => {
  const rootName = r[3] >= 0 ? d.roots[r[3]] : null;
  const type = r[0] === 0 ? 'root' : (r[0] === 1 ? 'lemma' : 'form');
  const normalized = r[2] || norm(r[1]);
  return {
    id: type === 'root' ? 'root:' + rootName : (type === 'lemma' ? 'lemma:' + rootName + ':' + r[4] : 'form:' + normalized),
    type, display: r[1], normalized, root: rootName, lemma: r[4],
    pattern: r[5] >= 0 ? d.patterns[r[5]] : null,
    posCodes: d.pos[r[6]] ? d.pos[r[6]].split('+') : [],
    frequency: r[7], firstVerse: r[8], verseCount: r[9],
    meaning: r[10], meaningBook: r[11], meaningStatus: r[12],
    sources: d.sources[r[13]] ? d.sources[r[13]].split('+') : [],
    attestation: d.attestations[r[14]], lexicalClass: d.classes[r[15]]
  };
});
const attrs = (r) => (r.root ? rootAttrs[r.root] : null);
function freqBand(f) {
  if (f == null) return 'unrecorded';
  if (f === 0) return 'zero';
  if (f === 1) return '1';
  if (f <= 5) return '2-5';
  if (f <= 20) return '6-20';
  if (f <= 100) return '21-100';
  return '101+';
}
function fieldValues(r, scope) {
  const a = attrs(r);
  const all = {
    root: [r.root, r.root ? r.root.replace(/-/g, '') : null],
    word: [r.display, r.normalized],
    lemma: [r.lemma],
    meaning: [r.meaning, r.meaningBook],
    pattern: [r.pattern],
    source: r.sources.concat(a ? a[4] : []),
    dictionary: a ? a[0].map((i) => d.books[i][1]).concat(a[0].map((i) => d.books[i][0])) : [],
    evidence: a ? d.evidenceTypes.filter((x, i) => a[1][i] > 0).map((x) => x[1]) : [],
    context: [r.firstVerse]
  };
  const vals = scope && scope !== 'all' ? (all[scope] || [])
    : Object.keys(all).reduce((acc, k) => acc.concat(all[k]), []);
  return vals.filter(Boolean);
}
function textScore(r, c) {
  const q = String(c.value || '').trim();
  if (!q) return -1;
  let best = -1;
  for (const v of fieldValues(r, c.scope || 'all')) {
    const raw = String(v).normalize('NFC'), qRaw = q.normalize('NFC');
    let score = -1;
    if (c.mode === 'exact') { if (raw === qRaw || compact(raw) === compact(q)) score = 100; }
    else if (c.mode === 'diacritics') { if (raw.includes(qRaw)) score = raw === qRaw ? 100 : (raw.indexOf(qRaw) === 0 ? 80 : 60); }
    else if (c.mode === 'unvocalized') {
      const a = stripMarks(raw), b = stripMarks(q);
      if (b && a.includes(b)) score = a === b ? 100 : (a.indexOf(b) === 0 ? 80 : 60);
    } else if (c.mode === 'normalized') {
      const aT = tokens(raw), qT = tokens(q);
      if (qT.length && qT.every((t) => aT.includes(t))) score = norm(raw) === norm(q) ? 100 : 70;
    } else if (c.mode === 'fuzzy') {
      const qn = norm(q), limit = Array.from(qn).length >= 8 ? 2 : 1;
      if (Array.from(qn).length >= 4) {
        for (const t of tokens(raw).concat([norm(raw).replace(/\s+/g, '')])) {
          const dist = lev(qn, t);
          if (dist <= limit) score = Math.max(score, dist === 0 ? 100 : 40);
        }
      }
    } else {
      const na = norm(raw), nb = norm(q);
      if (nb && na.includes(nb)) score = na === nb ? 100 : (na.indexOf(nb) === 0 ? 80 : 60);
    }
    if (score > best) best = score;
  }
  return best;
}
function conditionMatches(r, c) {
  const a = attrs(r), v = c.value;
  switch (c.field) {
    case 'text': return textScore(r, c) >= 0;
    case 'type': return r.type === v;
    case 'root': return compact(r.root || '') === compact(v);
    case 'rootType': return v === 'rootless' ? !r.root : (!!r.root && r.root.split('-').length === Number(v));
    case 'pattern': return v === '__none__' ? !r.pattern : r.pattern === v;
    case 'pos': return v === '__none__' ? r.posCodes.length === 0 : r.posCodes.includes(v);
    case 'lexicalClass': return r.lexicalClass === v;
    case 'source': return r.sources.concat(a ? a[4] : []).includes(v);
    case 'dictionary': return !!(a && a[0].some((i) => d.books[i][0] === v));
    case 'evidence': return !!(a && a[1][d.evidenceTypes.findIndex((x) => x[0] === v)] > 0);
    case 'field': return !!(a && a[2].some((i) => d.fields[i][0] === v));
    case 'period': return !!(a && a[3].some((i) => d.periods[i][0] === v));
    case 'freqBand': return freqBand(r.frequency) === v;
    case 'minFreq': return r.frequency != null && r.frequency >= Number(v);
    case 'maxFreq': return r.frequency != null && r.frequency <= Number(v);
    case 'verse': return v === 'has' ? !!r.firstVerse : !r.firstVerse;
    case 'verseRef': return r.firstVerse === v;
    case 'meaning': return v === 'has' ? !!r.meaning : !r.meaning;
    default: return false;
  }
}
function evalNode(r, node) {
  if (node.kind === 'condition') {
    const m = conditionMatches(r, node);
    return node.not ? !m : m;
  }
  const vals = node.children.map((ch) => evalNode(r, ch));
  const m = node.op === 'or' ? vals.some(Boolean) : vals.every(Boolean);
  return node.not ? !m : m;
}
function textScoreSum(r, node) {
  if (node.kind === 'condition') {
    if (node.field !== 'text' || node.not) return 0;
    const s = textScore(r, node);
    return s > 0 ? s : 0;
  }
  return node.children.reduce((acc, ch) => acc + textScoreSum(r, ch), 0);
}
const typeOrder = { root: 0, lemma: 1, form: 2 };
function runQuery(tree) {
  return records.filter((r) => evalNode(r, tree))
    .map((r) => ({ r, score: textScoreSum(r, tree) }))
    .sort((x, y) => y.score - x.score || ((y.r.frequency || 0) - (x.r.frequency || 0)) ||
      typeOrder[x.r.type] - typeOrder[y.r.type] ||
      x.r.display.localeCompare(y.r.display, 'ar') ||
      (x.r.id < y.r.id ? -1 : (x.r.id > y.r.id ? 1 : 0)))
    .map((x) => x.r);
}
const C = (field, value, extra) => Object.assign({ kind: 'condition', field, value }, extra || {});
const G = (op, children, extra) => Object.assign({ kind: 'group', op, children }, extra || {});
const QUERY_SET = [
  ['مثال المرحلة: ثلاثي وفاعل وحقل الحركة', G('and', [C('rootType', '3'), C('pattern', 'فاعل'), C('field', 'motion')])],
  ['ك-ت-ب أو ب-ك-و', G('or', [C('root', 'ك-ت-ب'), C('root', 'ب-ك-و')])],
  ['فاعل وليس حقل الكلام', G('and', [C('pattern', 'فاعل'), C('field', 'speech', { not: true })])],
  ['ليس (حرف أو ضمير)', G('or', [C('lexicalClass', 'particle'), C('lexicalClass', 'pronoun')], { not: true })],
  ['(ك-ت-ب على فاعل) أو (ب-ك-و بمعنى)', G('or', [
    G('and', [C('root', 'ك-ت-ب'), C('pattern', 'فاعل')]),
    G('and', [C('root', 'ب-ك-و'), C('meaning', 'has')])])],
  ['جذور رباعية بشاهد قرآني', G('and', [C('type', 'root'), C('rootType', '4'), C('evidence', 'quran')])],
  ['خماسي أو بلا جذر', G('or', [C('rootType', '5'), C('rootType', 'rootless')])],
  ['نص كلمة كتاب تام أو وزن مفعول', G('or', [
    C('text', 'كتاب', { scope: 'word', mode: 'exact' }), C('pattern', 'مفعول')])],
  ['معنى جزئي الكتابة وليس نوع جذر', G('and', [
    C('text', 'الكتابة', { scope: 'meaning', mode: 'partial' }), C('type', 'root', { not: true })])],
  ['في لسان العرب وليس في المفردات', G('and', [
    C('dictionary', 'SRC-DICT-LISAN'), C('dictionary', 'SRC-DICT-MUFRADAT', { not: true })])],
  ['شاهد حديثي أو نقشي (فارغ صادق)', G('or', [C('evidence', 'hadith'), C('evidence', 'inscription')])],
  ['تكرار 101+ و(حقل العلم أو الكلام)', G('and', [C('freqBand', '101+'),
    G('or', [C('field', 'knowledge'), C('field', 'speech')])])],
  ['أفعال تكرارها 21–100 بلا معنى', G('and', [
    C('pos', 'verb'), C('minFreq', 21), C('maxFreq', 100), C('meaning', 'none')])],
  ['أول ورود 2:2 أو 112:1', G('or', [C('verseRef', '2:2'), C('verseRef', '112:1')])],
  ['ليس بلا وزن وليس بلا قسم كلام وليس بلا ورود', G('and', [
    C('pattern', '__none__', { not: true }), C('pos', '__none__', { not: true }),
    C('verse', 'none', { not: true })])],
  ['فترة مقترحة حديثة وحقل الحركة', G('and', [C('period', 'proposed-modern'), C('field', 'motion')])],
  ['مصدر المدوّنة القرآنية وصنف حرف', G('and', [
    C('source', 'SRC-QURAN-CORPUS-DD'), C('lexicalClass', 'particle')])],
  ['نص تقريبي كثاب أو نص معنى التدوين بلا تشكيل', G('or', [
    C('text', 'كثاب', { scope: 'word', mode: 'fuzzy' }),
    C('text', 'التدوين', { scope: 'meaning', mode: 'unvocalized' })])],
  ['مجموعة متداخلة: (ثلاثي أو رباعي) وفاعل وليس (حقل الحرب أو المال)', G('and', [
    G('or', [C('rootType', '3'), C('rootType', '4')]), C('pattern', 'فاعل'),
    G('or', [C('field', 'power-war'), C('field', 'wealth')], { not: true })])],
  ['جذر غير موجود أو كمبيوتر نصًا (فارغ صادق)', G('or', [
    C('root', 'ز-ز-ز-ز'), C('text', 'كمبيوتر', { scope: 'word', mode: 'exact' })])]
];
const querySet = QUERY_SET.map(([label, tree]) => {
  const hits = runQuery(tree);
  return { label, tree, count: hits.length,
    idsSha256: sha(Buffer.from(hits.map((r) => r.id).join('\n'), 'utf8')) };
});
const o = adv.meta.options;
const meta = {
  phase: 30, name: 'QUERY BUILDER', schemaVersion: 1,
  builtAt: new Date().toISOString(),
  declaration: 'منشئ استعلامات منطقي فوق سجلات البحث المتقدم المسجلة نفسها (30,194 سجلًا): مجموعات «و/أو» متداخلة ونفي على الشرط أو المجموعة، بعدد كلي دقيق وترتيب حتمي معلن وتصفح يستوعب الكل بلا إسقاط صامت، وكل نتيجة بمصدرها، وحالة الاستعلام قابلة للمشاركة في هاش الرابط. الاستعلام الفارغ أو غير الصالح خطأ معلن لا نتيجة، والفارغ الصادق صفر بلا نتيجة مولّدة. بحث الرئيسية والبحث المتقدم بلا مساس.',
  method: 'كل شرط يقابل معيارًا مسجلًا في طبقة البحث المتقدم (نوع، جذر، نوع جذر بعدد حروفه المسجلة أو بلا جذر، وزن، قسم كلام، صنف، مصدر، معجم حاضر فيه الجذر، نوع شاهد للجذر، حقل دلالي تحريري، فترة مسجلة/مقترحة، شريط/حدا تكرار، ورود آية وأول ورود، معنى مسجل، أو نص بمجال ونمط مطابقة معلنين). المجموعة «و» تتطلب كل أبنائها و«أو» أيًّا منهم، والنفي يعكس الشرط أو المجموعة، والتقييم على كل سجل مسجل بلا حذف وبلا توليد. خصائص المعجم/الشاهد/الحقل/الفترة خصائص جذر السجل كما في البحث المتقدم، لا ادعاء ورود كل صيغة في كل كتاب أو شاهد.',
  ranking: 'مجموع درجات شروط النص الموجبة تنازليًا (تام 100، بادئة 80، كلمات مطبّعة 70، جزئي 60، تقريبي 40 لكل شرط)، ثم التكرار المسجل تنازليًا، ثم النوع جذر/لمّة/صيغة، ثم العرض أبجديًا، ثم المعرف.',
  sources: [{ id: 'advanced-search-index', file: 'data/advanced-search/index.json',
    sha256: sha(fs.readFileSync(path.join(root, 'data/advanced-search/index.json'))) }],
  inventory: {
    records: records.length,
    roots: records.filter((r) => r.type === 'root').length,
    lemmas: records.filter((r) => r.type === 'lemma').length,
    forms: records.filter((r) => r.type === 'form').length,
    rootless: records.filter((r) => !r.root).length,
    rootTypes: { '3': records.filter((r) => r.root && r.root.split('-').length === 3).length,
      '4': records.filter((r) => r.root && r.root.split('-').length === 4).length,
      '5': records.filter((r) => r.root && r.root.split('-').length === 5).length },
    gold: adv.meta.inventory.gold, coveragePct: adv.meta.inventory.coveragePct
  },
  fields: [
    { id: 'text', label: 'نص بمجال ونمط مطابقة', kind: 'text' },
    { id: 'type', label: 'النوع', kind: 'select', values: [['root', 'جذر'], ['lemma', 'لمّة'], ['form', 'صيغة']] },
    { id: 'root', label: 'الجذر', kind: 'input' },
    { id: 'rootType', label: 'نوع الجذر', kind: 'select',
      values: [['3', 'ثلاثي'], ['4', 'رباعي'], ['5', 'خماسي'], ['rootless', 'بلا جذر مسجل']] },
    { id: 'pattern', label: 'الوزن', kind: 'select',
      values: [['__none__', 'بلا وزن مسجل']].concat(o.patterns.map((x) => [x[0], x[0] + ' (' + x[1] + ')'])) },
    { id: 'pos', label: 'قسم الكلام', kind: 'select',
      values: [['__none__', 'بلا قسم كلام مسجل']].concat(o.pos.map((x) => [x[0], x[1] + ' (' + x[2] + ')'])) },
    { id: 'lexicalClass', label: 'الصنف', kind: 'select',
      values: o.classes.map((x) => [x[0], x[0] + ' (' + x[1] + ')']) },
    { id: 'source', label: 'المصدر', kind: 'select', values: o.sources.map((x) => [x[0], x[0] + ' (' + x[1] + ')']) },
    { id: 'dictionary', label: 'المعجم الحاضر فيه الجذر', kind: 'select',
      values: o.dictionaries.map((x) => [x[0], x[1] + ' (' + x[2] + ')']) },
    { id: 'evidence', label: 'نوع الشاهد للجذر', kind: 'select',
      values: o.evidenceTypes.map((x) => [x[0], x[1] + ' (' + x[2] + ')']) },
    { id: 'field', label: 'الحقل الدلالي التحريري', kind: 'select',
      values: o.fields.map((x) => [x[0], x[1] + ' (' + x[2] + ')']) },
    { id: 'period', label: 'الفترة التاريخية المسجلة', kind: 'select',
      values: o.periods.map((x) => [x[0], x[1] + ' (' + x[2] + ')']) },
    { id: 'freqBand', label: 'شريط التكرار', kind: 'select',
      values: o.freqBands.map((x) => [x[0], x[1] + ' (' + x[2] + ')']) },
    { id: 'minFreq', label: 'أقل تكرار مسجل', kind: 'number' },
    { id: 'maxFreq', label: 'أكبر تكرار مسجل', kind: 'number' },
    { id: 'verse', label: 'ورود آية', kind: 'select',
      values: [['has', 'بأول ورود مسجل'], ['none', 'بلا ورود مسجل']] },
    { id: 'verseRef', label: 'أول ورود بعينه', kind: 'input' },
    { id: 'meaning', label: 'المعنى المسجل', kind: 'select',
      values: [['has', 'بمعنى مسجل'], ['none', 'بلا معنى مسجل']] }
  ],
  querySet,
  features: [
    { label: 'مجموعات و/أو متداخلة', status: 'supported', method: 'مجموعة جذرية ومجموعات فرعية بمعامل و/أو، تقييم كامل على كل سجل مسجل' },
    { label: 'نفي شرط أو مجموعة', status: 'supported', method: 'عكس نتيجة الشرط أو المجموعة قبل دمجها في أبيها' },
    { label: 'حالة قابلة للمشاركة', status: 'supported', method: 'شجرة الاستعلام في هاش الرابط #qb/ بترميز JSON آمن للرابط، وتُستعاد عند الفتح' },
    { label: 'عدد كلي وتصفح كامل', status: 'supported', method: 'عدد دقيق و50 نتيجة في الصفحة بترتيب حتمي معلن بلا إسقاط صامت' },
    { label: 'استعلام فارغ أو غير صالح', status: 'supported', method: 'خطأ معلن بلا تشغيل وبلا نتيجة؛ مجموعة فارغة أو حقل/قيمة مجهولة أو هاش تالف تُرفض صراحة' },
    { label: 'بحث رئيسية ومتقدم قائمان', status: 'supported', method: 'سطح إضافي يعيد استعمال سجلات البحث المتقدم ومعاييره، بلا تغيير منطق أي بحث قائم' }
  ],
  limitations: [
    'السجلات بيانات أرومة الحالية فقط؛ غياب نتيجة لا يعني غيابها من العربية.',
    'خصائص المعجم والشاهد والحقل والفترة خصائص جذر السجل، لا ورود صيغة بعينها في كل كتاب أو شاهد.',
    'الحقل الدلالي تحريري بالكلمة المفتاحية على جذور ذات معنى موثق فقط، والفترة المقترحة فرضية موسومة.',
    'الحديث والنقش صفر والشعر والنثر مسجلان صريح «لا مصدر موثق مرخّص بعد» حتى يدخل مصدر بقاعدة المقام.',
    'التقريبي مسافة تحرير معلنة لا تصحيح ذكي ولا ذكاء اصطناعي، ودرجة النص مجموع معلن لا احتمال إحصائي.',
    '§73-ب و§74 باقيتان كما هما بلا رقعة منفردة في هذه المرحلة.'
  ],
  entryCriteria: [
    'أي حقل شرط جديد يدخل فقط من بيانات مسجلة بمصدرها وطريقته المعلنة.',
    'أي مصدر شاهد جديد يدخل بقاعدة مقام التغطية: ترخيص ومصدر موثقان قبل أي استيراد.'
  ]
};
fs.mkdirSync(path.join(root, 'data/query-builder'), { recursive: true });
fs.writeFileSync(path.join(root, 'data/query-builder/index.json'),
  JSON.stringify({ meta }, null, 1) + '\n');
console.log('query-builder meta:', records.length, 'records,', querySet.length, 'declared queries');
for (const q of querySet) console.log(q.count, q.label);
