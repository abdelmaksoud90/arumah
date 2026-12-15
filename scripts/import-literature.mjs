// Import pinned Arabic Wikisource revisions for the literature layer.
// Original classical works are public-domain by age; the Wikisource
// transcription is CC BY-SA 4.0. This script only snapshots source
// wikitext + revision provenance. Parsing/root-linking lives in
// build-literature.mjs so it can be rebuilt offline from the snapshot.
import { mkdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';
import { createHash } from 'node:crypto';

const ROOT = join(dirname(fileURLToPath(import.meta.url)), '..');
const OUT = join(ROOT, 'data', 'literature', 'source-snapshot.json');
const sha256 = (t) => createHash('sha256').update(t, 'utf8').digest('hex');

export const WORKS = [
  {
    id: 'poetry-imru-al-qays-muallaqa', type: 'poetry',
    title: 'معلقة امرئ القيس', author: 'امرؤ القيس',
    pageTitle: 'معلقة امرئ القيس', completeness: 'قصيدة كاملة كما في صفحة المصدر',
  },
  {
    id: 'poetry-zuhayr-muallaqa', type: 'poetry',
    title: 'معلقة زهير بن أبي سلمى', author: 'زهير بن أبي سلمى',
    pageTitle: 'أمن أم أوفى دمنة لم تكلم (معلقة)',
    completeness: 'قصيدة كاملة كما في صفحة المصدر',
  },
  {
    id: 'poetry-antara-muallaqa', type: 'poetry',
    title: 'معلقة عنترة بن شداد', author: 'عنترة بن شداد',
    pageTitle: 'هل غادر الشعراء من متردم (معلقة)',
    completeness: 'قصيدة كاملة كما في صفحة المصدر',
  },
  {
    id: 'prose-ibn-al-muqaffa-adab-saghir', type: 'prose',
    title: 'الأدب الصغير', author: 'عبد الله بن المقفع',
    pageTitle: 'الأدب الصغير', completeness: 'نص العمل كما في صفحة المصدر',
  },
  {
    id: 'prose-kalila-wa-dimna-introduction', type: 'prose',
    title: 'كليلة ودمنة — باب عرض الكتاب',
    author: 'عبد الله بن المقفع (ترجمة/صياغة عربية كما تنسبها صفحة المصدر)',
    pageTitle: 'كليلة ودمنة/باب عرض الكتاب ترجمة عبد الله بن المقفع',
    completeness: 'باب واحد فقط من الكتاب، لا الكتاب كله',
  },
];

async function fetchWork(work) {
  const url = new URL('https://ar.wikisource.org/w/api.php');
  url.search = new URLSearchParams({
    action: 'query', prop: 'revisions', rvprop: 'ids|timestamp|content',
    rvslots: 'main', format: 'json', formatversion: '2', titles: work.pageTitle,
  }).toString();
  const res = await fetch(url, {
    headers: { 'user-agent': 'Arumah literature importer; Arabic root dictionary' },
  });
  if (!res.ok) throw new Error(`Wikisource HTTP ${res.status} for ${work.pageTitle}`);
  const json = await res.json();
  const page = json?.query?.pages?.[0];
  const revision = page?.revisions?.[0];
  const wikitext = revision?.slots?.main?.content;
  if (!page || page.missing || !revision?.revid || typeof wikitext !== 'string') {
    throw new Error(`Wikisource page/revision missing: ${work.pageTitle}`);
  }
  const sourceUrl = 'https://ar.wikisource.org/w/index.php?title=' +
    encodeURIComponent(work.pageTitle) + '&oldid=' + revision.revid;
  return {
    ...work,
    sourceId: 'SRC-AR-WIKISOURCE-CC-BY-SA',
    pageId: page.pageid,
    revisionId: revision.revid,
    revisionTimestamp: revision.timestamp,
    sourceUrl,
    pageUrl: 'https://ar.wikisource.org/wiki/' + encodeURIComponent(work.pageTitle),
    wikitext,
    wikitextSha256: sha256(wikitext),
    wikitextChars: wikitext.length,
  };
}

const works = [];
for (const work of WORKS) works.push(await fetchWork(work));
const snapshot = {
  meta: {
    name: 'ARABIC WIKISOURCE LITERATURE SOURCE SNAPSHOT',
    schemaVersion: 1,
    importedAt: new Date().toISOString(),
    source: {
      id: 'SRC-AR-WIKISOURCE-CC-BY-SA',
      name: 'ويكي مصدر العربية',
      license: 'CC BY-SA 4.0 لنص التفريغ/التحرير في ويكي مصدر؛ الأعمال الكلاسيكية الأصلية ملك عام لقدم مؤلفيها',
      licenseUrl: 'https://creativecommons.org/licenses/by-sa/4.0/',
      attribution: 'النص مأخوذ من ويكي مصدر العربية ومساهميها، مع رابط مراجعة محددة لكل عمل؛ أي إعادة نشر أو اشتقاق من طبقة الشعر والنثر يخضع لشرطي النسبة والمشاركة بالمثل.',
      changes: 'أزيلت قوالب الترويسة والتصنيفات وعلامات الويكي فقط؛ قُسم الشعر إلى أبيات وشطرين، وقُسم النثر الطويل إلى فقرات/مقاطع عند حدود الجمل دون تغيير ألفاظ النص.',
    },
    works: works.length,
    poetryWorks: works.filter((w) => w.type === 'poetry').length,
    proseWorks: works.filter((w) => w.type === 'prose').length,
  },
  works,
};
mkdirSync(dirname(OUT), { recursive: true });
writeFileSync(OUT, JSON.stringify(snapshot, null, 1) + '\n', 'utf8');
console.log(JSON.stringify({
  works: works.map((w) => ({
    id: w.id, revisionId: w.revisionId, revisionTimestamp: w.revisionTimestamp,
    wikitextChars: w.wikitextChars, wikitextSha256: w.wikitextSha256,
  })),
}, null, 2));
