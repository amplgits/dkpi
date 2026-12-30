/* Keeps the app's own files on the device, so it opens quickly and also without internet.
   The dashboard data is never handled here: it goes straight to Firebase. */
const CACHE = 'ampl-gm-v3';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'favicon.ico', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'icon-maskable-192.png', 'icon-maskable-512.png', 'apple-touch-icon.png'];
const LIBRARIES = ['fonts.googleapis.com', 'fonts.gstatic.com', 'cdn.jsdelivr.net'];

self.addEventListener('install', e => {
  e.waitUntil(caches.open(CACHE).then(c => c.addAll(SHELL)).then(() => self.skipWaiting()));
});
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys()
    .then(names => Promise.all(names.filter(n => n.startsWith('ampl-gm-') && n !== CACHE).map(n => caches.delete(n))))
    .then(() => self.clients.claim()));
});

const keep = (request, response) => {
  if (response.ok) { const copy = response.clone(); caches.open(CACHE).then(c => c.put(request, copy)); }
  return response;
};

self.addEventListener('fetch', e => {
  const request = e.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.pathname.includes('/view/')) return;          // dashboard data and keys are never saved here
  if (url.origin === self.location.origin) {
    // newest version first, saved copy when there is no internet
    e.respondWith(fetch(request).then(r => keep(request, r))
      .catch(() => caches.match(request, { ignoreSearch: true })
        .then(hit => hit || (request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
  } else if (LIBRARIES.includes(url.hostname)) {
    // fonts and the 3D library never change for a given address
    e.respondWith(caches.match(request).then(hit => hit || fetch(request).then(r => keep(request, r))));
  }
});