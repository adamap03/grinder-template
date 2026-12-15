// Self-check for the two versions (src/lib/variant.ts): every tx() text has an education wording, and none is unused.
// Run: node --experimental-strip-types scripts/check-variant.ts
import assert from 'node:assert/strict';
import fs from 'node:fs';
import path from 'node:path';
import { EDU_TEXT } from '../src/lib/variant-text.ts';

const root = path.resolve(import.meta.dirname, '../src');
const files = (fs.readdirSync(root, { recursive: true }) as string[]).filter((f) => /\.tsx?$/.test(f) && !/variant/.test(f));
const used = new Set<string>();
for (const f of files) for (const m of fs.readFileSync(path.join(root, f), 'utf8').matchAll(/\btx\(("(?:[^"\\]|\\.)*")\)/g)) used.add(JSON.parse(m[1]!) as string);
assert.deepEqual([...used].filter((t) => !(t in EDU_TEXT)), [], 'tx() texts without education wording');
assert.deepEqual(Object.keys(EDU_TEXT).filter((t) => !used.has(t)), [], 'education wording no longer used');
console.log(`variant texts ok (${used.size})`);
