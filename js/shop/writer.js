// The agent. At a repair shop, a service writer turns what you say into what the mechanic needs and carries
// questions back and forth. This one works for the driver.
//
// It looks at where things stand and picks the next move. It finds places, writes, translates and lines up the next
// shop by itself. Anything that leaves the phone is a tap by the driver, so "send" isn't on its list of moves.
import { isGetOut } from '../words.js'
import { SPOTS, FACTS, alreadyKnown, factsFor, isStuck } from './lingo.js'
import { needFor } from './find.js'
import { readMessage, waiting, levelNow, whenText, forShop } from './talk.js'

export const ACTIONS = ['car', 'ask', 'place', 'find', 'pick', 'review', 'check', 'wait', 'answer', 'next', 'booked', 'tow']
const MAX_MAIL = 60
export const NEW = Object.freeze({ facts: {}, skipped: [], at: null, found: null, pick: null, how: '', sent: 0, key: '', msgs: [], tried: [], level: 0 })

// How serious it is by now: the plan, everything said to this shop, every shop before it, and any red light the driver
// told it about. It only ever goes up.
export const levelOf = (a, sev = 0) => Math.max(sev, a.level || 0, levelNow(0, a.msgs), levelNow(0, Object.entries(a.facts).map(([q, v]) => ({ k: 'say', q, a: v }))))
export const careful = (a, c) => ({ ...c, sev: levelOf(a, c.sev) })

// ---- what can change. Each one returns a new state.
export const answerFact = (a, q, v) => ({ ...a, facts: { ...a.facts, [q]: v }, skipped: a.skipped.filter(x => x !== q) })
export const skipFact = (a, q) => ({ ...a, skipped: [...new Set([...a.skipped, q])] })
export const setPlace = (a, at) => ({ ...a, at, found: null })
export const setFound = (a, found) => ({ ...a, found })
export const pickShop = (a, shop) => ({ ...a, pick: shop, how: '', sent: 0, key: '', msgs: [], sheet: null, level: levelOf(a) }) // a new shop is a new conversation, but not a safer car
export const handOver = (a, how, key = a.key) => ({ ...a, how, key })
export const notSent = a => ({ ...a, how: '' })
export const addNoise = (a, message) => ({ ...a, noise: message }) // waits with the write-up and goes out with it
export const markSent = (a, at = Date.now()) => ({ ...a, sent: at, noise: null, msgs: a.noise ? [...a.msgs, a.noise] : a.msgs })
export const receive = (a, m) => !a.sent || !m || a.msgs.some(x => x.id === m.id) ? a : { ...a, level: levelNow(a.level || 0, [m]), msgs: [...a.msgs, m].slice(-MAX_MAIL), ...(m.k === 'say' ? { facts: { ...a.facts, [m.q]: m.a } } : {}) } // told one shop, so the next one gets it too
// Whose conversation this is. An answer only counts for the shop it came from, even if another tab has moved on since.
export const whose = a => a?.pick ? `${a.pick.name} ${a.pick.phone}` : ''
// The shop was handed a link to its page, so there is a mailbox somewhere, whatever answers right now.
export const handedOut = a => !!a.key && !!a.pick && !a.pick.demo && (a.sent > 0 || a.how !== '')
export const moveOn = (a, shop) => pickShop({ ...a, tried: [...a.tried, a.pick?.phone || a.pick?.name].filter(Boolean) }, shop)
// Once it went out, the shop that has it is done with. One you only looked at stays on the list.
export const backToList = a => a.sent ? moveOn(a, null) : pickShop(a, null)
export const startOver = a => setPlace(backToList(a), null)
const isText = x => typeof x === 'string'
export const isAgent = a => !!a && typeof a === 'object' && Array.isArray(a.msgs) && a.msgs.every(readMessage) && Array.isArray(a.skipped) && Array.isArray(a.tried) && !!a.facts && typeof a.facts === 'object' && (a.pick === null || isText(a.pick?.name)) && (a.found === null || a.found.failed === true || Array.isArray(a.found.shops)) && isText(a.how) && isText(a.key) && (a.level === undefined || [0, 1, 2].includes(a.level))

const miles = n => n < 0.95 ? 'under a mile' : `${n < 10 ? n.toFixed(1) : Math.round(n)} miles`
const unasked = (a, c) => isGetOut(c.danger) ? [] : factsFor(c.problem, c.answers).filter(q => !(q in a.facts) && !a.skipped.includes(q))
const noCar = (a, c) => !(c.car?.make && c.car?.model) && !a.skipped.includes('car') && !isGetOut(c.danger)
const untried = a => (a.found?.shops || []).filter(s => !a.tried.includes(s.phone) && s.phone !== a.pick?.phone)
const PLACE = { '': "Where should I look? A ZIP code is enough. It stays on your phone.", none: "I couldn't find a place near there. Try another ZIP, or add a shop you know.", failed: "I couldn't open the shop list. Check your signal and try again, or add a shop you know.", out: 'That was the last one on my list. Try another ZIP, or add a shop you know.' }

// ---- the next move
export const decide = (a, c) => {
  if (!a.sent) {
    if (!a.pick && noCar(a, c)) return { do: 'car', say: 'First thing any shop asks: what car is it?' }
    const left = unasked(a, c)
    if (left.length && !a.pick) return { do: 'ask', q: left[0], left: left.length, say: left.length === 1 ? 'Last one. Shops always ask this.' : 'Shops always ask this. One tap.' }
    if (a.pick) return a.how ? { do: 'check', say: a.how === 'call' ? "Read them this. When you hang up, tell me what they said." : 'Did it go out?' } : { do: 'review', say: `Here's what ${a.pick.name} will get. Read it first. Nothing goes out until you send it.` }
    const why = !a.at && !a.found ? '' : a.found?.failed ? 'failed' : a.found && !a.found.shops.length ? 'none' : a.found && !untried(a).length ? 'out' : null
    if (why !== null) return { do: 'place', why, say: PLACE[why] }
    if (!a.found) return { do: 'find', say: 'Looking for places that fit...' }
    return { do: 'pick', shops: untried(a), say: `Look for ${needFor(c).say}. These are the closest that fit.` }
  }
  const latest = a.msgs.filter(m => m.from === 'shop').at(-1), booked = a.msgs.findLast(m => m.from === 'shop' && m.k === 'yes' && a.msgs.some(x => x.k === 'coming' && x.re === m.id))
  if (latest?.k === 'no') { const shop = untried(a)[0] || null; return { do: 'next', shop, say: shop ? `They can't take it. ${shop.name} is next${shop.miles == null ? '' : `, ${miles(shop.miles)} away`}.` : "They can't take it, and that was the last one on my list. Try another ZIP." } }
  const open = waiting(a.msgs)[0]
  if (open) return { do: 'answer', msg: open, say: open.k === 'yes' ? 'Good news.' : 'They need one thing from you.' }
  if (booked) return { do: 'booked', msg: booked, tow: levelOf(a, c.sev) === 2, stuck: isStuck(c), say: `You're set for ${whenText(booked)}.` }
  if (latest?.k === 'tow') return { do: 'tow', say: 'They want it towed in, not driven.' }
  if (a.msgs.at(-1)?.from === 'shop') return { do: 'wait', say: 'They got back to you. Nothing you need to do yet.' }
  return { do: 'wait', say: a.pick.demo ? "I'll put their answer here." : a.key ? "I'll put their answer here if they use the link. If they call or text back, tell me what they said." : 'When they call or text back, tell me what they said.' }
}

// ---- what it has done so far, in plain words. Only things that really happened.
const count = (n, one) => `${n} ${one}${n === 1 ? '' : 's'}`
export const trail = (a, c) => {
  const checked = Object.keys(c.results).length, facts = Object.entries(a.facts).filter(([k]) => FACTS[k]).length
  return [
    { t: checked ? `Read your plan and the ${count(checked, 'thing')} you checked` : 'Read your plan' },
    Object.keys(alreadyKnown(c.problem, c.answers)).length ? { t: "Skipped what you'd already told me" } : null,
    c.checkedRecalls ? { t: `Checked the government recall list. ${c.recalls || 'None'} on file${c.recalls ? ' for this model' : ''}` } : null,
    facts ? { t: `Added ${count(facts, 'detail')} shops ask for` } : null,
    a.found?.shops ? { t: `Looked through ${count(a.found.looked, 'place')} within ${a.found.within} miles, on your phone` } : null,
    a.pick ? { t: 'Wrote it in shop words and kept my guess out of the message' } : null,
    a.tried.length ? { t: `Moved on from ${count(a.tried.length, 'shop')}` } : null,
    a.sent ? { t: a.how === 'call' ? 'You called them' : 'You sent it' } : null
  ].filter(Boolean)
}
export const spotName = k => SPOTS[k]?.[0] || ''

// What is kept between visits. Never where the driver is, and not how far each place is either, because a few of those
// distances together point right at them. No recordings, and the list only once it's needed to line up the next shop.
const nowhere = s => { if (!s) return s; const { miles: _m, lat: _a, lon: _o, ...rest } = s; return rest }
const foundToSave = f => ({ ...f, shops: f.shops.map(nowhere), tows: (f.tows || []).map(nowhere), dealer: nowhere(f.dealer) })
export const toSave = a => a && { ...a, at: null, noise: null, msgs: a.msgs.map(m => m.clip ? { ...m, clip: '' } : m), pick: nowhere(a.pick), found: a.sent && a.found?.shops ? foundToSave(a.found) : null }
// With no link between them, an answer can't travel by itself. This is what to say or text back.
export const toTell = a => { const m = a.msgs.at(-1); return a.key || a.pick?.demo || m?.from !== 'driver' || m.k === 'coming' ? '' : forShop(m) }
// Kept listening for: a shop that was handed a link and could still answer, even if nobody tapped "Yes, I sent it". The
// mailbox forgets after a week.
const WAITS = 8 * 864e5
export const isListening = (a, now = Date.now()) => isAgent(a) && (a.sent > 0 || a.how !== '') && a.key !== '' && now - (a.sent || a.made || 0) < WAITS && !a.msgs.some(m => m.k === 'bye')
export const looked = a => ({ ...a, seen: a.msgs.length })
export const hasNews = a => isAgent(a) && a.msgs.length > (a.seen || 0) && a.msgs.at(-1).from === 'shop'
