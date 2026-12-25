import test from 'node:test'
import assert from 'node:assert/strict'
import { createMailbox, memoryStore } from '../../server/mailbox.mjs'
import { newKey, openBox } from '../../js/shop/box.js'

const ID = 'A'.repeat(22), URL_ = 'https://first.look/api/box'
const ask = (box, path = '', init) => box(new Request(`${URL_}${path}`, init), 'someone')
const post = (box, body, id = ID, headers = {}) => ask(box, `/${id}`, { method: 'POST', body, headers })

test('it says it is there, so the page knows live answers work', async () => { const r = await ask(createMailbox()); assert.equal(r.status, 200); assert.deepEqual(await r.json(), { ok: true }) })
test('mail comes back in order, and only what is new', async () => {
  const box = createMailbox()
  for (const t of ['one', 'two', 'three']) assert.equal((await post(box, t)).status, 201)
  assert.deepEqual((await (await ask(box, `/${ID}?after=0`)).json()).mail, [[1, 'one'], [2, 'two'], [3, 'three']])
  assert.deepEqual((await (await ask(box, `/${ID}?after=2`)).json()).mail, [[3, 'three']])
  assert.deepEqual((await (await ask(box, `/${'B'.repeat(22)}`)).json()).mail, [])
})
test('answers are never kept by a browser or a proxy', async () => { const r = await ask(createMailbox(), `/${ID}`); assert.equal(r.headers.get('cache-control'), 'no-store'); assert.equal(r.headers.get('x-content-type-options'), 'nosniff') })
test('anything that is not locked mail is turned away', async () => {
  const box = createMailbox()
  assert.equal((await post(box, '<script>alert(1)</script>')).status, 400); assert.equal((await post(box, '')).status, 400)
  assert.equal((await post(box, 'A'.repeat(70000))).status, 413)
  for (const id of ['short', '..%2F..%2Fetc', 'A'.repeat(23)]) assert.equal((await ask(box, `/${id}`)).status, 404, id)
  assert.equal((await ask(box, `/${ID}`, { method: 'DELETE' })).status, 405)
})
test('another website cannot post into a box', async () => {
  assert.equal((await post(createMailbox(), 'abc', ID, { 'sec-fetch-site': 'cross-site' })).status, 403)
  assert.equal((await post(createMailbox(), 'abc', ID, { 'sec-fetch-site': 'same-origin' })).status, 201)
})
test('a box fills up instead of growing forever', async () => {
  const box = createMailbox({ limits: { write: 1000 } }); let last
  for (let i = 0; i < 70; i++) last = await post(box, `m${i}`)
  assert.equal(last.status, 409)
  const big = createMailbox({ limits: { write: 1000 } }); let r
  for (let i = 0; i < 8; i++) r = await post(big, 'A'.repeat(50000))
  assert.equal(r.status, 409)
})
test('mail is gone after a week', async () => {
  let now = 1e12; const box = createMailbox({ store: memoryStore(() => now), now: () => now })
  await post(box, 'abc'); now += 6 * 864e5; assert.equal((await (await ask(box, `/${ID}`)).json()).mail.length, 1)
  now += 2 * 864e5; assert.equal((await (await ask(box, `/${ID}`)).json()).mail.length, 0)
})
test('one busy caller is slowed down and others are not', async () => {
  let now = 1e12; const box = createMailbox({ now: () => now, limits: { write: 10 } }), hit = who => box(new Request(`${URL_}/${ID}`, { method: 'POST', body: 'a' }), who)
  let last; for (let i = 0; i < 12; i++) last = await hit('greedy')
  assert.equal(last.status, 429); assert.ok(last.headers.get('retry-after')); assert.equal((await hit('polite')).status, 201)
  now += 61000; assert.equal((await hit('greedy')).status, 201)
})
test('a whole class on one school network can wait for answers at the same time', async () => {
  let now = 1e12; const box = createMailbox({ now: () => now }), idOf = n => String(n).padStart(22, 'c')
  for (let t = 0; t < 24; t++) { now += 2500; for (let kid = 0; kid < 60; kid++) assert.equal((await box(new Request(`${URL_}/${idOf(kid)}`), 'school')).status, 200, `page ${kid}, look ${t}`) }
  let last; for (let i = 0; i < 90; i++) last = await box(new Request(`${URL_}/${idOf(1)}`), 'school'); assert.equal(last.status, 429, 'but nobody can hammer one box')
  assert.equal((await box(new Request(`${URL_}/${idOf(2)}`), 'school')).status, 200, 'and that slows down nobody else')
})
test('one caller cannot open boxes all day, but can keep talking in the ones they have', async () => {
  let now = 1e12; const box = createMailbox({ now: () => now, limits: { open: 3, write: 1e6 } }), send = (n, who = 'one') => box(new Request(`${URL_}/${String(n).padStart(22, 'b')}`, { method: 'POST', body: 'a' }), who)
  for (const n of [1, 2, 3]) assert.equal((await send(n)).status, 201); assert.equal((await send(4)).status, 429); assert.equal((await send(2)).status, 201); assert.equal((await send(4, 'two')).status, 201); now += 3601e3; assert.equal((await send(5)).status, 201)
})
test('changing the end of an IPv6 address does not make you someone else', async () => {
  const box = createMailbox({ limits: { open: 2 } }), send = (n, who) => box(new Request(`${URL_}/${String(n).padStart(22, 'd')}`, { method: 'POST', body: 'a' }), who)
  assert.equal((await send(1, '2001:db8:1:2:aaaa::1')).status, 201); assert.equal((await send(2, '2001:db8:1:2:bbbb::9')).status, 201); assert.equal((await send(3, '2001:db8:1:2::5')).status, 429); assert.equal((await send(4, '2001:db8:1:3::5')).status, 201); assert.equal((await send(5, '::ffff:10.0.0.1')).status, 201); assert.equal((await send(6, '::ffff:10.0.0.2')).status, 201); assert.equal((await send(7, '::ffff:10.0.0.3')).status, 201)
})
test('there is an end to how much mail the whole site takes in a day', async () => {
  let now = 1e12; const store = memoryStore(() => now, { perDay: 1000 }), box = createMailbox({ store, now: () => now, limits: { write: 1e6, open: 1e6 } }), send = n => box(new Request(`${URL_}/${String(n).padStart(22, 'e')}`, { method: 'POST', body: 'a'.repeat(300) }), `caller ${n}`)
  for (const n of [1, 2, 3]) assert.equal((await send(n)).status, 201); const full = await send(4); assert.equal(full.status, 503); assert.ok(full.headers.get('retry-after')); now += 864e5; assert.equal((await send(4)).status, 201)
})
test('a message that never says how long it is gets cut off, not saved up', async () => {
  let given = 0; const piece = new Uint8Array(16384).fill(97), body = new ReadableStream({ pull(c) { given += piece.length; if (given > 50e6) c.close(); else c.enqueue(piece) } })
  const r = await createMailbox()(new Request(`${URL_}/${ID}`, { method: 'POST', body, duplex: 'half' }), 'x'); assert.equal(r.status, 413); assert.ok(given < 200000, `read ${given}`)
})
test('the server holds nothing it can read', async () => {
  const store = memoryStore(), box = createMailbox({ store }), mine = await openBox(newKey())
  await post(box, await mine.lock({ words: 'it squeaks', name: 'Sam', phone: '6145550100', car: 'Honda' }), mine.id)
  const held = JSON.stringify(await store.read(mine.id, 0))
  assert.ok(held.length > 60 && !/squeaks|Sam|614555|Honda/.test(held + Buffer.from(JSON.parse(held)[0][1], 'base64url').toString('latin1')))
})
test('a store that breaks gives a clear error, not a crash', async () => {
  const box = createMailbox({ store: { read: async () => { throw new Error('disk on fire at /secret/path') }, add: async () => { throw new Error('x') } }, log: () => {} }), r = await ask(box, `/${ID}`)
  assert.equal(r.status, 503); assert.ok(!(await r.text()).includes('secret'))
})
test('a class can all try it in the same hour', async () => {
  let now = 1e12; const box = createMailbox({ now: () => now }), send = n => { now += 1000; return box(new Request(`${URL_}/${String(n).padStart(22, 'f')}`, { method: 'POST', body: 'a'.repeat(5000) }), 'school') }
  for (let n = 0; n < 200; n++) assert.equal((await send(n)).status, 201, `write-up ${n}`)
})
test('one caller cannot use up the day for everyone else', async () => {
  let now = 1e12; const store = memoryStore(() => now, { perDay: 1e6 }), box = createMailbox({ store, now: () => now, limits: { day: 2e5 } }), send = (n, who) => { now += 60000; return box(new Request(`${URL_}/${String(n).padStart(22, 'g')}`, { method: 'POST', body: 'a'.repeat(50000) }), who) }
  for (const n of [1, 2, 3, 4]) assert.equal((await send(n, 'greedy')).status, 201); const stop = await send(5, 'greedy'); assert.equal(stop.status, 429); assert.ok(stop.headers.get('retry-after')); assert.equal((await send(6, 'polite')).status, 201)
  now += 864e5; assert.equal((await send(7, 'greedy')).status, 201)
})
test('a box stuffed with recordings still has room for "tow it in"', async () => {
  const box = createMailbox(); let last; for (let i = 0; i < 6; i++) last = await post(box, 'A'.repeat(60000)); assert.equal(last.status, 409); assert.equal((await post(box, 'a'.repeat(400))).status, 201)
})
