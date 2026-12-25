import { PROBLEMS } from './know.js'

// Remembers the car and past checks. Uses this browser first, and the person's private space in the page's database when there is one.
const KEY = 'first-look-v2', MAX = 20
const EMPTY = { car: {}, cases: [], gone: [] }, list = x => Array.isArray(x) ? x : []
const isCase = c => typeof c?.id === 'string' && Number.isFinite(c.at) && c.s && (c.s.mode === 'ai' ? Array.isArray(c.s.reply?.steps) : Object.hasOwn(PROBLEMS, c.s.problem) && Array.isArray(c.s.answers))
const readLocal = () => { try { const x = JSON.parse(localStorage.getItem(KEY)) || {}; return { car: x.car && typeof x.car === 'object' ? x.car : {}, cases: list(x.cases).filter(isCase), gone: list(x.gone) } } catch { return EMPTY } }
const newest = cases => [...cases].sort((a, b) => b.at - a.at).slice(0, MAX)
const asDoc = c => ({ kind: 'case', json: JSON.stringify(c), at: c.at })
const writeLocal = d => { try { localStorage.setItem(KEY, JSON.stringify(d)) } catch { /* private mode: keep it in memory */ } }

// onChange: the person's own space loaded. onOther: another tab of this page saved something.
export const createStore = (onChange, onOther = () => {}) => {
  let data = readLocal(), col = null, chain = Promise.resolve()
  const timers = new Map()
  const push = (id, value) => { // one write at a time, waits for a pause in the tapping
    if (!col) return
    clearTimeout(timers.get(id))
    timers.set(id, setTimeout(() => { chain = chain.then(() => value() && col.doc(id).set(value())).catch(e => console.warn('First Look could not save:', e?.code || e)) }, 700))
  }
  const set = next => { data = next; writeLocal(data) }
  globalThis.addEventListener?.('storage', e => { if (e.key === KEY && e.newValue) { data = readLocal(); onOther() } })
  return {
    get: () => data,
    setCar(next) { set({ ...data, car: { ...next, at: Date.now() } }); push('car', () => ({ kind: 'car', ...data.car })) },
    saveCase(c) { set({ ...data, cases: [c, ...data.cases.filter(x => x.id !== c.id)].slice(0, MAX) }); push(c.id, () => { const x = data.cases.find(y => y.id === c.id); return x && asDoc(x) }) },
    // A deleted case leaves a small marker, so another device that still has it doesn't bring it back.
    dropCase(id) { set({ ...data, cases: data.cases.filter(x => x.id !== id), gone: [id, ...data.gone].slice(0, 100) }); push(id, () => ({ kind: 'gone', at: Date.now() })) },
    async connect(use) {
      try {
        const [db, user] = await Promise.all([use('db'), use('user')]), me = user && await user.id()
        if (!db || !me) return
        const c = db.collection(`data/users/${me}`), snap = await c.get()
        const docs = snap.docs.map(d => ({ id: d.id, ...d.data() })), remote = docs.filter(d => d.kind === 'case').flatMap(d => { try { return [JSON.parse(d.json)] } catch { return [] } }).filter(isCase)
        const gone = new Set([...data.gone, ...docs.filter(d => d.kind === 'gone').map(d => d.id)]), theirs = new Map(remote.map(x => [x.id, x]))
        const mine = data.cases.filter(x => !gone.has(x.id) && !(theirs.get(x.id)?.at >= x.at)), ids = new Set(mine.map(x => x.id)) // the newer copy wins
        const { kind: _k, id: _i, ...car } = docs.find(d => d.kind === 'car') || {}, carIsMine = (data.car.at || 0) > (car.at || 0)
        col = c
        set({ car: carIsMine ? data.car : { ...data.car, ...car }, gone: [...gone].slice(0, 100), cases: newest([...mine, ...remote.filter(x => !ids.has(x.id) && !gone.has(x.id))]) })
        if (carIsMine) push('car', () => ({ kind: 'car', ...data.car }))
        mine.forEach(x => push(x.id, () => asDoc(x)))
        data.gone.filter(id => theirs.has(id)).forEach(id => push(id, () => ({ kind: 'gone', at: Date.now() })))
        onChange()
      } catch (e) { console.warn('First Look is saving in this browser only:', e?.code || e) }
    }
  }
}
