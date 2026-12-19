/* Phase 62 test: adversarial cases recomputed independently. */
import fs from 'node:fs'; import path from 'node:path';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const size=p=>fs.statSync(path.join(root,p)).size;
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/adversarial/index.json').meta;
const html=raw('index.html');
check('phase62',meta.phase===62&&meta.name==='Adversarial Testing');
check('held state',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead===
 '7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
check('inventory',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728&&meta.inventory.coveragePct===98.54&&
 meta.inventory.goldCorrect===14529&&meta.inventory.goldCovered===14544);
const ids=['ambiguous-roots','unknown-words','false-assumptions',
 'conflicting-sources','generated-forms','similar-roots',
 'similar-spellings','malformed-input','injection',
 'huge-empty-unicode','fabricated-claims','import-attacks'];
check('twelve categories',meta.categories.length===12&&
 ids.every((id,i)=>meta.categories[i].id===id));
check('category counts sum',meta.categories.reduce((s,c)=>s+c.count,0)===
 meta.summary.cases&&meta.cases.length===meta.summary.cases&&
 meta.summary.passed+meta.summary.failed===meta.summary.cases);
check('all cases pass measured',meta.summary.failed===0&&
 meta.cases.every(c=>c.pass&&c.input!==undefined&&c.expected&&
  c.measured&&c.source));
check('category pass counts',meta.categories.every(c=>
 c.passed===meta.cases.filter(x=>x.category===c.id&&x.pass).length&&
 c.failed===0));
/* إعادة حساب مستقلة */
const wi=read('data/word-index.json'),roots=read('data/roots.json'),
 quran=read('data/quran.json');
const rootSet=new Set(roots.map(r=>r.letters.join('-')));
check('unknown absent recomputed',
 ['كمبيوتر','زززز','تلفزيون','إنترنت'].every(w=>!wi[w]));
check('controls',wi['كتاب']==='ك-ت-ب'&&wi['يبكون']==='ب-ك-و'&&
 quran.byRoot['ك-ت-ب'].length===279&&
 quran.byRoot['ع-ل-م'].length===728&&!quran.verses['999:999']&&
 !rootSet.has('ز-ز-ز-ز'));
const diac=new Map();
for(const f of fs.readdirSync(path.join(root,'data/diacritization')))
 if(f.endsWith('.json')&&f!=='index.json')
  for(const[k,v]of Object.entries(read('data/diacritization/'+f).records))
   diac.set(k,v);
check('ambiguous candidates recomputed',meta.cases
 .filter(c=>c.category==='ambiguous-roots'&&!c.id.includes(':lemma:'))
 .every(c=>diac.get(c.input).candidates.length>=4));
check('similar spellings recomputed',meta.cases
 .filter(c=>c.category==='similar-spellings')
 .every(c=>diac.get(c.input).candidates.length>=2));
check('similar roots recomputed',meta.cases
 .filter(c=>c.category==='similar-roots').every(c=>{
  const[a,b]=c.input.split(' × ');
  return a!==b&&rootSet.has(a)&&rootSet.has(b)&&
   a.split('-').sort().join('-')===b.split('-').sort().join('-');}));
const conflict=read('data/conflict/index.json').meta;
check('conflicts unresolved recomputed',
 conflict.summary.total===234&&conflict.summary.resolved===190&&conflict.summary.unresolved===44&&
 conflict.conflicts.every(c=>c.reviewStatus!=='disputed'&&(c.reviewStatus==='documented-dispute'?c.resolution===null:!!c.resolution)&&
  c.sourceA.text&&c.sourceB.text));
const forms=[];
for(const f of fs.readdirSync(path.join(root,'data/lexical/forms')))
 if(f.endsWith('.json'))forms.push(...read('data/lexical/forms/'+f).records);
check('generated not attested recomputed',forms.every(f=>
 f.attestation==='quran-corpus'||f.attestation==='word-index-only')&&
 html.includes('مولّدة — غير مثبتة')&&
 read('data/derivation/index.json').meta.generatedFormsIncluded===false);
check('unknown forms rootless recomputed',
 forms.filter(f=>f.lexicalClass==='unknown').every(f=>!f.root));
const extract=name=>{const i=html.indexOf('function '+name);
 const j=html.indexOf('\n        }',i);return html.slice(i,j+10);};
const safeExternalHref=eval('('+extract('safeExternalHref')
 .replace('function safeExternalHref','function')+')');
const csvCell=eval('('+extract('csvCell')
 .replace('function csvCell','function')+')');
check('href guards exercised',
 safeExternalHref('javascript:alert(1)')==='#'&&
 safeExternalHref('  javascript:alert(1)')==='#'&&
 safeExternalHref('data:text/html,x')==='#'&&
 safeExternalHref('//evil.example')==='#'&&
 safeExternalHref('https://example.com/x')==='https://example.com/x');
check('csv guards exercised incl leading space fix',
 csvCell('=2+2')==="'=2+2"&&csvCell(' =2+2')==="' =2+2"&&
 csvCell('\t=2+2')==="'\t=2+2"&&csvCell('@SUM(A1)')==="'@SUM(A1)"&&
 csvCell('كتاب')==='كتاب'&&csvCell(null)==='');
const writes=[...html.matchAll(/\.innerHTML\s*=\s*([^;]+);/g)]
 .map(m=>m[1].trim());
check('innerHTML clear only, no eval',writes.every(v=>v==="''")&&
 !/\beval\s*\(/.test(html)&&!/new Function/.test(html));
check('malformed+unicode absent recomputed',
 ['','   ','---','ك-ت','12345','📚كتاب','ك\u200Bتاب',
  'ك'.repeat(10000)].every(w=>!wi[w]&&!rootSet.has(w)));
const antiHall=read('data/anti-hallucination/index.json').meta;
check('fabricated blocked recomputed',
 antiHall.claimCases.filter(c=>c.expected==='blocked').length===10&&
 html.includes(antiHall.unknownLabel));
const importMeta=read('data/import/index.json').meta;
check('import attacks staging only recomputed',
 importMeta.cases.length===10&&
 importMeta.summary.autoMerge===false&&
 importMeta.summary.networkFetch===false&&
 importMeta.summary.stagingCap===500&&
 html.includes('slice(0, importMeta.summary.stagingCap)'));
check('defect documented',meta.defects.length===1&&
 meta.defects[0].id==='csv-leading-space-formula'&&
 meta.cases.some(c=>c.id==='injection:csv-space-eq'&&c.pass));
check('limitations/entry criteria',meta.limitations.length>=4&&
 meta.entryCriteria.length>=3);
check('ui lazy view',html.includes('id="adversarialView"')&&
 html.includes('id="adversarialBtn"')&&
 html.includes("fetch('data/adversarial/index.json')")&&
 html.includes('اختبارات عدائية'));
check('view wiring',html.includes(
 'adversarialView.hidden = view !== adversarialView')&&
 html.includes('!adversarialView.hidden'));
for(const f of['sw.js','assets/sw.js']){
 const sw=raw(f);
 check(f+' v122 no precache',sw.includes('arumah-static-v155')&&
  !/PRECACHE_URLS[\s\S]*?data\/adversarial/.test(sw));}
check('summary exact',meta.summary.homepageBytes===size('index.html')&&
 meta.summary.navButtons===
 (html.match(/class="browse-btn"/g)||[]).length&&
 meta.summary.views===(html.match(/class="corpus-view"/g)||[]).length&&
 meta.summary.fetchedOnHomepage===false&&meta.summary.precached===false);
check('sources exist',meta.sources.every(s=>
 fs.existsSync(path.join(root,s))));
console.log(`adversarial: ${passed}/${total}`);
process.exit(passed===total?0:1);
