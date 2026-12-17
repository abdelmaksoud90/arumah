/* Phase 59 test: offline inventory recomputed independently. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p));
const size=p=>fs.statSync(path.join(root,p)).size;
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/offline/index.json').meta;
const html=raw('index.html').toString('utf8');
const sw=raw('sw.js').toString('utf8'),swA=raw('assets/sw.js').toString('utf8');
const off=raw('assets/offline.html').toString('utf8');
check('phase59',meta.phase===59&&meta.name.includes('Offline'));
check('honest declaration',meta.declaration.includes('لا ادعاء')&&
 meta.sync.status==='none-declared'&&
 meta.conflict.status==='none-server-side-declared');
check('inventory baseline',meta.inventory.roots===9302&&
 meta.inventory.verses===6236&&meta.inventory.records===30215&&
 meta.inventory.coveragePct===98.53&&meta.inventory.goldCorrect===14529&&
 meta.inventory.goldCovered===14544&&meta.inventory.wrong===12&&
 meta.inventory.override===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728&&meta.inventory.quranMismatch===0);
/* precache recomputed from sw.js */
const block=sw.match(/var PRECACHE_URLS = \[([\s\S]*?)\];/)[1]+((sw.match(/var PRECACHE_EXTRA_URLS = \[([\s\S]*?)\];/)||[])[1]||''); /* Fix18-3 core+background */
const entries=[...block.matchAll(/appUrl\('([^']*)'\)/g)].map(m=>m[1]);
if(block.includes('OFFLINE_URL'))entries.push('assets/offline.html');
check('precache entries recomputed',entries.length===meta.precache.entryCount&&
 entries.every((e,i)=>(e===''?'./':e)===meta.precache.entries[i].url));
check('precache sizes+hashes (offline index self-referential declared)',meta.precache.entries.filter(e=>e.file!=='data/offline/index.json').every(e=>
 size(e.file)===e.bytes&&
 crypto.createHash('sha256').update(raw(e.file)).digest('hex')===e.sha256));
const uniq=[...new Map(meta.precache.entries.map(e=>[e.file,e])).values()];
check('precache unique bytes',uniq.length===meta.precache.uniqueFiles&&
 uniq.reduce((a,e)=>a+e.bytes,0)===meta.precache.uniqueBytes);
check('precache core only',block.includes('data/offline/index.json')&&
 !block.includes('data/evidence')&&!block.includes('data/lexicons')&&
 block.includes('data/roots.json')&&block.includes('data/word-index.json'));
check('sw v108 both packs preserved',[sw,swA].every(s=>
 s.includes('arumah-static-v149')&&s.includes('arumah-packs-v1')&&
 s.includes('key !== PACK_CACHE')&&s.includes('skipWaiting')&&
 s.includes('clients.claim')&&s.includes('navigationPreload')));
check('strategies declared',meta.runtime.strategies.length===4&&
 meta.runtime.strategies[0].strategy==='network-first'&&
 meta.runtime.packCachePreservedOnActivate===true);
/* data layers recomputed */
function walk(dir){let out=[];for(const e of fs.readdirSync(path.join(root,dir),{withFileTypes:true})){
 const p=dir+'/'+e.name;if(e.isDirectory())out.push(...walk(p));else out.push(p);}return out;}
let files=0,bytes=0;
for(const e of fs.readdirSync(path.join(root,'data'),{withFileTypes:true})){
 if(e.name==='raw'||e.name==='offline')continue;
 const fs2=e.isDirectory()?walk('data/'+e.name):['data/'+e.name];
 files+=fs2.length;bytes+=fs2.reduce((a,f)=>a+size(f),0);}
check('data layers recomputed',files===meta.dataLayers.files&&
 bytes===meta.dataLayers.bytes&&
 meta.dataLayers.layers.reduce((a,l)=>a+l.files,0)===files&&
 meta.dataLayers.layers.reduce((a,l)=>a+l.bytes,0)===bytes);
check('layers not precached declared',
 meta.dataLayers.layers.filter(l=>l.precached).map(l=>l.layer).sort().join()
 ==='analyzer-lemmas.json,meanings,roots.json,weights.json,word-index.json');
/* packs */
check('packs four',meta.packs.map(p=>p.id).join()===
 'core-quran,search,dictionaries,evidence');
for(const p of meta.packs){
 check('pack '+p.id+' files exist sizes',p.fileCount===p.files.length&&
  p.files.every(f=>fs.existsSync(path.join(root,f.file))&&size(f.file)===f.bytes)&&
  p.files.reduce((a,f)=>a+f.bytes,0)===p.bytes&&p.cache==='arumah-packs-v1');
}
check('pack sizes honest order',meta.packs[0].bytes<meta.packs[1].bytes&&
 meta.packs[1].bytes<meta.packs[2].bytes&&
 meta.packs[2].bytes<meta.packs[3].bytes);
check('features statuses',meta.features.length===9&&
 meta.features.some(f=>f.status==='online-only')&&
 meta.features.some(f=>f.status==='precached')&&
 meta.features.every(f=>f.basis.length>10));
check('install declared',meta.install.display==='standalone'&&
 meta.install.icons===3&&meta.install.beforeInstallPrompt===true&&
 meta.install.serviceWorkerRegistration===true);
check('offline page honest',meta.offlinePage.honestClaim===true&&
 !off.includes('سيعمل التطبيق كاملًا')&&off.includes('دون اتصال'));
check('ui lazy view',html.includes('id="offlineView"')&&
 html.includes('id="offlineBtn"')&&
 html.includes("fetch('data/offline/index.json')")&&
 html.includes('offlineView.hidden = view !== offlineView')&&
 html.includes('!offlineView.hidden'));
check('pack ui user triggered',html.includes('offlineDownloadPack')&&
 html.includes('خزّن الحزمة على جهازي')&&html.includes('احذف الحزمة')&&
 html.includes('navigator.storage.estimate'));
check('no auto pack download',!html.includes('offlineDownloadPack(meta')&&
 (html.match(/offlineDownloadPack\(pack, st, dl\)/g)||[]).length===1);
check('published current',meta.publishState.liveVersion==='published-current'&&meta.publishState.held===false);
check('meanings pack includes 28 shards',meta.packs[0].files.filter(f=>f.file.startsWith('data/meanings/')).length===29);
check('data cache preserved + nav status + no dup root',meta.markers.dataCachePreserved&&meta.markers.navStatusCheck&&meta.markers.noDuplicateRoot);
check('controls in data',(()=>{const q=read('data/quran.json');
 const r=read('data/roots.json');
 return Object.keys(q.verses).length===6236&&
  q.byRoot['ك-ت-ب'].length===279&&q.byRoot['ع-ل-م'].length===728&&
  r.length===9302;})());
console.log(`test-offline: ${passed}/${total}`);
if(passed!==total)process.exit(1);
