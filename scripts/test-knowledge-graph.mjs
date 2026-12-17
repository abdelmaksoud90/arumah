/* Phase 32 — اختبار الرسم المعرفي: إعادة حساب مستقلة للعقد
   والحواف والجوار والمسارات من طبقات المصدر، وفحص اليتيم
   والمعلق والضوابط. */
import fs from 'node:fs';
import path from 'node:path';
import crypto from 'node:crypto';
import { loadMeaningsData } from './lib-meanings.mjs';

const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = (p) => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
let passed = 0, failed = 0;
function check(name, ok) {
  if (ok) passed++; else { failed++; console.error('✗ ' + name); }
}
const graph = read('data/knowledge-graph/index.json');
const meta = graph.meta, inv = meta.inventory, d = graph.dictionaries;
const rootsData = read('data/roots.json');
const quran = read('data/quran.json');
const raw = read('data/raw/quran-text-simple.json').quran;
const advanced = read('data/advanced-search/index.json');
const semanticIndex = read('data/semantic/index.json');
const evidenceIndex = read('data/evidence/index.json');
const patternsData = read('data/patterns.json');
const meanings = loadMeaningsData();

const lemmas = [], forms = [];
for (const f of fs.readdirSync(path.join(root, 'data/lexical/lemmas')).sort()) {
  lemmas.push(...read('data/lexical/lemmas/' + f).records);
}
for (const f of fs.readdirSync(path.join(root, 'data/lexical/forms')).sort()) {
  forms.push(...read('data/lexical/forms/' + f).records);
}
const semRoots = [];
for (const sh of semanticIndex.shards) semRoots.push(...read('data/semantic/' + sh.file).roots);
const senses = semRoots.flatMap((r) => r.senses);
const relations = semRoots.flatMap((r) => r.relations);
const rootAttrs = {};
for (const sh of advanced.shards) {
  Object.assign(rootAttrs, read('data/advanced-search/' + sh.file).rootAttrs);
}
let evTotal = 0, evQuran = 0, evDict = 0, evSource = 0;
for (const sh of evidenceIndex.shards) {
  for (const r of read('data/evidence/' + sh.file).roots) {
    for (const e of r.evidence) {
      evTotal++;
      evSource += new Set(e.provenance || []).size;
      if (e.type === 'quran') evQuran++; else if (e.type === 'dictionary') evDict++;
    }
  }
}
const meaningRoots = meanings.meanings.length +
  rootsData.filter((r) => r.tier === 'verified' && r.gloss).length;

check('phase32 nodes recomputed', meta.phase === 32 &&
  inv.nodeCounts.root === rootsData.length &&
  inv.nodeCounts.lemma === lemmas.length &&
  inv.nodeCounts.form === forms.length &&
  inv.nodeCounts.sense === senses.length &&
  inv.nodeCounts.meaning === meaningRoots &&
  inv.nodeCounts.evidence === evTotal &&
  inv.nodeCounts.verse === Object.keys(quran.verses).length &&
  inv.totalNodes === Object.values(inv.nodeCounts).reduce((a, b) => a + b, 0));
check('canonical patterns 41, labels 60', inv.canonicalPatterns === 41 &&
  patternsData.patterns.length === 41 && inv.patternLabels === 60 &&
  d.patterns.every((p) => p.canonical));
check('edges recomputed core', inv.edgeCounts['root-lemma'] === lemmas.length &&
  inv.edgeCounts['root-form'] === forms.filter((r) => r.root).length &&
  inv.edgeCounts['form-lemma'] ===
    forms.reduce((a, r) => a + (r.lemmaLinks || []).length, 0) &&
  inv.edgeCounts['lemma-pattern'] === lemmas.filter((r) => r.pattern).length &&
  inv.edgeCounts['form-pattern'] === forms.filter((r) => r.pattern).length &&
  inv.edgeCounts['root-verse'] ===
    Object.values(quran.byRoot).reduce((a, x) => a + x.length, 0) &&
  inv.edgeCounts['root-book'] ===
    Object.values(rootAttrs).reduce((a, x) => a + x[0].length, 0) &&
  inv.edgeCounts['root-field'] ===
    Object.values(rootAttrs).reduce((a, x) => a + x[2].length, 0));
check('edges recomputed evidence/semantic', inv.edgeCounts['root-evidence'] === evTotal &&
  inv.edgeCounts['evidence-verse'] === evQuran &&
  inv.edgeCounts['evidence-book'] === evDict &&
  inv.edgeCounts['evidence-source'] === evSource &&
  inv.edgeCounts['root-related-root'] === relations.filter((x) => x.targetRoot).length &&
  inv.relations === relations.length &&
  inv.relationsWithoutRootTarget === relations.filter((x) => !x.targetRoot).length &&
  inv.totalEdges === Object.values(inv.edgeCounts).reduce((a, b) => a + b, 0));
check('unsupported evidence zero explicit',
  inv.evidenceByType.hadith === 0 && inv.evidenceByType.poetry === 521 &&
  inv.evidenceByType.prose === 2143 && inv.evidenceByType.inscription === 0);
check('gold/coverage unchanged', inv.gold.correctDistinct === 14529 &&
  inv.gold.coveredDistinct === 14544 && inv.gold.wrongDistinct === 12 &&
  inv.gold.wrongTokens === 27 && inv.coveragePct === 98.53);

/* الشرائح: كل جذر مرة واحدة، وبلا معلق */
const shardRoots = [];
let dangling = 0;
const lemmaIds = new Set();
const rootSet = new Set(graph.roots);
for (const sh of graph.shards) {
  const data = read('data/knowledge-graph/' + sh.file);
  const text = fs.readFileSync(path.join(root, 'data/knowledge-graph/' + sh.file));
  check('shard hash ' + sh.file,
    crypto.createHash('sha256').update(text).digest('hex') === sh.sha256 &&
    text.length === sh.bytes);
  if (sh.letter === null) {
    check('rootless shard forms', data.forms.length === inv.rootlessForms &&
      data.forms.every((r) => r[7].length > 0));
    continue;
  }
  for (const n of data.roots) {
    shardRoots.push(n.root);
    for (const r of n.lemmas) {
      lemmaIds.add(r[0]);
      if (r[3] >= d.patterns.length) dangling++;
    }
    for (const r of n.forms) if (r[4] >= d.patterns.length) dangling++;
    for (const b of n.books) if (!d.books[b]) dangling++;
    for (const f of n.fields) if (!d.fields[f[0]]) dangling++;
    for (const rel of n.relations) {
      if (rel[2] && !rootSet.has(rel[2])) dangling++;
    }
    for (const v of n.verses) if (!quran.verses[v]) dangling++;
    if (n.evidence.quran !== n.verses.length) dangling++;
    if (n.evidence.byBook.reduce((a, b) => a + b, 0) !== n.evidence.dictionary) dangling++;
  }
}
check('all roots in shards once', shardRoots.length === 9302 &&
  new Set(shardRoots).size === 9302);
let lemmaLinkDangling = 0;
for (const sh of graph.shards) {
  const data = read('data/knowledge-graph/' + sh.file);
  const allForms = sh.letter === null ? data.forms
    : data.roots.flatMap((n) => n.forms);
  for (const r of allForms) {
    for (const id of r[9]) if (!lemmaIds.has(id)) lemmaLinkDangling++;
    if (!r[7].length) dangling++;
  }
}
check('dangling zero', dangling === 0 && lemmaLinkDangling === 0 && inv.dangling === 0);
check('orphans zero declared + provenance present', inv.orphans === 0 &&
  forms.every((r) => (r.source || []).length) &&
  lemmas.every((r) => (r.source || []).length) &&
  d.fields.every((f, i) =>
    Object.values(rootAttrs).some((a) => a[2].includes(i))));

/* حالات الجوار من الشرائح نفسها */
function neighborhood(rootName) {
  for (const sh of graph.shards) {
    if (sh.letter !== rootName.charAt(0)) continue;
    const data = read('data/knowledge-graph/' + sh.file);
    return data.roots.find((n) => n.root === rootName);
  }
  return null;
}
for (const c of meta.cases.filter((x) => x.kind === 'neighborhood')) {
  const n = neighborhood(c.result.root);
  check('neighborhood case ' + c.id, !!n &&
    n.lemmas.length === c.result.lemmas && n.forms.length === c.result.forms &&
    n.senses.length === c.result.senses &&
    (n.meaning ? 1 : 0) === c.result.meaning &&
    n.books.length === c.result.books &&
    n.evidence.quran + n.evidence.dictionary === c.result.evidence &&
    n.verses.length === c.result.verses && n.fields.length === c.result.fields &&
    n.relations.length === c.result.relations);
}
/* المسارات: BFS مستقل على فهرس المسار */
function findPath(a, b, via) {
  const start = graph.roots.indexOf(a), goal = graph.roots.indexOf(b);
  const fieldRoots = d.fields.map(() => []);
  const patternRoots = d.canonicalPatterns.map(() => []);
  const incoming = graph.roots.map(() => []);
  graph.rootPath.forEach((rp, i) => {
    rp[1].forEach((f) => fieldRoots[f].push(i));
    rp[2].forEach((p) => patternRoots[p].push(i));
    rp[0].forEach((rel) => incoming[rel[0]].push(i));
  });
  const prev = new Map([[start, null]]);
  const queue = [start];
  while (queue.length) {
    const cur = queue.shift();
    if (cur === goal) break;
    const next = [];
    if (via.includes('related')) {
      graph.rootPath[cur][0].forEach((rel) => next.push(rel[0]));
      incoming[cur].forEach((i) => next.push(i));
    }
    if (via.includes('field')) {
      graph.rootPath[cur][1].forEach((f) =>
        fieldRoots[f].forEach((t) => { if (t !== cur) next.push(t); }));
    }
    if (via.includes('pattern')) {
      graph.rootPath[cur][2].forEach((p) =>
        patternRoots[p].forEach((t) => { if (t !== cur) next.push(t); }));
    }
    for (const t of next) {
      if (!prev.has(t)) { prev.set(t, cur); queue.push(t); }
    }
  }
  if (!prev.has(goal)) return null;
  const nodes = [];
  let cur = goal;
  while (cur !== null && cur !== undefined) {
    nodes.unshift(graph.roots[cur]);
    cur = prev.get(cur);
  }
  return nodes;
}
for (const c of meta.cases.filter((x) => x.kind === 'path')) {
  const got = findPath(c.from, c.to, c.via);
  const want = c.result ? c.result.map((x) => x.root) : null;
  check('path case ' + c.id, JSON.stringify(got) === JSON.stringify(want));
}

/* ضوابط */
const locator = Object.fromEntries(graph.wordLocator);
check('منا على م-ن-ن', (locator['منا'] || [])
  .some((m) => graph.roots[m[1]] === 'م-ن-ن'));
check('five bare particle forms rootless',
  ['عنا', 'فلعلك', 'فلهن', 'ومنا', 'فعليهن'].every((w) =>
    (locator[w] || []).length && locator[w].every((m) => m[1] === -1)));
check('particles rootless', forms.filter((r) => r.lexicalClass === 'particle')
  .every((r) => !r.root));
check('seven zero roots present as basic nodes',
  ['م-ن-أ', 'ف-ه-و', 'ف-ه-ل', 'ف-ل-م', 'ف-ل-ه-م', 'ف-ل-و', 'ه-ي-ه']
    .every((r) => rootSet.has(r)));
check('بكي/يبكون تحت ب-ك-و ولا ب-ك-ي', !rootSet.has('ب-ك-ي') &&
  (locator['يبكون'] || []).some((m) => graph.roots[m[1]] === 'ب-ك-و'));
check('وسوس لمّة و-س-و-س', (locator['وسوس'] || [])
  .some((m) => graph.roots[m[1]] === 'و-س-و-س'));
check('كمبيوتر غائب بلا عقدة', !locator['كمبيوتر']);
const sal = meanings.meanings.find((m) => m.root === 'س-أ-ل');
check('س-أ-ل summary verbatim', !!sal && sal.summary ===
  'السؤال: طلبُ الشيءِ أو الخبر؛ سألَه عن كذا وبكذا: استخبره، وسألَه شيئًا: طلبه منه.');
check('Qur’an 6236 byte-identical', Object.keys(quran.verses).length === 6236 &&
  raw.length === 6236 &&
  raw.every((v) => quran.verses[v.chapter + ':' + v.verse] === v.text));
check('ك-ت-ب 279 / ع-ل-م 728', (quran.byRoot['ك-ت-ب'] || []).length === 279 &&
  (quran.byRoot['ع-ل-م'] || []).length === 728);
const html = fs.readFileSync(path.join(root, 'index.html'), 'utf8');
for (const marker of ['knowledgeGraphView', 'knowledgeGraphBtn',
  'function openKnowledgeGraph', 'function runKnowledgeGraph',
  'function runKnowledgeGraphPath', 'الرسم المعرفي',
  "fetch('data/knowledge-graph/index.json')", 'مسار بين جذرين',
  'لا مسار مسجل', 'لا مصدر موثق مرخّص بعد']) {
  check('html marker ' + marker, html.includes(marker));
}
check('lazy: one graph index fetch site',
  html.split("fetch('data/knowledge-graph/index.json')").length === 2);
for (const swFile of ['sw.js', 'assets/sw.js']) {
  const sw = fs.readFileSync(path.join(root, swFile), 'utf8');
  check(swFile + ' v81, no precache', sw.includes('arumah-static-v149') &&
    !sw.includes('data/knowledge-graph'));
}
console.log(`test-knowledge-graph: ${passed}/${passed + failed}`);
process.exit(failed ? 1 : 0);
