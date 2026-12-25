// Every case here got past an earlier version. Found by an outside review on December 24, 2026.
import test from 'node:test'
import assert from 'node:assert/strict'
import { PROBLEMS, CHECKS } from '../js/know.js'
import { dangerIn, plan, nextQuestion } from '../js/engine.js'
import { readReply, cut } from '../js/agent.js'
import { pack, unpack } from '../js/share.js'
const ON = ['pedal', 'steerturn', 'jump', 'climate'], kit = { problems: PROBLEMS, checks: CHECKS, danger: dangerIn }
const P = o => JSON.stringify({ type: 'plan', title: 'T', sev: 1, why: 'w', causes: [{ text: 'c' }], checks: ['pads'], extra: [], shop: 's', ...o }), code = o => btoa(JSON.stringify(o))

test('plain gas and smoke sentences mean get out', () => { for (const [t, id] of [["my engine won't stop smoking", 'fire'], ["it won't stop leaking gas", 'gas'], ["the leak won't stop, gas everywhere", 'gas'], ['there is gas under my car', 'gas'], ['it smells like a gas station in my car', 'gas'], ['my car she is smoking', 'fire']]) assert.equal(dangerIn(t)?.id, id, t) })
test('people and places that only sound scary do not', () => { for (const t of ['my mom was smoking in the car', 'i smoke in my car sometimes', 'i stopped at a gas station', 'it squeaks at the gas station', "my car won't stop beeping"]) assert.equal(dangerIn(t), null, t) })
test('not sure on every question never asks for a running engine, brakes and steering included', () => {
  for (const id of Object.keys(PROBLEMS)) { let a = [], q; while ((q = nextQuestion(id, a))) a = [...a, { q: q.index, a: -1 }]; const p = plan(id, a); if (p.sev === 2) assert.deepEqual(p.steps.filter(s => ON.includes(s)), [], id) }
})
test('no jump start near a burning smell or a hot engine', () => { for (const id of ['smell', 'hot', 'maybe']) for (const a of [[], [{ q: 0, a: 0 }], [{ q: 0, a: 1 }]]) assert.ok(!plan('start', a, {}, { danger: { id } }).steps.some(s => ON.includes(s)), id) })
test('a shared plan keeps the sender’s warning even when the words are cut short', () => {
  const S = { problem: 'start', words: `${'it just clicks and clicks '.repeat(10)} and i smell gas`, answers: [], results: {}, danger: dangerIn('i smell gas') }, x = unpack(pack(S), kit)
  assert.equal(x.danger.id, 'gas'); assert.deepEqual(plan('start', x.answers, x.results, { danger: x.danger }).steps, ['out', 'tow'])
})
test('a link cannot calm down words that are dangerous', () => assert.equal(unpack(code({ v: 1, p: 'start', w: 'i smell gas', a: [], r: {}, d: 'light' }), kit).danger.id, 'gas'))
test('crafted links are refused, not crashed on', () => {
  for (const o of [{ v: 1, p: 'constructor', a: [] }, { v: 1, p: '__proto__', a: [] }, { v: 1, p: ['start'], a: [] }, null, 5]) assert.equal(unpack(code(o), kit), null)
  const x = unpack(code({ v: 1, p: 'start', a: [[0, 'length'], ['length', 0], [0, 1.5], [0, 99]], r: { constructor: 'ok', pads: 'great' } }), kit); assert.deepEqual([x.answers, x.results], [[], {}])
})
test('an agent answer with no real level is never "OK to drive"', () => { for (const sev of [null, '', false, '0', [], undefined]) assert.equal(readReply(P({ sev })).sev, 1, String(sev)) })
test('an agent plan that says do not drive never needs the engine running', () => assert.deepEqual(readReply(P({ sev: 2, checks: ['pedal', 'steerturn', 'jump', 'pads'] })).steps.filter(s => ON.includes(s)), []))
test('unsafe extra steps from the agent are thrown out', () => {
  const x = (title, look, car) => readReply(P({ extra: [{ title, look, good: 'g', bad: 'b' }] }), { car }).extra.length
  assert.equal(x('Open it up', 'Engine hot, twist the cap off'), 0); assert.equal(x('Look below', 'Jack up the car and crawl under it'), 0); assert.equal(x('Jump start', 'Jump start with cables', { power: 'ev' }), 0); assert.equal(x('Look at the hose', 'Find the black hose by the engine.'), 1)
})
test('prices, percentages and unsafe jobs are cut from anything the agent writes', () => {
  assert.equal(cut('It is probably the belt. I am 90% sure it is safe. It costs $300. Ask the shop.'), 'It is probably the belt. Ask the shop.')
  assert.equal(cut('Open the radiator cap now. Never open the radiator cap when it is hot.'), 'Never open the radiator cap when it is hot.'); assert.equal(readReply(P({ why: 'Fine $400 job' })).why, '')
})
test('grinding when you stop is a brake warning, with or without the word brake', () => {
  for (const t of ['it grinds when i stop', 'my car grinds when i stop', 'my 2014 honda civic grinds when i stop', 'grinding noise when i slow down', 'when i stop i hear grinding', 'there is a grinding sound every time i come to a stop', 'loud grinding while stopping']) assert.equal(dangerIn(t)?.id, 'brakes', t)
  for (const t of ['it grinds when i turn the key then stops', "it won't stop grinding when i start it", 'the grinding stopped', 'gears grind when i shift', 'it grinds for a second and then it stops']) assert.equal(dangerIn(t), null, t)
})
