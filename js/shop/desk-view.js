// What the shop sees: the write-up, what's been said, and answers they can give with one tap. Pure: state in, HTML out.
import { E } from '../html.js'
import { FACTS } from './lingo.js'
import { forShop, shopSaid, worthAsking, whenText } from './talk.js'
import { sheet } from './sheet.js'
import { pad } from './pad.js'

const QUIET = ['light', 'leak', 'smell', 'ac', 'elec'] // problems you see or smell, not ones you hear
const line = m => `<li class="${m.from}"><b>${m.from === 'shop' ? 'You' : 'Driver'}</b><span>${E(m.from === 'shop' ? shopSaid(m) : forShop(m))}</span>${m.clip ? `<button class="dark" data-play="${E(m.id)}">Play the noise</button>` : ''}</li>`
const status = (level, text) => `<p class="status d${level}" role="status">${E(text)}</p>`
const HEAD = { demo: ["You're the mechanic now", 'Demo shop. Tap any answer.'], page: ['A driver sent you this', 'No account, no app. Tap an answer and they see it in plain words.'] }
// The last offer of a time, and whether the driver said yes to it.
const booking = talk => { const m = talk.findLast(x => x.k === 'yes'); return m && { m, yes: talk.some(x => x.k === 'coming' && x.re === m.id), asked: talk.some(x => x.from === 'driver' && x.re === m.id) } }

// demo: the practice shop inside the app. page: the real thing, opened from a link. local: no mailbox on this site.
export const deskView = ({ t, msgs, ui, demo = false, page = false, local = false, tab = '', unsent = 0, full = false }) => {
  const talk = msgs.filter(m => m.k !== 'ticket'), said = new Set(talk.map(m => m.check || m.q).filter(Boolean)), book = booking(talk), over = talk.some(m => m.k === 'bye')
  const looks = worthAsking(t).filter(id => !said.has(id)), asks = Object.keys(FACTS).filter(q => q !== 'drive' && !t.facts[q] && !said.has(q)), mine = talk.some(m => m.from === 'shop'), next = mine ? 'Anything else?' : 'What should they do?', hear = !QUIET.includes(t.problem) && !talk.some(m => ['hear', 'noise'].includes(m.k)), [title, sub] = HEAD[demo ? 'demo' : 'page']
  const tools = page ? `<div class="row tools">${t.phone ? `<a class="btn" href="tel:+1${E(t.phone)}">Call ${E(t.name || 'the driver')}</a>` : ''}<button data-print>Print it</button></div>` : ''
  return `<header class="deskbar"><p><b>${title}</b><span>${sub}</span></p>${tab ? `<a href="${E(tab)}" target="_blank" rel="noopener">Open on another screen</a>` : ''}</header>
${book?.yes ? status(0, `Booked: ${whenText(book.m)}`) : ''}${sheet(t)}
<div class="chat">${talk.length ? `<ul class="thread" aria-label="What's been said">${talk.map(line).join('')}</ul>` : ''}
${full ? status(2, "That didn't get through. This page is full, so call the driver instead.") : unsent ? status(1, 'No signal. Your answer goes out by itself when you have some.') : book && !book.asked && !over ? status(0, 'Sent. Waiting for the driver to say yes.') : ''}
${over ? '' : `<button class="jump" data-jump>${next}</button>
<section class="answers"><h3>${next}</h3>${pad(ui, { looks, asks, hear, id: 'd-', towed: t.sev === 2 })}</section>`}
${tools}${local ? '<p class="sender">This copy of First Look has no mailbox, so answers only reach a tab in this same browser.</p>' : ''}</div>`
}

// ---- the page a shop opens, when there's nothing to show yet
const NOTES = {
  wait: ['Opening the write-up...', ''], bad: ["This link doesn't open anything", 'It may have been cut off on the way. Ask the driver to send it again.'], insecure: ['This page needs a secure link', 'Open it with https at the front.'],
  empty: ['Nothing here yet', 'If the driver just sent this, give it a minute. Write-ups are deleted after a week.'], offline: ["Can't reach the write-up", 'Check your signal. This page keeps trying.']
}
export const noteView = kind => `<div class="desknote"><h1>${NOTES[kind][0]}</h1><p>${NOTES[kind][1]}</p>${kind === 'wait' ? '<div class="road"></div>' : ''}</div>`
