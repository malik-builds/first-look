import test from 'node:test'
import assert from 'node:assert/strict'
import { CHECKS } from '../../js/know.js'
import { FACTS, LOOKABLE } from '../../js/shop/lingo.js'
import { newMessage, readMessage, forDriver, forShop, shopSaid, waiting, stillAsked, levelNow, worthAsking, whenText, calendarFile, BEFORE_YES } from '../../js/shop/talk.js'

const shop = body => newMessage('shop', body), driver = body => newMessage('driver', body)
const ctx = (more = {}) => ({ sev: 1, danger: null, power: 'gas', results: {}, facts: {}, ...more })
const offersOf = m => m.offers.map(o => o.msg)

test('a message is only accepted from the side that is allowed to say it', () => {
  assert.ok(readMessage(shop({ k: 'yes', day: '2027-01-08', time: '09:00' })))
  assert.equal(readMessage({ ...shop({ k: 'yes', day: '2027-01-08' }), from: 'driver' }), null)
  assert.equal(readMessage({ ...driver({ k: 'saw', check: 'pads', r: 'bad' }), from: 'shop' }), null)
  assert.equal(readMessage({ ...shop({ k: 'no' }), from: 'someone' }), null)
})
test('broken or hostile messages are dropped, extra fields are stripped', () => {
  for (const bad of [null, 5, 'hi', [], {}, { k: '__proto__', from: 'shop' }, shop({ k: 'look', check: 'constructor' }), shop({ k: 'ask', q: 'toString' }), shop({ k: 'yes', day: '2027-99-99' }), shop({ k: 'yes', day: 'soon' }), shop({ k: 'note', text: '   ' }), shop({ k: 'cost', look: -5 }), shop({ k: 'cost', look: 1e9 }), shop({ k: 'cost', look: '40' })]) assert.equal(readMessage(bad), null, JSON.stringify(bad))
  const m = readMessage({ ...shop({ k: 'note', text: 'x'.repeat(5000) }), evil: 1 })
  assert.ok(m.text.length <= 300); assert.equal(m.evil, undefined)
})
test('a shop cannot slip in a check that needs a tow truck or a jump', () => { for (const check of ['jump', 'spare', 'tow', 'out']) assert.equal(readMessage(shop({ k: 'look', check })), null, check) })

test('a look request shows the driver where it is and gives two answers', () => {
  const v = forDriver(shop({ k: 'look', check: 'pads' }), ctx())
  assert.equal(v.check, 'pads'); assert.equal(v.part, 'pads')
  assert.deepEqual(offersOf(v).filter(m => m.k === 'saw').map(m => m.r).sort(), ['bad', 'ok'])
})
test('something the driver already looked at is offered straight away', () => {
  const v = forDriver(shop({ k: 'look', check: 'pads' }), ctx({ results: { pads: 'bad' } }))
  assert.equal(v.offers[0].known, true); assert.deepEqual([v.offers[0].msg.k, v.offers[0].msg.r], ['saw', 'bad'])
})
test('a question the driver already answered is offered straight away', () => {
  const v = forDriver(shop({ k: 'ask', q: 'since' }), ctx({ facts: { since: 'week' } }))
  assert.equal(v.offers[0].known, true); assert.equal(v.offers[0].msg.a, 'week')
  assert.equal(v.offers.filter(o => o.msg.k === 'say').length, Object.keys(FACTS.since.o).length)
})
test('whether it can be driven is answered from the plan, never better than the plan', () => {
  for (const [sev, a] of [[0, 'yes'], [1, 'slow'], [2, 'no']]) {
    const v = forDriver(shop({ k: 'ask', q: 'drive' }), ctx({ sev }))
    assert.equal(v.offers[0].msg.a, a)
    if (sev === 2) assert.ok(!v.offers.some(o => ['yes', 'slow'].includes(o.msg.a)), 'a red car offered as drivable')
    if (sev === 1) assert.ok(!v.offers.some(o => o.msg.a === 'yes'))
  }
})
test('an unsafe check is refused, whoever asked, and the shop is told why', () => {
  for (const danger of ['gas', 'fire']) for (const check of LOOKABLE) {
    const v = forDriver(shop({ k: 'look', check }), ctx({ danger: { id: danger }, sev: 2 }))
    assert.equal(v.unsafe, true, `${danger} ${check}`); assert.ok(!v.offers.some(o => o.msg.k === 'saw' && !o.known)); assert.equal(v.offers[0].msg.k, 'cant')
  }
  assert.equal(forDriver(shop({ k: 'look', check: 'battery' }), ctx({ danger: { id: 'battery' } })).unsafe, true)
  assert.equal(forDriver(shop({ k: 'look', check: 'climate' }), ctx({ danger: { id: 'hot' } })).unsafe, true)
  assert.ok(!forDriver(shop({ k: 'look', check: 'tires' }), ctx({ danger: { id: 'battery' } })).unsafe)
})
test('an electric car is not asked for engine oil', () => {
  const v = forDriver(shop({ k: 'look', check: 'oil' }), ctx({ power: 'ev' }))
  assert.equal(v.offers[0].msg.k, 'cant'); assert.match(forShop(v.offers[0].msg), /electric/i)
})
test('a yes from the shop never makes a red car safe to drive', () => {
  const red = forDriver(shop({ k: 'yes', day: '2027-01-08', time: '09:00' }), ctx({ sev: 2 })), fine = forDriver(shop({ k: 'yes', day: '2027-01-08', time: '09:00' }), ctx({ sev: 0 }))
  assert.match(red.body, /tow/i); assert.match(red.body, /don't drive/i); assert.ok(!/don't drive/i.test(fine.body))
})
test('the danger level only goes up', () => {
  assert.equal(levelNow(0, [shop({ k: 'tow' })]), 2)
  assert.equal(levelNow(0, [driver({ k: 'saw', check: 'bfluid', r: 'bad' })]), CHECKS.bfluid.badSev)
  assert.equal(levelNow(0, [driver({ k: 'say', q: 'light', a: 'flash' })]), 2)
  assert.equal(levelNow(0, [driver({ k: 'say', q: 'light', a: 'red' })]), 2)
  assert.equal(levelNow(2, [shop({ k: 'yes', day: '2027-01-08' }), shop({ k: 'note', text: 'it is fine to drive' }), driver({ k: 'saw', check: 'pads', r: 'ok' })]), 2)
})
test('a typed note becomes taps when it asks something, and shop words are explained', () => {
  const v = forDriver(shop({ k: 'note', text: 'How are the pads? Any lights on the dash?' }), ctx())
  assert.deepEqual(v.asks, ['pads', 'light'])
  assert.ok(v.words.some(w => w.means))
  assert.deepEqual(forDriver(shop({ k: 'note', text: 'See you Friday.' }), ctx()).asks, [])
})
test('a note saying the car is fine does not turn into permission to drive', () => {
  const v = forDriver(shop({ k: 'note', text: "You can drive it here, it's fine." }), ctx({ sev: 2 }))
  assert.match(v.body, /don't drive/i)
})

test('only messages that need an answer wait for one, until they get it', () => {
  const ask = shop({ k: 'ask', q: 'since' }), look = shop({ k: 'look', check: 'pads' }), msgs = [ask, look, shop({ k: 'cost', look: 40 })]
  assert.deepEqual(waiting(msgs).map(m => m.id), [ask.id, look.id])
  assert.deepEqual(waiting([...msgs, driver({ k: 'say', q: 'since', a: 'week', re: ask.id })]).map(m => m.id), [look.id])
})
test('the shop reads the answer in shop words', () => {
  assert.match(forShop(driver({ k: 'saw', check: 'pads', r: 'bad' })), /3 mm/)
  assert.match(forShop(driver({ k: 'say', q: 'where', a: 'fl' })), /Left front/)
  assert.match(forShop(driver({ k: 'skip' })), /not sure/i)
  assert.match(forShop(driver({ k: 'coming' })), /see you/i)
})
test('the shop is offered the checks that fit this problem first, minus what was done', () => {
  const list = worthAsking({ problem: 'brakes', saw: [{ id: 'pads', r: 'bad' }], car: {} })
  assert.ok(!list.includes('pads')); assert.ok(['pedal', 'bfluid', 'wetwheel'].includes(list[0]), list.join()); assert.ok(list.every(id => LOOKABLE.includes(id)))
  assert.ok(!worthAsking({ problem: 'light', saw: [], car: { power: 'ev' } }).includes('oil'))
  assert.deepEqual(worthAsking({ problem: 'smell', saw: [], car: {}, danger: 'gas' }), [])
})
test('days read like a person would say them', () => {
  assert.equal(whenText({ day: '2027-01-08', time: '09:00' }), 'Friday, January 8 at 9:00 AM')
  assert.equal(whenText({ day: '2027-01-08', time: '' }), 'Friday, January 8')
  assert.equal(whenText({ day: '2027-01-08', time: '13:30' }), 'Friday, January 8 at 1:30 PM')
})
test('the calendar file has the time and the shop, and cannot be broken by a strange name', () => {
  const ics = calendarFile({ day: '2027-01-08', time: '09:00' }, { name: 'Bob; Sons, Auto\nEND:VCALENDAR', street: '1 Main St', city: 'Columbus' }, 'Brake trouble')
  assert.match(ics, /DTSTART:20270108T090000/); assert.equal(ics.match(/END:VCALENDAR/g).length, 1 + 1); assert.ok(ics.split('\r\n').filter(l => l === 'END:VCALENDAR').length === 1); assert.ok(ics.includes('Bob\\; Sons\\, Auto'))
})
test('the before-you-say-yes list stays short', () => assert.ok(BEFORE_YES.length >= 3 && BEFORE_YES.length <= 5))
test('two questions in one note both get answered, and answering one keeps the other open', () => {
  const n = newMessage('shop', { k: 'note', text: 'Is the pedal soft? And when did it start?' }), re = n.id
  assert.deepEqual(stillAsked(n, []), ['pedal', 'since'])
  const one = [n, newMessage('driver', { k: 'saw', check: 'pedal', r: 'bad', re })]; assert.deepEqual(waiting(one).map(m => m.id), [re]); assert.deepEqual(stillAsked(n, one), ['since'])
  const two = [...one, newMessage('driver', { k: 'say', q: 'since', a: 'week', re })]; assert.deepEqual(waiting(two), []); assert.deepEqual(stillAsked(n, two), [])
  assert.deepEqual(waiting([n, newMessage('driver', { k: 'skip', re })]), [], 'not sure closes all of it')
  assert.deepEqual(waiting([n, newMessage('driver', { k: 'note', text: 'no idea, sorry', re })]), [], 'writing back in your own words closes it too')
  const miles = newMessage('shop', { k: 'note', text: 'How many miles on it?' }); assert.deepEqual(waiting([miles, newMessage('driver', { k: 'note', text: '98,000 miles on it', re: miles.id })]), [])
})
test('a shop can ask to hear it, and the driver can answer with a recording', () => {
  const ask = newMessage('shop', { k: 'hear' }), clip = 'AAAA'.repeat(9), sent = readMessage(newMessage('driver', { k: 'noise', clip, re: ask.id }))
  assert.equal(readMessage(ask).k, 'hear'); assert.equal(waiting([ask]).length, 1); assert.equal(waiting([ask, sent]).length, 0); assert.equal(sent.clip, clip); assert.match(forShop(sent), /recorded/i); assert.match(shopSaid(ask), /hear it/i)
  assert.equal(readMessage({ ...sent, clip: '<img>' }).clip, '', 'a bad clip is dropped, the message stays')
})
test('nobody is told to drive or start a car that should sit, just to get a noise', () => {
  const ask = newMessage('shop', { k: 'hear' }), at = more => forDriver(ask, { sev: 1, danger: null, results: {}, facts: {}, ...more })
  assert.equal(at({}).record, true); assert.equal(at({}).offers[0].msg.k, 'note', 'it can also just not be doing it now'); assert.match(at({}).body, /parked|passenger/i)
  assert.match(at({ sev: 2 }).body, /Don't drive it or start it/); assert.equal(at({ sev: 2 }).record, true); assert.equal(at({ sev: 2 }).offers[0].msg.k, 'cant')
  const out = at({ sev: 2, danger: { id: 'gas' } }); assert.ok(!out.record); assert.equal(out.offers[0].msg.k, 'cant'); assert.match(forShop(readMessage(newMessage('driver', out.offers[0].msg))), /Not safe/)
})
