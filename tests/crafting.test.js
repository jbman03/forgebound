import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { deriveStats } from '../rules/stats.js';
import { newGameState, serialize, deserialize } from '../rules/save.js';
import { AREAS, buildArea } from '../rules/areas.js';
import * as C from '../rules/crafting.js';

const load = (n) => JSON.parse(readFileSync(`data/${n}.json`, 'utf8'));
const recipes = load('recipes'), R = Object.fromEntries(recipes.map((r) => [r.id, r]));
const fresh = (o = {}) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), ...o });
const rich = (o = {}) => fresh({ level: 10, gold: 9999, materials: Object.fromEntries(load('materials').map((m) => [m.id, [30, 30, 30, 30]])), ...o });
const seq = (...v) => { const r = createRng(1); const n = r.next; r.next = () => (v.length ? v.shift() : n()); return r; };

test('recipes: every material has a source, every class has a level 1 weapon, icons exist', () => {
  const mats = new Set(load('materials').map((m) => m.id)), z = { nodes: [...load('zones/millbrook').nodes, ...AREAS.flatMap((a) => buildArea(a, a.seed || 7).nodes)] }, frames = JSON.parse(readFileSync('assets/manifest.json')).frames;
  const sources = new Set([...z.nodes.map((n) => n.material), ...load('monsters').flatMap((m) => m.drops.map((d) => d.id))]);
  for (const m of mats) assert.ok(sources.has(m), m);
  for (const n of z.nodes) assert.ok(`node_${n.material}` in frames);
  for (const r of recipes) {
    assert.ok(C.SLOTS.includes(r.slot)); assert.ok(`icon_${r.icon}` in frames, r.icon);
    for (const id of Object.keys(r.needs)) assert.ok(mats.has(id), id);
  }
  for (const c of load('classes')) assert.ok(recipes.some((r) => r.classId === c.id && r.slot === 'weapon' && r.level === 1), c.id);
});

test('gathering adds materials, gathering XP and a cooldown', () => {
  const node = { id: 'copper_ore_0', material: 'copper_ore' }, s0 = fresh();
  const { state: s, find } = C.gather(s0, node, createRng(3), 1000);
  assert.equal(C.haveMaterial(s, 'copper_ore'), find.qty); assert.equal(s.professions.gathering, 20); assert.equal(s.path.gathered, find.qty);
  assert.equal(C.nodeReady(s, node.id, 1001), false); assert.equal(C.nodeReady(s, node.id, 1000 + C.NODE_RESPAWN_MS), true);
  assert.equal(C.nodeReady(s, node.id, -1e9), true, 'clock moved back');
  assert.deepEqual(s0.materials, {}, 'input untouched');
});

test('loot merges stacks and respects chance', () => {
  const def = { drops: [{ id: 'x', chance: 1, qty: [1, 1], bonus: 1 }, { id: 'y', chance: 0, qty: [1, 1] }] };
  assert.deepEqual(C.rollLoot([def, def], createRng(1)), [{ id: 'x', quality: 3, qty: 2 }]);
  assert.deepEqual(C.rollLoot([{}], createRng(1)), []);
});

test('best and lowest pick different stacks; short stock returns null', () => {
  const s = fresh({ materials: { a: [2, 0, 0, 2] } });
  assert.deepEqual(C.pickMaterials(s, { a: 3 }, 'best'), { picks: { a: [1, 0, 0, 2] }, avg: 2 });
  assert.deepEqual(C.pickMaterials(s, { a: 3 }, 'lowest').picks, { a: [2, 0, 0, 1] });
  assert.equal(C.pickMaterials(s, { a: 5 }), null); assert.equal(C.pickMaterials(s, { b: 1 }), null);
});

test('grade odds always total 1 and improve with materials, skill and hammering', () => {
  const up = (o) => { const c = C.gradeChances(o); assert.ok(Math.abs(c.reduce((a, b) => a + b) - 1) < 1e-9); assert.ok(c.every((x) => x >= 0)); return c[1] + 2 * c[2] + 3 * c[3]; };
  for (let avg = 0; avg <= 3; avg += 0.5) for (let sm = 1; sm <= 15; sm++) for (const anvil of [0, 15, 30]) up({ avg, smithing: sm, anvil });
  const base = up({ avg: 1, smithing: 3, anvil: 15 });
  assert.ok(up({ avg: 2, smithing: 3, anvil: 15 }) > base); assert.ok(up({ avg: 1, smithing: 8, anvil: 15 }) > base); assert.ok(up({ avg: 1, smithing: 3, anvil: 30 }) > base);
  assert.equal(C.gradeChances({ avg: 0, smithing: 1, anvil: 0 })[3], 0, 'no epics from junk');
});

test('crafting spends materials, makes an item with one bonus per grade, and trains smithing', () => {
  const s0 = rich(), { state: s, item } = C.craft(s0, R.warrior_w1, { anvil: 30, rng: seq(0) });
  assert.equal(item.grade, 3); assert.equal(item.affixes.length, 3); assert.equal(new Set(item.affixes.map((a) => a.stat)).size, 3);
  assert.equal(C.haveMaterial(s, 'copper_ore'), 116); assert.equal(s.professions.smithing, 30); assert.equal(s.path.crafts.weapon, 1);
  assert.equal(C.craft(s0, R.warrior_w1, { rng: seq(0.9999) }).item.grade, 0);
});

test('crafting is blocked for the wrong class, low level, full bag or missing materials', () => {
  assert.match(C.craftProblem(rich(), R.mage_w1), /class/); assert.match(C.craftProblem(rich({ level: 1 }), R.warrior_w2), /level 5/);
  assert.match(C.craftProblem(fresh(), R.warrior_w1), /materials/); assert.equal(C.craftProblem(rich(), R.warrior_w1), null);
  assert.match(C.craftProblem(rich({ items: new Array(C.BAG_LIMIT).fill({}) }), R.warrior_w1), /full/);
  assert.throws(() => C.craft(fresh(), R.warrior_w1, { rng: createRng(1) }));
});

test('worn gear raises stats; taking it off restores them', () => {
  let { state: s, item } = C.craft(rich(), R.warrior_w1, { rng: seq(0.9999) });
  const w = load('classes')[0], st = (x) => deriveStats(w, 10, x.alloc, C.gearTotals(x, R));
  const bare = st(s).atk; s = C.equip(s, item.id, R);
  assert.equal(st(s).atk, bare + 4); assert.equal(st(C.unequip(s, 'weapon')).atk, bare);
  assert.throws(() => C.equip({ ...s, classId: 'mage' }, item.id, R)); assert.throws(() => C.salvage(s, item.id, R), /off/);
});

test('every upgrade of every item raises its main stat, costs gold, and stops at the cap', () => {
  for (const r of recipes) {
    let s = rich({ items: [{ id: 0, recipe: r.id, grade: 0, plus: 0, affixes: [] }], nextItemId: 1 }), main = Object.keys(r.stats)[0], last = r.stats[main];
    for (let p = 1; p <= 5; p++) {
      const g = s.gold; s = C.upgrade(s, 0, R); const v = C.itemStats(s.items[0], r)[main];
      assert.ok(v > last, `${r.id} +${p}`); assert.ok(s.gold < g); last = v;
    }
    assert.match(C.upgradeProblem(s, 0, R), /Fully/); assert.doesNotMatch(C.upgradeProblem({ ...s, difficulty: 'hard' }, 0, R) || '', /Fully/);
  }
});

test('salvage never returns more than was spent', () => {
  for (const r of recipes.filter((x) => !x.unique)) {
    const { state: s, finds } = C.salvage(rich({ items: [{ id: 0, recipe: r.id, grade: 1, plus: 0, affixes: [] }], nextItemId: 1 }), 0, R);
    assert.equal(s.items.length, 0); assert.ok(finds.length); for (const f of finds) assert.ok(f.qty <= r.needs[f.id]);
  }
});

test('saves: gear round-trips, old saves load, damaged gear is rejected', () => {
  let { state: s, item } = C.craft(rich(), R.warrior_w1, { anvil: 30, rng: seq(0) }); s = C.equip(s, item.id, R);
  assert.deepEqual(deserialize(serialize(s)), s);
  const old = JSON.parse(serialize(fresh()));
  for (const k of Object.keys(C.emptyCraftState())) delete old[k]; delete old.path.crafts; delete old.path.gathered;
  assert.deepEqual(deserialize(JSON.stringify(old)).equipped, C.emptyEquip());
  for (const f of [(o) => { o.items[0].grade = 9; }, (o) => { o.equipped.weapon = 77; }, (o) => { o.materials.flax = [1]; }, (o) => { o.professions = null; }, (o) => { o.items.push(o.items[0]); }, (o) => { delete o.equipped.head; }]) {
    const o = JSON.parse(serialize(s)); f(o); assert.throws(() => deserialize(JSON.stringify(o)), (e) => e.reason === 'corrupt');
  }
});

test('off-hand gear: every class has three, shields raise blocking, daggers widen the parry line, both capped', () => {
  for (const c of load('classes')) assert.equal(recipes.filter((r) => r.slot === 'offhand' && r.classId === c.id).length, 3, c.id);
  const wear = (classId, id, grade, plus) => C.blockBonus(C.gearTotals(fresh({ classId, items: [{ id: 0, recipe: id, grade, plus, affixes: [] }], equipped: { ...C.emptyEquip(), offhand: 0 } }), R));
  assert.deepEqual(wear('warrior', 'warrior_o1', 0, 0), { block: 0.05, parryMs: 0 }); assert.equal(wear('warrior', 'warrior_o2', 5, 10).block, 0.35);
  assert.equal(wear('rogue', 'rogue_o1', 0, 0).parryMs, 6); assert.equal(wear('rogue', 'rogue_o2', 5, 10).parryMs, 40);
  const old = JSON.parse(serialize(fresh())); delete old.equipped.offhand; assert.equal(deserialize(JSON.stringify(old)).equipped.offhand, null);
});

test('bonus stats suit the class: fighters never roll INT, casters still can', () => {
  const stats = (cls) => { const seen = new Set(); for (let i = 1; i < 400; i++) for (const a of C.rollAffixes(5, 10, createRng(i * 7919), cls)) seen.add(a.stat); return seen; };
  for (const c of ['warrior', 'ranger', 'rogue']) assert.ok(!stats(c).has('INT'), c); for (const c of ['mage', 'cleric', 'warden']) assert.ok(stats(c).has('INT'), c);
});
