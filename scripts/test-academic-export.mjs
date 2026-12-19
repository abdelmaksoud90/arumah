/* Phase 34 — اختبار التصدير الأكاديمي: نواة نقية من index.html،
   تسع صيغ بمحللات وذهاب وعودة، وnull صريحة، وضوابط بيانات. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) passed++; else { failed++; console.error('✗ ' + name); }
}
function throws(fn) { try { fn(); return false; } catch { return true; } }

const meta = read('data/academic-export/index.json').meta;
const inv = meta.inventory;
const roots = read('data/roots.json');
const quran = read('data/quran.json');
const raw = read('data/raw/quran-text-simple.json').quran;
const dict = read('data/dictionary/index.json').meta;
check('meta phase/formats/books/types/cases', meta.phase === 34 &&
  meta.formats.length === 9 && meta.books.length === 9 &&
  meta.entityTypes.length === 6 && meta.cases.length === 10);
check('formats master+brief', ['pdf', 'docx', 'txt', 'csv', 'json',
  'bibtex', 'ris', 'csl-json', 'plain'].every((id) =>
  meta.formats.some((f) => f.id === id)));
check('books recomputed edition from dict (Lane only), null volume/page',
  meta.books.every((b, i) => b.id === dict.books[i].id &&
    b.author === dict.books[i].author && b.edition === dict.books[i].edition &&
    b.volume === null && b.page === null) &&
  meta.books.filter((b) => b.edition !== null).length === 1 &&
  meta.books.find((b) => b.edition !== null).id === 'SRC-DICT-ENGLISH');
check('inventory recomputed', inv.roots === roots.length &&
  inv.records === 30215 && inv.verses === Object.keys(quran.verses).length &&
  inv.meanings === 9290 && inv.senses === 9380 && inv.evidence === 85181 &&
  inv.patterns === 41);
check('quran verbatim controls', inv.quranMismatch === 0 &&
  inv.ktbVerses === 279 && inv.elmVerses === 728 && raw.length === 6236 &&
  quran.verses['2:2'] === raw.find((x) => x.chapter === 2 && x.verse === 2).text);
check('gold/coverage unchanged', inv.gold.correctDistinct === 14529 &&
  inv.gold.coveredDistinct === 14544 && inv.gold.wrongDistinct === 12 &&
  inv.gold.wrongTokens === 27 && inv.coveragePct === 98.54);
for (const src of meta.sources) {
  const bytes = fs.readFileSync(path.join(root, src.path));
  check('source hash ' + src.path,
    crypto.createHash('sha256').update(bytes).digest('hex') === src.sha256);
}
check('ui markers/lazy', ['academicExportView', 'academicExportBtn',
  'التصدير الأكاديمي', 'PDF بطباعة المتصفح',
  "fetch('data/academic-export/index.json')"].every((m) => html.includes(m)) &&
  html.split("fetch('data/academic-export/index.json')").length === 2);
for (const swFile of ['sw.js', 'assets/sw.js']) {
  const sw = fs.readFileSync(path.join(root, swFile), 'utf8');
  check(swFile + ' v83 no precache', sw.includes('arumah-static-v154') &&
    !sw.includes('data/academic-export'));
}

const start = html.indexOf('/* EXPORT-CORE-START */');
const end = html.indexOf('/* EXPORT-CORE-END */');
check('core markers', start >= 0 && end > start);
const ctx = { console, TextEncoder, TextDecoder };
vm.createContext(ctx);
vm.runInContext(html.slice(start, end) + `
this.E = { EXPORT_FORMATS, exportNormalizeItems, exportPlain, exportBibtex,
  exportRis, exportCsl, exportCsv, exportJson, exportTxt, exportDocxBytes,
  exportRender, exportParseBibtex, exportParseRis, exportParseCsv,
  exportBookItem, exportRootItem, exportVerseItem, exportWorkspaceItems,
  exportBibliography };`, ctx);
const E = ctx.E;
const ktb = roots.find((r) => r.root === 'كتب');
const lisan = meta.books.find((b) => b.id === 'SRC-DICT-LISAN');
const items = E.exportNormalizeItems([
  E.exportRootItem(ktb),
  { id: 'word-ktab', type: 'word', title: 'كتاب', source: 'إدخال الباحث',
    locator: 'كتاب' },
  E.exportBookItem(lisan),
  E.exportVerseItem('2:2', quran.verses['2:2']),
  ...E.exportWorkspaceItems({
    items: [{ id: 'i1', title: 'ك-ت-ب', source: '', ref: 'ك-ت-ب',
      citation: '', note: 'ملاحظة' }],
    citations: [{ id: 'c1', text: 'نص استشهاد', source: 'لسان العرب',
      locator: 'مدخل كتب' }]
  })
]);
check('six entity items built', items.length === 6 &&
  items.every((x) => x.edition === null && x.volume === null && x.page === null));
const plain = E.exportPlain(items, 'قائمة اختبار');
check('plain citations+footnotes+null', plain.includes('قائمة اختبار') &&
  plain.includes('الحواشي:') && plain.includes('غير مسجل') &&
  plain.includes(quran.verses['2:2']));
const bib = E.exportBibtex(items);
const bibParsed = E.exportParseBibtex(bib);
check('bibtex roundtrip', bibParsed.length === 6 &&
  bibParsed.some((x) => x.type === 'book' && x.fields.author === lisan.author) &&
  !/year\s*=/.test(bib) && !/edition\s*=/.test(bib) && !/pages\s*=/.test(bib));
const ris = E.exportRis(items);
const risParsed = E.exportParseRis(ris);
check('ris roundtrip', risParsed.length === 6 &&
  risParsed.every((x) => x.TY && x.TI) && !/^PY  -/m.test(ris) &&
  !/^SP  -/m.test(ris));
const csl = E.exportCsl(items);
check('csl-json shape', csl.length === 6 && csl.every((x) => x.id && x.type &&
  x.title && x.language === 'ar') &&
  csl.find((x) => x.id === 'SRC-DICT-LISAN').author[0].literal === lisan.author &&
  !JSON.stringify(csl).includes('"issued"'));
const csvRows = E.exportParseCsv(E.exportCsv(items));
check('csv roundtrip', csvRows.length === 7 && csvRows[0].length === 12 &&
  csvRows.slice(1).every((r) => r[6] === 'غير مسجل' && r[7] === 'غير مسجل' &&
    r[8] === 'غير مسجل'));
const json = JSON.parse(E.exportJson(items, 'حزمة', '2026-12-14T03:00:00.000Z'));
check('json roundtrip', json.type === 'academic-export' &&
  json.items.length === 6 && json.items[3].quote === quran.verses['2:2'] &&
  json.items.every((x) => x.edition === null && x.page === null));
const txt = E.exportTxt(items, 'بحث كامل');
check('txt full+refs', txt.includes('عدد العناصر: 6') &&
  txt.includes('قائمة المراجع والحواشي') && txt.includes('غير مسجل'));
const docx = E.exportDocxBytes(items, 'بحث DOCX');
const docxText = new TextDecoder().decode(docx);
check('docx OOXML zip', docx[0] === 0x50 && docx[1] === 0x4b &&
  docxText.includes('[Content_Types].xml') &&
  docxText.includes('word/document.xml') && docxText.includes('w:bidi') &&
  docxText.includes('لسان العرب') && docxText.includes('غير مسجل'));
check('pdf declared print text', E.exportRender('pdf', items, 'بحث PDF')
  .includes('قائمة المراجع والحواشي') &&
  meta.formats.find((f) => f.id === 'pdf').method.includes('حفظ PDF من المتصفح'));
check('bibliography sorted deterministic',
  JSON.stringify(E.exportBibliography(items).map((x) => x.id)) ===
  JSON.stringify(E.exportBibliography(items.slice().reverse()).map((x) => x.id)));
const laneItem = E.exportBookItem(meta.books.find((b) => b.id === 'SRC-DICT-ENGLISH'));
check('Lane proven edition exported, volume/page null',
  laneItem.edition === meta.books.find((b) => b.id === 'SRC-DICT-ENGLISH').edition &&
  laneItem.volume === null && laneItem.page === null &&
  E.exportPlain([laneItem], 'Lane').includes('Arabic-English Lexicon, London 1863-93') &&
  /edition\s*=/.test(E.exportBibtex([laneItem])) &&
  JSON.parse(E.exportJson([laneItem], 'Lane')).items[0].edition === laneItem.edition);
check('invalid rejected', throws(() => E.exportNormalizeItems([])) &&
  throws(() => E.exportNormalizeItems([{ type: 'x', title: 't' }])) &&
  throws(() => E.exportVerseItem('x', 't')) &&
  throws(() => E.exportRender('exe', items)));
check('escaping', E.exportBibtex([{ id: 'a', type: 'word', title: 'a & b_c' }])
  .includes('a \\& b\\_c'));
const sal = roots.find((r) => r.root === 'سأل');
check('controls sal/ktb', !!sal && ktb.quranCount === 319 &&
  quran.byRoot['ك-ت-ب'].length === 279 && quran.byRoot['ع-ل-م'].length === 728);

console.log(`academic-export: ${passed} passed, ${failed} failed`);
process.exit(failed ? 1 : 0);
