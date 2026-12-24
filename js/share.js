import { dangerById } from './words.js'
// A plan that fits in a link. Nothing is uploaded: the whole thing lives after the # in the address.
const KEYS = { p: 'problem', w: 'words', a: 'answers', r: 'results', d: 'danger' }
export const pack = S => {
  const o = { v: 1, p: S.problem, w: S.words.slice(0, 200), a: S.answers.map(x => [x.q, x.a]), r: S.results, d: S.danger?.id || '' }
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export const unpack = (code, { problems, checks, danger }) => {
  try {
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt())))
    if (o?.v !== 1 || typeof o.p !== 'string' || !Object.hasOwn(problems, o.p) || !Array.isArray(o.a)) return null
    const p = problems[o.p], real = (list, i) => Number.isInteger(i) && i >= 0 && i < list.length
    const answers = o.a.filter(x => Array.isArray(x) && real(p.q, x[0]) && (x[1] === -1 || real(p.q[x[0]].o, x[1]))).slice(0, 6).map(([q, a]) => ({ q, a }))
    const results = Object.fromEntries(Object.entries(o.r || {}).filter(([k, v]) => Object.hasOwn(checks, k) && ['ok', 'bad'].includes(v)))
    const words = String(o.w || '').slice(0, 200)
    // The sender's warning comes along by name, so shortened words can't lose it. The worst of the two wins.
    const sent = o.d ? dangerById(o.d) || { id: 'maybe', text: "The person who sent this was told not to drive it. Treat it as dangerous until it's checked." } : null, read = danger(words)
    const rank = d => !d ? 0 : ['gas', 'fire'].includes(d.id) ? 4 : d.id === 'battery' ? 3 : d.id === 'maybe' ? 1 : 2
    return { problem: o.p, words, answers, results, danger: rank(read) > rank(sent) ? read : sent }
  } catch { return null }
}
export { KEYS }
