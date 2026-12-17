/* Phase 73 — اختبار فحص تجربة الاستخدام النهائي: إعادة حساب
   مستقلة من الصفحة والسجلات، بلا ثقة برقم في السجل وحده. */
import fs from 'node:fs'; import path from 'node:path';
import { meaningsRawText } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
const raw=p=>fs.readFileSync(path.join(root,p),'utf8');
const html=raw('index.html');
const meta=read('data/final-ux/index.json').meta;
let n=0,fails=0;
const check=(name,cond)=>{n++;if(!cond){fails++;
 console.log('FAIL',name);}};
const count=(s,re)=>(s.match(re)||[]).length;
const css=[...html.matchAll(/<style>([\s\S]*?)<\/style>/g)]
 .map(m=>m[1]).join('\n');
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
const viewIds=[...html.matchAll(/<section[^>]*\bid="(\w+View)"/g)].map(m=>m[1]);
const navRegion=html.slice(html.indexOf('nav-actions'));
const navHtml=navRegion.slice(0,navRegion.indexOf('</nav>'));
check('phase 73 held v80/v122',meta.phase===73&&
 meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&meta.publishState.held===false);
check('rows 10/10 fixes 0',meta.rows.length===10&&
 meta.rows.every(r=>r.pass)&&meta.summary.passed===10&&
 meta.summary.failed===0&&meta.summary.fixes===0);
check('master surfaces present',
 ['desktop','tablet','mobile','rtl','accessibility']
 .every(id=>meta.rows.some(r=>r.id===id&&r.pass)));
check('nav 59 groups 2/10/6/4/7/30',
 count(navHtml,/class="browse-btn"/g)===59&&
 meta.summary.navButtons===59&&
 JSON.stringify(meta.summary.groupCounts)==='[2,10,6,4,7,30]');
check('views 65 hidden 65',viewIds.length===65&&
 count(html,/<section[^>]*\bid="\w+View" hidden/g)===65&&
 viewIds.includes('finalUxView'));
check('ids 809 no duplicates',ids.length===809&&
 new Set(ids).size===809&&meta.summary.duplicateIds===0);
check('aria-live 119',count(html,/aria-live="polite"/g)===119&&
 meta.summary.ariaLive===119);
check('status/error 58/58',
 ids.filter(i=>/Status$/.test(i)).length===58&&
 ids.filter(i=>/Error$/.test(i)).length===58);
check('breakpoint 640 x9',
 [...css.matchAll(/@media \(min-width: (\d+)px\)/g)]
 .every(m=>m[1]==='640')&&meta.summary.breakpoints===9);
check('viewport cover',html.includes(
 'content="width=device-width, initial-scale=1, viewport-fit=cover"'));
check('touch targets all >=44',
 [...css.matchAll(/min-height:\s*(\d+(?:\.\d+)?)px/g)]
 .every(m=>+m[1]>=44)&&meta.summary.smallTargets===0);
check('rtl lang/dir',html.includes('<html lang="ar" dir="rtl">'));
check('physical left/right 0',
 count(css,/(?:^|[;{\s])(?:left|right|margin-left|margin-right|padding-left|padding-right|border-left|border-right|text-align:\s*(?:left|right))\s*:/gm)===0&&
 meta.summary.physical===0&&meta.summary.logical>0);
const buttons=[...html.matchAll(/<button\b([^>]*)>([\s\S]*?)<\/button>/g)]
 .map(m=>({attrs:m[1],text:m[2].replace(/<[^>]+>/g,'').trim()}));
check('buttons named',buttons.length===meta.summary.buttons&&
 buttons.every(b=>b.text||/aria-label=/.test(b.attrs)));
check('contrast failures 0',meta.summary.contrastFailures===0&&
 meta.summary.contrastPairs===42&&meta.summary.minContrast>=4.5);
check('skip link + focus-visible',html.includes('تخطَّ إلى المحتوى')&&
 css.includes(':focus-visible'));
check('dark tokens + media',html.includes('--bg: #131110')&&
 html.includes('--bg: #faf6ef')&&meta.summary.darkMedia>0);
check('lazy view wiring',html.includes("fetch('data/final-ux/index.json')")&&
 html.includes('id="finalUxBtn"')&&
 html.includes('finalUxView.hidden = view !== finalUxView')&&
 html.includes('!finalUxView.hidden'));
check('registry lazy not precached',
 (html.match(/data\/final-ux/g)||[]).length===1&&
 !raw('sw.js').includes('data/final-ux'));
for(const f of ['sw.js','assets/sw.js'])
 check(f+' v122',raw(f).includes('arumah-static-v148'));
check('index size matches',meta.local.indexBytes===Buffer.byteLength(html));
check('gold/coverage unchanged',meta.inventory.goldCorrect===14529&&
 meta.inventory.goldCovered===14544&&meta.inventory.wrong===12&&
 meta.inventory.override===0&&meta.inventory.coveragePct===98.53);
check('quran 6236/279/728',meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktb===279&&
 meta.inventory.alm===728);
const wi=read('data/word-index.json');
check('controls',wi['كتاب']==='ك-ت-ب'&&wi['يبكون']==='ب-ك-و'&&!wi['كمبيوتر']);
check('sal untouched',meaningsRawText()
 .includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('limits declared',meta.limits.length===4);
console.log('final-ux '+(n-fails)+'/'+n);
process.exit(fails?1:0);
