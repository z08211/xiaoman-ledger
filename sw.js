/* 小满账本 Service Worker：缓存应用外壳，支持离线打开与安装成桌面应用 */
const CACHE = 'xiaoman-shell-v20270101-1';
const SHELL = [
  './',
  './index.html',
  './manifest.webmanifest',
  './assets/css/style.css',
  './assets/js/app.js',
  './assets/js/bus.js',
  './assets/js/charts.js',
  './assets/js/config.js',
  './assets/js/domain.js',
  './assets/js/store.js',
  './assets/js/utils.js',
  './assets/js/views/add.js',
  './assets/js/views/home.js',
  './assets/js/views/me.js',
  './assets/js/views/platform.js',
  './assets/js/views/records.js',
  './assets/js/views/shared.js',
  './assets/js/views/stats.js',
  './assets/vendor/echarts.min.js',
  './assets/vendor/supabase.js',
  './assets/img/apple-touch-icon.png',
  './assets/img/bg-default.jpg',
  './assets/img/bg-preset-1.jpg',
  './assets/img/bg-preset-2.jpg',
  './assets/img/bg-preset-3.jpg',
  './assets/img/empty.png',
  './assets/img/favicon.png',
  './assets/img/icon-192.png',
  './assets/img/icon-512.png',
];

self.addEventListener('install', (e) => {
  e.waitUntil(
    caches.open(CACHE).then((c) => c.addAll(SHELL)).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (e) => {
  e.waitUntil(
    caches.keys()
      .then((keys) => Promise.all(keys.filter((k) => k !== CACHE).map((k) => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', (e) => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return; // Supabase 等跨域请求直连

  e.respondWith(
    caches.match(req, { ignoreSearch: true }).then((hit) => {
      if (hit) {
        // 后台顺带刷新缓存，下次打开拿到新版本
        fetch(req).then((res) => {
          if (res && res.ok) caches.open(CACHE).then((c) => c.put(req, res.clone()));
        }).catch(() => {});
        return hit;
      }
      return fetch(req).then((res) => {
        if (res && res.ok) {
          const copy = res.clone();
          caches.open(CACHE).then((c) => c.put(req, copy));
        }
        return res;
      }).catch(() => {
        if (req.mode === 'navigate') return caches.match('./index.html');
        throw new Error('offline');
      });
    })
  );
});
