/* Item 10 (fix18): deeper attempt for 126 roots without meaning,
   from FULL dictionary texts data/raw/arabic-roots.json only.
   Quote+summary are verbatim substrings of the named book entry,
   governing order, draft-unreviewed. No invention; remainder declared. */
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = p => JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const roots = read('data/roots.json');
const work = read('scripts/meanings-work.json');
const have = new Set(work.map(w=>w.root));
const verified = new Set(roots.filter(r=>r.tier==='verified').map(r=>r.letters.join('-')));
const missing = roots.map(r=>r.letters.join('-')).filter(k=>!have.has(k)&&!verified.has(k));
const norm = s => String(s||'').normalize('NFC').replace(/[ً-ٰٟـۖ-ۭ]/g,'')
  .replace(/[أإآٱ]/g,'ا').replace(/ى/g,'ي').replace(/ة/g,'ه');
const by = new Map();
for (const e of read('data/raw/arabic-roots.json')) {
  const k = norm(e.root); if (!by.has(k)) by.set(k,[]); by.get(k).push(e);
}
const ORDER = ['المفردات','تاج العروس','لسان العرب','المحكم','تاج اللغة','أساس البلاغة','القاموس المحيط','كتاب العين','المعجم العربي'];
const rank = b => { const i = ORDER.findIndex(o=>b.startsWith(o)); return i<0?99:i; };
const rootByKey = new Map(roots.map(r=>[r.letters.join('-'),r]));
const added = [], remainder = [];
for (const key of missing) {
  const es = (by.get(norm(key.replaceAll('-','')))||[])
    .filter(e=>rank(e.book_name)<99 && e.definition && e.definition.trim().length>=10 && e.url)
    .sort((a,b)=>rank(a.book_name)-rank(b.book_name));
  if (!es.length) { remainder.push({root:key,reason:'لا مدخل لهذا الجذر في النصوص المعجمية الكاملة داخل البيانات (data/raw) ولا مقتطف كافٍ — لا اختراع'}); continue; }
  const e = es[0], def = e.definition.trim();
  let summary = def.slice(0,380);
  if (def.length>380) { const cut = Math.max(summary.lastIndexOf('.'),summary.lastIndexOf('؛'),summary.lastIndexOf('،'));
    if (cut>60) summary = summary.slice(0,cut+1); }
  summary = summary.trim();
  const quote = def.length>700 ? def.slice(0,700).trim()+'…' : def;
  if (!def.includes(summary) || !def.includes(quote.replace(/…$/,''))) throw new Error('verbatim fail '+key);
  const r = rootByKey.get(key);
  work.push({root:key,letters:r.letters,quranCount:r.quranCount||0,quote,book:e.book_name,source:e.url});
  added.push({root:key,summary,needsReview:false,summaryType:'quoted'});
}
fs.writeFileSync(path.join(root,'scripts/meanings-work.json'),JSON.stringify(work,null,1));
if(added.length)fs.writeFileSync(path.join(root,'scripts/meanings-part-98.json'),JSON.stringify(added,null,1));
console.log(JSON.stringify({missing:missing.length,added:added.length,remainder}));
