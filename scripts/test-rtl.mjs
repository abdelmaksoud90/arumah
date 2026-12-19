/* Phase 52 test: RTL surfaces recomputed independently from
   index.html; physical declarations zero; logical/bidi markers;
   applyBidi + corpusTable executed with a minimal DOM; controls. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
let passed=0,total=0;const lines=[];
const check=(n,c)=>{total++;if(c)passed++;lines.push((c?'PASS ':'FAIL ')+n);};
const meta=read('data/rtl/index.json').meta;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=(html.match(/<style[^>]*>([\s\S]*?)<\/style>/)||[])[1];
const body=(html.match(/<body>([\s\S]*?)<script>/)||[])[1]||'';
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 meaningsArr=loadMeaningsData().meanings;
const count=(re,s=html)=>(s.match(re)||[]).length;
check('meta phase52',meta.phase===52&&meta.name==='RTL System');
check('held v80/v101',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead===
 '7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('root rtl lang viewport dark',
 html.includes('<html lang="ar" dir="rtl">')&&
 /<meta name="viewport" content="width=device-width/.test(html)&&
 css.includes('@media (prefers-color-scheme: dark)'));
const physical={
 side:count(/\b(?:margin|padding|border)-(?:left|right)\b/g,css),
 pos:count(/(?:^|[;{])\s*(?:left|right)\s*:/gm,css),
 float:count(/float\s*:\s*(?:left|right)/g,css),
 align:count(/text-align\s*:\s*(?:left|right)/g,css),
 inline:count(/style="[^"]*(?:left|right)/g,body),
 jsAlign:count(/\.style\.textAlign\s*=\s*'(?:left|right)'/g),
 barWidth:count(/bar\.style\.width/g)};
check('physical declarations zero recomputed',
 Object.values(physical).every(v=>v===0)&&meta.summary.physicalTotal===0);
let asym=0;
for(const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
 for(const d of m[2].split(';')){
  const mm=d.match(/^\s*(margin|padding|inset)\s*:\s*(.+)$/);
  if(mm){const v=mm[2].trim().split(/\s+/);
   if(v.length===4&&v[1]!==v[3])asym++;}}
check('asymmetric shorthand zero',asym===0&&
 meta.summary.asymmetricShorthand===0);
const logical={
 marginInlineStart:count(/margin-inline-start\s*:/g,css),
 borderInlineStart:count(/border-inline-start(?:-color|-style)?\s*:/g,css),
 borderInlineEnd:count(/border-inline-end\s*:/g,css),
 paddingInlineStart:count(/padding-inline-start\s*:/g,css),
 inlineSize:count(/(?<![\w-])inline-size\s*:/g,css),
 overscrollInline:count(/overscroll-behavior-inline\s*:/g,css),
 textAlignStart:count(/text-align\s*:\s*start/g,css),
 textAlignEnd:count(/text-align\s*:\s*end/g,css),
 unicodeBidi:count(/unicode-bidi\s*:/g,css),
 directionLtr:count(/direction\s*:\s*ltr/g,css)};
check('logical counts recomputed exact',
 JSON.stringify(logical)===JSON.stringify(meta.logical)&&
 Object.values(logical).reduce((a,b)=>a+b,0)===meta.summary.logicalTotal&&
 meta.summary.logicalTotal>=50);
const controls={
 inputs:count(/<input\b/g,body),selects:count(/<select\b/g,body),
 textareas:count(/<textarea\b/g,body),buttons:count(/<button\b/g,body),
 nav:count(/<nav\b/g,body),dialogs:count(/<dialog\b/g,body),
 canvas:count(/<canvas\b/g,body),svg:count(/<svg\b/g,body),
 bdi:count(/<bdi\b/g,body),dirRtl:count(/dir="rtl"/g,body),
 dirLtr:count(/dir="ltr"/g,body),dirAuto:count(/dir="auto"/g,body),
 email:count(/type="email"/g,body),number:count(/type="number"/g,body),
 file:count(/type="file"/g,body),checkbox:count(/type="checkbox"/g,body),
 backButtons:count(/data-go-home/g,body),
 navGroups:count(/class="nav-group-title"/g,body)};
check('controls recomputed exact',
 JSON.stringify(controls)===JSON.stringify(meta.controls)&&
 controls.inputs===74&&controls.selects===52&&controls.textareas===14&&
 controls.navGroups===7&&controls.dialogs===0&&controls.canvas===0);
check('surfaces seven exact',
 meta.surfaces.map(x=>x.id).join(',')===
 'tables,graphs,forms,navigation,charts,dialogs,mobile'&&
 meta.surfaces.every(x=>x.status==='pass-structural'&&x.evidence));
check('markers all true recomputed',
 Object.values(meta.markers).every(Boolean)&&
 css.includes('.bidi-ltr { direction: ltr; unicode-bidi: isolate; text-align: start; }')&&
 css.includes('.bidi-auto { unicode-bidi: plaintext; text-align: start; }'));
check('tables structural',
 css.includes('.corpus-table-wrap { overflow-x: auto;')&&
 /text-align: start; white-space: nowrap/.test(css)&&
 html.includes('function corpusTable(headers, rows)'));
check('graph structural no canvas',
 html.includes('function knowledgeGraphBatch')&&
 html.includes("join(' ← ')")&&controls.canvas===0);
check('forms direction structural',
 css.includes('input[type="email"], input[type="number"]')&&
 body.includes('id="correctMail" type="email" dir="ltr"')&&
 body.includes('id="advancedSearchVerseRef" type="search" dir="ltr"')&&
 body.includes('id="importInput" class="code-input bidi-auto" dir="auto"')&&
 body.includes('id="backupRestoreInput" class="code-input bidi-auto" dir="auto"'));
check('navigation structural',controls.nav===3&&controls.navGroups===7&&
 controls.backButtons>=30&&body.includes('<nav class="browse-link-wrap nav-actions" aria-label="أقسام أرومة">'));
check('chart logical structural',
 html.includes("bar.className = 'rtl-chart-bar'")&&
 html.includes("bar.style.inlineSize = pct + '%'")&&
 css.includes('.rtl-chart-bar { margin-inline-start: 0; }'));
check('dialog panel structural',controls.dialogs===0&&
 body.includes('id="correctPanel"')&&
 body.includes('aria-controls="correctPanel"')&&
 css.includes('.correct-panel { text-align: start; }'));
check('mobile structural',
 css.includes('html, body { overflow-x: hidden; }')&&
 css.includes('repeat(auto-fit, minmax(min(240px, 100%), 1fr))')&&
 count(/@media \(min-width: 640px\)/g,css)>=5);
check('export preview auto logical',
 body.includes('id="academicExportResult" class="export-preview" dir="auto"')&&
 !body.includes('text-align:right'));
check('static isolates source license',
 body.includes('<bdi dir="ltr">divinediscourses.org</bdi>')&&
 body.includes('<bdi dir="ltr">MohamedRashad/arabic-roots</bdi>')&&
 body.includes('class="license-name bidi-ltr"'));
/* تنفيذ applyBidi وcorpusTable فعليًا */
const extract=(name)=>{
 const i=html.indexOf('function '+name+'(');
 if(i<0)throw new Error(name+' missing');
 let depth=0,started=false;
 for(let j=i;j<html.length;j++){
  if(html[j]==='{'){depth++;started=true;}
  else if(html[j]==='}'){depth--;if(started&&depth===0)
   return html.slice(i,j+1);}}
 throw new Error(name+' unbalanced');};
function makeNode(tag){
 return {tagName:String(tag).toUpperCase(),className:'',children:[],
  attrs:{},style:{},nodeType:1,_text:'',
  set textContent(v){this._text=String(v);this.children=[];},
  get textContent(){return this._text+
   this.children.map(c=>c.textContent).join('');},
  appendChild(c){this.children.push(c);return c;},
  setAttribute(k,v){this.attrs[k]=String(v);},
  getAttribute(k){return this.attrs[k];}};}
const ctx={console,document:{createElement:makeNode}};
vm.createContext(ctx);
vm.runInContext([extract('el'),extract('isMostlyLatin'),
 extract('applyBidi'),extract('corpusTable')].join('\n'),ctx);
const en=makeNode('p');ctx.applyBidi(en,
 'بطو or بطى 1 بَطَا, aor. is said by Z and Meyd to signify He');
check('applyBidi english ltr isolate start',
 en.attrs.dir==='ltr'&&en.style.unicodeBidi==='isolate'&&
 en.style.textAlign==='start');
const ar=makeNode('p');ctx.applyBidi(ar,'الكِتابُ: معروف، والجمع كُتُبٌ.');
check('applyBidi arabic auto isolate start',
 ar.attrs.dir==='auto'&&ar.style.unicodeBidi==='isolate'&&
 ar.style.textAlign==='start');
const mixed=makeNode('p');ctx.applyBidi(mixed,'المصدر: data/word-index.json');
check('applyBidi mixed auto isolate',mixed.attrs.dir==='auto');
const tableWrap=ctx.corpusTable(['المعرف','القيمة','المختلط'],
 [['SRC-QURAN-TEXT-SIMPLE','279','المصدر: data/word-index.json'],
  ['2:2','ك-ت-ب','evidence أو الأدلة']]);
const tbody=tableWrap.children[0].children[1];
const cell=(r,c)=>tbody.children[r].children[c];
check('table latin id bdi ltr',
 cell(0,0).children[0].tagName==='BDI'&&
 cell(0,0).children[0].attrs.dir==='ltr'&&
 cell(0,0).textContent==='SRC-QURAN-TEXT-SIMPLE');
check('table number bdi ltr',cell(0,1).children[0].tagName==='BDI'&&
 cell(0,1).textContent==='279');
check('table mixed dir auto',cell(0,2).attrs.dir==='auto'&&
 cell(0,2).textContent==='المصدر: data/word-index.json');
check('table verse ref bdi arabic auto',
 cell(1,0).children[0].tagName==='BDI'&&cell(1,1).attrs.dir==='auto'&&
 cell(1,2).attrs.dir==='auto');
check('samples twelve exact',meta.samples.length===12&&
 meta.samples.every(x=>x.id&&x.text&&x.expected&&x.direction)&&
 meta.samples.find(x=>x.id==='english-quote').mostlyLatin===true&&
 meta.samples.find(x=>x.id==='arabic-quote').mostlyLatin===false&&
 meta.samples.find(x=>x.id==='email').direction==='ltr-isolate'&&
 meta.samples.find(x=>x.id==='json').direction==='auto-isolate');
check('registry not fetched',!html.includes('data/rtl'));
check('sw v102 lazy',['sw.js','assets/sw.js'].every(f=>{
 const sw=fs.readFileSync(path.join(root,f),'utf8');
 return sw.includes('arumah-static-v154')&&!sw.includes('data/rtl');}));
check('inventory baseline',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktbVerses===279&&
 meta.inventory.elmVerses===728&&meta.inventory.coveragePct===98.54&&
 meta.inventory.meanings===9290&&meta.inventory.senses===9380&&
 meta.inventory.evidence===85181&&meta.inventory.patterns===41);
check('gold unchanged',meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
const raw=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim 6236/279/728',mismatch===0&&
 Object.keys(quran.verses).length===6236&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('sal untouched',meaningsArr.find(x=>x.root==='س-أ-ل')
 .summary.includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']&&roots.length===9302);
console.log(lines.join('\n'));
console.log(passed+'/'+total);
process.exit(passed===total?0:1);
