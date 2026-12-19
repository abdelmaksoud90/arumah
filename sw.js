/* أرومة — Service Worker
   يخزّن صفحة التطبيق وملف البيانات والخطوط والأيقونات ليعمل التطبيق بدون إنترنت،
   ويعرض صفحة احتياطية عند فشل التنقّل بدون اتصال. */

var STATIC_CACHE = 'arumah-static-v155';
var FONT_CACHE = 'arumah-fonts-v1';
/* Phase 59: حزم اختيارية بطلب المستخدم — لا تُمسح عند التفعيل */
var PACK_CACHE = 'arumah-packs-v1';
/* Autonomous: بيانات كسولة مخزنة أثناء الاستعمال في كاش دائم لا يُمسح عند رفع إصدار SW */
var DATA_CACHE = 'arumah-data-v1';

/* جذر التطبيق: مجلد هذا الملف نفسه — النسخة الأساسية بجانب index.html في الجذر،
   ونسخة assets/ احتياطية لبيئات لا تخدم ملفات الجذر */
var APP_ROOT = new URL('.', self.location.href);

function appUrl(path) {
  return new URL(path, APP_ROOT).href;
}

var OFFLINE_URL = appUrl('assets/offline.html');

/* ملفات تُخزَّن وقت التثبيت — كل ملف على حدة حتى لا يفشل التثبيت كله
   إن تعذّر الوصول لملف واحد (مثل data/roots.json في بعض بيئات النشر) */
/* Fix18-3: الأساسيات فقط تحجب التثبيت؛ الباقي يُخزَّن في الخلفية بعد التفعيل
   (نفس الملفات في النهاية، وruntime cache يكمّل أي نقص) */
var PRECACHE_URLS = [
  appUrl('index.html'),
  appUrl('data/roots.json'),
  appUrl('data/meanings/index.json'),
  appUrl('data/weights.json'),
  appUrl('assets/manifest.json'),
  appUrl('assets/boot-guard.js'),
  appUrl('assets/icon-192.png'),
  appUrl('assets/icon-512.png'),
  appUrl('assets/icon-maskable-512.png'),
  appUrl('assets/apple-touch-icon.png'),
  OFFLINE_URL
];
var PRECACHE_EXTRA_URLS = [
  appUrl('data/word-index.json'),
  appUrl('data/analyzer-lemmas.json'),
  appUrl('data/offline/index.json')
];

self.addEventListener('install', function (event) {
  event.waitUntil(
    caches.open(STATIC_CACHE).then(function (cache) {
      return Promise.all(
        PRECACHE_URLS.map(function (url) {
          return cache.add(url).catch(function () { /* ملف غير متاح في هذه البيئة — تخطَّه */ });
        })
      );
    }).then(function () {
      return self.skipWaiting();
    }).then(function () {
      /* خلفية: لا تحجب التفعيل ولا أول رسم */
      return caches.open(STATIC_CACHE).then(function (cache) {
        return Promise.all(PRECACHE_EXTRA_URLS.map(function (url) {
          return cache.add(url).catch(function () {});
        }));
      }).catch(function () {});
    })
  );
});

self.addEventListener('activate', function (event) {
  event.waitUntil(
    caches.keys().then(function (keys) {
      return Promise.all(
        keys.map(function (key) {
          if (key !== STATIC_CACHE && key !== FONT_CACHE && key !== PACK_CACHE && key !== DATA_CACHE) return caches.delete(key);
        })
      );
    }).then(function () {
      /* Phase 55: تحميل تنقّل مسبق بالتوازي مع إقلاع الـ Service Worker */
      if (self.registration.navigationPreload) {
        return self.registration.navigationPreload.enable();
      }
    }).then(function () {
      return self.clients.claim();
    })
  );
});

function isFontRequest(url) {
  return url.hostname === 'fonts.googleapis.com' || url.hostname === 'fonts.gstatic.com';
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;

  var url = new URL(request.url);

  /* التنقّل بين الصفحات: الشبكة أولًا، ثم النسخة المخزّنة، ثم الصفحة الاحتياطية */
  if (request.mode === 'navigate') {
    event.respondWith(
      Promise.resolve(event.preloadResponse).then(function (preloaded) {
        return preloaded || fetch(request);
      }).then(function (response) {
        if (response && response.ok) {
          var copy = response.clone();
          /* Stage 1: كل صفحة تُخزَّن بمفتاحها — about.html لا تكتب فوق index.html */
          var key = /\/(index\.html)?$/.test(url.pathname) ? appUrl('index.html') : request;
          caches.open(STATIC_CACHE).then(function (cache) { cache.put(key, copy); });
        }
        return response;
      }).catch(function () {
        return caches.match(request, { ignoreSearch: true }).then(function (cached) {
          return cached || caches.match(appUrl('index.html'));
        }).then(function (cached) {
          return cached || caches.match(OFFLINE_URL);
        });
      })
    );
    return;
  }

  /* خطوط جوجل: من الذاكرة أولًا مع تحديث في الخلفية */
  if (isFontRequest(url)) {
    event.respondWith(
      caches.open(FONT_CACHE).then(function (cache) {
        return cache.match(request).then(function (cached) {
          var network = fetch(request).then(function (response) {
            if (response && (response.status === 200 || response.type === 'opaque')) {
              cache.put(request, response.clone());
            }
            return response;
          }).catch(function () { return cached; });
          return cached || network;
        });
      })
    );
    return;
  }

  /* باقي طلبات نفس الأصل (البيانات، الأيقونات، المانيفست): ذاكرة أولًا ثم شبكة مع التخزين */
  if (url.origin === self.location.origin) {
    event.respondWith(
      caches.match(request, { ignoreSearch: true }).then(function (cached) {
        var network = fetch(request).then(function (response) {
          if (response && response.status === 200) {
            var copy = response.clone();
            caches.open(DATA_CACHE).then(function (cache) { cache.put(request, copy); });
          }
          return response;
        }).catch(function () { return cached; });
        return cached || network;
      })
    );
  }
});
