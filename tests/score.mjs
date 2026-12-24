// Scores the whole reading step (fixed rules + trained model) on sentences nobody tuned for. Run: node tests/score.mjs [older copy of js/]
import { readFileSync } from 'node:fs'
import { pathToFileURL } from 'node:url'
import * as U from '../js/understand.js'
const load = f => JSON.parse(readFileSync(new URL(f, import.meta.url))), bin = readFileSync(new URL('../assets/words.bin', import.meta.url)), old = process.argv[2]
U.setReader(U.makeReader(load('../assets/words.json'), bin.buffer.slice(bin.byteOffset, bin.byteOffset + bin.length)))
const E = old ? await import(pathToFileURL(`${old}/engine.js`)) : null
const read = E ? t => { const m = E.match(t); return m.length ? { ids: m, sure: true } : null } : U.understand, danger = E ? E.dangerIn : U.dangerFor
const pct = (a, b) => `${a}/${b} (${Math.round(a / b * 100)}%)`
for (const f of ['final', 'drivers']) {
  const rows = load(`./${f}.json`), n = { right: 0, asks: 0, wrong: 0, top3: 0, hit: 0, miss: [], scare: 0 }
  for (const x of rows) {
    const r = read(x.t), fits = id => id === x.p || (x.alt || []).includes(id); if (!r || !r.sure) n.asks++; else if (fits(r.ids[0])) n.right++; else n.wrong++
    if (r?.ids.slice(0, 3).some(fits)) n.top3++
    const d = danger(x.t); if (x.danger && d) n.hit++; if (x.danger && !d) n.miss.push(x.t); if (x.danger === false && d) n.scare++
  }
  const bad = rows.filter(x => x.danger).length, fine = rows.filter(x => x.danger === false).length
  console.log(`${f}: right first try ${pct(n.right, rows.length)}, asks you to pick ${pct(n.asks, rows.length)}, wrong ${pct(n.wrong, rows.length)}, right one in its top 3 ${pct(n.top3, rows.length)}`)
  if (bad) console.log(`  dangerous ones caught ${pct(n.hit, bad)}, false alarms ${pct(n.scare, fine)}\n  missed:\n   ${n.miss.join('\n   ')}`)
}
