(function () {
  'use strict';
  var A = window.ArumahPublic, el = A.el, t = A.t;
  A.initLang({
    kicker:{ar:'تجربة مباشرة، بلا تسجيل وبلا حساب',en:'A live trial — no sign-up, no account'},
    title:{ar:'مختبر أرومة',en:'The Arumah Lab'},
    lead:{ar:'الصق كلمة أو جملة عربية، فيستخرج المحلّل نفسه الذي يعمل داخل أرومة جذر كل كلمة ووزنها وتقطيعها، ثم يعرض المعنى الموثّق ومقتطفات المعاجم. ما لا يعرفه يقول إنه لا يعرفه — لا جذر قسري ولا معنى مخترع.',en:'Paste an Arabic word or sentence. The very analyzer that runs inside Arumah extracts each root, pattern and segmentation, then shows the documented meaning and lexicon excerpts. What it does not know, it says so — no forced root, no invented meaning.'},
    tryApp:{ar:'افتح أرومة كاملة',en:'Open full Arumah'}, about:{ar:'تعريف بأرومة',en:'About'},
    method:{ar:'المنهجية والدقة',en:'Methodology'}, tools:{ar:'الأدوات',en:'Tools'},
    input:{ar:'الكلمة أو الجملة',en:'Word or sentence'},
    ph:{ar:'مثال: مكتبتي فيها كتاب ومكتوب وكاتب',en:'e.g. مكتبتي فيها كتاب ومكتوب وكاتب'},
    analyze:{ar:'حلّل الآن',en:'Analyze now'}, share:{ar:'انسخ رابط هذه التجربة',en:'Copy link to this trial'},
    clear:{ar:'امسح',en:'Clear'}, examples:{ar:'أمثلة جاهزة — اضغط أي مثال:',en:'Ready examples — tap any:'},
    how:{ar:'كيف يقرأ المحلّل؟',en:'How does it read?'},
    howText:{ar:'يبدأ من فهرس كلمات مسجّل في البيانات، فإن لم يجد الكلمة جرّب قواعد صرفية معلنة على جذور مسجّلة فقط. الحروف تُصنَّف حروفًا بلا جذر، والمجهول يبقى مجهولًا، والخلاف بين المصادر يُعرض بطرفيه. التحليل كله يجري على جهازك؛ نصك لا يُرسل إلى أي خادم.',en:'It starts from a recorded word index, then tries declared morphological rules over recorded roots only. Particles stay particles, unknowns stay unknown, and disagreement between sources is shown on both sides. Everything runs on your device; your text goes nowhere.'},
    loading:{ar:'جارٍ تحميل المحلّل والبيانات من الموقع نفسه…',en:'Loading the analyzer and data from this site…'},
    empty:{ar:'اكتب كلمة عربية أولًا.',en:'Type an Arabic word first.'},
    copied:{ar:'اتنسخ الرابط — من يفتحه يرى التجربة نفسها.',en:'Link copied — whoever opens it sees this same trial.'},
    root:{ar:'الجذر',en:'Root'}, weight:{ar:'الوزن',en:'Pattern'}, type:{ar:'النوع',en:'Type'},
    seg:{ar:'التقطيع',en:'Segmentation'}, evidence:{ar:'المعاجم والأدلة',en:'Lexicons & evidence'},
    unknown:{ar:'غير معروفة في البيانات — لا جذر قسري',en:'Not in the data — no forced root'},
    particle:{ar:'حرف أو أداة — بلا جذر',en:'Particle — no root'},
    viaRecorded:{ar:'مسجّلة في البيانات',en:'Recorded in the data'},
    viaRule:{ar:'بقاعدة صرفية على جذر مسجّل',en:'By rule over a recorded root'},
    openApp:{ar:'افتح الكلمة في أرومة',en:'Open in Arumah'},
    verbatim:{ar:'نقل حرفي من المعجم',en:'Verbatim from the lexicon'},
    lexicons:{ar:'مقتطفات المعاجم الحرفية',en:'Verbatim lexicon excerpts'},
    quranForms:{ar:'صيغ الجذر في القرآن الكريم',en:"The root's Qur'anic forms"},
    disputed:{ar:'صيغة متنازع عليها',en:'Disputed form'},
    noMeaning:{ar:'لا مدخل معنى لهذا الجذر في المصادر المتاحة بعد — بقي ببياناته الأساسية بدل اختراع معنى.',en:'No meaning entry in the available sources yet — it keeps its basic data rather than an invented meaning.'},
    noExcerpts:{ar:'لا مقتطف معجمي معروض لهذا الجذر في بياناتنا.',en:'No lexicon excerpt for this root in our data.'},
    needsReview:{ar:'محتاج مراجعة',en:'Needs review'},
    summary:{ar:'كلمة حُلّلت',en:'words analyzed'},
    summaryOne:{ar:'كلمة حُلّلت',en:'word analyzed'},
    cut:{ar:'النص أطول من ٤٠٠٠ حرف، فحُلّل أول ٤٠٠٠ حرف منه بس — الباقي لم يدخل التحليل. النصوص الكبيرة في صفحة الأدوات.',en:'Your text is longer than 4,000 characters, so only the first 4,000 were analyzed. Large texts live on the Tools page.'}
  }, function () { if (last) render(last); });
  var input = document.getElementById('labInput'), out = document.getElementById('labOut'),
      status = document.getElementById('labStatus'), last = null, engine = null;
  var TYPES_EN = { 'اسم':'noun', 'فعل':'verb', 'حرف':'particle', 'صفة':'adjective', 'علم':'proper noun', 'ضمير':'pronoun' };
  function typeLabel(x) { return A.lang() === 'en' ? (TYPES_EN[x] || x) : x; }
  function viaLabel(a) { return /rule|strip|rescue|stem/.test(a.via || '') ? t('viaRule') : t('viaRecorded'); }
  function render(res) {
    out.textContent = '';
    out.append(el('p', 'meta', res.analyses.length + ' ' + t(res.analyses.length === 1 ? 'summaryOne' : 'summary')));
    if (res.cut) out.append(el('p', 'meta', t('cut')));
    res.analyses.forEach(function (a) {
      var card = el('article', 'result');
      card.append(el('h3', null, a.orig));
      if (a.kind === 'particle') card.append(el('p', null), el('span', 'tag', t('particle')));
      else if (!a.root) card.append(el('p', null), el('span', 'tag', t('unknown')));
      else {
        var p = el('p'); p.append(el('span', 'meta', t('root') + ' '), el('span', 'root-big', a.root));
        card.append(p);
        var seg = [].concat(a.segmentation.prefixes, [a.segmentation.stem], a.segmentation.suffixes).filter(Boolean).join(' | ');
        card.append(el('p', 'meta', [a.weight && t('weight') + ': ' + a.weight,
          a.types && a.types.length && t('type') + ': ' + a.types.map(typeLabel).join('، '),
          t('seg') + ': ' + seg, viaLabel(a)].filter(Boolean).join(' · ')));
        var row = el('div', 'row');
        var b = el('button', 'btn dark', t('evidence')); b.type = 'button';
        var link = el('a', 'btn dark', t('openApp'));
        link.href = './#word/' + encodeURIComponent(a.orig);
        row.append(b, link); card.append(row);
        b.addEventListener('click', function () {
          b.disabled = true;
          A.rootEvidence(a.recorded || a.root).then(function (ev) {
            card.append(A.evidenceNode(a.recorded || a.root, engine.byRoot[a.recorded || a.root], ev));
          }).catch(function () { b.disabled = false; status.textContent = '…'; });
        });
      }
      out.append(card);
    });
  }
  function run() {
    var text = input.value.trim();
    if (!text) { out.textContent = ''; last = null; status.textContent = t('empty'); return; }
    status.textContent = engine ? '' : t('loading');
    A.loadEngine().then(function (e) {
      engine = e; status.textContent = '';
      last = analyzeText(text.slice(0, 4000), e.wi, e.ri, e.lm); last.cut = text.length > 4000;
      render(last);
      history.replaceState(null, '', '#q=' + encodeURIComponent(text));
    }).catch(function (err) { status.textContent = String(err); });
  }
  document.getElementById('labGo').addEventListener('click', run);
  document.getElementById('labClear').addEventListener('click', function () {
    input.value = ''; out.textContent = ''; status.textContent = ''; last = null; history.replaceState(null, '', location.pathname); input.focus();
  });
  document.getElementById('labShare').addEventListener('click', function () {
    var text = input.value.trim(); if (!text) { status.textContent = t('empty'); return; }
    var url = location.origin + location.pathname + '#q=' + encodeURIComponent(text);
    history.replaceState(null, '', '#q=' + encodeURIComponent(text));
    if (navigator.clipboard) navigator.clipboard.writeText(url).then(function () { status.textContent = t('copied'); }, function () { status.textContent = url; });
    else status.textContent = url;
  });
  document.querySelectorAll('[data-example]').forEach(function (b) {
    b.addEventListener('click', function () { input.value = b.getAttribute('data-example'); run(); });
  });
  input.addEventListener('keydown', function (e) { if (e.key === 'Enter' && (e.ctrlKey || e.metaKey)) run(); });
  if (location.hash.indexOf('#q=') === 0) {
    try { input.value = decodeURIComponent(location.hash.slice(3)); if (input.value) run(); } catch (e) {}
  }
})();
