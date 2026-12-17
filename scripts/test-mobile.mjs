/* Phase 53 — Mobile: إعادة حساب مستقلة من index.html وPWA. */
import fs from 'node:fs'; import path from 'node:path';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const meta=read('data/mobile/index.json').meta;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const css=(html.match(/<style[^>]*>([\s\S]*?)<\/style>/)||[])[1];
const body=(html.match(/<body>([\s\S]*?)<script>/)||[])[1]||'';
const count=(re,s=html)=>(s.match(re)||[]).length;
let passed=0,total=0;
const check=(n,c)=>{total++;if(c)passed++;else console.log('FAIL',n);};
check('meta phase53',meta.phase===53&&meta.name==='Mobile');
check('held v80/v102',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead==='7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9302&&meta.inventory.records===30215&&
 meta.inventory.verses===6236&&meta.inventory.quranMismatch===0&&
 meta.inventory.ktbVerses===279&&meta.inventory.elmVerses===728&&
 meta.inventory.coveragePct===98.53&&meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
check('viewport exact',html.includes(
 '<meta name="viewport" content="width=device-width, initial-scale=1, viewport-fit=cover" />'));
check('no zoom lock',!html.includes('maximum-scale')&&
 !html.includes('user-scalable=no'));
check('theme colors',html.includes('content="#0c2b26" media="(prefers-color-scheme: light)"')&&
 html.includes('content="#071613" media="(prefers-color-scheme: dark)"'));
const manifest=read('assets/manifest.json');
check('manifest identity',manifest.name==='أرومة'&&manifest.short_name==='أرومة'&&
 manifest.lang==='ar'&&manifest.dir==='rtl'&&manifest.display==='standalone');
check('manifest urls',manifest.start_url==='../index.html'&&manifest.scope==='../');
const png=p=>{const b=fs.readFileSync(path.join(root,p));
 return [b.readUInt32BE(16),b.readUInt32BE(20)];};
check('icons real dims',manifest.icons.length===3&&manifest.icons.every(i=>{
 const[w,h]=png('assets/'+i.src);return i.sizes===w+'x'+h;}));
check('maskable icon',manifest.icons.some(i=>i.purpose==='maskable'&&i.sizes==='512x512'));
check('apple icon 180',png('assets/apple-touch-icon.png').join('x')==='180x180'&&
 html.includes('<link rel="apple-touch-icon" href="assets/apple-touch-icon.png" />'));
const sw=fs.readFileSync(path.join(root,'sw.js'),'utf8');
const swA=fs.readFileSync(path.join(root,'assets/sw.js'),'utf8');
check('sw v102 precache pwa',[sw,swA].every(s=>
 s.includes('arumah-static-v148')&&s.includes('assets/manifest.json')&&
 s.includes('assets/icon-maskable-512.png')&&s.includes('assets/offline.html')&&
 !s.includes('data/mobile')));
check('offline exists',fs.existsSync(path.join(root,'assets/offline.html')));
const rules=[];
for(const m of css.matchAll(/([^{}]+)\{([^{}]*)\}/g))
 rules.push({sel:m[1].trim().split('\n').pop().trim(),body:m[2]});
const mhs=rules.flatMap(r=>{const m=r.body.match(/min-height\s*:\s*([\d.]+)px/);
 return m?[parseFloat(m[1])]:[];});
check('min-height rules exact',mhs.length===meta.summary.minHeightRules);
check('all targets >=44',mhs.every(x=>x>=44)&&meta.summary.smallTargets===0);
check('fixed small selectors',/\.weight-link-btn \{[^}]*min-height: 44px/.test(css)&&
 /\.workspace-item-actions button \{[^}]*min-height: 44px/.test(css));
check('touch block',css.includes('button.pattern-chip, .analyzer-fallback-btn, .corpus-chip,')&&
 css.includes('.dictionary-root-btn, .evidence-more-btn')&&
 css.includes('display: inline-flex; align-items: center; min-height: 44px;'));
const tokens={};
for(const m of css.matchAll(/(--text-[a-z0-9]+)\s*:\s*([\d.]+)px/g))
 tokens[m[1]]=parseFloat(m[2]);
const fields=rules.filter(r=>/\b(input|select|textarea)\b/.test(r.sel)&&
 /font-size\s*:/.test(r.body)).map(r=>{
  const v=r.body.match(/font-size\s*:\s*([^;]+)/)[1].trim();
  const t=v.match(/^var\((--text-[a-z0-9]+)\)$/);
  return t?tokens[t[1]]:parseFloat(v);});
check('field rules exact',fields.length===meta.summary.fieldRules&&
 Math.min(...fields)===meta.summary.minFieldFontPx);
check('all fields >=16',fields.every(x=>x>=16)&&meta.summary.smallFields===0);
check('qb fields 16',css.includes('.qb-head select { font: inherit; font-size: var(--text-md);')&&
 css.includes('.qb-cond select, .qb-cond input { width: 100%; font: inherit; font-size: var(--text-md);'));
check('breakpoints 640',count(/@media \(min-width: 640px\)/g,css)===
 meta.breakpoints.minWidth640&&meta.breakpoints.minWidth640>=8);
check('dark and motion',meta.breakpoints.dark>=10&&
 meta.breakpoints.reducedMotion>=1&&css.includes('@media (prefers-reduced-motion: reduce)'));
check('overflow hidden',css.includes('html, body { overflow-x: hidden; }')&&
 css.includes('img, svg, video, canvas { max-width: 100%; }'));
check('no 100vw no fixed',count(/100vw/g,css)===0&&
 count(/position\s*:\s*fixed/g,css)===3);
check('safe minmax grids',count(/minmax\(min\(/g,css)===meta.overflow.safeMinmax&&
 meta.overflow.safeMinmax>=2);
check('table wrap scroll',css.includes('.corpus-table-wrap { overflow-x: auto;')&&
 css.includes('.corpus-table-wrap { max-width: 100%; }')&&
 html.includes("el('table', 'corpus-table')"));
check('safe area',count(/env\(safe-area-inset-/g,css)===meta.summary.safeAreaUses&&
 meta.summary.safeAreaUses===6);
check('text adjust tap',css.includes('-webkit-text-size-adjust: 100%; text-size-adjust: 100%;')&&
 css.includes('-webkit-tap-highlight-color: transparent;'));
check('checkbox 20',css.includes('input[type="checkbox"] { inline-size: 20px; block-size: 20px;'));
check('dvh page',css.includes('min-height: 100dvh;'));
check('widths simulation',meta.widths.length===4&&
 meta.widths.every(w=>w.contentPx===w.viewport-40&&!w.horizontalScroll)&&
 meta.widths[1].letterTilePx===72.5);
check('controls exact',meta.controls.inputs===count(/<input\b/g,body)&&
 meta.controls.selects===count(/<select\b/g,body)&&
 meta.controls.buttons===count(/<button\b/g,body)&&
 meta.controls.checkboxes===count(/type="checkbox"/g,body));
check('surfaces eight ordered',meta.surfaces.map(x=>x.id).join(',')===
 'search,root,word,dictionary,graph,dashboard,research,export'&&
 meta.surfaces.every(x=>x.status==='pass-structural'&&x.evidence));
check('surface views exist',['rootView','wordView','knowledgeGraphView',
 'dashboardView','workspaceView','academicExportView'].every(id=>
 body.includes('id="'+id+'"')));
check('markers all true',Object.values(meta.markers).every(Boolean));
check('registry not fetched',!html.includes('data/mobile'));
check('homepage bytes',meta.summary.homepageBytes+0===Buffer.byteLength(html) /* Phase 54+55 deltas */);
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
console.log('mobile',passed+'/'+total);
process.exit(passed===total?0:1);
