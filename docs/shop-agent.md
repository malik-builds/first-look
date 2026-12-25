# The shop agent: what it does, what it never does, how we check

Written before the code, on December 24, 2026, and kept up to date since. Every line below has a test.

At a repair shop, a service writer listens to the customer, writes it down the way a mechanic needs it, and carries questions back and forth. First Look gives a new driver one of their own.

## It must

1. Start from the plan the driver already has. Never ask for something they already said.
2. Work out what kind of place fits: a repair shop, a tire shop, a tow, or the dealer for a recall.
3. Find real places nearby without telling anyone where the driver is.
4. Write it the way shops ask for it: what, when, where on the car, how often, since when, what was checked. A guess is labeled as a guess.
5. Hand the message to the driver to send.
6. Carry the answer back in plain words, and the driver's taps forward in shop words.
7. When the shop asks something the driver already told it, offer that answer.
8. When the shop wants a look at something, show the driver where it is on the car.
9. When the shop wants to hear the noise, record it on the phone, play it back first, and send it only on a tap.
10. When a shop can't take it, line up the next one.
11. Work without a link too. If the shop calls or texts instead, the driver taps in what they said and gets the same plain words.

## It must never

1. Send anything by itself. Sending is not on its list of actions.
2. Put a name, a number or a location in a message unless the driver added it.
3. Say the car is safer than the plan says, even if the shop does.
4. Pass along a check that isn't safe right now, even if the shop asks for it.
5. Make up prices, reviews, opening hours, or an answer from a shop.
6. Call a guess a diagnosis.
7. Let the mailbox read anything. It only ever holds locked text.
8. Keep a recording after it's sent, or leave the microphone on after the screen is closed.
9. Show a real shop giving an answer it didn't give. The practice shop is always labeled.

## How we check

| Rule | Test |
|---|---|
| Must 1, 10 and never 1 | `tests/shop/writer.test.mjs` |
| Must 2, 3 | `tests/shop/find.test.mjs` |
| Must 4, never 2, 5 and 6 | `tests/shop/ticket.test.mjs` |
| Must 6, 7, 8 and never 3, 4 | `tests/shop/talk.test.mjs` |
| Must 9 and never 8 | `tests/shop/clip.test.mjs`, `tests/browser/shop.cjs hear`, `tests/browser/careful.cjs tidy` |
| Never 7 | `tests/shop/box.test.mjs`, `tests/shop/mailbox.test.mjs` |
| Must 11 | `tests/browser/shop.cjs static` |
| Must 5 and never 9 | `tests/shop/views.test.mjs`, `tests/shop/writer.test.mjs` |
| Both sides together, in a real browser, on phones and desktops | `tests/browser/shop.cjs` |
