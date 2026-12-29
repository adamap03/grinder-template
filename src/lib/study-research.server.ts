// What course and city look-ups know about the person, and the overview the earlier AI course research saved (its courses
// are in "Courses and funding"). Finding courses is now done with course-search.ts.
import { fetchPage } from './claude.server';
import { NO_ABOUT, type About } from './cities.ts';
import { userClient } from '@/integrations/supabase/client.server';

type Overview = { summary: string; countries: { code: string; name: string; why: string; fees: string; found: number }[]; ideas: string[]; watch_out: string[] };

/** Citizenship, home and priorities: one saved copy, used by course research and city research alike. */
export async function aboutOf(uid: string): Promise<About> {
  const r = await userClient(uid).from('profiles').select('study').maybeSingle();
  const a = (r.data?.['study'] ?? {}) as Partial<About>;
  return { ...NO_ABOUT, ...a, weights: { ...NO_ABOUT.weights, ...a.weights }, city_weights: { ...NO_ABOUT.city_weights, ...a.city_weights }, stress: { ...NO_ABOUT.stress, ...a.stress } };
}
export async function saveAbout(uid: string, patch: Partial<About>): Promise<About> {
  const study = { ...(await aboutOf(uid)), ...patch };
  const w = await userClient(uid).from('profiles').upsert({ user_id: uid, study });
  if (w.error) throw new Error(w.error.message);
  return study;
}

/** What Claude needs to know about the person: CV without contact details, profile, latest plan, languages. */
export async function profileText(uid: string): Promise<string> {
  const db = userClient(uid);
  const [cv, p, plan, list] = await Promise.all([
    db.from('resumes').select('data').order('updated_at', { ascending: false }).limit(1),
    db.from('profiles').select('languages,assessment').maybeSingle(),
    db.from('manifests').select('now,one_year,five_years,plan,non_negotiables').order('created_at', { ascending: false }).limit(1),
    db.from('shortlist').select('name,provider,notes'),
  ]);
  const data = { ...((cv.data?.[0]?.['data'] as Record<string, unknown> | undefined) ?? {}) };
  delete data['personal']; delete data['format']; delete data['reviewNotes'];
  const short = (v: unknown, n: number) => JSON.stringify(v ?? null).slice(0, n);
  return [`CV: ${short(data, 12000)}`, `LANGUAGES: ${short(p.data?.['languages'], 500)}`, `PROFILE: ${short(p.data?.['assessment'], 6000)}`, `LATEST PLAN: ${short(plan.data?.[0], 4000)}`, `COURSES ALREADY SHORTLISTED: ${short(list.data, 1500)}`].join('\n\n');
}

/** Whether a link opens: no = missing page, or one that just sends you to the homepage; unsure = the site refused us. */
export async function opens(url: string): Promise<'yes' | 'no' | 'unsure'> {
  if (!/^https?:\/\/[^/]+\.[^/]+/.test(url)) return 'no';
  const r = await fetchPage(url, { headers: { 'User-Agent': 'Mozilla/5.0 (compatible; Grinder/1.0)', Accept: 'text/html' } }, 15000).catch(() => null);
  void r?.body?.cancel().catch(() => {});
  if (!r) return 'unsure';
  if (r.status === 404 || r.status === 410) return 'no';
  if (!r.ok) return 'unsure';
  return new URL(r.url || url).pathname.length <= 4 && new URL(url).pathname.length > 4 ? 'no' : 'yes';
}

export async function lastResearch(uid: string): Promise<{ at: string; subject: string; overview: Overview } | null> {
  const r = await userClient(uid).from('course_research').select('*').order('created_at', { ascending: false }).limit(1);
  const x = r.data?.[0] as { constraints: { subject: string }; overview: Overview; created_at: string } | undefined;
  return x?.overview?.summary ? { at: x.created_at, subject: x.constraints?.subject ?? '', overview: x.overview } : null;
}
