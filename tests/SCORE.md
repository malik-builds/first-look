# Does it understand people?

Scored on December 24, 2026 with `node tests/score.mjs`.

**The sealed test** (`final.json`) is 200 sentences written by a separate AI that never saw this project's code or training sentences. It was opened once, after the reader was finished. "Before" is the first version of First Look, which matched keywords.

| 200 sealed sentences | Before | Now |
|---|---|---|
| Right problem on the first try | 119 (60%) | 179 (90%) |
| Right problem in its top 3 | 127 (64%) | 198 (99%) |
| Dangerous ones it caught | 27 of 59 (46%) | 50 of 59 (85%) |
| False alarms | 8 of 141 (6%) | 22 of 141 (16%) |

**Real drivers** (`drivers.json`) is 190 complaints that people filed with the US government about cars whose models were kept out of training.

| 190 real complaints | Before | Now |
|---|---|---|
| Right problem on the first try | 134 (71%) | 168 (88%) |
| Right problem in its top 3 | 163 (86%) | 186 (98%) |

What to know about these numbers:
- After the sealed test was scored, fixed rules were added for some of the dangerous sentences it missed. Running the script again gives a higher danger number. The table keeps the first run, because that is the honest one.
- It now warns too often sometimes. That was the choice: a false alarm costs a phone call.
- Nine dangerous sentences got past the reader. That is why every plan still asks questions, and why "not sure" never gets the green sign.
- An outside review then found more gaps, like "my engine won't stop smoking". Each one is fixed and has its own test in `safety.test.mjs`.
- Both test sets are in English and the sealed one was written by an AI, not by drivers.

**Listen** gets 44 of 48 on the first try and all 48 in its top 3. Those 48 are the app's own 12 computer-made noises, changed in speed, volume and muffling with noise added, and it was tuned on them. It has not been scored on recordings of real broken cars, so it shows its three closest matches and asks you to compare.
