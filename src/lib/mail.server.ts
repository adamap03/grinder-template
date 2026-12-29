// Application emails. scripts/outlook-sync.ps1 runs on the owner's computer, reads Outlook there and posts new emails to
// /api/mail; the rules in mail-rules.ts decide what they mean. Clear answers change the application (with undo), the
// rest wait for the owner in the tracker. Only emails that matched something are saved ("Application emails" in
// Notion: subject, sender, date and what was done; never the text). Server-only.
import { decide, isUnanswered, patchFor, type AppRow, type Kind, type Mail } from './mail-rules.ts';
import { isEdu } from './variant.ts';

export type MailEntry = {
  id: string; subject: string; sender: string; received: string; kind: Kind; state: 'applied' | 'review' | 'undone' | 'dismissed';
  application_id: string; company: string; position: string; before: Partial<AppRow> | null; after: Partial<AppRow> | null; created_at?: string; // created_at = when Grinder acted on it
};

const dbOf = async (uid: string) => (await import('@/integrations/supabase/client.server')).userClient(uid);
const appsOf = async (uid: string) => ((await (await dbOf(uid)).from('applications').select('id,Company,Position,Status,date,Received,Interview Date')).data ?? []) as unknown as AppRow[];

/** The account the mailbox belongs to: this copy's owner (its first admin), or null before anyone has signed up. */
export async function ownerId(): Promise<string | null> {
  const { supabaseAdmin } = await import('@/integrations/supabase/client.server');
  const { data } = await supabaseAdmin.from('users').select('id,role,created_at').order('created_at', { ascending: true });
  return ((data ?? []) as { id: string; role: string }[]).find((u) => u.role === 'admin')?.id ?? null;
}

/** Marks "Applied" rows whose time is up as "Rejected (unanswered)". Runs when the tracker opens and after each sync. */
export async function closeUnanswered(uid: string): Promise<string[]> {
  const db = await dbOf(uid), due = (await appsOf(uid)).filter((a) => isUnanswered(a, isEdu));
  for (const a of due) await db.from('applications').update({ Status: 'Rejected (unanswered)' }).eq('id', a.id);
  return due.map((a) => a.id);
}

/** Works through new emails, oldest first. dry = say what would happen and save nothing. */
export async function ingest(uid: string, mails: Mail[], dry: boolean) {
  const db = await dbOf(uid), apps = await appsOf(uid);
  const seen = new Set(((await db.from('application_emails').select('id')).data ?? []).map((r) => String(r['id'])));
  const out: MailEntry[] = [];
  for (const m of [...mails].sort((a, b) => a.received.localeCompare(b.received))) {
    if (seen.has(m.id)) continue;
    seen.add(m.id);
    const d = decide(m, apps, isEdu);
    if (!d) continue;
    const before = d.app ? { Status: d.app.Status, date: d.app.date, Received: d.app.Received } : null;
    const entry: MailEntry = {
      id: m.id, subject: m.subject.slice(0, 300), sender: (m.from || m.address).slice(0, 200), received: m.received, kind: d.kind, state: d.sure ? 'applied' : 'review',
      application_id: d.app?.id ?? '', company: d.app?.Company ?? '', position: d.app?.Position ?? '', before, after: d.sure ? d.patch : null,
    };
    out.push(entry);
    if (d.sure && d.app) {
      if (!dry) {
        const r = await db.from('applications').update(d.patch!).eq('id', d.app.id);
        if (r.error) throw new Error(r.error.message);
      }
      Object.assign(d.app, d.patch); // the next email sees this change
    }
    if (!dry) await db.from('application_emails').insert(entry);
  }
  return out;
}

/** The end of a sync: when it happened, then anything whose time ran out. */
export async function finishSync(uid: string) {
  await (await dbOf(uid)).from('profiles').upsert({ user_id: uid, mail_checked_at: new Date().toISOString(), updated_at: new Date().toISOString() });
  return closeUnanswered(uid);
}
export async function lastSync(uid: string): Promise<string | null> {
  return ((await (await dbOf(uid)).from('profiles').select('mail_checked_at').maybeSingle()).data?.['mail_checked_at'] as string | null | undefined) ?? null;
}

/** For the tracker: what needs the owner, and what was changed in the last 30 days. */
export async function overview(uid: string) {
  const db = await dbOf(uid);
  const all = ((await db.from('application_emails').select('*').order('received', { ascending: false })).data ?? []) as unknown as MailEntry[];
  const since = new Date(Date.now() - 30 * 864e5).toISOString();
  const { mailKey } = await import('./mail-key.server');
  return {
    checked_at: await lastSync(uid), connected: !!mailKey() && (await ownerId()) === uid,
    review: all.filter((e) => e.state === 'review'), recent: all.filter((e) => e.state === 'applied' && (e.created_at ?? e.received) >= since),
  };
}

/** The owner's answer to one email: put the application back, ignore the email, or say which application it is about. */
export async function act(uid: string, id: string, action: 'undo' | 'dismiss' | 'apply', applicationId?: string) {
  const db = await dbOf(uid);
  const e = (await db.from('application_emails').select('*').eq('id', id).maybeSingle()).data as unknown as MailEntry | null;
  if (!e) throw new Error('That email is no longer listed.');
  if (action === 'dismiss') { await db.from('application_emails').update({ state: 'dismissed' }).eq('id', id); return; }
  if (action === 'undo') {
    if (e.state !== 'applied' || !e.before) throw new Error('There is nothing to undo for that email.');
    await db.from('applications').update(e.before).eq('id', e.application_id);
    await db.from('application_emails').update({ state: 'undone' }).eq('id', id);
    return;
  }
  const app = (await appsOf(uid)).find((a) => a.id === applicationId);
  if (!app) throw new Error('Choose an application first.');
  const before = { Status: app.Status, date: app.date, Received: app.Received };
  const patch = e.kind === 'interview' ? { Status: 'Interviewing' } : patchFor(e.kind, app, e.received, isEdu) ?? {};
  if (Object.keys(patch).length) await db.from('applications').update(patch).eq('id', app.id);
  await db.from('application_emails').update({ state: 'applied', application_id: app.id, company: app.Company, position: app.Position ?? '', before, after: patch }).eq('id', id);
}
