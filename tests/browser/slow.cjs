// A computer with no graphics chip still gets the words right away, and still gets the car. node tests/browser/slow.cjs
// The test browser draws with the processor, so it is that computer. "hidden" says it has a chip, so the app has to notice by itself.
const { pw, desktop, watch } = require('./kit.cjs')
const WAIT_MS = { known: 15000, hidden: 45000 }, SHARED = 3 // the hidden one has to live through a few slow frames first
const run = async (b, port, kind, ok) => {
  const errs = [], c = await b.newContext(desktop), p = await c.newPage(); watch(p, errs); p.setDefaultTimeout(WAIT_MS[kind] * SHARED)
  if (kind === 'hidden') await p.addInitScript(() => { const was = WebGL2RenderingContext.prototype.getParameter; WebGL2RenderingContext.prototype.getParameter = function (x) { return x === 0x9246 ? 'Some Graphics Chip' : was.call(this, x) } })
  await p.goto(`http://localhost:${port}/index.html`); await p.waitForFunction(() => document.querySelector('#stage canvas') || document.body.classList.contains('flat')); const t = Date.now()
  await p.locator('.example').click(); await p.locator('.opt').first().waitFor(); const took = Date.now() - t; ok(`${kind}: the example answers in time`, took < WAIT_MS[kind], `${took} ms`)
  for (let i = 0; i < 5 && !await p.locator('.verdict').count(); i++) { await p.locator('.opt').first().click(); await p.waitForTimeout(400) } await p.locator('.verdict').first().waitFor(); await p.waitForTimeout(1500); ok(`${kind}: the car is still there`, await p.locator('#stage canvas').isVisible()); ok(`${kind}: console clean`, !errs.length, errs.join(' | ')); console.log(`slow ${kind} ${took} ms`); if (process.env.SHOTS) await p.screenshot({ path: `${process.env.SHOTS}/slow-${kind}.jpg`, type: 'jpeg' }); await c.close()
}
;(async () => {
  let bad = 0; const ok = (name, pass, more = '') => { if (!pass) { bad++; console.log('slow FAIL', name, more) } }, b = await pw.chromium.launch(), port = process.env.PORT || 8655
  for (const kind of ['known', 'hidden']) await run(b, port, kind, ok).catch(e => ok(`${kind} got stuck`, false, e.message.split('\n')[0]))
  await b.close(); console.log(bad ? `${bad} failed` : 'slow ok'); process.exit(bad ? 1 : 0)
})()
