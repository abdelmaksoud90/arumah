import { readFileSync } from 'node:fs';
import vm from 'node:vm';
const html = readFileSync('index.html', 'utf8');
const m = html.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//);
const wordIndex = JSON.parse(readFileSync('data/word-index.json', 'utf8'));
const roots = JSON.parse(readFileSync('data/roots.json', 'utf8'));
const lemmaMap = JSON.parse(readFileSync('data/analyzer-lemmas.json', 'utf8'));
const ctx = { console };
vm.createContext(ctx);
vm.runInContext(m[1], ctx);
const { analyzeText, analyzerBuildRootIndex } = ctx;
const rootIndex = analyzerBuildRootIndex(roots);
function show(w) {
  const r = analyzeText(w, wordIndex, rootIndex, lemmaMap);
  const a = r.analyses[0];
  const seg = a.segmentation;
  const segStr = [...seg.prefixes, seg.stem, ...seg.suffixes].join('|');
  console.log(`${w} => kind=${a.kind} root=${a.root} rec=${a.recorded} weight=${a.weight} types=[${a.types.join(',')}] certain=${a.certain} via=${a.via} fwd=${a.forwardWeight} seg=${segStr}`);
}
const words = process.argv.slice(2);
for (const w of words) show(w);
