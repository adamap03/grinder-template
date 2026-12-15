// Clickable map (education version): world, then a continent's countries, then one country's towns. The UK opens the
// existing area map. What is shown follows the picked place (src/lib/places.ts), so picking also filters the list.
import { RegionMap } from '@/components/RegionMap';
import { CONTINENTS, countryName, partsOf } from '@/lib/places.ts';
import { COUNTRIES, type ContinentKey } from '@/lib/countries.ts';
import { OUTLINES } from '@/lib/world-shapes.ts';

type Pt = [number, number];
type Box = [number, number, number, number]; // west, south, east, north
export type Town = { key: string; town: string; lat: number; lng: number; count: number };

const W = 460;
const VIEWS: Record<'' | ContinentKey, Box> = { '': [-168, -55, 190, 74], EU: [-24, 35, 42, 70.5], AS: [27, -10, 148, 55], AF: [-19, -35, 52, 37], NA: [-166, 8, -54, 70], SA: [-83, -55, -34, 12], OC: [112, -47, 180, 1] };
const CONTINENT_AT: Record<ContinentKey, Pt> = { EU: [22, 54], AS: [92, 38], AF: [19, 6], NA: [-100, 46], SA: [-59, -12], OC: [134, -25] };
// Where the middle of the outline is a poor place for the name.
const LABEL_AT: Record<string, Pt> = { RU: [37, 56], US: [-98, 39], CA: [-105, 57], NO: [9, 61.4], SE: [15.5, 62.5], FR: [2.5, 46.6], HR: [16.2, 45.4], CL: [-71, -33], ID: [113, -1] };

// Mercator, in degrees, y downwards.
const py = (lat: number) => -Math.log(Math.tan(Math.PI / 4 + (Math.max(-80, Math.min(83, lat)) * Math.PI) / 360)) * (180 / Math.PI);
const path = (polys: Pt[][]) => polys.map((r) => `M${r.map(([x, y]) => `${x},${py(y).toFixed(2)}`).join('L')}Z`).join('');
const area = (r: Pt[]) => Math.abs(r.reduce((a, [x, y], i) => { const [u, v] = r[(i + 1) % r.length]!; return a + x * v - u * y; }, 0) / 2);
const middle = (r: Pt[]): Pt => {
  let a = 0, cx = 0, cy = 0;
  r.forEach(([x, y], i) => { const [u, v] = r[(i + 1) % r.length]!; const k = x * v - u * y; a += k; cx += (x + u) * k; cy += (y + v) * k; });
  return [cx / (3 * a), cy / (3 * a)];
};
const PIECES = Object.entries(COUNTRIES).flatMap(([code, c]) => [
  ...(OUTLINES[code]!.p ? [{ code, c: c.c, d: path(OUTLINES[code]!.p!) }] : []),
  ...(OUTLINES[code]!.east ? [{ code, c: 'AS' as ContinentKey, d: path(OUTLINES[code]!.east!) }] : []),
]);
const SIZE = Object.fromEntries(Object.entries(OUTLINES).map(([k, o]) => [k, Math.max(0, ...(o.p ?? []).map(area))]));
const labelOf = (code: string): Pt => {
  const c = OUTLINES[code]!;
  return LABEL_AT[code] ?? c.dot ?? middle([...c.p!].sort((a, b) => area(b) - area(a))[0]!);
};
/** The country's main land (small far-off islands left out), and every town that has something listed. */
function countryBox(code: string, towns: Town[]): Box {
  const c = OUTLINES[code]!;
  const all = [...(c.p ?? []), ...(c.east ?? [])].filter((r) => r[0]![1] < 74 || code === 'GL');
  const most = Math.max(...all.map(area));
  const pts: Pt[] = [...all.filter((r) => area(r) > most * 0.15).flat(), ...(c.dot ? [c.dot] : []), ...towns.map((t): Pt => [t.lng, t.lat])];
  const xs = pts.map((p) => p[0]), ys = pts.map((p) => p[1]);
  const pad = Math.max(0.4, (Math.max(...xs) - Math.min(...xs)) * 0.06);
  return [Math.min(...xs) - pad, Math.min(...ys) - pad, Math.max(...xs) + pad, Math.max(...ys) + pad];
}

type Label = { key: string; text: string; x: number; y: number; anchor: 'middle' | 'start' };
/** Moves a name down when it would sit on top of one placed before it. */
function spread(list: Label[]): Label[] {
  const placed: (Label & { l: number; r: number })[] = [];
  for (const t of list) {
    const w = t.text.length * 5.8, l = t.anchor === 'middle' ? t.x - w / 2 : t.x;
    const box = { ...t, l, r: l + w };
    for (let i = 0; i < 12; i++) {
      const hit = placed.find((p) => p.l < box.r && box.l < p.r && Math.abs(p.y - box.y) < 12);
      if (!hit) break;
      box.y = hit.y + 12;
    }
    placed.push(box);
  }
  return placed;
}

export function WorldMap({ regions, counts, towns, selected, onSelect }: { regions: { key: string; label: string }[]; counts: Record<string, number>; towns: Town[]; selected: string; onSelect: (key: string) => void }) {
  const at = partsOf(selected);
  const here = towns.filter((t) => t.key.startsWith(`${at.country}@`));
  const n = (k: string) => counts[k] ?? 0;
  const crumbs = [
    { key: '', label: 'World' },
    ...(at.continent ? [{ key: `c:${at.continent}`, label: CONTINENTS[at.continent] }] : []),
    ...(at.country ? [{ key: at.country, label: countryName(at.country) }] : []),
  ];
  const last = at.town || regions.find((r) => r.key === at.area)?.label;

  const H = at.continent ? 420 : 270;
  const [w, s, e, north] = at.country ? countryBox(at.country, here) : VIEWS[at.continent];
  const top = py(north), k = Math.min(W / (e - w), H / (py(s) - top));
  const tx = (W - (e - w) * k) / 2 - w * k, ty = (H - (py(s) - top) * k) / 2 - top * k;
  const xy = ([lng, lat]: Pt): Pt => [lng * k + tx, py(lat) * k + ty];
  const press = (key: string) => ({
    role: 'button', tabIndex: 0, onClick: () => onSelect(key),
    onKeyDown: (ev: React.KeyboardEvent) => { if (ev.key === 'Enter' || ev.key === ' ') { ev.preventDefault(); onSelect(key); } },
  });
  const shape = { vectorEffect: 'non-scaling-stroke' as const, strokeLinejoin: 'round' as const };
  const name = 'pointer-events-none fill-foreground stroke-background text-[11px] font-medium [paint-order:stroke] [stroke-width:3px] [stroke-linejoin:round]';

  const codes = Object.keys(COUNTRIES).filter((c) => COUNTRIES[c]!.c === at.continent);
  const labels: Label[] = at.country
    ? here.sort((a, b) => b.count - a.count).map((t) => { const [x, y] = xy([t.lng, t.lat]); const left = x > W - 110; return { key: t.key, text: `${t.town} ${t.count}`, x: left ? x - 9 - `${t.town} ${t.count}`.length * 5.8 : x + 9, y: y + 4, anchor: 'start' as const }; })
    // Countries with something listed, and the empty ones their name fits on.
      : codes.filter((c) => n(c) || Math.sqrt(SIZE[c]!) * k > countryName(c).length * 5).sort((a, b) => n(b) - n(a)).map((c) => { const [x, y] = xy(labelOf(c)); return { key: c, text: n(c) ? `${countryName(c)} ${n(c)}` : countryName(c), x, y: y + 4, anchor: 'middle' as const }; });

  return (
    <div>
      <nav aria-label="Place" className="mb-2 flex flex-wrap items-center gap-x-1.5 gap-y-1 text-sm">
        {crumbs.map((c, i) => (
          <span key={c.key} className="flex items-center gap-1.5">
            {i > 0 && <span aria-hidden className="text-muted-foreground">›</span>}
            {selected === c.key ? <span aria-current="location" className="font-medium">{c.label}</span> : <button type="button" onClick={() => onSelect(c.key)} className="text-muted-foreground underline underline-offset-2 hover:text-foreground">{c.label}</button>}
          </span>
        ))}
        {last && <span className="flex items-center gap-1.5"><span aria-hidden className="text-muted-foreground">›</span><span aria-current="location" className="font-medium">{last}</span></span>}
        {at.continent && <span className="ml-auto text-xs text-muted-foreground">{n(selected)} listed</span>}
      </nav>

      {at.country === 'GB' ? <div className="flex justify-center"><RegionMap regions={regions} counts={counts} selected={at.area} onSelect={(r) => onSelect(r || 'GB')} /></div> : (
        <svg viewBox={`0 0 ${W} ${H}`} role="group" aria-label={at.country ? `Towns in ${countryName(at.country)}` : at.continent ? `Countries in ${CONTINENTS[at.continent]}` : 'Continents'} className="h-auto w-full rounded-md">
          <g style={{ transform: `translate(${tx}px, ${ty}px) scale(${k})` }} className="transition-transform duration-700 ease-in-out motion-reduce:transition-none">
            {!at.continent && (Object.keys(CONTINENTS) as ContinentKey[]).map((c) => (
              <g key={c} {...press(`c:${c}`)} aria-label={`${CONTINENTS[c]}: ${n(`c:${c}`)} listed`} className="cursor-pointer opacity-30 outline-none transition-opacity hover:opacity-60 focus-visible:opacity-60">
                {PIECES.filter((p) => p.c === c).map((p) => <path key={p.code} d={p.d} {...shape} className="fill-primary stroke-primary" strokeWidth={1.5} />)}
              </g>
            ))}
            {at.continent && PIECES.map((p) => {
              const mine = at.country ? p.code === at.country : p.c === at.continent || (p.code === 'RU' && at.continent === 'EU');
              const look = !mine ? 'fill-muted-foreground/10' : at.country ? 'fill-primary/30' : n(p.code) ? 'cursor-pointer fill-primary/50 hover:fill-primary/70 focus-visible:fill-primary/70' : 'cursor-pointer fill-primary/15 hover:fill-primary/35 focus-visible:fill-primary/35';
              return (
                <path key={p.code + p.c} d={p.d} {...shape} strokeWidth={1} className={`stroke-background outline-none transition-colors ${look}`} {...(mine && !at.country ? { ...press(p.code), 'aria-label': `${countryName(p.code)}: ${n(p.code)} listed` } : { 'aria-hidden': true })}>
                  {mine && !at.country && <title>{`${countryName(p.code)} · ${n(p.code)} listed`}</title>}
                </path>
              );
            })}
          </g>
          {!at.continent && (Object.keys(CONTINENTS) as ContinentKey[]).map((c) => {
            const [x, y] = xy(CONTINENT_AT[c]);
            return <g key={c} aria-hidden><text x={x} y={y} textAnchor="middle" className={name}>{CONTINENTS[c]}</text><text x={x} y={y + 12} textAnchor="middle" className={`${name} !font-normal`}>{n(`c:${c}`)} listed</text></g>;
          })}
          {at.continent && (at.country ? [at.country] : codes).filter((c) => OUTLINES[c]!.dot).map((c) => {
            const [x, y] = xy(OUTLINES[c]!.dot!);
            return <circle key={c} cx={x} cy={y} r={at.country ? 60 : 4.5} {...(at.country ? { 'aria-hidden': true } : { ...press(c), 'aria-label': `${countryName(c)}: ${n(c)} listed` })} className={`stroke-background outline-none ${at.country ? 'fill-primary/30' : n(c) ? 'cursor-pointer fill-primary/60 hover:fill-primary' : 'cursor-pointer fill-primary/30 hover:fill-primary/60 focus-visible:fill-primary'}`}><title>{`${countryName(c)} · ${n(c)} listed`}</title></circle>;
          })}
          {at.country && here.map((t) => {
            const [x, y] = xy([t.lng, t.lat]), on = t.key === selected;
            return <circle key={t.key} cx={x} cy={y} r={on ? 8 : 6} {...press(on ? at.country : t.key)} aria-pressed={on} aria-label={`${t.town}: ${t.count} listed`} className={`cursor-pointer stroke-background outline-none hover:fill-primary focus-visible:fill-primary ${on ? 'fill-primary' : 'fill-primary/70'}`} strokeWidth={1.5}><title>{`${t.town} · ${t.count} listed`}</title></circle>;
          })}
          {spread(labels).map((t) => <text key={t.key} aria-hidden x={t.x} y={t.y} textAnchor={t.anchor} className={name}>{t.text}</text>)}
        </svg>
      )}
      <p className="mt-1 text-center text-xs text-muted-foreground">
        {!at.continent ? 'Click a continent to zoom in.' : !at.country ? 'Click a country to zoom in.' : at.country === 'GB' ? (at.area ? 'Click the area again for the whole UK.' : 'Click an area to explore it.') : here.length ? 'Click a town to see only what is there.' : 'Nothing listed here yet. Use Research courses, or add a source.'}
      </p>
    </div>
  );
}
