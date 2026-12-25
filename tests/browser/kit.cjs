// What the shop tests share: a copy of the site, pretend phones, and the walk from a messy sentence to the write-up.
// Uses a made-up shop with a 555-01xx number. Nothing here can reach a real one.
const pw = require('playwright'), fs = require('fs'), os = require('os'), path = require('path'), root = path.join(__dirname, '..', '..') + path.sep
let base = ''
const noisy = /ERR_FAILED|ERR_INTERNET|car3d|nhtsa|net::|Failed to load resource/
const watch = (p, errs) => { p.on('pageerror', e => errs.push(e.message)); p.on('console', m => m.type() === 'error' && !noisy.test(m.text()) && errs.push(m.text())) }
const phone = { viewport: { width: 390, height: 844 }, hasTouch: true }, desktop = { viewport: { width: 1440, height: 900 } }
const device = async (b, size, errs, more = {}) => { const c = await b.newContext({ ...size, ...more }); await c.route('**/car3d.js', r => r.abort()); await c.route('**/*nhtsa*/**', r => r.abort()); const p = await c.newPage(); p.setDefaultTimeout(12000); watch(p, errs); return p }
const url = (hash = '', q = 'debug') => `${base}/index.html?${q}${hash}`

// From a messy sentence to the write-up. Answers what the agent asks and stops where it needs a place.
const toPlace = async (p, words = 'my 2014 honda civic grinds when i stop') => {
  await p.goto(url()); await p.fill('#words', words); await p.press('#words', 'Enter')
  for (let i = 0; i < 6 && !await p.locator('.verdict').count(); i++) { await p.locator('.opt,.verdict').first().waitFor(); if (!await p.locator('.verdict').count()) await p.locator('.opt').first().click() }
  await p.locator('[data-act=toshop]').click(); await p.locator('.move').waitFor()
  for (let i = 0; i < 6 && !await p.locator('#zipform').count(); i++) { const spot = p.locator('.w-fl'); if (await spot.count()) await spot.click(); else await p.locator('.move [data-act=fact]').first().click(); await p.waitForTimeout(60) }
  await p.locator('#zipform').waitFor()
}
const ownShop = async (p, name = 'Test Garage', number = '(614) 555-0142') => { await p.locator('.move [data-act=own]').click(); await p.fill('#own-name', name); await p.fill('#own-phone', number); await p.locator('#ownform .dark').click(); await p.locator('[data-act=copytext]').waitFor() }
const see = (p, text, where = 'main') => p.locator(where).getByText(text).first().waitFor()
// A pretend microphone that hears one of the app's own sounds.
const micFile = async b => {
  const p = await (await b.newContext()).newPage(); await p.goto(url())
  const b64 = await p.evaluate(async () => { const { renderSound } = await import('/js/sounds.js'), { data, len } = await renderSound('squeal'), R = 44100, n = R * 6, v = new DataView(new ArrayBuffer(44 + n * 2)), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))), L = Math.floor(len * R); s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, R, true); v.setUint32(28, R * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true); for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, (data[i % L] || 0) * 0.5)) * 32767, true); let o = ''; new Uint8Array(v.buffer).forEach(x => { o += String.fromCharCode(x) }); return btoa(o) })
  const file = path.join(os.tmpdir(), `first-look-shop-mic-${process.pid}.wav`); fs.writeFileSync(file, Buffer.from(b64, 'base64')); await p.context().close(); return file
}

// Runs the parts of one test file at the same time, each on its own pages.
const runAll = async (file, RUN, part = process.argv[2] || 'all') => {
  let bad = 0; const ok = (name, pass, more = '') => { if (!pass) { bad++; console.log(file, part, 'FAIL', name, more) } }
  const site = await (await import(`${root}server/dev.mjs`)).startSite({ root: process.env.SITE || root, port: 8700, tries: 60 }); base = `http://localhost:${site.address().port}`
  const b = await pw.chromium.launch(), names = part === 'all' ? Object.keys(RUN) : [part]
  await Promise.all(names.map(n => RUN[n](b, ok).catch(e => ok(`${n} got stuck`, false, e.message.split('\n').slice(0, 4).join(' ')))))
  await b.close(); site.close(); console.log(file, part, bad ? `${bad} failed` : 'ok'); process.exit(bad ? 1 : 0)
}
module.exports = { pw, fs, phone, desktop, device, watch, url, toPlace, ownShop, see, micFile, runAll, site: () => base }
