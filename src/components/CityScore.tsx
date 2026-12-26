// The City score tab of Compare places (education version): cities out of 100 by what you weigh, and a stress test for
// junior roles that AI may take over. The rules are in src/lib/city-score.ts, the counts in src/lib/city-count.server.ts.
import { useRef, useState } from 'react';
import { Loader2, RefreshCw } from 'lucide-react';
import { Button } from '@/components/Button';
import { cityName, type CityRow, type Guide, type useCityGuide } from '@/components/CityInfo';
import { byResult, CITY_CRITERIA, CITY_KEYS, CITY_WEIGHTS, coverage, ILO, JOB_KIND_KEYS, JOB_KINDS, leftOver, per10k, STRESS, type Advert, type CityResult, type CityWeights, type Stress } from '@/lib/city-score.ts';

export type CitySettings = { city_weights: CityWeights; stress: Stress; test: boolean };
export const MOST_CITIES = 6;
const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' });
const eur = (n: number) => `€${(Math.round(n / 10) * 10).toLocaleString('en-GB')}`;
const link = 'underline';

export function CityScores({ guide, ask, results, order, settings, onSettings }: { guide: Guide; ask: ReturnType<typeof useCityGuide>['ask']; results: Map<string, CityResult>; order: string[]; settings: CitySettings; onSettings: (s: CitySettings) => void }) {
  const known = guide.cities.filter((c) => c.data), run = guide.counting;
  const [chosen, setChosen] = useState(guide.about.compare);
  const [busy, setBusy] = useState(false);
  const saved = chosen.filter((id) => known.some((c) => c.id === id));
  // The cities you chose, else those of the best-ranked courses.
  const ids = (saved.length ? saved : order).slice(0, MOST_CITIES);
  const toggle = (id: string) => { const next = ids.includes(id) ? ids.filter((x) => x !== id) : [...ids, id].slice(-MOST_CITIES); setChosen(next); void ask({ about: { compare: next } }); };
  const timer = useRef<ReturnType<typeof setTimeout>>(undefined);
  const change = (patch: Partial<CitySettings>) => { const next = { ...settings, ...patch }; onSettings(next); clearTimeout(timer.current); timer.current = setTimeout(() => void ask({ about: next }), 800); };
  const kinds = guide.about.job_kinds;
  const count = async () => { setBusy(true); await ask({ count: ids }); setBusy(false); };
  const { city_weights: w, stress, test } = settings;
  const sum = CITY_KEYS.reduce((n, k) => n + w[k], 0);
  const shown = ids.map((id) => ({ city: known.find((c) => c.id === id)!, r: results.get(id)! })).sort((a, b) => byResult(test)(a.r, b.r) || a.city.town.localeCompare(b.city.town));
  if (!known.length) return <p className="mt-6 rounded-lg glass p-5 text-sm">No place has been looked up yet. Start with one under City research above.</p>;
  return (
    <div className="mt-4 grid items-start gap-6 lg:grid-cols-[300px_1fr]">
      <div className="space-y-3 text-sm">
        <section className="rounded-lg glass p-4">
          <h2 className="font-medium">What counts</h2>
          {CITY_KEYS.map((k) => (
            <label key={k} className="mt-3 block"><span className="flex justify-between text-xs"><span>{CITY_CRITERIA[k].label}</span><span className="text-muted-foreground">{sum ? Math.round((w[k] / sum) * 100) : 0}%</span></span>
              <input type="range" min={0} max={60} step={5} value={w[k]} onChange={(e) => change({ city_weights: { ...w, [k]: Number(e.target.value) } })} className="w-full accent-primary" /></label>
          ))}
          <Button onClick={() => change({ city_weights: CITY_WEIGHTS })} className="mt-3 rounded-md border px-3 py-1 text-xs">Back to the starting weights</Button>
        </section>
        <section className="rounded-lg glass p-4">
          <label className="flex items-center gap-2 font-medium"><input type="checkbox" checked={test} onChange={(e) => change({ test: e.target.checked })} className="accent-primary" />AI stress test</label>
          <p className="mt-1 text-xs text-muted-foreground">Takes away part of the junior roles that are mostly routine desk work, and puts cities below the others when too few employers are left.</p>
          {test && (
            <>
              <label className="mt-3 block"><span className="flex justify-between text-xs"><span>Routine desk roles lost</span><span className="text-muted-foreground">{stress.loss}%</span></span>
                <input type="range" min={0} max={100} step={10} value={stress.loss} onChange={(e) => change({ stress: { ...stress, loss: Number(e.target.value) } })} className="w-full accent-primary" /></label>
              <label className="mt-2 block"><span className="flex justify-between text-xs"><span>Employers that must remain</span><span className="text-muted-foreground">{stress.employers}</span></span>
                <input type="range" min={1} max={20} value={stress.employers} onChange={(e) => change({ stress: { ...stress, employers: Number(e.target.value) } })} className="w-full accent-primary" /></label>
              <Button onClick={() => change({ stress: STRESS })} className="mt-2 rounded-md border px-3 py-1 text-xs">Back to the starting test</Button>
            </>
          )}
        </section>
        <fieldset className="rounded-lg glass p-4"><legend className="sr-only">Jobs to count</legend>
          <p className="font-medium" aria-hidden>Jobs to count</p>
          {JOB_KIND_KEYS.map((k) => <label key={k} className="mt-2 flex items-start gap-2 text-xs"><input type="checkbox" checked={kinds.includes(k)} disabled={run.running || (kinds.length === 1 && kinds[0] === k)} onChange={(e) => void ask({ about: { job_kinds: e.target.checked ? [...kinds, k] : kinds.filter((x) => x !== k) } })} className="mt-0.5 accent-primary" /><span>{JOB_KINDS[k].label}<span className="block text-muted-foreground">AI exposure {JOB_KINDS[k].ai.toFixed(2)} of 1, {JOB_KINDS[k].level}</span></span></label>)}
          <p className="mt-2 text-xs text-muted-foreground">Exposure of the whole occupation, from the <a className={link} href={ILO} target="_blank" rel="noreferrer">International Labour Organization, 2025</a>. Programmers score 0.57. It says nothing about junior roles, so the test reads each junior advert instead.</p>
        </fieldset>
      </div>

      <div className="min-w-0">
        <fieldset className="flex flex-wrap gap-1.5"><legend className="mb-2 text-xs text-muted-foreground">Cities to score, up to {MOST_CITIES}</legend>
          {known.map((c) => <Button key={c.id} aria-pressed={ids.includes(c.id)} onClick={() => toggle(c.id)} className={`rounded-full px-3 py-1 text-xs ${ids.includes(c.id) ? 'bg-primary text-primary-foreground' : 'border bg-background/70'}`}>{c.town}</Button>)}
        </fieldset>
        <div className="mt-3 flex flex-wrap items-center gap-3 text-xs text-muted-foreground">
          <Button onClick={() => void count()} disabled={busy || run.running || !ids.length} className="flex items-center gap-2 rounded-md border bg-background/70 px-3 py-1.5 text-foreground disabled:opacity-60">{busy || run.running ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <RefreshCw className="h-3.5 w-3.5" />}{shown.some((x) => x.city.counted.market) ? 'Count these cities again' : 'Count these cities'}</Button>
          <span role="status">{run.running ? `${run.step} · ${run.done} of ${run.total} done. You can leave this page.` : 'Reads the adverts open today. About a minute a city.'}</span>
        </div>
        {!run.running && run.errors.length > 0 && <p role="alert" className="mt-2 text-xs text-destructive">{run.errors.join(' · ')}</p>}
        <ol className="mt-3 space-y-2">{shown.map(({ city, r }, i) => <CityItem key={city.id} city={city} r={r} place={i + 1} settings={settings} kinds={kinds} />)}</ol>
        <details className="mt-4 rounded-lg glass px-4 py-3 text-xs">
          <summary className="cursor-pointer text-sm font-medium">How the scores are made</summary>
          <dl className="mt-2 space-y-2">{CITY_KEYS.map((k) => <div key={k}><dt className="font-medium">{CITY_CRITERIA[k].label}</dt><dd className="text-muted-foreground">{CITY_CRITERIA[k].scale}</dd></div>)}</dl>
          <p className="mt-2 text-muted-foreground">Adverts are those open on the day of the count, on <a className={link} href="https://europa.eu/eures/portal/jv-se/home?lang=en" target="_blank" rel="noreferrer">EURES</a> or, for Denmark, <a className={link} href="https://jobnet.dk" target="_blank" rel="noreferrer">Jobnet</a>. Many jobs are only on company pages or LinkedIn, and regions differ in size. Each city shows how many adverts of any kind its site lists per 1,000 residents: where that is much higher than elsewhere, the counts look better than the market is. Compare large gaps, not small ones. Claude judges each advert by its text. How much AI will really take over is not known: the share is yours to set.</p>
        </details>
      </div>
    </div>
  );
}

function CityItem({ city, r, place, settings, kinds }: { city: CityRow; r: CityResult; place: number; settings: CitySettings; kinds: string[] }) {
  const { market: m, place: p } = city.counted, n = city.data!.numbers, { test, stress, city_weights: w } = settings;
  const main = test ? r.stressed : r.total, left = leftOver(n), jobs = per10k(m);
  const why: Record<(typeof CITY_KEYS)[number], string> = {
    vacancies: m ? `${r.roles} open to a new graduate, ${r.employers} employer${r.employers === 1 ? '' : 's'} besides agencies. ${r.english} say English is enough.` : 'Not counted yet',
    income: left == null ? 'Pay or rent not known' : `${eur(n.net_pay!)} after tax, less ${eur(n.flat_rent!)} rent: ${eur(n.net_pay! - n.flat_rent!)}. Worth ${eur(left)} at average EU prices.`,
    student: jobs == null ? 'Not counted yet' : `${m!.part_time!.toLocaleString('en-GB')} part-time adverts, ${jobs.toFixed(1)} per 10,000 residents`,
    place: !p ? 'Not counted yet' : p.minutes == null ? 'Could not be measured' : `About ${p.minutes} min by bike from ${!p.halls ? 'the town centre (no student halls on the map)' : p.halls < 3 ? `the ${p.halls === 1 ? 'only student hall' : '2 student halls'} on the map` : 'a typical student hall'}. ${Math.round(p.amenities! * 8 * 10) / 10} of 8 everyday things within a walk.`,
  };
  const stale = m && [...m.kinds].sort().join() !== [...kinds].sort().join();
  return (
    <li className="rounded-lg glass p-4 text-sm">
      <div className="flex items-start gap-4">
        <span className="w-12 shrink-0 text-center"><span className="block text-2xl font-semibold tabular-nums">{main ?? '–'}</span><span className="text-xs text-muted-foreground">no. {place}</span></span>
        <div className="min-w-0 flex-1">
          <h3 className="font-medium">{cityName(city)}</h3>
          {r.total == null ? <p className="text-xs text-muted-foreground">No score yet. Missing: {r.missing.join(', ').toLowerCase()}.</p>
            : test && <p className="text-xs text-muted-foreground">{r.total === r.stressed ? 'The stress test does not change the score.' : `${r.total} before the stress test.`}</p>}
          <dl className="mt-3 grid gap-x-6 gap-y-3 sm:grid-cols-2">{CITY_KEYS.map((k) => (
            <div key={k} className={w[k] ? '' : 'opacity-50'}>
              <dt className="flex justify-between text-xs"><span className="font-medium">{CITY_CRITERIA[k].label}</span><span className="tabular-nums">{r.parts[k] == null ? '–' : Math.round(r.parts[k]!)}</span></dt>
              <dd><span aria-hidden className="mt-1 block h-1.5 overflow-hidden rounded-full bg-muted"><span className="block h-full rounded-full bg-primary" style={{ width: `${r.parts[k] ?? 0}%` }} /></span><span className="mt-1 block text-xs text-muted-foreground">{why[k]}</span></dd>
            </div>
          ))}</dl>
          {test && m && (
            <div className="mt-3 border-t border-border/50 pt-3 text-xs">
              <p className={`font-medium ${r.passes ? 'text-emerald-800 dark:text-emerald-300' : 'text-amber-800 dark:text-amber-300'}`}>{r.passes ? 'Passes the stress test' : 'Does not pass the stress test'}</p>
              <p className="mt-1 text-muted-foreground">{r.desk} of {r.roles} junior roles are mostly routine desk work. If {stress.loss}% of those go, about {Math.round(r.kept)} are left.</p>
              <ul className="mt-1 space-y-0.5">{r.checks.map((c) => <li key={c.text}><span className="font-medium">{c.ok ? 'Yes' : 'No'}</span><span className="text-muted-foreground"> · {c.text}</span></li>)}</ul>
            </div>
          )}
          {stale && <p className="mt-2 text-xs font-medium text-amber-800 dark:text-amber-300">Counted for other jobs than the ones ticked now. Count again to update.</p>}
          {m && coverage(m) != null && <p className="mt-2 text-xs text-muted-foreground">{m.source} lists {coverage(m)!.toFixed(1)} adverts of any kind per 1,000 residents here.</p>}
          {m && (
            <details className="mt-3 text-xs"><summary className="cursor-pointer text-muted-foreground">{m.found} adverts in the field · {m.source}, {m.area} · {day(m.at)}</summary>
              {(['graduate', 'placement', 'experienced'] as const).map((l) => <Adverts key={l} list={m.adverts.filter((a) => a.level === l)} label={{ graduate: 'Open to a new graduate', placement: 'Student jobs, internships, theses, trainees', experienced: 'Asks for more experience' }[l]} />)}
            </details>
          )}
        </div>
      </div>
    </li>
  );
}
function Adverts({ list, label }: { list: Advert[]; label: string }) {
  if (!list.length) return null;
  return (
    <section className="mt-2"><h4 className="font-medium">{label} ({list.length})</h4>
      <ul className="mt-1 space-y-1">{list.map((a, i) => <li key={a.url + i}>{/^https?:/.test(a.url) ? <a href={a.url} target="_blank" rel="noreferrer" className={link}>{a.title}</a> : a.title}<span className="text-muted-foreground"> · {a.employer}{a.agency ? ' · agency' : ''}{a.desk === 'mostly' ? ' · mostly routine desk work' : ''}{a.english === 'yes' ? ' · English' : ''}</span></li>)}</ul>
    </section>
  );
}
