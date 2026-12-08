const CACHE_NAME = 'hesab-shell-v43';
function fetchTimed(input, options = {}, timeoutMs = 8000) {
  const controller = new AbortController();
  const timer = setTimeout(() => controller.abort(), timeoutMs);
  return fetch(input, { ...options, signal: controller.signal }).finally(() => clearTimeout(timer));
}

const APP_FILES = [
  './',
  './index.html',
  './manifest.webmanifest',
  './icon-192.png',
  './icon-512.png',
  './apple-touch-icon.png',
  './login-screen.png',
  './signup-screen.png',
  './login-extended-backdrop.png',
  './signup-extended-backdrop.png'
];

self.addEventListener('install', event => {
  event.waitUntil(
    caches.open(CACHE_NAME)
      .then(cache => cache.addAll(APP_FILES.map(f => new Request(f, { cache: 'reload' }))))
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', event => {
  event.waitUntil(
    caches.keys()
      .then(keys => Promise.all(
        keys
          .filter(key => key.startsWith('hesab-shell-') || key.startsWith('hesab-v'))
          .filter(key => key !== CACHE_NAME)
          .map(key => caches.delete(key))
      ))
      .then(() => self.clients.claim())
  );
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.origin !== self.location.origin) return;

  // Explicit version probes must not be answered from the cache.
  if (url.searchParams.has('v')) return;

  if (request.mode === 'navigate') {
    const refresh = caches.open(CACHE_NAME).then(async cache => {
      const response = await fetchTimed(request.url, { cache: 'no-store' });
      if (response && response.ok) await cache.put('./index.html', response.clone());
      return response;
    }).catch(() => null);

    // Register the background task synchronously during event dispatch.
    event.waitUntil(refresh.then(() => undefined).catch(() => undefined));
    event.respondWith((async () => {
      const cache = await caches.open(CACHE_NAME);
      const cached = (await cache.match('./index.html')) || (await cache.match('./'));
      if (cached) return cached;
      const response = await refresh;
      return response || new Response('برای اجرای برنامه، یک‌بار آن را در حالت آنلاین باز کنید.', {
        status: 503,
        headers: { 'Content-Type': 'text/plain; charset=utf-8' }
      });
    })());
    return;
  }

  const refresh = fetchTimed(request).then(async response => {
    if (response && response.ok) {
      const cache = await caches.open(CACHE_NAME);
      await cache.put(request, response.clone());
    }
    return response;
  }).catch(() => null);
  event.waitUntil(refresh.then(() => undefined).catch(() => undefined));
  event.respondWith((async () => {
    const cached = await caches.match(request, { ignoreSearch: true });
    if (cached) return cached;
    const response = await refresh;
    return response || new Response('', { status: 504, statusText: 'Offline' });
  })());
});

/* ---------- هشدار سررسید در پس‌زمینه (Android/Chrome، برنامهٔ نصب‌شده) ---------- */

function hesabReadDues() {
  return new Promise(resolve => {
    try {
      const open = indexedDB.open('hesab-alarm', 1);
      open.onupgradeneeded = () => open.result.createObjectStore('kv');
      open.onerror = () => resolve([]);
      open.onsuccess = () => {
        try {
          const db = open.result;
          const get = db.transaction('kv').objectStore('kv').get('dues');
          get.onsuccess = () => { db.close(); resolve(get.result || []); };
          get.onerror = () => { db.close(); resolve([]); };
        } catch (e) {
          resolve([]);
        }
      };
    } catch (e) {
      resolve([]);
    }
  });
}

async function hesabCheckDue() {
  const list = await hesabReadDues();
  const n = new Date();
  const today = Date.UTC(n.getFullYear(), n.getMonth(), n.getDate());

  for (const x of list) {
    const left = Math.round((x.g - today) / 864e5);
    if (left <= 0 || left <= x.rem) {
      const title = x.who ? (x.k === 'r' ? 'سررسید طلب از ' : 'سررسید بدهی به ') + x.w : (x.k === 'r' ? 'سررسید طلب دارید' : 'سررسید بدهی دارید');
      const existing = await self.registration.getNotifications({ tag: 'hesab-' + x.id });
      if (existing.length) continue;

      const when = left < 0 ? (-left) + ' روز گذشته'
                 : left === 0 ? 'امروز'
                 : left + ' روز مانده';

      await self.registration.showNotification(title, {
        body: (x.a ? x.a.toLocaleString('fa-IR') + ' تومان · ' : '') + when,
        tag: 'hesab-' + x.id,
        requireInteraction: true,
        vibrate: [300, 150, 300, 150, 300]
      });
    }
  }
}

self.addEventListener('periodicsync', event => {
  if (event.tag === 'hesab-due') event.waitUntil(hesabCheckDue());
});

self.addEventListener('notificationclick', event => {
  event.notification.close();
  event.waitUntil(
    clients.matchAll({ type: 'window' }).then(list =>
      list.length ? list[0].focus() : clients.openWindow('./')
    )
  );
});
