# First Look

**Your first car just did something weird. Now what?**

A lot of students drive an old car they know nothing about. When it squeaks, shakes or smells funny they guess, ignore it, or pay whatever they're told. First Look answers the two questions that matter: is it safe to drive, and what do I look at first?

Say what it's doing in your own words. It asks a couple of easy questions, shows a road sign (green, yellow or STOP), and then the car turns to glass and the exact part lights up.

![First Look](shots/home.jpg)

## What it does

- **Understands messy sentences.** "the thing i press to stop feels squishy" is a brake problem, and a dangerous one. The reader is a small AI model trained for this project. It runs on your phone, with no server and no key.
- **Listens to the car.** Six seconds of sound, drawn live, matched to its closest noises on the device. Nothing is uploaded.
- **Shows you where to look.** A realistic 3D car with 34 parts. Every check moves the camera to the real spot.
- **Knows your exact car.** Type the VIN and it pulls real recalls and complaints from the US government.
- **Works with no signal,** because that's where cars break down.
- **Gets you ready for the shop.** It writes what to tell the mechanic, and you can send the whole plan to a parent as a link.

## Does it work?

| 200 sentences it had never seen | First version | Now |
|---|---|---|
| Right problem on the first try | 60% | **90%** |
| Dangerous ones caught | 46% | **85%** |

Real complaints filed by drivers: 88% right on the first try. How these were scored, and what they don't prove, is in [tests/SCORE.md](tests/SCORE.md).

## Safety comes before the AI

1. Fixed danger rules run first, on the page. The AI can add a warning. It can never remove one.
2. The drive answer only goes up. No later answer can turn "Don't drive it" green.
3. Gas smell or fire means get out and get a tow. Nothing else is shown.
4. Not sure plus serious is treated as serious.
5. It never tells a beginner to open a hot cooling system, get under a jacked car, or take apart brakes.

It can't see your car and it can be wrong. It tells you that on the first screen. No mechanic has reviewed the advice yet. Each safety fact links to where it was checked.

## Run it

```bash
npm start
```

Open http://localhost:8655. There's nothing to install or build.

```bash
npm test
```

With the site running, `npm run test:browser` clicks through it in a real browser.

## How it's built

Plain HTML, CSS and JavaScript, with three.js for the car. No accounts, no backend, no tracking.

| Part | Where |
|---|---|
| Sentence reader: word vectors squeezed to 2.8 MB, plus two small classifiers | `js/understand.js`, trained by `tools/train_words.py` |
| Listening: pitch and rhythm measurements, plus YAMNet | `js/ears.js`, `js/listen.js` |
| Questions, causes, order of checks, drive answer | `js/engine.js`, `js/know.js` |
| Danger rules | `js/words.js` |
| 3D scene | `js/car3d.js`, car built by `tools/build_car.py` in Blender |
| Government records | `js/records.js` |

## How AI was used

First Look was started on December 23, 2026. Most of the code, the training sentences and the tests were written with Claude Code. The public version doesn't call any AI service. Its two models run on your device.

Everything borrowed is in [CREDITS.md](CREDITS.md).
