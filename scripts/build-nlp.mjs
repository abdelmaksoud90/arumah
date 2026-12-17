/* Phase 23 — NLP ENGINE: قياس مراحل خط المعالجة من البيانات
   القائمة فقط. لا نموذج خارجي ولا ذكاء اصطناعي مدّعى:
   قواعد وبيانات مسجلة، وكل دقة مقيسة على مدونة المصحف
   أو الذهب المسجل، والقدرات غير المدعومة صريحة. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const sha = (p) => crypto.createHash('sha256').update(fs.readFileSync(path.join(root, p))).digest('hex');

/* نفس تطبيعَي index.html حرفيًا (analyzerNormalize و
   sentenceNormalize) — يُتحقق من تطابق النص في الاختبار. */
function analyzerNormalize(text) {
  return String(text == null ? '' : text)
    .normalize('NFC')
    .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}
function sentenceNormalize(text) {
  return String(text == null ? '' : text)
    .replace(/[ً-ٰٟـ]/g, '')
    .replace(/[ۖ-ۭ]/g, '')
    .replace(/[،.؟]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و')
    .replace(/ئ/g, 'ي')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

const quran = read('data/quran.json');
const verses = quran.verses;
const refs = Object.keys(verses);
let whitespaceTokens = 0, wordTokens = 0, pauseTokens = 0;
const surfaces = new Map();       // رسم سطحي -> عدد
const normForms = new Map();      // صيغة مطبعة (جملة) -> {tokens, surfaces:Set}
const analyzerForms = new Map();  // صيغة مطبعة (محلل) -> tokens
let normDiffTokens = 0;
const normDiffForms = new Set();
for (const ref of refs) {
  const toks = String(verses[ref]).split(/\s+/).filter(Boolean);
  whitespaceTokens += toks.length;
  for (const t of toks) {
    surfaces.set(t, (surfaces.get(t) || 0) + 1);
    const sn = sentenceNormalize(t);
    const an = analyzerNormalize(t);
    if (!sn) { pauseTokens++; continue; }
    wordTokens++;
    let rec = normForms.get(sn);
    if (!rec) { rec = { tokens: 0, surfaces: new Set() }; normForms.set(sn, rec); }
    rec.tokens++; rec.surfaces.add(t);
    analyzerForms.set(an, (analyzerForms.get(an) || 0) + 1);
    if (sn !== an) { normDiffTokens++; normDiffForms.add(t); }
  }
}
let collisionForms = 0, maxSurfaces = 0, collisionTokens = 0;
for (const rec of normForms.values()) {
  if (rec.surfaces.size > 1) { collisionForms++; collisionTokens += rec.tokens; }
  if (rec.surfaces.size > maxSurfaces) maxSurfaces = rec.surfaces.size;
}

const cov = read('data/analyzer-coverage.json').summary;
const lexical = read('data/lexical/index.json');
const lm = lexical.meta;
const wordIndex = read('data/word-index.json');
const posCodes = Object.keys(lexical.posTaxonomy).length;
const formPos = lexical.fieldCompleteness.forms.pos;
const lemmaPos = lexical.fieldCompleteness.lemmas.pos;

const pct = (a, b) => Math.round((a / b) * 10000) / 100;

const meta = {
  phase: 23,
  name: 'NLP ENGINE',
  schemaVersion: 1,
  builtAt: new Date().toISOString(),
  declaration: 'خط معالجة قواعدي/بياناتي بالكامل فوق محركات أرومة القائمة (المحلل والصرف والسجل المعجمي) — لا نموذج خارجي ولا ذكاء اصطناعي، وكل رقم مقيس على مدونة المصحف أو الذهب المسجل، وما لا يُقاس لا يُدّعى.',
  stages: [
    {
      id: 'tokenization', label: 'التقطيع (Tokenization)', status: 'supported',
      method: 'تقسيم على المسافات في الآيات مع إبقاء علامات الوقف رموزًا مستقلة للعرض، وتقسيم نص المستخدم على كل ما ليس حرفًا عربيًا ولا تشكيلًا ولا تطويلًا مع حفظ الرسم الأصلي للعرض.',
      measured: {
        verses: refs.length, whitespaceTokens, wordTokens, pauseMarkTokens: pauseTokens,
        distinctSurfaces: surfaces.size,
        note: 'علامات الوقف رموز عرض لا كلمات مطابقة؛ لا تُحذف من النص المعروض أبدًا.'
      }
    },
    {
      id: 'normalization', label: 'التطبيع (Normalization)', status: 'supported',
      method: 'تطبيعان معلنان للمطابقة في الذاكرة فقط: تطبيع المحلل (تشكيل وهمزات وى/ة) وتطبيع الجملة (يزيد ؤ/ئ وعلامات الوقف والترقيم). النص المخزن والمعروض حرفي دائمًا.',
      measured: {
        distinctSurfaces: surfaces.size,
        sentenceNormalizedForms: normForms.size,
        analyzerNormalizedForms: analyzerForms.size,
        collisionForms, collisionTokens, maxSurfacesPerForm: maxSurfaces,
        normalizerDiffForms: normDiffForms.size, normalizerDiffTokens: normDiffTokens,
        note: 'التصادم = رسوم سطحية مختلفة تطبع لصيغة واحدة (مثل من/منّ)؛ مقيس ومعلن لا مخفي.'
      }
    },
    {
      id: 'root-extraction', label: 'استخراج الجذر (Stemming / Root extraction)', status: 'supported',
      method: 'محلل أرومة القائم: فهرس كلمات مسجل ثم قواعد تجريد معلنة، والجذر الأساسي لا يتغير، والمجهول بثقة صفر بلا جذر مفروض، والحروف بلا جذر.',
      measured: {
        distinctForms: cov.totalDistinctForms, tokens: cov.totalTokens,
        analyzedDistinct: cov.analyzedDistinct, analyzedDistinctPct: cov.analyzedDistinctPct,
        withRootDistinct: cov.withRootDistinct, particleDistinct: cov.withParticleDistinct,
        uncoveredDistinct: cov.uncoveredDistinct, uncoveredTokens: cov.uncoveredTokens,
        goldCovered: cov.goldCoveredDistinct, goldCorrect: cov.goldCorrectDistinct,
        goldCorrectPct: cov.goldCorrectPct, goldCorrectTokensPct: cov.goldCorrectTokensPct,
        wrongDistinct: cov.wrongDistinct, wrongTokens: cov.wrongTokens,
        particleOverride: cov.goldParticleOverrideDistinct,
        note: 'الدقة على الذهب المسجل فقط؛ التغطية على كل صيغ المدونة.'
      }
    },
    {
      id: 'lemmatization', label: 'الرد إلى اللمّة (Lemmatization)', status: 'supported',
      method: 'السجل المعجمي (المرحلة 9): صيغة ← لمّة مسجلة بمصدرها؛ متعددة اللمّات معلنة، وبلا لمّة مسجلة تبقى بلا ردّ لا تخمين.',
      measured: {
        lemmas: lm.lemmas, forms: lm.forms,
        formsLemmaLinked: lm.formsLemmaLinked,
        formsLemmaLinkedPct: pct(lm.formsLemmaLinked, lm.forms),
        formsLemmaAmbiguous: lm.formsLemmaAmbiguous,
        formsUnlinked: lm.forms - lm.formsLemmaLinked,
        note: 'الالتباس = صيغة مرتبطة بأكثر من لمّة مسجلة؛ كل المسارات معروضة.'
      }
    },
    {
      id: 'pos-tagging', label: 'وسم أقسام الكلام (POS tagging)', status: 'supported',
      method: 'تصنيف مسجل في السجل المعجمي بتصنيف موحد، منقول من مصادره لا مولّد بنموذج؛ الغائب صريح null.',
      measured: {
        taxonomyCodes: posCodes,
        lemmaPosPresent: lemmaPos.present, lemmaPosTotal: lemmaPos.total, lemmaPosPct: lemmaPos.pct,
        formPosPresent: formPos.present, formPosTotal: formPos.total, formPosPct: formPos.pct,
        formPosUnknown: formPos.total - formPos.present,
        classCounts: lm.classCounts,
        note: 'لا اتفاقية وسم خارجية مقيسة؛ المقيس اكتمال الوسم المسجل فقط.'
      }
    },
    {
      id: 'morphological-analysis', label: 'التحليل الصرفي (Morphological analysis)', status: 'supported',
      method: 'محرك الصرف (المرحلتان 10–11): مرشحون مرتبون بالجذر واللمّة والصيغة والوزن والزوائد والخصائص، كل حقل بدليله، وفصل معلن بين المسجل والقاعدي وغير المدعوم، وصفر استنتاج ذكاء اصطناعي.',
      measured: {
        wordIndexForms: Object.keys(wordIndex).length,
        formsWithRoot: lm.formsWithRoot,
        note: 'أرقام الالتباس والاكتمال التفصيلية مقيسة في بوابتي المرحلتين 10 و11 ومسجلة في التقرير.'
      }
    },
    {
      id: 'disambiguation', label: 'فض الالتباس الصرفي (Morphological disambiguation)', status: 'partial',
      method: 'ترتيب مرشحين معلن بالدليل المسجل مع إبقاء البدائل ظاهرة؛ لا حسم سياقي بنموذج، والملتبس يبقى موسومًا ملتبسًا.',
      measured: {
        ambiguousLemmaForms: lm.formsLemmaAmbiguous,
        note: 'فض جزئي بالترتيب والدليل فقط؛ الحسم السياقي الكامل غير مدعوم.'
      }
    },
    {
      id: 'ner', label: 'التعرف على الكيانات (NER)', status: 'unsupported',
      method: 'لا مصدر كيانات موثق مرخّص على القرص ولا نموذج؛ أسماء الأعلام المسجلة في السجل المعجمي تصنيف معجمي لا تعرف سياقي.',
      measured: { properNameForms: lm.classCounts['proper-name'], records: 0 }
    },
    {
      id: 'dependency-parsing', label: 'التحليل التبعي (Dependency parsing)', status: 'unsupported',
      method: 'لا مدونة تبعية موثقة مرخّصة على القرص؛ الطبقة النحوية مرحلتها التالية (24) بحدودها المعلنة.',
      measured: { records: 0 }
    },
    {
      id: 'wsd', label: 'فض التباس المعنى (Word Sense Disambiguation)', status: 'unsupported',
      method: 'المعاني المسجلة 9380 حسس على 9290 جذرًا بلا مدونة سياق موسومة؛ لا اختيار معنى سياقي مدّعى.',
      measured: { records: 0 }
    }
  ],
  errorClasses: [
    { label: 'جذر خاطئ على الذهب', distinct: cov.wrongDistinct, tokens: cov.wrongTokens },
    { label: 'صيغة غير مغطاة (مجهولة بلا جذر مفروض)', distinct: cov.uncoveredDistinct, tokens: cov.uncoveredTokens },
    { label: 'تصادم تطبيع (رسوم مختلفة لصيغة واحدة)', distinct: collisionForms, tokens: collisionTokens },
    { label: 'صيغة ملتبسة اللمّة', distinct: lm.formsLemmaAmbiguous, tokens: null },
    { label: 'صيغة بلا وسم قسم كلام مسجل', distinct: formPos.total - formPos.present, tokens: null },
    { label: 'تجاوز حرف بجذر (override)', distinct: cov.goldParticleOverrideDistinct, tokens: cov.goldParticleOverrideTokens }
  ],
  limitations: [
    'كل الدقة مقيسة على مدونة المصحف والذهب المسجل؛ لا تعميم مدّعى على نصوص أخرى.',
    'التطبيع للمطابقة في الذاكرة فقط؛ النص المعروض والمخزن حرفي، وعلامات الوقف محفوظة.',
    'فض الالتباس ترتيب بالدليل المسجل لا حسم سياقي؛ البدائل تبقى ظاهرة.',
    'الكيانات والتبعية وفض التباس المعنى غير مدعومة صراحة حتى يدخل مصدر موثق مرخّص بقاعدة المقام.',
    'لا نموذج خارجي ولا ذكاء اصطناعي في أي مرحلة؛ قواعد وبيانات مسجلة فقط.'
  ],
  sources: [
    { file: 'data/quran.json', sha256: sha('data/quran.json') },
    { file: 'data/analyzer-coverage.json', sha256: sha('data/analyzer-coverage.json') },
    { file: 'data/lexical/index.json', sha256: sha('data/lexical/index.json') },
    { file: 'data/word-index.json', sha256: sha('data/word-index.json') }
  ]
};

const outDir = path.join(root, 'data/nlp');
fs.mkdirSync(outDir, { recursive: true });
fs.writeFileSync(path.join(outDir, 'index.json'), JSON.stringify({ meta }, null, 1) + '\n');
console.log(JSON.stringify({
  verses: refs.length, whitespaceTokens, wordTokens, pauseTokens,
  surfaces: surfaces.size, sentenceForms: normForms.size, analyzerForms: analyzerForms.size,
  collisionForms, maxSurfaces, normDiffForms: normDiffForms.size, normDiffTokens,
  gold: cov.goldCorrectDistinct + '/' + cov.goldCoveredDistinct,
  wrong: cov.wrongDistinct + '/' + cov.wrongTokens,
  lemmaLinked: lm.formsLemmaLinked + '/' + lm.forms,
  posCodes, formPos: formPos.present + '/' + formPos.total
}, null, 1));
