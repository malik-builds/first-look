// Messages that haven't gone out yet have to survive a closed page, a new shop and a full disk.
import test from 'node:test'
import assert from 'node:assert/strict'
import { createOutbox } from '../../js/shop/outbox.js'
import { newKey } from '../../js/shop/box.js'
import { newMessage } from '../../js/shop/talk.js'

const shelf = () => { const has = new Map(); return { has, getItem: k => has.get(k) ?? null, setItem: (k, v) => { has.set(k, v) }, removeItem: k => { has.delete(k) } } }
const note = text => newMessage('driver', { k: 'note', text }), texts = line => line.map(m => m.text)

const fill = (box, key, ...all) => all.forEach(m => box.add(key, m)), empty = (box, key) => box.get(key).forEach(m => box.drop(key, m.id))
test('what is waiting is still there the next time the page opens', () => {
  const s = shelf(), key = newKey(); fill(createOutbox('driver', s), key, note('one'), note('two')); assert.deepEqual(texts(createOutbox('driver', s).get(key)), ['one', 'two'])
})
test('each shop has its own line', () => {
  const box = createOutbox('driver', shelf()), [a, b] = [newKey(), newKey()]; box.add(a, note('for a')); box.add(b, note('for b')); box.add(b, note('and this'))
  assert.deepEqual(texts(box.get(a)), ['for a']); assert.deepEqual(texts(box.get(b)), ['for b', 'and this']); assert.deepEqual(box.keys().sort(), [a, b].sort())
})
test('once it is out, nothing is left behind', () => { const s = shelf(), box = createOutbox('driver', s), key = newKey(); fill(box, key, note('x'), note('y')); empty(box, key); assert.deepEqual(box.get(key), []); assert.deepEqual(box.keys(), []); assert.equal(s.has.size, 0) })
test('a driver and a shop in the same browser do not mix', () => { const s = shelf(), key = newKey(); createOutbox('driver', s).add(key, note('mine')); assert.deepEqual(createOutbox('shop', s).get(key), []) })
test('junk on the shelf is ignored, and good mail next to it is not', () => {
  const s = shelf(), key = newKey(); createOutbox('driver', s).add(key, note('good')); const [name] = s.has.keys(), was = JSON.parse(s.has.get(name))
  s.setItem(name, JSON.stringify({ ...was, short: [note('x')], [newKey()]: 'junk', [newKey()]: [{ k: 'nope' }] })); assert.deepEqual(createOutbox('driver', s).keys(), [key])
  for (const bad of ['{', 'null', '[]', '7']) { s.setItem(name, bad); assert.deepEqual(createOutbox('driver', s).keys(), [], bad) }
})
test('a browser that will not save still sends what it has while the page is open', () => {
  const no = () => { throw new Error('full') }, key = newKey()
  for (const s of [{ getItem: no, setItem: no, removeItem: no }, { getItem: () => null, setItem: no, removeItem: no }, null]) { const box = createOutbox('driver', s); box.add(key, note('still here')); assert.deepEqual(texts(box.get(key)), ['still here']); empty(box, key); assert.deepEqual(box.get(key), []) }
})
test('a recording waits here until it goes out, and then it is gone from the phone', () => {
  const s = shelf(), box = createOutbox('driver', s), key = newKey(), clip = 'AAAA'.repeat(9); box.add(key, newMessage('driver', { k: 'noise', clip })); assert.equal(box.get(key)[0].clip, clip); empty(box, key); assert.ok(![...s.has.values()].join().includes(clip))
})
test('two tabs share a line, and neither wipes out what the other one wrote', () => {
  const s = shelf(), key = newKey(), one = createOutbox('driver', s), two = createOutbox('driver', s), b = note('from tab two'); one.add(key, note('from tab one')); two.add(key, b); assert.deepEqual(texts(one.get(key)), ['from tab one', 'from tab two'])
  two.drop(key, b.id); assert.deepEqual(texts(two.get(key)), ['from tab one'], 'tab two got its own out, and only its own')
})
test('a browser that blocks storage for this site gets a working page, not a crash', () => {
  const was = Object.getOwnPropertyDescriptor(globalThis, 'localStorage'), key = newKey()
  Object.defineProperty(globalThis, 'localStorage', { configurable: true, get() { throw new DOMException('Access is denied for this document.', 'SecurityError') } })
  try { const box = createOutbox('driver'); box.add(key, note('still goes out')); assert.deepEqual(texts(box.get(key)), ['still goes out']) } finally { if (was) Object.defineProperty(globalThis, 'localStorage', was); else delete globalThis.localStorage }
})
test('nothing waits forever: past the week a mailbox keeps things, nobody is listening', () => {
  const s = shelf(), key = newKey(), old = newMessage('driver', { k: 'note', text: 'last month' }, Date.now() - 9 * 864e5); createOutbox('driver', s).add(key, old); assert.deepEqual(createOutbox('driver', s).keys(), [])
})
