// Find courses (education version): say it in your own words, a small model turns that into search words, and Study in
// Europe's results show here as cards. See src/lib/course-search.ts.
import { useEffect, useRef, useState } from 'react';
import { Link } from '@tanstack/react-router';
import { useServerFn } from '@tanstack/react-start';
import { ExternalLink, Loader2, Search, Star } from 'lucide-react';
import { Button } from '@/components/Button';
import { cheapestFirst, feeText, searchUrl, searchWords, type Basis, type CourseQuery } from '@/lib/course-search';
import { lastResearch, planCourseSearch, readCoursePage, runCourseSearch, shortlistFound } from '@/lib/course-search.functions';

export const FEES: [string, string][] = [['', 'Any fee'], ['0', 'Free tuition'], ['2000', 'Up to €2,000 a year'], ['5000', 'Up to €5,000 a year'], ['10000', 'Up to €10,000 a year'], ['15000', 'Up to €15,000 a year'], ['25000', 'Up to €25,000 a year']];
export const RANKS: [string, string][] = [['', 'Any QS rank'], ['50', 'QS top 50'], ['100', 'QS top 100'], ['200', 'QS top 200'], ['300', 'QS top 300'], ['500', 'QS top 500'], ['1000', 'QS top 1000']];
export const numOrNull = (v: string) => (v === '' ? null : Number(v));

type Shown = Extract<Awaited<ReturnType<typeof runCourseSearch>>, { ok: true }>['courses'][number];
const day = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short', year: 'numeric' });

export function CourseSearch({ onSaved }: { onSaved: () => void }) {
  const plan = useServerFn(planCourseSearch), run = useServerFn(runCourseSearch);
  const [text, setText] = useState('');
  const [searches, setSearches] = useState<CourseQuery[]>([]);
  const [basis, setBasis] = useState<Basis>('unknown');
  const [cheap, setCheap] = useState(false);
  const [at, setAt] = useState(0);
  const [got, setGot] = useState<Record<string, { total: number; page: number; courses: Shown[] }>>({}); // per search, so switching back is instant
  const [busy, setBusy] = useState(false);
  const [note, setNote] = useState('');
  const [error, setError] = useState('');
  const asked = useRef(0); // only the latest request may change what is shown
  const keyOf = (s: CourseQuery, b: Basis) => JSON.stringify([s, b]);

  async function load(s: CourseQuery, b: Basis, page: number) {
    const mine = ++asked.current;
    setBusy(true); setError('');
    const r = await run({ data: { ...s, basis: b, page } }).catch((e: Error) => ({ ok: false as const, error: e.message }));
    if (mine !== asked.current) return;
    setBusy(false);
    if (!r.ok) { setError(r.error); return; }
    setGot((g) => ({ ...g, [keyOf(s, b)]: { total: r.total, page, courses: page === 1 ? r.courses : [...(g[keyOf(s, b)]?.courses ?? []), ...r.courses] } }));
  }
  async function search(e: React.FormEvent) {
    e.preventDefault();
    const mine = ++asked.current;
    setBusy(true); setNote(''); setError('');
    const r = await plan({ data: { text } }).catch(() => null);
    if (mine !== asked.current) return;
    const ok = r?.ok && r.searches.length > 0;
    if (!ok) setNote('Searched for your exact words, because they could not be turned into search words just now.');
    const list = ok ? r.searches : [{ q: searchWords(text), fee: 'any' as const }], b = ok ? r.basis : 'unknown';
    setSearches(list); setBasis(b); setCheap(!!ok && r.cheap); setAt(0); setGot({});
    await load(list[0]!, b, 1);
  }
  function pick(i: number) {
    const s = searches[i]!;
    setAt(i);
    if (got[keyOf(s, basis)]) { asked.current++; setBusy(false); setError(''); } else void load(s, basis, 1);
  }

  const now = searches[at], res = now && got[keyOf(now, basis)];
  return (
    <section aria-label="Find courses" className="mt-6 rounded-lg glass p-4 text-sm">
      <h2 className="text-lg font-semibold">Find courses</h2>
      <form onSubmit={search} className="mt-2 flex flex-wrap gap-2">
        <input required minLength={2} maxLength={500} aria-label="What you want to study" value={text} onChange={(e) => setText(e.target.value)} placeholder="Say it in your own words, for example: free master's in timber structures in Sweden or Finland" className="h-10 w-full min-w-0 flex-1 basis-72 rounded-lg border bg-background/70 px-3 outline-none" />
        <Button type="submit" disabled={busy} className="flex h-10 items-center gap-2 rounded-lg bg-primary px-4 font-medium text-primary-foreground disabled:opacity-50">{busy ? <Loader2 className="h-4 w-4 animate-spin" /> : <Search className="h-4 w-4" />}Search</Button>
      </form>
      <p className="mt-2 text-xs text-muted-foreground">Results come from <a href="https://www.studyineurope.eu/" target="_blank" rel="noreferrer" className="underline">Study in Europe</a>, which covers Europe only. Only the search words are sent to them.</p>
      {note && <p role="status" className="mt-2 text-xs">{note}</p>}
      {now && (
        <div className="mt-3 flex flex-wrap items-center gap-2">
          {searches.map((s, i) => <Button key={keyOf(s, basis)} aria-pressed={i === at} onClick={() => pick(i)} className={`rounded-full border px-3 py-1 text-xs ${i === at ? 'bg-primary text-primary-foreground' : 'bg-background/70'}`}>{s.q}{s.fee === 'free' && ' · free'}</Button>)}
          <a href={searchUrl(now, basis)} target="_blank" rel="noreferrer" className="ml-auto flex items-center gap-1 text-xs text-muted-foreground hover:text-foreground"><ExternalLink className="h-3.5 w-3.5" />Open there</a>
        </div>
      )}
      {error && <p role="alert" className="mt-3 text-destructive">{error}</p>}
      {busy && now && !res && <p role="status" className="mt-3 flex items-center gap-2 text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Searching…</p>}
      {res && (
        <>
          <div className="mt-3 flex flex-wrap items-center gap-4 text-xs"><p role="status" className="text-muted-foreground">{res.total ? `${res.total} ${res.total === 1 ? 'course' : 'courses'}` : 'No courses found. Try wider words, or another country.'}</p>
            {res.courses.length > 1 && <label className="flex items-center gap-2"><input type="checkbox" checked={cheap} onChange={(e) => setCheap(e.target.checked)} />Cheapest first</label>}</div>
          <ul className="mt-2 grid gap-3 lg:grid-cols-2">{(cheap ? cheapestFirst(res.courses, basis) : res.courses).map((c) => <Result key={c.id} c={c} basis={basis} onSaved={onSaved} />)}</ul>
          {res.page * 20 < res.total && <Button disabled={busy} onClick={() => void load(now!, basis, res.page + 1)} className="mx-auto mt-3 flex items-center gap-2 rounded-lg border px-4 py-2 disabled:opacity-50">{busy && <Loader2 className="h-4 w-4 animate-spin" />}Show more</Button>}
        </>
      )}
      <PastResearch />
    </section>
  );
}

/** One result. Shortlisting saves it at once, then the deadline is read from the university's own page. */
function Result({ c, basis, onSaved }: { c: Shown; basis: Basis; onSaved: () => void }) {
  const add = useServerFn(shortlistFound), read = useServerFn(readCoursePage);
  const [state, setState] = useState<'' | 'saving' | 'reading' | 'done'>(c.listed ? 'done' : '');
  const [own, setOwn] = useState<{ url: string; deadline: string; note: string } | null>(null);
  const [number, setNumber] = useState('');
  const [error, setError] = useState('');
  async function save() {
    setState('saving'); setError('');
    const r = await add({ data: { id: c.id, basis } }).catch((e: Error) => ({ ok: false as const, error: e.message }));
    if (!r.ok) { setState(''); setError(r.error); return; }
    onSaved();
    setNumber(r.number);
    if (r.own) { setOwn(r.own); setState('done'); } else await look(r.number);
  }
  async function look(n: string) {
    setState('reading'); setOwn(null); setError('');
    const x = await read({ data: { number: n, basis } }).catch((e: Error) => ({ ok: false as const, error: e.message }));
    setState('done');
    if (!x.ok) { setError(`Shortlisted, but the university's page could not be read: ${x.error}`); return; }
    setOwn(x); onSaved();
  }
  const on = state === 'reading' || state === 'done';
  return (
    <li className="flex flex-col rounded-lg border bg-background/70 p-3">
      <div className="flex items-start gap-3">
        <div className="min-w-0 flex-1"><h3 className="font-semibold leading-snug">{c.name}</h3><p className="text-xs text-muted-foreground">{[c.provider, [c.town, c.countryName].filter(Boolean).join(', ')].filter(Boolean).join(' · ')}</p></div>
        {on ? <Link to="/shortlist" className="flex shrink-0 items-center gap-1 rounded-md bg-primary px-3 py-1.5 text-xs text-primary-foreground"><Star className="h-3.5 w-3.5 fill-current" />Shortlisted</Link>
          : <Button disabled={state === 'saving'} onClick={() => void save()} className="flex shrink-0 items-center gap-1 rounded-md border px-3 py-1.5 text-xs disabled:opacity-50">{state === 'saving' ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Star className="h-3.5 w-3.5" />}Shortlist</Button>}
      </div>
      <p className="mt-2 text-xs"><span className="font-medium">{feeText(c, basis) || 'Fee not given'}</span><span className="text-muted-foreground">{[c.level, c.years, c.ects && `${c.ects} ECTS`, c.language].filter(Boolean).map((x) => ` · ${x}`).join('')}</span></p>
      {c.about && <p className="mt-2 text-xs leading-relaxed">{c.about}</p>}
      {c.entry && <details className="mt-2 text-xs"><summary className="cursor-pointer font-medium">Entry requirements</summary><p className="mt-1 leading-relaxed text-muted-foreground">{c.entry}</p></details>}
      {c.url && <a href={c.url} target="_blank" rel="noreferrer" className="mt-2 self-start text-xs text-muted-foreground underline hover:text-foreground">More on Study in Europe</a>}
      {error && <p role="alert" className="mt-2 text-xs text-destructive">{error}</p>}
      {state === 'reading' && <p role="status" className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />Saved. Reading the university's own page for the deadline, about half a minute.</p>}
      {own && <p role="status" className="mt-2 text-xs">{own.deadline ? <span className="font-medium">Apply by {day(own.deadline)}</span> : 'No exact deadline found'}{own.note && ` · ${own.note}`}{own.url ? <> · <a href={own.url} target="_blank" rel="noreferrer" className="underline">course page</a></> : '. Check the university\'s page.'}</p>}
      {state === 'done' && number && (error || (own && !own.deadline)) && <Button onClick={() => void look(number)} className="mt-2 self-start text-xs underline">Look again</Button>}
    </li>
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
