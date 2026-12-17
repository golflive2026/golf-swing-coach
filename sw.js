// Service worker: offline app shell + cached AI model.
const VERSION = 'gsc-v43';
const SHELL = ['./', 'index.html', 'css/app.css', 'js/app.js', 'js/engine.js', 'js/faults.js', 'js/live.js', 'js/recorder.js',
  'js/store.js', 'js/draw.js', 'js/voice.js', 'js/charts.js', 'js/media.js', 'js/pose.js', 'js/coachtext.js', 'js/coachtext-faults.js',
  'js/framecap.js', 'js/shotlog.js', 'js/sharevideo.js', 'js/claudenotes.js', 'js/ballflight.js', 'js/lessons.js', 'js/club.js', 'js/engine3d.js', 'js/putt-engine.js', 'js/putt-coach.js', 'js/putt-app.js', 'js/live-putt.js', 'js/topdown.js', 'js/marker.js', 'marker.html', 'assets/blank-portrait.mp4', 'assets/blank-landscape.mp4', 'manifest.webmanifest', 'icons/icon-192.png'];
self.addEventListener('install', e => { e.waitUntil(caches.open(VERSION).then(c => c.addAll(SHELL.map(u => new Request(u, { cache: 'reload' })))).then(() => self.skipWaiting())); });
self.addEventListener('activate', e => {
  e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k !== VERSION && k !== 'gsc-heavy').map(k => caches.delete(k)))).then(() => self.clients.claim()));
});
self.addEventListener('fetch', e => {
  const url = new URL(e.request.url);
  if (e.request.method !== 'GET') return;
  const heavy = url.hostname === 'storage.googleapis.com' || url.pathname.includes('/vendor/');
  if (heavy) { // cache-first: model + wasm rarely change
    e.respondWith(caches.open('gsc-heavy').then(async c => {
      const hit = await c.match(e.request);
      if (hit) return hit;
      const res = await fetch(e.request);
      if (res.ok) c.put(e.request, res.clone());
      return res;
    }));
  } else if (url.origin === location.origin) { // network-first, and always ask the server (GitHub Pages
    // lets the browser keep files 10 min), so a new version arrives the next time the app opens
    e.respondWith(fetch(e.request, { cache: 'no-cache' }).then(res => {
      if (res.ok) { const copy = res.clone(); caches.open(VERSION).then(c => c.put(e.request, copy)); }
      return res;
    }).catch(() => caches.match(e.request).then(r => r || caches.match('index.html'))));
  }
});
