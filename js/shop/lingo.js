// The translator: what a new driver says, in the words a shop uses, and what a shop says, in plain words.

// What each check means to a mechanic. Two stacked pennies are 3 mm. Lincoln's whole head showing is about 2/32 of tread.
export const CHECKED = {
  stop: { ok: 'Stopped, engine off', bad: 'Not stopped safely yet' }, out: { ok: 'Everyone is out and okay', bad: 'Smoke, flames, a fuel puddle, or someone feels sick' }, cool: { ok: 'Cooled down, no steam', bad: 'Still hot or steaming' },
  park: { ok: 'Firmly in Park, no change', bad: 'Starts in Neutral, or after moving the shifter' }, fuel: { ok: 'Has fuel', bad: 'Fuel gauge at or near E' }, lights: { ok: 'Headlights stay bright', bad: 'Headlights dim, or fade while cranking' },
  fob: { ok: 'Fob held to the button, no change', bad: 'Starts with the fob held to the button' }, battery: { ok: 'Battery terminals clean and tight', bad: 'Battery terminals corroded, or a cable is loose' }, pbrake: { ok: 'Parking brake was off', bad: 'Parking brake was on' },
  tires: { ok: 'All four tires look alike', bad: 'One tire is low, cut or bulging' }, pressure: { ok: 'Tire pressures match the door sticker', bad: 'One tire is well under the door sticker' }, tread: { ok: 'Tread above 2/32 (penny test)', bad: 'Tread at about 2/32 or less, or one edge worn (penny test)' },
  lugs: { ok: 'Lug nuts all on, none turn by hand', bad: 'A lug nut is missing or turns by hand' }, pedal: { ok: 'Brake pedal firm, holds', bad: 'Brake pedal soft, or sinks under steady pressure' }, wetwheel: { ok: 'No fluid at the wheels', bad: 'Clear to light brown fluid at a wheel' },
  pads: { ok: 'Pads look thicker than 3 mm (through the wheel)', bad: 'Pads look about 3 mm or less, or the rotor is grooved (through the wheel)' }, bfluid: { ok: 'Brake fluid between MIN and MAX', bad: 'Brake fluid below MIN' }, coolant: { ok: 'Coolant tank between the lines', bad: 'Coolant tank empty or below MIN' },
  under: { ok: 'Dry underneath', bad: 'Colored or slick puddle underneath' }, oil: { ok: 'Oil between the marks', bad: 'Oil below the low mark' }, gascap: { ok: 'Gas cap was tight', bad: 'Gas cap was loose or cracked' }, hanging: { ok: 'Nothing hanging underneath', bad: 'Pipe or panel hanging underneath' },
  loose: { ok: 'Still there with loose items out', bad: 'Gone with loose items out' }, belt: { ok: 'Drive belt whole and tight', bad: 'Drive belt frayed, loose or missing' }, steerturn: { ok: 'Steering smooth while parked', bad: 'Steering heavy, jerky or whining while parked' },
  climate: { ok: 'Climate settings right, still not working', bad: 'A climate setting was off, or the fan only works on some speeds' }, cabin: { ok: 'Cabin filter light colored', bad: 'Cabin filter dirty or clogged' }, airfilter: { ok: 'Engine air filter light colored', bad: 'Engine air filter dark and clogged' },
  fuse: { ok: 'Fuse is good', bad: 'Fuse is blown' }, record: { ok: 'Has a recording of it', bad: "Won't do it right now" }, jump: { ok: "Jump start didn't help", bad: 'Starts with a jump' }, battest: { ok: 'Battery tested good', bad: 'Battery failed a test' },
  code: { ok: 'No stored code', bad: 'Has a code to show you' }, spare: { ok: 'Spare is on', bad: 'No usable spare' }, tow: { ok: 'Tow is on the way', bad: 'No tow lined up yet' }
}

// The driver's own answers, the way a shop writes them down. Same order as the questions in know.js.
export const HEARS = {
  start: [['Rapid clicking, no crank', 'No crank, no sound', 'Cranks, no start', 'Single click, no crank'], ['Dash lights normal', 'Dash lights dim or flickering', 'No dash lights']],
  light: [['Check engine light on, steady', 'Check engine light flashing', 'Oil pressure light on', 'Coolant temperature light on', 'Charging system light on', 'TPMS light on', 'Red brake warning light on', 'ABS light on', 'Power steering light on', 'Another warning light on']],
  brakes: [['High-pitched squeal when braking', 'Metal-on-metal grinding when braking', 'Soft or sinking brake pedal', 'Pulsation when braking', 'Pulls to one side when braking'], ['Mostly on cold or wet mornings', 'Every stop, not only when cold']],
  hot: [['Steam from under the hood', 'Temperature gauge high, no steam', 'Ran hot, cooled off since'], ['Overheats in traffic', 'Overheats on the highway', 'Overheats all the time']],
  shake: [['Vibration at highway speed', 'Vibration when braking', 'Shakes sitting still', 'Shakes on acceleration', 'Shakes since hitting a pothole or curb'], ['Check engine light flashing', 'Check engine light not flashing'], ['Wheels or tires worked on lately', 'No recent wheel or tire work']],
  leak: [['Clear water', 'Colored fluid: green, yellow, orange or pink', 'Brown or black oily fluid', 'Red or reddish brown oily fluid', 'Clear to light brown slick fluid by a wheel', 'Leak smells like fuel'], ['A few drops', 'A puddle']],
  smell: [['Fuel smell', 'Burning smell', 'Sweet smell, like coolant', 'Rotten egg smell', 'Exhaust smell in the cabin', 'Musty smell from the vents']],
  noise: [['Squeal at startup', 'Clunk over bumps', 'Hum that rises with road speed', 'Clicking on turns', 'Loud exhaust', 'Rattle', 'Deep engine knock', 'Grinding when braking']],
  power: [['Stalls while driving', 'Stalls when coming to a stop', 'Low power or hesitation'], ['Check engine light flashing', 'Check engine light on, steady', 'Charging system light on', 'No warning light']],
  steer: [['Heavy steering', 'Pulls to one side', 'Loose steering, wanders', 'Steering wheel shimmy']], tire: [['Flat tire', 'Tire low on air', 'Nail or screw in the tire', 'Sidewall bubble or cut']],
  ac: [['A/C blows warm', 'Heater blows cold', 'Weak or no airflow', 'Musty smell from the vents']], gear: [['Stuck in Park', 'Slips: revs with little movement', 'Harsh shifts', "Won't go into gear"]], elec: [['Battery keeps going dead', 'Lights flicker or dim', 'One accessory not working', 'Several electrical faults at once']]
}
// It can't get to a shop by itself. starts: what the AI's plan said, when there is one.
export const isStuck = ({ problem, answers = [], starts }) => problem === 'start' || starts === false || (problem === 'gear' && answers.some(x => x.q === 0 && x.a === 0))
export const shopSaid = (problem, answers) => answers.filter(x => x.a >= 0).map(({ q, a }) => HEARS[problem]?.[q]?.[a]).filter(Boolean)

// Quick facts shops always ask for. Each choice: [what the driver taps, what the shop reads].
export const SPOTS = {
  fl: ['Front left', 'Left front (driver side)'], fr: ['Front right', 'Right front (passenger side)'], rl: ['Back left', 'Left rear (driver side)'], rr: ['Back right', 'Right rear (passenger side)'],
  hood: ['Under the hood', 'Engine bay'], in: ['Inside the car', 'Inside the cabin'], under: ['Underneath', 'Underneath the car']
}
export const FACTS = {
  where: { ask: 'Where does it seem to come from?', o: SPOTS },
  often: { ask: 'How often does it do it?', o: { always: ['Every time', 'Every time'], some: ['Sometimes', 'Comes and goes'], once: ['Just once', 'Happened once so far'] } },
  since: { ask: 'When did it start?', o: { today: ['Today', 'Started today'], week: ['This week', 'Started this week'], month: ['This month', 'Started this month'], long: ['Longer ago', 'Going on for more than a month'] } },
  warm: { ask: 'Is it worse cold or warmed up?', o: { cold: ['When it is cold', 'Worse cold'], warm: ['Once it warms up', 'Worse warmed up'], same: ['No difference', 'Same cold or warm'] } },
  light: { ask: 'Any warning lights on the dash?', o: { none: ['None', 'No warning lights'], amber: ['A yellow one', 'Yellow warning light on'], red: ['A red one', 'Red warning light on'], flash: ['One that flashes', 'Flashing warning light'] } },
  work: { ask: 'Any work done on it lately?', o: { none: ['No', 'No recent work'], tires: ['Tires or wheels', 'Recent tire or wheel work'], brakes: ['Brakes', 'Recent brake work'], other: ['Something else', 'Other recent work'] } },
  drive: { ask: 'Can it be driven?', o: { yes: ['Yes, it drives fine', 'Driving normally'], slow: ['Only short, slow trips', 'Short, slow trips only'], no: ['No, it stays parked', 'Parked. Needs a tow'] } }
}
// Answers that already settle one of those facts, so nobody is asked twice. Key: problem, question, answer.
const SETTLED = {
  'brakes.1.0': { often: 'some', warm: 'cold' }, 'brakes.1.1': { often: 'always' }, 'hot.1.2': { often: 'always' }, 'shake.1.0': { light: 'flash' }, 'shake.2.0': { work: 'tires' }, 'power.1.0': { light: 'flash' }, 'power.1.1': { light: 'amber' }, 'power.1.2': { light: 'red' }, 'power.1.3': { light: 'none' },
  'light.0.0': { light: 'amber' }, 'light.0.1': { light: 'flash' }, 'light.0.2': { light: 'red' }, 'light.0.3': { light: 'red' }, 'light.0.4': { light: 'red' }, 'light.0.5': { light: 'amber' }, 'light.0.6': { light: 'red' }, 'light.0.7': { light: 'amber' }
}
export const alreadyKnown = (problem, answers = []) => Object.assign({}, ...answers.map(({ q, a }) => SETTLED[`${problem}.${q}.${a}`]))
const NEEDS = { steer: ['since', 'often'], start: ['since', 'often'], light: ['since', 'work'], hot: ['since', 'often'], power: ['since', 'often', 'warm'], ac: ['since', 'often'], gear: ['since', 'often', 'warm'], elec: ['since', 'often'], tire: ['where', 'since'], leak: ['where', 'since'], other: ['since', 'often', 'where'] }
export const factsFor = (problem, answers = []) => { const known = alreadyKnown(problem, answers); return (NEEDS[problem] || ['where', 'often', 'since']).filter(k => !known[k]) }

// What a shop may ask a beginner to look at. Nothing that needs a tow truck, a jump or a tool store.
export const LOOKABLE = ['pads', 'pedal', 'bfluid', 'wetwheel', 'tires', 'tread', 'pressure', 'lugs', 'under', 'coolant', 'oil', 'belt', 'battery', 'lights', 'fuse', 'airfilter', 'cabin', 'gascap', 'hanging', 'steerturn', 'climate', 'park', 'pbrake', 'fob', 'fuel', 'record', 'code']

// Shop words that new drivers don't know. Longest first, so "wheel bearing" wins over "wheel".
const G = (re, means, part) => ({ re, means, part })
export const GLOSSARY = [
  G('diag(?:nostic|nosis)? (?:fee|charge)s?', 'What they charge to find the problem. Ask if it comes off the repair.'), G('diag(?:nostics?|nosis)?', 'Finding out what is wrong.'), G('core charge', 'A deposit you get back when they return your old part.'), G('book time|labor (?:hours?|rate)', 'How long a guide says the job takes. It is part of the price.'),
  G('OEM', "Parts from your car's own maker."), G('aftermarket', 'Parts made by another company. Often cheaper.'), G('reman(?:ufactured)?|rebuilt', 'A used part made to work like new.'), G('TSB', 'A note from the car maker about a known problem.'),
  G('(?:turn|resurface|machine)(?:ed|ing)? the rotors', 'Shaving the brake disc flat instead of buying a new one.', 'pads'), G('(?:be|get|getting) turned|resurfaced|machined', 'Shaved flat again instead of replaced.', 'pads'), G('rotors?', 'The metal disc your brake pads squeeze.', 'pads'), G('calipers?', 'The clamp that squeezes the brake pads.', 'pads'), G('(?:brake )?pads?', 'The blocks that squeeze the disc to slow the wheel.', 'pads'), G('brake drums?|brake shoes?', 'An older kind of brake that pushes out inside a metal drum.', 'pads'),
  G('bleed(?:ing)? the brakes|bleed the lines', 'Pushing air out of the brake lines so the pedal feels firm.', 'brakefluid'), G('master cylinder', "Turns your foot's push into brake pressure.", 'brakefluid'), G('brake (?:lines?|hoses?)', 'The tubes that carry brake fluid to the wheels.', 'brakefluid'),
  G('wheel bearings?|hub assembly', 'Lets the wheel spin smoothly. A bad one hums.', 'tire'), G('struts?|shocks?', 'The springy legs that soak up bumps.', 'suspension'), G('control arms?|ball joints?|bushings?|sway bar(?: links?)?', 'A link that holds the wheel in place.', 'suspension'), G('tie rods?|steering rack', 'The rods that turn the wheels when you steer.', 'steering'),
  G('(?:wheel )?alignment', 'Setting the wheels so they point straight.', 'tire'), G('wheel balanc(?:e|ing)|balance the (?:wheels|tires)', 'Adding tiny weights so the wheels stop shaking.', 'tire'), G('CV (?:axles?|joints?|boots?)', 'The bendy shaft that turns the front wheels.', 'cvjoint'),
  G('serp(?:entine)? belt|drive belt', 'The rubber belt that runs the alternator and other parts.', 'belt'), G('tensioner|idler pulley', 'The little wheel that keeps the belt tight.', 'belt'), G('alternator', 'Makes electricity while you drive and charges the battery.', 'alternator'), G('starter', 'The motor that gets the engine turning.', 'starter'), G('battery terminals?|terminals?', 'The metal posts on top of the battery.', 'battery'),
  G('ignition coils?|coil packs?|coils?', 'Makes the spark that lights the gas.', 'engine'), G('spark plugs?', 'The spark that lights the gas in the engine.', 'engine'), G('misfir(?:e|es|ing)', "Part of the engine isn't burning gas when it should.", 'engine'), G('(?:motor|engine) mounts?', 'Rubber blocks that hold the engine still.', 'engine'), G('head gasket', 'The seal in the middle of the engine. A big job.', 'engine'),
  G('thermostat', 'A valve that lets coolant flow once the engine is warm.', 'engine'), G('water pump', 'Pushes coolant around the engine.', 'engine'), G('pressure test', 'Pumping air into the cooling system to find the leak.', 'coolant'), G('radiator', 'Cools the hot coolant.', 'radiator'), G('coolant|antifreeze', 'The liquid that keeps the engine from overheating.', 'coolant'),
  G('O2 sensors?|oxygen sensors?', 'Checks the exhaust so the engine gets the right mix.', 'exhaust'), G('cat(?:alytic)? converter', 'Cleans the exhaust.', 'catalytic'), G('muffler|resonator', 'Quiets the exhaust.', 'exhaust'), G('heat shield', 'A thin metal plate that rattles when it comes loose.', 'exhaust'), G('EVAP', 'The system that keeps gas fumes in.', 'gascap'),
  G('OBD(?:2|-?II)?|scan tool|scan it|pull the codes?|trouble codes?', 'Reading the code your car saved when something went wrong.', 'obd'), G('solenoid|valve body', 'Small switches inside the transmission.', 'transmission'), G('flush', 'Draining the old fluid and putting in new.')
]
const ANY = new RegExp(`(?<![\\w'])(?:${GLOSSARY.map(g => `(${g.re})`).join('|')})(?![\\w'])`, 'gi')

// Splits a shop's note into pieces. Known shop words carry their meaning; everything else is left exactly as written.
export const explain = text => {
  const s = String(text ?? ''), seen = new Set(), out = []; let at = 0
  for (const m of s.matchAll(ANY)) {
    const i = m.slice(1).findIndex(x => x != null), g = GLOSSARY[i]
    if (seen.has(i)) continue
    seen.add(i); if (m.index > at) out.push({ t: s.slice(at, m.index) })
    out.push({ t: m[0], means: g.means, part: g.part }); at = m.index + m[0].length
  }
  return at < s.length ? [...out, { t: s.slice(at) }] : out
}

// A question typed by a mechanic, matched to something the driver can answer with a tap. Checks first, then facts.
const HEARD = [
  ['pads', /\b(pads?|rotors?)\b/i], ['bfluid', /\bbrake fluid\b/i], ['pedal', /\bpedal\b/i], ['tread', /\btread\b/i], ['pressure', /\b(tire|air) pressure\b|\bpsi\b/i], ['lugs', /\blug( nuts?)?\b/i], ['belt', /\bbelt\b/i], ['coolant', /\b(coolant|antifreeze)\b/i], ['oil', /\boil level\b|\b(check|low on|how('s| is)) (the |your )?oil\b/i],
  ['under', /\b(puddle|leak(s|ing)?|dripp?(s|ing)?)\b/i], ['battery', /\b(battery|terminals?)\b/i], ['since', /\bwhen did\b|\bhow long\b|\bsince when\b|\bfirst (notice|hear)/i], ['often', /\bhow often\b|\bevery time\b|\ball the time\b|\bconstant\b|\bcomes? and goe?s?\b/i], ['where', /\bwhich (side|wheel|corner|one)\b|\bwhere('s| is| does| do)?\b|\b(front|left)\b.*\bor\b.*\b(rear|back|right)\b/i],
  ['warm', /\b(cold|warm(ed)?|heat(ed)? up)\b/i], ['light', /\blights?\b/i], ['work', /\b(any|recent|had|last)\b.*\b(work|repairs?)\b.*\b(done|lately|recently)\b/i], ['miles', /\b(miles|mileage|odometer)\b/i], ['drive', /\b(drivable|driveable|safe to drive|can you drive|does it drive)\b/i]
]
const QUESTION = /\?|^\s*(can|could|would|will|did|does|do|is|are|any|what|which|when|where|how|have|has)\b/i
export const asksIn = text => String(text ?? '').split(/(?<=[.?!])\s+/).filter(s => QUESTION.test(s)).flatMap(s => HEARD.filter(([, re]) => re.test(s)).map(([id]) => id)).filter((x, i, all) => all.indexOf(x) === i)
