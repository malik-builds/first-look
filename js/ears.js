// What the noise is like, in numbers: how tonal, how rhythmic, how deep. Pure functions, no browser needed.
export const RATE = 16000
const N = 1024, HOP = 256, FPS = RATE / HOP
const WIN = Float32Array.from({ length: N }, (_, i) => 0.5 - 0.5 * Math.cos(2 * Math.PI * i / N))
const fft = re => { // power spectrum of one real frame
  const im = new Float32Array(N)
  for (let i = 1, j = 0; i < N; i++) { let b = N >> 1; for (; j & b; b >>= 1) j ^= b; j ^= b; if (i < j) [re[i], re[j]] = [re[j], re[i]] }
  for (let len = 2; len <= N; len <<= 1) { const a = -2 * Math.PI / len, h = len >> 1; for (let k = 0; k < h; k++) { const c = Math.cos(a * k), s = Math.sin(a * k); for (let i = k; i < N; i += len) { const x = re[i + h] * c - im[i + h] * s, y = re[i + h] * s + im[i + h] * c; re[i + h] = re[i] - x; im[i + h] = im[i] - y; re[i] += x; im[i] += y } } }
  return Float32Array.from({ length: N / 2 }, (_, i) => re[i] * re[i] + im[i] * im[i])
}
export const frameOf = (x, at = 0) => fft(Float32Array.from(WIN, (w, i) => (x[at + i] || 0) * w))
const bin = hz => Math.round(hz * N / RATE), sum = (a, lo, hi) => { let s = 0; for (let i = lo; i < hi; i++) s += a[i]; return s }
const median = a => [...a].sort((p, q) => p - q)[a.length >> 1] || 0, mean = a => a.reduce((p, q) => p + q, 0) / (a.length || 1)
const clamp = (v, a = 0, b = 1) => Math.min(b, Math.max(a, v))

const onsets = env => { // sudden jumps in loudness, with how often and how evenly they come
  const flux = env.map((v, i) => i ? Math.max(0, v - env[i - 1]) : 0), top = Math.max(...flux, 1e-9), cut = Math.max(top * 0.34, mean(flux) * 2.2), hits = []
  flux.forEach((v, i) => { if (v > cut && v >= (flux[i - 1] || 0) && v > (flux[i + 1] || 0) && i - (hits.at(-1) ?? -9) > 2) hits.push(i) })
  const gaps = hits.slice(1).map((h, i) => h - hits[i]), g = median(gaps), even = gaps.length > 2 ? 1 - clamp(mean(gaps.map(x => Math.abs(x - g))) / (g || 1)) : 0
  return { count: hits.length, rate: g ? FPS / g : 0, even, jump: top }
}
export const measure = x => {
  const S = []; for (let i = 0; i + N <= x.length; i += HOP) S.push(frameOf(x, i))
  const lo = bin(60), power = S.map(s => sum(s, lo, bin(7000)) + 1e-9), loudest = Math.max(...power), on = S.filter((_, i) => power[i] > loudest * 0.02), live = on.length ? on : S
  const share = (a, b) => median(live.map(s => sum(s, bin(a), bin(b)) / (sum(s, lo, bin(7000)) + 1e-9)))
  const peaks = live.map(s => { let k = bin(900); for (let i = k; i < bin(6500); i++) if (s[i] > s[k]) k = i; const near = sum(s, k - 2, k + 3), all = sum(s, bin(900), bin(6500)) + 1e-9; return { hz: k * RATE / N, tone: near / all } })
  const hz = median(peaks.map(p => p.hz)), hold = mean(peaks.map(p => Math.abs(p.hz - hz) < hz * 0.12 ? 1 : 0)), tone = median(peaks.map(p => p.tone))
  const flat = median(live.map(s => { const a = bin(250), b = bin(6000); let l = 0; for (let i = a; i < b; i++) l += Math.log(s[i] + 1e-12); return Math.exp(l / (b - a)) / (sum(s, a, b) / (b - a) + 1e-12) }))
  const env = (a, b) => S.map(s => Math.log10(sum(s, bin(a), bin(b)) + loudest * 1e-4)), high = onsets(env(1200, 7000)), low = onsets(env(60, 500))
  const deep = live.map(s => { let k = bin(60); for (let i = k; i < bin(700); i++) if (s[i] > s[k]) k = i; return k * RATE / N }), order = [...deep].sort((a, b) => a - b), at = q => order[Math.floor(q * (order.length - 1))] || 1
  const rms = Math.sqrt(mean(Array.from(x, v => v * v)))
  return { db: 20 * Math.log10(rms + 1e-9), bass: share(60, 350), mid: share(350, 1200), treble: share(1800, 7000), tone, hz, hold, flat, high, low, sweep: at(0.85) / at(0.15), steady: live.length / S.length }
}
// How well the numbers fit each noise. bell(): 1 at the target, fading with distance on a log scale.
const bell = (v, target, width) => Math.exp(-0.5 * (Math.log((v + 1e-6) / target) / width) ** 2)
const many = (o, lo, hi) => clamp(1 - (Math.max(0, lo - o.count) / lo + Math.max(0, o.count - hi) / hi))
const FIT = {
  fastclick: m => many(m.high, 12, 80) * bell(m.high.rate, 13, 0.35) * (0.4 + 0.6 * m.high.even) * (0.4 + 0.6 * m.treble),
  crank: m => many(m.high, 6, 45) * bell(m.high.rate, 5, 0.32) * (0.4 + 0.6 * m.high.even) * (0.35 + 0.65 * clamp(m.steady * 1.2)) * clamp(m.mid + m.bass),
  clunk1: m => clamp(1.15 - Math.abs(Math.max(m.low.count, 1) - 1) * 0.45) * clamp(1.25 - m.steady) * clamp(m.low.jump * 1.4),
  squeal: m => clamp(m.tone * 2.2) * bell(m.hz, 1700, 0.45) * (0.35 + 0.65 * m.hold) * clamp(m.steady * 1.3),
  squeak: m => clamp(m.tone * 1.5) * bell(m.hz, 3000, 0.4) * (0.3 + 0.7 * m.hold) * clamp(0.3 + m.treble),
  grind: m => clamp(m.flat * 5) * clamp(1.2 - m.tone * 1.6) * clamp(0.3 + m.mid) * clamp(1.2 - m.bass),
  hum: m => clamp(m.bass + 0.35 * m.mid) * clamp(1.15 - m.flat * 4) * clamp(1 - m.low.count / 26) * clamp(0.4 + (m.sweep - 1) * 1.6) * clamp(m.steady * 1.2),
  roar: m => clamp(m.bass * 1.2) * clamp(0.5 + m.flat * 5) * clamp(1.1 - m.low.count / 30) * clamp(m.steady * 1.2) * clamp(1.25 - (m.sweep - 1) * 1.3),
  knock: m => many(m.low, 6, 60) * Math.max(bell(m.low.rate, 5.5, 0.5), bell(m.high.rate, 5.5, 0.5)) * (0.15 + 0.85 * Math.max(m.low.even, m.high.even)) * clamp(0.25 + m.bass),
  cvclick: m => many(m.high, 5, 45) * bell(m.high.rate, 5, 0.42) * (0.35 + 0.65 * m.high.even) * clamp(1.15 - m.steady) * clamp(1.05 - m.bass),
  clunk: m => clamp(1.1 - Math.abs(m.low.count - 6) / 9) * clamp(1.2 - m.steady) * clamp(1.1 - m.low.even * 0.6) * clamp(0.25 + m.bass) * clamp(m.low.jump * 1.3),
  rattle: m => many(m.high, 10, 120) * bell(m.high.rate, 12, 0.45) * clamp(1.15 - m.high.even * 0.55) * clamp(0.35 + m.treble)
}
// The neural net's own sound names, and which of our noises each one speaks for.
export const HEARD = { squeal: [306, 307, 327, 355, 479, 480], squeak: [355, 479, 480, 307, 306], knock: [344, 353, 342], rattle: [130, 483, 473, 478], fastclick: [401, 402, 485, 486, 354], cvclick: [485, 486, 401, 354, 402], crank: [345, 337, 338], hum: [490, 516, 482, 125, 32], roar: [347, 343, 105, 487, 337], clunk: [454, 460, 478], clunk1: [454, 460, 353], grind: [469, 470, 483] }
const PEOPLE = [0, 1, 2, 3, 4, 5, 13, 63, 65], MUSIC = 132
export const BY_TIME = { start: ['fastclick', 'crank', 'clunk1'], brakes: ['squeak', 'grind'], noise: ['squeal', 'hum', 'cvclick', 'clunk', 'roar', 'rattle', 'knock'] }

export const judge = (m, net, when = 'noise') => {
  if (m.db < -58) return { say: "I couldn't hear anything. Get closer to the noise and try again.", top: [] }
  const avg = i => net ? net[i] || 0 : 0, talk = Math.max(...PEOPLE.map(avg)), tune = avg(MUSIC)
  const raw = BY_TIME[when].map(id => ({ id, score: FIT[id](m) + 0.9 * Math.min(0.5, Math.max(0, ...(HEARD[id] || []).map(avg))) })).sort((a, b) => b.score - a.score)
  // A steady knock has a beat, so it can pass for music. Only call it music when nothing we know fits.
  if (talk > 0.45) return { say: 'I mostly heard talking. Stay quiet and try again closer to the noise.', top: [] }
  if (tune > 0.45 && raw[0].score < 0.5) return { say: 'I mostly heard music. Turn it off and try again.', top: [] }
  const total = raw.reduce((s, r) => s + r.score, 0) || 1, top = raw.slice(0, 3).map(r => ({ id: r.id, score: clamp(r.score / total * 1.15) })), sure = raw[0].score > 0.25 && raw[0].score > raw[1].score * 1.25
  return { say: sure ? 'It sounds most like this one.' : "It's hard to tell, so compare these.", top }
}
