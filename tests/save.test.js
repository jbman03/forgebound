import { test } from 'node:test';
import assert from 'node:assert/strict';
import { SAVE_VERSION, newGameState, serialize, deserialize, exportCode, importCode, SaveError } from '../rules/save.js';

const fresh = () => newGameState({ name: 'Bram Ashfield', classId: 'warrior', seed: 1234 });

test('new game state has the expected shape', () => {
  const s = fresh();
  assert.equal(s.version, SAVE_VERSION);
  assert.equal(s.level, 1); assert.equal(s.xp, 0); assert.equal(s.gold, 0);
  assert.deepEqual(s.alloc, { STR: 0, DEX: 0, INT: 0, WIS: 0, VIT: 0 });
  assert.equal(s.pos.zone, 'greenvale');
  assert.deepEqual(s.path, { kills: {}, weapons: {}, damageTaken: 0, damageAvoided: 0, crafts: {}, gathered: 0 });
  assert.equal(s.settings.timedTaps, 'on');
});

test('serialize / deserialize round trip', () => {
  const s = fresh(); s.gold = 77;
  assert.deepEqual(deserialize(serialize(s)), s);
});

test('corrupt text throws SaveError corrupt', () => {
  assert.throws(() => deserialize('{oops'), (e) => e instanceof SaveError && e.reason === 'corrupt');
  assert.throws(() => deserialize('"just a string"'), (e) => e.reason === 'corrupt');
});

test('a save from a newer version throws too_new', () => {
  const raw = JSON.stringify({ ...fresh(), version: 99 });
  assert.throws(() => deserialize(raw), (e) => e instanceof SaveError && e.reason === 'too_new');
});

test('export / import code round trip, including non-ASCII names', () => {
  const s = newGameState({ name: 'Éowyn Brightblade', classId: 'warrior', seed: 9 });
  assert.deepEqual(importCode(exportCode(s)), s);
});

test('one changed character in a code is caught', () => {
  const code = exportCode(fresh());
  const i = 5, bad = code.slice(0, i) + (code[i] === 'A' ? 'B' : 'A') + code.slice(i + 1);
  assert.throws(() => importCode(bad), (e) => e.reason === 'corrupt');
  assert.throws(() => importCode('  '), (e) => e.reason === 'corrupt');
});

test('incomplete or wrong-typed saves are rejected as corrupt (never crash later)', () => {
  const good = fresh();
  const bad = [
    { ...good, classId: 'paladin' },
    { ...good, path: {} },
    { ...good, gold: 'lots' },
    { ...good, level: 0 },
    { ...good, alloc: { STR: 'x' } },
    { ...good, pos: { x: 1 } },
    { ...good, settings: { timedTaps: 'maybe' } },
    { ...good, version: 0 },
  ];
  for (const b of bad) {
    assert.throws(() => deserialize(JSON.stringify(b), { classIds: ['warrior'] }), (e) => e instanceof SaveError && e.reason === 'corrupt', JSON.stringify(b).slice(0, 80));
  }
  assert.deepEqual(deserialize(serialize(good), { classIds: ['warrior'] }), good);
});

test('import codes get the same checks', () => {
  const code = exportCode({ ...fresh(), classId: 'paladin' });
  assert.throws(() => importCode(code, { classIds: ['warrior'] }), (e) => e.reason === 'corrupt');
});

test('older v1 saves without unspent points load with 0', () => {
  const old = fresh(); delete old.unspent;
  assert.equal(deserialize(JSON.stringify(old)).unspent, 0);
});

test('tutorial step is saved, defaulted and checked', async () => {
  const { newGameState, serialize, deserialize } = await import('../rules/save.js');
  const s = newGameState({ name: 'Ann', classId: 'warrior', seed: 1 });
  assert.equal(s.tutorialStep, 'move');
  s.tutorial = 'active'; s.tutorialStep = 'rest';
  assert.equal(deserialize(serialize(s)).tutorialStep, 'rest');
  const old = JSON.parse(serialize(s)); delete old.tutorialStep;
  assert.equal(deserialize(JSON.stringify(old)).tutorialStep, 'move');
  old.tutorial = 'done';
  assert.equal(deserialize(JSON.stringify(old)).tutorialStep, 'done');
  const bad = JSON.parse(serialize(s)); bad.tutorialStep = 'banana';
  assert.throws(() => deserialize(JSON.stringify(bad)));
});

test('bad skill ranks are rejected', async () => {
  const { newGameState, serialize, deserialize } = await import('../rules/save.js');
  const s = newGameState({ name: 'Ann', classId: 'warrior', seed: 1 });
  for (const r of ['x', 0, 4, 1.5]) {
    const o = JSON.parse(serialize(s)); o.skillRanks = { power_strike: r };
    assert.throws(() => deserialize(JSON.stringify(o)), String(r));
  }
  const ok = JSON.parse(serialize(s)); ok.skillRanks = { power_strike: 3 };
  assert.equal(deserialize(JSON.stringify(ok)).skillRanks.power_strike, 3);
});
