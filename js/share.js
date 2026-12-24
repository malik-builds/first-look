// A plan that fits in a link. Nothing is uploaded: the whole thing lives after the # in the address.
const KEYS = { p: 'problem', w: 'words', a: 'answers', r: 'results', d: 'danger' }
export const pack = S => {
  const o = { v: 1, p: S.problem, w: S.words.slice(0, 200), a: S.answers.map(x => [x.q, x.a]), r: S.results, d: S.danger?.id || '' }
  return btoa(String.fromCharCode(...new TextEncoder().encode(JSON.stringify(o)))).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')
}
export const unpack = (code, { problems, checks, danger }) => {
  try {
    const o = JSON.parse(new TextDecoder().decode(Uint8Array.from(atob(code.replace(/-/g, '+').replace(/_/g, '/')), c => c.charCodeAt())))
    const p = problems[o.p]; if (o.v !== 1 || !p || !Array.isArray(o.a)) return null
    const answers = o.a.filter(x => Array.isArray(x) && p.q[x[0]] && (x[1] === -1 || p.q[x[0]].o[x[1]])).slice(0, 6).map(([q, a]) => ({ q, a }))
    const results = Object.fromEntries(Object.entries(o.r || {}).filter(([k, v]) => checks[k] && ['ok', 'bad'].includes(v)))
    const words = String(o.w || '').slice(0, 200)
    return { problem: o.p, words, answers, results, danger: danger(words) || (o.d ? { id: 'maybe', text: "The person who sent this was told not to drive it. Treat it as dangerous until it's checked." } : null) }
  } catch { return null }
}
export { KEYS }
