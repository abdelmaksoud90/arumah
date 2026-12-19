// test-semantic.mjs — اختبارات النظام الدلالي Phase 15
// يستخرج المحرك الدلالي المشحون من index.html حرفيًا ويختبره
// على شظايا data/semantic الحقيقية: حسس موثقة ومسودة، نواة،
// حقول تحريرية بدليل، علاقات مستخرجة ومشتقة، أضداد، جذر
// عارٍ، خلاف نسبة، ومسافة مقيسة.
// التشغيل: node scripts/test-semantic.mjs

import { readFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function check(cond, label) {
  if (cond) { passed++; } else { failed++; console.error('  ✗ ' + label); }
}
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
function loadBlock(start, end) {
  const m = html.match(new RegExp('/\\* ' + start + ' \\*/([\\s\\S]*?)\\/\\* ' + end + ' \\*/'));
  check(!!m, 'علامتا ' + start + '/' + end + ' موجودتان');
  const ctx = { console };
  vm.createContext(ctx);
  vm.runInContext(m[1], ctx);
  return ctx;
}
const sem = loadBlock('SEMANTIC-START', 'SEMANTIC-END');
const { semanticSummary, semanticSenseForLemma, semanticRelationGroups } = sem;
check(typeof semanticSummary === 'function', 'semanticSummary معرّفة');
check(typeof semanticSenseForLemma === 'function', 'semanticSenseForLemma معرّفة');
check(typeof semanticRelationGroups === 'function', 'semanticRelationGroups معرّفة');

const index = JSON.parse(readFileSync(join(ROOT, 'data/semantic/index.json'), 'utf8'));
check(index.meta.roots === 9302, 'فهرس الدلالة: 9302 جذرًا');
check(index.meta.meronym === 0 && index.meta.holonym === 0,
  'الجزء/الكل صفر غير مدعوم — لا علاقة مخترعة');
check(index.shards.length === 28, '28 شظية بحرف الجذر الأول');
check(index.meta.senses === 9380, '9380 حسس مسجلة (607 معنى + 10 موجز + 30 يدوي + 60 لمّة)');
check(index.meta.draftSenses === 29, '29 حسًا مسودة موسومة لم تُراجَع');

const recordByRoot = new Map();
for (const file of readdirSync(join(ROOT, 'data/semantic'))
  .filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  const shard = JSON.parse(readFileSync(join(ROOT, 'data/semantic', file), 'utf8'));
  for (const rec of shard.roots) recordByRoot.set(rec.root, rec);
}
check(recordByRoot.size === 9302, 'كل جذر له سجل دلالي واحد');

// موثّق يدوي: ك-ت-ب حسس متعددة ونواة موجز وحقل كتابة
{
  const rec = recordByRoot.get('ك-ت-ب');
  const sum = semanticSummary(rec);
  check(sum.core && sum.core.status === 'project-gloss', 'ك-ت-ب: نواة موجز مشروع موسومة');
  check(sum.rootSenses.length >= 3, 'ك-ت-ب: حسس جذر متعددة (تعدد معنى)');
  check(sum.polysemy === true, 'ك-ت-ب: تعدد معنى معلن');
  check(sum.fields.some((f) => f.field === 'speech' && f.keyword === 'الكتابة'),
    'ك-ت-ب: حقل الكلام والكتابة بدليل الكلمة المفتاحية');
  const lemmaSense = semanticSenseForLemma(rec, null, 'كتاب');
  check(!!lemmaSense && lemmaSense.level === 'lemma', 'ك-ت-ب: حس لمّة «كتاب» مسجل');
  check(semanticSenseForLemma(rec, null, 'كمبيوتر') === null,
    'ك-ت-ب: لا حس مخترع للفظ غير مسجل');
}
// تضاد صريح بمصدر: أ-م-ن الأمن ضد الخوف، والإيمان ضد الكفر
{
  const rec = recordByRoot.get('أ-م-ن');
  const ants = rec.relations.filter((r) => r.type === 'antonym' && r.status === 'extracted-explicit');
  check(ants.some((r) => r.target.includes('خوف')), 'أ-م-ن: تضاد الأمن/الخوف مستخرج صريح');
  check(ants.every((r) => r.sources.length && r.sources[0].evidenceSnippet && r.sources[0].book),
    'أ-م-ن: كل تضاد بدليل وكتاب');
  check(rec.fields.some((f) => f.field === 'religion'), 'أ-م-ن: حقل العبادة والدين مسند بدليل');
  check(rec.nearest.length > 0 && rec.nearest.every((n) => n.distance >= 0 && n.distance <= 1),
    'أ-م-ن: أقرب دلالي بمسافة مقيسة معرّفة');
}
// أضداد: ب-ي-ع من الأضداد
{
  const rec = recordByRoot.get('ب-ي-ع');
  check(rec.relations.some((r) => r.type === 'addad' && r.status === 'extracted-explicit'),
    'ب-ي-ع: سجل أضداد مستخرج صريح');
  check(rec.polysemy === true, 'ب-ي-ع: تعدد معنى بالأضداد');
}
// خلاف نسبة: ب-ك-و مرتبط بب-ك-ي بلا ادعاء ترادف
{
  const rec = recordByRoot.get('ب-ك-و');
  check(rec.relations.some((r) => r.type === 'related-attribution' && r.target === 'ب-ك-ي'),
    'ب-ك-و: رابط نسبة موثق إلى ب-ك-ي');
  check(!rec.relations.some((r) => r.type === 'synonym'),
    'ب-ك-و: لا ترادف مدعى لصيغة خلافية');
}
// أ-ح-و: كان عاريًا، صار له حس مقتبس واحد من لسان العرب
// (توسع المعاني) بلا نواة/حقول/علاقات مخترعة؛ والعارٍ
// الباقي ت-ي-و فارغ بصراحة.
{
  const rec = recordByRoot.get('أ-ح-و');
  const sum = semanticSummary(rec);
  check(rec.senses.length === 1 && rec.senses[0].status === 'quoted-summary' &&
    rec.senses[0].source === 'لسان العرب لابن منظور' && !sum.core &&
    rec.fields.length === 0 && rec.relations.length === 0 && rec.nearest.length === 0,
    'أ-ح-و: حس مقتبس واحد موثق المصدر بلا محتوى مخترع');
  const bare = recordByRoot.get('ت-ي-و');
  const bareSum = semanticSummary(bare);
  check(bareSum.empty === true && !bareSum.core, 'ت-ي-و: سجل دلالي فارغ معلن بلا محتوى مخترع');
}
// س-أ-ل: ملخص تحريري بوسمه (نص صاحب العمل لا يُمس)
{
  const rec = recordByRoot.get('س-أ-ل');
  const sense = rec.senses.find((s) => s.id.endsWith(':root-meaning'));
  check(!!sense && sense.status === 'editorial-summary', 'س-أ-ل: حس بوسم ملخص تحريري');
  check(!!sense && sense.text.includes('طلبُ الشيءِ أو الخبر'),
    'س-أ-ل: نص الملخص التحريري كما هو بلا تغيير');
}
// مجموعات العلاقات مرتبة وبوسمها
{
  const rec = recordByRoot.get('أ-م-ن');
  const groups = semanticRelationGroups(rec);
  check(groups.length > 0 && groups[0].type === 'antonym', 'مجموعات العلاقات تبدأ بالتضاد');
  check(groups.every((g) => g.label && g.items.length), 'كل مجموعة بعنوان وعناصر');
}
// مسودة لا تُعرض موثقة: كل مسودة بلا اقتباس
{
  let drafts = 0, badDrafts = 0;
  for (const rec of recordByRoot.values()) {
    for (const s of rec.senses) {
      if (s.status === 'draft-unreviewed') { drafts++; if (s.quote) badDrafts++; }
    }
  }
  check(drafts === 29 && badDrafts === 0, '29 مسودة بلا اقتباس — لا تُعرض كموثقة');
}
// واجهة وكاش
check(html.includes('semanticSection') && html.includes('النظام الدلالي'),
  'قسم النظام الدلالي في صفحة الجذر');
check(html.includes('wordSemanticSection'), 'قسم الدلالة في صفحة الكلمة');
check(html.includes("fetch('data/semantic/'"), 'جلب شظية الدلالة كسولًا');
const sw = readFileSync(join(ROOT, 'sw.js'), 'utf8');
const swAssets = readFileSync(join(ROOT, 'assets/sw.js'), 'utf8');
check(sw.includes('arumah-static-v155') && swAssets.includes('arumah-static-v155'),
  'SW v68 في المسارين (Phase 19)');
check(!sw.includes('data/semantic'), 'شظايا الدلالة غير محفوظة مسبقًا');

console.log(`test-semantic: ${passed}/${passed + failed} ناجح`);
if (failed) process.exit(1);
