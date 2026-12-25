import test from 'node:test'
import assert from 'node:assert/strict'
import { spellings, lookup } from '../js/records.js'
import { records as onFile } from '../js/views.js'

const answer = data => ({ ok: true, json: async () => data })
test('tries the ways the government list spells a name', () => {
  assert.deepEqual(spellings({ make: 'Mazda', model: '3' }), ['mazda3', '3']); assert.deepEqual(spellings({ make: 'Lexus', model: 'ES 350' }), ['ES 350', 'ES350']); assert.deepEqual(spellings({ make: 'Lexus', model: 'IS250' }), ['IS250', 'IS 250'])
  assert.deepEqual(spellings({ make: 'Honda', model: 'Civic' }), ['Civic']); assert.deepEqual(spellings({ make: 'Ford', model: 'F-150' })[0], 'F-150')
})
test('keeps looking until a spelling is on file, and stops there', async t => {
  const asked = []
  t.mock.method(globalThis, 'fetch', async url => { const model = new URL(url).searchParams.get('model'); asked.push(model); return answer({ results: model === 'ES350' && /recalls/.test(url) ? [{ NHTSACampaignNumber: '10V001', Component: 'STEERING', Summary: 'x', Remedy: 'y' }] : [] }) })
  const r = await lookup({ year: '2010', make: 'Lexus', model: 'ES 350' }); assert.equal(r.recalls.length, 1); assert.deepEqual([...new Set(asked)], ['ES 350', 'ES350']); assert.equal(r.car, '2010 Lexus ES 350', 'shown the way the driver wrote it')
})
test('a car with nothing on file says so, and a dead line is an error', async t => {
  const f = t.mock.method(globalThis, 'fetch', async () => answer({ results: [] })); assert.deepEqual((await lookup({ year: '2014', make: 'Honda', model: 'Civic' })).recalls, [])
  f.mock.mockImplementation(async () => { throw new TypeError('offline') }); await assert.rejects(lookup({ year: '2014', make: 'Honda', model: 'Civic' }))
})

const rec = more => ({ key: 'k', car: '2003 Honda Accord', recalls: [], reports: { total: 9, top: [{ name: 'Brakes', count: 9 }] }, ...more }), CAR = { year: '2003', make: 'Honda', model: 'Accord' }, box = r => onFile({ rec: r }, CAR, 'brakes').replaceAll('&#39;', "'")
test('when only the recall list fails, the page says so instead of looking clear', () => { const h = box(rec({ recalls: null })); assert.match(h, /Couldn't load the recalls/); assert.match(h, /nhtsa\.gov\/recalls/); assert.match(h, /data-act="records"/); assert.ok(!/No safety recalls|Nothing on file/.test(h)) })
test('a half that failed is never called empty', () => { for (const r of [rec({ recalls: null, reports: { total: 0, top: [] } }), rec({ reports: null })]) assert.ok(!/Nothing on file/.test(box(r))); assert.match(box(rec({ reports: { total: 0, top: [] } })), /Nothing on file/); assert.match(box(rec({ reports: null })), /No safety recalls on file/) })
