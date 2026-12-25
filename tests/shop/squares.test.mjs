// The claude.ai copy can only hold 256 files, so its shop list is cut into bigger squares. It has to find the same places.
import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { createFinder } from '../../js/shop/find.js'
import { mergeSquares } from '../../tools/squares.mjs'

const file = name => readFileSync(new URL(`../../assets/${name}`, import.meta.url))
const read = name => name.endsWith('.bin') ? file(name).buffer.slice(file(name).byteOffset, file(name).byteOffset + file(name).length) : JSON.parse(file(name))
const index = read('shops/index.json'), small = id => read(`shops/${id}.json`)
const { index: bigIndex, squares } = mergeSquares(index, small, 3)

const near = value => JSON.parse(JSON.stringify(value, (key, v) => ['lat', 'lon', 'miles'].includes(key) ? Math.round(v * 1e6) / 1e6 : v))
const normal = createFinder(async name => read(name))
const bigger = createFinder(async name => name === 'shops/index.json' ? bigIndex : name.startsWith('shops/') ? squares.get(name.slice(6, -5)) : read(name))

test('bigger squares find the same places as the small ones', async () => {
  const needs = [{ tag: 'r' }, { tag: 'b', tow: true }, { tag: 't', dealer: 'honda' }]
  for (const zip of ['43215', '10001', '90012', '99501', '33101', '59718']) {
    const at = await normal.zip(zip)
    for (const need of needs) {
      const want = near(await normal.near(at, need)), got = near(await bigger.near(at, need))
      assert.ok(want.shops.length, `${zip} has places to compare`)
      assert.deepEqual(got, want, `${zip} ${need.tag}`)
    }
  }
})

test('no place is lost, and there is room for the rest of the app', () => {
  const count = [...squares.values()].reduce((n, sq) => n + sq.s.length, 0)
  assert.equal(count, index.shops)
  assert.equal(Object.values(bigIndex.tiles).reduce((a, b) => a + b, 0), index.shops)
  assert.equal(bigIndex.size, 3)
  assert.ok(squares.size <= 170, `${squares.size} files`)
})
