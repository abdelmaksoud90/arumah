#!/usr/bin/env node
// Build data/meanings/index.json for the 607 most frequent roots (quranCount >= 29,
// minus the 7 hand-verified roots) plus meanings-expansion batches 1-3
// (2026-12-14: batch 1 +100 Qur'anic roots quranCount 28..18 in
// scripts/meanings-part-8.json, batch 2 +100 more quranCount 18..12 in
// scripts/meanings-part-9.json, batch 3 +100 more quranCount 12..8 in
// scripts/meanings-part-10.json; summaries written ONLY from the named
// book's excerpt already in data/lexicons, governing order المفردات >
// تاج العروس > لسان العرب > المحكم > الصحاح > أساس البلاغة > القاموس
// المحيط > كتاب العين; where the earlier excerpt did not cover the
// Qur'anic sense the next covering book in that order was used and
// declared in the batch gate file; skipped as insufficient: batch 1
// خ-ز-و، م-ن-ي، ن-ش-ر; batch 2 those three still, plus م-ل-ل، س-و-ر،
// ل-ب-ب، ث-و-و، ع-ش-و، ح-و-ر، ج-ب-ي، ح-س-ر; batch 3 those still,
// plus ل-ح-م، ض-ح-ك، د-و-م، ص-ف-ح).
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
//   data/meanings/index.json (Qur'anic-usage review 2026-12-05 + weak-entries fix
//   2026-12-06: 6 editorial roots remain — س-أ-ل with the user's own verbatim
//   text, plus أ-و-ل، ن-ب-أ، د-ن-و، خ-ل-ف، أ-ل-و). Re-running this build
//   reproduces data/meanings/index.json byte-identically except builtAt.
// Output: data/meanings/index.json {meta, shards:[{file,letter,count,bytes}]}
//   + data/meanings/<letter>.json {meanings: [{root, letters, quranCount, summary,
//   quote, book, source, needsReview, summaryType}]} — sharded by first root
//   letter (2026-12-14: single file reached 7.15 MB at 9,006 roots, over the
//   3.6 MB largest-lazy-shard budget; 28 shards, largest ~0.43 MB), lazy-loaded
//   in parallel by the app, never precached. Builders/tests load via
//   scripts/lib-meanings.mjs.
// The 7 hand-verified roots (علم، رحم، كتب، حكم، نصر، شرب، فتح) are never
// included. Re-running the build is byte-identical except builtAt.
import { readFileSync, writeFileSync, readdirSync, mkdirSync, rmSync, existsSync } from 'node:fs';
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
    reviewStatus: needsReview ? 'needs-review' : (summaryType === 'editorial' ? 'editorial' : 'draft-unreviewed'),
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
    draftUnreviewed: meanings.filter((m) => m.reviewStatus === 'draft-unreviewed').length,
    reviewStatusNote: 'needsReview يعني ملخصًا فارغًا فقط؛ reviewStatus=draft-unreviewed يعني ملخصًا بالمعنى لم يُراجَع تحريريًا بعد',
    builtAt: new Date().toISOString(),
    source: 'data/lexicons (first excerpt, order: لسان العرب > تاج العروس > المحكم; 11 roots resolved from fallback entries in order: تاج العروس > المحكم > الصحاح > أساس البلاغة > المعجم العربي; 2026-12-05 Qur\'anic-usage review: 94 summaries rewritten to lead with the Qur\'anic meaning — 52 quotes switched to the entry covering it, 42 editorial summaries tagged «ملخص تحريري»; 2026-12-06 weak-entries fix: 5 roots reordered to lead with the Qur\'anic meaning with summaries from the full entry text (ن-و-ر، م-ل-ك، ك-و-ن، ق-ر-ر، ع-ي-ن), ق-ب-ل quote/summary from the full الصحاح text, 34 of the remaining 39 editorial roots converted to «ملخص بالمعنى» from the full entry text of the covering book (new book order: المفردات > تاج العروس > لسان العرب > المحكم > الصحاح > أساس البلاغة > القاموس المحيط > كتاب العين), 5 roots stay editorial, quotes re-windowed to start at the Qur\'anic-meaning passage; 2026-12-06 pre-publish fixes: 400-char summary cap — 8 over-long summaries shortened to the shortest connected passage covering the Qur\'anic meaning (أ-ذ-ن، ض-ر-ب، ب-ش-ر، م-ل-ك، ن-و-ر، ب-ي-ن، ع-ر-ف، ش-ط-ن), ش-ط-ن switched to تاج العروس, س-م-و switched to المحكم, ج-ن-ن and م-ر-أ switched to لسان العرب (Taj brackets removed), ع-ي-ن trailing fragment removed, ق-ر-ر kept on الصحاح after checking المفردات (no entry) and تاج العروس (no clean bracket-free passage covering القرار والمستقر)); 2026-12-14 meanings-expansion batch 1: +100 Qur\'anic roots (quranCount 28..18, part-8 summaries بالمعنى ≤400 chars from the named book excerpt in data/lexicons only, governing order المفردات > تاج العروس > لسان العرب > المحكم > الصحاح > أساس البلاغة > القاموس المحيط > كتاب العين, next covering book where تاج excerpt missed the Qur\'anic sense; skipped insufficient خ-ز-و/م-ن-ي/ن-ش-ر and took غ-ر-ب/ف-ك-ه/ث-ب-ت to reach 100); 2026-12-14 meanings-expansion batch 2: +100 Qur\'anic roots (quranCount 18..12, part-9 summaries بالمعنى ≤400 chars from the named book excerpt in data/lexicons only, same governing order, next covering book where the earlier excerpt missed the Qur\'anic sense; skipped insufficient خ-ز-و/م-ن-ي/ن-ش-ر still, plus م-ل-ل/س-و-ر/ل-ب-ب/ث-و-و/ع-ش-و/ح-و-ر/ج-ب-ي/ح-س-ر, and took through ط-ي-ن to reach 100); 2026-12-14 meanings-expansion batch 3: +100 Qur\'anic roots (quranCount 12..8, part-10 summaries بالمعنى ≤400 chars from the named book excerpt in data/lexicons only, same governing order, next covering book where the earlier excerpt missed the Qur\'anic sense; skipped insufficient ل-ح-م/ض-ح-ك/د-و-م/ص-ف-ح plus earlier skipped still, and took through ت-ر-ف to reach 100); 2026-12-14 meanings-expansion batches 4-13: +939 remaining Qur\'anic roots (part-11..20, 54 skipped insufficient, Qur\'anic without meaning 69); batches 14-23: +999 non-Qur\'anic wave 1 (part-21..30, 1 skipped); batches 24-43: +1,990 non-Qur\'anic wave 2 (part-31..50, 10 skipped); wave 3: +4,471 remaining non-Qur\'anic roots with excerpts (part-51..95, 184 skipped insufficient) — same method throughout: summaries بالمعنى ≤400 chars from the named book excerpt in data/lexicons only, governing order المفردات > تاج العروس > لسان العرب > المحكم > الصحاح > أساس البلاغة > القاموس المحيط > كتاب العين, المعجم العربي الإنجليزي last resort only, verbatim quote verified exact substring, never invented; total entries 9,006)',
    note: 'الملخص «بالمعنى» مكتوب من نص الاقتباس فقط؛ والملخص «التحريري» مكتوب من الاستخدام القرآني نفسه حين لا يغطي أي مدخل بالترتيب المعنى القرآني، أو من نص أرسله صاحب العمل؛ الجذر الذي لا يوضح نصُّه معناه يُترك ملخصه فارغًا ويُوسم «محتاج مراجعة». ملخصات مرحلة 2026-12-06 منقولة من النص الكامل للكتاب المسمّى (جمل حرفية كاملة، أو كلمات النص نفسه مع إغلاق الجملة بنقطة حيث ينتهي المقطع بفاصلة)؛ والاقتباس يبدأ من موضع المعنى القرآني في النص الكامل. سقف طول الملخص ٤٠٠ حرف (تعديلات ما قبل النشر 2026-12-06). دفعة التوسع الأولى 2026-12-14: ١٠٠ جذر قرآني جديد بملخصات بالمعنى من مقتطف الكتاب المسمى في البيانات فقط، والنقل حرفي كما في البيانات؛ الملخصات مسودة — لم تُراجَع تحريريًا بعد، ولا معنى مخترعًا؛ ٣ جذور أُجّلت لعدم كفاية المقتطفات (خ-ز-و، م-ن-ي، ن-ش-ر). دفعة التوسع الثانية 2026-12-14: ١٠٠ جذر قرآني جديد آخر بملخصات بالمعنى من مقتطف الكتاب المسمى في البيانات فقط، والنقل حرفي كما في البيانات؛ الملخصات مسودة — لم تُراجَع تحريريًا بعد، ولا معنى مخترعًا؛ أُجّلت لعدم كفاية المقتطفات خ-ز-و وم-ن-ي ون-ش-ر وم-ل-ل وس-و-ر ول-ب-ب وث-و-و وع-ش-و وح-و-ر وج-ب-ي وح-س-ر. دفعة التوسع الثالثة 2026-12-14: ١٠٠ جذر قرآني جديد آخر بملخصات بالمعنى من مقتطف الكتاب المسمى في البيانات فقط، والنقل حرفي كما في البيانات؛ الملخصات مسودة — لم تُراجَع تحريريًا بعد، ولا معنى مخترعًا؛ أُجّلت لعدم كفاية المقتطفات ل-ح-م وض-ح-ك ود-و-م وص-ف-ح إضافة إلى المؤجلة قبلها. دفعات التوسع ٤–١٣ 2026-12-14: ٩٣٩ جذرًا قرآنيًا جديدًا آخر بنفس الطريقة حتى نهاية الجذور القرآنية ذات المقتطفات الكافية؛ بقي ٦٩ جذرًا قرآنيًا بلا معنى موثق لعدم كفاية المقتطفات أو غيابها، معلنة في بوابة الدفعات، ولا معنى مخترعًا. دفعات غير القرآنية ١٤–٢٣ 2026-12-14: ٩٩٩ جذرًا غير قرآني جديدًا بنفس الطريقة (الأغنى مقتطفات أولًا ثم الجذر)، وبقي ٦٬٦٥٨ جذرًا غير قرآني بلا معنى موثق معلنًا، ولا معنى مخترعًا. دفعات غير القرآنية ٢٤–٤٣ 2026-12-14: ١٬٩٩٠ جذرًا غير قرآني جديدًا بنفس الطريقة، وأُجّل ١٠ لعدم كفاية المقتطفات. الموجة الثالثة 2026-12-14: ٤٬٤٧١ جذرًا غير قرآني جديدًا بنفس الطريقة حتى نهاية الجذور ذات المقتطفات، وأُجّل ١٨٤ لعدم كفاية المقتطفات؛ المجموع ٩٬٠٠٦ جذور بملخص موثق، وبقي ٢٦٥ جذرًا بلا معنى موثق (٦٩ قرآنيًا و١٩٦ غير قرآني) معلنة بأسبابها، ولا معنى مخترعًا.',
  },
  meanings,
};

const shardDir = join(ROOT, 'data', 'meanings');
mkdirSync(shardDir, { recursive: true });
const byLetter = new Map();
for (const m of meanings) {
  const letter = m.letters[0];
  if (!byLetter.has(letter)) byLetter.set(letter, []);
  byLetter.get(letter).push(m);
}
const shards = [];
for (const letter of [...byLetter.keys()].sort()) {
  const entries = byLetter.get(letter);
  const text = JSON.stringify({ meanings: entries }, null, 1);
  writeFileSync(join(shardDir, letter + '.json'), text, 'utf8');
  shards.push({ file: letter + '.json', letter, count: entries.length, bytes: Buffer.byteLength(text, 'utf8') });
}
writeFileSync(join(shardDir, 'index.json'), JSON.stringify({ meta: out.meta, shards }, null, 1), 'utf8');
const legacy = join(ROOT, 'data', 'meanings.json');
if (existsSync(legacy)) rmSync(legacy);
console.log(`meanings shards: ${shards.length} files, largest ${Math.max(...shards.map((x) => x.bytes))} bytes`);
console.log(`meanings: ${meanings.length} roots — ${withSummary} with summary, ${meanings.length - withSummary} «محتاج مراجعة», ${withQuote} with verbatim quote`);
console.log(`excluded hand-verified roots (never included): ${[...EXCLUDED].join('، ')}`);
