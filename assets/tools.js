(function () {
  'use strict';
  var A = window.ArumahPublic, el = A.el, t = A.t;
  A.initLang({
    kicker:{ar:'أدوات تعمل على جهازك، وحدودها مكتوبة عليها',en:'Tools that run on your device, limits written on them'},
    title:{ar:'أدوات أرومة',en:'Arumah Tools'},
    lead:{ar:'تصريف، وتشكيل مسجّل، وتحليل نصوص كبيرة، ومقارنة معاجم. كل أداة اختُبرت بعينة معروفة الإجابة قبل أن تخرج، وما لم تثبت دقته لم يخرج أصلًا.',en:'Conjugation, recorded diacritization, large-text analysis, and lexicon comparison. Each tool passed a known-answer test before it shipped; what did not prove accurate did not ship.'},
    about:{ar:'تعريف بأرومة',en:'About'}, lab:{ar:'المختبر',en:'Lab'}, method:{ar:'المنهجية والدقة',en:'Methodology'},
    conj:{ar:'التصريف',en:'Conjugation'}, diac:{ar:'التشكيل المسجّل',en:'Recorded diacritization'},
    text:{ar:'النصوص الكبيرة',en:'Large texts'}, compare:{ar:'مقارنة المعاجم',en:'Lexicon comparison'},
    rootInput:{ar:'جذر أو كلمة (كتب، ك-ت-ب، مكتبة)',en:'Root or word'}, go:{ar:'اعرض',en:'Show'},
    gen:{ar:'مولّدة — غير مثبتة',en:'Generated — unattested'},
    conjNote:{ar:'التصريف الكامل هنا للجذر الثلاثي السالم، بكل الضمائر، إملائيًا فقط: حركات العين لا يحددها الجذر وحده، فلا ندّعيها. المعتل والمهموز والمضعّف تظهر نماذجها التسعة المسجّلة في البيانات بدل توليد قد يخطئ في الإعلال.',en:'Full conjugation here covers sound triliteral roots, every pronoun, spelling only: the root alone does not fix the vowels, so we do not claim them. Weak, hamzated and geminate verbs show the nine recorded class paradigms instead of risky generation.'},
    notSound:{ar:'هذا الجذر ليس ثلاثيًا سالمًا، فلا نولّد تصريفه. انظر نموذج طبقته المسجّل أسفل، وصيغه المثبتة.',en:'This root is not a sound triliteral, so we do not generate its conjugation. See its recorded class paradigm and attested forms below.'},
    unknownRoot:{ar:'لم نجد جذرًا لهذا الإدخال في البيانات.',en:'No root for this input in the data.'},
    past:{ar:'الماضي',en:'Past'}, present:{ar:'المضارع',en:'Present'}, imperative:{ar:'الأمر',en:'Imperative'},
    pronoun:{ar:'الضمير',en:'Pronoun'}, attested:{ar:'صيغ مثبتة في البيانات',en:'Attested in the data'},
    paradigms:{ar:'نماذج الطبقات التسع المسجّلة',en:'The nine recorded class paradigms'},
    diacNote:{ar:'لا نخترع تشكيلًا. كل صيغة هنا مسجّلة كما وردت في مدوّنة المصحف أو السجل المعجمي؛ الملتبس يظهر بكل مرشحيه وتكراره المسجّل، بلا حسم سياقي، وغير المسجّل يُقال إنه غير مسجّل.',en:'We do not invent diacritics. Every form is recorded as it occurs in the Qur\'anic corpus or lexical register; ambiguous words show every candidate with its recorded frequency, and unrecorded words stay unrecorded.'},
    diacInput:{ar:'نص عربي بلا تشكيل',en:'Undiacritized Arabic text'},
    unrecorded:{ar:'غير مسجّلة',en:'Unrecorded'}, recorded:{ar:'مسجّلة',en:'Recorded'},
    textNote:{ar:'الصق نصًا كبيرًا أو افتح ملفًا نصيًا من جهازك. التحليل يجري على دفعات على جهازك وحده، وتخرج جذور النص بتكرارها، وحروفه، وما لم يُعرف باسمه، مع تنزيل CSV.',en:'Paste a large text or open a text file from your device. Analysis runs in chunks, on your device only, and gives root frequencies, particles, and unknowns by name, with a CSV download.'},
    textInput:{ar:'النص',en:'Text'}, analyze:{ar:'حلّل النص',en:'Analyze text'}, csv:{ar:'نزّل CSV',en:'Download CSV'},
    tokens:{ar:'كلمة',en:'tokens'}, roots:{ar:'جذر مختلف',en:'distinct roots'}, particles:{ar:'حرف وأداة',en:'particles'}, unknowns:{ar:'غير معروفة',en:'unknown'},
    root:{ar:'الجذر',en:'Root'}, count:{ar:'التكرار',en:'Count'}, words:{ar:'الكلمات',en:'Words'},
    compareNote:{ar:'أين يرد الجذر في المعاجم التسعة، وكم يتشارك كل معجمين من كلمات المحتوى في مقتطفيهما، ثم المقتطفات الحرفية نفسها. التشابه لفظي مقيس، وليس ادعاءً بأن المعاني متفقة.',en:'Where the root appears across the nine lexicons, how many content words each pair shares, then the verbatim excerpts themselves. The overlap is measured wording, never a claim that meanings agree.'},
    presentIn:{ar:'وارد في مقتطفاتنا',en:'In our excerpts'}, absent:{ar:'غير وارد في مقتطفاتنا',en:'Not in our excerpts'},
    shared:{ar:'كلمات محتوى مشتركة',en:'shared content words'},
    verbatim:{ar:'نقل حرفي من المعجم',en:'Verbatim'}, lexicons:{ar:'المقتطفات الحرفية',en:'Verbatim excerpts'},
    quranForms:{ar:'صيغ الجذر في القرآن الكريم',en:"Qur'anic forms"}, disputed:{ar:'صيغة متنازع عليها',en:'Disputed'},
    noMeaning:{ar:'لا مدخل معنى في المصادر المتاحة بعد.',en:'No meaning entry yet.'},
    noExcerpts:{ar:'لا مقتطف معروض لهذا الجذر.',en:'No excerpt for this root.'},
    needsReview:{ar:'محتاج مراجعة',en:'Needs review'}, loading:{ar:'جارٍ التحميل من الموقع نفسه…',en:'Loading…'},
    weightType:{ar:'الوزن والنوع والمعنى',en:'Pattern, type and meaning'},
    cutDiac:{ar:'النص أطول من ٤٠٠ كلمة، فعُرض تشكيل أول ٤٠٠ كلمة بس من',en:'Longer than 400 words — showing the first 400 of'},
    cutText:{ar:'النص أطول من ٥٠٠ ألف حرف، فحُلّل أول ٥٠٠ ألف حرف بس من',en:'Longer than 500,000 characters — only the first 500,000 of'},
    cutFile:{ar:'الملف أكبر من ٢ مليون بايت، فاتقرأ أول ٢ مليون بايت منه بس.',en:'The file is larger than 2 MB — only its first 2 MB were read.'},
    cutTable:{ar:'الجدول بيعرض أول ٣٠٠ جذر بتكرارها من',en:'The table shows the 300 most frequent roots of'},
    cutTable2:{ar:'جذر — ملف CSV فيه الكل.',en:'— the CSV has them all.'},
    cutUnknown:{ar:'والمجهولات المعروضة أول ١٢٠ من',en:'Unknowns shown: first 120 of'},
    cutShared:{ar:'المعروض أول',en:'showing the first'},
    ofTotal:{ar:'من',en:'of'},
    diacFreq:{ar:'× هنا تعدّ الرسم المشكول نفسه وحده في المصحف؛ رقم صيغ الجذر القرآنية يعدّ اللمة كلها بتصاريفها — لذلك «يَبْكُونَ» هنا ×٢ وهناك (٥).',en:'×n counts this exact vocalized spelling alone; the root-forms number counts the whole lemma with its inflections — so يَبْكُونَ is ×2 here and (5) there.'}
  }, function () {});
  var engine = null;
  function ready() { return A.loadEngine().then(function (e) { engine = e; return e; }); }
  document.querySelectorAll('.tabs button').forEach(function (b) {
    b.addEventListener('click', function () {
      document.querySelectorAll('.tabs button').forEach(function (x) { x.setAttribute('aria-selected', x === b); });
      ['Conj','Diac','Text','Compare'].forEach(function (k) { document.getElementById('pane' + k).hidden = b.id !== 'tab' + k; });
    });
  });
  function rootOf(input) {
    var s = input.trim(); if (!s) return null;
    if (engine.byRoot[s]) return s;
    var joined = s.replace(/[\s-]/g, '');
    var hit = engine.roots.find(function (r) { return r.letters.join('') === joined; });
    if (hit) return hit.letters.join('-');
    var a = analyzeText(s, engine.wi, engine.ri, engine.lm).analyses[0];
    return a && (a.recorded || a.root);
  }
  function table(head, rows) {
    var w = el('div', 'tablewrap'), tb = el('table'), tr = el('tr');
    head.forEach(function (x) { tr.append(el('th', null, x)); });
    var th = el('thead'); th.append(tr); tb.append(th);
    var bd = el('tbody');
    rows.forEach(function (r) { var x = el('tr'); r.forEach(function (c) { x.append(el('td', null, c)); }); bd.append(x); });
    tb.append(bd); w.append(tb); return w;
  }
  /* التصريف — سالم ثلاثي فقط، إملاء بلا ادعاء حركات */
  var PRO = ['أنا','نحن','أنتَ','أنتِ','أنتما','أنتم','أنتن','هو','هي','هما','هما (مؤنث)','هم','هن'];
  function conjugateSound(L) { var b = L.join('');
    return { past: [b+'تُ',b+'نا',b+'تَ',b+'تِ',b+'تما',b+'تم',b+'تن',b,b+'ت',b+'ا',b+'تا',b+'وا',b+'ن'],
      present: ['أ'+b,'ن'+b,'ت'+b,'ت'+b+'ين','ت'+b+'ان','ت'+b+'ون','ت'+b+'ن','ي'+b,'ت'+b,'ي'+b+'ان','ت'+b+'ان','ي'+b+'ون','ي'+b+'ن'],
      imperative: [['أنتَ','ا'+b],['أنتِ','ا'+b+'ي'],['أنتما','ا'+b+'ا'],['أنتم','ا'+b+'وا'],['أنتن','ا'+b+'ن']] }; }
  var isSound = L => L.length === 3 && new Set(L).size === 3 && !L.some(c => 'ويأؤئءآ'.includes(c));
  function paradigmNode(p, pronouns) {
    var d = el('details'); d.append(el('summary', null, p.class + ' — ' + p.root + ' (' + p.lemma + ')'));
    d.append(el('p', 'meta', p.note));
    var s = el('span', 'tag gen', t('gen')); d.append(s);
    d.append(table([t('pronoun'), t('past'), t('present')], pronouns.map(function (x, i) { return [x, p.past[i], p.present[i]]; })));
    d.append(el('p', null, t('imperative') + ': ' + p.imperative.join('، ')));
    if (p.attested && p.attested.length) d.append(el('p', 'meta', t('attested') + ': ' + p.attested.map(function (x) { return x.form + (x.firstVerse ? ' (' + x.firstVerse + ')' : ''); }).join('، ')));
    return d;
  }
  document.getElementById('conjGo').addEventListener('click', function () {
    var out = document.getElementById('conjOut'); out.textContent = t('loading');
    ready().then(function () {
      var root = rootOf(document.getElementById('conjInput').value);
      out.textContent = '';
      if (!root) { out.append(el('p', null, t('unknownRoot'))); return; }
      var rec = engine.byRoot[root];
      out.append(el('h3', 'root-big', root));
      if (isSound(rec.letters)) {
        var c = conjugateSound(rec.letters);
        out.append(el('span', 'tag gen', t('gen')));
        out.append(table([t('pronoun'), t('past'), t('present')], PRO.map(function (x, i) { return [x, c.past[i], c.present[i]]; })));
        out.append(table([t('pronoun'), t('imperative')], c.imperative));
      } else out.append(el('p', null, t('notSound')));
      if (rec.quranWords && rec.quranWords.length)
        out.append(el('p', 'meta', t('attested') + ' — ' + t('quranForms') + ': ' + rec.quranWords.map(function (w) { return w.form + ' (' + w.count + ')'; }).join('، ')));
      if (rec.forms && rec.forms.length)
        out.append(table([t('words'), t('weightType')], rec.forms.map(function (f) { return [f.word, (f.pattern || '') + ' · ' + (f.type || '') + ' · ' + (f.meaning || '')]; })));
    });
  });
  A.get('data/grammar/index.json').then(function (g) {
    var box = document.getElementById('paradigms');
    g.paradigms.forEach(function (p) { box.append(paradigmNode(p, g.pronouns)); });
  }).catch(function () {});
  /* التشكيل — استرجاع مسجّل فقط */
  document.getElementById('diacGo').addEventListener('click', function () {
    var out = document.getElementById('diacOut'); out.textContent = t('loading');
    var allWords = document.getElementById('diacInput').value.split(/\s+/).filter(Boolean);
    var words = allWords.slice(0, 400);
    var keys = words.map(function (w) { return analyzerNormalize(w); });
    var letters = [...new Set(keys.map(function (k) { return k[0]; }).filter(Boolean))];
    Promise.all(letters.map(function (L) {
      return A.get('data/diacritization/' + encodeURIComponent(L) + '.json').then(function (d) { return [L, d.records]; }, function () { return [L, {}]; });
    })).then(function (a) {
      var by = Object.fromEntries(a); out.textContent = '';
      if (allWords.length > 400) out.append(el('p', 'meta', t('cutDiac') + ' ' + allWords.length + '.'));
      out.append(el('p', 'meta', t('diacFreq')));
      words.forEach(function (w, i) {
        var rec = (by[keys[i][0]] || {})[keys[i]];
        var card = el('article', 'result'); card.append(el('h3', null, w));
        if (!rec) card.append(el('span', 'tag', t('unrecorded')));
        else {
          card.append(el('span', 'tag', t('recorded') + ' (' + rec.candidates.length + ')'));
          rec.candidates.forEach(function (c) {
            card.append(el('p', 'big', c.form + '  '));
            card.lastChild.append(el('span', 'meta', [c.freq && '×' + c.freq, c.firstVerse, c.root, c.pattern].filter(Boolean).join(' · ')));
          });
        }
        out.append(card);
      });
    });
  });
  /* النصوص الكبيرة — دفعات، على الجهاز */
  var lastRows = null;
  document.getElementById('textFile').addEventListener('change', function (e) {
    var f = e.target.files[0]; if (!f) return;
    f.slice(0, 2000000).text().then(function (s) {
      document.getElementById('textInput').value = s;
      document.getElementById('textStatus').textContent = f.size > 2000000 ? t('cutFile') : '';
    });
  });
  document.getElementById('textGo').addEventListener('click', function () {
    var out = document.getElementById('textOut'), st = document.getElementById('textStatus');
    var full = document.getElementById('textInput').value, text = full.slice(0, 500000);
    out.textContent = ''; st.textContent = t('loading');
    ready().then(async function () {
      var parts = [], cur = '';
      text.split(/\s+/).forEach(function (w) { if ((cur + ' ' + w).length > 3000 && cur) { parts.push(cur); cur = w; } else cur = cur ? cur + ' ' + w : w; });
      if (cur) parts.push(cur);
      var roots = {}, particles = 0, unknowns = {}, total = 0;
      for (var i = 0; i < parts.length; i++) {
        analyzeText(parts[i], engine.wi, engine.ri, engine.lm).analyses.forEach(function (a) {
          total++;
          if (a.root) { var r = roots[a.root] = roots[a.root] || { n: 0, words: {} }; r.n++; r.words[a.orig] = 1; }
          else if (a.kind === 'particle') particles++;
          else unknowns[a.orig] = (unknowns[a.orig] || 0) + 1;
        });
        st.textContent = (i + 1) + '/' + parts.length;
        await new Promise(function (r) { setTimeout(r, 0); });
      }
      lastRows = Object.entries(roots).sort(function (a, b) { return b[1].n - a[1].n; })
        .map(function (e) { return [e[0], e[1].n, Object.keys(e[1].words).join(' ' )]; });
      st.textContent = total + ' ' + t('tokens') + ' · ' + lastRows.length + ' ' + t('roots') + ' · ' +
        particles + ' ' + t('particles') + ' · ' + Object.values(unknowns).reduce(function (s, x) { return s + x; }, 0) + ' ' + t('unknowns');
      if (full.length > 500000) out.append(el('p', 'meta', t('cutText') + ' ' + full.length + '.'));
      if (lastRows.length > 300) out.append(el('p', 'meta', t('cutTable') + ' ' + lastRows.length + ' ' + t('cutTable2')));
      out.append(table([t('root'), t('count'), t('words')], lastRows.slice(0, 300).map(function (r) { return [r[0], String(r[1]), r[2]]; })));
      var u = Object.keys(unknowns);
      if (u.length > 120) out.append(el('p', 'meta', t('cutUnknown') + ' ' + u.length + '.'));
      if (u.length) out.append(el('p', 'meta', t('unknowns') + ': ' + u.slice(0, 120).join('، ')));
      document.getElementById('textCsv').disabled = !lastRows.length;
    });
  });
  document.getElementById('textCsv').addEventListener('click', function () {
    if (!lastRows) return;
    var csv = 'root,count,words\n' + lastRows.map(function (r) { return r[0] + ',' + r[1] + ',"' + r[2].replace(/"/g, '') + '"'; }).join('\n');
    var a = el('a'); a.href = URL.createObjectURL(new Blob(['\ufeff' + csv], { type: 'text/csv' }));
    a.download = 'arumah-roots.csv'; a.click(); setTimeout(function () { URL.revokeObjectURL(a.href); }, 2000);
  });
  /* مقارنة المعاجم */
  document.getElementById('compareGo').addEventListener('click', function () {
    var out = document.getElementById('compareOut'); out.textContent = t('loading');
    ready().then(function () {
      var root = rootOf(document.getElementById('compareInput').value);
      if (!root) { out.textContent = ''; out.append(el('p', null, t('unknownRoot'))); return; }
      var L = root.split('-')[0];
      return Promise.all([A.get('data/comparison/' + encodeURIComponent(L) + '.json'), A.rootEvidence(root)]).then(function (a) {
        out.textContent = ''; out.append(el('h3', 'root-big', root));
        var names = Object.fromEntries(a[0].meta.books.map(function (b) { return [b.id, b.short]; }));
        var rec = a[0].roots.find(function (r) { return r.root === root; });
        if (rec) {
          out.append(table([t('lexicons'), ''], rec.presence.map(function (p) { return [names[p.bookId], p.present ? t('presentIn') : t('absent')]; })));
          (rec.excerptPairs || []).forEach(function (p) {
            out.append(el('p', 'meta', names[p.books[0]] + ' × ' + names[p.books[1]] + ': ' + p.sharedCount + '/' + p.unionCount + ' ' + t('shared') +
              (p.sharedWords.length ? ' — ' + p.sharedWords.join('، ') +
                (p.sharedCount > p.sharedWords.length
                  ? ' (' + t('cutShared') + ' ' + p.sharedWords.length + ' ' + t('ofTotal') + ' ' + p.sharedCount + ')' : '') : '')));
          });
        }
        out.append(A.evidenceNode(root, engine.byRoot[root], a[1]));
      });
    });
  });
  document.querySelectorAll('[data-fill]').forEach(function (b) {
    b.addEventListener('click', function () {
      var x = b.getAttribute('data-fill').split('|');
      document.getElementById(x[0]).value = x.slice(1).join('|');
      document.getElementById(x[0].replace('Input', 'Go')).click();
    });
  });
})();
