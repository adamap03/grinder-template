// Education: how a row of the Application tracker and a course on the Shortlist are kept as one thing. The application
// remembers its course (`shortlist_id`). The shortlist owns the course's name, university, place and deadline; the
// application owns its status and dates. Pure functions; the server half is app-link.server.ts. Check: scripts/check-app-link.ts.
import { saysFree } from './firm-key.ts';

export type LinkApp = { id: string; Company: string; Position: string | null; Location: string; 'Closing Date': string | null; 'Salary Range': string; 'Link(s)': string; 'Interview Date': string | null; shortlist_id?: string | null };
export type Course = { id: string; name: string; provider?: string | null; town: string; deadline?: string | null; careers_url?: string | null; website?: string | null };
/** `shortlist_id` of a row its owner unlinked: the checker leaves it alone. */
export const UNLINKED = 'none';

// "2. Structural Engineering": the number is the owner's own ranking, kept in the tracker and never part of the name.
const RANK = /^\s*\d{1,2}[.)]\s+/;
export const rankOf = (position: string | null) => (position ?? '').match(RANK)?.[0].trimStart() ?? '';
export const unranked = (position: string | null) => (position ?? '').replace(RANK, '').trim();

const plain = (s: string) => ` ${s.normalize('NFD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/['’]s\b/g, '').replace(/[^a-z0-9]+/g, ' ').trim()} `;
const courseWords = (s: string) => plain(unranked(s).replace(/\bmaster of science\b|\bm\.?sc\b\.?/gi, ' ')).replace(/ (?:masters?|programmes?|programs?|degree|in|of|and|the)(?= )/g, '').trim();
const uniWords = (s: string) => plain(s).trim().replace(/^the /, '').replace(/^university of /, '');
/** Same course, clearly: the same name apart from words like "Master's programme in", at the same university, whose name
 *  may be shortened ("Chalmers"). Anything less sure is left for the owner. */
export function sameCourse(a: { name: string; provider: string }, b: { name: string; provider: string }): boolean {
  const [x, y] = [uniWords(a.provider), uniWords(b.provider)].sort((p, q) => p.length - q.length) as [string, string];
  return !!courseWords(a.name) && courseWords(a.name) === courseWords(b.name) && x.length >= 3 && (x === y || y.startsWith(`${x} `));
}

/** The shortlisted course a row belongs to: its link, or the one clear match when it has none (or its course is gone). */
export function courseFor<C extends Course>(app: Pick<LinkApp, 'Company' | 'Position' | 'shortlist_id'>, courses: C[]): C | null {
  if (app.shortlist_id === UNLINKED) return null;
  const linked = courses.find((c) => c.id === app.shortlist_id);
  if (linked) return linked;
  const hits = courses.filter((c) => sameCourse({ name: app.Position ?? '', provider: app.Company }, { name: c.name, provider: c.provider || c.name }));
  return hits.length === 1 ? hits[0]! : null;
}

const iso = (d: string | null | undefined) => (/^\d{4}-\d{2}-\d{2}/.test(d ?? '') ? d!.slice(0, 10) : '');
/** What has to change so both say the same. The shortlist wins, except where it has nothing and the tracker does. */
export function mirror(app: LinkApp, c: Course): { app: Partial<LinkApp>; course: Partial<Course> } {
  const out: { app: Partial<LinkApp>; course: Partial<Course> } = { app: {}, course: {} };
  const provider = c.provider || c.name, position = rankOf(app.Position) + c.name;
  if (app.Company !== provider) out.app.Company = provider;
  if (app.Position !== position) out.app.Position = position;
  if (c.town ? c.town !== app.Location : app.Location) { if (c.town) out.app.Location = c.town; else out.course.town = app.Location; }
  const mine = iso(app['Closing Date']), theirs = iso(c.deadline);
  if (theirs ? theirs !== mine : mine) { if (theirs) out.app['Closing Date'] = theirs; else if (!c.deadline) out.course.deadline = mine; }
  return out;
}
/** A change made in the tracker, as the change to make to its course on the Shortlist. */
export function toCourse(patch: Partial<LinkApp>): Partial<Course> {
  const out: Partial<Course> = {};
  if (patch.Company?.trim()) out.provider = patch.Company.trim();
  if (patch.Position && unranked(patch.Position)) out.name = unranked(patch.Position);
  if (patch.Location !== undefined) out.town = patch.Location;
  if (patch['Closing Date'] !== undefined) out.deadline = patch['Closing Date'] ?? '';
  return out;
}

const MONTHS = ['january', 'february', 'march', 'april', 'may', 'june', 'july', 'august', 'september', 'october', 'november', 'december'];
/** "…results 1 April." after a deadline of 2027-01-15 -> 2027-04-01. */
export function resultsDate(note: string, deadline: string | null | undefined): string | null {
  const m = note.match(/\bresults?\s+(?:(?:by|on|are|is|out|come)\s+)*(\d{1,2})\s+([a-z]+)(?:\s+(\d{4}))?/i), from = iso(deadline);
  const month = MONTHS.indexOf(m?.[2]!.toLowerCase() ?? '') + 1;
  if (!m || !month || (!m[3] && !from)) return null;
  const at = (y: number | string) => `${y}-${String(month).padStart(2, '0')}-${m[1]!.padStart(2, '0')}`;
  const year = m[3] ?? from.slice(0, 4);
  return !m[3] && at(year) < from ? at(Number(year) + 1) : at(year);
}
/** Filled in once, when a row is linked, and only where the row is empty: fees, results date and the course page. */
export function fillIn(app: LinkApp, c: Course, known: { tuition?: string; deadline_note?: string; deadline?: string } | null): Partial<LinkApp> {
  const page = c.careers_url || c.website || '', fee = known?.tuition ?? '', results = resultsDate(known?.deadline_note ?? '', c.deadline || known?.deadline);
  return {
    ...(!app['Link(s)'] && page ? { 'Link(s)': page } : {}),
    ...(!app['Salary Range'] && fee ? { 'Salary Range': saysFree(fee) ? 'Free' : fee } : {}),
    ...(!app['Interview Date'] && results ? { 'Interview Date': results } : {}),
  };
}
