// Real records for a real car, straight from the US government (NHTSA). Public, free, and no key needed.
const API = 'https://api.nhtsa.gov', VIN = 'https://vpic.nhtsa.dot.gov/api/vehicles/DecodeVinValues/'
const WAIT_MS = 30000 // on a bad day the government site takes 20 seconds to answer, and it is worth the wait
const get = async (url, ms = WAIT_MS) => { const r = await fetch(url, { signal: AbortSignal.timeout(ms) }); if (!r.ok) throw new Error(`NHTSA said ${r.status}`); return r.json() }
const ask = (c, model) => new URLSearchParams({ make: c.make.trim(), model, modelYear: String(c.year).trim() })
export const known = c => Boolean(c?.make?.trim() && c?.model?.trim() && /^(19|20)\d\d$/.test(String(c?.year).trim()))

// Their categories in plain words, and which of our problems each one belongs to.
const KIND = [
  [/SERVICE BRAKES|PARKING BRAKE/, 'Brakes', ['brakes']], [/STEERING/, 'Steering', ['steer', 'shake']], [/TIRES|WHEELS/, 'Tires and wheels', ['tire', 'shake']], [/POWER TRAIN/, 'Transmission', ['gear']],
  [/ENGINE/, 'Engine', ['start', 'hot', 'power', 'light', 'noise', 'leak']], [/ELECTRICAL/, 'Electrical', ['elec', 'start', 'light']], [/FUEL/, 'Fuel system', ['smell', 'leak', 'start', 'power']], [/SUSPENSION/, 'Suspension', ['noise', 'shake', 'steer']],
  [/AIR BAGS/, 'Air bags', []], [/SPEED CONTROL/, 'Gas pedal or cruise control', ['power']], [/VISIBILITY|WIPER/, 'Windows and wipers', ['elec']], [/LIGHTING/, 'Lights', ['elec']], [/SEAT/, 'Seats and seat belts', []], [/STRUCTURE|LATCHES/, 'Body, doors and locks', []], [/COLLISION|LANE|STABILITY/, 'Driver assist', []]
]
export const kindOf = text => KIND.find(([re]) => re.test(String(text).toUpperCase()))
const tidy = s => String(s || '').replace(/\s+/g, ' ').trim()
const firstLines = (s, n = 230) => { const t = tidy(s); if (t.length <= n) return t; const cut = t.slice(0, n), end = Math.max(cut.lastIndexOf('. '), cut.lastIndexOf('; ')); return end > 80 ? cut.slice(0, end + 1) : `${cut.slice(0, cut.lastIndexOf(' '))}…` }

export const shapeRecalls = d => (d.results || []).map(r => ({ id: tidy(r.NHTSACampaignNumber), part: kindOf(r.Component)?.[1] || tidy(r.Component).split(':')[0].toLowerCase(), what: firstLines(r.Consequence || r.Summary), fix: firstLines(r.Remedy, 150), date: tidy(r.ReportReceivedDate), stop: r.parkIt === true || r.parkOutSide === true }))
  .filter((r, i, a) => r.id && a.findIndex(x => x.id === r.id) === i).sort((a, b) => b.stop - a.stop)
export const shapeReports = d => {
  const n = {}; for (const r of d.results || []) for (const name of new Set(String(r.components || '').split(',').map(c => kindOf(c)?.[1]).filter(Boolean))) n[name] = (n[name] || 0) + 1
  return { total: (d.results || []).length, top: Object.entries(n).sort((a, b) => b[1] - a[1]).map(([name, count]) => ({ name, count })) }
}
export const forProblem = (reports, problem) => reports.top.filter(t => KIND.find(k => k[1] === t.name)?.[2].includes(problem)).reduce((s, t) => s + t.count, 0)
// The list spells some names its own way: MAZDA3, ES350, but IS 250. Other ways to say the same name, likeliest first.
export const spellings = ({ make, model }) => {
  const m = tidy(model), bare = m.replace(/\s+/g, ''), apart = m.replace(/^([a-z]+)(\d)/i, '$1 $2')
  return [...new Set([...(/^mazda$/i.test(tidy(make)) && /^\d$/.test(m) ? [`mazda${m}`] : []), m, ...(/^[a-z]+\s?\d+$/i.test(m) ? [bare, apart] : [])])].slice(0, 3)
}
const records = async (car, model) => {
  const q = ask(car, model), [a, b] = await Promise.allSettled([get(`${API}/recalls/recallsByVehicle?${q}`), get(`${API}/complaints/complaintsByVehicle?${q}`)])
  if (a.status === 'rejected' && b.status === 'rejected') throw a.reason
  return { car: [car.year, car.make, car.model].map(tidy).join(' '), recalls: a.status === 'fulfilled' ? shapeRecalls(a.value) : null, reports: b.status === 'fulfilled' ? shapeReports(b.value) : null }
}
export const lookup = async car => {
  let found; for (const model of spellings(car)) { found = await records(car, model); if (found.recalls?.length || found.reports?.total) break }
  return found
}
export const goodVin = v => /^[A-HJ-NPR-Z0-9]{17}$/i.test(String(v).trim())
export const fromVin = async vin => {
  const r = (await get(`${VIN}${encodeURIComponent(vin.trim())}?format=json`)).Results?.[0]; if (!r?.Make || !r?.Model) return null
  const cap = s => tidy(s).toLowerCase().replace(/(^|[\s-])\w/g, m => m.toUpperCase()), fuel = `${r.FuelTypePrimary} ${r.ElectrificationLevel}`.toLowerCase()
  return { year: tidy(r.ModelYear), make: cap(r.Make), model: tidy(r.Model), power: /bev|battery electric/.test(fuel) || tidy(r.FuelTypePrimary) === 'Electric' ? 'ev' : /hybrid|hev/.test(fuel) ? 'hybrid' : 'gas' }
}
