import test from 'node:test'
import assert from 'node:assert/strict'
import { newKey, isKey, openBox } from '../../js/shop/box.js'

test('every box gets its own long random key', () => {
  const keys = Array.from({ length: 200 }, newKey)
  assert.ok(keys.every(k => isKey(k) && k.length === 22)); assert.equal(new Set(keys).size, 200)
  for (const bad of ['', 'short', '../../../etc/passwd...', 'a'.repeat(23), null, {}]) assert.equal(isKey(bad), false)
})
test('two phones with the same link open the same box, any other key opens a different one', async () => {
  const key = newKey(), [a, b, c] = await Promise.all([openBox(key), openBox(key), openBox(newKey())])
  assert.equal(a.id, b.id); assert.notEqual(a.id, c.id); assert.match(a.id, /^[\w-]{22}$/)
  assert.ok(!a.id.includes(key) && a.id !== key, 'the box name must not give away the key')
  assert.deepEqual(await b.unlock(await a.lock({ k: 'note', text: 'hi' })), { k: 'note', text: 'hi' })
})
test('locked text shows nothing, and never looks the same twice', async () => {
  const box = await openBox(newKey()), one = await box.lock({ text: 'Honda Civic brakes Sam' }), two = await box.lock({ text: 'Honda Civic brakes Sam' })
  assert.match(one, /^[\w-]+$/); assert.notEqual(one, two)
  assert.ok(!/Honda|Civic|Sam/.test(Buffer.from(one, 'base64url').toString('latin1')))
})
test('changed, borrowed or wrong mail does not open', async () => {
  const mine = await openBox(newKey()), other = await openBox(newKey()), sealed = await mine.lock({ a: 1 })
  const i = Math.floor(sealed.length / 2), bent = `${sealed.slice(0, i)}${sealed[i] === 'A' ? 'B' : 'A'}${sealed.slice(i + 1)}`
  assert.equal(await mine.unlock(bent), null); assert.equal(await other.unlock(sealed), null)
  for (const bad of ['', 'x', '%%', null, 'A'.repeat(50)]) assert.equal(await mine.unlock(bad), null)
})
