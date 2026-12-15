// Grinder comes in two versions from this one codebase: careers (jobs) and education (master's degrees, PhDs, courses,
// grants). APP_VARIANT=education in the server's settings turns a copy into the education version. Everything that
// differs goes through here: isEdu for behaviour, tx() for wording (src/lib/variant-text.ts), the categories in
// src/lib/sectors.ts and the Notion names in src/lib/notion-db.server.ts. Anything else is shared, so a change to the
// app reaches both versions.
import { EDU_TEXT } from './variant-text.ts';

export type VariantId = 'careers' | 'education';
/** shared = both versions use one account, resume, preparation and profile (PARTNER_PAGE_ID, see notion-db.server.ts). */
type AppConfig = { variant: VariantId; links: Record<VariantId, string>; shared: boolean };
declare global { interface Window { __GRINDER__?: AppConfig } }

const link = (v: string | undefined) => (/^https?:\/\/[^"'<>\s]+$/.test(v ?? '') ? v! : '');
/** Server: from the environment. Browser: what the server wrote into the page (see RootShell in src/routes/__root.tsx). */
export const appConfig: AppConfig = typeof window !== 'undefined' && window.__GRINDER__
  ? window.__GRINDER__
  : {
    variant: typeof process !== 'undefined' && process.env?.['APP_VARIANT'] === 'education' ? 'education' : 'careers',
    shared: typeof process !== 'undefined' && !!process.env?.['PARTNER_PAGE_ID'],
    links: {
      careers: link(typeof process !== 'undefined' ? process.env?.['CAREERS_URL'] : ''),
      education: link(typeof process !== 'undefined' ? process.env?.['EDUCATION_URL'] : ''),
    },
  };

/** The addresses of the other version, as seen from a page opened on this host name (localhost, or this computer's
 *  address when opened from a phone). Only these may share a sign-in. */
export const partnerOrigins = (hostname: string): string[] => Object.entries(appConfig.links)
  .filter(([v, url]) => appConfig.shared && v !== appConfig.variant && url)
  .map(([, url]) => { const u = new URL(url); if (u.hostname === 'localhost') u.hostname = hostname; return u.origin; });

export const isEdu = appConfig.variant === 'education';
export const VARIANT_NAMES: Record<VariantId, { path: string; label: string; blurb: string }> = {
  careers: { path: '/careers', label: 'Careers', blurb: 'Firms, job boards and job applications' },
  education: { path: '/education', label: 'Education', blurb: "Master's degrees, PhDs, courses and grants" },
};

/** Wording: the careers text is written in the code; the education version swaps it for its own (EDU_TEXT).
 *  scripts/check-variant.ts fails when a tx() text has no education wording. */
export const tx = (careers: string): string => (isEdu ? EDU_TEXT[careers] ?? careers : careers);
