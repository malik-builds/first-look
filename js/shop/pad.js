// The answers a shop can give, as taps. A shop uses this at its desk. The driver uses the same one to pass along what
// a shop said on the phone, so both roads end in the same place.
import { E } from '../html.js'
import { CHECKS } from '../know.js'
import { FACTS } from './lingo.js'
import { whenText } from './talk.js'

const DAYS = 7, FIRST = 7, LAST = 18, LOOKS = 5, MAX_COST = 999, two = n => String(n).padStart(2, '0')
export const dayList = (now = new Date(), n = DAYS) => Array.from({ length: n }, (_, i) => {
  const d = new Date(now.getFullYear(), now.getMonth(), now.getDate() + i)
  return { day: `${d.getFullYear()}-${two(d.getMonth() + 1)}-${two(d.getDate())}`, label: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : `${d.toLocaleDateString('en-US', { weekday: 'short' })} ${d.getDate()}` }
})
const TIMES = Array.from({ length: (LAST - FIRST) * 2 + 1 }, (_, i) => `${two(FIRST + Math.floor(i / 2))}:${i % 2 ? '30' : '00'}`)
const clock = t => { const [h, m] = t.split(':').map(Number); return `${h % 12 || 12}:${two(m)} ${h < 12 ? 'AM' : 'PM'}` }

// One tap in, the new state and maybe a finished answer out.
export const padTap = (ui, { pad: p, k, v }) => {
  const done = send => ({ ui: {}, send }), stay = next => ({ ui: { ...ui, ...next } })
  if (p === 'open') return stay({ open: ui.open === k ? '' : k, more: false })
  if (p === 'day' || p === 'time') return stay({ [p]: v })
  if (p === 'more') return stay({ more: true })
  if (p === 'look') return done({ k: 'look', check: v })
  if (p === 'ask') return done({ k: 'ask', q: v })
  if (p === 'note') return v?.trim() ? done({ k: 'note', text: v.trim() }) : stay({})
  if (p === 'cost') return /^\d{1,3}$/.test(v?.trim() ?? '') && +v <= MAX_COST ? done({ k: 'cost', look: +v }) : stay({ oops: 'Type a whole dollar amount, or 0 if it is free.' })
  if (p === 'send') return k === 'yes' ? ui.day ? done({ k, day: ui.day, time: ui.time || '' }) : stay({ oops: 'Pick a day first.' }) : done({ k })
  return stay({})
}

const WORDS = {
  shop: { yes: 'Bring it in', tow: "Tow it in, don't drive it", look: 'Have them look at something', hear: 'Let me hear it', ask: 'Ask a question', cost: 'Price to look at it', no: "Can't take this one", note: 'Or write it your way', send: 'Send' },
  driver: { yes: 'They can see it', tow: 'They want it towed', cost: 'They gave a price to look', no: "They can't take it", note: 'They said something else', send: 'Tell me' }
}
const drawer = { // what opens under a button that needs one more thing
  yes: (ui, w) => `<div class="chips all" role="group" aria-label="Day">${dayList().map(d => `<button data-pad="day" data-v="${d.day}" aria-pressed="${ui.day === d.day}">${d.label}</button>`).join('')}</div>
<label class="time">Time<select data-pad="time"><option value="">Any time</option>${TIMES.map(t => `<option value="${t}" ${ui.time === t ? 'selected' : ''}>${clock(t)}</option>`).join('')}</select></label>
<button class="dark" data-pad="send" data-k="yes" ${ui.day ? '' : 'disabled'}>${ui.day ? `${w.send}: ${E(whenText({ day: ui.day, time: ui.time || '' }))}` : 'Pick a day'}</button>`,
  look: (ui, w, { looks }) => `<div class="picks">${looks.slice(0, ui.more ? looks.length : LOOKS).map(id => `<button data-pad="look" data-v="${id}">${E(CHECKS[id].t)}</button>`).join('')}</div>${looks.length > LOOKS && !ui.more ? '<button class="quiet" data-pad="more">More</button>' : ''}`,
  ask: (ui, w, { asks }) => `<div class="picks">${asks.map(q => `<button data-pad="ask" data-v="${q}">${E(FACTS[q].ask)}</button>`).join('')}</div>`,
  cost: (ui, w, { id }) => `<form data-pad="cost" class="say"><label class="sr" for="${id}cost">Dollars to look at it</label><input id="${id}cost" inputmode="numeric" maxlength="3" autocomplete="off" placeholder="$ to look at it, 0 if free"><button class="dark">Send</button></form>`
}
export const pad = (ui, { who = 'shop', id = '', looks = [], asks = [], hear = false, towed = false } = {}) => { // id: keeps the two pads on one page apart. towed: it's coming on a truck either way
  const w = towed ? { ...WORDS[who], yes: 'We can take it, towed in', tow: '' } : WORDS[who], kinds = ['yes', 'tow', 'look', 'hear', 'ask', 'cost', 'no'].filter(k => w[k] && (k !== 'hear' || hear) && (k !== 'look' || looks.length) && (k !== 'ask' || asks.length))
  return `<div class="pad">${kinds.map(k => `<button ${drawer[k] ? `data-pad="open" data-k="${k}" aria-expanded="${ui.open === k}"` : `data-pad="send" data-k="${k}"`} class="k-${k}">${E(w[k])}</button>${ui.open === k ? `<div class="drawer in">${drawer[k](ui, w, { looks, asks, id })}${ui.oops ? `<p class="oops" role="alert">${E(ui.oops)}</p>` : ''}</div>` : ''}`).join('')}
<form data-pad="note" class="say"><label class="sr" for="${id}note">${E(w.note)}</label><input id="${id}note" maxlength="300" autocomplete="off" placeholder="${E(w.note)}"><button>${E(w.send)}</button></form></div>`
}
