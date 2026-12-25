import test from 'node:test'
import assert from 'node:assert/strict'
import { packClip, openClip, isClip, loudest, SECONDS } from '../../js/shop/clip.js'
import { RATE } from '../../js/ears.js'
import { openBox, newKey } from '../../js/shop/box.js'
import { newMessage, readMessage } from '../../js/shop/talk.js'
import { createMailbox } from '../../server/mailbox.mjs'

const tone = (hz, seconds, loud = 0.5) => Float32Array.from({ length: seconds * RATE }, (_, i) => loud * Math.sin(2 * Math.PI * hz * i / RATE))
const power = x => x.reduce((s, v) => s + v * v, 0) / x.length

test('four seconds of noise come back sounding the same', () => {
  for (const hz of [90, 440, 2500]) { // a knock, a hum, a brake squeal
    const x = tone(hz, SECONDS), y = openClip(packClip(x)); assert.equal(y.length, x.length)
    const gain = Math.sqrt(power(y) / power(x)), off = power(x.map((v, i) => v * gain - y[i])) / power(y); assert.ok(off < 0.02, `${hz} Hz: ${(off * 100).toFixed(2)}% off`)
  }
})
test('a quiet noise is turned up so the shop can hear it, but silence stays silent', () => {
  const peak = x => x.reduce((m, v) => Math.max(m, Math.abs(v)), 0); assert.ok(peak(openClip(packClip(tone(300, 1, 0.05)))) > 0.6); assert.ok(peak(openClip(packClip(new Float32Array(RATE)))) < 0.01)
})
test('it keeps the loudest four seconds, not just the first', () => {
  const x = new Float32Array(RATE * 8); x.set(tone(300, 1), RATE * 6); const part = loudest(x); assert.equal(part.length, RATE * SECONDS); assert.ok(power(part) > power(x)); assert.equal(loudest(tone(300, 2)).length, RATE * 2, 'a short one is left alone')
})
test('a full clip fits through the mailbox once it is locked', async () => {
  const noise = Float32Array.from({ length: RATE * 9 }, () => Math.random() * 2 - 1), box = await openBox(newKey()), m = newMessage('driver', { k: 'noise', clip: packClip(noise), re: 'abc' }), sealed = await box.lock(m)
  const r = await createMailbox()(new Request(`https://x.test/api/box/${box.id}`, { method: 'POST', body: sealed })); assert.equal(r.status, 201, `${sealed.length} characters`); assert.equal(readMessage(await box.unlock(sealed)).clip, m.clip)
})
test('junk is never played', () => { for (const x of ['', 'a', '<b>', 5, null, undefined, 'A'.repeat(60001), 'AAAA AAAA']) { assert.equal(isClip(x), false, String(x).slice(0, 9)); assert.equal(openClip(x), null) } })
