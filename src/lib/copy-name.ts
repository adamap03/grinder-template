/** The name for a duplicate: "CV" -> "CV (copy)", then "CV (copy 2)" when that is taken. Copying a copy counts on from
 *  the original. Self-check: scripts/check-copy-name.ts. */
export function copyName(name: string, taken: string[]): string {
  const base = name.replace(/ \(copy(?: \d+)?\)$/, '');
  for (let n = 1; ; n++) {
    const next = `${base} (copy${n > 1 ? ` ${n}` : ''})`;
    if (!taken.includes(next)) return next;
  }
}
