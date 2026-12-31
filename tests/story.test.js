import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { newGameState, serialize, deserialize, SCENE_KEYS } from '../rules/save.js';
import { lineFor, hasNews, heard, nextScene, seeScene, holds } from '../rules/story.js';
import { addMomentum, MOMENTUM_MAX, FINISHER_MULT } from '../rules/momentum.js';
import { asElite, rollElite, ELITES } from '../rules/elites.js';
import { wearBest, reforgeAll, junk, salvageJunk } from '../rules/tidy.js';
import { createBattle, performAction, chooseEnemyAction, startTurn, currentActor } from '../rules/combat.js';
import { reachable } from '../rules/areas.js';
import { itemLevel, isEquipped } from '../rules/crafting.js';

const load = (n) => JSON.parse(readFileSync(`data/${n}.json`, 'utf8'));
const story = load('story'), recipes = load('recipes'), R = Object.fromEntries(recipes.map((r) => [r.id, r]));
const fresh = (o = {}) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), ...o });
const at = (done, active = {}) => fresh({ quests: { active, done } });

test('story data: speakers, art, places and conditions are all real, and text fits the box', () => {
  const frames = JSON.parse(readFileSync('assets/manifest.json')).frames, towns = Object.fromEntries(['millbrook', 'thornhollow'].map((t) => { const z = load(`zones/${t}`); return [t, { z, seen: reachable(z, z.playerStart) }]; })), stands = (p, t = p.town || 'millbrook') => towns[t].seen.has(p.y * towns[t].z.width + p.x), quests = new Set(load('quests').map((q) => q.id));
  const who = new Set([...story.npcs.map((n) => n.id), 'vorl', 'journal']), when = [...story.npcs.flatMap((n) => n.lines.map((l) => l.when)), ...story.scenes.map((s) => s.when)].filter(Boolean);
  for (const n of story.npcs) { assert.ok(n.sprite in frames, n.sprite); assert.ok(stands(n) && (!n.also || stands(n.also)), `${n.id} stands somewhere reachable`); assert.equal(n.lines.at(-1).when, undefined, `${n.id} always has something to say`); }
  for (const w of when) { const [k, a] = w.split(':'); assert.ok(['done', 'active', 'cleared', 'secret', 'depth', 'level', 'second', 'forged'].includes(k), w); if (k === 'done' || k === 'active') assert.ok(quests.has(a), w); }
  for (const s of story.scenes) for (const l of s.lines) { assert.ok(who.has(l.who), l.who); assert.ok(l.text.length <= 210, `${s.id}: ${l.text.length}`); }
  for (const n of story.npcs) for (const l of n.lines) for (const t of l.text) assert.ok(t.length <= 210, `${n.id}: ${t.length}`);
  assert.deepEqual(SCENE_KEYS, story.scenes.map((s) => (s.when ? { id: s.id, when: s.when } : { id: s.id })));
  for (const q of load('quests').filter((x) => x.main)) assert.ok(story.scenes.some((s) => s.when === `done:${q.id}`), `${q.id} has a scene`);
});
test('scenes play once, in order', () => {
  let s = at(['m1', 'm2']), order = []; for (let n; (n = nextScene(s, story.scenes));) { order.push(n.id); s = seeScene(s, n.id); }
  assert.deepEqual(order, ['start', 'm1', 'm2']); assert.equal(seeScene(s, 'm1'), s);
});
test('townspeople say new things as the story moves, and the mark clears once heard', () => {
  const tess = story.npcs.find((n) => n.id === 'tess'), a = at([]), b = at(['m1'], { m2: 0 }), c = at(['m1', 'm2']);
  assert.equal(new Set([a, b, c].map((s) => lineFor(s, tess).text[0])).size, 3); assert.ok(hasNews(a, tess)); const h = heard(a, tess); assert.ok(!hasNews(h, tess)); assert.ok(hasNews({ ...h, quests: c.quests }, tess));
  assert.ok(holds(fresh({ riftDepth: 2 }), 'depth:1')); assert.ok(!holds(fresh(), 'depth:1'));
});
test('older saves land in the right part of the story and get the new settings', () => {
  const o = JSON.parse(serialize(at(['m1', 'm2', 'm3']))); delete o.scenesSeen; delete o.talked; delete o.settings.sound; delete o.settings.speed;
  const s = deserialize(JSON.stringify(o)); assert.equal(nextScene(s, story.scenes).id, 'm3'); assert.equal(s.settings.sound, 'on'); assert.equal(s.settings.speed, 1); assert.deepEqual(deserialize(serialize(s)), s);
});
test('momentum fills from good taps, drops on misses, and AUTO never builds it', () => {
  let m = 0; for (const g of ['good', 'perfect', 'parry']) m = addMomentum(m, g); assert.equal(m, 5); assert.equal(addMomentum(m, 'miss'), 4); assert.equal(addMomentum(m, 'parry'), MOMENTUM_MAX); assert.equal(addMomentum(0, 'miss'), 0); assert.equal(addMomentum(3, 'auto'), 3);
});
const st = { maxHp: 1000, maxMp: 0, atk: 100, matk: 10, def: 0, mdef: 0, speed: 5, crit: 0 };
const calm = () => ({ ...createRng(1), chance: () => false, next: () => 0.5 });
const duel = () => createBattle({ player: { id: 'hero', name: 'h', side: 'player', level: 1, stats: { ...st, speed: 9 }, hp: 1000, mp: 0, skills: [] }, enemies: [{ id: 'e0', name: 'e', side: 'enemy', boss: true, level: 1, stats: st, hp: 1000, mp: 0, skills: [] }], rng: calm() });
test('guardians warn before a heavy blow; stunning one mid wind-up cancels it', () => {
  const b = duel(), kinds = [];
  for (let i = 0; i < 16; i++) { startTurn(b); const a = currentActor(b); if (a.side === 'player') performAction(b, { type: 'defend' }); else { const act = chooseEnemyAction(b, b.rng); kinds.push(act.type); b.defending = {}; b.combatants[0].hp = 1000; performAction(b, act); } }
  assert.deepEqual(kinds, ['attack', 'attack', 'windup', 'heavy', 'attack', 'attack', 'windup', 'heavy']);
  const c = duel(); performAction(c, { type: 'defend' }); performAction(c, { type: 'windup' }); assert.ok(c.combatants[1].charged);
  c.combatants[1].statuses.stun = { turns: 1, power: 0 }; performAction(c, { type: 'defend' }); const r = startTurn(c); assert.ok(r.events.some((e) => e.kind === 'interrupted')); assert.ok(!c.combatants[1].charged);
});
test('a finisher hits hard and never misses', () => { const b = duel(); b.rng.chance = () => true; const r = performAction(b, { type: 'finisher', mult: FINISHER_MULT, targetId: 'e0' }); assert.ok(!r.events.some((e) => e.kind === 'miss')); assert.ok(b.combatants[1].hp <= 1000 - 250); });
test('elites are rare, tougher and worth more; guardians and new heroes never meet one by accident', () => {
  const rat = load('monsters').find((m) => m.id === 'field_rat'), grask = load('monsters').find((m) => m.id === 'grask'); let n = 0;
  for (let i = 1; i <= 4000; i++) { if (rollElite(rat, 10, createRng(i * 7919))) n++; assert.equal(rollElite(grask, 10, createRng(i)), null); assert.equal(rollElite(rat, 1, createRng(i)), null); }
  assert.ok(n > 200 && n < 370, `${n}`); for (const k of Object.keys(ELITES)) { const e = asElite(rat, k); assert.ok(e.base.VIT > rat.base.VIT && e.xp > rat.xp && e.gold[0] > rat.gold[0] && e.id === rat.id); } assert.equal(asElite(rat, null), rat);
});
test('bag helpers: wear best picks usable gear, reforge all raises worn gear, junk spares what matters', () => {
  const it = (id, recipe, grade, o = {}) => ({ id, recipe, grade, plus: 0, affixes: [], ...o });
  let s = fresh({ level: 12, gold: 9999, materials: { scrap_iron: [30, 0, 0, 0], rough_hide: [9, 0, 0, 0] }, nextItemId: 9, items: [it(0, 'warrior_w1', 0), it(1, 'warrior_w2', 2), it(2, 'mage_w2', 3), it(3, 'warrior_w2', 5, { lv: 40 }), it(4, 'hide_cap', 0), it(5, 'iron_helm', 1), it(6, 'grask_eye', 3)] });
  s = wearBest(s, R).state; assert.equal(s.equipped.weapon, 1); assert.equal(s.equipped.head, 5); assert.equal(s.equipped.charm, 6); assert.equal(wearBest(s, R).changed, 0);
  assert.deepEqual(junk(s, R).map((i) => i.id), [0, 4]); const t = salvageJunk(s, R); assert.equal(t.items.length, 5);
  const u = reforgeAll(t, R); assert.equal(u.done, 3); assert.ok(u.state.items.filter((i) => isEquipped(u.state, i.id)).every((i) => itemLevel(i, R[i.recipe]) === 12));
});
