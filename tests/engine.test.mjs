import test from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import { PROBLEMS, CHECKS, PARTS, LIGHTS, SOUNDS, EMERGENCIES } from '../js/know.js'
import { DANGER } from '../js/words.js'
import { match, dangerIn, nextQuestion, plan, mechanicNote, checkFor, answersIn, said } from '../js/engine.js'
import { SOURCES } from '../js/sources.js'
import { PICTURES } from '../js/art.js'

const paths = (id, answers = []) => {
  const q = nextQuestion(id, answers)
  if (!q) return [answers]
  return [-1, ...q.o.keys()].flatMap(a => paths(id, [...answers, { q: q.index, a }]))
}

test('every answer path ends in a full, ordered plan for gas and electric cars', () => {
  let n = 0
  for (const id of Object.keys(PROBLEMS)) for (const answers of paths(id)) for (const power of ['gas', 'ev']) {
    n++
    const p = plan(id, answers, {}, { car: { power } }), where = `${id} ${JSON.stringify(answers)} ${power}`
    assert.ok(p.steps.length >= 1, `no steps: ${where}`)
    if (power === 'gas') assert.ok(p.causes.length >= 1, `no causes: ${where}`)
    const levels = p.steps.map(s => CHECKS[s].lvl)
    assert.deepEqual(levels, [...levels].sort((a, b) => a - b), `order: ${where}`)
    assert.equal(new Set(p.steps).size, p.steps.length, `repeat: ${where}`)
    if (p.sev === 2) assert.ok(p.steps.some(s => ['tow', 'spare'].includes(s)), `red with no way home: ${where}`)
  }
  console.log(`  checked ${n} plans`)
})

test('every part, picture, check, cause and source that is named exists', () => {
  const src = new Set(SOURCES.map(s => s.id)), sees = (ids = []) => ids.forEach(i => assert.ok(src.has(i), `source ${i}`))
  for (const [id, c] of Object.entries(CHECKS)) { assert.ok(PARTS[c.part] || c.part === 'hood', `${id} part ${c.part}`); if (c.art) assert.ok(PICTURES.includes(c.art[0]), `${id} art`); assert.ok(c.good && c.bad && c.then, id); sees(c.src) }
  for (const [id, p] of Object.entries(PROBLEMS)) {
    const keys = new Set(p.c.map(c => c[0]))
    for (const c of p.c) assert.ok(PARTS[c[2]], `${id} cause part ${c[2]}`)
    for (const s of p.s) { const [k, w] = s.split('?'); assert.ok(CHECKS[k], `${id} check ${k}`); w?.split(',').forEach(t => assert.ok(keys.has(t), `${id} ${k} tag ${t}`)) }
  }
  for (const [id, x] of Object.entries(PARTS)) if (x[4]) assert.ok(CHECKS[x[4]], id)
  for (const l of LIGHTS) if (l.pick != null) assert.ok(PROBLEMS.light.q[0].o[l.pick], l.id)
  for (const s of SOUNDS) { const o = PROBLEMS[s.p].q[0].o[s.a]; assert.equal(o.show, s.id, `${s.id} maps to ${o.label}`) }
  LIGHTS.forEach(l => sees(l.src)); EMERGENCIES.forEach(e => sees(e.src))
})

const SAID = [
  ['it squeaks when i stop at a light', 'brakes', false], ['my car wont start its just clicking', 'start', false], ["won't turn on this morning", 'start', false], ['battery is dead', 'start', false],
  ['steam coming out the hood', 'hot', true], ['theres a weird smell like gas', 'smell', true], ['brake pedal feels soft', 'brakes', true], ['my brakes are grinding', 'brakes', true],
  ['car shakes on the highway', 'shake', false], ['engine light is flashing', 'light', true], ['puddle under my car', 'leak', false], ['check engine light came on', 'light', false], ['clunk when i go over bumps', 'noise', false],
  ['ac blows hot air', 'ac', false], ['heater not working', 'ac', false], ['steering wheel is really hard to turn', 'steer', false], ['got a nail in my tire', 'tire', false], ["it won't go into gear", 'gear', false],
  ['it dies when i stop at red lights', 'power', false], ['ok so its my moms car and it makes like a squeeky noise when i stop at lights idk', 'brakes', false], ['my breaks are squeeking', 'brakes', false], ['theres a scraping sound when i slow down', 'brakes', false], ['car wont turn over', 'start', false], ['it vibarates at 60', 'shake', false], ['squealing when i start it up in the morning', 'noise', false], ['battery keeps dying', 'elec', false], ['clicking noise when i turn left', 'noise', false], ['there is smoke coming from the engine', null, true],
  ['my brakes went out', 'brakes', true], ['my breaks went out', 'brakes', true], ['car wont stop', 'brakes', true], ['gas pedal is stuck', null, true], ['i get dizzy when i drive my car', null, true], ['wheel is wobbling and lug nut is missing', 'shake', true], ['oil light came on', 'light', true], ['car is running hot', 'hot', true]
]
test('messy sentences land on the right problem and danger is never missed', () => {
  for (const [text, id, danger] of SAID) {
    if (id) assert.equal(match(text)[0], id, `"${text}" -> ${match(text)}`)
    assert.equal(!!dangerIn(text), danger, `danger "${text}"`)
  }
})
test('ordinary sentences do not set off the alarm', () => {
  for (const t of ['i need gas', 'smells like cigarettes', 'gas cap is loose', 'it wont start', 'radio stopped working', 'squeaky brakes', 'my car makes a weird sound', 'bad gas mileage']) assert.equal(dangerIn(t), null, t)
})

test('dangerous answers always say do not drive', () => {
  const red = [['brakes', 1], ['brakes', 2], ['light', 1], ['light', 2], ['light', 3], ['light', 6], ['smell', 0], ['smell', 1], ['smell', 4], ['leak', 1], ['leak', 4], ['leak', 5], ['hot', 0], ['noise', 6], ['noise', 7], ['gear', 1], ['steer', 0], ['steer', 2], ['tire', 3]]
  for (const [id, a] of red) assert.equal(plan(id, [{ q: 0, a }]).sev, 2, `${id} ${PROBLEMS[id].q[0].o[a].label}`)
  for (const id of ['brakes', 'smell', 'leak', 'light', 'hot', 'steer']) assert.equal(plan(id, [{ q: 0, a: -1 }]).sev, 2, `${id} unsure`)
})
test('a danger word cannot end on a green light', () => assert.equal(plan('smell', [{ q: 0, a: 5 }], {}, { danger: { id: 'gas' } }).sev, 2))
test('finding a hazard raises the level and moves its cause to the top; a good result never lowers the level', () => {
  const a = [{ q: 0, a: 0 }, { q: 1, a: 1 }]
  assert.equal(plan('brakes', a).sev, 1)
  const p = plan('brakes', a, { pedal: 'bad' })
  assert.equal(p.sev, 2); assert.equal(p.causes[0].k, 'bfluid'); assert.equal(p.causes[0].rank, 'found')
  assert.equal(plan('brakes', [{ q: 0, a: 2 }], { pedal: 'ok', bfluid: 'ok' }).sev, 2)
})
test('clearing a cause pushes it down', () => {
  const a = [{ q: 0, a: 0 }, { q: 1, a: 1 }]
  assert.notEqual(plan('start', a, { lights: 'ok', battery: 'ok', battest: 'ok' }).causes[0].k, 'bat')
})
test('electric cars are never told to check oil or a gas cap', () => {
  for (const id of Object.keys(PROBLEMS)) for (const answers of paths(id)) for (const s of plan(id, answers, {}, { car: { power: 'ev' } }).steps) assert.ok(!CHECKS[s].gas, `${id} ${s}`)
})
test('the mechanic note says what was checked', () => {
  const n = mechanicNote({ words: 'it squeaks', title: 'Brake trouble', details: ['High squeak'], steps: ['pads', 'pedal'].map(id => ({ id, ...CHECKS[id] })), results: { pads: 'bad', pedal: 'ok' }, car: { year: '2014', make: 'Honda', model: 'Civic' } })
  assert.match(n, /2014 Honda Civic/); assert.match(n, /two pennies thick or less/); assert.match(n, /written estimate/)
})
test('copy has no em dashes, and danger patterns are not stateful', () => {
  assert.doesNotMatch(readFileSync(new URL('../js/know.js', import.meta.url), 'utf8'), /—/)
  for (const [re] of DANGER) assert.ok(!re.global)
})

const STOP = ["my brakes don’t work", "I can’t stop", 'can’t steer', 'won’t slow down', 'my breaks dont work', 'my breaks are grinding', 'brake pedal goes all the way down', 'brakes barely work', 'lost my brakes', 'breaks squishy', "car won't stop rolling",
  'my car is over heating', 'engine is overheting', 'the gauge is in the red', 'thermometer light is on', 'steem coming from the hood', 'gass smell in my car', 'theres gas dripping under my car', 'fuel is leaking', 'burning smell', 'smells like something is burning', 'sparks under the hood',
  'oil lamp is on', 'my acceleator is stuck', 'car keeps speeding up by itself', 'transmission is slipping', 'bulge in my tire', 'lug nuts came off', 'my battery is swollen', 'my friend was smoking but now the engine is smoking too', 'no smoke but i smell gas']
const FINE = ["the radio won't stop", 'my car wont stop beeping', 'my brakes dont squeak anymore', 'there is no gas smell, just wont start', 'my friend was smoking in my car', 'fire tv stick', 'seat heater is too hot', 'hazard lights blinking', 'im sick of this car', 'gas cap is stuck', 'need new spark plugs',
  'my brake light is out', 'gas gauge is in the red', 'it jerks when i push the gas pedal to the floor', 'the car breaks down a lot', 'my brakes stopped squeaking', 'this car is a headache', 'slow to start in the cold']
test('dangerous sentences, typos and phone apostrophes included, always say stop', () => assert.deepEqual(STOP.filter(t => !dangerIn(t)), []))
test('ordinary sentences do not cry wolf', () => assert.deepEqual(FINE.filter(t => dangerIn(t)), []))
test('a phone apostrophe still finds the problem', () => assert.equal(match('my car won’t start')[0], 'start'))
test('gas or fire means get away and get help, nothing else', () => {
  for (const id of Object.keys(PROBLEMS)) for (const d of ['gas', 'fire']) assert.deepEqual(plan(id, [{ q: 0, a: -1 }], {}, { danger: { id: d } }).steps, ['out', 'tow'], id)
  assert.deepEqual(plan('smell', [{ q: 0, a: 0 }]).steps, ['out', 'tow'])
})
test('a bad battery is never touched or jumped', () => { for (const s of plan('start', [{ q: 0, a: 0 }], {}, { danger: { id: 'battery' } }).steps) assert.ok(!['jump', 'battery'].includes(s)) })
test('not sure plus serious never asks for a running engine', () => {
  for (const id of ['light', 'leak', 'smell', 'hot']) for (const s of plan(id, [{ q: 0, a: -1 }]).steps) assert.ok(!['pedal', 'steerturn', 'jump'].includes(s), `${id} ${s}`)
})
test('every check that says do not drive turns the plan red', () => { for (const [id, c] of Object.entries(CHECKS)) if (/^Don't drive|before you drive on/.test(c.then || '')) assert.equal(c.badSev, 2, id) })
test('electric and hybrid owners get the orange cable warning, not gas car jump steps', () => {
  for (const p of ['ev', 'hybrid']) { assert.match(checkFor('jump', p).look, /orange/i); assert.doesNotMatch(checkFor('jump', p).look, /bare metal/); assert.match(checkFor('battery', p).look, /orange/i) }
  assert.equal(checkFor('jump', 'gas'), CHECKS.jump)
})
test('an oily puddle under an electric car is not called harmless water', () => { for (const c of plan('leak', [{ q: 0, a: 2 }, { q: 1, a: 0 }], {}, { car: { power: 'ev' } }).causes) assert.notEqual(c.k, 'acw') })
test('nothing is called less likely before a check rules it out, and nothing is most likely without a reason', () => {
  for (const id of Object.keys(PROBLEMS)) for (const answers of paths(id)) for (const c of plan(id, answers).causes) {
    const where = `${id} ${JSON.stringify(answers)} ${c.k}`
    assert.notEqual(c.rank, 'less', where)
    if (c.score <= 0) assert.equal(c.rank, 'maybe', where)
  }
  const cleared = plan('smell', [{ q: 0, a: 5 }], { cabin: 'ok' }).causes.find(c => c.k === 'cabin')
  assert.ok(cleared.score < plan('smell', [{ q: 0, a: 5 }]).causes.find(c => c.k === 'cabin').score, 'a good check still counts against it')
  assert.ok(Object.keys(PROBLEMS).some(id => paths(id).some(a => plan(id, a, Object.fromEntries(plan(id, a).steps.map(s => [s, 'ok']))).causes.some(c => c.rank === 'less'))), 'and it can still be ruled out')
})
test('typing that it smells like gas answers the question that gets skipped', () => {
  const gas = dangerIn('my car smells like gas and i feel kinda sick'), fire = dangerIn('there is smoke coming out')
  assert.deepEqual(said('smell', answersIn('smell', gas)), ['Gas'])
  assert.equal(plan('smell', answersIn('smell', gas), {}, { danger: gas }).causes[0].k, 'fuelleak')
  assert.equal(plan('leak', answersIn('leak', gas), {}, { danger: gas }).causes[0].k, 'fuelleak')
  assert.deepEqual(said('smell', answersIn('smell', fire)), ['Something burning'])
  assert.deepEqual(answersIn('start', gas), []); assert.deepEqual(answersIn('smell', null), []); assert.deepEqual(answersIn('smell', { id: 'hot' }), [])
})
