// Build searchable poetry/prose records from the pinned Wikisource
// snapshot. Root links are accepted only from the shipped analyzer's
// primary candidate at methodological confidence >= 78 (index/strip
// paths). Rescue/rule guesses, particles, pronouns and unknowns are
// counted but never turned into evidence links.
import { readFileSync, writeFileSync, mkdirSync, readdirSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';
import vm from 'node:vm';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const DATA = join(ROOT, 'data');
const readJson = (p) => JSON.parse(readFileSync(join(ROOT, p), 'utf8'));
const sha256 = (t) => createHash('sha256').update(t, 'utf8').digest('hex');
const fail = (m) => { throw new Error('build-literature: ' + m); };

const snapshot = readJson('data/literature/source-snapshot.json');
const roots = readJson('data/roots.json');
const wordIndex = readJson('data/word-index.json');
const lemmaMap = readJson('data/analyzer-lemmas.json');
const rootSet = new Set(roots.map((r) => (r.letters || []).join('-')));

const html = readFileSync(join(ROOT, 'index.html'), 'utf8');
const analyzerMatch = html.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//);
if (!analyzerMatch) fail('ANALYZER markers missing in index.html');
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(analyzerMatch[1], ctx);
const { analyzeText, analyzerBuildRootIndex, analyzerNormalize } = ctx;
if (!analyzeText || !analyzerBuildRootIndex || !analyzerNormalize) fail('analyzer exports missing');
const rootIndex = analyzerBuildRootIndex(roots);

const lexicalByNorm = {};
for (const file of readdirSync(join(DATA, 'lexical', 'forms')).filter((f) => f.endsWith('.json')).sort()) {
  for (const rec of readJson(join('data', 'lexical', 'forms', file)).records || []) {
    lexicalByNorm[rec.normalizedForm] = rec;
  }
}
function lexicalFor(norm) {
  const candidates = [norm];
  if (norm.startsWith('ال') && norm.length > 2) candidates.push(norm.slice(2));
  else candidates.push('ال' + norm);
  for (const c of candidates) if (lexicalByNorm[c]) return lexicalByNorm[c];
  return null;
}

function cleanWiki(text) {
  return String(text || '')
    .replace(/__[A-Z]+__/g, ' ')
    .replace(/\[\[تصنيف:[^\]]+\]\]/g, ' ')
    .replace(/\[\[[^\]|]+\|([^\]]+)\]\]/g, '$1')
    .replace(/\[\[([^\]]+)\]\]/g, '$1')
    .replace(/'''?/g, '')
    .replace(/<[^>]+>/g, ' ')
    .replace(/[ \t]+/g, ' ')
    .trim();
}
function stripHeader(wikitext) {
  return wikitext.replace(/\{\{ترويسة[\s\S]*?\n\}\}/, '\n');
}
function parsePoetry(work) {
  const start = work.wikitext.indexOf('{{أبيات|');
  if (start < 0) fail('poetry template missing: ' + work.id);
  const bodyStart = start + '{{أبيات|'.length;
  const end = work.wikitext.indexOf('\n}}', bodyStart);
  const body = end >= 0
    ? work.wikitext.slice(bodyStart, end)
    : work.wikitext.slice(bodyStart).replace(/\}\}\s*(?:\[\[تصنيف:[^\]]+\]\]\s*)*$/, '');
  const lines = body.split('\n').map((x) => x.trim()).filter(Boolean)
    .filter((x) => !x.startsWith('[[تصنيف:'));
  return lines.map((line, i) => {
    const parts = line.split('\\\\').map((x) => cleanWiki(x));
    if (parts.length !== 2 || !parts[0] || !parts[1]) {
      fail(`verse does not have exactly two hemistichs: ${work.id} #${i + 1}: ${line}`);
    }
    return {
      sequence: i + 1,
      section: null,
      hemistichs: parts,
      text: parts.join(' *** '),
    };
  });
}
function splitLongParagraph(text, maxChars = 850) {
  if (text.length <= maxChars) return [text];
  const sentences = text.match(/[^.!؟؛]+(?:[.!؟؛]+|$)/g)?.map((x) => x.trim()).filter(Boolean) || [text];
  const chunks = [];
  let current = '';
  for (const sentence of sentences) {
    if (current && (current + ' ' + sentence).length > maxChars) {
      chunks.push(current);
      current = sentence;
    } else {
      current = current ? current + ' ' + sentence : sentence;
    }
    while (current.length > maxChars) {
      const cut = current.lastIndexOf(' ', maxChars);
      if (cut < 200) break;
      chunks.push(current.slice(0, cut).trim());
      current = current.slice(cut + 1).trim();
    }
  }
  if (current) chunks.push(current);
  return chunks;
}
function parseProse(work) {
  let text = stripHeader(work.wikitext)
    .replace(/__NOTOC__|__لافهرس__/g, '\n')
    .replace(/\[\[تصنيف:[^\]]+\]\]/g, '\n');
  const records = [];
  let section = null;
  let paragraph = 0;
  for (const rawBlock of text.split(/\n\s*\n/)) {
    let block = rawBlock.trim();
    if (!block) continue;
    const lines = block.split('\n').map((x) => x.trim()).filter(Boolean);
    const headingIndex = lines.findIndex((line) => /^={2,}\s*.+?\s*={2,}$/.test(line));
    if (headingIndex >= 0) {
      const heading = lines[headingIndex].match(/^={2,}\s*(.+?)\s*={2,}$/);
      section = cleanWiki(heading[1]);
      lines.splice(headingIndex, 1);
      block = lines.join(' ');
      if (!block.trim()) continue;
    }
    const cleaned = cleanWiki(block.replace(/\n+/g, ' '));
    if (!cleaned) continue;
    paragraph++;
    const chunks = splitLongParagraph(cleaned);
    chunks.forEach((chunk, chunkIndex) => {
      records.push({
        sequence: records.length + 1,
        paragraph,
        part: chunks.length > 1 ? chunkIndex + 1 : null,
        parts: chunks.length > 1 ? chunks.length : null,
        section,
        hemistichs: null,
        text: chunk,
      });
    });
  }
  return records;
}

function verifyRootLink(norm, root) {
  const candidates = [[norm, 'exact-word-index']];
  for (const prefix of ['وال', 'فال', 'بال', 'كال', 'لال', 'ال', 'لل']) {
    if (norm.startsWith(prefix) && norm.length > prefix.length + 2) {
      candidates.push([norm.slice(prefix.length), 'definite-prefix:' + prefix]);
    }
  }
  for (const prefix of ['و', 'ف']) {
    if (norm.startsWith(prefix) && norm.length > 3) {
      candidates.push([norm.slice(1), 'conjunction:' + prefix]);
    }
  }
  for (const suffix of ['هما', 'هم', 'هن', 'ها', 'كم', 'كن', 'نا', 'ه', 'ي']) {
    if (norm.endsWith(suffix) && norm.length > suffix.length + 2) {
      candidates.push([norm.slice(0, -suffix.length), 'pronoun-suffix:' + suffix]);
    }
  }
  const found = candidates.find(([form]) => wordIndex[form] === root);
  return found ? { matchedForm: found[0], verification: found[1] } : null;
}

function analyzeRecord(text) {
  const pairs = ctx.analyzerTokenize(text);
  const lexMap = {};
  for (const pair of pairs) {
    const lexical = lexicalFor(pair.norm);
    if (lexical) lexMap[pair.norm] = lexical;
  }
  const result = analyzeText(text, wordIndex, rootIndex, lemmaMap, lexMap);
  const linksByRoot = new Map();
  const stats = {
    tokens: 0, acceptedRootTokens: 0, particleTokens: 0,
    pronounTokens: 0, unknownTokens: 0, lowConfidenceRootTokens: 0,
    unverifiedRootTokens: 0,
  };
  for (const analysis of result.analyses) {
    stats.tokens++;
    const candidate = analysis.morphology?.candidates?.[0];
    if (analysis.kind === 'particle') stats.particleTokens++;
    else if (analysis.via === 'pronoun') stats.pronounTokens++;
    else if (!candidate?.root) stats.unknownTokens++;
    else if ((candidate.confidence?.score || 0) < 78 || analysis.via === 'rescue') {
      stats.lowConfidenceRootTokens++;
    } else {
      if (!rootSet.has(candidate.root)) fail('analyzer linked missing root ' + candidate.root);
      const verification = verifyRootLink(analysis.norm, candidate.root);
      if (!verification) {
        stats.unverifiedRootTokens++;
        continue;
      }
      stats.acceptedRootTokens++;
      if (!linksByRoot.has(candidate.root)) linksByRoot.set(candidate.root, []);
      linksByRoot.get(candidate.root).push({
        form: analysis.orig,
        normalizedForm: analysis.norm,
        matchedForm: verification.matchedForm,
        verification: verification.verification,
        lemma: candidate.lemma || null,
        pattern: candidate.pattern || null,
        via: analysis.via || null,
        confidence: candidate.confidence.score,
        confidenceLevel: candidate.confidence.level,
      });
    }
  }
  const rootLinks = [...linksByRoot.entries()]
    .sort((a, b) => a[0].localeCompare(b[0], 'ar'))
    .map(([root, matches]) => ({ root, matches }));
  return { rootLinks, stats };
}

const works = [];
const records = [];
const totals = {
  works: 0, poetryWorks: 0, proseWorks: 0,
  records: 0, verses: 0, passages: 0,
  tokens: 0, acceptedRootTokens: 0, particleTokens: 0,
  pronounTokens: 0, unknownTokens: 0, lowConfidenceRootTokens: 0,
  unverifiedRootTokens: 0, rootRecordLinks: 0, rootsLinked: 0, recordsWithRootLinks: 0,
};
const linkedRoots = new Set();

for (const work of snapshot.works) {
  if (sha256(work.wikitext) !== work.wikitextSha256) fail('snapshot hash mismatch: ' + work.id);
  const parsed = work.type === 'poetry' ? parsePoetry(work) : parseProse(work);
  if (!parsed.length) fail('no records parsed: ' + work.id);
  const workRecords = [];
  for (const item of parsed) {
    const { rootLinks, stats } = analyzeRecord(item.text);
    const record = {
      id: `literature:${work.type}:${work.id}:${item.sequence}`,
      type: work.type,
      kind: work.type === 'poetry' ? 'verse' : 'passage',
      workId: work.id,
      title: work.title,
      author: work.author,
      sequence: item.sequence,
      section: item.section || null,
      paragraph: item.paragraph || null,
      part: item.part || null,
      parts: item.parts || null,
      hemistichs: item.hemistichs || null,
      text: item.text,
      normalizedText: analyzerNormalize(item.text),
      textSha256: sha256(item.text),
      sourceId: work.sourceId,
      sourceUrl: work.sourceUrl,
      pageUrl: work.pageUrl,
      revisionId: work.revisionId,
      revisionTimestamp: work.revisionTimestamp,
      license: 'CC BY-SA 4.0',
      licenseUrl: snapshot.meta.source.licenseUrl,
      attribution: 'ويكي مصدر العربية ومساهموها؛ العمل الكلاسيكي الأصلي ملك عام',
      rootLinks,
      analysis: stats,
    };
    workRecords.push(record);
    records.push(record);
    totals.records++;
    if (work.type === 'poetry') totals.verses++; else totals.passages++;
    for (const key of ['tokens', 'acceptedRootTokens', 'particleTokens',
      'pronounTokens', 'unknownTokens', 'lowConfidenceRootTokens', 'unverifiedRootTokens']) {
      totals[key] += stats[key];
    }
    totals.rootRecordLinks += rootLinks.length;
    if (rootLinks.length) totals.recordsWithRootLinks++;
    for (const link of rootLinks) linkedRoots.add(link.root);
  }
  const workTokens = workRecords.reduce((a, r) => a + r.analysis.tokens, 0);
  const workRootLinks = workRecords.reduce((a, r) => a + r.rootLinks.length, 0);
  works.push({
    id: work.id, type: work.type, title: work.title, author: work.author,
    completeness: work.completeness,
    records: workRecords.length,
    recordKind: work.type === 'poetry' ? 'بيت' : 'مقطع نثري',
    tokens: workTokens,
    rootRecordLinks: workRootLinks,
    rootsLinked: new Set(workRecords.flatMap((r) => r.rootLinks.map((x) => x.root))).size,
    sourceId: work.sourceId,
    pageTitle: work.pageTitle,
    pageId: work.pageId,
    revisionId: work.revisionId,
    revisionTimestamp: work.revisionTimestamp,
    sourceUrl: work.sourceUrl,
    pageUrl: work.pageUrl,
    wikitextSha256: work.wikitextSha256,
    license: 'CC BY-SA 4.0',
    licenseUrl: snapshot.meta.source.licenseUrl,
  });
  totals.works++;
  if (work.type === 'poetry') totals.poetryWorks++; else totals.proseWorks++;
}
totals.rootsLinked = linkedRoots.size;
totals.acceptedRootTokenPct = totals.tokens
  ? Math.round((totals.acceptedRootTokens / totals.tokens) * 10000) / 100 : 0;
totals.recordsWithRootLinksPct = totals.records
  ? Math.round((totals.recordsWithRootLinks / totals.records) * 10000) / 100 : 0;

const byRoot = {};
for (const record of records) {
  for (const link of record.rootLinks) {
    if (!byRoot[link.root]) byRoot[link.root] = [];
    byRoot[link.root].push(record.id);
  }
}

const index = {
  meta: {
    name: 'POETRY AND PROSE EVIDENCE',
    schemaVersion: 1,
    builtAt: new Date().toISOString(),
    declaration: 'شعر ونثر كلاسيكيان من مراجعات محددة في ويكي مصدر العربية: الأعمال الأصلية ملك عام، ونص التفريغ CC BY-SA 4.0 مع النسبة والمشاركة بالمثل. كل بيت/مقطع مربوط بعمل ومؤلف ومراجعة ورابط مصدر وبصمة نص.',
    method: 'literature-wikisource-v1: لقطة مصدر مثبتة بالمراجعة والبصمة في data/literature/source-snapshot.json؛ الشعر من قالب «أبيات» بيتًا بيتًا وشطرين، والنثر فقرات مع عنوان القسم حيث وُجد، والمقاطع الطويلة مقسمة عند حدود الجمل فقط. ربط الجذر من المرشح الأساسي للمحلل المشحون بثقة منهجية 78 فأعلى، ثم تحقق مستقل في فهرس الكلمات: الصيغة نفسها أو بعد حذف أداة تعريف/حرف عطف/ضمير لاحق محدد، وبشرط أن يسجل الفهرس الجذر نفسه؛ الإنقاذ والقاعدة والتجريد غير المتحقق والجسيم والضمير والمجهول لا تصنع رابط شاهد.',
    source: snapshot.meta.source,
    totals,
    limitations: [
      'هذه بداية موثقة لا مكتبة شعر ونثر شاملة: ثلاث معلقات وعمل نثري كامل وباب واحد من كليلة ودمنة كما في صفحات المصدر.',
      'نسبة القصائد والأعمال كما في ترويسات ويكي مصدر؛ لا ادعاء تحقيق نقدي أو طبعة مطبوعة أو صفحة، والروايات المختلفة للأبيات غير مقارنة هنا.',
      'عناوين أقسام «الأدب الصغير» عناوين تنظيمية في صفحة المصدر، وتُعرض بوصفها قسمًا في الصفحة لا بوصفها بالضرورة عناوين المؤلف الأصلية.',
      'ربط الجذر تحليلي آلي محافظ: غياب رابط لا يعني أن الكلمة بلا جذر، ووجوده يعني أن المحلل حسمه بمسار الفهرس/التجريد وبثقة منهجية معلنة، لا أنه مراجعة بشرية لكل موضع.',
      'الحديث والنقوش ما زالا فارغين صراحة؛ لم يدخل لهما مصدر موثق مرخّص في هذه الدفعة.',
    ],
  },
  works,
  records,
  byRoot,
};

mkdirSync(join(DATA, 'literature'), { recursive: true });
const out = JSON.stringify(index) + '\n';
writeFileSync(join(DATA, 'literature', 'index.json'), out, 'utf8');
console.log(JSON.stringify({
  totals,
  works: works.map((w) => ({
    id: w.id, records: w.records, tokens: w.tokens,
    rootRecordLinks: w.rootRecordLinks, rootsLinked: w.rootsLinked,
  })),
  bytes: Buffer.byteLength(out, 'utf8'),
  sha256: sha256(out),
}, null, 2));
