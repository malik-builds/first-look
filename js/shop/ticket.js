// Writes the problem up the way a shop asks for it: what it does, where, how often, since when, what was checked.
// The guess about the cause is kept apart and called a guess, so nobody replaces a part because an app said so.
import { CHECKS, PARTS, PROBLEMS } from '../know.js'
import { CHECKED, FACTS, shopSaid } from './lingo.js'
import { squeeze, unsqueeze } from './code.js'

const MAX = { words: 400, title: 60, line: 120, name: 40, saw: 16, said: 8, guess: 3, text: 170 }, MAX_BYTES = 16000
const DRIVE = ['Driving normally', 'Short, slow trips only', 'Parked. Needs a tow']
const I_DRIVE = ['It still drives normally.', "I'm only driving it on short, slow trips.", "I'm not driving it until it's looked at."]
// A car that won't start or won't leave Park isn't driving anywhere, whatever the danger level says.
const stuck = t => t.sev === 2 ? null : t.stuck || t.problem === 'start' ? ['Not starting', "It isn't starting right now."] : t.said.includes('Stuck in Park') ? ['Stuck in Park', "It's stuck in Park."] : null
// What the driver described that a shop should know before anyone opens the hood.
const DANGERS = { fire: 'Smoke, sparks or fire reported', gas: 'Fuel smell or leak reported', smell: 'Burning or exhaust smell reported', battery: 'Damaged or leaking battery reported', brakes: 'Brakes may not stop the car', hot: 'Overheating', light: 'Flashing engine light or oil light', pedal: 'Gas pedal may stick', steer: 'Wheel or steering may be loose', tire: 'Tire may fail', power: 'Loses power in traffic', elec: 'Headlights cut out while driving', gear: 'Transmission slipping' }
const CAR = { year: /^\d{4}$/, make: /^[\p{L}\p{N} .&'-]{1,24}$/u, model: /^[\p{L}\p{N} .&'/+-]{1,32}$/u, miles: /^\d{1,7}$/, power: /^(gas|hybrid|ev|diesel)$/ }

const str = (x, max) => typeof x === 'string' ? x.replace(/[\u0000-\u0009\u000b-\u001f\u007f\u202a-\u202e\u2066-\u2069]/g, ' ').trim().slice(0, max) : ''
const list = x => Array.isArray(x) ? x : []
const digits = x => { const d = String(x ?? '').replace(/^\+?1(?=\D*\d{3}\D*\d{3}\D*\d{4}$)/, '').replace(/\D/g, ''); return /^[2-9]\d{9}$/.test(d) ? d : '' }
const some = o => Object.fromEntries(Object.entries(o).filter(([, v]) => v !== '' && v != null && !(Array.isArray(v) && !v.length)))
const cleanCar = c => some(Object.fromEntries(Object.entries(CAR).map(([k, re]) => { const v = typeof c?.[k] === 'number' ? String(c[k]) : typeof c?.[k] === 'string' ? c[k].trim().replace(/,(?=\d{3})/g, '') : ''; return [k, re.test(v) ? v : ''] })))
export const cleanFacts = f => Object.fromEntries(Object.keys(FACTS).filter(k => typeof f?.[k] === 'string' && Object.hasOwn(FACTS[k].o, f[k])).map(k => [k, f[k]]))
const seen = x => ['ok', 'bad'].includes(x?.r) && (typeof x.id === 'string' && Object.hasOwn(CHECKS, x.id) ? { id: x.id, r: x.r } : typeof x.t === 'string' && typeof x.s === 'string' && x.t.trim() ? { t: str(x.t, MAX.line), s: str(x.s, MAX.line), r: x.r } : null)

// Everything on a ticket goes through here, ours and anyone else's. Anything unknown is dropped.
export const readTicket = raw => {
  if (raw?.v !== 1) return null
  const ids = new Set(), saw = list(raw.saw).map(seen).filter(Boolean).filter(x => { const k = x.id || x.t; return !ids.has(k) && ids.add(k) }).slice(0, MAX.saw)
  return {
    v: 1, id: /^[A-Z0-9]{4}$/.test(raw.id) ? raw.id : '0000', at: Number.isFinite(raw.at) ? raw.at : 0,
    problem: typeof raw.problem === 'string' && Object.hasOwn(PROBLEMS, raw.problem) ? raw.problem : 'other', title: str(raw.title, MAX.title) || 'Car trouble', sev: Math.min(2, Math.max(0, Math.round(Number(raw.sev)) || 0)),
    said: list(raw.said).map(x => str(x, MAX.line)).filter(Boolean).slice(0, MAX.said), saw, facts: cleanFacts(raw.facts), guess: list(raw.guess).map(x => str(x, MAX.line)).filter(Boolean).slice(0, MAX.guess),
    parts: list(raw.parts).filter(x => typeof x === 'string' && Object.hasOwn(PARTS, x)).slice(0, 3), car: cleanCar(raw.car),
    ...some({ words: str(raw.words, MAX.words), name: str(raw.name, MAX.name), phone: digits(raw.phone), danger: typeof raw.danger === 'string' && Object.hasOwn(DANGERS, raw.danger) ? raw.danger : '', recalls: Number.isInteger(raw.recalls) && raw.recalls > 0 ? Math.min(raw.recalls, 99) : null, stuck: raw.stuck === true || null })
  }
}

const LETTERS = 'ABCDEFGHJKMNPQRSTUVWXYZ23456789'
export const newId = () => [...crypto.getRandomValues(new Uint8Array(4))].map(n => LETTERS[n % LETTERS.length]).join('')
export const makeTicket = ({ plan, problem, words = '', answers = [], results = {}, checkOf, car, facts = {}, recalls = 0, danger = null, id = newId(), at = Date.now() }) => {
  const saw = [...new Set([...plan.steps, ...Object.keys(results)])].filter(k => results[k]).map( // a check a shop asked for counts, even if the plan never had it
    k => { const c = checkOf(k); return Object.hasOwn(CHECKS, k) ? { id: k, r: results[k] } : c && { t: c.t, s: results[k] === 'bad' ? c.bad : c.good, r: results[k] } })
  const causes = plan.causes.filter(c => c.rank !== 'less' && c.k !== 'other' && !(c.score <= 0)) // only guesses with something behind them
  return readTicket({ v: 1, id, at, problem, title: plan.title, sev: plan.sev, words, said: shopSaid(problem, answers), saw, facts, guess: causes.map(c => c.text), parts: [...new Set(causes.map(c => c.part).filter(Boolean))], car, recalls, danger: danger?.id, stuck: plan.starts === false, name: facts.name, phone: facts.phone })
}

const commas = n => Number(n).toLocaleString('en-US')
const carName = c => [c.year, c.make, c.model].filter(Boolean).join(' ')
// The ticket in shop words, ready to show. Things that were wrong come first.
export const linesFor = t => ({
  car: carName(t.car), miles: t.car.miles ? `${commas(t.car.miles)} miles` : '', power: { ev: 'Electric', hybrid: 'Hybrid', diesel: 'Diesel' }[t.car.power] || '',
  danger: DANGERS[t.danger] || '', said: t.said, facts: Object.keys(FACTS).filter(k => t.facts[k] && k !== 'drive').map(k => FACTS[k].o[t.facts[k]][1]), drive: stuck(t)?.[0] || DRIVE[t.sev], still: !!stuck(t),
  checked: t.saw.map(x => ({ r: x.r, id: x.id, text: x.id ? CHECKED[x.id][x.r] : `${x.t}: ${x.s}` })).sort((a, b) => (a.r === 'ok') - (b.r === 'ok')),
  guess: t.guess, guessLabel: 'What the app would guess. Not a diagnosis.',
  recalls: t.recalls ? `${t.recalls} recall${t.recalls > 1 ? 's' : ''} on file for this model. Please run the VIN.` : ''
})

const short = s => s.length > MAX.text ? `${s.slice(0, MAX.text).replace(/\s+\S*$/, '')}...` : s
const sentence = xs => xs.filter(Boolean).map(x => `${x.replace(/[.]+$/, '')}.`).join(' ')
// What goes out as a text. Symptoms and checks only: naming a part here can get that part replaced.
export const textMessage = (t, { link = '' } = {}) => {
  const l = linesFor(t)
  return [
    `Hi, could you take a look at my ${l.car || 'car'}?${l.miles ? ` It has ${l.miles}.` : ''}`,
    l.danger ? `Careful: ${l.danger.toLowerCase()}.` : '',
    `What it does: ${t.words ? `"${short(t.words)}". ` : ''}${sentence([...(t.said.length || t.words ? t.said : [t.title]), ...l.facts])}`,
    l.checked.length ? `What I checked:\n${l.checked.map(x => `- ${x.text}`).join('\n')}` : '',
    stuck(t)?.[1] || I_DRIVE[t.sev], 'Could you take it, and when? Please send a written estimate before any work, and keep the old parts for me.',
    link ? `Full write-up with one-tap answers: ${link}` : '', t.name || ''
  ].filter(Boolean).join('\n\n')
}

// Most shops pick up the phone faster than they read a text, so the same facts are laid out to read aloud.
export const callScript = t => {
  const l = linesFor(t), what = (t.said[0] || t.title).toLowerCase(), more = sentence([...t.said.slice(1), ...l.facts]), bad = l.checked.filter(x => x.r === 'bad')
  return [
    { say: `Hi, I have a ${l.car || 'car'} with a problem: ${what}. Is that something you can look at?` },
    more || bad.length ? { when: 'If they want to know more', say: [more, bad.length ? `I checked, and: ${sentence(bad.map(x => x.text))}` : ''].filter(Boolean).join(' ') } : null,
    t.sev === 2 ? { when: 'Say this too', say: "I'm not driving it. Can I have it towed to you?" } : null,
    { when: 'Ask', say: 'What do you charge to look at it, and does that come off the repair?' }, { when: 'Ask', say: 'When can you see it?' },
    { when: 'Before you hang up', say: 'Please call me with a written estimate before you do any work.' }
  ].filter(Boolean)
}
// "?&" is what both iPhones and Android phones accept.
export const smsLink = (phone, text) => `sms:${phone ? `+1${phone}` : ''}?&body=${encodeURIComponent(text)}`

export const packTicket = t => squeeze(t)
export const unpackTicket = async code => readTicket(await unsqueeze(code, MAX_BYTES))
