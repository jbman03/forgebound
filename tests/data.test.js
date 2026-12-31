import { test } from 'node:test';
import assert from 'node:assert/strict';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';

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

test('greenvale is valid', () => {
  const z = JSON.parse(readFileSync('data/zones/greenvale.json', 'utf8'));
  const monsters = JSON.parse(readFileSync('data/monsters.json', 'utf8'));
  const ids = new Set(monsters.map((m) => m.id));
  const n = z.width * z.height;
  assert.equal(z.layers.ground.length, n);
  assert.equal(z.layers.collide.length, n);
  const inside = (p) => p.x >= 0 && p.y >= 0 && p.x < z.width && p.y < z.height;
  const open = (p) => z.layers.collide[p.y * z.width + p.x] === 0;
  for (const p of [z.playerStart, z.inn]) { assert.ok(inside(p)); assert.ok(open(p), JSON.stringify(p)); }
  assert.ok(z.spawns.length >= 4);
  for (const s of z.spawns) {
    const { x, y, w, h } = s.area;
    assert.ok(inside({ x, y }) && inside({ x: x + w - 1, y: y + h - 1 }), s.packId);
    let walk = 0;
    for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) walk += open({ x: i, y: j }) ? 1 : 0;
    assert.ok(walk >= (w * h) / 2, `${s.packId} area mostly blocked`);
    assert.ok(s.max >= 1 && s.max <= 3, s.packId);
    for (const m of s.monsterIds) assert.ok(ids.has(m), m);
  }
});

test('every greenvale spawn and the inn can be walked to from the start', () => {
  const z = JSON.parse(readFileSync('data/zones/greenvale.json', 'utf8'));
  const seen = new Set([z.playerStart.y * z.width + z.playerStart.x]);
  const q = [z.playerStart];
  while (q.length) {
    const { x, y } = q.pop();
    for (const [dx, dy] of [[1, 0], [-1, 0], [0, 1], [0, -1]]) {
      const nx = x + dx, ny = y + dy, k = ny * z.width + nx;
      if (nx < 0 || ny < 0 || nx >= z.width || ny >= z.height || seen.has(k) || z.layers.collide[k]) continue;
      seen.add(k); q.push({ x: nx, y: ny });
    }
  }
  assert.ok(seen.has(z.inn.y * z.width + z.inn.x), 'inn unreachable');
  assert.ok(seen.has(z.forge.y * z.width + z.forge.x), 'forge unreachable');
  assert.ok(seen.has(z.board.y * z.width + z.board.x), 'board unreachable');
  assert.ok(seen.has(z.shop.y * z.width + z.shop.x), 'shop unreachable');
  for (const n of z.nodes) assert.ok(seen.has(n.y * z.width + n.x), `${n.id} unreachable`);
  for (const s of z.spawns) {
    let any = false;
    for (let j = s.area.y; j < s.area.y + s.area.h; j++) for (let i = s.area.x; i < s.area.x + s.area.w; i++) any ||= seen.has(j * z.width + i);
    assert.ok(any, `${s.packId} unreachable`);
  }
});

test('every sprite used in data exists in the art manifest', () => {
  const m = JSON.parse(readFileSync('assets/manifest.json', 'utf8'));
  const monsters = JSON.parse(readFileSync('data/monsters.json', 'utf8'));
  const classes = JSON.parse(readFileSync('data/classes.json', 'utf8'));
  for (const s of [...monsters.map((x) => x.sprite), ...classes.map((x) => x.sprite)]) {
    assert.ok(s in m.frames, `missing sprite ${s}`);
  }
  assert.equal(m.tiles.order.length, 15, 'one art tile per logical tile id 0..14');
});

test('every class has six skills unlocking at 1,3,5,8,11,14 and all skill refs exist', () => {
  const skills = Object.fromEntries(JSON.parse(readFileSync('data/skills.json', 'utf8')).map((s) => [s.id, s]));
  const classes = JSON.parse(readFileSync('data/classes.json', 'utf8'));
  const monsters = JSON.parse(readFileSync('data/monsters.json', 'utf8'));
  const KINDS = ['physical', 'magic', 'heal', 'buff', 'debuff'], STATUS = ['poison', 'burn', 'bleed', 'stun', 'slow', 'shield', 'regen'];
  for (const c of classes) {
    assert.equal(c.enabled, true, c.id);
    assert.deepEqual(c.skills.map((id) => skills[id]?.unlock), [1, 3, 5, 8, 11, 14], c.id);
  }
  for (const m of monsters) for (const id of m.skills) assert.ok(skills[id], id);
  for (const s of Object.values(skills)) {
    assert.ok(KINDS.includes(s.kind), s.id);
    if (s.status) assert.ok(STATUS.includes(s.status.id), s.id);
    if (s.kind === 'heal' || s.kind === 'buff') assert.equal(s.target, 'self', s.id);
  }
});
