#!/usr/bin/env node
// Build data/meanings.json for the 289 most frequent roots (quranCount >= 29,
// minus the 7 hand-verified roots).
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
//                                     overwrite those 11 with the first pick again.)
//   - scripts/meanings-part-*.json: per root {root, summary, needsReview}
//                                     (summary = 1–2 lines written ONLY from the quoted text;
//                                     summary empty ⟺ needsReview)
// WARNING (review 2026-12-05): data/meanings.json now carries the
//   Qur'anic-usage review — 94 summaries rewritten to lead with the
//   Qur'anic meaning, 52 quotes switched to the entry covering it, 42
//   editorial summaries tagged summaryType «editorial» (incl. س-أ-ل with
//   the user's own verbatim text). Re-running this build would OVERWRITE
//   all of that (it rebuilds from the pre-review work/part files and drops
//   summaryType). Do NOT re-run it until the work/part files are updated
//   to the reviewed content.
// Output: data/meanings.json {meta, meanings: [{root, letters, quranCount, summary,
//   quote, book, source, needsReview}]} — one file, lazy-loaded, never precached.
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
  meanings.push({
    root: w.root,
    letters: w.letters,
    quranCount: w.quranCount,
    summary,
    quote: w.quote,
    book: w.book,
    source: w.source,
    needsReview,
  });
}

const withSummary = meanings.filter((m) => !m.needsReview).length;
const withQuote = meanings.filter((m) => m.quote !== '').length;

const out = {
  meta: {
    totalRoots: meanings.length,
    withSummary,
    needsReview: meanings.length - withSummary,
    withQuote,
    builtAt: new Date().toISOString(),
    source: 'data/lexicons (first excerpt, order: لسان العرب > تاج العروس > المحكم; 11 roots resolved from fallback entries in order: تاج العروس > المحكم > الصحاح > أساس البلاغة > المعجم العربي)',
    note: 'الملخصات مكتوبة من نص الاقتباس فقط؛ الجذر الذي لا يوضح نصُّه معناه يُترك ملخصه فارغًا ويُوسم «محتاج مراجعة».',
  },
  meanings,
};

writeFileSync(join(ROOT, 'data', 'meanings.json'), JSON.stringify(out, null, 1), 'utf8');
console.log(`meanings: ${meanings.length} roots — ${withSummary} with summary, ${meanings.length - withSummary} «محتاج مراجعة», ${withQuote} with verbatim quote`);
console.log(`excluded hand-verified roots (never included): ${[...EXCLUDED].join('، ')}`);
