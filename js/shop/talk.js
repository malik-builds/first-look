// The conversation between a driver and a shop: what each side may say, how it reads to the other side, and the
// safety rules that sit in the middle. A shop can make things more careful. It can never make them less careful.
import { CHECKS, PROBLEMS } from '../know.js'
import { checkFor, guard } from '../engine.js'
import { CHECKED, FACTS, LOOKABLE, asksIn, explain, isStuck } from './lingo.js'
import { isGetOut } from '../words.js'
import { isClip } from './clip.js'

const MAX_NOTE = 300, MAX_COST = 999, has = (o, k) => typeof k === 'string' && Object.hasOwn(o, k)
const text = x => typeof x === 'string' ? x.replace(/[\u0000-\u001f\u007f\u202a-\u202e\u2066-\u2069]+/g, ' ').trim().slice(0, MAX_NOTE) : ''
const dateOf = day => { const m = /^(\d{4})-(\d\d)-(\d\d)$/.exec(day); if (!m) return null; const d = new Date(+m[1], +m[2] - 1, +m[3]); return d.getMonth() === +m[2] - 1 && d.getDate() === +m[3] ? d : null }
const check = m => LOOKABLE.includes(m.check) && { check: m.check }
const note = m => text(m.text) && { text: text(m.text) }

// Who may say what. Each one returns a clean copy, or nothing.
const SAYS = {
  shop: {
    yes: m => dateOf(m.day) && { day: m.day, time: /^([01]\d|2[0-3]):[0-5]\d$/.test(m.time) ? m.time : '' }, tow: () => ({}), hear: () => ({}), look: check, ask: m => has(FACTS, m.q) && { q: m.q }, note,
    cost: m => Number.isInteger(m.look) && m.look >= 0 && m.look <= MAX_COST && { look: m.look }, no: () => ({})
  },
  driver: {
    ticket: m => m.ticket && typeof m.ticket === 'object' && { ticket: m.ticket }, saw: m => check(m) && ['ok', 'bad'].includes(m.r) && { check: m.check, r: m.r }, say: m => has(FACTS, m.q) && has(FACTS[m.q].o, m.a) && { q: m.q, a: m.a },
    cant: m => ({ ...(check(m) || {}), why: m.why === 'ev' ? 'ev' : 'unsafe' }), noise: m => ({ clip: isClip(m.clip) ? m.clip : '' }), skip: () => ({}), coming: () => ({}), note, bye: () => ({})
  }
}
const newId = () => [...crypto.getRandomValues(new Uint8Array(6))].map(b => b.toString(36).padStart(2, '0')).join('')
export const newMessage = (from, body, at = Date.now()) => ({ ...body, id: newId(), at, from })
export const readMessage = raw => {
  if (!raw || typeof raw !== 'object' || !has(SAYS, raw.from) || !has(SAYS[raw.from], raw.k)) return null
  const body = SAYS[raw.from][raw.k](raw)
  return body ? { k: raw.k, from: raw.from, id: text(raw.id).slice(0, 24) || newId(), at: Number.isFinite(raw.at) ? raw.at : 0, ...(typeof raw.re === 'string' ? { re: raw.re.slice(0, 24) } : {}), ...body } : null
}

// A note can hold more than one question. These are the ones the driver hasn't answered yet. "Not sure" or a reply in
// their own words settles all of it.
export const stillAsked = (m, msgs) => {
  const back = msgs.filter(x => x.from === 'driver' && x.re === m.id), told = new Set(back.map(x => x.check || x.q))
  return back.some(x => ['skip', 'note'].includes(x.k)) ? [] : asksIn(m.text).filter(id => !told.has(id))
}
const answered = (m, msgs) => m.k === 'note' ? !stillAsked(m, msgs).length : msgs.some(x => x.from === 'driver' && x.re === m.id)
export const waiting = msgs => msgs.filter(m => m.from === 'shop' && ['look', 'ask', 'yes', 'note', 'hear'].includes(m.k) && !answered(m, msgs))

const RED = m => m.k === 'tow' || (m.k === 'say' && ((m.q === 'light' && ['red', 'flash'].includes(m.a)) || (m.q === 'drive' && m.a === 'no')))
export const levelNow = (sev, msgs) => Math.max(sev, ...msgs.map(m => RED(m) ? 2 : m.k === 'saw' && m.r === 'bad' ? CHECKS[m.check].badSev || 0 : 0))

const whole = n => new Date(2000, 0, 1, ...n.split(':').map(Number)).toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' }).replace(/\u202f/g, ' ')
export const whenText = ({ day, time }) => `${dateOf(day).toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })}${time ? ` at ${whole(time)}` : ''}`

const NO_DRIVE = "Whatever they say, don't drive it there. Have it towed.", CANT_DRIVE = "It can't drive there like this. If it still won't go that day, have it towed. Call your insurance first, many plans cover it.", DRIVE_BY_SEV = ['yes', 'slow', 'no']
const offer = (label, msg, known = false) => ({ label, msg, ...(known ? { known } : {}) })
const isSafe = (id, danger) => !danger || guard([id], danger.id).includes(id)
const EV_PARTS = id => CHECKS[id].gas === true

// What the driver can tap to answer one request. Something already known is offered first, so nothing gets asked twice.
export const offersFor = (id, re, ctx) => {
  if (id === 'miles') return ctx.car?.miles ? { offers: [offer(`${Number(String(ctx.car.miles).replace(/\D/g, '')).toLocaleString('en-US')} miles`, { k: 'note', text: `${ctx.car.miles} miles on it`, re }, true)] } : { offers: [], write: 'How many miles are on it?' }
  if (has(FACTS, id)) {
    const least = id !== 'drive' ? 0 : isStuck(ctx) ? 2 : ctx.sev, order = Object.entries(FACTS[id].o).filter(([a]) => id !== 'drive' || DRIVE_BY_SEV.indexOf(a) >= least), told = ctx.facts?.[id], known = order.some(([a]) => a === told) ? told : '' // never better than the plan, and only "what you told me" if they did
    return { offers: [...(known ? [offer(FACTS[id].o[known][0], { k: 'say', q: id, a: known, re }, true)] : []), ...order.filter(([a]) => a !== known).map(([a, [label]]) => offer(label, { k: 'say', q: id, a, re }))] }
  }
  const c = checkFor(id, ctx.power)
  if (ctx.power === 'ev' && EV_PARTS(id)) return { check: id, offers: [offer("Tell them it's electric", { k: 'cant', check: id, why: 'ev', re })], note: "Your car is electric, so it doesn't have one." }
  if (!isSafe(id, ctx.danger)) return { check: id, unsafe: true, offers: [offer("Tell them it isn't safe right now", { k: 'cant', check: id, why: 'unsafe', re })], note: "Not right now. With what your car is doing, that isn't safe to look at." }
  const known = ctx.results?.[id], one = r => offer(r === 'ok' ? c.good : c.bad, { k: 'saw', check: id, r, re }, r === known)
  return { check: id, part: c.part, offers: known ? [one(known), one(known === 'ok' ? 'bad' : 'ok')] : [one('ok'), one('bad')] }
}

// A recording helps, but never enough to drive or start a car that should sit.
const hearing = (re, ctx) => {
  const no = offer("Tell them it isn't safe right now", { k: 'cant', why: 'unsafe', re })
  if (isGetOut(ctx.danger)) return { body: "Not right now. With what your car is doing, stay away from it.", offers: [no] }
  if (ctx.sev === 2) return { body: "Don't drive it or start it just to get the noise. If it makes the noise as it sits, record that.", offers: [no], record: true }
  return { body: "Noises love to stop at the shop. Four seconds is enough. Do it parked, or have a passenger hold the phone.", offers: [offer("It won't do it right now", { k: 'note', text: "It isn't making the noise right now.", re })], record: true }
}

// How a shop's message reads to someone who knows nothing about cars.
export const forDriver = (m, ctx) => {
  const red = ctx.sev === 2
  if (m.k === 'yes') return { title: `They can see it ${whenText(m)}`, body: red ? NO_DRIVE : isStuck(ctx) ? CANT_DRIVE : 'Show up with your phone. Everything you found is already with them.', offers: [offer("I'll be there", { k: 'coming', re: m.id })], good: true }
  if (m.k === 'tow') return { title: "They don't want you to drive it", body: 'Get it towed to them. Call your insurance first, many plans cover a tow.', offers: [], bad: true }
  if (m.k === 'cost') return { title: m.look ? `$${m.look} to look at it` : 'Free to look at it', body: m.look ? 'That is their price to find the problem, not to fix it. Ask if it comes off the repair.' : 'Finding the problem is free. Fixing it is a separate price, so ask for that in writing.', offers: [] }
  if (m.k === 'no') return { title: "They can't take it", body: 'That happens. The next place is ready.', offers: [] }
  if (m.k === 'note') return { title: 'They wrote', words: explain(m.text), asks: asksIn(m.text), body: red ? "Until it's looked at, don't drive it, even if it seems fine." : '', offers: [] }
  if (m.k === 'hear') return { title: 'They want to hear it', ...hearing(m.id, ctx) }
  if (m.k === 'ask') return { title: 'They asked', body: FACTS[m.q].ask, ...offersFor(m.q, m.id, ctx) }
  return { title: 'They want you to look at something', body: checkFor(m.check, ctx.power).t, ...offersFor(m.check, m.id, ctx) }
}

const TO_SHOP = {
  saw: m => CHECKED[m.check][m.r], say: m => FACTS[m.q].o[m.a][1], skip: () => "The driver is not sure.", coming: () => 'The driver confirmed. See you then.', note: m => m.text, bye: () => 'The driver went with another shop. Thanks for answering.', ticket: () => 'New write-up',
  noise: () => 'Recorded the noise.',
  cant: m => m.why === 'ev' ? "It's an electric car, so it doesn't have one." : m.check ? 'Not safe for the driver to check right now.' : 'Not safe to record it right now.'
}
export const forShop = m => TO_SHOP[m.k](m)
const FROM_SHOP = { yes: m => `Bring it in ${whenText(m)}`, tow: () => "Don't drive it, tow it in", hear: () => 'Asked to hear it', look: m => `Asked for a look: ${CHECKS[m.check].t.toLowerCase()}`, ask: m => FACTS[m.q].ask, note: m => m.text, cost: m => m.look ? `$${m.look} to look at it` : 'Free to look at it', no: () => "Can't take this one" }
export const shopSaid = m => FROM_SHOP[m.k](m)

// What is worth asking this driver to look at: the checks that fit the problem, minus what they did and what isn't safe.
export const worthAsking = t => {
  const done = new Set(t.saw.map(x => x.id)), fit = has(PROBLEMS, t.problem) ? PROBLEMS[t.problem].s.map(s => s.split('?')[0]) : []
  return [...new Set([...fit, ...LOOKABLE])].filter(id => LOOKABLE.includes(id) && !done.has(id) && isSafe(id, t.danger ? { id: t.danger } : null) && !(t.car?.power === 'ev' && EV_PARTS(id)))
}

// From the FTC's auto repair basics.
export const BEFORE_YES = ['Ask for a written estimate before any work starts.', 'Ask them to call you before they go over it.', 'Ask to see the problem, and to keep the old parts.', "You can always say you'll think about it."]

const ics = s => String(s || '').replace(/[\r\n]+/g, ' ').replace(/([\\;,])/g, '\\$1')
export const calendarFile = ({ day, time }, shop, title) => {
  const d = day.replace(/-/g, ''), t = time ? `T${time.replace(':', '')}00` : ''
  return ['BEGIN:VCALENDAR', 'VERSION:2.0', 'PRODID:-//First Look//EN', 'BEGIN:VEVENT', `UID:${d}${t}-first-look`, `DTSTAMP:${new Date().toISOString().replace(/[-:]|\.\d+/g, '')}`, time ? `DTSTART:${d}${t}` : `DTSTART;VALUE=DATE:${d}`, ...(time ? ['DURATION:PT30M'] : []),
    `SUMMARY:${ics(`Car to ${shop.name}`)}`, `LOCATION:${ics([shop.street, shop.city].filter(Boolean).join(', '))}`, `DESCRIPTION:${ics(`${title}. ${BEFORE_YES.join(' ')}`)}`, 'END:VEVENT', 'END:VCALENDAR'].join('\r\n')
}
