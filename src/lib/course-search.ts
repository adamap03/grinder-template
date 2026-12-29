// Course search on Discover (education version): Study in Europe's own search does the finding, and its results are shown
// as our own cards. The owner has their permission for this (told us 2026-12-29). Their robots.txt says too many
// requests once took the site down, so: one request per search a person makes, spaced out, and kept for a day.
// Only what every visitor sees is read, never the parts behind their login. Check: scripts/check-course-search.ts
import { COUNTRIES } from './countries.ts';

export const SEARCH_SITE = 'https://www.studyineurope.eu/search/';
// Their other fee bands are left out: "under €3,000" does not include free courses, so it hides the cheapest ones.
export const FEE_FILTERS = ['any', 'free'] as const;
export type CourseQuery = { q: string; fee: (typeof FEE_FILTERS)[number] };
export type Basis = 'eu' | 'noneu' | 'unknown';

/** Search words as they may leave this app: one line, no email addresses or phone numbers, at most what the site reads. */
export const searchWords = (s: string) => s.replace(/\S+@\S+/g, ' ').replace(/\+?\d(?:[ ()-]*\d){9,}/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 160);

/** The same search on their site, for "Open there" and for when it cannot be read here. */
export function searchUrl({ q, fee }: CourseQuery, basis: Basis): string {
  const p = new URLSearchParams();
  if (searchWords(q)) p.set('q', searchWords(q));
  if (fee !== 'any') p.set('fee', fee);
  if (basis !== 'unknown') p.set('basis', basis);
  return `${SEARCH_SITE}?${p}`;
}

export type FoundCourse = {
  id: string; name: string; provider: string; town: string; country: string; countryName: string; level: string; language: string;
  years: string; ects: string; feeEu: string; feeNonEu: string; about: string; entry: string; url: string;
};

const ENTITIES: Record<string, string> = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: ' ', bull: '•', euro: '€', rsquo: '’', lsquo: '‘', ldquo: '“', rdquo: '”', ndash: '–', mdash: '—', hellip: '…' };
const plain = (html = '') => html.replace(/<[^>]+>/g, ' ')
  .replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, d, x, n) => (d || x ? String.fromCodePoint(Number.parseInt(d ?? x, d ? 10 : 16)) : ENTITIES[n] ?? all)).replace(/\s+/g, ' ').trim();
const slugOf = (s: string) => s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z]+/g, '-').replace(/^the-|^-|-$/g, '');
const CODES: Record<string, string> = { ...Object.fromEntries(Object.entries(COUNTRIES).map(([code, c]) => [slugOf(c.n), code])), 'czech-republic': 'CZ', czechia: 'CZ', turkey: 'TR', turkiye: 'TR' };

/** The courses on one page of results, and how many there are in all. null = this is not a results page. */
export function parseResults(html: string): { total: number; courses: FoundCourse[] } | null {
  const total = html.match(/data-total="(\d+)"/)?.[1];
  if (total === undefined) return null;
  const courses = (html.match(/<article class="program-card[\s\S]*?<\/article>/g) ?? []).map((card): FoundCourse => {
    const open = card.replace(/<a class="sie-pt-lock"[\s\S]*?<\/a>/g, '').replace(/<button[\s\S]*?<\/button>/g, ''); // the parts for members
    const cell = (label: string) => plain(open.match(new RegExp(`cell-label">${label}: *</span>([\\s\\S]*?)</div>`))?.[1]);
    const after = (label: string) => plain(open.match(new RegExp(`<strong>${label}: *</strong>([\\s\\S]*?)(?=<p class|<div|$)`))?.[1]);
    const fee = (who: string) => plain(open.match(new RegExp(`${who} Students:</strong>([\\s\\S]*?)(?:<br|</div>)`))?.[1]);
    const slug = slugOf(card.match(/data-country="([^"]*)"/)?.[1] ?? ''), code = CODES[slug] ?? '';
    return {
      id: card.match(/data-program-id="(\d+)"/)?.[1] ?? '', name: plain(open.match(/class="program-title">([\s\S]*?)<\/h3>/)?.[1]), provider: cell('Institution'), town: cell('City'),
      country: code, countryName: code ? COUNTRIES[code]!.n : slug.replace(/(^|-)(\w)/g, (_, a, b) => (a && ' ') + b.toUpperCase()), level: cell('Level'), language: cell('Language'),
      years: after('Duration').replace(/(\d),(\d)/, '$1.$2'), ects: after('ECTS'), feeEu: fee('EU'), feeNonEu: fee('Non-EU'), about: after('Program Contents'),
      entry: plain(open.match(/<strong>Entry Requirements: *<\/strong>([\s\S]*)/)?.[1]!.replace(/<div class="sie-pt-k">([\s\S]*?)<\/div>/g, ' $1: ').replace(/<\/li>/g, '; '))
        .replace(/ ;/g, ';').replace(/(^|[.;] )[A-Z][a-z]+(?: [a-z]+)*: (?=[A-Z][a-z]+(?: [a-z]+)*: )/g, '$1').slice(0, 1200), // a heading whose text is for members only is left out
      url: card.match(/href="(https:\/\/www\.studyineurope\.eu\/universities-and-colleges-in-europe\/[^"#]+)/)?.[1] ?? '',
    };
  }).filter((c) => c.id && c.name && c.provider);
  return { total: Number(total), courses };
}

/** What a fee text comes to per year in EUR: 0 when free, null when it cannot be worked out. */
export function feePerYear(fee: string, years: string): number | null {
  if (/^free\b/i.test(fee)) return 0;
  const n = Number(fee.match(/^€\s*([\d.,]+)/)?.[1]?.replace(/,/g, '') || Number.NaN);
  if (!Number.isFinite(n)) return null;
  if (/per year/i.test(fee)) return n;
  if (/per semester/i.test(fee)) return n * 2;
  const y = Number(years.match(/^[\d.]+(?= *year)/)?.[0] ?? Number.NaN);
  return /total/i.test(fee) && y > 0 ? Math.round(n / y) : null;
}

/** Cheapest first for this person; unknown fees last, equal ones stay in the order of the search. */
export const cheapestFirst = <T extends Pick<FoundCourse, 'feeEu' | 'feeNonEu' | 'years'>>(list: T[], basis: Basis): T[] => {
  const cost = (c: T) => feePerYear(basis === 'noneu' ? c.feeNonEu : c.feeEu, c.years) ?? Number.MAX_VALUE;
  return [...list].sort((a, b) => cost(a) - cost(b));
};

/** The fee this person pays, or both when their citizenship is not known. */
export const feeText = (c: Pick<FoundCourse, 'feeEu' | 'feeNonEu'>, basis: Basis): string => {
  const tidy = (f: string) => f.replace(/^€\s+/, '€').replace(/\((.*)\)/, (_, x: string) => x.toLowerCase());
  if (basis !== 'unknown') { const f = basis === 'eu' ? c.feeEu : c.feeNonEu; return f && `${tidy(f)} for ${basis === 'eu' ? 'EU' : 'non-EU'} students`; }
  return [c.feeEu && `EU: ${tidy(c.feeEu)}`, c.feeNonEu && `non-EU: ${tidy(c.feeNonEu)}`].filter(Boolean).join(', ');
};
