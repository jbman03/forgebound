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
