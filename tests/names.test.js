import { test } from 'node:test';
import assert from 'node:assert/strict';
import { cleanName } from '../rules/names.js';

test('trims and collapses spaces', () => {
  assert.deepEqual(cleanName('  Bram   Ashfield '), { ok: true, value: 'Bram Ashfield' });
});
test('allows accented letters and numbers', () => {
  assert.equal(cleanName('Éowyn 2').ok, true);
});
test('rejects empty, too long, or symbols', () => {
  assert.equal(cleanName('   ').ok, false);
  assert.equal(cleanName('a'.repeat(17)).ok, false);
  assert.equal(cleanName('<script>').ok, false);
  assert.match(cleanName('').error, /name/i);
});

test('every random name is valid, and rolling again always changes it', async () => {
  const { FIRST_NAMES, LAST_NAMES, randomName, cleanName: clean } = await import('../rules/names.js');
  for (const a of FIRST_NAMES) for (const b of LAST_NAMES) { const r = clean(`${a} ${b}`); assert.ok(r.ok, `${a} ${b}`); assert.equal(r.value, `${a} ${b}`); }
  let last = ''; for (let i = 0; i < 2000; i++) { const n = randomName(last); assert.notEqual(n, last); last = n; }
});
