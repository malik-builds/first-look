import test from 'node:test'
import assert from 'node:assert/strict'
import { CHECKS, PARTS, PROBLEMS } from '../../js/know.js'
import { CHECKED, FACTS, GLOSSARY, HEARS, LOOKABLE, explain, asksIn, factsFor, shopSaid, alreadyKnown } from '../../js/shop/lingo.js'

test('every check has shop words for both answers', () => {
  for (const id of Object.keys(CHECKS)) assert.ok(CHECKED[id]?.ok && CHECKED[id]?.bad, id)
  for (const id of Object.keys(CHECKED)) assert.ok(CHECKS[id], id)
})
test('every answer a driver can tap has shop words', () => {
  for (const [id, p] of Object.entries(PROBLEMS)) p.q.forEach((q, i) => q.o.forEach((o, a) => assert.ok(HEARS[id]?.[i]?.[a], `${id} question ${i} answer "${o.label}"`)))
})
test('a driver says it their way and the shop reads it theirs', () => {
  assert.deepEqual(shopSaid('start', [{ q: 0, a: 2 }, { q: 1, a: 0 }]), ['Cranks, no start', 'Dash lights normal'])
  assert.deepEqual(shopSaid('light', [{ q: 0, a: 5 }]), ['TPMS light on'])
  assert.deepEqual(shopSaid('brakes', [{ q: 0, a: -1 }]), [], 'not sure adds nothing')
  assert.deepEqual(shopSaid(null, []), [])
})
test('pennies turn into the numbers a shop uses', () => {
  assert.match(CHECKED.pads.bad, /3 mm/)
  assert.match(CHECKED.tread.bad, /2\/32/)
})
test('every glossary part is on the car, and the meaning is short and plain', () => {
  for (const g of GLOSSARY) { if (g.part) assert.ok(PARTS[g.part], `${g.re} ${g.part}`); assert.ok(g.means.length < 110, g.means); assert.ok(!/[\u2013\u2014]/.test(g.means), g.means) }
})
test('shop talk gets explained in place, and the words stay exactly as the shop wrote them', () => {
  const said = 'Pads are gone and the rotors need to be turned. $40 diag fee.', parts = explain(said)
  assert.equal(parts.map(p => p.t).join(''), said)
  const known = parts.filter(p => p.means)
  assert.deepEqual(known.map(p => p.t.toLowerCase()), ['pads', 'rotors', 'be turned', 'diag fee'])
  assert.match(known[2].means, /flat/)
  assert.equal(known[1].part, 'pads')
})
test('a word is explained once, not every time', () => assert.equal(explain('rotors, rotors and more rotors').filter(p => p.means).length, 1))
test('ordinary words are left alone', () => {
  for (const t of ['See you Thursday morning', 'We can catch up later', 'bring it back around the corner', 'no charge', 'Great, thanks', 'It turned out fine', 'We turned it on and it ran']) assert.equal(explain(t).filter(p => p.means).length, 0, t)
})
test('nothing in, nothing out', () => { assert.deepEqual(explain(''), []); assert.deepEqual(explain(null), []) })

const ASKED = [
  ['When did it start?', ['since']], ['how long has it been doing this', ['since']], ['Is it every time you brake?', ['often']], ['which side is it coming from?', ['where']], ['front or rear?', ['where']],
  ['any lights on the dash?', ['light']], ['Is the check engine light on?', ['light']], ['how many miles on it?', ['miles']], ['Have you had any work done lately?', ['work']], ['does it do it cold or warmed up?', ['warm']],
  ['Can you check the pads?', ['pads']], ['how low is the brake fluid?', ['bfluid']], ['Is there a puddle under it?', ['under']], ['can you take a look at the belt', ['belt']], ['is it safe to drive here?', ['drive']],
  ['Are the pads thin? Any lights on?', ['pads', 'light']]
]
test('a typed question is matched to something the driver can answer with a tap', () => { for (const [text, want] of ASKED) assert.deepEqual(asksIn(text), want, text) })
test('a statement is not taken for a question', () => { for (const t of ['We replaced the pads last week for another one like this', 'Come by at 9', 'It might be the belt', 'Bring it in and we will look at the lights']) assert.deepEqual(asksIn(t), [], t) })

test('only checks a beginner can do by looking or touching are offered to a shop', () => {
  for (const id of ['stop', 'out', 'tow', 'jump', 'spare', 'battest', 'cool']) assert.ok(!LOOKABLE.includes(id), id)
  for (const id of LOOKABLE) assert.ok(CHECKS[id], id)
  assert.ok(LOOKABLE.length > 15)
})
test('each problem asks at most three quick things, and only real ones', () => {
  for (const id of [...Object.keys(PROBLEMS), 'other']) { const f = factsFor(id); assert.ok(f.length >= 1 && f.length <= 3, id); f.forEach(k => assert.ok(FACTS[k], k)) }
  assert.ok(factsFor('noise').includes('where'))
  assert.ok(!factsFor('steer').includes('where'))
  assert.ok(!factsFor('light').includes('where'))
})

test('it never asks for something the driver already said', () => {
  const often = [{ q: 0, a: 0 }, { q: 1, a: 1 }]
  assert.ok(factsFor('brakes').includes('often')); assert.ok(!factsFor('brakes', often).includes('often'))
  assert.equal(alreadyKnown('brakes', often).often, 'always')
  assert.equal(alreadyKnown('power', [{ q: 0, a: 0 }, { q: 1, a: 0 }]).light, 'flash')
  for (const [id, p] of Object.entries(PROBLEMS)) p.q.forEach((q, i) => q.o.forEach((_, a) => { for (const [k, v] of Object.entries(alreadyKnown(id, [{ q: i, a }]))) assert.ok(FACTS[k].o[v], `${id} ${i} ${a} ${k} ${v}`) }))
})
