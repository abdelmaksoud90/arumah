#!/usr/bin/env node
// Prep for the 289-meanings stage: select roots, pick the first priority-book
// excerpt (لسان العرب > تاج العروس > المحكم), write a work file for summary writers.
// ONE-TIME: scripts/meanings-work.json now contains 11 fallback resolutions
// (2026-12-05 — quotes taken from later books in the order تاج العروس > المحكم
// > الصحاح > أساس البلاغة > المعجم العربي for the 11 roots that were
// «محتاج مراجعة»). Re-running this script would overwrite those 11 with the
// first pick again — do NOT re-run it without re-applying the resolutions.
import { readFileSync, writeFileSync } from 'node:fs';

const roots = JSON.parse(readFileSync('data/roots.json', 'utf8'));
const lexIndex = JSON.parse(readFileSync('data/lexicons/index.json', 'utf8'));

const EXCLUDED = new Set(['علم', 'رحم', 'كتب', 'حكم', 'نصر', 'شرب', 'فتح']);
const hyph = (letters) => letters.join('-');

const selected = roots
  .filter((r) => (r.quranCount || 0) >= 29 && !EXCLUDED.has(r.root))
  .sort((a, b) => (b.quranCount - a.quranCount) || a.root.localeCompare(b.root, 'ar'));

console.log('selected:', selected.length);

// Load all lexicon letter files once.
const lexByRoot = new Map();
for (const letterFile of new Set(Object.values(lexIndex.roots))) {
  const entries = JSON.parse(readFileSync(`data/lexicons/${letterFile}`, 'utf8'));
  for (const e of entries) lexByRoot.set(e.root, e);
}

const PRIORITY = [
  (b) => b.startsWith('لسان العرب'),
  (b) => b.startsWith('تاج العروس'),
  (b) => b.startsWith('المحكم'),
];

const work = [];
let noLexicon = [];
let noPriorityBook = [];
const bookCounts = {};

for (const r of selected) {
  const key = hyph(r.letters);
  const entry = lexByRoot.get(key);
  if (!entry) { noLexicon.push(key); work.push({ root: key, letters: r.letters, quranCount: r.quranCount, quote: '', book: '', source: '' }); continue; }
  let pick = null;
  for (const test of PRIORITY) {
    pick = entry.excerpts.find((x) => test(x.book));
    if (pick) break;
  }
  if (!pick) {
    noPriorityBook.push({ root: key, books: entry.excerpts.map((x) => x.book) });
    work.push({ root: key, letters: r.letters, quranCount: r.quranCount, quote: '', book: '', source: '' });
    continue;
  }
  const short = pick.book.startsWith('لسان العرب') ? 'لسان العرب' : pick.book.startsWith('تاج العروس') ? 'تاج العروس' : 'المحكم';
  bookCounts[short] = (bookCounts[short] || 0) + 1;
  work.push({ root: key, letters: r.letters, quranCount: r.quranCount, quote: pick.text, book: pick.book, source: pick.source });
}

console.log('no lexicon entry at all:', noLexicon.length, JSON.stringify(noLexicon));
console.log('no priority book:', noPriorityBook.length);
for (const x of noPriorityBook) console.log('  ', x.root, '->', JSON.stringify(x.books));
console.log('chosen book distribution:', bookCounts);
console.log('with quote:', work.filter((w) => w.quote).length);

writeFileSync('scripts/meanings-work.json', JSON.stringify(work, null, 1), 'utf8');
console.log('wrote scripts/meanings-work.json');
