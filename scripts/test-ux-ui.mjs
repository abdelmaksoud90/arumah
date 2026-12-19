/* Phase 50 test: UX/UI structure recomputed independently from
   index.html — nav groups/buttons, views, states, CSS guards,
   controls, held local. No logic or data change. */
import fs from 'node:fs'; import path from 'node:path';
import { loadMeaningsData } from './lib-meanings.mjs';
const root=path.resolve(path.dirname(new URL(import.meta.url).pathname),'..');
const read=p=>JSON.parse(fs.readFileSync(path.join(root,p),'utf8'));
let passed=0,total=0;const lines=[];
const check=(n,c)=>{total++;if(c)passed++;lines.push((c?'PASS ':'FAIL ')+n);};
const meta=read('data/ux-ui/index.json').meta;
const html=fs.readFileSync(path.join(root,'index.html'),'utf8');
const roots=read('data/roots.json'),quran=read('data/quran.json'),
 raw=read('data/raw/quran-text-simple.json').quran,
 wordIndex=read('data/word-index.json'),
 meaningsArr=loadMeaningsData().meanings;
check('meta phase50',meta.phase===50&&meta.name==='UX/UI');
check('held v80/v99',meta.publishState.liveVersion==='published-current'&&
 meta.publishState.localServiceWorker==='published-current'&&
 meta.publishState.held===false&&meta.publishState.syncEntries===217&&
 meta.publishState.githubHead===
 '7703e0b2de4dccf4085eae4d5ecaab2aa4f81127');
/* إعادة حساب التنقل مستقلًا */
const navStart=html.indexOf('<nav class="browse-link-wrap'),
 navHtml=html.slice(navStart,html.indexOf('install-wrap',navStart));
const groups=[];let cur=null;
for(const m of navHtml.matchAll(
 /<h2 class="nav-group-title">([^<]+)<\/h2>|<button type="button" class="browse-btn" id="([^"]+)">([\s\S]*?)<\/button>/g)){
 if(m[1]){cur={title:m[1].trim(),buttons:[]};groups.push(cur);}
 else cur.buttons.push({id:m[2],
  label:m[3].replace(/<svg[\s\S]*?<\/svg>/g,'').replace(/<[^>]+>/g,'')
   .replace(/\s+/g,' ').trim()});}
check('nav groups recomputed exact',
 JSON.stringify(groups)===JSON.stringify(meta.navGroups));
check('six group titles exact',JSON.stringify(groups.map(g=>g.title))===
 JSON.stringify(['البحث والاستكشاف','النصوص والتحليل','البحث المتخصص',
 'البحث العلمي','أدوات متقدمة — للباحث والمطوّر','الجودة والبيانات','الإدارة والأدوات']));
check('group sizes 2/10/6/4/0/7/30',
 JSON.stringify(groups.map(g=>g.buttons.length))==='[2,10,6,4,0,7,30]');
const flat=groups.flatMap(g=>g.buttons.map(b=>b.id));
check('59 nav buttons once each',flat.length===59&&new Set(flat).size===59);
check('every nav button labelled',
 groups.every(g=>g.buttons.every(b=>b.label.length>0)));
check('every nav button has handler reference',flat.every(id=>
 (html.split(id).length-1)>=3&&
 new RegExp("getElementById\\('"+id+"'\\)|\\b"+id+"\\.addEventListener|"+
  "querySelector\\('#"+id+"'\\)").test(html)||
 (html.split(id).length-1)>=4));
check('nav container aria',html.includes(
 '<nav class="browse-link-wrap nav-actions" aria-label="أقسام أرومة">'));
check('internal hidden from clients',html.includes('.nav-dev,.owner-only{display:none!important}')&&html.includes('footer-link owner-only')&&!html.includes("q.get('owner')")&&html.includes('ownerLockBtn')&&html.includes('n>=7')&&html.includes('arumah-owner'));
/* التحقق المستقل 2026-12-19: درجة اكتمال الجذر (قواعد الحساب
   ومسارات الملفات) كانت ظاهرة للزائر العادي في صفحة الجذر،
   وقسم الحديث والنقوش كان بيعلق — الرئيسية ظاهرة تحته وبلا
   رجوع، وshowOnly ما تعرفوش ففضل مع التحقق في وقت واحد. */
check('root completeness owner only',
 html.includes('<div class="profile-section owner-only" id="rootCompletenessSection">')&&
 html.includes('body.owner-mode .profile-section.owner-only{display:block!important}')&&
 !html.includes('<div class="profile-section" id="rootCompletenessSection">'));
check('hadith view in showOnly and has back button',
 html.includes("var dynView = document.getElementById('hadithInscriptionView');")&&
 html.includes('if (dynView && view !== dynView) dynView.hidden = true;')&&
 html.includes("hiBack.id='hadithBackBtn'")&&
 html.includes("var h=document.querySelector('.hero');if(h)h.hidden=true;"));
check('install button separate hidden',
 /<button type="button" class="install-btn" id="installBtn" hidden>/.test(html)&&
 !flat.includes('installBtn'));
/* العروض والمعرّفات */
const views=[];
for(const m of html.matchAll(/<section[^>]*\bid="(\w+View)"[^>]*>/g))
 views.push({id:m[1],hiddenInitially:/\bhidden\b/.test(m[0]),
  labelledBy:(m[0].match(/aria-labelledby="([^"]+)"/)||[])[1]||null});
check('views recomputed exact',
 JSON.stringify(views)===JSON.stringify(meta.views));
check('65 views all hidden initially',views.length===65&&
 views.every(v=>v.hiddenInitially));
check('core views present',['rootView','wordView','browseView','letterView',
 'compareView','knowledgeGraphView','dashboardView','workspaceView']
 .every(v=>views.some(x=>x.id===v)));
const ids=[...html.matchAll(/\bid="([^"]+)"/g)].map(m=>m[1]);
check('809 ids no duplicates',ids.length===809&&new Set(ids).size===809);
check('summary counts exact',meta.summary.navGroups===7&&
 meta.summary.navButtons===59&&meta.summary.views===65&&
 meta.summary.hiddenViews===65&&meta.summary.uniqueIds===809&&
 meta.summary.duplicateIds===0&&meta.summary.newNavButtons===0&&
 meta.summary.fetchedOnHomepage===false&&meta.summary.precached===false);
/* الحالات */
const uniq=new Set(ids),byS=s=>[...uniq].filter(i=>i.endsWith(s)).sort();
check('states inventory recomputed',
 JSON.stringify({status:byS('Status'),error:byS('Error'),
  loading:byS('Loading'),empty:byS('Empty')})===
 JSON.stringify(meta.states));
check('status/error counts 58/58',meta.states.status.length===58&&
 meta.states.error.length===58);
const seTags=[...html.matchAll(/<p[^>]*\bid="\w+(?:Status|Error)"[^>]*>/g)]
 .map(m=>m[0]);
check('all 116 status/error aria-live polite',seTags.length===116&&
 seTags.every(t=>t.includes('aria-live="polite"')));
check('aria-live total 119',(html.match(/aria-live="polite"/g)||[]).length===119&&
 meta.summary.ariaLivePolite===119);
check('search results aria-live kept',
 html.includes('id="results" aria-live="polite"'));
/* قواعد CSS والبنية */
check('global hidden rule',
 /\[hidden\]\s*\{\s*display:\s*none\s*!important/.test(html));
check('overflow-x guard',/html,\s*body\s*\{\s*overflow-x:\s*hidden/.test(html));
check('media max-width guard',
 /img,\s*svg,\s*video,\s*canvas\s*\{\s*max-width:\s*100%/.test(html));
check('table max-width guard',/table\s*\{\s*max-width:\s*100%/.test(html));
check('focus-visible guard',
 /button:focus-visible, a:focus-visible, input:focus-visible/.test(html)&&
 html.includes('outline: 2px solid var(--brown)'));
check('reduced motion respected',
 /@media \(prefers-reduced-motion: reduce\)/.test(html)&&
 html.includes('animation-iteration-count: 1 !important'));
check('nav group title css',/\.nav-group-title\s*\{[^}]*flex:\s*1 1 100%/
 .test(html));
check('dark mode vars present',
 /@media \(prefers-color-scheme: dark\)/.test(html)&&
 html.includes('--bg: #131110')&&html.includes('--bg: #faf6ef'));
check('rtl and lang',html.includes('<html lang="ar" dir="rtl">'));
check('viewport meta',/<meta name="viewport" content="width=device-width, initial-scale=1/.test(html));
check('rules all true',Object.values(meta.rules).every(Boolean)&&
 Object.keys(meta.rules).length===10);
check('audit areas nine',meta.auditAreas.length===9&&
 meta.auditAreas.every(a=>a.area&&a.finding));
check('homepage weight recorded exact at phase78',
 meta.summary.homepageBytes===Buffer.byteLength(html)&&
 Buffer.byteLength(html)>=meta.summary.homepageBytes);
check('ux-ui not fetched on homepage',!html.includes('data/ux-ui'));
for(const f of ['sw.js','assets/sw.js']){
 const sw=fs.readFileSync(path.join(root,f),'utf8');
 check(f+' v99 no ux-ui precache',sw.includes('arumah-static-v154')&&
  !sw.includes('data/ux-ui'));}
/* خط الأساس والضوابط */
check('inventory baseline',meta.inventory.roots===9302&&
 meta.inventory.records===30215&&meta.inventory.verses===6236&&
 meta.inventory.quranMismatch===0&&meta.inventory.ktbVerses===279&&
 meta.inventory.elmVerses===728&&meta.inventory.coveragePct===98.54&&
 meta.inventory.meanings===9290&&meta.inventory.senses===9380&&
 meta.inventory.evidence===85181&&meta.inventory.patterns===41);
check('gold unchanged',meta.inventory.gold.correct===14529&&
 meta.inventory.gold.covered===14544&&meta.inventory.gold.wrong===12&&
 meta.inventory.gold.wrongTokens===27&&meta.inventory.gold.override===0);
const rawMap=new Map(raw.map(x=>[x.chapter+':'+x.verse,x.text]));
let mismatch=0;for(const[r,t]of Object.entries(quran.verses))
 if(rawMap.get(r)!==t)mismatch++;
check('quran verbatim 6236/279/728',mismatch===0&&
 Object.keys(quran.verses).length===6236&&
 quran.byRoot['ك-ت-ب'].length===279&&quran.byRoot['ع-ل-م'].length===728);
check('sal untouched',meaningsArr.find(x=>x.root==='س-أ-ل')
 .summary.includes('السؤال: طلبُ الشيءِ أو الخبر'));
check('controls',wordIndex['كتاب']==='ك-ت-ب'&&
 wordIndex['يبكون']==='ب-ك-و'&&!wordIndex['كمبيوتر']&&
 roots.length===9302);
console.log(lines.join('\n'));
console.log(passed+'/'+total);
if(passed!==total)process.exit(1);
