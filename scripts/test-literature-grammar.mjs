// Literature + grammar layer verification.
import { readFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const sha256 = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
let passed = 0, failed = 0;
function check(name, ok, detail = '') {
  if (ok) { passed++; console.log('✓', name, detail); }
  else { failed++; console.log('✗', name, detail); }
}
function normalize(text) {
  return String(text || '')
    .replace(/[ً-ٰٟـ]/g, '').replace(/[ۖ-ۭ]/g, '')
    .replace(/[،.؟!؛:«»"()]/g, '').replace(/[أإآٱ]/g, 'ا')
    .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي').replace(/ى/g, 'ي').replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ').trim();
}

const snapshot = readJson('data/literature/source-snapshot.json');
const literature = readJson('data/literature/index.json');
const grammar = readJson('data/grammar/index.json');
const roots = readJson('data/roots.json');
const rootSet = new Set(roots.map((r) => (r.letters || []).join('-')));
const wordIndex = readJson('data/word-index.json');
const quran = readJson('data/quran.json');
const rawQuran = readJson('data/raw/quran-text-simple.json');
const rawByRef = new Map(rawQuran.quran.map((v) => [v.chapter + ':' + v.verse, v.text]));
const coverage = readJson('data/analyzer-coverage.json');
const html = readFileSync(join(ROOT, 'index.html'), 'utf8');

check('snapshot has 5 works (3 poetry + 2 prose)',
  snapshot.works.length === 5 &&
  snapshot.works.filter((w) => w.type === 'poetry').length === 3 &&
  snapshot.works.filter((w) => w.type === 'prose').length === 2);
check('snapshot wikitext hashes verify',
  snapshot.works.every((w) => sha256(w.wikitext) === w.wikitextSha256));
check('every snapshot work has revision + oldid source URL + CC BY-SA',
  snapshot.works.every((w) => w.revisionId > 0 &&
    w.sourceUrl.includes('oldid=' + w.revisionId) &&
    snapshot.meta.source.license.includes('CC BY-SA 4.0') &&
    snapshot.meta.source.licenseUrl === 'https://creativecommons.org/licenses/by-sa/4.0/'));

const totals = literature.meta.totals;
check('literature totals match records',
  totals.records === literature.records.length &&
  totals.verses === literature.records.filter((r) => r.type === 'poetry').length &&
  totals.passages === literature.records.filter((r) => r.type === 'prose').length &&
  totals.verses === 211 && totals.passages === 216,
  `${totals.verses} verses, ${totals.passages} passages`);
check('record IDs unique', new Set(literature.records.map((r) => r.id)).size === literature.records.length);
check('every record has author/work/source/revision/license/hash',
  literature.records.every((r) => r.author && r.title && r.sourceUrl.includes('oldid=') &&
    r.revisionId > 0 && r.license === 'CC BY-SA 4.0' &&
    r.textSha256 === sha256(r.text) && r.attribution.includes('ويكي مصدر')));
check('poetry records have exactly two hemistichs',
  literature.records.filter((r) => r.type === 'poetry')
    .every((r) => Array.isArray(r.hemistichs) && r.hemistichs.length === 2 &&
      r.text === r.hemistichs.join(' *** ')));
check('no wiki markup remains in record text',
  literature.records.every((r) => !/[{}[\]=]{2,}/.test(r.text)));
check('first verse is Imru al-Qays opening',
  literature.records[0].author === 'امرؤ القيس' &&
  literature.records[0].text.includes('قِفَا نَبْكِ'));
check('prose sample is Ibn al-Muqaffa with source',
  literature.records.some((r) => r.type === 'prose' &&
    r.author.includes('عبد الله بن المقفع') && r.text.includes('العقل الصحيح')));

let rootLinks = 0, badLinks = 0, acceptedMatches = 0;
for (const record of literature.records) {
  for (const link of record.rootLinks) {
    rootLinks++;
    if (!rootSet.has(link.root) || !link.matches.length) badLinks++;
    for (const match of link.matches) {
      acceptedMatches++;
      if (wordIndex[match.matchedForm] !== link.root ||
          match.confidence < 78 || match.via === 'rescue' || !match.verification) badLinks++;
    }
  }
}
check('all root links resolve and are independently word-index verified',
  badLinks === 0 && rootLinks === totals.rootRecordLinks &&
  acceptedMatches === totals.acceptedRootTokens,
  `${rootLinks} root-record links, ${acceptedMatches} verified token matches`);
check('byRoot index matches root links',
  Object.values(literature.byRoot).reduce((a, v) => a + v.length, 0) === rootLinks &&
  Object.keys(literature.byRoot).length === totals.rootsLinked);
check('analysis token accounting is complete',
  totals.tokens === totals.acceptedRootTokens + totals.particleTokens +
    totals.pronounTokens + totals.unknownTokens +
    totals.lowConfidenceRootTokens + totals.unverifiedRootTokens);

check('grammar totals are measured',
  grammar.meta.totals.irabPatterns === grammar.irabPatterns.length &&
  grammar.meta.totals.conjugationTables === grammar.paradigms.length &&
  grammar.meta.totals.phonologyProcesses === grammar.processes.length &&
  grammar.meta.totals.sentenceHintDetectors === grammar.sentenceHints.length &&
  grammar.irabPatterns.length >= 20 && grammar.paradigms.length === 9);
check('every irab example is verbatim Qur’an and phrase occurs in verse',
  grammar.irabPatterns.every((p) => {
    const e = p.example;
    return e.text === rawByRef.get(e.ref) && e.text === quran.verses[e.ref] &&
      normalize(e.text).includes(normalize(e.phrase)) &&
      e.textSha256 === sha256(e.text) && p.rule && e.analysis;
  }));
check('paradigms cover sound/hollow/defective/assimilated/hamzated/geminate',
  ['سالم', 'أجوف واوي', 'أجوف يائي', 'ناقص واوي', 'ناقص يائي', 'مثال واوي',
   'مهموز الفاء', 'مهموز اللام', 'مضعف']
    .every((c) => grammar.paradigms.some((p) => p.class === c)));
check('paradigm cells complete and labelled generated, roots attested',
  grammar.paradigms.every((p) => rootSet.has(p.root) &&
    p.past.length === grammar.pronouns.length &&
    p.present.length === grammar.pronouns.length &&
    p.imperative.length === 3 &&
    p.status.includes('rule-generated') && p.warning.includes('مولدة') &&
    p.attested.length >= 2 && p.attested.every((a) => a.root === p.root && a.firstVerse)));
check('phonology processes tied to attested forms',
  grammar.processes.every((p) => rootSet.has(p.root) &&
    p.attested.root === p.root && p.attested.firstVerse &&
    p.explanation && ['إعلال', 'إبدال', 'إدغام'].some((x) => p.type.includes(x))));
check('sentence hints are labelled non-definitive',
  grammar.sentenceHints.every((h) => h.status === 'rule-based-hint-not-definitive-irab' &&
    h.triggers && h.hint));
check('gold and coverage did not regress',
  coverage.summary.goldCorrectDistinct === 14529 &&
  coverage.summary.goldCoveredDistinct === 14544 &&
  coverage.summary.analyzedDistinctPct === 98.53 &&
  grammar.meta.totals.goldCorrectDistinct === 14529 &&
  grammar.meta.totals.analyzerCoveragePct === 98.53);
check('Qur’an controls unchanged',
  rawQuran.quran.length === 6236 &&
  roots.find((r) => r.letters.join('-') === 'ك-ت-ب')?.quranCount === 319);
check('UI wires literature and grammar views',
  html.includes('id="literatureBtn"') && html.includes('id="literatureView"') &&
  html.includes('data/literature/index.json') && html.includes('data/grammar/index.json') &&
  html.includes('الشعر والنثر') && html.includes('جداول التصريف'));
check('UI no longer calls poetry/prose unsupported in root evidence',
  !html.includes("poetry: { label: 'شواهد شعرية', reason: 'لا مصدر موثق مرخّص بعد") &&
  !html.includes("prose: { label: 'شواهد نثرية', reason: 'لا مصدر موثق مرخّص بعد"));

console.log(`\nLiterature+grammar: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
