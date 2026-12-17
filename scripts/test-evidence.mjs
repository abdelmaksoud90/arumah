// test-evidence.mjs — Phase 19 EVIDENCE SYSTEM
// Independent recomputation from roots + quran/raw + dictionary +
// lexicons + lexical forms: every citation resolves, Qur'an text is
// byte-identical to raw, dictionary hashes match, authenticity is
// labelled on 100% of records, poetry/prose resolve to the pinned
// Wikisource layer, Hadith/Inscription are explicit zero states.
import { readFileSync, readdirSync, statSync } from 'node:fs';
import { createHash } from 'node:crypto';
import { fileURLToPath } from 'node:url';
import { dirname, join } from 'node:path';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
let passed = 0, failed = 0;
function check(cond, label) {
  if (cond) passed++;
  else { failed++; console.error('✗ ' + label); }
}
const readJson = (p) => JSON.parse(readFileSync(p, 'utf8'));
const sha256 = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const idx = readJson(join(ROOT, 'data', 'evidence', 'index.json'));
const roots = readJson(join(ROOT, 'data', 'roots.json'));
const quran = readJson(join(ROOT, 'data', 'quran.json'));
const rawQuran = readJson(join(ROOT, 'data', 'raw', 'quran-text-simple.json'));
const dictIndex = readJson(join(ROOT, 'data', 'dictionary', 'index.json'));
const bookById = new Map(dictIndex.meta.books.map((b) => [b.id, b]));
const UNSUPPORTED = ['hadith', 'inscription'];
const literature = readJson(join(ROOT, 'data', 'literature', 'index.json'));
const literatureById = new Map(literature.records.map((r) => [r.id, r]));

check(idx.meta.phase === 19 && idx.shards.length === 31, 'فهرس Phase 19 بـ31 شظية (أ/ع/ق مقسومة)');
check(idx.meta.roots === 9302 && idx.meta.records === 85181, 'مجاميع الجذور والسجلات بالمقيس');
check(idx.meta.byType.quran === 44056 && idx.meta.byType.dictionary === 38461 &&
  idx.meta.byType.poetry === 521 && idx.meta.byType.prose === 2143 &&
  UNSUPPORTED.every((t) => idx.meta.byType[t] === 0), 'عدّ الأنواع: قرآن ومعجم وشعر ونثر وصفر صريح للحديث والنقوش');
check(idx.meta.dictionaryEntries === 34884 && idx.meta.dictionaryExamples === 3577,
  'مداخل المعاجم وشرائحها بالمقيس');
check(idx.meta.authenticityLabelled === idx.meta.records && idx.meta.unresolved === 0,
  'وسم الأصالة 100% وغير المحلول صفر في meta');
check(UNSUPPORTED.every((t) => {
  const u = idx.meta.unsupportedTypes[t];
  return u && u.count === 0 && u.authenticityLabel === 'لا مصدر موثق مرخّص بعد' &&
    u.reason.includes('قاعدة مقام التغطية');
}), 'الأنواع غير المدعومة صريحة بالسبب وقاعدة الدخول');
check(!!idx.meta.recordSchema && !!idx.meta.methods && idx.meta.limitations.length >= 6,
  'مخطط السجل والطرق والحدود معلنة');

// Raw Qur'an byte identity for the whole text, not samples.
const rawByRef = new Map(rawQuran.quran.map((v) => [v.chapter + ':' + v.verse, v.text]));
let rawDiffs = 0;
for (const [ref, text] of Object.entries(quran.verses)) {
  if (rawByRef.get(ref) !== text) rawDiffs++;
}
check(rawQuran.quran.length === 6236 && Object.keys(quran.verses).length === 6236 && rawDiffs === 0,
  'نص المصحف 6236 آية مطابق حرفيًا للخام');
check((quran.byRoot['ك-ت-ب'] || []).length === 279 &&
  (quran.byRoot['ع-ل-م'] || []).length === 728, 'ك-ت-ب 279 وع-ل-م 728');

const dictByRoot = new Map();
for (const file of readdirSync(join(ROOT, 'data', 'dictionary')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  for (const rec of readJson(join(ROOT, 'data', 'dictionary', file)).roots) dictByRoot.set(rec.root, rec);
}
const lexiconByRoot = new Map();
for (const file of readdirSync(join(ROOT, 'data', 'lexicons')).filter((f) => f.endsWith('.json') && f !== 'index.json')) {
  for (const rec of readJson(join(ROOT, 'data', 'lexicons', file))) lexiconByRoot.set(rec.root, rec.excerpts || []);
}
const rootRecByHyphenated = new Map(roots.map((r) => [r.letters.join('-'), r]));

// Form-evidence summaries recomputed from lexical forms.
const formByRoot = new Map();
const formTotals = { formsWithEvidence: 0, rootedFormsWithEvidence: 0,
  rootlessFormsWithEvidence: 0, listedVerseRefs: 0, verseCountTotal: 0, truncatedForms: 0 };
for (const file of readdirSync(join(ROOT, 'data', 'lexical', 'forms')).filter((f) => f.endsWith('.json'))) {
  for (const form of readJson(join(ROOT, 'data', 'lexical', 'forms', file)).records || []) {
    if (!form.evidence) continue;
    formTotals.formsWithEvidence++;
    formTotals.listedVerseRefs += (form.evidence.verses || []).length;
    formTotals.verseCountTotal += form.evidence.verseCount || 0;
    if (form.evidence.versesTruncated) formTotals.truncatedForms++;
    if (form.root) {
      formTotals.rootedFormsWithEvidence++;
      const s = formByRoot.get(form.root) || { forms: 0, listedVerseRefs: 0, verseCountTotal: 0, truncatedForms: 0 };
      s.forms++; s.listedVerseRefs += (form.evidence.verses || []).length;
      s.verseCountTotal += form.evidence.verseCount || 0;
      if (form.evidence.versesTruncated) s.truncatedForms++;
      formByRoot.set(form.root, s);
    } else formTotals.rootlessFormsWithEvidence++;
  }
}
check(JSON.stringify(formTotals) === JSON.stringify(idx.meta.formEvidenceTotals),
  'ملخص أدلة الصيغ يطابق إعادة الحساب');

let seenRoots = 0, seenRecords = 0, quranRecords = 0, dictRecords = 0;
let entryRecords = 0, exampleRecords = 0, poetryRecords = 0, proseRecords = 0, labelled = 0, unresolved = 0;
let claimLinks = 0, claimsLinked = 0, duplicateIds = 0, schemaFailures = 0;
let quranSetDiffs = 0, dictSetDiffs = 0, claimDiffs = 0, countDiffs = 0;
let rootsWithQuran = 0, rootsWithDictionary = 0, rootsWithBoth = 0, rootsWithNeither = 0;
const globalIds = new Set();
let ktb = null, bkw = null, bare = null, sal = null;

for (const shardMeta of idx.shards) {
  const raw = readFileSync(join(ROOT, 'data', 'evidence', shardMeta.file), 'utf8');
  check(sha256(raw) === shardMeta.sha256, 'بصمة شظية ' + shardMeta.file);
  check(Buffer.byteLength(raw, 'utf8') === shardMeta.bytes &&
    statSync(join(ROOT, 'data', 'evidence', shardMeta.file)).size === shardMeta.bytes,
    'حجم شظية ' + shardMeta.file);
  const shard = JSON.parse(raw);
  check(shard.letter === shardMeta.letter && shard.count === shardMeta.roots &&
    shard.roots.length === shardMeta.roots, 'شظية ' + shardMeta.file + ' متسقة');
  check(shard.meta.phase === 19 && UNSUPPORTED.every((t) =>
    shard.meta.unsupportedTypes[t].authenticityLabel === 'لا مصدر موثق مرخّص بعد'),
    'meta شظية ' + shardMeta.file + ' بأنواع صريحة');
  let shardRecords = 0;
  for (const rec of shard.roots) {
    seenRoots++;
    shardRecords += rec.evidence.length;
    if (rec.root === 'ك-ت-ب') ktb = rec;
    if (rec.root === 'ب-ك-و') bkw = rec;
    if (rec.root === 'س-أ-ل') sal = rec;
    if (rec.status === 'no-evidence-recorded' && !bare) bare = rec;
    if (rec.letters[0] !== shardMeta.letter || !rootRecByHyphenated.has(rec.root)) schemaFailures++;
    if (JSON.stringify(rec.unsupportedTypes) !== JSON.stringify(UNSUPPORTED)) schemaFailures++;

    const counts = { quran: 0, hadith: 0, poetry: 0, prose: 0, dictionary: 0, inscription: 0, total: rec.evidence.length };
    const ids = new Set();
    for (const e of rec.evidence) {
      seenRecords++;
      counts[e.type] = (counts[e.type] || 0) + 1;
      if (globalIds.has(e.id)) duplicateIds++;
      globalIds.add(e.id); ids.add(e.id);
      if (e.authenticityStatus && e.authenticityLabel &&
          idx.meta.authenticityLabels[e.authenticityStatus] === e.authenticityLabel) labelled++;
      else schemaFailures++;
      if (!e.id || !e.type || !e.subtype || !e.location || !e.quoteRef?.textSha256 ||
          !Array.isArray(e.provenance) || e.provenance.length < 1) schemaFailures++;
      if (UNSUPPORTED.includes(e.type)) schemaFailures++;
    }
    if (JSON.stringify(counts) !== JSON.stringify(rec.counts)) countDiffs++;
    if (counts.quran) rootsWithQuran++;
    if (counts.dictionary) rootsWithDictionary++;
    if (counts.quran && counts.dictionary) rootsWithBoth++;
    if (!counts.quran && !counts.dictionary) rootsWithNeither++;

    // Qur'an set resolution.
    const expectedVerses = quran.byRoot[rec.root] || [];
    const qEvidence = rec.evidence.filter((e) => e.type === 'quran');
    quranRecords += qEvidence.length;
    if (qEvidence.length !== expectedVerses.length) quranSetDiffs++;
    const expectedVerseSet = new Set(expectedVerses);
    for (const e of qEvidence) {
      const text = quran.verses[e.location];
      if (!expectedVerseSet.has(e.location) || typeof text !== 'string' ||
          text !== rawByRef.get(e.location) || e.quoteRef.textSha256 !== sha256(text) ||
          e.quoteRef.textLength !== text.length || e.quoteRef.truncated !== false ||
          e.subtype !== 'root-verse' || e.authenticityStatus !== 'quran-verbatim' ||
          JSON.stringify(e.provenance) !== JSON.stringify(['SRC-QURAN-TEXT-SIMPLE', 'SRC-QURAN-CORPUS-DD']) ||
          e.id !== 'evidence:quran:' + rec.root + ':' + e.location) unresolved++;
    }

    // Dictionary entry/example set resolution.
    const dict = dictByRoot.get(rec.root);
    if (!dict) { dictSetDiffs++; continue; }
    const excerpts = lexiconByRoot.get(rec.root) || [];
    const dEvidence = rec.evidence.filter((e) => e.type === 'dictionary');
    dictRecords += dEvidence.length;
    const expectedIds = new Set();
    for (const entry of dict.entries) {
      expectedIds.add('evidence:' + entry.id);
      (entry.examples || []).forEach((_, i) => expectedIds.add(
        'evidence:dictionary-example:' + rec.root + ':' + entry.bookId + ':' +
        entry.excerptRef.excerptIndex + ':' + i));
    }
    if (dEvidence.length !== expectedIds.size || dEvidence.some((e) => !expectedIds.has(e.id))) dictSetDiffs++;
    for (const e of dEvidence) {
      const bookId = e.provenance[0];
      const entry = dict.entries.find((x) => x.bookId === bookId &&
        x.excerptRef.excerptIndex === e.location.excerptIndex);
      const book = bookById.get(bookId);
      const excerpt = entry && excerpts[entry.excerptRef.excerptIndex];
      if (!entry || !book || !excerpt ||
          e.location.headword !== entry.headword || e.location.sourceUrl !== entry.sourceUrl ||
          e.location.edition !== null || e.location.volume !== null || e.location.page !== null ||
          e.datingAuthorDeath !== book.authorDeath ||
          JSON.stringify(e.provenance) !== JSON.stringify([bookId, 'SRC-LEXICON-DATASET-HF'])) {
        unresolved++; continue;
      }
      if (e.subtype === 'entry') {
        entryRecords++;
        if (e.id !== 'evidence:' + entry.id || e.authenticityStatus !== 'dictionary-excerpt' ||
            e.quoteRef.textSha256 !== sha256(excerpt.text) ||
            e.quoteRef.textSha256 !== entry.excerptRef.textSha256 ||
            e.quoteRef.textLength !== entry.excerptRef.textLength ||
            e.quoteRef.truncated !== entry.excerptRef.truncated) unresolved++;
      } else if (e.subtype === 'example') {
        exampleRecords++;
        const example = (entry.examples || [])[e.location.exampleIndex];
        if (!example || e.authenticityStatus !== 'dictionary-snippet' ||
            e.location.marker !== example.marker || e.location.kind !== example.kind ||
            e.quoteRef.text !== example.text || !excerpt.text.includes(example.text) ||
            e.quoteRef.textSha256 !== sha256(example.text) ||
            e.quoteRef.textLength !== example.text.length ||
            e.quoteRef.truncated !== !!example.truncated) unresolved++;
      } else unresolved++;
    }

    // Poetry/prose set resolution against the pinned literature layer.
    const litEvidence = rec.evidence.filter((e) => e.type === 'poetry' || e.type === 'prose');
    const expectedLit = literature.records.filter((r) =>
      r.rootLinks.some((l) => l.root === rec.root));
    if (litEvidence.length !== expectedLit.length) unresolved++;
    for (const e of litEvidence) {
      if (e.type === 'poetry') poetryRecords++; else proseRecords++;
      const source = literatureById.get(e.location.recordId);
      if (!source || source.type !== e.type || e.subtype !== source.kind ||
          e.quoteRef.text !== undefined || e.quoteRef.textLength !== source.text.length ||
          e.quoteRef.textSha256 !== sha256(source.text) ||
          e.location.title !== source.title || e.location.author !== source.author ||
          e.location.sourceUrl !== source.sourceUrl ||
          e.location.revisionId !== source.revisionId ||
          e.location.license !== 'CC BY-SA 4.0' ||
          JSON.stringify(e.provenance) !== JSON.stringify([source.workId,'SRC-AR-WIKISOURCE-CC-BY-SA']) ||
          !source.rootLinks.some((l) => l.root === rec.root)) unresolved++;
    }

    // Claim links recomputed conservatively.
    const entryBySense = new Map();
    for (const entry of dict.entries) {
      for (const senseId of entry.senseIds || []) entryBySense.set(senseId, 'evidence:' + entry.id);
    }
    if ((rec.claimLinks || []).length !== (dict.senses || []).length) claimDiffs++;
    (rec.claimLinks || []).forEach((claim, i) => {
      claimLinks++;
      if (claim.evidenceIds.length) claimsLinked++;
      const sense = (dict.senses || [])[i];
      const expected = [];
      if (sense && entryBySense.has(sense.id)) expected.push(entryBySense.get(sense.id));
      const firstVerse = sense?.evidence?.firstVerse;
      if (firstVerse) {
        const qid = 'evidence:quran:' + rec.root + ':' + firstVerse;
        if (ids.has(qid) && !expected.includes(qid)) expected.push(qid);
      }
      if (!sense || claim.claimId !== sense.id || claim.status !== sense.status ||
          JSON.stringify(claim.evidenceIds) !== JSON.stringify(expected) ||
          claim.evidenceIds.some((id) => !ids.has(id))) claimDiffs++;
    });

    const expectedForm = formByRoot.get(rec.root) ||
      { forms: 0, listedVerseRefs: 0, verseCountTotal: 0, truncatedForms: 0 };
    if (JSON.stringify(rec.formEvidenceSummary) !== JSON.stringify(expectedForm)) countDiffs++;
    const rootRec = rootRecByHyphenated.get(rec.root);
    if (rec.excludedNonEvidence.illustrativeExamples !== (rootRec.examples || []).length ||
        rec.excludedNonEvidence.timelineStations !== (rootRec.timeline || []).length) countDiffs++;
  }
  check(shardRecords === shardMeta.records, 'سجلات شظية ' + shardMeta.file + ' تطابق فهرسها');
}

check(seenRoots === 9302 && seenRecords === 85181, 'مسح كامل: 9302 جذرًا و85181 سجلًا');
check(quranRecords === 44056 && dictRecords === 38461 &&
  poetryRecords === 521 && proseRecords === 2143 &&
  entryRecords === 34884 && exampleRecords === 3577, 'مسح كامل بعدّ الأنواع والأنواع الفرعية');
check(labelled === seenRecords, 'وسم الأصالة على 100% من السجلات');
check(unresolved === 0, 'كل الاستشهادات تحل: غير المحلول صفر');
check(duplicateIds === 0 && schemaFailures === 0, 'لا معرّفات مكررة ولا فشل مخطط');
check(quranSetDiffs === 0 && dictSetDiffs === 0, 'مجموعتا القرآن والمعاجم تطابقان المصدر تمامًا');
check(claimLinks === 9380 && claimsLinked === idx.meta.claimsWithResolvedEvidence &&
  claimDiffs === 0, 'روابط الحسس 9380 وكلها محلولة أو موسومة بلا سجل');
check(countDiffs === 0, 'عدّ كل جذر وملخص صيغه ومستبعداته يطابق إعادة الحساب');
check(rootsWithQuran === idx.meta.rootsWithQuran &&
  rootsWithDictionary === idx.meta.rootsWithDictionary &&
  rootsWithBoth === idx.meta.rootsWithBoth &&
  rootsWithNeither === idx.meta.rootsWithNeither, 'جذور كل نوع تطابق meta');
check(!!ktb && ktb.counts.quran === 279 && ktb.evidence.some((e) => e.location === '2:2') &&
  ktb.claimLinks.some((c) => c.status === 'draft-unreviewed' && c.evidenceIds.length === 0),
  'ك-ت-ب: 279 شاهدًا قرآنيًا ومسودة بلا سجل شاهد');
check(!!bkw && bkw.counts.total > 0 && bkw.unsupportedTypes.length === 2,
  'ب-ك-و له أدلة مسجلة وأنواع غير مدعومة صريحة');
check(!!bare && bare.counts.total === 0 && !!bare.emptyNote &&
  bare.unsupportedTypes.length === 2, 'جذر عارٍ بحالة فارغة صريحة بلا شاهد مخترع');
check(!!sal && sal.claimLinks.some((c) => c.status === 'editorial-summary' && c.evidenceIds.length > 0),
  'س-أ-ل ملخص تحريري مرتبط بشاهد معجمي محلول');

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
for (const marker of ['EVIDENCE-START', 'EVIDENCE-END', 'function loadEvidenceShard',
  'function renderEvidenceRecord', 'function renderRootEvidence',
  'function renderWordEvidence', 'evidenceSection', 'wordEvidenceSection',
  'الأدلة والشواهد', 'أدلة الصيغة', 'لا مصدر موثق مرخّص بعد',
  "fetch('data/evidence/'", 'IntersectionObserver']) {
  check(html.includes(marker), 'علامة واجهة الأدلة: ' + marker);
}
check((html.match(/fetch\('data\/evidence\//g) || []).length === 1,
  'جلب شظية الأدلة في موضع كسول واحد فقط');
for (const swFile of ['sw.js', 'assets/sw.js']) {
  const sw = readFileSync(join(ROOT, swFile), 'utf8');
  check(sw.includes('arumah-static-v149'), swFile + ' على v68');
  check(!sw.includes('data/evidence'), swFile + ' لا يحفظ شظايا الأدلة مسبقًا');
}


// Structural DOM render proof (headless Chromium cannot run here):
// extract the EVIDENCE block and render real records with stubs.
{
  class StubEl {
    constructor(tag) {
      this.tagName = tag; this.children = []; this._text = '';
      this.hidden = false; this.className = ''; this.attrs = {};
    }
    set textContent(v) { this._text = String(v ?? ''); this.children = []; }
    get textContent() { return this._text + this.children.map((c) => c.textContent).join(''); }
    set innerHTML(v) { if (v === '') { this.children = []; this._text = ''; } }
    get innerHTML() { return ''; }
    appendChild(c) { this.children.push(c); return c; }
    setAttribute(k, v) { this.attrs[k] = v; }
    getAttribute(k) { return this.attrs[k]; }
    addEventListener() {}
  }
  const els = {};
  for (const id of ['evidenceSection', 'evidenceLoading', 'rootEvidence',
    'wordEvidenceSection', 'wordEvidenceCard']) els[id] = new StubEl('div');
  const ktbShard = readJson(join(ROOT, 'data', 'evidence', 'ك.json'));
  const ktbRec = ktbShard.roots.find((r) => r.root === 'ك-ت-ب');
  const bareShard = idx.shards.map((s) => readJson(join(ROOT, 'data', 'evidence', s.file)))
    .find((sh) => sh.roots.some((r) => r.status === 'no-evidence-recorded'));
  const bareRec = bareShard.roots.find((r) => r.status === 'no-evidence-recorded');
  const start = html.indexOf('/* EVIDENCE-START */');
  const end = html.indexOf('/* EVIDENCE-END */');
  check(start >= 0 && end > start, 'كتلة EVIDENCE قابلة للاستخراج للعرض البنيوي');
  const code = html.slice(start, end);
  const ctx = {
    console, Promise, encodeURIComponent,
    document: {
      getElementById: (id) => els[id],
      createTextNode: (t) => { const n = new StubEl('#text'); n._text = String(t); return n; },
    },
    el: (tag, cls, text) => {
      const n = new StubEl(tag); n.className = cls || '';
      if (text != null) n._text = String(text);
      return n;
    },
    applyBidi: () => {},
    safeExternalHref: (u) => /^https?:\/\//i.test(String(u||'')) ? String(u) : '#',
    currentRootEntry: null,
    wordPageToken: 7,
    fetch: () => Promise.reject(new Error('stub fetch must not be used in direct render')),
  };
  vm.createContext(ctx);
  vm.runInContext(code, ctx);
  ctx.renderEvidenceRecord(els.rootEvidence, ktbRec, ktbShard.meta);
  const ktbText = els.rootEvidence.textContent;
  check(ktbText.includes('شواهد قرآنية (279)') && ktbText.includes('(2:2)') &&
    ktbText.includes('شواهد معجمية') && ktbText.includes('لسان العرب'),
    'عرض ك-ت-ب: قرآن ومعجم بمواضعهما');
  check((ktbText.match(/لا مصدر موثق مرخّص بعد/g) || []).length >= 4,
    'عرض ك-ت-ب: الأنواع الأربعة غير المدعومة ظاهرة صراحة');
  check(ktbText.includes('نص قرآني حرفي') && ktbText.includes('الطبعة: غير مسجل'),
    'عرض ك-ت-ب: وسوم الأصالة والموضع غير المسجل');
  ctx.renderEvidenceRecord(els.rootEvidence, bareRec, bareShard.meta);
  check(els.rootEvidence.textContent.includes('لا شاهد قرآني ولا مدخل معجمي') &&
    (els.rootEvidence.textContent.match(/لا مصدر موثق مرخّص بعد/g) || []).length >= 4,
    'عرض جذر عارٍ: فارغ صريح بلا شاهد مخترع');
  let formRec = null;
  for (const file of readdirSync(join(ROOT, 'data', 'lexical', 'forms')).filter((f) => f.endsWith('.json'))) {
    formRec = (readJson(join(ROOT, 'data', 'lexical', 'forms', file)).records || [])
      .find((r) => r.root === 'ك-ت-ب' && r.evidence);
    if (formRec) break;
  }
  ctx.renderWordEvidence(formRec, 7);
  check(els.wordEvidenceSection.hidden === false &&
    els.wordEvidenceCard.textContent.includes('شواهد قرآنية') &&
    (els.wordEvidenceCard.textContent.match(/لا مصدر موثق مرخّص بعد/g) || []).length >= 4,
    'عرض صفحة الكلمة: شاهد صيغة وأنواع غير مدعومة صريحة');
  ctx.renderWordEvidence({ evidence: null }, 7);
  check(els.wordEvidenceSection.hidden === true,
    'صفحة كلمة بلا شاهد مسجل: القسم مخفي بلا ادعاء');
}

console.log('test-evidence: ' + passed + ' passed, ' + failed + ' failed');
if (failed) process.exit(1);
