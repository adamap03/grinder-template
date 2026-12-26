// Self-check for src/lib/cities.ts. Run: node --experimental-strip-types scripts/check-cities.ts
import assert from 'node:assert/strict';
import { cleanScore, CRITERIA, DEFAULT_WEIGHTS, mergeCity, range, scoreOf, twoYears, yearOfTrips, type City } from '../src/lib/cities.ts';

const fact = (text: string) => ({ text, source: '', how: 'read' as const });
const city: City = {
  life: { rent: fact('old rent'), budget: fact('old budget') }, careers: {}, travel: {},
  numbers: { rent_low: 350, rent_high: 590, budget_low: 770, budget_high: 1090, trip_hours: 4.75, trip: 200, christmas: 300, net_pay: null, flat_rent: null, price_level: null },
  scores: { jobs: 4, cost: 3, trip: 4, world: 2, transport: 2 },
  courses: { two: { scores: { course: 5, entry: 3 }, why: '', next: '', warning: '' }, four: { scores: { course: 5, entry: 3, jobs: 5, cost: 4 }, why: '', next: '', warning: '' } },
};
assert.equal(Object.values(CRITERIA).reduce((n, c) => n + c.weight, 0), 100);
assert.equal(scoreOf(city, 'two', DEFAULT_WEIGHTS).total, 74);
assert.equal(scoreOf(city, 'four', DEFAULT_WEIGHTS).total, 84); // the course's own values replace the city's
// A gap is named, never counted as zero or skipped; a criterion that does not count is not asked for.
assert.deepEqual(scoreOf(city, 'new', DEFAULT_WEIGHTS), { total: null, parts: { ...scoreOf(city, 'new', DEFAULT_WEIGHTS).parts }, missing: ['Course fit', 'Getting in'] });
assert.equal(scoreOf(city, 'new', { ...DEFAULT_WEIGHTS, course: 0, entry: 0 }).missing.length, 0);
assert.equal(scoreOf(undefined, 'x', DEFAULT_WEIGHTS).total, null);
assert.equal(scoreOf(city, 'two', { jobs: 0, course: 0, cost: 0, trip: 0, entry: 0, world: 0, transport: 0 }).total, null);
assert.equal(yearOfTrips(city.numbers), 900);
assert.deepEqual(twoYears(city.numbers), [20280, 27960]);
assert.equal(twoYears({ ...city.numbers, trip: null }), null);
assert.equal(range(350, 590), '€350–590');
assert.equal(range(935, null), '€935');
assert.deepEqual([0, null, '', 9, 3.4, 'x'].map(cleanScore), [null, null, null, 5, 3.5, null]);
// Researching again never blanks what was known.
const again = mergeCity(city, { ...city, life: { rent: fact('new rent'), budget: fact('') }, numbers: { ...city.numbers, trip: null }, scores: { jobs: null, cost: 5 }, courses: { four: { scores: { course: 4, entry: null }, why: 'new', next: '', warning: '' } } });
assert.equal(again.life['rent']!.text, 'new rent');
assert.equal(again.life['budget']!.text, 'old budget');
assert.equal(again.numbers.trip, 200);
assert.deepEqual([again.scores.jobs, again.scores.cost, Object.keys(again.courses).length], [4, 5, 2]);
assert.deepEqual(again.courses['four'], { scores: { course: 4, entry: 3, jobs: 5, cost: 4 }, why: 'new', next: '', warning: '' });
console.log('cities ok');
