import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { unlockedSkills, rankOf, rankUp, rankCap, MAX_RANK } from '../rules/skills.js';
import { applyXp } from '../rules/leveling.js';
import { newGameState, deserialize } from '../rules/save.js';

const skills = Object.fromEntries(JSON.parse(readFileSync('data/skills.json', 'utf8')).map((s) => [s.id, s]));
const classes = JSON.parse(readFileSync('data/classes.json', 'utf8'));
const mage = classes.find((c) => c.id === 'mage');
const fresh = () => newGameState({ name: 'A', classId: 'mage', seed: 1 });

test('skills unlock at their level', () => {
  assert.deepEqual(unlockedSkills(mage, 1, skills).map((s) => s.id), ['firebolt']);
  assert.equal(unlockedSkills(mage, 8, skills).length, 4);
  assert.equal(unlockedSkills(mage, 15, skills).length, 6);
});

test('each level gained gives one skill point', () => {
  const r = applyXp(fresh(), mage, 3000);
  assert.equal(r.state.level, 4); assert.equal(r.state.skillPoints, 3);
});

test('rankUp spends a point, caps at the top rank for your level, and refuses locked skills or no points', () => {
  assert.deepEqual([5, 50, 59, 60, 100].map(rankCap), [5, 5, 5, 6, MAX_RANK]); let s = { ...fresh(), level: 5, skillPoints: 3 };
  assert.equal(rankOf(s, 'firebolt'), 1);
  s = rankUp(s, 'firebolt', mage, skills);
  assert.equal(rankOf(s, 'firebolt'), 2); assert.equal(s.skillPoints, 2);
  s.skillPoints = 9; for (let r = 2; r < 5; r++) s = rankUp(s, 'firebolt', mage, skills);
  assert.equal(rankOf(s, 'firebolt'), 5);
  assert.throws(() => rankUp(s, 'firebolt', mage, skills), /max/);
  assert.throws(() => rankUp(s, 'meteor', mage, skills), /locked/);
  assert.throws(() => rankUp({ ...s, skillPoints: 0 }, 'frost_lance', mage, skills), /points/);
});

test('old M1 saves load with skill points for levels already gained and the tutorial marked done (focus 4)', () => {
  const old = { ...fresh(), level: 4 }; delete old.skillPoints; delete old.skillRanks; delete old.tutorial;
  const s = deserialize(JSON.stringify(old));
  assert.equal(s.skillPoints, 3); assert.deepEqual(s.skillRanks, {}); assert.equal(s.tutorial, 'done');
});

test('a brand-new game starts with the tutorial pending', () => {
  assert.equal(fresh().tutorial, 'new'); assert.equal(fresh().skillPoints, 0);
});
