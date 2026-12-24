// Lists every file the app needs and stamps the offline worker with their hash, so a new version always replaces the old one.
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
const walk = d => readdirSync(d).flatMap(f => { const p = `${d}/${f}`; return statSync(p).isDirectory() ? walk(p) : [p] })
const LATER = /yamnet\.onnx|ort[.-]|\.DS_Store/ // the listening model is big, so it is kept the first time someone uses it
const files = ['index.html', 'manifest.webmanifest', 'css/app.css', ...walk('js'), ...walk('assets'), ...walk('vendor')].filter(f => !LATER.test(f)).sort()
const late = [...walk('assets'), ...walk('vendor')].filter(f => LATER.test(f) && !f.endsWith('.DS_Store')).sort(), lh = createHash('sha256'); for (const f of late) lh.update(f).update(readFileSync(f)); const lv = lh.digest('hex').slice(0, 10)
const h = createHash('sha256'); for (const f of files) h.update(f).update(readFileSync(f)); const v = h.digest('hex').slice(0, 10)
writeFileSync('sw.js', `// Made by tools/make-sw.mjs. Keeps the whole app on the phone so it works with no signal.
const V = 'first-look-${v}', LATER = 'first-look-listening-${lv}', FILES = ${JSON.stringify(['./', ...files])}
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('first-look-') && k !== V && k !== LATER).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin) return // government records always come fresh
  if (e.request.mode === 'navigate') return e.respondWith(caches.match('index.html').then(r => r || fetch(e.request)))
  const big = /yamnet|\\/ort[.-]/.test(u.pathname)
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(x => { if (big && x.ok) { const k = x.clone(); caches.open(LATER).then(c => c.put(e.request, k)) } return x })))
})
`)
console.log(v, files.length, 'files,', (files.reduce((n, f) => n + statSync(f).size, 0) / 1e6).toFixed(1), 'MB')
