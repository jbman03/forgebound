import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { newGameState, serialize, deserialize } from '../rules/save.js';
import { AREAS, BLOCKING, areaOf, buildArea, reachable, isUnlocked, clearArea, findRift, openChest, SECRETS, secretSpot, secretLoot, finishSecret } from '../rules/areas.js';
import { winRate, kit, DATA } from '../tools/sim.mjs';

const recipes = JSON.parse(readFileSync('data/recipes.json', 'utf8'));
const fresh = (o = {}) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), ...o });

function check(def, z, label) {
  const open = reachable(z, z.playerStart), has = (p) => open.has(p.y * z.width + p.x);
  assert.ok(has(z.backGate), `${label} back gate`); assert.ok(has(z.endGate), `${label} end gate`);
  // the only way to the end gate is through the guardian's arena
  const guard = z.spawns.find((s) => s.guardian); assert.deepEqual(guard.fixed, def.guardian); assert.ok(z.endGate.x - guard.area.x < 9);
  for (const s of z.spawns) {
    let n = 0; for (let y = s.area.y; y < s.area.y + s.area.h; y++) for (let x = s.area.x; x < s.area.x + s.area.w; x++) n += has({ x, y }) ? 1 : 0;
    assert.ok(n >= 12, `${label} ${s.packId} has ${n} open tiles`);
    assert.ok(s.area.x > z.playerStart.x + 3, `${label} ${s.packId} too close to the start`);
    for (const m of s.monsterIds) assert.ok(DATA.monsters.some((d) => d.id === m), m);
  }
  assert.equal(z.nodes.length, Object.values(def.nodes).reduce((a, b) => a + b), `${label} nodes`);
  for (const n of z.nodes) assert.ok(has(n), n.id);
  if (def.rift) assert.ok(has(z.riftGate), `${label} rift gate`);
  z.layers.ground.forEach((t, i) => assert.equal(z.layers.collide[i], +BLOCKING.includes(t)));
}
test('every area can be finished, and is the same each time', () => {
  for (const a of AREAS.filter((x) => !x.isRift)) { const z = buildArea(a); check(a, z, a.id); assert.deepEqual(buildArea(a), z); }
});
test('500 random rifts can all be finished', () => { const r = areaOf('1-R'); for (let s = 1; s <= 500; s++) check(r, buildArea(r, s * 7919), `rift seed ${s}`); });
test('areas open one at a time; the rift opens once found', () => {
  const W1 = AREAS.filter((a) => a.id[0] === '1'); let s = fresh(); assert.deepEqual(W1.map((a) => isUnlocked(s, a.id)), [true, false, false, false]);
  s = clearArea(s, '1-1'); assert.deepEqual(W1.map((a) => isUnlocked(s, a.id)), [true, true, false, false]);
  s = findRift(clearArea(s, '1-2'), '1-R'); assert.ok(W1.every((a) => isUnlocked(s, a.id))); assert.ok(AREAS.filter((a) => a.id[0] === '2').every((a) => !isUnlocked(s, a.id)));
  const two = { ...s, quests: { active: {}, done: ['m5'] } }; assert.ok(isUnlocked(two, 'thornhollow') && isUnlocked(two, '2-1') && !isUnlocked(two, '2-2')); assert.ok(!isUnlocked(s, 'thornhollow'));
  assert.equal(clearArea(s, '1-1'), s, 'no duplicates'); assert.deepEqual(deserialize(serialize(s)), s);
});
test('saves from the old single map move to town and keep what they earned', () => {
  const old = (quests, extra = {}) => { const o = JSON.parse(serialize(fresh({ quests, ...extra }))); for (const k of ['cleared', 'riftFound', 'riftSeed']) delete o[k]; o.pos = { zone: 'greenvale', x: 900, y: 500 }; o.respawn = { zone: 'greenvale', x: 5, y: 5 }; return deserialize(JSON.stringify(o)); };
  const a = old({ active: { m1: 2 }, done: [] }); assert.deepEqual(a.pos, { zone: 'millbrook', x: null, y: null }); assert.deepEqual(a.cleared, []);
  assert.deepEqual(old({ active: { m4: 1 }, done: ['m1', 'm2', 'm3'] }).cleared, ['1-1', '1-2']);
  assert.deepEqual(old({ active: {}, done: ['m5'] }).cleared, ['1-1', '1-2', '1-3']);
});
test('rift chests always hold usable gear, Rare or better, within the difficulty', () => {
  const byId = Object.fromEntries(recipes.map((r) => [r.id, r]));
  for (const cap of [2, 3, 4, 5]) for (let i = 1; i < 200; i++) {
    const { item } = openChest(fresh(), recipes, cap, createRng(i * 7919)), r = byId[item.recipe];
    assert.ok(item.grade >= 2 && item.grade <= cap); assert.ok(!r.unique && (!r.classId || r.classId === 'warrior')); assert.equal(item.affixes.length, item.grade);
  }
});
test('guardians get harder in order, and every class can beat them at the right level by hand', () => {
  const avg = (lv, pack, gear) => DATA.classes.map((c) => winRate(c.id, lv, pack, 100, gear ? kit(c.id, lv, ...gear) : {}, 'manual').win).reduce((a, b) => a + b) / 6;
  const at = Object.fromEntries(AREAS.map((a) => [a.id, a.guardian]));
  for (const c of DATA.classes) {
    const w = (lv, id, g) => winRate(c.id, lv, at[id], 100, kit(c.id, lv, ...g), 'manual').win;
    assert.ok(w(3, '1-1', [0, 0]) >= 0.7, `${c.id} 1-1 ${w(3, '1-1', [0, 0])}`);
    assert.ok(w(5, '1-2', [0, 1]) >= 0.7, `${c.id} 1-2 ${w(5, '1-2', [0, 1])}`);
    assert.ok(w(10, '1-R', [2, 3]) >= 0.6, `${c.id} 1-R ${w(10, '1-R', [2, 3])}`);
  }
  const same = AREAS.filter((a) => a.id[0] === '1').map((a) => avg(6, a.guardian, [0, 0])); for (let i = 1; i < same.length; i++) assert.ok(same[i] <= same[i - 1], `${same}`);
});

test('secret hollows can be finished; the bush is always reachable, off the road and in an open area', () => {
  for (const d of SECRETS) { const z = buildArea(d); check(d, z, d.id); assert.equal(z.spawns.length, 3, 'two small batches and the keeper'); }
  const cache = {}, zoneOf = (id) => (cache[id] ??= buildArea(areaOf(id))), all = findRift(clearArea(clearArea(fresh(), '1-1'), '1-2'), '1-R'), areas = new Set();
  for (let i = 1; i <= 400; i++) {
    assert.equal(secretSpot(fresh({ secretSeed: i * 7919 }), zoneOf).area, '1-1', 'only the open area at first');
    const s = secretSpot({ ...all, secretSeed: i * 7919 }, zoneOf), z = zoneOf(s.area); areas.add(s.area);
    assert.ok(reachable(z, z.playerStart).has(s.y * z.width + s.x)); assert.notEqual(z.layers.ground[s.y * z.width + s.x], 2);
    for (const n of z.nodes) assert.ok(Math.hypot(n.x - s.x, n.y - s.y) >= 3);
  }
  assert.equal(areas.size, 3);
});
test('secret loot: always gear the first time, about a third of the time after; the bush moves', () => {
  for (let i = 1; i < 60; i++) { const x = secretLoot(fresh(), recipes, 3, 1, createRng(i * 7919)); assert.ok(x.item.grade >= 2); }
  let got = 0; for (let i = 1; i <= 2000; i++) { const x = secretLoot(fresh({ secretsFound: 1 }), recipes, 5, 2, createRng(i * 7919)); if (x.item) { got++; assert.ok(x.item.grade >= 1); } }
  assert.ok(got > 560 && got < 840, `${got}`);
  const s = fresh(), t = finishSecret(s, createRng(5)); assert.notEqual(t.secretSeed, s.secretSeed); assert.equal(t.secretsFound, 1); assert.deepEqual(deserialize(serialize(t)), t);
});
test('secret keepers are one level above their area guardian, harder, and beatable by hand', () => {
  const lv = (id) => DATA.monsters.find((m) => m.id === id).level;
  [[4, [0, 0]], [6, [1, 1]], [9, [1, 3]], [14, [2, 2]], [17, [2, 2]], [20, [2, 3]]].forEach(([l, g], i) => {
    const d = SECRETS[i]; assert.equal(lv(d.guardian[0]), lv(areaOf(d.parent).guardian[0]) + 1);
    for (const c of DATA.classes) { const win = winRate(c.id, l, d.guardian, 100, kit(c.id, l, ...g), 'manual').win; assert.ok(win >= 0.6, `${c.id} ${d.id} ${win}`); }
  });
});
