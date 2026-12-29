// Self-check for the course search. Run: node --experimental-strip-types scripts/check-course-search.ts
import assert from 'node:assert/strict';
import { cheapestFirst, feePerYear, feeText, parseResults, searchUrl, searchWords } from '../src/lib/course-search.ts';

assert.equal(searchUrl({ q: 'master timber Sweden', fee: 'free' }, 'eu'), 'https://www.studyineurope.eu/search/?q=master+timber+Sweden&fee=free&basis=eu');
assert.equal(searchUrl({ q: 'a & b', fee: 'any' }, 'unknown'), 'https://www.studyineurope.eu/search/?q=a+%26+b');
assert.equal(searchWords('  master me@example.org\n +44 7700 900123 or 07700900123, 2026-2027 '), 'master or , 2026-2027'); // nothing personal leaves the app
assert.equal(searchWords('x'.repeat(300)).length, 160);

// One card, in the shape the site sends it.
const card = `<div id="program-results-wrapper" data-total="22" data-page="1"><article class="program-card is-odd" data-program-id="42" data-institution="X" data-country="czech-republic" data-levels="masters"><div class="card-grid">
<h3 class="program-title">Timber &amp; Structures</h3><div class="cell"><span class="cell-label">Level: </span>Master&#039;s</div><div class="cell cell-institution"><span class="cell-label">Institution: </span>Example Technical University</div>
<div class="cell"><span class="cell-label">City: </span>Brno</div><div class="cell"><span class="cell-label">Language: </span>English</div>
<div class="fees-copy"><strong>&bull; EU Students:</strong> &euro; 1,162 (Per year) <br/><strong>&bull; Non-EU Students:</strong> € 32,800 (Total)</div></div>
<div class="card-details" hidden><p class="sie-more"><strong>Duration:</strong> 2 years</p><p class="sie-more"><strong>ECTS:</strong> 120</p><div class="sie-pt"><p class="sie-more-details"><strong>Program Contents:</strong></p><p>About timber.</p><a class="sie-pt-lock" href="https://www.studyineurope.eu/my-study-file/"><small>In My Study File</small> <span>MEMBERS ONLY</span></a></div>
<p class="sie-more-details"><a href="https://www.studyineurope.eu/universities-and-colleges-in-europe/example/timber/#sie-path">See how</a></p><p class="sie-more-details"><strong>Entry Requirements:</strong> </p><div class="sie-pt-k">Before</div><div class="sie-pt-v">A bachelor&#039;s degree.</div><p><button class="locked-program">MEMBERS ONLY</button></p></div></article></div>`;
const r = parseResults(card)!, c = r.courses[0]!;
assert.equal(r.total, 22);
assert.deepEqual(c, { id: '42', name: 'Timber & Structures', provider: 'Example Technical University', town: 'Brno', country: 'CZ', countryName: c.countryName, level: "Master's", language: 'English', years: '2 years', ects: '120', feeEu: '€ 1,162 (Per year)', feeNonEu: '€ 32,800 (Total)', about: 'About timber.', entry: "Before: A bachelor's degree.", url: 'https://www.studyineurope.eu/universities-and-colleges-in-europe/example/timber/' });
assert.ok(!JSON.stringify(r).includes('MEMBERS ONLY')); // what is behind their login stays there
assert.equal(parseResults('<html>blocked</html>'), null);
assert.deepEqual(parseResults('<div data-total="0"></div>'), { total: 0, courses: [] });
assert.deepEqual([feePerYear('Free', '2 years'), feePerYear('€ 1,162 (Per year)', ''), feePerYear('€ 1,020 (Per semester)', '1.5 years'), feePerYear('€ 32,800 (Total)', '2 years'), feePerYear('€ 9,000 (Total)', '1.5 years'), feePerYear('€ 9,000 (Total)', ''), feePerYear('On request', '')], [0, 1162, 2040, 16400, 6000, null, null]);
const fees = [['€ 900 (Per year)', 'Free'], ['', ''], ['Free', '€ 9,000 (Per year)']].map(([feeEu, feeNonEu]) => ({ feeEu: feeEu!, feeNonEu: feeNonEu!, years: '2 years' }));
assert.deepEqual([cheapestFirst(fees, 'eu').map((x) => x.feeEu), cheapestFirst(fees, 'noneu').map((x) => x.feeNonEu)], [['Free', '€ 900 (Per year)', ''], ['Free', '€ 9,000 (Per year)', '']]);
assert.equal(feeText(c, 'eu'), '€1,162 per year for EU students');
assert.equal(feeText(c, 'unknown'), 'EU: €1,162 per year, non-EU: €32,800 total');
console.log('course-search ok');
