// Self-check for src/lib/copy-name.ts. Run: node --experimental-strip-types scripts/check-copy-name.ts
import assert from 'node:assert/strict';
import { copyName } from '../src/lib/copy-name.ts';

assert.equal(copyName('CV', ['CV']), 'CV (copy)');
assert.equal(copyName('CV', ['CV', 'CV (copy)']), 'CV (copy 2)');
assert.equal(copyName('CV (copy)', ['CV', 'CV (copy)']), 'CV (copy 2)');
assert.equal(copyName('CV (2026)', []), 'CV (2026) (copy)');
console.log('copy-name ok');
