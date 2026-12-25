// "Don't drive it" has to stick: across shops, across later messages, and back on the plan.
import test from 'node:test'
import assert from 'node:assert/strict'
import { plan } from '../../js/engine.js'
import { CHECKS } from '../../js/know.js'
import { NEW, decide, skipFact, setPlace, setFound, pickShop, handOver, markSent, receive, moveOn, levelOf, careful, isAgent, toSave } from '../../js/shop/writer.js'
import { newMessage, forDriver, offersFor } from '../../js/shop/talk.js'
import { makeTicket, linesFor, readTicket, textMessage } from '../../js/shop/ticket.js'
import { needFor } from '../../js/shop/find.js'
import { driverView } from '../../js/shop/driver-view.js'

const SHOPS = [1, 2].map(n => ({ name: `Shop ${n}`, phone: `614555010${n}`, miles: n, why: 'Does brakes', tags: 'rb', street: '1 Main St', city: 'Columbus' }))
const FOUND = { shops: SHOPS, tows: [{ ...SHOPS[0], name: 'Tow Co', phone: '6145550177' }], dealer: null, within: 12, looked: 457 }
const CAR = { year: '2014', make: 'Honda', model: 'Civic' }
const shop = body => newMessage('shop', body), driver = body => newMessage('driver', body)
const ctx = (more = {}) => ({ problem: 'brakes', answers: [], sev: 0, danger: null, results: {}, car: CAR, power: '', facts: {}, causes: [], ...more })
const sent = () => markSent(handOver(pickShop(setFound(setPlace(['where', 'often', 'since'].reduce(skipFact, NEW), { lat: 1, lon: 2 }), FOUND), SHOPS[0]), 'text', 'k'.repeat(22)))
const ticket = (sev = 0, more = {}) => makeTicket({ plan: { ...plan('brakes', [], {}), sev }, problem: 'brakes', words: 'it squeaks', results: {}, checkOf: id => CHECKS[id], car: CAR, ...more })
const show = (a, c = ctx(), more = {}) => driverView({ a, c, ui: {}, can: {}, move: decide(a, c), ticket: ticket(c.sev), ...more }).replaceAll('&#39;', "'")

test('what one shop said about driving still counts at the next shop', () => {
  const next = moveOn(receive(receive(sent(), shop({ k: 'tow' })), shop({ k: 'no' })), SHOPS[1])
  assert.equal(next.msgs.length, 0); assert.equal(levelOf(next, 0), 2); assert.equal(careful(next, ctx()).sev, 2); assert.match(show(next), /Don't drive it/)
})
test('"tow it in" still counts after a very long talk with the same shop', () => {
  let a = receive(sent(), shop({ k: 'tow' })); for (let i = 0; i < 70; i++) a = receive(a, shop({ k: 'note', text: `note ${i}` })); assert.ok(!a.msgs.some(m => m.k === 'tow'), 'the message itself is long gone'); assert.equal(levelOf(a, 0), 2)
})
test('a red light the driver told one shop about reaches the next one', () => {
  const ask = shop({ k: 'ask', q: 'light' }), a = receive(receive(sent(), ask), driver({ k: 'say', q: 'light', a: 'red', re: ask.id })), next = moveOn(a, SHOPS[1])
  assert.equal(levelOf(next, 0), 2); assert.equal(next.facts.light, 'red'); assert.ok(linesFor(ticket(2, { facts: next.facts })).facts.includes('Red warning light on'))
})
test('a warning light picked before anything was sent counts the same', () => assert.equal(levelOf({ ...NEW, facts: { light: 'flash' } }, 0), 2))
test('nothing a shop says later calms down its own "tow it"', () => {
  const day = shop({ k: 'yes', day: '2027-01-08', time: '09:00' }), a = receive(receive(sent(), shop({ k: 'tow' })), day)
  assert.match(show(a), /Whatever they say, don't drive it there/); assert.ok(!/Show up with your phone/.test(show(a)))
  const hear = receive(receive(sent(), shop({ k: 'tow' })), shop({ k: 'hear' })); assert.match(show(hear), /Don't drive it or start it just to get the noise/); assert.ok(!/passenger hold the phone/.test(show(hear)))
  const drive = receive(receive(sent(), shop({ k: 'tow' })), shop({ k: 'ask', q: 'drive' })); assert.ok(!/Yes, it drives fine|Only short, slow trips/.test(show(drive)))
})
test('the plan goes red too, and gains a tow', () => {
  const calm = plan('noise', [{ q: 0, a: 5 }], {}), red = plan('noise', [{ q: 0, a: 5 }], {}, { level: 2 }); assert.ok(calm.sev < 2); assert.equal(red.sev, 2); assert.ok(red.steps.includes('tow')); assert.equal(plan('brakes', [{ q: 0, a: 2 }], {}, { level: 0 }).sev, 2, 'a level can only raise it')
})
test('a bad check the shop asked for counts, even when the plan never listed it', () => {
  const p = plan('start', [{ q: 0, a: 2 }], { pedal: 'bad' }); assert.ok(!p.steps.includes('pedal')); assert.equal(p.sev, CHECKS.pedal.badSev)
  const t = makeTicket({ plan: p, problem: 'start', results: { pedal: 'bad' }, checkOf: id => CHECKS[id], car: CAR }); assert.deepEqual(t.saw, [{ id: 'pedal', r: 'bad' }]); assert.ok(linesFor(t).checked.some(x => /Brake pedal soft/.test(x.text)))
})
test('a saved case keeps the level, and a made-up one is thrown out', () => {
  const next = moveOn(receive(sent(), shop({ k: 'tow' })), SHOPS[1]), back = JSON.parse(JSON.stringify(toSave(next))); assert.ok(isAgent(back)); assert.equal(levelOf(back, 0), 2)
  for (const level of [9, -1, '2', null, {}]) assert.equal(isAgent({ ...back, level }), false, String(level))
})

test('"What you told me" is only on things the driver really said', () => {
  assert.ok(offersFor('drive', 'm1', ctx()).offers.every(o => !o.known), 'nobody told it that')
  assert.equal(offersFor('drive', 'm1', ctx({ facts: { drive: 'slow' } })).offers.find(o => o.known).msg.a, 'slow'); assert.ok(offersFor('drive', 'm1', ctx({ sev: 2, facts: { drive: 'yes' } })).offers.every(o => o.msg.a === 'no'), 'what they said before it went red is not offered again')
})
const STUCK = [ctx({ problem: 'start', sev: 1 }), ctx({ problem: 'gear', answers: [{ q: 0, a: 0 }] }), ctx({ problem: 'other', starts: false })]
test('a car that will not start is never offered as one that drives', () => { for (const c of STUCK) assert.deepEqual(offersFor('drive', 'm1', c).offers.map(o => o.msg.a), ['no'], c.problem) })
test('a car that will not start does not just show up at the shop', () => {
  for (const c of STUCK) {
    const day = shop({ k: 'yes', day: '2027-01-08', time: '09:00' }), v = forDriver(day, c); assert.match(v.body, /tow/i); assert.ok(!/Show up/.test(v.body)); assert.equal(needFor(c).tow, true, 'tow trucks are looked up')
    const a = receive(receive(sent(), day), driver({ k: 'coming', re: day.id })), h = show(a, c); assert.equal(decide(a, c).do, 'booked'); assert.match(h, /Tow Co/); assert.match(h, /tow/i)
  }
  assert.equal(needFor(ctx()).tow, false)
})
test('the write-up says it is not starting, even when the AI wrote the plan', () => {
  const t = readTicket({ ...ticket(1, { problem: 'other' }), stuck: true }); assert.equal(linesFor(t).drive, 'Not starting'); assert.match(textMessage(t), /It isn't starting right now/); assert.equal(makeTicket({ plan: { ...plan('brakes'), starts: false }, problem: 'other', checkOf: () => null }).stuck, true); assert.ok(!('stuck' in ticket()))
})

test('with gas or fire, every screen of this says get out first', () => {
  for (const id of ['gas', 'fire']) for (const a of [NEW, setPlace(NEW, { lat: 1, lon: 2 }), pickShop(NEW, SHOPS[0]), sent()]) { const h = show(a, ctx({ sev: 2, danger: { id, text: 'Turn it off and get everyone well away.' } })); assert.match(h, /class="halt"/, id); assert.match(h, /get everyone well away/) }
})
test('a red plan says do not drive on every screen, before and after it goes out', () => { for (const a of [NEW, pickShop(NEW, SHOPS[0]), sent()]) assert.match(show(a, ctx({ sev: 2 })), /class="halt"/); assert.ok(!/class="halt"/.test(show(NEW))) })
