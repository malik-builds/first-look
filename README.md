# First Look

**Your first car just did something weird. Now what?**

First Look tells a new driver two things: is it safe to drive, and what do I look at first. Then it goes one step further. It tells a mechanic before you get there, and brings the answer back in plain words.

> A service writer that works for you, not the shop.

![The driver's side and the shop's side of the same problem](shots/both-sides.jpg)

Made by Malik Carey, a high school senior, for Cosmo Hacks 2026, Middle/High School division.

**[Try it live](https://malik-builds.github.io/first-look/)**

**[Watch the demo video, 2:34](https://youtu.be/sKcaRv4MuaM)**

| Say what it's doing | See what to look at first | Look inside with X-ray |
|---|---|---|
| ![Home screen: What's it doing? with a text box and a white 1980s sedan in a parking lot at dusk](shots/home.jpg) | ![A green road sign that says Safe to check where it sits, and the shifter glowing yellow inside the car](shots/plan.jpg) | ![The same car see-through, with the radiator and other parts visible](shots/xray.jpg) |

## Who it's for

Students driving an old first car they know nothing about. When it squeaks, shakes or smells funny, they guess, ignore it, or pay whatever they're told.

- 65% of Gen Z car owners say they definitely or probably paid for a repair they didn't need. 59% ask friends and family for help. ([Jerry, 2023](https://jerry.ai/studies/americans-united-in-confusion-distrust-over-car-repair-costs/), a survey of 1,431 US car owners. People reported this about themselves.)
- The [Federal Trade Commission](https://consumer.ftc.gov/articles/0211-auto-repair-basics) tells drivers to get a written estimate and to ask for the old parts back. First Look reminds you of that right before you say yes.

A service writer is the person at a repair shop who listens to you and writes it down for the mechanic. They work for the shop. This one is on your side.

## Try it in one minute

1. Tap **Just looking? Try this one.** It types *"my 2014 civic goes ruh ruh ruh and never turns on"*.
2. Tap an answer or two. You get a road sign: green, yellow or STOP. The car turns and shows you the first thing to look at.
3. Tap **Send it ahead**, answer two quick questions, tap **Try both sides**, then **Send it to the demo shop**. It's a pretend shop.
4. Now you're the mechanic. Tap **Have them look at something** and pick one. Watch the car fly to that part on the driver's side, with a good picture and a bad picture to compare.

## What works

| | |
|---|---|
| **Understands messy sentences** | "the thing i press to stop feels squishy" is a brake problem, and a dangerous one. A small AI model trained for this project reads it on your phone. |
| **Says if it's safe to drive** | Fixed danger rules run first. After that, the AI and the shop can only make the answer more careful. |
| **Shows you where to look** | A realistic 3D car with 34 parts. Every check moves the camera to the real spot. |
| **Listens to the car** | Six seconds of sound, drawn live and matched to its closest noises on the device. Tuned on made sounds, so it shows three guesses and asks you. |
| **Looks up your car** | Real recalls and complaints from the US government for your year, make and model. A VIN fills those in for you. |
| **Finds a shop that fits** | 143,940 repair shops, tire shops, dealers and tow trucks in the US, stored with the app. A brake problem gets a shop that does brakes. |
| **Writes it like a shop does** | "ruh ruh ruh" becomes "Cranks, no start." It lists what you checked and labels a guess as a guess. |
| **Carries the answers back** | The shop taps a time, a question, or "let me hear it". You get plain words, and one-tap replies in shop words. |
| **Works with no signal** | That's where cars break down. After your first visit the car checks run offline. Shop search does too, for places you've searched before. |

The shop needs no app and no login. A text with a link is enough. If the shop would rather talk, the app gives you a script for the call, and you tap in what they said.

## How it works

```mermaid
flowchart LR
  subgraph phone["Driver's phone"]
    says["my car goes ruh ruh ruh"] --> danger["Danger rules, always first"]
    danger --> reader["Sentence reader, a 3 MB AI model"]
    reader --> plan["Questions, drive answer, what to look at first"]
    plan --> agent["Shop agent: finds, writes, translates"]
    list[("Shop list, cut into map squares")] --> agent
  end
  agent -- "you tap send" --> text["A text with a short link"]
  text --> shop["Shop's page, no login"]
  agent <-- "locked messages" --> box[("Mailbox that can't read them")]
  box <-- "locked messages" --> shop
```

**The agent** looks at where things stand and picks the next move: ask one more thing, find places, line up the next shop, translate an answer. It has twelve moves, and *send* isn't one of them. Anything that leaves your phone is your tap. It runs on plain rules instead of a chatbot, so the same problem always gets the same write-up and every rule can be tested. What it must do and must never do was written down first, in [docs/shop-agent.md](docs/shop-agent.md).

**The mailbox** holds locked text for a week. The key sits after the # in the link, the part a browser never sends to a server.

## Safety comes before the AI

1. Fixed danger rules run first, on the page. The AI can add a warning. It can never remove one.
2. Nothing the AI or a shop says can lower the drive answer. Only you can, by changing your own answer.
3. Gas smell or fire means get out and get a tow. Those are the only two steps it gives you.
4. Not sure plus serious is treated as serious.
5. It never tells a beginner to open a hot cooling system, get under a jacked car, or take apart brakes. If a shop asks for a check that isn't safe right now, the app says so and gives you a one-tap answer to send back.

## Does it work?

| 200 sentences it had never seen | First version | Now |
|---|---|---|
| Right problem on the first try | 60% | **90%** |
| Dangerous ones caught | 46% | **85%** |

On 190 real complaints that drivers filed with the government, it's right on the first try 88% of the time. How these were scored, and what they don't prove, is in [tests/SCORE.md](tests/SCORE.md).

## What it can't do yet

- **No mechanic has checked the advice.** Each safety fact links to where it came from, but a professional should read it.
- **No real shop has used the shop page.** The other side has only been tested with a pretend shop.
- **The mailbox isn't on the public link yet.** It runs with `npm start`. On the live site, **Try both sides** works on one screen, and for a real shop you text or call and tap in what they said.
- **Listen hasn't been scored on real broken cars.** Only on noises made in code.
- **It warns too often sometimes.** 22 of 141 harmless sentences got an extra warning. That was the choice: a false alarm costs a phone call.
- **The shop list has no hours or reviews,** and places close. The app says to call first.
- English only, US only.

## What leaves your phone

| When | What goes out | Who sees it |
|---|---|---|
| You type it, use Listen, or get a plan | Nothing | Nobody |
| You tap Talk or Read it to me | What you say, or the words being read | Some browsers send it to Google or Apple to do that |
| You look up recalls, or tap Send it ahead | Year, make and model, or the VIN you typed | The US government site (NHTSA) |
| You look for a shop | The name of a map square about 60 miles wide | Whoever hosts the site. Your ZIP and location stay on the phone |
| You send it to a shop | The write-up, and your name or number only if you add them | The shop. The mailbox only gets locked text |

No accounts, no tracking, no ads.

## Run it

You need [Node](https://nodejs.org) 22 or newer. There's nothing to install or build.

```bash
npm start
```

Open the address it prints, usually http://localhost:8655. The mailbox runs with it. To see the shop's page in its own tab, send one to the demo shop and tap **Open on another screen**.

```bash
npm test
```

That runs in a few seconds. To click through everything in real browsers:

```bash
npm install && npx playwright install chromium webkit
npm run test:browser
```

After any change run `npm run build`. It restamps the offline copy.

## How it's built

Plain HTML, CSS and JavaScript, with three.js for the car. No framework and no build step.

| Part | Where |
|---|---|
| Danger rules | `js/words.js` |
| Sentence reader: word vectors squeezed to 2.8 MB, plus two small classifiers | `js/understand.js`, trained by `tools/train_words.py` |
| Questions, causes, order of checks, drive answer | `js/engine.js`, `js/know.js` |
| Listening: pitch and rhythm, plus YAMNet | `js/ears.js`, `js/listen.js` |
| The agent's decisions | `js/shop/writer.js` |
| Shop words to plain words and back | `js/shop/lingo.js`, `js/shop/talk.js` |
| Shop search | `js/shop/find.js`, list built by `tools/make_shops.py` |
| Locked messages, and keeping one safe until it gets through | `js/shop/box.js`, `js/shop/mail.js`, `js/shop/outbox.js` |
| Mailbox | `server/mailbox.mjs`. The same code runs on a laptop (`dev.mjs`) and on a host (`deploy.mjs`) |
| 3D scene | `js/car3d.js`, car built by `tools/build_car.py` in Blender |
| Government records | `js/records.js` |

## Who did what

My idea was a site for people who know nothing about cars, that tells you what to look at first and goes from simple to more complex. I set the direction and decided what to keep. Claude Code wrote most of the code, the tests and the training sentences.

It was started on December 23, 2026, during the hackathon. The quick first version from that day is still here as `index-v1.html`.

Inside the app, the sentence reader and the sound matcher are small AI models that run on your device. The public version doesn't call any AI service. The voice in the demo video is mine. I recorded it on my phone.

Everything borrowed is in [CREDITS.md](CREDITS.md).

The code is MIT licensed, see [LICENSE](LICENSE). The borrowed pieces keep their own licenses.
