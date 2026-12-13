// test-morphology.mjs — اختبارات محرك الصرف المنظم (Phase 10)
// يستخرج نواة المحلل من index.html ويختبر المرشحين والسمات
// والأدلة وعدم فرض تحليل على المجهول، مع سجلات Phase 9 الحقيقية.
import { readFileSync, existsSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const root = join(__dirname, '..');
const html = readFileSync(join(root, 'index.html'), 'utf8');
const m = html.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//);
if (!m) { console.error('✗ ANALYZER markers missing'); process.exit(1); }
const ctx = { console }; vm.createContext(ctx); vm.runInContext(m[1], ctx);
const wordIndex = JSON.parse(readFileSync(join(root, 'data/word-index.json'), 'utf8'));
const roots = JSON.parse(readFileSync(join(root, 'data/roots.json'), 'utf8'));
const lemmaMap = JSON.parse(readFileSync(join(root, 'data/analyzer-lemmas.json'), 'utf8'));
const rootIndex = ctx.analyzerBuildRootIndex(roots);
let checks = 0, failures = 0;
function check(cond, msg) { checks++; if (cond) console.log('✓ ' + msg); else { failures++; console.error('✗ ' + msg); } }
function lexicalFor(word) {
  const key = ctx.analyzerNormalize(word);
  const candidates = [key];
  if (key.startsWith('ال') && key.length > 2) candidates.push(key.slice(2));
  else candidates.push('ال' + key);
  for (const cand of candidates) {
    const file = join(root, 'data/lexical/forms', cand.slice(0, 2) + '.json');
    if (!existsSync(file)) continue;
    const rec = JSON.parse(readFileSync(file, 'utf8')).records.find((r) => r.normalizedForm === cand);
    if (rec) return { [key]: rec };
  }
  return {};
}
function analyze(word) {
  return ctx.analyzeText(word, wordIndex, rootIndex, lemmaMap, lexicalFor(word)).analyses[0];
}
function primary(word) { return analyze(word).morphology.candidates[0]; }

const kitab = primary('الكتاب');
check(kitab.root === 'ك-ت-ب' && kitab.lemma === 'كتاب' && kitab.pattern === 'فعال', 'الكتاب: جذر ولمّة ووزن');
check(kitab.segmentation.prefixes.join('') === 'ال' && kitab.segmentation.infixes.some((x) => x.text === 'ا'), 'الكتاب: سابقة وزيادة داخلية');
check(kitab.features.definiteness.value === 'معرفة' && kitab.evidence.length >= 3, 'الكتاب: تعريف وأدلة');

const kataba = analyze('كتب');
check(kataba.morphology.candidates.length >= 2, 'كتب: احتمالات لمّة مرتبة');
check(kataba.morphology.candidates[0].rank === 1 && kataba.morphology.candidates[1].rank === 2, 'كتب: ترتيب المرشحين');
check(kataba.morphology.candidates.every((c) => c.root === 'ك-ت-ب'), 'كتب: لا جذر بديل مخترع');

const yabkun = primary('يبكون');
check(yabkun.root === 'ب-ك-و' && yabkun.lemma === null && yabkun.pattern === null, 'يبكون: جذر ناقص ولمّة/وزن غير مسجلين بصدق');
check(yabkun.features.tense.value === 'مضارع' && yabkun.features.number.value === 'جمع' && yabkun.features.mood.value === 'مرفوع', 'يبكون: زمن وعدد وصيغة من النهاية');

const waswas = analyze('وسوس');
check(waswas.recorded === 'و-س-س', 'وسوس: الجذر الأساسي لم يتغير');
check(waswas.morphology.candidates.some((c) => c.root === 'و-س-و-س' && c.status === 'alternative'), 'وسوس: الرباعي المكرر احتمال بديل موثق');

const quran = primary('قرآن');
check(quran.root === 'ق-ر-أ' && quran.rootClass.classes.includes('مهموز'), 'قرآن: معالجة همزة');

const yastakhrijun = primary('يستخرجون');
check(yastakhrijun.root === 'خ-ر-ج' && yastakhrijun.features.person.value === 'الغائب' && yastakhrijun.features.gender.value === 'مذكر', 'يستخرجون: شخص وجنس وعدد');

const unknown = primary('كمبيوتر');
check(unknown.kind === 'unknown' && unknown.root === null && unknown.confidence.score === 0, 'كمبيوتر: لا تحليل قسري');
check(Object.values(unknown.features).every((f) => f.value === null), 'كمبيوتر: كل السمات غير محسومة');

const particle = primary('لا');
check(particle.kind === 'particle' && particle.root === null && particle.posCodes.length >= 1, 'لا: حرف بلا جذر');
const pronoun = primary('هو');
check(pronoun.kind === 'pronoun' && pronoun.root === null, 'هو: ضمير بلا جذر');

for (const word of ['الكتاب', 'كتب', 'يبكون', 'وسوس', 'قرآن', 'يستخرجون', 'كمبيوتر', 'لا', 'هو']) {
  const a = analyze(word);
  check(!!a.morphology && a.morphology.schemaVersion === 1 && a.morphology.candidates.length >= 1, word + ': بنية صرفية كاملة');
  check(a.morphology.candidates.every((c) => c.confidence && c.evidence.length && c.features && c.segmentation), word + ': ثقة وأدلة وسمات وتقطيع لكل مرشح');
}

// — Phase 11: الصرف المتقدم —
function adv(word) { return primary(word).advanced; }
function hasDer(word, id, status) {
  return adv(word).derivations.some((x) => x.id === id && (!status || x.status === status));
}
function hasPro(word, id, status) {
  return adv(word).processes.some((x) => x.id === id && (!status || x.status === status));
}
check(adv('يكتب').verbForm.code === 'I', 'يكتب: الباب الأول');
check(adv('علّم').verbForm.code === 'II' && hasPro('علّم', 'idgham', 'identified'), 'علّم: الباب الثاني وإدغام/تضعيف');
check(adv('يسافر').verbForm.code === 'III', 'يسافر: الباب الثالث');
check(adv('أنزل').verbForm.code === 'IV', 'أنزل: الباب الرابع');
check(adv('تكلّم').verbForm.code === 'V', 'تكلّم: الباب الخامس');
check(adv('تفاعل').verbForm.code === 'VI', 'تفاعل: الباب السادس');
check(adv('انكسر').verbForm.code === 'VII' && adv('انكسر').rarePattern.lemmaCount === 8, 'انكسر: الباب السابع ووزن نادر موثق العدد');
check(adv('اجتمع').verbForm.code === 'VIII', 'اجتمع: الباب الثامن');
check(adv('استغفر').verbForm.code === 'X', 'استغفر: الباب العاشر');
check(adv('دحرج').verbForm.code === 'Q1', 'دحرج: رباعي مجرد');
check(adv('كتب').verbForm.status === 'ambiguous', 'كتب: الباب غير محسوم بلا سياق');
check(hasDer('كاتب', 'active-participle', 'identified'), 'كاتب: اسم فاعل');
check(hasDer('مكتوب', 'passive-participle', 'identified'), 'مكتوب: اسم مفعول');
check(hasDer('تعليم', 'masdar', 'identified'), 'تعليم: مصدر الباب الثاني');
check(hasDer('كتابة', 'masdar-ambiguous', 'ambiguous'), 'كتابة: مصدر غير محسوم بلا سجل');
check(hasDer('أرحام', 'broken-plural', 'identified'), 'أرحام: جمع تكسير');
check(hasDer('مسلمون', 'sound-plural', 'identified'), 'مسلمون: جمع سالم');
check(hasDer('عليم', 'diminutive-ambiguous', 'ambiguous'), 'عليم: التصغير غير مثبت');
check(hasDer('أكبر', 'elative-ambiguous', 'ambiguous'), 'أكبر: تفضيل/صفة غير محسوم');
check(hasDer('مساس', 'imperative-noun', 'identified'), 'مساس: اسم فعل أمر مسجل');
check(hasDer('لا', 'prohibition-ambiguous', 'ambiguous'), 'لا: نفي أو نهي بالسياق');
check(hasDer('استغفر', 'augmented', 'identified'), 'استغفر: صيغة مزيدة');
check(hasPro('قال', 'ilal', 'identified'), 'قال: إعلال بالقلب');
check(hasPro('قل', 'ilal', 'identified'), 'قل: إعلال بالحذف');
check(hasPro('يعد', 'ilal', 'identified'), 'يعد: حذف فاء المثال');
check(hasPro('واصطبر', 'ibdal', 'identified'), 'واصطبر: إبدال تاء الافتعال');
check(hasPro('مدّ', 'idgham', 'identified') && hasPro('مدّ', 'tadif', 'identified'), 'مدّ: إدغام وتضعيف');
check(hasPro('الكتاب', 'ziyada', 'identified'), 'الكتاب: زيادة ألف فعال');
check(hasPro('قرآن', 'hamz', 'identified'), 'قرآن: همز');
check(adv('انكسار').rarePattern.lemmaCount === 2, 'انكسار: وزن نادر بعدّ مصدري');
check(adv('كمبيوتر').unsupported.some((x) => x.id === 'metathesis') &&
  adv('كمبيوتر').unsupported.some((x) => x.id === 'verb-forms-ix-xi-xv'),
  'كمبيوتر: القلب المكاني والأبواب IX/XI–XV موسومة غير مدعومة');
check(adv('كاتب').unsupported.every((x) => x.status === 'unsupported' && x.method === 'unsupported'),
  'غير المدعوم موسوم صراحة بلا ادعاء');
check(/لا AI inference/.test(adv('كاتب').methodNote), 'فصل rule/source عن AI inference معلن');
check(adv('منا').verbForm === null, 'منا: لا باب مفروض على حرف/اسم ملتبس');

console.log(`test-morphology: ${checks} checks, ${failures} failures`);
if (failures) process.exit(1);
