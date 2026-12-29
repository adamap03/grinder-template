// Self-check for notes on applications. Run: node --experimental-strip-types scripts/check-app-notes.ts
import assert from 'node:assert/strict';
import { formatNotes, linksIn, parseNotes } from '../src/lib/app-notes.ts';

const notes = [{ title: 'Exchange in semester 2', text: 'north2north, see https://example.org/n2n\n\nAsk the coordinator.' }, { title: '', text: 'No title' }, { title: 'Only a title', text: '' }];
assert.deepEqual(parseNotes(formatNotes(notes)), notes); // what is saved is what comes back
assert.equal(formatNotes([{ title: ' ', text: '\n' }]), ''); // an empty note is not saved
assert.deepEqual(parseNotes(''), []);
assert.deepEqual(parseNotes('Typed in Notion\r\nsecond line'), [{ title: '', text: 'Typed in Notion\nsecond line' }]);
assert.deepEqual(parseNotes('Before\n## Later\n### Kept as text\nx'), [{ title: '', text: 'Before' }, { title: 'Later', text: '### Kept as text\nx' }]);
assert.deepEqual(linksIn('See https://a.org/x. Also (https://b.org/y_(z)), www.c.fi/en and https://a.org/x!'), ['https://a.org/x', 'https://b.org/y_(z)', 'www.c.fi/en']);
assert.deepEqual(linksIn('no links, not even a.b'), []);
console.log('app-notes ok');
