// build-semantic.mjs — النظام الدلالي Phase 15
// (data/semantic/<حرف-الجذر-الأول>.json + index.json)
//
// يبني طبقة دلالية من البيانات المصدَّرة الموجودة فقط:
// - حسس الجذر: ملخصات data/meanings.json (307، بوسمها
//   «ملخص بالمعنى»/«ملخص تحريري» وكتابها ورابطها) + حسس
//   الجذور العشرة الموثّقة (30، 29 منها «مسودة — لم تُراجَع»
//   بلا اقتباس فتبقى مسودة موسومة) + gloss العشرة.
// - حسس اللمّات: معاني لمّات Phase 9 المسجلة فقط (60)،
//   بأول آية شاهدًا حيث سُجّلت (حس سياقي قرآني).
// - النواة الدلالية: فقط حيث يقول الملخص صراحة «أصل الجذر
//   يدل على…» (مستخرجة من الملخص بمصدره) أو gloss الموثّق
//   (وسم مشروع) — مقاييس اللغة غير موجود على القرص فلا
//   يُدّعى، والباقي null صريح.
// - الحقول الدلالية: تصنيف تحريري معلن بالكلمة المفتاحية
//   على نص المعنى الموثق وحده (ملخص/gloss/حس)، كل إسناد
//   بمقتطف دليل حرفي من ذلك النص ووسم «تحريري» — ليس
//   تصنيفًا منقولًا من معجم ولا يُعرض كذلك.
// - العلاقات: استخراج صريح النمط من نصوص مقتطفات المعاجم
//   فقط (ضد/نقيض/خلاف = تضاد، «بمعنى واحد» = ترادف،
//   «نوع/جنس من» = عموم، «من الأضداد» = أضداد/تعدد معنى)،
//   كل علاقة بمقتطف دليل حرفي من المقتطف وكتابه ورابطه
//   وقاعدة استخراجها المسماة. الفاعل مقيّد بحروف الجذر
//   حتى لا يلتقط كلمة سابقة غريبة. العكس (تضاد متماثل،
//   خصوص من عموم) مشتق موسوم بنفس الدليل. الجزء/الكل
//   (meronym/holonym): لا نمط صريح موثوق في النصوص فعددها
//   صفر موسوم غير مدعوم — لا علاقة مخترعة.
// - روابط الصيغ الخلافية/النسبة (Phase 7) علاقات «مرتبط —
//   نسبة موثقة» بمصادرها، لا تُسمى ترادفًا دلاليًا.
// - المسافة الدلالية: كمية مقيسة معرّفة = 1 − Jaccard
//   مجموعتي الحقول التحريرية المسندة بدليل؛ الأقرب خمسة
//   جذور بحقول مشتركة، موسومة مقيسة على حقول تحريرية،
//   ليست حقيقة لغوية مدعاة. «معانٍ قريبة» هي هؤلاء الأقرب
//   بوسم مشتق، لا ترادفًا.
// - تعدد المعنى: جذر بحسس مسجلة متعددة أو سجل أضداد.
//
// التشغيل: node scripts/build-semantic.mjs
// يُستدعى بعد build-lexical + build-meanings.

import { readFileSync, writeFileSync, readdirSync, mkdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import { createHash } from 'node:crypto';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const dataDir = join(projectRoot, 'data');
const outDir = join(dataDir, 'semantic');

function readJson(path) { return JSON.parse(readFileSync(path, 'utf8')); }
function fail(msg) { console.error('خطأ: ' + msg); process.exit(1); }

const roots = readJson(join(dataDir, 'roots.json'));
const meanings = readJson(join(dataDir, 'meanings.json')).meanings || [];
const meaningByRoot = new Map(meanings.map((m) => [m.root, m]));
const wordIndex = readJson(join(dataDir, 'word-index.json'));

function readLexical(kind) {
  const dir = join(dataDir, 'lexical', kind);
  const records = [];
  for (const file of readdirSync(dir).filter((f) => f.endsWith('.json')).sort()) {
    const shard = readJson(join(dir, file));
    if (!Array.isArray(shard.records)) fail('شظية معجمية بلا records: ' + kind + '/' + file);
    records.push(...shard.records);
  }
  return records;
}
const lemmas = readLexical('lemmas');
const lemmaMeaningByRoot = new Map();
for (const l of lemmas) {
  if (!l.meaning) continue;
  if (!lemmaMeaningByRoot.has(l.root)) lemmaMeaningByRoot.set(l.root, []);
  lemmaMeaningByRoot.get(l.root).push(l);
}

const rootByHyphen = new Map(roots.map((r) => [(r.letters || []).join('-'), r]));

// ——— تطبيع للمطابقة فقط (النص المعروض/الدليل حرفي) ———
const DIAC = /[\u064b-\u0652\u0670\u0640]/;
function normalizeWithMap(text) {
  let out = '';
  const map = [];
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (DIAC.test(ch)) continue;
    out += ch;
    map.push(i);
  }
  return { text: out, map };
}
function stripDiac(t) { return normalizeWithMap(t).text; }
function fold(t) {
  return stripDiac(t)
    .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي');
}
function snippet(original, norm, start, end, pad) {
  const a = Math.max(0, start - pad);
  const b = Math.min(norm.text.length, end + pad);
  const oa = norm.map[a] != null ? norm.map[a] : 0;
  const ob = norm.map[b - 1] != null ? norm.map[b - 1] + 1 : original.length;
  return original.slice(oa, ob).replace(/\s+/g, ' ').trim();
}

// ——— الحقول الدلالية التحريرية (كلمة مفتاحية في نص موثق) ———
const FIELDS = [
  { id: 'religion', label: 'العبادة والدين', keywords: ['الله', 'العبادة', 'الإيمان', 'الكفر', 'الصلاة', 'القرآن', 'النبي', 'الرسول', 'الجنة', 'الملائكة', 'المعبود', 'التقوى', 'الوحي'] },
  { id: 'knowledge', label: 'العلم والمعرفة', keywords: ['العلم', 'المعرفة', 'اليقين', 'الجهل', 'الحكمة', 'العقل', 'الفهم', 'الإدراك', 'الخبر'] },
  { id: 'speech', label: 'الكلام والقول والكتابة', keywords: ['الكلام', 'القول', 'الحديث', 'الدعاء', 'اللسان', 'النطق', 'البيان', 'الكتابة', 'التدوين', 'القراءة'] },
  { id: 'human-body', label: 'الإنسان والجسد', keywords: ['الإنسان', 'الرجل', 'المرأة', 'الجسد', 'القلب', 'اليد', 'العين', 'الرأس', 'الدم', 'النفس'] },
  { id: 'nature', label: 'الطبيعة والماء والأرض', keywords: ['الماء', 'الأرض', 'السماء', 'الشمس', 'القمر', 'الريح', 'البحر', 'النبات', 'الشجر', 'المطر', 'النهر'] },
  { id: 'motion', label: 'الحركة والانتقال', keywords: ['المجيء', 'الذهاب', 'السير', 'الحركة', 'السفر', 'الرجوع', 'الخروج', 'الدخول', 'الإتيان', 'المسافة'] },
  { id: 'power-war', label: 'القوة والسلطة والحرب', keywords: ['الملك', 'السلطان', 'القوة', 'الحرب', 'العدو', 'النصر', 'القتال', 'الجيش', 'السيادة', 'القهر'] },
  { id: 'wealth', label: 'المال والكسب', keywords: ['المال', 'البيع', 'الشراء', 'التجارة', 'الغنى', 'الفقر', 'الرزق', 'الكسب'] },
  { id: 'ethics', label: 'الأخلاق والصفات', keywords: ['الخير', 'الشر', 'الحق', 'الباطل', 'العدل', 'الظلم', 'الكرم', 'البخل', 'الصدق', 'الكذب', 'العطف', 'الرحمة'] },
  { id: 'time', label: 'الزمن', keywords: ['اليوم', 'الليل', 'النهار', 'الوقت', 'الدهر', 'الأبد', 'الساعة', 'الزمان'] },
  { id: 'place', label: 'المكان والموضع', keywords: ['المكان', 'الموضع', 'الدار', 'البيت', 'البلد', 'القرية', 'الطريق', 'المسكن'] },
  { id: 'gathering', label: 'الجمع والفرقة', keywords: ['الجمع', 'الجماعة', 'الفرقة', 'الاجتماع', 'التفرق', 'الضم', 'الاجتماع'] },
  { id: 'life-death', label: 'الحياة والموت', keywords: ['الحياة', 'الموت', 'الحي', 'الميت', 'القتل', 'الهلاك'] },
  { id: 'food-drink', label: 'الطعام والشراب', keywords: ['الطعام', 'الشراب', 'الأكل', 'الشرب', 'السوائل'] },
];

function fieldAssignments(texts) {
  // texts: [{text, kind}] نصوص موثقة فقط
  const out = [];
  for (const f of FIELDS) {
    for (const kw of f.keywords) {
      let hit = null;
      const kwRe = new RegExp('(?<![\\u0621-\\u064a])' + kw + '(?![\\u0621-\\u064a])');
      for (const t of texts) {
        const mm = t.text.match(kwRe);
        if (mm) { hit = { t, idx: mm.index }; break; }
      }
      if (hit) {
        const a = Math.max(0, hit.idx - 40);
        const b = Math.min(hit.t.text.length, hit.idx + kw.length + 40);
        out.push({
          field: f.id, label: f.label, keyword: kw,
          evidenceSnippet: hit.t.text.slice(a, b).replace(/\s+/g, ' ').trim(),
          sourceText: hit.t.kind, status: 'editorial-keyword',
        });
        break; // إسناد واحد لكل حقل بأول كلمة مفتاحية شاهدة
      }
    }
  }
  return out;
}

// ——— استخراج العلاقات الصريح من مقتطفات المعاجم ———
const STOP = new Set(['ما', 'من', 'أن', 'إن', 'لا', 'هو', 'هي', 'في', 'على', 'إلى', 'عن', 'غير', 'كل', 'أي', 'ذو', 'ذات', 'بين', 'بعد', 'قبل', 'عند', 'لدى', 'نحو', 'مثل', 'قوله', 'قال', 'يقول', 'يقال', 'وهو', 'وهي', 'وما', 'ولا', 'فلا', 'ألا', 'إلا', 'حتى', 'إذا', 'لو', 'لم', 'لن', 'قد', 'لقد', 'كان', 'يكون', 'كون', 'شيء', 'الشيء', 'أمر', 'الأمر', 'رجل', 'الرجل', 'واحد', 'الواحد', 'جمع', 'الجمع', 'اسم', 'الاسم', 'معنى', 'المعنى', 'أصل', 'الأصل', 'باب', 'الباب', 'موضع', 'الموضع', 'كذا', 'ذلك', 'هذا', 'هذه', 'تلك', 'الذي', 'التي', 'الذين', 'منه', 'منها', 'فيه', 'فيها', 'عليه', 'عليها', 'إليه', 'إليها', 'به', 'بها', 'له', 'لها', 'معه', 'معها', 'أيضا', 'الناس', 'القوم', 'بالفتح', 'بالكسر', 'بالضم', 'الصحاح', 'اللسان', 'القاموس', 'المحكم', 'التهذيب', 'أفخر']);
function cleanToken(tok) {
  let t = tok.replace(/^[({}[\]"«»*]+/, '').replace(/[({}[\]"«»*،؛.:]+$/, '');
  if (t.startsWith('وال') && t.length > 4) t = t.slice(1);
  if (t.startsWith('وقد') && t.length > 5) t = t.slice(3);
  return t;
}
function stripArticle(tok) {
  let t = tok;
  if (t.startsWith('وال') && t.length > 4) t = t.slice(3);
  else if (t.startsWith('ال') && t.length > 3) t = t.slice(2);
  else if (t.startsWith('و') && t.length > 2) t = t.slice(1);
  return t;
}
function subjectBelongsToRoot(subject, rootHyphen) {
  const letters = rootHyphen.split('-').map((c) => fold(c));
  let s = fold(stripArticle(subject));
  if (!s) return false;
  if (s[0] === letters[0]) return true;
  // سوابق اشتقاق شائعة واحدة: ت/م/ي/ن/ا/س ثم أول حرف الجذر
  if ('تمنياس'.includes(s[0]) && s[1] === letters[0]) return true;
  if (s.startsWith('است') && s[3] === letters[0]) return true;
  return false;
}
function resolveTargetRoot(target) {
  const base = fold(stripArticle(target));
  const candidates = [target, stripArticle(target), base, 'ال' + base];
  for (const c of candidates) {
    if (wordIndex[c]) return wordIndex[c];
  }
  return null;
}

const REL_PATTERNS = [
  { type: 'antonym', rule: 'ضد-صريح', re: /([^\s:،؛.(){}]{2,20})\s*[:：]?\s*(?:وهو\s+|وهي\s+)?ضدّ?\s+([^\s:،؛.(){}]{2,20})/g },
  { type: 'antonym', rule: 'نقيض-صريح', re: /([^\s:،؛.(){}]{2,20})\s*[:：]?\s*نقيض\s+([^\s:،؛.(){}]{2,20})/g },
  { type: 'antonym', rule: 'خلاف-صريح', re: /([^\s:،؛.(){}]{2,20})\s*[:：]\s*خلاف\s+([^\s:،؛.(){}]{2,20})/g },
  { type: 'hypernym', rule: 'نوع/جنس-من', re: /([^\s:،؛.(){}]{2,20})\s*(?:أيضا\s*)?[:：]?\s*(?:وهو\s+|وهي\s+)?(?:نوع|جنس)\s+من\s+([^\s:،؛.(){}]{2,20})/g },
];

function extractRelations(rootHyphen, excerpts) {
  const byKey = new Map();
  function add(rel) {
    const key = [rel.type, fold(stripArticle(rel.subject)), fold(stripArticle(rel.target))].join('|');
    const prev = byKey.get(key);
    if (prev) {
      if (!prev.sources.some((s) => s.book === rel.book && s.sourceUrl === rel.sourceUrl)) {
        prev.sources.push({ book: rel.book, sourceUrl: rel.sourceUrl, evidenceSnippet: rel.evidenceSnippet, rule: rel.rule });
      }
      return;
    }
    rel.sources = [{ book: rel.book, sourceUrl: rel.sourceUrl, evidenceSnippet: rel.evidenceSnippet, rule: rel.rule }];
    delete rel.book; delete rel.sourceUrl; delete rel.evidenceSnippet; delete rel.rule;
    byKey.set(key, rel);
  }
  for (const e of excerpts) {
    const original = e.text || '';
    if (!original) continue;
    const norm = normalizeWithMap(original);
    for (const p of REL_PATTERNS) {
      p.re.lastIndex = 0;
      let m;
      while ((m = p.re.exec(norm.text)) !== null) {
        const subject = cleanToken(m[1]);
        const target = cleanToken(m[2]);
        if (!subject || !target) continue;
        if (subject.length > 10 || target.length > 10) continue;
        if (STOP.has(subject) || STOP.has(stripArticle(subject))) continue;
        if (STOP.has(target) || STOP.has(stripArticle(target))) continue;
        if (fold(stripArticle(subject)) === fold(stripArticle(target))) continue;
        if (!/^[\u0621-\u064a]+$/.test(stripArticle(subject))) continue;
        if (!/^[\u0621-\u064a]+$/.test(stripArticle(target))) continue;
        if (p.type !== 'hypernym' && !subjectBelongsToRoot(subject, rootHyphen)) continue;
        if (p.type === 'hypernym' && !subjectBelongsToRoot(subject, rootHyphen)) continue;
        add({
          type: p.type, subject, target,
          targetRoot: resolveTargetRoot(target),
          status: 'extracted-explicit', rule: p.rule,
          evidenceSnippet: snippet(original, norm, m.index, m.index + m[0].length, 45),
          book: e.book, sourceUrl: e.source,
        });
      }
    }
    // ترادف صريح: «X وY بمعنى واحد» (توكنان متجاوران فقط)
    const synRe = /([^\s:،؛.(){}]{2,20})\s+و([^\s:،؛.(){}]{2,20})\s+بمعنى واحد/g;
    let sm;
    while ((sm = synRe.exec(norm.text)) !== null) {
      const a = cleanToken(sm[1]);
      const b = cleanToken(sm[2]);
      if (!a || !b || STOP.has(a) || STOP.has(b)) continue;
      if (a.length > 10 || b.length > 10) continue;
      if (!/^[\u0621-\u064a]+$/.test(stripArticle(a))) continue;
      if (!/^[\u0621-\u064a]+$/.test(stripArticle(b))) continue;
      if (!subjectBelongsToRoot(a, rootHyphen)) continue;
      if (fold(stripArticle(a)) === fold(stripArticle(b))) continue;
      add({
        type: 'synonym', subject: a, target: b,
        targetRoot: resolveTargetRoot(b),
        status: 'extracted-explicit', rule: 'بمعنى-واحد',
        evidenceSnippet: snippet(original, norm, sm.index, sm.index + sm[0].length, 45),
        book: e.book, sourceUrl: e.source,
      });
    }
    // أضداد: «من الأضداد» — تعدد معنى متضاد داخل اللفظة
    const addadRe = /من الأضداد/g;
    let am;
    while ((am = addadRe.exec(norm.text)) !== null) {
      add({
        type: 'addad', subject: rootHyphen, target: rootHyphen,
        targetRoot: rootHyphen,
        status: 'extracted-explicit', rule: 'من-الأضداد',
        evidenceSnippet: snippet(original, norm, am.index, am.index + am[0].length, 70),
        book: e.book, sourceUrl: e.source,
      });
      break; // سجل أضداد واحد لكل مقتطف؛ الدمج يجمع الكتب
    }
  }
  return [...byKey.values()];
}

// ——— قراءة مقتطفات المعاجم ———
const lexDir = join(dataDir, 'lexicons');
const excerptsByRoot = new Map();
let excerptTotal = 0;
for (const file of readdirSync(lexDir).filter((f) => f.endsWith('.json') && f !== 'index.json').sort()) {
  for (const rec of readJson(join(lexDir, file))) {
    excerptsByRoot.set(rec.root, rec.excerpts || []);
    excerptTotal += (rec.excerpts || []).length;
  }
}

// ——— بناء سجلات الجذور ———
const records = [];
for (const r of roots) {
  const hyphen = (r.letters || []).join('-');
  const meaning = meaningByRoot.get(hyphen) || null;
  const senses = [];
  if (meaning) {
    senses.push({
      id: 'sense:' + hyphen + ':root-meaning',
      level: 'root',
      text: meaning.summary,
      source: meaning.book,
      sourceUrl: meaning.source,
      quoteType: meaning.summaryType === 'editorial' ? 'ملخص تحريري' : 'ملخص بالمعنى',
      status: meaning.summaryType === 'editorial' ? 'editorial-summary' : 'quoted-summary',
      evidence: { kind: 'dictionary-quote', note: 'الاقتباس الحرفي الكامل في قسم «المعاني» من data/meanings.json' },
    });
  }
  if (r.gloss) {
    senses.push({
      id: 'sense:' + hyphen + ':gloss',
      level: 'root',
      text: r.gloss,
      source: 'SRC-PROJECT-ORIGINAL',
      sourceUrl: null,
      quoteType: 'موجز مشروع',
      status: 'project-gloss',
      evidence: { kind: 'project-record', note: 'gloss الجذر الموثّق في data/roots.json بلا نسبة معجمية مدعاة' },
    });
  }
  (r.senses || []).forEach((s, i) => {
    senses.push({
      id: 'sense:' + hyphen + ':hand-' + i,
      level: 'root',
      text: s.text,
      source: s.source,
      sourceUrl: null,
      quote: s.quote || '',
      quoteType: s.quoteType,
      status: s.quote ? 'hand-sense-quoted' : 'draft-unreviewed',
      evidence: { kind: s.quote ? 'hand-quote' : 'none', note: s.quote ? 'اقتباس يدوي مسجل في data/roots.json' : 'مسودة — لم تُراجَع: بلا اقتباس، لا تُعرض كموثّقة' },
    });
  });
  for (const l of lemmaMeaningByRoot.get(hyphen) || []) {
    senses.push({
      id: 'sense:' + l.id,
      level: 'lemma',
      lemma: l.lemma,
      lemmaId: l.id,
      text: l.meaning,
      source: (l.source || []).join(' + '),
      sourceUrl: null,
      quoteType: 'معنى لمّة مسجل',
      status: 'lemma-meaning-recorded',
      evidence: {
        kind: l.evidence && l.evidence.firstVerse ? 'quran-context' : 'project-record',
        firstVerse: l.evidence && l.evidence.firstVerse ? l.evidence.firstVerse : null,
        note: l.evidence && l.evidence.firstVerse
          ? 'حس سياقي: أول ورود قرآني مسجل لللمّة ' + l.evidence.firstVerse
          : 'معنى لمّة من صيغ الجذر الموثّق اليدوية، بلا شاهد آية مسجل',
      },
    });
  }

  // النواة الدلالية
  let core = null;
  if (meaning) {
    const m = meaning.summary.match(/^أصل الجذر يدل على\s+([^؛.]+)/);
    if (m) {
      core = {
        text: m[1].trim(),
        status: 'extracted-from-summary',
        source: meaning.book,
        sourceUrl: meaning.source,
        evidenceSnippet: meaning.summary.slice(0, 160),
        note: 'مستخرجة من صياغة ملخص المعنى الموثق، ليست نص مقاييس اللغة (غير موجود على القرص)',
      };
    }
  }
  if (!core && r.gloss) {
    core = {
      text: r.gloss,
      status: 'project-gloss',
      source: 'SRC-PROJECT-ORIGINAL',
      sourceUrl: null,
      evidenceSnippet: r.gloss,
      note: 'موجز مشروع للجذر الموثّق، بلا نسبة إلى مقاييس اللغة',
    };
  }

  // الحقول من نصوص موثقة فقط
  const fieldTexts = [];
  if (meaning) fieldTexts.push({ text: meaning.summary, kind: 'meaning-summary' });
  if (r.gloss) fieldTexts.push({ text: r.gloss, kind: 'gloss' });
  for (const s of r.senses || []) if (s.quote) fieldTexts.push({ text: s.text, kind: 'hand-sense' });
  const fields = fieldAssignments(fieldTexts);

  // العلاقات المستخرجة + روابط النسبة الموثقة
  const relations = extractRelations(hyphen, excerptsByRoot.get(hyphen) || []);
  for (const v of r.variants || []) {
    relations.push({
      type: 'related-attribution',
      subject: hyphen, target: v.form, targetRoot: hyphen,
      status: 'documented-attribution',
      sources: [{
        book: ((v.sources && v.sources.variantBooks) || []).join('، ') || 'معاجم مسجلة',
        sourceUrl: null,
        evidenceSnippet: v.note || '',
        rule: 'صيغة-خلافية-موثقة',
      }],
      note: 'رابط نسبة/صيغة خلافية موثق (Phase 7)، ليس ترادفًا دلاليًا',
    });
  }
  for (const v of r.attributionNotes || []) {
    relations.push({
      type: 'related-attribution',
      subject: hyphen, target: v.form || v.root || hyphen, targetRoot: hyphen,
      status: 'documented-attribution',
      sources: [{
        book: ((v.sources && v.sources.variantBooks) || []).join('، ') || 'معاجم مسجلة',
        sourceUrl: null,
        evidenceSnippet: v.note || '',
        rule: 'ملاحظة-نسبة-موثقة',
      }],
      note: 'ملاحظة نسبة موثقة (Phase 7)، ليست ترادفًا دلاليًا',
    });
  }

  records.push({
    root: hyphen,
    letters: r.letters,
    tier: r.tier || 'basic',
    core,
    senses,
    fields,
    relations,
    nearest: [], // تُملأ بعد حساب الحقول كلها
    polysemy: senses.filter((s) => s.level === 'root').length > 1 ||
      relations.some((x) => x.type === 'addad'),
  });
}

// ——— عكس العلاقات المتماثلة/العموم (مشتق موسوم بنفس الدليل) ———
const recordByRoot = new Map(records.map((x) => [x.root, x]));
let inverseCount = 0;
for (const rec of records) {
  for (const rel of [...rec.relations]) {
    if (!rel.targetRoot || rel.targetRoot === rec.root) continue;
    const targetRec = recordByRoot.get(rel.targetRoot);
    if (!targetRec) continue;
    let invType = null;
    if (rel.type === 'antonym') invType = 'antonym';
    else if (rel.type === 'synonym') invType = 'synonym';
    else if (rel.type === 'hypernym') invType = 'hyponym';
    if (!invType) continue;
    const exists = targetRec.relations.some((x) =>
      x.type === invType &&
      fold(stripArticle(x.subject)) === fold(stripArticle(rel.target)) &&
      fold(stripArticle(x.target)) === fold(stripArticle(rel.subject)));
    if (exists) continue;
    targetRec.relations.push({
      type: invType,
      subject: rel.target, target: rel.subject,
      targetRoot: rec.root,
      status: 'derived-inverse',
      sources: rel.sources,
      note: 'عكس مشتق من علاقة مستخرجة صريحة في جذر ' + rec.root + ' بنفس الدليل، ليس استخراجًا مستقلًا',
    });
    inverseCount++;
  }
}

// ——— المسافة الدلالية المقيسة على الحقول التحريرية ———
const withFields = records.filter((x) => x.fields.length);
for (const rec of withFields) {
  const mine = new Set(rec.fields.map((f) => f.field));
  const scored = [];
  for (const other of withFields) {
    if (other.root === rec.root) continue;
    const theirs = new Set(other.fields.map((f) => f.field));
    const shared = [...mine].filter((f) => theirs.has(f));
    if (!shared.length) continue;
    const union = new Set([...mine, ...theirs]).size;
    const distance = Math.round((1 - shared.length / union) * 1000) / 1000;
    scored.push({ root: other.root, distance, sharedFields: shared });
  }
  scored.sort((a, b) => a.distance - b.distance || a.root.localeCompare(b.root, 'ar'));
  rec.nearest = scored.slice(0, 5);
  for (const n of rec.nearest) {
    rec.relations.push({
      type: 'near-meaning',
      subject: rec.root, target: n.root, targetRoot: n.root,
      status: 'derived-shared-fields',
      distance: n.distance,
      sharedFields: n.sharedFields,
      sources: rec.fields.filter((f) => n.sharedFields.includes(f.field)).map((f) => ({
        book: 'تصنيف تحريري بالكلمة المفتاحية',
        sourceUrl: null,
        evidenceSnippet: f.evidenceSnippet,
        rule: 'حقل-مشترك:' + f.label,
      })),
      note: 'معنى قريب مشتق من حقول تحريرية مشتركة مسندة بدليل؛ مسافة مقيسة 1−Jaccard، ليست ترادفًا ولا حقيقة لغوية مدعاة',
    });
  }
}

// ——— إحصاءات ———
const relByType = {};
const relByStatus = {};
let senseTotal = 0, fieldTotal = 0, coreTotal = 0;
for (const rec of records) {
  senseTotal += rec.senses.length;
  fieldTotal += rec.fields.length;
  if (rec.core) coreTotal++;
  for (const rel of rec.relations) {
    relByType[rel.type] = (relByType[rel.type] || 0) + 1;
    relByStatus[rel.status] = (relByStatus[rel.status] || 0) + 1;
  }
}
const fieldCounts = {};
for (const rec of records) for (const f of rec.fields) fieldCounts[f.field] = (fieldCounts[f.field] || 0) + 1;

// ——— كتابة الشظايا بحرف الجذر الأول ———
mkdirSync(outDir, { recursive: true });
const shards = new Map();
for (const rec of records) {
  const letter = rec.letters[0];
  if (!shards.has(letter)) shards.set(letter, []);
  shards.get(letter).push(rec);
}
const shardMeta = [];
for (const letter of [...shards.keys()].sort()) {
  const list = shards.get(letter).sort((a, b) => a.root.localeCompare(b.root, 'ar'));
  const payload = JSON.stringify({ letter, count: list.length, roots: list });
  writeFileSync(join(outDir, letter + '.json'), payload);
  shardMeta.push({
    letter, file: letter + '.json', roots: list.length,
    bytes: Buffer.byteLength(payload),
    sha256: createHash('sha256').update(payload).digest('hex'),
  });
}
const index = {
  meta: {
    phase: 15, name: 'SEMANTIC SYSTEM', schemaVersion: 1,
    builtAt: new Date().toISOString(),
    shardKey: 'first root letter',
    roots: records.length,
    rootsWithMeaningSense: records.filter((x) => x.senses.some((s) => s.id.endsWith(':root-meaning'))).length,
    rootsWithSenses: records.filter((x) => x.senses.length).length,
    senses: senseTotal,
    lemmaSenses: records.reduce((n, x) => n + x.senses.filter((s) => s.level === 'lemma').length, 0),
    draftSenses: records.reduce((n, x) => n + x.senses.filter((s) => s.status === 'draft-unreviewed').length, 0),
    cores: coreTotal,
    fieldAssignments: fieldTotal,
    rootsWithFields: withFields.length,
    fieldCounts,
    fields: FIELDS.map((f) => ({ id: f.id, label: f.label, keywords: f.keywords })),
    relationsByType: relByType,
    relationsByStatus: relByStatus,
    inverseRelations: inverseCount,
    meronym: 0, holonym: 0,
    excerptsScanned: excerptTotal,
    polysemyRoots: records.filter((x) => x.polysemy).length,
    definitions: {
      field: 'تصنيف تحريري معلن: حقل يُسند فقط إذا ظهرت كلمته المفتاحية في نص معنى موثق (ملخص/موجز/حس مقتبس)، والمقتطف دليل الإسناد؛ ليس تصنيفًا منقولًا من معجم',
      distance: 'مسافة دلالية مقيسة = 1 − Jaccard مجموعتي الحقول التحريرية المسندة بدليل لجذرين؛ كمية معرّفة على تصنيف تحريري، ليست درجة تشابه لغوية مدعاة',
      core: 'نواة فقط من صياغة «أصل الجذر يدل على…» في ملخص موثق أو موجز مشروع للموثّق؛ مقاييس اللغة غير موجود على القرص فلا يُنسب إليه شيء',
      relation: 'علاقة مستخرجة بنمط صريح من نص مقتطف معجمي بمقتطف دليل حرفي وكتاب ورابط وقاعدة مسماة؛ العكس مشتق موسوم بنفس الدليل؛ الجزء/الكل بلا نمط صريح موثوق فصفر غير مدعوم',
      sense: 'حس = سجل معنى واحد بمصدره ووسمه؛ الكلمة ≠ الحس: لمّة واحدة قد تحمل حسًا مسجلًا واحدًا هنا، والجذر قد يحمل حسسًا متعددة (تعدد معنى)',
    },
    sources: ['SRC-LEXICON-DATASET-HF', 'SRC-PROJECT-ORIGINAL', 'SRC-QURAN-CORPUS-DD'],
  },
  shards: shardMeta,
};
writeFileSync(join(outDir, 'index.json'), JSON.stringify(index, null, 1));
console.log('semantic: roots=' + records.length + ' senses=' + senseTotal +
  ' cores=' + coreTotal + ' fields=' + fieldTotal + '/' + withFields.length + ' roots' +
  ' relations=' + JSON.stringify(relByType) + ' statuses=' + JSON.stringify(relByStatus) +
  ' shards=' + shardMeta.length);
