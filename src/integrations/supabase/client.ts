// Browser client with the supabase-js surface this app uses (from/rpc/storage/auth). Data lives in Notion and every
// call goes through POST /api/db (src/routes/api/db.ts), which applies the per-user access rules.
import { fromTable, type DbResult, type Query, type Session, type User } from './query';
import { askPartner, SESSION_KEY as KEY, SIGNED_OUT_KEY } from '@/lib/session-bridge';

export type { Session, User } from './query';

type Listener = (event: string, session: Session | null) => void;
const listeners = new Set<Listener>();

function parse(text: string | null): Session | null {
  try {
    const s = JSON.parse(text || 'null') as Session | null;
    return s && s.access_token && s.expires_at * 1000 > Date.now() ? s : null;
  } catch {
    return null;
  }
}
function stored(): Session | null {
  if (typeof window === 'undefined') return null;
  try { return parse(localStorage.getItem(KEY)); } catch { return null; }
}
/** tell = also hand this to the other version (signing in or out there too). */
function setSession(s: Session | null, event: string, tell = false) {
  try {
    if (s) { localStorage.setItem(KEY, JSON.stringify(s)); localStorage.removeItem(SIGNED_OUT_KEY); }
    else localStorage.removeItem(KEY);
    if (!s && tell) localStorage.setItem(SIGNED_OUT_KEY, '1');
  } catch { /* storage blocked: the session lasts for this page only */ }
  memory = s;
  if (tell) void askPartner({ session: s ? JSON.stringify(s) : null });
  for (const l of [...listeners]) l(event, s);
}
let memory: Session | null | undefined;
let renewed = false;
// The session, read once per page load. Sessions last 30 days; one that is more than a day old is renewed quietly, so
// anyone who keeps using the app stays signed in.
const current = () => {
  if (memory === undefined) memory = stored();
  if (memory && !renewed && memory.expires_at * 1000 - Date.now() < 29 * 864e5) { renewed = true; queueMicrotask(() => void authCall('refresh', {}, 'TOKEN_REFRESHED')); }
  return memory;
};

// Not signed in here: use the other version's sign-in if there is one. Asked once per page load.
let adopted: Promise<void> | undefined;
const ready = () => (adopted ??= (async () => {
  if (typeof window === 'undefined' || current()) return;
  try { if (localStorage.getItem(SIGNED_OUT_KEY)) return; } catch { return; }
  const s = parse(await askPartner());
  if (s && !current()) setSession(s, 'SIGNED_IN');
})());

async function call(body: Record<string, unknown>, again = true): Promise<DbResult> {
  if (body['op'] !== 'auth') await ready();
  const token = current()?.access_token;
  const res = await fetch('/api/db', {
    method: 'POST',
    headers: { 'Content-Type': 'application/json', ...(token ? { Authorization: `Bearer ${token}` } : {}) },
    body: JSON.stringify(body),
  });
  const out = (await res.json().catch(() => null)) as DbResult | null;
  if (res.status === 401 && current()) {
    // Expired, removed, or the password was changed in the other version, which then has the newer sign-in.
    const s = again ? parse(await askPartner()) : null;
    if (s && s.access_token !== token) { setSession(s, 'TOKEN_REFRESHED'); return call(body, false); }
    setSession(null, 'SIGNED_OUT');
  }
  return out ?? { data: null, error: { message: `Request failed (${res.status})` } };
}

async function authCall(action: string, args: Record<string, unknown>, event?: string) {
  const r = await call({ op: 'auth', action, ...args });
  const s = (r.data as { session?: Session } | null)?.session;
  if (!r.error && s && event) setSession(s, event, true);
  return r as DbResult<{ session: Session | null; user: User | null }>;
}

const toBase64 = (buf: ArrayBuffer) => {
  let s = '';
  const bytes = new Uint8Array(buf);
  for (let i = 0; i < bytes.length; i += 0x8000) s += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
  return btoa(s);
};

export const supabase = {
  from: fromTable((q: Query) => call({ op: 'query', q })),
  rpc: (fn: string, args?: Record<string, unknown>) => call({ op: 'rpc', fn, args: args ?? {} }),
  storage: {
    from: (_bucket: string) => ({
      upload: async (path: string, file: File | Blob, opts?: { contentType?: string }) =>
        call({ op: 'upload', path, name: (file as File).name || path.split('/').pop(), type: opts?.contentType || file.type || 'application/octet-stream', data: toBase64(await file.arrayBuffer()) }),
      download: async (path: string): Promise<DbResult<Blob>> => {
        const r = await call({ op: 'download', path });
        if (r.error) return r;
        const { type, data } = r.data as { type: string; data: string };
        return { data: new Blob([Uint8Array.from(atob(data), (c) => c.charCodeAt(0))], { type }), error: null };
      },
      remove: (paths: string[]) => call({ op: 'remove', paths }),
    }),
  },
  auth: {
    getSession: async () => { await ready(); return { data: { session: current() }, error: null }; },
    getUser: async (_token?: string) => { await ready(); return { data: { user: current()?.user ?? null }, error: null }; },
    getClaims: async () => { await ready(); return { data: current() ? { claims: { sub: current()!.user.id } } : null, error: null }; },
    onAuthStateChange(cb: Listener) {
      listeners.add(cb);
      void ready().then(() => { if (listeners.has(cb)) cb('INITIAL_SESSION', current()); });
      return { data: { subscription: { unsubscribe: () => { listeners.delete(cb); } } } };
    },
    signUp: (c: { email: string; password: string; options?: unknown }) => authCall('signup', { email: c.email, password: c.password }, 'SIGNED_IN'),
    signInWithPassword: (c: { email: string; password: string }) => authCall('signin', { email: c.email, password: c.password }, 'SIGNED_IN'),
    signOut: async (_opts?: unknown) => { setSession(null, 'SIGNED_OUT', true); return { error: null }; },
    updateUser: async (attrs: { password?: string }) => {
      const r = await authCall('password', { password: attrs.password }, 'TOKEN_REFRESHED');
      if (!r.error) for (const l of [...listeners]) l('USER_UPDATED', current());
      return r;
    },
    // Reset without email: the code is printed in the server log (see requestReset in src/lib/notion-db.server.ts).
    requestReset: (email: string) => authCall('reset-request', { email }),
    resetPassword: (email: string, code: string, password: string) => authCall('reset', { email, code, password }, 'SIGNED_IN'),
    setSession: async (_tokens: unknown) => ({ data: { session: current() }, error: null }),
  },
};
