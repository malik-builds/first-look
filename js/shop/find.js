// Finds places to take a car. The shop list ships with the app, cut into map squares, so all this ever asks for
// is the name of a square about 60 miles wide. Where the driver is stays on their device.
import { isStuck } from './lingo.js'

const EARTH = 3958.8, MILE_LAT = 69, WIDER = [12, 25, 60, 110], ENOUGH = 5, SHOWN = 6, TOWS = 3, ZIP_BYTES = 12
const rad = d => d * Math.PI / 180

export const milesBetween = (a, b) => {
  const h = Math.sin(rad(b.lat - a.lat) / 2) ** 2 + Math.cos(rad(a.lat)) * Math.cos(rad(b.lat)) * Math.sin(rad(b.lon - a.lon) / 2) ** 2
  return 2 * EARTH * Math.asin(Math.min(1, Math.sqrt(h)))
}
export const squaresNear = ({ lat, lon }, miles, size = 1) => {
  const dy = miles / MILE_LAT, dx = dy / Math.max(0.2, Math.cos(rad(lat))), first = (v, d) => Math.floor((v - d) / size) * size, out = []
  for (let a = first(lat, dy); a <= lat + dy; a += size) for (let b = first(lon, dx); b <= lon + dx; b += size) out.push(`${a}_${b}`)
  return out
}
export const goodZip = s => /^\d{5}(-\d{4})?$/.test(String(s).trim())
export const phoneText = p => `(${p.slice(0, 3)}) ${p.slice(3, 6)}-${p.slice(6)}`

// The part that is most likely at fault says what kind of place fits.
const BY_PART = { tire: 't', lugs: 't', pads: 'b', brakefluid: 'b', brakepedal: 'b', transmission: 'x', shifter: 'x', exhaust: 'u', catalytic: 'u' }
const WHY = { b: 'Does brakes', t: 'Tire shop', x: 'Transmission shop', u: 'Muffler and exhaust shop', e: 'Works on electric and hybrid', r: 'General repair', o: 'Tow truck', d: 'Dealer' }
const SAY = { b: 'a shop that does brakes', t: 'a tire shop', x: 'a transmission shop', u: 'an exhaust shop', r: 'a repair shop' }
export const needFor = ({ problem, answers, starts, sev = 0, causes = [] }, { car = {}, recalls = 0 } = {}) => {
  const tag = problem === 'tire' ? 't' : BY_PART[causes[0]?.part] || 'r'
  return { tag, say: SAY[tag], tow: sev === 2 || isStuck({ problem, answers, starts }), plugIn: ['ev', 'hybrid'].includes(car.power), dealer: recalls > 0 && car.make ? String(car.make).toLowerCase() : '' }
}

const fits = (s, need) => s.tags[0] !== 'd' && s.tags[0] !== 'o' && (need.tag === 't' ? s.tags.includes('t') || s.tags.includes('r') : s.tags.includes('r') || s.tags.includes(need.tag))
// Miles, adjusted: a place that specializes is worth a few minutes more driving, one that mostly sells tires is worth fewer.
const cost = (s, need) => s.miles - (need.tag !== 'r' && s.tags.includes(need.tag) ? 4 : 0) - (need.plugIn && s.tags.includes('e') ? 5 : 0) - (need.tow && s.tags.includes('m') ? 2 : 0) + (need.tag !== 't' && s.tags[0] === 't' ? 1.5 : 0)
const why = (s, need) => need.tow && s.tags.includes('m') ? 'Comes to you' : need.plugIn && s.tags.includes('e') ? WHY.e : s.tags.includes(need.tag) ? WHY[need.tag] : WHY[s.tags[0]]

const zipReader = buffer => {
  const v = new DataView(buffer), n = buffer.byteLength / ZIP_BYTES, code = i => v.getUint32(i * ZIP_BYTES, true)
  return zip => {
    const want = +String(zip).trim().slice(0, 5); let lo = 0, hi = n - 1
    while (lo < hi) { const mid = (lo + hi) >> 1; if (code(mid) < want) lo = mid + 1; else hi = mid }
    // Post office box ZIPs have no area of their own. The closest number that starts the same way is in the same town.
    const i = [lo, lo - 1].filter(k => k >= 0 && k < n && Math.floor(code(k) / 100) === Math.floor(want / 100)).sort((a, b) => Math.abs(code(a) - want) - Math.abs(code(b) - want))[0]
    return i == null ? null : { lat: v.getFloat32(i * ZIP_BYTES + 4, true), lon: v.getFloat32(i * ZIP_BYTES + 8, true) }
  }
}

export const createFinder = load => {
  const kept = new Map()
  const once = name => {
    if (!kept.has(name)) kept.set(name, load(name).catch(e => { kept.delete(name); throw e }))
    return kept.get(name)
  }
  const square = async id => {
    const [a, b] = id.split('_').map(Number), { c, s } = await once(`shops/${id}.json`)
    return s.map(([name, tags, dy, dx, phone, street, city, site]) => ({ name, tags, phone, street, city: c[city], site, lat: a + dy / 1e4, lon: b + dx / 1e4 }))
  }
  return {
    async zip(code) { return goodZip(code) ? zipReader(await once('zips.bin'))(code) : null },
    async near(at, need) {
      const index = await once('shops/index.json'), size = index.size || 1
      let all = [], within = 0
      const pick = test => all.filter(test).sort((x, y) => cost(x, need) - cost(y, need) || x.miles - y.miles)
      for (const miles of WIDER) {
        within = miles
        const squares = squaresNear(at, miles, size).filter(id => Object.hasOwn(index.tiles, id))
        all = (await Promise.all(squares.map(square))).flat().map(s => ({ ...s, miles: milesBetween(at, s) })).filter(s => s.miles <= miles)
        if (pick(s => fits(s, need)).length >= ENOUGH) break
      }
      const tidy = s => ({ ...s, why: why(s, need) })
      const dealer = need.dealer ? all.filter(s => s.tags === 'd' && s.name.toLowerCase().includes(need.dealer)).sort((x, y) => x.miles - y.miles)[0] : null
      return {
        within, looked: all.length,
        shops: pick(s => fits(s, need)).slice(0, SHOWN).map(tidy),
        tows: need.tow ? all.filter(s => s.tags.includes('o')).sort((x, y) => (x.tags[0] !== 'o') - (y.tags[0] !== 'o') || x.miles - y.miles).slice(0, TOWS).map(s => ({ ...s, why: WHY.o })) : [],
        dealer: dealer ? { ...dealer, why: WHY.d } : null
      }
    }
  }
}
