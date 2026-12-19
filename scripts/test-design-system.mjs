/* Phase 51 test: design tokens/components recomputed independently
   from index.html CSS; exact token values; dark parity; no targeted
   literal outside token definitions; controls; held local. */
import fs from 'node:fs'; import path from 'node:path';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
let passed=0,total=0;const lines=[];
const check=(n,c)=>{total++;if(c)passed++;lines.push((c?'PASS ':'FAIL ')+n);};
const meta=read('data/design-system/index.json').meta;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 wordIndex=read('data/word-index.json'),
 meaningsArr=loadMeaningsData().meanings;
check('meta phase51',meta.phase===51&&meta.name==='Design System');
check('held v80/v100',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead===
 '7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
const css=(html.match(/<style[^>]*>([\s\S]*?)<\/style>/)||[])[1];
const blocks=[...css.matchAll(/:root\s*\{([^}]*)\}/g)].map(m=>m[1]);
check('four root blocks base+redesign',blocks.length===4&&
 /prefers-color-scheme: dark/.test(css));
const parse=b=>{const o={};for(const m of b.matchAll(/(--[\w-]+)\s*:\s*([^;]+?)(?:;|$)/g))
 o[m[1]]=m[2].trim();return o;};
const parsed=blocks.map(parse);
const light={...parsed[0],...parsed[2]},
 dark={...parsed[0],...parsed[1],...parsed[2],...parsed[3]};
/* قيم دقيقة مستخرجة من القيم القائمة قبل المرحلة */
const exactLight={'--on-brown':'#fff8ee','--success-bg':'#e7f2e2',
 '--success-line':'#9dbf93','--success-text':'#2f5d27',
 '--success-text-soft':'#3d6b34','--warn-bg':'#fdf3dd',
 '--warn-line':'#e3cf9a','--warn-text':'#6b5518','--danger-text':'#8f2626',
 '--text-xs':'13.5px','--text-sm':'14.5px','--text-base':'15px',
 '--text-md':'16px','--text-lg':'17px','--text-xl':'20px',
 '--text-2xl':'24px','--text-3xl':'30px','--leading-tight':'1.15',
 '--leading-normal':'1.7','--leading-relaxed':'1.8','--leading-loose':'1.9',
 '--weight-normal':'400','--weight-medium':'500','--weight-semibold':'600',
 '--weight-bold':'700','--weight-extrabold':'700','--space-2':'8px',
 '--space-3':'10px','--space-4':'12px','--space-5':'14px',
 '--radius-sm':'10px','--radius-md':'12px','--radius-lg':'14px',
 '--radius-xl':'16px','--radius-pill':'999px','--container':'720px'};
check('exact light token values',Object.entries(exactLight)
 .every(([k,v])=>light[k]===v&&meta.tokens[k].light===v));
const exactDark={'--on-brown':'#241708','--success-bg':'#22331d',
 '--success-line':'#4d6b43','--success-text':'#b9ddb0',
 '--success-text-soft':'#a8cfa0','--warn-bg':'#332a14',
 '--warn-line':'#6b5518','--warn-text':'#ecd9a0','--danger-text':'#f2b8a0'};
check('exact dark token values',Object.entries(exactDark)
 .every(([k,v])=>dark[k]===v&&meta.tokens[k].dark===v));
check('font token exact',light['--font-sans']===
 '"IBM Plex Sans Arabic", "Noto Sans Arabic", "Noto Kufi Arabic", "Segoe UI", Tahoma, system-ui, -apple-system, sans-serif');
check('focus ring token exact',light['--focus-ring']===
 '0 0 0 3px var(--surface),0 0 0 6px var(--editorial)');
const colorTokens=meta.groups.color;
check('color dark parity 29',colorTokens.length===29&&
 colorTokens.every(t=>light[t]&&dark[t]));
check('summary exact',meta.summary.tokens===70&&
 meta.summary.colorTokens===29&&meta.summary.darkParity===29&&
 meta.summary.undefinedVars===0&&
 meta.summary.hardcodedHexOutsideTokens===1&&
 meta.summary.cssClasses===434&&meta.summary.componentGroups===12&&
 meta.summary.newNavButtons===0&&meta.summary.fetchedOnHomepage===false&&
 meta.summary.precached===false);
/* إعادة عدّ الاستعمالات */
let usesOk=true,usesSum=0;
for(const[n,t]of Object.entries(meta.tokens)){
 const u=(css.match(new RegExp('var\\('+n.replace(/-/g,'\\-')+'\\)','g'))||[]).length;
 /* Phase 53/54: حقول الجوال ورابط التخطي */
 const delta={};
 if(u!==t.uses+(delta[n]||0))usesOk=false;usesSum+=u;}
check('token uses recomputed',usesOk&&usesSum===meta.summary.tokenUses&&
 usesSum>1000);
const defined=new Set([...Object.keys(light),...Object.keys(dark)]);
const used=[...new Set([...css.matchAll(/var\((--[\w-]+)\)/g)].map(m=>m[1]))];
check('no undefined var',used.every(v=>defined.has(v)));
const noRoot=css.replace(/:root\s*\{[^}]*\}/g,'');
check('only declared print hex outside tokens',
 (noRoot.match(/#[0-9a-fA-F]{3,8}\b/g)||[]).join()=== '#fff'&&
 noRoot.includes('body{padding-bottom:0;background:#fff}'));
check('no targeted literals outside tokens',
 !/font-size:\s*(?:12\.5|13\.5|15|16|17|20|24|30)px(?=[;}])/.test(noRoot)&&
 !/line-height:\s*(?:1\.15|1\.7|1\.8|1\.9)(?=[;}])/.test(noRoot)&&
 !/font-weight:\s*(?:400|500|600|700|800)(?=[;}])/.test(noRoot)&&
 !/border-radius:\s*(?:10|12|14|16|999)px(?=[;}])/.test(noRoot)&&
 !/(?<![\w-])gap:\s*(?:8|10|12|14)px(?=[;}])/.test(noRoot)&&
 !/max-width:\s*720px(?=[;}])/.test(noRoot));
/* المكونات إعادة حساب */
const classes=[...new Set([...css.matchAll(/\.([A-Za-z][\w-]*)/g)]
 .map(m=>m[1]))].sort();
check('css classes recorded 434 current exact',meta.summary.cssClasses===434&&classes.length===434);
const defs={cards:c=>c.endsWith('-card'),buttons:c=>c.endsWith('-btn'),
 forms:c=>c.endsWith('-form')||c.endsWith('-input'),
 tables:c=>c.includes('table'),
 alerts:c=>c.includes('notice')||c.includes('warning')||c.endsWith('-note'),
 loading:c=>c.includes('loading'),emptyStates:c=>c.includes('empty'),
 errors:c=>c.includes('error'),chips:c=>c.includes('chip'),
 badges:c=>c.includes('badge'),panels:c=>c.includes('panel'),
 status:c=>c.includes('status')};
check('components recorded plus RTL code-input',Object.entries(defs).every(([k,f])=>{
 const expected=meta.components[k];
 return JSON.stringify(classes.filter(f))===JSON.stringify(expected);}));
check('component groups nonempty core',
 ['cards','buttons','forms','tables','alerts','loading','emptyStates',
  'errors'].every(k=>meta.components[k].length>0));
check('element rules present',meta.elementRules.button>0&&
 meta.elementRules.input>0&&meta.elementRules.select>0&&
 meta.elementRules.textarea>0&&meta.elementRules.table>0);
check('registry not fetched',!html.includes('data/design-system'));
check('sw v100 lazy',['sw.js','assets/sw.js'].every(f=>{
 const sw=fs.readFileSync(path.join(root,f),'utf8');
 return sw.includes('arumah-static-v154')&&!sw.includes('data/design-system');}));
check('dark rtl viewport',html.includes('<html lang="ar" dir="rtl">')&&
 /<meta name="viewport" content="width=device-width/.test(html));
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
