/* Keeps the app's own files on the device, so it opens quickly and also without internet.
   The dashboard data is never handled here: it goes straight to Firebase. */
const CACHE = 'ampl-gm-v18';
const SHELL = ['./', 'index.html', 'manifest.webmanifest', 'favicon.ico', 'icon.svg', 'icon-192.png', 'icon-512.png',
  'icon-maskable-192.png', 'icon-maskable-512.png', 'apple-touch-icon.png', 'intro.mp4'];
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

// iPhones ask for a video in pieces, so the saved file is cut to the piece that was asked for.
async function video(request) {
  let full = await caches.match('intro.mp4');
  if (!full) {
    const fresh = await fetch('intro.mp4');
    if (fresh.status !== 200) return fresh;
    full = keep('intro.mp4', fresh);
  }
  const range = /bytes=(\d+)-(\d*)/.exec(request.headers.get('range') || '');
  if (!range) return full;
  const data = await full.arrayBuffer(), from = +range[1], to = range[2] ? Math.min(+range[2], data.byteLength - 1) : data.byteLength - 1;
  return new Response(data.slice(from, to + 1), { status: 206, headers: {
    'Content-Type': 'video/mp4', 'Accept-Ranges': 'bytes',
    'Content-Range': 'bytes ' + from + '-' + to + '/' + data.byteLength, 'Content-Length': String(to - from + 1) } });
}

self.addEventListener('fetch', e => {
  const request = e.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  if (url.pathname.includes('/view/')) return;          // dashboard data and keys are never saved here
  if (url.origin === self.location.origin && url.pathname.endsWith('/intro.mp4')) {
    e.respondWith(video(request));                        // to change the video, also change the CACHE name above
  } else if (url.origin === self.location.origin) {
    // newest version first, saved copy when there is no internet
    e.respondWith(fetch(request).then(r => keep(request, r))
      .catch(() => caches.match(request, { ignoreSearch: true })
        .then(hit => hit || (request.mode === 'navigate' ? caches.match('index.html') : Response.error()))));
  } else if (LIBRARIES.includes(url.hostname)) {
    // fonts and the 3D library never change for a given address
    e.respondWith(caches.match(request).then(hit => hit || fetch(request).then(r => keep(request, r))));
  }
});
