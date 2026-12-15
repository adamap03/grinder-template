// Places on the world map (education version). A place is picked as one key: "" = everywhere, "c:EU" = a continent,
// "DE" = a country, "DE@Munich" = a town, or one of the UK map's areas ("scot_central"). Pure, so browser and server
// agree on them. Self-check: scripts/check-places.ts.
import { COUNTRIES, type ContinentKey } from './world-shapes.ts';

export const CONTINENTS: Record<ContinentKey, string> = { EU: 'Europe', AS: 'Asia', AF: 'Africa', NA: 'North America', SA: 'South America', OC: 'Oceania' };
export const isCountry = (code: string) => Object.hasOwn(COUNTRIES, code);
export const countryName = (code: string) => COUNTRIES[code]?.n ?? '';
export const countriesOf = (c: string) => Object.entries(COUNTRIES).filter(([, x]) => x.c === c).map(([code, x]) => ({ code, name: x.n })).sort((a, b) => a.name.localeCompare(b.name));

/** The continent, country and town in a place key. UK areas belong to GB. */
export function partsOf(key: string): { continent: ContinentKey | ''; country: string; town: string; area: string } {
  if (key.startsWith('c:')) return { continent: key.slice(2) as ContinentKey, country: '', town: '', area: '' };
  const [head = '', town = ''] = key.split('@');
  if (!head) return { continent: '', country: '', town: '', area: '' };
  if (isCountry(head)) return { continent: COUNTRIES[head]!.c, country: head, town, area: '' };
  return { continent: 'EU', country: 'GB', town: '', area: head };
}
/** Every key a course is found under: its continent, country, town and UK areas. */
export function keysFor(o: { country: string; town: string; areas: string[] }): string[] {
  if (!isCountry(o.country)) return [];
  return [`c:${COUNTRIES[o.country]!.c}`, o.country, ...(o.town && o.town !== 'Online' ? [`${o.country}@${o.town}`] : []), ...(o.country === 'GB' ? o.areas : [])];
}
/** "Germany", "Europe", "Munich, Germany"; areaName gives the UK areas their names. */
export function placeLabel(key: string, areaName: (k: string) => string = (k) => k): string {
  const p = partsOf(key);
  return p.area ? areaName(p.area) : p.town ? `${p.town}, ${countryName(p.country)}` : p.country ? countryName(p.country) : p.continent ? CONTINENTS[p.continent] : '';
}
