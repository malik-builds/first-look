// Connects the agent to the page: looks places up, opens mail, moves the car, and turns taps into moves.
// The agent decides (writer.js), the views draw, this file only does what a tap asked for.
import { PARTS } from '../know.js'
import { needFor, createFinder, goodZip } from './find.js'
import { makeTicket, newId, textMessage, packTicket } from './ticket.js'
import { forDriver, calendarFile, readMessage, newMessage, shopSaid, forShop } from './talk.js'
import * as W from './writer.js'
import { driverView, emptyView } from './driver-view.js'
import { deskView } from './desk-view.js'
import { padTap } from './pad.js'
import { linesOn } from './sheet.js'
import { createMail, hasMailbox, shopLink } from './mail.js'
import { createOutbox } from './outbox.js'
import { newKey } from './box.js'
import { readCar } from './car.js'
import { known } from '../records.js'
import { mine } from '../share.js'
import { flyPaper, flySlip } from './fly.js'
import { redrawInto, toAnswers } from './redraw.js'
import { packClip, playClip, stopClip } from './clip.js'
import { capture } from '../listen.js'

const DEMO = { name: 'Demo shop', phone: '', street: '', city: '', demo: true }, WHEELS = ['fl', 'fr', 'rl', 'rr'], SPOT_PART = { hood: 'hood', in: 'dashboard', under: 'exhaust' }
const LINES = 3, RECORD_S = 8, TOO_QUIET = 0.004, FIND_ME = { maximumAge: 600000, timeout: 12000 }, SECURE = !!globalThis.crypto?.subtle
const load = async name => { const r = await fetch(new URL(`assets/${name}`, document.baseURI)); if (!r.ok) throw new Error(`${name}: ${r.status}`); return name.endsWith('.json') ? r.json() : r.arrayBuffer() }

// app: { state, set, draw, aim, save, plan, can, api, car, garage, checkOf, danger, raise, phone, go, tell }
export const createShop = app => {
  const finder = createFinder(load), desk = document.getElementById('desk'), panel = document.getElementById('panel'), flip = document.getElementById('flip')
  let ui = {}, deskUi = {}, was = null, step = '', search = 0, searching = false, code = { for: '', text: '' }, side = 'you', shown = '', caseId = null
  const agent = () => app.state().shop || W.NEW, canLink = () => SECURE && app.can().link !== false
  const about = p => { const S = app.state(), car = app.garage(); return { problem: S.problem || 'other', answers: S.answers, sev: p.sev, starts: p.starts, danger: S.danger, results: mine(S), car, power: car.power, facts: agent().facts, causes: p.causes, recalls: S.rec?.recalls?.length || 0, checkedRecalls: !!S.rec?.recalls } }
  const paper = (p, a) => { const S = app.state(); return a.sheet || makeTicket({ plan: p, problem: S.problem || 'other', words: S.words, answers: S.answers, results: mine(S), checkOf: app.checkOf, car: app.garage(), facts: a.facts, recalls: S.rec?.recalls?.length || 0, danger: S.danger, id: a.no, at: a.made }) }
  // Anything half done on this screen (a recording, a typed ZIP, an open drawer) belongs to one problem, never the next.
  const sameCase = () => { const { id } = app.state(); if (id === caseId) return; caseId = id; hush(); ui = {}; deskUi = {}; was = null; step = ''; code = { for: '', text: '' } }
  const now = () => { sameCase(); const p = app.plan(); if (!p) return null; const a = agent(), c = W.careful(a, about(p)); return { p, a, c, move: W.decide(a, c), ticket: paper(p, a) } }
  // A real text only carries a link a shop could open and answer: one on the web, with a mailbox. The demo can use any.
  const reachable = () => canLink() && app.can().mail && (location.protocol === 'https:' || new URLSearchParams(location.search).has('debug'))
  const link = a => !a.key || !a.pick ? '' : app.can().mail ? shopLink(document.baseURI, a.key) : code.text ? shopLink(document.baseURI, a.key, code.text) : ''
  const textLink = a => !a.pick?.demo && reachable() ? link(a) : ''

  // top: you moved to a new step, so start at its top. An answer that lands while you read never moves the page.
  const update = (a, more = {}, { top = false } = {}) => { app.set({ shop: a, ...more }); app.save(); app.draw({ top }); app.aim(); settle() }
  const fresh = next => { ui = { ...next } }
  const redraw = () => { app.draw(); app.aim() }

  // ---- things that take a moment
  const settle = async () => {
    const x = now(); if (!x) return
    if (known(x.c.car) && !app.state().rec && app.can().gov !== false && !x.a.sent) app.records().then(() => { if (app.state().view === 'shop') redraw() })
    if (x.move.do === 'find' && !searching) return look(x)
    if (x.a.key && x.a.pick.demo && !app.can().mail) { const mark = JSON.stringify(x.ticket); if (mark !== code.for) { const text = await packTicket(x.ticket); code = { for: mark, text }; app.draw() } }
  }
  const look = async ({ a, c }) => {
    const nth = ++search; searching = true
    const found = await finder.near(a.at, needFor(c, c)).catch(e => { console.warn('First Look could not open the shop list:', e?.message); return { failed: true } })
    if (nth !== search) return; searching = false
    if (agent().at === a.at) update(W.setFound(agent(), found))
  }
  const place = async zip => {
    const { id } = app.state()
    if (!goodZip(zip)) { fresh({ zip, oops: 'A ZIP code is 5 numbers.' }); return redraw() }
    const at = await finder.zip(zip).catch(() => null); if (!isOpen(id)) return; if (!at) { fresh({ zip, oops: "I don't know that ZIP. Check it, or try one close by." }); return redraw() }
    fresh({ zip }); update(W.setPlace(agent(), at))
  }
  const locate = b => {
    if (!navigator.geolocation) { fresh({ oops: "This browser can't tell where it is. Type a ZIP instead." }); return redraw() }
    b.disabled = true; b.textContent = 'Finding you...'; const { id } = app.state()
    navigator.geolocation.getCurrentPosition(({ coords }) => { if (!isOpen(id)) return; fresh({}); update(W.setPlace(agent(), { lat: coords.latitude, lon: coords.longitude })) }, () => { if (!isOpen(id)) return; fresh({ oops: "Couldn't get your location. Type a ZIP instead." }); redraw() }, FIND_ME)
  }

  // ---- mail: one line to each shop that was written to, open while the page is, whatever screen you're on
  const lines = new Map(), outbox = createOutbox('driver'), isOpen = id => app.state().id === id
  const listen = (id, a) => {
    if (!a.key || !a.pick || !SECURE || app.can().mail === undefined || lines.has(a.key)) return // boot() calls again once it knows if there's a mailbox
    const { key } = a, line = { from: W.whose(a), down: false, full: false }, show = () => { if (isOpen(id) && app.state().view === 'shop') redraw() }; lines.set(key, line)
    line.mail = createMail({
      key, side: 'driver', live: app.can().mail, sure: W.handedOut(a), line: outbox.line(key), onMailbox: mail => { line.down = false; app.allow({ mail }); settle() }, onMail: m => { arrive(id, line.from, m); if (isOpen(id) && side === 'shop' && app.phone()) turn('you') },
      onWaiting: () => { if (line.down) show() }, onLost: () => { line.full = true; show() }, onRound: up => { if (line.down === up) { line.down = !up; show() } } // how many are waiting for signal, and whether there is any
    }); line.mail.start()
  }
  // On to another place. The shop that has the write-up hears about it, even if the signal only comes back later.
  const leave = () => {
    const { key, sent, how } = agent(), line = lines.get(key), bye = newMessage('driver', { k: 'bye' }); lines.delete(key)
    if (line) line.mail.finish(bye); else if (key && (sent || how)) outbox.add(key, bye)
  }
  // Whatever was still waiting when the page closed, for shops that aren't open here any more.
  const sendLeftovers = () => outbox.keys().filter(key => !lines.has(key)).forEach(key => { const mail = createMail({ key, side: 'driver', live: app.can().mail, line: outbox.line(key) }); mail.start(); mail.finish() })
  const connect = () => listen(app.state().id, agent())
  const unsent = a => lines.get(a.key)?.down ? outbox.get(a.key).length : 0
  // An answer from a shop proves the message went out, even if nobody tapped "Yes, I sent it".
  const arrive = (id, from, m) => {
    const isTheirs = a => W.whose(a) === from, tell = a => app.tell(`${a.pick.name}: ${shopSaid(m)}`)
    if (!isOpen(id)) { const a = app.stash(id, a => isTheirs(a) ? W.receive(a.sent ? a : W.markSent(a), m) : a); return isTheirs(a) ? tell(a) : undefined }
    const a = agent(); if (!isTheirs(a)) return
    const next = W.receive(asSent(a, 'text'), m); tell(a); ui = { ...ui, relay: false }; update(app.state().view === 'shop' ? W.looked(next) : next)
  }
  // Said before there's a line to say it on (the page is still finding out if there's a mailbox): it waits in the outbox.
  const post = m => {
    const { key } = agent(), line = lines.get(key); if (line) return line.mail.send(m).catch(e => console.warn('First Look could not send that yet:', e?.message))
    if (key) outbox.add(key, m)
  }
  const postTicket = a => { post(newMessage('driver', { k: 'ticket', ticket: a.sheet })); if (a.noise) post(a.noise) }
  const answer = async body => {
    const x = now(), msg = x && readMessage(newMessage('driver', body)); if (!msg) return
    if (x.a.pick.demo && !await cross(body, () => flySlip(forShop(msg), panel.querySelector('.move'), desk))) return
    const S = app.state(), saw = msg.k === 'saw' ? { results: { ...S.results, [msg.check]: msg.r }, theirs: S.theirs.filter(k => k !== msg.check) } : {}
    post(msg); fresh({}); update(W.receive(agent(), msg), saw); if (x.a.pick.demo && app.phone()) turn('shop')
  }
  // A key only goes along when the shop got a link to open. Without one, the driver passes answers on by hand.
  const send = how => { const x = now(), linked = x.a.pick.demo || (how !== 'call' && textLink(x.a)); return W.handOver({ ...x.a, sheet: x.ticket }, how, linked ? x.a.key : '') }
  const asSent = (a, how) => a.sent ? a : W.markSent(a.sheet ? a : send(a.how || how))

  // ---- the noise. Leaving the screen lets go of the microphone and drops the recording.
  let recording = null, round = 0
  const hush = () => { round++; recording?.stop(true); recording = null; stopClip(); if (ui.rec?.state === 'on') ui = { ...ui, rec: undefined } }
  const record = async () => {
    hush(); const nth = round, say = rec => { if (nth === round) { ui = { ...ui, rec }; redraw() } }
    try {
      recording = await capture({ seconds: RECORD_S, scope: () => document.getElementById('scope'), alive: () => nth === round, onStart: () => say({ state: 'on' }) }); const x = await recording?.done; if (!x) return
      say(x.some(v => Math.abs(v) > TOO_QUIET) ? { clip: packClip(x) } : { say: "I couldn't hear anything. Get closer to the noise and try again." })
    } catch (e) { say({ say: e?.name === 'NotAllowedError' ? 'The microphone is off for this page. Turn it on in your browser, or skip this.' : "Couldn't use a microphone here. You can skip this." }) }
  }
  const play = (b, clip) => { const was = b.textContent; b.textContent = 'Playing...'; b.disabled = true; playClip(clip, () => { b.textContent = was; b.disabled = false }) }

  // ---- the demo: you play both sides
  const showDesk = () => {
    const x = now(), both = app.state().view === 'shop' && !!x?.a.pick?.demo && x.a.sent > 0
    document.body.classList.toggle('both', both); desk.hidden = flip.hidden = !both; if (!both) { side = 'you'; shown = ''; document.body.classList.remove('flip'); return }
    const html = deskView({ t: x.a.sheet, msgs: x.a.msgs, ui: deskUi, demo: true, tab: canLink() ? link(x.a) : '' }); if (html !== shown) redrawInto(desk, shown = html)
  }
  const turn = to => { side = to; document.body.classList.toggle('flip', side === 'shop'); flip.querySelectorAll('button').forEach(b => b.setAttribute('aria-pressed', b.dataset.side === side)); scrollTo({ top: 0 }); (side === 'shop' ? desk : panel).scrollTop = 0 }
  // Things cross the screen one at a time. The same one tapped twice goes once, and if you walk away it never lands.
  let flight = null
  const cross = async (what, go) => {
    const name = JSON.stringify(what); if (flight?.name === name) return false; while (flight) await flight.trip
    const { id } = app.state(), { pick } = agent(); flight = { name, trip: go() }; await flight.trip; flight = null; return isOpen(id) && app.state().view === 'shop' && agent().pick === pick
  }
  const startDemo = async () => {
    if (flight) return; const from = panel.querySelector('.paper'); desk.hidden = false; document.body.classList.add('both', 'landing'); app.layout()
    const landed = await cross('paper', () => flyPaper(from, desk)); document.body.classList.remove('landing'); if (!landed) return showDesk()
    const a = W.markSent(send('demo')); update(a); connect(); post(newMessage('driver', { k: 'ticket', ticket: a.sheet })); a.msgs.forEach(post); if (app.phone()) turn('shop'); else desk.focus({ preventScroll: true })
  }
  const deskSend = async body => {
    const msg = readMessage(newMessage('shop', body)); if (!msg) return
    if (!await cross(body, () => flySlip(shopSaid(msg), desk.querySelector('.answers'), panel))) return; post(msg); arrive(app.state().id, W.whose(agent()), msg); if (app.phone()) turn('you')
  }
  const press = (el, v = el.dataset.v) => ({ pad: el.dataset.pad, k: el.dataset.k, v })
  const deskTap = tap => { const r = padTap(deskUi, tap); deskUi = r.ui; showDesk(); if (r.send) deskSend(r.send) }
  // What the driver passes along from a phone call goes through the same door as mail.
  const relay = tap => { const r = padTap(ui, tap); ui = { ...r.ui, relay: !r.send }; if (!r.send) return redraw(); const m = readMessage(newMessage('shop', r.send)); if (m) update(W.receive(asSent(agent(), 'call'), m)) }

  const acts = {
    toshop() { if (!app.state().shop) app.set({ shop: { ...W.NEW, no: newId(), made: Date.now() } }); app.save(); fresh({}); was = null; app.go('shop') }, toplan: () => app.go('home'),
    fact: b => { const a = W.answerFact(agent(), b.dataset.q, b.dataset.a); fresh({}); update(a) }, skipfact: b => update(W.skipFact(agent(), b.dataset.q)),
    locate, replace: () => { fresh({}); leave(); update(W.startOver(agent())) }, own() { const on = !ui.own; fresh({ own: on }); leave(); update(W.startOver(agent())) },
    demo: () => take(DEMO), pickshop: b => take(now().move.shops[+b.dataset.i]), relist: () => { fresh({}); leave(); update(W.backToList(agent()), {}, { top: true }) },
    nextshop: () => take(now().move.shop, W.moveOn), another: () => acts.relist(),
    textit() { const a = send('text'), { id } = app.state(); app.set({ shop: a }); app.save(); if (textLink(a)) { connect(); postTicket(a) } setTimeout(() => { if (isOpen(id)) { redraw(); settle() } }, 400) }, // saved before the messages app takes over the screen, redrawn after
    callit: () => update(send('call')), async copytext(b) { const x = now(), text = textMessage(x.ticket, { link: textLink(x.a) }); try { await navigator.clipboard.writeText(text) } catch { const n = panel.querySelector('.move .note'); n.closest('details').open = true; getSelection().selectAllChildren(n); b.textContent = 'Selected. Now copy it'; return } const a = send('copy'); if (textLink(a)) { connect(); postTicket(a) } app.tell('Copied'); update(a) },
    print: () => print(), sent: () => { update(W.markSent(agent())); connect() }, unsent: () => { fresh({}); update({ ...W.notSent(agent()), sheet: null, key: agent().key || (canLink() ? newKey() : '') }) }, // the line stays open: if it did go out, their answer still gets here
    senddemo: startDemo,
    rec: record, recstop: () => recording?.stop(), recplay: b => play(b, ui.rec?.clip || agent().noise?.clip), recdrop: () => update(W.addNoise(agent(), null)),
    recsend() { const clip = ui.rec?.clip, { a, move } = now(); if (!clip) return; if (move.do === 'answer') return answer({ k: 'noise', clip, re: move.msg.id }); fresh({}); update(W.addNoise(a, newMessage('driver', { k: 'noise', clip }))) },
    offer: b => answer(JSON.parse(b.dataset.msg)), skipask: () => answer({ k: 'skip', re: now().move.msg?.id }),
    term: b => { ui = { ...ui, term: b.dataset.id }; redraw(); if (app.phone()) scrollTo({ top: 0, behavior: 'smooth' }) },
    async calendar(b) { const { a, move, ticket } = now(); try { await app.api().downloads.save({ filename: 'car-appointment.ics', type: 'text/calendar', data: calendarFile(move.msg, a.pick, ticket.title) }); b.textContent = 'Saved. Open it to add it' } catch (e) { if (e?.code !== 'declined') b.textContent = "Couldn't save it here" } }
  }
  const take = (shop, how = W.pickShop) => { fresh({}); leave(); was = null; code = { for: '', text: '' }; update({ ...how(agent(), shop), key: shop && canLink() ? newKey() : '' }, {}, { top: true }) }

  const submit = f => {
    if (f.id === 'carform') { const text = f.elements.carsay.value.trim(), found = readCar(text); if (!found?.model) { fresh({ car: text, oops: text ? "I couldn't find a model in that. Try it like: 2014 Honda Civic" : 'Type what it is, or tap Not sure.' }); return redraw() } fresh({}); app.setCar(found); update(agent()) }
    else if (f.id === 'zipform') place(f.elements.zip.value.trim())
    else if (f.id === 'ownform') { const name = f.elements['own-name'].value.trim(), phone = f.elements['own-phone'].value.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, ''); if (!name || (phone && phone.length !== 10)) { fresh({ own: true, name, phone, oops: name ? 'A phone number is 10 numbers.' : 'What is the shop called?' }); return redraw() } take({ name: name.slice(0, 60), phone, street: '', city: '', miles: 0, own: true }) }
    else if (f.id === 'backform') { const text = f.elements.back.value.trim(); if (!text) return; f.reset(); const { move } = now(), d = app.danger(text); answer({ k: 'note', text, ...(move.msg ? { re: move.msg.id } : {}) }); if (d) app.raise(d) }
    else if (f.dataset.pad) { const v = f.querySelector('input').value; f.reset(); relay({ pad: f.dataset.pad, v }) }
  }
  desk.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if (b.dataset.pad) deskTap(press(b)); else if (b.dataset.play) play(b, agent().msgs.find(m => m.id === b.dataset.play)?.clip); else if ('jump' in b.dataset) toAnswers(desk) })
  desk.addEventListener('change', e => { if (e.target.dataset.pad) deskTap(press(e.target, e.target.value)) })
  desk.addEventListener('submit', e => { e.preventDefault(); const f = e.target, v = f.querySelector('input').value; f.reset(); deskTap({ pad: f.dataset.pad, v }) })
  flip.addEventListener('click', e => { const b = e.target.closest('[data-side]'); if (b) turn(b.dataset.side) })

  const showing = () => { const x = now(); if (!x) return null; if (ui.term) return { part: ui.term }; if (x.move.do === 'answer') return { part: forDriver(x.move.msg, x.c).part }; return { spot: x.a.facts.where } }
  return {
    acts, submit, showDesk, hush, padTap: el => relay(press(el)), padChange: el => relay(press(el, el.value)),
    async boot(cases) {
      const find = async () => { app.allow({ mail: SECURE && app.can().link !== false && await hasMailbox(document.baseURI) }); connect(); cases().filter(c => W.isListening(c.s.shop)).slice(0, LINES).forEach(c => listen(c.id, c.s.shop)); if (app.can().mail !== false) sendLeftovers(); settle() }
      await find(); addEventListener('online', () => { if (app.can().mail === null) find() }) // opened with no signal, so it couldn't tell
    },
    who: el => { const a = agent(); app.set({ shop: { ...a, facts: { ...a.facts, [el.dataset.who]: el.value.trim() } } }); ui = { ...ui, who: true }; app.save(); redraw(); settle() },
    view() {
      const x = now(); if (!x) return emptyView()
      const at = [x.move.do, x.move.q, x.move.msg?.id].join(), still = at === step; step = at // a redraw of the same step doesn't fade in again
      const html = driverView({ ...x, ui, was, still, unsent: unsent(x.a), full: !!lines.get(x.a.key)?.full, can: app.can(), link: textLink(x.a), tell: W.toTell(x.a) }); was = new Set(linesOn(x.ticket)); return html
    },
    connect, enter() { if (app.state().shop) { app.set({ shop: W.looked(agent()) }); app.save() } connect(); settle() },
    // The car flies to whatever the two of them are talking about.
    aim(car) {
      const x = now(), s = showing(); if (!x) { car.setMood(0); return car.reset() }
      car.setMood(x.c.sev); const at = WHEELS.includes(x.a.facts.where) ? x.a.facts.where : undefined
      if (s.part) return car.focus(s.part, PARTS[s.part][0], at)
      if (!s.spot) return car.reset()
      car.focus(SPOT_PART[s.spot] || (x.c.problem === 'brakes' ? 'pads' : 'tire'), W.spotName(s.spot), at)
    },
    needsCar: () => { const x = now(); return !!x && !!(ui.term || (x.move.do === 'answer' && forDriver(x.move.msg, x.c).part)) },
    room: () => document.body.classList.contains('both') && !app.phone() ? innerWidth - desk.getBoundingClientRect().left : 0
  }
}
