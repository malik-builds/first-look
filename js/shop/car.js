// Reads "my 2014 civic, 98k miles" the way a person says it, so nobody has to fill in four boxes.
const MAKES = [
  ['Land Rover', 'land ?rover'], ['Alfa Romeo', 'alfa ?romeo'], ['Mercedes-Benz', 'mercedes(?:[ -]?benz)?|benz'], ['Chevrolet', 'chevrolet|chevy'], ['Volkswagen', 'volkswagen|vw'], ['BMW', 'bmw|bimmer|beamer'], ['Cadillac', 'cadillac|caddy'], ['GMC', 'gmc'],
  ...'Acura Audi Buick Chrysler Dodge Fiat Ford Genesis Honda Hyundai Infiniti Jaguar Jeep Kia Lexus Lincoln Lucid Mazda Mercury Mini Mitsubishi Nissan Oldsmobile Polestar Pontiac Porsche Ram Rivian Saab Saturn Scion Smart Subaru Suzuki Tesla Toyota Volvo'.split(' ').map(m => [m, m.toLowerCase()])
]
// Common cars, so "my civic" is enough. ~ is also an everyday word, fine after "my". * needs a make or a year in front ("the pilot light is on" is not a Honda).
const MODELS = {
  Honda: 'Civic Accord~ CR-V HR-V Pilot* Odyssey~ Fit* Element* Insight* Ridgeline', Toyota: 'Corolla Camry RAV4 Prius Tacoma Tundra* Highlander~ Sienna Yaris Avalon 4Runner Matrix* Venza Echo* Sequoia*', Nissan: 'Altima Sentra Rogue* Maxima Versa* Murano Pathfinder~ Frontier* Juke* Leaf* Xterra Cube*',
  Ford: 'F-150 F-250 Focus* Fusion* Escape* Explorer* Mustang~ Fiesta* Taurus* Edge* Ranger* Expedition* Bronco~', Chevrolet: 'Malibu~ Silverado Equinox~ Cruze Impala~ Tahoe~ Suburban* Camaro Cobalt* Sonic* Spark* Traverse* Trax Aveo Bolt* Volt* Corvette Colorado*', Hyundai: 'Elantra Sonata~ Tucson* Santa_Fe* Accent* Veloster Kona* Palisade*',
  Kia: 'Soul* Optima Forte* Sorento Sportage Rio* Sedona* Telluride* Niro Seltos Spectra', Volkswagen: 'Jetta Passat Golf* Beetle* Tiguan Atlas* GTI', Subaru: 'Outback~ Forester~ Impreza Legacy* Crosstrek WRX', Mazda: '3* 6* CX-5 CX-9 Miata', Dodge: 'Grand_Caravan Charger* Challenger* Dart* Journey* Durango~ Caravan~ Avenger*', Ram: '1500* 2500*',
  Jeep: 'Grand_Cherokee Wrangler~ Cherokee~ Liberty* Patriot* Compass* Renegade*', Chrysler: '200* 300* Pacifica PT_Cruiser', GMC: 'Sierra* Terrain* Acadia* Yukon* Envoy*', Buick: 'LeSabre Century* Regal* Enclave* LaCrosse Encore*', Pontiac: 'G6 Grand_Prix* Grand_Am Vibe* Sunfire', Saturn: 'Ion* Vue*',
  Acura: 'TSX MDX RDX Integra ILX', Tesla: 'Model_3* Model_Y* Model_S* Model_X*', Mitsubishi: 'Lancer~ Outlander Eclipse* Galant Mirage*', Scion: 'tC* xB* FR-S', Mini: 'Cooper*', Lexus: 'RX_350 ES_350 IS_250'
}
const loose = name => name.toLowerCase().replace(/[^a-z0-9]+/g, '[ -]?').replace(/^f\[ -\]\?/, 'f[ -]?')
const KNOWN = Object.entries(MODELS).flatMap(([make, list]) => list.split(' ').map(x => { const name = x.replace(/[~*]$/, '').replace(/_/g, ' '); return { make, name, sure: /[~*]$/.test(x) ? x.at(-1) : '', re: loose(name) } }))
const ELECTRIC = new Set(['Tesla', 'Rivian', 'Lucid', 'Polestar', 'Leaf', 'Bolt']), HYBRID = new Set(['Prius', 'Insight', 'Volt'])
const FILLER = /\b(?:my|mine|a|an|the|its|it's|it|is|was|has|have|got|with|on|about|around|i|drive|driving|car|miles?|mi|hybrid|electric|ev)\b/gi, MAX_TEXT = 200, OLDEST = 1980, MAX_MILES = 999999

const wrap = re => `(?<![\\w])(?:${re})(?![\\w])`
const tidy = x => (typeof x === 'string' ? x : '').slice(0, MAX_TEXT).replace(/[^\p{L}\p{N} .,&'+-]/gu, ' ').replace(/\bmazda(\d|cx)/gi, 'mazda $1').replace(/\s+/g, ' ').trim()
const yearOf = s => {
  const next = new Date().getFullYear() + 1
  for (const m of s.matchAll(/(?<![\d,.])(?:'(\d\d)|(\d{4}))(?!\d|,\d|\s*(?:k\b|mi(?:les?)?\b))/g)) { const y = m[2] ? +m[2] : +m[1] + (+m[1] > next % 100 ? 1900 : 2000); if (y >= OLDEST && y <= next) return { year: String(y), at: m[0] } }
  return null
}
const MILES = /(?<![\w-])(?:(\d{1,3}(?:\.\d)?) ?k\b(?: ?mi(?:les?)?\b)?|(\d{1,3},\d{3}|\d{5,6})(?: ?mi(?:les?)?)?\b|(\d{3,6}) ?mi(?:les?)?\b)/i
const milesOf = s => { const m = s.match(MILES), n = !m ? 0 : m[1] ? Math.round(m[1] * 1000) : +(m[2] || m[3]).replace(',', ''); return n > 0 && n <= MAX_MILES ? { miles: String(n), at: m[0] } : null }
const style = w => /^\d/.test(w) ? w : /\d/.test(w) ? w.toUpperCase() : w[0].toUpperCase() + w.slice(1)
const power = (make, model, s) => ELECTRIC.has(make) || ELECTRIC.has(model) || /\belectric\b|\bev\b/i.test(s) ? { power: 'ev' } : HYBRID.has(model) || /\bhybrid\b/i.test(s) ? { power: 'hybrid' } : {}

// One letter off is still a match, for names long enough that it can't be anything else.
const NAME_MIN = 5, WORD_MIN = 4
const oneOff = (a, b) => {
  if (a === b) return true; if (Math.abs(a.length - b.length) > 1) return false
  let i = 0; while (a[i] === b[i] && i < a.length) i++
  const swapped = a[i] === b[i + 1] && a[i + 1] === b[i] && a.slice(i + 2) === b.slice(i + 2)
  return swapped || a.slice(i + 1) === b.slice(i + 1) || a.slice(i) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i)
}
const NAMES = [...new Set([...MAKES.map(([name]) => name), 'Chevy', ...KNOWN.map(k => k.name)])].map(n => n.toLowerCase()).filter(n => n.length >= NAME_MIN && /^[a-z]+$/.test(n))
const PLAIN = new Set('start stark park parks spare sparks over cover river real legal force fort forty forth forge range ranged danger anger charge charged quick brick buck carry cancer dancer enjoy verse cooler copper fore lance mart'.split(' ')) // everyday words that sit one letter from a car's name
const spell = s => s.split(' ').map(w => { const x = w.toLowerCase(); return x.length < WORD_MIN || !/^[a-z]+$/.test(x) || PLAIN.has(x) || NAMES.includes(x) ? w : NAMES.find(n => oneOff(x, n)) || w }).join(' ')

// An answer to "what car is it?". Anything that names a make or a car we know counts.
export const readCar = text => {
  const s = spell(tidy(text)).replace(/^((?:my|a|an|the) )?(\d\d)(?= [a-z]{2,})(?! (?:k|mi|miles?)\b)/i, "$1'$2"), y = yearOf(s), rest = y ? s.replace(y.at, ' ') : s, mi = milesOf(rest)
  const left = (mi ? rest.replace(mi.at, ' ') : rest).replace(FILLER, ' ').replace(/[,.]/g, ' ').replace(/\s+/g, ' ').trim()
  const brand = /\bdodge ram\b/i.test(left) ? MAKES.find(m => m[0] === 'Ram') : MAKES.find(([, re]) => new RegExp(wrap(re), 'i').test(left)), after = brand ? left.replace(new RegExp(`^.*?${wrap(brand[1])}`, 'i'), '').trim() : ''
  const car = KNOWN.find(k => (!brand || k.make === brand[0]) && (brand || !/^\d+$/.test(k.name)) && new RegExp(wrap(k.re), 'i').test(brand ? after || left : left))
  if (!brand && !car) return null
  const make = brand?.[0] || car.make, model = (car?.name || after.split(' ').slice(0, 3).filter(Boolean).map(style).join(' ')).slice(0, 32).trim()
  return { ...(y && { year: y.year }), make, ...(model && { model }), ...(mi && { miles: mi.miles }), ...power(make, model, s) }
}

// A car mentioned while describing the problem. Much stricter, because "focus" and "ram" are also just words.
const YEAR = "(?:'\\d\\d|(?:19|20)\\d\\d)"
const MENTION = KNOWN.map(k => ({ k, re: new RegExp(`(?<![\\w'])(my )?(?:(${YEAR}) )?(?:(${MAKES.find(m => m[0] === k.make)[1]}) )?(?:${k.re})(?![\\w])(?: (${YEAR})(?!\\w))?`, 'i') }))
const mention = s => {
  for (const { k, re } of MENTION) {
    const m = s.match(re); if (!m) continue
    const [at, my, before, named, after] = m, number = /^\d/.test(k.name)
    if (!k.sure || named || (!number && (before || (k.sure === '~' && my)))) return { k, at, my, year: before || after }
  }
  return null
}
export const carInWords = text => {
  const s = tidy(text), hit = mention(s); if (!hit) return null
  const { k } = hit, y = yearOf(hit.year ?? ''), mi = s.match(/\b(?:has|with|at|got|have) (?:about |around |like |over |almost )?(\d[\d,.]* ?k?) ?mi(?:les)?\b(?! ago)/i), n = mi && milesOf(`${mi[1]} miles`)
  return { ...(y && { year: y.year }), make: k.make, model: k.name, ...(n && { miles: n.miles }), ...power(k.make, k.name, s) }
}

// The same sentence with the car's name taken out: "my 2014 honda civic grinds" -> "my car grinds".
const JUST_MAKE = new RegExp(`(?<![\\w'])((?:my|the|our|this|his|her|their) )(?:${YEAR} )?(?:${MAKES.map(m => m[1]).join('|')})(?![\\w])(?: (?=[a-z-]*\\d)(?=[\\d-]*[a-z])[a-z\\d-]{2,6}(?![\\w]))?`, 'gi'), MAX_CARS = 4
export const withoutCar = text => {
  let s = (typeof text === 'string' ? text : '').replace(/[\u2018\u2019]/g, "'").replace(/\bmazda(\d|cx)/gi, 'mazda $1')
  for (let i = 0; i < MAX_CARS; i++) { const hit = mention(s); if (!hit) break; s = s.replace(hit.at, `${hit.my || ''}car`) }
  return s.replace(JUST_MAKE, '$1car')
}
