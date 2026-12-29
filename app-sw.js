/* 快速笔记 · Service Worker
   页面和 css/js 一律 network-first：改版后一刷新就是新版；
   图片等静态资源 cache-first + 后台更新；断网时全部回落到缓存。 */
const VER = 'qn-v17';
const CORE = [
  './',
  './index.html',
  './styles.css?v=20261229b',
  './app.js?v=20261229b',
  './app2.js?v=20261229b',
  './manifest.json',
  './apple-touch-icon.png',
  './icon-192.png',
  './icon-512.png'
];

self.addEventListener('install', e => {
  e.waitUntil(
    caches.open(VER).then(c => c.addAll(CORE.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', e => {
  e.waitUntil(
    caches.keys()
      .then(keys => Promise.all(keys.filter(k => k !== VER).map(k => caches.delete(k))))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', e => {
  const req = e.request;
  if (req.method !== 'GET') return;
  const url = new URL(req.url);
  if (url.origin !== location.origin) return; // 第三方（同步接口 / 字体 / 二维码库）不接管

  if (req.mode === 'navigate') {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(r => {
          if (r && r.ok) {
            const copy = r.clone();
            caches.open(VER).then(c => c.put('./index.html', copy));
          }
          return r;
        })
        .catch(() => caches.match('./index.html').then(r => r || caches.match('./')))
    );
    return;
  }

  /* 代码类资源走「网络优先」，保证改版后一刷新就是新版；断网时回落到缓存。
     图片等大文件仍用「缓存优先 + 后台更新」。 */
  const isCode = /\.(css|js)$/.test(url.pathname);
  if (isCode) {
    e.respondWith(
      fetch(req, { cache: 'no-store' })
        .then(r => {
          if (r && r.ok) {
            const copy = r.clone();
            caches.open(VER).then(c => c.put(req, copy));
          }
          return r;
        })
        .catch(() => caches.match(req))
    );
    return;
  }

  e.respondWith(
    caches.match(req).then(hit => {
      const net = fetch(req)
        .then(r => {
          if (r && r.ok) {
            const copy = r.clone();
            caches.open(VER).then(c => c.put(req, copy));
          }
          return r;
        })
        .catch(() => hit);
      return hit || net;
    })
  );
});
