// The new powers, end to end. node tests/browser/powers.cjs <safety|records|listen|offline|axe> [width height]
const pw = require('playwright'), fs = require('fs'), os = require('os'), path = require('path')
const [, , part, W = 1280, H = 800] = process.argv, U = 'http://localhost:8655/index.html?debug'; let bad = 0
const ok = (n, v, x = '') => { if (!v) { bad++; console.log(part, 'FAIL', n, x) } }
const GPU = ['--use-angle=metal', '--enable-gpu', '--ignore-gpu-blocklist'], size = { viewport: { width: +W, height: +H } }
const watch = p => { const e = []; p.on('pageerror', x => e.push(x.message)); p.on('console', m => m.type() === 'error' && !/ERR_FAILED|ERR_INTERNET|car3d/.test(m.text()) && e.push(m.text())); return e }
const noCar = c => c.route('**/car3d.js', r => r.abort())

const RUN = {
  async safety() { // the paths where a wrong turn could hurt someone
    const b = await pw.chromium.launch(), c = await b.newContext(size); await noCar(c); const p = await c.newPage(), errs = watch(p); p.setDefaultTimeout(9000); const type = async t => { await p.locator('.brand').click(); await p.fill('#words', t); await p.press('#words', 'Enter') }
    await p.goto(U); const out = async n => { await p.locator('.v2').waitFor(); ok(n, /fresh air/.test(await p.locator('.step h2').innerText()) && await p.locator('.dots button').count() === 2 && !await p.locator('.opt').count()) }
    for (const t of ['my car wont start and i smell gas', 'gas is leaking', 'flames from the hood', "my engine won't stop smoking"]) { await type(t); await out(t) }
    await p.locator('.brand').click(); await p.fill('#words', 'i smell gas'); await p.locator('.chips [data-act=problem]').first().click(); await out('typed words count when a button is tapped')
    // finish a shared plan with a hazard, reload, and reopen it: still red
    const code = Buffer.from(JSON.stringify({ v: 1, p: 'shake', w: 'it shakes', a: [[0, 0]], r: { lugs: 'bad' }, d: '' })).toString('base64url'); await p.goto(U + '&3#plan=' + code); await p.locator('.opt,.verdict').first().waitFor(); for (let i = 0; i < 5 && !await p.locator('.verdict').count(); i++) await p.locator('#panel .opt').first().click(); ok('shared hazard is red', await p.locator('.v2').count() === 1); await p.goto(U + '&4#home'); await p.locator('[data-act=open]').first().click(); ok('still red after a reload', await p.locator('.v2').count() === 1)
    await p.goto(U + '&5#plan=' + Buffer.from('{"v":1,"p":"constructor","a":[]}').toString('base64url')); await p.locator('#words').waitFor(); ok('bad link leaves the app working', await p.evaluate(() => !!window.firstLook))
    await p.goto(U + '&6#car'); await p.selectOption('#c-power', 'hybrid'); await p.evaluate(() => { location.hash = 'home' }); await p.locator('[data-act=more]').click(); await p.getByRole('button', { name: 'Strange noise' }).click(); for (let i = 0; i < 6 && !await p.locator('.verdict').count(); i++) await p.locator('.unsure').click(); ok('orange cable warning on a hybrid', await p.locator('.orange').count() === 1)
    ok('console clean', !errs.length, errs.join(' | ')); await b.close()
    // leave while the microphone question is still up: it must never start recording
    const b2 = await pw.chromium.launch(), c2 = await b2.newContext(size); await noCar(c2); const q = await c2.newPage(); await q.addInitScript(() => { window.stopped = 0; navigator.mediaDevices.getUserMedia = () => new Promise(r => { window.allow = () => r({ getTracks: () => [{ stop: () => { window.stopped++ } }] }) }) })
    await q.goto(U + '#sounds'); await q.locator('[data-act=hear]').click(); await q.evaluate(() => { location.hash = 'lights' }); await q.waitForTimeout(150); await q.evaluate(() => window.allow()); await q.waitForTimeout(150); ok('microphone let go after leaving', await q.evaluate(() => window.stopped) === 1); await b2.close()
  },
  async records() { // real answers from the live government service, then the same screens when it is down
    const b = await pw.chromium.launch(), c = await b.newContext(size); await noCar(c); const p = await c.newPage(), errs = watch(p); p.setDefaultTimeout(20000)
    await p.goto(U + '#car'); await p.fill('#vin', '1HGCM82633A00435O'); await p.locator('#vinform button').click(); ok('bad VIN explained', /never has I, O or Q/.test(await p.locator('#vinsay').innerText()))
    await p.fill('#vin', '1HGCM82633A004352'); await p.locator('#vinform button').click(); await p.waitForFunction(() => /2003 Honda Accord/i.test(document.querySelector('#vinsay').textContent)); ok('VIN fills the car', await p.inputValue('#c-model') === 'Accord')
    await p.locator('.recs').waitFor(); const n = +(await p.locator('.stat b').first().innerText()); ok('owner reports', n > 50, n); ok('recalls', await p.locator('.rec').count() > 0)
    await p.goto(U + '#home'); await p.fill('#words', 'my brakes squeak when i stop'); await p.press('#words', 'Enter'); for (let i = 0; i < 5 && !await p.locator('.verdict').count(); i++) await p.locator('.opt').first().click()
    ok('plan shows reports for this problem', /about this area/.test(await p.locator('.stat').innerText()))
    // share the plan, open it as someone else
    await c.grantPermissions(['clipboard-read', 'clipboard-write']); await p.locator('.pick button').nth(1).click(); await p.locator('[data-act=share]').click(); const url = await p.evaluate(() => navigator.clipboard.readText()); ok('link made', /#plan=/.test(url) && url.length < 1800, url.length)
    const c2 = await b.newContext(size); await noCar(c2); const q = await c2.newPage(), e2 = watch(q); await q.goto(url); await q.locator('.verdict').waitFor(); ok('link opens the same plan', await q.locator('.verdict h2').innerText() === await p.locator('.verdict h2').innerText() && await q.locator('.dots .bad').count() === 1)
    await q.goto(U.replace('?debug', '?x') + '#plan=eyJ2IjoxfQ'); await q.locator('#words').waitFor(); ok('broken link is harmless', true)
    await c.route('**/*nhtsa*/**', r => r.abort()); await p.goto(U + '&2#car'); await p.waitForTimeout(200); const go = p.locator('[data-act=records]'); if (await go.count()) await go.click(); await p.getByText("Couldn't reach the government records").waitFor(); ok('says so when it is down', true)
    ok('console clean', !errs.length && !e2.length, [...errs, ...e2].join(' | ')); await b.close()
  },
  async listen() { // plays a known noise into a pretend microphone
    const b0 = await pw.chromium.launch(), p0 = await b0.newPage(); await p0.goto(U); const wav = path.join(os.tmpdir(), 'first-look-mic.wav')
    const b64 = await p0.evaluate(async () => { const { renderSound } = await import('/js/sounds.js'), { data, len } = await renderSound('squeal'), R = 44100, n = R * 12, v = new DataView(new ArrayBuffer(44 + n * 2)), s = (o, t) => [...t].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0))); s(0, 'RIFF'); v.setUint32(4, 36 + n * 2, true); s(8, 'WAVEfmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true); v.setUint32(24, R, true); v.setUint32(28, R * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true); s(36, 'data'); v.setUint32(40, n * 2, true); const L = Math.floor(len * R); for (let i = 0; i < n; i++) v.setInt16(44 + i * 2, Math.max(-1, Math.min(1, (data[i % L] || 0) * 0.6 + (Math.random() - 0.5) * 0.02)) * 32767, true); let o = ''; new Uint8Array(v.buffer).forEach(x => { o += String.fromCharCode(x) }); return btoa(o) }); await b0.close(); fs.writeFileSync(wav, Buffer.from(b64, 'base64'))
    const b = await pw.chromium.launch({ args: ['--use-fake-ui-for-media-stream', '--use-fake-device-for-media-stream', `--use-file-for-fake-audio-capture=${wav}`] }), c = await b.newContext({ ...size, permissions: ['microphone'] }); await noCar(c); const p = await c.newPage(), errs = watch(p); p.setDefaultTimeout(30000)
    let sent = 0; p.on('request', r => { if (r.method() !== 'GET') sent++ })
    await p.goto(U + '#sounds'); await p.locator('[data-act=hear]').click(); await p.getByText('Listening').waitFor(); await p.waitForTimeout(2500)
    ok('draws the sound', await p.evaluate(() => { const c = document.getElementById('scope'), d = c.getContext('2d').getImageData(c.width / 2, 0, c.width / 2, c.height).data; let n = 0; for (let i = 0; i < d.length; i += 4) if (d[i] > 90) n++; return n > 400 })); if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT })
    await p.locator('.snd.hit').first().waitFor(); const first = await p.locator('.snd.hit b').first().innerText(); console.log('  heard:', await p.locator('.snd.hit b').allInnerTexts()); ok('finds the noise', /squeal|screech/i.test(first), first); ok('nothing was uploaded', sent === 0)
    if (process.env.SHOT) await p.screenshot({ path: process.env.SHOT.replace('.png', '-done.png') }); await p.locator('.snd.hit [data-act=fromsound]').first().click(); ok('goes on to the plan', await p.locator('.opt,.verdict').count()); ok('console clean', !errs.length, errs.join(' | ')); await b.close()
    const b3 = await pw.chromium.launch({ args: ['--deny-permission-prompts'] }), c3 = await b3.newContext(size); await noCar(c3); const q = await c3.newPage(); await q.goto(U + '#sounds'); await q.locator('[data-act=hear]').click(); await q.getByText(/microphone is off|Couldn't use a microphone/).waitFor(); ok('no microphone is explained', true); await b3.close()
  },
  async offline() { // open it once, lose the signal, open it again
    const b = await pw.chromium.launch({ args: GPU }), c = await b.newContext(size), p = await c.newPage(); p.setDefaultTimeout(25000); await p.goto('http://localhost:8655/index.html?debug&offline'); await p.evaluate(() => navigator.serviceWorker.ready); await p.waitForFunction(() => navigator.serviceWorker.controller)
    await c.setOffline(true); await p.reload(); const errs = watch(p); await p.locator('#words').waitFor(); await p.waitForFunction(() => window.firstLook?.car, null, { timeout: 20000 }); ok('3D car with no signal', true)
    await p.fill('#words', 'the thing i press to stop feels squishy'); await p.press('#words', 'Enter'); await p.locator('.stopbar,.v2').first().waitFor(); ok('understands with no signal', /brake/i.test(await p.locator('#panel').innerText())); ok('console clean', !errs.length, errs.join(' | ')); await b.close()
  },
  async axe() {
    const b = await pw.chromium.launch(), c = await b.newContext({ ...size, reducedMotion: 'reduce' }); await noCar(c); const p = await c.newPage(); await p.goto(U); await p.waitForTimeout(400)
    const check = async n => { if (!await p.evaluate(() => !!window.axe)) await p.evaluate(fs.readFileSync(require.resolve('axe-core/axe.min.js'), 'utf8')); const v = await p.evaluate(() => axe.run(document, { runOnly: ['wcag2a', 'wcag2aa', 'wcag21aa', 'wcag22aa'] }).then(r => r.violations.map(x => `${x.id}: ${x.nodes.slice(0, 3).map(n => `${n.target} ${n.any[0]?.data?.contrastRatio || ''}`).join(', ')}`))); ok(n, !v.length, v.join(' | ')) }
    await check('home'); await p.fill('#words', 'brakes grind'); await p.press('#words', 'Enter'); await p.waitForTimeout(300); await check('question'); for (let i = 0; i < 5 && !await p.locator('.verdict').count(); i++) await p.locator('.opt').first().click(); await check('plan'); await p.locator('.pick button').nth(1).click(); await check('found')
    for (const v of ['lights', 'sounds', 'parts', 'car', 'emergency', 'sources']) { await p.evaluate(h => { location.hash = h }, v); await p.waitForTimeout(250); if (v === 'lights') await p.locator('.lamps button').nth(2).click(); if (v === 'emergency') await p.locator('.elist button').nth(1).click(); await check(v) } await b.close()
  }
}
RUN[part]().catch(e => { bad++; console.log(part, 'CRASH', e.message.split('\n').slice(0, 3).join(' | ')) }).finally(() => { console.log(part, bad ? `${bad} problems` : 'ALL OK'); process.exit(bad ? 1 : 0) })
