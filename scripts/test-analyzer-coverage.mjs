// test-analyzer-coverage.mjs — مقياس قبول المحلل الصرفي (قبل/بعد)
//
// يقيس نواة المحلل المستخرجة من index.html (الكود المشحون نفسه،
// لا نسخة منه) على كل صيغ القرآن المختلفة من data/quran.json:
//   (أ) نسبة الصيغ المختلفة التي حُدِّد لها جذر.
//   (ب) نسبة مطابقة الجذر الصح في word-index — للصيغ الموجودة
//       في الفهرس فقط (مفتاحها المطبَّع موجود فيه)، ومِن بين
//       ما حُدِّد له جذرٌ أصلًا (تجاوزات الحروف تُبلَّغ منفصلة).
//   (ج) قائمة أعلى 100 صيغة متكررة ما زالت بلا جذر ولا تصنيف
//       حرف (مع تكرارها).
//
// §60 B-full: gold يستشير جدول مفاتيح بالحركات الكاملة (GOLD_FULL_VOWEL_TABLE)
// — 47 صيغة حرف ← حرف، و7 صيغ جذر بتشاركها ← جذرها؛ المقام يفضل 13,935.
// §62: + استشارة خريطة §53 في goldExpected — الـ39 صيغة TRUE برّا gold
// تدخل PARTICLE؛ المقام 13,935 ← 13,974 (+39).
//
// الصيغة = الكلمة السطحية كما وردت في الآية بالتشكيل (كما في
// data/quran.json)؛ التكرار = عدد مرات ظهورها في المصحف كله.
// علامات الوقف المنفصلة (ۚ ۖ ۗ ۞ ۙ ۛ) ليست كلمات — تُستبعد من
// المقام (وتُبلَّغ أعدادها).
//
// التشغيل: node scripts/test-analyzer-coverage.mjs [--json out.json]
// يطبع الملخص، ويكتب data/analyzer-coverage.json (أو المسار
// الممرَّر بعد --json).

import { readFileSync, writeFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const __dirname = dirname(fileURLToPath(import.meta.url));
const projectRoot = join(__dirname, '..');

const html = readFileSync(join(projectRoot, 'index.html'), 'utf8');
const m = html.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//);
if (!m) {
  console.error('✗ علامتا ANALYZER-START/END غير موجودتين في index.html');
  process.exit(1);
}
const wordIndex = JSON.parse(readFileSync(join(projectRoot, 'data', 'word-index.json'), 'utf8'));
const roots = JSON.parse(readFileSync(join(projectRoot, 'data', 'roots.json'), 'utf8'));
const quran = JSON.parse(readFileSync(join(projectRoot, 'data', 'quran.json'), 'utf8'));
const lemmaMap = JSON.parse(readFileSync(join(projectRoot, 'data', 'analyzer-lemmas.json'), 'utf8'));

const ctx = { console };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const { analyzeText, analyzerBuildRootIndex, analyzerNormalize, analyzerRootParticleLookup } = ctx;
if (typeof analyzeText !== 'function' || typeof analyzerBuildRootIndex !== 'function') {
  console.error('✗ دوال المحلل غير معرّفة في النواة المستخرجة');
  process.exit(1);
}
const rootIndex = analyzerBuildRootIndex(roots);

// — §60 B-full: جدول مفاتيح بالحركات الكاملة يستشيره قياس gold بس —
// goldFullVowelKey: الحروف + الشدة + كل الحركات (فتح/ضم/كسر + تنوين)؛
// تُسقَط السكون والألف الخنجرية والتطويل وعلامات الوقف؛ ثم أإآٱ→ا، ى→ي، ة→ه.
// (نفس دالة fullVowelKey في بوابة §58 — منسوخة حرفيًا.)
function goldFullVowelKey(form) {
  let out = '';
  for (const ch of String(form)) {
    if (/[ْٰـۛۖۗ۞ۙ۩ۘۜ]/.test(ch)) continue;
    out += ch;
  }
  return out.replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
}
// GOLD_FULL_VOWEL_TABLE: مولَّد حرفيًا من بيانات §58 (s60-table-gen.mjs — بلا كتابة يدوية).
// 53 مدخلًا (37 مفتاح حرف ← 'PARTICLE' + 16 مفتاح جذر ← جذرها بعد تصحيح §71 للـ9 المؤكدة)، بلا أي تصادم على الـ17,619 صيغة.
// يُستشار في قياس gold فقط — صفر تغيير في العرض ولا في البيانات؛ المقام يفضل 13,935.
const GOLD_FULL_VOWEL_TABLE = {
  "اَنَّي": "PARTICLE",
  "اَنِّي": "PARTICLE",
  "اِنِّي": "PARTICLE",
  "بُكمٌ": "ب-ك-م",
  "بِكُم": "PARTICLE",
  "بِكُمُ": "PARTICLE",
  "عَلَي": "PARTICLE",
  "عَلَيهَا": "PARTICLE",
  "عَلَيهِم": "PARTICLE",
  "عَلَيهِمُ": "PARTICLE",
  "عَلَيَّ": "PARTICLE",
  "عَلِيٌّ": "ع-ل-و",
  "فَانٍ": "ف-ن-ي",
  "فَاَنَّ": "PARTICLE",
  "فَاِن": "PARTICLE",
  "فَاِنِ": "PARTICLE",
  "فَاِنَّ": "PARTICLE",
  "فَمَن": "PARTICLE",
  "فَمَنِ": "PARTICLE",
  "فَمَنَّ": "م-ن-ن",
  "فَمِن": "PARTICLE",
  "فَمِنَ": "PARTICLE",
  "كَانَ": "ك-و-ن",
  "كَاَن": "PARTICLE",
  "كَاَنَّ": "PARTICLE",
  "كَلَّا": "PARTICLE",
  "كُلًّا": "ك-ل-ل",
  "لَعَلَي": "PARTICLE",
  "لَعَلِيٌّ": "ع-ل-و",
  "لَعَلِّي": "PARTICLE",
  "لَمَا": "PARTICLE",
  "لَمًّا": "ل-م-م",
  "لَمَّا": "PARTICLE",
  "لِمَا": "PARTICLE",
  "مَن": "PARTICLE",
  "مَنِ": "PARTICLE",
  "مَنًّا": "م-ن-ن",
  "مَنَّ": "م-ن-ن",
  "مِن": "PARTICLE",
  "مِنَ": "PARTICLE",
  "مِنَّا": "PARTICLE",
  "وَانهَ": "ن-ه-ي",
  "وَاَنَّهُ": "PARTICLE",
  "وَاَنَّي": "PARTICLE",
  "وَاَنِّي": "PARTICLE",
  "وَاِنَّهُ": "PARTICLE",
  "وَاِنِّي": "PARTICLE",
  "وَبُكمًا": "ب-ك-م",
  "وَبُكمٌ": "ب-ك-م",
  "وَفِي": "PARTICLE",
  "وَفَّي": "و-ف-ي",
  "وَكُلَا": "أ-ك-ل",
  "وَكُلًّا": "ك-ل-ل",
};
// gold المتوقع للصيغة: الجدول أولًا (مفتاح حركات كاملة)، ثم خريطة §53، ثم الفهرس المعياري.
// §62: استشارة خريطة §53 (نفس analyzerRootParticleLookup اللي بيستخدمها المحلل
// الحي — الخريطة بتضرب على الـTRUE-40 بالظبط، 0 غير-TRUE على الـ17,619 صيغة،
// وفحص الكسرة جواها بيستثني مَنًّا) — فأي صيغة من الـ39 برّا gold تطلع PARTICLE بدل null.
// الجدول أولًا عشان مِنَّا/مَنًّا يفضلوا زي §60 بالظبط.
function goldExpected(form) {
  const fk = goldFullVowelKey(form);
  if (Object.prototype.hasOwnProperty.call(GOLD_FULL_VOWEL_TABLE, fk)) return GOLD_FULL_VOWEL_TABLE[fk];
  if (typeof analyzerRootParticleLookup === 'function' && analyzerRootParticleLookup(form)) return 'PARTICLE';
  const k = analyzerNormalize(form);
  return Object.prototype.hasOwnProperty.call(wordIndex, k) ? wordIndex[k] : null;
}

// علامات الوقف والتشكيل المنفصلة ليست كلمات.
const PAUSE_MARK = /^[ۚۖۗ۞ۙۛ۩ۘۜ]+$/;

// — استخراج الصيغ السطحية من كل الآيات (تقسيم على المسافات) —
const freq = new Map();
let totalTokens = 0;
let pauseDistinct = 0;
let pauseTokens = 0;
const pauseSeen = new Set();
for (const verse of Object.values(quran.verses)) {
  for (const tok of String(verse).split(/\s+/).filter(Boolean)) {
    if (PAUSE_MARK.test(tok)) {
      pauseTokens++;
      if (!pauseSeen.has(tok)) { pauseSeen.add(tok); pauseDistinct++; }
      continue;
    }
    freq.set(tok, (freq.get(tok) || 0) + 1);
    totalTokens++;
  }
}
const forms = [...freq.entries()].sort((a, b) => b[1] - a[1] || (a[0] < b[0] ? -1 : 1));

let withRoot = 0;
let withRootTokens = 0;
let withParticle = 0;
let withParticleTokens = 0;
let goldTotal = 0;
let goldTokens = 0;
let goldRooted = 0;
let goldCorrect = 0;
let goldCorrectFromRoots = 0;
let goldCorrectTokens = 0;
let goldParticleOverride = 0;
let goldParticleOverrideTokens = 0;
let goldUnknown = 0;
let goldUnknownTokens = 0;
const uncovered = [];
const wrong = [];
const particleOverrides = [];
const goldUnk = [];
const t0 = Date.now();
for (const [form, count] of forms) {
  const res = analyzeText(form, wordIndex, rootIndex, lemmaMap);
  const a = res.analyses && res.analyses[0];
  const got = a && a.kind === 'root' ? (a.recorded || a.root) : null;
  const isParticle = a && a.kind === 'particle';
  const gold = goldExpected(form);
  if (got) {
    withRoot++;
    withRootTokens += count;
  } else if (isParticle) {
    withParticle++;
    withParticleTokens += count;
  } else {
    uncovered.push({ form, count, norm: analyzerNormalize(form) });
  }
  if (gold) {
    goldTotal++;
    goldTokens += count;
    if (gold === 'PARTICLE') {
      // §60 B-full: gold المتوقع حرف — المحلل حرف ← صحيح؛ جذر ← خطأ؛ غير ذلك ← مجهول.
      if (isParticle) {
        goldCorrect++;
        goldCorrectTokens += count;
      } else if (got) {
        wrong.push({ form, count, got, gold });
      } else {
        goldUnknown++;
        goldUnknownTokens += count;
        goldUnk.push({ form, count, gold });
      }
    } else if (got) {
      goldRooted++;
      if (got === gold) {
        goldCorrect++;
        // §61: البسط هنا جذري فقط — الصيغ الحرفية الصحيحة (فرع PARTICLE
        //   أعلاه) لا تدخل هذا العدّ، وإلا خرجت النسبة فوق 100%.
        goldCorrectFromRoots++;
        goldCorrectTokens += count;
      } else {
        wrong.push({ form, count, got, gold });
      }
    } else if (isParticle) {
      goldParticleOverride++;
      goldParticleOverrideTokens += count;
      particleOverrides.push({ form, count, gold });
    } else {
      goldUnknown++;
      goldUnknownTokens += count;
      goldUnk.push({ form, count, gold });
    }
  }
}
const ms = Date.now() - t0;

const summary = {
  totalDistinctForms: forms.length,
  totalTokens,
  pauseMarksExcludedDistinct: pauseDistinct,
  pauseMarksExcludedTokens: pauseTokens,
  withRootDistinct: withRoot,
  withRootDistinctPct: +(100 * withRoot / forms.length).toFixed(2),
  withRootTokens,
  withRootTokensPct: +(100 * withRootTokens / totalTokens).toFixed(2),
  withParticleDistinct: withParticle,
  withParticleDistinctPct: +(100 * withParticle / forms.length).toFixed(2),
  withParticleTokens,
  withParticleTokensPct: +(100 * withParticleTokens / totalTokens).toFixed(2),
  analyzedDistinct: withRoot + withParticle,
  analyzedDistinctPct: +(100 * (withRoot + withParticle) / forms.length).toFixed(2),
  analyzedTokens: withRootTokens + withParticleTokens,
  analyzedTokensPct: +(100 * (withRootTokens + withParticleTokens) / totalTokens).toFixed(2),
  goldCoveredDistinct: goldTotal,
  goldCoveredTokens: goldTokens,
  goldRootedDistinct: goldRooted,
  goldCorrectDistinct: goldCorrect,
  goldCorrectPct: goldTotal ? +(100 * goldCorrect / goldTotal).toFixed(2) : null,
  goldCorrectFromRootsDistinct: goldCorrectFromRoots,
  goldCorrectOfRootedPct: goldRooted ? +(100 * goldCorrectFromRoots / goldRooted).toFixed(2) : null,
  goldCorrectTokensPct: goldTokens ? +(100 * goldCorrectTokens / goldTokens).toFixed(2) : null,
  goldParticleOverrideDistinct: goldParticleOverride,
  goldParticleOverrideTokens: goldParticleOverrideTokens,
  goldUnknownDistinct: goldUnknown,
  goldUnknownTokens: goldUnknownTokens,
  uncoveredDistinct: uncovered.length,
  uncoveredTokens: uncovered.reduce((s, u) => s + u.count, 0),
  wrongDistinct: wrong.length,
  wrongTokens: wrong.reduce((s, w) => s + w.count, 0),
  /* elapsedMs مش في الملف: زمن التشغيل بيغيّر بصمة الملف كل مرة ويكسر بصمات المصادر في الطبقات التابعة (2026-12-19) */
};
console.log(JSON.stringify({...summary, elapsedMs: ms}, null, 2));
console.log('\n— أعلى 100 صيغة متكررة بلا جذر ولا حرف —');
for (const u of uncovered.slice(0, 100)) {
  console.log(`${u.count}\t${u.form}\t(${u.norm})`);
}
console.log('\n— تجاوزات الحروف (فهرس فيه جذر لكن المحلل صنّفها حرفًا) —');
for (const p of particleOverrides) {
  console.log(`${p.count}\t${p.form}\tgold=${p.gold}`);
}
console.log('\n— مطابقة خاطئة حقيقية (جذر مختلف عن جذر الفهرس) —');
for (const w of wrong.slice(0, 20)) {
  console.log(`${w.count}\t${w.form}\tgot=${w.got}\tgold=${w.gold}`);
}
console.log('\n— صيغ في الفهرس بلا جذر من المحلل (أول 20) —');
for (const g of goldUnk.slice(0, 20)) {
  console.log(`${g.count}\t${g.form}\tgold=${g.gold}`);
}

const jsonIdx = process.argv.indexOf('--json');
const outPath = jsonIdx !== -1 && process.argv[jsonIdx + 1]
  ? process.argv[jsonIdx + 1]
  : join(projectRoot, 'data', 'analyzer-coverage.json');
writeFileSync(outPath, JSON.stringify({ summary, uncovered, wrong, particleOverrides, goldUnk }, null, 2), 'utf8');
console.log(`\n✓ كُتب JSON الكامل إلى ${outPath}`);
