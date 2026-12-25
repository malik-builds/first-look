// The whole site as one function: a standard Request in, a standard Response out. The laptop version (dev.mjs) and the
// hosted version (deploy.mjs) both use it, so what was tested here is what runs there.
import { createReadStream } from 'node:fs'
import { stat } from 'node:fs/promises'
import { extname, join, resolve, sep } from 'node:path'
import { Readable } from 'node:stream'

const TYPES = { '.html': 'text/html; charset=utf-8', '.js': 'text/javascript; charset=utf-8', '.mjs': 'text/javascript; charset=utf-8', '.css': 'text/css; charset=utf-8', '.json': 'application/json', '.webmanifest': 'application/manifest+json', '.svg': 'image/svg+xml', '.png': 'image/png', '.webp': 'image/webp', '.jpg': 'image/jpeg', '.woff2': 'font/woff2', '.glb': 'model/gltf-binary', '.wasm': 'application/wasm', '.onnx': 'application/octet-stream', '.bin': 'application/octet-stream' }
const PUBLIC = ['js', 'css', 'assets', 'vendor'], PAGES = ['index.html', 'shop.html', 'sw.js', 'manifest.webmanifest'] // all a browser may read
const SAFE = { 'x-content-type-options': 'nosniff', 'referrer-policy': 'no-referrer', 'x-frame-options': 'DENY', 'permissions-policy': 'microphone=(self), geolocation=(self), camera=(self), payment=(), usb=()' }

const fileFor = (root, path) => {
  let name; try { name = decodeURIComponent(path) } catch { return null }
  if (name.includes('\0') || name.split(/[/\\]/).some(p => p.startsWith('.'))) return null
  const parts = name.split('/').filter(Boolean), full = resolve(join(root, name === '/' ? 'index.html' : name))
  const open = parts.length > 1 ? PUBLIC.includes(parts[0]) : !parts.length || PAGES.includes(parts[0])
  return full.startsWith(resolve(root) + sep) && open && TYPES[extname(full)] ? full : null
}
const plain = (status, text) => new Response(text, { status, headers: { 'content-type': 'text/plain; charset=utf-8', ...SAFE } })

export const createSite = ({ root, mailbox, log = console.error }) => async (req, who) => {
  try {
    const path = new URL(req.url).pathname
    if (path === '/api/box' || path.startsWith('/api/box/')) return await mailbox(req, who)
    if (!['GET', 'HEAD'].includes(req.method)) return plain(405, 'Only GET works here.')
    const file = fileFor(root, path), info = file && await stat(file).catch(() => null)
    if (!info?.isFile()) return plain(404, 'Not here.')
    const changed = Math.floor(info.mtimeMs / 1000) * 1000, headers = { 'last-modified': new Date(changed).toUTCString(), 'cache-control': 'no-cache', ...SAFE }
    if (Date.parse(req.headers.get('if-modified-since')) >= changed) return new Response(null, { status: 304, headers })
    const stream = req.method === 'HEAD' ? null : createReadStream(file); stream?.on('error', e => log('site:', e.message))
    return new Response(stream && Readable.toWeb(stream), { headers: { ...headers, 'content-type': TYPES[extname(file)], 'content-length': String(info.size) } })
  } catch (e) { log('site:', e?.message); return plain(500, 'Something went wrong.') }
}
