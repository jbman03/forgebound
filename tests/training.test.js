import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { newGameState, serialize, deserialize } from '../rules/save.js';
import * as T from '../rules/training.js';
import { fight, kit, DATA } from '../tools/sim.mjs';

const load = (n) => JSON.parse(readFileSync(`data/${n}.json`, 'utf8'));
const M = Object.fromEntries(load('monsters').map((m) => [m.id, m])), [warrior] = load('classes');
const fresh = (o = {}) => ({ ...newGameState({ name: 'A', classId: 'warrior', seed: 1 }), ...o }), all = (g) => Array(T.DRILL_TAPS).fill(g);

test('medals: each raises its stat once for good; repeats and worse runs change nothing', () => {
  let s = fresh(), r = T.finishDrill(s, 'strike', all('good'), warrior); assert.equal(r.score, 60); assert.equal(r.medal, 1); assert.equal(r.state.alloc.STR, s.alloc.STR + 1); s = r.state;
  assert.equal(T.finishDrill(s, 'strike', all('good'), warrior).gained, 0); r = T.finishDrill(s, 'strike', all('perfect'), warrior); assert.equal(r.gained, 2); assert.equal(r.state.alloc.STR, 3); s = r.state;
  r = T.finishDrill(s, 'strike', all('miss'), warrior); assert.equal(r.medal, 0); assert.equal(r.state.training.medals.strike, 3); assert.equal(r.state.training.best.strike, 100); assert.deepEqual(r.state.alloc, s.alloc);
  assert.equal(T.finishDrill(s, 'block', all('perfect'), warrior).state.alloc.VIT, 3); assert.equal(T.finishDrill(s, 'parry', all('parry'), warrior).state.alloc.DEX, 3); assert.equal(T.medalFor('parry', T.drillScore('parry', all('perfect'))), 1);
  assert.equal(T.drillScore('strike', all('average')), 0, 'timed taps off earns nothing'); assert.deepEqual(deserialize(serialize(s)), s);
});
test('older saves get an empty training record; damaged ones are caught', () => {
  const o = JSON.parse(serialize(fresh())); delete o.training; assert.deepEqual(deserialize(JSON.stringify(o)).training, T.emptyTraining()); assert.throws(() => deserialize(serialize(fresh({ training: { medals: {}, best: {}, arena: 0 } }))));
});
test('arena: every wave is a legal fight, guardians every fifth, and it only gets harder', () => {
  for (const done of [[], ['m5']]) for (const allies of [0, 1]) { const s = fresh({ level: 30, quests: { active: {}, done } }); for (let w = 1; w <= T.ARENA_MAX; w++) { const e = T.waveEnemies(s, w, M, allies); assert.ok(e.length >= 1 && e.length <= 3); assert.equal(!!e[0].boss, w % 5 === 0); assert.ok(e.every((x) => Number.isInteger(x.level) && x.level >= 1)); if (w > 1 && w % 5 > 1) assert.ok(e[0].level >= T.waveEnemies(s, w - 1, M, allies)[0].level); } }
});
test('arena pays only for a new best', () => {
  const s = fresh({ training: { ...T.emptyTraining(), arena: 4 } }), a = T.clearWave(s, 4); assert.equal(a.reward, null); assert.equal(a.state, s);
  const b = T.clearWave(s, 5); assert.ok(b.state.gold > s.gold); assert.equal(b.state.training.arena, 5); assert.ok(b.state.potions.hp2 >= 1); assert.equal(T.clearWave(b.state, 5).reward, null); assert.deepEqual(deserialize(serialize(b.state)), b.state);
});
test('arena: a well-geared hero clears a few waves, and nobody goes on forever', () => {
  const reach = []; for (const c of DATA.classes) for (const t of [[], ['tess']]) { let best = 0; const L = 24, s = fresh({ level: L, quests: { active: {}, done: ['m5'] } });
    let hp = 1; for (let w = 1; w <= T.ARENA_MAX; w++) { const pack = T.waveEnemies(s, w, M, t.length), f = fight(c.id, L, pack, w * 77, kit(c.id, L, 2, 2, L), 'manual', undefined, t, hp); if (f.result !== 'won') break; best = w; hp = Math.min(1, Math.max(f.hpLeft, 0.25) + T.ARENA_REST); } reach.push(best); }
  assert.ok(Math.max(...reach) < T.ARENA_MAX && reach.filter((n) => n >= 3).length >= 10, reach.join());
});
