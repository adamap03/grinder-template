// Find courses (education version): say it in your own words, a small model turns that into search words, and Study in
// Europe's own results open here. See src/lib/course-search.ts for why their page is shown and not read by our server.
import { useEffect, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { ExternalLink, Loader2, Plus, Search } from 'lucide-react';
import { Button } from '@/components/Button';
import { FEE_LABEL, searchUrl, searchWords, type Basis, type CourseQuery } from '@/lib/course-search';
import { lastResearch, planCourseSearch, saveFoundCourse } from '@/lib/course-search.functions';

export const FEES: [string, string][] = [['', 'Any fee'], ['0', 'Free tuition'], ['2000', 'Up to €2,000 a year'], ['5000', 'Up to €5,000 a year'], ['10000', 'Up to €10,000 a year'], ['15000', 'Up to €15,000 a year'], ['25000', 'Up to €25,000 a year']];
export const RANKS: [string, string][] = [['', 'Any QS rank'], ['50', 'QS top 50'], ['100', 'QS top 100'], ['200', 'QS top 200'], ['300', 'QS top 300'], ['500', 'QS top 500'], ['1000', 'QS top 1000']];
export const numOrNull = (v: string) => (v === '' ? null : Number(v));

type Saved = Extract<Awaited<ReturnType<typeof saveFoundCourse>>, { ok: true }>['courses'];

export function CourseSearch({ onSaved }: { onSaved: () => void }) {
  const plan = useServerFn(planCourseSearch), save = useServerFn(saveFoundCourse);
  const [text, setText] = useState('');
  const [found, setFound] = useState<{ searches: CourseQuery[]; basis: Basis } | null>(null);
  const [at, setAt] = useState(0);
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [pasted, setPasted] = useState('');
  const [saving, setSaving] = useState(false);
  const [saved, setSaved] = useState<Saved>([]);
  const [error, setError] = useState('');

  async function search(e: React.FormEvent) {
    e.preventDefault(); setBusy(true); setNote('');
    const r = await plan({ data: { text } }).catch(() => null);
    const ok = r?.ok && r.searches.length > 0;
    if (!ok) setNote('Searched for your exact words, because they could not be turned into search words just now.');
    setFound(ok ? { searches: r.searches, basis: r.basis } : { searches: [{ q: searchWords(text), fee: 'any' }], basis: 'unknown' });
    setAt(0); setBusy(false);
  }
  async function add(e: React.FormEvent) {
    e.preventDefault(); setSaving(true); setError(''); setSaved([]);
    const r = await save({ data: { text: pasted } }).catch((x: Error) => ({ ok: false as const, error: x.message }));
    setSaving(false);
    if (!r.ok) { setError(r.error); return; }
    if (!r.courses.length) { setError('No course found in that text. Include the course name and the university.'); return; }
    setSaved(r.courses); setPasted(''); onSaved();
  }

  const now = found?.searches[at], url = found && now ? searchUrl(now, found.basis) : '';
  return (
    <section aria-label="Find courses" className="mt-6 rounded-lg glass p-4 text-sm">
      <h2 className="text-lg font-semibold">Find courses</h2>
      <form onSubmit={search} className="mt-2 flex flex-wrap gap-2">
        <input required minLength={2} maxLength={500} aria-label="What you want to study" value={text} onChange={(e) => setText(e.target.value)} placeholder="Say it in your own words, for example: free master's in timber structures in Sweden or Finland" className="h-10 w-full min-w-0 flex-1 basis-72 rounded-lg border bg-background/70 px-3 outline-none" />
        <Button type="submit" disabled={busy} className="flex h-10 items-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}Search</Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">Searches Study in Europe, which covers Europe only. Your words are turned into search words first; nothing about you is sent.</p>
      {note && <p role="status" className="mt-2 text-xs">{note}</p>}
      {found && now && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-2">
            {found.searches.map((s, i) => <Button key={`${s.q} ${s.fee}`} aria-pressed={i === at} onClick={() => setAt(i)} className={`rounded-full border px-3 py-1 text-xs ${i === at ? 'bg-primary text-primary-foreground' : 'bg-background/70'}`}>{s.q}{FEE_LABEL[s.fee] && ` · ${FEE_LABEL[s.fee]}`}</Button>)}
            <a href={url} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ExternalLink className="h-3.5 w-3.5" />Open in a new tab</a>
          </div>
          <iframe key={url} src={url} title={`Study in Europe results for ${now.q}`} referrerPolicy="no-referrer" sandbox="allow-scripts allow-same-origin allow-forms allow-popups allow-popups-to-escape-sandbox" className="mt-3 h-[75vh] w-full rounded-lg border bg-white" />
          <form onSubmit={add} className="mt-3 space-y-2">
            <label className="block font-medium">Found one you like?
              <textarea required minLength={5} maxLength={12000} rows={3} value={pasted} onChange={(e) => setPasted(e.target.value)} placeholder="Right-click the course name in the results, choose Copy link and paste it here. Or type the course and the university." className="mt-1 w-full rounded-md border bg-background/70 px-3 py-2 font-normal outline-none" /></label>
            <Button type="submit" disabled={saving} className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 font-medium text-primary-foreground disabled:opacity-50">{saving ? <Loader2 className="h-4 w-4 animate-spin" /> : <Plus className="h-4 w-4" />}Add to shortlist</Button>
            <p role="status" className="text-xs text-muted-foreground">{saving ? 'Reading the university\'s own page. This takes up to a minute.' : 'Fee, length and deadline are read from the university\'s own page.'}</p>
          </form>
          {error && <p role="alert" className="mt-2 text-destructive">{error}</p>}
          {saved.length > 0 && <ul role="status" className="mt-2 space-y-1">{saved.map((c) => <li key={`${c.provider} ${c.name}`}>{c.already ? 'Already on your shortlist' : 'Added'}: <span className="font-medium">{c.name}</span>, {[c.provider, c.town, c.tuition, c.deadline && `apply by ${new Date(`${c.deadline}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' })}`].filter(Boolean).join(' · ')}{c.url ? <> · <a href={c.url} target="_blank" rel="noreferrer" className="underline">course page</a></> : <span className="text-muted-foreground"> · its own page was not found, so check the fee and deadline yourself</span>}</li>)}<li><Link to="/shortlist" className="underline">Open Shortlist</Link></li></ul>}
        </>
      )}
      <PastResearch />
    </section>
  );
}

function PastResearch() {
  const load = useServerFn(lastResearch);
  const [last, setLast] = useState<Awaited<ReturnType<typeof lastResearch>>>(null);
  useEffect(() => { void load().then(setLast).catch(() => {}); /* eslint-disable-next-line react-hooks/exhaustive-deps */ }, []);
  if (!last) return null;
  const o = last.overview;
  return (
    <details className="mt-3 border-t border-border/50 pt-3">
      <summary className="cursor-pointer font-medium">Overview of your AI research, {new Date(last.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</summary>
      <div className="mt-2 space-y-3">
        <p className="text-xs text-muted-foreground">{last.subject}</p>
        <p>{o.summary}</p>
        <ul className="space-y-2">{o.countries.map((c) => <li key={c.code}><span className="font-medium">{c.name}</span> <span className="text-xs text-muted-foreground">{c.found} found</span><br />{c.why} <span className="text-muted-foreground">{c.fees}</span></li>)}</ul>
        {o.ideas.length > 0 && <div><h3 className="font-medium">Ideas to consider</h3><ul className="mt-1 list-disc space-y-1 pl-5">{o.ideas.map((x) => <li key={x}>{x}</li>)}</ul></div>}
        {o.watch_out.length > 0 && <div><h3 className="font-medium">Check before applying</h3><ul className="mt-1 list-disc space-y-1 pl-5">{o.watch_out.map((x) => <li key={x}>{x}</li>)}</ul></div>}
      </div>
    </details>
  );
}
