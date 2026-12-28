// Runs the page: state, routing, clicks, and the Claude features when they are available.
import { PROBLEMS, LIGHTS, SOUNDS, PARTS, EMERGENCIES } from './know.js'
import { match, nextQuestion as askNext, plan, said, mechanicNote, guard, isGetOut, answersIn } from './engine.js'
import { firstMessage, readReply, FORCE, askPrompt, lookupPrompt, cut } from './agent.js'
import { playSound, stopSound } from './sounds.js'
import { createStore } from './store.js'
import { use } from './device.js'
import { lookup as govLookup, known, goodVin, fromVin } from './records.js'
import { pack, unpack, mine } from './share.js'
import { listenToCar } from './listen.js'
import { understand, dangerFor, isReady, ready, warmUp } from './understand.js'
import { CHECKS } from './know.js'
import * as V from './views.js'
import { createShop } from './shop/control.js'
import { hasNews, isAgent, levelOf, toSave } from './shop/writer.js'
import { carInWords } from './shop/car.js'

const $ = id => document.getElementById(id), panel = $('panel')
const WAIT_MS = 70000, PHOTO_PX = 1280, VIEWS = ['home', 'lights', 'sounds', 'parts', 'car', 'emergency', 'sources', 'shop'], WITH_CAR = ['home', 'parts', 'car', 'shop']
const FRESH = { mode: null, problem: null, words: '', draft: '', answers: [], results: {}, theirs: [], level: 0, at: 0, danger: null, note: '', hist: [], ask: null, reply: null, extra: [], id: null, busy: false, keep: null, look: null, fq: '', ans: '', more: false, shop: null }
let S = { ...FRESH, view: 'home', light: null, part: null, sos: '', photo: null, rec: null, hear: { when: 'noise' }, vin: '', vinSay: '' }
const onClaude = !!self.claude?.use // claude.ai blocks calls to other sites, and its pages have no link of their own to send
let can = onClaude ? { gov: false, link: false } : {}, api = {}, photo = null, call = null, car = null, carFailed = false, listening = false
const store = createStore(() => { paint(); set({}); draw() }, () => adopt())
const set = next => { S = { ...S, ...next, power: store.get().car.power } }

// Gas or fire: no questions, just get out.
const nextQuestion = (problem, answers) => isGetOut(S.danger) ? null : askNext(problem, answers)

// ---- what is on screen right now
const TOLD = "Since then, you or the shop said something that means it shouldn't be driven.", SENDER = ['', 'The person who sent this was told to be careful with it.', "The person who sent this was told not to drive it. Treat it as dangerous until it's checked."]
const current = () => {
  const level = Math.max(S.level, S.shop ? levelOf(S.shop) : 0)
  if (S.reply) {
    const results = S.results, found = new Set(Object.entries(results).filter(([, r]) => r === 'bad').map(([k]) => V.checkOf(S, k)?.part))
    return { ...S.reply, steps: isGetOut(S.danger) ? guard([], S.danger.id) : S.reply.steps, causes: S.reply.causes.map(c => ({ ...c, rank: found.has(c.part) ? 'found' : c.rank })), ...(level > S.reply.sev ? { why: TOLD } : {}), sev: Math.max(S.reply.sev, S.danger ? 2 : 0, level, ...Object.entries(results).filter(([, r]) => r === 'bad').map(([k]) => V.checkOf(S, k)?.badSev || 0)) }
  }
  if (S.mode !== 'local') return null
  if (nextQuestion(S.problem, S.answers)) return null
  const what = said(S.problem, S.answers), facts = { car: store.get().car, danger: S.danger }, p = plan(S.problem, S.answers, S.results, { ...facts, level })
  return { ...p, title: PROBLEMS[S.problem].n, why: level > plan(S.problem, S.answers, S.results, facts).sev ? S.level === level ? SENDER[level] : TOLD : what.length ? `You said: ${what.join('. ').replace(/[.?!]$/, '')}.` : "You weren't sure, so play it safe until the easy checks rule out the bad stuff." }
}
const note = p => mechanicNote({ words: S.words, title: p.title, details: S.mode === 'local' ? said(S.problem, S.answers) : [], steps: p.steps.map(id => ({ id, ...V.checkOf(S, id) })), results: mine(S), car: store.get().car })

const screen = () => {
  const st = store.get()
  if (S.view !== 'home') return { lights: () => V.lights(S, can), sounds: () => V.sounds(S), parts: () => V.parts(S, can), car: () => V.garage(S, can, st), emergency: () => V.emergency(S, can), sources: V.sources, shop: () => shop.view() }[S.view]()
  if (S.busy) return V.thinking(S)
  if (S.mode === 'pick') return V.choose(S, S.pick, S.pickTitle)
  if (S.ask) return V.question(S, S.ask, can)
  const p = current()
  if (p) return V.planView(S, p, can, st.car, note(p))
  if (S.mode === 'local') return V.question(S, nextQuestion(S.problem, S.answers), can)
  return V.home(S, can, st)
}
const aim = () => {
  if (!car) return
  $('hint').style.opacity = S.view === 'home' && !S.mode ? 1 : 0
  if (S.view === 'parts') { car.setMood(0); return S.part ? car.focus(S.part, PARTS[S.part][0]) : car.reset() }
  if (S.view === 'shop') return shop.aim(car)
  const p = S.view === 'home' && !S.busy ? current() : null, c = p && V.checkOf(S, p.steps[S.at])
  c?.part && !['stop', 'out', 'tow'].includes(p.steps[S.at]) ? car.focus(c.part, PARTS[c.part]?.[0] || 'Hood') : car.reset()
  car.setMood(S.view === 'emergency' ? 2 : p ? p.sev : S.view === 'home' && S.danger ? 2 : 0)
}
// Tell the scene which part of the window is free, so the car sits beside the words and never behind them.
let lastInset = ''
const layout = () => {
  const b = document.body, home = S.view === 'home' && !S.mode && !S.busy; b.dataset.view = S.view; b.classList.toggle('busy', !home)
  if (!car) return
  const r = panel.getBoundingClientRect(), top = $('top').offsetHeight, next = sideways() && home ? { top, left: r.right, right: 0, bottom: $('nav').offsetHeight } : phone() ? { top, left: 0, right: 0, bottom: home ? Math.max(0, $('stage').clientHeight - r.top - 26) : 0 } : { top, left: home ? innerWidth * 0.33 : r.right, right: shop.room(), bottom: home ? 40 : 30 }
  const key = Object.values(next).map(v => Math.round(v / 24)).join(); if (key !== lastInset) { lastInset = key; car.setInset(next) }
}
// Redrawing replaces the buttons, so find the same one again: people using a keyboard or screen reader keep their place.
const placeOf = el => el === panel || !panel.contains(el) ? null : el.id ? `#${CSS.escape(el.id)}` : el.dataset.act ? `[data-act="${el.dataset.act}"]${['id', 'r', 'i', 'q', 'a'].filter(k => el.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('')}`  : el.dataset.pad ? `[data-pad="${el.dataset.pad}"]${['k', 'v'].filter(k => el.dataset[k] != null).map(k => `[data-${k}="${CSS.escape(el.dataset[k])}"]`).join('')}` : null
const refocus = (place, sel) => {
  const el = place && panel.querySelector(place) || panel
  el.focus({ preventScroll: true })
  if (sel != null) try { el.setSelectionRange(sel, sel) } catch { /* not a text field */ }
}
let scopeWas = null, drawnFor = null
const BOXES = ['zip', 'carsay', 'own-name', 'own-phone', 'f-name', 'f-phone'], halfTyped = () => BOXES.map(id => $(id)).filter(i => i && i.value !== i.defaultValue).map(i => [i.id, i.value])
const draw = ({ top = false, focus = false } = {}) => {
  const was = document.activeElement, inside = was !== panel && panel.contains(was), place = placeOf(was), sel = inside ? was.selectionStart : null, y = panel.scrollTop, typed = drawnFor === S.id ? ['note', 'back', 'cost'].map(id => [id, $(id)?.value]).filter(([, v]) => v) : [], half = drawnFor === S.id ? halfTyped() : []; drawnFor = S.id // words typed for one shop never show up in front of another
  panel.className = S.view === 'emergency' ? 'sosv' : ''
  try { panel.innerHTML = screen() } catch (e) { console.warn('First Look could not show that:', e?.message); set(FRESH); panel.innerHTML = V.home(S, can, store.get()) }
  if (scopeWas && S.hear.state !== 'on' && $('scope') && !$('scope').hidden) $('scope').replaceWith(scopeWas) // keep the picture of the sound after the recording ends
  document.body.classList.toggle('nocar', !WITH_CAR.includes(S.view) || carFailed || (S.view === 'shop' && !shop.needsCar()))
  document.querySelectorAll('#nav a').forEach(a => a.getAttribute('href') === `#${S.view}` ? a.setAttribute('aria-current', 'page') : a.removeAttribute('aria-current'))
  $('mic')?.classList.toggle('on', listening); for (const [id, v] of typed) if ($(id) && !$(id).value) $(id).value = v; for (const [id, v] of half) if ($(id)) $(id).value = v // an answer landing mid-sentence doesn't wipe it
  shop.showDesk(); showNews()
  layout(); if (top) toTop(); else panel.scrollTop = y
  if (focus) panel.focus({ preventScroll: true }); else if (inside) refocus(place, sel)
}
// A shop can answer while you're looking at anything. One bar says so, except where it would be said twice or get in the way.
let newsWas = ''
const showNews = () => {
  const c = store.get().cases.find(x => hasNews(x.s.shop)), said = S.view === 'emergency' || (S.view === 'shop' && S.id === c?.id) || (S.view === 'home' && !S.mode && !S.busy), html = c && !said ? V.newsBox(c) : ''
  if (html !== newsWas) $('news').innerHTML = newsWas = html
  $('news').hidden = !html
}
const phone = () => matchMedia('(max-width:900px)').matches, sideways = () => matchMedia('(min-width:560px) and (max-width:900px) and (max-height:560px)').matches
const toTop = () => { panel.scrollTop = 0; if (phone()) scrollTo({ top: 0 }) }
const show = next => { stopSound(); document.body.classList.remove('redraw'); api.tts?.stop?.(); if (listening) api.dictation.stop(); set(next); draw({ top: true, focus: true }); aim() }
// For answers that arrive late: if they have moved to another tab, keep the result for when they come back instead of pulling them away.
const land = next => S.view === 'home' ? show(next) : set(next)
let asked = 0
const stopCall = () => { call?.abort(); call = null; asked++ }

// ---- saving
const save = () => {
  const p = current(); if (!p) return
  if (!S.id) set({ id: `c${Date.now().toString(36)}${Math.random().toString(36).slice(2, 6)}` })
  const done = p.steps.filter(x => S.results[x]).length
  const { mode, problem, words, answers, results, theirs, level, at, danger, reply, extra, hist, id } = S, agent = toSave(S.shop)
  store.saveCase({ id, at: Date.now(), title: p.title, done, total: p.steps.length, open: done < p.steps.length, s: { mode, problem, words, answers, results, theirs, level, at, danger, reply, extra, hist: hist.slice(-8), id, ...(agent ? { shop: agent } : {}) } })
}

// ---- the built-in questions
const local = (problem, answers = [], more = {}) => { stopCall(); set({ ...more, mode: 'local', problem, answers, ask: null, reply: null, keep: null, busy: false, results: {}, theirs: [], at: 0 }); if (current()) save(); land({}) }
const guess = more => {
  const read = S.words ? understand(S.words) : null, all = Object.keys(PROBLEMS), first = [...new Set([...(all.includes(S.danger?.id) ? [S.danger.id] : []), ...(read?.ids || match(S.words)), ...all])]
  if (isGetOut(S.danger)) { const id = S.words && read?.sure ? read.ids[0] : 'smell'; return local(id, answersIn(id, S.danger), more) }
  if (read?.sure) return local(read.ids[0], [], more)
  land({ ...more, busy: false, ask: null, mode: 'pick', pick: first, pickTitle: "Which is closest to what's happening?" })
}
// An update that failed or was skipped puts back the plan they already had.
const putBack = note => { const k = S.keep; stopCall(); land({ ...k.was, keep: null, busy: false, ask: null, note }) }

// ---- the agent
// An updated plan keeps what they already checked: those steps stay first, with their results, and the danger level can't drop.
const merge = (reply, extra, k) => {
  const done = k.was.reply.steps.filter(x => k.was.results[x]), all = [...k.was.extra, ...extra]
  return { reply: { ...reply, steps: [...done, ...reply.steps.filter(x => !done.includes(x))] }, extra: all, results: k.was.results, at: done.length }
}
const ask = async hist => {
  stopCall(); const mine = call = new AbortController(), timer = setTimeout(() => mine.abort('slow'), WAIT_MS)
  set({ mode: 'ai', hist, ask: null, reply: null, busy: true, note: '' }); show({})
  try {
    const turns = hist.filter(m => m.role === 'user').length, last = hist.at(-1)
    const send = turns > 3 ? [...hist.slice(0, -1), { ...last, content: last.content + FORCE }] : hist
    const { text } = await api.sample(send, { cache: false, signal: mine.signal, ...(photo && can.photo ? { images: [photo] } : {}) })
    if (mine !== call) return
    const r = readReply(text, { danger: S.danger, car: store.get().car, floor: S.keep?.sev, tag: `x${turns}-` }), next = [...hist, { role: 'assistant', content: text.slice(0, 4000) }]
    if (r.type === 'question') return land({ busy: false, hist: next, ask: r })
    const { extra, ...reply } = r
    set({ busy: false, hist: next, keep: null, ...(S.keep ? merge(reply, extra, S.keep) : { reply, extra, results: {}, at: 0 }) }); save(); land({})
  } catch (e) {
    if (mine !== call || (mine.signal.aborted && mine.signal.reason !== 'slow')) return
    if (e?.code === 'not_granted') { api = { ...api, sample: null }; can = { ...can, ai: false, web: false, photo: false } }
    console.warn('First Look agent:', e?.code || e?.message)
    if (S.keep) return putBack("The agent couldn't update this just now. Your plan and checks are still here.")
    guess({ note: e?.code === 'rate_limited' ? 'The agent is busy, so here are the built-in questions.' : "The agent didn't answer, so here are the built-in questions." })
  } finally { clearTimeout(timer) }
}
// Types the example into the box, so it's clear what just happened, and then does what the button would do.
const TYPE_MS = 26, calm = matchMedia('(prefers-reduced-motion:reduce)')
const example = async () => {
  const mine = ++asked; let shown = $('words').value; $('words').blur()
  for (let i = calm.matches ? V.EXAMPLE.length : 1; i <= V.EXAMPLE.length; i++) { const box = $('words'); if (mine !== asked || !box || box.value !== shown || document.activeElement === box) return; box.value = shown = V.EXAMPLE.slice(0, i); set({ draft: shown }); await new Promise(r => setTimeout(r, TYPE_MS)) } // typing or tapping something else stops it
  if (mine === asked && $('words')?.value === V.EXAMPLE) begin(V.EXAMPLE)
}
const setCar = more => { store.setCar({ ...store.get().car, ...more }); set({ rec: null, look: null }) }
const begin = async words => {
  const named = store.get().car.make ? null : carInWords(words); if (named) setCar(named) // "my 2014 civic won't start" already says which car
  const mine = ++asked
  if (!isReady()) { set({ ...FRESH, words, danger: dangerFor(words), busy: true }); show({}); await ready(); if (mine !== asked || !S.busy) return }
  set({ ...FRESH, words, danger: dangerFor(words) })
  if (api.sample && !isGetOut(S.danger)) return ask([{ role: 'user', content: firstMessage(words, store.get().car, !!photo) }])
  guess({})
}
const answer = i => {
  if (S.ask) return ask([...S.hist, { role: 'user', content: i < 0 ? "I'm not sure" : S.ask.options[i] }])
  const q = nextQuestion(S.problem, S.answers); if (!q) return
  set({ answers: [...S.answers, { q: q.index, a: i }], note: '' }); if (current()) save(); show({})
}
const refine = () => {
  const p = current(), { reply, results, extra, at, hist } = S
  set({ keep: { sev: p.sev, was: { reply, results, extra, at, hist } } })
  const lines = p.steps.filter(x => S.results[x]).map(x => { const c = V.checkOf(S, x); return `${c.t}: ${S.results[x] === 'ok' ? c.good : c.bad}` })
  ask([...S.hist, { role: 'user', content: `I did some checks.\n${lines.join('\n')}\nUpdate the plan with what this tells you. Leave out checks I already did.` }])
}
const restart = () => { stopCall(); photo = null; show({ ...FRESH, view: 'home', photo: null }); if (location.hash && location.hash !== '#home') location.hash = 'home' }
const back = () => {
  stopCall()
  if (S.keep) return putBack('')
  if (S.mode === 'local' && S.answers.length) return show({ answers: S.answers.slice(0, -1) })
  const past = S.hist.slice(0, -2) // drop the last answer and the question it led to, then show the question before
  if (S.mode === 'ai' && past.length > 1) try { const q = readReply(past.at(-1).content); if (q.type === 'question') return show({ hist: past, ask: q }) } catch { /* start over below */ }
  const words = S.words; show({ ...FRESH, draft: words })
}

// ---- small helpers for buttons
const speech = () => {
  if (S.view === 'emergency') { const e = EMERGENCIES.find(x => x.id === S.sos); return e ? [e.t, ...e.s] : [] }
  if (S.view === 'lights') { const l = LIGHTS.find(x => x.id === S.light); return l ? [l.n, l.mean, l.do] : [] }
  if (S.view === 'parts') { const p = PARTS[S.part]; return p ? [p[0], p[2], `Signs it's going bad. ${p[3]}`] : [] }
  const p = !S.ask && current(), q = S.ask || (S.mode === 'local' && nextQuestion(S.problem, S.answers))
  if (!p) return q ? [q.t || q.text, ...(q.options || q.o.map(o => o.label))] : []
  const c = V.checkOf(S, p.steps[S.at]); return c ? [c.t, c.look, `Is it like this: ${c.good}. Or this: ${c.bad}.`, S.results[p.steps[S.at]] === 'bad' ? c.then : ''].filter(Boolean) : []
}
const speak = async b => {
  if (b.classList.contains('on')) return api.tts.stop()
  b.classList.add('on')
  try { await api.tts.speak(speech().map(text => ({ text: text.replace(/−/g, 'minus').replace(/\+/g, 'plus') })), { language: 'en' }) } catch (e) { if (e?.code === 'not_granted') { can = { ...can, tts: false }; draw() } } finally { b.classList.remove('on') }
}
const copy = async b => {
  const text = note(current())
  try { await navigator.clipboard.writeText(text); b.textContent = 'Copied'; $('live').textContent = 'Copied' } catch { const r = document.createRange(); r.selectNodeContents(panel.querySelector('.note')); getSelection().removeAllRanges(); getSelection().addRange(r); b.textContent = 'Selected. Now copy it' }
}
const saveFile = async b => {
  try { await api.downloads.save({ filename: 'first-look-car-notes.txt', data: note(current()) }); b.textContent = 'Saved' } catch (e) { if (e?.code !== 'declined') b.textContent = "Couldn't save. Copy it instead" }
}
const records = async () => {
  const c = store.get().car; if (!known(c) || can.gov === false) return
  const key = [c.year, c.make, c.model].join('|').toLowerCase(); if (S.rec?.busy) return
  set({ rec: { key, busy: true } }); if (['home', 'car'].includes(S.view)) draw()
  let rec; try { rec = { key, ...await govLookup(c) } } catch { rec = { key, failed: true } }
  if (S.rec?.key !== key) return; set({ rec }); if (['home', 'car'].includes(S.view)) draw()
}
const readVin = async () => {
  const vin = $('vin').value.trim(); set({ vin }); const tell = vinSay => { set({ vinSay }); draw() }
  if (!goodVin(vin)) return tell('A VIN is 17 letters and numbers, and never has I, O or Q.')
  tell('Reading it…')
  try { const c = await fromVin(vin); if (!c) return tell("That VIN didn't match a car. Check it and try again."); store.setCar({ ...store.get().car, ...c }); set({ rec: null }); tell(`Got it: ${c.year} ${c.make} ${c.model}.`); records() } catch { tell("Couldn't check it right now. You can type the car in below.") }
}
const share = async b => {
  const url = `${location.origin}${location.pathname}#plan=${pack(S, current().sev)}`
  try { if (navigator.share && phone()) return await navigator.share({ title: 'First Look', text: `Can you look at this? ${current().title}`, url }) } catch (e) { if (e?.name === 'AbortError') return }
  try { await navigator.clipboard.writeText(url); b.textContent = 'Link copied. Send it to anyone'; $('live').textContent = 'Link copied' } catch { prompt('Copy this link', url) }
}
// ---- listen to the car
let hearing = null, turn = 0
const quiet = () => { turn++; hearing?.stop(true); hearing = null; shop.hush() }
const hear = async () => {
  quiet(); const me = ++turn
  stopSound(); const when = S.hear.when || 'noise'; 
  try {
    hearing = await listenToCar({ seconds: 6, when, alive: () => me === turn, scope: () => $('scope'), onState: x => { if (me !== turn) return; scopeWas = x.state === 'on' ? null : $('scope') || scopeWas; set({ hear: { when, ...x } }); if (S.view === 'sounds') draw() } })
  } catch (e) { if (me !== turn) return; set({ hear: { when, say: e?.name === 'NotAllowedError' ? 'The microphone is off for this page. Turn it on, or match it by ear below.' : "Couldn't use a microphone here. Match it by ear below." } }); if (S.view === 'sounds') draw() }
}
const lookup = async () => {
  const c = store.get().car, p = S.view === 'home' && current()
  if (!c.make || !c.model) { set({ look: { say: 'Add the make and model first.' } }); return draw() }
  if (S.look?.busy) return
  const mine = { busy: true, say: 'Searching the web. This can take a minute…' }; set({ look: mine }); draw()
  const done = look => { if (S.look !== mine) return; set({ look }); if (['home', 'car'].includes(S.view)) draw() }
  try { const { text, sources } = await api.sample(lookupPrompt(c, p ? p.title : ''), { webSearch: true }); done({ text: cut(text, c) || 'Nothing solid came back.', sources }) } catch { done({ say: "Couldn't look that up right now. The VIN check above always works." }) }
}
// New danger words can only make things more serious. True when the whole plan just became "get out".
const raise = d => {
  if (!d || isGetOut(S.danger) || (S.danger && !isGetOut(d))) return false
  set({ danger: d }); save(); draw(); aim(); return isGetOut(d)
}
const followUp = async () => {
  const q = S.fq.trim(), id = S.id; if (!q) return
  if (raise(dangerFor(q))) return show({ at: 0, fq: '' })
  const tell = ans => { if (S.id !== id) return; set({ ans }); if ($('ans')) $('ans').textContent = ans }
  const p = current(), c = V.checkOf(S, p.steps[S.at]); tell('Thinking…')
  try { const { text } = await api.sample(askPrompt(q, { problem: p.title, danger: ['fine', 'gentle', 'do not drive'][p.sev], causes: p.causes.map(x => x.text), nowChecking: c && `${c.t}. ${c.look}` }, store.get().car), { cache: false, }); tell(cut(text, store.get().car) || "I can't answer that one safely. Ask the shop.") } catch { tell("Couldn't get an answer. Try again in a moment.") }
}
const mic = async b => {
  if (listening) return api.dictation.stop()
  try { await api.dictation.start(); if (!$('mic')) api.dictation.stop() } catch (e) { if (e?.code === 'not_granted') { can = { ...can, mic: false }; draw() } else b.classList.remove('on') }
}
const pickPhoto = () => { const f = document.createElement('input'); f.type = 'file'; f.accept = 'image/*'; f.onchange = () => f.files[0] && loadPhoto(f.files[0]); f.click() }
const loadPhoto = async file => {
  try {
    const img = await createImageBitmap(file), k = Math.min(1, PHOTO_PX / Math.max(img.width, img.height)), c = document.createElement('canvas'); c.width = Math.round(img.width * k); c.height = Math.round(img.height * k)
    c.getContext('2d').drawImage(img, 0, 0, c.width, c.height); photo = await new Promise(r => c.toBlob(r, 'image/jpeg', 0.85)); set({ photo: c.toDataURL('image/jpeg', 0.6) })
  } catch { set({ note: '' }); $('live').textContent = "That photo didn't open." }
  draw()
}
const sound = async (id, b) => {
  if (b.classList.contains('on')) { b.classList.remove('on'); return stopSound() }
  const cv = panel.querySelector(`canvas[data-wave="${id}"]`); if (cv) cv.hidden = false
  b.classList.add('on')
  try { await playSound(id, { canvas: cv, onEnd: () => { b.classList.remove('on'); if (cv) cv.hidden = true } }) } catch { b.classList.remove('on') }
}
const paint = () => car?.setPaint(store.get().car.paint || 'white')
const openCase = (id, view = 'home') => { const c = store.get().cases.find(x => x.id === id); if (!c) return false; stopCall(); photo = null; if (S.view !== view) history[view === 'home' ? 'replaceState' : 'pushState'](null, '', `#${view}`); show({ ...FRESH, ...c.s, shop: isAgent(c.s.shop) ? c.s.shop : null, view, photo: null }); shop.enter(); return true }
// Another tab of this page changed something. If it's the problem that's open here too, carry on from there.
const adopt = () => { const c = S.id && store.get().cases.find(x => x.id === S.id); if (c) set({ ...c.s, shop: isAgent(c.s.shop) ? c.s.shop : S.shop }); else set({}); draw(); shop.connect() }
// Reloading on the mechanic page picks up the write-up you were in the middle of.
const lastWriteUp = () => { if (S.view !== 'shop' || S.mode) return false; const c = store.get().cases.find(x => isAgent(x.s.shop)); return !!c && openCase(c.id, 'shop') }
// A shop answered about a problem that isn't open right now.
const stash = (id, change) => { const c = store.get().cases.find(x => x.id === id); if (!c?.s.shop) return; const next = change(c.s.shop); if (next !== c.s.shop) { store.saveCase({ ...c, at: Date.now(), s: { ...c.s, shop: next } }); draw() } return c.s.shop }
const shop = createShop({ state: () => S, set, draw, aim: () => aim(), layout: () => layout(), save, plan: current, can: () => can, allow: more => { can = { ...can, ...more }; draw() }, api: () => api, car: () => car, garage: () => store.get().car, setCar, records: () => records(), checkOf: id => V.checkOf(S, id), danger: dangerFor, raise: d => raise(d), phone: () => phone(), go: v => { location.hash = v }, stash, tell: t => { $('live').textContent = t } })

const ACT = {
  problem: b => { const words = S.words || S.draft.trim(); local(b.dataset.id, [], { view: 'home', words, danger: S.danger || dangerFor(words) }) }, answer: b => answer(+b.dataset.i), back, restart, builtin: () => { stopCall(); S.keep ? putBack('') : guess({}) },
  result(b) {
    const p = current(), id = p.steps[S.at], r = b.dataset.r, sent = S.theirs.includes(id), off = S.results[id] === r && !sent, { [id]: _gone, ...rest } = S.results
    set({ results: off ? rest : { ...S.results, [id]: r }, theirs: S.theirs.filter(k => k !== id) }); save(); draw() // tapping the sender's answer makes it yours
    if (!off) panel.querySelector('[data-act="next"]')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' })
  },
  next() { const p = current(); set({ at: Math.min(S.at + 1, p.steps.length) }); save(); stepTo() }, goto: b => { set({ at: +b.dataset.i }); stepTo() },
  part: b => { if (b.dataset.id && car) { car.focus(b.dataset.id, PARTS[b.dataset.id][0]); if (phone()) scrollTo({ top: 0, behavior: 'smooth' }) } }, showpart: b => { set({ part: b.dataset.id }); show({}) },
  light(b) { set({ light: b.dataset.id }); draw(); $('lightinfo')?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }) }, fromlight: b => { const l = LIGHTS.find(x => x.id === b.dataset.id); jump('light', l.pick) },
  sound: b => sound(b.dataset.id, b), fromsound: b => { const s = SOUNDS.find(x => x.id === b.dataset.id); jump(s.p, s.a) },
  example, hear, hearstop: () => hearing?.stop(), hearwhen: b => { set({ hear: { when: b.dataset.id } }); draw() }, records, share, more: () => { set({ more: true }); draw() },
  sos: b => show({ sos: b.dataset.id }), copy, save: saveFile, lookup, refine, speak, mic, photo: pickPhoto, nophoto: () => { photo = null; set({ photo: null }); draw() },
  paint: b => { store.setCar({ ...store.get().car, paint: b.dataset.id }); paint(); draw() }, open: b => openCase(b.dataset.id, b.dataset.to), drop: b => { store.dropCase(b.dataset.id); draw() }, ...shop.acts
}
const stepTo = () => { draw(); aim(); if (phone()) scrollTo({ top: 0, behavior: 'smooth' }); else panel.querySelector('.dots')?.scrollIntoView({ block: 'start', behavior: 'smooth' }) }
const jump = (problem, a) => { history.replaceState(null, '', '#home'); set({ ...FRESH, view: 'home' }); local(problem, [{ q: 0, a }]) }

panel.addEventListener('click', e => { const b = e.target.closest('[data-act]'); if (b && !b.disabled) ACT[b.dataset.act]?.(b); const p = e.target.closest('button[data-pad]'); if (p && !p.disabled) shop.padTap(p) })
$('news').addEventListener('click', e => { const b = e.target.closest('[data-act=open]'); if (b) ACT.open(b) })
panel.addEventListener('submit', e => {
  e.preventDefault()
  if (e.target.id === 'vinform') return readVin()
  if (e.target.id === 'askform') { const w = $('words').value.trim(); if (!w && !photo) return $('words').focus(); return begin(w) }
  e.target.id === 'follow' ? followUp() : shop.submit(e.target)
})
panel.addEventListener('input', e => { if (e.target.id === 'words') S = { ...S, draft: e.target.value }; if (e.target.id === 'fq') S = { ...S, fq: e.target.value }; if (e.target.dataset.car) { store.setCar({ ...store.get().car, [e.target.dataset.car]: e.target.value }); set({ look: null, rec: null }) } })
panel.addEventListener('change', e => { if (e.target.id === 'c-power') draw(); if (e.target.dataset.pad) shop.padChange(e.target); if (e.target.dataset.who) shop.who(e.target) })
panel.addEventListener('keydown', e => { if (e.target.id === 'words' && e.key === 'Enter' && !e.shiftKey && !e.isComposing) { e.preventDefault(); e.target.form.requestSubmit() } })

const openLink = () => {
  const m = location.hash.match(/^#plan=(.+)$/); if (!m) return false
  const x = unpack(m[1], { problems: PROBLEMS, checks: CHECKS, danger: dangerFor }); history.replaceState(null, '', '#home'); if (!x) return false
  set({ ...FRESH, view: 'home', words: x.words, danger: x.danger }); local(x.problem, x.answers); set({ results: x.results, theirs: x.theirs, level: x.level }); save(); draw(); aim()
  if (!x.danger) ready().then(() => { const danger = dangerFor(x.words); if (danger && S.words === x.words && !S.danger) { set({ danger }); save(); draw(); aim() } }) // the reader may still be loading; it can only add a warning
  return true
}
const route = () => { if (openLink()) return; quiet(); if (S.hear.state) set({ hear: { when: S.hear.when } }); const v = location.hash.slice(1); show({ view: VIEWS.includes(v) ? v : 'home', sos: v === 'emergency' ? S.sos : '' }); if (v === 'shop' && !lastWriteUp()) shop.enter() }
addEventListener('hashchange', route)
document.querySelector('.brand').addEventListener('click', e => { e.preventDefault(); restart() })
$('nav').addEventListener('click', e => { if (e.target.closest('a')?.getAttribute('href') === location.hash) route() })

const boot = saved => {
  if (saved?.S) { const { busy, keep: _keep, ...x } = saved.S; S = { ...S, ...x, photo: null, busy: false }; if (busy) S = { ...S, ...FRESH, draft: S.words } }
  const v = location.hash.slice(1); if (VIEWS.includes(v)) set({ view: v })
  set({}); draw(); if (!openLink()) lastWriteUp()
}
self.claude?.hot?.snapshot?.(() => ({ S: { ...S, photo: null } }))
self.claude?.hot?.ready ? self.claude.hot.ready(boot) : boot(self.claude?.hot?.data)

// ---- the car comes after the words, so a slow connection never holds up the help
const noCar = () => { carFailed = true; document.body.classList.add('flat'); draw() }
const wireCar = () => {
  paint(); layout(); S.view === 'home' && !S.mode ? car.intro() : aim()
  car.onPick(id => { $('hint').style.opacity = 0; if (id && PARTS[id]) { if (S.view !== 'parts') { history.pushState(null, '', '#parts'); set({ view: 'parts' }) } show({ part: id }) } })
  let xr = false; $('xray').onclick = () => { xr = !xr; car.setXray(xr); $('xray').setAttribute('aria-pressed', xr) }
  $('hoodbtn').onclick = () => { const on = !car.isHoodOpen(); car.openHood(on); $('hoodbtn').setAttribute('aria-pressed', on) }
  $('zin').onclick = () => car.zoom(0.8); $('zout').onclick = () => car.zoom(1.25); $('whole').onclick = () => { car.reset(); $('hoodbtn').setAttribute('aria-pressed', false) }
}
import('./car3d.js').then(m => m.createCar($('stage'))).then(c => { car = c; c ? wireCar() : noCar() }).catch(e => { console.warn('First Look is running without the 3D car:', e?.message || 'it did not load'); noCar() })
addEventListener('scroll', () => document.body.classList.toggle('scrolled', scrollY > 4 && panel.getBoundingClientRect().top < $('top').offsetHeight), { passive: true }) // solid as soon as words slide under it
addEventListener('resize', () => { lastInset = ''; layout() })

// ---- extras that depend on where the page is open
const enable = (more, namespaces) => { can = { ...can, ...more }; api = { ...api, ...namespaces }; if (!(S.view === 'home' && S.busy)) draw() }
use('sample').then(async s => { if (!s) return; const l = await s.limits?.().catch(() => null); enable({ ai: true, photo: !!l?.images, web: !!l?.webSearch }, { sample: s }) })
use('tts').then(t => t && enable({ tts: true }, { tts: t }))
use('downloads').then(d => d && enable({ save: true }, { downloads: d }))
use('dictation').then(d => {
  if (!d) return
  let base = ''
  const write = t => { const w = $('words'); if (w) { w.value = `${base}${base && t ? ' ' : ''}${t}`; S = { ...S, draft: w.value } } }
  d.onPartial(({ text }) => write(text)); d.onFinal(({ text }) => { write(text); base = $('words')?.value || base })
  d.onState(({ state }) => { listening = state === 'listening'; if (listening) base = $('words')?.value.trim() || ''; $('mic')?.classList.toggle('on', listening) })
  enable({ mic: true }, { dictation: d })
})
store.connect(use)
shop.boot(() => store.get().cases)
warmUp()
if ('serviceWorker' in navigator && (location.protocol === 'https:' || new URLSearchParams(location.search).has('offline')) && !self.claude) navigator.serviceWorker.register('sw.js').catch(e => console.warn('Offline mode is off:', e?.message))
if (new URLSearchParams(location.search).has('debug')) self.firstLook = { state: () => S, get car() { return car } }
