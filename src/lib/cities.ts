// Quality of life, careers and travel for each city on the Shortlist (education version), and how courses are scored
// from them. A city is one record shared by every course taught there, so a fact is stored once. Pure, so browser and
// server agree. Filled by src/lib/city-research.server.ts. Self-check: scripts/check-cities.ts.

import { CITY_WEIGHTS, STRESS, type CityWeights, type JobKind, type Stress } from './city-score.ts';

/** how: read = on the linked page; estimate = worked out from what was read; unsure = check before relying on it. */
export type Fact = { text: string; source: string; how: 'read' | 'estimate' | 'unsure' };

/** The rows of each tab, in order: key, label, and what research must find for it. */
export const SECTIONS = {
  life: { label: 'Quality of life', rows: [
    ['rent', 'Student room', 'Monthly rent of a student room, and deposit if large'],
    ['budget', 'Living costs', 'Whole monthly budget of a student, from the university or a public body'],
    ['housing', 'Finding a room', 'How hard it is: waiting lists, guarantees for new international students, when to join'],
    ['climate', 'Weather and daylight', 'Average January and July temperature, daylight in late December'],
    ['transport', 'Getting around', 'Price of a 30-day student travel pass, how good public transport and cycling are'],
    ['daily', 'Daily life', 'What it is like to live there: size, student life, how far English gets you, safety, only from sources'],
    ['health', 'Health cover', 'How this person is covered while studying there, given their citizenship and where they live now'],
  ] },
  careers: { label: 'Careers', rows: [
    ['graduates', 'What happens to graduates', 'Share in work, how soon, how many stay in the country, for these courses if published, else the university or country; say exactly which group and year'],
    ['jobs', 'Job market now', 'Unemployment: this city or region if published, the country, and engineers or architects'],
    ['outlook', 'Economy and construction', 'Growth forecast and construction forecast for the next two years, and the main warning sign'],
    ['pay', 'Starting pay', 'Monthly pay before tax of a new graduate in this field, and how high prices are (EU = 100)'],
    ['left', 'Left after tax and rent', 'What a new graduate in this field has left each month after income tax and the rent of a one-person flat a newcomer can really get: pay before tax, pay after tax, rent, and the tax year'],
    ['employers', 'Who hires', 'Employers that take graduates of these courses, as named by the university or the employers'],
    ['language', 'Language needed', 'Whether the local language is needed to find work in this field'],
    ['student_work', 'Work and grants while studying', 'Rules and chances of a student job, and student grants that a job can open up'],
    ['rights', 'Your right to work and stay', 'What this person\'s citizenship means there: visa, registration, work while studying, staying afterwards'],
  ] },
  travel: { label: 'Getting there', rows: [
    ['route', 'Route', 'Best door-to-door route from their nearest airport (or another they accept) to campus, with airlines and trains'],
    ['cost', 'Price of a trip', 'Ordinary and Christmas return, everything included with a 20 kg bag'],
    ['campus', 'Campus', 'Street address and town of the campus where these courses are taught, the address only'],
    ['world', 'Connections', 'Nearest large airport, how far, and roughly how many direct destinations'],
  ] },
} as const;
export type SectionKey = keyof typeof SECTIONS;
export const SECTION_KEYS = Object.keys(SECTIONS) as SectionKey[];

/** Money in EUR so cities can be compared; hours door to campus; trips are returns. */
export const NUMBERS = ['rent_low', 'rent_high', 'budget_low', 'budget_high', 'trip_hours', 'trip', 'christmas', 'net_pay', 'flat_rent', 'price_level'] as const;
export type Numbers = Record<(typeof NUMBERS)[number], number | null>;

/** What counts, with the starting weight and what 1 and 5 mean. `of`: a fact about the city or about the one course. */
export const CRITERIA = {
  jobs: { label: 'Jobs', weight: 30, of: 'city', scale: '5 = a job in the field is already arranged; 4 = graduates in this field find work easily; 3 = balanced; 2 = weak market or local language needed; 1 = very hard' },
  course: { label: 'Course fit', weight: 20, of: 'course', scale: '5 = exactly what they want to study and their background matches; 3 = related; 1 = a different field' },
  cost: { label: 'Cost and housing', weight: 20, of: 'city', scale: '5 = living under EUR 700 a month and rooms easy to find; 4 = about EUR 850 and fairly easy; 3 = about EUR 930 or hard to find; 2 = about EUR 930 and hard; 1 = over EUR 1,500. Take off for tuition this person must pay' },
  trip: { label: 'Trip home', weight: 10, of: 'city', scale: '5 = up to 5 hours and EUR 200 a return; 4 = 5 hours and EUR 225; 3 = 6.5 hours; 2 = 7.5 hours or EUR 300; 1 = 8 hours or more' },
  entry: { label: 'Getting in', weight: 10, of: 'course', scale: '5 = almost certain; 4 = meets a light entry list; 3 = should qualify but places are limited; 2 = may miss a requirement; 1 = unlikely' },
  world: { label: 'World connections', weight: 5, of: 'city', scale: '5 = large international airport under an hour away; 3 = medium airport; 2 = small airport, large one over 2 hours away; 1 = remote' },
  transport: { label: 'Local transport price', weight: 5, of: 'city', scale: '5 = student pass under EUR 50 a month; 4 = about EUR 60; 3 = about EUR 75; 2 = about EUR 100; 1 = more, or a car is needed' },
} as const;
export type Criterion = keyof typeof CRITERIA;
export const CRITERION_KEYS = Object.keys(CRITERIA) as Criterion[];
export type Weights = Record<Criterion, number>;
export const DEFAULT_WEIGHTS = Object.fromEntries(CRITERION_KEYS.map((k) => [k, CRITERIA[k].weight])) as Weights;

/** scores: course fit and getting in; any other criterion here replaces the city's own for this course only. */
export type CourseNotes = { scores: Partial<Record<Criterion, number | null>>; why: string; next: string; warning: string };
export type City = {
  life: Record<string, Fact>; careers: Record<string, Fact>; travel: Record<string, Fact>;
  numbers: Numbers; scores: Partial<Record<Criterion, number | null>>; courses: Record<string, CourseNotes>;
};

/** The person's own settings, saved on their profile: used by course research and city research alike. */
export type About = { citizenship: string; home: string; weights: Weights; compare: string[]; city_weights: CityWeights; stress: Stress; test: boolean; job_kinds: JobKind[] };
export const NO_ABOUT: About = { citizenship: '', home: '', weights: DEFAULT_WEIGHTS, compare: [], city_weights: CITY_WEIGHTS, stress: STRESS, test: true, job_kinds: ['civil'] };

export const cityId = (town: string, country: string) => `${country}@${town.trim()}`;
/** 1 to 5 in halves, or null when there is nothing to go on (0, empty, not a number). */
export const cleanScore = (n: unknown): number | null => { const x = Number(n); return n == null || !(x > 0) ? null : Math.min(5, Math.max(1, Math.round(x * 2) / 2)); };

/** A course's score out of 100. Null, naming what is missing, rather than a total that hides a gap. */
export function scoreOf(city: City | undefined, course: string, weights: Weights): { total: number | null; parts: Record<Criterion, number | null>; missing: string[] } {
  const own = city?.courses[course]?.scores ?? {};
  const parts = Object.fromEntries(CRITERION_KEYS.map((k) => [k, own[k] ?? (CRITERIA[k].of === 'city' ? city?.scores[k] : null) ?? null])) as Record<Criterion, number | null>;
  const used = CRITERION_KEYS.filter((k) => weights[k] > 0);
  const missing = used.filter((k) => parts[k] == null).map((k) => CRITERIA[k].label);
  const sum = used.reduce((n, k) => n + weights[k], 0);
  return { total: missing.length || !sum ? null : Math.round((used.reduce((n, k) => n + weights[k] * parts[k]!, 0) / sum / 5) * 1000) / 10, parts, missing };
}

/** Three ordinary returns and one at Christmas. */
export const yearOfTrips = (n: Numbers): number | null => (n.trip == null || n.christmas == null ? null : 3 * n.trip + n.christmas);
/** Two years of living costs and trips home, before tuition, deposits, grants and pay. */
export function twoYears(n: Numbers): [number, number] | null {
  const trips = yearOfTrips(n), lo = n.budget_low ?? n.budget_high, hi = n.budget_high ?? n.budget_low;
  return trips == null || lo == null || hi == null ? null : [24 * lo + 2 * trips, 24 * hi + 2 * trips];
}
const eur = (n: number) => `€${Math.round(n).toLocaleString('en-GB')}`;
export const range = (lo: number | null, hi: number | null): string => (lo == null && hi == null ? '' : lo == null || hi == null || lo === hi ? eur((lo ?? hi)!) : `${eur(lo)}–${Math.round(hi).toLocaleString('en-GB')}`);

/** New research over what was there: a fact, number or score that was not found this time keeps its earlier value. */
export function mergeCity(old: City | undefined, now: City): City {
  if (!old) return now;
  const facts = (a: Record<string, Fact> = {}, b: Record<string, Fact>) => ({ ...a, ...Object.fromEntries(Object.entries(b).filter(([, f]) => f.text)) });
  const known = <T extends object>(a: T, b: T) => ({ ...a, ...Object.fromEntries(Object.entries(b).filter(([, v]) => v != null)) }) as T;
  return { life: facts(old.life, now.life), careers: facts(old.careers, now.careers), travel: facts(old.travel, now.travel), numbers: known(old.numbers, now.numbers), scores: known(old.scores, now.scores), 
    // A course keeps values of its own that research does not give (a job already arranged).
    courses: { ...old.courses, ...Object.fromEntries(Object.entries(now.courses).map(([k, c]) => [k, { ...c, scores: known(old.courses[k]?.scores ?? {}, c.scores) }])) } };
}
