import { createFileRoute, useNavigate } from '@tanstack/react-router';
import { useState } from 'react';
import { Loader2 } from 'lucide-react';
import { Shell } from '@/components/Shell';
import { Button } from '@/components/Button';
import { supabase } from '@/integrations/supabase/client';
import { pageHead } from '@/lib/seo';

export const Route = createFileRoute('/reset-password')({
  head: () => pageHead({ title: 'Reset your password — Grinder', description: 'Choose a new password for your account.', path: '/reset-password', noindex: true }),
  component: ResetPasswordPage,
});

const primary = 'inline-flex w-full items-center justify-center gap-2 rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground disabled:opacity-50';
const field = 'mt-1 w-full rounded-md border bg-glass-strong p-3 text-sm outline-none';

/** Reset without email: ask for a code, read it in the app's log on the computer that runs it, choose a new password. */
function ResetPasswordPage() {
  const navigate = useNavigate();
  const [asked, setAsked] = useState(false);
  const [f, setF] = useState({ email: '', code: '', password: '', again: '' });
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState('');

  async function ask(e?: React.FormEvent) {
    e?.preventDefault(); setBusy(true); setError('');
    const r = await supabase.auth.requestReset(f.email.trim());
    setBusy(false);
    if (r.error) setError(r.error.message); else setAsked(true);
  }
  async function reset(e: React.FormEvent) {
    e.preventDefault(); setError('');
    if (f.password !== f.again) { setError('The two passwords are not the same.'); return; }
    setBusy(true);
    const r = await supabase.auth.resetPassword(f.email.trim(), f.code, f.password);
    setBusy(false);
    if (r.error) setError(r.error.message); else void navigate({ to: '/resume' });
  }

  return (
    <Shell>
      <div className="mx-auto max-w-md py-10">
        <h1 className="font-display text-5xl">Reset your password</h1>
        {!asked ? (
          <form onSubmit={ask} className="mt-6 space-y-4 rounded-lg glass p-6">
            <p className="text-sm text-muted-foreground">Enter the email address of your account. A code is then printed in the app's log on the computer that runs it; nothing is emailed.</p>
            <label className="block text-xs">Email<input required type="email" autoComplete="username" value={f.email} onChange={(e) => setF({ ...f, email: e.target.value })} className={field} /></label>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={busy} className={primary}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Get a code</Button>
          </form>
        ) : (
          <form onSubmit={reset} className="mt-6 space-y-4 rounded-lg glass p-6">
            <div className="text-sm text-muted-foreground">
              <p>If that address has an account, its code is now in the app's log:</p>
              <ol className="mt-2 list-decimal space-y-1 pl-5">
                <li>Open Docker Desktop, then <b>Containers</b>, and click this app's container.</li>
                <li>In <b>Logs</b>, find the last line starting with <b>[password reset]</b>.</li>
              </ol>
              <p className="mt-2">The code lasts 15 minutes.</p>
            </div>
            <label className="block text-xs">Code<input required maxLength={8} autoComplete="one-time-code" value={f.code} onChange={(e) => setF({ ...f, code: e.target.value })} className={field} /></label>
            <label className="block text-xs">New password (at least 8 characters)<input required minLength={8} maxLength={200} type="password" autoComplete="new-password" value={f.password} onChange={(e) => setF({ ...f, password: e.target.value })} className={field} /></label>
            <label className="block text-xs">New password again<input required minLength={8} maxLength={200} type="password" autoComplete="new-password" value={f.again} onChange={(e) => setF({ ...f, again: e.target.value })} className={field} /></label>
            {error && <p role="alert" className="text-sm text-destructive">{error}</p>}
            <Button type="submit" disabled={busy} className={primary}>{busy && <Loader2 className="h-4 w-4 animate-spin" />}Set the new password and sign in</Button>
            <Button onClick={() => void ask()} disabled={busy} className="text-xs underline">Get a new code</Button>
          </form>
        )}
      </div>
    </Shell>
  );
}
