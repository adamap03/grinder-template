// Self-check for keeping the Application tracker and the Shortlist the same.
// Run: node --experimental-strip-types scripts/check-app-link.ts
import assert from 'node:assert/strict';
import { UNLINKED, courseFor, fillIn, mirror, resultsDate, sameCourse, toCourse, type Course, type LinkApp } from '../src/lib/app-link.ts';

const c = (id: string, name: string, provider: string, o: Partial<Course> = {}): Course => ({ id, name, provider, town: '', deadline: '', ...o });
const list = [
  c('cm', 'Computational Mechanics', 'Chalmers University of Technology', { town: 'Gothenburg', deadline: '2027-01-15' }), c('sg', 'Structural and Geotechnical Engineering', 'Chalmers University of Technology'),
  c('kth', 'Civil and Architectural Engineering', 'KTH Royal Institute of Technology'), c('au', 'Civil and Architectural Engineering', 'Aarhus University'),
  c('ai', 'AI in Civil Engineering', 'Tampere University', { town: 'Tampere', deadline: '2027-01-07' }), c('up', 'Master in Urban Planning', 'Chongqing University'), c('la', 'Master in Landscape Architecture', 'Chongqing University'),
];
const app = (Company: string, Position: string, o: Partial<LinkApp> = {}): LinkApp => ({ id: 'x', Company, Position, Location: '', 'Closing Date': null, 'Salary Range': '', 'Link(s)': '', 'Interview Date': null, shortlist_id: '', ...o });
const found = (company: string, position: string, o = {}) => courseFor(app(company, position, o), list)?.id ?? null;

// Typed by hand, with a ranking number, a short university name or "Master's Programme" in front.
assert.equal(found('Chalmers ', '4. Computational Mechanics'), 'cm');
assert.equal(found('Chalmers ', ' 2. Structural and Geotechnical Engineering'), 'sg');
assert.equal(found('KTH Royal Institute of Technology,', "1. Master's Programme, Civil and Architectural Engineering"), 'kth');
assert.equal(found('Tampere', 'AI in civil engineering'), 'ai');
assert.equal(found('Chongqing University', 'Urban Planning'), 'up');
// Another course, another university, or nothing typed yet: left for the owner.
for (const [u, p] of [['Tampere', 'Urban Systems'], ['Borås', '3. Resource Recovery'], ['Tampere', 'Civil Engineering'], ['London', 'Computational Mechanics'], ['New application', ''], ['', 'Computational Mechanics']]) assert.equal(found(u!, p!), null, `${u} ${p}`);
assert.ok(sameCourse({ name: 'X', provider: 'Borås' }, { name: 'X', provider: 'University of Boras' }));
assert.ok(!sameCourse({ name: 'Civil Engineering', provider: 'London' }, { name: 'Civil Engineering', provider: 'Imperial College London' }));
// A link beats names; an unlinked row stays unlinked; a course that is gone from the list is looked up again.
assert.equal(found('Tampere', 'Urban Systems', { shortlist_id: 'ai' }), 'ai');
assert.equal(found('Tampere', 'AI in Civil Engineering', { shortlist_id: UNLINKED }), null);
assert.equal(found('Tampere', 'AI in Civil Engineering', { shortlist_id: 'gone' }), 'ai');

// The shortlist's name, place and deadline; the owner's ranking number stays; blanks are filled from the other side.
const typed = app('Chalmers ', '4. Computational Mechanics', { 'Closing Date': '2027-01-20' });
assert.deepEqual(mirror(typed, list[0]!), { app: { Company: 'Chalmers University of Technology', Location: 'Gothenburg', 'Closing Date': '2027-01-15' }, course: {} });
assert.deepEqual(mirror(app('KTH Royal Institute of Technology', 'Civil and Architectural Engineering', { Location: 'Stockholm', 'Closing Date': '2027-01-15' }), list[2]!), { app: {}, course: { town: 'Stockholm', deadline: '2027-01-15' } });
const after = { ...typed, ...mirror(typed, list[0]!).app };
assert.deepEqual(mirror(after, list[0]!), { app: {}, course: {} }); // settles: a second check changes nothing
assert.deepEqual(mirror(app('A', 'B', { Location: 'C', 'Closing Date': '2027-01-01' }), c('z', 'B', 'A', { town: 'C', deadline: 'Rolling' })), { app: {}, course: {} }); // a deadline in words is kept
assert.deepEqual(toCourse({ Position: '2. New name', Location: '', 'Closing Date': null }), { name: 'New name', town: '', deadline: '' });
assert.deepEqual(toCourse({ Company: ' ', Position: '3. ' }), {}); // a blank never empties the course's name

const note = 'Documents and proof of EU citizenship by 1 February; results 1 April.';
assert.equal(resultsDate(note, '2027-01-15'), '2027-04-01');
assert.equal(resultsDate('Attachments by 14 January. Results by 23 March.', '2027-01-07'), '2027-03-23');
assert.equal(resultsDate('Results 10 January', '2026-11-01'), '2027-01-10');
assert.deepEqual([resultsDate('Results in spring', '2027-01-15'), resultsDate(note, ''), resultsDate('', '2027-01-15')], [null, null, null]);
assert.deepEqual(fillIn(app('A', 'B'), { ...list[0]!, careers_url: 'https://c.se' }, { tuition: 'Free for EU citizens, with no application fee.', deadline_note: note }), { 'Link(s)': 'https://c.se', 'Salary Range': 'Free', 'Interview Date': '2027-04-01' });
assert.deepEqual(fillIn(app('A', 'B', { 'Link(s)': 'https://mine', 'Salary Range': 'x', 'Interview Date': '2027-05-01' }), { ...list[0]!, careers_url: 'https://c.se' }, { tuition: 'Free', deadline_note: note }), {}); // never over what is there
console.log('app-link ok');
