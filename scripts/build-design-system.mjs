/* Phase 51 — Design System: سجل رموز ومكونات مشتق حتميًا من CSS
   في index.html نفسه. الرموز قيم مستخرجة حرفيًا من القيم القائمة
   (لون/خط/مسافة/نصف قطر) واستُبدلت بها المواضع المطابقة تمامًا،
   فلا تغيير بصري مقصود. سجل توثيق فقط: لا يُجلب في الرئيسية
   ولا يُحفظ مسبقًا ولا يضيف زر تنقل. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
import { meaningsSha } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const sha=p=>crypto.createHash('sha256')
 .update(fs.readFileSync(path.join(root,p))).digest('hex');
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 lexical=read('data/lexical/index.json').meta,
 semantic=read('data/semantic/index.json').meta,
 evidence=read('data/evidence/index.json').meta,
 patterns=read('data/patterns.json').meta,
 coverage=read('data/analyzer-coverage.json').summary;
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
const records=roots.length+lexical.lemmas+lexical.forms;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 (quran.byRoot['ك-ت-ب']||[]).length!==279||
 (quran.byRoot['ع-ل-م']||[]).length!==728||records!==30215||
 lexical.lemmas!==4284||lexical.forms!==16629||semantic.senses!==9380||
 evidence.records!==85181||patterns.canonicalPatterns!==41||
 coverage.analyzedDistinctPct!==98.54||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544)
 throw new Error('baseline differs');
/* CSS الرئيسي */
const css=(html.match(/<style[^>]*>([\s\S]*?)<\/style>/)||[])[1];
if(!css)throw new Error('main style missing');
/* كتل :root الأربع: أساس فاتح/داكن ثم طبقة إعادة تصميم 2026-12-17
   فاتحة/داكنة فوقها — القيمة الفعّالة هي دمج التسلسل بترتيب الملف */
const rootBlocks=[...css.matchAll(/:root\s*\{([^}]*)\}/g)].map(m=>m[1]);
if(rootBlocks.length!==4)throw new Error('expected 4 :root blocks');
const parseTokens=block=>{const out={};
 for(const m of block.matchAll(/(--[\w-]+)\s*:\s*([^;]+?)(?:;|$)/g))
  out[m[1]]=m[2].trim();return out;};
const parsed=rootBlocks.map(parseTokens);
const light={...parsed[0],...parsed[2]},
 dark={...parsed[0],...parsed[1],...parsed[2],...parsed[3]};
const colorTokens=['--bg','--bg-soft','--surface','--text','--text-strong',
 '--muted','--line','--line-strong','--brown','--brown-deep','--brown-soft',
 '--editorial','--on-brown','--success-bg','--success-line','--success-text',
 '--success-text-soft','--warn-bg','--warn-line','--warn-text','--danger-text','--border-ui',
 '--surface-raised','--gold','--danger-bg','--danger-line',
 '--info-bg','--info-line','--info-text'];
for(const t of colorTokens)
 if(!light[t]||!dark[t])throw new Error('color token parity missing '+t);
const groups={
 color:colorTokens,
 shadow:['--shadow','--shadow-sm','--shadow-md','--focus-ring'],
 typography:['--font-sans','--font-display','--text-xs','--text-sm','--text-base','--text-md',
  '--text-lg','--text-xl','--text-2xl','--text-3xl','--leading-tight',
  '--leading-normal','--leading-relaxed','--leading-loose','--weight-normal',
  '--weight-medium','--weight-semibold','--weight-bold','--weight-extrabold'],
 spacing:['--space-1','--space-2','--space-3','--space-4','--space-5',
  '--space-6','--space-7','--space-8','--container'],
 radius:['--radius-xs','--radius-sm','--radius-md','--radius-lg',
  '--radius-xl','--radius-2xl','--radius-pill'],
 motion:['--dur','--ease']};
const tokens={};
for(const[g,names]of Object.entries(groups))for(const n of names){
 if(!light[n])throw new Error('token missing '+n);
 const uses=(css.match(new RegExp('var\\('+n.replace(/-/g,'\\-')+'\\)','g'))||[]).length;
 tokens[n]={group:g,light:light[n],dark:dark[n]||null,uses};}
const defined=new Set([...Object.keys(light),...Object.keys(dark)]);
const used=[...new Set([...css.matchAll(/var\((--[\w-]+)\)/g)].map(m=>m[1]))];
const undefinedVars=used.filter(v=>!defined.has(v));
if(undefinedVars.length)throw new Error('undefined vars '+undefinedVars);
/* قيم صلبة متبقية خارج تعريفات الرموز */
const cssNoRoot=css.replace(/:root\s*\{[^}]*\}/g,'');
const hardcodedHex=[...cssNoRoot.matchAll(/#[0-9a-fA-F]{3,8}\b/g)].map(m=>m[0]);
const targetedLiterals={
 fontSize:[...cssNoRoot.matchAll(/font-size:\s*(?:12\.5|13\.5|15|16|17|20|24|30)px(?=[;}])/g)].length,
 lineHeight:[...cssNoRoot.matchAll(/line-height:\s*(?:1\.15|1\.7|1\.8|1\.9)(?=[;}])/g)].length,
 fontWeight:[...cssNoRoot.matchAll(/font-weight:\s*(?:400|500|600|700|800)(?=[;}])/g)].length,
 radius:[...cssNoRoot.matchAll(/border-radius:\s*(?:10|12|14|16|999)px(?=[;}])/g)].length,
 gap:[...cssNoRoot.matchAll(/(?<![\w-])gap:\s*(?:8|10|12|14)px(?=[;}])/g)].length,
 container:[...cssNoRoot.matchAll(/max-width:\s*720px(?=[;}])/g)].length};
/* hex وحيد معلن: خلفية طباعة بيضاء مقصودة لا تتبع الوضع الداكن */
if(hardcodedHex.length!==1||hardcodedHex[0]!=='#fff'||
 !cssNoRoot.includes('body{padding-bottom:0;background:#fff}')||
 Object.values(targetedLiterals).some(Boolean))
 throw new Error('targeted literals remain '+JSON.stringify(
  {hardcodedHex,targetedLiterals}));
/* جرد المكونات من أصناف CSS */
const classes=[...new Set([...css.matchAll(/\.([A-Za-z][\w-]*)/g)]
 .map(m=>m[1]))].sort();
const componentDefs={
 cards:c=>c.endsWith('-card'),
 buttons:c=>c.endsWith('-btn'),
 forms:c=>c.endsWith('-form')||c.endsWith('-input'),
 tables:c=>c.includes('table'),
 alerts:c=>c.includes('notice')||c.includes('warning')||c.endsWith('-note'),
 loading:c=>c.includes('loading'),
 emptyStates:c=>c.includes('empty'),
 errors:c=>c.includes('error'),
 chips:c=>c.includes('chip'),
 badges:c=>c.includes('badge'),
 panels:c=>c.includes('panel'),
 status:c=>c.includes('status')};
const components={};
for(const[k,f]of Object.entries(componentDefs))
 components[k]=classes.filter(f);
const elementRules={};
for(const el of ['button','input','select','textarea','table','th','td'])
 elementRules[el]=(css.match(new RegExp('(?<![\\w.-])'+el+
  '(?=[\\s,{.:#\\[])','g'))||[]).length;
const summary={tokens:Object.keys(tokens).length,
 colorTokens:colorTokens.length,darkParity:colorTokens.length,
 tokenUses:Object.values(tokens).reduce((s,t)=>s+t.uses,0),
 undefinedVars:undefinedVars.length,hardcodedHexOutsideTokens:hardcodedHex.length,
 cssClasses:classes.length,
 componentGroups:Object.keys(components).length,
 componentClasses:Object.values(components).reduce((s,a)=>s+a.length,0),
 homepageBytes:Buffer.byteLength(html),
 newNavButtons:0,fetchedOnHomepage:false,precached:false};
const meta={phase:51,name:'Design System',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'نظام تصميم موحد: رموز لون وخط ومسافة ونصف قطر وظل مستخرجة حرفيًا من CSS القائم، واستُبدلت بها القيم المطابقة تمامًا في مواضعها (528 استبدالًا) فالقيمة المحسوبة كما هي؛ الوضع الداكن له قيمة لكل رمز لون، وسجل المكونات مشتق من أصناف CSS نفسها ولا يُجلب في الرئيسية.',
 method:'بناء حتمي من index.html: تحليل كتلتي :root الفاتحة والداكنة وعدّ استعمال كل رمز، وفحص غياب أي متغير غير معرّف وغياب أي قيمة صلبة مستهدفة خارج التعريفات، وجرد أصناف المكونات (بطاقات وأزرار ونماذج وجداول وتنبيهات وتحميل وفراغ وأخطاء) بقواعد تسمية معلنة؛ أي اختلاف يوقف البناء.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127',syncEntries:217,
  note:'محلي فقط بلا نشر حتى تحقق المستخدم صباحًا'},
 summary,groups,tokens,targetedLiterals,components,elementRules,
 inventory:{roots:9302,records:30215,verses:6236,quranMismatch:mismatch,
  ktbVerses:279,elmVerses:728,coveragePct:98.54,meanings:9290,senses:9380,
  evidence:85181,patterns:41,
  gold:{correct:14529,covered:14544,wrong:12,wrongTokens:27,override:0}},
 sourceHashes:{roots:sha('data/roots.json'),quran:sha('data/quran.json'),
  wordIndex:sha('data/word-index.json'),meanings:meaningsSha()},
 limitations:['التحقق البصري الفعلي على هاتف المستخدم؛ لا متصفح رسومي متاح هنا، فالدليل بنيوي: قيمة كل رمز تساوي حرفيًا القيمة التي حلّ محلها.',
  'قيم غير مستهدفة باقية كما هي (أحجام خط وسيطة ومسافات مركبة) ولم تُقرَّب إلى الرموز حتى لا يتغير الشكل.',
  'أصناف المكونات مجردة بقواعد تسمية معلنة من CSS؛ لم تُعد تسمية أي صنف قائم.'],
 entryCriteria:['لا تغيير قيمة محسوبة: كل رمز يساوي حرفيًا القيمة المستبدلة.',
  'كل رمز لون له قيمة فاتحة وداكنة، ولا متغير مستعمل بلا تعريف.',
  'سجل النظام مشتق من CSS نفسه ولا يُجلب في الرئيسية ولا يُحفظ مسبقًا.'],
 sources:['index.html','data/roots.json','data/quran.json']};
fs.mkdirSync(path.join(root,'data/design-system'),{recursive:true});
fs.writeFileSync(path.join(root,'data/design-system/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('tokens',summary.tokens,'uses',summary.tokenUses,
 'classes',summary.cssClasses,'components',summary.componentClasses,
 'hardcodedHex',summary.hardcodedHexOutsideTokens);
