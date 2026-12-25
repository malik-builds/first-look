// Nothing said to a shop may get lost, and nothing said for one shop may reach another. Bugs from the second and third review.
// node tests/browser/lost.cjs <weak|unsure|left|closed|tabs|typed|told|full|moved|blocked|again|all>
const { phone, device, url, toPlace, ownShop, see, runAll } = require('./kit.cjs')

const CLIP = { permissions: ['clipboard-read', 'clipboard-write'], reducedMotion: 'reduce' }, linkIn = async p => (await p.locator('.note').textContent()).match(/https?:\S+shop\.html#[\w-]+/)[0]
const SAFE = 'my 2014 honda civic makes a squeak when i turn the wheel' // fine to drive until somebody says otherwise
const noText = p => p.addInitScript(() => addEventListener('click', e => { if (e.target.closest('a[href^="sms:"],a[href^="tel:"]')) e.preventDefault() }, true)) // taps count, but no messages app opens
const cut = p => p.context().route('**/api/**', r => r.abort()), back = p => p.context().unroute('**/api/**')
const copySent = async p => { await p.locator('[data-act=copytext]').click(); await p.locator('[data-act=sent]').click(); await p.locator('.thread,[data-step=wait]').first().waitFor() }
const driver = async (b, errs, words) => { const d = await device(b, phone, errs, CLIP); await noText(d); await toPlace(d, words); await ownShop(d); return d }
const shopPage = async (b, errs, link) => { const s = await device(b, phone, errs); await s.goto(link); return s }

const RUN = {
  async weak(b, ok) { // the text goes out, the write-up can't yet, and the phone throws the page away
    const errs = [], d = await driver(b, errs), link = await linkIn(d); await cut(d); await d.locator('[data-act=textit]').click(); await see(d, 'Did it go out?'); await d.waitForTimeout(300); await see(d, /^No signal/); ok('it says the link is still empty', true)
    await d.goto('about:blank'); await back(d); await d.goto(url()); const s = await shopPage(b, errs, link); await s.locator('.paper').waitFor(); ok('the write-up still gets there', true); ok('console clean', !errs.length, errs.join(' | '))
  },
  async unsure(b, ok) { // the phone reloads the page while you're in your messages app
    const errs = [], d = await driver(b, errs), link = await linkIn(d); await d.locator('[data-act=textit]').click(); await see(d, 'Did it go out?'); await d.waitForTimeout(500); await d.reload(); await see(d, 'Did it go out?'); await d.locator('[data-act=sent]').click()
    const s = await shopPage(b, errs, link); await s.fill('#d-note', 'Bring it by'); await s.locator('form[data-pad=note] button').click(); await see(d, 'Bring it by'); ok('their answer shows up', true); ok('console clean', !errs.length, errs.join(' | '))
  },
  async left(b, ok) { // no signal, so you try someone else and close the page
    const errs = [], d = await driver(b, errs), link = await linkIn(d); await cut(d); await copySent(d); await d.locator('[data-act=another]').click(); await d.locator('#zipform').waitFor(); await d.waitForTimeout(200)
    await d.goto('about:blank'); await back(d); await d.goto(url()); const s = await shopPage(b, errs, link); await s.locator('.paper').waitFor(); await see(s, /went with another shop/, '.thread'); ok('the first shop gets the write-up and the goodbye', true); await d.waitForTimeout(400)
    ok('and the phone keeps nothing', await d.evaluate(() => !Object.keys(localStorage).some(k => /outbox/.test(k)))); ok('console clean', !errs.length, errs.join(' | '))
  },
  async closed(b, ok) { // the shop answers in a dead spot and closes the page
    const errs = [], d = await driver(b, errs, SAFE), link = await linkIn(d); await copySent(d); const s = await shopPage(b, errs, link); await s.locator('.paper').waitFor(); await cut(s); await s.locator('.k-tow').click(); await see(s, /^No signal/, '#desk'); await s.goto('about:blank'); await back(s)
    ok('nothing got through yet', !await d.locator('.halt').count()); await s.goto(link); await see(d, "Don't drive it."); ok('the driver hears it once they open it again', true); await s.waitForTimeout(3000); ok('and it shows once', await s.locator('.thread .shop').count() === 1, await s.locator('.thread').innerText()); ok('console clean', !errs.length, errs.join(' | '))
  },
  async tabs(b, ok) { // the same problem open twice. What one tab hears, the other can't undo.
    const errs = [], one = await driver(b, errs, SAFE), link = await linkIn(one); await copySent(one); const two = await one.context().newPage(); two.setDefaultTimeout(12000); two.on('pageerror', e => errs.push(e.message)); await two.goto(url('#shop')); await two.locator('.move').waitFor()
    await two.getByText('They called or texted me back').click(); await two.locator('main .k-tow').click(); await see(two, "Don't drive it."); await see(one, "Don't drive it."); ok('both tabs turn red', true)
    const s = await shopPage(b, errs, link); await s.fill('#d-note', 'Any time today'); await s.locator('form[data-pad=note] button').click(); await see(one, 'Any time today'); await see(two, 'Any time today'); await one.reload(); await one.locator('.move').waitFor(); ok('and it stays red', await one.locator('.halt').count() === 1); ok('with everything that was said', await one.locator('.thread li').count() === 2, await one.locator('main').innerText()); ok('console clean', !errs.length, errs.join(' | '))
  },
  async typed(b, ok) { // half a message to one shop, then a tap over to another
    const errs = [], d = await driver(b, errs, 'my 2014 honda civic squeaks when i stop'), link = await linkIn(d); await copySent(d); await toPlace(d, 'my 2014 honda civic shakes on the highway'); await ownShop(d); await copySent(d); await d.fill('#back', 'meant for the second shop')
    const s = await shopPage(b, errs, link); await s.fill('#d-note', 'Call me when you can'); await s.locator('form[data-pad=note] button').click(); await see(d, 'Test Garage answered', '#news'); ok('it waits while you type', await d.inputValue('#back') === 'meant for the second shop'); await d.locator('#news button').click(); await see(d, 'Call me when you can')
    ok("the first shop's box is empty", !await d.locator('#back').count() || await d.inputValue('#back') === '', await d.locator('#back').inputValue().catch(() => '')); ok('console clean', !errs.length, errs.join(' | '))
  },
  async told(b, ok) { // a shop said tow it, and you ask your dad to have a look
    const errs = [], d = await driver(b, errs, SAFE); await copySent(d); await d.getByText('They called or texted me back').click(); await d.locator('main .k-tow').click(); await see(d, "Don't drive it."); await d.locator('[data-act=toplan]').click(); await d.locator('.v2').waitFor(); await d.evaluate(() => { navigator.share = undefined }); await d.locator('[data-act=share]').click(); await d.getByText(/^Link copied/).first().waitFor()
    const link = await d.evaluate(() => navigator.clipboard.readText()), dad = await device(b, phone, errs); await dad.goto(link); await dad.locator('.verdict').waitFor(); ok('it is red for them too', await dad.locator('.v2').count() === 1, await dad.locator('.verdict').innerText()); ok('and says why', /person who sent/i.test(await dad.locator('.verdict').innerText())); await dad.reload(); await dad.locator('.resume button').click(); await dad.locator('.verdict').waitFor(); ok('and stays red', await dad.locator('.v2').count() === 1); ok('console clean', !errs.length, errs.join(' | '))
  },
  async full(b, ok) { // the mailbox has no room left for this pair
    const errs = [], d = await driver(b, errs, SAFE), link = await linkIn(d); await copySent(d); const s = await shopPage(b, errs, link); await s.locator('.paper').waitFor(); for (const p of [d, s]) await p.context().route('**/api/box/**', r => r.request().method() === 'POST' ? r.fulfill({ status: 409, contentType: 'application/json', body: '{"error":"full"}' }) : r.continue())
    await s.locator('.k-tow').click(); await see(s, /didn't get through/, '#desk'); await d.fill('#back', 'Can I bring it now?'); await d.locator('#backform button').click(); await see(d, /didn't get through/); ok('both sides are told to call', true); ok('console clean', !errs.length, errs.join(' | '))
  },
  async moved(b, ok) { // the first shop says no. One tab hears it and goes on to a second shop. The other tab only hears it after that.
    const errs = [], one = await driver(b, errs, SAFE), link = await linkIn(one); await copySent(one); const two = await one.context().newPage(); two.setDefaultTimeout(12000); two.on('pageerror', e => errs.push(e.message)); await two.goto(url('#shop')); await two.locator('.move').waitFor(); await two.route('**/api/**', r => r.abort())
    const s = await shopPage(b, errs, link); await s.locator('.k-no').click(); await see(one, /can't take it/i); await ownShop(one, 'Second Garage', '(614) 555-0143'); await see(two, 'Second Garage'); await two.unroute('**/api/**')
    const looks = () => two.waitForResponse(r => /\/api\/box\/[\w-]{22}/.test(r.url()), { timeout: 20000 }); await looks(); await looks(); await two.waitForTimeout(200)
    for (const [p, name] of [[one, 'the tab that moved on'], [two, 'the other tab']]) ok(`${name} does not say the second shop turned it down`, await p.locator('[data-act=copytext]').count() === 1 && !/can't take it/i.test(await p.locator('main').innerText()), await p.locator('main').innerText()); ok('console clean', !errs.length, errs.join(' | '))
  },
  async blocked(b, ok) { // cookies and site data turned off, so even looking at storage is an error
    const errs = [], no = p => p.addInitScript(() => Object.defineProperty(window, 'localStorage', { get() { throw new DOMException('Access is denied for this document.', 'SecurityError') } })), d = await device(b, phone, errs, CLIP); await noText(d); await no(d)
    await toPlace(d, SAFE); await ownShop(d); ok('the app works', true); const link = await linkIn(d); await copySent(d); const s = await device(b, phone, errs); await no(s); await s.goto(link); await s.locator('.paper').waitFor(); await s.locator('.k-tow').click(); await see(d, "Don't drive it."); ok('and so does the page the shop gets', true); ok('console clean', !errs.length, errs.join(' | '))
  },
  async again(b, ok) { // sent, then the phone reloads and you want another place. Distances aren't kept, so names get the whole row.
    const errs = [], d = await device(b, phone, errs, CLIP); await noText(d); await toPlace(d, 'my 2014 honda civic smells like gas'); await d.fill('#zip', '43215'); await d.locator('#zipform .dark').click(); await d.locator('[data-act=pickshop]').first().click(); await copySent(d)
    await d.reload(); await d.locator('[data-act=another]').click(); await d.locator('[data-act=pickshop]').first().waitFor()
    const rows = await d.locator('.places button:has(b),.places.tow li').evaluateAll(l => l.map(row => { const name = row.querySelector('b'), box = name.closest('button') ? name.parentElement : name; return { name: name.textContent, room: Math.round(box.getBoundingClientRect().width), row: Math.round(row.getBoundingClientRect().width) } }))
    const tight = rows.filter(r => r.room < r.row * 0.5); ok('names are not squeezed', rows.length > 3 && !tight.length, JSON.stringify(tight.slice(0, 2))); ok('console clean', !errs.length, errs.join(' | '))
  }
}
runAll('lost', RUN)
