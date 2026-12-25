// Turns answers and check results into the next question, a ranked list of causes and an ordered plan.
// Pure functions: nothing here touches the page, and nothing is changed in place.
import { PROBLEMS, CHECKS } from './know.js'
import { tidy } from './words.js'
export { dangerIn, isGetOut } from './words.js'

const parseStep = s => { const [id, when] = s.split('?'); return { id, when: when ? when.split(',') : null } }
const isElectric = car => car?.power === 'ev'

// Some dangers rule out whole steps, whoever wrote the plan: no engine and no sparks near fuel, no touching a bad battery.
const ENGINE_ON = ['pedal', 'steerturn', 'jump', 'climate']
export const guard = (ids, danger) => ['gas', 'fire'].includes(danger) ? ['out', 'tow'] : danger === 'battery' ? ids.filter(x => !['jump', 'battery', 'lights'].includes(x)) : ['smell', 'hot', 'maybe'].includes(danger) ? ids.filter(x => !ENGINE_ON.includes(x)) : ids

// Electric and hybrid cars have high voltage inside, and their own way to be jumped.
const ORANGE = 'Never touch orange cables. They are high voltage. '
export const checkFor = (id, power) => {
  const c = CHECKS[id]
  if (!c || !['ev', 'hybrid'].includes(power)) return c
  if (id === 'jump') return { ...c, art: undefined, look: `${ORANGE}Your car also has a small 12-volt battery. Where it is and how to jump it is different on every model, so follow your owner's manual or call roadside help.` }
  return ['battery', 'fuse', 'coolant', 'bfluid'].includes(id) ? { ...c, look: ORANGE + c.look } : c
}

// Best matching problems for a messy sentence, strongest first.
// Two clues together say more than either word alone: a noise that comes with stopping is a brake noise.
const STRONG = [[/(squeak|squeal|nois|grind|scrap|scream|sound)\w*.*\b(brak\w*|stop(ping)?|slow(ing)?)\b|\b(brak\w*|stop(ping)?|slow(ing)?)\b.*(squeak|squeal|nois|grind|scrap|scream|sound)/i, 'brakes'], [/\b(dies|stalls|shuts off|cuts out)\b/i, 'power']]
export const match = text => Object.entries(PROBLEMS)
  .map(([id, p]) => ({ id, score: (tidy(text).match(p.re) || []).length + (STRONG.find(([re]) => re.test(tidy(text)))?.[1] === id ? 3 : 0) }))
  .filter(x => x.score > 0).sort((a, b) => b.score - a.score).map(x => x.id)

// answers: [{q: question index, a: option index or -1 for "not sure"}]
const tagsOf = (p, answers) => answers.flatMap(({ q, a }) => a < 0 ? [] : Object.entries(p.q[q].o[a].up).filter(([, n]) => n > 0).map(([k]) => k))

export const nextQuestion = (id, answers) => {
  const p = PROBLEMS[id], tags = tagsOf(p, answers), asked = new Set(answers.map(x => x.q))
  const i = p.q.findIndex((q, n) => !asked.has(n) && (!q.when || q.when.some(t => tags.includes(t))))
  return i < 0 ? null : { index: i, ...p.q[i] }
}

const UNUSUAL = { k: 'other', text: 'Not one of the usual causes. A shop should take a look', part: null, found: false, score: 1 }

// "Less likely" needs a check that came back fine, and "most likely" needs something that points at it.
const rankOf = (c, i) => c.found ? 'found' : c.score > 0 ? i === 0 ? 'top' : 'maybe' : c.ruled ? 'less' : 'maybe'

// level: what a shop, or the driver talking to one, has already said about driving it. It can only raise the answer.
export const plan = (id, answers = [], results = {}, { car, danger, level = 0 } = {}) => {
  const p = PROBLEMS[id], ev = isElectric(car), tags = tagsOf(p, answers), known = tags.length > 0
  const sevs = answers.map(({ q, a }) => a < 0 ? p.unsure : p.q[q].o[a].sev), base = sevs.length ? Math.max(...sevs) : p.unsure
  // Nobody knows what is wrong and it may be serious: leave out anything that needs the engine running.
  const careful = !known && (danger || base === 2)
  const risk = tags.includes('fuelleak') ? 'gas' : danger?.id
  const wanted = p.s.map(parseStep).filter(s => !(ev && CHECKS[s.id].gas) && !(careful && ENGINE_ON.includes(s.id)) && (!s.when || !known || s.when.some(t => tags.includes(t))))
  const steps = guard(wanted.map(s => s.id), risk).map(x => ({ id: x }))
  const boost = answers.reduce((m, { q, a }) => a < 0 ? m : Object.entries(p.q[q].o[a].up).reduce((n, [k, v]) => ({ ...n, [k]: (n[k] || 0) + v }), m), {})
  const seen = r => Object.keys(results).filter(k => results[k] === r && Object.hasOwn(CHECKS, k)) // everything they looked at counts, even a check a shop asked for that isn't on this list
  const found = k => seen('bad').some(c => (CHECKS[c].up || []).includes(k))
  const cleared = k => seen('ok').filter(c => (CHECKS[c].up || []).includes(k)).reduce((n, c) => n + (CHECKS[c].clear || 3), 0)
  const causes = p.c.filter(([, , , , gasOnly]) => !(ev && gasOnly))
    .map(([k, text, part, base = 0]) => ({ k, text, part, found: found(k), ruled: cleared(k) > 0, score: base + (boost[k] || 0) + (found(k) ? 20 : 0) - cleared(k) }))
  const likely = causes.some(c => boost[c.k] > 0 && c.score > 0)
  const fits = !known || causes.some(c => boost[c.k] > 0)
  const top = (fits ? causes : [UNUSUAL]).filter(c => !likely || boost[c.k] > 0 || c.found).filter(c => c.k !== 'acw' || !known || tags.includes('acw')).sort((a, b) => b.score - a.score).slice(0, 4)
    .map((c, i) => ({ ...c, rank: rankOf(c, i) }))
  // "Not sure" on every question takes the careful answer. A found hazard or a danger word can only raise the level.
  const sev = Math.max(base, danger ? 2 : 0, level, ...seen('bad').map(c => CHECKS[c].badSev || 0))
  const ids = steps.map(s => s.id)
  const withTow = sev === 2 && !ids.includes('tow') && !ids.includes('spare') ? [...ids, 'tow'] : ids
  const withStop = sev === 2 && danger && !withTow.some(x => CHECKS[x].lvl === 0) ? ['stop', ...withTow] : withTow
  const ordered = [...withStop].sort((a, b) => CHECKS[a].lvl - CHECKS[b].lvl)
  return { problem: id, sev, causes: top, steps: ordered, shop: p.shop, done: ordered.filter(x => results[x]).length }
}

// Words that mean "get out" skip the questions. What was typed already answers the first one, so it counts as the answer.
const TYPED = { gas: { smell: 0, leak: 5 }, fire: { smell: 1 } }
export const answersIn = (id, danger) => { const a = TYPED[danger?.id]?.[id]; return a == null ? [] : [{ q: 0, a }] }

export const said = (id, answers) => answers.filter(x => x.a >= 0).map(({ q, a }) => PROBLEMS[id].q[q].o[a].label)

// The note a driver can read out loud or send to a shop.
export const mechanicNote = ({ words, title, details = [], steps, results, car, extra }) => {
  const c = car && [car.year, car.make, car.model].filter(Boolean).join(' ')
  const line = (k, label) => steps.filter(s => results[s.id] === k).map(s => `- ${s.t}: ${label(s)}`)
  const checked = [...line('bad', s => s.bad), ...line('ok', s => s.good)]
  return [
    c && `Car: ${c}${car.miles ? `, ${car.miles} miles` : ''}`, words && `What it's doing: "${words}"`, `Problem: ${[title, ...details].filter(Boolean).join('. ')}.`, extra,
    checked.length ? `\nWhat I already checked:\n${checked.join('\n')}` : '',
    '\nPlease show me the problem first, give me a written estimate before any work, and save the old parts for me.'
  ].filter(Boolean).join('\n')
}
