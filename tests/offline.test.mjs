import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync } from 'node:fs'
import { makeWorker } from '../tools/make-sw.mjs'

const sw = readFileSync(new URL('../sw.js', import.meta.url), 'utf8'), files = JSON.parse(sw.match(/FILES = (\[.*?\])/)[1])
test('the offline copy is up to date (if this fails, run npm run build)', () => assert.equal(makeWorker().text, sw))
test('both pages and everything they load work with no signal', () => {
  for (const f of ['index.html', 'shop.html', 'css/app.css', 'css/shop.css', 'assets/zips.bin', 'assets/shops/index.json', 'vendor/three.js', ...readdirSync(new URL('../js/shop', import.meta.url)).map(f => `js/shop/${f}`), ...readdirSync(new URL('../js', import.meta.url)).filter(f => f.endsWith('.js')).map(f => `js/${f}`)]) assert.ok(files.includes(f), f)
})
test('nobody downloads the whole country: shop lists are kept once they are used', () => { assert.equal(files.filter(f => /shops\/-?\d/.test(f)).length, 0); assert.match(sw, /first-look-places-/) })

// Runs the real worker with a stand-in for the browser around it.
const run = () => {
  const on = {}, stores = new Map(), key = r => new URL(typeof r === 'string' ? r : r.url, 'https://x.test/app/').pathname, net = []
  const open = async n => { if (!stores.has(n)) stores.set(n, new Map()); const s = stores.get(n); return { addAll: async rs => { for (const r of rs) s.set(key(r), new Response(`kept ${key(r)}`)) }, put: async (r, x) => { s.set(key(r), x) } } }
  const caches = { open, keys: async () => [...stores.keys()], delete: async k => stores.delete(k), match: async r => { for (const s of stores.values()) if (s.has(key(r))) return s.get(key(r)).clone() } }
  const self = { addEventListener: (n, f) => { on[n] = f }, skipWaiting: async () => {}, clients: { claim: async () => {} } }
  new Function('self', 'caches', 'fetch', 'location', 'Request', sw)(self, caches, async r => { net.push(key(r)); return new Response(`net ${key(r)}`) }, new URL('https://x.test/app/sw.js'), class { constructor(u) { this.url = new URL(u, 'https://x.test/app/').href } })
  const fire = async (name, e = {}) => { let p; on[name]({ ...e, waitUntil: x => { p = x }, respondWith: x => { p = x } }); return p && await p }
  const get = (path, more = {}) => fire('fetch', { request: { url: `https://x.test/app/${path}`, method: 'GET', mode: 'cors', ...more } }); return { fire, get, stores, net }
}
test('a shop that opens its link gets the shop page, not the app', async () => {
  const w = run(); await w.fire('install'); await w.fire('activate'); assert.equal(await (await w.get('shop.html', { mode: 'navigate' })).text(), 'kept /app/shop.html'); assert.equal(await (await w.get('index.html?debug', { mode: 'navigate' })).text(), 'kept /app/index.html'); assert.equal(await (await w.get('', { mode: 'navigate' })).text(), 'kept /app/index.html')
})
test('mail always goes to the network, and is never kept', async () => { const w = run(); await w.fire('install'); assert.equal(await w.get('api/box'), undefined); assert.equal(await w.get(`api/box/${'A'.repeat(22)}?after=0`), undefined); assert.ok(![...w.stores.values()].some(s => [...s.keys()].some(k => /api/.test(k)))) })
test('a shop list is fetched once and then kept', async () => { const w = run(); await w.fire('install'); assert.equal(await (await w.get('assets/shops/39_-83.json')).text(), 'net /app/assets/shops/39_-83.json'); await new Promise(r => setTimeout(r, 5)); assert.equal(await (await w.get('assets/shops/39_-83.json')).text(), 'net /app/assets/shops/39_-83.json'); assert.equal(w.net.length, 1) })
