// Carries locked messages between a driver and a shop. Uses the mailbox when the site has one, and always tries the
// other tabs in this browser. A message written with no signal stays in line and goes out when it can.
import { openBox, isKey } from './box.js'
import { readMessage } from './talk.js'

const PACE = [2500, 2500, 2500, 4000, 4000, 8000, 15000]
const REFUSED = [400, 409, 413] // trying the same message again would never work
const here = () => globalThis.location?.href
// Does this site have a mailbox? Yes, no, or null when nobody can tell yet: no signal, or a server having a bad minute.
export const hasMailbox = async (base = here(), fetcher = fetch) => {
  try { const r = await fetcher(new URL('api/box', base).href); return r.status >= 500 || r.status === 429 ? null : r.ok && (await r.json()).ok === true } catch (e) { return e instanceof SyntaxError ? false : null } // a web page instead of an answer means no
}
const thisPageOnly = () => { let all = []; return { all: () => all, add: m => { all = [...all, m] }, drop: id => { all = all.filter(m => m.id !== id) } } }

// live: the answer to hasMailbox. With null it keeps asking, and whatever is said meanwhile waits in line.
// sure: a link to this box was handed out, so there is a mailbox. Whatever else answers is in the way (a Wi-Fi sign-in
// page, a site being updated), and it keeps trying.
// echo: also hand back what this side said before, for a page that keeps nothing itself.
// line: what is waiting to go out, best kept somewhere that outlives this page (see outbox.js). It is read again every
// time, because another tab may be adding to the same one, or may have closed with something still on it.
// onLost: this box can't take the message, now or later, so somebody has to pick up the phone.
export const createMail = ({ key, side, base = here(), live = true, sure = false, echo = false, line = thisPageOnly(), pace = PACE, fetcher = (...a) => fetch(...a), Channel = globalThis.BroadcastChannel, onMail = () => {}, onWaiting = () => {}, onLost = () => {}, onRound = () => {}, onMailbox = () => {} }) => {
  const seen = new Set(line.all().map(m => m.id)); let has = sure ? live || null : live, after = 0, quiet = 0, timer = 0, on = false, leaving = false, tab = null, busy = null
  const tell = (f, x) => { if (!leaving) f(x) } // after hanging up, nothing said on this line may reach the next conversation
  const ready = openBox(key).then(box => {
    if (Channel) { tab = new Channel(`first-look-${box.id}`); tab.unref?.(); tab.onmessage = e => take(box, e.data) }
    return { box, url: base && new URL(`api/box/${box.id}`, base).href }
  })
  const take = async (box, sealed) => {
    const m = readMessage(await box.unlock(sealed)); if (!m || (m.from === side && !echo) || seen.has(m.id)) return false
    seen.add(m.id); tell(onMail, m); return true
  }
  const findOut = async () => {
    const is = await hasMailbox(base, fetcher); if (is === null || (sure && !is)) throw new Error('no signal')
    has = is; if (!has) tell(onWaiting, []); tell(onMailbox, has)
  }
  // One at a time and in order. The first failure stops the line, and the next round tries again.
  const push = async () => {
    const { box, url } = await ready
    for (let m = line.all()[0]; m; m = line.all()[0]) {
      const r = await fetcher(url, { method: 'POST', body: await box.lock(m), headers: { 'content-type': 'text/plain' } })
      if (!r.ok && !REFUSED.includes(r.status)) throw new Error(`mailbox ${r.status}`)
      line.drop(m.id); tell(onWaiting, line.all()); if (!r.ok) tell(onLost, m)
    }
  }
  const pull = async () => {
    const { box, url } = await ready, r = await fetcher(`${url}?after=${after}`); if (!r.ok) throw new Error(`mailbox ${r.status}`)
    let fresh = false; for (const [n, sealed] of (await r.json()).mail) { after = Math.max(after, n); fresh = await take(box, sealed) || fresh }
    return fresh
  }
  const once = async () => {
    try {
      if (has === null) await findOut()
      if (has === false) return
      await push(); if (leaving) return stop()
      quiet = await pull() ? 0 : quiet + 1; tell(onRound, true)
    } catch { quiet++; tell(onRound, false) }
  }
  const round = () => busy ??= once().finally(() => { busy = null })
  const plan = () => { clearTimeout(timer); if (on && has !== false) timer = setTimeout(async () => { if (!globalThis.document?.hidden) await round(); plan() }, pace[Math.min(quiet, pace.length - 1)]) }
  const wake = () => { if (on && has !== false && !document.hidden) { quiet = 0; round().then(plan) } }
  const stop = () => { on = false; leaving = true; clearTimeout(timer); globalThis.document?.removeEventListener('visibilitychange', wake); ready.then(() => { tab?.close(); tab = null }) }
  const send = async m => {
    seen.add(m.id); if (has !== false) { line.add(m); tell(onWaiting, line.all()) } // kept first, before anything that takes time
    const { box } = await ready; tab?.postMessage(await box.lock(m)); if (has === false) return
    quiet = 0; if (on) { await busy; await round(); plan() }
  }
  return {
    ready, send, stop,
    start() { if (on) return; on = true; if (has === false) return; globalThis.document?.addEventListener('visibilitychange', wake); round().then(plan) },
    // One last thing to say, or just what was left, then hang up. With no signal it stays on the line until it's out.
    async finish(m) { leaving = true; if (m) await send(m); if (has === false || !line.all().length) stop() }
  }
}

// ---- links. Everything private sits after the #, the part a browser never sends to a server.
export const shopLink = (base, key, code = '') => new URL(`shop.html#${key}${code && `.${code}`}`, base).href
export const readShopLink = hash => { const m = /^#([\w-]{22})(?:\.([\w-]+))?$/.exec(hash || ''); return m && isKey(m[1]) ? { key: m[1], code: m[2] || '' } : null }
