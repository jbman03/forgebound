import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { reachable } from '../rules/areas.js';

function jsonFiles(dir) {
  const out = [];
  for (const name of readdirSync(dir)) {
    const p = join(dir, name);
    if (statSync(p).isDirectory()) out.push(...jsonFiles(p));
    else if (name.endsWith('.json')) out.push(p);
  }
  return out;
}

test('every data/*.json file parses', () => {
  for (const f of jsonFiles('data')) {
    assert.doesNotThrow(() => JSON.parse(readFileSync(f, 'utf8')), `bad JSON: ${f}`);
  }
});

for (const town of ['millbrook', 'thornhollow']) test(`every place in ${town} can be walked to`, () => {
  const z = JSON.parse(readFileSync(`data/zones/${town}.json`, 'utf8')), seen = reachable(z, z.playerStart);
  assert.equal(z.layers.ground.length, z.width * z.height);
  for (const p of [z.inn, z.forge, z.shop, z.board, z.travel, z.apothecary, ...z.nodes]) assert.ok(seen.has(p.y * z.width + p.x), JSON.stringify(p));
});

test('every sprite used in data exists in the art manifest', () => {
  const m = JSON.parse(readFileSync('assets/manifest.json', 'utf8'));
  const monsters = JSON.parse(readFileSync('data/monsters.json', 'utf8'));
  const classes = JSON.parse(readFileSync('data/classes.json', 'utf8'));
  for (const s of [...monsters.map((x) => x.sprite), ...classes.map((x) => x.sprite), ...JSON.parse(readFileSync('data/allies.json', 'utf8')).map((x) => x.sprite), ...JSON.parse(readFileSync('data/recipes.json', 'utf8')).map((x) => `icon_${x.icon}`)]) {
    assert.ok(s in m.frames, `missing sprite ${s}`);
  }
  assert.equal(m.tiles.order.length, 31, 'one art tile per logical tile id 0..30');
});

test('every class has eleven skills unlocking at 1,3,5,8,11,14,20,30,40,60,80 and all skill refs exist', () => {
  const skills = Object.fromEntries(JSON.parse(readFileSync('data/skills.json', 'utf8')).map((s) => [s.id, s]));
  const classes = JSON.parse(readFileSync('data/classes.json', 'utf8'));
  const monsters = JSON.parse(readFileSync('data/monsters.json', 'utf8'));
  const KINDS = ['physical', 'magic', 'heal', 'buff', 'debuff', 'rune'], STATUS = ['poison', 'burn', 'bleed', 'stun', 'slow', 'shield', 'regen', 'might'];
  for (const c of classes) {
    assert.equal(c.enabled, true, c.id);
    assert.deepEqual(c.skills.map((id) => skills[id]?.unlock), [1, 3, 5, 8, 11, 14, 20, 30, 40, 60, 80], c.id);
  }
  for (const m of monsters) for (const id of m.skills) assert.ok(skills[id], id);
  for (const s of Object.values(skills)) {
    assert.ok(KINDS.includes(s.kind), s.id);
    if (s.status) assert.ok(STATUS.includes(s.status.id), s.id);
    if (s.kind === 'heal' || s.kind === 'buff') assert.ok(['self', 'team'].includes(s.target), s.id);
  }
});
