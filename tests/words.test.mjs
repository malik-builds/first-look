import test from 'node:test'
import assert from 'node:assert/strict'
import { dangerIn } from '../js/words.js'
const bad = { 'it feels like nothing is there when i try to stop': 'brakes', 'the thing i press to stop goes to the floor': 'brakes', 'the front started hissing and puffing clouds': 'hot', 'battery looks puffed up on the sides': 'battery', 'wires under the steering part sparked when i plugged in my charger': 'fire', "the wheel spins around but the car doesn't really turn": 'steer' }
for (const [t, id] of Object.entries(bad)) test(`stops them: ${t}`, () => assert.equal(dangerIn(t)?.id, id))
for (const t of ['i need new spark plugs', 'nothing on the radio', 'my floor mat is wet', 'the brakes squeak a little when i stop', 'front bumper is scratched', 'the light on the front is out']) test(`doesn't scare them: ${t}`, () => assert.equal(dangerIn(t), null))
