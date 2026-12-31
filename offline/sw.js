/* 아프리카 오프라인 PWA — 서비스 워커 (cache-first, 완전 오프라인 동작) */
const CACHE_NAME = 'africa-offline-v1';

/* 설치 시 프리캐시할 파일 전량 (경로는 이 sw.js 위치 기준 상대 경로) */
const ASSETS = [
  './',
  './index.html',
  './board.html',
  './fx.html',
  './phrasebook.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png'
];

async function notify(message) {
  try {
    const clients = await self.clients.matchAll({ includeUncontrolled: true });
    for (const client of clients) client.postMessage(message);
  } catch (e) {}
}

self.addEventListener('install', (event) => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE_NAME);
    for (let i = 0; i < ASSETS.length; i++) {
      const url = ASSETS[i];
      const res = await fetch(new Request(url, { cache: 'reload' }));
      if (!res || !res.ok) throw new Error('precache failed: ' + url + ' (' + (res && res.status) + ')');
      await cache.put(url, res);
      await notify({ type: 'precache-progress', done: i + 1, total: ASSETS.length, file: url });
    }
    await notify({ type: 'precache-complete', total: ASSETS.length });
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', (event) => {
  event.waitUntil((async () => {
    const keys = await caches.keys();
    await Promise.all(keys.filter((k) => k !== CACHE_NAME).map((k) => caches.delete(k)));
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', (event) => {
  const req = event.request;
  if (req.method !== 'GET') return;

  let url;
  try { url = new URL(req.url); } catch (e) { return; }
  /* 다른 출처(지도 링크 등)는 서비스 워커가 가로채지 않는다 */
  if (url.origin !== self.location.origin) return;

  event.respondWith((async () => {
    const cache = await caches.open(CACHE_NAME);
    const cached = await cache.match(req, { ignoreSearch: true });
    if (cached) return cached;

    try {
      const res = await fetch(req);
      if (res && res.ok && res.type === 'basic') {
        cache.put(req, res.clone()).catch(() => {});
      }
      return res;
    } catch (e) {
      if (req.mode === 'navigate') {
        const fallback = await cache.match('./index.html');
        if (fallback) return fallback;
      }
      return Response.error();
    }
  })());
});
