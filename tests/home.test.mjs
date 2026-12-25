import test from 'node:test'
import assert from 'node:assert/strict'
import { home, EXAMPLE } from '../js/views.js'
import { makeReader, setReader, understand, dangerFor } from '../js/understand.js'
import { carInWords } from '../js/shop/car.js'
import { readFileSync } from 'node:fs'

const S = { draft: '', photo: null, more: false }, show = (cases = []) => home(S, {}, { cases, car: {} }), CASE = { id: 'c1', title: "Won't start", open: true, done: 1, total: 4, at: 1, s: {} }
test('someone new is shown what it does and one thing to try', () => { const h = show(); assert.match(h, /safe to drive/i); assert.match(h, /mechanic/i); assert.match(h, /data-act="example"/); assert.ok(h.includes(EXAMPLE)) })
test('someone coming back sees their own car trouble, not the example', () => { const h = show([CASE]); assert.match(h, /Keep going/); assert.ok(!h.includes('data-act="example"')) })
test('the example is a sentence the app really understands, car and all', () => {
  const bin = readFileSync(new URL('../assets/words.bin', import.meta.url)); setReader(makeReader(JSON.parse(readFileSync(new URL('../assets/words.json', import.meta.url))), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)))
  const read = understand(EXAMPLE); assert.equal(read.ids[0], 'start'); assert.equal(read.sure, true); assert.equal(dangerFor(EXAMPLE), null); assert.equal(carInWords(EXAMPLE).model, 'Civic')
})
test('the box never underlines "ruh ruh ruh" like a mistake', () => assert.match(show(), /<textarea id="words"[^>]*spellcheck="false"/))
