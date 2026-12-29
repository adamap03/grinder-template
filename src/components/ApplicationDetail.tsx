import { useEffect, useRef, useState, type ReactNode } from 'react';
import { Link } from '@tanstack/react-router';
import { ExternalLink, FileText, Loader2, Plus, Trash2, X } from 'lucide-react';
import { Button } from '@/components/Button';
import { UNLINKED } from '@/lib/app-link';
import { formatNotes, linksIn, parseNotes, type Note } from '@/lib/app-notes';
import type { App, CourseOption, LetterOption } from '@/lib/applications';
import { MOTIVATION } from '@/lib/cover-letter-model';
import { hrefOf, splitLinks } from '@/lib/tracker-links';

/** One box per link, each with its own open and remove buttons. Enter in the new box saves it and starts another. */
export function LinksCell({ value, onSave, className }: { value: string; onSave: (v: string) => void; className: string }) {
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
    <div className="space-y-1 py-1">
      {linked && <Link to="/preparation" search={{ tab: 'motivation', letter: linked.id }} title={linked.name} className="inline-flex items-center gap-1.5 rounded-md bg-primary px-2.5 py-1 text-xs font-medium text-primary-foreground"><FileText className="h-3.5 w-3.5" />Open letter</Link>}
      <select aria-label={`Letter of motivation for ${app.Position || app.Company}`} title={linked?.name} value={linked?.id ?? ''} onChange={(e) => onPick(e.target.value || null)} className={`${className} truncate text-xs text-muted-foreground`}>
        <option value="">{linked ? 'No letter' : 'Choose a letter…'}</option>
        {letters.filter((l) => l.kind === MOTIVATION || l === linked).map((l) => <option key={l.id} value={l.id}>{l.name}</option>)}
      </select>
    </div>
  );
}

/** Education: the shortlisted courses by university; choosing one brings its details into the tracker. */
export function CoursePick({ label, courses, onPick, disabled, className }: { label: string; courses: CourseOption[]; onPick: (id: string) => void; disabled: boolean; className: string }) {
  const unis = [...new Set(courses.map((c) => c.provider))].sort((a, b) => a.localeCompare(b));
  return (
    <select aria-label={label} value="" disabled={disabled} onChange={(e) => e.target.value && onPick(e.target.value)} className={className}>
      <option value="">{label}</option>
      {unis.map((u) => <optgroup key={u} label={u || 'No university'}>{courses.filter((c) => c.provider === u).map((c) => <option key={c.id} value={c.id}>{c.name}</option>)}</optgroup>)}
    </select>
  );
}

/** Notes about one application, saved as they are typed. Every link pasted into a note gets its own button under it. */
function Notes({ value, onSave }: { value: string; onSave: (v: string) => Promise<boolean> }) {
  const [notes, setNotes] = useState<(Note & { key: number })[]>(() => { const n = parseNotes(value); return (n.length ? n : [{ title: '', text: '' }]).map((x, key) => ({ ...x, key })); });
  const [state, setState] = useState<'' | 'saving' | 'saved' | 'failed'>('');
  const next = useRef(notes.length);
  // What is typed but not saved yet; saved a second after the last key, on leaving the box, and when this closes.
  const waiting = useRef<string | null>(null), timer = useRef(0), saver = useRef(onSave);
  useEffect(() => { saver.current = onSave; });
  async function flush() {
    window.clearTimeout(timer.current);
    const v = waiting.current;
    if (v === null) return;
    waiting.current = null;
    setState('saving');
    const ok = await saver.current(v);
    if (!ok && waiting.current === null) waiting.current = v; // kept, so the next try sends it again
    setState(ok ? 'saved' : 'failed');
  }
  const last = useRef(flush);
  useEffect(() => { last.current = flush; });
  useEffect(() => () => { void last.current(); }, []);
  function change(list: typeof notes) {
    setNotes(list);
    waiting.current = formatNotes(list);
    window.clearTimeout(timer.current);
    timer.current = window.setTimeout(() => void last.current(), 1000);
  }
  const edit = (key: number, p: Partial<Note>) => change(notes.map((n) => (n.key === key ? { ...n, ...p } : n)));
  function remove(n: Note & { key: number }) {
    if ((n.title.trim() || n.text.trim()) && !confirm(`Delete the note${n.title.trim() ? ` "${n.title.trim()}"` : ''}?`)) return;
    change(notes.filter((x) => x.key !== n.key));
  }
  return (
    <section aria-label="Notes" onBlur={() => void flush()}>
      <div className="flex flex-wrap items-center gap-3">
        <h2 className="text-lg font-semibold">Notes</h2>
        <span role="status" className={`text-xs ${state === 'failed' ? 'text-destructive' : 'text-muted-foreground'}`}>{state === 'saving' ? 'Saving…' : state === 'saved' ? 'Saved' : state === 'failed' ? 'Not saved.' : ''}{state === 'failed' && <Button onClick={() => void flush()} className="ml-1 underline">Try again</Button>}</span>
        <Button onClick={() => setNotes([...notes, { title: '', text: '', key: next.current++ }])} className="ml-auto flex items-center gap-1 rounded-md border px-3 py-1.5 text-sm"><Plus className="h-4 w-4" />Add a note</Button>
      </div>
      <p className="mt-1 text-xs text-muted-foreground">Ideas, research and links to come back to. One note per idea.</p>
      <div className="mt-3 space-y-3">
        {notes.map((n) => (
          <article key={n.key} className="rounded-lg border bg-background p-3">
            <div className="flex items-center gap-2">
              <input aria-label="Note title" value={n.title} onChange={(e) => edit(n.key, { title: e.target.value.replace(/\n/g, ' ') })} placeholder="Title, for example: exchange in the second semester" className="w-full bg-transparent py-1 font-medium outline-none" />
              <Button aria-label={`Delete note ${n.title}`.trim()} title="Delete note" onClick={() => remove(n)} className="shrink-0 rounded p-1.5 text-muted-foreground hover:text-destructive"><Trash2 className="h-4 w-4" /></Button>
            </div>
            <textarea aria-label="Note text" rows={5} value={n.text} onChange={(e) => edit(n.key, { text: e.target.value })} placeholder="Write anything, and paste links from your research." className="mt-1 min-h-32 w-full resize-y bg-transparent text-sm leading-relaxed outline-none [field-sizing:content]" />
            {linksIn(n.text).length > 0 && (
              <ul aria-label="Links in this note" className="mt-2 space-y-1 border-t pt-2">
                {linksIn(n.text).map((l) => <li key={l}><a href={hrefOf(l) ?? l} target="_blank" rel="noreferrer" title={l} className="flex items-center gap-1.5 text-xs text-muted-foreground hover:text-foreground"><ExternalLink className="h-3.5 w-3.5 shrink-0" /><span className="truncate underline">{l.replace(/^https?:\/\/(www\.)?/i, '')}</span></a></li>)}
              </ul>
            )}
          </article>
        ))}
        {!notes.length && <p className="text-sm text-muted-foreground">No notes yet.</p>}
      </div>
    </section>
  );
}

/** Education: everything about one application, opened over the tracker (same layout as a course on the Shortlist). */
export function ApplicationDetail({ app, letters, courses, linked, busy, error, status, onSave, onJoin, onDelete, onClose }: {
  app: App; letters: LetterOption[]; courses: CourseOption[]; linked: boolean; busy: boolean; error: string; status: ReactNode;
  onSave: (p: Partial<App>) => Promise<boolean>; onJoin: (course?: string) => void; onDelete: () => void; onClose: () => void;
}) {
  const box = useRef<HTMLDivElement>(null);
  useEffect(() => { box.current?.focus(); }, []);
  // Leaving a box is what saves it, so leave it before closing.
  const close = () => { (document.activeElement as HTMLElement | null)?.blur(); onClose(); };
  const field = 'w-full rounded-md border bg-background/70 px-2 py-1.5 text-sm outline-none';
  const label = 'block text-xs text-muted-foreground';
  const text = (name: string, key: 'Company' | 'Position' | 'Location' | 'Salary Range') => (
    <label className={label}>{name}<input defaultValue={app[key] ?? ''} onBlur={(e) => { if (e.target.value !== (app[key] ?? '')) void onSave({ [key]: e.target.value || (key === 'Position' ? null : '') }); }} className={`${field} mt-1 text-foreground`} /></label>
  );
  const day = (name: string, key: 'date' | 'Closing Date' | 'Interview Date') => (
    <label className={label}>{name}<input type="date" defaultValue={app[key]?.slice(0, 10) ?? ''} onChange={(e) => void onSave({ [key]: e.target.value || null })} className={`${field} mt-1 text-foreground`} /></label>
  );
  return (
    <div className="fixed inset-0 z-50 flex bg-foreground/30 p-2 sm:p-6" onMouseDown={(e) => { if (e.target === e.currentTarget) close(); }}>
      <div ref={box} tabIndex={-1} role="dialog" aria-modal="true" aria-label={app.Position || app.Company} className="flex w-full flex-col overflow-hidden rounded-xl bg-background shadow-2xl outline-none"
        onKeyDown={(e) => { if (e.key !== 'Escape') return; const t = e.target as HTMLElement; if (/^(INPUT|TEXTAREA|SELECT)$/.test(t.tagName)) t.blur(); else close(); }}>
        <header className="flex items-center gap-3 border-b p-3">
          <div className="min-w-0 flex-1"><div className="truncate font-semibold">{app.Position || 'No course yet'}</div><div className="truncate text-xs text-muted-foreground">{[app.Company, app.Location].filter(Boolean).join(' · ')}</div></div>
          {linked && <Link to="/shortlist" search={{ course: app.shortlist_id! }} className="shrink-0 rounded-md border px-3 py-1.5 text-xs">Open on Shortlist</Link>}
          <Button aria-label="Close" onClick={close} className="grid h-8 w-8 shrink-0 place-items-center rounded-full border"><X className="h-4 w-4" /></Button>
        </header>
        {error && <p role="alert" className="border-b px-4 py-2 text-sm text-destructive">{error}</p>}
        <div className="grid min-h-0 flex-1 content-start overflow-y-auto lg:grid-cols-[1fr_340px] lg:content-stretch lg:overflow-hidden">
          <div className="space-y-6 bg-muted/30 p-4 lg:overflow-y-auto lg:p-6">
            <Notes value={app.notes ?? ''} onSave={(notes) => onSave({ notes })} />
            <section aria-label="Links"><h2 className="text-lg font-semibold">Links</h2><div className="mt-2 max-w-2xl"><LinksCell value={app['Link(s)'] ?? ''} onSave={(v) => void onSave({ 'Link(s)': v })} className="w-full bg-transparent px-2 py-1.5 text-sm outline-none" /></div></section>
          </div>
          {/* Linking to another course brings new values into these boxes. */}
          <aside key={app.shortlist_id ?? ''} className="space-y-3 border-t p-4 lg:overflow-y-auto lg:border-l lg:border-t-0">
            <h2 className="font-semibold">Details</h2>
            <div className={label}>Status<div className="mt-1 rounded-md border bg-background/70 text-foreground">{status}</div></div>
            <div className="grid grid-cols-2 gap-2">{day('Date applied', 'date')}{day('Deadline', 'Closing Date')}{day('Results date', 'Interview Date')}{text('Fees or funding', 'Salary Range')}</div>
            {text('University or provider', 'Company')}
            {text('Course or grant', 'Position')}
            {text('Location', 'Location')}
            <div className={label}>{MOTIVATION}<LetterCell app={app} letters={letters} onPick={(letter_id) => void onSave({ letter_id })} className={`${field} py-1.5`} /></div>
            <div className={label}>Shortlist
              {linked
                ? <p className="mt-1 text-sm">Kept the same as the course on your shortlist. <Button onClick={() => void onSave({ shortlist_id: UNLINKED })} title="Stop keeping this the same as the shortlisted course" className="underline hover:text-foreground">Unlink</Button></p>
                : <div className="mt-1 space-y-2"><CoursePick label="Choose from shortlist…" courses={courses} disabled={busy} onPick={onJoin} className={field} /><Button disabled={busy} onClick={() => onJoin()} className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs">{busy ? <Loader2 className="h-3.5 w-3.5 animate-spin" /> : <Plus className="h-3.5 w-3.5" />}Add to shortlist</Button></div>}
            </div>
            <Button onClick={onDelete} className="flex items-center gap-1 rounded-md border px-3 py-1.5 text-xs text-destructive"><Trash2 className="h-3.5 w-3.5" />Delete application</Button>
          </aside>
        </div>
      </div>
    </div>
  );
}
