// "Research courses" (education version): constraints once, then Claude looks the options up in the background and saves
// them to the list and the map, with an overview that stays here. See src/lib/study-research.server.ts.
import { useEffect, useRef, useState } from 'react';
import { useServerFn } from '@tanstack/react-start';
import { GraduationCap, Loader2 } from 'lucide-react';
import { Button } from '@/components/Button';
import { studyResearch } from '@/lib/study-research.functions';
import { CONTINENTS, countriesOf, partsOf } from '@/lib/places.ts';

export const FEES: [string, string][] = [['', 'Any fee'], ['0', 'Free tuition'], ['2000', 'Up to €2,000 a year'], ['5000', 'Up to €5,000 a year'], ['10000', 'Up to €10,000 a year'], ['15000', 'Up to €15,000 a year'], ['25000', 'Up to €25,000 a year']];
export const RANKS: [string, string][] = [['', 'Any QS rank'], ['50', 'QS top 50'], ['100', 'QS top 100'], ['200', 'QS top 200'], ['300', 'QS top 300'], ['500', 'QS top 500'], ['1000', 'QS top 1000']];
export const numOrNull = (v: string) => (v === '' ? null : Number(v));

type Status = Extract<Awaited<ReturnType<typeof studyResearch>>, { ok: true }>;

export function StudyResearch({ types, place, onPlace, onFound }: { types: { key: string; label: string }[]; place: string; onPlace: (key: string) => void; onFound: () => void }) {
  const call = useServerFn(studyResearch);
  const [status, setStatus] = useState<Status | null>(null);
  const [error, setError] = useState('');
  const [busy, setBusy] = useState(false);
  const [open, setOpen] = useState(false);
  const [form, setForm] = useState({ subject: '', types: [] as string[], maxRank: '', maxFee: '', citizenship: '', notes: '' });
  const set = (patch: Partial<typeof form>) => setForm((f) => ({ ...f, ...patch }));

  async function ask(start?: Record<string, unknown>) {
    const r = await call({ data: start ? { start } : {} }).catch((e: Error) => ({ ok: false as const, error: e.message }));
    if (!r.ok) { setError(r.error); return null; }
    setStatus(r);
    return r;
  }
  // Open with the last constraints filled in, so a second run only changes what is different.
  useEffect(() => {
    void ask().then((r) => {
      const c = r?.latest?.constraints;
      if (c) set({ subject: c.subject, types: c.types, maxRank: c.maxRank == null ? '' : String(c.maxRank), maxFee: c.maxFee == null ? '' : String(c.maxFee), notes: c.notes });
      const citizenship = r?.citizenship || c?.citizenship; // the saved one, also set on Compare places
      if (citizenship) set({ citizenship });
    });
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);
  // While it runs: follow it, and show each country's courses as soon as they are saved.
  const seen = useRef(-1);
  const running = !!status?.run.running;
  const done = status ? status.run.done + (running ? 0 : 1000) : 0;
  useEffect(() => {
    if (status && seen.current >= 0 && done !== seen.current) onFound();
    if (status) seen.current = done;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [done, !!status]);
  useEffect(() => {
    if (!running) return;
    setOpen(true); // and it stays open when the results are in
    const t = setInterval(() => void ask(), 5000);
    return () => clearInterval(t);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [running]);

  async function submit(e: React.FormEvent) {
    e.preventDefault(); setError(''); setBusy(true);
    const { continent, country } = partsOf(place);
    await ask({ subject: form.subject, types: form.types, place: country || (continent ? `c:${continent}` : ''), maxRank: numOrNull(form.maxRank), maxFee: numOrNull(form.maxFee), citizenship: form.citizenship, notes: form.notes });
    setBusy(false);
  }

  const at = partsOf(place), run = status?.run, latest = status?.latest, o = latest?.overview;
  const input = 'w-full rounded-md border bg-background/70 px-2 py-1.5 text-sm';
  const lab = 'grid gap-1 text-xs text-muted-foreground';
  return (
    <details className="mt-2 rounded-lg glass px-3 py-2 text-sm" open={open} onToggle={(e) => setOpen(e.currentTarget.open)}>
      <summary className="cursor-pointer font-medium">Research courses with AI{running ? ' · working' : ''}</summary>
      <form onSubmit={submit} className="mt-3 grid gap-3 sm:grid-cols-2">
        <label className={`${lab} sm:col-span-2`}>What to study
          <input required minLength={2} maxLength={300} value={form.subject} onChange={(e) => set({ subject: e.target.value })} placeholder="e.g. civil and structural engineering" className={`${input} text-foreground`} /></label>
        <fieldset className="flex flex-wrap gap-x-4 gap-y-1 sm:col-span-2"><legend className="sr-only">Types</legend>
          {types.map((t) => <label key={t.key} className="flex items-center gap-2"><input type="checkbox" checked={form.types.includes(t.key)} onChange={() => set({ types: form.types.includes(t.key) ? form.types.filter((x) => x !== t.key) : [...form.types, t.key] })} />{t.label}</label>)}
        </fieldset>
        <label className={lab}>Continent
          <select value={at.continent} onChange={(e) => onPlace(e.target.value ? `c:${e.target.value}` : '')} className={`${input} text-foreground`}>
            <option value="">Anywhere</option>{Object.entries(CONTINENTS).map(([k, l]) => <option key={k} value={k}>{l}</option>)}
          </select></label>
        <label className={lab}>Country
          <select value={at.country} disabled={!at.continent} onChange={(e) => onPlace(e.target.value || `c:${at.continent}`)} className={`${input} text-foreground disabled:opacity-50`}>
            <option value="">{at.continent ? 'The best ones for you' : 'Pick a continent first'}</option>{countriesOf(at.continent).map((c) => <option key={c.code} value={c.code}>{c.name}</option>)}
          </select></label>
        <label className={lab}>Tuition you would pay
          <select value={form.maxFee} onChange={(e) => set({ maxFee: e.target.value })} className={`${input} text-foreground`}>{FEES.map(([v, l]) => <option key={v} value={v}>{v === '' ? 'Any fee, cheapest first' : l}</option>)}</select></label>
        <label className={lab}>University ranking
          <select value={form.maxRank} onChange={(e) => set({ maxRank: e.target.value })} className={`${input} text-foreground`}>{RANKS.map(([v, l]) => <option key={v} value={v}>{l}</option>)}</select></label>
        <label className={lab}>Citizenship and where you live (decides your fees)
          <input required minLength={2} maxLength={200} value={form.citizenship} onChange={(e) => set({ citizenship: e.target.value })} placeholder="e.g. EU citizen, living in the UK" className={`${input} text-foreground`} /></label>
        <label className={lab}>Anything else
          <input maxLength={1000} value={form.notes} onChange={(e) => set({ notes: e.target.value })} placeholder="e.g. start in 2027, one year only" className={`${input} text-foreground`} /></label>
        <div className="flex flex-wrap items-center gap-3 sm:col-span-2">
          <Button type="submit" disabled={busy || running || !form.types.length} className="flex items-center gap-2 rounded-lg bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50">{busy || running ? <Loader2 className="h-4 w-4 animate-spin" /> : <GraduationCap className="h-4 w-4" />}{running ? 'Researching' : latest ? 'Research again' : 'Research'}</Button>
          <span aria-live="polite" className="min-w-0 flex-1 text-xs text-muted-foreground">{running ? `${run!.step.replace(/^./, (x) => x.toUpperCase())} · ${run!.added} new, ${run!.updated} updated so far. You can leave this page.` : form.types.length ? 'Uses your CV and profile. Takes several minutes; the results are saved, so it only needs doing once.' : 'Tick at least one type.'}</span>
        </div>
      </form>
      {(error || (!running && run && run.errors.length > 0)) && <p role="alert" className="mt-2 text-xs text-destructive">{error || `${run!.errors.length} problem${run!.errors.length === 1 ? '' : 's'}: ${run!.errors.join(' · ')}`}</p>}
      {o && (
        <section aria-label="Overview" className="mt-4 space-y-3 border-t border-border/50 pt-3">
          <p className="text-xs text-muted-foreground">{latest.constraints.subject} · {new Date(latest.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'long', year: 'numeric' })} · about ${o.usd.toFixed(2)} of Claude use{latest.state === 'stopped' ? ' · stopped before it finished; what it found is saved' : ''}</p>
          <p>{o.summary}</p>
          <ul className="space-y-2">{o.countries.map((c) => (
            <li key={c.code}><button type="button" onClick={() => onPlace(c.code)} className="font-medium underline underline-offset-2">{c.name}</button> <span className="text-xs text-muted-foreground">{c.error ? `not read: ${c.error}` : `${c.found} found`}</span><br />{c.why} <span className="text-muted-foreground">{c.fees}</span></li>
          ))}</ul>
          {o.ideas.length > 0 && <div><h3 className="font-medium">Ideas to consider</h3><ul className="mt-1 list-disc space-y-1 pl-5">{o.ideas.map((x) => <li key={x}>{x}</li>)}</ul></div>}
          {o.watch_out.length > 0 && <div><h3 className="font-medium">Check before applying</h3><ul className="mt-1 list-disc space-y-1 pl-5">{o.watch_out.map((x) => <li key={x}>{x}</li>)}</ul></div>}
        </section>
      )}
    </details>
  );
}
