// Car noises built from scratch with Web Audio, so there is nothing to download. Each one returns its length in seconds.
const noiseBuf = ctx => { const b = ctx.createBuffer(1, ctx.sampleRate * 2, ctx.sampleRate), d = b.getChannelData(0); let s = 7; for (let i = 0; i < d.length; i++) { s = (s * 16807) % 2147483647; d[i] = s / 1073741823.5 - 1 } return b }
const kit = (ctx, out) => {
  const buf = noiseBuf(ctx)
  const gain = (v, to = out) => { const g = ctx.createGain(); g.gain.value = v; g.connect(to); return g }
  const filt = (type, f, q, to) => { const n = ctx.createBiquadFilter(); n.type = type; n.frequency.value = f; n.Q.value = q; n.connect(to); return n }
  const osc = (type, f, t, len, to) => { const o = ctx.createOscillator(); o.type = type; o.frequency.setValueAtTime(f, t); o.connect(to); o.start(t); o.stop(t + len); return o }
  const hiss = (t, len, to, rate = 1) => { const n = ctx.createBufferSource(); n.buffer = buf; n.loop = true; n.playbackRate.value = rate; n.connect(to); n.start(t, (t * 0.37) % 1.5); n.stop(t + len); return n }
  const hit = (t, v, decay, to = out) => { const g = ctx.createGain(); g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(v, t + 0.003); g.gain.exponentialRampToValueAtTime(0.0001, t + decay); g.connect(to); return g }
  const swell = (t, len, v, to = out, a = 0.12) => { const g = ctx.createGain(); g.gain.setValueAtTime(0, t); g.gain.linearRampToValueAtTime(v, t + a); g.gain.setValueAtTime(v, t + len - 0.2); g.gain.linearRampToValueAtTime(0, t + len); g.connect(to); return g }
  const thud = (t, f, v, d) => { const o = osc('sine', f, t, d, hit(t, v, d)); o.frequency.exponentialRampToValueAtTime(f * 0.45, t + d); hiss(t, 0.05, filt('lowpass', 1400, 0.7, hit(t, v * 0.5, 0.05))) }
  return { ctx, out, gain, filt, osc, hiss, hit, swell, thud }
}
const idle = (k, t, len, v = 0.12) => { const g = k.filt('lowpass', 260, 0.8, k.swell(t, len, v)); for (let x = 0; x < len; x += 0.055) { k.osc('sawtooth', 52, t + x, 0.05, k.hit(t + x, 0.8, 0.05, g)) } }

const MAKE = {
  fastclick: (k, t) => { for (let i = 0; i < 26; i++) { const x = t + i * 0.075; k.hiss(x, 0.02, k.filt('bandpass', 2600, 3, k.hit(x, 0.9, 0.022))); k.osc('square', 190, x, 0.02, k.hit(x, 0.14, 0.02)) } return 2.1 },
  clunk1: (k, t) => { k.thud(t + 0.15, 170, 0.9, 0.16); k.hiss(t + 0.15, 0.05, k.filt('bandpass', 1900, 2, k.hit(t + 0.15, 0.6, 0.05))); return 1.1 },
  crank: (k, t) => { for (let i = 0; i < 13; i++) { const x = t + i * 0.2; const o = k.osc('sawtooth', 92, x, 0.18, k.filt('lowpass', 850, 2, k.hit(x, 0.6, 0.19))); o.frequency.linearRampToValueAtTime(66, x + 0.18); k.hiss(x, 0.17, k.filt('bandpass', 640, 1.2, k.hit(x, 0.45, 0.17))) } const w = k.swell(t, 2.6, 0.05); k.osc('sawtooth', 410, t, 2.6, k.filt('bandpass', 900, 3, w)); return 2.7 },
  squeal: (k, t) => { const g = k.swell(t, 2.4, 0.16, k.out, 0.05), f = k.filt('bandpass', 2900, 5, g), o = k.osc('sawtooth', 1380, t, 2.4, f), l = k.ctx.createOscillator(), a = k.gain(46, o.frequency); l.frequency.value = 13; l.connect(a); l.start(t); l.stop(t + 2.4); o.frequency.linearRampToValueAtTime(1230, t + 2.4); k.hiss(t, 2.4, k.filt('bandpass', 3000, 9, k.swell(t, 2.4, 0.3))); idle(k, t, 2.4, 0.16); return 2.5 },
  squeak: (k, t) => { for (const [x, d] of [[0, 1.1], [1.4, 0.8]]) { const o = k.osc('sine', 3150, t + x, d, k.swell(t + x, d, 0.24)); o.frequency.linearRampToValueAtTime(2780, t + x + d); const p = k.osc('sine', 6300, t + x, d, k.swell(t + x, d, 0.05)); p.frequency.linearRampToValueAtTime(5560, t + x + d) } return 2.4 },
  grind: (k, t) => { const g = k.swell(t, 2.4, 0.85), m = k.gain(0.5, g), l = k.ctx.createOscillator(), a = k.gain(0.5, m.gain); l.type = 'sawtooth'; l.frequency.value = 17; l.frequency.linearRampToValueAtTime(7, t + 2.4); l.connect(a); l.start(t); l.stop(t + 2.4); k.hiss(t, 2.4, k.filt('bandpass', 720, 1.4, m), 0.7); k.hiss(t, 2.4, k.filt('bandpass', 2300, 5, m), 0.9); return 2.5 },
  hum: (k, t) => { const g = k.filt('lowpass', 900, 1, k.swell(t, 3.4, 0.4, k.out, 0.5)); for (const [f, v] of [[70, 0.8], [140, 0.5], [212, 0.35]]) { const o = k.osc('sawtooth', f, t, 3.4, k.gain(v, g)); o.frequency.linearRampToValueAtTime(f * 2.1, t + 3.1) } k.hiss(t, 3.4, k.filt('bandpass', 420, 0.8, k.swell(t, 3.4, 0.25))); return 3.5 },
  cvclick: (k, t) => { for (let i = 0; i < 11; i++) { const x = t + i * 0.2; k.osc('triangle', 820, x, 0.03, k.hit(x, 0.5, 0.035)); k.hiss(x, 0.03, k.filt('bandpass', 1500, 4, k.hit(x, 0.9, 0.03))) } return 2.3 },
  clunk: (k, t) => { for (const x of [0.1, 0.28, 1.3, 1.46]) { k.thud(t + x, 125, 0.85, 0.15); k.osc('triangle', 330, t + x, 0.09, k.hit(t + x, 0.25, 0.09)) } return 2 },
  roar: (k, t) => { const g = k.filt('lowpass', 780, 1.2, k.swell(t, 3, 0.6, k.out, 0.2)), sh = k.ctx.createWaveShaper(); sh.curve = Float32Array.from({ length: 257 }, (_, i) => Math.tanh((i / 128 - 1) * 3)); sh.connect(g); for (const [f, v] of [[44, 0.7], [66, 0.5], [88, 0.4]]) { const o = k.osc('sawtooth', f, t, 3, k.gain(v, sh)); o.frequency.linearRampToValueAtTime(f * 2.3, t + 1.4); o.frequency.linearRampToValueAtTime(f * 1.1, t + 3) } k.hiss(t, 3, k.filt('bandpass', 260, 0.9, k.swell(t, 3, 0.4))); return 3.1 },
  rattle: (k, t) => { idle(k, t, 2.3, 0.2); let x = 0, i = 0; while (x < 2.1) { const y = t + x; k.osc('triangle', 1700 + (i * 377) % 900, y, 0.04, k.hit(y, 0.24, 0.045)); k.hiss(y, 0.03, k.filt('bandpass', 3300, 6, k.hit(y, 0.5, 0.03))); x += 0.05 + ((i * 7) % 5) * 0.012; i++ } return 2.4 },
  knock: (k, t) => { idle(k, t, 2.5, 0.28); for (let i = 0; i < 12; i++) { const x = t + 0.05 + i * 0.2; k.thud(x, 210, 0.75, 0.09); k.osc('triangle', 540, x, 0.05, k.hit(x, 0.3, 0.05)) } return 2.6 }
}
export const soundIds = Object.keys(MAKE)

// Evens out how loud each one is, measured from the rendered samples.
const LEVEL = { fastclick: 2.5, clunk1: 1.4, crank: 1.6, squeal: 3, squeak: 1.1, grind: 2, hum: 1, cvclick: 2.2, clunk: 1.3, roar: 0.5, rattle: 2.8, knock: 1.3 }
const master = (ctx, id) => { const c = ctx.createDynamicsCompressor(); c.threshold.value = -14; c.ratio.value = 6; const g = ctx.createGain(); g.gain.value = 0.62; g.connect(c); const l = ctx.createGain(); l.gain.value = LEVEL[id]; c.connect(l); return { input: g, output: l } }
// Used by the tests: render a sound to samples without playing it.
export const renderSound = async id => { const ctx = new OfflineAudioContext(1, 44100 * 4, 44100), m = master(ctx, id); m.output.connect(ctx.destination); const len = MAKE[id](kit(ctx, m.input), 0.02); return { len, data: (await ctx.startRendering()).getChannelData(0) } }

let ctx = null, now = null
let asked = 0 // goes up on every play or stop, so a sound still starting knows it was cancelled
export const stopSound = () => { asked++; if (!now) return; const n = now; now = null; clearTimeout(n.timer); cancelAnimationFrame(n.raf); n.gain.gain.setTargetAtTime(0, ctx.currentTime, 0.02); setTimeout(() => n.gain.disconnect(), 150); n.end?.() }
export const playSound = async (id, { canvas, onEnd } = {}) => {
  stopSound(); const ticket = asked
  ctx ??= new (window.AudioContext || window.webkitAudioContext)()
  if (ctx.state === 'suspended') await ctx.resume()
  if (ticket !== asked) return onEnd?.()
  const gain = ctx.createGain(), an = ctx.createAnalyser(), m = master(ctx, id); an.fftSize = 1024; m.output.connect(gain); gain.connect(an); an.connect(ctx.destination)
  const len = MAKE[id](kit(ctx, m.input), ctx.currentTime + 0.04), mine = { gain, end: onEnd }
  now = mine; mine.timer = setTimeout(() => { if (now === mine) stopSound() }, len * 1000 + 80)
  if (canvas) wave(canvas, an, mine)
}
const wave = (cv, an, mine) => {
  const x = cv.getContext('2d'), d = new Uint8Array(an.fftSize), r = Math.min(2, devicePixelRatio || 1); cv.width = cv.clientWidth * r; cv.height = cv.clientHeight * r
  const draw = () => {
    if (now !== mine || !cv.isConnected) return
    an.getByteTimeDomainData(d); x.clearRect(0, 0, cv.width, cv.height); x.fillStyle = getComputedStyle(cv).color
    const n = Math.max(12, Math.floor(cv.width / (7 * r)))
    for (let i = 0; i < n; i++) { let p = 0; for (let j = 0; j < 10; j++) p = Math.max(p, Math.abs(d[Math.floor((i + j / 10) / n * d.length)] - 128) / 128); const h = Math.max(3 * r, Math.min(1, p * 1.7) * cv.height); x.fillRect(i * 7 * r, (cv.height - h) / 2, 4 * r, h) }
    mine.raf = requestAnimationFrame(draw)
  }
  draw()
}
