// The write-up, laid out like the repair order a shop already uses: concern, cause, correction.
// Only the concern gets filled in. The other two belong to the mechanic.
import { E } from '../html.js'
import { linesFor } from './ticket.js'
import { SPOTS } from './lingo.js'

const MARK = { fl: [20, 45], fr: [80, 45], rl: [20, 139], rr: [80, 139], hood: [50, 33], in: [50, 92], under: [50, 116] }
// A car from above with the front at the top, like the outline on a rental form.
const OUTLINE = `<g fill="none" stroke="currentColor" stroke-width="2.2" stroke-linejoin="round" stroke-linecap="round"><rect x="12" y="32" width="9" height="26" rx="3.500" fill="currentColor"/><rect x="79" y="32" width="9" height="26" rx="3.500" fill="currentColor"/><rect x="12" y="126" width="9" height="26" rx="3.500" fill="currentColor"/><rect x="79" y="126" width="9" height="26" rx="3.500" fill="currentColor"/>
<path class="body" d="M25 13q25-9 50 0q7 4 8 20l1 40v52l-2 34q-1 12-8 15q-24 7-48 0q-7-3-8-15l-2-34V73l1-40q1-16 8-20z"/><path d="M23 62q27-12 54 0l-6 17q-21-7-42 0z"/><path d="M24 143q26 9 52 0l-6-15q-20 5-40 0z"/><path d="M27 82l-3 40M73 82l3 40M28 104h44M24 60l5-42M76 60l-5-42M16 68l-7 5M84 68l7 5"/><path d="M27 17l9-3M73 17l-9-3M27 170l8 2M73 170l-8 2"/></g>`
const dot = (k, cls = '') => `<g class="mark ${cls}"><circle cx="${MARK[k][0]}" cy="${MARK[k][1]}" r="15"/><circle cx="${MARK[k][0]}" cy="${MARK[k][1]}" r="6"/></g>`
// spot: one place to mark, '' for none, or 'all' for the picker, which lights a mark up when its button has the pointer.
export const topView = spot => `<svg class="above" viewBox="0 0 100 184" role="img" aria-label="Seen from above. ${MARK[spot] ? SPOTS[spot][1] : 'Front at the top'}">${OUTLINE}${MARK[spot] ? dot(spot).replace('mark "', 'mark"') : spot === 'all' ? Object.keys(MARK).map(k => dot(k, `m-${k}`)).join('') : ''}</svg>`

const at = t => t.at ? new Date(t.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' }) : ''
export const linesOn = t => { const l = linesFor(t); return [l.car, l.recalls, ...(l.said.length ? l.said : [t.title]), ...l.facts, ...l.checked.map(x => x.text)].filter(Boolean) }

// was: the lines already on the paper last time, so new ones can be seen arriving.
export const sheet = (t, { was } = {}) => {
  const l = linesFor(t), mine = x => was && !was.has(x) ? ' class="new"' : '', row = x => `<li${mine(x)}>${E(x)}</li>`
  const car = [l.miles, l.power].filter(Boolean).join(', ')
  return `<article class="paper" aria-label="The write-up"><header><div><p class="no"><b>No. ${E(t.id)}</b>${at(t) ? `<span>${E(at(t))}</span>` : ''}</p><h3>${l.car && mine(l.car) ? `<span class="new">${E(l.car)}</span>` : E(l.car || 'Car')}</h3><p>${E(car || (l.car ? '' : 'Make and model not given'))}</p>${t.name || t.phone ? `<p>${E([t.name, t.phone && `(${t.phone.slice(0, 3)}) ${t.phone.slice(3, 6)}-${t.phone.slice(6)}`].filter(Boolean).join(', '))}</p>` : ''}</div>${topView(t.facts.where)}</header>
<p class="status ${l.still ? 'still' : `d${t.sev}`}">${E(l.drive)}</p>${l.danger ? `<p class="status d2">${E(l.danger)}</p>` : ''}
<section><h4>Concern</h4><ul>${[...(l.said.length ? l.said : [t.title]), ...l.facts].map(row).join('')}</ul>${t.words ? `<p class="words">Their words: “${E(t.words)}”</p>` : ''}</section>
${l.checked.length ? `<section><h4>Driver checked</h4><ul class="seen">${l.checked.map(x => `<li class="${x.r}${was && !was.has(x.text) ? ' new' : ''}">${E(x.text)}</li>`).join('')}</ul></section>` : ''}
<div class="two"><section><h4>Cause</h4><p>Yours to find.</p></section><section><h4>Correction</h4><p class="blank"></p></section></div>
${l.guess.length ? `<p class="guess"><b>${E(l.guessLabel)}</b> ${E(l.guess.join('. '))}.</p>` : ''}${l.recalls ? `<p class="guess"><span${mine(l.recalls)}>${E(l.recalls)}</span></p>` : ''}</article>`
}
