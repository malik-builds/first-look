// The noise, small enough to send. "It stopped doing it" is the oldest line at a repair shop, so this lets the
// mechanic hear it anyway. Each sample is stored as how far it jumped from the last one, in 4 bits instead of 32
// (the trick old answering machines used). Four seconds is about 43 KB, and it travels locked like everything else.
import { RATE } from '../ears.js'
import { to64, from64 } from './code.js'

export const SECONDS = 4
const MAX_CLIP = Math.ceil(RATE * SECONDS / 2 / 3) * 4, PEAK = 0.85, MAX_GAIN = 20, HOP = RATE / 10, TOP = 32767
const STEPS = Array.from({ length: 89 }, (_, i) => Math.min(TOP, Math.round(7 * 1.1 ** i))), MOVE = [-1, -1, -1, -1, 2, 4, 6, 8]
const between = (v, lo, hi) => Math.min(hi, Math.max(lo, v))

// Both ends walk the same path, so only the 4-bit jumps have to travel.
const walker = () => {
  let at = 0, i = 0
  return {
    jump: to => { const far = to - at, size = between(Math.floor(Math.abs(far) * 4 / STEPS[i]), 0, 7); return far < 0 ? size | 8 : size },
    go: code => { const size = code & 7, d = (size * 2 + 1) * STEPS[i] / 8; at = between(at + (code & 8 ? -d : d), -TOP, TOP); i = between(i + MOVE[size], 0, STEPS.length - 1); return at }
  }
}

export const loudest = (x, seconds = SECONDS) => {
  const n = seconds * RATE; if (x.length <= n) return x
  const energy = Array.from({ length: Math.floor(x.length / HOP) }, (_, k) => { let s = 0; for (let i = k * HOP; i < (k + 1) * HOP; i++) s += x[i] * x[i]; return s })
  const wide = n / HOP; let sum = energy.slice(0, wide).reduce((a, b) => a + b, 0), best = sum, at = 0
  for (let k = wide; k < energy.length; k++) { sum += energy[k] - energy[k - wide]; if (sum > best) { best = sum; at = k - wide + 1 } }
  return x.slice(at * HOP, at * HOP + n)
}
export const packClip = sound => {
  const x = loudest(sound), peak = x.reduce((m, v) => Math.max(m, Math.abs(v)), 0), gain = peak ? Math.min(MAX_GAIN, PEAK / peak) * TOP : 0
  const bytes = new Uint8Array(Math.ceil(x.length / 2)), w = walker()
  x.forEach((v, i) => { const code = w.jump(v * gain); w.go(code); bytes[i >> 1] |= i & 1 ? code << 4 : code })
  return to64(bytes)
}
export const isClip = s => typeof s === 'string' && s.length > 1 && s.length <= MAX_CLIP && /^[\w-]+$/.test(s)
export const openClip = s => {
  if (!isClip(s)) return null
  let bytes; try { bytes = from64(s) } catch { return null }
  const w = walker(), out = new Float32Array(bytes.length * 2); bytes.forEach((b, i) => { out[i * 2] = w.go(b & 15) / TOP; out[i * 2 + 1] = w.go(b >> 4) / TOP })
  return out
}

// ---- playing it. One at a time.
let playing = null
export const stopClip = () => { playing?.(); playing = null }
export const playClip = async (s, onEnd = () => {}) => {
  stopClip(); const x = openClip(s); if (!x) return onEnd()
  const ctx = new (globalThis.AudioContext || globalThis.webkitAudioContext)(), buffer = ctx.createBuffer(1, x.length, RATE), src = ctx.createBufferSource(); buffer.copyToChannel(x, 0); src.buffer = buffer; src.connect(ctx.destination)
  let over = false; const end = () => { if (over) return; over = true; ctx.close().catch(() => {}); onEnd() }
  src.onended = end; playing = end; await ctx.resume(); src.start()
}
