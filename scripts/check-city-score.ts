// Self-check for src/lib/city-score.ts. Run: node --experimental-strip-types scripts/check-city-score.ts
import assert from 'node:assert/strict';
import { byResult, CITY_CRITERIA, CITY_WEIGHTS, cityResult, firmOf, leftOver, names, STRESS, vacancyScore, type Advert, type Market } from '../src/lib/city-score.ts';

const ad = (employer: string, desk: Advert['desk'] = 'partly', level: Advert['level'] = 'graduate'): Advert => ({ title: 't', employer, url: '', level, desk, english: 'unsaid', agency: false });
const market = (adverts: Advert[]): Market => ({ at: '', source: '', area: '', kinds: ['civil'], read: 0, found: 0, adverts, part_time: 500, residents: 2_000_000, all: 8000 });
const place = { at: '', campus: '', halls: 9, minutes: 10, amenities: 0.5 };
const n = { net_pay: 2700, flat_rent: 900, price_level: 120 };

assert.equal(Object.values(CITY_CRITERIA).reduce((a, c) => a + c.weight, 0), 100);
assert.equal(vacancyScore(0), 0); assert.equal(vacancyScore(500), 100);
assert.ok(Math.abs(vacancyScore(7) - 50) < 2 && Math.abs(vacancyScore(22) - 75) < 2, 'the scale text matches the sum');
assert.equal(leftOver(n), 1500); assert.equal(leftOver({ net_pay: 2700 }), null);
assert.equal(firmOf('Sweco Sverige AB'), firmOf('Sweco')); assert.equal(firmOf('Ramboll Danmark A/S'), 'ramboll'); assert.notEqual(firmOf('AFRY'), firmOf('WSP'));

assert.ok(names('kontorer i Vejle, Odense, Århus og Aalborg', 'Aarhus')); assert.ok(names('Työpaikka on Tampereella', 'Tampere')); assert.ok(names('till Göteborg.', 'Göteborg'));
assert.ok(!names('Lundbyleden, kontakta Eva Lundgren', 'Lund')); assert.ok(names('kontoret i Lund', 'Lund')); assert.ok(!names('Lund', ''));

const wide = cityResult(n, { market: market([...'abcdefg'].map((e) => ad(e)).concat(ad('h', 'little', 'placement'))), place }, CITY_WEIGHTS, STRESS);
const narrow = cityResult(n, { market: market([...Array(20)].map(() => ad('one', 'mostly'))), place }, CITY_WEIGHTS, STRESS);
assert.equal(wide.passes, true); assert.equal(wide.stressed, wide.total, 'nothing to lose without desk-heavy roles');
assert.equal(narrow.passes, false); assert.ok(narrow.stressed! < narrow.total!);
assert.ok(narrow.total! > wide.total!, 'more adverts win without the test');
assert.ok(byResult(true)(wide, narrow) < 0, 'a broad employer base wins with it'); assert.ok(byResult(false)(wide, narrow) > 0);
assert.equal(cityResult(n, { market: market([...Array(20)].map(() => ad('one', 'mostly'))), place }, CITY_WEIGHTS, { loss: 0, employers: 1 }).stressed, narrow.total);
assert.equal(cityResult(n, { market: market([...'abcdefgh'].map((e) => ({ ...ad(e), agency: true }))), place }, CITY_WEIGHTS, STRESS).employers, 0, 'agencies are not employers');
// A gap is named, never hidden; a weight of 0 takes the gap out.
const gap = cityResult({}, { market: null, place }, CITY_WEIGHTS, STRESS);
assert.equal(gap.total, null); assert.deepEqual(gap.missing, ['Graduate vacancies', 'Money left after rent', 'Student jobs']); assert.equal(gap.passes, null);
assert.equal(cityResult({}, { market: null, place }, { vacancies: 0, income: 0, student: 0, place: 15 }, STRESS).total, 75);
console.log('city score ok');
