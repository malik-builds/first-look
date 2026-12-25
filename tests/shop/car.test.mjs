import test from 'node:test'
import assert from 'node:assert/strict'
import { readCar, carInWords, withoutCar } from '../../js/shop/car.js'

const is = (text, want) => assert.deepEqual(readCar(text), want, text)
test('reads a car the way people type it', () => {
  is('2014 honda civic 98k', { year: '2014', make: 'Honda', model: 'Civic', miles: '98000' })
  is('2014 Honda Civic, 98,000 miles', { year: '2014', make: 'Honda', model: 'Civic', miles: '98000' })
  is('my 2014 civic', { year: '2014', make: 'Honda', model: 'Civic' })
  is('chevy malibu 2009', { year: '2009', make: 'Chevrolet', model: 'Malibu' })
  is('a 2011 vw jetta with 120,500 miles on it', { year: '2011', make: 'Volkswagen', model: 'Jetta', miles: '120500' })
  is('2005 ford f-150', { year: '2005', make: 'Ford', model: 'F-150' }); is('2005 ford f150 200k miles', { year: '2005', make: 'Ford', model: 'F-150', miles: '200000' })
  is('land rover discovery 2016', { year: '2016', make: 'Land Rover', model: 'Discovery' })
  is("'08 camry", { year: '2008', make: 'Toyota', model: 'Camry' })
})
test('a number that is part of the name stays in the name', () => {
  is('mazda 3 2012', { year: '2012', make: 'Mazda', model: '3' }); is('2012 mazda3 88000', { year: '2012', make: 'Mazda', model: '3', miles: '88000' })
  is('bmw 328i 2008 110k miles', { year: '2008', make: 'BMW', model: '328i', miles: '110000' }); is('2015 chrysler 300', { year: '2015', make: 'Chrysler', model: '300' })
  is('2019 kia soul', { year: '2019', make: 'Kia', model: 'Soul' })
})
test('trucks with a number that looks like a year', () => {
  is('gmc sierra 1500 2010', { year: '2010', make: 'GMC', model: 'Sierra' }); is('ram 1500 2015', { year: '2015', make: 'Ram', model: '1500' }); is('2013 dodge ram 1500', { year: '2013', make: 'Ram', model: '1500' })
  is('2012 chevy silverado 1500 150k', { year: '2012', make: 'Chevrolet', model: 'Silverado', miles: '150000' }); is('1999 jeep grand cherokee laredo', { year: '1999', make: 'Jeep', model: 'Grand Cherokee' })
  is('mercedes c300 2016', { year: '2016', make: 'Mercedes-Benz', model: 'C300' }); is('2011 mini cooper', { year: '2011', make: 'Mini', model: 'Cooper' }); is('toyota corolla 2003 and its got 187000 miles', { year: '2003', make: 'Toyota', model: 'Corolla', miles: '187000' }); is('2016 bmw x5', { year: '2016', make: 'BMW', model: 'X5' })
})
test('electric and hybrid cars are marked, because of the high voltage', () => {
  assert.equal(readCar('2019 tesla model 3').power, 'ev'); assert.equal(readCar('2019 tesla model 3').model, 'Model 3')
  assert.equal(readCar('nissan leaf 2015').power, 'ev'); assert.equal(readCar('2010 prius').power, 'hybrid'); assert.equal(readCar('2018 camry hybrid').power, 'hybrid'); assert.equal(readCar('2014 civic').power, undefined)
})
test('nothing useful gives nothing, never a guess', () => {
  for (const x of ['', '   ', 'a red one', 'idk', '98,000 miles', null, undefined, '<img src=x>']) assert.equal(readCar(x), null, String(x))
  assert.deepEqual(readCar('2014 honda'), { year: '2014', make: 'Honda' })
  assert.equal(readCar('honda civic 2099').year, undefined, 'not made yet'); assert.equal(readCar('honda civic 1950').year, undefined)
  const long = readCar(`2014 honda ${'x'.repeat(500)}`); assert.ok((long.model || '').length <= 32)
  assert.ok(!/[<>"&]/.test(JSON.stringify(readCar('2014 honda <b>civic</b>')).replace(/"/g, '')))
})
test('a car named while describing the problem is picked up', () => {
  assert.deepEqual(carInWords('my 2014 honda civic grinds when i stop'), { year: '2014', make: 'Honda', model: 'Civic' })
  assert.deepEqual(carInWords('civic wont start'), { make: 'Honda', model: 'Civic' }); assert.deepEqual(carInWords('my chevy cruze overheats after 20 minutes'), { make: 'Chevrolet', model: 'Cruze' })
  assert.deepEqual(carInWords('the 2009 altima has 140k miles and it shakes'), { year: '2009', make: 'Nissan', model: 'Altima', miles: '140000' })
})
test('everyday words are never mistaken for a car', () => {
  for (const x of ["i can't focus on the road it shakes", 'there is a leaf stuck in the vent', 'a bolt fell out', 'it makes a golf ball sound', 'my soul left my body when it died', 'no escape from the smell', 'it started in 2014', 'the pilot light is on', 'the fit is loose', 'it died at mile 2000', 'my dodge is not to drive it', 'ram the pedal and nothing happens', 'i ford a river', 'mini explosion under the hood', 'smart key not found', 'the accord between us', 'it surges and dodges'])
    assert.equal(carInWords(x), null, x)
})
test('cars with a number for a name, short years and one-letter typos', () => {
  is('4runner 2004', { year: '2004', make: 'Toyota', model: '4Runner' }); is('07 impala', { year: '2007', make: 'Chevrolet', model: 'Impala' }); is('my 99 accord', { year: '1999', make: 'Honda', model: 'Accord' })
  is('2014 civc', { year: '2014', make: 'Honda', model: 'Civic' }); is('toyta corola 2010', { year: '2010', make: 'Toyota', model: 'Corolla' }); is('hyundia elantra 2013', { year: '2013', make: 'Hyundai', model: 'Elantra' }); is('2008 chevorlet cobalt', { year: '2008', make: 'Chevrolet', model: 'Cobalt' })
  for (const x of ['1500', '300 miles', 'my cousin gave it to me', 'it is really old', 'a small car', 'silver', 'blue sedan 4 door', 'it is in park', 'a real old one', 'spare me', 'it was over there', 'quick little thing']) assert.equal(readCar(x), null, x)
  is('nissan rouge 2016', { year: '2016', make: 'Nissan', model: 'Rogue' }); is('2011 infinity g37', { year: '2011', make: 'Infiniti', model: 'G37' }); is('09 chevy malibu 120k', { year: '2009', make: 'Chevrolet', model: 'Malibu', miles: '120000' })
  is('98 k', null); is('2012 honda fit', { year: '2012', make: 'Honda', model: 'Fit' }) // a short name is never guessed from a typo
})
test('taking the car out of a sentence leaves the problem alone', () => {
  assert.equal(withoutCar('my 2014 honda civic grinds when i stop'), 'my car grinds when i stop'); assert.equal(withoutCar('civic wont start'), 'car wont start'); assert.equal(withoutCar('my 2009 altima with 140k miles shakes'), 'my car with 140k miles shakes')
  assert.equal(withoutCar('The Honda won\'t start!'), "The car won't start!"); assert.equal(withoutCar('why does my bmw 328i shake?'), 'why does my car shake?'); assert.equal(withoutCar('my mazda3 squeaks, my civic does not'), 'my car squeaks, my car does not')
  for (const x of ["i can't focus on the road", 'the pilot light is on', '', 'it squeaks']) assert.equal(withoutCar(x), x); assert.equal(withoutCar(null), '')
})
