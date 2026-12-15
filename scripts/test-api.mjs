/* Phase 58 test: static API catalog recomputed + examples exercised. */
import fs from 'node:fs'; import path from 'node:path';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/api/index.json').meta;
const oa=read('data/api/openapi.json');
const html=raw('index.html');
check('phase58',meta.phase===58&&meta.name==='API'&&meta.apiVersion==='1.0.0');
check('static honest',meta.summary.server===false&&meta.summary.writeApi===false&&
 meta.summary.methods.join()=== 'GET,HEAD');
check('auth/rate/cors declared',meta.authentication.status==='none-declared'&&
 meta.rateLimits.status==='none-in-code-declared'&&
 meta.cors.status==='not-guaranteed-declared');
check('resources seven',meta.resources.map(r=>r.id).join()===
 'roots,words,meanings,patterns,sources,search,morphology'&&
 meta.resources.every(r=>r.layers.length>0));
/* إعادة جرد مستقلة */
const files=[];const walk=(d,rel)=>{for(const e of fs.readdirSync(d,{withFileTypes:true})){
 if(e.name==='raw'||(rel==='data'&&e.name==='api'))continue;
 const p=path.join(d,e.name),r=rel+'/'+e.name;
 if(e.isDirectory())walk(p,r);else if(e.name.endsWith('.json'))files.push(r);}};
walk(path.join(root,'data'),'data');
check('files recomputed',files.length===meta.summary.files);
check('bytes recomputed',files.reduce((s,f)=>
 s+fs.statSync(path.join(root,f)).size,0)===meta.summary.bytes);
check('layers sum files',meta.layers.reduce((s,l)=>s+l.files,0)===files.length&&
 meta.layers.reduce((s,l)=>s+l.bytes,0)===meta.summary.bytes);
check('every endpoint exists',meta.layers.every(l=>
 fs.existsSync(path.join(root,l.endpoint.slice(1)))));
check('schema typed',meta.layers.every(l=>l.schema.type&&l.schema.version));
check('openapi 3.1 get only',oa.openapi==='3.1.0'&&
 Object.values(oa.paths).every(p=>Object.keys(p).join()==='get'));
check('openapi paths cover layers',meta.layers.every(l=>
 l.filePattern.every(p=>oa.paths[p])));
check('openapi no auth claim',oa['x-arumah'].authentication==='none-declared'&&
 oa['x-arumah'].writeApi===false&&!oa.components);
/* أمثلة منفذة على الملفات */
const roots=read('data/roots.json');
check('example js-roots',roots.length===9302&&roots.some(r=>r.root==='كتب'));
check('example word-index',read('data/word-index.json')['كتاب']==='ك-ت-ب');
check('example patterns',read('data/patterns.json').patterns.length===41);
check('examples catalogued',meta.examples.length===4&&
 meta.examples.every(e=>e.code&&e.endpoint&&e.expect));
check('errors declared',meta.errors.length===3&&
 meta.errors[0].status===404&&meta.errors[1].status===405);
check('versioning policy',/major/.test(meta.versioning.policy));
check('markers',Object.values(meta.markers).every(Boolean));
check('footer link',html.includes('href="data/api/openapi.json"'));
check('held v80/v108',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false);
check('sw v108 both no precache',['sw.js','assets/sw.js'].every(f=>{
 const s=raw(f);return s.includes('arumah-static-v144')&&!s.includes('data/api');}));
check('gold unchanged',meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.coveragePct===98.53);
const quran=read('data/quran.json');
check('quran 6236/279/728',Object.keys(quran.verses).length===6236&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
console.log('test-api',passed+'/'+total);
process.exit(passed===total?0:1);
