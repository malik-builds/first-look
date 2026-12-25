import test from 'node:test'
import assert from 'node:assert/strict'
import { CHECKS, PROBLEMS } from '../../js/know.js'
import { plan } from '../../js/engine.js'
import { makeTicket, readTicket, textMessage, callScript, packTicket, unpackTicket, smsLink, linesFor } from '../../js/shop/ticket.js'
import { sheet } from '../../js/shop/sheet.js'

const ANSWERS = [{ q: 0, a: 0 }, { q: 1, a: 1 }], RESULTS = { pads: 'bad', bfluid: 'ok' }
const p = { ...plan('brakes', ANSWERS, RESULTS), title: PROBLEMS.brakes.n }
const base = { plan: p, problem: 'brakes', words: 'it squeaks when i stop at a light', answers: ANSWERS, results: RESULTS, checkOf: id => CHECKS[id], car: { year: '2012', make: 'Honda', model: 'Civic', miles: '128000' }, facts: { where: 'fl', since: 'week' } }
const make = (more = {}) => makeTicket({ ...base, ...more })

test('a ticket leads with what the car does, in the words the driver used', () => {
  const t = make()
  assert.equal(t.words, 'it squeaks when i stop at a light')
  assert.deepEqual(t.said, ['High-pitched squeal when braking', 'Every stop, not only when cold'])
  assert.deepEqual(t.facts, { where: 'fl', since: 'week' })
  assert.equal(t.sev, p.sev)
})
test('what was checked arrives in shop words, only what was really checked', () => {
  const t = make(), l = linesFor(t)
  assert.deepEqual(t.saw.map(x => [x.id, x.r]).sort(), [['bfluid', 'ok'], ['pads', 'bad']])
  assert.ok(l.checked.some(x => /3 mm or less/.test(x.text) && x.r === 'bad'))
  assert.ok(l.checked.some(x => /Brake fluid between/.test(x.text)))
  assert.equal(l.checked[0].r, 'bad', 'problems found come first')
})
test('the text to a shop has symptoms, checks and the ask, and never the guess', () => {
  const s = textMessage(make())
  for (const want of ['2012 Honda Civic', '128,000 miles', 'it squeaks when i stop at a light', 'squeal when braking', 'Left front', 'Every stop', 'Started this week', '3 mm or less', 'written estimate']) assert.ok(s.includes(want), `missing: ${want}\n${s}`)
  for (const c of p.causes) assert.ok(!s.includes(c.text), `the guess got in: ${c.text}`)
  assert.ok(!/most likely|probably|diagnos/i.test(s), s)
  assert.ok(s.length < 900, `${s.length} characters is a lot for a text`)
})
test('the guess is on the ticket, called a guess', () => {
  const l = linesFor(make())
  assert.ok(l.guess.length >= 1 && l.guess.length <= 3)
  assert.match(l.guessLabel, /guess/i)
})
test('no name, number or location goes out unless the driver added it', () => {
  const all = JSON.stringify(make()) + textMessage(make())
  assert.ok(!/"(name|phone|zip|lat|lon)"/.test(all), all)
  const t = make({ facts: { ...base.facts, name: 'Sam', phone: '(614) 555-0100', zip: '43215' } })
  assert.equal(t.name, 'Sam'); assert.equal(t.phone, '6145550100')
  assert.ok(textMessage(t).endsWith('Sam'))
  assert.ok(!JSON.stringify(t).includes('43215'), 'the ZIP is only for finding places')
})
test('no prices, hours or reviews are made up', () => {
  for (const sev of [0, 1, 2]) { const t = make({ plan: { ...p, sev } }), s = textMessage(t) + callScript(t).map(x => x.say).join(' '); assert.ok(!/\$|\bstars?\b|rating|open (until|now)|review/i.test(s), s) }
})
test('a car that should not move says so', () => {
  assert.match(textMessage(make({ plan: { ...p, sev: 2 } })), /not driving it/i)
  assert.match(textMessage(make({ plan: { ...p, sev: 1 } })), /short, slow trips/i)
  assert.ok(!/not driving/i.test(textMessage(make({ plan: { ...p, sev: 0 } }))))
})
test('a car that is stuck is never described as driving normally', () => {
  const t = (id, a) => { const answers = [{ q: 0, a }], q = { ...plan(id, answers, {}), title: PROBLEMS[id].n }; return makeTicket({ ...base, plan: { ...q, sev: 0 }, problem: id, answers, results: {} }) }
  for (const [id, a] of [['start', 2], ['gear', 0]]) { const x = t(id, a); assert.ok(!/drives normally|driving normally/i.test(textMessage(x) + linesFor(x).drive), `${id}: ${textMessage(x)}`) }
  assert.match(textMessage(t('start', 2)), /isn't starting/i)
})
test('where comes first, then how often, then since when', () => {
  const f = linesFor(make({ facts: { since: 'week', often: 'some', where: 'fl' } })).facts
  assert.deepEqual(f, ['Left front (driver side)', 'Comes and goes', 'Started this week'])
  assert.ok(textMessage(make()).includes('light". High-pitched'))
})
test('a danger the driver described is the first thing a shop reads', () => {
  const t = make({ danger: { id: 'gas' }, plan: { ...p, sev: 2 } })
  assert.match(linesFor(t).danger, /fuel smell/i); assert.match(textMessage(t), /Careful: fuel smell/i)
  assert.equal(linesFor(make()).danger, ''); assert.equal(readTicket({ ...make(), danger: 'constructor' }).danger, undefined)
})
test('works with almost nothing filled in', () => {
  const t = makeTicket({ plan: { ...p, causes: [] }, problem: 'brakes', words: '', answers: [], results: {}, checkOf: id => CHECKS[id], car: {}, facts: {} }), s = textMessage(t)
  assert.ok(s.includes('my car') && !/undefined|null|NaN/.test(s), s)
  assert.ok(!s.includes('What I checked'))
  assert.ok(callScript(t).length >= 3)
})
test('a plan written by the AI works too, with its own checks', () => {
  const own = { id: 'x1-1', t: 'Look at the wiper blade', good: 'Whole', bad: 'Torn', part: 'hood' }
  const t = makeTicket({ ...base, problem: null, plan: { title: 'Wipers skip', sev: 0, steps: ['x1-1'], causes: [{ text: 'An old blade', part: 'washer', rank: 'top' }] }, answers: [], results: { 'x1-1': 'bad' }, checkOf: id => id === 'x1-1' ? own : null })
  assert.ok(linesFor(t).checked[0].text.includes('Torn'))
  assert.equal(t.problem, 'other')
})
test('the call script starts with the car and the symptom, and asks about cost before work', () => {
  const lines = callScript(make()).map(x => x.say)
  assert.match(lines[0], /2012 Honda Civic/); assert.match(lines[0], /squeal/i)
  assert.ok(lines.some(x => /charge to look/i.test(x)) && lines.some(x => /before (you do )?any work/i.test(x)))
})
test('a very long complaint is shortened in the text but kept on the ticket', () => {
  const words = 'it makes a noise and '.repeat(30), t = make({ words })
  assert.ok(t.words.length > 300 && t.words.length <= 400)
  assert.ok(textMessage(t).length < 1000)
})

test('a ticket survives the trip through a link', async () => {
  const t = make({ facts: { ...base.facts, name: 'Zoë', phone: '6145550100' } }), code = await packTicket(t)
  assert.match(code, /^[\w-]+$/); assert.ok(code.length < 1100, `${code.length}`)
  assert.deepEqual(await unpackTicket(code), t)
})
test('a broken, huge or hostile link opens nothing', async () => {
  for (const bad of ['', 'abc', '%%%', 'a'.repeat(20000), null]) assert.equal(await unpackTicket(bad), null)
})
test('a link that unpacks into something enormous is dropped', async () => {
  const zip = new Response(new Blob([JSON.stringify({ ...make(), words: 'x'.repeat(5e6) })]).stream().pipeThrough(new CompressionStream('deflate-raw')))
  const code = Buffer.from(await zip.arrayBuffer()).toString('base64url')
  assert.equal(await unpackTicket(code), null)
})
test('a ticket from outside is cleaned: unknown ids, wrong types and extra fields are gone', () => {
  const t = readTicket({ ...make(), evil: '<img src=x onerror=alert(1)>', sev: 99, saw: [{ id: '__proto__', r: 'bad' }, { id: 'pads', r: 'maybe' }, { id: 'pads', r: 'bad' }], facts: { where: 'constructor', since: 'week', often: 5 }, parts: ['pads', 'nope'], phone: 'javascript:alert(1)', name: 'x'.repeat(500), car: { make: { a: 1 }, year: '2012' } })
  assert.equal(t.evil, undefined); assert.equal(t.sev, 2)
  assert.deepEqual(t.saw, [{ id: 'pads', r: 'bad' }]); assert.deepEqual(t.facts, { since: 'week' }); assert.deepEqual(t.parts, ['pads'])
  assert.equal(t.phone, undefined); assert.ok(t.name.length <= 40); assert.deepEqual(t.car, { year: '2012' })
  assert.equal(readTicket(null), null); assert.equal(readTicket({ v: 2 }), null); assert.equal(readTicket([]), null)
})
test('the text opens in the phone with the number and the words filled in', () => {
  const u = smsLink('6145550100', 'Hi & hello?\nLine two')
  assert.equal(u, 'sms:+16145550100?&body=Hi%20%26%20hello%3F%0ALine%20two')
})
test('a car that will not start is never shown in green, the color for safe', () => {
  const go = more => sheet(make({ problem: 'start', plan: { ...plan('start', [{ q: 0, a: 2 }]), title: PROBLEMS.start.n }, answers: [{ q: 0, a: 2 }], results: {}, ...more }))
  assert.match(go(), /class="status still">Not starting</)
  assert.match(sheet(make()), /class="status d1">Short, slow trips only</)
  const red = plan('start', [{ q: 0, a: 2 }], {}, { danger: { id: 'gas' } })
  assert.match(go({ plan: { ...red, title: PROBLEMS.start.n }, danger: { id: 'gas' } }), /class="status d2">Parked. Needs a tow</)
})
test('a guess with nothing behind it stays off the paper', () => {
  const none = plan('smell', [{ q: 0, a: -1 }]), some = plan('smell', [{ q: 0, a: 0 }])
  assert.deepEqual(make({ problem: 'smell', plan: { ...none, title: 'Weird smell' }, answers: [{ q: 0, a: -1 }], results: {} }).guess, [])
  assert.deepEqual(make({ problem: 'smell', plan: { ...some, title: 'Weird smell' }, answers: [{ q: 0, a: 0 }], results: {} }).guess, ['A fuel leak'])
})
