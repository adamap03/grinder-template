// Self-check for src/lib/places.ts. Run: node --experimental-strip-types scripts/check-places.ts
import assert from 'node:assert/strict';
import { countriesOf, keysFor, partsOf, placeLabel } from '../src/lib/places.ts';

assert.deepEqual(keysFor({ country: 'DE', town: 'Munich', areas: [] }), ['c:EU', 'DE', 'DE@Munich']);
assert.deepEqual(keysFor({ country: 'GB', town: 'Glasgow', areas: ['scot_central'] }), ['c:EU', 'GB', 'GB@Glasgow', 'scot_central']);
assert.deepEqual(keysFor({ country: 'DE', town: 'Online', areas: [] }), ['c:EU', 'DE']);
assert.deepEqual(keysFor({ country: '', town: 'Munich', areas: ['eng_se'] }), []); // not tied to a place: never guessed
assert.equal(partsOf('scot_central').country, 'GB');
assert.equal(partsOf('DE@Munich').continent, 'EU');
assert.equal(placeLabel('DE@Munich'), 'Munich, Germany');
assert.equal(placeLabel('c:EU'), 'Europe');
for (const c of ['DK', 'NO', 'SE', 'DE', 'GB', 'MT', 'CY']) assert.ok(countriesOf('EU').some((x) => x.code === c), c);
assert.ok(countriesOf('AS').some((x) => x.code === 'SG'));
console.log('places ok');
