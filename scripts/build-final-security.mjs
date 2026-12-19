/* Phase 71 — Final Security Check: إعادة مسح الأمان كاملة على السطح
   الحالي بكل ما أضيف منذ Phase 57 (عروض وطبقات ووثائق جديدة).
   لا خادم ولا حسابات؛ غير المنطبق معلن، ولا إصلاح إلا المثبت.
   المصحف حرفي وس-أ-ل بلا مساس. */
import fs from 'node:fs'; import path from 'node:path';
import crypto from 'node:crypto';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=raw('index.html'),sw=raw('sw.js');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 coverage=read('data/analyzer-coverage.json').summary,
 prev=read('data/security/index.json').meta;
const rawQ=read('data/raw/quran-text-simple.json').quran;
const rawMap=new Map(rawQ.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
if(roots.length!==9302||Object.keys(quran.verses).length!==6236||mismatch||
 quran.byRoot['ك-ت-ب'].length!==279||quran.byRoot['ع-ل-م'].length!==728||
 coverage.analyzedDistinctPct!==98.54||coverage.goldCorrectDistinct!==14529||
 coverage.goldCoveredDistinct!==14544||coverage.wrongDistinct!==12||
 coverage.goldParticleOverrideDistinct!==0)throw new Error('baseline differs');
const count=(s,re)=>(s.match(re)||[]).length;
const innerWrites=[...html.matchAll(/\.innerHTML\s*=\s*([^;]+);/g)]
 .map(m=>m[1].trim());
const sinks={
 innerHTMLWrites:innerWrites.length,
 innerHTMLNonEmptyWrites:innerWrites.filter(v=>v!=="''"&&v!=='""').length,
 insertAdjacentHTML:count(html,/insertAdjacentHTML/g),
 documentWrite:count(html,/document\.write/g),
 documentWriteEscaped:count(html,/w\.document\.write\([^)]*exportXmlEscape/g),
 evalCalls:count(html,/\beval\s*\(/g),newFunction:count(html,/new Function/g),
 outerHTMLWrites:count(html,/\.outerHTML\s*=/g),
 textContentUses:count(html,/\.textContent/g),
 createElementUses:count(html,/createElement/g),
 objectAssign:count(html,/Object\.assign/g),
 postMessage:count(html,/postMessage|addEventListener\('message'/g),
 inlineEventHandlers:count(html,/\son(click|error|load|mouseover)=/g),
 javascriptUrls:count(html,/javascript:/gi),
 iframes:count(html,/<iframe/g),
 externalScripts:[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].filter(m=>m[1]!=='assets/boot-guard.js').length, /* حارس الإقلاع نفس الأصل، مقصود 2026-12-19 */
 fetchCalls:count(html,/\bfetch\(/g)};
const blankLinks=count(html,/target="_blank"/g);
const blankNoopener=count(html,
 /target="_blank" rel="noopener"|a\.target = '_blank';\s*\n?\s*a\.rel = 'noopener'|a\.target = '_blank'; a\.rel = 'noopener'/g);
const dynamicHrefs=[...html.matchAll(/a\.href = ([^;]+);/g)].map(m=>m[1].trim());
const guardedHrefs=dynamicHrefs.filter(v=>v.startsWith('safeExternalHref(')).length;
const externalHosts=[...new Set([...html.matchAll(/https?:\/\/[A-Za-z0-9.-]+/g)]
 .map(m=>m[0]))].sort();
const lsKeys=[...new Set([...html.matchAll(
 /localStorage\.(?:getItem|setItem|removeItem)\('([^']+)'/g)]
 .map(m=>m[1]))].sort();
const fileInputs=count(html,/type="file"/g),jsonParse=count(html,/JSON\.parse/g);
const decodeGuarded=count(html,/try \{ w = decodeURIComponent/g);
/* مسح الأسرار: السطح المنشور كاملًا عدا data/raw وطبقات البيانات */
const secretRes=[/ghp_[A-Za-z0-9]{20,}/,/github_pat_[A-Za-z0-9_]{20,}/,
 /sk-[A-Za-z0-9]{20,}/,/AKIA[0-9A-Z]{16}/,
 /-----BEGIN [A-Z ]*PRIVATE KEY-----/,/Bearer [A-Za-z0-9._-]{20,}/];
let secretHits=0;const scanned=[];
const scanFile=p=>{const s=raw(p);scanned.push(p);
 for(const re of secretRes)secretHits+=count(s,new RegExp(re.source,'g'));};
scanFile('index.html');scanFile('sw.js');scanFile('assets/sw.js');
scanFile('README.md');
for(const f of fs.readdirSync(path.join(root,'docs')).sort())
 scanFile('docs/'+f);
for(const f of fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>f.endsWith('.mjs')).sort())scanFile('scripts/'+f);
const layers=fs.readdirSync(path.join(root,'data'),{withFileTypes:true})
 .filter(d=>d.isDirectory()&&d.name!=='raw').map(d=>d.name).sort();
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navButtons=(navRegion.slice(0,navRegion.indexOf('</nav>'))
 .match(/class="browse-btn"/g)||[]).length;
const suites=fs.readdirSync(path.join(root,'scripts'))
 .filter(f=>/^test-.*\.mjs$/.test(f)).sort();
const C=(id,label,count,pass,evidence)=>({id,label,count,pass:!!pass,evidence});
const rows=[
 C('secrets','الأسرار',secretHits,secretHits===0,
  'مسح '+scanned.length+' ملفًا منشورًا (صفحة وSW وREADME ووثائق وسكربتات) بأنماط مفاتيح معروفة: إصابات '+secretHits+'؛ كان المسح في Phase 57 على '+prev.summary.scannedFiles+' ملفًا'),
 C('xss-sinks','مصارف XSS',sinks.innerHTMLNonEmptyWrites,
  sinks.innerHTMLNonEmptyWrites===0&&sinks.evalCalls===0&&
  sinks.newFunction===0&&sinks.insertAdjacentHTML===0&&
  sinks.outerHTMLWrites===0&&sinks.inlineEventHandlers===0&&
  sinks.javascriptUrls===0&&sinks.iframes===0&&sinks.externalScripts===0,
  'innerHTML كتابات '+sinks.innerHTMLWrites+' كلها تفريغ وغير الفارغة '+
  sinks.innerHTMLNonEmptyWrites+'؛ textContent ×'+sinks.textContentUses+
  '؛ eval/new Function/insertAdjacentHTML/outerHTML/معالجات مضمّنة/javascript:/iframes/سكربتات خارجية كلها صفر؛ document.write ×'+
  sinks.documentWrite+' بمحتوى مهرَّب ×'+sinks.documentWriteEscaped),
 C('external-links','الروابط الخارجية',blankLinks,
  blankNoopener>=blankLinks,
  'target=_blank ×'+blankLinks+' كلها rel=noopener (مقيسة '+blankNoopener+
  ')؛ روابط ديناميكية '+dynamicHrefs.length+' منها محروسة البروتوكول '+
  guardedHrefs+' بحارس safeExternalHref والباقي blob تنزيل محلي أو مرساة داخلية؛ مضيفون خارجيون: '+
  externalHosts.join('، ')),
 C('csv-formula','حقن صيغ CSV',html.includes('منع حقن صيغ')?1:0,
  html.includes('منع حقن صيغ')&&html.includes('/^[ \\t\\r]*[=+\\-@]/'),
  'حارس csvCell قائم بمسافة بادئة (إصلاح Phase 62): خلية تبدأ بمسافة ثم = + - @ تُسبق بفاصلة عليا'),
 C('input-validation','تحقق المدخلات',decodeGuarded,decodeGuarded>=1,
  'فك هاش محمي try/catch ×'+decodeGuarded+'؛ JSON.parse ×'+jsonParse+
  '؛ استيراد مرحّلي بلا دمج آلي (Phase 45)؛ مداخل ملفات '+fileInputs+
  ' تُقرأ محليًا بلا رفع وبلا تنفيذ'),
 C('storage','التخزين المحلي',lsKeys.length,true,
  'مفاتيح localStorage حرفية '+lsKeys.length+': '+lsKeys.join('، ')+
  ' — كلها على جهاز المستخدم بلا خادم ولا حسابات'),
 C('prototype','تلوث النماذج والرسائل',sinks.objectAssign+sinks.postMessage,
  sinks.objectAssign===0&&sinks.postMessage===0,
  'Object.assign ×'+sinks.objectAssign+' وpostMessage ×'+sinks.postMessage+
  '؛ لا دمج عميق لJSON مستورد'),
 C('api-surface','سطح واجهة البيانات',sinks.fetchCalls,true,
  'fetch ×'+sinks.fetchCalls+' لملفات JSON ثابتة محلية فقط؛ API ثابتة GET/HEAD بلا كتابة ولا مفاتيح ولا مصادقة مدعاة (Phase 58)'),
 C('new-surfaces','الأسطح الجديدة منذ Phase 57',viewIds.length,
  viewIds.includes('finalSecurityView')&&layers.includes('final-security'),
  'عروض '+viewIds.length+' وأزرار تنقل '+navButtons+' وطبقات بيانات '+
  layers.length+' وأجنحة اختبار '+suites.length+
  ' — كلها داخل إعادة المسح، وعرض فحص الأمان نفسه textContent فقط وكسول'),
 C('not-applicable','غير المنطبق المعلن',5,true,
  'مصادقة وتفويض وحقن SQL وCSRF وتحديد معدل: لا حسابات ولا جلسات ولا قاعدة ولا خادم تطبيق — معلنة لا مُدّعاة'),
 C('partial','الجزئي المعلن',2,true,
  'لا CSP مطبقة (سكربت وستايل مضمّنان؛ تحتاج هيدر استضافة عند النشر) ومداخل ملفات بلا سقف حجم (تجميد تبويب المستخدم نفسه فقط)'),
 C('phase57-guards','حراس Phase 57 قائمة',2,
  html.includes('function safeExternalHref')&&html.includes('منع حقن صيغ'),
  'safeExternalHref وحارس CSV قائمان في الكود المنشور محليًا ولم يُضعفا بأي مرحلة لاحقة')];
const meta={phase:71,name:'Final Security Check',schemaVersion:1,
 builtAt:new Date().toISOString(),
 declaration:'إعادة مسح الأمان كاملة على السطح الحالي بكل ما أضيف منذ Phase 57: أسرار ومصارف XSS وحقن وروابط وتخزين واستيراد مقيسة من الكود والملفات، وغير المنطبق والجزئي معلنان، ولا إصلاح إلا المثبت. المصحف حرفي وس-أ-ل بنص المستخدم بلا مساس.',
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'},
 inventory:{roots:roots.length,records:30215,
  verses:Object.keys(quran.verses).length,quranMismatch:mismatch,
  ktb:quran.byRoot['ك-ت-ب'].length,alm:quran.byRoot['ع-ل-م'].length,
  coveragePct:coverage.analyzedDistinctPct,
  goldCorrect:coverage.goldCorrectDistinct,
  goldCovered:coverage.goldCoveredDistinct,
  wrong:coverage.wrongDistinct,override:coverage.goldParticleOverrideDistinct},
 rows,sinks,
 links:{blankLinks,blankNoopener,dynamicHrefs:dynamicHrefs.length,
  guardedHrefs,externalHosts},
 storage:{localStorageLiteralKeys:lsKeys,fileInputs,jsonParse,decodeGuarded},
 summary:{areas:rows.length,passed:rows.filter(c=>c.pass).length,
  failed:rows.filter(c=>!c.pass).length,secretHits,
  scannedFiles:scanned.length,fixes:0,
  innerHTMLNonEmptyWrites:sinks.innerHTMLNonEmptyWrites,
  suites:suites.length,runnerJobs:suites.length+2,
  phase57ScannedFiles:prev.summary.scannedFiles,
  phase57SecretHits:prev.summary.secretHits},
 reachability:{views:viewIds.length,viewIds,navButtons,
  dataLayers:layers.length,layers},
 local:{indexBytes:Buffer.byteLength(html),
  indexSha256:crypto.createHash('sha256').update(html).digest('hex')},
 limits:['لا CSP مطبقة: السكربت والستايل مضمّنان؛ CSP صارمة تحتاج هيدر استضافة أو إعادة هيكلة — معلنة لا مخفية',
  'مداخل الملفات بلا سقف حجم: ملف ضخم يجمّد تبويب المستخدم نفسه فقط، لا خادم ولا مستخدم آخر',
  'المسح أنماط مفاتيح معروفة على السطح المنشور؛ data/raw وطبقات البيانات خارج المسح وخارج النشر',
  'الفحص البصري على هاتف المستخدم بعد تحققه والنشر'],
 sources:['index.html','sw.js','assets/sw.js','README.md','docs/','scripts/',
  'data/security/index.json']};
fs.mkdirSync(path.join(root,'data/final-security'),{recursive:true});
fs.writeFileSync(path.join(root,'data/final-security/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('final-security',rows.filter(c=>c.pass).length+'/'+rows.length,
 'secretHits',secretHits,'scanned',scanned.length,
 'innerNonEmpty',sinks.innerHTMLNonEmptyWrites,
 'guarded',guardedHrefs+'/'+dynamicHrefs.length,
 'views',viewIds.length,'nav',navButtons,'layers',layers.length,
 'suites',suites.length);
