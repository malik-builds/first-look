import test from 'node:test'
import assert from 'node:assert/strict'
const mem = new Map(); globalThis.localStorage = { getItem: k => mem.get(k) ?? null, setItem: (k, v) => mem.set(k, v) }
const { createStore } = await import('../js/store.js')
const KEY = 'first-look-v2', C = (id, at, title = 'T') => ({ id, at, title, s: { mode: 'local', problem: 'start', answers: [] } }), wait = ms => new Promise(r => setTimeout(r, ms))
const cloud = docs => ({ docs, use: async n => n === 'user' ? { id: async () => 'me' } : { collection: () => ({ get: async () => ({ docs: Object.entries(docs).map(([id, d]) => ({ id, data: () => d })) }), doc: id => ({ set: async v => { docs[id] = v } }) }) } })
const doc = c => ({ kind: 'case', at: c.at, json: JSON.stringify(c) })
test('broken saved data never breaks the page', () => {
  for (const bad of ['nope', 'null', '[]', '{"cases":[null,{"id":1},{"id":"a","at":1,"s":{"problem":"constructor","answers":[]}}],"car":5}']) { mem.set(KEY, bad); assert.deepEqual(createStore(() => {}).get().cases, []) }
})
test('the newer copy wins, both ways', async () => {
  mem.set(KEY, JSON.stringify({ cases: [C('a', 9, 'local new'), C('b', 1, 'local old')] }))
  const c = cloud({ a: doc(C('a', 5, 'cloud old')), b: doc(C('b', 6, 'cloud new')) }), s = createStore(() => {}); await s.connect(c.use)
  assert.deepEqual(s.get().cases.map(x => x.title), ['local new', 'cloud new']); await wait(800); assert.match(c.docs.a.json, /local new/)
})
test('a case deleted on one device stays deleted', async () => {
  mem.set(KEY, JSON.stringify({ cases: [C('a', 1)] })); const c = cloud({ a: doc(C('a', 1)) }), one = createStore(() => {}); await one.connect(c.use)
  one.dropCase('a'); await wait(800); assert.equal(c.docs.a.kind, 'gone')
  mem.set(KEY, JSON.stringify({ cases: [C('a', 1)] })); const two = createStore(() => {}); await two.connect(c.use); assert.deepEqual(two.get().cases, [])
})
test('no database: it still saves in the browser', async () => { mem.clear(); const s = createStore(() => {}); await s.connect(async () => null); s.saveCase(C('z', 3)); assert.equal(createStore(() => {}).get().cases.length, 1) })
