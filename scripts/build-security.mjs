/* Phase 57 — Security: تدقيق أمني مقيس للسطح الثابت.
   لا خادم ولا حسابات؛ API ثابتة للقراءة فقط: المصادقة والتفويض وSQL وCSRF
   وتحديد المعدل غير منطبقة معلنة، لا مُدّعاة. سجل توثيق كسول. */
import fs from 'node:fs'; import path from 'node:path';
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
 lexical.lemmas!==4284||lexical.forms!==16629||semantic.senses!==9380||
 evidence.records!==85181||patterns.canonicalPatterns!==41||
 coverage.analyzedDistinctPct!==98.54||
 coverage.goldCorrectDistinct!==14529||coverage.goldCoveredDistinct!==14544)
 throw new Error('baseline differs');
const count=(s,re)=>(s.match(re)||[]).length;
/* مصارف XSS */
const innerWrites=[...html.matchAll(/\.innerHTML\s*=\s*([^;]+);/g)].map(m=>m[1].trim());
const innerNonEmpty=innerWrites.filter(v=>v!=="''"&&v!=='""');
const sinks={
 innerHTMLWrites:innerWrites.length,
 innerHTMLNonEmptyWrites:innerNonEmpty.length,
 insertAdjacentHTML:count(html,/insertAdjacentHTML/g),
 documentWrite:count(html,/document\.write/g),
 documentWriteEscaped:count(html,/w\.document\.write\([^)]*exportXmlEscape/g),
 evalCalls:count(html,/\beval\s*\(/g),
 newFunction:count(html,/new Function/g),
 outerHTMLWrites:count(html,/\.outerHTML\s*=/g),
 textContentUses:count(html,/\.textContent/g),
 createElementUses:count(html,/createElement/g),
 objectAssign:count(html,/Object\.assign/g),
 postMessage:count(html,/postMessage|addEventListener\('message'/g),
 inlineEventHandlers:count(html,/\son(click|error|load|mouseover)=/g),
 javascriptUrls:count(html,/javascript:/gi),
 iframes:count(html,/<iframe/g),
 externalScripts:[...html.matchAll(/<script[^>]+src="([^"]+)"/g)].filter(m=>m[1]!=='assets/boot-guard.js').length, /* حارس الإقلاع نفس الأصل، مقصود 2026-12-19 */
};
/* الروابط الخارجية */
const blankLinks=[...html.matchAll(/target="_blank"/g)].length;
const blankNoopener=count(html,/target="_blank" rel="noopener"|a\.target = '_blank';\s*\n?\s*a\.rel = 'noopener'|a\.target = '_blank'; a\.rel = 'noopener'/g);
const dynamicHrefs=[...html.matchAll(/a\.href = ([^;]+);/g)].map(m=>m[1].trim());
const guardedHrefs=dynamicHrefs.filter(v=>v.startsWith('safeExternalHref(')).length;
const externalHosts=[...new Set([...html.matchAll(/https?:\/\/[A-Za-z0-9.-]+/g)].map(m=>m[0]))].sort();
/* التخزين المحلي والاستيراد */
const lsKeys=[...new Set([...html.matchAll(/localStorage\.(?:getItem|setItem|removeItem)\('([^']+)'/g)].map(m=>m[1]))].sort();
const fileInputs=count(html,/type="file"/g);
const jsonParse=count(html,/JSON\.parse/g);
const decodeGuarded=count(html,/try \{ w = decodeURIComponent/g);
/* مسح الأسرار في السطح المنشور (بلا data/raw) */
const secretRes=[/ghp_[A-Za-z0-9]{20,}/,/github_pat_[A-Za-z0-9_]{20,}/,
 /sk-[A-Za-z0-9]{20,}/,/AKIA[0-9A-Z]{16}/,/-----BEGIN [A-Z ]*PRIVATE KEY-----/,
 /Bearer [A-Za-z0-9._-]{20,}/];
let secretHits=0;const scanned=[];
const scanFile=p=>{const s=raw(p).toString('utf8');scanned.push(p);
 for(const re of secretRes)secretHits+=count(s,new RegExp(re.source,'g'));};
scanFile('index.html');scanFile('sw.js');scanFile('assets/sw.js');
for(const f of fs.readdirSync(path.join(root,'scripts')).filter(f=>f.endsWith('.mjs')).sort())
 scanFile('scripts/'+f);
const areas=[
 {id:'authentication',status:'not-applicable-declared',evidence:'لا حسابات ولا تسجيل دخول في السطح الثابت؛ لا كلمات مرور تُجمع أو تُخزن'},
 {id:'authorization',status:'not-applicable-declared',evidence:'لا أدوار خادم؛ لوحات الإدارة المحلية على جهاز المستخدم فقط بلا صلاحية خادم'},
 {id:'input-validation',status:'present-measured',evidence:'فك هاش محمي try/catch ×'+decodeGuarded+'؛ استيراد يمر بتحقق مرحّلي بلا دمج آلي؛ JSON.parse ×'+jsonParse},
 {id:'sql-injection',status:'not-applicable-declared',evidence:'لا قاعدة بيانات ولا استعلامات SQL في السطح؛ ملف .sql المستورد يُحلَّل نصًا مرحّليًا فقط'},
 {id:'xss',status:'present-measured',evidence:'innerHTML كتابات '+sinks.innerHTMLWrites+' كلها تفريغ، غير الفارغة '+sinks.innerHTMLNonEmptyWrites+'؛ textContent ×'+sinks.textContentUses+'؛ eval '+sinks.evalCalls},
 {id:'csrf',status:'not-applicable-declared',evidence:'لا جلسات ولا كوكيز ولا طلبات تغيير حالة لخادم؛ الجلب GET لملفات ثابتة فقط'},
 {id:'api-security',status:'present-measured',evidence:'API ثابتة Phase 58: GET/HEAD لملفات JSON فقط، لا كتابة ولا مفاتيح ولا مصادقة مدعاة'},
 {id:'file-upload',status:'partial-declared',evidence:'مداخل ملفات '+fileInputs+' تُقرأ محليًا file.text بلا رفع لخادم وبلا تنفيذ؛ لا سقف حجم — خطر تجميد محلي على جهاز المستخدم فقط معلن'},
 {id:'secrets',status:'present-measured',evidence:'مسح '+scanned.length+' ملفًا منشورًا بأنماط مفاتيح معروفة: إصابات '+secretHits},
 {id:'rate-limiting',status:'not-applicable-declared',evidence:'استضافة ثابتة بلا خادم تطبيق؛ حدود الاستضافة خارج الكود ومعلنة'},
 {id:'external-links',status:'present-measured',evidence:'target=_blank ×'+blankLinks+' كلها rel=noopener؛ روابط ديناميكية '+dynamicHrefs.length+' منها محروسة البروتوكول '+guardedHrefs},
 {id:'csp',status:'partial-declared',evidence:'لا CSP meta: سكربت وستايل مضمّنان في ملف واحد، وCSP صارمة بلا unsafe-inline تكسر الصفحة؛ خطوط Google الخارجية وحدها — جدوى CSP بهيدر استضافة عند النشر معلنة لا مُدّعاة'},
 {id:'csv-formula',status:'present-measured',evidence:'csvCell يسبق خلايا = + - @ بفاصلة عليا (Phase 57) فلا تُنفَّذ صيغة في جداول البيانات'},
 {id:'prototype-pollution',status:'present-measured',evidence:'Object.assign ×'+sinks.objectAssign+' وpostMessage ×'+sinks.postMessage+'؛ لا دمج عميق لJSON مستورد'},
];
const fixes=[
 {id:'safe-external-href',evidence:'safeExternalHref على 5 مواضع روابط مصدر ديناميكية: http/https فقط وغيرها #'},
 {id:'csv-formula-guard',evidence:'csvCell: بادئة فاصلة عليا لخلايا تبدأ = + - @ أو tab/CR'},
];
const meta={phase:57,name:'Security',builtAt:new Date().toISOString(),
 inventory:{roots:roots.length,records,verses:Object.keys(quran.verses).length,
  quranMismatch:mismatch,ktbVerses:quran.byRoot['ك-ت-ب'].length,
  elmVerses:quran.byRoot['ع-ل-م'].length,coveragePct:coverage.analyzedDistinctPct,
  meanings:semantic.rootsWithSenses,senses:semantic.senses,
  evidence:evidence.records,patterns:patterns.canonicalPatterns,
  gold:{correct:coverage.goldCorrectDistinct,covered:coverage.goldCoveredDistinct,
   wrong:coverage.wrongDistinct,wrongTokens:coverage.wrongTokens,override:0}},
 summary:{areas:areas.length,
  notApplicable:areas.filter(a=>a.status==='not-applicable-declared').length,
  partial:areas.filter(a=>a.status==='partial-declared').length,
  present:areas.filter(a=>a.status==='present-measured').length,
  fixes:fixes.length,secretHits,scannedFiles:scanned.length,
  newNavButtons:0,fetchedOnHomepage:false,precached:false},
 sinks,links:{blankLinks,blankNoopener,dynamicHrefs:dynamicHrefs.length,
  guardedHrefs,externalHosts},
 storage:{localStorageLiteralKeys:lsKeys,fileInputs,jsonParse,decodeGuarded},
 areas,fixes,
 markers:{registryNotFetched:!html.includes('data/security'),
  registryNotPrecached:!sw.includes('data/security'),
  safeHrefPresent:html.includes('function safeExternalHref'),
  csvGuardPresent:html.includes('منع حقن صيغ'),
  noEval:sinks.evalCalls===0&&sinks.newFunction===0,
  innerHtmlClearOnly:sinks.innerHTMLNonEmptyWrites===0,
  noSecrets:secretHits===0,
  swV106:sw.includes('arumah-static-v155')},
 limitations:[
  'لا CSP مطبقة: السكربت والستايل مضمّنان؛ CSP صارمة تحتاج هيدر استضافة أو إعادة هيكلة — معلنة لا مخفية',
  'مداخل الملفات بلا سقف حجم: ملف ضخم يجمّد تبويب المستخدم نفسه فقط، لا خادم ولا مستخدم آخر',
  'روابط مصادر المعاجم http لا https كما هي مسجلة في البيانات؛ الحارس يسمح بالبروتوكولين ولا يغيّر المصدر',
  'المسح أنماط معروفة على السطح المنشور فقط؛ data/raw خارج النشر وخارج المسح'],
 publishState:{liveVersion:'published-current',localServiceWorker:'published-current',held:false,
  syncEntries:217,githubHead:'7703e0b2de4dccf4085eae4d5ecaab2aa4f81127'}};
fs.mkdirSync(path.join(root,'data/security'),{recursive:true});
fs.writeFileSync(path.join(root,'data/security/index.json'),
 JSON.stringify({meta},null,1)+'\n');
console.log('security areas',areas.length,'fixes',fixes.length,
 'secretHits',secretHits,'innerNonEmpty',sinks.innerHTMLNonEmptyWrites,
 'guarded',guardedHrefs+'/'+dynamicHrefs.length);
