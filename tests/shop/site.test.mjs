import test, { after, before } from 'node:test'
import assert from 'node:assert/strict'
import { request } from 'node:http'
import { fileURLToPath } from 'node:url'
import { startSite } from '../../server/dev.mjs'

const root = fileURLToPath(new URL('../../', import.meta.url))
let site, base
before(async () => { site = await startSite({ root, port: 0, log: () => {} }); base = `http://127.0.0.1:${site.address().port}` })
after(() => site.close())
// fetch() tidies up a path like /../x before sending it, so the nasty ones go out raw.
const raw = path => new Promise((ok, no) => { const r = request({ host: '127.0.0.1', port: site.address().port, path }, x => { let body = ''; x.on('data', c => { body += c }); x.on('end', () => ok({ status: x.statusCode, body })) }); r.on('error', no); r.end() })

test('hands out the page and its files with the right types', async () => {
  for (const [path, type] of [['/', 'text/html'], ['/index.html?debug', 'text/html'], ['/shop.html', 'text/html'], ['/js/app.js', 'text/javascript'], ['/css/app.css', 'text/css'], ['/assets/shops/index.json', 'application/json'], ['/assets/fonts/overpass.woff2', 'font/woff2'], ['/assets/car.glb', 'model/gltf-binary'], ['/assets/zips.bin', 'application/octet-stream']]) {
    const r = await fetch(base + path); assert.equal(r.status, 200, path); assert.ok(r.headers.get('content-type').startsWith(type), `${path} ${r.headers.get('content-type')}`); await r.arrayBuffer()
  }
})
test('the mailbox answers on the same address', async () => {
  assert.deepEqual(await (await fetch(`${base}/api/box`)).json(), { ok: true })
  const id = 'A'.repeat(22), sent = await fetch(`${base}/api/box/${id}`, { method: 'POST', body: 'locked' }); assert.equal(sent.status, 201)
  assert.deepEqual(await (await fetch(`${base}/api/box/${id}`)).json(), { mail: [[1, 'locked']] })
})
test('never hands out anything outside the site, hidden files or private folders', async () => {
  for (const path of ['/../package.json', '/..%2f..%2fetc/passwd', '/%2e%2e/%2e%2e/etc/passwd', '/js/../../../etc/passwd', '/.git/config', '/js/.hidden', '/handoff/', '/handoff/README.md', '/server/dev.mjs', '/tests/shop/site.test.mjs', '/tools/make_shops.py', '/node_modules/x.js', '/nothing.js', '/js', '/%00', '/%E0%A4%A']) {
    const r = await raw(path); assert.equal(r.status, 404, path); assert.ok(!/root:|\[core\]/.test(r.body), path)
  }
})
test('only reads: anything but GET on a file is refused', async () => { assert.equal((await fetch(`${base}/index.html`, { method: 'POST', body: 'x' })).status, 405); const head = await fetch(`${base}/index.html`, { method: 'HEAD' }); assert.equal(head.status, 200) })
test('a huge message is cut off, not swallowed whole', async () => { const r = await fetch(`${base}/api/box/${'B'.repeat(22)}`, { method: 'POST', body: 'a'.repeat(500000) }).catch(() => ({ status: 413 })); assert.equal(r.status, 413) })
test('a busy port is not a dead end: it moves to the next free one', async () => {
  const busy = site.address().port, next = await startSite({ root, port: busy, log: () => {}, tries: 5 })
  assert.ok(next.address().port > busy && next.address().port <= busy + 5); next.close()
  await assert.rejects(startSite({ root, port: busy, log: () => {}, tries: 0 }), /EADDRINUSE/)
})
test('a file you already have is not sent twice, and pages cannot be put inside another site', async () => {
  const first = await fetch(`${base}/js/app.js`); await first.arrayBuffer(); const again = await fetch(`${base}/js/app.js`, { headers: { 'if-modified-since': first.headers.get('last-modified') } }); assert.equal(again.status, 304)
  assert.equal(first.headers.get('x-frame-options'), 'DENY'); assert.match(first.headers.get('permissions-policy'), /microphone=\(self\)/); assert.equal(first.headers.get('referrer-policy'), 'no-referrer')
})
