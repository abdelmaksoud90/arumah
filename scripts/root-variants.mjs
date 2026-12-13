// root-variants.mjs — Phase 7 (Root Expansion) Batch B, 2026-12-13.
//
// Final-weak orthographic/convention variants: the Qur'an corpus
// (divinediscourses.org morphology + root-frequencies) attributes
// these tokens to a root spelled with final ي (or و), while the
// dictionaries / lisan345 list the root with the opposite final
// weak letter. Coverage-standard decision §11(1), approved under
// the user's 2026-12-13 delegation: LINK, do not duplicate, do
// not leave — the variant is recorded on the existing root's page
// with the dispute and both-sides sources shown, and corpus data
// (verses, counts, words, derivatives, word-index forms) attaches
// to the existing root. No new root is created for a variant.
//
// Evidence per item: Phase 6 root-discovery gate
// (~/workspace/arumah-gates/phase6-root-discovery-gate.json),
// re-verified against the data in Phase 7
// (phase7-queue-verification.json): 31 variants have governing
// dictionary entries on BOTH spellings, 3 have entries only under
// the corpus spelling (ب-ك-ي، ش-و-ي، ع-ي-ي — target spelling has
// no governing entry), 1 only under the existing spelling
// (د-م-و → د-م-ي). Tokens = corpus totalCount for the variant.
//
// [variantHyphenated, existingRootHyphenated, corpusTokens]
export const VARIANT_LINKS = [
  ['ل-ق-ي', 'ل-ق-و', 146],
  ['ب-غ-ي', 'ب-غ-و', 96],
  ['س-و-ي', 'س-و-و', 83],
  ['ر-ض-و', 'ر-ض-ي', 73],
  ['غ-ن-ي', 'غ-ن-و', 73],
  ['ف-ر-ي', 'ف-ر-و', 60],
  ['ن-د-و', 'ن-د-ي', 53],
  ['ن-س-ي', 'ن-س-و', 45],
  ['ق-و-ي', 'ق-و-و', 42],
  ['ع-ص-ي', 'ع-ص-و', 32],
  ['س-ع-ي', 'س-ع-و', 30],
  ['ع-س-ي', 'ع-س-و', 30],
  ['خ-ز-ي', 'خ-ز-و', 26],
  ['ص-ل-ي', 'ص-ل-و', 25],
  ['ث-و-ي', 'ث-و-و', 14],
  ['د-م-و', 'د-م-ي', 10],
  ['س-ر-ي', 'س-ر-و', 8],
  ['ب-ك-ي', 'ب-ك-و', 7],
  ['ر-ق-ي', 'ر-ق-و', 4],
  ['ن-ص-ي', 'ن-ص-و', 4],
  ['ع-ر-ي', 'ع-ر-و', 3],
  ['ح-و-ي', 'ح-و-و', 2],
  ['ش-ف-و', 'ش-ف-ي', 2],
  ['ش-و-ي', 'ش-و-و', 2],
  ['ع-ي-ي', 'ع-ي-و', 2],
  ['غ-ط-و', 'غ-ط-ي', 2],
  ['غ-ل-ي', 'غ-ل-و', 2],
  ['ق-ل-ي', 'ق-ل-و', 2],
  ['ث-ب-ي', 'ث-ب-و', 1],
  ['ث-ر-ي', 'ث-ر-و', 1],
  ['د-ه-ي', 'د-ه-و', 1],
  ['س-د-ي', 'س-د-و', 1],
  ['ق-ن-ي', 'ق-ن-و', 1],
  ['ك-د-ي', 'ك-د-و', 1],
  ['ل-ح-ي', 'ل-ح-و', 1],
];

function normalizeArabic(str) {
  return String(str || '')
    .normalize('NFC')
    .replace(/[ً-ٰٟـۖ-ۭ]/g, '')
    .replace(/[أإآٱ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .trim();
}

// normalized variant compact key -> existing root hyphenated
export const VARIANT_BY_KEY = new Map(
  VARIANT_LINKS.map(([variant, target]) => [
    normalizeArabic(variant.replace(/-/g, '')),
    target,
  ])
);
