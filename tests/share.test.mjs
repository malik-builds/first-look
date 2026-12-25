// A plan someone sends you is theirs until you check it yourself.
import test from 'node:test'
import assert from 'node:assert/strict'
import { PROBLEMS, CHECKS } from '../js/know.js'
import { dangerIn, plan } from '../js/engine.js'
import { pack, unpack, mine } from '../js/share.js'
import { planView, garage } from '../js/views.js'

const kit = { problems: PROBLEMS, checks: CHECKS, danger: dangerIn }, S = { problem: 'brakes', words: 'it squeaks', answers: [{ q: 0, a: 0 }], results: { pads: 'ok', tires: 'bad' }, danger: null, extra: [], at: 0, mode: 'local' }
const view = more => { const s = { ...S, ...more }, p = { ...plan(s.problem, s.answers, s.results), title: 'Brakes', why: 'Because.' }; return planView({ ...s, at: p.steps.indexOf('pads') }, p, {}, {}, '') }

test('checks that came with a link are marked as somebody else\'s', () => { const x = unpack(pack(S), kit); assert.deepEqual(x.results, S.results); assert.deepEqual([...x.theirs].sort(), ['pads', 'tires']) })
test('they do not count as checked by you until you tap them yourself', () => {
  const x = unpack(pack(S), kit); assert.deepEqual(mine(x), {}); assert.deepEqual(mine({ ...x, theirs: ['tires'] }), { pads: 'ok' }); assert.deepEqual(mine(S), S.results, 'your own plan has no one else in it')
})
test('the check says who picked it, and only while that is true', () => { assert.match(view({ theirs: ['pads'] }), /person who sent you this/); assert.ok(!/person who sent you this/.test(view({ theirs: [] }))); assert.ok(!/person who sent you this/.test(view({}))) })
test('a bad find from someone else can still turn the plan red', () => assert.equal(plan('start', [{ q: 0, a: 2 }], unpack(pack({ ...S, problem: 'start', results: { pedal: 'bad' } }), kit).results).sev, 2))

test('a plan that turned red since then is still red for the person you send it to', () => {
  const x = unpack(pack(S, 2), kit); assert.equal(x.level, 2); assert.equal(plan(x.problem, x.answers, x.results, { level: x.level }).sev, 2); assert.equal(unpack(pack(S, 1), kit).level, 1); assert.equal(unpack(pack(S), kit).level, 0)
})
test('a link cannot say anything odd about how serious it is', () => { for (const s of [3, -1, '2', null, {}, 1.5]) assert.equal(unpack(pack(S, s), kit).level, 0, JSON.stringify(s)) })

test('the page about your car says what leaves the phone', () => {
  const h = garage({ rec: null }, {}, { car: {}, cases: [] }).replaceAll('&#39;', "'"); assert.ok(!/it stays on this device/.test(h)); assert.match(h, /year, make and model/i); assert.match(h, /government/i); assert.match(h, /VIN/)
})
