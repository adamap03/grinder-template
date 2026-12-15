import { useState } from 'react';
import { Mail, Undo2 } from 'lucide-react';
import { useServerFn } from '@tanstack/react-start';
import { Button } from '@/components/Button';
import { mailAct, type mailOverview } from '@/lib/mail.functions';
import { isEdu } from '@/lib/variant.ts';

export type Overview = Awaited<ReturnType<typeof mailOverview>>;
type Entry = Overview['review'][number];
type AppOption = { id: string; Company: string; Position: string | null; Status: string | null };

const day = (iso: string) => new Date(iso).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const KIND: Record<Entry['kind'], string> = { received: 'Application received', rejected: 'Rejection', interview: 'Interview invitation' };
const label = (a: AppOption) => [a.Company, a.Position].filter(Boolean).join(' · ');

/** Top of the tracker: emails Grinder is not sure about (the owner decides) and changes it made from emails (undo). */
export function ApplicationEmails({ data, apps, onChanged }: { data: Overview; apps: AppOption[]; onChanged: () => Promise<void> }) {
  const run = useServerFn(mailAct);
  const [pick, setPick] = useState<Record<string, string>>({});
  const [busy, setBusy] = useState('');
  const [error, setError] = useState('');

  async function act(e: Entry, action: 'undo' | 'dismiss' | 'apply') {
    setBusy(e.id); setError('');
    const application = pick[e.id] ?? e.application_id;
    const r = await run({ data: { id: e.id, action, ...(action === 'apply' ? { application } : {}) } }).catch((x: Error) => ({ ok: false as const, error: x.message }));
    if (!r.ok) setError(r.error); else await onChanged();
    setBusy('');
  }
  const changed = (e: Entry) => {
    const a = e.after ?? {};
    return [a.Status && a.Status !== e.before?.Status ? `status set to ${a.Status}` : '', a.Received ? `${isEdu ? '12-week' : '14-day'} clock started` : ''].filter(Boolean).join(', ') || 'noted';
  };
  const small = 'rounded-md border px-2 py-1 text-xs disabled:opacity-50';

  return (
    <section aria-label="Application emails" className="mt-6 rounded-lg glass p-4">
      <h2 className="flex flex-wrap items-center gap-2 font-semibold"><Mail className="h-4 w-4" />Emails
        {data.review.length > 0 && <span className="rounded-full bg-primary px-2 py-0.5 text-xs text-primary-foreground">{data.review.length} to check</span>}
        <span className="text-xs font-normal text-muted-foreground">
          {data.checked_at ? `Outlook last read ${new Date(data.checked_at).toLocaleString('en-GB', { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}`
            : data.connected ? 'Waiting for the first read of Outlook.'
            : 'Not connected. On Windows, run scripts/outlook-sync.ps1 -Install in the app folder to let Grinder read replies from Outlook.'}
        </span>
      </h2>
      {error && <p role="alert" className="mt-2 text-sm text-destructive">{error}</p>}
      {data.review.length > 0 && (
        <ul className="mt-3 space-y-2">
          {data.review.map((e) => (
            <li key={e.id} className="rounded-md border bg-background/60 p-3 text-sm">
              <p><b>{KIND[e.kind]}?</b> {e.subject} <span className="text-xs text-muted-foreground">from {e.sender}, {day(e.received)}</span></p>
              <div className="mt-2 flex flex-wrap items-center gap-2">
                <select aria-label="Which application is this about?" value={pick[e.id] ?? e.application_id} onChange={(x) => setPick({ ...pick, [e.id]: x.target.value })} className="h-8 max-w-full rounded-md border bg-background px-2 text-xs sm:max-w-xs">
                  <option value="">Which application?</option>
                  {apps.map((a) => <option key={a.id} value={a.id}>{label(a)}</option>)}
                </select>
                <Button disabled={busy === e.id || !(pick[e.id] ?? e.application_id)} onClick={() => void act(e, 'apply')} className={`${small} bg-primary text-primary-foreground`}>
                  {e.kind === 'rejected' ? 'Mark as Rejected' : e.kind === 'interview' ? 'Mark as Interviewing' : 'Mark as received'}
                </Button>
                <Button disabled={busy === e.id} onClick={() => void act(e, 'dismiss')} className={small}>Ignore this email</Button>
              </div>
            </li>
          ))}
        </ul>
      )}
      {data.recent.length > 0 && (
        <details className="mt-3 text-sm">
          <summary className="cursor-pointer font-medium">Changed from emails in the last 30 days ({data.recent.length})</summary>
          <ul className="mt-2 space-y-1">
            {data.recent.map((e) => (
              <li key={e.id} className="flex flex-wrap items-center gap-2 text-xs">
                <span className="min-w-0 flex-1"><b>{e.company}</b>{e.position ? ` · ${e.position}` : ''}: {changed(e)} <span className="text-muted-foreground">({KIND[e.kind].toLowerCase()}, {day(e.received)}: “{e.subject}”)</span></span>
                <Button disabled={busy === e.id} onClick={() => void act(e, 'undo')} className={`${small} flex items-center gap-1`}><Undo2 className="h-3 w-3" />Undo</Button>
              </li>
            ))}
          </ul>
        </details>
      )}
    </section>
  );
}
