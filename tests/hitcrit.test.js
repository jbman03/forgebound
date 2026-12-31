import { test } from 'node:test';
import assert from 'node:assert/strict';
import { createBattle, performAction, hitChance } from '../rules/combat.js';
import { createRng } from '../rules/rng.js';
import { attackMult, blockFraction, attackEdge, blockEdge } from '../rules/timing.js';

const stats = (o = {}) => ({ maxHp: 1e6, maxMp: 50, atk: 40, matk: 40, def: 0, mdef: 0, speed: 10, crit: 0, ...o });
const fighter = (id, side, o) => ({ id, name: id, side, level: 1, stats: stats(o), hp: 1e6, mp: 50, skills: ['jab'] });
const jab = { id: 'jab', kind: 'physical', mult: 1, mp: 0, target: 'enemy', status: { id: 'slow', turns: 2, chance: 1, power: 0 } };
const swing = (seed, edge, hero = {}, action = { type: 'attack' }) => {
  const b = createBattle({ player: fighter('hero', 'player', hero), enemies: [fighter('e0', 'enemy', { speed: 5 })], rng: createRng(seed), skills: [jab] });
  return { b, events: performAction(b, action, 1, edge).events };
};
const count = (kind, edge, hero, n = 2000) => { let c = 0; for (let s = 1; s <= n; s++) if (swing(s * 7919, edge, hero).events.some((e) => (kind === 'crit' ? e.crit : e.kind === kind))) c++; return c / n; };

test('hit chance follows speed and stays between 80% and 98%', () => {
  const at = (a, b) => hitChance({ stats: { speed: a } }, { stats: { speed: b } });
  assert.equal(at(10, 10), 0.94); assert.equal(at(99, 1), 0.98); assert.equal(at(1, 99), 0.8);
});
test('misses happen at the expected rate, deal nothing and apply no status', () => {
  const r = count('miss'); assert.ok(r > 0.005 && r < 0.04, `${r}`);
  let seen = 0;
  for (let s = 1; s < 3000 && !seen; s++) {
    const { b, events } = swing(s * 31, {}, {}, { type: 'skill', skillId: 'jab' });
    if (!events.some((e) => e.kind === 'miss')) continue;
    seen++; assert.equal(b.combatants[1].hp, 1e6); assert.deepEqual(b.combatants[1].statuses, {}); assert.ok(!events.some((e) => e.kind === 'damage'));
  }
  assert.ok(seen);
});
test('perfect taps never miss and crit more; perfect blocks stop crits', () => {
  assert.equal(count('miss', attackEdge('perfect'), { speed: 1 }), 0);
  const base = count('crit', {}, { crit: 0.05 }), perfect = count('crit', attackEdge('perfect'), { crit: 0.05 });
  assert.ok(base > 0.03 && base < 0.07, `${base}`); assert.ok(perfect > 0.16 && perfect < 0.24, `${perfect}`);
  assert.equal(count('crit', blockEdge('perfect'), { crit: 0.5 }), 0);
});
test('AUTO gets no tap bonuses and never beats any manual result', () => {
  assert.equal(attackMult('auto'), 1); assert.equal(blockFraction('auto'), 0); assert.deepEqual(attackEdge('auto'), {});
  for (const g of ['perfect', 'good', 'average', 'miss']) { assert.ok(attackMult(g) >= attackMult('auto')); assert.ok(blockFraction(g) >= blockFraction('auto')); }
});
