// What an email says about an application, decided by fixed rules (no AI: nothing from the mailbox leaves this
// computer). Used by src/lib/mail.server.ts on the emails scripts/outlook-sync.ps1 hands over. Pure functions with a
// self-check: scripts/check-mail-rules.ts. When in doubt the answer is "ask the owner", never a changed status.
import { firmKey } from './firm-key.ts';

export type Mail = { id: string; from: string; address: string; subject: string; body: string; received: string };
export type AppRow = { id: string; Company: string; Position: string | null; Status: string | null; date: string | null; Received: string | null; 'Interview Date'?: string | null };
export type Kind = 'received' | 'rejected' | 'interview';
export type Decision = { kind: Kind; app: AppRow | null; sure: boolean; patch: Partial<AppRow> | null };

/** Days after an application counts as "Rejected (unanswered)": from the "application received" email when there is
 *  one, else from the date applied. Universities and funders take far longer, so education waits 12 weeks. */
export const limits = (education: boolean) => (education ? { received: 84, applied: 84 } : { received: 14, applied: 15 });
export const DAY = 864e5;
const at = (d: string) => new Date(`${d.slice(0, 10)}T00:00:00`).getTime();
/** The day an "Applied" row turns into "Rejected (unanswered)" (ms), or null when it has no date to count from.
 *  Education: 'Interview Date' holds the results date there, and silence means nothing until two weeks after it. */
export function unansweredAt(r: Pick<AppRow, 'date' | 'Received' | 'Interview Date'>, education: boolean): number | null {
  const l = limits(education);
  const due = r.Received ? at(r.Received) + l.received * DAY : r.date ? at(r.date) + l.applied * DAY : null;
  return due != null && education && r['Interview Date'] ? Math.max(due, at(r['Interview Date']) + 14 * DAY) : due;
}
export function isUnanswered(r: Pick<AppRow, 'Status' | 'date' | 'Received' | 'Interview Date'>, education: boolean, now = Date.now()): boolean {
  const t = unansweredAt(r, education);
  return r.Status === 'Applied' && t != null && now >= t;
}

const tidy = (s: string) => s.replace(/[’‘]/g, "'").replace(/[^\S\n]+/g, ' ');
/** The newest message only: earlier messages quoted under a reply are dropped. */
const newest = (body: string) => tidy(body).split(/\n\s*(?:-{2,}\s*original message|from:\s.+\n\s*(?:sent|date):|on .{5,120} wrote:)/i)[0]!;
// "If you have not heard from us in 4 weeks, please assume you were unsuccessful" is a receipt, not a rejection.
const CONDITIONAL = /\b(if you (have not|haven't|do not|don't|are not|aren't|were not)|if (we|your application|you're|unsuccessful|successful)|should (you|your)|unless|whether|only (successful|shortlisted|those)|in the event|may not be able|unable to (respond|reply|provide|contact|offer (individual )?feedback)|high (volume|number)|volume of applications)\b/i;
const REJECTED = [
  /\bregret to (inform|advise|say|tell)\b/, /\bunsuccessful\b/, /(\bnot|n't) (been |be )?(successful|shortlisted|selected|appointed)\b/,
  /(\bnot|n't|\bunable to|\bno longer|\bdecided against)\b.{0,50}\b(progress|progressing|proceed|proceeding|tak(e|ing)|mov(e|ing)|pursu(e|ing)|consider(ing)?|offer(ing)?)\b.{0,40}\b(application|forward|further|you|next stage|candidacy|position|place|interview)\b/,
  /\b(other|another|stronger) (candidates?|applicants?)\b.{0,60}\b(closely|better|suited|experience|match|progress|selected|chosen|forward)/, /\b(chosen|selected|decided|opted|gone)\b.{0,40}\b(other|another) (candidates?|applicants?)\b/,
  /\b(position|role|vacancy|post) (has|have) (now )?been (filled|withdrawn|closed)\b/, /\bunfortunately\b.{0,80}\b(application|occasion|role|position|shortlist|course|place|funding)\b/,
];
const RECEIVED = [
  /\bthank(s| you) (very much |so much )?for (your (recent |job |online )?(application|interest in (the|our) .{0,60}(role|position|vacancy))|applying|submitting your application)\b/,
  /\b(received|receipt of) (your|an?) (recent |job |online )?application\b/, /\bapplication (has been |was |is )?(successfully )?(received|submitted|sent to|sent)\b/,
  /\bapplication (confirmation|acknowledg)/, /\b(successfully|you have|you've|you) applied (for|to)\b/,
];
const INTERVIEW = [
  /\b(invite|inviting|invited) you\b.{0,60}\b(interview|assessment|call|meet)/, /\binterview (invitation|invite|confirmation|details|arrangements)\b/, /\binvitation to (an? )?(\w+ )?(interview|assessment)\b/,
  /\b(pleased|delighted|happy) to (offer|invite)\b/, /\b(arrange|schedule|book)\b.{0,30}\b(an? )?(\w+ )?interview\b/,
];

/** What the email is, or null when it is not about an application. */
export function kindOf(mail: Pick<Mail, 'subject' | 'body'>): Kind | null {
  const sentences = `${tidy(mail.subject)}.\n${newest(mail.body).slice(0, 6000)}`.toLowerCase().replace(/\n(?!\n)/g, ' ').split(/(?<=[.!?])\s+|\n+/).map((s) => s.trim()).filter(Boolean);
  const plain = sentences.filter((s) => !CONDITIONAL.test(s));
  const has = (list: RegExp[], where: string[]) => where.some((s) => list.some((r) => r.test(s)));
  if (has(REJECTED, plain)) return 'rejected';
  if (has(INTERVIEW, plain)) return 'interview';
  if (has(RECEIVED, sentences)) return 'received';
  return null;
}

// Words that do not identify a firm on their own.
const COMMON = /\b(the|and|associates|consulting|consultants?|consultancy|engineers?|engineering|group|partners|partnership|design|services|solutions|international|chartered|structural|civil|company|co|university|college|of|school)\b/g;
const words = (s: string) => ` ${firmKey(tidy(s))} `;
/** How surely an email comes from this firm: 2 = named in the sender or subject, 1 = only in the text, 0 = not. */
export function firmIn(mail: Pick<Mail, 'from' | 'address' | 'subject' | 'body'>, company: string): 0 | 1 | 2 {
  const full = firmKey(company), core = full.replace(COMMON, ' ').replace(/\s+/g, ' ').trim();
  const names = [...new Set([full, core])].filter((n) => n.length >= 3 && (n !== core || n.length >= 4 || full === core));
  if (!names.length) return 0;
  const head = words(`${mail.from} ${mail.subject}`), host = (mail.address.split('@')[1] ?? '').toLowerCase().replace(/[^a-z0-9]/g, '');
  if (names.some((n) => head.includes(` ${n} `) || (n.replace(/ /g, '').length >= 4 && host.includes(n.replace(/ /g, ''))))) return 2;
  // Its initials as the sender: "HES Recruitment" or hes.scot for Historic Environment Scotland.
  const initials = full.split(' ').filter((w) => !/^(and|the|of|for)$/.test(w)).map((w) => w[0]).join('');
  if (initials.length >= 3 && (words(mail.from).includes(` ${initials} `) || (mail.address.split('@')[1] ?? '').toLowerCase().split('.').includes(initials))) return 2;
  const text = words(newest(mail.body).slice(0, 2500));
  return text.includes(` ${full} `) ? 1 : 0;
}

const FILLER = new Set(['with', 'and', 'the', 'for', 'role', 'position', 'engineer', 'engineering', 'graduate', 'junior', 'assistant', 'https', 'http', 'www', 'com']);
/** How much of the role's name the email repeats, 0 to 1. */
function roleIn(mail: Mail, position: string | null): number {
  const want = [...new Set(firmKey(position ?? '').split(' ').filter((w) => w.length >= 3 && !FILLER.has(w)))];
  if (!want.length) return 0;
  const text = words(`${mail.subject} ${newest(mail.body).slice(0, 4000)}`);
  return want.filter((w) => text.includes(` ${w} `)).length / want.length;
}

const CLOSED = new Set(['Accepted', 'Rejected', 'Pass']);
/** The application an email is about. sure = one clear answer; otherwise the owner is asked. */
export function findApp(mail: Mail, apps: AppRow[]): { app: AppRow | null; sure: boolean } {
  const when = Date.parse(mail.received);
  const found = apps.map((app) => ({ app, firm: firmIn(mail, app.Company), role: roleIn(mail, app.Position) }))
    // An email cannot be about an application sent later (two days' slack), or one sent more than a year before.
    .filter((x) => x.firm > 0 && (!x.app.date || (when >= at(x.app.date) - 2 * DAY && when <= at(x.app.date) + 365 * DAY)))
    .sort((a, b) => b.firm - a.firm || b.role - a.role);
  if (!found.length) return { app: null, sure: false };
  const best = found[0]!, rivals = found.filter((x) => x !== best && x.firm === best.firm);
  if (!rivals.length) return { app: best.app, sure: best.firm === 2 };
  if (best.role >= 0.5 && best.role > rivals[0]!.role) return { app: best.app, sure: best.firm === 2 };
  const open = [best, ...rivals].filter((x) => !CLOSED.has(x.app.Status ?? ''));
  return { app: open.length === 1 ? open[0]!.app : best.app, sure: open.length === 1 && best.firm === 2 && new Set(found.map((x) => firmKey(x.app.Company))).size === 1 };
}

/** What an email of this kind changes on an application, or null when it changes nothing. */
export function patchFor(kind: Kind, app: AppRow, received: string, education: boolean, now = Date.now()): Partial<AppRow> | null {
  if (kind === 'rejected') return CLOSED.has(app.Status ?? '') ? null : { Status: 'Rejected' };
  if (kind === 'interview') return null; // shown to the owner, who sets the date and status
  if (app.Received) return null;
  const day = received.slice(0, 10), patch: Partial<AppRow> = { Received: day };
  if (!app.Status || app.Status === 'Applying') Object.assign(patch, { Status: 'Applied' }, app.date ? {} : { date: day });
  // Marked unanswered too early: the clock starts at this email.
  if (app.Status === 'Rejected (unanswered)' && !isUnanswered({ ...app, Status: 'Applied', Received: day }, education, now)) patch.Status = 'Applied';
  return patch;
}

const JOB = /\b(role|position|vacancy|job|jobs|candidate|recruit\w*|careers?|hiring|employment|apprenticeship|internship|placement)\b/i;
const STUDY = /\b(course|msc|master'?s|phd|postgraduate|admissions?|scholarship|studentship|bursary|grant|university|college)\b/i;
export function decide(mail: Mail, apps: AppRow[], education: boolean, now = Date.now()): Decision | null {
  const kind = kindOf(mail);
  if (!kind) return null;
  const { app, sure } = findApp(mail, apps);
  if (!app) {
    // An application that is not in the tracker: worth asking about only when it is recent, its subject says so itself,
    // and it is clearly about a job (or a course). Everything else is newsletters and old news.
    const recent = now - Date.parse(mail.received) <= 30 * DAY;
    const said = !!kindOf({ subject: mail.subject, body: '' }) || /\byour\b.*\bapplication\b/i.test(mail.subject);
    const about = (education ? STUDY : JOB).test(`${mail.subject} ${newest(mail.body).slice(0, 1500)}`);
    return kind !== 'interview' && recent && said && about ? { kind, app: null, sure: false, patch: null } : null;
  }
  const patch = patchFor(kind, app, mail.received, education, now);
  if (!patch && (kind !== 'interview' || CLOSED.has(app.Status ?? '') || app.Status === 'Interviewing')) return null; // already known
  return { kind, app, sure: sure && !!patch, patch };
}
