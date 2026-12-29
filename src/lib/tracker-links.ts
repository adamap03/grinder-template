// The tracker's "Link(s)" field: one text column in Notion, one link per line, shown as separate links in the app.
// Check: scripts/check-tracker.ts.

/** The links in the field. Older entries with several on one line (a space, comma or " · " between) are split too; a
 *  space inside one address is left alone. */
export const splitLinks = (text: string): string[] =>
  [...new Set(text.split(/\n|\s+·\s+|[,;]?\s+(?=https?:\/\/)/i).map((l) => l.trim()).filter(Boolean))];

/** Where a link goes ("tuni.fi/en" works without https://), or null for a plain note. */
export const hrefOf = (l: string): string | null =>
  /^https?:\/\/\S/i.test(l) ? l : /^[\w-]+(\.[\w-]+)*\.[a-z]{2,}([/?#]\S*)?$/i.test(l) ? `https://${l}` : null;
