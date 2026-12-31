/* Build the visitor-only Arumah bundle.
   The full source tree remains the owner's internal source. Only the
   allowlisted files below are copied to dist-public; internal views,
   owner controls, audit/API/review/quality/gap code and data are removed
   from the generated public index instead of merely hidden with CSS. */
import fs from 'node:fs';
import path from 'node:path';
import vm from 'node:vm';
import { createHash } from 'node:crypto';

const selfDir = path.dirname(new URL(import.meta.url).pathname);
const root = path.resolve(path.basename(selfDir) === 'scripts' ? path.dirname(selfDir) : selfDir);
const outArg = process.argv.indexOf('--out');
const out = path.resolve(root, outArg >= 0 ? process.argv[outArg + 1] : 'dist-public');
if (!out.startsWith(root + path.sep)) throw new Error('output must stay inside project');
fs.rmSync(out, { recursive: true, force: true });
fs.mkdirSync(out, { recursive: true });

const read = p => fs.readFileSync(path.join(root, p), 'utf8');
const write = (p, s) => {
  const d = path.join(out, p);
  fs.mkdirSync(path.dirname(d), { recursive: true });
  fs.writeFileSync(d, s);
};
const copy = p => {
  const d = path.join(out, p);
  fs.mkdirSync(path.dirname(d), { recursive: true });
  fs.copyFileSync(path.join(root, p), d);
};

const INTERNAL_VIEWS = [
  'classicalView','verificationView','nlpView','syntaxView','queryBuilderView',
  'zeroResultView','knowledgeGraphView','assistantView','antiHallucinationView',
  'rootCompletenessView','dataQualityView','humanReviewView','conflictView',
  'missingDataView','versionedDataView','dataLineageView','adminCenterView',
  'importView','dataRepairView','backupRestoreView','dashboardView',
  'benchmarkView','benchmarkDatasetView','adversarialView','automatedTestingView',
  'regressionView','systemTestView','finalRebuildView','finalRootAuditView',
  'finalCodeAuditView','codeCleanupView','documentationView','finalSecurityView',
  'finalPerformanceView','finalUxView','finalScientificView','finalAiView',
  'finalBenchmarkView','finalRegressionView','finalGapView','finalCompletenessView',
  'finalGateView','analyticsView','weightsView','docsView','ownerPanel'
];
const INTERNAL_BUTTONS = INTERNAL_VIEWS.map(v => v.replace(/View$/, 'Btn'))
  .concat(['ownerLockBtn']);
const INTERNAL_MARKERS = [
  'ADMIN-CENTER-CORE','ANALYTICS-CORE','ANTI-HALLUCINATION-CORE','ASSISTANT-CORE',
  'BACKUP-RESTORE-CORE','CONFLICT-CORE','DASHBOARD-CORE','DATA-LINEAGE-CORE',
  'DATA-QUALITY-CORE','DATA-REPAIR-CORE','HUMAN-REVIEW-CORE','IMPORT-CORE',
  'MISSING-DATA-CORE','ROOT-COMPLETENESS-CORE','VERSIONED-DATA-CORE'
];
const INTERNAL_FN = new RegExp('^(?:open|load|render|run|export|import|clear|show)?(?:' + [
  'Admin','Analytics','AntiHallucination','Assistant','Backup','Classical',
  'CodeCleanup','Conflict','Dashboard','DataLineage','DataQuality','DataRepair',
  'Documentation','Final','HumanReview','Import','KnowledgeGraph','Missing','DiacStats','SentAnStats','RootFinderStats','WordFinderStats','AdvancedSearchStats','WorkspaceStats','CorpusRegistry','CorpusFrequency','CorpusMethods','CorpusSizeLine',
  'Nlp','QueryBuilder','Regression','Repair','RootCompleteness','RootConflicts','Syntax',
  'SystemTest','Verification','Versioned','Weights','Docs','Zero',
  'Adversarial','AutomatedTesting','Benchmark','Panel','Decided',
  'admin','analytics','antiHallucination','assistant','backup','classical',
  'codeCleanup','conflict','dashboard','dataLineage','dataQuality','dataRepair',
  'documentation','final','humanReview','hr','knowledgeGraph','kg','missing',
  'nlp','queryBuilder','qb','regression','repair','rootCompleteness','syntax',
  'systemTest','verification','versioned','weights','docs','zero',
  'adversarial','automatedTesting','benchmark','panel','goldRoot'
].join('|') + ')');
const KEEP_FN = new Set(['importWorkspace','docsBtn']);

function removeElementById(html, id) {
  const re = new RegExp('<([a-zA-Z][\\w-]*)\\b[^>]*\\bid="' + id + '"[^>]*>');
  const m = re.exec(html);
  if (!m) return html;
  const tag = m[1].toLowerCase();
  if (/\/>$/.test(m[0]) || ['input','img','br','hr','meta','link'].includes(tag)) {
    return html.slice(0, m.index) + html.slice(m.index + m[0].length);
  }
  const token = new RegExp('<\\/?' + tag + '\\b[^>]*>', 'gi');
  token.lastIndex = m.index;
  let depth = 0, t;
  while ((t = token.exec(html))) {
    if (/^<\//.test(t[0])) depth--;
    else if (!/\/>$/.test(t[0])) depth++;
    if (depth === 0) return html.slice(0, m.index) + html.slice(token.lastIndex);
  }
  return html;
}
function removeButtonById(html, id) { return removeElementById(html, id); }

/* Small JS scanner: removes named function declarations while respecting
   strings, template literals, comments and regex literals well enough for
   this codebase. Syntax is verified after generation. */
function removeFunctions(js) {
  let out = '', i = 0;
  const isId = c => /[A-Za-z0-9_$]/.test(c || '');
  function skipString(j) {
    const q = js[j]; j++;
    while (j < js.length) {
      if (js[j] === '\\') { j += 2; continue; }
      if (q === '`' && js[j] === '$' && js[j + 1] === '{') {
        let d = 1; j += 2;
        while (j < js.length && d) {
          if (js[j] === '"' || js[j] === "'" || js[j] === '`') { j = skipString(j); continue; }
          if (js[j] === '{') d++; else if (js[j] === '}') d--;
          j++;
        }
        continue;
      }
      if (js[j] === q) return j + 1;
      j++;
    }
    return j;
  }
  function skipRegex(j) {
    let cls = false; j++;
    while (j < js.length) {
      if (js[j] === '\\') { j += 2; continue; }
      if (js[j] === '[') cls = true;
      else if (js[j] === ']') cls = false;
      else if (js[j] === '/' && !cls) { j++; while (/[a-z]/i.test(js[j] || '')) j++; return j; }
      else if (js[j] === '\n') return j;
      j++;
    }
    return j;
  }
  function regexAllowed(prev) {
    return !prev || /[=(:,;!&|?{}[\]+\-*%<>^~]/.test(prev) ||
      /(?:return|typeof|case|delete|void|in|of)$/.test(prev);
  }
  let prevMain = '';
  while (i < js.length) {
    if (js.startsWith('//', i)) {
      const e = js.indexOf('\n', i); const j = e < 0 ? js.length : e;
      out += js.slice(i, j); i = j; continue;
    }
    if (js.startsWith('/*', i)) {
      const e = js.indexOf('*/', i + 2); const j = e < 0 ? js.length : e + 2;
      out += js.slice(i, j); i = j; continue;
    }
    if (js[i] === '/' && regexAllowed(prevMain)) {
      const j = skipRegex(i); out += js.slice(i, j); prevMain = 'x'; i = j; continue;
    }
    if (js.startsWith('function ', i) && !isId(js[i - 1])) {
      const m = /^function\s+([A-Za-z_$][\w$]*)\s*\(/.exec(js.slice(i, i + 120));
      if (m && INTERNAL_FN.test(m[1]) && !KEEP_FN.has(m[1])) {
        let j = i + m[0].length, paren = 1, prev = '(';
        while (j < js.length && paren) {
          const c = js[j];
          if (c === '"' || c === "'" || c === '`') { j = skipString(j); prev = 'x'; continue; }
          if (js.startsWith('//', j)) { const e = js.indexOf('\n', j); j = e < 0 ? js.length : e; continue; }
          if (js.startsWith('/*', j)) { const e = js.indexOf('*/', j + 2); j = e < 0 ? js.length : e + 2; continue; }
          if (c === '/' && regexAllowed(prev)) { j = skipRegex(j); prev = 'x'; continue; }
          if (c === '(') paren++; else if (c === ')') paren--;
          if (!/\s/.test(c)) prev = c;
          j++;
        }
        while (/\s/.test(js[j] || '')) j++;
        if (js[j] === '{') {
          let depth = 0; prev = '';
          while (j < js.length) {
            const c = js[j];
            if (c === '"' || c === "'" || c === '`') { j = skipString(j); prev = 'x'; continue; }
            if (js.startsWith('//', j)) { const e = js.indexOf('\n', j); j = e < 0 ? js.length : e; continue; }
            if (js.startsWith('/*', j)) { const e = js.indexOf('*/', j + 2); j = e < 0 ? js.length : e + 2; continue; }
            if (c === '/' && regexAllowed(prev)) { j = skipRegex(j); prev = 'x'; continue; }
            if (c === '{') depth++;
            else if (c === '}') { depth--; if (!depth) { j++; break; } }
            if (!/\s/.test(c)) prev = /[A-Za-z0-9_$]/.test(c) ? (prev + c).slice(-12) : c;
            j++;
          }
          i = j;
          continue;
        }
      }
    }
    const c = js[i];
    if (c === '"' || c === "'" || c === '`') { const j = skipString(i); out += js.slice(i, j); prevMain = 'x'; i = j; continue; }
    out += c;
    if (!/\s/.test(c)) prevMain = /[A-Za-z0-9_$]/.test(c) ? (prevMain + c).slice(-12) : c;
    i++;
  }
  return out;
}

function stripJsComments(js) {
  let out = '', i = 0, prev = '';
  const skipString = j => {
    const q = js[j]; j++;
    while (j < js.length) {
      if (js[j] === '\\') { j += 2; continue; }
      if (q === '`' && js[j] === '$' && js[j + 1] === '{') {
        let d = 1; j += 2;
        while (j < js.length && d) {
          if (js[j] === '"' || js[j] === "'" || js[j] === '`') { j = skipString(j); continue; }
          if (js[j] === '{') d++; else if (js[j] === '}') d--;
          j++;
        }
        continue;
      }
      if (js[j] === q) return j + 1;
      j++;
    }
    return j;
  };
  const skipRegex = j => {
    let cls = false; j++;
    while (j < js.length) {
      if (js[j] === '\\') { j += 2; continue; }
      if (js[j] === '[') cls = true;
      else if (js[j] === ']') cls = false;
      else if (js[j] === '/' && !cls) { j++; while (/[a-z]/i.test(js[j] || '')) j++; return j; }
      else if (js[j] === '\n') return j;
      j++;
    }
    return j;
  };
  const regexAllowed = () => !prev || /[=(:,;!&|?{}[\]+\-*%<>^~]/.test(prev) ||
    /(?:return|typeof|case|delete|void|in|of)$/.test(prev);
  while (i < js.length) {
    if (js.startsWith('//', i)) { const e = js.indexOf('\n', i); i = e < 0 ? js.length : e; continue; }
    if (js.startsWith('/*', i)) { const e = js.indexOf('*/', i + 2); i = e < 0 ? js.length : e + 2; out += ' '; continue; }
    const c = js[i];
    if (c === '"' || c === "'" || c === '`') { const j = skipString(i); out += js.slice(i, j); prev = 'x'; i = j; continue; }
    if (c === '/' && regexAllowed()) { const j = skipRegex(i); out += js.slice(i, j); prev = 'x'; i = j; continue; }
    out += c;
    if (!/\s/.test(c)) prev = /[A-Za-z0-9_$]/.test(c) ? (prev + c).slice(-12) : c;
    i++;
  }
  return out;
}
function stripHtmlComments(html) {
  return html
    .replace(/<script([^>]*)>([\s\S]*?)<\/script>/g,
      (m, a, code) => '<script' + a + '>' + stripJsComments(code) + '</script>')
    .replace(/<style([^>]*)>([\s\S]*?)<\/style>/g,
      (m, a, code) => '<style' + a + '>' + code.replace(/\/\*[\s\S]*?\*\//g, ' ') + '</style>')
    .replace(/<!--[\s\S]*?-->/g, '');
}
function stripComments(s) {
  let out = '', i = 0, prev = '';
  const skipString = j => {
    const q = s[j]; j++;
    while (j < s.length) {
      if (s[j] === '\\') { j += 2; continue; }
      if (q === '`' && s[j] === '$' && s[j + 1] === '{') {
        let d = 1; j += 2;
        while (j < s.length && d) {
          if (s[j] === '"' || s[j] === "'" || s[j] === '`') { j = skipString(j); continue; }
          if (s[j] === '{') d++; else if (s[j] === '}') d--;
          j++;
        }
        continue;
      }
      if (s[j] === q) return j + 1;
      j++;
    }
    return j;
  };
  while (i < s.length) {
    if (s.startsWith('<!--', i)) { const e = s.indexOf('-->', i + 4); i = e < 0 ? s.length : e + 3; continue; }
    if (s.startsWith('/*', i)) { const e = s.indexOf('*/', i + 2); i = e < 0 ? s.length : e + 2; out += ' '; continue; }
    if (s.startsWith('//', i) && !/[:/]$/.test(prev)) {
      const e = s.indexOf('\n', i); i = e < 0 ? s.length : e; continue;
    }
    const c = s[i];
    if (c === '"' || c === "'" || c === '`') { const j = skipString(i); out += s.slice(i, j); prev = 'x'; i = j; continue; }
    out += c;
    if (!/\s/.test(c)) prev = c;
    i++;
  }
  return out;
}

const INTERNAL_ID_PREFIX = /^(?:admin|analytics|antiHallucination|assistant|backup|classical|codeCleanup|conflict|dashboard|dataLineage|dataQuality|dataRepair|documentation|final|humanReview|import|knowledgeGraph|missingData|nlp|queryBuilder|regression|rootCompleteness|syntax|systemTest|verification|versioned|weights|docs|zero|adversarial|automatedTesting|benchmark)/;
function removeInternalStatements(code) {
  const lines = code.split('\n');
  const out = [];
  let skipping = null;
  const delta = line => {
    let d = 0, q = null;
    for (let i = 0; i < line.length; i++) {
      const c = line[i];
      if (q) { if (c === '\\') i++; else if (c === q) q = null; continue; }
      if (c === '"' || c === "'" || c === '`') { q = c; continue; }
      if ('({['.includes(c)) d++;
      else if (')}]'.includes(c)) d--;
    }
    return d;
  };
  for (const line of lines) {
    if (skipping !== null) {
      skipping += delta(line);
      if (skipping <= 0 && /;\s*$/.test(line.trim())) skipping = null;
      continue;
    }
    const byId = /getElementById\('([A-Za-z][\w-]*)'\)/.exec(line);
    const byVar = /^\s*([A-Za-z_$][\w$]*)\.addEventListener\(/.exec(line);
    const isInternal =
      (byId && INTERNAL_ID_PREFIX.test(byId[1]) && (/addEventListener/.test(line) || /^\s*document\.getElementById\('[^']+'\)\s*$/.test(line))) ||
      (byVar && INTERNAL_ID_PREFIX.test(byVar[1])) ||
      /^\s*(?:var HR_KEY\s*=|importLast\s*=\s*null;)/.test(line);
    if (isInternal) {
      const d = delta(line);
      if (!(d <= 0 && /;\s*$/.test(line.trim()))) skipping = d;
      continue;
    }
    out.push(line);
  }
  return out.join('\n');
}

function scrubPublicText(s) {
  return s
    .replace(/data\/weights\.json/g, 'data/pattern-counts.json')
    .replace(/Phase \d+(?:\/\d+)?/g, 'السجل')
    .replace(/SRC-[A-Z0-9-]+/g, 'المصدر')
    .replace(/goldRoot/g, 'directRoot')
    .replace(/--gold/g, '--accent')
    .replace(/var\(--accent\)/g, 'var(--accent)')
    .replace(/خلاف نسبة موثق/g, 'ملاحظة نسبة موثقة')
    .replace(/خلاف نسبة يُعرض لا يُحسم/g, 'ملاحظة نسبة تُعرض كما هي')
    .replace(/خلاف نسبة\)/g, 'ملاحظة نسبة)')
    .replace(/علاقات خلافية\/نسبة مسجلة/g, 'صيغ مرتبطة وملاحظات نسبة مسجلة')
    .replace(/والخلاف يُعرض لا يُخفى/g, 'وتُعرض كما هي')
    .replace(/خلافات وروابط:/g, 'صيغ مرتبطة:')
    .replace(/الصيغ الخلافية وملاحظات النسبة/g, 'الصيغ المرتبطة وملاحظات النسبة')
    .replace(/صيغة خلافية مرتبطة/g, 'صيغة مرتبطة')
    .replace(/خلاف نسبة مسجل/g, 'ملاحظة نسبة مسجلة')
    .replace(/صيغة خلافية/g, 'صيغة مرتبطة')
    .replace(/الخلافات المعروفة معروضة في مواضعها/g, 'ملاحظات النسبة معروضة في مواضعها')
    .replace(/لا تُحسب في الشجرة أو الاكتمال أو التغطية/g, 'لا تُحسب في الشجرة')
    .replace(/ولا تُحسب في الاكتمال أو التغطية/g, 'ولا تُقدَّم دليلًا')
    .replace(/اكتمال الملف:/g, 'ما هو متاح لهذا الجذر:')
    .replace(/حالة المراجعة/g, 'حالة النص')
    .replace(/مراجعة أولية — غير مراجَع بعد/g, 'نص منقول — بلا مراجعة بشرية')
    .replace(/البيانات دي لسه محتاجة مراجعة لغوية/g, 'بيانات أساسية — ملخّصها مسودة لم تُراجَع')
    .replace(/اختلاف ظاهري يحتاج مراجعة بين/g, 'اختلاف ظاهر بين')
    .replace(/الخلافات والاختلافات — معروضة لا مخفية:/g, 'اختلافات بين المعاجم:')
    .replace(/لا مصدر موثق مرخّص بعد على القرص ولا مصدر معتمد لهذا النوع في سجل المصادر؛ يدخل فقط بقاعدة مقام التغطية في مرحلته بعد إثبات الهوية والترخيص والمصدر\./g, 'لا شاهد موثّق مرخّص معروض هنا بعد.')
    .replace(/افتح صفحة الأوزان على وزن/g, 'وزن')
    .replace(/افتح مولّد الصيغ على جذر/g, 'مولّد الصيغ على جذر')
    .replace(/المنهجية والدقة/g, 'المصادر والتراخيص')
    .replace(/Methodology & Accuracy/g, 'Sources & Licences');
}

function transformIndex(html) {
  for (const id of INTERNAL_VIEWS) html = removeElementById(html, id);
  for (const id of INTERNAL_BUTTONS) html = removeButtonById(html, id);
  /* Only truly internal root-page blocks are removed. The tier badge
     (rootVerifyWrap: documented/editorial/basic) and the recorded lemma
     entries (dictionaryLemmaWrap) are visitor-facing honesty content
     backed by allowlisted data — removing their elements while keeping
     setTierBadge/renderDictionaryRecord broke opening every root in the
     bundle (2026-12-26 gate 0). Keep element + declaration + use whole,
     or remove all three; never a dangling half. */
  for (const id of ['rootCompletenessSection','rootConflictWrap']) html = removeElementById(html, id);
  html = html.replace(/<a\b[^>]*href="data\/api\/openapi\.json"[^>]*>[\s\S]*?<\/a>/g, '');
  for (const id of INTERNAL_BUTTONS) {
    html = html.replace(new RegExp('<button\\b[^>]*data-task-target="' + id + '"[^>]*>[\\s\\S]*?<\\/button>', 'g'), '');
    html = html.replace(new RegExp('<button\\b[^>]*data-welcome-target="' + id + '"[^>]*>[\\s\\S]*?<\\/button>', 'g'), '');
  }
  html = html.replace(/<li class="owner-only">[\s\S]*?<\/li>/g, '');
  /* Home dedupe (gate 1): task cards are the visible entry points; the
     full tool list stays one tap away behind its group summaries instead
     of repeating the same destinations open on the first screen. */
  html = html.replace(/<details class="nav-group" open>/g, '<details class="nav-group">');
  html = html.replace(/<h2 class="nav-group-title">(?:الجودة والبيانات|الإدارة والأدوات|أدوات متقدمة[^<]*)<\/h2>/g, '');
  /* Owner unlock/panel script blocks are removed whole. */
  html = html.replace(/<script>\s*\/\* إخفاء الأدوات الداخلية[\s\S]*?<\/script>/, '');
  html = html.replace(/<script>\s*\/\* لوحة تحكم المالك[\s\S]*?<\/script>/, '');
  /* Lemma-candidate and owner-conflict tails inside the audio script. */
  html = html.replace(/\/\* Lemma candidates on root page \*\/[\s\S]*?(?=<\/script>)/, '})();\n');
  for (const marker of INTERNAL_MARKERS) {
    const re = new RegExp('/\\* ' + marker + '-START \\*/[\\s\\S]*?/\\* ' + marker + '-END \\*/', 'g');
    html = html.replace(re, '');
  }
  html = html.replace(/<script([^>]*)>([\s\S]*?)<\/script>/g,
    (m, attrs, code) => '<script' + attrs + '>' + removeInternalStatements(removeFunctions(code)) + '</script>');
  /* Dangling-call sweep (gate 0 root fix): removing an internal function
     must also remove its standalone call sites, or the public page throws
     ReferenceError at runtime (renderRootCompleteness/loadRootConflicts
     killed openRoot). Any single-statement call to an internal-pattern
     function that no longer exists in the bundle is dropped whole. */
  {
    const defined = new Set();
    for (const m of html.matchAll(/function\s+([A-Za-z_$][\w$]*)\s*\(/g)) defined.add(m[1]);
    for (const m of html.matchAll(/(?:var|let|const)\s+([A-Za-z_$][\w$]*)\s*=/g)) defined.add(m[1]);
    html = html.split('\n').filter(line => {
      const call = /^\s*([A-Za-z_$][\w$]*)\s*\([^;]*\);\s*$/.exec(line);
      return !(call && INTERNAL_FN.test(call[1]) && !defined.has(call[1]) && !KEEP_FN.has(call[1]));
    }).join('\n');
  }
  for (const view of INTERNAL_VIEWS) {
    html = html.replace(new RegExp('\\s*' + view + '\\.hidden = view !== ' + view + ';', 'g'), '');
    html = html.replace(new RegExp(' \\|\\| !' + view + '\\.hidden', 'g'), '');
    html = html.replace(new RegExp('^\\s*if \\(!' + view + '\\.hidden\\) return ' + view + ';\\n', 'gm'), '');
  }
  html = html.replace(/data\/weights\.json/g, 'data/pattern-counts.json');
  html = html.replace(/closeGapsInit/g, 'publicExtrasInit')
    .replace(/close-gaps-audio/g, 'public-audio')
    .replace(/close-gaps-view/g, 'public-view');
  html = html
    .replace(/<p class="source-meta">[\s\S]*?HuggingFace[\s\S]*?<\/p>/, '<p class="source-meta">المعاجم التسعة مذكورة بأسمائها ومؤلفيها في صفحة المصادر، والترخيص طبقي بحسب كل مصدر.</p>')
    .replace(/^\s*if \(book\.digitalSource\) meta\.push\([^\n]*Hawramani[^\n]*\);\n/gm, '')
    .replace(/'المصدر الرقمي مثبت \(Hawramani\)؛ الطبعة المطبوعة لم يعلنها المصدر'/g, "'الطبعة المطبوعة غير مثبتة'")
    .replace(/"صفر النتائج واكتشاف البيانات المفقودة":"Zero results and missing-data discovery",?/g, '');
  html = html
    .replace(/\brender(?:Diac|SentAn|RootFinder|WordFinder|AdvancedSearch|Workspace)Stats\([^;]*\);/g, 'void 0;')
    .replace(/\brenderCorpus(?:Registry|Frequency|Methods)\([^;]*\);/g, 'void 0;')
    .replace(/^\s*(?:meta|data\.meta|literatureData\.meta)\.limitations\.forEach\(function \(\w+\) \{[\s\S]*?^\s*\}\);\n/gm, '')
    .replace(/^\s*meta\.features\.forEach\(function \(f\) \{[\s\S]*?^\s*\}\);\n/gm, '')
    .replace(/<details class="nav-group nav-dev">[\s\S]*?(?=<button type="button" class="browse-btn" id="offlineBtn">)/, '')
    .replace(/<details class="method-note">[\s\S]*?<\/details>/g, '')
    .replace(/clickablePatterns: true/g, 'clickablePatterns: false')
    .replace(/if \(ANALYZER_COVERAGE_PCT >= 95\) \{[\s\S]*?\n\s*\}\n/, '')
    .replace(/^\s*genBtn\.addEventListener\('click', function \(\) \{ openWeights\(null, hyphenated\); \}\);\n/gm, '')
    .replace(/^\s*if \(g\.pattern\) \{\n\s*var wbtn = el\('button', 'weight-link-btn', 'الأوزان'\);\n[\s\S]*?^\s*head\.appendChild\(wbtn\);\n\s*\}\n/gm, '')
    .replace(/^\s*\[.*(?:ذهب المحلل|تغطية المحلل|gold\.|coveragePct|analyzerCoveragePct).*\],?\n/gm, '')
    .replace(/^\s*sp\.appendChild\(el\('p', 'corpus-line',\n\s*'المزامنة: ' \+ meta\.sync\.detail\)\);\n/gm, '')
    .replace(/^\s*sp\.appendChild\(el\('p', 'corpus-line',\n\s*'التعارض: ' \+ meta\.conflict\.detail\)\);\n/gm, '');
  html = removeElementById(html, 'analyzerNote');
  html = removeElementById(html, 'methodologyDocsLink');
  html = html.split('\n').filter(line => !/\bopen(?:Docs|Weights|QueryBuilder|Classical|Verification|Nlp|Syntax|Assistant|Import|Admin|Dashboard|Analytics|Benchmark|Final|HumanReview|MissingData|Conflict|DataQuality|DataRepair|Backup|KnowledgeGraph|Zero|RootCompleteness|AntiHallucination)\b/.test(line)).join('\n');
  html = html.split('\n').filter(line =>
    !/panel\.appendChild\(el\('p', 'corpus-note', (?:meta|data\.meta|literatureData\.meta)\.declaration\)\);/.test(line) &&
    !/\.owner-lock|\.owner-panel|body\.owner-mode|\.nav-dev|\.owner-only|\.weights-|\.op-/.test(line) &&
    !/analyzerNoteEl|ANALYZER_COVERAGE_PCT/.test(line)
  ).join('\n');
  html = html
    .replace(/zeroResultNote\(/g, 'publicNoResultNote(')
    .replace(/zeroReasonAdvanced\(c\)/g, "'no-record'")
    .replace(/zeroMissingAdvanced\(c\)/g, "'word'")
    .replace("        function safeExternalHref(url) {",
      "        function publicNoResultNote(surface, query, reason, missing, recovery) {\n" +
      "          var box = el('div', 'corpus-note');\n" +
      "          box.appendChild(el('p', 'corpus-line', 'لا نتيجة مسجلة لهذا البحث — لا يُخترع جذر أو معنى بلا مصدر.'));\n" +
      "          (recovery || []).forEach(function (t) { box.appendChild(el('p', 'corpus-line', t)); });\n" +
      "          return box;\n        }\n        function safeExternalHref(url) {");
  html = scrubPublicText(html);
  /* Remove declarations/bindings/statements that only served removed views. */
  const removedIds = new Set([...INTERNAL_VIEWS, ...INTERNAL_BUTTONS,
    'rootCompletenessSection',
    'rootCompletenessCard','rootConflictWrap','rootConflictList',
    'opVersion','opMeanings','opPoetry','opProse','opAudit1517',
    'opConflictWorkflow','opConflictDecided','opConflictExport','opHideBtn']);
  html = html.split('\n').filter(line => {
    if (/analyticsRecord\(/.test(line)) return false;
    for (const id of removedIds) {
      if (line.includes("getElementById('" + id + "')") ||
          line.includes('getElementById("' + id + '")')) return false;
    }
    if (/^\s*(?:var|let|const)\s+(?:admin|analytics|antiHallucination|assistant|backup|classical|codeCleanup|conflict|dashboard|dataLineage|dataQuality|dataRepair|documentation|final|humanReview|import|knowledgeGraph|missingData|nlp|queryBuilder|regression|rootCompleteness|syntax|systemTest|verification|versioned|weights|docs|zero|adversarial|automatedTesting|benchmark|hr|kg|qb)\w*\s*(?:=|;|,)/.test(line)) return false;
    if (/^\s*(?:admin|analytics|antiHallucination|assistant|backup|classical|codeCleanup|conflict|dashboard|dataLineage|dataQuality|dataRepair|documentation|final|humanReview|import|knowledgeGraph|missingData|nlp|queryBuilder|regression|rootCompleteness|syntax|systemTest|verification|versioned|weights|docs|zero|adversarial|automatedTesting|benchmark)\w*Btn\.addEventListener/.test(line)) return false;
    if (/data\/(?:admin-center|analytics|api|adversarial|automated-testing|backup-restore|benchmark|code-cleanup|conflict|dashboard|data-lineage|data-quality|data-repair|documentation|final-|human-review|import|missing-data|regression|root-completeness|security|system-test|verification|versioned-data|classical|nlp|syntax|query-builder|zero-result|knowledge-graph|assistant|anti-hallucination|docs)\b/.test(line)) return false;
    return true;
  }).join('\n');
  /* Internal labels left in translation dictionaries / nav text. */
  html = html.replace(/"[^"]*(?:لوحة التحكم|مركز الإدارة|الجودة والبيانات|تحليل الفجوات|البوابة النهائية|قائمة الفجوات|درجة الاكتمال|واجهة البيانات|النهائي|القياس المرجعي|فحص الذكاء|الرسم المعرفي|منشئ الاستعلامات|مراجعة بشرية|البيانات المفقودة|اكتمال الجذر|مكافحة الهلوسة|المساعد|التحليلات|لوحة المؤشرات|النسخ الاحتياطي|إصلاح البيانات|نسب البيانات|إصدارات البيانات|التوثيق|تنظيف الكود|الاختبارات|الانحدار|الأوزان|اكتمال الجذور|جودة البيانات|المراجعة البشرية|التعارضات|الإدارة والأدوات|الاستيراد)[^"]*"\s*:\s*"[^"]*"\s*,?/g, '');
  /* First-load: embedded INDEX/QURAN/QURAN_WORDS/VERSE_ROOTS duplicate
     data/roots.json (which the visitor bundle precaches); drop those
     script blocks from the public index only. The 10-root embedded
     fallback stays for a failed roots fetch. */
  html = html.replace(/<script>window\.__ARWMA_(?:INDEX|QURAN|QURAN_WORDS|QURAN_VERSE_ROOTS)__[\s\S]*?<\/script>\n?/g, '');
  html = stripHtmlComments(html);
  return html;
}

function simplifyPublicPage(html, kind) {
  if (kind === 'about') {
    html = html
      .replace(/٩٬٢٧٤ جذرًا باقتباس معجمي حرفي — الملخّص مسودة لم تُراجَع/g, 'معانٍ منقولة من معاجم مسمّاة، والملخّص موسوم «مسودة — لم تُراجَع»')
      .replace(/9,274 roots with a verbatim lexicon quotation — summary is an unreviewed draft/g, 'Meanings quoted from named lexicons; summaries are labelled unreviewed drafts')
      .replace(/كل رقم في هذه الصفحة محسوب آليًا من ملفات بيانات البرنامج نفسها وقت بناء الصفحة — لا رقم مكتوب باليد ولا رقم تسويقي\./g, '')
      .replace(/Every number here is computed from the program's own data files when this page is built\. Nothing is typed by hand, and nothing is rounded up for effect\./g, '')
      .replace(/الخلاف يُعرض ولا يُخفى: حين تختلف المعاجم في نسبة صيغة أو معنى، تعرض أرومة الطرفين بأدلتهما بدل اختراع رابح\./g, 'حين تختلف نسبة صيغة، تُعرض الصيغة المرتبطة وملاحظة النسبة بدل اختراع رابح.')
      .replace(/، ومنها ٣٤٬٨٨٤ مقتطفًا معروضًا من مجموعة خام قدرها ٥٦٬٦٠٦ مدخلًا/g, '')
      .replace(/الترخيص طبقي بحسب كل مصدر، وتفصيله في صفحة المصادر داخل البرنامج\./g, 'الترخيص طبقي بحسب كل مصدر، كما هو مبيّن أسفل الصفحة.');
    html = html
      .replace(/content="أرومة — قاموس ومستكشف لجذور الكلمات العربية:[^"]*"/g, 'content="أرومة — قاموس ومستكشف لجذور الكلمات العربية: ابحث بكلمة لتصل إلى جذرها ومعناه من المعاجم وآياته وشواهده. مجاني، بلا إعلانات ولا تتبّع."')
      .replace(/<div class="stat"><b>(?:٩٬٢٧٤|٣٤٬٨٨٤|9,274|34,884)<\/b>[\s\S]*?<\/div>/g, '')
      .replace(/<li><strong>(?:الخلاف يُعرض ولا يُخفى|Disagreement is shown, not hidden|The counts, separated):<\/strong>[\s\S]*?<\/li>/g, '')
      .replace(/ولا تُحسب في أي تغطية ولا تُقدَّم شاهدًا/g, 'ولا تُقدَّم شاهدًا')
      .replace(/never counted toward coverage/g, 'never presented as evidence')
      .replace(/، و٢٢ آية بلا رابط — أغلبها فواتح السور بالحروف المقطعة، فلا يُخترع لها رابط\. ١٬٦٢٤ جذرًا مربوطًا بآياته، بـ٤٤٬٠٥٦ رابط جذر–آية/g, '')
      .replace(/; 22 have no link, mostly the disjointed-letter openings, and no link is invented for them/g, '')
      .replace(/نشاطك — إن فعّلته بنفسك — يبقى على جهازك وحده، ولا يُرسل إلى أي خادم\./g, 'بياناتك المحلية تبقى على جهازك.')
      .replace(/Optional activity stays on your own device\./g, 'Your local data stays on your device.')
      .replace(/<section><h2><span class="no">٤<\/span>المنهجية[\s\S]*?(?=<section><h2><span class="no">٥<\/span>الحدود)/, '')
      .replace(/<section><h2><span class="no">٥<\/span>الحدود[\s\S]*?(?=<\/main>)/, '')
      .replace(/<section><h2><span class="no">3<\/span>Limits[\s\S]*?(?=<\/main>)/, '');
  }
  if (kind === 'methodology') {
    /* Keep a short sources-and-licences page: attribution that must stay
       public, without raw-corpus counts, conflict registers or build proof. */
    html = html
      .replace(/إثبات الدقة، لا ادعاؤها/g, 'المصادر والتراخيص')
      .replace(/المنهجية والدقة/g, 'المصادر والتراخيص')
      .replace(/Methodology & Accuracy/g, 'Sources & Licences')
      .replace(/Proving accuracy, not claiming it/g, 'Sources and licences');
    html = html.replace(/<section[^>]*>\s*<h2[^>]*>\s*١ كيف يُتحقق[\s\S]*?(?=<section[^>]*>\s*<h2[^>]*>\s*٢ المصادر)/, '');
    html = html.replace(/<section[^>]*>\s*<h2[^>]*>\s*٣ تصنيف[\s\S]*?(?=<section[^>]*>\s*<h2[^>]*>\s*٥ اقتبس)/, '');
    html = html.replace(/، من مجموعة رقمية خام قدرها ٥٦٬٦٠٦ مدخلًا، كل مدخل فيها يحمل رابط مصدره الرقمي/g, '');
    html = html.replace(/<th[^>]*>مداخله الخام<\/th>/g, '');
    html = html.replace(/<td[^>]*>[٠-٩٬]+<\/td>(?=\s*<td[^>]*>(?:غير مثبتة|Arabic-English))/g, '');
    html = html.replace(/digital text Tufts\/Perseus CC BY-SA 3\.0 US via Hawramani/g, 'digital text CC BY-SA 3.0');
    html = html.replace(/٩٬٢٨٠ اقتباس معنى أُثبتت حرفيته آليًا، كلها بلا استثناء/g, 'اقتباسات معانٍ منقولة من معاجم مسمّاة');
    html = html.replace(/٩٬٠٠٨ جذرًا قورنت معاجمه بعضها ببعض/g, 'مقارنة حضور الجذر في المعاجم التسعة');
  }
  html = html
    .replace(/<div class="stat"><b>(?:٩٬٢٧٤|٣٤٬٨٨٤|9,274|34,884)<\/b>[\s\S]*?<\/div>/g, '')
    .replace(/<li><strong>(?:الخلاف بطرفيه|Disagreement is shown on both sides):<\/strong>[\s\S]*?<\/li>/g, '')
    .replace(/٩٬٢٧٤ جذرًا له مدخل معنى[^<]*/g, 'مداخل المعاني منقولة من معاجم مسمّاة، وملخّصها بالمعنى موسوم «مسودة — لم تُراجَع».')
    .replace(/9,274 roots have a meaning entry[^<]*/g, 'Meaning entries are quoted from named lexicons; paraphrased summaries are labelled unreviewed drafts.')
    .replace(/<li>التغطية نسبية[^<]*<\/li>/g, '')
    .replace(/<li>Coverage is relative[^<]*<\/li>/g, '');
  return stripHtmlComments(scrubPublicText(html));
}

const DROP_KEYS = new Set([
  'phase','builtAt','method','schemaVersion','shardKey','sourceIds','sourceId',
  'datasetSourceId','hawramaniBook','digitalSource','registerBasis','datingBasis',
  'locationStatus','editionStatus','pageStatus','sourceUrl','sourceFile',
  'rawDatasetEntries','totalEntriesNote','reviewStatusNote','needsReview',
  'draftUnreviewed','withEditorial','sha256','githubHead','syncEntries',
  'publishState','coveragePct','gold','goldCorrect','goldCovered','wrong',
  'wrongTokens','override','qualityScore','completenessAverage','reviewTotal',
  'conflictTotal','conflictResolved','missingGaps','versionLayers','versionFiles',
  'lineageChains','lineageGaps','inventory','entryCriteria','limitations',
  'unsupportedTypes','authenticityStatus','verifiedBy','reviewStatus',
  'conflicts','gaps','gapItems','heldHeads','held','audit','admin','owner','registry','methods','frequency','accuracy','completeness','distinctCompleteness','errorClasses','topUnknown','features','querySet','ranking','cases','suraDistribution','keyMethod','ambiguity',
  'fieldCompleteness','legacyPosMapping','unmappedLegacyPosTokens'
]);
const SOURCE_LABELS = {
  'SRC-DICT-MUFRADAT': 'المفردات في غريب القرآن', 'SRC-DICT-TAJ': 'تاج العروس',
  'SRC-DICT-LISAN': 'لسان العرب', 'SRC-DICT-MUHKAM': 'المحكم والمحيط الأعظم',
  'SRC-DICT-SIHAH': 'الصحاح', 'SRC-DICT-ASAS': 'أساس البلاغة',
  'SRC-DICT-QAMUS': 'القاموس المحيط', 'SRC-DICT-AYN': 'كتاب العين',
  'SRC-DICT-ENGLISH': 'Lane — Arabic-English Lexicon',
  'SRC-LEXICON-DATASET-HF': 'معاجم مسمّاة', 'SRC-PROJECT-MEANING-SUMMARIES': 'ملخّصات أرومة',
  'SRC-QURAN-CORPUS-DD': 'المدوّنة القرآنية', 'SRC-QURAN-TEXT-SIMPLE': 'نص المصحف',
  'SRC-AR-WIKISOURCE-CC-BY-SA': 'ويكي مصدر العربية', 'SRC-PROJECT-VERIFIED': 'موثّق في أرومة',
  'SRC-PROJECT-ORIGINAL': 'أرومة', 'SRC-HADITH-AR-WIKISOURCE': 'ويكي مصدر العربية',
  'SRC-INSC-AR-WIKIPEDIA-OLD-ARABIC': 'مصدر منسوب'
};
function sanitize(value, key = '') {
  if (Array.isArray(value)) return value.map(v => sanitize(v, key));
  if (!value || typeof value !== 'object') {
    if (typeof value === 'string') {
      if (/data\/raw|scripts\/|docs\/|Phase \d|phase \d/i.test(value)) return '';
      if (/hawramani|huggingface|divinediscourses/i.test(value)) {
        /* Keep proven attribution (e.g. Lane print edition) and strip only
           the internal digital-source mechanics naming it. */
        const kept = value
          .replace(/;\s*digital text[^;]*$/i, '; digital text CC BY-SA 3.0')
          .replace(/\(Hawramani:[^)]*\)/g, '')
          .replace(/hawramani|huggingface|divinediscourses/gi, 'المصدر الرقمي')
          .replace(/\s{2,}/g, ' ').trim();
        if (!kept || kept === 'المصدر الرقمي') return '';
        value = kept;
      }
      value = value
        .replace(/مقتطف معجمي مسجل؛ الطبعة والمجلد والصفحة غير مسجلة/g,
          'مقتطف معجمي من مصدر رقمي موثّق؛ لا طبعة مطبوعة معلنة له')
        .replace(/الطبعة(?:\/الموضع| والموضع) لكل سجل غير مسجلين/g,
          'لا طبعة مطبوعة معلنة ولا موضع مطبوع لكل سجل')
        .replace(/غير مسجل — معنى لمّة مسجل في بيانات المشروع\/المدوّنة، لا مدخل طبعة معجم/g,
          'لا مدخل طبعة — معنى لمّة مسجل في بيانات المشروع، لا مدخل طبعة معجم');
      let cleaned = value.replace(/SRC-[A-Z0-9-]+/g, m => SOURCE_LABELS[m] || 'مصدر منسوب');
      if (!['file','path','url','href'].includes(key)) {
        cleaned = cleaned.replace(/data\/[A-Za-z0-9_\/-]+\.json/g, 'سجل البيانات');
      }
      return cleaned;
    }
    return value;
  }
  const out = {};
  for (const [k, v] of Object.entries(value)) {
    if (DROP_KEYS.has(k) || /gold|coverage/i.test(k)) continue;
    if (/^(?:source|sources)$/.test(k) && typeof v === 'string' &&
        /data\/|scripts\/|docs\/|hawramani|huggingface/i.test(v)) continue;
    out[k.replace(/SRC-[A-Z0-9-]+/g, m => SOURCE_LABELS[m] || 'مصدر منسوب')] = sanitize(v, k);
  }
  return out;
}
function copyData(p, dest = p) {
  const src = path.join(root, p);
  if (!fs.existsSync(src)) throw new Error('missing public data ' + p);
  if (fs.statSync(src).isDirectory()) {
    for (const e of fs.readdirSync(src, { withFileTypes: true })) {
      if (e.isDirectory()) copyData(path.join(p, e.name));
      else if (e.name.endsWith('.json')) copyData(path.join(p, e.name));
    }
    return;
  }
  let data = sanitize(JSON.parse(fs.readFileSync(src, 'utf8')));
  if (/^data\/[^/]+\/index\.json$/.test(p) && data.meta) {
    const keep = new Set(['name','declaration','books','options','formats','entityTypes',
      'packs','precache','dataLayers','install','offlinePage','lemmaDirectory',
      'dictionaryBooks','shards','totals','storageKey','caps','displayedExcerpts',
      'totalRoots','rootCount','verseCount']);
    for (const k of Object.keys(data.meta)) if (!keep.has(k)) delete data.meta[k];
    if (data.meta.declaration && /تغطية|اكتمال|جودة|فجوة|مراجعة بشرية|ذهب|gold|coverage/i.test(data.meta.declaration)) {
      data.meta.declaration = 'بيانات للاستعمال داخل أرومة، بمصادرها وتراخيصها المبيّنة في صفحة المصادر.';
    }
  }
  if (p === 'data/offline/index.json' && data.meta) {
    const publicLayers = new Set(['meanings','dictionary','lexicons','derivatives',
      'derivation','semantic','evidence','evolution','comparison','corpus',
      'literature','grammar','diacritization','advanced-search','lexical',
      'rich-roots','word-finder','root-finder','sentence-analyzer',
      'academic-export','research-workspace','offline','hadith-inscription.json']);
    if (data.meta.dataLayers && Array.isArray(data.meta.dataLayers.layers)) {
      data.meta.dataLayers.layers = data.meta.dataLayers.layers.filter(x => publicLayers.has(x.layer));
    }
    if (data.meta.precache) {
      data.meta.precache.cache = 'arumah-public-v1';
      for (const e of data.meta.precache.entries || []) {
        delete e.sha256;
        if (e.url === 'data/weights.json') e.url = 'data/pattern-counts.json';
        if (e.file === 'data/weights.json') e.file = 'data/pattern-counts.json';
      }
      delete data.meta.precache.note;
    }
    if (data.meta.runtime) data.meta.runtime.caches = ['arumah-public-v1','arumah-fonts-v1','arumah-packs-v1','arumah-data-v1'];
    delete data.meta.conflict;
    delete data.meta.sync;
    delete data.meta.markers;
    const publicFile = f => /^(?:index\.html|about\.html|methodology\.html|lab\.html|tools\.html|assets\/|data\/(?:roots\.json|quran\.json|word-index\.json|analyzer-lemmas\.json|patterns\.json|pattern-counts\.json|hadith-inscription\.json|meanings\/|dictionary\/|lexicons\/|layers\/|derivatives\/|derivation\/|semantic\/|evidence\/|evolution\/|comparison\/|corpus\/|literature\/|grammar\/|diacritization\/|advanced-search\/|lexical\/|rich-roots\/|word-finder\/|root-finder\/|sentence-analyzer\/|academic-export\/|research-workspace\/|offline\/))/.test(f);
    for (const pack of data.meta.packs || []) {
      pack.files = (pack.files || []).filter(x => publicFile(x.file.replace('data/weights.json', 'data/pattern-counts.json')))
        .map(x => ({ ...x, file: x.file.replace('data/weights.json', 'data/pattern-counts.json') }));
      pack.fileCount = pack.files.length;
      pack.bytes = pack.files.reduce((n, x) => n + (x.bytes || 0), 0);
      pack.description = String(pack.description || '')
        .replace(/والرسم المعرفي/g, '').replace(/ومنْشئ الاستعلامات/g, '')
        .replace(/ومنّشئ الاستعلامات/g, '').replace(/ومنشنئ الاستعلامات/g, '')
        .replace(/ومنْشئ/g, '').replace(/ومنشنئ/g, '')
        .replace(/منشئ الاستعلامات/g, '').replace(/وصفر النتائج/g, '')
        .replace(/الرسم المعرفي/g, '').replace(/\s+/g, ' ').trim();
    }
    if (data.meta.dataLayers && Array.isArray(data.meta.dataLayers.layers)) {
      data.meta.dataLayers.files = data.meta.dataLayers.layers.reduce((n, x) => n + (x.files || 0), 0);
      data.meta.dataLayers.bytes = data.meta.dataLayers.layers.reduce((n, x) => n + (x.bytes || 0), 0);
      delete data.meta.dataLayers.note;
    }
  }
  write(dest, JSON.stringify(data));
}

/* Cycle 5 perf (2026-12-30): extract the public index's inline CSS/JS
   to content-hashed external files, visitor bundle only (source
   index.html untouched). Invariants this preserves:
   - defer scripts in <head> download in parallel with the document
     and execute in document order after parsing, before
     DOMContentLoaded, so boot-guard still sees __ARUMAH_READY__ on
     DCL and replays early taps; each block stays its own file, so
     fault isolation between blocks is exactly as inline.
   - hashed names: /assets/* is HTTP-cached a day + SWR a week, so a
     stable name could pair new HTML with stale JS (the dead-button
     family); a changed block gets a new URL, unchanged blocks stay
     cached across publishes and repeat visits re-download only the
     document.
   - CSP unchanged: script-src/style-src already allow 'self'; the
     index's inline hashes drop to zero.
   - the generated SWs (root + assets fallback) get the extracted
     files injected into PRECACHE_URLS below, and the offline meta
     lists them; source sw.js is untouched because source tests
     inventory its precache against source files, where these
     bundle-only files do not exist.
   Total first-load gzip is ~unchanged; the win is the document
   itself (~962KB -> ~89KB raw), parallel download and earlier
   render.
   Cycle 6 perf (2026-12-30): the JS blocks merge into ONE hashed
   file and JS/CSS get line-edge whitespace trimmed, cutting total
   first-load gzip and 7 requests.
   - Order preserved; each block is wrapped in try/catch that
     rethrows asynchronously, so a runtime fault in one block still
     cannot kill later blocks (isolation as separate files) while
     the error still surfaces in the console. Blocks must be IIFEs
     or a window.* assignment (asserted below): top-level
     let/const/function would change scope inside try, so a future
     block of another shape fails the build for re-review.
   - Trim removes only spaces/tabs at line starts/ends outside
     strings/templates/regexes (scanner mirrors stripJsComments);
     newlines stay, so ASI and line numbers are unchanged. The
     build asserts whitespace-insensitive canonical equality and
     equal line count per block, plus vm.Script syntax.
   - CSS: same line-edge trim, blank lines dropped; verbatim if
     comments or backslash-newline appear. Canonical equality
     (whitespace-free outside strings) asserted.
   - Declared cost: any block change re-downloads the whole JS
     file on repeat visits (was: only the changed block);
     unchanged repeat visits still download only the document.
   Cycle 7 perf/boot (2026-12-31): conservative whitespace minify
   of the merged JS and the CSS (no renaming, no code removal,
   strings/templates/regexes verbatim), boot-guard content-hashed
   like the other assets, and the SW precaches './' instead of
   'index.html' so first-visit precache revalidates the document
   the visitor just downloaded instead of downloading it twice.
   - JS minify is token-based: the build re-tokenizes the output
     and asserts the exact token sequence of the input, plus
     vm.Script syntax. Separators are kept wherever removing
     them could merge tokens or change ASI/restricted
     productions (return/yield/async newline, ++/--, word-word,
     statement-boundary newlines). A regex token containing a
     newline fails the build (scanner misclassification guard).
   - CSS minify removes only whitespace that cannot carry
     meaning in our subset: runs collapse to one space, space
     around {};,>~ and after ':' goes, final ';' before '}'
     goes. Descendant space (before ':' '.' '#' '[' '*') and
     calc() '+'/'-' spacing are never touched. Canonical
     (whitespace-free outside strings) equality asserted.
   - boot-guard ships hashed (immutable cache header in
     vercel.json) so a returning visitor can never pair a new
     page with a day-old guard; the unhashed name stays as an
     identical alias for old cached pages and the offline meta,
     but the new index and the SW precache use the hashed name. */
const extractedAssets = [];
/* One scanner, two modes: 'trim' drops line-edge spaces/tabs,
   'canon' drops all whitespace outside strings/regexes/comments
   (equivalence check for the trim). */
function jsScan(js, mode) {
  let out = '', i = 0, prev = '', lineStart = true;
  const skipString = j => {
    const q = js[j]; j++;
    while (j < js.length) {
      if (js[j] === '\\') { j += 2; continue; }
      if (q === '`' && js[j] === '$' && js[j + 1] === '{') {
        let d = 1; j += 2;
        while (j < js.length && d) {
          if (js[j] === '"' || js[j] === "'" || js[j] === '`') { j = skipString(j); continue; }
          if (js[j] === '{') d++; else if (js[j] === '}') d--;
          j++;
        }
        continue;
      }
      if (js[j] === q) return j + 1;
      j++;
    }
    return j;
  };
  const skipRegex = j => {
    let cls = false; j++;
    while (j < js.length) {
      if (js[j] === '\\') { j += 2; continue; }
      if (js[j] === '[') cls = true;
      else if (js[j] === ']') cls = false;
      else if (js[j] === '/' && !cls) { j++; while (/[a-z]/i.test(js[j] || '')) j++; return j; }
      else if (js[j] === '\n') return j;
      j++;
    }
    return j;
  };
  const regexAllowed = () => !prev || /[=(:,;!&|?{}\[\]+\-*%<>^~]/.test(prev) ||
    /(?:return|typeof|case|delete|void|in|of)$/.test(prev);
  while (i < js.length) {
    const c = js[i];
    if (c === '\n') { if (mode === 'trim') out += c; i++; lineStart = true; continue; }
    if (c === ' ' || c === '\t' || c === '\r') {
      let j = i; while (js[j] === ' ' || js[j] === '\t' || js[j] === '\r') j++;
      const edge = lineStart || js[j] === '\n' || j >= js.length;
      if (mode === 'trim' && !edge) out += js.slice(i, j);
      i = j; continue;
    }
    lineStart = false;
    if (js.startsWith('//', i)) {
      const e = js.indexOf('\n', i), end = e < 0 ? js.length : e;
      if (mode === 'trim') out += js.slice(i, end);
      i = end; continue;
    }
    if (js.startsWith('/*', i)) {
      const e = js.indexOf('*/', i + 2), end = e < 0 ? js.length : e + 2;
      if (mode === 'trim') out += js.slice(i, end);
      i = end; continue;
    }
    if (c === '"' || c === "'" || c === '`') {
      const j = skipString(i); out += js.slice(i, j); prev = 'x'; i = j; continue;
    }
    if (c === '/' && regexAllowed()) {
      const j = skipRegex(i); out += js.slice(i, j); prev = 'x'; i = j; continue;
    }
    out += c;
    prev = /[A-Za-z0-9_$]/.test(c) ? (prev + c).slice(-12) : c;
    i++;
  }
  return out;
}
function trimCss(css) {
  if (/\/\*|\\\n/.test(css)) return css; /* shape we do not trim */
  const canon = s => {
    let out = '', q = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { out += c; if (c === '\\') out += s[++i] || ''; else if (c === q) q = ''; continue; }
      if (c === '"' || c === "'") { q = c; out += c; continue; }
      if (!/\s/.test(c)) out += c;
    }
    return out;
  };
  const trimmed = css.split('\n').map(l => l.trim()).filter(Boolean).join('\n') + '\n';
  if (canon(css) !== canon(trimmed)) throw new Error('extract: CSS trim changed canonical form');
  return trimmed;
}

/* Cycle 7: token-based JS whitespace minifier (see header comment). */
function jsTokens(js) {
  const toks = [];
  let i = 0, ws = '';
  const wordCh = c => /[\p{L}\p{M}\p{N}_$\u200c\u200d]/u.test(c);
  const skipString = j => {
    const q = js[j]; j++;
    while (j < js.length) {
      if (js[j] === '\\') { j += 2; continue; }
      if (q === '`' && js[j] === '$' && js[j + 1] === '{') {
        let d = 1; j += 2;
        while (j < js.length && d) {
          if (js[j] === '"' || js[j] === "'" || js[j] === '`') { j = skipString(j); continue; }
          if (js[j] === '{') d++; else if (js[j] === '}') d--;
          j++;
        }
        continue;
      }
      if (js[j] === q) return j + 1;
      j++;
    }
    return j;
  };
  const skipRegex = j => {
    let cls = false; j++;
    while (j < js.length) {
      if (js[j] === '\\') { j += 2; continue; }
      if (js[j] === '[') cls = true;
      else if (js[j] === ']') cls = false;
      else if (js[j] === '/' && !cls) { j++; while (/[a-z]/i.test(js[j] || '')) j++; return j; }
      else if (js[j] === '\n') return j;
      j++;
    }
    return j;
  };
  const regexAllowed = () => {
    const p = toks[toks.length - 1];
    if (!p) return true;
    if (p.type === 'punct') return ![')', ']', '++', '--'].includes(p.text);
    if (p.type === 'word') return /^(return|typeof|case|delete|void|in|of|instanceof|new|yield|await|else|do)$/.test(p.text);
    return false;
  };
  const puncts = ['>>>=', '**=', '&&=', '||=', '??=', '...', '===', '!==', '>>>', '<<=', '>>=',
    '**', '=>', '==', '!=', '<=', '>=', '&&', '||', '??', '++', '--', '+=', '-=', '*=', '/=',
    '%=', '&=', '|=', '^=', '<<', '>>'];
  while (i < js.length) {
    const c = js[i];
    if (/\s/.test(c)) { ws += c; i++; continue; }
    if (js.startsWith('//', i)) { const e = js.indexOf('\n', i); i = e < 0 ? js.length : e; continue; }
    if (js.startsWith('/*', i)) {
      const e = js.indexOf('*/', i + 2), end = e < 0 ? js.length : e + 2;
      if (js.slice(i, end).includes('\n')) ws += '\n'; else ws += ' ';
      i = end; continue;
    }
    let type, j;
    if (c === '"' || c === "'" || c === '`') { type = 'string'; j = skipString(i); }
    else if (c === '/' && regexAllowed()) {
      type = 'regex'; j = skipRegex(i);
      if (js.slice(i, j).includes('\n')) throw new Error('extract: regex token spans newline; minify needs re-review');
    } else if (/[0-9]/.test(c) || (c === '.' && /[0-9]/.test(js[i + 1] || ''))) {
      type = 'number';
      const m = /^(?:0[xX][0-9a-fA-F_]+|0[bB][01_]+|0[oO][0-7_]+|(?:\d[\d_]*)?(?:\.\d[\d_]*)?(?:[eE][+-]?\d[\d_]*)?n?|\d[\d_]*n)/.exec(js.slice(i));
      j = i + (m ? m[0].length : 1);
    } else if (wordCh(c)) { type = 'word'; j = i; while (j < js.length && wordCh(js[j])) j++; }
    else if (c === '?' && js[i + 1] === '.' && !/[0-9]/.test(js[i + 2] || '')) { type = 'punct'; j = i + 2; }
    else {
      type = 'punct';
      const p = puncts.find(p => js.startsWith(p, i));
      j = i + (p ? p.length : 1);
    }
    toks.push({ type, text: js.slice(i, j), ws });
    ws = ''; i = j;
  }
  return toks;
}
function minifyJs(js) {
  const toks = jsTokens(js);
  const wordLike = t => ['word', 'number', 'string', 'regex'].includes(t.type);
  const canEnd = t => wordLike(t) || [')', ']', '}', '++', '--'].includes(t.text);
  let out = '';
  for (let k = 0; k < toks.length; k++) {
    const t = toks[k], a = toks[k - 1];
    if (a) {
      const hadNl = t.ws.includes('\n');
      let sep = '';
      if (hadNl && a.type === 'word' && /^(return|throw|break|continue|yield|async)$/.test(a.text)) sep = '\n';
      else if (hadNl && (a.text === '++' || a.text === '--' || t.text === '++' || t.text === '--')) sep = '\n';
      else if (hadNl && a.type === 'word' && a.text === 'let' && t.text === '[') sep = '\n';
      else if (hadNl && a.type === 'word' && a.text === 'static' && t.text === '{') sep = '\n';
      else if (hadNl && canEnd(a) && (wordLike(t) || t.text === '{') &&
               !(t.type === 'word' && /^(else|catch|finally|while|instanceof|in|of)$/.test(t.text)) &&
               !(a.type === 'word' && /^(else|do|try|finally)$/.test(a.text))) sep = '\n';
      else if ((a.type === 'word' || a.type === 'number') &&
               (t.type === 'word' || t.type === 'number')) sep = ' ';
      else if (a.type === 'regex' && t.type === 'word') sep = ' '; /* flags */
      else if (a.text.endsWith('+') && t.text.startsWith('+')) sep = ' ';
      else if (a.text.endsWith('-') && t.text.startsWith('-')) sep = ' ';
      else if (a.text.endsWith('/') && (t.text.startsWith('/') || t.text.startsWith('*'))) sep = ' ';
      else if (a.text.endsWith('<') && t.text.startsWith('!')) sep = ' ';
      else if (a.text === '?' && t.text.startsWith('.')) sep = ' ';
      else if (a.type === 'number' && t.text === '.') sep = ' ';
      out += sep;
    }
    out += t.text;
  }
  out += '\n';
  const again = jsTokens(out);
  if (again.length !== toks.length || again.some((t, k) => t.text !== toks[k].text)) {
    throw new Error('extract: JS minify changed token sequence');
  }
  new vm.Script(out);
  return out;
}
/* Cycle 7: CSS whitespace minifier, safe subset (see header comment). */
function minifyCss(css) {
  if (/\/\*|\\\n/.test(css)) return css; /* shape we do not minify */
  const canon = s => {
    let out = '', q = '';
    for (let i = 0; i < s.length; i++) {
      const c = s[i];
      if (q) { out += c; if (c === '\\') out += s[++i] || ''; else if (c === q) q = ''; continue; }
      if (c === '"' || c === "'") { q = c; out += c; continue; }
      if (!/\s/.test(c)) out += c;
    }
    return out;
  };
  const parts = css.split(/("[^"]*"|'[^']*')/);
  const min = parts.map(p => {
    if (p.startsWith('"') || p.startsWith("'")) return p;
    return p.replace(/\s+/g, ' ')
      .replace(/ ([{};,>~])/g, '$1')
      .replace(/([{};:,>~]) /g, '$1')
      .replace(/;}/g, '}');
  }).join('').trim() + '\n';
  if (canon(css).replace(/;}/g, '}') !== canon(min)) {
    throw new Error('extract: CSS minify changed canonical form');
  }
  return min;
}
let bootGuardFile = null;
let bootGuardContent = null;
function extractInlineAssets(html) {
  const assetName = (code, ext) =>
    'assets/app-' + createHash('sha256').update(code, 'utf8').digest('hex').slice(0, 16) + ext;
  const style = /<style>([\s\S]*?)<\/style>/.exec(html);
  if (!style || style.index > html.indexOf('</head>')) {
    throw new Error('extract: head <style> not found');
  }
  const css = minifyCss(trimCss(style[1].endsWith('\n') ? style[1] : style[1] + '\n'));
  const cssFile = assetName(css, '.css');
  write(cssFile, css);
  extractedAssets.push(cssFile);
  html = html.slice(0, style.index) +
    '<link rel="stylesheet" href="' + cssFile + '" />' +
    html.slice(style.index + style[0].length);
  const blocks = [];
  html = html.replace(/<script>([\s\S]*?)<\/script>\n?/g, (m, code) => {
    const js = code.endsWith('\n') ? code : code + '\n';
    new vm.Script(js); /* syntax check: fail the build, not the visitor */
    if (!/^\s*(?:\(|window\.)/.test(js)) {
      throw new Error('extract: script block is not an IIFE/window assignment; merge isolation needs re-review');
    }
    const trimmed = jsScan(js, 'trim');
    if (jsScan(js, 'canon') !== jsScan(trimmed, 'canon') ||
        js.split('\n').length !== trimmed.split('\n').length) {
      throw new Error('extract: JS trim changed canonical form');
    }
    blocks.push('try{\n' + trimmed + '}catch(e){setTimeout(function(){throw e;},0);}\n');
    return '';
  });
  if (!blocks.length) throw new Error('extract: no inline scripts found');
  if (/<script>/.test(html) || /<style>/.test(html)) {
    throw new Error('extract: inline script/style remains in public index');
  }
  const merged = minifyJs(blocks.join(''));
  const jsFile = assetName(merged, '.js');
  write(jsFile, merged);
  extractedAssets.push(jsFile);
  /* Cycle 7: boot-guard content-hashed like app assets (immutable
     header in vercel.json); unhashed alias written below. */
  bootGuardContent = minifyJs(scrubPublicText(stripJsComments(read('assets/boot-guard.js'))));
  bootGuardFile = 'assets/boot-guard-' +
    createHash('sha256').update(bootGuardContent, 'utf8').digest('hex').slice(0, 16) + '.js';
  write(bootGuardFile, bootGuardContent);
  extractedAssets.push(bootGuardFile);
  const anchor = '<script src="assets/boot-guard.js"></script>';
  if (!html.includes(anchor)) throw new Error('extract: boot-guard anchor not found');
  return html.replace(anchor, '<script src="' + bootGuardFile + '"></script>' +
    '\n    <script defer src="' + jsFile + '"></script>');
}
function injectPrecache(swText) {
  const anchor = 'var PRECACHE_URLS = [';
  if (!swText.includes(anchor)) throw new Error('extract: PRECACHE_URLS anchor not found');
  const entries = extractedAssets.filter(f => f !== bootGuardFile)
    .map(f => "\n  appUrl('" + f + "'),").join('');
  let out = swText.replace(anchor, anchor + entries);
  if (bootGuardFile) {
    if (!out.includes("appUrl('assets/boot-guard.js')")) {
      throw new Error('extract: SW boot-guard precache entry not found');
    }
    out = out.replace("appUrl('assets/boot-guard.js')", "appUrl('" + bootGuardFile + "')");
  }
  return out;
}

/* Public pages */
/* CYCLE5-SEO: static letter-page links in the homepage footer so a
   crawler reaches every letter/root page without relying on sitemap. */
{
  const letters = 'أبتثجحخدذرزسشصضطظعغفقكلمنهوي'.split('');
  /* CYCLE6-SEO: the ten roots with documented forms/senses also get a
     static homepage entry, so crawler and reader reach real root
     pages directly, not only through letter hubs. */
  const richRoots = ['ك-ت-ب', 'ع-ل-م', 'ح-ك-م', 'ر-ح-م', 'س-ف-ر',
    'ق-ل-م', 'د-ر-س', 'ف-ت-ح', 'ن-ص-ر', 'ش-ر-ب'];
  const nav = '<nav aria-label="تصفح الجذور بالحرف"><p>تصفح الجذور بالحرف: ' +
    letters.map(l => `<a href="letter/${encodeURIComponent(l)}.html">${l}</a>`).join(' · ') +
    '</p><p>جذور بمشتقات موثّقة: ' +
    richRoots.map(s => `<a href="root/${encodeURIComponent(s)}.html">الجذر ${s}</a>`).join(' · ') +
    '</p></nav>';
  const html = extractInlineAssets(transformIndex(read('index.html')));
  if (!html.includes('</footer>')) throw new Error('letter nav: footer anchor missing');
  /* CYCLE7-SEO: the homepage was the only public page with no JSON-LD
     (root/letter/about/lab/tools/methodology all carry it) while it is
     absent from search results. Real facts only, same author form as
     the methodology/tools builders; no SearchAction is invented. */
  const homeLd = '<script type="application/ld+json">' + JSON.stringify({
    '@context': 'https://schema.org', '@graph': [
      { '@type': 'WebSite', name: 'أرومة', url: 'https://arumah.vercel.app/',
        inLanguage: 'ar', isAccessibleForFree: true,
        description: 'أرومة — قاموس ومستكشف جذور الكلمات العربية: ابحث بكلمة أو جذر أو جملة لتصل إلى اقتباس معجمي حرفي حيث وُجد، وملخّص موسوم «مسودة — لم تُراجَع»، ومشتقات وآيات. مجاني وبدون إعلانات، ويعمل دون اتصال.',
        author: { '@type': 'Person', name: 'Eng. Ahmed AbdelMaksoud', alternateName: 'مهندس أحمد عبد المقصود' } },
      { '@type': 'DefinedTermSet', name: 'أرومة — مرجع جذور العربية',
        url: 'https://arumah.vercel.app/', inLanguage: 'ar' }] })
    .replace(/</g, '\\u003c') + '</script>';
  if (!html.includes('</head>')) throw new Error('homepage JSON-LD: head anchor missing');
  write('index.html', html.replace('</head>', homeLd + '</head>')
    .replace('</footer>', nav + '</footer>'));
}
write('about.html', simplifyPublicPage(read('about.html'), 'about'));
write('methodology.html', simplifyPublicPage(read('methodology.html'), 'methodology'));
write('lab.html', stripHtmlComments(read('lab.html')));
write('tools.html', stripHtmlComments(read('tools.html')));
copy('robots.txt'); /* sitemap.xml generated with root pages below */
/* Icons are binary and the snapshot push to GitHub is UTF-8 only, so the
   current icon files never reach the Vercel build root (ENOENT icon.webp
   broke production builds 2026-12-27). They ship as text in
   icons.base64.json, which is the production reference: written here
   byte-identical after a sha256 integrity check, and never overwritten
   by a source-tree binary — the repository still carries a stale
   pre-redesign assets/icon-192.png that broke the next build when a
   drift check compared against it. Drift between the local source icons
   and the embedded copy is guarded locally in test-public-stages.mjs,
   where the source tree is canonical. */
{
  const icons = JSON.parse(read('icons.base64.json'));
  for (const [p, entry] of Object.entries(icons)) {
    const bytes = Buffer.from(entry.base64, 'base64');
    if (createHash('sha256').update(bytes).digest('hex') !== entry.sha256) {
      throw new Error(`icon integrity: ${p} in icons.base64.json fails its sha256`);
    }
    const d = path.join(out, p);
    fs.mkdirSync(path.dirname(d), { recursive: true });
    fs.writeFileSync(d, bytes);
  }
}

/* Service worker: same behaviour, public cache name without version leak in
   page copy; precache only allowlisted public files. */
let sw = read('sw.js')
  .replace(/arumah-static-v\d+/g, 'arumah-public-v1')
  .replace(/data\/weights\.json/g, 'data/pattern-counts.json');
write('sw.js', stripJsComments(injectPrecache(sw)));

/* Icon PNGs are deliberately absent here: written from icons.base64.json
   above, so a stale binary in the source tree cannot overwrite them. */
for (const p of [
  'assets/boot-guard.js','assets/manifest.json','assets/offline.html',
  'assets/about.css','assets/about.js',
  'assets/analyzer-core.js','assets/lab.js','assets/tools.js','assets/stages.css',
  'assets/public-core.js','assets/copy.js'
]) if (fs.existsSync(path.join(root, p))) {
  if (p === 'assets/boot-guard.js' && bootGuardContent) {
    write(p, bootGuardContent); /* alias for old cached pages/offline meta */
  } else if (p === 'assets/about.js') {
    write(p, scrubPublicText(stripJsComments(read(p).replace(/\/\* قياس محلي اختياري[\s\S]*?(?=\}\)\(\);)/, ''))));
  } else if (p.endsWith('.js') || p.endsWith('.css') || p.endsWith('.html')) write(p, scrubPublicText(p.endsWith('.js') ? stripJsComments(read(p)) : p.endsWith('.html') ? stripHtmlComments(read(p)) : read(p).replace(/\/\*[\s\S]*?\*\//g, ' ')));
  else copy(p);
}
if (fs.existsSync(path.join(root, 'assets/sw.js'))) {
  write('assets/sw.js', scrubPublicText(stripJsComments(injectPrecache(read('assets/sw.js').replace(/arumah-static-v\d+/g, 'arumah-public-v1')))));
}

/* Allowlisted visitor data only. */
for (const p of [
  'data/roots.json','data/quran.json','data/word-index.json',
  'data/analyzer-lemmas.json','data/patterns.json',
  'data/hadith-inscription.json',
  'data/meanings','data/dictionary','data/lexicons','data/layers','data/derivatives',
  'data/derivation','data/semantic','data/evidence','data/evolution',
  'data/comparison','data/corpus','data/literature','data/grammar',
  'data/diacritization','data/advanced-search','data/lexical','data/rich-roots',
  'data/word-finder','data/root-finder','data/sentence-analyzer',
  'data/academic-export','data/research-workspace','data/offline'
]) copyData(p);
copyData('data/weights.json', 'data/pattern-counts.json');

/* A short public licence notice: legally required attribution stays public,
   internal source mechanics do not. */
write('LICENSES.txt', [
  'أرومة — المصادر والتراخيص',
  'النص القرآني: ملك عام، ويُعرض بنصه الحرفي.',
  'المعاجم العربية التسعة مذكورة بأسمائها ومؤلفيها في صفحة المصادر؛ مجموعة البيانات الرقمية للمقتطفات مرخصة GPL-3.0، والمصدر الرقمي موثّق بلا طبعة مطبوعة معلنة للمعاجم العربية الثمانية فلا تُنسب لها طبعة أو صفحة؛ طبعة Lane وحدها مثبتة (London 1863-93).',
  'Lane, Arabic-English Lexicon: CC BY-SA 3.0 مع النسبة.',
  'الشواهد الأدبية من ويكي مصدر العربية: الأعمال الأصلية ملك عام والتفريغ CC BY-SA 4.0 مع النسبة.',
  'المواد القديمة مجهولة الترخيص مقيدة ولا يُعاد نشرها بلا إذن.',
  'شواهد التكملة والعباب للصغاني والمحيط في اللغة لابن عباد: نصوص تراثية ملك عام منسوبة لمعاجمها ومؤلفيها؛ معجم الدوحة التاريخي إحالة فقط ولا يُنسخ نصه.',
  'كود أرومة وبياناتها الأصلية ملك مهندس أحمد عبد المقصود.',
  ''
].join('\n'));

/* Discovery: one indexable static page per root + letter hubs, generated
   at build time from the sanitized bundle data itself (never pushed as
   files, never precached). No inline script/style: CSP stays untouched. */
{
  const esc = s => String(s ?? '').replace(/[&<>"']/g, c =>
    ({ '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[c]));
  const clip = (s, n) => { s = String(s || '').trim(); return s.length > n ? s.slice(0, n).trim() + '…' : s; };
  const arNum = n => Number(n).toLocaleString('ar-EG');
  const outJson = p => JSON.parse(fs.readFileSync(path.join(out, p), 'utf8'));
  const roots = outJson('data/roots.json');
  const meaningByRoot = new Map();
  for (const f of fs.readdirSync(path.join(out, 'data/meanings'))) {
    if (f === 'index.json') continue;
    for (const m of outJson('data/meanings/' + f).meanings || []) meaningByRoot.set(m.root, m);
  }
  const presenceByRoot = new Map();
  const entriesByRoot = new Map();
  const crossRefsByRoot = new Map();
  for (const f of fs.readdirSync(path.join(out, 'data/dictionary'))) {
    if (f === 'index.json') continue;
    for (const r of outJson('data/dictionary/' + f).roots || []) {
      presenceByRoot.set(r.root, [...new Set((r.entries || []).map(e => e.bookId).filter(Boolean))]);
      entriesByRoot.set(r.root, r.entries || []);
      crossRefsByRoot.set(r.root, r.rootCrossReferences || []);
    }
  }
  /* Cycle 3 (2026-12-27): root pages were thin (~250 unique chars).
     Enrich them only from the sanitized bundle data itself: verbatim
     attributed lexicon excerpts, attested Qur'anic lemmas, sample verse
     text copied untouched from the data, recorded cross-references and
     same-prefix roots. Nothing invented, no internal surface, no inline
     script/style. */
  /* CYCLE4-CITE: citation metadata from the bundle's own dictionary
     index (proven digital source; only Lane has a proven print
     edition, London 1863-93, and no page is ever invented). */
  const bookMetaByName = new Map(
    (outJson('data/dictionary/index.json').meta.books || []).map(b => [b.book, b]));
  const LANE_BOOK = 'المعجم العربي الإنجليزي';
  const laneEditionProven = !!((bookMetaByName.get(LANE_BOOK) || {}).printEdition || '')
    .includes('London 1863-93');
  const bookHeading = book => book === LANE_BOOK && laneEditionProven
    ? 'المعجم العربي الإنجليزي — Lane, Arabic-English Lexicon (London 1863-93)'
    : book;
  const citeNote = book => book === LANE_BOOK && laneEditionProven
    ? 'نقل حرفي من Lane, Arabic-English Lexicon، طبعة London 1863-93 المثبتة؛ النص الرقمي CC BY-SA 3.0 مع النسبة، ولا تُنسب صفحة.'
    : 'نقل حرفي من مصدر رقمي موثّق (مجموعة البيانات GPL-3.0 مع النسبة) بلا طبعة مطبوعة معلنة، فلا تُنسب طبعة أو صفحة.';
  const excerptsByRoot = new Map();
  for (const f of fs.readdirSync(path.join(out, 'data/lexicons'))) {
    if (f === 'index.json') continue;
    for (const r of outJson('data/lexicons/' + f)) excerptsByRoot.set(r.root, r.excerpts || []);
  }
  const lemmasByRoot = new Map();
  for (const f of fs.readdirSync(path.join(out, 'data/derivatives'))) {
    if (f === 'index.json') continue;
    for (const r of outJson('data/derivatives/' + f)) lemmasByRoot.set(r.root, r.lemmas || []);
  }
  const quranData = outJson('data/quran.json');
  const quranByRoot = quranData.byRoot || {};
  const quranVerses = quranData.verses || {};
  const INTERNAL_TEXT = /gold\.|SRC-[A-Z]|Phase \d|hawramani|huggingface|ownerPanel|dashboard|analytics|benchmark/i;
  const normText = s => String(s || '').replace(/\s+/g, '').replace(/…$/, '');
  const slugOf = r => (r.letters || []).join('-');
  const sorted = [...roots].sort((a, b) => slugOf(a).localeCompare(slugOf(b), 'ar'));
  const byLetter = new Map();
  const byPrefix = new Map();
  const rootSlugSet = new Set(sorted.map(slugOf));
  for (const r of sorted) {
    const L = r.letters[0];
    if (!byLetter.has(L)) byLetter.set(L, []);
    byLetter.get(L).push(r);
    const prefix = r.letters.slice(0, 2).join('-');
    if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
    byPrefix.get(prefix).push(slugOf(r));
  }
  const SITE = 'https://arumah.vercel.app';
  const footer = `<footer><p class="name">مهندس أحمد عبد المقصود</p>` +
    `<p>Eng. Ahmed AbdelMaksoud — Developer and Designer · صانع البرنامج كاملًا</p>` +
    `<p><a href="tel:+201202224118">01202224118</a> · <a href="../methodology.html">المصادر والتراخيص</a> · <a href="../">أرومة</a></p></footer>`;
  const head = (title, desc, canonical, extra = '') =>
    `<!DOCTYPE html>\n<html lang="ar" dir="rtl"><head><meta charset="utf-8">` +
    `<meta name="viewport" content="width=device-width, initial-scale=1">` +
    `<title>${esc(title)}</title><meta name="description" content="${esc(desc)}">` +
    `<link rel="canonical" href="${canonical}">` +
    `<meta property="og:type" content="article"><meta property="og:title" content="${esc(title)}">` +
    `<meta property="og:description" content="${esc(desc)}"><meta property="og:url" content="${canonical}">` +
    `<meta property="og:locale" content="ar_EG"><meta property="og:site_name" content="أرومة">` +
    `<meta name="twitter:card" content="summary"><meta name="twitter:title" content="${esc(title)}">` +
    `<meta name="twitter:description" content="${esc(desc)}">` +
    `<meta property="og:image" content="${SITE}/assets/icon-512.png">` +
    `<link rel="icon" href="../icon.webp"><link rel="stylesheet" href="../assets/about.css">${extra}</head>`;
  const sitemapUrls = [
    [SITE + '/', '1.0'], [SITE + '/about.html', '0.8'], [SITE + '/lab.html', '0.8'],
    [SITE + '/methodology.html', '0.8'], [SITE + '/tools.html', '0.8']
  ];
  let rootPages = 0, noindexPages = 0;
  const provenSummaryByRoot = new Set(); /* CYCLE7-CITE: for letter hints */
  sorted.forEach((r, i) => {
    const slug = slugOf(r);
    const m = meaningByRoot.get(slug);
    const books = presenceByRoot.get(slug) || [];
    const gloss = r.gloss || '';
    const summary = m ? clip(m.summary, 420) : '';
    /* Up to 3 verbatim excerpts from distinct named lexicons, Lane last,
       skipping any that merely repeat the meaning quote already shown. */
    const quoteNorm = normText(m && m.quote);
    /* CYCLE5-CITE-A: normalized match (diacritics/tatweel/punct/space
       stripped) — summary is the quote's own text, shown once verbatim.
       CYCLE7-CITE: orthographic variants of the same word also fold
       (أإآٱ/ا، ة/ه، ى/ي، ؤ/و، ئ/ي) — spelling, never a different word. */
    const normLoose = s => String(s || '').replace(/[\u064B-\u0652\u0670\u0640]/g, '')
      .replace(/[أإآٱ]/g, 'ا').replace(/ة/g, 'ه').replace(/ى/g, 'ي')
      .replace(/ؤ/g, 'و').replace(/ئ/g, 'ي')
      .replace(/[^\u0621-\u064A]/g, '');
    const verbatimSummary = !!(m && m.quote && m.summary &&
      (String(m.quote).trim().includes(String(m.summary).trim()) ||
       (normLoose(m.summary).length >= 8 &&
        normLoose(m.quote).includes(normLoose(m.summary)))));
    /* CYCLE6-CITE: the displayed summary may also occur verbatim
       (normalized) inside a named lexicon excerpt that this page
       actually displays (clip 400). Then the attributed excerpt is
       the citation and the draft summary card is not shown at all;
       every other summary keeps its «مسودة — لم تُراجَع» label. */
    const summaryNorm = normLoose(summary.replace(/…$/, ''));
    let verbatimExcerpt = null;
    if (!verbatimSummary && summaryNorm.length >= 8) {
      for (const e of excerptsByRoot.get(slug) || []) {
        const text = String(e.text || '').trim();
        if (!e.book || text.length < 40) continue;
        if (INTERNAL_TEXT.test(text) || INTERNAL_TEXT.test(e.book)) continue;
        if (normLoose(clip(text, 400)).includes(summaryNorm)) {
          verbatimExcerpt = { book: e.book, text: clip(text, 400) };
          break;
        }
      }
    }
    /* CYCLE7-CITE: a summary assembled clause by clause from named
       lexicons is proven when EVERY clause (split on . ؛ ،, each at
       least 8 normalized letters, no clause dropped) occurs verbatim
       (normalized as above) inside text this page actually displays:
       the attributed quote (clip 600) or a forced excerpt (clip 400,
       at most 3). Then those attributed texts are the citation and
       the draft card is not shown; any unproven clause keeps the
       «مسودة — لم تُراجَع» label on the whole summary. Summaries
       carrying digits/Latin are excluded here: normalization strips
       them, so it cannot prove them. */
    const provingExcerpts = [];
    const provingBooks = [];
    if (!verbatimSummary && !verbatimExcerpt && summary &&
        !/[0-9٠-٩A-Za-z]/.test(summary)) {
      const parts = summary.replace(/…$/, '').split(/[.؛،\n]/)
        .filter(p => normLoose(p));
      if (parts.length >= 2 && parts.every(p => normLoose(p).length >= 8)) {
        const need = new Set(parts.keys());
        if (m && m.quote) {
          const qn = normLoose(clip(m.quote, 600));
          for (const i of [...need]) if (qn.includes(normLoose(parts[i]))) need.delete(i);
          if (need.size < parts.length && m.book) provingBooks.push(m.book);
        }
        for (const e of excerptsByRoot.get(slug) || []) {
          if (!need.size || provingExcerpts.length >= 3) break;
          const text = String(e.text || '').trim();
          if (!e.book || text.length < 40) continue;
          if (INTERNAL_TEXT.test(text) || INTERNAL_TEXT.test(e.book)) continue;
          const en = normLoose(clip(text, 400));
          const hit = [...need].filter(i => en.includes(normLoose(parts[i])));
          if (hit.length) {
            hit.forEach(i => need.delete(i));
            provingExcerpts.push({ book: e.book, text: clip(text, 400) });
            if (!provingBooks.includes(e.book)) provingBooks.push(e.book);
          }
        }
        if (need.size) { provingExcerpts.length = 0; provingBooks.length = 0; }
      }
    }
    const clauseProven = provingBooks.length > 0;
    const summaryIsVerbatim = verbatimSummary || !!verbatimExcerpt || clauseProven;
    if (summaryIsVerbatim) provenSummaryByRoot.add(slug);
    const pickedExcerpts = [];
    const seenBooks = new Set();
    if (verbatimExcerpt) {
      seenBooks.add(verbatimExcerpt.book);
      pickedExcerpts.push(verbatimExcerpt);
    }
    for (const e of provingExcerpts) {
      seenBooks.add(e.book);
      pickedExcerpts.push(e);
    }
    const excerptPool = [...(excerptsByRoot.get(slug) || [])]
      .sort((a, b) => (a.book === 'المعجم العربي الإنجليزي') - (b.book === 'المعجم العربي الإنجليزي'));
    for (const e of excerptPool) {
      if (pickedExcerpts.length >= 3) break;
      const text = String(e.text || '').trim();
      if (!e.book || seenBooks.has(e.book) || text.length < 40) continue;
      if (INTERNAL_TEXT.test(text) || INTERNAL_TEXT.test(e.book)) continue;
      const exNorm = normText(text);
      if (quoteNorm.length >= 20 &&
          (exNorm.includes(quoteNorm.slice(0, 50)) || quoteNorm.includes(exNorm.slice(0, 50)))) continue;
      seenBooks.add(e.book);
      pickedExcerpts.push({ book: e.book, text: clip(text, 400) });
    }
    /* CYCLE5-CITE-B: search/OG/JSON-LD surface is the attributed
       verbatim quote; the draft summary stays labelled in the body. */
    let desc = clip(gloss ||
      (m && m.quote ? `نقل حرفي من ${m.book}: ${clip(m.quote, 130)}` :
        summaryIsVerbatim && summary
          ? `معناه منقول حرفيًا من ${(provingBooks.length ? provingBooks : [verbatimExcerpt.book]).join(' و')}: ${summary}` :
        summary ? `ملخّص بالمعنى لم يُراجَع: ${summary}` : '') ||
      `الجذر ${slug} في أرومة: معناه من المعاجم المسمّاة وآياته ومشتقاته.`, 160);
    if (desc.length < 90 && pickedExcerpts.length) {
      desc = clip(desc + ' — ' + pickedExcerpts[0].text, 160);
    }
    const canonical = `${SITE}/root/${encodeURIComponent(slug)}.html`;
    const noMeaning = !m && !gloss;
    if (noMeaning) noindexPages++; else sitemapUrls.push([canonical, '0.6']);
    const prev = sorted[i - 1], next = sorted[i + 1];
    const nav = `<p class="note">` +
      (prev ? `<a href="${encodeURIComponent(slugOf(prev))}.html">← الجذر ${esc(slugOf(prev))}</a> · ` : '') +
      `<a href="../letter/${encodeURIComponent(r.letters[0])}.html">جذور حرف ${esc(r.letters[0])}</a>` +
      (next ? ` · <a href="${encodeURIComponent(slugOf(next))}.html">الجذر ${esc(slugOf(next))} ←</a>` : '') + `</p>`;
    let body = '';
    if (gloss) body += `<section><h2>المعنى</h2><div class="card"><p>${esc(gloss)}</p><p class="note">صياغة تحريرية مختصرة — مسودة، لم تُراجَع؛ النص الحرفي المنسوب لمعجمه أسفل.</p></div></section>`;
    if (m) {
      /* CYCLE4-CITE: draft label stays on the paraphrase summary only;
         the verbatim quote carries its own full citation note. */
      const label = m.summaryType === 'editorial'
        ? 'ملخّص تحريري — مسودة، لم تُراجَع'
        : 'ملخّص بالمعنى — مسودة، لم تُراجَع';
      body += `<section><h2>المعنى من المعاجم</h2>`;
      if (!summaryIsVerbatim) body += `<div class="card"><p>${esc(summary)}</p>` +
        `<p class="note">${label} · المصدر: ${esc(m.book || 'معجم مسمّى')}.</p></div>`;
      if (m.quote) body += `<div class="card"><h3>اقتباس حرفي من ${esc(bookHeading(m.book || 'المعجم'))}</h3>` +
        `<p>${esc(clip(m.quote, 600))}</p><p class="note">${esc(citeNote(m.book))}</p></div>`;
      body += `</section>`;
    }
    if (noMeaning) body += `<section><div class="limits"><p>لا مدخل معنى مسجل لهذا الجذر في المعاجم التسعة المعتمدة عندنا — لا يُخترع له معنى بلا مصدر. صفحة الجذر في أرومة تعرض ما هو مسجل عنه.</p></div></section>`;
    if (pickedExcerpts.length) {
      /* CYCLE4-CITE: Lane excerpts carry the proven edition in the
         heading; the licence/attribution note names GPL-3.0/CC BY-SA. */
      body += `<section><h2>من نصوص المعاجم</h2>` + pickedExcerpts.map(e =>
        `<div class="card"><h3>${esc(bookHeading(e.book))}</h3><p>${esc(e.text)}</p></div>`).join('') +
        `<p class="note">مقتطفات حرفية منقولة من مصادرها الرقمية الموثّقة مع النسبة (مجموعة البيانات GPL-3.0؛ نص Lane الرقمي CC BY-SA 3.0)، ولا تُنسب لها طبعة مطبوعة أو صفحة إلا طبعة Lane المثبتة في عنوانها؛ نصوصها كاملة في صفحة الجذر.</p></section>`;
    }
    if (Array.isArray(r.forms) && r.forms.length) {
      body += `<section><h2>مشتقاته الموثّقة</h2><ul>` + r.forms.map(f =>
        `<li><b>${esc(f.word)}</b> — ${esc(f.type)}${f.pattern ? '، وزن ' + esc(f.pattern) : ''}` +
        `${f.meaning ? ': ' + esc(f.meaning) : ''}</li>`).join('') + `</ul>`;
      if (Array.isArray(r.senses) && r.senses.length) {
        body += `<h3>معانيه المسجلة</h3><ul>` + r.senses.map(s =>
          `<li>${esc(s.text)} <span class="note">(${esc(s.source || 'مسودة — لم تُراجَع')})</span></li>`).join('') + `</ul>`;
      }
      body += `</section>`;
    } else {
      const lemmas = (lemmasByRoot.get(slug) || []).slice(0, 8);
      if (lemmas.length) {
        body += `<section><h2>ألفاظه الواردة في القرآن</h2><ul>` + lemmas.map(l =>
          `<li><b>${esc(l.word)}</b>${l.pos ? ' — ' + esc(l.pos) : ''}` +
          `${l.pattern ? '، وزن ' + esc(l.pattern) : ''}` +
          `${l.count ? '؛ ورد ' + arNum(l.count) + ' مرة' : ''}` +
          `${l.firstVerse ? '، أول موضع ' + esc(l.firstVerse.split(':').map(arNum).join(':')) : ''}</li>`).join('') +
          `</ul><p class="note">ألفاظ موثّقة من المدوّنة القرآنية بعدّها وأول مواضعها.</p></section>`;
      }
    }
    if (books.length) {
      const headwords = (entriesByRoot.get(slug) || [])
        .filter(e => e.bookId && e.headword)
        .map(e => [e.bookId, e.headword]);
      const distinctHeadwords = new Set(headwords.map(([, h]) => h));
      body += `<section><h2>حضوره في المعاجم</h2><p>حاضر في ${arNum(books.length)} من المعاجم التسعة: ${esc(books.join('، '))}.</p>` +
        (distinctHeadwords.size > 1
          ? `<p>صيغة مدخله في المعاجم: ${headwords.slice(0, 9).map(([b, h]) => esc(b) + ' «' + esc(h) + '»').join(' · ')}.</p>`
          : '') + `</section>`;
    }
    const verseRefs = quranByRoot[slug] || [];
    const verseCount = verseRefs.length;
    if (verseCount) {
      const samples = [];
      for (const ref of verseRefs.slice(0, 24)) {
        if (samples.length >= 3) break;
        const text = quranVerses[ref];
        if (text && text.length <= 340) samples.push([ref, text]);
      }
      body += `<section><h2>في القرآن</h2><p>يرد هذا الجذر في ${arNum(verseCount)} آية بحسب عدّ أرومة، وآياته بنصها الحرفي في صفحة الجذر.</p>` +
        (samples.length ? `<h3>من آياته</h3>` + samples.map(([ref, text]) =>
          `<div class="card"><p>${esc(text)}</p>` +
          `<p class="note">الآية ${esc(ref.split(':').map(arNum).join(':'))} — نصها حرفي كما في بيانات المصحف.</p></div>`).join('') : '') +
        `</section>`;
    }
    {
      const KIND_LABEL = {
        synonym: 'مرادف مسجل', antonym: 'ضد مسجل', addad: 'من الأضداد',
        hypernym: 'أعمّ منه', hyponym: 'أخصّ منه',
        'variant-dispute': 'صيغة مرتبطة', 'related-attribution': 'صيغة مرتبطة',
        'attribution-note': 'ملاحظة نسبة',
        'near-meaning': 'معنى قريب (تصنيف تحريري)'
      };
      const KIND_ORDER = Object.keys(KIND_LABEL);
      const seenTargets = new Set();
      const related = (crossRefsByRoot.get(slug) || [])
        .filter(x => x.targetRoot && x.targetRoot !== slug &&
          rootSlugSet.has(x.targetRoot) && KIND_LABEL[x.kind] &&
          !seenTargets.has(x.targetRoot) && seenTargets.add(x.targetRoot))
        .sort((a, b) => KIND_ORDER.indexOf(a.kind) - KIND_ORDER.indexOf(b.kind))
        .slice(0, 6);
      const prefixGroup = byPrefix.get(r.letters.slice(0, 2).join('-')) || [];
      const selfAt = prefixGroup.indexOf(slug);
      const neighbours = [];
      for (let d = 1; neighbours.length < 8 && (selfAt - d >= 0 || selfAt + d < prefixGroup.length); d++) {
        if (selfAt + d < prefixGroup.length) neighbours.push(prefixGroup[selfAt + d]);
        if (neighbours.length < 8 && selfAt - d >= 0) neighbours.push(prefixGroup[selfAt - d]);
      }
      const neighbourLinks = neighbours
        .filter(s => s !== (prev && slugOf(prev)) && s !== (next && slugOf(next)))
        .slice(0, 8);
      if (related.length || neighbourLinks.length) {
        body += `<section><h2>جذور ذات صلة</h2>`;
        if (related.length) {
          body += `<ul>` + related.map(x =>
            `<li><a href="${encodeURIComponent(x.targetRoot)}.html">الجذر ${esc(x.targetRoot)}</a> — ${KIND_LABEL[x.kind]}</li>`).join('') + `</ul>` +
            (related.some(x => x.kind === 'near-meaning')
              ? `<p class="note">«معنى قريب» تصنيف تحريري في أرومة بالحقول المشتركة، لا ترادف مدّعى؛ وبقية الروابط مسجلة بمصادرها في صفحة الجذر.</p>` : '');
        }
        if (neighbourLinks.length) {
          body += `<p>جذور تبدأ بـ«${esc(r.letters[0] + r.letters[1])}»: ` +
            neighbourLinks.map(s => `<a href="${encodeURIComponent(s)}.html">${esc(s)}</a>`).join(' · ') + `</p>`;
        }
        body += `</section>`;
      }
    }
    /* CYCLE6-CITE: the citation names the actual quoted book and its
       proven licence/edition status only — never an invented print
       edition or page (Lane London 1863-93 alone is proven). */
    /* CYCLE7-CITE: a clause-proven summary cites every proving book. */
    const citeBooks = clauseProven ? provingBooks
      : [(verbatimExcerpt && verbatimExcerpt.book) ||
        (m && m.quote && m.book) || (pickedExcerpts[0] && pickedExcerpts[0].book) || '']
        .filter(Boolean);
    const citationText = citeBooks.length
      ? `النص الحرفي من ${citeBooks.map(bookHeading).join(' و')} أعلاه — ` +
        [...new Set(citeBooks.map(b => citeNote(b).replace(/\.$/, '')))].join('؛ ')
      : '';
    /* CYCLE4-CITE: structured data gains language + term code; its
       description is the same honestly labelled desc as the meta tag. */
    const ld = JSON.stringify({ '@context': 'https://schema.org', '@type': 'DefinedTerm',
      name: 'الجذر ' + slug, termCode: slug, inLanguage: 'ar',
      description: clip(desc, 200), url: canonical,
      ...(citationText ? { citation: citationText } : {}),
      isPartOf: { '@type': 'WebSite', name: 'أرومة', url: SITE + '/' },
      inDefinedTermSet: { '@type': 'DefinedTermSet', name: 'أرومة — مرجع جذور العربية', url: SITE + '/' } })
      .replace(/</g, '\\u003c');
    const html = head(`الجذر ${slug} — معناه ومشتقاته | أرومة`, desc, canonical,
      (noMeaning ? '<meta name="robots" content="noindex,follow">' : '') +
      `<script type="application/ld+json">${ld}</script>` +
      `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'أرومة', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'جذور حرف ' + r.letters[0], item: `${SITE}/letter/${encodeURIComponent(r.letters[0])}.html` },
        { '@type': 'ListItem', position: 3, name: 'الجذر ' + slug, item: canonical }] }).replace(/</g, '\\u003c')}</script>`) +
      `<body><header class="hero"><div class="wrap"><div class="topbar">` +
      `<a class="brand" href="../">أرومة</a><nav class="actions">` +
      `<a class="btn" href="../methodology.html">المصادر</a>` +
      `<a class="btn solid" href="../#root/${encodeURIComponent(slug)}">افتح الجذر في أرومة</a></nav></div>` +
      `<p class="kicker">مرجع جذور العربية — مجاني، بلا إعلانات</p><h1>الجذر ${esc(slug)}</h1>` +
      `<p class="motif">${esc(r.letters.join(' ـ '))}</p>` +
      `<p class="lead">${esc(clip(gloss ||
        (m && m.quote ? `نقل حرفي من ${m.book}: ${clip(m.quote, 190)}` :
          summaryIsVerbatim && summary
            ? `معناه منقول حرفيًا من ${(provingBooks.length ? provingBooks : [verbatimExcerpt.book]).join(' و')}: ${summary}` :
          summary ? 'ملخّص بالمعنى لم يُراجَع: ' + summary : '') ||
        'معناه من المعاجم المسمّاة وآياته ومشتقاته في صفحة واحدة.', 220))}</p>` +
      `</div></header><main class="wrap">${body}` +
      /* CYCLE4-CITE: a ready-to-copy citation line per root page. */
      `<section><h2>للاستشهاد</h2><p>أرومة، «الجذر ${esc(slug)}»، ` +
      `arumah.vercel.app/root/${esc(slug)}.html — ` +
      (noMeaning || !citationText
        ? 'لا نص معنى حرفي مسجل لهذا الجذر عندنا، فلا يُستشهد بمعنى منسوب إليه من هذه الصفحة'
        : 'يُستشهد بـ' + esc(citationText) +
          (m && !summaryIsVerbatim ? '؛ الملخّص بالمعنى لم يُراجَع فلا يُستشهد به وحده' : '')) +
      `. <a href="../methodology.html">المصادر والتراخيص</a>.</p></section>` +
      `<section><p><a class="btn solid" href="../#root/${encodeURIComponent(slug)}">المعاجم والآيات والمشتقات كاملة في أرومة</a></p>${nav}</section>` +
      `</main>${footer}</body></html>\n`;
    write(`root/${slug}.html`, html);
    rootPages++;
  });
  for (const [letter, list] of byLetter) {
    const canonical = `${SITE}/letter/${encodeURIComponent(letter)}.html`;
    sitemapUrls.push([canonical, '0.7']);
    const items = list.map(r => {
      const slug = slugOf(r);
      const m = meaningByRoot.get(slug);
      /* CYCLE6-CITE: the hint is the attributed verbatim quote where
         one exists, not the unreviewed paraphrase summary.
         CYCLE7-CITE: a clause-proven summary is verbatim too. */
      const hint = clip((m && m.quote) ||
        (provenSummaryByRoot.has(slug) && m && m.summary) ||
        r.gloss || (m && m.summary) || '', 70);
      return `<li><a href="../root/${encodeURIComponent(slug)}.html">الجذر ${esc(slug)}</a>` +
        (hint ? ` — ${esc(hint)}` : '') + `</li>`;
    }).join('');
    const letterLd = JSON.stringify({ '@context': 'https://schema.org', '@type': 'CollectionPage',
      name: 'جذور حرف ' + letter, inLanguage: 'ar', url: canonical,
      description: `كل جذور حرف ${letter} المسجلة في أرومة (${list.length} جذرًا) بمعانيها من المعاجم المسمّاة.`,
      mainEntity: { '@type': 'ItemList', numberOfItems: list.length },
      isPartOf: { '@type': 'WebSite', name: 'أرومة', url: SITE + '/' } }).replace(/</g, '\\u003c');
    const letterKeys = [...byLetter.keys()];
    const letterAt = letterKeys.indexOf(letter);
    const prevLetter = letterKeys[letterAt - 1], nextLetter = letterKeys[letterAt + 1];
    const letterNav = `<p class="note">` +
      (prevLetter ? `<a href="${encodeURIComponent(prevLetter)}.html">← جذور حرف ${esc(prevLetter)}</a> · ` : '') +
      `<a href="../">أرومة</a>` +
      (nextLetter ? ` · <a href="${encodeURIComponent(nextLetter)}.html">جذور حرف ${esc(nextLetter)} ←</a>` : '') + `</p>`;
    const html = head(`جذور حرف ${letter} | أرومة`,
      `كل جذور حرف ${letter} المسجلة في أرومة (${arNum(list.length)} جذرًا) بمعانيها من المعاجم المسمّاة.`, canonical,
      `<script type="application/ld+json">${letterLd}</script>` +
      `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@type': 'BreadcrumbList', itemListElement: [
        { '@type': 'ListItem', position: 1, name: 'أرومة', item: SITE + '/' },
        { '@type': 'ListItem', position: 2, name: 'جذور حرف ' + letter, item: canonical }] }).replace(/</g, '\\u003c')}</script>`) +
      `<body><header class="hero"><div class="wrap"><div class="topbar">` +
      `<a class="brand" href="../">أرومة</a><nav class="actions">` +
      `<a class="btn" href="../methodology.html">المصادر</a>` +
      `<a class="btn solid" href="../">ابحث في أرومة</a></nav></div>` +
      `<p class="kicker">مرجع جذور العربية</p><h1>جذور حرف ${esc(letter)}</h1>` +
      `<p class="lead">${arNum(list.length)} جذرًا مسجلًا يبدأ بحرف ${esc(letter)}.</p></div></header>` +
      `<main class="wrap"><section><p class="note">المعنى المختصر بجانب كل جذر نقل حرفي مقتضب من معجم مسمّى حيث وُجد اقتباس أو ثبتت جُمل الملخّص حرفيًا في معاجم مسمّاة، وإلا صياغة أو ملخّص لم يُراجَع؛ النص الكامل ونسبته وترخيصه في صفحة الجذر.</p><ol class="books">${items}</ol>${letterNav}</section></main>${footer}</body></html>\n`;
    write(`letter/${letter}.html`, html);
  }
  write('sitemap.xml', `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n` +
    sitemapUrls.map(([loc, pr]) => `  <url><loc>${loc}</loc><priority>${pr}</priority></url>`).join('\n') +
    `\n</urlset>\n`);
  console.log(JSON.stringify({ rootPages, letterPages: byLetter.size, noindexPages, sitemapUrls: sitemapUrls.length }));
}

/* Structural compression of the shipped roots.json (cycle 3 perf):
   columnar v2 — roots joined, kind digit per root, sparse pairs for
   tier/quranCount/verseCount/quranWords, x for the few rich records.
   letters/kind/basic-tier are derived by the client decoder
   (decodeRootsData in index.html + assets/public-core.js), never
   stored. Runs AFTER the discovery pages above, which read the
   sanitized array form, and BEFORE the offline size recompute below,
   so declared precache bytes describe the compact file. verseCount
   is derived here from the bundle's own quran.json byRoot (exact,
   same source as the root pages) so the profile chip resolves
   without fetching the whole mushaf. Round-trip is verified here:
   decode(encode(records)) must reproduce every record field-for-field
   (plus verseCount), or the build fails instead of shipping loss. */
{
  const rootsPath = path.join(out, 'data/roots.json');
  const records = JSON.parse(fs.readFileSync(rootsPath, 'utf8'));
  const byRoot = JSON.parse(fs.readFileSync(path.join(out, 'data/quran.json'), 'utf8')).byRoot || {};
  const EXTRA = ['gloss', 'forms', 'senses', 'examples', 'timeline', 'variants', 'attributionNotes'];
  const compact = {
    v: 2,
    r: records.map(r => r.root).join('|'),
    k: records.map(r => r.kind ? String([...r.root].length) : '0').join(''),
    t: records.map((r, i) => r.tier !== 'basic' ? [i, r.tier] : null).filter(Boolean),
    q: records.map((r, i) => r.quranCount != null ? [i, r.quranCount] : null).filter(Boolean),
    vc: records.map((r, i) => {
      const c = (byRoot[(r.letters || []).join('-')] || []).length;
      return c ? [i, c] : null;
    }).filter(Boolean),
    w: records.map((r, i) => r.quranWords
      ? [i, r.quranWords.map(x => x.form + ':' + x.count).join(',')] : null).filter(Boolean),
    x: {}
  };
  records.forEach((r, i) => {
    const extra = {};
    for (const key of EXTRA) if (r[key] !== undefined) extra[key] = r[key];
    const known = new Set(['root', 'letters', 'tier', 'kind', 'quranCount', 'quranWords', ...EXTRA]);
    for (const key of Object.keys(r)) {
      if (!known.has(key)) throw new Error('roots compact: unhandled field ' + key + ' on ' + r.root);
    }
    if (Object.keys(extra).length) compact.x[i] = extra;
  });
  /* Round-trip verification with the client decoder's logic. */
  const KIND = { '3': 'ثلاثي', '4': 'رباعي', '5': 'خماسي' };
  const decoded = compact.r.split('|').map((root, i) => {
    const d = { root, letters: root.split(''), tier: 'basic' };
    if (KIND[compact.k.charAt(i)]) d.kind = KIND[compact.k.charAt(i)];
    return d;
  });
  for (const [i, v] of compact.t) decoded[i].tier = v;
  for (const [i, v] of compact.q) decoded[i].quranCount = v;
  for (const [i, v] of compact.vc) decoded[i].verseCount = v;
  for (const [i, v] of compact.w) {
    decoded[i].quranWords = v.split(',').map(w => {
      const sep = w.lastIndexOf(':');
      return { form: w.slice(0, sep), count: Number(w.slice(sep + 1)) };
    });
  }
  for (const [i, extra] of Object.entries(compact.x)) Object.assign(decoded[i], extra);
  const sortKeys = o => JSON.stringify(Object.keys(o).sort().map(k => [k, o[k]]));
  records.forEach((r, i) => {
    const d = { ...decoded[i] };
    const vc = d.verseCount;
    delete d.verseCount;
    if (sortKeys(d) !== sortKeys(r)) {
      throw new Error('roots compact round-trip mismatch on ' + r.root);
    }
    const expectedVc = (byRoot[(r.letters || []).join('-')] || []).length;
    if ((vc || 0) !== expectedVc) throw new Error('roots compact verseCount mismatch on ' + r.root);
  });
  fs.writeFileSync(rootsPath, JSON.stringify(compact));
  console.log(JSON.stringify({ rootsCompact: records.length,
    rootsBytes: fs.statSync(rootsPath).size }));
}

/* CYCLE4-PERF: structural compression of lexicons + word-index in the
   visitor bundle only (source data untouched). Lexicons: the index
   was root -> letter-file for 9,290 roots although the file is
   derivable, and each letter shard repeated the 9 book names and
   JSON keys for 34,884 excerpts. Now the index is {v,meta,missing}
   (the 12 roots without lexicons; file = first two letters,
   e.g. ك-ت.json), shards are split by first two letters (662
   buckets, median ~27KB raw instead of a ~900KB letter file) and
   columnar {v,b:books,r:roots joined,e:book digit per excerpt,
   t:texts}. Word-index: grouped by root {v,r:roots joined,w:words
   per root front-coded "shared-prefix-length+suffix"}. Decoders
   (index.html + assets/public-core.js) also accept the old formats
   for a returning visitor with a stale cache. Runs AFTER discovery
   pages (which read the letter shards) and roots compaction, and
   BEFORE the offline size recompute; the dictionaries pack file
   list is rewritten to the bucket files so the recompute keeps it
   whole. Every record is round-trip verified here, or the build
   fails instead of shipping loss. */
{
  const lexDir = path.join(out, 'data/lexicons');
  const lexIndex = JSON.parse(fs.readFileSync(path.join(lexDir, 'index.json'), 'utf8'));
  const rootsCompact = JSON.parse(fs.readFileSync(path.join(out, 'data/roots.json'), 'utf8'));
  const allRoots = rootsCompact.r.split('|').map(r => r.split('').join('-'));
  const missing = allRoots.filter(r => !(r in lexIndex.roots));
  const rebuilt = {};
  for (const r of allRoots) {
    if (!missing.includes(r)) rebuilt[r] = r.split('-').slice(0, 2).join('-') + '.json';
  }
  if (Object.keys(rebuilt).length !== Object.keys(lexIndex.roots).length ||
      Object.keys(lexIndex.roots).some(r => !(r in rebuilt))) {
    throw new Error('lexicons compact: index roots not derivable from roots+missing');
  }
  const buckets = new Map();
  let excerptTotal = 0;
  for (const f of fs.readdirSync(lexDir)) {
    if (f === 'index.json') continue;
    const records = JSON.parse(fs.readFileSync(path.join(lexDir, f), 'utf8'));
    for (const rec of records) {
      if (Object.keys(rec).sort().join() !== 'excerpts,root') {
        throw new Error('lexicons compact: unhandled record field on ' + rec.root);
      }
      for (const ex of rec.excerpts) {
        if (Object.keys(ex).sort().join() !== 'book,text') {
          throw new Error('lexicons compact: unhandled excerpt field on ' + rec.root);
        }
        excerptTotal++;
      }
      const key = rec.root.split('-').slice(0, 2).join('-');
      if (rebuilt[rec.root] !== key + '.json') {
        throw new Error('lexicons compact: shard root not in index ' + rec.root);
      }
      if (!buckets.has(key)) buckets.set(key, []);
      buckets.get(key).push(rec);
    }
    fs.rmSync(path.join(lexDir, f));
  }
  if (excerptTotal !== (lexIndex.meta || {}).displayedExcerpts) {
    throw new Error('lexicons compact: excerpt count ' + excerptTotal +
      ' != displayedExcerpts ' + (lexIndex.meta || {}).displayedExcerpts);
  }
  let lexiconBytes = 0;
  for (const [key, records] of buckets) {
    const books = [...new Set(records.flatMap(r => r.excerpts.map(e => e.book)))];
    if (books.length > 10) throw new Error('lexicons compact: >10 books in ' + key);
    const bookIndex = new Map(books.map((b, i) => [b, i]));
    const compact = {
      v: 2, b: books,
      r: records.map(r => r.root).join('|'),
      e: records.map(r => r.excerpts.map(e => bookIndex.get(e.book)).join('')),
      t: records.flatMap(r => r.excerpts.map(e => e.text))
    };
    let pos = 0;
    const decoded = compact.r.split('|').map((root, i) => ({
      root,
      excerpts: compact.e[i].split('').map(d => ({ text: compact.t[pos++], book: compact.b[Number(d)] }))
    }));
    if (JSON.stringify(decoded) !== JSON.stringify(records)) {
      throw new Error('lexicons compact round-trip mismatch in ' + key);
    }
    const text = JSON.stringify(compact);
    lexiconBytes += Buffer.byteLength(text);
    fs.writeFileSync(path.join(lexDir, key + '.json'), text);
  }
  fs.writeFileSync(path.join(lexDir, 'index.json'),
    JSON.stringify({ v: 2, meta: lexIndex.meta, missing }));
  const wordPath = path.join(out, 'data/word-index.json');
  const wordIndex = JSON.parse(fs.readFileSync(wordPath, 'utf8'));
  const wordsByRoot = new Map();
  for (const [word, root] of Object.entries(wordIndex)) {
    if (word.includes('|') || root.includes('|')) {
      throw new Error('word-index compact: separator in ' + word);
    }
    if (!wordsByRoot.has(root)) wordsByRoot.set(root, []);
    wordsByRoot.get(root).push(word);
  }
  const frontCode = words => {
    let prev = '';
    return words.map(w => {
      let p = 0;
      while (p < prev.length && p < w.length && prev[p] === w[p]) p++;
      p = Math.min(p, 9);
      const code = p + w.slice(p);
      prev = w;
      return code;
    }).join('|');
  };
  const wordCompact = {
    v: 2,
    r: [...wordsByRoot.keys()].join('|'),
    w: [...wordsByRoot.values()].map(frontCode)
  };
  const decodedWords = {};
  wordCompact.r.split('|').forEach((root, i) => {
    let prev = '';
    wordCompact.w[i].split('|').forEach(code => {
      const word = prev.slice(0, Number(code[0])) + code.slice(1);
      decodedWords[word] = root;
      prev = word;
    });
  });
  if (Object.keys(decodedWords).length !== Object.keys(wordIndex).length ||
      Object.entries(wordIndex).some(([w, r]) => decodedWords[w] !== r)) {
    throw new Error('word-index compact round-trip mismatch');
  }
  fs.writeFileSync(wordPath, JSON.stringify(wordCompact));
  const offlinePath = path.join(out, 'data/offline/index.json');
  const offline = JSON.parse(fs.readFileSync(offlinePath, 'utf8'));
  const bucketFiles = [...buckets.keys()].sort()
    .map(k => ({ file: 'data/lexicons/' + k + '.json', bytes: 0 }));
  const isLetterShard = f => /^data\/lexicons\/[^/]+\.json$/.test(f.file) &&
    f.file !== 'data/lexicons/index.json';
  for (const pack of (offline.meta || {}).packs || []) {
    if (!(pack.files || []).some(isLetterShard)) continue;
    pack.files = pack.files.filter(f => !isLetterShard(f));
    const at = pack.files.findIndex(f => f.file === 'data/lexicons/index.json');
    pack.files.splice(at >= 0 ? at + 1 : pack.files.length, 0,
      ...bucketFiles.map(f => ({ ...f })));
  }
  fs.writeFileSync(offlinePath, JSON.stringify(offline));
  console.log(JSON.stringify({ lexiconBuckets: buckets.size, lexiconBytes,
    lexiconMissing: missing.length, wordIndexRoots: wordsByRoot.size,
    wordIndexBytes: fs.statSync(wordPath).size }));
}

/* Offline sizes must describe the bundle actually shipped, not the
   internal source (gate 0: declared precache was ~0.9MB stale). Recompute
   precache/pack/layer bytes from dist-public files themselves; iterate
   because offline/index.json lists its own size. */
{
  const sizeOf = rel => {
    const p = path.join(out, rel);
    return fs.existsSync(p) ? fs.statSync(p).size : null;
  };
  const dirStats = rel => {
    const p = path.join(out, rel);
    if (!fs.existsSync(p)) return { files: 0, bytes: 0 };
    if (!fs.statSync(p).isDirectory()) return { files: 1, bytes: fs.statSync(p).size };
    let files = 0, bytes = 0;
    (function walkDir(d) {
      for (const e of fs.readdirSync(d, { withFileTypes: true })) {
        const q = path.join(d, e.name);
        if (e.isDirectory()) walkDir(q);
        else { files++; bytes += fs.statSync(q).size; }
      }
    })(p);
    return { files, bytes };
  };
  for (let iter = 0; iter < 6; iter++) {
    const offlinePath = path.join(out, 'data/offline/index.json');
    const data = JSON.parse(fs.readFileSync(offlinePath, 'utf8'));
    const meta = data.meta || {};
    if (meta.precache && Array.isArray(meta.precache.entries)) {
      /* Extracted app CSS/JS are precached by the generated SWs, so
         the declared precache must list them too (cycle 5 perf). */
      for (const f of extractedAssets) {
        if (!meta.precache.entries.some(e => (e.file || e.url) === f)) {
          meta.precache.entries.push({ url: f, file: f, bytes: 0 });
        }
      }
      meta.precache.entries = meta.precache.entries
        .map(e => ({ ...e, bytes: sizeOf(e.file || e.url) }))
        .filter(e => e.bytes !== null);
      meta.precache.entryCount = meta.precache.entries.length;
      meta.precache.bytes = meta.precache.entries.reduce((n, e) => n + e.bytes, 0);
      meta.precache.uniqueFiles = meta.precache.entryCount;
      meta.precache.uniqueBytes = meta.precache.bytes;
    }
    for (const pack of meta.packs || []) {
      pack.files = (pack.files || [])
        .map(f => ({ ...f, bytes: sizeOf(f.file) }))
        .filter(f => f.bytes !== null);
      pack.fileCount = pack.files.length;
      pack.bytes = pack.files.reduce((n, f) => n + f.bytes, 0);
    }
    if (meta.dataLayers && Array.isArray(meta.dataLayers.layers)) {
      for (const layer of meta.dataLayers.layers) {
        const st = dirStats(layer.layer.endsWith('.json') ? 'data/' + layer.layer : 'data/' + layer.layer);
        layer.files = st.files;
        layer.bytes = st.bytes;
      }
      meta.dataLayers.files = meta.dataLayers.layers.reduce((n, x) => n + x.files, 0);
      meta.dataLayers.bytes = meta.dataLayers.layers.reduce((n, x) => n + x.bytes, 0);
    }
    const before = fs.statSync(offlinePath).size;
    fs.writeFileSync(offlinePath, JSON.stringify(data));
    if (fs.statSync(offlinePath).size === before) break;
  }
}

const files = [];
(function walk(d) {
  for (const e of fs.readdirSync(d, { withFileTypes: true })) {
    const p = path.join(d, e.name);
    if (e.isDirectory()) walk(p);
    else files.push(path.relative(out, p));
  }
})(out);
const bytes = files.reduce((n, f) => n + fs.statSync(path.join(out, f)).size, 0);
console.log(JSON.stringify({ out: path.relative(root, out), files: files.length, bytes }, null, 1));
