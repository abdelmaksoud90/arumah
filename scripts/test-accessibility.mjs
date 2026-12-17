/* Phase 54 — Accessibility: إعادة حساب مستقلة من index.html. */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const meta=read('data/accessibility/index.json').meta;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=(html.match(/<style[^>]*>([\s\S]*?)<\/style>/)||[])[1];
const body=(html.match(/<body>([\s\S]*?)<script>/)||[])[1]||'';
const count=(re,s=html)=>(s.match(re)||[]).length;
let passed=0,total=0;
const check=(n,c)=>{total++;if(c)passed++;else console.log('FAIL',n);};
check('meta phase54',meta.phase===54&&meta.name==='Accessibility');
check('held v80/v103',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9302&&meta.inventory.records===30215&&
 meta.inventory.verses===6236&&meta.inventory.quranMismatch===0&&
 meta.inventory.ktbVerses===279&&meta.inventory.elmVerses===728&&
 meta.inventory.coveragePct===98.53&&meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
check('lang dir title',html.includes('<html lang="ar" dir="rtl">')&&
 /<title>[^<]+<\/title>/.test(html));
check('skip link first',body.trimStart().startsWith(
 '<a class="skip-link" href="#mainContent">تخطَّ إلى المحتوى</a>'));
check('main target',body.includes(
 '<main class="page" id="mainContent" tabindex="-1">'));
check('semantic navs',count(/<nav\b/g,body)===3&&
 body.includes('<nav class="browse-link-wrap nav-actions" aria-label="أقسام أرومة">')&&
 body.includes('<nav class="footer-links" aria-label="روابط التطبيق">')&&
 !body.includes('role="navigation"'));
check('landmarks',count(/<main\b/g,body)===1&&count(/<footer\b/g,body)===1&&
 count(/role="search"/g,body)===2);
check('headings',count(/<h1\b/g,body)===1&&count(/<h2\b/g,body)>=40&&
 count(/<h3\b/g,body)>=40);
const ids=[...body.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
check('ids unique exact',ids.length===meta.inventoryA11y.ids&&
 new Set(ids).size===ids.length);
const refs=[...body.matchAll(/aria-labelledby="([^"]+)"/g)]
 .flatMap(m=>m[1].split(/\s+/));
check('labelledby refs resolve',refs.every(x=>ids.includes(x)));
const labelFors=new Set([...body.matchAll(/<label[^>]*\bfor="([^"]+)"/g)]
 .map(m=>m[1]));
const spans=[...body.matchAll(/<label\b[^>]*>[\s\S]*?<\/label>/g)]
 .map(m=>[m.index,m.index+m[0].length]);
let controls=0,unlabeled=0;
for(const m of body.matchAll(/<(input|select|textarea)\b([^>]*)>/g)){
 controls++;const id=(m[2].match(/\bid="([^"]+)"/)||[])[1];
 const ok=/aria-label=|aria-labelledby=/.test(m[2])||
  (id&&labelFors.has(id))||spans.some(([a,b])=>m.index>a&&m.index<b);
 if(!ok)unlabeled++;}
check('controls labelled exact',controls===meta.summary.controls&&unlabeled===0);
const buttons=[...body.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)];
check('buttons named exact',buttons.length===meta.summary.buttons&&
 buttons.every(m=>m[2].replace(/<[^>]+>/g,'').trim()||
  /aria-label=/.test(m[1])));
check('tabindex only -1',JSON.stringify(
 [...html.matchAll(/tabindex="(-?\d+)"/g)].map(m=>+m[1]))==='[-1]');
check('aria counts',count(/aria-live=/g)===meta.summary.ariaLive&&
 count(/aria-label=/g)===156 /* Fix18-7 measured baseline */&&count(/aria-expanded=/g)===4&&
 count(/setAttribute\('aria-label'/g)>=10);
check('keyboard handlers',count(/addEventListener\('keydown'/g)>=5&&
 count(/Escape/g)>=5&&count(/\.focus\(\)/g)>=3);
check('focus visible css',css.includes(
 'button:focus-visible, a:focus-visible, input:focus-visible,')&&
 css.includes('outline: 2px solid var(--brown); outline-offset: 2px;'));
check('focus ring 35',css.includes(
 '--focus-ring: 0 0 0 4px color-mix(in srgb, var(--brown) 35%, transparent);')&&
 !css.includes('var(--brown) 10%'));
check('forced colors',css.includes('@media (forced-colors: active)')&&
 css.includes('outline: 2px solid CanvasText'));
check('reduced motion',count(/@media \(prefers-reduced-motion: reduce\)/g,css)>=2&&
 css.includes('* { transition: none !important; }')&&
 css.includes('scroll-behavior: auto !important;'));
check('font scaling',css.includes('html { font-size: 100%; }')&&
 css.includes('text-size-adjust: 100%')&&!html.includes('maximum-scale')&&
 !html.includes('user-scalable=no')&&css.includes('clamp(64px, 18vw, 96px)'));
/* تباين مستقل */
const blocks=[...css.matchAll(/:root\s*\{([^}]*)\}/g)].map(m=>m[1]);
const parse=b=>{const o={};for(const m of b.matchAll(/(--[\w-]+)\s*:\s*([^;]+?)(?:;|$)/g))
 o[m[1]]=m[2].trim();return o;};
const parsed=blocks.map(parse);
const light={...parsed[0],...parsed[2]},
 dark={...parsed[0],...parsed[1],...parsed[2],...parsed[3]};
const lum=h=>{const rgb=[1,3,5].map(i=>parseInt(h.slice(i,i+2),16)/255)
 .map(x=>x<=0.04045?x/12.92:((x+0.055)/1.055)**2.4);
 return 0.2126*rgb[0]+0.7152*rgb[1]+0.0722*rgb[2];};
const ratio=(a,b)=>{const[x,y]=[lum(a),lum(b)].sort((p,q)=>q-p);
 return Math.round(((x+0.05)/(y+0.05))*100)/100;};
check('muted fixed',blocks.length===4&&light['--muted']==='#63503c');
check('contrast pairs exact',meta.contrast.length===42&&
 meta.contrast.every(x=>{const t=x.theme==='light'?light:dark;
  return t[x.fg]===x.fgValue&&t[x.bg]===x.bgValue&&
   ratio(t[x.fg],t[x.bg])===x.ratio&&x.ratio>=4.5&&x.aaText;}));
check('contrast min exact',Math.min(...meta.contrast.map(x=>x.ratio))===
 meta.summary.minContrast&&meta.summary.minContrast>=4.5);
check('focus contrast >=3',meta.focusContrast.length===4&&
 meta.focusContrast.every(x=>x.ratio>=3)&&
 Math.min(...meta.focusContrast.map(x=>x.ratio))===
 meta.summary.minFocusContrast);
check('table scope code',html.includes("th.setAttribute('scope', 'col')"));
/* تنفيذ corpusTable فعليًا */
const extract=name=>{const i=html.indexOf('function '+name+'(');
 let d=0,st=false;for(let j=i;j<html.length;j++){
  if(html[j]==='{'){d++;st=true;}
  else if(html[j]==='}'){d--;if(st&&d===0)return html.slice(i,j+1);}}
 throw new Error(name);};
function node(tag){return{tagName:String(tag).toUpperCase(),className:'',
 children:[],attrs:{},style:{},nodeType:1,_t:'',
 set textContent(v){this._t=String(v);this.children=[];},
 get textContent(){return this._t+this.children.map(c=>c.textContent).join('');},
 appendChild(c){this.children.push(c);return c;},
 setAttribute(k,v){this.attrs[k]=String(v);}};}
const ctx={console,document:{createElement:node}};vm.createContext(ctx);
vm.runInContext([extract('el'),extract('isMostlyLatin'),
 extract('corpusTable')].join('\n'),ctx);
const wrap=ctx.corpusTable(['الجذر','العدد'],[['ك-ت-ب','279']]);
const ths=wrap.children[0].children[0].children[0].children;
check('table th scope executed',ths.length===2&&
 ths.every(th=>th.tagName==='TH'&&th.attrs.scope==='col'));
check('surfaces seven ordered',meta.surfaces.map(x=>x.id).join(',')===
 'keyboard,screen-readers,focus,contrast,font-scaling,reduced-motion,semantic-html'&&
 meta.surfaces.every(x=>x.status.startsWith('pass-')&&x.evidence));
check('markers all true',Object.values(meta.markers).every(Boolean));
check('registry not fetched',!html.includes('data/accessibility'));
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const swA=fs.readFileSync(path.join(root,'assets/sw.js'),'utf8');
check('sw v103 lazy',[sw,swA].every(s=>
 s.includes('arumah-static-v149')&&!s.includes('data/accessibility')));
check('homepage bytes',meta.summary.homepageBytes+0===Buffer.byteLength(html) /* Phase 55 preload delta */);
const quran=read('data/quran.json'),raw=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim',mismatch===0&&Object.keys(quran.verses).length===6236&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
const wi=read('data/word-index.json');
check('controls words',wi['كتاب']==='ك-ت-ب'&&wi['يبكون']==='ب-ك-و'&&!wi['كمبيوتر']);
const meanings=loadMeaningsData().meanings;
check('sal untouched',meanings.find(x=>x.root==='س-أ-ل').summary
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
console.log('accessibility',passed+'/'+total);
process.exit(passed===total?0:1);
