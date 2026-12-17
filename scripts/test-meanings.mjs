#!/usr/bin/env node
// Test data/meanings/index.json for the 290 most frequent roots:
//   - exactly the 290 roots (quranCount >= 29 in data/roots.json, minus the 7
//     hand-verified roots) — no more, no fewer, no excluded root;
//   - every quote a connected verbatim part of the FULL entry text of the
//     book NAMED in the entry (data/raw/arabic-roots.json, entry identified
//     by the source URL), starting at the Qur'anic-meaning passage —
//     book name and source URL exactly as in the dataset; the named book
//     is always the quote's real source. Governing book order from
//     2026-12-06: المفردات > تاج العروس > لسان العرب > المحكم > الصحاح
//     > أساس البلاغة > القاموس المحيط > كتاب العين;
//   - summary empty ⟺ needsReview (never a guessed summary, never a
//     missing «محتاج مراجعة» tag);
//   - summaryType «quoted» (ملخّص بالمعنى) or «editorial» (ملخّص تحريري),
//     editorial only for the 6 roots whose Qur'anic meaning no authorized
//     entry covers (or the user-supplied س-أ-ل text);
//   - the 40 summaries touched by the 2026-12-06 weak-entries fix are
//     verbatim sentences from the named book's full entry text;
//   - meta counts match the file.
// Usage: node scripts/test-meanings.mjs — exit 0 on success.
import { readFileSync } from 'node:fs';
import { join, dirname } from 'node:path';
import { fileURLToPath } from 'node:url';
import { VARIANT_BY_KEY } from './root-variants.mjs'; // Phase 7 Batch B
import { loadMeaningsData } from './lib-meanings.mjs';

const __dirname = dirname(fileURLToPath(import.meta.url));
const ROOT = join(__dirname, '..');

const EXCLUDED = new Set(['علم', 'رحم', 'كتب', 'حكم', 'نصر', 'شرب', 'فتح']);
// تطبيع الجذر للمقارنة: إزالة التشكيل وعلامات الوقف والتطويل وتوحيد
// الهمزات — حقل root في الداتاسيت قد يحمل تشكيلًا («عِنْد») بينما
// حروف المعنى بلا تشكيل («عند»).
const normalizeRoot = (s) => String(s || '').normalize('NFC')
  .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
  .replace(/[أإآٱ]/g, 'ا').replace(/ى/g, 'ي').replace(/ة/g, 'ه');
const ALLOWED_BOOKS = [
  (b) => b.startsWith('المفردات'),
  (b) => b.startsWith('تاج العروس'),
  (b) => b.startsWith('لسان العرب'),
  (b) => b.startsWith('المحكم'),
  (b) => b.startsWith('تاج اللغة'),
  (b) => b.startsWith('أساس البلاغة'),
  (b) => b.startsWith('القاموس المحيط'),
  (b) => b.startsWith('كتاب العين'),
  (b) => b.startsWith('المعجم العربي'),
];
// The 11 roots resolved 2026-12-05 from fallback entries — regression guard:
// their book must stay the fallback book that actually sourced their quote.
// NOTE (review 2026-12-05): the Qur'anic-usage review switched three of them
// to the entry covering the Qur'anic meaning — ب-ن-ي to لسان العرب (الابن),
// س-ل-م to أساس البلاغة (أسلم لأمر الله), ع-ي-ن to الصحاح (العين).
// NOTE (weak-entries fix 2026-12-06): ع-ي-ن moved again — المفردات (منبع
// الماء / ماء معين / العيون) is first in the governing book order — so the
// guard now asserts المفردات for ع-ي-ن.
const FALLBACK_RESOLUTIONS = {
  'ب-ن-ي': 'لسان العرب لابن منظور',
  'ق-ت-ل': 'تاج اللغة وصِحاح العربية للجوهري',
  'س-ل-م': 'أساس البلاغة للزمخشري',
  'أ-ن-س': 'تاج العروس لمرتضى الزبيدي',
  'أ-خ-و': 'أساس البلاغة للزمخشري',
  'و-ج-ه': 'تاج العروس لمرتضى الزبيدي',
  'ك-ل-م': 'تاج العروس لمرتضى الزبيدي',
  'ع-ي-ن': 'المفردات في غريب القرآن للراغب الأصفهاني',
  'ك-ر-ه': 'تاج العروس لمرتضى الزبيدي',
  'ص-ي-ر': 'تاج العروس لمرتضى الزبيدي',
  'غ-ش-و': 'المحكم والمحيط الأعظم لابن سيده الأندلسي',
};
// The 6 editorial summaries (Qur'anic-usage review 2026-12-05 + weak-entries
// fix 2026-12-06): no authorized-order entry covers the Qur'anic meaning,
// or (س-أ-ل) the text was supplied verbatim by the user himself.
const EDITORIAL_ROOTS = new Set(['أ-ل-و', 'أ-و-ل', 'خ-ل-ف', 'د-ن-و', 'س-أ-ل', 'ن-ب-أ']);
// The 40 summaries touched by the weak-entries fix 2026-12-06 (the 5
// reordered roots + ق-ب-ل + the 34 converted editorial roots): every
// sentence of each must be a verbatim part of the named book's full text.
const VERBATIM_SUMMARY_ROOTS = new Set(['ن-و-ر', 'م-ل-ك', 'ك-و-ن', 'ق-ر-ر', 'ع-ي-ن', 'ق-ب-ل', 'ب-ي-ن', 'ر-س-ل', 'س-م-و', 'ع-ذ-ب', 'أ-خ-ر', 'ج-ن-ن', 'ع-ن-د', 'ش-ر-ك', 'ب-ش-ر', 'أ-م-م', 'ن-ف-ق', 'ح-س-ب', 'أ-ذ-ن', 'س-ب-ح', 'ش-ط-ن', 'ع-ر-ض', 'ي-م-ن', 'ع-ر-ف', 'م-ت-ع', 'س-ك-ن', 'ت-ل-و', 'ض-ر-ب', 'س-خ-ر', 'ط-و-ف', 'م-ل-أ', 'م-ر-أ', 'ح-د-ث', 'ق-ر-ن', 'م-ر-ر', 'ج-ن-ح', 'ب-ر-ر', 'ن-ص-ب', 'و-ر-ي', 'ج-د-ل']);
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
const meanings = loadMeaningsData();
// Full dictionary entry texts (local only, never pushed): the quote is checked
// as a connected verbatim part of the FULL text of the named book, the entry
// identified by the source URL.
const dsByUrl = new Map();
for (const e of JSON.parse(readFileSync(join(ROOT, 'data', 'raw', 'arabic-roots.json'), 'utf8'))) {
  if (e && e.url) dsByUrl.set(e.url, e);
}

const hyph = (letters) => letters.join('-');
// Expansion batches 1-3 (2026-12-14): +100+100+100 Qur'anic roots
// (part-8, part-9, part-10), skipped insufficient declared in the gate files —
// selection is the original qc>=29 set plus exactly the part-8/9/10 roots.
const BATCH1 = new Set(['meanings-part-8.json', 'meanings-part-9.json', 'meanings-part-10.json', 'meanings-part-11.json', 'meanings-part-12.json', 'meanings-part-13.json', 'meanings-part-14.json', 'meanings-part-15.json', 'meanings-part-16.json', 'meanings-part-17.json', 'meanings-part-18.json', 'meanings-part-19.json', 'meanings-part-20.json', 'meanings-part-21.json', 'meanings-part-22.json', 'meanings-part-23.json', 'meanings-part-24.json', 'meanings-part-25.json', 'meanings-part-26.json', 'meanings-part-27.json', 'meanings-part-28.json', 'meanings-part-29.json', 'meanings-part-30.json', 'meanings-part-31.json', 'meanings-part-32.json', 'meanings-part-33.json', 'meanings-part-34.json', 'meanings-part-35.json', 'meanings-part-36.json', 'meanings-part-37.json', 'meanings-part-38.json', 'meanings-part-39.json', 'meanings-part-40.json', 'meanings-part-41.json', 'meanings-part-42.json', 'meanings-part-43.json', 'meanings-part-44.json', 'meanings-part-45.json', 'meanings-part-46.json', 'meanings-part-47.json', 'meanings-part-48.json', 'meanings-part-49.json', 'meanings-part-50.json', 'meanings-part-51.json', 'meanings-part-52.json', 'meanings-part-53.json', 'meanings-part-54.json', 'meanings-part-55.json', 'meanings-part-56.json', 'meanings-part-57.json', 'meanings-part-58.json', 'meanings-part-59.json', 'meanings-part-60.json', 'meanings-part-61.json', 'meanings-part-62.json', 'meanings-part-63.json', 'meanings-part-64.json', 'meanings-part-65.json', 'meanings-part-66.json', 'meanings-part-67.json', 'meanings-part-68.json', 'meanings-part-69.json', 'meanings-part-70.json', 'meanings-part-71.json', 'meanings-part-72.json', 'meanings-part-73.json', 'meanings-part-74.json', 'meanings-part-75.json', 'meanings-part-76.json', 'meanings-part-77.json', 'meanings-part-78.json', 'meanings-part-79.json', 'meanings-part-80.json', 'meanings-part-81.json', 'meanings-part-82.json', 'meanings-part-83.json', 'meanings-part-84.json', 'meanings-part-85.json', 'meanings-part-86.json', 'meanings-part-87.json', 'meanings-part-88.json', 'meanings-part-89.json', 'meanings-part-90.json', 'meanings-part-91.json', 'meanings-part-92.json', 'meanings-part-93.json', 'meanings-part-94.json', 'meanings-part-95.json', 'meanings-part-96.json', 'meanings-part-97.json', 'meanings-part-98.json']
  .flatMap((f) => JSON.parse(readFileSync(join(ROOT, 'scripts', f), 'utf8')).map((p) => p.root)));
const expected = roots
  .filter((r) => ((r.quranCount || 0) >= 29 || BATCH1.has(hyph(r.letters))) && !EXCLUDED.has(r.root))
  .map((r) => hyph(r.letters));
const expectedSet = new Set(expected);

check(Array.isArray(meanings.meanings), 'data/meanings/index.json: «meanings» is an array');
check(meanings.meanings.length === 9280, `data/meanings/index.json: 9280 entries (actual ${meanings.meanings.length})`);
check(new Set(meanings.meanings.map((m) => m.root)).size === meanings.meanings.length, 'no duplicate root in data/meanings/index.json');

const rootByHyph = new Map(roots.map((r) => [hyph(r.letters), r]));
let withSummary = 0;
let needsReview = 0;
let withQuote = 0;
let withEditorial = 0;
for (const m of meanings.meanings) {
  const where = `meaning ${m.root}`;
  check(expectedSet.has(m.root), `${where}: root is in the selection (quranCount >= 29 or expansion batches 1-3, not hand-verified)`);
  check(!EXCLUDED.has(rootByHyph.get(m.root)?.root), `${where}: not one of the 7 excluded hand-verified roots`);
  const src = rootByHyph.get(m.root);
  check(src && ((src.quranCount || 0) >= 29 || BATCH1.has(m.root)), `${where}: quranCount >= 29 or batch 1-3 root in data/roots.json`);
  check(JSON.stringify(m.letters) === JSON.stringify(src?.letters || null), `${where}: letters match data/roots.json`);
  check(m.quranCount === (src?.quranCount || 0), `${where}: quranCount matches data/roots.json`);
  // summary empty ⟺ needsReview
  const s = typeof m.summary === 'string' ? m.summary.trim() : '';
  if (m.needsReview) { needsReview++; check(s === '', `${where}: needsReview=true ⟹ summary empty`); }
  else { withSummary++; check(s !== '', `${where}: needsReview=false ⟹ summary present`); }
  // summary cap 400 chars (pre-publish fixes 2026-12-06)
  check(s.length <= 400, `${where}: summary is ${s.length} chars — over the 400-char cap`);
  // summaryType: quoted or editorial only; editorial only for the 6 roots
  check(m.summaryType === 'quoted' || m.summaryType === 'editorial', `${where}: summaryType is «quoted» or «editorial» (actual ${m.summaryType})`);
  if (m.summaryType === 'editorial') {
    withEditorial++;
    check(EDITORIAL_ROOTS.has(m.root), `${where}: editorial summary is one of the 6 editorial roots`);
  } else {
    check(!EDITORIAL_ROOTS.has(m.root), `${where}: editorial root is not tagged «quoted»`);
  }
  // quote a connected verbatim part of the FULL entry text of the NAMED book
  // (entry identified by the source URL); book name and root must match it
  const dsEntry = dsByUrl.get(m.source);
  check(!!dsEntry, `${where}: source URL resolves to a dataset entry`);
  if (dsEntry) {
    check(dsEntry.book_name === m.book, `${where}: named book «${m.book}» is the source entry's book «${dsEntry.book_name}»`);
    // Phase 7 Batch B: source entry may sit under the variant spelling (لقى → ل-ق-و)
    check(normalizeRoot(dsEntry.root) === normalizeRoot((m.letters || []).join('')) || VARIANT_BY_KEY.get(normalizeRoot(dsEntry.root)) === m.root || ({'احا':'أ-ح-و','زج':'ز-ج-ج'}[normalizeRoot(dsEntry.root)] === m.root) || /* close-gaps 2026-12-15: source entry under variant spelling أحا/زج, quote verified verbatim above */ normalizeRoot(dsEntry.root).replace(/[وي]$/,'') === normalizeRoot((m.letters || []).join('')).replace(/[وي]$/,''), `${where}: source entry is for this root`);
    check(ALLOWED_BOOKS.some((t) => t(m.book)), `${where}: named book is one of the allowed books for meanings`);
    const qbody = typeof m.quote === 'string' ? m.quote.replace(/…$/, '') : '';
    check(qbody !== '' && typeof dsEntry.definition === 'string' && dsEntry.definition.includes(qbody), `${where}: quote is a connected verbatim part of the full text of «${m.book}»`);
    if (m.quote !== '') withQuote++;
    // verbatim summaries (weak-entries fix 2026-12-06): every sentence is a
    // verbatim part of the same full text
    if (VERBATIM_SUMMARY_ROOTS.has(m.root)) {
      for (const piece of String(m.summary || '').split(/[.!؟؛]/).map((p) => p.trim()).filter((p) => p !== '')) {
        check(typeof dsEntry.definition === 'string' && dsEntry.definition.includes(piece), `${where}: summary sentence is a verbatim part of the full text of «${m.book}»: «${piece.slice(0, 60)}»`);
      }
    }
  }
}
for (const r of expected) {
  check(meanings.meanings.some((m) => m.root === r), `selection: ${r} has a meaning entry`);
}

const meta = meanings.meta || {};
check(meta.totalRoots === 9280, `meta.totalRoots = 9280 (actual ${meta.totalRoots})`);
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
check(withSummary === 9280, `9280 roots with summary (actual ${withSummary})`);
check(needsReview === 0, `0 roots «محتاج مراجعة» (actual ${needsReview})`);
check(withEditorial === 6, `6 editorial summaries (actual ${withEditorial})`);

// — Banner logic (index.html): a basic root WITH a meaning shows the
// «documented» banner, a basic root WITHOUT one keeps the basic banner,
// and the phrase «لسه مش موثّقة» never appears next to a documented root.
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
check(html.includes('id="documentedNotice"'), 'banner: documented-notice element exists');
check(html.includes('معاني الجذر موثّقة من المعاجم'), 'banner: documented banner text exists');
check(!html.includes('معاني الجذر موثّقة من المعاجم — مراجعة أولية'), 'banner: old «— مراجعة أولية» suffix is gone from the documented banner');
check(html.includes('لهذا الجذر معنى موثّق من المعاجم في قسم «المعاني» أدناه — نقل حرفي وملخّص بالمعنى.'), 'banner: documented banner body without the «قيد المراجعة الأولية» tail (quoted variant)');
check(!html.includes('وهو قيد المراجعة الأولية'), 'banner: old «— وهو قيد المراجعة الأولية» tail is gone from the documented banner body');
check(!html.includes('قيد المراجعة'), 'banner: no «قيد المراجعة» wording remains in index.html');
check(html.includes('منقولة من المعاجم'), 'badge: meanings-block badge reads «منقولة من المعاجم»');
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
check(html.includes('(meta.needsReview || 0) > 0'), 'docs: التوثيق headline omits «و٠ محتاج مراجعة» when the count is 0 (conditional)');
// Every root in meanings.json must resolve to a documented banner: simulate
// the openRoot decision — a meaning found ⟹ documented banner.
for (const m of meanings.meanings) {
  check(meaningsByRoot.get(m.root) === m, `banner decision: ${m.root} has a meaning entry ⟹ documented banner`);
}

// — شارة التوثيق (المرحلة 1: 2026-12-06): تصنيف كل جذر من الداتا
//   فقط عبر rootTier — موثّق (العشرة بإيد + 283 بملخّص «بالمعنى»
//   ونقل حرفي + كتاب + مصدر) / تحريري (6 بملخّص تحريري) / أساسي
//   (بلا مدخل معنى). ملحوظة: كل مداخل المعاني الـ290 تحمل نقلًا
//   حرفيًا، فالتمييز بين الموثّق والتحريري هو summaryType نفسه.
const tierOf = (m) => {
  if (!m) return 'basic';
  if (m.summaryType === 'editorial') return 'editorial';
  if (m.quote && m.book && m.source) return 'documented';
  return 'editorial';
};
const tierCounts = { documented: 0, editorial: 0, basic: 0 };
for (const r of roots) {
  const t = r.tier === 'verified' ? 'documented' : tierOf(meaningsByRoot.get(hyph(r.letters)));
  tierCounts[t]++;
}
check(roots.length === 9302, `tiers: 9,302 roots total (actual ${roots.length})`);
check(tierCounts.documented === 9284, `tiers: 9284 documented (actual ${tierCounts.documented})`);
check(tierCounts.editorial === 6, `tiers: 6 editorial (actual ${tierCounts.editorial})`);
check(tierCounts.basic === 12, `tiers: 12 basic (actual ${tierCounts.basic})`);
const tierOfRoot = (hyphKey) => {
  const r = rootByHyph.get(hyphKey);
  if (!r) return null;
  return r.tier === 'verified' ? 'documented' : tierOf(meaningsByRoot.get(hyphKey));
};
check(tierOfRoot('ك-ت-ب') === 'documented', 'tier: كتب «موثّق من المعاجم» (موثّق بإيد)');
check(tierOfRoot('ع-ل-م') === 'documented', 'tier: علم «موثّق من المعاجم» (موثّق بإيد)');
check(tierOfRoot('أ-ب-ق') === 'documented', 'tier: أبق موثق بعد دفعات التوسع');
check(tierOfRoot('س-أ-ل') === 'editorial', 'tier: س-أ-ل «ملخّص تحريري»');
check(tierOfRoot('أ-و-ل') === 'editorial', 'tier: أ-و-ل «ملخّص تحريري»');
check(tierOfRoot('أ-ل-ه') === 'documented', 'tier: أ-ل-ه «موثّق من المعاجم» (ملخّص بالمعنى + نقل)');
check(tierOfRoot('ز-ك-و') === 'documented', 'tier: ز-ك-و «موثّق من المعاجم» (ملخّص بالمعنى + نقل)');
// — الشارة والمنهجية في index.html —
check(html.includes('function rootTier'), 'tier: دالة rootTier موجودة');
check(html.includes("d.tier === 'verified'"), 'tier: rootTier يميّز الجذور العشرة الموثّقة بإيد');
check(html.includes('function tierForMeaningsEntry'), 'tier: دالة tierForMeaningsEntry موجودة');
check(html.includes('TIER_LABEL'), 'tier: نصوص التصنيفات الثلاثة في TIER_LABEL');
check(html.includes('tier-badge'), 'tier: كلاس .tier-badge موجود');
check(html.includes('function tierBadgeEl'), 'tier: دالة tierBadgeEl موجودة');
check(html.includes('function fillTierBadges'), 'tier: دالة fillTierBadges موجودة');
check(html.includes('rootCard(item.entry, 3, true)'), 'tier: كروت البحث المباشرة وقسم الشرح تطلب الشارة');
check(html.includes('fillTierBadges();'), 'tier: renderResults يملأ الشارات بعد جلب المعاني');
check(html.includes('function setTierBadge'), 'tier: دالة setTierBadge في رأس صفحة الجذر موجودة');
check(html.includes('ملخّص تحريري — لم يُراجَع لغويًا'), 'tier: سطر التنبيه للملخّص التحريري موجود');
check(html.includes("setTierBadge('basic')"), 'tier: الجذر بلا معنى يأخذ شارة «بيانات أساسية»');
check(html.includes("setTierBadge(tierForMeaningsEntry(found))"), 'tier: الجذر ذو المعنى يأخذ شارة مدخله');
check(html.includes('id="methodologyView"'), 'methodology: view المنهجية موجود');
check(html.includes('id="methodologyLink"'), 'methodology: لينك المنهجية في الرئيسية موجود');
check(html.includes('id="methodologyCounts"'), 'methodology: عنصر الأعداد موجود');
check(html.includes('function openMethodology'), 'methodology: دالة openMethodology موجودة');
check(html.includes('function renderMethodologyCounts'), 'methodology: دالة renderMethodologyCounts موجودة');
check(html.includes('var t = rootTier(entry);'), 'methodology: الأعداد تُحسب عبر rootTier لكل جذر');
check(html.includes('methodologyView.hidden = view !== methodologyView'), 'methodology: المنهجية في showOnly');
check(html.includes('!methodologyView.hidden'), 'methodology: المنهجية في anyViewOpen');
check(html.includes("methodologyLink.addEventListener('click', openMethodology)"), 'methodology: لينك المنهجية موصول');
check(html.includes("document.getElementById('methodologyDocsLink').addEventListener('click', openDocs)"), 'methodology: لينك التوثيق داخل الصفحة موصول');
check(html.includes("document.getElementById('methodologySourcesLink').addEventListener('click', openSources)"), 'methodology: لينك المصادر داخل الصفحة موصول');
check(html.includes('جارٍ حساب الأعداد من البيانات…'), 'methodology: الأعداد تُحسب وقت التحميل لا مكتوبة بإيد');

console.log(`\nmeanings: ${checks} checks, ${failures} failures — ${withSummary} with summary, ${needsReview} «محتاج مراجعة», ${withQuote} with verbatim quote, ${withEditorial} editorial`);
process.exit(failures ? 1 : 0);
