// The dates on the Calendar page: every date an application carries in the tracker. Check: scripts/check-tracker.ts.
export const DATE_COLS = ['date', 'Received', 'Closing Date', 'Interview Date'] as const;
export type DateCol = (typeof DATE_COLS)[number];
export type DatedApp = { id: string; Company: string; Position: string | null; Status: string | null } & Record<DateCol, string | null>;
export type Entry = { key: string; col: DateCol; text: string };

const pad = (n: number) => String(n).padStart(2, '0');
export const ymd = (d: Date) => `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
export const atNoon = (key: string) => new Date(`${key}T12:00:00`);
export const addDays = (key: string, n: number) => { const d = atNoon(key); d.setDate(d.getDate() + n); return ymd(d); };

/** All dates of the ticked kinds, oldest first. A closing date still to come is left out once the application is settled. */
export const entriesOf = (apps: DatedApp[], cols: readonly DateCol[], today: string): Entry[] =>
  apps.flatMap((a) => cols.flatMap((col) => {
    const key = a[col]?.slice(0, 10);
    if (!key || (col === 'Closing Date' && key >= today && /Rejected|Pass|Accepted/.test(a.Status ?? ''))) return [];
    return [{ key, col, text: [a.Position, a.Company].map((t) => t?.trim()).filter(Boolean).join(' · ') }];
  })).sort((a, b) => a.key.localeCompare(b.key));

/** The nearest day with an entry before (-1) or after (1) a day. */
export const stepDay = (entries: Entry[], from: string, dir: 1 | -1): string | undefined =>
  dir === 1 ? entries.find((e) => e.key > from)?.key : entries.filter((e) => e.key < from).at(-1)?.key;
