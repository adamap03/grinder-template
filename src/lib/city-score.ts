// The City score (education version, Compare places): four measured things per city, 0 to 100 each, weighted by sliders,
// and a stress test for junior roles that AI may take over. Pure, so browser and server agree. The counts come from
// src/lib/city-count.server.ts, pay and rent from the city research. Self-check: scripts/check-city-score.ts.
import type { Numbers } from './cities.ts';

/** Kinds of job to count. isco: the EU occupation group; dk: search words for Denmark's Jobnet, which has no such filter;
 *  ai: mean generative-AI exposure, 0 to 1, and its class (ILO Working Paper 140, 2025, table of occupations). */
export const JOB_KINDS = {
  civil: { label: 'Civil and structural engineers', isco: 'C2142', dk: ['ingeniør', 'bygningsingeniør', 'konstruktionsingeniør', 'anlægsingeniør', 'civilingeniør byggeri', 'statiker', 'byggeleder', 'projektleder byggeri', 'projektingeniør'], ai: 0.3, level: 'not exposed' },
  technicians: { label: 'Civil engineering technicians', isco: 'C3112', dk: ['bygningskonstruktør', 'byggetekniker', 'anlægstekniker'], ai: 0.28, level: 'not exposed' },
  architects: { label: 'Building architects', isco: 'C2161', dk: ['arkitekt'], ai: 0.37, level: 'minimal exposure' },
} as const;
export type JobKind = keyof typeof JOB_KINDS;
export const JOB_KIND_KEYS = Object.keys(JOB_KINDS) as JobKind[];
export const ILO = 'https://www.ilo.org/sites/default/files/2025-05/WP140_web.pdf';

/** level: who can apply. desk: how much of the work is routine desk production that generative AI already does. */
export type Advert = { title: string; employer: string; url: string; level: 'graduate' | 'experienced' | 'placement'; desk: 'mostly' | 'partly' | 'little'; english: 'yes' | 'no' | 'unsaid'; /** Posted by a staffing agency or recruiter, so the real employer is not known. */ agency: boolean };
export type Market = { at: string; source: string; area: string; kinds: JobKind[]; read: number; found: number; adverts: Advert[]; part_time: number | null; residents: number | null; /** Every advert of any kind on the site for that region: shows how much a country puts there. */ all: number | null };
/** halls: student halls found on the map; under 3, minutes and amenities are measured from the town centre instead. */
export type Place = { at: string; campus: string; halls: number; minutes: number | null; amenities: number | null };
export const FEW_HALLS = 3;
export type Counted = { market: Market | null; place: Place | null };

export const CITY_CRITERIA = {
  vacancies: { label: 'Graduate vacancies', weight: 40, scale: 'Open adverts in the region that suit the degree and a new graduate. 0 = none, 50 = about 7, 75 = about 22, 100 = 60 or more. Each doubling counts the same, so a capital does not drown out the rest.' },
  income: { label: 'Money left after rent', weight: 30, scale: 'A new engineer’s pay after tax and the rent of a one-person flat, adjusted for local prices. 0 = €500 a month or less, 100 = €2,000 or more.' },
  student: { label: 'Student jobs', weight: 15, scale: 'Part-time adverts for shops, restaurants, cleaning and similar work, per 10,000 residents. 0 = none, 100 = 5 or more. Many ask for the local language.' },
  place: { label: 'Commute and amenities', weight: 15, scale: 'Half: cycling time to campus from a typical student hall, or from the town centre where the map has fewer than 3 halls (10 minutes or less = 100, 40 = 0). Half: how many of 8 everyday things are within a 10-minute walk of there: supermarket, pharmacy, doctor, café or restaurant, library, gym, park, bus or tram stop.' },
} as const;
export type CityCriterion = keyof typeof CITY_CRITERIA;
export const CITY_KEYS = Object.keys(CITY_CRITERIA) as CityCriterion[];
export type CityWeights = Record<CityCriterion, number>;
export const CITY_WEIGHTS = Object.fromEntries(CITY_KEYS.map((k) => [k, CITY_CRITERIA[k].weight])) as CityWeights;

/** loss: % of mostly-desk junior roles assumed to disappear. employers: how many different employers must remain. */
export type Stress = { loss: number; employers: number };
export const STRESS: Stress = { loss: 50, employers: 5 };
/** One employer may hold at most this share of the junior roles. */
export const TOP_SHARE = 0.4;

const clamp = (x: number) => Math.min(100, Math.max(0, x));
export const vacancyScore = (n: number) => clamp((100 * Math.log2(1 + n)) / Math.log2(61));
/** Euro a month at average EU prices, after tax and rent. */
export const leftOver = (n: Partial<Numbers>): number | null => (n.net_pay == null || n.flat_rent == null || !n.price_level ? null : ((n.net_pay - n.flat_rent) / n.price_level) * 100);
/** Adverts of any kind per 1,000 residents. */
export const coverage = (m: Market | null) => (m?.all == null || !m.residents ? null : (m.all / m.residents) * 1000);
export const per10k = (m: Market | null) => (m?.part_time == null || !m.residents ? null : (m.part_time / m.residents) * 10000);

const plain = (s: string) => s.toLowerCase().replace(/å/g, 'aa').normalize('NFD').replace(/\p{M}/gu, '');
/** Whether an advert without a stated place names the town ('Aarhus' also as 'Århus'; long names also with an ending, as in Finnish 'Tampereella'). */
export const names = (text: string, town: string) => { const t = plain(town).replace(/[^\p{L}\s-]/gu, '').trim(); return !!t && new RegExp(`(?<!\\p{L})${t}${t.length < 6 ? '(?!\\p{L})' : ''}`, 'u').test(plain(text)); };

/** The same firm under two spellings ("Sweco Sverige AB", "Sweco") is one employer. */
export const firmOf = (name: string) => name.toLowerCase().replace(/[.,]/g, ' ').replace(/\b(ab|a\/s|aps|as|asa|oy|oyj|gmbh|co|kg|ag|se|mbh|sverige|sweden|danmark|denmark|suomi|finland|norge|norway|deutschland|niederlassung.*|filial.*|afdeling.*)(?=\s|$)/g, ' ').replace(/[&\s]+/g, ' ').trim() || name.toLowerCase().trim();

export type CityResult = {
  parts: Record<CityCriterion, number | null>; missing: string[]; total: number | null;
  /** After the assumed loss of desk-heavy junior roles. */
  stressed: number | null; roles: number; desk: number; kept: number; employers: number; keptEmployers: number; topShare: number; placements: number; english: number;
  checks: { ok: boolean; text: string }[]; passes: boolean | null;
};
export function cityResult(numbers: Partial<Numbers>, c: Counted, weights: CityWeights, stress: Stress): CityResult {
  const all = c.market?.adverts ?? [], junior = all.filter((a) => a.level === 'graduate'), desk = junior.filter((a) => a.desk === 'mostly');
  const kept = junior.length - (desk.length * stress.loss) / 100;
  const count = (l: Advert[]) => { const m = new Map<string, number>(); for (const a of l) m.set(firmOf(a.employer), (m.get(firmOf(a.employer)) ?? 0) + 1); return m; };
  const direct = junior.filter((a) => !a.agency); // an agency is not an employer
  const firms = count(direct), safe = count(stress.loss ? direct.filter((a) => a.desk !== 'mostly') : direct);
  const topShare = direct.length ? Math.max(...firms.values()) / direct.length : 0;
  const placements = all.filter((a) => a.level === 'placement').length;
  const left = leftOver(numbers), jobs = per10k(c.market), p = c.place;
  const parts: CityResult['parts'] = {
    vacancies: c.market ? vacancyScore(junior.length) : null,
    income: left == null ? null : clamp((left - 500) / 15),
    student: jobs == null ? null : clamp(jobs * 20),
    place: p?.minutes == null || p.amenities == null ? null : (clamp(((40 - p.minutes) / 30) * 100) + p.amenities * 100) / 2,
  };
  const used = CITY_KEYS.filter((k) => weights[k] > 0), sum = used.reduce((n, k) => n + weights[k], 0);
  const missing = used.filter((k) => parts[k] == null).map((k) => CITY_CRITERIA[k].label);
  const total = (v: CityResult['parts']) => (missing.length || !sum ? null : Math.round(used.reduce((n, k) => n + weights[k] * v[k]!, 0) / sum));
  const checks = [
    { ok: safe.size >= stress.employers, text: `${safe.size} employer${safe.size === 1 ? '' : 's'} with junior roles that are not mostly desk routine (${stress.employers} needed)` },
    { ok: direct.length > 0 && topShare <= TOP_SHARE, text: direct.length ? `the largest employer has ${Math.round(topShare * 100)}% of the junior roles advertised by employers themselves (at most ${TOP_SHARE * 100}%)` : 'no junior roles advertised by an employer itself' },
    { ok: placements > 0, text: placements ? `${placements} post${placements === 1 ? '' : 's'} for students or trainees in the field` : 'no student job, internship, thesis or trainee post in the field on the day of the count' },
  ];
  return { parts, missing, total: total(parts), stressed: total({ ...parts, vacancies: c.market ? vacancyScore(kept) : null }), roles: junior.length, desk: desk.length, kept, employers: firms.size, keptEmployers: safe.size, topShare, placements, english: junior.filter((a) => a.english === 'yes').length, checks, passes: c.market ? checks.every((x) => x.ok) : null };
}
/** Cities that pass the stress test come first, then by the stressed score; without the test, by the plain score. */
export const byResult = (test: boolean) => (a: CityResult, b: CityResult): number =>
  (test ? Number(b.passes) - Number(a.passes) || (b.stressed ?? -1) - (a.stressed ?? -1) : 0) || (b.total ?? -1) - (a.total ?? -1);
