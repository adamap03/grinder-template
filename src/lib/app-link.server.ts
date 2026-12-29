// Education: keeps the Application tracker and the Shortlist the same (rules in app-link.ts). Runs when either page
// opens, so edits made in Notion are picked up too. Server-only.
import { UNLINKED, courseFor, fillIn, mirror, sameCourse, unranked, type Course, type LinkApp } from './app-link.ts';
import { SECTORS, sectorKeyOf } from './sectors.ts';

type Row = Course & { company_number: string };
const dbOf = async (uid: string) => (await import('@/integrations/supabase/client.server')).userClient(uid);
async function read(uid: string) {
  const db = await dbOf(uid);
  const [a, s] = await Promise.all([db.from('applications').select('*'), db.from('shortlist').select('*')]);
  if (a.error || s.error) throw new Error((a.error ?? s.error)!.message);
  return { db, apps: a.data as unknown as LinkApp[], courses: s.data as unknown as Row[] };
}
const known = async () => (await import('./directory.server')).directoryFirms();
const same = (k: { name: string; provider?: string }, c: Course) => sameCourse({ name: k.name, provider: k.provider ?? '' }, { name: c.name, provider: c.provider || c.name });

/** Makes one application and its course say the same; the first time, also fills in what the row lacks. */
async function join(db: Awaited<ReturnType<typeof dbOf>>, app: LinkApp, c: Row): Promise<Partial<LinkApp>> {
  const m = mirror(app, c);
  if (app.shortlist_id !== c.id) {
    const all = await known();
    Object.assign(m.app, { shortlist_id: c.id }, fillIn(app, c, all.find((k) => k.id === c.company_number) ?? all.find((k) => same(k, c)) ?? null));
  }
  for (const [table, id, patch] of [['applications', app.id, m.app], ['shortlist', c.id, m.course]] as const) {
    if (!Object.keys(patch).length) continue;
    const r = await db.from(table).update(patch).eq('id', id);
    if (r.error) throw new Error(r.error.message);
  }
  Object.assign(c, m.course);
  return m.app;
}

/** The checker: links rows typed by hand to their course where that is clear, and brings linked ones up to date. */
export async function syncApplications(uid: string): Promise<{ changed: number }> {
  const { db, apps, courses } = await read(uid);
  let changed = 0;
  for (const a of apps) {
    const c = courseFor(a, courses);
    if (c && Object.keys(await join(db, a, c)).length) changed++;
  }
  return { changed };
}

/** Links a row to a course the owner chose, or adds a new application for it (application = null). */
export async function linkApplication(uid: string, application: string | null, course: string): Promise<LinkApp> {
  const { db, apps, courses } = await read(uid);
  const c = courses.find((x) => x.id === course);
  if (!c) throw new Error('That course is no longer on your shortlist.');
  let app = apps.find((a) => a.id === application);
  if (application && !app) throw new Error('That application no longer exists.');
  if (!app) {
    const r = await db.from('applications').insert({ Company: c.provider || c.name, Position: c.name, Status: 'Applied', date: new Date().toISOString().slice(0, 10) }).select('*').single();
    if (r.error || !r.data) throw new Error('Could not add. Please retry.');
    app = r.data as unknown as LinkApp;
  }
  return { ...app, ...(await join(db, app, c)) };
}

/** Puts the course of a row typed by hand on the Shortlist, with what Discover knows about it, and links the two. */
export async function shortlistApplication(uid: string, application: string): Promise<LinkApp> {
  const { db, apps, courses } = await read(uid);
  const app = apps.find((a) => a.id === application), name = unranked(app?.Position ?? null), provider = app?.Company.trim() ?? '';
  if (!app) throw new Error('That application no longer exists.');
  if (!name || !provider) throw new Error('Type the university and the course first.');
  let c = courseFor({ ...app, shortlist_id: app.shortlist_id === UNLINKED ? null : app.shortlist_id ?? null }, courses);
  if (!c) {
    const k = (await known()).find((x) => same(x, { id: '', name, provider, town: '' }));
    const { splitLinks, hrefOf } = await import('./tracker-links.ts');
    const page = k?.website || k?.listing_url || splitLinks(app['Link(s)'] ?? '').map(hrefOf).find(Boolean) || null;
    const { slug } = await import('./directory.server');
    const type = k ? sectorKeyOf(k.sector) : /\b(master|m\.?sc)\b/i.test(app.Position ?? '') ? 'masters' : undefined;
    const r = await db.from('shortlist').insert({
      name: k?.name ?? name, provider: k?.provider ?? provider, company_number: k?.id ?? `manual-${slug(`${name} ${provider}`).slice(0, 40)}`,
      town: k?.town || app.Location || '', deadline: k?.deadline || app['Closing Date']?.slice(0, 10) || '', size: k?.size ?? '', careers_url: page, website: page,
      tags: type ? (SECTORS as Record<string, string>)[type] ?? '' : '',
    }).select('*').single();
    if (r.error || !r.data) throw new Error('Could not add it to the shortlist. Please retry.');
    c = r.data as unknown as Row;
  }
  return { ...app, ...(await join(db, app, c)) };
}
