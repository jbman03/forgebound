import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readFileSync } from 'node:fs';
import { bestStats, suits } from '../rules/advice.js';
import { deriveStats, emptyAlloc } from '../rules/stats.js';
import { rollAffixes } from '../rules/crafting.js';
import { createRng } from '../rules/rng.js';

const load = (n) => JSON.parse(readFileSync(`data/${n}.json`, 'utf8'));
test('advice holds up: the first stat named really raises what each class hits with, and can really roll', () => {
  for (const c of [...load('classes'), ...load('allies').map((a) => ({ ...a, id: a.classId }))]) {
    const [first] = bestStats(c.id), up = (k) => deriveStats(c, 10, { ...emptyAlloc(), [k]: 5 }), base = up('none'), s = up(first);
    assert.ok(s.atk > base.atk || s.matk > base.matk, `${c.id} ${first}`); assert.ok(suits(c.id, first) && suits(c.id, 'hp'));
    const rolled = new Set(); for (let i = 1; i < 300; i++) for (const a of rollAffixes(5, 10, createRng(i * 7919), c.id)) rolled.add(a.stat);
    for (const k of bestStats(c.id)) assert.ok(rolled.has(k), `${c.id} can roll ${k}`);
  }
  assert.ok(!suits('warrior', 'WIS') && !suits('mage', 'STR'));
});
