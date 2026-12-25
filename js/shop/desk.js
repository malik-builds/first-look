// The page a shop opens from a text. No account and no app: it takes the key out of the link, opens the write-up,
// and sends one-tap answers back. The key stays after the # in the address, so no server ever sees it.
import { deskView, noteView } from './desk-view.js'
import { padTap } from './pad.js'
import { createMail, hasMailbox, readShopLink } from './mail.js'
import { createOutbox } from './outbox.js'
import { readTicket, unpackTicket } from './ticket.js'
import { newMessage, readMessage, forShop } from './talk.js'
import { redrawInto, toAnswers } from './redraw.js'
import { playClip } from './clip.js'

const root = document.getElementById('desk'), live = document.getElementById('live'), outbox = createOutbox('shop'), TITLE = document.title
let state = { note: 'wait', t: null, msgs: [], ui: {}, unsent: 0, full: false, local: false }, mail = null, shown = '', waiting = 0 // waiting: answers not out yet. Only worth saying once a try has failed.
const set = next => {
  state = { ...state, ...next }; const html = state.t ? deskView({ ...state, page: true }) : noteView(state.note)
  if (html !== shown) { shown = html; redrawInto(root, html) }
}

const arrive = m => {
  if (m.k === 'ticket') { const t = readTicket(m.ticket); return t ? set({ t }) : undefined } // sent again after a change: the newest one counts
  set({ msgs: [...state.msgs, m] })
  if (m.from !== 'driver') return
  live.textContent = `Driver: ${forShop(m)}`; if (document.hidden) document.title = 'The driver wrote back'
}
const send = body => {
  const m = readMessage(newMessage('shop', body)); if (!m) return
  set({ msgs: [...state.msgs, m] }); mail.send(m).catch(e => console.warn('First Look could not send that yet:', e?.message))
}
const play = b => { b.disabled = true; b.textContent = 'Playing...'; playClip(state.msgs.find(m => m.id === b.dataset.play)?.clip, () => { b.disabled = false; b.textContent = 'Play the noise' }) }
const tap = t => { const r = padTap(state.ui, t); set({ ui: r.ui }); if (r.send) send(r.send) }

root.addEventListener('click', e => { const b = e.target.closest('button'); if (!b || b.disabled) return; if ('print' in b.dataset) print(); else if ('jump' in b.dataset) toAnswers(root); else if (b.dataset.play) play(b); else if (b.dataset.pad) tap({ pad: b.dataset.pad, k: b.dataset.k, v: b.dataset.v }) })
root.addEventListener('change', e => { if (e.target.dataset.pad) tap({ pad: e.target.dataset.pad, v: e.target.value }) })
root.addEventListener('submit', e => { e.preventDefault(); const v = e.target.querySelector('input').value; e.target.reset(); tap({ pad: e.target.dataset.pad, v }) })
document.addEventListener('visibilitychange', () => { if (!document.hidden) document.title = TITLE })
addEventListener('hashchange', () => location.reload()) // another link opened in the same tab

const open = async () => {
  if (!globalThis.crypto?.subtle) return set({ note: 'insecure' })
  const link = readShopLink(location.hash); if (!link) return set({ note: 'bad' })
  const [t, is] = await Promise.all([link.code ? unpackTicket(link.code) : null, hasMailbox(document.baseURI)]); if (link.code && !t) return set({ note: 'bad' })
  const sure = !link.code, mailbox = sure ? is || null : is // a link without the write-up inside only gets made where there is a mailbox
  const left = mailbox === false ? [] : outbox.get(link.key); waiting = left.length
  set({ t, msgs: left, local: mailbox === false, note: t || mailbox ? 'wait' : 'offline' })
  mail = createMail({ key: link.key, side: 'shop', live: mailbox, sure, echo: true, line: outbox.line(link.key), onLost: () => set({ full: true }), onMailbox: has => set({ local: !has }), onMail: arrive, onWaiting: line => { waiting = line.length; if (!waiting) set({ unsent: 0 }) }, onRound: ok => set({ unsent: ok ? 0 : waiting, ...(state.t ? {} : { note: ok ? 'empty' : 'offline' }) }) }); mail.start()
}
open()
