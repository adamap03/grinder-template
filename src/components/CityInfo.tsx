// One city's facts (education version), on a course's own panel in Shortlist and in the Compare places columns.
import { useCallback, useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { Link } from '@tanstack/react-router';
import { Loader2, Search } from 'lucide-react';
import { Button } from '@/components/Button';
import { cityGuide } from '@/lib/city-research.functions';
import { range, SECTIONS, twoYears, yearOfTrips, type About, type City, type Fact, type SectionKey } from '@/lib/cities.ts';
import { countryName } from '@/lib/places.ts';

type Ask = { about?: Partial<About>; start?: string[]; count?: string[] };
export type Guide = Extract<Awaited<ReturnType<typeof cityGuide>>, { ok: true }>;
export type CityRow = Guide['cities'][number];
export const cityName = (c: { town: string; country: string }) => [c.town, countryName(c.country)].filter(Boolean).join(', ');

/** Loads the cities, follows a running research, and passes on what to save or start. */
export function useCityGuide(on = true) {
  const call = useServerFn(cityGuide);
  const [guide, setGuide] = useState<Guide | null>(null);
  const [error, setError] = useState('');
  // Answers can overtake each other: an older one never replaces a newer one (it would hide a run that just started).
  const asked = useRef(0), shown = useRef(0);
  const ask = useCallback(async (data: Ask = {}) => {
    const n = ++asked.current;
    const r = await call({ data }).catch((e: Error) => ({ ok: false as const, error: e.message }));
    if (n < shown.current) return r.ok;
    shown.current = n;
    if (r.ok) { setGuide(r); setError(''); } else setError(r.error);
    return r.ok;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  useEffect(() => { if (on) void ask(); }, [on, ask]);
  const running = !!guide?.run.running, counting = !!guide?.counting.running;
  useEffect(() => {
    if (!running && !counting) return;
    const t = setInterval(() => void ask(), 5000);
    return () => clearInterval(t);
  }, [running, counting, ask]);
  return { guide, error, ask, running };
}

const MARK = { read: '', estimate: 'Estimate', unsure: 'Check this' } as const;
export function FactText({ fact }: { fact: Fact | undefined }) {
  if (!fact?.text) return <span className="text-muted-foreground">Not found</span>;
  return (
    <>
      {fact.text}
      {(MARK[fact.how] || fact.source) && (
        <span className="mt-1 flex flex-wrap items-center gap-x-2 text-xs text-muted-foreground">
          {MARK[fact.how] && <span className={`rounded-full px-2 py-0.5 ${fact.how === 'unsure' ? 'bg-amber-500/15 font-medium text-amber-800 dark:text-amber-300' : 'bg-muted'}`}>{MARK[fact.how]}</span>}
          {/^https?:\/\//.test(fact.source) && <a href={fact.source} target="_blank" rel="noreferrer" className="underline">{new URL(fact.source).hostname.replace(/^www\./, '')}</a>}
        </span>
      )}
    </>
  );
}

/** The figures shown above the facts of a tab, worked out from the city's numbers. */
export function figures(section: SectionKey, d: City): [string, string][] {
  const n = d.numbers, year = yearOfTrips(n), two = twoYears(n);
  // Worked-out figures are rounded, so an estimate does not look exact.
  const about = (x: number | null, to = 10) => (x == null ? null : Math.round(x / to) * to);
  const all: [string, string][] = section === 'life' ? [['Room, a month', range(n.rent_low, n.rent_high)], ['Living, a month', range(n.budget_low, n.budget_high)], ['Two years with trips home', two ? range(about(two[0], 100), about(two[1], 100)) : '']]
    : section === 'travel' ? [['Hours to campus', n.trip_hours == null ? '' : `${n.trip_hours}`], ['Return trip', range(about(n.trip), null)], ['At Christmas', range(about(n.christmas), null)], ['Four trips a year', range(about(year, 50), null)]] : [];
  return all;
}

export function CitySection({ city, section }: { city: City; section: SectionKey }) {
  const nums = figures(section, city).filter(([, v]) => v);
  return (
    <>
      {nums.length > 0 && <dl className="mt-3 grid grid-cols-2 gap-3 sm:grid-cols-4">{nums.map(([l, v]) => <div key={l} className="rounded-lg border bg-background p-3"><dt className="text-xs text-muted-foreground">{l}</dt><dd className="font-semibold">{v}</dd></div>)}</dl>}
      <dl className="mt-4 space-y-4 text-sm">{SECTIONS[section].rows.map(([k, label]) => <div key={k}><dt className="font-medium">{label}</dt><dd className="mt-0.5"><FactText fact={city[section][k]} /></dd></div>)}</dl>
    </>
  );
}

/** A tab of the course panel in Shortlist. */
export function CityPanel({ course, section }: { course: string; section: SectionKey }) {
  const { guide, error, ask, running } = useCityGuide();
  const [busy, setBusy] = useState(false);
  const row = guide?.cities.find((c) => c.courses.some((x) => x.id === course));
  const notes = row?.data?.courses[course];
  const start = async () => { setBusy(true); await ask({ start: [row!.id] }); setBusy(false); };
  const problem = error || (!running && guide?.run.errors.join(' · '));
  return (
    <div className="mx-auto max-w-2xl p-6">
      {!guide && !error && <p role="status" className="flex items-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading</p>}
      {guide && !row && <p className="text-sm text-muted-foreground">Cities are looked up for master's degrees and PhDs with a location. Add the town under Details if it is missing.</p>}
      {row && (
        <>
          <h2 className="font-display text-3xl">{cityName(row)}</h2>
          {row.data ? (
            <>
              <CitySection city={row.data} section={section} />
              {section === 'careers' && notes && (notes.why || notes.next || notes.warning) && (
                <section className="mt-6 border-t pt-4 text-sm">
                  <h3 className="font-medium">This course and you</h3>
                  {notes.warning && <p className="mt-1 font-medium text-amber-800 dark:text-amber-300">{notes.warning}</p>}
                  {notes.why && <p className="mt-1">{notes.why}</p>}
                  {notes.next && <p className="mt-1"><span className="font-medium">Next:</span> {notes.next}</p>}
                </section>
              )}
            </>
          ) : <p className="mt-3 text-sm text-muted-foreground">Nothing has been looked up for this city yet.</p>}
          <div className="mt-6 flex flex-wrap items-center gap-3 border-t pt-4 text-xs text-muted-foreground">
            <Button onClick={() => void start()} disabled={busy || running} className="flex items-center gap-2 rounded-md border px-3 py-1.5 disabled:opacity-60">{busy || running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Search className="h-3.5 w-3.5" />}{running ? guide!.run.step || 'Researching' : row.data ? 'Look it up again' : 'Research this city'}</Button>
            <Link to="/compare" className="underline">Compare places</Link>
            {row.checked_at && <span>Looked up {new Date(row.checked_at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })}</span>}
          </div>
        </>
      )}
      {problem && <p role="alert" className="mt-3 text-sm text-destructive">{problem}</p>}
    </div>
  );
}
