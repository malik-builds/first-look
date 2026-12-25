import test, { afterEach } from 'node:test'
import assert from 'node:assert/strict'
import { createMail, hasMailbox, shopLink, readShopLink } from '../../js/shop/mail.js'
import { createMailbox, memoryStore } from '../../server/mailbox.mjs'
import { newKey, openBox } from '../../js/shop/box.js'
import { newMessage } from '../../js/shop/talk.js'
import { createOutbox } from '../../js/shop/outbox.js'

const BASE = 'https://first.look/'
const world = () => {
  const box = createMailbox({ limits: { look: 1e6, write: 1e6, open: 1e6, all: 1e6 } }), net = { up: true, posts: 0 }
  const fetcher = (url, init) => { if (!net.up) return Promise.reject(new TypeError('offline')); if (init?.method === 'POST') net.posts++; return box(new Request(url, init), 'me') }
  return { fetcher, net }
}
const shelf = () => { const has = new Map(); return { getItem: k => has.get(k) ?? null, setItem: (k, v) => { has.set(k, v) }, removeItem: k => { has.delete(k) } } }
const lineWith = (key, who, ...left) => { const box = createOutbox(who, shelf()); left.forEach(m => box.add(key, m)); return box.line(key) } // what was still waiting the last time this page was open
const until = async (test, ms = 1500) => { const end = Date.now() + ms; while (!test()) { if (Date.now() > end) throw new Error('timed out'); await new Promise(r => setTimeout(r, 5)) } }
const open = []; afterEach(() => open.splice(0).forEach(m => m.stop())) // pass or fail, nothing keeps running
const side = (who, key, w, more = {}) => { const got = []; const mail = createMail({ key, side: who, base: BASE, fetcher: w.fetcher, live: true, Channel: null, pace: [10], onMail: m => got.push(m), ...more }); open.push(mail); return { mail, got } }

test('a driver and a shop can talk through the real mailbox', async () => {
  const w = world(), key = newKey(), d = side('driver', key, w), s = side('shop', key, w); d.mail.start(); s.mail.start()
  await d.mail.send(newMessage('driver', { k: 'ticket', ticket: { v: 1 } })); await until(() => s.got.length === 1)
  await s.mail.send(newMessage('shop', { k: 'look', check: 'pads' })); await until(() => d.got.length === 1)
  assert.equal(s.got[0].k, 'ticket'); assert.deepEqual([d.got[0].k, d.got[0].check], ['look', 'pads'])
  d.mail.stop(); s.mail.stop()
})
test('you never hear your own messages back, and nothing arrives twice', async () => {
  const w = world(), key = newKey(), d = side('driver', key, w), s = side('shop', key, w); d.mail.start(); s.mail.start()
  await d.mail.send(newMessage('driver', { k: 'note', text: 'hello' })); await until(() => s.got.length === 1); await new Promise(r => setTimeout(r, 60))
  assert.equal(d.got.length, 0); assert.equal(s.got.length, 1); d.mail.stop(); s.mail.stop()
})
test('mail written with no signal is kept and goes out later, in order', async () => {
  const w = world(), key = newKey(), waitingNow = [], d = side('driver', key, w, { onWaiting: xs => waitingNow.push(xs.length) }), s = side('shop', key, w)
  w.net.up = false; d.mail.start(); s.mail.start()
  d.mail.send(newMessage('driver', { k: 'note', text: 'one' })); d.mail.send(newMessage('driver', { k: 'note', text: 'two' }))
  await new Promise(r => setTimeout(r, 40)); assert.equal(s.got.length, 0); assert.equal(waitingNow.at(-1), 2)
  w.net.up = true; await until(() => s.got.length === 2); assert.deepEqual(s.got.map(m => m.text), ['one', 'two']); await until(() => waitingNow.at(-1) === 0)
  d.mail.stop(); s.mail.stop()
})
test('mail left over from last time is sent when the page opens again', async () => {
  const w = world(), key = newKey(), left = newMessage('driver', { k: 'note', text: 'from yesterday' }), d = side('driver', key, w, { line: lineWith(key, 'driver', left) }), s = side('shop', key, w)
  d.mail.start(); s.mail.start(); await until(() => s.got.length === 1); assert.equal(s.got[0].text, 'from yesterday'); assert.equal(w.net.posts, 1); d.mail.stop(); s.mail.stop()
})
test('a stranger who knows the box name but not the key gets nowhere', async () => {
  const w = world(), key = newKey(), d = side('driver', key, w), { id } = await openBox(key); d.mail.start()
  await w.fetcher(`${BASE}api/box/${id}`, { method: 'POST', body: Buffer.from(JSON.stringify(newMessage('shop', { k: 'tow' }))).toString('base64url') })
  await new Promise(r => setTimeout(r, 60)); assert.equal(d.got.length, 0); d.mail.stop()
})
test('two tabs in one browser can talk with no mailbox at all', async () => {
  const key = newKey(), got = { d: [], s: [] }, one = createMail({ key, side: 'driver', live: false, onMail: m => got.d.push(m) }), two = createMail({ key, side: 'shop', live: false, onMail: m => got.s.push(m) }); open.push(one, two)
  one.start(); two.start(); await one.ready; await two.ready
  await one.send(newMessage('driver', { k: 'note', text: 'hi' })); await two.send(newMessage('shop', { k: 'no' })); await until(() => got.s.length === 1 && got.d.length === 1)
  one.stop(); two.stop()
})
test('a page with no mailbox knows it', async () => {
  assert.equal(await hasMailbox(BASE, world().fetcher), true)
  assert.equal(await hasMailbox(BASE, async () => new Response('<h1>Not found</h1>', { status: 404 })), false)
  assert.equal(await hasMailbox(BASE, async () => new Response('<h1>A page</h1>', { status: 200 })), false)
  assert.equal(await hasMailbox(BASE, async () => { throw new Error('offline') }), null, 'no signal is not the same as no mailbox')
  assert.equal(await hasMailbox(BASE, async () => new Response('busy', { status: 503 })), null, 'neither is a server having a bad minute')
})
test('links hold the key after the #, where no server sees it, and bad ones open nothing', () => {
  const key = newKey(), u = new URL(shopLink(`${BASE}index.html`, key)); assert.equal(u.href, `${BASE}shop.html#${key}`); assert.equal(u.search, '')
  assert.deepEqual(readShopLink(u.hash), { key, code: '' }); assert.deepEqual(readShopLink(new URL(shopLink(BASE, key, 'abc')).hash), { key, code: 'abc' })
  for (const bad of ['', '#', '#home', '#short', `#${key}x`, `#${key}.<b>`]) assert.equal(readShopLink(bad), null, bad)
})
test('a shop that opens its link again gets the whole conversation, its own answers too', async () => {
  const w = world(), key = newKey(), d = side('driver', key, w), s = side('shop', key, w); d.mail.start(); s.mail.start()
  await d.mail.send(newMessage('driver', { k: 'ticket', ticket: { v: 1 } })); await until(() => s.got.length === 1); await s.mail.send(newMessage('shop', { k: 'look', check: 'pads' })); await until(() => d.got.length === 1); s.mail.stop()
  const again = side('shop', key, w, { echo: true }); again.mail.start(); await until(() => again.got.length === 2); assert.deepEqual(again.got.map(m => [m.from, m.k]), [['driver', 'ticket'], ['shop', 'look']])
  await again.mail.send(newMessage('shop', { k: 'no' })); await new Promise(r => setTimeout(r, 60)); assert.equal(again.got.length, 2, 'what this page just sent is not echoed'); d.mail.stop(); again.mail.stop()
})
test('the page can tell an empty box from a box it has not reached yet', async () => {
  const w = world(), key = newKey(), rounds = [], s = side('shop', key, w, { onRound: ok => rounds.push(ok) }); w.net.up = false; s.mail.start(); await until(() => rounds.length); assert.equal(rounds[0], false)
  w.net.up = true; await until(() => rounds.includes(true)); s.mail.stop()
})
test('opened with no signal: what you write is kept, and goes out once there is some', async () => {
  const w = world(), key = newKey(), knows = [], d = side('driver', key, w, { live: null, onMailbox: x => knows.push(x) }), s = side('shop', key, w); w.net.up = false; d.mail.start(); s.mail.start()
  await d.mail.send(newMessage('driver', { k: 'note', text: 'from the dead zone' })); await new Promise(r => setTimeout(r, 50)); assert.equal(s.got.length, 0); assert.deepEqual(knows, [])
  w.net.up = true; await until(() => s.got.length === 1); assert.equal(s.got[0].text, 'from the dead zone'); assert.deepEqual(knows, [true])
})
test('opened with no signal on a copy that turns out to have no mailbox: it stops trying and says so', async () => {
  let up = false, calls = 0; const knows = [], lines = [], fetcher = async () => { calls++; if (!up) throw new TypeError('offline'); return new Response('<h1>Not found</h1>', { status: 404 }) }
  const key = newKey(), line = lineWith(key, 'driver'), d = side('driver', key, { fetcher }, { live: null, line, onMailbox: x => knows.push(x), onWaiting: x => lines.push(x.length) }); d.mail.start(); await d.mail.send(newMessage('driver', { k: 'note', text: 'hi' })); assert.equal(lines.at(-1), 1)
  up = true; await until(() => knows.length); assert.deepEqual(knows, [false]); assert.equal(lines.at(-1), 0, 'nothing is left saying it will go out'); assert.equal(line.all().length, 1, 'but it is not thrown out either, in case the site was only being updated'); const n = calls; await new Promise(r => setTimeout(r, 60)); assert.equal(calls, n)
})
test('the last word gets out before the line closes', async () => {
  const w = world(), key = newKey(), d = side('driver', key, w), s = side('shop', key, w); d.mail.start(); s.mail.start(); d.mail.finish(newMessage('driver', { k: 'bye' })); await until(() => s.got.length === 1); assert.equal(s.got[0].k, 'bye')
  await s.mail.send(newMessage('shop', { k: 'note', text: 'ok then' })); await new Promise(r => setTimeout(r, 80)); assert.equal(d.got.length, 0, 'nobody is listening on that line any more')
})
test('with no signal, the goodbye waits its turn without touching the next conversation', async () => {
  const w = world(), key = newKey(), lines = [], rounds = [], d = side('driver', key, w, { onWaiting: x => lines.push(x.length), onRound: x => rounds.push(x) }), s = side('shop', key, w); w.net.up = false; d.mail.start(); s.mail.start(); await until(() => rounds.length)
  const [a, b] = [lines.length, rounds.length]; d.mail.finish(newMessage('driver', { k: 'bye' })); await new Promise(r => setTimeout(r, 60)); w.net.up = true; await until(() => s.got.length === 1); assert.deepEqual([lines.length, rounds.length], [a, b]); const n = w.net.posts; await new Promise(r => setTimeout(r, 60)); assert.equal(w.net.posts, n)
})
test('whatever is still waiting is kept where the next page finds it, even after hanging up', async () => {
  const w = world(), key = newKey(), line = lineWith(key, 'driver'), d = side('driver', key, w, { line }); w.net.up = false; d.mail.start()
  d.mail.send(newMessage('driver', { k: 'ticket', ticket: { v: 1 } })); assert.equal(line.all().length, 1, 'kept the moment it is said, before anything slow happens'); d.mail.finish(newMessage('driver', { k: 'bye' })); assert.deepEqual(line.all().map(m => m.k), ['ticket', 'bye'])
  w.net.up = true; await until(() => !line.all().length)
})
test('two tabs, one closes: what it still had to say goes out with the other one', async () => {
  const w = world(), key = newKey(), s = side('shop', key, w), all = shelf(), [one, two] = [1, 2].map(() => side('driver', key, w, { line: createOutbox('driver', all).line(key) })); w.net.up = false; [one, two, s].forEach(x => x.mail.start())
  await one.mail.send(newMessage('driver', { k: 'note', text: 'from tab one' })); await two.mail.send(newMessage('driver', { k: 'note', text: 'from tab two' })); one.mail.stop(); w.net.up = true
  await until(() => s.got.length === 2); assert.deepEqual(s.got.map(m => m.text), ['from tab one', 'from tab two']); await until(() => !createOutbox('driver', all).keys().length)
})
test('a Wi-Fi sign-in page in the way does not throw anything out', async () => { // it answers every address with a page of its own
  const w = world(), key = newKey(), knows = [], line = lineWith(key, 'driver'); let signedIn = false, asked = 0
  const fetcher = (url, init) => signedIn ? w.fetcher(url, init) : (asked++, Promise.resolve(new Response('<h1>Welcome to Coffee Wi-Fi</h1>', { status: 200 }))), d = side('driver', key, { fetcher }, { live: false, sure: true, line, onMailbox: x => knows.push(x) }), s = side('shop', key, w) // live: false, because that page was already in the way when this one opened
  d.mail.send(newMessage('driver', { k: 'note', text: 'from the coffee shop' })); d.mail.start(); s.mail.start(); await until(() => asked > 1); assert.deepEqual(knows, [], 'it cannot tell yet'); assert.equal(line.all().length, 1)
  signedIn = true; await until(() => s.got.length === 1); assert.equal(s.got[0].text, 'from the coffee shop'); assert.deepEqual(knows, [true])
})
test('a line left over from last time says its piece and closes', async () => {
  const w = world(), key = newKey(), left = [newMessage('driver', { k: 'ticket', ticket: { v: 1 } }), newMessage('driver', { k: 'bye' })], d = side('driver', key, w, { line: lineWith(key, 'driver', ...left) }), s = side('shop', key, w)
  s.mail.start(); d.mail.start(); d.mail.finish(); await until(() => s.got.length === 2); assert.deepEqual(s.got.map(m => m.k), ['ticket', 'bye']); const n = w.net.posts; await new Promise(r => setTimeout(r, 60)); assert.equal(w.net.posts, n); assert.equal(n, 2)
})
test('an answer that was still waiting when a shop page closed goes out once, and is not shown twice', async () => {
  const w = world(), key = newKey(), left = newMessage('shop', { k: 'tow' }), d = side('driver', key, w), s = side('shop', key, w, { line: lineWith(key, 'shop', left), echo: true }); d.mail.start(); s.mail.start()
  await until(() => d.got.length === 1); await new Promise(r => setTimeout(r, 60)); assert.equal(d.got[0].k, 'tow'); assert.equal(s.got.length, 0, 'the page already shows it')
})
test('a box that is full says so, instead of looking like it was sent', async () => {
  const lost = [], fetcher = async (url, init) => init?.method === 'POST' ? new Response('{"error":"full"}', { status: 409 }) : new Response('{"mail":[]}', { status: 200 }), lines = []
  const s = side('shop', newKey(), { fetcher }, { onLost: m => lost.push(m.k), onWaiting: x => lines.push(x.length) }); s.mail.start(); await s.mail.send(newMessage('shop', { k: 'tow' })); await until(() => lost.length); assert.deepEqual(lost, ['tow']); assert.equal(lines.at(-1), 0, 'trying again would never work')
})
