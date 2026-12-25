// Turns messy typing into something the rules can read, and spots the words that mean "stop first".
// This runs on the page itself, before any AI answer, so it works offline and can't be talked out of it.

const FIXES = [
  [/[\u2018\u2019\u02bc`]/g, "'"], // phones type curly apostrophes
  [/\b(don|didn|doesn|isn|won|can|couldn|aren|wasn)t\b/gi, "$1't"],
  [/\bbreak(s|ing)?\b(?! ?(down|in|up))|\bbrak(s)?\b|\bbrake\b(?= (don|aren|not|won|fail))/gi, 'brakes'],
  [/\bsq[uie]*e+a?k/gi, 'squeak'], [/vib[ae]rat/gi, 'vibrat'], [/\bover[ -]?he+a?t/gi, 'overheat'], [/\bste+a?m/gi, 'steam'], [/\bstear/gi, 'steer'],
  [/\bgass\b/gi, 'gas'], [/\bac+el+e?r?i?a?tor\b/gi, 'accelerator'], [/\bburnt\b/gi, 'burning'], [/\btires?'?s?\b|\btyres?\b/gi, 'tire']
]
export const tidy = text => FIXES.reduce((s, [re, to]) => s.replace(re, to), String(text || ''))

// Ordinary phrases that contain a scary word. They are cut out first, so the rest of the sentence still counts.
const HARMLESS = [
  /\bfire ?(tv|stick)\w*/gi, /\bspark ?plugs?\b/gi, /\b(friend|mom|dad|brother|sister|wife|husband|someone)( was| were| is)? smok\w+( \w+)?/gi, /\bi (smoke|smoked|was smoking)\b/gi, /cigar\w* smok\w*|smok\w* cigar\w*/gi,
  /\b(no|without|not any|don't (smell|see|have)( any)?) (gas |fuel |burning |exhaust )?(smell|smoke|steam|leaks?|fire|flames?|fumes|gas)\b/gi,
  /\b(radio|horn|alarm|music|wipers?|beep\w*|noise|lights?|fan|squeak\w*|rattl\w*)( \w+)? (won't|doesn't|not|can't) stop/gi,
  /\b(won't|doesn't|can't|not) stop (?!roll|mov|accel|speed|going|slid|driv|smok|leak|steam|burn|spark|drip|pour|spray|gush|slip|overheat)\w+ing\b/gi, /\bstopped (?!work|hold|brak)\w+ing\b/gi,
  /\bbrakes (don't|doesn't|aren't|not|isn't) (squeak|squeal|grind|mak)\w*/gi, /\bbrakes? (tail ?)?lights? (went|is|are|aren't|isn't|not|don't|won't|doesn't|stopped)( \w+)?( out| work\w*)?/gi,
  /\b(seats?|heater|heat|vents?|a\/?c|air)( \w+){0,3} too hot/gi, /\b(gas|fuel) gauge\b/gi,
  /\b(hazards?|turn signals?|blinkers?|indicators?)( \w+){0,4} (blink|flash)\w*|(blink|flash)\w* (hazards?|turn signals?|blinkers?)/gi,
  /\b(gas|accelerator) pedal (to|on|all) the( \w+)?/gi, /\bclutch( \w+){0,5} (floor|soft|down)/gi, /\bsick of\b/gi, /\b(is|such|real|big) (a )?(\w+ )?headache/gi, /\bsteering wheel( \w+)? wobbl\w*/gi
]

const FUEL = '(gas|gasoline|fuel|petrol)'
// [pattern, kind, what to say]. First match wins, so the worst come first.
export const DANGER = [
  [/\bflames?\b|\bon fire\b|caught fire|\bfire\b|\bsmok(e|es|ing|y)\b|\bspark(s|ed|ing)?\b/i, 'fire', 'Smoke, sparks or fire. Turn it off and get everyone well away. If you see flames, call 911.'],
  [new RegExp(`(smell\\w*|reek\\w*|stink\\w*|odou?r)( \\w+){0,3} ${FUEL}\\b(?! ?(cap|station))|\\b${FUEL}( \\w+){0,2} (smell\\w*|odou?r|puddle\\w*|leak\\w*|fumes|drip\\w*|spill\\w*|pour\\w*)|(leak\\w*|drip\\w*|spill\\w*)( \\w+){0,3} ${FUEL}\\b|smell\\w*( \\w+)? like (a |the )?gas station|\\b${FUEL}( \\w+){0,2} (everywhere|all over|under (my|the|her|his|it)|on the (ground|floor|driveway|street))`, 'i'), 'gas', "Gas smell or leak. Don't start it. Keep flames away and move back."],
  [/burning( \w+){0,2} (smell|odou?r)|smell\w*( \w+){0,4} burn\w*/i, 'smell', 'A burning smell. Pull over, turn it off and step away. If you see smoke or flames, call 911.'],
  [/battery( \w+){0,4} (swollen|swell\w*|bulg\w*|puff\w*|leak\w*|crack\w*|hiss\w*)|(swollen|bulging|puffy|puffed( up)?|leaking|cracked) battery/i, 'battery', "Stay away from that battery. It can leak acid or burst. Don't try to jump it."],
  [/grind\w*( \w+){0,4} (when|whenever|while|as|if|time)( [\w']+){0,4} (stop|stopping|slow|slowing)\b|(when|whenever|while|as|if|time)( [\w']+){0,4} (stop|stopping|slow|slowing)\b( \w+){0,5} grind|grind\w* (when|while) (stop|slow)ping\b|no brakes|lost( \w+)? brakes|brakes( \w+){0,2} (fail\w*|gone|went|gave|quit|stopped|barely|hardly)|brakes (just |really |are |do |will )*(don't|doesn't|didn't|aren't|not|won't)|(can't|won't|doesn't|not|couldn't|hard to|trouble) (stop|stopping|brakes?)\b|pedal.*(soft|floor|sink|spong|mush|squish|all the way)|(soft|spong\w*|mushy|squish\w*)( \w+){0,3} (brakes?|pedal)|brak\w*( \w+){0,5} (soft|spong\w*|mushy|squish\w*|floor|weak|sink\w*)|\b(stop|press|push)( \w+){0,5} (squish\w*|spong\w*|mush\w*)|(squish\w*|spong\w*|mush\w*)( \w+){0,5} (stop|press|brake)|press( \w+){0,5} soft\b|nothing( \w+){0,4} when i( \w+){0,2} (stop|brake)|(press|push|step on|hit)( \w+){0,3} (stop|slow)( \w+){0,5} floor|floor( \w+){0,6} (stop|brake)\b|grind\w*.*brak|brak\w*.*grind|metal on metal/i, 'brakes', "Your brakes might not stop you. Don't drive it."],
  [/overheat|\bsteam|running hot|temp\w* (gauge|light|needle)|thermometer|(gauge|needle).*\b(red|hot)\b|(engine|car|motor|it|it's|radiator)( \w+){0,3} too hot|boiling|(puff\w*|hiss\w*|clouds?|white stuff)( \w+){0,6} (hood|front|engine)|(hood|front|engine)( \w+){0,5} (puff\w*|hiss\w*|clouds)/i, 'hot', "Too hot. Pull over and turn it off. Don't open any caps under the hood."],
  [/(flash|blink)\w*.*\b(engine|check)|\b(engine|check).*(flash|blink)/i, 'light', "A flashing engine light means stop driving when it's safe."],
  [/oil (pressure|light|lamp|symbol|warning)|oil can\b(?! (be|i|you))|red oil/i, 'light', 'Oil light. Stop and turn the engine off now.'],
  [/exhaust.*(inside|cabin|in (the|my) car)|fumes (in|inside)|carbon monoxide|(dizzy|headache|nause\w+|\bsick\b).*(car|driv)|(car|driv).*(dizzy|headache|nause|(feel\w*|me) sick)/i, 'smell', 'Could be exhaust fumes. Turn it off and get into fresh air. If anyone feels sick, call 911.'],
  [/(gas|accelerator)( pedal)?( is| keeps| gets| got| was)* (stuck|stick\w*)|won't slow down|stuck (gas|accelerator)|(speed\w*|accelerat\w*|rev\w*)( up)? (by itself|on its own)/i, 'pedal', 'Stuck gas pedal. Brake hard and hold, shift to Neutral, pull over.'],
  [/wheel (is |feels |came )*(loose|coming off|off|fell|wobbl)|lug nuts?( \w+){0,2} (loose|missing|off|gone|broke\w*)|(loose|missing) lug|steering( \w+){0,2} (out|gone|locked|fail\w*)|can't steer|(barely|hardly|can't) turn( \w+){0,3} (it|wheel|steering|into)|both (arms|hands) to turn|steering( \w+){0,3} (crazy|super|really|so|very) (heavy|loose)|steering wheel( \w+){0,3} (nothing|spins)|wheel spins( \w+){0,6} (doesn't|won't|not) (really )?turn/i, 'steer', "That wheel or steering isn't safe. Stop and don't drive it."],
  [/(bulg\w*|bubbl\w*)( \w+){0,4} tire|tire( \w+){0,4} (bulg\w*|bubbl\w*|blew|blown|burst|pop\w*|explod\w*)|blowout/i, 'tire', "That tire isn't safe. Don't drive on it."],
  [/((shuts?|cuts?|turn(s|ed)) (off|out)|died|dies|stall\w*)( \w+){0,2} (on|in) (the |a )?(freeway|highway|interstate|traffic|intersection|fast lane)/i, 'power', 'Losing power in traffic is dangerous. Get somewhere safe and stop.'],
  [/(headlights?|all (of )?(my|the) lights)( \w+){0,3} (cut out|went out|died|shut off|quit)( \w+){0,3} (driving|night|road|dash)/i, 'elec', "You can't drive without lights. Stop somewhere safe and well lit."],
  [/(transmission|gears?)( \w+){0,2} slip\w*|slip\w*( \w+){0,2} gears?/i, 'gear', "A slipping transmission can leave you with no power in traffic. Don't drive it."]
]
// The same warning again from just its name, for a plan that arrives as a link.
export const dangerById = id => { const hit = DANGER.find(d => d[1] === id); return hit ? { id, text: hit[2] } : null }
export const isGetOut = danger => ['gas', 'fire'].includes(danger?.id)
export const dangerIn = text => {
  const left = HARMLESS.reduce((s, re) => s.replace(re, ' . '), tidy(text)), hit = DANGER.find(([re]) => re.test(left))
  return hit ? { id: hit[1], text: hit[2] } : null
}
