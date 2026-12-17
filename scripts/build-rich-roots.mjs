/* Item 9 (fix18): rich-roots expansion from in-data only.
   Attested: derivatives lemmas + word-index forms (Qur'an corpus).
   Generated: sound-triliteral pattern forms ONLY, labelled
   generated-not-evidence; never used as evidence anywhere. */
import fs from 'node:fs'; import path from 'node:path';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const read = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const roots = read('data/roots.json');
const wordIndex = read('data/word-index.json');
const deriv = {};
for (const f of fs.readdirSync(path.join(root, 'data/derivatives'))) {
  if (f === 'index.json') continue;
  for (const e of read('data/derivatives/' + f)) deriv[e.root] = e.lemmas || [];
}
const formsByRoot = {};
for (const [form, r] of Object.entries(wordIndex)) (formsByRoot[r] ||= []).push(form);
const WEAK = new Set(['ا','و','ي','ء','أ','إ','آ','ؤ','ئ','ة']);
const PATTERNS = [
  ['فعل', L => L.join('')], ['فاعل', L => L[0]+'ا'+L[1]+L[2]],
  ['مفعول', L => 'م'+L[0]+L[1]+'و'+L[2]], ['مفعل', L => 'م'+L.join('')],
  ['فعال', L => L[0]+L[1]+'ا'+L[2]], ['فعيل', L => L[0]+L[1]+'ي'+L[2]],
  ['أفعل', L => 'أ'+L.join('')], ['استفعل', L => 'است'+L.join('')],
];
const shards = {}; let attestedRoots=0, attestedLemmas=0, attestedForms=0, generatedRoots=0, generatedForms=0, neither=0;
for (const r of roots) {
  const key = r.letters.join('-');
  const lemmas = deriv[key] || [];
  const forms = (formsByRoot[key] || []).slice().sort();
  const sound = r.letters.length===3 && !r.letters.some(c=>WEAK.has(c)) && r.letters[1]!==r.letters[2];
  const generated = (!lemmas.length && sound)
    ? PATTERNS.map(([pattern,fn])=>({word:fn(r.letters),pattern,status:'generated-not-evidence'})) : [];
  if (lemmas.length||forms.length) attestedRoots++;
  attestedLemmas += lemmas.length; attestedForms += forms.length;
  if (generated.length) generatedRoots++; generatedForms += generated.length;
  if (!lemmas.length && !forms.length && !generated.length) neither++;
  const letter = r.letters[0];
  (shards[letter] ||= []).push({root:key,
    attestedLemmas: lemmas.map(l=>({word:l.word,pos:l.pos||null,pattern:l.pattern||null,count:l.count,firstVerse:l.firstVerse,status:'attested-quran-corpus'})),
    attestedForms: forms.map(w=>({word:w,status:'attested-quran-corpus'})),
    generated});
}
const outDir = path.join(root,'data/rich-roots'); fs.mkdirSync(outDir,{recursive:true});
const index = {meta:{item:9,totalRoots:roots.length,attestedRoots,attestedLemmas,attestedForms,
  generatedRoots,generatedForms,neitherAttestedNorGenerated:neither,
  declaration:'الموثّق من المدوّنة القرآنية داخل البيانات فقط؛ المولّد قياس صرفي لجذر ثلاثي صحيح سالم بلا مشتقات موثّقة، موسوم generated-not-evidence ولا يُستعمل شاهدًا أبدًا',
  sources:['data/derivatives','data/word-index.json','data/roots.json']},shards:{}};
for (const [letter,recs] of Object.entries(shards)) {
  fs.writeFileSync(path.join(outDir,letter+'.json'),JSON.stringify(recs));
  index.shards[letter]={file:letter+'.json',roots:recs.length};
}
fs.writeFileSync(path.join(outDir,'index.json'),JSON.stringify(index,null,1));
console.log(JSON.stringify(index.meta));
