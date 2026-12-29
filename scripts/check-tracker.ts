// Self-check for the tracker's links and the Calendar page's dates.
// Run: node --experimental-strip-types scripts/check-tracker.ts
import assert from 'node:assert/strict';
import { addDays, entriesOf, stepDay, DATE_COLS, type DatedApp } from '../src/lib/app-dates.ts';
import { hrefOf, splitLinks } from '../src/lib/tracker-links.ts';

assert.deepEqual(splitLinks(''), []);
assert.deepEqual(splitLinks('https://a.com/1\nhttps://a.com/2'), ['https://a.com/1', 'https://a.com/2']);
assert.deepEqual(splitLinks('https://a.com, https://b.com https://a.com'), ['https://a.com', 'https://b.com']);
assert.deepEqual(splitLinks('https://a.com/contact/ · info@a.com'), ['https://a.com/contact/', 'info@a.com']);
assert.deepEqual(splitLinks('https://x.sharepoint.com/Job Descriptions/All.aspx'), ['https://x.sharepoint.com/Job Descriptions/All.aspx']);
assert.deepEqual(['https://a.com', 'www.tuni.fi/en', 'linkedin', 'javascript:alert(1)', 'info@a.com'].map(hrefOf), ['https://a.com', 'https://www.tuni.fi/en', null, null, null]);

const app = (o: Partial<DatedApp>): DatedApp => ({ id: 'x', Company: 'KTH ', Position: 'Civil', Status: 'Applied', date: null, Received: null, 'Closing Date': null, 'Interview Date': null, ...o });
const apps = [app({ date: '2026-12-28', 'Closing Date': '2027-01-15', 'Interview Date': '2027-04-01' }), app({ date: '2026-12-27', 'Closing Date': '2027-01-15', Status: 'Rejected' })];
const all = entriesOf(apps, DATE_COLS, '2026-12-29');
assert.deepEqual(all.map((e) => e.key), ['2026-12-27', '2026-12-28', '2027-01-15', '2027-04-01']); // the settled one's deadline is gone
assert.equal(all[0]!.text, 'Civil · KTH');
assert.equal(entriesOf(apps, DATE_COLS, '2027-02-01').length, 5); // in the past it is part of the record
assert.deepEqual([stepDay(all, '2026-12-29', -1), stepDay(all, '2026-12-28', -1), stepDay(all, '2026-12-27', -1)], ['2026-12-28', '2026-12-27', undefined]);
assert.deepEqual([stepDay(all, '2026-12-29', 1), stepDay(all, '2027-04-01', 1)], ['2027-01-15', undefined]);
assert.equal(stepDay(entriesOf(apps, ['date'], '2026-12-29'), '2026-12-28', 1), undefined); // only applied dates ticked
assert.deepEqual([addDays('2026-12-29', 30), addDays('2027-03-28', 1)], ['2027-01-28', '2027-03-29']);
console.log('tracker links and calendar dates ok');
