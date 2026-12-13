/* Phase 25 — DIACRITIZATION: استرجاع التشكيل من الصيغ
   المشكولة المسجلة فقط — رسوم مدوّنة المصحف كما هي حرفيًا،
   والصيغة المشكولة في السجل المعجمي، وأمثلة الأوزان اليدوية.
   لا توليد ولا تخمين: المفتاح غير المسجل «غير مسجل» صراحة،
   والالتباس يُعرض بكل مرشحيه مرتبين بالتكرار المسجل.
   نص المصحف لا يُمس ولا يُطبَّع في التخزين أو العرض؛
   التطبيع للمفتاح في الذاكرة فقط. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex');
const pct = (a, b) => Math.round((a / b) * 10000) / 100;

/* نفس تطبيع المحلل في index.html حرفيًا — مفتاح البحث */
function analyzerNormalize(text) {
  return String(text == null ? '' : text)
    .normalize('NFC')
    .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}
/* كشف رمز الوقف المستقل فقط — لا يغيّر أي نص مخزن */
function isWaqfOnly(text) {
  return !String(text || '')
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[ۖ-ۭ]/g, '')
    .replace(/[،.؟]/g, '')
    .trim();
}

const quran = read('data/quran.json');
const wordIndex = read('data/word-index.json');
const patterns = read('data/patterns.json');
const lexicalIndex = read('data/lexical/index.json');

/* key -> { root, candidates: Map form -> cand } */
const keys = new Map();
function keyRec(key) {
  if (!keys.has(key)) keys.set(key, { root: null, candidates: new Map() });
  return keys.get(key);
}
function candRec(key, form) {
  const rec = keyRec(key);
  if (!rec.candidates.has(form)) {
    rec.candidates.set(form, {
      form, freq: 0, firstVerse: null, sources: new Set(), root: null, pattern: null
    });
  }
  return rec.candidates.get(form);
}

/* 1) رسوم مدوّنة المصحف — الصيغة كما في الآية حرفيًا */
let verses = 0, spaceTokens = 0, waqfTokens = 0, corpusTokens = 0;
const surfaces = new Set();
for (const [ref, text] of Object.entries(quran.verses)) {
  verses++;
  for (const tok of String(text).split(/\s+/).filter(Boolean)) {
    spaceTokens++;
    if (isWaqfOnly(tok)) { waqfTokens++; continue; }
    corpusTokens++;
    surfaces.add(tok);
    const c = candRec(analyzerNormalize(tok), tok);
    c.freq++;
    if (!c.firstVerse) c.firstVerse = ref;
    c.sources.add('quran-corpus');
  }
}

/* 2) الصيغة المشكولة في السجل المعجمي */
const formsDir = path.join(root, 'data/lexical/forms');
const formFiles = fs.readdirSync(formsDir).filter((f) => f.endsWith('.json')).sort();
let lexicalForms = 0, lexicalVocalized = 0, lexicalKeyMismatch = 0;
const lexicalKeys = new Set();
const lexicalUnvocalizedKeys = new Set();
for (const file of formFiles) {
  const data = read('data/lexical/forms/' + file);
  for (const r of data.records) {
    lexicalForms++;
    lexicalKeys.add(r.normalizedForm);
    if (!r.vocalizedForm) { lexicalUnvocalizedKeys.add(r.normalizedForm); continue; }
    lexicalVocalized++;
    if (analyzerNormalize(r.vocalizedForm) !== r.normalizedForm) lexicalKeyMismatch++;
    const c = candRec(r.normalizedForm, r.vocalizedForm);
    c.sources.add('lexical');
    if (!c.root && r.root) c.root = r.root;
    if (!c.firstVerse && r.evidence && r.evidence.firstVerse) c.firstVerse = r.evidence.firstVerse;
  }
}

/* 3) أمثلة الأوزان اليدوية المشكولة */
let handVariants = 0, handExamples = 0;
for (const p of patterns.patterns) {
  for (const v of p.variants || []) {
    handVariants++;
    for (const ex of v.examples || []) {
      handExamples++;
      const c = candRec(analyzerNormalize(ex.word), ex.word);
      c.sources.add('hand-pattern');
      if (!c.root && ex.root) c.root = ex.root;
      if (!c.pattern) c.pattern = p.name + ' — ' + v.label;
    }
  }
}

/* جذر المفتاح من فهرس الكلمات حيث سُجل */
let wordIndexKeys = 0, wordIndexCovered = 0;
for (const [key, rootName] of Object.entries(wordIndex)) {
  wordIndexKeys++;
  if (keys.has(key)) {
    wordIndexCovered++;
    if (!keys.get(key).root) keys.get(key).root = rootName;
  }
}

/* إحصاءات الالتباس والدقة المقيسة */
const ambiguity = new Map(); /* candidateCount -> {keys, tokens} */
let totalCandidates = 0, majorityTokens = 0, uniqueTokens = 0, maxCandidates = 0, maxKey = null;
const sourceCandidateCounts = { 'quran-corpus': 0, lexical: 0, 'hand-pattern': 0 };
let handOnlyCandidates = 0, lexicalOnlyCandidates = 0;
for (const [key, rec] of keys) {
  const cands = [...rec.candidates.values()];
  totalCandidates += cands.length;
  const keyTokens = cands.reduce((s, c) => s + c.freq, 0);
  majorityTokens += Math.max(...cands.map((c) => c.freq));
  if (cands.length === 1) uniqueTokens += keyTokens;
  if (cands.length > maxCandidates) { maxCandidates = cands.length; maxKey = key; }
  if (!ambiguity.has(cands.length)) ambiguity.set(cands.length, { keys: 0, tokens: 0 });
  const a = ambiguity.get(cands.length);
  a.keys++; a.tokens += keyTokens;
  for (const c of cands) {
    for (const s of c.sources) sourceCandidateCounts[s]++;
    if (c.sources.size === 1 && c.sources.has('hand-pattern')) handOnlyCandidates++;
    if (c.sources.size === 1 && c.sources.has('lexical')) lexicalOnlyCandidates++;
  }
}
const ambiguityDist = [...ambiguity.entries()].sort((a, b) => a[0] - b[0])
  .map(([candidates, v]) => ({
    candidates, keys: v.keys, keysPct: pct(v.keys, keys.size),
    tokens: v.tokens, tokensPct: pct(v.tokens, corpusTokens)
  }));

let lexicalKeysCovered = 0;
for (const k of lexicalKeys) if (keys.has(k)) lexicalKeysCovered++;
let unvocalizedCovered = 0;
for (const k of lexicalUnvocalizedKeys) if (keys.has(k)) unvocalizedCovered++;

/* الشظايا بحرف المفتاح الأول */
const outDir = path.join(root, 'data/diacritization');
fs.mkdirSync(outDir, { recursive: true });
for (const f of fs.readdirSync(outDir)) fs.unlinkSync(path.join(outDir, f));
const shards = new Map();
for (const [key, rec] of [...keys.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ar'))) {
  const letter = key[0];
  if (!shards.has(letter)) shards.set(letter, {});
  const candidates = [...rec.candidates.values()]
    .sort((a, b) => b.freq - a.freq || a.form.localeCompare(b.form, 'ar'))
    .map((c) => ({
      form: c.form,
      freq: c.freq || null,
      firstVerse: c.firstVerse,
      sources: [...c.sources].sort(),
      root: c.root,
      pattern: c.pattern
    }));
  shards.get(letter)[key] = { root: rec.root, candidates };
}
const shardList = [];
for (const [letter, records] of [...shards.entries()].sort((a, b) => a[0].localeCompare(b[0], 'ar'))) {
  const file = letter + '.json';
  const body = JSON.stringify({ letter, count: Object.keys(records).length, records });
  fs.writeFileSync(path.join(outDir, file), body);
  shardList.push({
    letter, file, keys: Object.keys(records).length,
    bytes: Buffer.byteLength(body),
    sha256: crypto.createHash('sha256').update(body).digest('hex')
  });
}

const index = {
  meta: {
    phase: 25,
    name: 'DIACRITIZATION',
    schemaVersion: 1,
    builtAt: new Date().toISOString(),
    declaration: 'التشكيل يُسترجع من الصيغ المشكولة المسجلة فقط: رسوم مدوّنة المصحف كما هي حرفيًا، والصيغة المشكولة في السجل المعجمي، وأمثلة الأوزان اليدوية. لا توليد ولا تخمين؛ المفتاح غير المسجل «غير مسجل» صراحة، والملتبس يُعرض بكل مرشحيه مرتبين بالتكرار المسجل في المدوّنة بلا حسم سياقي. نص المصحف لا يُمس: التطبيع لمفتاح البحث في الذاكرة فقط، والصيغة المعروضة هي الرسم المسجل نفسه.',
    keyMethod: 'مفتاح البحث = تطبيع المحلل القائم (حذف التشكيل والوقف والتطويل، أإآٱ ← ا، ى ← ي، ة ← ه) على إدخال المستخدم فقط؛ الصيغ المرشحة مخزنة ومعروضة كما سُجلت حرفيًا.',
    sources: [
      { id: 'quran-corpus', label: 'رسوم مدوّنة المصحف', file: 'data/quran.json', sha256: sha('data/quran.json') },
      { id: 'lexical', label: 'الصيغة المشكولة في السجل المعجمي', file: 'data/lexical/index.json', sha256: sha('data/lexical/index.json') },
      { id: 'hand-pattern', label: 'أمثلة الأوزان اليدوية المشكولة', file: 'data/patterns.json', sha256: sha('data/patterns.json') },
      { id: 'word-index', label: 'فهرس الكلمات — جذر المفتاح', file: 'data/word-index.json', sha256: sha('data/word-index.json') }
    ],
    inventory: {
      verses, spaceTokens, waqfTokens, corpusTokens,
      surfaceSpellings: surfaces.size,
      keys: keys.size,
      candidates: totalCandidates,
      sourceCandidateCounts,
      handOnlyCandidates, lexicalOnlyCandidates,
      handVariants, handExamples,
      lexicalForms, lexicalVocalized, lexicalKeyMismatch,
      shards: shardList.length
    },
    coverage: {
      wordIndexKeys, wordIndexCovered, wordIndexCoveredPct: pct(wordIndexCovered, wordIndexKeys),
      lexicalKeys: lexicalKeys.size, lexicalKeysCovered,
      lexicalKeysCoveredPct: pct(lexicalKeysCovered, lexicalKeys.size),
      lexicalUnvocalizedKeys: lexicalUnvocalizedKeys.size,
      lexicalUnvocalizedCovered: unvocalizedCovered
    },
    ambiguity: ambiguityDist,
    accuracy: {
      definition: 'دقة الأغلبية على توكنات المدوّنة: لكل مفتاح يُختار المرشح الأعلى تكرارًا مسجلًا، والدقة = مجموع تكرارات المرشحين المختارين ÷ كل توكنات المدوّنة. قياس داخل المدوّنة نفسها لا ذهب خارجي؛ المرشح اليدوي/المعجمي بلا تكرار مدوّنة لا يدخل البسط.',
      majorityTokens, corpusTokens, majorityPct: pct(majorityTokens, corpusTokens),
      uniqueKeyTokens: uniqueTokens, uniqueKeyTokensPct: pct(uniqueTokens, corpusTokens),
      ambiguousTokens: corpusTokens - uniqueTokens,
      ambiguousTokensPct: pct(corpusTokens - uniqueTokens, corpusTokens),
      maxCandidates, maxKey
    },
    features: [
      { id: 'recorded-restore', label: 'استرجاع التشكيل من صيغ مسجلة', status: 'supported',
        method: 'مفتاح مطبّع ← كل الصيغ المشكولة المسجلة له بمصدرها وتكرارها وأول موضعها' },
      { id: 'multiple-analyses', label: 'التحليلات المتعددة والالتباس', status: 'supported',
        method: 'كل المرشحين معروضون مرتبين بالتكرار؛ لا اختيار صامت عند التعدد' },
      { id: 'context-disambiguation', label: 'فض الالتباس بالسياق', status: 'partial',
        method: 'ترتيب بالتكرار المسجل فقط؛ لا نموذج سياقي ولا حسم نحوي — المرشح الأول الأكثر ورودًا لا «الصحيح» بالضرورة' },
      { id: 'generated-vocalization', label: 'تشكيل مولّد لغير المسجل', status: 'unsupported',
        method: 'غير مدعوم صراحة: غير المسجل يبقى «غير مسجل»؛ أي توليد مستقبلي يجب أن يُوسم مولّدًا غير مثبت ولا يُحسب دليلًا' },
      { id: 'validation', label: 'التحقق', status: 'supported',
        method: 'إعادة حساب مستقلة: كل مرشح قرآني رسم موجود في آيته الأولى، ومفتاحه يطابق تطبيعه، والالتباس والدقة معاد حسابهما من الآيات' }
    ],
    limitations: [
      'التغطية مدوّنة المصحف والسجل المعجمي والأمثلة اليدوية فقط؛ كلمة عربية خارجها «غير مسجل» ولو كانت صحيحة التشكيل في معجم آخر.',
      'دقة الأغلبية قياس داخل المدوّنة نفسها بلا ذهب خارجي؛ لا تُدّعى دقة على نصوص خارج المدوّنة.',
      'الترتيب بالتكرار لا يفض الالتباس سياقيًا: المرشح الأول الأكثر ورودًا في المصحف، وقد يكون غيره هو المقصود في جملة المستخدم.',
      'المفتاح يطوي أإآٱ وى/ي وة/ه، فمفاتيح مختلفة الرسم قد تجتمع ومرشحوها يظهرون معًا موسومين بمصدرهم.',
      'المرشح اليدوي من أمثلة الأوزان بلا تكرار مدوّنة ولا موضع آية؛ موسوم بمصدره ووزنه.',
      'ترخيص النسخة الرقمية للمدوّنة Unknown كما في سجل المصادر؛ استعمال قائم بلا توسيع ولا ادعاء قانونية.'
    ],
    entryCriteria: [
      'مصدر تشكيل جديد يدخل بقاعدة مقام التغطية فقط: مصدر مسمى وترخيص موثق ونسخة رقمية محددة قبل أي استيراد.',
      'نموذج فض التباس سياقي يدخل بذهب قياس مستقل معلن ودقة مقيسة عليه، ويبقى المرشحون المسجلون معروضين بلا إخفاء.',
      'أي تشكيل مولّد يُوسم «مولّد — غير مثبت» في كل مسار عرض ونسخ، ولا يُحسب في التغطية أو الدقة.'
    ],
    shards: shardList
  }
};
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify(index, null, 1));
console.log(JSON.stringify({
  keys: keys.size, candidates: totalCandidates, corpusTokens, surfaces: surfaces.size,
  ambiguity: ambiguityDist, majorityPct: index.meta.accuracy.majorityPct,
  uniqueKeyTokensPct: index.meta.accuracy.uniqueKeyTokensPct,
  wordIndexCovered, wordIndexKeys, lexicalKeysCovered, lexicalKeys: lexicalKeys.size,
  handOnlyCandidates, lexicalOnlyCandidates, lexicalKeyMismatch,
  shards: shardList.length, shardBytes: shardList.reduce((s, x) => s + x.bytes, 0)
}, null, 1));
