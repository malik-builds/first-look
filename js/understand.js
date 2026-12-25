// Reads messy sentences on the device. No server, no key, works offline.
// Two small models trained for this app (see tools/train_words.py): which problem it is, and whether it sounds dangerous.
import { match, dangerIn as rules } from './engine.js'
import { withoutCar } from './shop/car.js'

const TABLE = Uint32Array.from({ length: 256 }, (_, n) => { for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1; return n >>> 0 })
const crc = s => { let c = 0xffffffff; for (const b of new TextEncoder().encode(s)) c = TABLE[(c ^ b) & 255] ^ (c >>> 8); return (c ^ 0xffffffff) >>> 0 }
const norm = t => String(t || '').slice(0, 800).toLowerCase().replace(/[’‘]/g, "'")

export const grams = t => {
  const w = norm(t).match(/[a-z0-9']+/g) || [], out = new Set(w)
  w.slice(1).forEach((b, i) => out.add(`${w[i]}_${b}`))
  for (const x of w) { const p = `<${x}>`; for (const n of [3, 4]) for (let i = 0; i + n <= p.length; i++) out.add(`#${p.slice(i, i + n)}`) }
  return out
}
export const makeReader = (info, buf) => {
  const { ids, dim, hash, vocab, bias, scale, mean, word } = info, rows = ids.length + 1, cols = dim + hash
  const W = new Int8Array(buf, 0, rows * cols), Q = new Int8Array(buf, rows * cols, vocab.length * dim), S = new Float32Array(buf.slice(rows * cols + vocab.length * dim)), at = new Map(vocab.map((v, i) => [v, i]))
  const pieces = t => (norm(t).match(/[a-z0-9]+|[^\sa-z0-9]/g) || []).flatMap(w => {
    const got = []; let i = 0
    while (i < w.length) { let j = Math.min(w.length, i + 24), k; while (j > i && (k = at.get((i ? '##' : '') + w.slice(i, j))) === undefined) j--; if (j === i) return []; got.push(k); i = j }
    return got
  })
  return text => {
    const v = new Float32Array(dim), p = pieces(text)
    for (const k of p) for (let i = 0; i < dim; i++) v[i] += Q[k * dim + i] * S[k] / 127
    const len = Math.hypot(...v) || 1, hashed = [...new Set([...grams(text)].map(g => crc(g) % hash))], hv = word / Math.sqrt(hashed.length || 1)
    const out = Array.from({ length: rows }, (_, r) => { let s = 0; for (let i = 0; i < dim; i++) s += W[r * cols + i] * v[i] / len * mean; for (const h of hashed) s += W[r * cols + dim + h] * hv; return s * scale[r] / 127 + bias[r] })
    const e = out.slice(0, -1), top = Math.max(...e), x = e.map(q => Math.exp(q - top)), sum = x.reduce((a, b) => a + b, 0)
    return { p: Object.fromEntries(ids.map((id, i) => [id, x[i] / sum])), danger: 1 / (1 + Math.exp(-out.at(-1))) }
  }
}

let read = null, loading = null
export const setReader = r => { read = r } // for the tests
export const warmUp = () => loading ??= Promise.all([fetch('assets/words.json').then(r => r.json()), fetch('assets/words.bin').then(r => r.arrayBuffer())])
  .then(([info, buf]) => { read = makeReader(info, buf) }).catch(e => console.warn('Using the built-in word list only:', e?.message))
export const isReady = () => Boolean(read)
export const ready = (ms = 2500) => read ? Promise.resolve() : Promise.race([warmUp(), new Promise(r => setTimeout(r, ms))])

const SURE = 0.34, WORDS_HELP = 0.22, RISKY = 0.5
// Best problems first. sure is false when it's a toss-up, so the app can ask instead of guessing.
// Which car it is says nothing about what's wrong with it, so its name is taken out before anything reads the sentence.
export const understand = said => {
  const text = withoutCar(said), words = match(text); if (!read) return words.length ? { ids: words, sure: true } : null
  const { p } = read(text), score = { ...p }; if (words[0]) score[words[0]] += WORDS_HELP
  const ids = Object.keys(score).sort((a, b) => score[b] - score[a])
  return { ids, sure: score[ids[0]] >= SURE && score[ids[0]] - score[ids[1]] > 0.06 }
}
const MAYBE = {
  brakes: "This could mean your brakes won't stop you. Don't drive it until this is sorted out.", hot: "This sounds like overheating. Turn it off and let it cool. Don't open any caps under the hood.", smell: 'This could be a leak or something burning. Turn it off and get some distance from it.',
  power: 'Losing power in traffic is dangerous. Get somewhere safe and stop.', steer: "Steering trouble can get worse fast. Don't drive it until this is sorted out.", tire: "That tire may not hold. Don't drive on it.", gear: "It could roll or lose power when you need it. Don't drive it until this is sorted out.", light: "Some lights mean stop right now. Pull over somewhere safe while you check which one it is."
}
// The fixed rules go first and always win. The trained model can only add a warning, never take one away.
export const dangerFor = said => {
  const text = withoutCar(said), rule = rules(said) || rules(text); if (rule || !read) return rule
  const r = read(text); if (r.danger < RISKY) return null
  const id = understand(text).ids[0]
  return { id: 'maybe', text: MAYBE[id] || "This sounds like it could be dangerous. Stop somewhere safe and don't drive it until you've gone through this." }
}
