// Self-check for src/lib/mail-rules.ts (what an email says about an application, and which one).
// Run: node --experimental-strip-types scripts/check-mail-rules.ts
import assert from 'node:assert/strict';
import { decide, firmIn, isUnanswered, kindOf, type AppRow, type Mail } from '../src/lib/mail-rules.ts';

const k = (subject: string, body = '') => kindOf({ subject, body });
// Rejections
assert.equal(k('Your application', 'Thank you for applying. Unfortunately, on this occasion we will not be progressing your application.'), 'rejected');
assert.equal(k('Update', 'After careful consideration we have decided to move forward with other candidates.'), 'rejected');
assert.equal(k('Update', 'We regret to inform you that the role has been filled.'), 'rejected');
assert.equal(k('Application outcome', 'You have not been shortlisted for interview.'), 'rejected');
assert.equal(k('Update', 'We won’t be taking your application\nfurther at this time.'), 'rejected'); // curly quote, wrapped line
// Receipts that mention failure only as a possibility stay receipts
assert.equal(k('Application received', 'Thank you for your application. If you have not heard from us within four weeks, please assume you have been unsuccessful.'), 'received');
assert.equal(k('Thanks for applying', 'Due to the high volume of applications we are unfortunately unable to respond to every application.'), 'received');
assert.equal(k('Your application was sent to Arup'), 'received');
// Interviews, including one that thanks for the application
assert.equal(k('Next steps', 'Thank you for your application. We would like to invite you to an interview next Tuesday.'), 'interview');
// Not about an application
for (const s of ['10 new structural engineer jobs in Glasgow', 'Your order has been received', 'Newsletter: how to write an application']) assert.equal(k(s), null, s);
// A reply quoting an old rejection is not a new one
assert.equal(k('Re: coffee', 'See you at 3.\n\nFrom: HR <hr@x.com>\nSent: Monday\nUnfortunately your application was unsuccessful.'), null);

const app = (id: string, Company: string, Position: string, o: Partial<AppRow> = {}): AppRow => ({ id, Company, Position, Status: 'Applied', date: '2026-12-01', Received: null, ...o });
const mail = (from: string, address: string, subject: string, body: string, received = '2026-12-08T10:00:00.000Z'): Mail => ({ id: subject, from, address, subject, body, received });
const no = 'Unfortunately we will not be progressing your application.';
const apps = [app('arup-b', 'Arup', 'Graduate Bridge Engineer'), app('arup-r', 'Arup', 'Rail Technician'), app('narro', 'Narro Associates', 'Graduate structural engineer'), app('tony', 'Tony Gee and Partners', 'Graduate')];
const now = Date.parse('2026-12-10');
const d = (m: Mail, list = apps) => decide(m, list, false, now);

assert.equal(firmIn(mail('Narro Recruitment', 'jobs@narroassociates.com', 'Your application', ''), 'Narro Associates'), 2);
assert.equal(firmIn(mail('Indeed', 'no-reply@indeed.com', 'Jobs in design', 'structural engineering'), 'Structural Design Associates'), 0); // only common words
let r = d(mail('Narro Associates', 'hr@narroassociates.com', 'Your application', no))!;
assert.deepEqual([r.app?.id, r.sure, r.patch], ['narro', true, { Status: 'Rejected' }]);
// Two roles at one firm: the role named in the email decides; none named = ask
assert.deepEqual([d(mail('Arup', 'c@arup.com', 'Rail Technician', no))!.app?.id, d(mail('Arup', 'c@arup.com', 'Rail Technician', no))!.sure], ['arup-r', true]);
assert.equal(d(mail('Arup', 'c@arup.com', 'Your application', no))!.sure, false);
// Initials as the sender count as the firm's name
assert.equal(firmIn(mail('HES Recruitment', 'no-reply@hes.scot', 'Unsuccessful Application - Thatching Craft Fellow', ''), 'Historic Environment Scotland'), 2);
assert.equal(firmIn(mail('Reed', 'x@reed.co.uk', 'HES', ''), 'Historic Environment Scotland'), 0);
// Not in the tracker: asked about when recent and the subject says so; newsletters and old emails are not
const other = (subject: string, received: string) => d(mail('Acme Careers', 'x@acme.com', subject, `${no} This is about the role.`, received));
assert.equal(other('Your application to Acme', '2026-12-08T10:00:00Z')?.app, null);
assert.equal(other('Your application to Acme', '2026-10-08T10:00:00Z'), null);
assert.equal(other('This week on the forum', '2026-12-08T10:00:00Z'), null);
// Firm only mentioned in the text = ask
assert.equal(d(mail('Agency', 'x@agency.com', 'Update', `Tony Gee and Partners: ${no}`))!.sure, false);
// An email from before the application is not about it
assert.equal(d(mail('Narro Associates', 'hr@narroassociates.com', 'Old', no, '2026-03-01T10:00:00Z')), null);
// Receipt: starts the clock, turns Applying into Applied, and reopens a row closed too early
r = d(mail('Narro Associates', 'hr@narroassociates.com', 'Application received', ''), [app('n', 'Narro Associates', 'x', { Status: 'Applying', date: null })])!;
assert.deepEqual(r.patch, { Received: '2026-12-08', Status: 'Applied', date: '2026-12-08' });
assert.equal(d(mail('Narro', 'hr@narroassociates.com', 'Application received', ''), [app('n', 'Narro Associates', 'x', { Status: 'Rejected (unanswered)', date: '2026-11-20' })])!.patch?.Status, 'Applied');
// Already settled or already known = nothing to do
assert.equal(d(mail('Narro', 'hr@narroassociates.com', 'Outcome', no), [app('n', 'Narro Associates', 'x', { Status: 'Accepted' })]), null);
assert.equal(d(mail('Narro', 'hr@narroassociates.com', 'Application received', ''), [app('n', 'Narro Associates', 'x', { Received: '2026-12-02' })]), null);

// The clock: 14 days from the receipt, else 15 from the date applied; education 12 weeks
const t = (o: Partial<AppRow>, day: string, edu = false) => isUnanswered({ Status: 'Applied', date: null, Received: null, ...o }, edu, Date.parse(`${day}T12:00:00`));
assert.deepEqual([t({ date: '2026-12-01', Received: '2026-12-05' }, '2026-12-18'), t({ date: '2026-12-01', Received: '2026-12-05' }, '2026-12-19')], [false, true]);
assert.deepEqual([t({ date: '2026-12-01' }, '2026-12-15'), t({ date: '2026-12-01' }, '2026-12-16')], [false, true]);
assert.deepEqual([t({ date: '2026-12-01' }, '2026-12-30', true), t({}, '2027-12-30')], [false, false]);
// A known results date (kept under 'Interview Date' in education) holds the clock until two weeks after it; careers ignores it
const res = { date: '2026-12-28', 'Interview Date': '2027-04-01' };
assert.deepEqual([t(res, '2027-03-30', true), t(res, '2027-04-14', true), t(res, '2027-04-16', true), t(res, '2027-01-20')], [false, false, true, true]);
console.log('mail rules ok');
