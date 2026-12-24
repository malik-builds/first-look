// Made by tools/make-sw.mjs. Keeps the whole app on the phone so it works with no signal.
const V = 'first-look-097c7934ff', LATER = 'first-look-listening-6df7e48733', FILES = ["./","assets/car.glb","assets/fonts/overpass.woff2","assets/icon-192.png","assets/icon-512.png","assets/icon.svg","assets/lot-small.webp","assets/lot.webp","assets/shadow.webp","assets/words.bin","assets/words.json","css/app.css","index.html","js/agent.js","js/app.js","js/art.js","js/car3d.js","js/device.js","js/ears.js","js/engine.js","js/know.js","js/listen.js","js/records.js","js/share.js","js/sounds.js","js/sources.js","js/store.js","js/understand.js","js/views.js","js/words.js","manifest.webmanifest","vendor/three.js"]
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('first-look-') && k !== V && k !== LATER).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return // government records always come fresh
  if (e.request.mode === 'navigate') return e.respondWith(caches.match('index.html').then(r => r || fetch(e.request)))
  const big = /yamnet|\/ort[.-]/.test(u.pathname)
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(x => { if (big && x.ok) { const k = x.clone(); caches.open(LATER).then(c => c.put(e.request, k)) } return x })))
})
