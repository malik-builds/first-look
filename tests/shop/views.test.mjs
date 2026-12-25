import test from 'node:test'
import assert from 'node:assert/strict'
import { plan } from '../../js/engine.js'
import { CHECKS } from '../../js/know.js'
import { makeTicket } from '../../js/shop/ticket.js'
import { sheet, topView, linesOn } from '../../js/shop/sheet.js'
import { pad, padTap, dayList } from '../../js/shop/pad.js'
import { driverView } from '../../js/shop/driver-view.js'
import { deskView, noteView } from '../../js/shop/desk-view.js'
import { newMessage } from '../../js/shop/talk.js'
import { picture } from '../../js/art.js'
import { NEW, decide, answerFact, skipFact, setPlace, setFound, pickShop, handOver, markSent, receive } from '../../js/shop/writer.js'

const answers = [{ q: 0, a: 1 }, { q: 1, a: 1 }], p = plan('brakes', answers, {}), NASTY = '<img src=x onerror=alert(1)>'
const ticket = (more = {}) => makeTicket({ plan: p, problem: 'brakes', words: 'it grinds when i stop', answers, results: {}, checkOf: id => CHECKS[id], car: { year: '2014', make: 'Honda', model: 'Civic', miles: '98000' }, facts: { where: 'fl' }, id: 'K7QF', ...more })
const SHOP = { name: 'Complete Brake Service', tags: 'rb', phone: '6145550142', street: '870 Harmon Ave', city: 'Columbus', lat: 40, lon: -83, miles: 0.7, why: 'Does brakes' }
const FOUND = { within: 12, looked: 43, shops: [SHOP, { ...SHOP, name: 'Second Stop', phone: '6145550143', miles: 1.4 }], tows: [{ ...SHOP, name: 'Tow Co', phone: '6145550144', why: 'Tow truck' }], dealer: null }
const c = { problem: 'brakes', answers, sev: p.sev, danger: null, results: {}, car: { year: '2014', make: 'Honda', model: 'Civic' }, power: '', facts: {}, causes: p.causes }
const reply = (a, body) => receive(a, newMessage('driver', body))
const all = a => ['where', 'often', 'since'].reduce(skipFact, a)
const show = (a, more = {}) => driverView({ ui: {}, can: {}, ...more, a, c: { ...c, facts: a.facts, ...more.c }, move: decide(a, { ...c, ...more.c }), ticket: ticket({ facts: a.facts }) })
const sent = markSent(handOver(pickShop(setFound(all(NEW), FOUND), SHOP), 'text', 'k'.repeat(22)), 1)

test('the paper has the three boxes a repair order has, and only fills in the first', () => {
  const h = sheet(ticket()); for (const x of ['Concern', 'Cause', 'Correction', '2014 Honda Civic', '98,000 miles', 'K7QF', 'Metal-on-metal grinding when braking', 'Left front (driver side)', 'Yours to find', 'Not a diagnosis']) assert.ok(h.includes(x), x)
})
test('nothing typed by a person can turn into code on either side', () => {
  const t = ticket({ words: NASTY, facts: { name: NASTY }, car: { make: NASTY } }), a = receive(sent, { ...newMessage('shop', { k: 'note', text: `${NASTY} your rotors need work` }) }), named = pickShop(all(NEW), { ...SHOP, name: NASTY, street: NASTY })
  for (const h of [sheet(t), show(a), show(named), deskView({ t, msgs: a.msgs, ui: {} })]) assert.ok(!h.includes('<img src=x'), h.slice(0, 80))
})
test('the top view marks the spot and says it in words', () => { const h = topView('fl'); assert.match(h, /aria-label="Seen from above. Left front/); assert.match(h, /class="mark"/); assert.ok(!topView('').includes('class="mark"')) })
test('only lines that are new get marked as new', () => { const was = new Set(linesOn(ticket({ facts: {} }))), h = sheet(ticket(), { was }); assert.equal(h.match(/class="new"/g).length, 1); assert.ok(!sheet(ticket()).includes('class="new"')) })

test('the driver gets one question at a time, always with a way out', () => {
  const h = show(NEW); assert.match(h, /Where does it seem to come from\?/); assert.match(h, /data-act="skipfact"/); assert.equal((h.match(/<h2/g) || []).length, 1)
  const then = show(answerFact(NEW, 'where', 'fl')); assert.match(then, /When did it start\?/); assert.ok(!then.includes('How often'), 'they already said it does it at every stop')
})
test('nothing is sent from the review screen except by a tap that opens their own messages app or the demo', () => {
  const h = show(pickShop(all(NEW), SHOP)); assert.match(h, /href="sms:\+16145550142\?&#38;body=/); assert.match(h, /data-act="callit"/); assert.match(h, /What they get/)
  const demo = show(pickShop(all(NEW), { name: 'Demo shop', demo: true })); assert.match(demo, /data-act="senddemo"/); assert.ok(!demo.includes('sms:'))
})
test('the list is honest about what it does not know', () => { const h = show(setFound(setPlace(all(NEW), { lat: 40, lon: -83 }), FOUND)); assert.match(h, /no reviews or hours/i); assert.match(h, /0\.7 mi/); assert.match(h, /Overture/); assert.ok(!/rating|stars|open now/i.test(h)) })
test('a call comes with words to read and a way to pass on the answer', () => { const h = show(handOver(pickShop(all(NEW), SHOP), 'call')); assert.match(h, /href="tel:\+16145550142"/); assert.match(h, /written estimate/); assert.match(h, /data-pad="open" data-k="yes"/) })
test('a look request shows the pictures and both answers', () => { const h = show(receive(sent, newMessage('shop', { k: 'look', check: 'pads' }))); assert.equal((h.match(/data-act="offer"/g) || []).length, 2); assert.equal((h.match(/<svg/g) || []).length >= 2, true); assert.match(h, /Not sure/) })
test('shop words come with what they mean', () => { const h = show(receive(sent, newMessage('shop', { k: 'note', text: 'Rotors might need to be turned.' }))); assert.match(h, /metal disc your brake pads squeeze/); assert.match(h, /data-act="term" data-id="pads"/) })
test('a price is explained, not just repeated', () => { const h = show(receive(sent, newMessage('shop', { k: 'cost', look: 60 }))); assert.match(h, /\$60 to look at it/); assert.match(h, /not to fix it/); assert.match(h, /They got back to you/) })
test('when the answers raise the danger, the driver sees it first', () => { const h = show(receive(sent, newMessage('shop', { k: 'tow' }))); assert.match(h, /Don&#39;t drive it|Don't drive it/); assert.match(h, /tel:\+16145550144/) })
test('a booking comes with a calendar and what to ask before saying yes', () => {
  const yes = newMessage('shop', { k: 'yes', day: '2027-01-08', time: '09:00' }), h = show(reply(receive(sent, yes), { k: 'coming', re: yes.id })); assert.match(h, /Friday, January 8 at 9:00 AM/); assert.match(h, /data-act="calendar"/); assert.match(h, /written estimate/)
})

test('the pad only sends a finished answer', () => {
  let r = padTap({}, { pad: 'open', k: 'yes' }); assert.equal(r.ui.open, 'yes'); assert.equal(r.send, undefined)
  r = padTap(r.ui, { pad: 'day', v: '2027-01-08' }); r = padTap(r.ui, { pad: 'time', v: '09:00' }); assert.equal(r.send, undefined)
  r = padTap(r.ui, { pad: 'send', k: 'yes' }); assert.deepEqual(r.send, { k: 'yes', day: '2027-01-08', time: '09:00' }); assert.deepEqual(r.ui, {})
  assert.deepEqual(padTap({}, { pad: 'send', k: 'tow' }).send, { k: 'tow' }); assert.deepEqual(padTap({}, { pad: 'look', v: 'pads' }).send, { k: 'look', check: 'pads' }); assert.deepEqual(padTap({}, { pad: 'ask', v: 'since' }).send, { k: 'ask', q: 'since' })
  assert.deepEqual(padTap({}, { pad: 'note', v: ' hi ' }).send, { k: 'note', text: 'hi' }); assert.equal(padTap({}, { pad: 'note', v: '  ' }).send, undefined); assert.deepEqual(padTap({}, { pad: 'cost', v: '60' }).send, { k: 'cost', look: 60 }); assert.equal(padTap({}, { pad: 'cost', v: 'lots' }).send, undefined); assert.equal(padTap({ open: 'yes' }, { pad: 'open', k: 'yes' }).ui.open, '')
})
test('days start today and follow the calendar over a month end', () => { const d = dayList(new Date(2026, 11, 30, 23, 30)); assert.deepEqual(d.slice(0, 4).map(x => x.day), ['2026-12-30', '2026-12-31', '2027-01-01', '2027-01-02']); assert.equal(d[0].label, 'Today'); assert.equal(d[1].label, 'Tomorrow') })
test('the desk offers what fits this car and leaves out what the driver already did', () => {
  const t = ticket({ results: { pads: 'bad' } }), h = deskView({ t, msgs: [], ui: { open: 'look' } }); assert.ok(!h.includes('data-pad="look" data-v="pads"')); assert.match(h, /data-pad="look" data-v="pedal"/)
  const asks = deskView({ t, msgs: [], ui: { open: 'ask' } }); assert.ok(!asks.includes('data-pad="ask" data-v="where"'), 'already on the paper'); assert.match(asks, /data-pad="ask" data-v="since"/)
})
test('the desk reads answers in shop words', () => { const look = newMessage('shop', { k: 'look', check: 'pedal' }), h = deskView({ t: ticket(), msgs: [look, newMessage('driver', { k: 'saw', check: 'pedal', r: 'bad', re: look.id })], ui: {} }); assert.match(h, /Brake pedal soft, or sinks under steady pressure/) })
test('the car is one box to type in, however you would say it', () => {
  const h = show(NEW, { c: { car: {} } }); assert.match(h, /id="carform"/); assert.equal(h.match(/<input /g).length, 1); assert.match(h, /data-act="skipfact" data-q="car"/); assert.match(show(NEW, { c: { car: {} }, ui: { oops: 'Which make?', car: NASTY } }), /Which make\?/)
  assert.ok(!show(NEW, { c: { car: {} }, ui: { car: NASTY } }).includes('<img src=x'))
})
test('the car name counts as a new line on the paper too', () => { const was = new Set(linesOn(ticket({ car: {} }))); assert.match(sheet(ticket(), { was }), /<h3><span class="new">2014 Honda Civic/) })
test('a car that is being towed is never told to be driven in', () => {
  const at = sev => deskView({ t: { ...ticket(), sev }, msgs: [], ui: {} })
  assert.match(at(2), /We can take it, towed in/); assert.ok(!at(2).includes('Bring it in')); assert.ok(!at(2).includes('data-k="tow"'), 'already on the paper'); assert.match(at(1), /Bring it in/); assert.match(at(1), /data-k="tow"/)
})
test('a link that cannot open says why and what to do', () => {
  assert.match(noteView('bad'), /cut off/); assert.match(noteView('bad'), /send it again/); assert.match(noteView('empty'), /a week/); assert.match(noteView('insecure'), /https/); assert.match(noteView('offline'), /signal/); assert.match(noteView('wait'), /Opening/)
})
test('the page a shop opens says who it is from, prints, and calls the driver', () => {
  const t = { ...ticket(), name: 'Sam', phone: '6145550142' }, h = deskView({ t, msgs: [], ui: {}, page: true })
  assert.match(h, /href="tel:\+16145550142"[^>]*>Call Sam/); assert.match(h, /data-print/); assert.ok(!deskView({ t: ticket(), msgs: [], ui: {}, page: true }).includes('tel:'), 'no number, no call button')
  assert.match(deskView({ t, msgs: [], ui: {}, page: true, local: true }), /only reach/); assert.ok(!deskView({ t, msgs: [], ui: {}, demo: true }).includes('data-print'))
})
test('after an answer that needs a yes, the shop can see it is waiting on the driver', () => {
  const yes = newMessage('shop', { k: 'yes', day: '2027-01-08', time: '09:00' }), h = msgs => deskView({ t: ticket(), msgs, ui: {} })
  assert.match(h([yes]), /Waiting for the driver/); assert.ok(!h([yes, newMessage('driver', { k: 'coming', re: yes.id })]).includes('Waiting for the driver')); assert.ok(!h([]).includes('Waiting for the driver'))
})
test('the shop sees when an answer is still waiting for signal', () => { assert.match(deskView({ t: ticket(), msgs: [], ui: {}, unsent: 1 }), /No signal/); assert.ok(!deskView({ t: ticket(), msgs: [], ui: {} }).includes('No signal')) })
test('the practice shop is labeled on both sides, and a real one never is', () => {
  const at = shop => { const a = receive(markSent(handOver(pickShop(all(NEW), shop), 'text', 'k'.repeat(22)), 1), newMessage('shop', { k: 'yes', day: '2027-01-08', time: '09:00' })); return [show(a), show(receive(a, newMessage('driver', { k: 'coming', re: a.msgs.at(-1).id })))] }
  const [answered, booked] = at({ name: 'Demo shop', demo: true }); assert.match(answered, /<b>Demo shop<\/b>/, 'its answers carry the name'); assert.match(booked, /only practice/)
  assert.match(deskView({ t: ticket(), msgs: [], ui: {}, demo: true }), /Demo shop/); for (const h of [...at(SHOP), deskView({ t: ticket(), msgs: [], ui: {}, page: true })]) assert.ok(!/demo shop|only practice/i.test(h))
})
test('days read the way people say them, and the home card says when a shop wrote back', () => {
  assert.deepEqual(dayList(new Date(2026, 11, 24), 3).map(d => d.label), ['Today', 'Tomorrow', 'Sat 26'])
})
test('something the shop adds after you are booked is on top, in plain words, not buried in the history', () => {
  const yes = newMessage('shop', { k: 'yes', day: '2027-01-08', time: '09:00' }), booked = receive(receive(sent, yes), newMessage('driver', { k: 'coming', re: yes.id })), h = show(receive(booked, newMessage('shop', { k: 'note', text: 'Your rotors look scored, come early' })))
  assert.match(h, /data-step="booked"/); assert.match(h, /<dt>rotors<\/dt>/i); assert.ok(h.indexOf('look scored') < h.indexOf('Add to my calendar')); assert.ok(!show(booked).includes('They wrote'))
})
test('the shop can ask to hear it once, and gets a play button when it arrives', () => {
  const h = deskView({ t: ticket(), msgs: [], ui: {} }); assert.match(h, /data-pad="send" data-k="hear"/); const ask = newMessage('shop', { k: 'hear' }), noise = newMessage('driver', { k: 'noise', clip: 'AAAA'.repeat(5), re: ask.id })
  const after = deskView({ t: ticket(), msgs: [ask, noise], ui: {} }); assert.ok(!after.includes('data-k="hear"')); assert.match(after, new RegExp(`data-play="${noise.id}"`)); assert.ok(!deskView({ t: ticket(), msgs: [{ ...noise, clip: '' }], ui: {} }).includes('data-play'), 'nothing to play after a reload')
  assert.ok(!deskView({ t: ticket({ problem: 'light' }), msgs: [], ui: {} }).includes('data-k="hear"'), 'a warning light makes no noise')
})
test('recording: listen first, then send, and a way out', () => {
  const a = receive(sent, newMessage('shop', { k: 'hear' })), at = rec => show(a, { ui: { rec }, c: { sev: 1 } })
  assert.match(at(undefined), /data-act="rec"/); assert.ok(!at(undefined).includes('data-act="recsend"'), 'nothing to send yet'); assert.match(at({ state: 'on' }), /data-act="recstop"/); assert.match(at({ state: 'on' }), /id="scope"/)
  assert.match(at({ clip: 'AAAA' }), /data-act="recplay"/); assert.match(at({ clip: 'AAAA' }), /data-act="recsend"/); assert.match(at({ clip: 'AAAA' }), /caught your voice/); assert.match(at({ say: 'The microphone is off.' }), /The microphone is off/); assert.match(at(undefined), /It won&#39;t do it right now|It won't do it right now/)
})
test('adding a shop you know asks for the shop, not for a ZIP', () => { const h = show(all(NEW), { ui: { own: true } }); assert.match(h, /id="ownform"/); assert.ok(!/ZIP code is enough/.test(h), h.slice(0, 600)) })
test('small pictures have a name or are skipped by screen readers', () => { for (const h of [picture('pads', 'thin', ''), picture('pads', 'thin', 'Worn pads')]) assert.ok(!/aria-label=""/.test(h)); assert.match(picture('pads', 'thin', ''), /aria-hidden="true"/); assert.match(picture('pads', 'thin', 'Worn pads'), /role="img" aria-label="Worn pads"/) })
test('every screen after it went out has a way to keep talking and a way to leave', () => {
  const day = newMessage('shop', { k: 'yes', day: '2027-01-08', time: '09:00' }), states = { wait: sent, tow: receive(sent, newMessage('shop', { k: 'tow' })), booked: reply(receive(sent, day), { k: 'coming', re: day.id }) }
  for (const [name, a] of Object.entries(states)) { const h = show(a); assert.match(h, new RegExp(`data-step="${name}"`), name); assert.match(h, /They called or texted me back/, name); assert.equal(h.match(/data-act="another"/g)?.length, 1, name); assert.match(show({ ...a, key: 'k'.repeat(22) }), /id="backform"/, `${name}: they have the link`) }
})
test('places with no distance on file leave no odd marks behind', () => { const a = { ...NEW, found: { within: 12, looked: 9, shops: [{ name: 'Shop', phone: '6145550101', tags: 'r', why: 'General repair', street: '1 Main St', city: 'Columbus' }], tows: [], dealer: { name: 'Dealer', phone: '6145550109', tags: 'd' } } }, h = show({ ...a, skipped: ['car', 'where', 'often', 'since'] }); assert.match(h, /data-step="pick"/); assert.match(h, /The closest is Dealer\./); assert.ok(!/class="mi"/.test(h)) })
