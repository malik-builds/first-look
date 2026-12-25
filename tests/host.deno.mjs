// The version that runs on a web host, against the real key-value store it uses there. npm run test:host (needs Deno)
import assert from 'node:assert/strict'
import { kvStore } from '../server/kv.mjs'
import { createMailbox } from '../server/mailbox.mjs'
import { createSite } from '../server/site.mjs'
import { fileURLToPath } from 'node:url'

const withKv = f => async () => { const kv = await Deno.openKv(':memory:'); try { await f(kvStore(kv), kv) } finally { kv.close() } }
const A = 'A'.repeat(22), B = 'B'.repeat(22)
Deno.test('mail comes back in order, only what is new, and only from its own box', withKv(async s => {
  for (const t of ['one', 'two', 'three']) assert.ok(await s.add(A, t)); await s.add(B, 'other')
  assert.deepEqual(await s.read(A, 0), [[1, 'one'], [2, 'two'], [3, 'three']]); assert.deepEqual(await s.read(A, 2), [[3, 'three']]); assert.deepEqual(await s.read(B, 0), [[1, 'other']]); assert.deepEqual(await s.read('C'.repeat(22), 0), [])
}))
Deno.test('two people writing at the same moment both get through', withKv(async s => { const n = await Promise.all(Array.from({ length: 8 }, (_, i) => s.add(A, `m${i}`))); assert.deepEqual([...n].sort((a, b) => a - b), [1, 2, 3, 4, 5, 6, 7, 8]); assert.equal((await s.read(A, 0)).length, 8) }))
Deno.test('the biggest message allowed fits, and a box fills up instead of growing forever', withKv(async s => { assert.equal(await s.add(A, 'x'.repeat(60000)), 1); let last; for (let i = 0; i < 5; i++) last = await s.add(A, 'x'.repeat(60000)); assert.equal(last, 'full'); for (let i = 0; i < 60; i++) assert.ok(await s.add(B, 'a')); assert.equal(await s.add(B, 'a'), 'full') }))
Deno.test('there is an end to how much mail the whole site takes in a day', async () => { const kv = await Deno.openKv(':memory:'); let now = Date.now(); try { const s = kvStore(kv, { perDay: 1000, now: () => now }); for (const id of [A, B, 'C'.repeat(22)]) assert.equal(await s.add(id, 'x'.repeat(300)), 1); assert.equal(await s.add('D'.repeat(22), 'x'.repeat(300)), 'later'); now += 864e5; assert.equal(await s.add('D'.repeat(22), 'x'.repeat(300)), 1) } finally { kv.close() } })
Deno.test('a new box can be refused, and a box that is already there cannot', withKv(async s => { assert.equal(await s.add(A, 'one', { mayOpen: () => false }), 'slow'); assert.equal(await s.add(A, 'one'), 1); assert.equal(await s.add(A, 'two', { mayOpen: () => false }), 2) }))
Deno.test('a box stuffed with recordings still has room for a short answer', withKv(async s => { let last; for (let i = 0; i < 6; i++) last = await s.add(A, 'x'.repeat(60000)); assert.equal(last, 'full'); assert.equal(typeof await s.add(A, 'x'.repeat(400)), 'number') }))
Deno.test('mail is thrown away after its time', withKv(async (_, kv) => { const s = kvStore(kv, { keep: 50 }); await s.add(A, 'soon gone'); await new Promise(r => setTimeout(r, 1500)); assert.deepEqual(await s.read(A, 0), []) }))
Deno.test('the whole site answers: pages, mail, and nothing private', withKv(async s => {
  const site = createSite({ root: fileURLToPath(new URL('../', import.meta.url)), mailbox: createMailbox({ store: s }) }), get = (p, init) => site(new Request(`https://x.test${p}`, init), '1.2.3.4')
  for (const [p, type] of [['/', 'text/html'], ['/shop.html', 'text/html'], ['/js/shop/desk.js', 'text/javascript']]) { const r = await get(p); assert.equal(r.status, 200, p); assert.ok(r.headers.get('content-type').startsWith(type)); await r.arrayBuffer() }
  assert.equal((await get(`/api/box/${A}`, { method: 'POST', body: 'locked' })).status, 201); assert.deepEqual(await (await get(`/api/box/${A}`)).json(), { mail: [[1, 'locked']] })
  for (const p of ['/server/deploy.mjs', '/.git/config', '/package.json/../server/kv.mjs', '/nothing']) assert.equal((await get(p)).status, 404, p)
}))
