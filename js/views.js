// HTML for every screen. Pure: state in, string out. Anything typed by a person or written by Claude goes through E().
import { PROBLEMS, CHECKS, LIGHTS, SOUNDS, PARTS, ZONES, EMERGENCIES } from './know.js'
import { checkFor } from './engine.js'
import { SOURCES } from './sources.js'
import { picture, symbol, towel } from './art.js'
import { forProblem, known } from './records.js'
import { E, icon } from './html.js'
import { hasNews } from './shop/writer.js'

const IC = { play: '<svg viewBox="0 0 24 24" aria-hidden="true"><path d="M7 4l13 8-13 8z" fill="currentColor"/></svg>', mic: icon('<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>'), cam: icon('<path d="M3 8h4l2-3h6l2 3h4v11H3z"/><circle cx="12" cy="13" r="3.500"/>'), send: icon('<path d="M5 12h14M13 6l6 6-6 6"/>'), ear: icon('<path d="M3 12h2M7 8v8M11 4v16M15 7v10M19 10v4M22 12h0"/>'), speak: icon('<path d="M4 9v6h4l5 4V5L8 9zM16.500 9q2 3 0 6M19 6.500q4 5.500 0 11"/>') }
const srcLinks = ids => ids?.length ? `<details><summary>Where this comes from</summary><div class="links">${ids.flatMap(i => SOURCES.find(s => s.id === i)?.links || []).map(([t, u]) => `<a href="${E(u)}" target="_blank" rel="noopener">${E(t)}</a>`).join('')}</div></details>` : ''
const sndBtn = (id, n, big) => `<button class="play${big ? ' big' : ''}" data-act="sound" data-id="${id}" aria-label="Play ${E(n)}">${IC.play}</button>`
const say = (can, what = 'Read it to me') => can.tts ? `<button class="tool" data-act="speak">${IC.speak}${what}</button>` : ''
const foot = `<div class="foot small"><p>First Look helps you look in the right order. It can't see your car and it can be wrong. If something feels unsafe, don't drive.</p><p><a href="#sources">Where the advice comes from</a></p></div>`

export const EXAMPLE = 'my 2014 civic goes ruh ruh ruh and never turns on'
const SHOWN = 5
// A shop wrote back and nobody has looked yet.
export const newsBox = c => `<div class="resume news"><span><b>${E(c.s.shop.pick?.name || 'The shop')} answered</b><span class="small">About: ${E(c.title)}</span></span><button data-act="open" data-id="${E(c.id)}" data-to="shop">See it</button></div>`
export const home = (S, can, store) => {
  const news = store.cases.find(c => hasNews(c.s.shop)), last = store.cases.find(c => c.open)
  return `<div class="hero"><p class="kick">Your first car just did something weird.</p><h1>What's it doing?</h1><p class="sub">See if it's safe to drive and what to look at first. <span>Then let a mechanic know before you get there.</span></p></div>
<form class="ask" id="askform"><label class="sr" for="words">Describe the problem</label><textarea id="words" rows="1" maxlength="800" spellcheck="false" placeholder="it squeaks when i stop at a light">${E(S.draft)}</textarea>
<div class="row">${can.mic ? `<button type="button" class="tool talk" id="mic" data-act="mic" aria-label="Talk instead of typing">${IC.mic}<span>Talk</span></button>` : ''}${can.photo ? `<button type="button" class="tool" data-act="photo" aria-label="Add a photo">${IC.cam}<span>Photo</span></button>` : ''}<button class="go" aria-label="Help me">${IC.send}</button></div>
${S.photo ? `<div class="shot"><img src="${E(S.photo)}" alt="Your photo"><button type="button" class="quiet" data-act="nophoto">Remove photo</button></div>` : ''}</form>
${news ? newsBox(news) : last ? `<div class="resume"><span><b>${E(last.title)}</b><span class="small">${last.done || 0} of ${last.total} checks done</span></span><button data-act="open" data-id="${E(last.id)}">Keep going</button></div>` : `<button class="example" data-act="example"><span class="small">Just looking? Try this one</span><span>“${EXAMPLE}”</span></button>`}
<div class="chips ${S.more ? 'all' : ''}"><a class="chip hot" href="#sounds">${IC.ear}Listen to it</a>${Object.entries(PROBLEMS).map(([id, p], i) => `<button data-act="problem" data-id="${id}" ${i >= SHOWN && !S.more ? 'hidden' : ''}>${p.n}</button>`).join('')}${S.more ? '' : `<button class="quiet" data-act="more">More</button>`}</div>
<p class="fine">It looks in a safe order. It can't see your car and it can be wrong. <a href="#sources">Where the advice comes from</a></p>`
}

const warn = S => S.danger ? `<div class="bleed first stopbar">${sign(2)}<div><h2>Stop first</h2><p>${E(S.danger.text)}</p></div></div>` : ''
export const question = (S, q, can) => {
  const sound = i => q.o?.[i]?.show && SOUNDS.some(s => s.id === q.o[i].show) ? q.o[i].show : null
  const opts = (q.o ? q.o.map(o => o.label) : q.options).map((t, i) => {
    const lead = S.problem === 'light' && q.index === 0 && LIGHTS.find(l => l.pick === i && l.id !== 'airbag') ? `<span class="lamp ${LIGHTS.find(l => l.pick === i).c === 'red' ? 'redl' : 'amber'}">${symbol(LIGHTS.find(l => l.pick === i).id)}</span>` : S.problem === 'leak' && q.index === 0 ? towel(i) : ''
    const b = `<button class="opt" data-act="answer" data-i="${i}">${lead}<span>${E(t)}</span></button>`
    return sound(i) ? `<div class="optrow">${b}${sndBtn(sound(i), t)}</div>` : b
  }).join('')
  return `${warn(S)}${S.words ? `<p class="quote">“${E(S.words)}”</p>` : ''}${S.note ? `<p class="small">${E(S.note)}</p>` : ''}<h2>${E(q.t || q.text)}</h2><div class="opts">${opts}<button class="opt unsure" data-act="answer" data-i="-1"><span>I'm not sure</span></button></div><div class="row"><button class="quiet" data-act="back">Back</button>${say(can)}</div>`
}
export const thinking = S => `${warn(S)}${S.words ? `<p class="quote">“${E(S.words)}”</p>` : ''}<div class="think"><h2>Working it out…</h2><div class="road"></div><button class="quiet" data-act="builtin">Skip the wait and use the built-in questions</button></div>`
export const choose = (S, ids, title) => `${warn(S)}${S.words ? `<p class="quote">“${E(S.words)}”</p>` : ''}<h2>${E(title)}</h2><div class="opts">${ids.map(id => `<button class="opt" data-act="problem" data-id="${id}"><span>${PROBLEMS[id].n}</span></button>`).join('')}</div><button class="quiet" data-act="restart">Back</button>`

// The answer is a road sign, because that's the one thing every new driver can already read.
export const sign = sev => `<svg class="sign" viewBox="0 0 120 120" aria-hidden="true">${[
  '<rect x="6" y="24" width="108" height="72" rx="10" fill="#0f7a47"/><rect x="11" y="29" width="98" height="62" rx="6" fill="none" stroke="#fff" stroke-width="3"/><path d="M36 61l16 16 32-34" fill="none" stroke="#fff" stroke-width="10" stroke-linecap="round" stroke-linejoin="round"/>',
  '<rect x="22" y="22" width="76" height="76" rx="9" transform="rotate(45 60 60)" fill="#ffd21f"/><rect x="27" y="27" width="66" height="66" rx="6" transform="rotate(45 60 60)" fill="none" stroke="#17181a" stroke-width="3"/><path d="M60 34v32" stroke="#17181a" stroke-width="11" stroke-linecap="round"/><circle cx="60" cy="83" r="6.500" fill="#17181a"/>',
  '<path d="M38 6h44l32 32v44l-32 32H38L6 82V38z" fill="#d3261c"/><path d="M40 12h40l28 28v40l-28 28H40L12 80V40z" fill="none" stroke="#fff" stroke-width="3.500"/><text x="60" y="73" text-anchor="middle" font-family="Overpass,Arial Narrow,Arial" font-weight="900" font-size="35" fill="#fff" textLength="80" lengthAdjust="spacingAndGlyphs">STOP</text>'][sev]}</svg>`
const VERDICT = [['OK to drive for now', 'Do the checks below when you can.'], ['Drive gently and get it checked soon', 'Short, slow trips only. Stop if it gets worse.'], ["Don't drive it", 'Even if the checks look fine. They are there so you can tell the tow driver or mechanic what you see.']]
const STUCK = ['Safe to check where it sits', 'Start with the easy ones.']
const RANK = { found: 'Fits what you found', top: 'Most likely', maybe: 'Possible', less: 'Less likely now' }
export const checkOf = (S, id) => checkFor(id, S.power) || S.extra?.find(x => x.id === id)

const lookBox = S => {
  const l = S.look; if (!l) return ''
  if (!l.text) return `<p id="look">${E(l.say)}</p>`
  const links = (l.sources || []).filter(s => /^https?:\/\//.test(s.url)).slice(0, 8)
  return `<div id="look" class="stack"><p class="answer">${E(l.text)}</p>${links.length ? `<div class="links">${links.map(s => `<a href="${E(s.url)}" target="_blank" rel="noopener">${E(s.title || s.url)}</a>`).join('')}</div>` : '<p class="small">No links came back, so treat this as a guess and check your VIN above.</p>'}</div>`
}
const stepCard = (c, i, n, r, can, theirs) => {
  const pic = c.art && c.art.length > 2, cls = k => `${c.kind === 'try' ? '' : k === 'ok' ? 'g' : 'b'} ${r === k ? 'sel' : ''}`
  const btn = (k, t) => `<button class="${cls(k)}" data-act="result" data-r="${k}" aria-pressed="${r === k}">${pic ? picture(c.art[0], c.art[k === 'ok' ? 1 : 2], '') : ''}<span>${E(t)}</span></button>`
  const hot = r === 'bad' && c.badSev === 2
  return `<section class="step in" aria-label="Check ${i + 1} of ${n}"><div class="meta"><span>Check ${i + 1} of ${n}</span><span>${E(c.time)}</span></div><h2>${E(c.t)}</h2><p>${E(c.look)}</p>
${c.art && !pic ? `<div class="wide">${picture(c.art[0], '', c.t)}</div>` : ''}<div><p style="font-weight:800;margin-bottom:8px">${c.kind === 'do' ? 'How did it go?' : c.kind === 'try' ? 'What happened?' : 'Which one is yours?'}</p><div class="pick">${btn('ok', c.good)}${btn('bad', c.bad)}</div>${theirs ? '<p class="small" style="margin-top:8px">The person who sent you this picked that one. If you see the same, tap it too.</p>' : ''}</div>
${r === 'bad' ? `<div class="found ${hot ? 'hot' : ''}"><h3>${hot ? "Don't drive it" : 'What to do'}</h3><p>${E(c.then)}</p></div>` : ''}
<div class="row">${r ? `<button class="dark" data-act="next">${i + 1 < n ? 'Next check' : 'See what to tell the mechanic'}</button>` : `<button class="quiet" data-act="next">Skip this one</button>`}${say(can)}</div>${srcLinks(c.src)}</section>`
}
const byPart = list => { const m = new Map(); for (const x of list) m.set(x.part, [...(m.get(x.part) || []), x]); return [...m] }
// What the government has on file for this year, make and model.
export const records = (S, car, problem, can = {}) => {
  const r = S.rec
  if (can.gov === false) return `<p>${known(car) ? '' : 'Add the year, make and model on the <a href="#car">My car</a> page. '}Check your VIN for open recalls at <a href="https://www.nhtsa.gov/recalls" target="_blank" rel="noopener">nhtsa.gov/recalls</a>. Dealers fix those free.</p>` // claude.ai blocks calls to other sites
  if (!known(car)) return `<p>Add the year, make and model, and this shows real recalls and what other owners reported to the government.</p><div><a class="btn" href="#car">Add my car</a></div>`
  if (!r || r.busy) return `<p aria-live="polite">${r?.busy ? 'Checking government records…' : ''}</p>${r?.busy ? '<div class="road"></div>' : '<div><button data-act="records">Check government records</button></div>'}`
  if (r.failed) return `<p>Couldn't reach the government records right now. You can check your VIN at <a href="https://www.nhtsa.gov/recalls" target="_blank" rel="noopener">nhtsa.gov/recalls</a>.</p><div><button data-act="records">Try again</button></div>`
  const mine = r.reports && problem ? forProblem(r.reports, problem) : 0, max = r.reports?.top[0]?.count || 1
  const none = r.recalls?.length === 0 && r.reports?.total === 0 // only when both lists answered
  return `<div class="recs in">${none ? `<p>Nothing on file under that exact name. Check the spelling, or try your VIN on the <a href="#car">My car</a> page.</p>` : ''}
${r.reports?.total ? `<p class="stat"><b>${mine || r.reports.total}</b><span>${mine ? `reports to the government about this area on this same car, out of ${r.reports.total} in all.` : `reports to the government from people with this same car.`}</span></p>
<ul class="barsH">${r.reports.top.slice(0, 5).map(t => `<li><span>${E(t.name)}</span><i style="--w:${Math.max(4, Math.round(t.count / max * 100))}%"></i><b>${t.count}</b></li>`).join('')}</ul>` : ''}
${r.recalls?.length ? `<h3>${r.recalls.length} safety recall${r.recalls.length > 1 ? 's' : ''}. A dealer fixes these free.</h3>${byPart(r.recalls).map(([part, xs]) => `<details class="rec ${xs.some(x => x.stop) ? 'stop' : ''}"><summary>${E(part)}${xs.length > 1 ? ` <span class="small">${xs.length} recalls</span>` : ''}${xs.some(x => x.stop) ? ' (do not drive or park inside)' : ''}</summary>${xs.slice(0, 4).map(x => `<p>${E(x.what)}</p><p class="small">${E(x.fix)} Recall ${E(x.id)}.</p>`).join('')}${xs.length > 4 ? `<p class="small">And ${xs.length - 4} more like these.</p>` : ''}</details>`).join('')}<p class="small">Yours may already be fixed. Your VIN tells you for sure at <a href="https://www.nhtsa.gov/recalls" target="_blank" rel="noopener">nhtsa.gov/recalls</a>.</p>` : r.recalls ? '<p>No safety recalls on file for it.</p>' : `<p>Couldn't load the recalls just now, so there could be some. Your VIN tells you for sure at <a href="https://www.nhtsa.gov/recalls" target="_blank" rel="noopener">nhtsa.gov/recalls</a>.</p><div><button data-act="records">Try again</button></div>`}</div>`
}
export const planView = (S, p, can, car, noteText) => {
  const n = p.steps.length, at = Math.min(S.at, n), v = p.sev < 2 && (p.problem === 'start' || p.starts === false) ? STUCK : VERDICT[p.sev], name = car && [car.year, car.make, car.model].filter(Boolean).join(' '), any = Object.keys(S.results).length > 0
  return `<div class="bleed first verdict v${p.sev}">${sign(p.sev)}<div><h2>${v[0]}</h2><p>${E(S.danger ? S.danger.text : p.why)} ${v[1]}</p></div></div>
${['ev', 'hybrid'].includes(S.power) ? '<p class="orange"><b>Never touch orange cables.</b> They are high voltage.</p>' : ''}${S.note ? `<p>${E(S.note)}</p>` : ''}
<div class="dots" role="group" aria-label="Checks">${p.steps.map((s, i) => `<button class="${S.results[s] || ''} ${i === at ? 'now' : ''}" data-act="goto" data-i="${i}" aria-label="Check ${i + 1}: ${E(checkOf(S, s).t)}"></button>`).join('')}</div>
${at < n ? stepCard(checkOf(S, p.steps[at]), at, n, S.results[p.steps[at]], can, S.theirs?.includes(p.steps[at])) : `<section class="step in"><h2>That's everything you can check yourself</h2><p>${p.causes.some(c => c.rank === 'found') ? 'You found a real clue. Lead with it when you call a shop.' : "Nothing obvious turned up, and that's useful too. It saves the mechanic time."} Next step: ask them to <b>${E(p.shop.charAt(0).toLowerCase() + p.shop.slice(1))}</b>.</p><div class="row"><button data-act="goto" data-i="0">Go through the checks again</button></div></section>`}
${S.mode === 'ai' && any && can.ai ? `<button data-act="refine">Update the answer with what I found</button>` : ''}
<section class="stack"><h2>What it probably is</h2><p class="small">Likeliest first. It's a guess until someone checks. Tap one to see it on the car.</p><ul class="causes">${p.causes.map(c => `<li><button data-act="part" data-id="${c.part || ''}"><span>${E(c.text)}</span><span class="tag ${c.rank}">${RANK[c.rank]}</span></button></li>`).join('')}</ul></section>
<section class="stack bleed handoff"><h2>Get it to a mechanic</h2><p>I'll write this up in shop words, find a place that fits, and carry their answer back to you. You read it first, and you tap send.</p><button class="dark wide-btn" data-act="toshop">${S.shop?.sent ? 'See where it stands' : 'Send it ahead'}</button></section>
<section class="stack"><h2>What to tell the mechanic</h2><div class="note" style="background:#fff">${E(noteText)}</div><div class="row"><button data-act="copy">Copy this</button>${can.save ? '<button data-act="save">Save as a file</button>' : ''}${S.mode === 'local' && can.link !== false ? '<button data-act="share">Send the whole plan to someone</button>' : ''}</div></section>
<section class="stack"><h2>${name ? `Your ${E(name)}` : 'Is it a known problem?'}</h2>${records(S, car, p.problem || S.problem, can)}${can.web ? name ? `<div><button data-act="lookup">Ask the agent to search the web too</button></div>${lookBox(S)}` : '' : ''}</section>
${can.ai ? `<section class="stack"><h2>Stuck? Ask</h2><form class="ask" id="follow"><label class="sr" for="fq">Your question</label><input id="fq" maxlength="400" value="${E(S.fq)}" placeholder="Where do I find the dipstick?"><div class="row"><span></span><button class="dark">Ask</button></div></form><p class="answer" id="ans" aria-live="polite">${E(S.ans)}</p></section>` : ''}
<div class="row"><button data-act="restart">Start a new problem</button></div>${foot}`
}

const dial = (a, l, max) => `<svg viewBox="0 0 200 112" aria-hidden="true"><path d="M24 100a76 76 0 0 1 152 0" fill="none" stroke="#33363b" stroke-width="9"/>${Array.from({ length: 9 }, (_, i) => { const t = Math.PI * (1 - i / 8), c = Math.cos(t), s = Math.sin(t); return `<path d="M${100 + 62 * c} ${100 - 62 * s}L${100 + 70 * c} ${100 - 70 * s}" stroke="#fff" stroke-width="3"/>` + (i % 2 ? '' : `<text x="${100 + 48 * c}" y="${104 - 48 * s}" fill="#c9ccd0" font-size="12" font-weight="700" text-anchor="middle">${max / 8 * i}</text>`) }).join('')}<path d="M100 100L${100 + 60 * Math.cos(a)} ${100 - 60 * Math.sin(a)}" stroke="#ff3b30" stroke-width="4" stroke-linecap="round"/><circle cx="100" cy="100" r="9" fill="#33363b"/><text x="100" y="76" fill="#8d9299" font-size="11" text-anchor="middle">${l}</text></svg>`
const SEV = ['OK to drive', 'Drive gently, check it soon', "Stop. Don't drive"]
export const lights = (S, can) => {
  const l = LIGHTS.find(x => x.id === S.light)
  return `<div class="stack"><h1>Which light is on?</h1><p>Tap the one you see. Red means act now. Yellow means soon.</p></div>
<div class="cluster"><div class="dials">${dial(2.5, 'mph', 160)}${dial(2.75, 'rpm x1000', 8)}</div><div class="lamps">${LIGHTS.map(x => `<button class="${x.flash ? 'flash' : ''}" data-act="light" data-id="${x.id}" aria-pressed="${S.light === x.id}"><span class="${x.c === 'red' ? 'redl' : 'amber'}">${symbol(x.id)}</span>${x.n}</button>`).join('')}</div></div>
${l ? `<section class="stack in" id="lightinfo"><div class="bleed verdict v${l.sev}">${sign(l.sev)}<div><h2>${SEV[l.sev]}</h2><p>${E(l.n)}: ${E(l.mean)}</p></div></div><h3>What to do</h3><p>${E(l.do)}</p><div class="row">${l.pick != null ? `<button class="dark" data-act="fromlight" data-id="${l.id}">Walk me through it</button>` : ''}${say(can)}</div>${srcLinks(l.src)}</section>` : ''}
${can.photo ? `<p>Not here? <a href="#home">Take a photo of it</a> on the first screen and the agent will read it.</p>` : '<p>Not here? Your owner\'s manual has a page with every symbol.</p>'}${foot}`
}
const WHEN = [['start', 'When I start it'], ['brakes', 'When I brake'], ['noise', 'While driving']]
const listenCard = S => {
  const h = S.hear || {}, top = h.top || []
  return `<section class="listen" aria-label="Listen to the car"><canvas id="scope" height="150" aria-hidden="true" ${h.state || h.say ? '' : 'hidden'}></canvas>
${h.state === 'on' ? `<p class="cue" aria-live="polite">Listening… hold your phone near the noise</p><div class="row"><button class="dark" data-act="hearstop">Stop</button></div>`
    : h.state === 'work' ? `<p class="cue" aria-live="polite">${E(h.say || 'Working it out…')}</p>`
      : `<div class="row when" role="group" aria-label="When do you hear it?">${WHEN.map(([k, t]) => `<button data-act="hearwhen" data-id="${k}" aria-pressed="${(h.when || 'noise') === k}">${t}</button>`).join('')}</div><button class="rec-btn" data-act="hear">${IC.ear}<span>${top.length || h.say ? 'Listen again' : 'Listen for 6 seconds'}</span></button>
${h.say ? `<p aria-live="polite">${E(h.say)}</p>` : ''}${top.length ? `<p class="small">Closest matches. Play one and compare before you pick it.</p>${top.map(m => { const s = SOUNDS.find(x => x.id === m.id); return `<div class="snd hit">${sndBtn(s.id, s.n, true)}<div><b>${s.n}</b><span class="meter"><i style="--w:${Math.round(m.score * 100)}%"></i></span><canvas data-wave="${s.id}" hidden></canvas></div><button data-act="fromsound" data-id="${s.id}">That's it</button></div>` }).join('')}` : h.say ? '' : '<p class="small">The sound is checked on this device. It is never uploaded.</p>'}`}</section>`
}
export const sounds = S => {
  const of = k => SOUNDS.filter(s => s.p === k)
  return `<div class="stack"><h1>What's that noise?</h1></div>${listenCard(S)}<h2>Or match it by ear</h2><p class="small" style="margin-top:-10px">These are made by a computer, so yours will be a bit different.</p>${WHEN.map(([k, t]) => `<section><h3 style="margin-bottom:6px">${t.replace('I ', 'you ')}</h3>${of(k).map(s => `<div class="snd">${sndBtn(s.id, s.n, true)}<div><b>${s.n}</b><br><span class="small">${s.when}</span><canvas data-wave="${s.id}" hidden></canvas></div><button data-act="fromsound" data-id="${s.id}">That's it</button></div>`).join('')}</section>`).join('')}${foot}`
}
export const parts = (S, can) => {
  const p = PARTS[S.part], ck = p && p[4] && checkOf(S, p[4])
  return `${p ? `<section class="stack in"><h1>${p[0]}</h1><p style="font-size:19px">${E(p[2])}</p><h3>Signs it's going bad</h3><p>${E(p[3])}</p>${ck ? `<h3>How to check it</h3><p><b>${E(ck.t)}.</b> ${E(ck.look)}</p>${ck.art?.length > 2 ? `<div class="pick" style="pointer-events:none">${[1, 2].map(i => `<div class="stack">${picture(ck.art[0], ck.art[i], '')}<span>${E(i === 1 ? ck.good : ck.bad)}</span></div>`).join('')}</div>` : ''}${srcLinks(ck.src)}` : ''}<div class="row">${say(can)}</div></section>` : `<div class="stack"><h1>What's that part?</h1><p>Tap the car or pick a name. Every car is laid out a bit differently, so yours may be in another spot.</p></div>`}
${Object.entries(ZONES).map(([z, n]) => `<section class="stack" style="gap:9px"><h3>${n[0].toUpperCase() + n.slice(1)}</h3><div class="plist">${Object.entries(PARTS).filter(([, x]) => x[1] === z).map(([id, x]) => `<button data-act="showpart" data-id="${id}" aria-pressed="${S.part === id}">${x[0]}</button>`).join('')}</div></section>`).join('')}${foot}`
}
const PAINT = { white: '#f4f4f1', black: '#17181b', silver: '#b4b8bd', gray: '#55595f', blue: '#1c4c9c', red: '#a8161b', green: '#24503c', tan: '#b9a383' }
export const garage = (S, can, store) => {
  const c = store.car, f = (id, l, more = '') => `<label for="c-${id}">${l}<input id="c-${id}" data-car="${id}" value="${E(c[id])}" maxlength="30" autocomplete="off" ${more}></label>`
  return `<div class="stack"><h1>My car</h1><p>${can.gov === false ? 'All of it is optional, and only you can see it.' : "All of it is optional, and it's kept on this device. To look up recalls, the year, make and model go to the government's car safety site. So does a VIN, if you type one."}</p></div>
${can.gov === false ? '' : `<form class="vin" id="vinform"><label for="vin">Got the VIN? It fills in the rest.<input id="vin" maxlength="17" autocomplete="off" autocapitalize="characters" spellcheck="false" placeholder="17 letters and numbers, by the windshield" value="${E(S.vin || '')}"></label><button>Fill it in</button><p class="small" id="vinsay" aria-live="polite">${E(S.vinSay || '')}</p></form>`}
<div class="form">${f('year', 'Year', 'inputmode="numeric" placeholder="2014"')}${f('make', 'Make', 'placeholder="Honda"')}${f('model', 'Model', 'placeholder="Civic"')}${f('miles', 'Miles', 'inputmode="numeric" placeholder="98,000"')}
<label for="c-power" class="full">Runs on<select id="c-power" data-car="power">${[['', 'Not sure'], ['gas', 'Gas or diesel'], ['hybrid', 'Hybrid'], ['ev', 'Electric only']].map(([v, t]) => `<option value="${v}" ${(c.power || '') === v ? 'selected' : ''}>${t}</option>`).join('')}</select></label>
<div class="full stack" style="gap:8px"><b>Color</b><div class="paints">${Object.entries(PAINT).map(([n, h]) => `<button style="background:${h}" data-act="paint" data-id="${n}" aria-label="${n}" aria-pressed="${(c.paint || 'white') === n}"></button>`).join('')}</div></div></div>
${c.power === 'ev' || c.power === 'hybrid' ? `<div class="found"><p><b>Orange cables are high voltage. Never touch them.</b> Your car also has a small 12-volt battery that can die. Follow the manual to jump it.</p></div>${srcLinks([22])}` : ''}
<section class="stack"><h2>What's on file for it</h2>${records(S, c, null, can)}${can.web ? `<div><button data-act="lookup">Ask the agent to search the web too</button></div>${lookBox(S)}` : ''}</section>
<section class="stack"><h2>Past checks</h2>${store.cases.length ? `<ul class="hist">${store.cases.map(x => `<li><span><b>${E(x.title)}</b><br><span class="small">${new Date(x.at).toLocaleDateString(undefined, { month: 'short', day: 'numeric', year: 'numeric' })}, ${x.done || 0} of ${x.total} checks</span></span><button data-act="open" data-id="${E(x.id)}">Open</button><button class="quiet" data-act="drop" data-id="${E(x.id)}" aria-label="Delete ${E(x.title)}">Delete</button></li>`).join('')}</ul>` : '<p>Nothing yet. Each problem you work through is saved here.</p>'}</section>${foot}`
}
export const emergency = (S, can) => {
  const e = EMERGENCIES.find(x => x.id === S.sos)
  return e ? `<div class="stack in"><h1>${E(e.t)}</h1>${e.call ? '<a class="btn call" href="tel:911">Call 911</a>' : ''}<ol class="big">${e.s.map(x => `<li><span style="padding-top:7px">${E(x)}</span></li>`).join('')}</ol><div class="row">${say(can)}<button data-act="sos" data-id="">Other emergencies</button></div>${srcLinks(e.src)}</div>`
    : `<div class="stack"><h1>What's happening?</h1><p>If someone is hurt or you're stuck in a traffic lane, call 911 first.</p></div><a class="btn call" href="tel:911">Call 911</a><div class="elist">${EMERGENCIES.map(x => `<button data-act="sos" data-id="${x.id}">${E(x.t)}</button>`).join('')}</div>`
}
export const sources = () => `<div class="stack"><h1>Where the advice comes from</h1><p>Each fact below was checked against the pages listed, in December 2026. The questions, the order of the checks and the plain-English parts guide are our own.</p></div><ul class="stack">${SOURCES.map(s => `<li class="stack" style="gap:4px;border-top:1.5px solid var(--rule);padding-top:12px"><p>${E(s.say)}</p><div class="links">${s.links.map(([t, u]) => `<a href="${E(u)}" target="_blank" rel="noopener">${E(t)}</a>`).join('')}</div></li>`).join('')}</ul><section class="stack"><h2>Made with</h2><p>Car model based on "Kiri '86" by <a href="https://sketchfab.com/3d-models/5c17c582ef9549798f694b660feea42a" target="_blank" rel="noopener">Daniel Zhabotinsky</a>, changed, <a href="https://creativecommons.org/licenses/by/4.0/" target="_blank" rel="noopener">CC BY 4.0</a>. Parking lot photo by Greg Zaal, Poly Haven. Overpass typeface, three.js, potion word vectors, YAMNet and ONNX Runtime. Recalls and complaints from NHTSA.</p></section>`
