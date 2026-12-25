// The mailbox between a driver and a shop. It only ever holds locked text, for a week, and has no way to read it.
//   GET  /api/box            is anyone home?
//   GET  /api/box/ID?after=2 mail newer than number 2
//   POST /api/box/ID         add one locked message
// It takes a standard Request and gives a standard Response, so it runs the same on a laptop and on a host.
import { callerOf, createLimit } from './limits.mjs'

export const WEEK = 7 * 864e5, PER_DAY = 40e6 // characters the whole site takes in a day, so a week can never fill the disk
const MAX_MAIL = 60, MAX_BOX = 240000, SHORT = 2000, KEPT_FOR_SHORT = 40000, MAX_TEXT = 60000, MINUTE = 60000, HOUR = 60 * MINUTE, DAY = 24 * HOUR
// look: reading one box. all: reading any box. write: messages. open: first messages into an empty box, per hour.
// day: characters in a day, so it takes more than one caller to use up what the whole site has.
// A whole school on one address has to fit: reading is counted for each box, and every kid can open a few.
const LIMITS = { look: 90, all: 3000, write: 120, open: 300, day: PER_DAY / 5 }, PER = { open: HOUR, day: DAY }
const HEADERS = { 'content-type': 'application/json', 'cache-control': 'no-store', 'x-content-type-options': 'nosniff' }
const say = (status, body, more = {}) => new Response(JSON.stringify(body), { status, headers: { ...HEADERS, ...more } })
const slow = (error, seconds) => say(429, { error }, { 'retry-after': String(seconds) })
export const dayOf = t => Math.floor(t / DAY)
// Recordings can fill a box, but never so far that "tow it in" doesn't fit any more.
export const isFull = (mail, text) => mail.length >= MAX_MAIL || mail.reduce((sum, m) => sum + m.text.length, text.length) > MAX_BOX + (text.length <= SHORT ? KEPT_FOR_SHORT : 0)

// Keeps mail in memory. add() gives the message's number, or why not: 'full' (this box), 'slow' (this caller may not
// open another box yet) or 'later' (the whole site has had enough for today).
export const memoryStore = (now = Date.now, { perDay = PER_DAY } = {}) => {
  const boxes = new Map(), fresh = id => (boxes.get(id) || []).filter(m => m.until > now()); let day = { is: 0, used: 0 }, swept = now()
  const sweep = () => { swept = now(); for (const id of boxes.keys()) if (!fresh(id).length) boxes.delete(id) }
  return {
    async read(id, after) { return fresh(id).filter(m => m.n > after).map(m => [m.n, m.text]) },
    async add(id, text, { mayOpen = () => true } = {}) {
      const mail = fresh(id), n = (mail.at(-1)?.n || 0) + 1, today = dayOf(now()), used = day.is === today ? day.used : 0
      if (!mail.length && !mayOpen()) return 'slow'
      if (isFull(mail, text)) return 'full'
      if (used + text.length > perDay) return 'later'
      day = { is: today, used: used + text.length }; boxes.set(id, [...mail, { n, text, until: now() + WEEK }]); if (now() - swept > HOUR) sweep()
      return n
    }
  }
}

// Takes a message in a piece at a time and stops at the limit, whatever length the sender claims it has.
const readText = async req => {
  let size = 0, text = ''; const words = new TextDecoder()
  for await (const piece of req.body || []) { size += piece.length; if (size > MAX_TEXT) return null; text += words.decode(piece, { stream: true }) }
  return text
}
const NO = {
  full: () => say(409, { error: 'This box is full.' }), slow: () => slow('Too many new write-ups from here. Try again in an hour.', 3600),
  later: () => say(503, { error: 'The mailbox has had enough for today. Try again tomorrow.' }, { 'retry-after': '3600' })
}

export const createMailbox = ({ store = memoryStore(), now = Date.now, limits = {}, log = console.error } = {}) => {
  const max = { ...LIMITS, ...limits }, limit = Object.fromEntries(Object.keys(LIMITS).map(k => [k, createLimit({ max: max[k], per: PER[k] || MINUTE, now })]))
  const read = async (id, who, after) => limit.all.hit(who) || limit.look.hit(`${who} ${id}`) ? slow('Too many looks. Wait a minute.', 60) : say(200, { mail: await store.read(id, after) })
  const write = async (id, who, req) => {
    if (limit.write.hit(who)) return slow('Too many messages. Wait a minute.', 60)
    if (['cross-site', 'same-site'].includes(req.headers.get('sec-fetch-site'))) return say(403, { error: 'Mail can only be sent from First Look.' })
    const text = Number(req.headers.get('content-length')) > MAX_TEXT ? null : await readText(req)
    if (text === null) return say(413, { error: 'That message is too long.' })
    if (!/^[\w-]+$/.test(text)) return say(400, { error: 'Only locked messages can be left here.' })
    if (limit.day.hit(who, text.length)) return slow('Too much mail from here today. Try again tomorrow.', 3600)
    const n = await store.add(id, text, { mayOpen: () => !limit.open.hit(who) })
    return typeof n === 'number' ? say(201, { n }) : NO[n]()
  }
  return async (req, ip) => {
    const url = new URL(req.url), who = callerOf(ip), id = url.pathname.match(/^\/api\/box\/([\w-]{22})$/)?.[1]
    if (url.pathname === '/api/box' && req.method === 'GET') return say(200, { ok: true })
    if (!id) return say(404, { error: 'No such box.' })
    if (!['GET', 'POST'].includes(req.method)) return say(405, { error: 'Only GET and POST work here.' }, { allow: 'GET, POST' })
    try { return await (req.method === 'GET' ? read(id, who, Math.max(0, parseInt(url.searchParams.get('after'), 10) || 0)) : write(id, who, req)) }
    catch (e) { log('mailbox:', e?.message); return say(503, { error: 'The mailbox is having trouble. Try again.' }) }
  }
}
