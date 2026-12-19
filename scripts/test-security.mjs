/* Phase 57 test: security audit recomputed + guards exercised. */
import fs from 'node:fs'; import path from 'node:path';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
let passed=0,total=0;const check=(n,c)=>{total++;if(c)passed++;
 else console.log('FAIL',n);};
const meta=read('data/security/index.json').meta;
const html=raw('index.html');
check('phase57',meta.phase===57&&meta.name==='Security');
check('areas 14 honest',meta.areas.length===14&&
 meta.summary.notApplicable===5&&meta.summary.partial===2&&
 meta.summary.present===7);
check('master prompt ten covered',['authentication','authorization',
 'input-validation','sql-injection','xss','csrf','api-security',
 'file-upload','secrets','rate-limiting'].every(id=>
 meta.areas.some(a=>a.id===id)));
const writes=[...html.matchAll(/\.innerHTML\s*=\s*([^;]+);/g)].map(m=>m[1].trim());
check('innerHTML clear only recomputed',writes.length===meta.sinks.innerHTMLWrites&&
 writes.every(v=>v==="''")&&meta.sinks.innerHTMLNonEmptyWrites===0);
check('no eval/function/postmessage',!/\beval\s*\(/.test(html)&&
 !/new Function/.test(html)&&!/postMessage/.test(html)&&
 !/insertAdjacentHTML/.test(html)&&!/javascript:/i.test(html));
check('document.write single escaped',(html.match(/document\.write/g)||[]).length===1&&
 html.includes('exportXmlEscape(exportTxt('));
/* exercise guards extracted from shipped code */
const extract=name=>{const i=html.indexOf('function '+name);
 const j=html.indexOf('\n        }',i);return html.slice(i,j+10);};
const safeExternalHref=eval('('+extract('safeExternalHref').replace('function safeExternalHref','function')+')');
check('href https kept',safeExternalHref('https://example.com/x')==='https://example.com/x');
check('href http kept',safeExternalHref('http://arabiclexicon.hawramani.com/')===
 'http://arabiclexicon.hawramani.com/');
check('href javascript blocked',safeExternalHref('javascript:alert(1)')==='#');
check('href data blocked',safeExternalHref('data:text/html,<script>')==='#');
check('href empty/null blocked',safeExternalHref('')==='#'&&safeExternalHref(null)==='#');
check('href whitespace trick blocked',safeExternalHref('  javascript:alert(1)')==='#');
const csvCell=eval('('+extract('csvCell').replace('function csvCell','function')+')');
check('csv formula blocked',csvCell('=2+2')==="'=2+2"&&csvCell('@SUM(A1)')==="'@SUM(A1)"&&
 csvCell('-1+1')==="' -1+1".replace(' ','')&&csvCell('+1')==="'+1");
check('csv arabic untouched',csvCell('كتاب')==='كتاب');
check('csv quoting kept',csvCell('a,"b"')==='"a,""b"""');
check('csv null empty',csvCell(null)==='');
check('guarded hrefs nine',meta.links.guardedHrefs===9&&
 (html.match(/safeExternalHref\(/g)||[]).length===10);
check('blank noopener',meta.links.blankLinks>=1&&
 !/target="_blank"(?! rel="noopener")/.test(html));
check('secrets zero',meta.summary.secretHits===0&&meta.markers.noSecrets);
check('external hosts declared',!meta.links.externalHosts.includes('https://fonts.googleapis.com')&&
 meta.links.externalHosts.every(h=>h.startsWith('http')));
check('markers all true',Object.values(meta.markers).every(Boolean));
check('held v80/v108',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false);
check('sw v108 both',['sw.js','assets/sw.js'].every(f=>{
 const s=raw(f);return s.includes('arumah-static-v155')&&!s.includes('data/security');}));
check('registry not fetched',!html.includes('data/security'));
check('gold unchanged',meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.coveragePct===98.54);
const quran=read('data/quran.json');
check('quran 6236/279/728',Object.keys(quran.verses).length===6236&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
console.log('test-security',passed+'/'+total);
process.exit(passed===total?0:1);
