/* مشترك صفحات أرومة العامة: لغة، جلب بيانات نفس الأصل، عرض آمن.
   محرك التحليل نفسه في analyzer-core.js المستخرج حرفيًا من index.html. */
(function () {
  'use strict';
  var cache = {};
  function get(p) {
    if (!cache[p]) cache[p] = fetch(p).then(function (r) {
      if (!r.ok) throw new Error(p + ' ' + r.status); return r.json();
    });
    return cache[p];
  }
  function el(tag, cls, text) {
    var e = document.createElement(tag);
    if (cls) e.className = cls;
    if (text != null) e.textContent = text;
    return e;
  }
  var lang = 'ar';
  try { lang = localStorage.getItem('arumah-lang') === 'en' ? 'en' : 'ar'; } catch (e) {}
  var dict = {};
  function t(k) { var d = dict[k]; return d ? (d[lang] || d.ar) : k; }
  function applyLang() {
    document.documentElement.lang = lang;
    document.documentElement.dir = lang === 'en' ? 'ltr' : 'rtl';
    document.querySelectorAll('[data-i18n]').forEach(function (e) { e.textContent = t(e.getAttribute('data-i18n')); });
    document.querySelectorAll('[data-i18n-ph]').forEach(function (e) { e.placeholder = t(e.getAttribute('data-i18n-ph')); });
    var b = document.getElementById('langBtn'); if (b) b.textContent = lang === 'en' ? 'العربية' : 'English';
    try { localStorage.setItem('arumah-lang', lang); } catch (e) {}
  }
  function initLang(d, onChange) {
    dict = d; applyLang();
    var b = document.getElementById('langBtn');
    if (b) b.addEventListener('click', function () { lang = lang === 'en' ? 'ar' : 'en'; applyLang(); if (onChange) onChange(); });
  }
  /* فكّ صيغة roots.json المضغوطة بنيويًا في حزمة الزائر (v2
     عمودية) — نسخة هذا الملف من مفكّك index.html نفسه؛ الصيغة
     المصدرية (مصفوفة) تمر كما هي. */
  function decodeRootsData(data) {
    if (Array.isArray(data)) return data;
    if (!data || data.v !== 2 || typeof data.r !== 'string') return data;
    var KIND = { '3': 'ثلاثي', '4': 'رباعي', '5': 'خماسي' };
    var roots = data.r.split('|').map(function (root, i) {
      var d = { root: root, letters: root.split(''), tier: 'basic' };
      var k = (data.k || '').charAt(i);
      if (KIND[k]) d.kind = KIND[k];
      return d;
    });
    (data.t || []).forEach(function (p) { roots[p[0]].tier = p[1]; });
    (data.q || []).forEach(function (p) { roots[p[0]].quranCount = p[1]; });
    (data.vc || []).forEach(function (p) { roots[p[0]].verseCount = p[1]; });
    (data.w || []).forEach(function (p) {
      roots[p[0]].quranWords = p[1].split(',').map(function (w) {
        var sep = w.lastIndexOf(':');
        return { form: w.slice(0, sep), count: Number(w.slice(sep + 1)) };
      });
    });
    Object.keys(data.x || {}).forEach(function (i) {
      var extra = data.x[i];
      Object.keys(extra).forEach(function (key) { roots[i][key] = extra[key]; });
    });
    return roots;
  }
  /* CYCLE4-PERF: مفكّكا فهرس الكلمات وشريحة المعاجم v2 — نسختا
     هذا الملف من مفكّكي index.html؛ الصيغ القديمة تمر كما هي. */
  function decodeWordIndex(data) {
    if (!data || data.v !== 2 || typeof data.r !== 'string' || !Array.isArray(data.w)) return data;
    var out = {};
    data.r.split('|').forEach(function (root, i) {
      var prev = '';
      (data.w[i] ? data.w[i].split('|') : []).forEach(function (code) {
        var word = prev.slice(0, Number(code.charAt(0))) + code.slice(1);
        out[word] = root;
        prev = word;
      });
    });
    return out;
  }
  function decodeLexiconShard(data) {
    if (Array.isArray(data)) return data;
    if (!data || data.v !== 2) return data;
    var pos = 0;
    return data.r.split('|').map(function (root, i) {
      var excerpts = (data.e[i] || '').split('').map(function (digit) {
        return { text: data.t[pos++], book: data.b[Number(digit)] };
      });
      return { root: root, excerpts: excerpts };
    });
  }
  var engine = null;
  function loadEngine() {
    if (!engine) engine = Promise.all([get('data/roots.json').then(decodeRootsData), get('data/word-index.json').then(decodeWordIndex), get('data/analyzer-lemmas.json')])
      .then(function (a) { return { roots: a[0], wi: a[1], lm: a[2], ri: analyzerBuildRootIndex(a[0]),
        byRoot: Object.fromEntries(a[0].map(function (r) { return [r.letters.join('-'), r]; })) }; });
    return engine;
  }
  /* أدلة جذر: مدخل المعنى + مقتطفات المعاجم، شارد الحرف الأول فقط */
  function rootEvidence(root) {
    var letter = root.split('-')[0];
    /* CYCLE4-PERF: شريحة الحرفين أولًا، وملف الحرف الكامل احتياطي
       لكاش قديم؛ المفكّك يقبل الصيغتين. */
    var bucket = root.split('-').slice(0, 2).join('-');
    return Promise.all([
      get('data/meanings/' + encodeURIComponent(letter) + '.json').catch(function () { return { meanings: [] }; }),
      get('data/lexicons/' + encodeURIComponent(bucket) + '.json').then(decodeLexiconShard)
        .catch(function () {
          return get('data/lexicons/' + encodeURIComponent(letter) + '.json').then(decodeLexiconShard);
        }).catch(function () { return []; })
    ]).then(function (a) {
      return { meaning: a[0].meanings.find(function (e) { return e.root === root; }) || null,
        excerpts: ((a[1].find(function (e) { return e.root === root; }) || {}).excerpts) || [] };
    });
  }
  function evidenceNode(root, rootRec, ev) {
    var box = el('div', 'evidence');
    if (rootRec && rootRec.gloss) box.append(el('p', 'big', rootRec.gloss));
    if (ev.meaning) {
      var m = ev.meaning;
      box.append(el('p', null, (m.needsReview || !m.summary) ? t('needsReview') : m.summary));
      if (m.quote) {
        box.append(el('span', 'tag', t('verbatim')));
        box.append(el('blockquote', null, m.quote));
        box.append(el('p', 'meta', m.book || ''));
      }
      if (m.needsReview || m.reviewStatus === 'draft-unreviewed' || m.summaryType === 'editorial')
        box.append(el('p', null), el('span', 'tag', lang === 'en' ? 'Unreviewed draft — مسودة — لم تُراجَع' : 'مسودة — لم تُراجَع'));
    } else if (rootRec && rootRec.senses && rootRec.senses.length) {
      rootRec.senses.forEach(function (s) {
        box.append(el('p', null, s.text + (s.source ? ' — ' + s.source : '')));
      });
    } else box.append(el('p', 'meta', t('noMeaning')));
    if (rootRec && rootRec.variants && rootRec.variants.length) {
      rootRec.variants.forEach(function (v) {
        var p = el('p'); p.append(el('span', 'tag', t('disputed') + ' ' + v.form), document.createTextNode(' ' + (v.note || '')));
        box.append(p);
      });
    }
    if (rootRec && rootRec.quranWords && rootRec.quranWords.length) {
      box.append(el('p', 'meta', t('quranForms') + ': ' + rootRec.quranWords.map(function (w) { return w.form + ' (' + w.count + ')'; }).join('، ')));
      /* «يَبْكُونَ (٥)» هنا و«×٢» في التشكيل: الرقمان صحيحان
         وبيعدّوا حاجتين مختلفتين، فالفرق بيتقال في مكانه. */
      box.append(el('p', 'meta', lang === 'en'
        ? 'The number here counts the whole lemma with all its inflections, and the form shown is its most frequent spelling. In the diacritization tool, ×n counts that exact vocalized spelling alone — so يَبْكُونَ is (5) here and ×2 there.'
        : 'الرقم هنا عدّ اللمة كلها بتصاريفها، والصيغة المعروضة هي أكثر رسومها ورودًا. أما × في أداة التشكيل فتعدّ الرسم المشكول نفسه وحده — لذلك «يَبْكُونَ» هنا (٥) وهناك ×٢.'));
    }
    if (ev.excerpts.length) {
      box.append(el('h4', null, t('lexicons') + ' (' + ev.excerpts.length + ')'));
      ev.excerpts.forEach(function (x) {
        var d = el('details'); d.append(el('summary', null, x.book));
        d.append(el('blockquote', null, x.text)); box.append(d);
      });
    } else box.append(el('p', 'meta', t('noExcerpts')));
    return box;
  }
  window.ArumahPublic = { get: get, el: el, t: t, initLang: initLang, loadEngine: loadEngine,
    rootEvidence: rootEvidence, evidenceNode: evidenceNode, lang: function () { return lang; } };
})();
