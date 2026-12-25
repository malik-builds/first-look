import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { makeReader, setReader, understand, dangerFor } from '../js/understand.js'
import { dangerIn } from '../js/engine.js'
const load = f => JSON.parse(readFileSync(new URL(f, import.meta.url))), bin = readFileSync(new URL('../assets/words.bin', import.meta.url))
const read = makeReader(load('../assets/words.json'), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)), ids = load('../assets/words.json').ids

test('the page gets the same answers as the training script', () => {
  for (const x of load('./parity.json')) { const r = read(x.t); ids.forEach((id, i) => assert.ok(Math.abs(r.p[id] - x.p[i]) < 0.02, `${x.t} ${id}`)); assert.ok(Math.abs(r.danger - x.d) < 0.03, x.t) }
})
test('works without the model, using the word list', () => { setReader(null); assert.equal(understand('my brakes squeak').ids[0], 'brakes'); assert.equal(understand('zzz'), null) })
test('understands people who never say the car word', () => { setReader(read); assert.equal(understand('the thing i press to stop feels squishy').ids[0], 'brakes'); assert.ok(dangerFor('the thing i press to stop goes almost all the way to the floor')) })
test('the model can add a warning but never remove one the rules raised', () => {
  setReader(() => ({ p: Object.fromEntries(ids.map(i => [i, 1 / 14])), danger: 0 }))
  for (const t of ['smells like gas', 'my brakes dont work', 'smoke from the hood', 'the engine is overheating']) assert.deepEqual(dangerFor(t), dangerIn(t), t)
  setReader(read)
})
test('odd input never breaks it', () => { for (const t of ['', '   ', '🚗🔥', 'a'.repeat(5000), '<script>', null]) assert.ok(understand(t)); })
test('naming your car never changes how serious it sounds, or what the problem is', () => {
  const rows = ['./final.json', './drivers.json'].flatMap(load).filter(x => /\b(my|the) car\b/i.test(x.t)); assert.ok(rows.length > 40)
  for (const x of rows) for (const name of ['my 2014 honda civic', 'my chevy malibu', "my '09 ford focus", 'my mazda3', 'my honda', 'my 2016 audi a4']) {
    const plain = x.t.replace(/\b(my|the) car\b/i, 'my car'), named = x.t.replace(/\b(my|the) car\b/i, name); assert.deepEqual(dangerFor(named), dangerFor(plain), named); assert.equal(understand(named).ids[0], understand(plain).ids[0], named)
  }
})
