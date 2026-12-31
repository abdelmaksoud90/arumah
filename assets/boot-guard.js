/* أرومة — حارس الإقلاع (2026-12-19، عطل «الأزرار مش بتفتح»)
   ملف خارجي قصدًا: سياسة CSP بتسمح بـ'self' دايمًا، فالحارس
   بيشتغل حتى لو السكربتات الداخلية اتحبست عشان بصمات الترويسات
   مش مطابقة للصفحة (نشر وسيط أو كاش مخلوط). مهمته حاجتين:
   ١) لمسة بدري على شبكة بطيئة ما تضيعش: الأزرار بتظهر قبل ما
      السكربت الكبير يوصل بثواني، فالحارس بيفتكر آخر قسم اتداس
      ويفتحه أول ما التطبيق يجهز، مع رسالة «جارٍ التجهيز» صريحة.
   ٢) صفحة ميتة (سكربت داخلي محبوس) بتعالج نفسها: مسح كاش
      الصفحات، فك الـService Worker، وإعادة تحميل نظيفة مرة
      واحدة، من غير مساس بحزم عدم الاتصال ولا بيانات المستخدم. */
(function () {
  var pending = null;
  var pendingSearch = null;
  var note = null;
  function showNote(text) {
    if (!document.body) return;
    if (!note) {
      note = document.createElement('div');
      note.setAttribute('role', 'status');
      note.style.position = 'fixed';
      note.style.insetInlineStart = '16px';
      note.style.insetInlineEnd = '16px';
      note.style.bottom = '16px';
      note.style.zIndex = '2000';
      note.style.background = '#0c2b26';
      note.style.color = '#faf6ef';
      note.style.padding = '12px 16px';
      note.style.borderRadius = '10px';
      note.style.textAlign = 'center';
      note.style.font = 'inherit';
      note.style.boxShadow = '0 6px 24px rgba(0,0,0,.25)';
      document.body.appendChild(note);
    }
    note.textContent = text;
  }
  function hideNote() { if (note && note.parentNode) note.parentNode.removeChild(note); note = null; }

  /* ١) اللمسات المبكرة: أي زر قسم أو بطاقة مهمة قبل الجاهزية */
  document.addEventListener('click', function (e) {
    if (window.__ARUMAH_READY__) return;
    var t = e.target;
    while (t && t !== document.body && !(t.getAttribute && (t.getAttribute('data-task-target') || (t.classList && t.classList.contains('browse-btn') && t.id)))) t = t.parentNode;
    if (!t || t === document.body || !t.getAttribute) return;
    pending = t.getAttribute('data-task-target') || t.id;
    showNote('جارٍ تجهيز أرومة… هيفتح القسم أول ما تجهز');
  }, true);

  /* CYCLE5: an early search submit (deferred app script not ready yet)
     must not reload/lose the query — queue and replay it on ready. */
  document.addEventListener('submit', function (e) {
    if (window.__ARUMAH_READY__) return;
    if (!e.target || e.target.id !== 'searchForm') return;
    e.preventDefault();
    var input = document.getElementById('searchInput');
    pendingSearch = input ? input.value : '';
    showNote('جارٍ تجهيز أرومة… هيتنفذ بحثك أول ما تجهز');
  }, true);

  function replay() {
    if (pendingSearch != null) {
      var q = pendingSearch; pendingSearch = null; hideNote();
      var input = document.getElementById('searchInput');
      var form = document.getElementById('searchForm');
      if (input && form) {
        input.value = q;
        input.dispatchEvent(new Event('input', { bubbles: true }));
        form.requestSubmit();
      }
      return;
    }
    if (!pending) { hideNote(); return; }
    var id = pending; pending = null; hideNote();
    var btn = document.getElementById(id);
    if (btn) btn.click();
  }

  /* ٢) العلاج الذاتي لصفحة مات سكربتها الداخلي */
  function recover() {
    var tries = 0;
    try { tries = +(sessionStorage.getItem('arumah-boot-recovery') || 0); } catch (e) { /* بلا تخزين جلسة */ }
    if (tries >= 2) {
      showNote('الصفحة مش جاهزة — اقفل التبويب وافتح أرومة من جديد');
      return;
    }
    try { sessionStorage.setItem('arumah-boot-recovery', String(tries + 1)); } catch (e) { /* تجاهل */ }
    showNote('جارٍ تحديث أرومة لنسخة نظيفة…');
    var jobs = [];
    if (window.caches) {
      jobs.push(caches.keys().then(function (keys) {
        return Promise.all(keys.filter(function (k) {
          /* ذاكرة الصفحات باسمها في المصدر (arumah-static-*) وفي الحزمة
             العامة (arumah-public-*)؛ حزم عدم الاتصال والبيانات والخطوط
             (arumah-packs-/data-/fonts-) لا تُمسّ */
          return k.indexOf('arumah-static-') === 0 || k.indexOf('arumah-public-') === 0;
        })
          .map(function (k) { return caches.delete(k); }));
      }).catch(function () { /* الكاش مش متاح */ }));
    }
    if ('serviceWorker' in navigator) {
      jobs.push(navigator.serviceWorker.getRegistrations().then(function (rs) {
        return Promise.all(rs.map(function (r) { return r.unregister(); }));
      }).catch(function () { /* تجاهل */ }));
    }
    Promise.all(jobs).then(function () {
      setTimeout(function () { location.reload(); }, 600);
    });
  }

  function onReady() {
    if (window.__ARUMAH_READY__) {
      try { sessionStorage.removeItem('arumah-boot-recovery'); } catch (e) { /* تجاهل */ }
      replay();
      /* تحديث SW صريح عشان نسخة جديدة ما تستناش فحص المتصفح */
      if ('serviceWorker' in navigator) {
        navigator.serviceWorker.getRegistration().then(function (r) { if (r) r.update(); }).catch(function () {});
      }
    } else {
      recover();
    }
  }
  if (document.readyState === 'loading') document.addEventListener('DOMContentLoaded', onReady);
  else onReady();
})();
