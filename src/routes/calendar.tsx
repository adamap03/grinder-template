import { isEdu, tx } from '@/lib/variant.ts';
import { supabase } from '@/integrations/supabase/client';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { ChevronLeft, ChevronRight, Plus, Trash2 } from 'lucide-react';
import { Shell } from '@/components/Shell';
import { Button } from '@/components/Button';
import { pageHead } from '@/lib/seo';
import { addDays, atNoon, DATE_COLS, entriesOf, stepDay, ymd, type DateCol, type DatedApp } from '@/lib/app-dates';

export const Route = createFileRoute('/calendar')({
  head: () => pageHead({ title: 'Calendar — Grinder', description: tx("Application closing dates and interviews, contacts and recruiter correspondence."), path: '/calendar' }),
  component: CalendarPage,
});

type Contact = { id: string; text: string; link: string | null };
type Recruiter = { id: string; name: string; agency: string; email: string; phone: string; location_range: string; opportunities: string; notes: string; last_contact: string | null };
// What each tracker date is called here ('Interview Date' holds the results date in the education version).
const LABEL: Record<DateCol, string> = { date: 'Applied', Received: 'Received', 'Closing Date': isEdu ? 'Deadline' : 'Closes', 'Interview Date': isEdu ? 'Results' : 'Interview' };
const DAYS = 30;

const field = 'w-full rounded-md border bg-background/60 px-2 py-1 text-sm outline-none';
const long = (key: string) => atNoon(key).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function CalendarPage() {
  const [ready, setReady] = useState(false);
  const [signedIn, setSignedIn] = useState(false);
  const [contacts, setContacts] = useState<Contact[]>([]);
  const [recruiters, setRecruiters] = useState<Recruiter[]>([]);
  const [apps, setApps] = useState<DatedApp[]>([]);
  const today = ymd(new Date());
  const [start, setStart] = useState(today); // first day shown
  const [focus, setFocus] = useState(''); // the day Previous / Next application went to
  const [cols, setCols] = useState<DateCol[]>([...DATE_COLS]);
  const [error, setError] = useState('');

  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSignedIn(!!data.session);
      if (data.session) {
        const [c, rc, a] = await Promise.all([
          supabase.from('contacts').select('*').order('created_at', { ascending: true }),
          supabase.from('recruiters').select('*').order('created_at', { ascending: false }),
          supabase.from('applications').select('id,Company,Position,Status,date,Received,Closing Date,Interview Date'),
        ]);
        if (c.error || rc.error || a.error) setError('Some of this page could not load. Please retry.');
        setContacts((c.data as Contact[]) || []); setRecruiters((rc.data as Recruiter[]) || []); setApps((a.data as unknown as DatedApp[]) || []);
      }
      setReady(true);
    });
  }, []);

  async function update<T extends { id: string }>(table: string, set: (f: (old: T[]) => T[]) => void, id: string, patch: Partial<T>) {
    set((old) => old.map((x) => (x.id === id ? { ...x, ...patch } : x)));
    const { error: e } = await supabase.from(table).update(patch).eq('id', id);
    if (e) setError('A change was not saved. Please retry.');
  }
  async function remove<T extends { id: string }>(table: string, set: (f: (old: T[]) => T[]) => void, id: string) {
    set((old) => old.filter((x) => x.id !== id));
    await supabase.from(table).delete().eq('id', id);
  }
  async function add<T>(table: string, set: (f: (old: T[]) => T[]) => void, values: Record<string, unknown>, atEnd = true) {
    const { data, error: e } = await supabase.from(table).insert(values).select('*').single();
    if (e || !data) { setError('Could not add. Please retry.'); return; }
    set((old) => (atEnd ? [...old, data as T] : [data as T, ...old]));
  }

  // 30 days from `start` (today unless you go back or forward), with every date from the Application tracker.
  const entries = useMemo(() => entriesOf(apps, cols, today), [apps, cols, today]);
  const days = Array.from({ length: DAYS }, (_, i) => { const key = addDays(start, i); return { d: atNoon(key), key, items: entries.filter((e) => e.key === key) }; });
  const end = addDays(start, DAYS - 1);
  const show = (from: string) => { setStart(from); setFocus(''); };
  const previous = stepDay(entries, focus || start, -1), next = stepDay(entries, focus || start, 1);
  // Goes to that day: in view already, it is only marked; otherwise the 30 days start there.
  const go = (key: string) => { if (key < start || key > end) setStart(key); setFocus(key); };
  useEffect(() => { if (focus) document.getElementById(`day-${focus}`)?.scrollIntoView({ block: 'nearest', behavior: 'smooth' }); }, [focus]);

  if (!ready) return <Shell><p className="py-8">Loading…</p></Shell>;
  if (!signedIn) return <Shell><div className="py-8"><h1 className="font-display text-5xl">Calendar</h1><Link to="/resume" className="mt-4 inline-block underline">Sign in to view your calendar</Link></div></Shell>;
  return (
    <Shell>
      <div className="py-8"><h1 className="font-display text-5xl">Calendar</h1></div>
      {error && <p role="alert" className="mb-3 text-sm text-destructive">{error}</p>}

      <div className="grid items-start gap-4 lg:grid-cols-2">
        <details className="group rounded-lg glass p-5">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-lg font-semibold"><ChevronRight className="h-4 w-4 transition group-open:rotate-90" />Contacts <span className="text-sm font-normal text-muted-foreground">({contacts.length})</span></summary>
          <div className="mt-2 flex justify-end"><Button onClick={() => add<Contact>('contacts', setContacts, { text: '' })} className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs"><Plus className="h-3.5 w-3.5" />Add</Button></div>
          <p className="mt-1 text-xs text-muted-foreground">{tx("Mentors, people to reach out to and learn from, and careers to follow.")}</p>
          <ul className="mt-3 space-y-2">
            {contacts.map((c) => (
              <li key={c.id} className="flex items-start gap-2">
                <span aria-hidden className="mt-2.5 h-1.5 w-1.5 shrink-0 rounded-full bg-foreground/60" />
                <div className="flex-1 space-y-1">
                  <textarea aria-label="Contact note" defaultValue={c.text} rows={Math.max(1, Math.ceil(c.text.length / 70))} onBlur={(e) => e.target.value !== c.text && update<Contact>('contacts', setContacts, c.id, { text: e.target.value })} placeholder="Who they are, why they matter, how to follow their path…" className={field} />
                  <input aria-label="Contact link" defaultValue={c.link ?? ''} onBlur={(e) => e.target.value !== (c.link ?? '') && update<Contact>('contacts', setContacts, c.id, { link: e.target.value || null })} placeholder="Link (website, LinkedIn, Instagram)" className={`${field} text-xs`} />
                  {c.link && /^https?:\/\//.test(c.link) && <a href={c.link} target="_blank" rel="noreferrer" className="text-xs underline">open</a>}
                </div>
                <Button aria-label="Delete contact" onClick={() => remove<Contact>('contacts', setContacts, c.id)} className="p-1 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
              </li>
            ))}
            {!contacts.length && <li className="text-sm text-muted-foreground">No contacts yet.</li>}
          </ul>
        </details>

        <details className="group rounded-lg glass p-5">
          <summary className="flex cursor-pointer list-none items-center gap-2 text-lg font-semibold"><ChevronRight className="h-4 w-4 transition group-open:rotate-90" />{tx("Recruiter correspondence ")}<span className="text-sm font-normal text-muted-foreground">({recruiters.length})</span></summary>
          <div className="mt-2 flex justify-end"><Button onClick={() => add<Recruiter>('recruiters', setRecruiters, { name: tx("New recruiter") }, false)} className="flex items-center gap-1 rounded-md border px-2 py-1 text-xs"><Plus className="h-3.5 w-3.5" />Add</Button></div>
          <p className="mt-1 text-xs text-muted-foreground">{tx("Recruiters, the areas they cover and what they have offered. Add them here: emails from Outlook only update the Application Tracker.")}</p>
          <ul className="mt-3 space-y-3">
            {recruiters.map((r) => (
              <li key={r.id} className="rounded-md border border-border/60 p-3">
                <div className="grid gap-2 sm:grid-cols-2">
                  {([['name', 'Name'], ['agency', 'Agency'], ['email', 'Email'], ['phone', 'Phone'], ['location_range', 'Location range']] as const).map(([k, label]) => (
                    <input key={k} aria-label={label} placeholder={label} defaultValue={r[k]} onBlur={(e) => e.target.value !== r[k] && update<Recruiter>('recruiters', setRecruiters, r.id, { [k]: e.target.value })} className={field} />
                  ))}
                  <label className="flex items-center gap-2 text-xs text-muted-foreground">Last contact<input type="date" aria-label="Last contact" defaultValue={r.last_contact?.slice(0, 10) ?? ''} onChange={(e) => update<Recruiter>('recruiters', setRecruiters, r.id, { last_contact: e.target.value || null })} className={field} /></label>
                </div>
                <textarea aria-label="Opportunities" placeholder={tx("Opportunities they have put forward…")} defaultValue={r.opportunities} rows={2} onBlur={(e) => e.target.value !== r.opportunities && update<Recruiter>('recruiters', setRecruiters, r.id, { opportunities: e.target.value })} className={`${field} mt-2`} />
                <textarea aria-label="Notes" placeholder="Notes" defaultValue={r.notes} rows={1} onBlur={(e) => e.target.value !== r.notes && update<Recruiter>('recruiters', setRecruiters, r.id, { notes: e.target.value })} className={`${field} mt-2`} />
                <div className="mt-2 flex items-center gap-3 text-xs">
                  {r.email && <a href={`mailto:${r.email}`} className="underline">Email</a>}
                  <Button aria-label={`Delete ${r.name}`} onClick={() => remove<Recruiter>('recruiters', setRecruiters, r.id)} className="ml-auto p-1 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
                </div>
              </li>
            ))}
            {!recruiters.length && <li className="text-sm text-muted-foreground">{tx("No recruiters yet.")}</li>}
          </ul>
        </details>
      </div>

      <section aria-labelledby="cal-h" className="mt-6">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex flex-wrap items-center gap-2">
            <h2 id="cal-h" aria-live="polite" className="mr-2 text-lg font-semibold">{start === today ? `Next ${DAYS} days` : `${long(start)} – ${long(end)}`}</h2>
            <Button aria-label={`Earlier ${DAYS} days`} title={`Earlier ${DAYS} days`} onClick={() => show(addDays(start, -DAYS))} className="rounded-md border p-1.5"><ChevronLeft className="h-4 w-4" /></Button>
            <Button disabled={start === today && !focus} onClick={() => show(today)} className="rounded-md border px-3 py-1 text-sm disabled:opacity-50">Today</Button>
            <Button aria-label={`Later ${DAYS} days`} title={`Later ${DAYS} days`} onClick={() => show(addDays(start, DAYS))} className="rounded-md border p-1.5"><ChevronRight className="h-4 w-4" /></Button>
          </div>
          <div className="flex flex-wrap gap-2">
            <Button disabled={!previous} title={previous ? long(previous) : 'Nothing earlier'} onClick={() => previous && go(previous)} className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm disabled:opacity-50"><ChevronLeft className="h-4 w-4" />Previous application</Button>
            <Button disabled={!next} title={next ? long(next) : 'Nothing later'} onClick={() => next && go(next)} className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm disabled:opacity-50">Next application<ChevronRight className="h-4 w-4" /></Button>
          </div>
        </div>
        <div className="mt-2 flex flex-wrap items-center gap-x-4 gap-y-1 text-sm">
          {DATE_COLS.map((c) => <label key={c} className="flex items-center gap-1.5"><input type="checkbox" checked={cols.includes(c)} onChange={() => setCols((old) => DATE_COLS.filter((x) => (x === c ? !old.includes(c) : old.includes(x))))} />{LABEL[c]}</label>)}
          <span className="text-xs text-muted-foreground">Dates from your Application tracker. Previous and Next stop at each day with a ticked date.</span>
        </div>
        <div className="mt-3 grid grid-cols-2 gap-2 sm:grid-cols-5 lg:grid-cols-7">
          {days.map(({ d, key, items }) => (
            <div key={key} id={`day-${key}`} className={`min-h-24 rounded-lg p-2 text-xs ${items.length ? 'glass' : 'border border-border/40'} ${key === focus ? 'outline-2 outline-primary' : ''}`}>
              <div className={`font-medium ${d.getDay() === 0 || d.getDay() === 6 ? 'text-muted-foreground' : ''}`}>{d.toLocaleDateString(undefined, { weekday: 'short', day: 'numeric', month: 'short' })}{key === today && <span className="ml-1 rounded bg-primary px-1 text-primary-foreground">Today</span>}</div>
              <ul className="mt-1 space-y-1">
                {items.map((it, i) => <li key={i} className="rounded bg-background/70 px-1.5 py-1"><span className="font-semibold">{LABEL[it.col]}:</span> {it.text}</li>)}
              </ul>
            </div>
          ))}
        </div>
      </section>

    </Shell>
  );
}
