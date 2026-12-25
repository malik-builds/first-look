import test from 'node:test'
import assert from 'node:assert/strict'
import { readFile } from 'node:fs/promises'
import { milesBetween, squaresNear, needFor, createFinder, phoneText, goodZip } from '../../js/shop/find.js'

const ROOT = new URL('../../assets/', import.meta.url)
// Reads the real files that ship with the app, and writes down what was asked for.
const disk = () => {
  const asked = []
  const load = async name => { asked.push(name); const b = await readFile(new URL(name, ROOT)); return name.endsWith('.json') ? JSON.parse(b) : b.buffer.slice(b.byteOffset, b.byteOffset + b.byteLength) }
  return { load, asked }
}
const COLUMBUS = { lat: 39.9612, lon: -82.9988 }
const brakes = { problem: 'brakes', sev: 1, causes: [{ part: 'pads' }] }

test('distance is right to within a percent', () => {
  const d = milesBetween(COLUMBUS, { lat: 41.4993, lon: -81.6944 })
  assert.ok(Math.abs(d - 126.5) < 1.5, `Columbus to Cleveland came out as ${d}`)
  assert.equal(milesBetween(COLUMBUS, COLUMBUS), 0)
})

test('a search near a corner opens every map square it touches, and only those', () => {
  assert.deepEqual(squaresNear({ lat: 40.02, lon: -82.98 }, 10).sort(), ['39_-83', '39_-84', '40_-83', '40_-84'])
  assert.deepEqual(squaresNear({ lat: 40.5, lon: -82.5 }, 10), ['40_-83'])
  assert.deepEqual(squaresNear({ lat: 40.5, lon: -82.5 }, 10, 3), ['39_-84'])
})

test('the kind of place follows the problem', () => {
  assert.equal(needFor(brakes).tag, 'b')
  assert.equal(needFor({ problem: 'tire', sev: 1, causes: [{ part: 'tire' }] }).tag, 't')
  assert.equal(needFor({ problem: 'gear', sev: 2, causes: [{ part: 'transmission' }] }).tag, 'x')
  assert.equal(needFor({ problem: 'noise', sev: 1, causes: [{ part: 'exhaust' }] }).tag, 'u')
  assert.equal(needFor({ problem: 'hot', sev: 2, causes: [{ part: 'coolant' }] }).tag, 'r')
  assert.equal(needFor({ problem: 'other', sev: 0, causes: [] }).tag, 'r')
})
test('a car that should not be driven also needs a tow', () => {
  assert.equal(needFor({ ...brakes, sev: 2 }).tow, true)
  assert.equal(needFor(brakes).tow, false)
})
test('a recall points at a dealer for that make, and only when there is a recall', () => {
  assert.equal(needFor(brakes, { car: { make: 'Honda' }, recalls: 2 }).dealer, 'honda')
  assert.equal(needFor(brakes, { car: { make: 'Honda' }, recalls: 0 }).dealer, '')
  assert.equal(needFor(brakes, { recalls: 2 }).dealer, '')
})

test('a real ZIP finds real places close by, nearest that fit first', async () => {
  const f = createFinder(disk().load), at = await f.zip('43215')
  assert.ok(milesBetween(at, COLUMBUS) < 3)
  const { shops } = await f.near(at, needFor(brakes))
  assert.ok(shops.length >= 5, `only ${shops.length}`)
  for (const s of shops) {
    assert.ok(s.name && s.why && s.miles < 20, JSON.stringify(s))
    assert.match(s.phone, /^[2-9]\d{9}$/)
    assert.ok(!/^(d|o)/.test(s.tags), `${s.name} is not a repair shop`)
  }
  assert.equal(new Set(shops.map(s => s.phone)).size, shops.length)
})
test('a tire problem gets tire shops', async () => {
  const f = createFinder(disk().load), { shops } = await f.near(COLUMBUS, needFor({ problem: 'tire', sev: 1, causes: [{ part: 'tire' }] }))
  assert.ok(shops.slice(0, 3).every(s => s.tags.includes('t')), shops.map(s => `${s.name} ${s.tags}`).join())
})
test('a red plan brings tow trucks, a yellow one does not', async () => {
  const f = createFinder(disk().load)
  const red = await f.near(COLUMBUS, needFor({ ...brakes, sev: 2 })), yellow = await f.near(COLUMBUS, needFor(brakes))
  assert.ok(red.tows.length >= 2 && red.tows.every(s => s.tags.includes('o')))
  assert.equal(yellow.tows.length, 0)
})
test('a recall finds the nearest dealer for that make', async () => {
  const f = createFinder(disk().load), r = await f.near(COLUMBUS, needFor(brakes, { car: { make: 'Honda' }, recalls: 1 }))
  assert.match(r.dealer.name, /honda/i)
})
test('far from town it looks further instead of giving up', async () => {
  const f = createFinder(disk().load), { shops, within } = await f.near({ lat: 42.0, lon: -101.0 }, needFor(brakes))
  assert.ok(shops.length >= 1 && within > 15, `${shops.length} within ${within}`)
})
test('the middle of the ocean gives an empty list, not an error', async () => {
  const f = createFinder(disk().load), r = await f.near({ lat: 30, lon: -150 }, needFor(brakes))
  assert.deepEqual(r.shops, [])
})

test('only map square names are ever asked for, never where the driver is', async () => {
  const d = disk(), f = createFinder(d.load), at = await f.zip('43215')
  await f.near(at, needFor({ ...brakes, sev: 2 }))
  for (const name of d.asked) assert.match(name, /^(zips\.bin|shops\/index\.json|shops\/-?\d+_-?\d+\.json)$/, name)
  assert.ok(!d.asked.join().includes('43215') && !d.asked.join().includes('.9'))
})
test('each file is read once', async () => {
  const d = disk(), f = createFinder(d.load), at = await f.zip('43215')
  await f.near(at, needFor(brakes)); await f.near(at, needFor(brakes)); await f.zip('43210')
  assert.equal(new Set(d.asked).size, d.asked.length)
})
test('a failed download can be tried again', async () => {
  const d = disk(); let down = true
  const f = createFinder(async n => { if (down) throw new Error('offline'); return d.load(n) })
  await assert.rejects(f.near(COLUMBUS, needFor(brakes)))
  down = false
  assert.ok((await f.near(COLUMBUS, needFor(brakes))).shops.length)
})

test('a ZIP that has no area of its own uses its neighbor, and a made-up one is refused', async () => {
  const f = createFinder(disk().load)
  const at = await f.zip('43216') // a downtown Columbus post office box ZIP
  assert.ok(milesBetween(at, COLUMBUS) < 25)
  assert.equal(await f.zip('00000'), null)
  assert.equal(goodZip('4321'), false); assert.equal(goodZip('43215'), true); assert.equal(goodZip('43215-1234'), true); assert.equal(goodZip('abcde'), false)
})
test('a phone number is shown the way people read it', () => assert.equal(phoneText('6145550100'), '(614) 555-0100'))
