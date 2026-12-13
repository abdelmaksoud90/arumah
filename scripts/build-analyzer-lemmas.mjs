// build-analyzer-lemmas.mjs — فهرس معاجم المحلل الصرفي (الكلمات ←
// النوع والوزن)
//
// يقرأ كل data/derivatives/*.json (4,119 لفظًا مدمجًا) ويبني
// data/analyzer-lemmas.json: مفتاح = اللفظ مطبَّعًا بنفس تطبيع
// المحلل (analyzerNormalize: حذف التشكيل، أ/إ/آ ← ا، ى ← ي، ة ←
// ه)، والقيمة = قائمة [النوع، الوزن، الجذر] لكل لفظ يطابق ذلك
// المفتاح. عند تطابق لفظين بعد التطبيع (مثل هدى/هدي ← هدي)
// يُحفظ الاثنان معًا — فيُعرض النوعان كلاهما لا أحدهما.
// ملحوظة: لا يُبنى مفتاح «مختصَر» بلا ألف هنا — فحذف الألف
// يخلط ألفاظًا مختلفة من الجذر نفسه (كتاب/كاتب ← كتب)؛
// والصيغ المختصَرة (رحمن ← رحمان) تُعالَج وقت الاستعلام بإدخال
// ألف في كل موضع مع فلترة بالجذر (في نواة المحلل).
//
// التشغيل: node scripts/build-analyzer-lemmas.mjs
// المخرجات: data/analyzer-lemmas.json { keys: {norm: [[pos, pattern, root], ...]}, meta }
// ملحوظة: totalLemmas = عدد الألفاظ المدخلة (4,119)، أما
// totalRecords فعدد السجلات المخزَّنة فعلًا — أقل منها بمقدار
// الألفاظ المكررة تمامًا بعد التطبيع (نفس المفتاح ونفس
// [pos, pattern, root] تُحفظ مرة واحدة فقط).

import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');
const derivDir = join(projectRoot, 'data', 'derivatives');
const outPath = join(projectRoot, 'data', 'analyzer-lemmas.json');

function normalizeArabic(str) {
  return String(str || '')
    .normalize('NFC')
    .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

const keys = {};
let totalLemmas = 0;
let elidedKeys = 0;
let collisions = 0;
for (const file of readdirSync(derivDir).sort()) {
  if (!file.endsWith('.json') || file === 'index.json') continue;
  const entries = JSON.parse(readFileSync(join(derivDir, file), 'utf8'));
  for (const entry of entries) {
    for (const lemma of entry.lemmas || []) {
      totalLemmas++;
      const norm = normalizeArabic(lemma.word);
      if (!norm) continue;
      const rec = [lemma.pos || '', lemma.pattern || '', entry.root];
      if (!keys[norm]) keys[norm] = [];
      if (!keys[norm].some((r) => r[0] === rec[0] && r[1] === rec[1] && r[2] === rec[2])) {
        keys[norm].push(rec);
      }
    }
  }
}
for (const k of Object.keys(keys)) if (keys[k].length > 1) collisions++;
let totalRecords = 0;
for (const k of Object.keys(keys)) totalRecords += keys[k].length;

const out = {
  meta: {
    totalLemmas,
    totalRecords,
    totalKeys: Object.keys(keys).length,
    multiLemmaKeys: collisions,
    builtAt: new Date().toISOString(),
    source: `data/derivatives/*.json (${totalLemmas} merged lemmas)`,
    note: 'المفتاح مطبَّع بتطبيع المحلل؛ والصيغ المختصَرة (رحمن ← رحمان) تُعالَج وقت الاستعلام بإدخال ألف في كل موضع مع فلترة بالجذر.',
  },
  keys,
};
writeFileSync(outPath, JSON.stringify(out), 'utf8');
console.log(JSON.stringify(out.meta, null, 2));
