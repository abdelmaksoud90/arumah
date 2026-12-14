/* Phase 33 — اختبار مساحة البحث: نواة نقية مستخرجة من index.html،
   CRUD وحفظ وتصدير/استيراد ومشاركة ورفض تالف، وضوابط بيانات. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) passed++; else { failed++; console.error('✗ ' + name); }
}
function throws(fn) { try { fn(); return false; } catch { return true; } }

const meta = read('data/research-workspace/index.json').meta;
const inv = meta.inventory;
const roots = read('data/roots.json');
const quran = read('data/quran.json');
const raw = read('data/raw/quran-text-simple.json').quran;
const advanced = read('data/advanced-search/index.json').meta.inventory;
const graph = read('data/knowledge-graph/index.json').meta.inventory;
check('meta phase/caps/features/cases', meta.phase === 33 &&
  meta.storageKey === 'arumah-research-workspace-v1' &&
  meta.caps.collections === 100 && meta.caps.items === 5000 &&
  meta.caps.history === 500 && meta.features.length === 10 &&
  meta.cases.length === 10);
check('inventory recomputed', inv.roots === roots.length &&
  inv.records === advanced.records && inv.verses === Object.keys(quran.verses).length &&
  inv.graphNodes === graph.totalNodes && inv.graphEdges === graph.totalEdges &&
  inv.evidence === graph.evidence && inv.meanings === graph.meanings &&
  inv.senses === graph.senses);
check('quran verbatim controls', inv.quranMismatch === 0 &&
  inv.ktbVerses === quran.byRoot['ك-ت-ب'].length && inv.ktbVerses === 279 &&
  inv.elmVerses === quran.byRoot['ع-ل-م'].length && inv.elmVerses === 728 &&
  raw.length === 6236);
check('gold/coverage unchanged', inv.gold.correctDistinct === 14529 &&
  inv.gold.coveredDistinct === 14544 && inv.gold.wrongDistinct === 12 &&
  inv.gold.wrongTokens === 27 && inv.gold.particleOverrideDistinct === 0 &&
  inv.coveragePct === 98.53);
for (const src of meta.sources) {
  const bytes = fs.readFileSync(path.join(root, src.path));
  check('source hash ' + src.path,
    crypto.createHash('sha256').update(bytes).digest('hex') === src.sha256);
}
check('ui markers/local only', ['workspaceView', 'workspaceBtn',
  'مساحة البحث العلمي', 'لا حسابات ولا خادم ولا مزامنة وهمية',
  "fetch('data/research-workspace/index.json')",
  'arumah-research-workspace-v1'].every((m) => html.includes(m)) &&
  html.split("fetch('data/research-workspace/index.json')").length === 2);
for (const swFile of ['sw.js', 'assets/sw.js']) {
  const sw = fs.readFileSync(path.join(root, swFile), 'utf8');
  check(swFile + ' v82 no precache', sw.includes('arumah-static-v135') &&
    !sw.includes('data/research-workspace'));
}

const start = html.indexOf('/* WORKSPACE-CORE-START */');
const end = html.indexOf('/* WORKSPACE-CORE-END */');
check('core markers', start >= 0 && end > start);
const core = html.slice(start, end);
const ctx = { console, TextEncoder, TextDecoder, btoa, atob };
vm.createContext(ctx);
vm.runInContext(core + `
this.W = { WORKSPACE_CAPS, workspaceEmpty, workspaceValidate,
  workspaceAddCollection, workspaceRenameCollection, workspaceDeleteCollection,
  workspaceAddItem, workspaceDeleteItem, workspaceAddRecord,
  workspaceUpdateNote, workspaceSetQuestionStatus, workspaceDeleteRecord,
  workspaceAddHistory, workspaceExport, workspaceMerge,
  workspaceCollectionBundle, workspaceEncodeShare, workspaceDecodeShare,
  workspaceSearch };`, ctx);
const W = ctx.W;
const at = '2026-12-14T03:00:00.000Z';
let s = W.workspaceEmpty();
check('empty state valid', s.schema === 1 && s.collections.length === 0);
s = W.workspaceAddCollection(s, { id: 'c1', title: 'بحث الكتابة',
  description: 'مجموعة اختبار', createdAt: at, updatedAt: at });
s = W.workspaceRenameCollection(s, 'c1', 'بحث الكتابة والقلم', at);
check('collection create/rename', s.collections[0].title === 'بحث الكتابة والقلم');
const kinds = [['root', 'ك-ت-ب'], ['word', 'كتاب'], ['verse', '2:2'],
  ['search', 'كتب قلم'], ['source', 'لسان العرب']];
kinds.forEach(([kind, ref], i) => {
  const r = W.workspaceAddItem(s, { id: 'i' + (i + 1), collectionId: 'c1',
    kind, title: ref, ref, note: '', source: i === 4 ? 'مصدر مسجل يدويًا' : '',
    citation: '', createdAt: at, updatedAt: at });
  s = r.state;
  check('saved kind ' + kind, !r.duplicate);
});
const dup = W.workspaceAddItem(s, { id: 'i99', collectionId: 'c1', kind: 'root',
  title: 'مكرر', ref: 'ك-ت-ب', note: '', source: '', citation: '',
  createdAt: at, updatedAt: at });
check('duplicate item not duplicated', dup.duplicate && dup.state.items.length === 5);
s = W.workspaceAddRecord(s, 'notes', { id: 'n1', collectionId: 'c1',
  itemId: 'i1', title: 'ملاحظة مرتبطة', body: 'نص دفتر', createdAt: at, updatedAt: at });
s = W.workspaceAddRecord(s, 'notes', { id: 'n2', collectionId: null,
  itemId: null, title: 'ملاحظة حرة', body: 'عابرة للكتب', createdAt: at, updatedAt: at });
s = W.workspaceUpdateNote(s, 'n1', 'ملاحظة محدثة', 'نص محدث', at);
check('notes linked/free/update', s.notes.length === 2 &&
  s.notes[0].title === 'ملاحظة محدثة' && s.notes[1].collectionId === null);
s = W.workspaceAddRecord(s, 'highlights', { id: 'h1', collectionId: 'c1',
  itemId: 'i3', quote: 'اقتباس كما أدخله الباحث', context: 'سياق',
  source: 'مصدر كما سجله الباحث', createdAt: at });
s = W.workspaceAddRecord(s, 'questions', { id: 'q1', collectionId: 'c1',
  itemId: null, body: 'ما العلاقة؟', status: 'open', createdAt: at, updatedAt: at });
s = W.workspaceSetQuestionStatus(s, 'q1', 'answered', at);
s = W.workspaceAddRecord(s, 'citations', { id: 'ct1', collectionId: 'c1',
  itemId: 'i5', text: 'استشهاد', source: 'لسان العرب', locator: 'موضع مسجل يدويًا',
  createdAt: at });
check('highlight/question/citation', s.highlights.length === 1 &&
  s.questions[0].status === 'answered' && s.citations.length === 1);
check('workspace search', W.workspaceSearch(s, 'الكتابة').length >= 1 &&
  W.workspaceSearch(s, 'غير موجود إطلاقًا').length === 0);
const exported = W.workspaceExport(s, at);
const restored = W.workspaceValidate(JSON.parse(JSON.stringify(exported)));
check('export/import roundtrip exact', JSON.stringify(restored) === JSON.stringify(s));
const merged = W.workspaceMerge(s, exported);
check('merge remaps colliding ids', merged.collections.length === 2 &&
  merged.items.length === 10 && merged.notes.length === 4 &&
  new Set(merged.items.map((x) => x.id)).size === 10 &&
  merged.items.slice(5).every((x) => x.collectionId !== 'c1'));
const payload = W.workspaceEncodeShare(s, 'c1');
const shared = W.workspaceDecodeShare(payload);
check('share roundtrip Arabic', shared.collections[0].title === 'بحث الكتابة والقلم' &&
  shared.items.length === 5 && shared.notes.length === 1 &&
  payload.length <= W.WORKSPACE_CAPS.shareUrlChars);
check('bundle excludes free notebook note', shared.notes.every((x) => x.id !== 'n2'));
let hist = W.workspaceEmpty();
for (let i = 0; i < W.WORKSPACE_CAPS.history + 5; i++) {
  hist = W.workspaceAddHistory(hist, { id: 'hist-' + i, kind: 'word',
    label: 'كلمة' + i, ref: 'كلمة' + i, at });
}
check('history cap declared', hist.history.length === W.WORKSPACE_CAPS.history &&
  hist.history[0].id === 'hist-5');
const beforeInvalid = JSON.stringify(s);
check('invalid schema rejected', throws(() => W.workspaceValidate({ schema: 2 })));
check('dangling collection rejected', throws(() => {
  const bad = JSON.parse(JSON.stringify(s));
  bad.items[0].collectionId = 'missing';
  W.workspaceValidate(bad);
}));
check('duplicate id rejected', throws(() => {
  const bad = JSON.parse(JSON.stringify(s));
  bad.notes[0].id = 'c1';
  W.workspaceValidate(bad);
}));
check('overlong rejected no truncation', throws(() => {
  const bad = JSON.parse(JSON.stringify(s));
  bad.notes[0].body = 'ا'.repeat(W.WORKSPACE_CAPS.bodyChars + 1);
  W.workspaceValidate(bad);
}));
check('invalid import leaves state unchanged', JSON.stringify(s) === beforeInvalid);
const deletedItem = W.workspaceDeleteItem(s, 'i1');
check('delete item preserves linked note unlinked',
  deletedItem.items.length === 4 && deletedItem.notes[0].itemId === null);
const deletedCollection = W.workspaceDeleteCollection(s, 'c1');
check('delete collection cascade declared',
  deletedCollection.collections.length === 0 && deletedCollection.items.length === 0 &&
  deletedCollection.notes.length === 1 && deletedCollection.notes[0].id === 'n2' &&
  deletedCollection.highlights.length === 0);
const deletedRecord = W.workspaceDeleteRecord(s, 'citations', 'ct1');
check('delete citation', deletedRecord.citations.length === 0);
check('corrupt storage guard in UI', html.includes('workspaceCorruptRaw') &&
  html.includes('لم يُكتب فوقه') && html.includes('arumah-research-workspace-corrupt-raw.json'));
check('no fake account/sync claim', meta.features.some((f) =>
  f.id === 'accounts-sync' && f.status === 'unsupported') &&
  html.includes('لا مزامنة وهمية'));

/* ضوابط بيانات قائمة */
const meanings = loadMeaningsData();
const sal = meanings.meanings.find((x) => x.root === 'س-أ-ل' || x.root === 'سال');
check('س-أ-ل untouched present', !!sal &&
  JSON.stringify(sal).includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('بكي variant not root', !roots.some((r) => r.root === 'بكي') &&
  roots.some((r) => r.root === 'بكو'));
check('كمبيوتر no root', !roots.some((r) => r.root === 'كمبيوتر'));

console.log(`research-workspace: ${passed} passed, ${failed} failed`);
if (failed) process.exit(1);
