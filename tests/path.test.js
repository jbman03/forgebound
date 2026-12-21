import { test } from 'node:test';
import assert from 'node:assert/strict';
import { recordPath } from '../rules/path.js';

const fresh = () => ({ damageTaken: 0, damageAvoided: 0, kills: {}, weapons: {} });
const familyOf = (id) => (id === 'rat' ? 'beast' : 'other');

test('status tick damage to the hero counts as damage taken', () => {
  const p = fresh();
  recordPath(p, [{ kind: 'status_tick', targetId: 'hero', status: 'poison', amount: 10 }], { familyOf });
  assert.equal(p.damageTaken, 10);
});

test('regen ticks do not count as damage taken', () => {
  const p = fresh();
  recordPath(p, [{ kind: 'status_tick', targetId: 'hero', status: 'regen', amount: 10 }], { familyOf });
  assert.equal(p.damageTaken, 0);
});

test('a monster killed by a poison tick counts as a kill for its family', () => {
  const p = fresh();
  recordPath(p, [{ kind: 'status_tick', targetId: 'rat', status: 'poison', amount: 9 },
    { kind: 'defeated', actorId: 'rat', targetId: 'rat' }], { familyOf });
  assert.equal(p.kills.beast, 1);
});

test('direct hits still count, and blocking still counts avoided damage', () => {
  const p = fresh();
  recordPath(p, [{ kind: 'damage', actorId: 'rat', targetId: 'hero', amount: 6 }], { familyOf, blocked: 0.5 });
  assert.equal(p.damageTaken, 6);
  assert.equal(p.damageAvoided, 6);
});
