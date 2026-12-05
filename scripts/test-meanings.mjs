#!/usr/bin/env node
// Test data/meanings.json for the 289 most frequent roots:
//   - exactly the 289 roots (quranCount >= 29 in data/roots.json, minus the 7
//     hand-verified roots) — no more, no fewer, no excluded root;
//   - every quote byte-identical to the stored lexicon excerpt it claims
//     (first book in the order لسان العرب > تاج العروس > المحكم), with book
//     name and source URL exactly as in data/lexicons;
//   - summary empty ⟺ needsReview (never a guessed summary, never a
//     missing «محتاج مراجعة» tag);
//   - meta counts match the file.
// Usage: node scripts/test-meanings.mjs — exit 0 on success.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const EXCLUDED = new Set(['علم', 'رحم', 'كتب', 'حكم', 'نصر', 'شرب', 'فتح']);
const PRIORITY = [
  (b) => b.startsWith('لسان العرب'),
  (b) => b.startsWith('تاج العروس'),
  (b) => b.startsWith('المحكم'),
];

let checks = 0;
let failures = 0;
function check(ok, msg) {
  checks++;
  if (!ok) { failures++; console.error(`✗ ${msg}`); }
}

const roots = JSON.parse(readFileSync(join(ROOT, 'data', 'roots.json'), 'utf8'));
const meanings = JSON.parse(readFileSync(join(ROOT, 'data', 'meanings.json'), 'utf8'));
const lexIndex = JSON.parse(readFileSync(join(ROOT, 'data', 'lexicons', 'index.json'), 'utf8'));

const lexByRoot = new Map();
for (const f of new Set(Object.values(lexIndex.roots))) {
  for (const e of JSON.parse(readFileSync(join(ROOT, 'data', 'lexicons', f), 'utf8'))) lexByRoot.set(e.root, e);
}

const hyph = (letters) => letters.join('-');
const expected = roots
  .filter((r) => (r.quranCount || 0) >= 29 && !EXCLUDED.has(r.root))
  .map((r) => hyph(r.letters));
const expectedSet = new Set(expected);

check(Array.isArray(meanings.meanings), 'data/meanings.json: «meanings» is an array');
check(meanings.meanings.length === 289, `data/meanings.json: 289 entries (actual ${meanings.meanings.length})`);
check(new Set(meanings.meanings.map((m) => m.root)).size === meanings.meanings.length, 'no duplicate root in data/meanings.json');

const rootByHyph = new Map(roots.map((r) => [hyph(r.letters), r]));
let withSummary = 0;
let needsReview = 0;
let withQuote = 0;
for (const m of meanings.meanings) {
  const where = `meaning ${m.root}`;
  check(expectedSet.has(m.root), `${where}: root is in the 289 selection (quranCount >= 29, not hand-verified)`);
  check(!EXCLUDED.has(rootByHyph.get(m.root)?.root), `${where}: not one of the 7 excluded hand-verified roots`);
  const src = rootByHyph.get(m.root);
  check(src && (src.quranCount || 0) >= 29, `${where}: quranCount >= 29 in data/roots.json`);
  check(JSON.stringify(m.letters) === JSON.stringify(src?.letters || null), `${where}: letters match data/roots.json`);
  check(m.quranCount === src?.quranCount, `${where}: quranCount matches data/roots.json`);
  // summary empty ⟺ needsReview
  const s = typeof m.summary === 'string' ? m.summary.trim() : '';
  if (m.needsReview) { needsReview++; check(s === '', `${where}: needsReview=true ⟹ summary empty`); }
  else { withSummary++; check(s !== '', `${where}: needsReview=false ⟹ summary present`); }
  // quote byte-identical to the stored lexicon excerpt from the priority book
  const entry = lexByRoot.get(m.root);
  check(!!entry, `${where}: root has a lexicon entry`);
  if (entry) {
    let pick = null;
    for (const test of PRIORITY) { pick = entry.excerpts.find((x) => test(x.book)); if (pick) break; }
    check(!!pick, `${where}: a priority-book excerpt (لسان/تاج/محكم) exists`);
    if (pick) {
      check(m.quote === pick.text, `${where}: quote byte-identical to the stored lexicon excerpt`);
      check(m.book === pick.book, `${where}: book name exactly as in data/lexicons`);
      check(m.source === pick.source, `${where}: source URL exactly as in data/lexicons`);
      if (m.quote !== '') withQuote++;
    }
  }
}
for (const r of expected) {
  check(meanings.meanings.some((m) => m.root === r), `selection: ${r} has a meaning entry`);
}

const meta = meanings.meta || {};
check(meta.totalRoots === 289, `meta.totalRoots = 289 (actual ${meta.totalRoots})`);
check(meta.withSummary === withSummary, `meta.withSummary matches file (${meta.withSummary} vs ${withSummary})`);
check(meta.needsReview === needsReview, `meta.needsReview matches file (${meta.needsReview} vs ${needsReview})`);
check(meta.withQuote === withQuote, `meta.withQuote matches file (${meta.withQuote} vs ${withQuote})`);

console.log(`\nmeanings: ${checks} checks, ${failures} failures — ${withSummary} with summary, ${needsReview} «محتاج مراجعة», ${withQuote} with verbatim quote`);
process.exit(failures ? 1 : 0);
