// Self-check for the course search links. Run: node --experimental-strip-types scripts/check-course-search.ts
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { searchUrl, searchWords, writtenIn } from '../src/lib/course-search.ts';

assert.equal(searchUrl({ q: 'master timber Sweden', fee: 'free' }, 'eu'), 'https://www.studyineurope.eu/search/?q=master+timber+Sweden&fee=free&basis=eu');
assert.equal(searchUrl({ q: 'a & b', fee: 'any' }, 'unknown'), 'https://www.studyineurope.eu/search/?q=a+%26+b');
assert.equal(searchWords('  master me@example.org\n +44 7700 900123 or 07700900123, 2026-2027 '), 'master or , 2026-2027'); // nothing personal leaves the app
assert.equal(searchWords('x'.repeat(300)).length, 160);
const link = 'https://www.studyineurope.eu/universities-and-colleges-in-europe/university-of-boras/msc-resource-recovery/';
assert.ok(writtenIn('University of Borås', link) && writtenIn('MSc Resource Recovery', link) && writtenIn("Master's in Timber", "a master's in timber, please"));
assert.ok(!writtenIn('Uppsala University', 'Railway Engineering, Example University, Uppsala Sweden'.replace('Uppsala ', '')) && !writtenIn('', link)); // no invented university
// The site does not allow programs to read its results: nothing on the server may open these addresses.
const server = readFileSync('src/lib/course-search.server.ts', 'utf8');
assert.ok(!/fetch|SEARCH_SITE|searchUrl|studyineurope\.eu\//.test(server) && server.includes('blocked: [SITE]'), 'the server must not open studyineurope.eu');
console.log('course-search ok');
