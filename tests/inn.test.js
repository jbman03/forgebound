import { test } from 'node:test';
import assert from 'node:assert/strict';
import { restAtInn } from '../rules/inn.js';
import { newGameState } from '../rules/save.js';

test('resting at the inn restores HP and MP and sets the respawn point', () => {
  const s = newGameState({ name: 'A', classId: 'warrior', seed: 1 });
  s.hp = 12; s.mp = 3;
  const r = restAtInn(s, { zone: 'greenvale', x: 120, y: 264 });
  assert.equal(r.hp, null); assert.equal(r.mp, null);
  assert.deepEqual(r.respawn, { zone: 'greenvale', x: 120, y: 264 });
});
