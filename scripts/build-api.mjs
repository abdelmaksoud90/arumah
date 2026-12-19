/* Phase 58 — API: كتالوج ثابت موثق لملفات JSON المنشورة.
   لا خادم ولا مصادقة ولا حدود معدل في الكود ولا كتابة:
   GET/HEAD لملفات ثابتة فقط، معلن بلا ادعاء. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p));
const html=raw('index.html').toString('utf8');
const sw=raw('sw.js').toString('utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 lexical=read('data/lexical/index.json').meta,
 semantic=read('data/semantic/index.json').meta,
 evidence=read('data/evidence/index.json').meta,
 patterns=read('data/patterns.json').meta,
 coverage=read('data/analyzer-coverage.json').summary;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||records!==30215||
 coverage.analyzedDistinctPct!==98.54||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544)
 throw new Error('baseline differs');
/* جرد كل طبقة JSON منشورة عدا data/raw وطبقة api نفسها */
const files=[];
const walk=(dir,rel)=>{for(const e of fs.readdirSync(dir,{withFileTypes:true})){
 if(e.name==='raw'||(rel==='data'&&e.name==='api'))continue;
 const p=path.join(dir,e.name),r=rel+'/'+e.name;
 if(e.isDirectory())walk(p,r);
 else if(e.name.endsWith('.json'))files.push(r);}};
walk(path.join(root,'data'),'data');files.sort();
const categoryOf=id=>({
 roots:'roots',meanings:'meanings',patterns:'patterns',weights:'patterns',
 'word-index':'words','analyzer-lemmas':'words','analyzer-coverage':'morphology',
 quran:'sources',lexicons:'sources',dictionary:'sources',classical:'sources',
 comparison:'sources',evidence:'sources',corpus:'sources',verification:'sources',
 lexical:'words',derivatives:'words','word-finder':'words','root-finder':'search',
 'advanced-search':'search','query-builder':'search','zero-result':'search',
 'sentence-analyzer':'morphology',diacritization:'morphology',syntax:'morphology',
 nlp:'morphology',derivation:'morphology',semantic:'meanings',evolution:'meanings',
 'knowledge-graph':'search'}[id]||'other');
const schemaOf=p=>{try{const d=read(p);
 const top=Array.isArray(d)?{type:'array',length:d.length,
   itemKeys:d[0]&&typeof d[0]==='object'?Object.keys(d[0]).slice(0,30):[]}:
  {type:typeof d,keys:Object.keys(d).slice(0,30)};
 const meta=d&&d.meta?d.meta:null;
 return {...top,phase:meta&&meta.phase||null,name:meta&&meta.name||null,
  version:meta&&(meta.version||meta.schemaVersion)||
   (meta&&meta.phase?'phase-'+meta.phase:'unversioned-declared')};
 }catch(e){return {type:'unparseable',error:String(e.message)}}};
const layersMap=new Map();
for(const f of files){
 const parts=f.split('/');const id=parts.length===2?
  parts[1].replace(/\.json$/,''):parts[1];
 if(!layersMap.has(id))layersMap.set(id,[]);
 layersMap.get(id).push(f);}
const layers=[...layersMap.entries()].sort().map(([id,fs_])=>{
 const index=fs_.find(f=>f.endsWith('/index.json'))||fs_[0];
 const bytes=fs_.reduce((s,f)=>s+fs.statSync(path.join(root,f)).size,0);
 const dirs=[...new Set(fs_.map(f=>f.split('/').slice(0,-1).join('/')))];
 return {id,category:categoryOf(id),files:fs_.length,bytes,
  endpoint:'/'+index,
  filePattern:fs_.length>1?dirs.map(d=>'/'+d+'/{file}.json'):['/'+index],
  schema:schemaOf(index),
  indexSha256:crypto.createHash('sha256').update(raw(index)).digest('hex')};});
const resources=['roots','words','meanings','patterns','sources','search','morphology']
 .map(id=>({id,layers:layers.filter(l=>l.category===id).map(l=>l.id)}));
const examples=[
 {id:'js-roots',language:'javascript',
  code:"const roots=await (await fetch('/data/roots.json')).json();\nconst ktb=roots.find(r=>r.root==='كتب');",
  endpoint:'/data/roots.json',expect:'root كتب present among 9302'},
 {id:'js-word-index',language:'javascript',
  code:"const idx=await (await fetch('/data/word-index.json')).json();\nidx['كتاب']; // 'ك-ت-ب'",
  endpoint:'/data/word-index.json',expect:"كتاب -> ك-ت-ب"},
 {id:'python-patterns',language:'python',
  code:"import json,urllib.request\nbase='https://arumah.vercel.app'\nd=json.load(urllib.request.urlopen(base+'/data/patterns.json'))\nprint(len(d['patterns']))",
  endpoint:'/data/patterns.json',expect:'41 canonical patterns'},
 {id:'curl-catalog',language:'curl',
  code:'curl -s https://arumah.vercel.app/data/api/index.json',
  endpoint:'/data/api/index.json',expect:'this catalog (self, generated)'}];
const meta={phase:58,name:'API',builtAt:new Date().toISOString(),
 apiVersion:'1.0.0',kind:'static-json-catalog',
 inventory:{roots:roots.length,records,verses:Object.keys(quran.verses).length,
  quranMismatch:mismatch,ktbVerses:quran.byRoot['ك-ت-ب'].length,
  elmVerses:quran.byRoot['ع-ل-م'].length,coveragePct:coverage.analyzedDistinctPct,
  meanings:semantic.rootsWithSenses,senses:semantic.senses,
  evidence:evidence.records,patterns:patterns.canonicalPatterns,
  gold:{correct:coverage.goldCorrectDistinct,covered:coverage.goldCoveredDistinct,
   wrong:coverage.wrongDistinct,wrongTokens:coverage.wrongTokens,override:0}},
 summary:{layers:layers.length,files:files.length,
  bytes:layers.reduce((s,l)=>s+l.bytes,0),
  resources:resources.length,examples:examples.length,
  methods:['GET','HEAD'],writeApi:false,server:false,
  fetchedOnHomepage:false,precached:false,newNavButtons:0},
 authentication:{status:'none-declared',
  evidence:'ملفات ثابتة عامة للقراءة؛ لا حسابات ولا مفاتيح ولا رموز'},
 rateLimits:{status:'none-in-code-declared',
  evidence:'لا خادم تطبيق؛ حدود الاستضافة الثابتة خارج الكود وغير مضمونة برقم'},
 versioning:{catalog:'1.0.0',
  policy:'إضافة طبقة/حقل = minor؛ حذف أو إعادة تسمية مسار = major معلن في الكتالوج؛ نسخة كل طبقة في schema.version أو unversioned-declared'},
 errors:[
  {status:404,meaning:'مسار غير موجود — رد الاستضافة الثابتة، لا جسم خطأ JSON مضمون'},
  {status:405,meaning:'أي طريقة غير GET/HEAD غير مدعومة؛ لا كتابة'},
  {status:'client',meaning:'تحقق من response.ok ومن تحليل JSON عند العميل؛ لا إعادة محاولة مضمونة من الخادم'}],
 cors:{status:'not-guaranteed-declared',
  evidence:'لا هيدرات CORS في الكود؛ الاستعمال المضمون same-origin، وعابر الأصل رهن الاستضافة'},
 resources,layers,examples,
 markers:{catalogLinkInFooter:html.includes('data/api/openapi.json'),
  catalogNotPrecached:!sw.includes('data/api'),
  noWriteClaim:true,swV107:sw.includes('arumah-static-v154')},
 limitations:[
  'ليست API خادم: لا استعلام بمعلمات ولا تصفح خادمي؛ العميل يجلب الملف/الشريحة ويعالج محليًا',
  'بعض الطبقات كبيرة (عشرات الميجا): اجلب الفهرس والشريحة اللازمة فقط',
  'تراخيص الطبقات متفاوتة كما في سجل المصادر؛ الكتالوج لا يمنح ترخيصًا',
  'الكتالوج محتجَز محليًا مع مراحل 32–57 حتى تحقق المستخدم؛ الحي v80 بلا هذه الطبقة'],
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'}};
/* OpenAPI-style: مسار لكل طبقة، GET فقط */
const paths={};
for(const l of layers)for(const pat of l.filePattern)
 paths[pat]={get:{operationId:'get_'+l.id.replace(/-/g,'_'),
  summary:'Static JSON layer '+l.id+' ('+l.files+' files, '+l.bytes+' bytes)',
  parameters:pat.includes('{file}')?[{name:'file',in:'path',required:true,
   schema:{type:'string'},description:'shard file name without .json'}]:[],
  responses:{'200':{description:'JSON document',
    content:{'application/json':{schema:{type:l.schema.type}}}},
   '404':{description:'Unknown path (static hosting)'}}}};
paths['/data/api/index.json']={get:{operationId:'get_api_catalog',
 summary:'This catalog',parameters:[],
 responses:{'200':{description:'API catalog JSON'}}}};
const openapi={openapi:'3.1.0',
 info:{title:'Arumah Static JSON API',version:'1.0.0',
  description:'Documented static JSON endpoints. No server, no auth, no write API, no rate limit in code.'},
 servers:[{url:'https://arumah.vercel.app'}],paths,
 'x-arumah':{authentication:'none-declared',
  rateLimits:'none-in-code-declared',methods:['GET','HEAD'],writeApi:false}};
fs.mkdirSync(path.join(root,'data/api'),{recursive:true});
fs.writeFileSync(path.join(root,'data/api/index.json'),
 JSON.stringify({meta},null,1)+'\n');
fs.writeFileSync(path.join(root,'data/api/openapi.json'),
 JSON.stringify(openapi,null,1)+'\n');
console.log('api layers',layers.length,'files',files.length,
 'bytes',meta.summary.bytes,'paths',Object.keys(paths).length);
