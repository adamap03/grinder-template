// One sign-in for both versions. They run on different ports, so each has its own browser storage; this tiny page, opened
// in a hidden frame by the other version, hands the sign-in over or stores a new one. Only the two versions' own addresses
// may frame it or talk to it. The browser half is askPartner() below, used by src/integrations/supabase/client.ts.
import { partnerOrigins } from './variant.ts';

export const SESSION_KEY = 'grinder.session.v1';
/** Set after signing out on purpose, so that version isn't signed straight back in by the other one. */
export const SIGNED_OUT_KEY = 'grinder.signedout';

export function sessionBridge(request: Request): Response {
  // The address the browser used (a phone opens the computer's network address, not localhost).
  const host = (request.headers.get('host') ?? 'localhost').replace(/:\d+$/, '');
  const origins = partnerOrigins(/^[\w.-]+$/.test(host) ? host : 'localhost');
  const script = `const ok=${JSON.stringify(origins)},K='${SESSION_KEY}',O='${SIGNED_OUT_KEY}';
addEventListener('message',(e)=>{if(!ok.includes(e.origin)||e.source!==parent)return;const d=e.data||{};
if(d.grinder==='get')e.source.postMessage({grinder:'session',session:localStorage.getItem(K)},e.origin);
if(d.grinder==='put'){if(d.session){localStorage.setItem(K,d.session);localStorage.removeItem(O);}else{localStorage.removeItem(K);localStorage.setItem(O,'1');}e.source.postMessage({grinder:'session',session:null},e.origin);}});
for(const o of ok)parent.postMessage({grinder:'ready'},o);`;
  return new Response(`<!doctype html><meta charset="utf-8"><title>Grinder sign-in</title><script>${script}</script>`, {
    headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': `default-src 'none'; script-src 'unsafe-inline'; frame-ancestors ${origins.join(' ') || "'none'"}` },
  });
}

/** Browser: reads the other version's sign-in ('get'), or gives it this one (null = signed out). Null when the other
 *  version isn't running, isn't set up, or has nobody signed in. */
export function askPartner(put?: { session: string | null }): Promise<string | null> {
  const origin = typeof window === 'undefined' ? undefined : partnerOrigins(window.location.hostname)[0];
  if (!origin) return Promise.resolve(null);
  return new Promise((resolve) => {
    const frame = document.createElement('iframe');
    const end = (s: string | null) => { window.clearTimeout(timer); window.removeEventListener('message', on); frame.remove(); resolve(s); };
    const on = (e: MessageEvent) => {
      if (e.origin !== origin || e.source !== frame.contentWindow) return;
      const d = e.data as { grinder?: string; session?: unknown };
      if (d?.grinder === 'ready') frame.contentWindow!.postMessage(put ? { grinder: 'put', session: put.session } : { grinder: 'get' }, origin);
      if (d?.grinder === 'session') end(typeof d.session === 'string' ? d.session : null);
    };
    const timer = window.setTimeout(() => end(null), 4000);
    window.addEventListener('message', on);
    frame.hidden = true; frame.title = 'Grinder sign-in'; frame.src = `${origin}/session-bridge`;
    document.documentElement.append(frame);
  });
}
