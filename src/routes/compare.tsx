import { isEdu } from '@/lib/variant.ts';
import { createFileRoute, Link, redirect } from '@tanstack/react-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { z } from 'zod';
import { Loader2, Search } from 'lucide-react';
import { Shell } from '@/components/Shell';
import { Button } from '@/components/Button';
import { cityName, FactText, figures, useCityGuide, type Guide } from '@/components/CityInfo';
import { CityScores, type CitySettings } from '@/components/CityScore';
import { cityResult, type CityResult } from '@/lib/city-score.ts';
import { CRITERIA, CRITERION_KEYS, DEFAULT_WEIGHTS, scoreOf, SECTION_KEYS, SECTIONS, type SectionKey, type Weights } from '@/lib/cities.ts';
import { supabase } from '@/integrations/supabase/client';
import { pageHead } from '@/lib/seo';

// Compare places (education version only): shortlisted courses ranked by what matters to you, and their cities side by
// side. Facts come from city research (src/lib/city-research.server.ts).
export const Route = createFileRoute('/compare')({
  validateSearch: (s) => z.object({ tab: z.enum(['city', 'life', 'careers', 'travel']).optional().catch(undefined) }).parse(s),
  beforeLoad: () => { if (!isEdu) throw redirect({ to: '/' }); },
  head: () => pageHead({ title: 'Compare places — Grinder', description: 'Quality of life, careers and travel for the places on your shortlist.', path: '/compare' }),
  component: ComparePage,
});

const MOST = 4; // columns shown until you choose others
type Ask = ReturnType<typeof useCityGuide>['ask'];

function ComparePage() {
  const { tab } = Route.useSearch();
  const [signedIn, setSignedIn] = useState<boolean | null>(null);
  useEffect(() => { void supabase.auth.getSession().then(({ data }) => setSignedIn(!!data.session)); }, []);
  const { guide, error, ask, running } = useCityGuide(!!signedIn);
  const [weights, setWeights] = useState<Weights | null>(null);
  const w = weights ?? guide?.about.weights ?? DEFAULT_WEIGHTS;
  const ranked = useMemo(() => (guide?.cities ?? []).flatMap((city) => city.courses.map((course) => ({ city, course, notes: city.data?.courses[course.id], ...scoreOf(city.data ?? undefined, course.id, w) }))).sort((a, b) => (b.total ?? -1) - (a.total ?? -1) || a.course.name.localeCompare(b.course.name)), [guide, w]);
  const [changed, setSettings] = useState<CitySettings | null>(null);
  const settings = changed ?? guide?.about;
  const results = useMemo(() => new Map<string, CityResult>(settings ? (guide?.cities ?? []).filter((c) => c.data).map((c) => [c.id, cityResult(c.data!.numbers, c.counted, settings.city_weights, settings.stress)]) : []), [guide, settings]);
  const order = [...new Set(ranked.filter((r) => r.city.data).map((r) => r.city.id))];
  return (
    <Shell>
      <section className="pt-4">
        <h1 className="font-display text-5xl sm:text-6xl">Compare places</h1>
        <p className="mt-2 max-w-3xl text-muted-foreground">Life, work and travel in the city of each degree on your <Link to="/shortlist" className="underline">shortlist</Link>, and how the courses rank by what matters to you.</p>
      </section>
      {signedIn === false && <p className="mt-8"><Link to="/resume" className="underline">Sign in to compare your shortlisted places</Link></p>}
      {error && <p role="alert" className="mt-4 text-sm text-destructive">{error}</p>}
      {signedIn && !guide && !error && <p role="status" className="mt-10 flex items-center justify-center gap-2 text-sm text-muted-foreground"><Loader2 className="h-4 w-4 animate-spin" />Loading from Notion. The first time after a restart can take a minute.</p>}
      {guide && (
        <>
          <div className="mt-6 grid items-start gap-3 lg:grid-cols-2">
            <AboutYou guide={guide} ask={ask} />
            <Research guide={guide} ask={ask} running={running} />
          </div>
          <nav aria-label="Compare" className="mt-6 flex flex-wrap gap-2">
            {([undefined, 'city', ...SECTION_KEYS] as const).map((k) => <Link key={k ?? 'overview'} to="/compare" search={k ? { tab: k } : {}} aria-current={tab === k ? 'page' : undefined} className={`rounded-full px-4 py-1.5 text-sm ${tab === k ? 'bg-primary text-primary-foreground' : 'glass hover:bg-glass-strong'}`}>{k === 'city' ? 'City score' : k ? SECTIONS[k].label : 'Overview'}</Link>)}
          </nav>
          {!guide.cities.length ? <p className="mt-6 rounded-lg glass p-5 text-sm">No master's degrees or PhDs with a town on your shortlist yet. Add some from <Link to="/" className="underline">Discover</Link>.</p>
            : tab === 'city' ? <CityScores guide={guide} ask={ask} results={results} order={order} settings={{ city_weights: settings!.city_weights, stress: settings!.stress, test: settings!.test }} onSettings={setSettings} />
            : tab ? <SideBySide guide={guide} ask={ask} section={tab} ranked={ranked} /> : <Overview results={results} test={!!settings?.test} ranked={ranked} weights={w} onWeights={setWeights} ask={ask} />}
        </>
      )}
    </Shell>
  );
}

function AboutYou({ guide, ask }: { guide: Guide; ask: Ask }) {
  const [form, setForm] = useState({ citizenship: guide.about.citizenship, home: guide.about.home });
  const [state, setState] = useState<'' | 'saving' | 'saved'>('');
  const field = 'mt-1 w-full rounded-md border bg-background/70 px-2 py-1.5 text-sm text-foreground';
  async function save(e: React.FormEvent) {
    e.preventDefault(); setState('saving');
    setState((await ask({ about: form })) ? 'saved' : '');
  }
  return (
    <details open={!guide.about.citizenship || !guide.about.home} className="rounded-lg glass px-4 py-3 text-sm">
      <summary className="cursor-pointer"><span className="font-medium">About you</span>{guide.about.citizenship && <span className="text-muted-foreground"> · {guide.about.citizenship} · {guide.about.home}</span>}</summary>
      <form onSubmit={save} className="mt-3 space-y-3">
        <label className="block text-xs text-muted-foreground">Citizenship (decides fees, health cover and your right to work)<input required minLength={2} maxLength={200} value={form.citizenship} onChange={(e) => { setForm({ ...form, citizenship: e.target.value }); setState(''); }} placeholder="e.g. British and Irish (EU) citizen" className={field} /></label>
        <label className="block text-xs text-muted-foreground">Where you live and your nearest airport<input required minLength={2} maxLength={200} value={form.home} onChange={(e) => { setForm({ ...form, home: e.target.value }); setState(''); }} placeholder="e.g. UK, nearest airport Manchester" className={field} /></label>
        <Button type="submit" disabled={state === 'saving'} className="rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-60">Save</Button>
        <span aria-live="polite" className="ml-3 text-xs text-muted-foreground">{state === 'saved' ? 'Saved. Find courses uses your citizenship too. Cities already looked up keep their facts until you look them up again.' : ''}</span>
      </form>
    </details>
  );
}

function Research({ guide, ask, running }: { guide: Guide; ask: Ask; running: boolean }) {
  const [busy, setBusy] = useState(false);
  const open = guide.cities.filter((c) => !c.data), run = guide.run;
  const start = async (ids: string[]) => { setBusy(true); await ask({ start: ids }); setBusy(false); };
  return (
    <section aria-label="City research" className="rounded-lg glass px-4 py-3 text-sm">
      <p><span className="font-medium">{guide.cities.length - open.length} of {guide.cities.length} places</span> have been looked up.</p>
      {running ? <p role="status" className="mt-2 flex items-center gap-2 text-xs text-muted-foreground"><Loader2 className="h-3.5 w-3.5 animate-spin" />{run.step} · {run.done} of {run.total} done. You can leave this page.</p>
        : open.length > 0 && (
          <>
            <Button disabled={busy} onClick={() => void start(open.map((c) => c.id))} className="mt-2 flex items-center gap-2 rounded-lg bg-primary px-4 py-1.5 text-sm font-medium text-primary-foreground disabled:opacity-60"><Search className="h-4 w-4" />{open.length === 1 ? `Research ${open[0]!.town}` : `Research the other ${open.length}`}</Button>
            <p className="mt-1 text-xs text-muted-foreground">{guide.averageUsd ? `About $${(guide.averageUsd * open.length).toFixed(2)} of Claude use, at $${guide.averageUsd.toFixed(2)} a place so far.` : 'Try one place first to see what it costs in Claude use.'}</p>
            {open.length > 1 && <details className="mt-2 text-xs"><summary className="cursor-pointer">One at a time</summary><div className="mt-2 flex flex-wrap gap-1.5">{open.map((c) => <Button key={c.id} disabled={busy} onClick={() => void start([c.id])} className="rounded-full border px-2.5 py-1 disabled:opacity-60">{cityName(c)}</Button>)}</div></details>}
          </>
        )}
      {!running && run.errors.length > 0 && <p role="alert" className="mt-2 text-xs text-destructive">{run.errors.join(' · ')}</p>}
    </section>
  );
}

type Ranked = { city: Guide['cities'][number]; course: Guide['cities'][number]['courses'][number]; notes: { why: string; next: string; warning: string } | undefined } & ReturnType<typeof scoreOf>;
const dateOf = (d: string) => new Date(`${d}T12:00:00`).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });

function Overview({ results, test, ranked, weights, onWeights, ask }: { results: Map<string, CityResult>; test: boolean; ranked: Ranked[]; weights: Weights; onWeights: (w: Weights) => void; ask: Ask }) {
  const scored = ranked.filter((r) => r.total != null), open = ranked.filter((r) => r.total == null);
  const sum = CRITERION_KEYS.reduce((n, k) => n + weights[k], 0);
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const change = (next: Weights) => { onWeights(next); clearTimeout(timer.current); timer.current = setTimeout(() => void ask({ about: { weights: next } }), 800); };
  return (
    <div className="mt-4 grid items-start gap-6 lg:grid-cols-[280px_1fr]">
      <section className="rounded-lg glass p-4 text-sm lg:sticky lg:top-24">
        <h2 className="font-medium">What matters to you</h2>
        {CRITERION_KEYS.map((k) => (
          <label key={k} title={CRITERIA[k].scale} className="mt-3 block"><span className="flex justify-between text-xs"><span>{CRITERIA[k].label}</span><span className="text-muted-foreground">{sum ? Math.round((weights[k] / sum) * 100) : 0}%</span></span>
            <input type="range" min={0} max={50} step={5} value={weights[k]} onChange={(e) => change({ ...weights, [k]: Number(e.target.value) })} className="w-full accent-primary" /></label>
        ))}
        <Button onClick={() => change(DEFAULT_WEIGHTS)} className="mt-3 rounded-md border px-3 py-1 text-xs">Back to the starting weights</Button>
      </section>
      <div className="min-w-0">
        <p className="text-xs text-muted-foreground">Scores are judgements out of 5 made from the facts in the other tabs. A few points either way mean nothing.</p>
        <ol className="mt-3 space-y-2">{scored.map((r, i) => (
          <li key={r.course.id} className="rounded-lg glass p-4">
            <div className="flex items-start gap-4">
              <span className="w-12 shrink-0 text-center"><span className="block text-2xl font-semibold tabular-nums">{Math.round(r.total!)}</span><span className="text-xs text-muted-foreground">no. {i + 1}</span></span>
              <div className="min-w-0 flex-1 text-sm">
                <h3 className="font-medium">{/^https?:/.test(r.course.url) ? <a href={r.course.url} target="_blank" rel="noreferrer" className="hover:underline">{r.course.name}</a> : r.course.name}</h3>
                <p className="text-xs text-muted-foreground">{r.course.provider} · {cityName(r.city)}</p>
                <CityLine r={results.get(r.city.id)} test={test} />
                {r.course.tuition && <p className="mt-1 text-xs"><span className="font-medium">Tuition</span><span className="text-muted-foreground"> · {r.course.tuition}</span></p>}
                {(r.course.deadline || r.course.deadline_note) && <p className="mt-1 text-xs"><span className="font-medium">{r.course.deadline ? `Apply by ${dateOf(r.course.deadline)}` : 'Deadline'}</span>{r.course.deadline_note && <span className="text-muted-foreground"> · {r.course.deadline_note}</span>}</p>}
                <dl className="mt-2 flex flex-wrap gap-x-4 gap-y-1 text-xs">{CRITERION_KEYS.filter((k) => weights[k] > 0).map((k) => <div key={k} className="flex gap-1"><dt className="text-muted-foreground">{CRITERIA[k].label}</dt><dd className="font-medium tabular-nums">{r.parts[k]}</dd></div>)}</dl>
                {r.notes?.warning && <p className="mt-2 font-medium text-amber-800 dark:text-amber-300">{r.notes.warning}</p>}
                {r.notes?.why && <p className="mt-2">{r.notes.why}</p>}
                {r.notes?.next && <p className="mt-1"><span className="font-medium">Next:</span> {r.notes.next}</p>}
              </div>
            </div>
          </li>
        ))}</ol>
        {open.length > 0 && (
          <details className="mt-4 rounded-lg glass px-4 py-3 text-sm" open={!scored.length}>
            <summary className="cursor-pointer font-medium">{open.length} course{open.length === 1 ? '' : 's'} not scored yet</summary>
            <ul className="mt-2 space-y-1">{open.map((r) => <li key={r.course.id}>{r.course.name} <span className="text-xs text-muted-foreground">{r.course.provider} · {cityName(r.city)} · {r.city.data ? `missing: ${r.missing.join(', ').toLowerCase()}` : 'city not looked up'}</span></li>)}</ul>
          </details>
        )}
      </div>
    </div>
  );
}

/** The city's own score beside a course; the ranking does not use it. */
function CityLine({ r, test }: { r: CityResult | undefined; test: boolean }) {
  const n = r && (test ? r.stressed : r.total);
  if (n == null) return null;
  return <p className="mt-1 text-xs"><Link to="/compare" search={{ tab: 'city' }} className="underline">City score {n} of 100</Link>{test && <span className="text-muted-foreground"> · {r!.passes ? 'passes' : 'does not pass'} the AI stress test</span>}</p>;
}

function SideBySide({ guide, ask, section, ranked }: { guide: Guide; ask: Ask; section: SectionKey; ranked: Ranked[] }) {
  const known = guide.cities.filter((c) => c.data);
  // The cities you chose, else those of the best-ranked courses.
  const [chosen, setChosen] = useState(guide.about.compare);
  const saved = chosen.filter((id) => known.some((c) => c.id === id));
  const ids = saved.length ? saved : [...new Set(ranked.filter((r) => r.city.data).map((r) => r.city.id))].slice(0, MOST);
  const cities = ids.map((id) => known.find((c) => c.id === id)!);
  const toggle = (id: string) => { const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(-8); setChosen(next); void ask({ about: { compare: next } }); };
  if (!known.length) return <p className="mt-6 rounded-lg glass p-5 text-sm">No place has been looked up yet. Start with one under City research above.</p>;
  const nums = cities.map((c) => figures(section, c.data!));
  const cell = 'min-w-56 border-t border-border/50 p-3 align-top';
  const head = 'sticky left-0 z-10 w-36 min-w-32 border-t border-border/50 bg-background p-3 text-left align-top font-medium';
  return (
    <>
      <fieldset className="mt-4 flex flex-wrap gap-1.5 text-sm"><legend className="sr-only">Places to show</legend>
        {known.map((c) => <Button key={c.id} aria-pressed={ids.includes(c.id)} onClick={() => toggle(c.id)} className={`rounded-full px-3 py-1 text-xs ${ids.includes(c.id) ? 'bg-primary text-primary-foreground' : 'border bg-background/70'}`}>{c.town}</Button>)}
      </fieldset>
      <div className="mt-3 overflow-x-auto rounded-lg border bg-background/90">
        <table className="w-full border-collapse text-sm">
          <thead><tr><th className="sticky left-0 z-10 bg-background p-3"><span className="sr-only">Topic</span></th>{cities.map((c) => <th key={c.id} scope="col" className="min-w-56 p-3 text-left"><span className="block text-base font-semibold">{c.town}</span><span className="text-xs font-normal text-muted-foreground">{cityName(c).split(', ').slice(1).join(', ')}</span></th>)}</tr></thead>
          <tbody>
            {(nums[0] ?? []).map(([label], i) => <tr key={label}><th scope="row" className={head}>{label}</th>{cities.map((c, j) => <td key={c.id} className={`${cell} font-semibold tabular-nums`}>{nums[j]![i]![1] || <span className="font-normal text-muted-foreground">Not found</span>}</td>)}</tr>)}
            {SECTIONS[section].rows.map(([k, label]) => <tr key={k}><th scope="row" className={head}>{label}</th>{cities.map((c) => <td key={c.id} className={cell}><FactText fact={c.data![section][k]} /></td>)}</tr>)}
          </tbody>
        </table>
      </div>
    </>
  );
}
