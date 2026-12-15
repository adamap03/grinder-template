// Self-check for firm matching: node --experimental-strip-types scripts/check-firm-key.ts
import assert from 'node:assert/strict';
import { firmKey, hostOf, courseKey } from '../src/lib/firm-key.ts';
const same = [['G GC Robertson & Associates', 'GC Robertson & Associates'], ['Anthony P Davies Associates', 'Anthony Davies Associates'], ['B Bayne Stevenson Associates', 'Bayne Stevenson Associates'],
  ['Tweddell & Slater', 'Tweddell and Slater Ltd'], ['Alan Baxter Partnership LLP', 'alan baxter partnership'], ['CRA (Edinburgh)', 'CRA Edinburgh']];
for (const [a, b] of same) assert.equal(firmKey(a!), firmKey(b!), `${a} = ${b}`);
assert.notEqual(firmKey('Doran Consulting'), firmKey('Goodson Associates'));
assert.equal(hostOf('https://www.willrudd.com/'), 'willrudd.com');
console.log('firm-key ok');
import { sameFirm } from '../src/lib/firm-key.ts';
assert.ok(sameFirm('Narro', 'Narro Associates'));
assert.ok(sameFirm('price and myers', 'Price & Myers LLP'));
assert.ok(!sameFirm('Arup', 'Arupa Design'));
assert.ok(!sameFirm('AB', 'AB Design Solutions'), 'too short to match by prefix');
console.log('sameFirm ok');

{ const at = (n: string) => courseKey(n, 'Aarhus University');
  if (at('MSc in Civil and Architectural Engineering') !== at('Civil and Architectural Engineering')) throw new Error('courseKey: MSc prefix');
  if (at('Master of Science (MSc) in Civil Engineering') !== at('Civil Engineering, M.Sc.')) throw new Error('courseKey: award spelling');
  if (at('MRes Civil Engineering') === at('MSc Civil Engineering')) throw new Error('courseKey: MRes is another course');
  console.log('courseKey ok'); }

import { saysFree } from '../src/lib/firm-key.ts';
for (const t of ["No tuition fee. Aalborg University classes EU/EEA citizens as 'non-fee-paying applicants'.", 'Free. Aarhus University says', 'No tuition fees for EU citizens']) assert.ok(saysFree(t), t);
for (const t of ['No tuition fee information found', 'No tuition fee listed', 'EUR 2,314 a year', 'Free for the first semester, then EUR 900', '']) assert.ok(!saysFree(t), t);
console.log('saysFree ok');
