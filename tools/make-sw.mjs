// Lists every file the app needs and stamps the offline worker with their hash, so a new version always replaces the
// old one. Run it after any change: npm run build
import { readdirSync, readFileSync, writeFileSync, statSync } from 'node:fs'
import { createHash } from 'node:crypto'
import { fileURLToPath } from 'node:url'

const root = new URL('../', import.meta.url), at = f => new URL(f, root)
const walk = d => readdirSync(at(d)).flatMap(f => { const p = `${d}/${f}`; return statSync(at(p)).isDirectory() ? walk(p) : [p] })
const LATER = /yamnet\.onnx|ort[.-]/, PLACES = /shops\/-?\d/, JUNK = /\.DS_Store/ // big or local things are kept the first time someone uses them
const stamp = files => { const h = createHash('sha256'); for (const f of files) h.update(f).update(readFileSync(at(f))); return h.digest('hex').slice(0, 10) }

export const makeWorker = () => {
  const all = [...walk('js'), ...walk('assets'), ...walk('vendor')].filter(f => !JUNK.test(f)), files = ['index.html', 'shop.html', 'manifest.webmanifest', 'css/app.css', 'css/shop.css', ...all.filter(f => !LATER.test(f) && !PLACES.test(f))].sort()
  const version = stamp(files), text = `// Made by tools/make-sw.mjs. Keeps the whole app on the phone so it works with no signal.
const V = 'first-look-${version}', LATER = 'first-look-listening-${stamp(all.filter(f => LATER.test(f)).sort())}', PLACES = 'first-look-places-${stamp(all.filter(f => PLACES.test(f)).sort())}', FILES = ${JSON.stringify(['./', ...files])}
self.addEventListener('install', e => e.waitUntil(caches.open(V).then(c => c.addAll(FILES.map(f => new Request(f, { cache: 'reload' })))).then(() => self.skipWaiting())))
self.addEventListener('activate', e => e.waitUntil(caches.keys().then(ks => Promise.all(ks.filter(k => k.startsWith('first-look-') && ![V, LATER, PLACES].includes(k)).map(k => caches.delete(k)))).then(() => self.clients.claim())))
self.addEventListener('fetch', e => {
  const u = new URL(e.request.url); if (e.request.method !== 'GET' || u.origin !== location.origin || u.pathname.includes('/api/')) return // government records and mail always come fresh
  if (e.request.mode === 'navigate') return e.respondWith(caches.match(u.pathname.endsWith('/shop.html') ? 'shop.html' : 'index.html').then(r => r || fetch(e.request)))
  const keep = /yamnet|\\/ort[.-]/.test(u.pathname) ? LATER : /\\/shops\\/-?\\d/.test(u.pathname) ? PLACES : ''
  e.respondWith(caches.match(e.request, { ignoreSearch: true }).then(r => r || fetch(e.request).then(x => { if (keep && x.ok) { const copy = x.clone(); caches.open(keep).then(c => c.put(e.request, copy)) } return x })))
})
`
  return { text, version, files }
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { text, version, files } = makeWorker(); writeFileSync(at('sw.js'), text)
  process.stdout.write(`${version} ${files.length} files, ${(files.reduce((n, f) => n + statSync(at(f)).size, 0) / 1e6).toFixed(1)} MB\n`)
}
