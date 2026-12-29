// Course search on Discover (education version) uses the search of studyineurope.eu, shown live in a frame through the
// prefilled links that site offers (/search/?q=…&fee=…&basis=…). Their terms do not allow copying their pages and their
// robots.txt asks programs to stay off these addresses, so this server never opens them: only the person's browser does.
// Check: scripts/check-course-search.ts
export const SEARCH_SITE = 'https://www.studyineurope.eu/search/';
export const FEE_BANDS = ['any', 'free', 'lt3k', 'mid', 'gt8k'] as const;
export const FEE_LABEL: Record<(typeof FEE_BANDS)[number], string> = { any: '', free: 'free', lt3k: 'under €3,000 a year', mid: '€3,000–8,000 a year', gt8k: 'over €8,000 a year' };
export type CourseQuery = { q: string; fee: (typeof FEE_BANDS)[number] };
export type Basis = 'eu' | 'noneu' | 'unknown';

/** Search words as they may leave this app: one line, no email addresses or phone numbers, at most what the site reads. */
export const searchWords = (s: string) => s.replace(/\S+@\S+/g, ' ').replace(/\+?\d(?:[ ()-]*\d){9,}/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);

const letters = (s: string) => { try { s = decodeURIComponent(s); } catch { /* a stray % */ } return s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^\p{L}\p{N}]+/gu, ' ').trim(); };
/** Whether every word of a name is really in the text or web address it was read from, so that no name is made up. */
export const writtenIn = (name: string, text: string) => { const words = new Set(letters(text).split(' ')); return !!letters(name) && letters(name).split(' ').every((w) => words.has(w)); };

export function searchUrl({ q, fee }: CourseQuery, basis: Basis): string {
  const p = new URLSearchParams();
  if (searchWords(q)) p.set('q', searchWords(q));
  if (fee !== 'any') p.set('fee', fee);
  if (basis !== 'unknown') p.set('basis', basis);
  return `${SEARCH_SITE}?${p}`;
}
