import test from 'node:test'
import assert from 'node:assert/strict'
import { PROBLEMS } from '../../js/know.js'
import { NEW, ACTIONS, decide, trail, answerFact, skipFact, setPlace, setFound, pickShop, handOver, markSent, notSent, receive, moveOn, backToList, startOver, isAgent, toSave, toTell, hasNews, looked, isListening, addNoise, whose, handedOut } from '../../js/shop/writer.js'
import { newMessage, waiting, levelNow } from '../../js/shop/talk.js'
import { factsFor } from '../../js/shop/lingo.js'

const SHOPS = [1, 2, 3].map(n => ({ name: `Shop ${n}`, phone: `614555010${n}`, miles: n, why: 'Does brakes', tags: 'rb', street: '1 Main St', city: 'Columbus' }))
const FOUND = { shops: SHOPS, tows: [], dealer: null, within: 12, looked: 457 }
const ctx = (more = {}) => ({ problem: 'brakes', answers: [], sev: 1, danger: null, results: {}, car: { year: '2014', make: 'Honda', model: 'Civic' }, ...more })
const shop = body => newMessage('shop', body), reply = (a, body) => receive(a, newMessage('driver', body))
const ready = () => { let a = NEW; for (const q of factsFor('brakes')) a = skipFact(a, q); return pickShop(setFound(setPlace(a, { zip: '43215', lat: 1, lon: 2 }), FOUND), SHOPS[0]) }
const sent = () => markSent(handOver(ready(), 'text'))

test('it starts from the plan and only asks what it does not know', () => {
  const asked = []; let a = NEW
  for (let d = decide(a, ctx()); d.do === 'ask'; d = decide(a, ctx())) { asked.push(d.q); a = answerFact(a, d.q, d.q === 'where' ? 'fl' : d.q === 'since' ? 'week' : 'always') }
  assert.deepEqual(asked, factsFor('brakes'))
  const known = ctx({ answers: [{ q: 0, a: 0 }, { q: 1, a: 1 }] })
  assert.ok(!factsFor('brakes', known.answers).includes('often')); assert.notEqual(decide(answerFact(NEW, 'where', 'fl'), known).q, 'often')
})
test('with a gas smell or fire it skips the questions', () => assert.notEqual(decide(NEW, ctx({ danger: { id: 'gas' }, sev: 2 })).do, 'ask'))
test('the steps go in order: place, find, pick, read it, then it is up to the driver', () => {
  let a = NEW; for (const q of factsFor('brakes')) a = skipFact(a, q)
  assert.equal(decide(a, ctx()).do, 'place')
  a = setPlace(a, { zip: '43215', lat: 1, lon: 2 }); assert.equal(decide(a, ctx()).do, 'find')
  a = setFound(a, FOUND); assert.equal(decide(a, ctx()).do, 'pick')
  a = pickShop(a, SHOPS[0]); assert.equal(decide(a, ctx()).do, 'review')
  a = handOver(a, 'text'); assert.equal(decide(a, ctx()).do, 'check', 'it asks whether the text really went out')
  assert.equal(decide(notSent(a), ctx()).do, 'review')
  assert.equal(decide(markSent(a), ctx()).do, 'wait')
})
test('no places, or no signal, sends them back to try another way', () => {
  let a = NEW; for (const q of factsFor('brakes')) a = skipFact(a, q)
  a = setPlace(a, { zip: '99999', lat: 1, lon: 2 })
  assert.deepEqual([decide(setFound(a, { ...FOUND, shops: [] }), ctx()).do, decide(setFound(a, { ...FOUND, shops: [] }), ctx()).why], ['place', 'none'])
  assert.deepEqual([decide(setFound(a, { failed: true }), ctx()).do, decide(setFound(a, { failed: true }), ctx()).why], ['place', 'failed'])
})
test('sending is not something it can do', () => {
  assert.ok(!ACTIONS.some(x => /send|text|call|post/i.test(x)), ACTIONS.join())
  for (const a of [NEW, ready(), handOver(ready(), 'text'), sent()]) assert.ok(ACTIONS.includes(decide(a, ctx()).do))
})
test('a shop that has not been sent anything cannot talk to the driver', () => assert.equal(receive(ready(), shop({ k: 'tow' })).msgs.length, 0))
test('the same message twice counts once', () => { const m = shop({ k: 'tow' }); assert.equal(receive(receive(sent(), m), m).msgs.length, 1) })

test('a request waits until it is answered', () => {
  const m = shop({ k: 'look', check: 'pads' }); let a = receive(sent(), m)
  assert.deepEqual([decide(a, ctx()).do, decide(a, ctx()).msg.id], ['answer', m.id])
  a = reply(a, { k: 'saw', check: 'pads', r: 'bad', re: m.id }); assert.equal(decide(a, ctx()).do, 'wait')
})
test('when a shop says no, the next one that fits is lined up and never repeated', () => {
  let a = receive(sent(), shop({ k: 'no' }))
  assert.equal(decide(a, ctx()).do, 'next'); assert.equal(decide(a, ctx()).shop.name, 'Shop 2')
  a = moveOn(a, decide(a, ctx()).shop); assert.equal(decide(a, ctx()).do, 'review'); assert.equal(a.pick.name, 'Shop 2'); assert.equal(a.msgs.length, 0)
  a = receive(markSent(handOver(a, 'text')), shop({ k: 'no' })); assert.equal(decide(a, ctx()).shop.name, 'Shop 3')
  a = receive(markSent(handOver(moveOn(a, decide(a, ctx()).shop), 'text')), shop({ k: 'no' }))
  assert.deepEqual([decide(a, ctx()).do, decide(a, ctx()).shop], ['next', null])
})
test('a yes becomes a booking once the driver confirms, and a red car still needs a tow', () => {
  const m = shop({ k: 'yes', day: '2027-01-08', time: '09:00' }); let a = receive(sent(), m)
  assert.equal(decide(a, ctx()).do, 'answer'); a = reply(a, { k: 'coming', re: m.id })
  assert.equal(decide(a, ctx()).do, 'booked'); assert.equal(decide(a, ctx({ sev: 2 })).tow, true); assert.equal(decide(a, ctx({ sev: 1 })).tow, false)
})
test('a tow from the shop shows up as a tow', () => assert.equal(decide(receive(sent(), shop({ k: 'tow' })), ctx()).do, 'tow'))

test('the log only claims what really happened', () => {
  assert.ok(!trail(NEW, ctx()).some(x => /looked through|sent/i.test(x.t)))
  const a = ready(), t = trail(a, ctx({ results: { pads: 'bad' } })).map(x => x.t).join(' | ')
  assert.match(t, /457 places/); assert.match(t, /1 thing you checked/); assert.ok(!/\bsent\b/i.test(t), t)
  assert.match(trail(sent(), ctx()).map(x => x.t).join(' | '), /you sent it/i)
})
test('what comes back from storage is checked before it is trusted', () => {
  assert.equal(isAgent(JSON.parse(JSON.stringify(sent()))), true); assert.equal(isAgent(null), false); assert.equal(isAgent({ msgs: 5 }), false)
  assert.equal(isAgent({ ...sent(), msgs: [{ from: 'shop', k: 'look', check: 'constructor' }] }), false)
})

test('three thousand random conversations never break a rule', () => {
  let seed = 7; const rnd = n => { seed = (seed * 1103515245 + 12345) % 2147483648; return seed % n }, pick = xs => xs[rnd(xs.length)]
  const said = [{ k: 'yes', day: '2027-01-08', time: '09:00' }, { k: 'tow' }, { k: 'look', check: 'pads' }, { k: 'look', check: 'oil' }, { k: 'ask', q: 'since' }, { k: 'ask', q: 'drive' }, { k: 'note', text: 'any lights on the dash?' }, { k: 'note', text: 'you can drive it, it is fine' }, { k: 'cost', look: 90 }, { k: 'no' }]
  for (let run = 0; run < 3000; run++) {
    const id = pick(Object.keys(PROBLEMS)), sev = rnd(3), c = ctx({ problem: id, sev, danger: rnd(6) ? null : { id: pick(['gas', 'fire', 'battery', 'hot']) } }), asked = new Set(), tried = new Set(); let a = NEW
    for (let i = 0; i < 24; i++) {
      const d = decide(a, c); assert.ok(ACTIONS.includes(d.do) && d.say && !/[\u2013\u2014]|undefined|null/.test(d.say), JSON.stringify(d))
      if (d.do === 'ask') { assert.ok(!asked.has(d.q), 'asked twice'); asked.add(d.q); a = rnd(2) ? skipFact(a, d.q) : answerFact(a, d.q, 'x') }
      else if (d.do === 'place') a = setPlace(a, { zip: '43215', lat: 1, lon: 2 })
      else if (d.do === 'find') a = setFound(a, FOUND)
      else if (d.do === 'pick') a = pickShop(a, pick(SHOPS))
      else if (d.do === 'review') { assert.equal(a.msgs.length, 0); a = handOver(a, 'text') }
      else if (d.do === 'check') a = rnd(4) ? markSent(a) : notSent(a)
      else if (d.do === 'next') { if (!d.shop) break; assert.ok(!tried.has(d.shop.phone), 'went back to a shop that said no'); tried.add(a.pick.phone); a = moveOn(a, d.shop) }
      else if (d.do === 'answer') a = reply(a, d.msg.k === 'yes' ? { k: 'coming', re: d.msg.id } : { k: 'skip', re: d.msg.id })
      else a = receive(a, shop(pick(said)))
      assert.ok(levelNow(sev, a.msgs) >= sev); assert.ok(isAgent(JSON.parse(JSON.stringify(a)))); assert.ok(a.sent || !a.msgs.length); assert.ok(waiting(a.msgs).length <= a.msgs.length)
    }
  }
})
test('a place already tried is off the list, and running out says so', () => {
  const shops = [{ name: 'A', phone: '6145550001', miles: 1 }, { name: 'B', phone: '6145550002', miles: 2 }], base = setFound(setPlace(['where', 'often', 'since'].reduce(skipFact, NEW), { lat: 40, lon: -83 }), { within: 12, looked: 9, shops, tows: [], dealer: null }), c = { problem: 'brakes', answers: [], sev: 1, danger: null, results: {}, car: { make: 'Honda', model: 'Civic' }, causes: [] }
  const one = decide(moveOn(pickShop(base, shops[0]), null), c); assert.equal(one.do, 'pick'); assert.deepEqual(one.shops.map(s => s.name), ['B'])
  const none = decide({ ...base, tried: shops.map(s => s.phone) }, c); assert.equal(none.do, 'place'); assert.match(none.say, /last one/i)
})
test('what gets saved leaves out where the driver is', () => {
  const a = pickShop(setFound(setPlace(NEW, { lat: 40.123, lon: -83.456 }), { within: 12, looked: 9, shops: [{ name: 'A', phone: '6145550001', miles: 1, lat: 40.1, lon: -83.4 }], tows: [], dealer: null }), { name: 'A', phone: '6145550001', miles: 1, lat: 40.1, lon: -83.4 })
  const kept = toSave(a); assert.equal(kept.at, null); assert.equal(kept.found, null); assert.ok(!JSON.stringify(kept).includes('40.123')); assert.ok(isAgent(kept))
  const sent = toSave(markSent(handOver(a, 'text', 'k'.repeat(22)))); assert.equal(sent.at, null); assert.equal(sent.found.shops.length, 1, 'the next shops stay lined up'); assert.ok(isAgent(sent)); assert.equal(toSave(null), null)
})
test('how far away each place is would give away where the driver is, so that is not kept either', () => {
  const at = { lat: 40.123456, lon: -83.456789 }, place = n => ({ name: `S${n}`, phone: `614555010${n}`, street: '1 Main St', city: 'Columbus', tags: 'rb', why: 'Does brakes', miles: n + 0.1234, lat: 40.1 + n / 100, lon: -83.4 }), shops = [1, 2, 3].map(place)
  const a = markSent(handOver(pickShop(setFound(setPlace(NEW, at), { within: 12, looked: 9, shops, tows: [place(4)], dealer: place(5) }), shops[0]), 'text', 'k'.repeat(22))), kept = JSON.stringify(toSave(a))
  assert.ok(!/"(miles|lat|lon)"/.test(kept), kept); assert.ok(isAgent(JSON.parse(kept)))
  const next = decide(receive(JSON.parse(kept), shop({ k: 'no' })), ctx()); assert.equal(next.shop.name, 'S2'); assert.ok(!/NaN|undefined|away/.test(next.say), next.say)
})
test('an answer that has no link to travel on is handed back to say out loud', () => {
  const base = markSent(handOver(pickShop(NEW, { name: 'A', phone: '6145550001' }), 'call')), q = newMessage('shop', { k: 'look', check: 'pedal' }), a = reply(receive(base, q), { k: 'saw', check: 'pedal', r: 'bad', re: q.id })
  assert.match(toTell(a), /Brake pedal soft/); assert.equal(toTell({ ...a, key: 'k'.repeat(22) }), '', 'a link carries it'); assert.equal(toTell({ ...a, pick: { ...a.pick, demo: true } }), '')
  const yes = newMessage('shop', { k: 'yes', day: '2027-01-08', time: '' }); assert.equal(toTell(reply(receive(base, yes), { k: 'coming', re: yes.id })), '', 'they already said it on the phone'); assert.equal(toTell(base), '')
})
test('the first thing a shop asks is which car, so that comes first', () => {
  const m = decide(NEW, ctx({ car: {} })); assert.equal(m.do, 'car'); assert.match(m.say, /first thing/i)
  assert.equal(decide(NEW, ctx({ car: { make: 'Honda' } })).do, 'car', 'a make alone is not enough'); assert.equal(decide(NEW, ctx()).do, 'ask', 'already known, so not asked')
  assert.equal(decide(skipFact(NEW, 'car'), ctx({ car: {} })).do, 'ask', 'not sure is fine'); assert.notEqual(decide(NEW, ctx({ car: {}, danger: { id: 'fire' } })).do, 'car', 'nobody types a car next to a fire')
  assert.notEqual(decide(pickShop(NEW, { name: 'A', phone: '6145550001' }), ctx({ car: {} })).do, 'car', 'not once a shop is picked')
})
test('it only claims a recall check that really happened', () => {
  const says = more => trail(NEW, ctx(more)).map(x => x.t).join(' | ')
  assert.ok(!/recall/i.test(says({}))); assert.match(says({ recalls: 2, checkedRecalls: true }), /Checked the government recall list. 2 on file for this model/); assert.match(says({ recalls: 0, checkedRecalls: true }), /Checked the government recall list. None on file/)
})
test('an answer you have not seen yet counts as news, until you look at it', () => {
  const a = receive(markSent(pickShop(NEW, SHOPS[0])), newMessage('shop', { k: 'tow' })); assert.equal(hasNews(a), true); assert.equal(hasNews(looked(a)), false)
  assert.equal(hasNews(receive(looked(a), newMessage('shop', { k: 'no' }))), true); assert.equal(hasNews(reply(a, { k: 'note', text: 'ok' })), false, 'you wrote last, so you have seen it'); for (const x of [null, undefined, {}, { msgs: 5 }, NEW]) assert.equal(hasNews(x), false)
})
test('it keeps listening to a shop it wrote to, but not forever', () => {
  const DAY = 864e5, a = markSent({ ...pickShop(NEW, SHOPS[0]), key: 'k'.repeat(22) }, 1); assert.equal(isListening(a, DAY), true); assert.equal(isListening(a, 9 * DAY), false, 'the mailbox has emptied by then'); assert.equal(isListening({ ...a, key: '' }, DAY), false); assert.equal(isListening({ ...a, sent: 0 }, DAY), false, 'only picked, nothing handed over'); assert.equal(isListening(null, DAY), false)
  const asked = { ...handOver({ ...pickShop(NEW, SHOPS[0]), made: 1 }, 'text', 'k'.repeat(22)) }; assert.equal(isListening(asked, DAY), true, 'they may have sent it without tapping Yes'); assert.equal(isListening(asked, 9 * DAY), false)
})
test('the noise goes along with the write-up, and a recording is never kept on the phone', () => {
  const m = newMessage('driver', { k: 'noise', clip: 'AAAA'.repeat(9) }), a = markSent(addNoise(ready(), m)); assert.deepEqual(a.msgs.map(x => x.k), ['noise']); assert.equal(a.noise, null); assert.equal(a.msgs[0].clip, m.clip)
  const kept = toSave(a); assert.equal(kept.msgs[0].clip, ''); assert.equal(isAgent(kept), true); assert.equal(toSave(addNoise(ready(), m)).noise, null); assert.equal(markSent(ready()).msgs.length, 0)
})
test('after it goes out, it only promises an answer here when there is a way for one to come', () => {
  const said = (how, key, pick = SHOPS[0]) => decide(markSent({ ...pickShop(ready(), pick), how, key }), ctx()).say
  assert.match(said('text', 'k'.repeat(22)), /if they use the link/); assert.match(said('copy', 'k'.repeat(22)), /if they use the link/); assert.match(said('text', ''), /tell me what they said/); assert.ok(!/put their answer here/.test(said('text', ''))); assert.match(said('demo', 'k'.repeat(22), { name: 'Demo shop', demo: true }), /put their answer here/)
})
test('a shop that said no is not offered again, on the same list or after a new ZIP', () => {
  const a = receive(sent(), shop({ k: 'no' })), list = decide(backToList(a), ctx()); assert.equal(list.do, 'pick'); assert.deepEqual(list.shops.map(s => s.name), ['Shop 2', 'Shop 3'])
  const again = startOver(a); assert.equal(decide(again, ctx()).do, 'place'); assert.deepEqual(decide(setFound(setPlace(again, { zip: '43215', lat: 1, lon: 2 }), FOUND), ctx()).shops.map(s => s.name), ['Shop 2', 'Shop 3'])
  assert.deepEqual(decide(backToList(ready()), ctx()).shops.map(s => s.name), ['Shop 1', 'Shop 2', 'Shop 3'], 'one that was only looked at stays on the list')
})
test('looking somewhere else does not forget that it should be towed', () => { const a = receive(sent(), shop({ k: 'tow' })); for (const b of [backToList(a), startOver(a)]) { assert.equal(b.level, 2); assert.deepEqual([b.pick, b.msgs, b.key, b.sent], [null, [], '', 0]) } })
test('a list that was saved can still be picked from, with no ZIP typed again', () => {
  const back = JSON.parse(JSON.stringify(toSave(receive(sent(), shop({ k: 'no' }))))), list = decide(backToList(back), ctx()); assert.equal(back.at, null); assert.equal(list.do, 'pick'); assert.deepEqual(list.shops.map(s => s.name), ['Shop 2', 'Shop 3'])
})
test('an answer belongs to the shop it came from, not to whoever is next', () => {
  const [one, two] = [{ name: 'Shop 1', phone: '6145550101' }, { name: 'Shop 2', phone: '6145550102' }], a = markSent(handOver(pickShop(NEW, one), 'text', 'k'.repeat(22)))
  assert.notEqual(whose(moveOn(a, two)), whose(a)); assert.notEqual(whose(backToList(a)), whose(a)); assert.equal(whose(handOver(notSent(a), 'call', '')), whose(a), 'texted first, then called: still the same shop'); assert.equal(whose(JSON.parse(JSON.stringify(toSave(a)))), whose(a), 'and the same after a reload')
})
test('only a link a real shop was given proves there is a mailbox', () => {
  const one = { name: 'Shop 1', phone: '6145550101' }, a = handOver(pickShop(NEW, one), 'text', 'k'.repeat(22)); assert.equal(handedOut(a), true); assert.equal(handedOut(markSent(a)), true)
  for (const x of [NEW, pickShop(NEW, one), { ...pickShop(NEW, one), key: 'k'.repeat(22) }, handOver(a, 'call', ''), { ...a, pick: { name: 'Demo shop', demo: true } }, { ...a, pick: null }]) assert.equal(handedOut(x), false)
})
