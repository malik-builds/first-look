// Runs First Look on this computer: the pages and the mailbox on one address. No installs.
//   npm start            http://localhost:8655, or the next free port
//   npm start 8700       starts looking at 8700
import { createServer } from 'node:http'
import { Readable } from 'node:stream'
import { fileURLToPath } from 'node:url'
import { createMailbox } from './mailbox.mjs'
import { createSite } from './site.mjs'

const PORT = 8655, HOST = '127.0.0.1', MAX_BODY = 61000, TRIES = 10
const bodyOf = async req => { const parts = []; let size = 0; for await (const c of req) { size += c.length; if (size > MAX_BODY) return null; parts.push(c) } return Buffer.concat(parts) }

export const startSite = ({ root, port = PORT, host = HOST, tries = 0, log = console.error, mailbox = createMailbox({ log }) }) => new Promise((ready, fail) => {
  const answer = createSite({ root, mailbox, log })
  const site = createServer(async (req, res) => {
    try {
      const body = req.method === 'POST' ? await bodyOf(req) : undefined; if (body === null) { res.writeHead(413, { 'content-type': 'text/plain', connection: 'close' }); return res.end('That message is too long.', () => req.destroy()) } // the rest of it is still coming, so hang up
      const r = await answer(new Request(new URL(req.url.replace(/^\/+/, '/'), `http://${host}`), { method: req.method, headers: req.headers, body }), req.socket.remoteAddress)
      res.writeHead(r.status, Object.fromEntries(r.headers)); if (!r.body) return res.end()
      Readable.fromWeb(r.body).on('error', e => { log('site:', e.message); res.destroy() }).pipe(res)
    } catch (e) { log('site:', e?.message); if (!res.headersSent) { res.writeHead(400); res.end() } else res.destroy() }
  })
  let left = tries
  site.on('error', e => { if (e.code !== 'EADDRINUSE' || !left) return fail(e); left--; site.listen(++port, host) })
  site.on('listening', () => ready(site)); site.listen(port, host)
})

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const site = await startSite({ root: fileURLToPath(new URL('../', import.meta.url)), port: Number(process.argv[2]) || PORT, tries: TRIES })
  process.stdout.write(`First Look is running at http://localhost:${site.address().port}\n`)
}
