// Notes on an application: several notes, each with a title, text and any links pasted into it. Kept as plain text in
// one Notion column ("## Title", then the text) so it reads well there too. Check: scripts/check-app-notes.ts.
export type Note = { title: string; text: string };

/** Text before the first "## " line is a note without a title, so anything typed in Notion shows up as well. */
export function parseNotes(text: string): Note[] {
  const out: Note[] = [];
  let lines: string[] = [], title: string | null = null;
  const end = () => { const body = lines.join('\n').replace(/^\n+|\s+$/g, ''); if (title || body) out.push({ title: title ?? '', text: body }); lines = []; };
  for (const l of text.replace(/\r\n?/g, '\n').split('\n')) {
    const head = l.match(/^##(?: (.*)|)$/);
    if (head) { end(); title = (head[1] ?? '').trim(); } else lines.push(l);
  }
  end();
  return out;
}
// ponytail: a line of the text that itself starts with "## " becomes its own note on the next load; nothing is lost.
export const formatNotes = (notes: Note[]): string =>
  notes.filter((n) => n.title.trim() || n.text.trim()).map((n) => `## ${n.title.trim()}\n${n.text.replace(/\s+$/, '')}`.trimEnd()).join('\n\n');

/** The web addresses in a text, once each, without the full stop or bracket that follows them. */
export const linksIn = (text: string): string[] =>
  [...new Set((text.match(/(?:https?:\/\/|www\.)[^\s<>"]+/gi) ?? []).map((l) => {
    let u = l.replace(/[.,;:!?'’]+$/, '');
    while (/[)\]]$/.test(u) && u.split(u.at(-1) === ')' ? '(' : '[').length < u.split(u.at(-1)!).length) u = u.slice(0, -1).replace(/[.,;:!?]+$/, '');
    return u;
  }))];
