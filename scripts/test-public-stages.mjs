/* Stages 2-4: الصفحات العامة — محرك واحد، أرقام من البيانات، بلا تسريب داخلي */
import fs from 'node:fs'; import path from 'node:path'; import vm from 'node:vm';
const root = path.resolve(path.dirname(new URL(import.meta.url).pathname), '..');
const j = p => JSON.parse(fs.readFileSync(path.join(root, p), 'utf8'));
const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const exists = p => fs.existsSync(path.join(root, p));
let pass = 0, fail = 0; const ok = (c, m) => { c ? pass++ : (fail++, console.log('FAIL', m)) };
const index = read('index.html');
const LEAKS = ['٩٨٫٥٣','98.69','14,529','١٤٬٥٢٩','14529','openapi','لوحة التحكم','قائمة الفجوات','نسبة الاكتمال','47.66','89.52','?owner','arumah-static-v'];
function pageChecks(file, extra) {
  const html = read(file);
  ok(html.includes('مهندس أحمد عبد المقصود') && html.includes('01202224118') && html.includes('Developer and Designer'), file + ' credit');
  ok(html.includes('rel="canonical"') && html.includes('og:title'), file + ' seo');
  ok(!/<style/.test(html) && !/\sstyle=/.test(html) && !/\son\w+=/.test(html), file + ' strict CSP shape');
  for (const bad of LEAKS) ok(!html.includes(bad), file + ' no leak ' + bad);
  ok(!/https?:\/\/(?!arumah\.vercel\.app|schema\.org)/.test(html), file + ' no external');
  ok(read('sitemap.xml').includes(file), file + ' sitemap');
  ok(index.includes('href="' + file + '"'), file + ' linked from app');
  if (extra) extra(html);
  return html;
}
/* Stage 2 — المختبر: النواة حرفيًا من index.html، لا نسخة ثانية */
const seg = s => s.match(/\/\* ANALYZER-START \*\/([\s\S]*?)\/\* ANALYZER-END \*\//)[1];
ok(seg(read('assets/analyzer-core.js')) === seg(index), 'analyzer core byte-identical to index');
pageChecks('lab.html', h => {
  ok(h.includes('assets/analyzer-core.js') && h.includes('data-example='), 'lab engine+examples');
  ok((h.match(/data-example=/g) || []).length >= 6, 'lab examples count');
});
const ctx = { console }; vm.createContext(ctx); vm.runInContext(seg(index), ctx);
const roots = j('data/roots.json'), ri = ctx.analyzerBuildRootIndex(roots);
const an = t => ctx.analyzeText(t, j('data/word-index.json'), ri, j('data/analyzer-lemmas.json'));
ok(an('مكتبتي فيها كتاب ومكتوب وكاتب').roots[0].root === 'ك-ت-ب', 'control ktb');
ok(an('يبكون').analyses[0].root === 'ب-ك-و' && roots.find(r => r.letters.join('-') === 'ب-ك-و').variants[0].form === 'ب-ك-ي', 'control disputed');
ok(!an('كمبيوتر').analyses[0].root, 'control unknown');
ok(an('منا منّا').analyses.every(a => a.root === 'م-ن-ن'), 'control manna');
ok(read('assets/lab.js').includes('#q=') && read('assets/lab.js').includes('clipboard'), 'lab shareable link');
ok(!JSON.stringify(j('vercel.json')).includes('unsafe-inline'), 'CSP strict');
if (exists('methodology.html')) {
  pageChecks('methodology.html', h => {
    const ar = n => n.toLocaleString('ar-EG');
    ok(h.includes(ar(roots.length)), 'method roots from data');
    ok(h.includes(ar(j('data/lexicons/index.json').meta.displayedExcerpts)), 'method excerpts');
    for (const b of j('data/dictionary/index.json').meta.books) ok(h.includes(b.book), 'method book ' + b.book);
    ok(h.includes('مسودة — لم تُراجَع') && h.includes('مولّدة — غير مثبتة'), 'method honesty labels');
    ok(h.includes('id="citeAr"') && h.includes('AbdelMaksoud'), 'method citation');
    ok(!h.includes(ar(12) + ' جذر'), 'method no remaining count phrasing');
  });
}
if (exists('tools.html')) {
  pageChecks('tools.html', h => {
    ok(h.includes('مولّدة — غير مثبتة'), 'tools generated label');
    for (const id of ['tabConj','tabDiac','tabText','tabCompare']) ok(h.includes(id), 'tools ' + id);
  });
  ok(exists('assets/tools.js') && !/innerHTML\s*=\s*[^'"]/.test(read('assets/tools.js')), 'tools safe dom');
}

/* Privacy rework: generated visitor bundle must not contain internal
   surfaces, owner controls, audit/API/review/quality/gap material, or
   internal source mechanics. Build it first if absent. */
{
  const { execFileSync } = await import('node:child_process');
  if (!exists('dist-public/index.html')) {
    execFileSync(process.execPath, ['build-public-bundle.mjs'], { cwd: root, stdio: 'inherit' });
  }
  const vercel = j('vercel.json');
  ok(vercel.buildCommand === 'node build-public-bundle.mjs', 'public build command');
  ok(read('build-public-bundle.mjs') === read('scripts/build-public-bundle.mjs'), 'bundle builder copies identical');
  ok(vercel.outputDirectory === 'dist-public', 'public output directory');
  const forbiddenPaths = ['docs/','scripts/','audits/','AGENTS.md','space.json','README.md',
    'data/api/','data/admin-center/','data/analytics/','data/human-review/','data/missing-data/',
    'data/conflict/','data/dashboard/','data/data-quality/','data/final-gap-analysis/','data/raw/'];
  const files = [];
  (function walk(d) {
    for (const e of fs.readdirSync(path.join(root, d), { withFileTypes: true })) {
      const p = d + '/' + e.name;
      if (e.isDirectory()) walk(p); else files.push(p.slice('dist-public/'.length));
    }
  })('dist-public');
  for (const bad of forbiddenPaths) ok(!files.some(f => f === bad || f.startsWith(bad)), 'public bundle no ' + bad);
  const leakRe = /ownerPanel|ownerLock|owner-mode|nav-dev|لوحة التحكم|مركز الإدارة|data\/api|openapi|human-review|missing-data|final-gap|data-quality|Hawramani|huggingface|MohamedRashad|arumah-owner|٧ نقرات|adminCenter|dashboard|analytics|benchmark|adversarial|rootCompleteness|dataLineage|versionedData|knowledgeGraph|antiHallucination|queryBuilder|missingData|backupRestore|humanReview|assistantView|classicalView|nlpView|syntaxView|verificationView|weightsView|docsView|finalGate|codeCleanup|automatedTesting|systemTest|regressionView|Phase \d|SRC-[A-Z]|data\/weights|gold\.|coveragePct|analyzerCoverage|ذهب المحلل|تغطية المحلل|٩٬٢٧٤|٣٤٬٨٨٤|9,274|34,884|98\.54/;
  for (const f of files.filter(f => /\.(html|js|txt|xml)$/.test(f))) {
    const text = read('dist-public/' + f);
    ok(!leakRe.test(text), 'public leak scan ' + f);
  }
  for (const f of files.filter(f => /^data\/[^/]+\/index\.json$/.test(f))) {
    const text = read('dist-public/' + f);
    ok(!/hawramani|huggingface|data\/raw|githubHead|syncEntries|coveragePct|goldCorrect|qualityScore|completenessAverage|reviewTotal|conflictTotal|missingGaps/.test(text), 'public data meta scan ' + f);
  }
  const pubIndex = read('dist-public/index.html');
  /* Cycle 5: inline script/style extracted to hashed assets; checks
     that scan code read document + extracted assets together. */
  const pubAssets = files.filter(f => /^assets\/app-[0-9a-f]+\.(?:js|css)$/.test(f))
    .map(f => read('dist-public/' + f)).join('\n');
  const pubCode = pubIndex + '\n' + pubAssets;
  ok(pubIndex.includes('مهندس أحمد عبد المقصود') && pubIndex.includes('٠١٢٠٢٢٢٤١١٨'), 'public owner credit kept');
  ok(exists('dist-public/LICENSES.txt') && read('dist-public/LICENSES.txt').includes('GPL-3.0'), 'public licences kept');
  /* Gate 0 (2026-12-26): the bundle itself must open roots. Static halves
     of the killer: tier badge kept whole, internal root-page calls gone,
     offline retry works under CSP, offline sizes describe this bundle,
     no quality meta in public lexical data. */
  ok(pubIndex.includes('id="rootVerifyBadge"') && pubCode.includes("getElementById('rootVerifyBadge')"), 'public tier badge whole');
  ok(!/loadRootConflicts|renderRootCompleteness\(|conflictCard|تعارض مسجل لهذا الجذر/.test(pubCode), 'public no dangling internal root calls');
  ok(!/\son\w+=/.test(read('dist-public/assets/offline.html')), 'public offline retry no inline handler');
  ok(!/fieldCompleteness|legacyPosMapping/.test(read('dist-public/data/lexical/index.json')), 'public lexical no quality meta');
  {
    const off = j('dist-public/data/offline/index.json').meta;
    const actual = off.precache.entries.reduce((n, e) =>
      n + fs.statSync(path.join(root, 'dist-public', e.file || e.url)).size, 0);
    ok(off.precache.uniqueBytes === actual && off.precache.bytes === actual, 'public offline precache bytes actual');
  }
  /* Cycle 2 (2026-12-27): citation honesty, discovery pages,
     loanword guard, first-load trim — locked in permanently. */
  {
    const rootPages = files.filter(f => f.startsWith('root/') && f.endsWith('.html'));
    const letterPages = files.filter(f => f.startsWith('letter/') && f.endsWith('.html'));
    ok(rootPages.length === roots.length, 'discovery root pages = roots ' + rootPages.length);
    ok(letterPages.length === 28, 'discovery letter pages 28');
    const sitemap = read('dist-public/sitemap.xml');
    ok((sitemap.match(/<loc>/g) || []).length === 5 + 28 + roots.length - 12,
      'discovery sitemap urls');
    const ktb = read('dist-public/root/ك-ت-ب.html');
    ok(ktb.includes('rel="canonical"') && ktb.includes('../#root/') &&
       ktb.includes('مهندس أحمد عبد المقصود') && ktb.includes('01202224118'),
      'discovery ktb page canonical+cta+credit');
    ok(!/<script(?![^>]*application\/ld\+json)/.test(ktb) && !/\sstyle=|\son\w+=/.test(ktb),
      'discovery ktb page CSP shape');
    ok(ktb.includes('٢٧٩ آية'), 'discovery ktb verse count is verses not tokens');
    const empty = read('dist-public/root/ت-ي-و.html');
    ok(empty.includes('noindex') && empty.includes('لا يُخترع له معنى'),
      'discovery empty root honest noindex');
    ok(!sitemap.includes(encodeURIComponent('ت-ي-و')), 'discovery empty root out of sitemap');
    const dictIdx = j('dist-public/data/dictionary/index.json');
    const editions = dictIdx.meta.books.map(b => b.printEdition).filter(Boolean);
    ok(editions.length === 1 && editions[0].includes('London 1863-93'),
      'citation Lane edition survives bundle');
    ok(!/الطبعة والمجلد والصفحة: غير مسجل|الطبعة: غير مسجل/.test(pubIndex),
      'citation no edition غير مسجل in public index');
    ok(pubCode.includes('مصدر رقمي موثّق بلا طبعة مطبوعة معلنة'),
      'citation honest digital-source wording');
    ok(!/__ARWMA_(?:INDEX|QURAN|QURAN_WORDS|QURAN_VERSE_ROOTS)__\s*=/.test(pubCode),
      'first-load duplicated embedded data stripped');
    ok(pubCode.includes('__ARWMA_ROOTS__'), 'first-load 10-root fallback kept');
    ok(an('انترنت').analyses[0].root == null && an('لابتوب').analyses[0].root == null &&
       an('فيديو').analyses[0].root == null, 'analyzer loanwords not stolen');
    ok(an('ولات').analyses[0].root === 'ل-و-ت', 'analyzer ولات gold root');
    /* Icons: embedded copy is the production reference (repo binaries are
       stale); drift is caught here locally, where source icons are
       canonical, and the bundle must carry the embedded bytes. */
    const { createHash } = await import('node:crypto');
    for (const [p, entry] of Object.entries(j('icons.base64.json'))) {
      const bytes = Buffer.from(entry.base64, 'base64');
      ok(createHash('sha256').update(bytes).digest('hex') === entry.sha256,
        'icon embedded sha256 ' + p);
      ok(fs.readFileSync(path.join(root, p)).equals(bytes),
        'icon local source matches embedded (regenerate icons.base64.json) ' + p);
      ok(fs.readFileSync(path.join(root, 'dist-public', p)).equals(bytes),
        'icon bundle carries embedded bytes ' + p);
    }
  }
  /* Acceptance: serve dist-public with the production CSP headers and
     click real result cards in Chrome — كتب/علم/سأل/وباعوه must open
     their root page (lexicons included) with zero exceptions. This is
     the test whose absence let the dead-root bundle pass as ready. */
  {
    const http = await import('node:http');
    const os = await import('node:os');
    const { spawn } = await import('node:child_process');
    const chromeCandidates = [process.env.ARUMAH_CHROME,
      ...fs.globSync(path.join(os.homedir(), 'workspace/tools/chrome-devtools/browsers/chrome/*/chrome-linux64/chrome')),
      '/usr/bin/chromium', '/usr/bin/chromium-browser', '/usr/bin/google-chrome']
      .filter(p => p && fs.existsSync(p));
    ok(chromeCandidates.length > 0, 'acceptance chrome available');
    if (chromeCandidates.length) {
      const headers = {};
      for (const h of (vercel.headers?.[0]?.headers || [])) headers[h.key] = h.value;
      const mime = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript', '.json': 'application/json', '.css': 'text/css', '.png': 'image/png', '.webp': 'image/webp', '.txt': 'text/plain; charset=utf-8', '.xml': 'application/xml' };
      const bundleRoot = path.join(root, 'dist-public');
      const server = http.createServer((req, res) => {
        let rel = decodeURIComponent(new URL(req.url, 'http://x').pathname).replace(/^\/+/, '') || 'index.html';
        const file = path.join(bundleRoot, rel);
        if (!file.startsWith(bundleRoot) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
          res.writeHead(404, headers); res.end('not found'); return;
        }
        res.writeHead(200, { ...headers, 'Content-Type': mime[path.extname(file)] || 'application/octet-stream' });
        fs.createReadStream(file).pipe(res);
      });
      await new Promise(r => server.listen(0, '127.0.0.1', r));
      const base = `http://127.0.0.1:${server.address().port}/`;
      const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'arumah-accept-'));
      const chrome = spawn(chromeCandidates[0], ['--headless=new', '--no-sandbox', '--disable-dev-shm-usage',
        '--disable-gpu', '--remote-debugging-port=0', '--user-data-dir=' + profile, 'about:blank'],
        { stdio: 'ignore' });
      const sleep = ms => new Promise(r => setTimeout(r, ms));
      try {
        let port = null;
        for (let i = 0; i < 100 && !port; i++) {
          await sleep(200);
          try { port = Number(fs.readFileSync(path.join(profile, 'DevToolsActivePort'), 'utf8').split('\n')[0]); } catch { /* not yet */ }
        }
        ok(!!port, 'acceptance chrome devtools port');
        const targets = await (await fetch(`http://127.0.0.1:${port}/json`)).json();
        const ws = new WebSocket(targets.find(t => t.type === 'page').webSocketDebuggerUrl);
        await new Promise((res, rej) => { ws.onopen = res; ws.onerror = rej; });
        let mid = 0; const pend = new Map(); const exceptions = [];
        ws.onmessage = ev => {
          const m = JSON.parse(ev.data);
          if (m.id && pend.has(m.id)) { pend.get(m.id)(m); pend.delete(m.id); }
          if (m.method === 'Runtime.exceptionThrown')
            exceptions.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
          if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error' &&
              !/ServiceWorker|Failed to access storage/.test(m.params.entry.text))
            exceptions.push(m.params.entry.text);
        };
        const send = (method, params = {}) => new Promise(res => {
          const n = ++mid; pend.set(n, res); ws.send(JSON.stringify({ id: n, method, params }));
        });
        const evl = async expr => {
          const r = await send('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
          if (r.result?.exceptionDetails) throw new Error(JSON.stringify(r.result.exceptionDetails).slice(0, 400));
          return r.result.result.value;
        };
        const waitFor = async (expr, label, tries = 80) => {
          for (let i = 0; i < tries; i++) { if (await evl(expr)) return true; await sleep(200); }
          ok(false, 'acceptance wait ' + label); return false;
        };
        await send('Page.enable'); await send('Runtime.enable'); await send('Log.enable');
        await send('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 1, mobile: true });
        await send('Page.navigate', { url: base });
        await waitFor(`!!document.getElementById('searchInput')`, 'search input');
        await evl(`localStorage.setItem('arumah-welcome-seen-v1','1')`);
        await send('Page.navigate', { url: base });
        await waitFor(`!!document.getElementById('searchInput')`, 'search input after welcome');
        for (const [query, rootHyph] of [['كتب', 'ك-ت-ب'], ['علم', 'ع-ل-م'], ['سأل', 'س-أ-ل'], ['وباعوه', 'ب-ي-ع']]) {
          await evl(`(() => { const b = document.getElementById('backBtn');
            if (b && !document.getElementById('rootView').hidden) b.click();
            const input = document.getElementById('searchInput');
            input.focus(); input.value = ${JSON.stringify(query)};
            input.dispatchEvent(new Event('input', { bubbles: true }));
            document.getElementById('searchForm').requestSubmit(); return true; })()`);
          const cardReady = await waitFor(
            `[...document.querySelectorAll('#results .result-card')].some(c => c.textContent.includes(${JSON.stringify(rootHyph.replaceAll('-', ' - '))}))`,
            'card ' + query);
          if (!cardReady) continue;
          await evl(`(() => { const c = [...document.querySelectorAll('#results .result-card')]
            .find(c => c.textContent.includes(${JSON.stringify(rootHyph.replaceAll('-', ' - '))}));
            c.scrollIntoView({ block: 'center' }); return true; })()`);
          await sleep(700); /* card meaning fills async and shifts layout */
          const pt = await evl(`(() => { const c = [...document.querySelectorAll('#results .result-card')]
            .find(c => c.textContent.includes(${JSON.stringify(rootHyph.replaceAll('-', ' - '))}));
            c.scrollIntoView({ block: 'center' }); const r = c.getBoundingClientRect();
            return { x: r.left + r.width / 2, y: r.top + r.height / 2 }; })()`);
          await sleep(200);
          await send('Input.dispatchMouseEvent', { type: 'mousePressed', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
          await send('Input.dispatchMouseEvent', { type: 'mouseReleased', x: pt.x, y: pt.y, button: 'left', clickCount: 1 });
          const opened = await waitFor(
            `!document.getElementById('rootView').hidden &&
             document.getElementById('rootTitle').textContent.replace(/\\s/g, '').includes(${JSON.stringify(rootHyph.replaceAll('-', 'ـ'))})`,
            'open ' + query);
          ok(opened, 'acceptance opens root ' + query + ' -> ' + rootHyph);
          const lex = await waitFor(
            `!document.getElementById('lexiconsSection').hidden &&
             document.getElementById('rootLexicons').childNodes.length > 0`,
            'lexicons ' + query, 60);
          ok(lex, 'acceptance lexicons render ' + query);
          const summary = await evl(`document.getElementById('dictionarySummary').textContent`);
          ok(!/في 0 من 9|في ٠ من ٩/.test(summary || ''), 'acceptance dictionary summary honest ' + query);
        }
        /* Gates 1-2 locked in: meaning on the word card, sentence
           breakdown from the main box (particle honest, roots linked). */
        await evl(`(() => { const b = document.getElementById('backBtn');
          if (b && !document.getElementById('rootView').hidden) b.click(); return true; })()`);
        await sleep(600);
        await evl(`(() => { const input = document.getElementById('searchInput');
          input.focus(); input.value = 'يبكون';
          input.dispatchEvent(new Event('input', { bubbles: true }));
          document.getElementById('searchForm').requestSubmit(); return true; })()`);
        const cardMeaning = await waitFor(
          `[...document.querySelectorAll('#results .result-card')].some(c =>
             c.textContent.includes('ب - ك - و') && /البكاء/.test(c.textContent))`,
          'card meaning يبكون');
        ok(cardMeaning, 'acceptance card meaning يبكون');
        await evl(`(() => { const input = document.getElementById('searchInput');
          input.focus(); input.value = 'كتب الطالب الدرس في المكتبة';
          input.dispatchEvent(new Event('input', { bubbles: true }));
          document.getElementById('searchForm').requestSubmit(); return true; })()`);
        const sentence = await waitFor(
          `document.querySelectorAll('.sentence-word-row').length >= 5`,
          'sentence rows');
        ok(sentence, 'acceptance sentence breakdown rows');
        const sentenceText = await evl(
          `[...document.querySelectorAll('.sentence-word-row')].map(r => r.textContent).join(' | ')`);
        ok(/ك-ت-ب/.test(sentenceText) && /ط-ل-ب/.test(sentenceText) && /حرف/.test(sentenceText),
          'acceptance sentence roots + particle: ' + sentenceText.slice(0, 200));
        ok(exceptions.length === 0, 'acceptance zero exceptions' + (exceptions.length ? ': ' + exceptions.slice(0, 3).join(' | ') : ''));
        ws.close();
      } finally {
        chrome.kill('SIGKILL');
        server.close();
        fs.rmSync(profile, { recursive: true, force: true });
      }
    }
  }
}

console.log(`public-stages ${pass}/${pass + fail}`);
process.exit(fail ? 1 : 0);
