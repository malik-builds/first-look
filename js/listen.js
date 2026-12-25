// Records a few seconds, draws it live, and finds the closest noises. Everything stays on the device.
import { RATE, frameOf, measure, judge } from './ears.js'

// ---- the neural net (YAMNet, trained by Google on millions of real sound clips). Only fetched when someone taps Listen.
let net = null
const wake = () => net ??= (async () => {
  const ort = await import('../vendor/ort.mjs'); ort.env.wasm.numThreads = 1; ort.env.wasm.wasmPaths = new URL('../vendor/', import.meta.url).href
  const s = await ort.InferenceSession.create(new URL('../assets/yamnet.onnx', import.meta.url).href, { executionProviders: ['wasm'] })
  return async x => { const out = (await s.run({ [s.inputNames[0]]: new ort.Tensor('float32', x, [x.length]) }))[s.outputNames[0]], [n, k] = out.dims, avg = new Float32Array(k); for (let i = 0; i < n; i++) for (let j = 0; j < k; j++) avg[j] = Math.max(avg[j] * 0.6, avg[j] + out.data[i * k + j] / n); return avg }
})().catch(e => { console.warn('Listening without the neural net:', e?.message); net = null; return null })
const within = (p, ms) => Promise.race([p, new Promise(r => setTimeout(() => r(null), ms))])

export const study = async (x, when, wait = 12000) => {
  const m = measure(x), run = await within(wake(), wait), peak = Math.max(1e-4, ...Array.from({ length: Math.ceil(x.length / 64) }, (_, i) => Math.abs(x[i * 64] || 0)))
  const scores = run ? await run(m.db < -58 ? x : Float32Array.from(x, v => Math.max(-1, Math.min(1, v * Math.min(20, 0.7 / peak))))).catch(() => null) : null
  return { ...judge(m, scores, when), usedNet: Boolean(scores), m }
}

// ---- a scrolling picture of the sound: time left to right, pitch bottom to top
const painter = canvas => {
  let cv = null, g = null
  return spec => {
    const c = canvas(); if (!c) return; if (c !== cv) { cv = c; c.width = c.clientWidth * 2; c.height = 240; g = c.getContext('2d', { willReadFrequently: true }); g.fillStyle = '#000'; g.fillRect(0, 0, c.width, c.height) }
    const w = 5, H = c.height; g.drawImage(c, w, 0, c.width - w, H, 0, 0, c.width - w, H)
    for (let y = 0; y < H; y += 3) { const f = 60 * Math.pow(7000 / 60, 1 - y / H), k = Math.round(f * 1024 / RATE), v = Math.min(1, Math.max(0, (Math.log10(spec[k] + 1e-9) + 3.6) / 5)); g.fillStyle = `rgb(${255 * Math.min(1, v * 1.7)},${210 * v ** 1.5},${40 * v ** 4 + 46 * v * (1 - v)})`; g.fillRect(c.width - w, y, w, 3) }
  }
}
// Records for a few seconds and hands back the sound as plain numbers, 16,000 a second. Nothing is kept here.
//   stop()      finish early with what's there
//   stop(true)  throw it away
export const capture = async ({ seconds, scope, alive = () => true, onStart = () => {} }) => {
  const stream = await navigator.mediaDevices.getUserMedia({ audio: { echoCancellation: false, noiseSuppression: false, autoGainControl: false } })
  if (!alive()) { stream.getTracks().forEach(t => t.stop()); return null } // they left while the permission box was up
  const ctx = new (self.AudioContext || self.webkitAudioContext)(), src = ctx.createMediaStreamSource(stream), an = ctx.createAnalyser(); an.fftSize = 2048; src.connect(an)
  const chunks = [], step = ctx.sampleRate / RATE, buf = new Float32Array(an.fftSize), draw = painter(scope); let last = ctx.currentTime, raf = 0, over = false, timer = 0, finish
  const done = new Promise(ok => { finish = ok })
  onStart()
  const tick = () => {
    if (over) return; const now = ctx.currentTime, fresh = Math.min(buf.length, Math.round((now - last) * ctx.sampleRate)); an.getFloatTimeDomainData(buf); last = now
    if (fresh > 0) chunks.push(buf.slice(buf.length - fresh)); const slow = new Float32Array(1024); for (let i = 0; i < 1024; i++) slow[i] = buf[Math.floor(buf.length - 1 - (1023 - i) * Math.min(step, (buf.length - 1) / 1023))] || 0; draw(frameOf(slow)); raf = requestAnimationFrame(tick)
  }
  tick()
  const stop = async cancel => {
    if (over) return; over = true; clearTimeout(timer); cancelAnimationFrame(raf); stream.getTracks().forEach(t => t.stop()); const rate = ctx.sampleRate; ctx.close().catch(() => {}); if (cancel) return finish(null)
    const all = new Float32Array(chunks.reduce((n, c) => n + c.length, 0)); let o = 0; for (const c of chunks) { all.set(c, o); o += c.length }
    const off = new OfflineAudioContext(1, Math.max(RATE, Math.round(all.length / rate * RATE)), RATE), b = off.createBuffer(1, Math.max(1, all.length), rate); b.copyToChannel(all, 0); const s = off.createBufferSource(); s.buffer = b; s.connect(off.destination); s.start()
    finish((await off.startRendering()).getChannelData(0))
  }
  timer = setTimeout(() => stop(false), seconds * 1000)
  return { stop, done }
}
export const listenToCar = async ({ seconds = 6, when, scope, onState, alive }) => {
  const rec = await capture({ seconds, scope, alive, onStart: () => { wake(); onState({ state: 'on' }) } }); if (!rec) return null
  rec.done.then(async x => { if (!x) return onState({}); onState({ state: 'work', say: 'Working it out…' }); const { say, top } = await study(x, when); onState({ say, top }) })
  return { stop: rec.stop }
}
