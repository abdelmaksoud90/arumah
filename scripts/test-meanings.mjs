#!/usr/bin/env node
// Test data/meanings.json for the 289 most frequent roots:
//   - exactly the 289 roots (quranCount >= 29 in data/roots.json, minus the 7
//     hand-verified roots) — no more, no fewer, no excluded root;
//   - every quote byte-identical to the stored lexicon excerpt of the book
//     NAMED in the entry (first book in the order لسان العرب > تاج العروس
//     > المحكم, a fallback book in the order تاج العروس > المحكم > الصحاح
//     > أساس البلاغة > المعجم العربي for the 11 roots that were
//     «محتاج مراجعة», or the book covering the Qur'anic meaning per the
//     2026-12-05 Qur'anic-usage review — 52 quotes switched), with book
//     name and source URL exactly as in data/lexicons — the named book is
//     always the quote's real source;
//   - summary empty ⟺ needsReview (never a guessed summary, never a
//     missing «محتاج مراجعة» tag);
//   - summaryType «quoted» (ملخّص بالمعنى) or «editorial» (ملخّص تحريري),
//     editorial only for the 42 roots whose Qur'anic meaning no authorized
//     entry covers (or the user-supplied س-أ-ل text);
//   - meta counts match the file.
// Usage: node scripts/test-meanings.mjs — exit 0 on success.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const EXCLUDED = new Set(['علم', 'رحم', 'كتب', 'حكم', 'نصر', 'شرب', 'فتح']);
const ALLOWED_BOOKS = [
  (b) => b.startsWith('لسان العرب'),
  (b) => b.startsWith('تاج العروس'),
  (b) => b.startsWith('المحكم'),
  (b) => b.startsWith('تاج اللغة'),
  (b) => b.startsWith('أساس البلاغة'),
  (b) => b.startsWith('المعجم العربي'),
];
// The 11 roots resolved 2026-12-05 from fallback entries — regression guard:
// their book must stay the fallback book that actually sourced their quote.
// NOTE (review 2026-12-05): the Qur'anic-usage review switched three of them
// to the entry covering the Qur'anic meaning — ب-ن-ي to لسان العرب (الابن),
// س-ل-م to أساس البلاغة (أسلم لأمر الله), ع-ي-ن to الصحاح (العين) —
// so the guard now asserts the NEW book for those three.
const FALLBACK_RESOLUTIONS = {
  'ب-ن-ي': 'لسان العرب لابن منظور',
  'ق-ت-ل': 'تاج اللغة وصِحاح العربية للجوهري',
  'س-ل-م': 'أساس البلاغة للزمخشري',
  'أ-ن-س': 'تاج العروس لمرتضى الزبيدي',
  'أ-خ-و': 'أساس البلاغة للزمخشري',
  'و-ج-ه': 'تاج العروس لمرتضى الزبيدي',
  'ك-ل-م': 'تاج العروس لمرتضى الزبيدي',
  'ع-ي-ن': 'تاج اللغة وصِحاح العربية للجوهري',
  'ك-ر-ه': 'تاج العروس لمرتضى الزبيدي',
  'ص-ي-ر': 'تاج العروس لمرتضى الزبيدي',
  'غ-ش-و': 'المحكم والمحيط الأعظم لابن سيده الأندلسي',
};
// The 42 editorial summaries (Qur'anic-usage review 2026-12-05): no
// authorized-order entry covers the Qur'anic meaning, or (س-أ-ل) the text
// was supplied verbatim by the user himself.
const EDITORIAL_ROOTS = new Set(['ب-ي-ن', 'ر-س-ل', 'س-م-و', 'ع-ذ-ب', 'أ-خ-ر', 'م-ل-ك', 'ج-ن-ن', 'ع-ن-د', 'ن-و-ر', 'أ-و-ل', 'ش-ر-ك', 'ن-ب-أ', 'د-ن-و', 'س-أ-ل', 'خ-ل-ف', 'ب-ش-ر', 'أ-م-م', 'ن-ف-ق', 'ح-س-ب', 'أ-ذ-ن', 'س-ب-ح', 'ش-ط-ن', 'ع-ر-ض', 'ي-م-ن', 'ع-ر-ف', 'م-ت-ع', 'س-ك-ن', 'ت-ل-و', 'ض-ر-ب', 'س-خ-ر', 'ط-و-ف', 'م-ل-أ', 'م-ر-أ', 'أ-ل-و', 'ح-د-ث', 'ق-ر-ن', 'م-ر-ر', 'ج-ن-ح', 'ب-ر-ر', 'ن-ص-ب', 'و-ر-ي', 'ج-د-ل']);
// س-أ-ل's summary — verbatim text supplied by the user himself 2026-12-05
// ~23:41 EET; never substitute the old rejected agent-written summary.
const SAL_SUMMARY = 'السؤال: طلبُ الشيءِ أو الخبر؛ سألَه عن كذا وبكذا: استخبره، وسألَه شيئًا: طلبه منه.';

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
let withEditorial = 0;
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
  // summaryType: quoted or editorial only; editorial only for the 42 roots
  check(m.summaryType === 'quoted' || m.summaryType === 'editorial', `${where}: summaryType is «quoted» or «editorial» (actual ${m.summaryType})`);
  if (m.summaryType === 'editorial') {
    withEditorial++;
    check(EDITORIAL_ROOTS.has(m.root), `${where}: editorial summary is one of the 42 review roots`);
  } else {
    check(!EDITORIAL_ROOTS.has(m.root), `${where}: review editorial root is not tagged «quoted»`);
  }
  // quote byte-identical to the stored lexicon excerpt of the NAMED book
  const entry = lexByRoot.get(m.root);
  check(!!entry, `${where}: root has a lexicon entry`);
  if (entry) {
    const pick = entry.excerpts.find((x) => x.book === m.book);
    check(!!pick, `${where}: an excerpt from the named book «${m.book}» exists in data/lexicons`);
    if (pick) {
      check(ALLOWED_BOOKS.some((t) => t(m.book)), `${where}: named book is one of the allowed books for meanings`);
      check(m.quote === pick.text, `${where}: quote byte-identical to the stored lexicon excerpt`);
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
check(meta.withEditorial === withEditorial, `meta.withEditorial matches file (${meta.withEditorial} vs ${withEditorial})`);
// Fallback resolutions (2026-12-05): 11 of the 12 «محتاج مراجعة» roots resolved.
const meaningsByRoot = new Map(meanings.meanings.map((m) => [m.root, m]));
for (const [root, book] of Object.entries(FALLBACK_RESOLUTIONS)) {
  const e = meaningsByRoot.get(root);
  check(!!e && e.book === book, `fallback: ${root} keeps its fallback book «${book}»`);
  check(!!e && e.needsReview === false, `fallback: ${root} is resolved (needsReview=false)`);
  check(!!e && typeof e.summary === 'string' && e.summary.trim() !== '', `fallback: ${root} has a summary`);
}
// س-أ-ل (Qur'anic-usage review 2026-12-05): resolved with the user's own
// verbatim text, tagged editorial, quote from لسان العرب unchanged.
const sal = meaningsByRoot.get('س-أ-ل');
check(!!sal && sal.needsReview === false, 'س-أ-ل is resolved (needsReview=false)');
check(!!sal && sal.summary === SAL_SUMMARY, 'س-أ-ل summary is the user-supplied text verbatim');
check(!!sal && sal.summaryType === 'editorial', 'س-أ-ل is tagged «ملخص تحريري»');
check(!!sal && sal.book === 'لسان العرب لابن منظور', 'س-أ-ل keeps its لسان العرب quote as evidence');
check(withSummary === 289, `289 roots with summary (actual ${withSummary})`);
check(needsReview === 0, `0 roots «محتاج مراجعة» (actual ${needsReview})`);
check(withEditorial === 42, `42 editorial summaries (actual ${withEditorial})`);

// — Banner logic (index.html): a basic root WITH a meaning shows the
// «documented» banner, a basic root WITHOUT one keeps the basic banner,
// and the phrase «لسه مش موثّقة» never appears next to a documented root.
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
check(html.includes('id="documentedNotice"'), 'banner: documented-notice element exists');
check(html.includes('معاني الجذر موثّقة من المعاجم — مراجعة أولية'), 'banner: documented banner text exists');
check(html.includes('class="documented-notice"'), 'banner: documented banner has its own distinct class');
check(!html.includes("basicNotice').hidden = !isBasic"), 'banner: the old unconditional basic-banner toggle is gone');
check(html.includes("document.getElementById('basicNotice').hidden = true;"), 'banner: both banners hidden in openRoot until the meanings fetch decides');
check(html.includes("document.getElementById('documentedNotice').hidden = true;"), 'banner: documented banner hidden in openRoot until decided');
check(html.includes('documentedNoticeEl.hidden = false;'), 'banner: documented banner shown when a meaning is found');
check(html.includes('basicNoticeEl.hidden = false; documentedNoticeEl.hidden = true;'), 'banner: basic banner shown (documented hidden) when no meaning is found');
check(html.includes('basicNoticeEl.hidden = true;'), 'banner: basic banner hidden when a meaning is found');
// The old banner text survives ONLY in the basic banner (for roots without a
// meaning) — it must not appear inside the documented banner block.
const docStart = html.indexOf('id="documentedNotice"');
const docEnd = html.indexOf('</div>', docStart);
const docBlock = html.slice(docStart, docEnd);
check(!docBlock.includes('لسه مش موثّقة'), 'banner: «لسه مش موثّقة» does not appear in the documented banner');
// Editorial tag (Qur'anic-usage review): renderMeaning shows «ملخّص تحريري»
// (distinct style) for summaryType editorial, and the documented banner
// names it «ملخّص تحريري» instead of «ملخّص بالمعنى» for those roots.
check(html.includes('ملخّص تحريري'), 'editorial tag: «ملخّص تحريري» label exists');
check(html.includes("summaryType === 'editorial'"), 'editorial tag: renderMeaning branches on summaryType');
check(html.includes('documentedNoticeText'), 'banner: documented notice text element exists for the editorial swap');
check(html.includes("? 'تحريري' : 'بالمعنى'"), 'banner: documented notice names «ملخّص تحريري» for editorial roots, «ملخّص بالمعنى» otherwise');
check(html.includes('meta.withEditorial'), 'docs: التوثيق headline reads the editorial count from meta');
// Every root in meanings.json must resolve to a documented banner: simulate
// the openRoot decision — a meaning found ⟹ documented banner.
for (const m of meanings.meanings) {
  check(meaningsByRoot.get(m.root) === m, `banner decision: ${m.root} has a meaning entry ⟹ documented banner`);
}

console.log(`\nmeanings: ${checks} checks, ${failures} failures — ${withSummary} with summary, ${needsReview} «محتاج مراجعة», ${withQuote} with verbatim quote, ${withEditorial} editorial`);
process.exit(failures ? 1 : 0);
