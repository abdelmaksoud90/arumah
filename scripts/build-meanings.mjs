#!/usr/bin/env node
// Build data/meanings.json for the 407 most frequent roots (quranCount >= 29,
// minus the 7 hand-verified roots) plus meanings-expansion batch 1
// (2026-12-14: +100 Qur'anic roots, quranCount 28..18, summaries in
// scripts/meanings-part-8.json written ONLY from the named book's excerpt
// already in data/lexicons, governing order المفردات > تاج العروس > لسان
// العرب > المحكم > الصحاح > أساس البلاغة > القاموس المحيط > كتاب العين;
// where the تاج excerpt did not cover the Qur'anic sense the next covering
// book in that order was used and declared in the batch-1 gate file;
// 3 roots skipped as insufficient: خ-ز-و، م-ن-ي، ن-ش-ر).
//
// Sources:
//   - scripts/meanings-work.json   : per root {root, letters, quranCount, quote, book, source}
//                                     (quote = verbatim lexicon excerpt — first book in the
//                                     order لسان العرب > تاج العروس > المحكم, byte-identical
//                                     to data/lexicons — picked by scripts/prep-meanings.mjs;
//                                     EXCEPTION: 11 roots resolved 2026-12-05 from fallback
//                                     entries in the order تاج العروس > المحكم > الصحاح
//                                     > أساس البلاغة > المعجم العربي — their quote/book/
//                                     source are the fallback entry's, never the first pick.
//                                     Do NOT re-run prep-meanings.mjs blindly: it would
//                                     overwrite those 11 with the first pick again.
//                                     FURTHER EXCEPTIONS (work file kept in sync):
//                                     2026-12-05 Qur'anic-usage review — 52 quotes switched
//                                     to the entry covering the Qur'anic meaning;
//                                     2026-12-06 weak-entries fix — 40 quotes re-windowed
//                                     to start at the Qur'anic-meaning passage (5 reordered
//                                     roots + ق-ب-ل + 34 converted editorial roots).
//                                     2026-12-06 pre-publish fixes — 4 quotes switched to a
//                                     different book (ش-ط-ن to تاج العروس, س-م-و to المحكم,
//                                     ج-ن-ن and م-ر-أ to لسان العرب — Taj brackets removed);
//                                     12 summaries shortened (8 over the 400-char cap cut to
//                                     the shortest connected passage covering the Qur'anic
//                                     meaning, ع-ي-ن trailing fragment removed); ق-ر-ر kept
//                                     on الصحاح (المفردات has no entry; Taj has no clean
//                                     bracket-free passage covering القرار والمستقر).
//                                     GOVERNING BOOK ORDER from 2026-12-06 (when choosing
//                                     among books): المفردات في غريب القرآن FIRST, then
//                                     تاج العروس، لسان العرب، المحكم، صحاح الجوهري،
//                                     أساس البلاغة، then القاموس المحيط and كتاب العين LAST.
//   - scripts/meanings-part-*.json: per root {root, summary, needsReview, summaryType}
//                                     (summary = 1–2 lines written ONLY from the quoted text;
//                                     summary empty ⟺ needsReview; summaryType «quoted»
//                                     (ملخّص بالمعنى) or «editorial» (ملخّص تحريري)).
// NOTE (2026-12-06): the work/part files are IN SYNC with the reviewed
//   data/meanings.json (Qur'anic-usage review 2026-12-05 + weak-entries fix
//   2026-12-06: 6 editorial roots remain — س-أ-ل with the user's own verbatim
//   text, plus أ-و-ل، ن-ب-أ، د-ن-و، خ-ل-ف، أ-ل-و). Re-running this build
//   reproduces data/meanings.json byte-identically except builtAt.
// Output: data/meanings.json {meta, meanings: [{root, letters, quranCount, summary,
//   quote, book, source, needsReview, summaryType}]} — one file, lazy-loaded, never precached.
// The 7 hand-verified roots (علم، رحم، كتب، حكم، نصر، شرب، فتح) are never
// included. Re-running the build is byte-identical except builtAt.
import { readFileSync, writeFileSync, readdirSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const EXCLUDED = new Set(['علم', 'رحم', 'كتب', 'حكم', 'نصر', 'شرب', 'فتح']);

const work = JSON.parse(readFileSync(join(ROOT, 'scripts', 'meanings-work.json'), 'utf8'));

const partFiles = readdirSync(join(ROOT, 'scripts'))
  .filter((f) => /^meanings-part-\d+\.json$/.test(f))
  .sort();
if (partFiles.length === 0) throw new Error('no scripts/meanings-part-*.json files found — write the summaries first');

const summaries = new Map();
for (const f of partFiles) {
  const part = JSON.parse(readFileSync(join(ROOT, 'scripts', f), 'utf8'));
  for (const p of part) {
    if (summaries.has(p.root)) throw new Error(`duplicate summary for ${p.root} (${f})`);
    summaries.set(p.root, p);
  }
}

const meanings = [];
for (const w of work) {
  const s = summaries.get(w.root);
  if (!s) throw new Error(`no summary for ${w.root} — a part file is missing it`);
  const summary = typeof s.summary === 'string' ? s.summary.trim() : '';
  const needsReview = s.needsReview === true;
  if (needsReview && summary !== '') throw new Error(`${w.root}: needsReview=true but summary is not empty`);
  if (!needsReview && summary === '') throw new Error(`${w.root}: needsReview=false but summary is empty`);
  const summaryType = s.summaryType === 'editorial' ? 'editorial' : 'quoted';
  meanings.push({
    root: w.root,
    letters: w.letters,
    quranCount: w.quranCount,
    summary,
    quote: w.quote,
    book: w.book,
    source: w.source,
    needsReview,
    summaryType,
  });
}

const withSummary = meanings.filter((m) => !m.needsReview).length;
const withQuote = meanings.filter((m) => m.quote !== '').length;
const withEditorial = meanings.filter((m) => m.summaryType === 'editorial').length;

const out = {
  meta: {
    totalRoots: meanings.length,
    withSummary,
    needsReview: meanings.length - withSummary,
    withQuote,
    withEditorial,
    builtAt: new Date().toISOString(),
    source: 'data/lexicons (first excerpt, order: لسان العرب > تاج العروس > المحكم; 11 roots resolved from fallback entries in order: تاج العروس > المحكم > الصحاح > أساس البلاغة > المعجم العربي; 2026-12-05 Qur\'anic-usage review: 94 summaries rewritten to lead with the Qur\'anic meaning — 52 quotes switched to the entry covering it, 42 editorial summaries tagged «ملخص تحريري»; 2026-12-06 weak-entries fix: 5 roots reordered to lead with the Qur\'anic meaning with summaries from the full entry text (ن-و-ر، م-ل-ك، ك-و-ن، ق-ر-ر، ع-ي-ن), ق-ب-ل quote/summary from the full الصحاح text, 34 of the remaining 39 editorial roots converted to «ملخص بالمعنى» from the full entry text of the covering book (new book order: المفردات > تاج العروس > لسان العرب > المحكم > الصحاح > أساس البلاغة > القاموس المحيط > كتاب العين), 5 roots stay editorial, quotes re-windowed to start at the Qur\'anic-meaning passage; 2026-12-06 pre-publish fixes: 400-char summary cap — 8 over-long summaries shortened to the shortest connected passage covering the Qur\'anic meaning (أ-ذ-ن، ض-ر-ب، ب-ش-ر، م-ل-ك، ن-و-ر، ب-ي-ن، ع-ر-ف، ش-ط-ن), ش-ط-ن switched to تاج العروس, س-م-و switched to المحكم, ج-ن-ن and م-ر-أ switched to لسان العرب (Taj brackets removed), ع-ي-ن trailing fragment removed, ق-ر-ر kept on الصحاح after checking المفردات (no entry) and تاج العروس (no clean bracket-free passage covering القرار والمستقر)); 2026-12-14 meanings-expansion batch 1: +100 Qur\'anic roots (quranCount 28..18, part-8 summaries بالمعنى ≤400 chars from the named book excerpt in data/lexicons only, governing order المفردات > تاج العروس > لسان العرب > المحكم > الصحاح > أساس البلاغة > القاموس المحيط > كتاب العين, next covering book where تاج excerpt missed the Qur\'anic sense; skipped insufficient خ-ز-و/م-ن-ي/ن-ش-ر and took غ-ر-ب/ف-ك-ه/ث-ب-ت to reach 100)',
    note: 'الملخص «بالمعنى» مكتوب من نص الاقتباس فقط؛ والملخص «التحريري» مكتوب من الاستخدام القرآني نفسه حين لا يغطي أي مدخل بالترتيب المعنى القرآني، أو من نص أرسله صاحب العمل؛ الجذر الذي لا يوضح نصُّه معناه يُترك ملخصه فارغًا ويُوسم «محتاج مراجعة». ملخصات مرحلة 2026-12-06 منقولة من النص الكامل للكتاب المسمّى (جمل حرفية كاملة، أو كلمات النص نفسه مع إغلاق الجملة بنقطة حيث ينتهي المقطع بفاصلة)؛ والاقتباس يبدأ من موضع المعنى القرآني في النص الكامل. سقف طول الملخص ٤٠٠ حرف (تعديلات ما قبل النشر 2026-12-06). دفعة التوسع الأولى 2026-12-14: ١٠٠ جذر قرآني جديد بملخصات بالمعنى من مقتطف الكتاب المسمى في البيانات فقط، والنقل حرفي كما في البيانات؛ الملخصات مسودة — لم تُراجَع تحريريًا بعد، ولا معنى مخترعًا؛ ٣ جذور أُجّلت لعدم كفاية المقتطفات (خ-ز-و، م-ن-ي، ن-ش-ر).',
  },
  meanings,
};

writeFileSync(join(ROOT, 'data', 'meanings.json'), JSON.stringify(out, null, 1), 'utf8');
console.log(`meanings: ${meanings.length} roots — ${withSummary} with summary, ${meanings.length - withSummary} «محتاج مراجعة», ${withQuote} with verbatim quote`);
console.log(`excluded hand-verified roots (never included): ${[...EXCLUDED].join('، ')}`);
