// What the driver sees while the agent works. Pure: state in, HTML out. One thing to do at a time.
import { E } from '../html.js'
import { checkFor } from '../engine.js'
import { picture } from '../art.js'
import { SPOTS, FACTS } from './lingo.js'
import { phoneText } from './find.js'
import { textMessage, smsLink, callScript } from './ticket.js'
import { forDriver, forShop, shopSaid, offersFor, stillAsked, whenText, BEFORE_YES } from './talk.js'
import { isGetOut } from '../words.js'
import { trail, careful } from './writer.js'
import { sheet, topView } from './sheet.js'
import { pad } from './pad.js'

const far = n => n == null ? '' : `${n < 10 ? n.toFixed(1) : Math.round(n)} mi` // not kept between visits
const mi = s => s.miles == null ? '' : `<span class="mi">${far(s.miles)}</span>`
const placeOf = s => [s.street, s.city].filter(Boolean).join(', ')
const callLink = (s, label = `Call ${phoneText(s.phone)}`, cls = 'btn') => `<a class="${cls}" href="tel:+1${E(s.phone)}">${E(label)}</a>`
const oops = ui => ui.oops ? `<p class="oops" role="alert">${E(ui.oops)}</p>` : ''
const DEMO = `<div class="demo"><p><b>Just trying it out?</b><br>Send it to a demo shop, then answer as the mechanic.</p><button data-act="demo">Try both sides</button></div>`

// ---- before it goes out
const car = ({ ui }) => `<form class="ask zip" id="carform"><label class="sr" for="carsay">What car is it?</label><input id="carsay" maxlength="80" autocomplete="off" placeholder="2014 Civic, 98k miles" value="${E(ui.car)}"><div class="row"><button class="dark">That's it</button></div></form>${oops(ui)}<div class="row"><button class="quiet" data-act="skipfact" data-q="car">Not sure</button></div>`
const ask = ({ move: { q } }) => `<h2>${E(FACTS[q].ask)}</h2>${q === 'where'
  ? `<div class="where">${topView('all')}${Object.entries(SPOTS).map(([k, [label]]) => `<button class="w-${k}" data-act="fact" data-q="where" data-a="${k}">${label}</button>`).join('')}</div>`
  : `<div class="chips all">${Object.entries(FACTS[q].o).map(([k, [label]]) => `<button data-act="fact" data-q="${q}" data-a="${k}">${label}</button>`).join('')}</div>`}<div class="row"><button class="quiet" data-act="skipfact" data-q="${q}">Not sure</button></div>`

const ownShop = ui => `<form id="ownform" class="form"><label class="full" for="own-name">Shop name<input id="own-name" maxlength="60" autocomplete="off" value="${E(ui.name)}" placeholder="The one your aunt uses"></label><label class="full" for="own-phone">Their phone number<input id="own-phone" type="tel" maxlength="20" autocomplete="off" value="${E(ui.phone)}" placeholder="614 555 0142"></label><div class="row full"><button class="dark">Use this shop</button><button type="button" class="quiet" data-act="own">Look one up instead</button></div></form>${oops(ui)}`
const place = ({ ui, can }) => ui.own ? ownShop(ui) : `<form class="ask zip" id="zipform"><label class="sr" for="zip">ZIP code</label><input id="zip" inputmode="numeric" maxlength="10" autocomplete="postal-code" placeholder="ZIP code" value="${E(ui.zip)}"><div class="row"><button class="dark">Find shops</button></div></form>${oops(ui)}
<div class="row">${can.where === false ? '' : '<button data-act="locate">Use my location</button>'}<button data-act="own">I have a shop already</button></div>${DEMO}`
const find = () => '<div class="road"></div>'

const row = (s, i) => `<li><button data-act="pickshop" data-i="${i}">${mi(s)}<span><b>${E(s.name)}</b><span class="small">${E(s.why)}<br>${E(placeOf(s))}</span></span></button></li>`
const tows = list => list?.length ? `<section class="stack"><h3>Tow trucks near you</h3><p class="small">Call your insurance first. Many plans cover a tow.</p><ul class="places tow">${list.map(s => `<li>${mi(s)}<b>${E(s.name)}</b>${callLink(s, 'Call')}</li>`).join('')}</ul></section>` : ''
const pick = ({ a, c, move }) => `<ol class="places">${move.shops.map(row).join('')}</ol>
<p class="small">This list has no reviews or hours, and a place can close or move. Call before you go. Places from Overture Maps.</p>
${a.found.dealer ? `<div class="found"><p><b>There are recalls on file for this model.</b> A dealer fixes recalls free. The closest is ${E([a.found.dealer.name, far(a.found.dealer.miles)].filter(Boolean).join(', '))}.</p><div class="row">${callLink(a.found.dealer)}</div></div>` : ''}${tows(a.found.tows)}
<div class="row"><button data-act="replace">Try another ZIP</button><button data-act="own">I have a shop already</button></div>${DEMO}`

const review = ({ a, c, ticket, link, ui }) => {
  const s = a.pick, noisy = (link || s.demo) && forDriver({ k: 'hear', id: '' }, c), text = textMessage(ticket, { link }), who = a.facts
  const send = s.demo ? '<button class="dark wide-btn" data-act="senddemo">Send it to the demo shop</button>'
    : `<div class="ways"><a class="btn dark" data-act="textit" href="${E(smsLink(s.phone, text))}">Text it</a>${s.phone ? '<button data-act="callit">Call and read it</button>' : ''}<button data-act="copytext">Copy it</button><button data-act="print">Print it</button></div><p class="small">${s.phone ? `${E(phoneText(s.phone))}. Some shops only have a landline, so if a text gets no answer, call.` : 'Pick who to send it to in your messages app.'}</p>
<details><summary>Read the text word for word</summary><p class="note">${E(text)}</p></details>`
  const noise = !noisy?.record ? '' : a.noise ? '<div class="found"><p><b>The noise goes with it.</b></p><div class="row"><button data-act="recplay">Play it back</button><button class="quiet" data-act="recdrop">Leave it off</button></div></div>' : `<details ${ui.rec ? 'open' : ''}><summary>Add the noise</summary><p class="small">${E(noisy.body)}</p>${recorder(ui.rec, 'Add it')}</details>`
  return `${send}${noise}<details ${ui.who ? 'open' : ''}><summary>Add your name or number</summary><p class="small">Only if you want it on there. You can leave it off.</p><div class="form"><label for="f-name">First name<input id="f-name" data-who="name" maxlength="40" autocomplete="given-name" value="${E(who.name)}"></label><label for="f-phone">Phone<input id="f-phone" data-who="phone" type="tel" maxlength="20" autocomplete="tel" value="${E(who.phone)}"></label></div></details>`
}
const check = ({ a, ticket, ui, unsent }) => a.how === 'call'
  ? `${callLink(a.pick, undefined, 'btn dark wide-btn')}<ol class="script">${callScript(ticket).map(x => `<li>${x.when ? `<b>${E(x.when)}</b>` : ''}<p>${E(x.say)}</p></li>`).join('')}</ol><h3>What did they say?</h3>${pad(ui, { who: 'driver' })}<div class="row"><button class="quiet" data-act="unsent">Nobody picked up</button></div>`
  : `<div class="row"><button class="dark" data-act="sent">Yes, I sent it</button><button data-act="unsent">No, go back</button></div>${unsent ? '<p class="small">No signal. Their link fills in by itself when you have some.</p>' : ''}`

// ---- after it goes out
const ago = ms => { const m = Math.floor(ms / 60000); return m < 1 ? 'just now' : m < 60 ? `${m} min ago` : m < 1440 ? `${Math.floor(m / 60)} hr ago` : `${Math.floor(m / 1440)} days ago` }
// The last thing they said, when it doesn't ask for anything.
const news = (a, c) => { const m = a.msgs.at(-1); if (m?.from !== 'shop') return ''; const r = forDriver(m, c); return `<h2>${E(r.title)}</h2>${r.words ? plain(r.words) : ''}${r.body ? `<p>${E(r.body)}</p>` : ''}` }
// Ways to keep talking, on every screen after it went out: pass along a phone call, or write to them if they have the link.
const keepTalking = ({ a, ui }) => `${a.pick.demo ? '' : `<details ${ui.open || ui.relay ? 'open' : ''}><summary>They called or texted me back</summary><p class="small">Tell me what they said and I'll put it in plain words.</p>${pad(ui, { who: 'driver' })}</details>`}${a.pick.demo || a.key ? writeBack('Write to them') : ''}`
const wait = ({ a, c, ui, tell, now = Date.now(), unsent }) => `${news(a, c)}${sayBack(a, tell)}<p class="small">${unsent ? 'No signal. It will go out by itself when you have some.' : `${a.how === 'call' ? 'Called' : 'Sent'} ${ago(now - a.sent)}.`}</p>${keepTalking({ a, ui })}`

const offerBtn = (o, body = '', cls = '') => `<button class="${cls}" data-act="offer" data-msg="${E(JSON.stringify(o.msg))}">${body}<span>${E(o.label)}${o.known ? '<small>What you told me</small>' : ''}</span></button>`
const choices = r => {
  if (!r.check) return `<div class="chips all">${r.offers.map(o => offerBtn(o)).join('')}</div>${r.write ? writeBack(r.write) : ''}`
  if (r.offers.length < 2) return `<p>${E(r.note)}</p><div class="row">${r.offers.map(o => offerBtn(o, '', 'dark')).join('')}</div>`
  const { art, look } = checkFor(r.check), pic = art?.length > 2
  return `<p>${E(look)}</p><div class="pick">${['ok', 'bad'].map(k => { const o = r.offers.find(x => x.msg.r === k); return offerBtn(o, pic ? picture(art[0], art[k === 'ok' ? 1 : 2], '') : '', `${k === 'ok' ? 'g' : 'b'}${o.known ? ' sel' : ''}`) }).join('')}</div>`
}
// Recording the noise: tap, a few seconds, play it back, and only then send it.
const recorder = (rec = {}, go = 'Send it') => rec.state === 'on' ? `<div class="rec"><canvas id="scope" aria-hidden="true"></canvas><p class="cue">Recording. Hold your phone near the noise.</p><div class="row"><button class="dark" data-act="recstop">Stop</button></div></div>`
  : rec.clip ? `<div class="rec"><p>Got it. Play it first. If it caught your voice, record it again.</p><div class="row"><button data-act="recplay">Play it back</button><button class="dark" data-act="recsend">${go}</button><button class="quiet" data-act="rec">Record again</button></div></div>`
    : `<div class="rec">${rec.say ? `<p class="oops" role="alert">${E(rec.say)}</p>` : ''}<div class="row"><button class="dark" data-act="rec">Record the noise</button></div><p class="small">It records for 8 seconds and keeps the loudest 4. Once it's sent, your phone forgets it.</p></div>`
const writeBack = hint => `<form id="backform" class="say"><label class="sr" for="back">Write back</label><input id="back" maxlength="300" autocomplete="off" placeholder="${E(hint)}"><button>Send</button></form>`
const plain = words => `<blockquote>“${words.map(w => w.means ? `<mark>${E(w.t)}</mark>` : E(w.t)).join('')}”</blockquote>${words.some(w => w.means) ? `<dl class="terms">${words.filter(w => w.means).map(w => `<div><dt>${E(w.t)}</dt><dd>${E(w.means)}</dd>${w.part ? `<button data-act="term" data-id="${w.part}" aria-label="Show me ${E(w.t)} on the car">Show me</button>` : ''}</div>`).join('')}</dl>` : ''}`
const answer = ({ a, c, ui, move: { msg } }) => {
  const r = forDriver(msg, c), open = msg.k === 'note' ? stillAsked(msg, a.msgs) : []
  const parts = msg.k === 'note' ? open.map(id => { const q = offersFor(id, msg.id, c); return `<div class="stack"><h3>${E(id === 'miles' ? 'How many miles are on it?' : FACTS[id]?.ask || checkFor(id, c.power).t)}</h3>${choices(q)}</div>` }).join('') : r.good ? `<div class="row">${r.offers.map(o => offerBtn(o, '', 'dark')).join('')}</div>` : choices(r)
  if (msg.k === 'hear') return `<h2>${E(r.title)}</h2><p>${E(r.body)}</p>${r.record ? recorder(ui.rec) : ''}<div class="row">${r.offers.map(o => offerBtn(o)).join('')}</div>`
  return `<h2>${E(r.title)}</h2>${r.words ? plain(r.words) : ''}${r.body ? `<p>${E(r.body)}</p>` : ''}${parts}${msg.k === 'yes' ? writeBack("That time doesn't work? Say so") : `<div class="row"><button class="quiet" data-act="skipask">Not sure</button></div>${open.length && open[0] !== 'miles' ? writeBack('Or write back in your own words') : ''}`}`
}
const next = ({ move: { shop } }) => shop ? `<div class="row"><button class="dark" data-act="nextshop">Write to ${E(shop.name)}</button><button data-act="relist">See the list again</button></div>` : '<div class="row"><button class="dark" data-act="replace">Try another ZIP</button><button data-act="own">I have a shop already</button></div>'
const before = `<section class="stack"><h3>Before you say yes to any work</h3><ul class="ticks">${BEFORE_YES.map(x => `<li>${E(x)}</li>`).join('')}</ul></section>`
const booked = ({ a, c, ui, move: { msg, tow, stuck } }) => `${news(a, c)}<h2>${E(whenText(msg))}</h2><p>${tow ? 'Have it towed. ' : stuck ? "If it still won't go that day, have it towed. " : ''}${a.pick.demo ? 'This one was only practice.' : E(placeOf(a.pick))}</p><div class="row"><button class="dark" data-act="calendar">Add to my calendar</button>${a.pick.street ? `<a class="btn" target="_blank" rel="noopener" href="https://www.google.com/maps/dir/?api=1&#38;destination=${encodeURIComponent(`${a.pick.name}, ${placeOf(a.pick)}`)}">Directions</a>` : ''}${a.pick.phone ? callLink(a.pick) : ''}</div>${tow || stuck ? tows(a.found?.tows) : ''}${before}${keepTalking({ a, ui })}`
const tow = ({ a, ui }) => `<p>Call your insurance first. Many plans cover a tow. Tell the driver where it goes: <b>${E(a.pick.name)}</b>${placeOf(a.pick) ? `, ${E(placeOf(a.pick))}` : ''}.</p>${tows(a.found?.tows)}${before}${keepTalking({ a, ui })}`

// No link between them, so the answer has to be said or texted back.
const sayBack = (a, tell) => tell ? `<div class="found"><h3>Tell them this</h3><p>${E(tell)}</p>${a.pick.phone ? `<div class="row"><a class="btn dark" href="${E(smsLink(a.pick.phone, tell))}">Text it back</a>${callLink(a.pick, 'Call')}</div>` : ''}</div>` : ''
export const emptyView = () => `<div class="stack"><h1>Get it to a mechanic</h1><p>First tell me what your car is doing. Then I write it up in shop words, find a place that fits, and carry the answers back and forth.</p></div><div class="row"><a class="btn dark" href="#home">Tell me what it's doing</a></div>`

const MOVES = { car, ask, place, find, pick, review, check, wait, answer, next, booked, tow }
const thread = a => a.msgs.length ? `<section class="stack"><h3>So far</h3><ul class="thread">${a.msgs.map(m => `<li class="${m.from}"><b>${m.from === 'shop' ? E(a.pick.name) : 'You'}</b><span>${E(m.from === 'shop' ? shopSaid(m) : forShop(m))}</span></li>`).join('')}</ul></section>` : ''
const says = ({ move, ui }) => move.do === 'place' && ui.own ? 'Who should get it? A name and a number is enough.' : move.say
const AGENT = '<svg viewBox="0 0 40 40" aria-hidden="true"><rect x="7" y="7" width="26" height="26" rx="4" transform="rotate(45 20 20)" fill="#ffd21f"/><path d="M12 16h16M12 21h16M12 26h9" stroke="#17181a" stroke-width="2.800" stroke-linecap="round"/></svg>'

const FULL = '<p class="oops" role="alert">Your last message didn\'t get through. Their page is full, so call them instead.</p>'
const halt = c => isGetOut(c.danger) ? `<p class="halt"><b>Get out first.</b> ${E(c.danger.text)}</p>` : c.sev === 2 ? "<p class=\"halt\"><b>Don't drive it.</b> Have it towed, even if it seems fine.</p>" : ''
export const driverView = given => {
  const c = careful(given.a, given.c), x = { ...given, c }, { a, move, ticket, was, still } = x, sent = a.sent > 0
  return `<div class="stack tight"><p class="kick">A service writer that works for you, not the shop.</p><h1>${sent ? E(a.pick.name) : 'Get it to a mechanic'}</h1></div>
${halt(c)}
<div class="agent" aria-live="polite">${AGENT}<p>${E(says(x))}</p></div>
<section class="move${still ? '' : ' in'}" data-step="${move.do}">${x.full ? FULL : ''}${MOVES[move.do](x)}</section>
${sent ? `${thread(a)}<details><summary>What you sent</summary>${sheet(ticket)}</details>` : `<section class="stack"><h3>${a.pick ? 'What they get' : "What they'll get, so far"}</h3>${sheet(ticket, { was })}</section>`}
<details class="did"><summary>What I've done so far</summary><ol class="log">${trail(a, c).map(l => `<li>${E(l.t)}</li>`).join('')}</ol></details>
<div class="row">${!a.pick || move.do === 'next' ? '' : sent ? '<button data-act="another">Try another place</button>' : '<button data-act="relist">Pick a different shop</button>'}<button class="quiet" data-act="toplan">Back to my plan</button></div>`
}
