import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync, readdirSync, statSync } from 'node:fs'

const DIR = new URL('../../assets/shops/', import.meta.url), index = JSON.parse(readFileSync(new URL('index.json', DIR)))
const squares = readdirSync(DIR).filter(f => f !== 'index.json'), all = squares.flatMap(f => JSON.parse(readFileSync(new URL(f, DIR))).s)

test('the shop list is whole: every square in the index is there, and the counts add up', () => {
  assert.deepEqual(squares.map(f => f.replace('.json', '')).sort(), Object.keys(index.tiles).sort())
  assert.equal(all.length, index.shops)
  assert.ok(index.shops > 100000, `${index.shops}`)
})
test('no single download is big', () => { for (const f of squares) assert.ok(statSync(new URL(f, DIR)).size < 300000, f) })
test('every place has a name and a number that can be called', () => {
  for (const [name, tags, , , phone] of all) { assert.ok(name.length >= 3 && name.length <= 56, name); assert.match(tags, /^[rtbxuemod]+$/); assert.match(phone, /^[2-9]\d{2}[2-9]\d{6}$/, name) }
})
test('an automobile shop is not a mobile mechanic', () => {
  const wrong = all.filter(([name, tags]) => tags.includes('m') && !/\bmobile\b|we come to you/i.test(name)).map(s => s[0])
  assert.deepEqual(wrong, [])
})
test('no email addresses came along', () => assert.ok(!all.some(s => s.some(x => String(x).includes('@') && /@\S+\.\S+/.test(x)))))
