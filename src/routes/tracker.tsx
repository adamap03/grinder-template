import { isEdu, tx } from '@/lib/variant.ts';
import { createFileRoute, Link } from '@tanstack/react-router';
import { useEffect, useMemo, useState } from 'react';
import { Cell, Pie, PieChart, ResponsiveContainer, Tooltip } from 'recharts';
import { ExternalLink, FileText, Loader2, Plus, Search, Trash2, X } from 'lucide-react';
import { Shell } from '@/components/Shell';
import { Button } from '@/components/Button';
import { supabase } from '@/integrations/supabase/client';
import { pageHead } from '@/lib/seo';
import { useServerFn } from '@tanstack/react-start';
import { locationAreas } from '@/lib/firms.functions';
import { mailOverview } from '@/lib/mail.functions';
import { limits, unansweredAt } from '@/lib/mail-rules.ts';
import { ApplicationEmails, type Overview } from '@/components/ApplicationEmails';
import { MOTIVATION } from '@/lib/cover-letter-model';
import { hrefOf, splitLinks } from '@/lib/tracker-links';
import { UNLINKED, toCourse } from '@/lib/app-link';
import { joinShortlist, syncShortlist } from '@/lib/app-link.functions';

export const Route = createFileRoute('/tracker')({
  head: () => pageHead({ title: 'Application Tracker — Grinder', description: 'Every application, its status and outcome.', path: '/tracker' }),
  component: TrackerPage,
});

// Same columns and order as the Notion "Applications" database (copied from the Job Tracker).
type App = { id: string; Company: string; Position: string | null; Location: string; date: string | null; 'Closing Date': string | null; Status: string | null; 'Salary Range': string; 'Link(s)': string; 'Interview Date': string | null; Received: string | null; letter_id?: string | null; shortlist_id?: string | null };
type LetterOption = { id: string; name: string; kind: string | null };
type CourseOption = { id: string; name: string; provider: string };
const STATUSES = ['Applying', 'Applied', 'Interviewing', 'No Response', 'Accepted', 'Rejected', 'Rejected (unanswered)', 'Pass'];
// "Applied" turns into "Rejected (unanswered)" on the server (closeUnanswered in src/lib/mail.server.ts), counted from the
// "application received" email when there is one, else from the date applied; the day is shown under the status.
const dueText = (r: App) => {
  const t = r.Status === 'Applied' ? unansweredAt(r, isEdu) : null;
  if (t == null) return r.Received ? `received ${short(r.Received)}` : '';
  const left = Math.max(0, Math.ceil((t - Date.now()) / 864e5));
  return `${r.Received ? `received ${short(r.Received)} · ` : ''}${left} day${left === 1 ? '' : 's'} left`;
};
const short = (d: string) => new Date(`${d.slice(0, 10)}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const LIMIT = limits(isEdu);
// Outcome groups for the chart; colors are the first categorical slots of the dataviz palette, in fixed order.
const OUTCOMES = [
  { key: 'Accepted', match: ['Accepted'], v: '--o-1' },
  { key: 'Interviewing', match: ['Interviewing'], v: '--o-2' },
  { key: 'Rejected', match: ['Rejected', 'Rejected (unanswered)'], v: '--o-3' },
  { key: 'No answer', match: ['Applied', 'No Response', null, ''], v: '--o-4' },
  { key: 'Passed', match: ['Pass'], v: '--o-5' },
] as const;
const VARS = `.tracker-viz{--o-1:#2a78d6;--o-2:#eb6834;--o-3:#1baf7a;--o-4:#eda100;--o-5:#e87ba4}
@media (prefers-color-scheme: dark){:root:where(:not([data-theme="light"])) .tracker-viz{--o-1:#3987e5;--o-2:#d95926;--o-3:#199e70;--o-4:#c98500;--o-5:#d55181}}
:root[data-theme="dark"] .tracker-viz,.dark .tracker-viz{--o-1:#3987e5;--o-2:#d95926;--o-3:#199e70;--o-4:#c98500;--o-5:#d55181}`;

/** One box per link, each with its own open and remove buttons. Enter in the new box saves it and starts another. */
function LinksCell({ value, onSave, className }: { value: string; onSave: (v: string) => void; className: string }) {
  const [adding, setAdding] = useState(false);
  const links = splitLinks(value);
  const commit = (next: string[]) => { const v = splitLinks(next.join('\n')).join('\n'); if (v !== value) onSave(v); };
  const icon = 'shrink-0 rounded p-1 text-muted-foreground';
  return (
    <div className="min-w-[13rem] space-y-1 pb-1">
      {links.map((l, i) => {
        const href = hrefOf(l);
        return (
          <div key={`${i} ${l}`} className="flex items-center rounded border border-border/60">
            <input aria-label={`Link ${i + 1}`} title={l} defaultValue={l} onKeyDown={(e) => { if (e.key === 'Enter') e.currentTarget.blur(); }} onBlur={(e) => e.target.value !== l && commit(links.map((x, n) => (n === i ? e.target.value : x)))} className={`${className} min-w-0 flex-1 truncate`} />
            {href && <a href={href} target="_blank" rel="noreferrer" aria-label={`Open link ${i + 1}`} title="Open in a new tab" className={`${icon} hover:text-foreground`}><ExternalLink className="h-3.5 w-3.5" /></a>}
            <Button aria-label={`Remove link ${i + 1}`} title="Remove" onClick={() => commit(links.filter((_, n) => n !== i))} className={`${icon} hover:text-destructive`}><X className="h-3.5 w-3.5" /></Button>
          </div>
        );
      })}
      {adding
        ? <input autoFocus aria-label="New link" placeholder="Paste a link, then Enter" className={`${className} border-border bg-background`}
            onKeyDown={(e) => { const box = e.currentTarget; if (e.key === 'Enter' && box.value.trim()) { commit([...links, box.value]); box.value = ''; } else if (e.key === 'Enter' || e.key === 'Escape') { box.value = ''; box.blur(); } }}
            onBlur={(e) => { if (e.target.value.trim()) commit([...links, e.target.value]); setAdding(false); }} />
        : <Button onClick={() => setAdding(true)} className="flex items-center gap-1 px-1.5 py-1 text-xs text-muted-foreground hover:text-foreground"><Plus className="h-3.5 w-3.5" />{links.length ? 'Add another link' : 'Add link'}</Button>}
    </div>
  );
}

/** The letter of motivation that goes with an application: a button that opens it, and a list to choose or change it. */
function LetterCell({ app, letters, onPick, className }: { app: App; letters: LetterOption[]; onPick: (id: string | null) => void; className: string }) {
  const linked = letters.find((l) => l.id === app.letter_id); // a deleted letter counts as none
  return (
    <div className="w-52 space-y-1 py-1">
      {linked && <Link to="/preparation" search={{ tab: 'motivation', letter: linked.id }} title={linked.name} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"><FileText className="h-3.5 w-3.5" />Open letter</Link>}
      <select aria-label={`Letter of motivation for ${app.Position || app.Company}`} title={linked?.name} value={linked?.id ?? ''} onChange={(e) => onPick(e.target.value || null)} className={`${className} truncate text-xs text-muted-foreground`}>
        <option value="">{linked ? 'No letter' : 'Choose a letter…'}</option>
        {letters.filter((l) => l.kind === MOTIVATION || l === linked).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
    </div>
  );
}

/** Education: the shortlisted courses by university; choosing one brings its details into the tracker. */
function CoursePick({ label, courses, onPick, disabled, className }: { label: string; courses: CourseOption[]; onPick: (id: string) => void; disabled: boolean; className: string }) {
  const unis = [...new Set(courses.map((c) => c.provider))].sort((a, b) => a.localeCompare(b));
  return (
    <select aria-label={label} value="" disabled={disabled} onChange={(e) => e.target.value && onPick(e.target.value)} className={className}>
      <option value="">{label}</option>
      {unis.map((u) => <optgroup key={u} label={u || 'No university'}>{courses.filter((c) => c.provider === u).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
    </select>
  );
}

function TrackerPage() {
  const [rows, setRows] = useState<App[] | null>(null);
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  const [q, setQ] = useState('');
  const [status, setStatus] = useState('');
  const [place, setPlace] = useState('');
  // Typed location -> UK map area (same nine areas as the Discover map), looked up on the server.
  const areas = useServerFn(locationAreas);
  const [areaOf, setAreaOf] = useState<Record<string, string | null>>({});
  const [areaLabels, setAreaLabels] = useState<Record<string, string>>({});
  useEffect(() => {
    const locs = [...new Set((rows || []).map((r) => (r.Location || '').trim()).filter((l) => l && !(l in areaOf)))];
    if (!locs.length) return;
    areas({ data: { locations: locs } }).then((r) => { setAreaOf((m) => ({ ...m, ...r.areas })); setAreaLabels(r.labels); }).catch(() => {});
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows]);
  const areaKey = (r: App) => { const l = (r.Location || '').trim(); return !l ? 'none' : areaOf[l] ?? 'other'; };
  const [error, setError] = useState('');
  const [letters, setLetters] = useState<LetterOption[]>([]); // education: letters of motivation to put next to applications
  // Education: every application is one of the shortlisted courses (src/lib/app-link.ts keeps both the same).
  const [courses, setCourses] = useState<CourseOption[]>([]);
  const [adding, setAdding] = useState(false);
  const [joining, setJoining] = useState(false);
  const sync = useServerFn(syncShortlist);
  const joinCourse = useServerFn(joinShortlist);
  const onList = (r: App) => courses.some((c) => c.id === r.shortlist_id);
  const loadCourses = () => supabase.from('shortlist').select('id,name,provider').then((r) => { if (r.data) setCourses(r.data as unknown as CourseOption[]); });

  const emails = useServerFn(mailOverview);
  const [mail, setMail] = useState<Overview | null>(null);
  async function load() {
    // First: anything overdue is closed on the server, so the rows read next are already right.
    const m = await emails().catch(() => null);
    setMail(m);
    if (isEdu) { await sync().catch(() => setError('Could not compare with your shortlist. Reload to try again.')); await loadCourses(); }
    const r = await supabase.from('applications').select('*').order('created_at', { ascending: false }).order('date', { ascending: false });
    if (r.error) setError('Applications could not load. Please retry.'); else setRows(r.data as App[]);
  }
  useEffect(() => {
    supabase.auth.getSession().then(async ({ data }) => {
      setSignedIn(!!data.session);
      if (!data.session) return;
      if (isEdu) void supabase.from('cover_letters').select('id,name,kind').order('created_at', { ascending: false }).then((r) => setLetters((r.data ?? []) as unknown as LetterOption[]));
      await load();
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const counts = useMemo(() => OUTCOMES.map((o) => ({ name: o.key, v: o.v, value: (rows || []).filter((r) => r.Status !== 'Applying' && (o.match as readonly (string | null)[]).includes(r.Status)).length })), [rows]);
  const sent = (rows || []).filter((r) => r.Status !== 'Applying');
  const applying = (rows?.length ?? 0) - sent.length;
  const total = sent.length;
  // A real answer from the firm; "Rejected (unanswered)" is silence, so it does not count as a response.
  const answered = sent.filter((r) => ['Accepted', 'Interviewing', 'Rejected', 'Pass'].includes(r.Status ?? '')).length;
  const rejected = sent.filter((r) => r.Status === 'Rejected' || r.Status === 'Rejected (unanswered)').length;
  const shown = useMemo(() => {
    const t = q.trim().toLowerCase();
    return (rows || []).filter((r) => (!status || r.Status === status) && (!place || areaKey(r) === place) && (!t || `${r.Company} ${r.Position} ${r.Location}`.toLowerCase().includes(t)));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, q, status, place, areaOf]);
  // Map areas in map order with counts, then rows whose place was not found or is blank.
  const places = useMemo(() => {
    const c = new Map<string, number>();
    for (const r of rows || []) { const k = areaKey(r); c.set(k, (c.get(k) || 0) + 1); }
    return [...Object.entries(areaLabels), ['other', 'Elsewhere / not recognised'], ['none', 'No location']].filter(([k]) => k && c.get(k)).map(([k, label]) => [k!, label!, c.get(k!)!] as const);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [rows, areaOf, areaLabels]);

  async function save(id: string, patch: Partial<App>) {
    setRows((old) => old?.map((r) => (r.id === id ? { ...r, ...patch } : r)) ?? old);
    const { error: e } = await supabase.from('applications').update(patch).eq('id', id);
    if (e) { setError('That change was not saved. Please retry.'); return; }
    if (!isEdu) return;
    const row = rows?.find((r) => r.id === id), change = toCourse(patch);
    if (!row || !Object.keys(change).length) return;
    if (onList(row)) { // the same change on the Shortlist, so the two never differ
      const s = await supabase.from('shortlist').update(change).eq('id', row.shortlist_id!);
      if (s.error) setError('Saved here, but not on your shortlist. Reload to try again.'); else await loadCourses();
    } else if (row.shortlist_id !== UNLINKED && (patch.Company || patch.Position)) { // typed by hand: is it a shortlisted course?
      if ((await sync().catch(() => null))?.changed) await load();
    }
  }
  async function join(what: { application: string | null; course: string } | { application: string }) {
    setJoining(true); setError('');
    const r = await joinCourse({ data: what }).catch(() => null);
    setJoining(false);
    if (!r?.ok) { setError(r?.error ?? 'Could not link it to your shortlist. Please retry.'); return; }
    const app = r.app as unknown as App;
    await loadCourses();
    setRows((old) => (old?.some((x) => x.id === app.id) ? old.map((x) => (x.id === app.id ? { ...x, ...app } : x)) : [app, ...(old || [])]));
    setAdding(false);
  }
  async function add() {
    const { data, error: e } = await supabase.from('applications').insert({ Company: 'New application', Status: 'Applied', date: new Date().toISOString().slice(0, 10) }).select('*').single();
    if (e || !data) { setError('Could not add. Please retry.'); return; }
    setRows((old) => [data as App, ...(old || [])]);
    setAdding(false);
  }
  async function remove(r: App) {
    if (!confirm(`Delete ${r.Company}? It is moved to the Notion trash.`)) return;
    setRows((old) => old?.filter((x) => x.id !== r.id) ?? old);
    await supabase.from('applications').delete().eq('id', r.id);
  }

  const cell = 'w-full min-w-[7rem] rounded border border-transparent bg-transparent px-1.5 py-1 text-sm outline-none hover:border-border focus:border-border focus:bg-background';
  return (
    <Shell>
      <style>{VARS}</style>
      <div className="py-8"><h1 className="font-display text-5xl">Application tracker</h1><p className="mt-2 max-w-2xl text-muted-foreground">Every application in one place. Edits here and in the Notion "Applications" database stay in sync.</p></div>
      {signedIn === false ? <Link to="/resume" className="underline">Sign in to see your applications</Link> : !rows ? <Loader2 className="h-6 w-6 animate-spin text-muted-foreground" /> : (
        <>
          <section aria-label="Summary" className="grid gap-4 lg:grid-cols-[1fr_360px]">
            <div className="grid grid-cols-2 gap-3 sm:grid-cols-4">
              {[['Applications sent', total], ['Applying now', applying], ['Interviews', counts[1]!.value], ['Accepted', counts[0]!.value], ['Rejected', counts[2]!.value], ['No answer yet', counts[3]!.value], ['Response rate', total ? `${Math.round((answered / total) * 100)}%` : '—'], ['Rejection rate', total ? `${Math.round((rejected / total) * 100)}%` : '—']].map(([label, value]) => (
                <div key={label} className="rounded-lg glass p-4"><div className="text-xs text-muted-foreground">{label}</div><div className="mt-1 text-3xl font-semibold tabular-nums">{value}</div></div>
              ))}
            </div>
            <div className="tracker-viz flex items-center gap-4 rounded-lg glass p-4">
              <div className="h-40 w-40 shrink-0" role="img" aria-label={`Outcomes: ${counts.map((c) => `${c.name} ${c.value}`).join(', ')}`}>
                <ResponsiveContainer>
                  <PieChart>
                    <Pie data={counts.filter((c) => c.value)} dataKey="value" nameKey="name" innerRadius="58%" outerRadius="100%" paddingAngle={0} stroke="var(--background, #fff)" strokeWidth={2} isAnimationActive={false}>
                      {counts.filter((c) => c.value).map((c) => <Cell key={c.name} fill={`var(${c.v})`} />)}
                    </Pie>
                    <Tooltip formatter={(v: number, n: string) => [`${v} (${Math.round((v / Math.max(1, total)) * 100)}%)`, n]} />
                  </PieChart>
                </ResponsiveContainer>
              </div>
              <ul className="space-y-1.5 text-sm">
                {counts.map((c) => (
                  <li key={c.name} className="flex items-center gap-2"><span aria-hidden className="h-2.5 w-2.5 rounded-sm" style={{ background: `var(${c.v})` }} /><span className="text-muted-foreground">{c.name}</span><span className="ml-auto pl-3 font-medium tabular-nums">{c.value}</span></li>
                ))}
              </ul>
            </div>
          </section>

          {mail && <ApplicationEmails data={mail} apps={rows} onChanged={load} />}

          <div className="mt-6 flex flex-wrap gap-2">
            <label className="flex min-w-[220px] flex-1 items-center gap-2 rounded-lg glass px-3"><Search className="h-4 w-4 text-muted-foreground" /><input aria-label="Search applications" value={q} onChange={(e) => setQ(e.target.value)} placeholder={tx("Search company, position, location…")} className="h-10 flex-1 bg-transparent text-sm outline-none" /></label>
            <select aria-label="Filter by status" value={status} onChange={(e) => setStatus(e.target.value)} className="h-10 rounded-lg glass px-3 text-sm"><option value="">All statuses</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
            <select aria-label="Filter by location" value={place} onChange={(e) => setPlace(e.target.value)} className="h-10 rounded-lg glass px-3 text-sm"><option value="">All locations</option>{places.map(([k, label, n]) => <option key={k} value={k}>{label} ({n})</option>)}</select>
            <Button onClick={() => (isEdu ? setAdding(!adding) : void add())} {...(isEdu ? { 'aria-expanded': adding } : {})} className="flex items-center gap-2 rounded-lg bg-primary px-4 text-sm font-medium text-primary-foreground"><Plus className="h-4 w-4" />Add</Button>
          </div>
          {adding && (
            <div className="mt-2 flex flex-wrap items-center gap-2 rounded-lg glass p-3 text-sm">
              <CoursePick label="Choose a course from your shortlist…" courses={courses.filter((c) => !rows.some((r) => r.shortlist_id === c.id))} disabled={joining} onPick={(course) => void join({ application: null, course })} className="h-10 min-w-0 max-w-full flex-1 rounded-lg border bg-background px-3" />
              {joining && <Loader2 className="h-4 w-4 animate-spin text-muted-foreground" />}
              <Button disabled={joining} onClick={add} className="h-10 rounded-lg border px-3">It is not on my shortlist</Button>
              <p className="w-full text-xs text-muted-foreground">Brings in the university, course, location, deadline, fees, results date and course page where they are known.</p>
            </div>
          )}
          {isEdu && rows.length > 0 && (() => {
            const off = rows.filter((r) => !onList(r) && r.shortlist_id !== UNLINKED).length;
            return <p className="mt-2 text-xs text-muted-foreground">{off ? `${off} of ${rows.length} ${rows.length === 1 ? 'application is' : 'applications are'} not matched to a shortlisted course. Choose the course under its name, or add it to your shortlist.` : 'Every application is matched to your shortlist.'} The course, university, location, deadline and status show the same in both places.</p>;
          })()}
          {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
          <div className="mt-3 overflow-x-auto rounded-lg glass">
            <table className="w-full text-left text-sm">
              <thead className="text-xs text-muted-foreground"><tr>{[...(isEdu ? ['University or provider', 'Course or grant', MOTIVATION] : ['Company', 'Position']), 'Location', 'Date applied', isEdu ? 'Deadline' : 'Closing date', 'Status', isEdu ? 'Fees or funding' : 'Salary Range', 'Link(s)', isEdu ? 'Results date' : 'Interview Date', ''].map((h) => <th key={h} className="px-2 py-2 font-medium">{h}</th>)}</tr></thead>
              <tbody>
                {shown.map((r) => (
                  <tr key={`${r.id} ${r.shortlist_id ?? ''}`} className="border-t border-border/50 align-top">
                    {/* Widths are set on the cells: styles.css gives every input min-width 0, so theirs has no effect. */}
                    <td className="min-w-36 px-1"><input aria-label="Company" title={r.Company} defaultValue={r.Company} onBlur={(e) => e.target.value !== r.Company && save(r.id, { Company: e.target.value })} className={`${cell} font-medium`} /></td>
                    <td className="min-w-64 px-1"><input aria-label="Position" title={r.Position ?? ''} defaultValue={r.Position ?? ''} onBlur={(e) => e.target.value !== (r.Position ?? '') && save(r.id, { Position: e.target.value || null })} className={cell} />
                      {isEdu && (onList(r)
                        ? <div className="flex items-center gap-2 px-1.5 pb-1 text-[11px] text-muted-foreground"><Link to="/shortlist" search={{ course: r.shortlist_id! }} className="underline hover:text-foreground">On your shortlist</Link><Button onClick={() => save(r.id, { shortlist_id: UNLINKED })} title="Stop keeping this row the same as the shortlisted course" className="hover:text-foreground">Unlink</Button></div>
                        : <div className="flex items-center gap-1.5 px-1.5 pb-1 text-[11px]"><CoursePick label="Choose from shortlist…" courses={courses} disabled={joining} onPick={(course) => void join({ application: r.id, course })} className="w-32 rounded border border-border bg-transparent py-0.5 text-muted-foreground" /><Button disabled={joining} onClick={() => void join({ application: r.id })} className="shrink-0 rounded border border-border px-1.5 py-0.5 text-muted-foreground hover:text-foreground">Add to shortlist</Button></div>)}
                    </td>
                    {isEdu && <td className="px-1"><LetterCell app={r} letters={letters} onPick={(letter_id) => save(r.id, { letter_id })} className={cell} /></td>}
                    <td className="min-w-28 px-1"><input aria-label="Location" defaultValue={r.Location} onBlur={(e) => e.target.value !== r.Location && save(r.id, { Location: e.target.value })} className={cell} /></td>
                    <td className="px-1"><input aria-label="Date" type="date" defaultValue={r.date?.slice(0, 10) ?? ''} onChange={(e) => save(r.id, { date: e.target.value || null })} className={cell} /></td>
                    <td className="px-1"><input aria-label="Closing date" type="date" defaultValue={r['Closing Date']?.slice(0, 10) ?? ''} onChange={(e) => save(r.id, { 'Closing Date': e.target.value || null })} className={cell} /></td>
                    <td className="px-1"><select aria-label="Status" value={r.Status ?? ''} onChange={(e) => save(r.id, { Status: e.target.value || null })} className={cell}><option value="">—</option>{STATUSES.map((s) => <option key={s}>{s}</option>)}</select>{dueText(r) && <div title={`Counts as Rejected (unanswered) ${LIMIT.received} days after the email saying it was received, or ${LIMIT.applied} days after applying when there is no such email`} className="px-1.5 pb-1 text-[11px] text-muted-foreground">{dueText(r)}</div>}</td>
                    <td className="min-w-28 px-1"><input aria-label="Salary range" defaultValue={r['Salary Range']} onBlur={(e) => e.target.value !== r['Salary Range'] && save(r.id, { 'Salary Range': e.target.value })} className={cell} /></td>
                    <td className="px-1"><LinksCell value={r['Link(s)'] ?? ''} onSave={(v) => save(r.id, { 'Link(s)': v })} className={cell} /></td>
                    <td className="px-1">{isEdu || r.Status === 'Interviewing' ? <input aria-label={isEdu ? 'Results date' : 'Interview date'} type="date" defaultValue={r['Interview Date']?.slice(0, 10) ?? ''} onChange={(e) => save(r.id, { 'Interview Date': e.target.value || null })} className={cell} /> : null}</td>
                    <td className="px-1 py-1"><Button aria-label={`Delete ${r.Company}`} onClick={() => remove(r)} className="rounded p-1.5 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button></td>
                  </tr>
                ))}
              </tbody>
            </table>
            {!shown.length && <p className="p-4 text-sm text-muted-foreground">No applications match.</p>}
          </div>
        </>
      )}
    </Shell>
  );
}
