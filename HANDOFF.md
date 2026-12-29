# First Look: handoff

You are taking over a working web app. This page tells you what it is, how it works, what not to break, and what to build next. The code is after it (one-file version) or beside it (zip version).

## Start here (instructions for the next chat)

1. This is being made for **Cosmo Hacks 2026**, Middle/High School division, solo. It was submitted on December 29, 2026 (https://devpost.com/software/first-look-zgkar9) and can still be edited until the deadline. Everything is due **January 18, 2027 at 4 PM Central (5 PM Eastern)**. It was started on December 23, 2026, inside the building window, and Claude Code wrote most of the code. The rules want AI use disclosed, and the README does that.
2. Run it and click through one problem before you change anything (see "Run it").
3. Pick from "Best upgrades, ranked" to fit the judging points. Suggest the top 3 with a short reason each, then build.
4. After each change run `npm test`. After changes to screens run the browser tests too.
5. Keep the safety rules below. They matter more than any feature.
6. The code is public at github.com/malik-builds/first-look and the site is live at malik-builds.github.io/first-look (GitHub Pages, main branch). A push to main updates the live site, so run the tests first. Entry forms are still the owner's call.

## What it is

Someone who knows nothing about cars types what is happening in their own words ("it squeaks when I stop at a light"). First Look asks a few easy questions, says whether it is OK to drive, then walks them through what to look at first: free one-minute looks, then small jobs, then the mechanic. A 3D car flies to each part and lights it up.

**The one-line pitch:** a service writer that works for you, not the shop.

At a repair shop, a service writer listens to the customer and writes it down for the mechanic. First Look gives a new driver one of their own. It tells the shop before you get there and brings the answer back in plain words.

**What it has**
- 14 kinds of problem, 35 checks, most with a good vs bad picture
- A drive / drive gently / don't drive answer on every plan
- A realistic 3D 1980s sedan at dusk: spin, zoom, x-ray, open the hood, tap any of 34 parts for a plain-English card
- A dashboard with 12 warning lights, and 12 car noises made in code to match yours against
- An Emergency screen with 8 roadside cards and a 911 button
- My car: make, model, gas / hybrid / electric, paint color, past checks you can reopen
- **The shop agent.** It asks the few things shops always ask, finds places nearby that fit the problem, writes it up in shop words, and waits for the answer. It has twelve moves, and *send* isn't one of them. You tap send
- **The shop's side.** One link, no app, no login. A shop can say bring it in, tow it in, look at something, let me hear it, a question, a price to look at it, or no. When it asks for a look, the driver's 3D car flies to that part with a good and a bad picture
- **Try both sides.** A pretend shop on the same screen, always labeled, so anyone can play the mechanic
- 143,940 US repair shops, tire shops, dealers and tow trucks stored with the app. Your ZIP never leaves the phone
- A small AI model of its own that reads messy sentences on the device, with no server and no key
- Listen: records 6 seconds and shows the closest noises. Nothing is uploaded
- Real recalls and complaints for the year, make and model from the US government. A VIN fills those in
- The car checks work with no signal after the first visit, on https (or with `?offline` in the address). A message to a shop waits and goes out when it can
- A link that sends the whole plan to someone
- Only on claude.ai: a Claude agent on the same screens: asks its own questions, reads a photo, answers follow-ups, updates the plan, looks up recalls with links
- Talk instead of typing, and read-aloud for when your hands are busy
- A Sources page. 29 facts, each with links to where they were checked

## Run it

It is plain HTML, CSS and JavaScript modules. No build step and nothing to install. You need Node 22 or newer.

```bash
npm start
```

Then open the address it prints, usually http://localhost:8655. The mailbox runs with it. To see the shop's page in its own tab, send one to the demo shop and tap **Open on another screen**. Texts to real shops only carry a link on https, because nobody else can open a localhost address. Add `?debug` to test that part. Opening `index.html` straight from the folder will not work, because browsers block modules there.

```bash
npm test
```

The browser tests start their own copy of the site:

```bash
npm install && npx playwright install chromium webkit
```

```bash
npm run test:browser
```

## What needs claude.ai and what doesn't

On a normal web link everything about the car works on the device: the sentence reader, Listen, talking, read-aloud, government records, saving and sharing. No keys. Only one thing needs a server: getting a shop's answer back by itself. That is the small mailbox in `server/`, and it only ever holds locked text. Without it the app still writes the message and hands it to your texting app, and you tap in what the shop says. `js/device.js` picks the browser's own version of each feature.

Opened as a claude.ai artifact, `window.claude.use(name)` also gives it the Claude agent, photo reading and web search. Those buttons hide themselves anywhere else. To run the agent on your own site, add a `sample` entry to `MAKE` in `js/device.js`.

Return an object with the same shape for each name, or `null` to hide that feature:

| name | what the app calls | on your own site |
|---|---|---|
| `sample` | `await sample(input, { images, webSearch, onText, signal })` returns `{ text, sources: [{ title, url }] }`. `input` is a string, or a list of `{ role, content }`. `await sample.limits()` returns `{ images, webSearch }` | a small server function that calls the Claude API. The key stays in a server environment variable, never in this code |
| `dictation` | `start()`, `stop()`, `onPartial(fn)`, `onFinal(fn)` with `{ text }`, `onState(fn)` with `{ state }` | the browser's speech recognition |
| `tts` | `speak([{ text }], { language })`, `stop()` | the browser's speech synthesis |
| `db`, `user` | `db.collection(path).get()`, `.doc(id).set()`, `user.id()` | leave `null`. It already saves in the browser |
| `downloads` | `save({ filename, data })` | make a Blob link |

Add rate limits to that server function, or strangers can spend your credits.

### The claude.ai copy

The private phone version is a claude.ai page made from these same files. `node tools/make-artifact.mjs <empty folder>` builds it. Three things differ there: government records are hidden (claude.ai blocks calls to other sites), the share link is hidden (the page has no link of its own to send), and Listen uses its own measurements without YAMNet (claude.ai does not take that file type). Its shop list is cut into bigger map squares, because a page there holds 256 files. There is no mailbox there either, so live answers from a second phone need the normal web version. `onClaude` in `js/app.js` switches the first two.

## How it fits together

| file | job |
|---|---|
| `index.html` | the shell: header, 3D stage, panel |
| `css/app.css` | all the styling. Colors are variables at the top |
| `js/app.js` | runs everything: state, tabs, clicks, the agent calls |
| `js/views.js` | the HTML for each screen. State in, text out |
| `js/know.js` | everything it knows: problems, questions, causes, checks, lights, parts, emergencies |
| `js/words.js` | fixes typos and spots words that mean "stop first" |
| `js/engine.js` | picks the next question, ranks causes, orders the checks, sets the drive answer |
| `js/agent.js` | what Claude is told, and how its answer is checked before anyone sees it |
| `js/understand.js` | the sentence reader. `assets/words.bin` is the model, trained by `tools/train_words.py` |
| `js/ears.js`, `js/listen.js` | measures a noise and finds the closest ones, with YAMNet's help |
| `js/records.js` | recalls, complaints and VIN details from NHTSA |
| `js/share.js` | packs a plan into a link |
| `js/device.js` | the browser's own talking, reading aloud and saving |
| `js/car3d.js` | the 3D scene. The car is `assets/car.glb`, built by `tools/build_car.py` in Blender |
| `sw.js` | offline mode. Run `npm run build` after any change, or people keep the old version |
| `js/art.js` | the good vs bad pictures and dashboard symbols, as SVG |
| `js/sounds.js` | car noises made with Web Audio. No sound files |
| `js/store.js` | saving, in the browser and in the private database when there is one |
| `js/sources.js` | the facts and their links |
| `js/html.js` | makes any typed, sent or AI-written text safe to show |
| `js/shop/writer.js` | the agent: looks at where things stand and picks the next move |
| `js/shop/control.js` | connects the agent to the page: searches, opens mail, moves the car |
| `js/shop/find.js` | shop search. The list is `assets/shops/`, built by `tools/make_shops.py` |
| `js/shop/ticket.js`, `lingo.js`, `sheet.js` | the write-up: what goes in it, the shop words, how it looks |
| `js/shop/talk.js`, `pad.js` | what each side can say, and how it reads to the other side |
| `js/shop/driver-view.js`, `desk-view.js`, `desk.js` | the driver's screen, the shop's screen, and the page a shop opens (`shop.html`) |
| `js/shop/box.js`, `mail.js`, `outbox.js`, `code.js` | locking messages, carrying them, keeping one safe until it gets through, and packing them into a link |
| `js/shop/clip.js` | six seconds of the noise, made small enough to send |
| `server/` | the mailbox and the site: `dev.mjs` runs it on a laptop, `deploy.mjs` on Deno Deploy |

What the agent must do and must never do, and the test for each line, is in `docs/shop-agent.md`.

**One problem, start to finish:** the sentence goes to the fixed danger rules first, on the page, before any AI. The trained model may add a warning but never remove one (`dangerFor()`). Then Claude gets it, or `understand()` picks a problem and `nextQuestion()` asks. `plan()` returns the drive level, causes and ordered checks. Each "Looks good" or "Found something" runs `plan()` again, so causes move up or down and the answer can turn red.

**The agent does not write the checks.** It picks ids from the same checked list, plus at most 2 extra steps of its own. `readReply()` throws away ids that don't exist, sorts easiest first, and can only raise the danger level. If Claude is slow, busy or answers badly, the built-in questions take over.

**Sending it ahead:** `decide()` in `writer.js` reads the state and names one move. When the write-up is ready the driver reads it and taps send. The key to the conversation sits after the # in the link, which a browser never sends to a server. Every answer from a shop goes through `talk.js`, which drops anything it doesn't know and anything unsafe, and says it in plain words.

To add a check: add it to `CHECKS`, name it in a problem's `s` list, and add a source if it is a safety claim. The tests catch wrong ids, missing pictures and bad order.

## Do not break these

1. **Danger words are checked on the page, before any AI.** Never let a model decide this alone.
2. **The drive answer only goes up.** An AI answer, a shop or a good check result can never lower it. The one exception is the driver taking back or changing their own answer.
3. **Gas smell or fire means get out and get a tow.** No other steps, whoever wrote the plan.
4. **Not sure plus serious is treated as serious**, and never asks for a running engine.
5. **Electric and hybrid cars** always get the orange cable warning, and never gas-car jump steps.
6. **Never** tell a beginner to open a hot cooling system, get under a jacked car, or take apart brakes, fuel, airbags or high voltage parts.
7. No made-up percentages or prices. Causes say "Most likely" or "Possible".
8. **Sending is never the agent's move.** Only a person's tap sends, and a real shop is never shown saying something it didn't say.
9. **A shop can't make it look safer,** and a check that isn't safe right now is not passed along, even if a shop asks.
10. Anything typed by a person, sent by a shop or written by Claude goes through `E()` or `textContent`. Links must be http or https.

## Look and voice

- A real parking lot at dusk, wet ground, hazards blinking. Dark glass panels, road-sign yellow `#ffd21f`, red only for danger, green only for safe. Overpass, the road-sign font.
- The answer is a road sign: green, yellow diamond or STOP.
- One thing at a time. Big buttons, short sentences a 12 year old gets, car words explained.
- No cartoon look, no clutter, no stock photos, no em dashes, nothing that sounds like an AI wrote it.
- Motion should show you where to look. It turns off for people who ask for less motion.

## What was tested

Last run December 24, 2026. The scores are in `tests/SCORE.md`.

- **Logic tests** (`npm test`, over 320 of them) walk every answer path for gas and electric cars, plus dangerous and harmless sentences, the agent, the translator, the shop search, the locked messages and the mailbox.
- **Browser tests** (`npm run test:browser`, 24 groups) go through all 14 problems, 12 lights, 12 sounds, the emergency cards, keyboard only, saving, government records, the VIN reader, share links, listening through a pretend microphone, no signal, accessibility rules, and a driver and a shop talking to each other in two windows. Sizes 320 to 1440 px in Chrome's engine and 390 px in Safari's.
- **Host tests** (`npm run test:host`, needs Deno) run the site and mailbox the way a web host would.
- **Smooth:** 60 frames a second on a Mac with 8 GB.

**Not tested for real**
- Live Claude answers and photo reading. They were tested with stand-ins, because they need a signed-in claude.ai page.
- Talking to it with a real voice, and Listen next to a real broken car.
- A real phone. Phone sizes were tested in browsers on a Mac.
- Nobody who fixes cars for a living has read the advice.
- No real shop has opened the shop page. It has only been used with the pretend shop and a made-up number.
- The mailbox has run on this Mac and in Deno here, not on a public host yet.

## What already went wrong, so you don't repeat it

- Phones type curly apostrophes. "My brakes don't work" typed on an iPhone raised no warning until `words.js` straightened them.
- "My breaks are grinding" was missed. People write "breaks" for "brakes" all the time.
- "The radio won't stop" set off the brake alarm. Harmless phrases are now cut out first. Add both kinds to the tests when you find new ones.
- Asking Claude to update a plan could turn "Don't drive it" green. `floor` in `readReply()` stops that.
- "Won't start and I smell gas" still suggested a jump start. `guard()` stops that.
- A late AI answer could overwrite an old saved case. Starting or opening anything now cancels the call.
- The page used to wait for the 3D library before showing anything. On bad signal that meant a blank screen. Now the words come first and the car follows.
- The seats hid the shifter and start button, so those views are see-through. Look at a part from the real camera after moving anything.
- At some window sizes the car's nose was cut off, because the camera was placed before the panel had its real size. `refit()` in `car3d.js` keeps the framing now.
- The car area stayed blank when the page opened in a background tab, because browsers stop animation frames there. `refit()` draws a still picture right away.
- `node --test tests/` fails on newer Node. Use `npm test`.
- ntfy.sh looked like a free way to carry the messages. It turned the app away, and its terms don't allow working around that. That's why there is a small mailbox of our own.

## Limits to be honest about

- It can't see the car, and Listen only shows closest matches. It is a guess in a sensible order, not a diagnosis.
- The noises are made in code and only roughly like real ones.
- US focused: 911, NHTSA recalls, miles. Some sources are UK or second-hand. NHTSA's own pages blocked the fact check, so those facts lean on other sites.
- English only.

## Best upgrades, ranked

1. **Put it online with the mailbox,** so a judge can open the driver's side on one phone and the shop's side on another. `server/deploy.mjs` is ready for Deno Deploy, which is free to start. *Small, needs the owner's sign-in.*
2. **A real mechanic checks it.** One hour with one person, then put their name (with permission) and what they changed on the Sources page. *Small.*
3. **Try it with 5 students.** Write down where they got stuck and fix it. *Small.*
4. **Record real car noises** and score Listen on them. *Medium.*
5. **Spanish.** All the words live in `know.js` and `views.js`. Have a fluent person check the safety lines. *Medium.*
6. **Point the camera at the engine** and light up the same part on the 3D car. *Large.*

**Leave out:** accounts, price estimates, shop reviews, and a chat window as the main screen. They add clutter and weaken the one thing it does well.

## A 90 second live demo that works

The finished 2:34 demo video, with Malik's own voice, is separate. This is for showing it to someone in person.

1. **0:00** "My car won't start and I know nothing about cars." Type *"my 2014 civic goes ruh ruh ruh and never turns on"*.
2. **0:15** One easy question. Then the road sign, and the car flies to the first thing to look at.
3. **0:30** Tap **Send it ahead**, answer two questions, tap **Try both sides**, tap send. The paper flies to the shop.
4. **0:50** Hand them the mouse. "Now you're the mechanic." They tap **Have them look at something**, and the car flies there on the driver's side.
5. **1:05** Start over with "it smells like gas in here". It drops everything: get out, get a tow. Say that this check runs before the AI and the AI can't undo it.
6. **1:15** "Shops have a service writer. Now I have one too."
