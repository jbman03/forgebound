import { test } from 'node:test';
import assert from 'node:assert/strict';
import { classifyEncounter, gatherPack } from '../src/world/encounter.js';

const P = (facing) => ({ x: 100, y: 100, facing });

test('attack with the monster in front within 20 px is a player first strike', () => {
  assert.equal(classifyEncounter({ player: P('right'), monster: { x: 115, y: 102 }, playerAttacked: true }), 'player');
  assert.equal(classifyEncounter({ player: P('up'), monster: { x: 100, y: 84 }, playerAttacked: true }), 'player');
});

test('attack with the monster out of reach or behind is not a first strike', () => {
  assert.equal(classifyEncounter({ player: P('right'), monster: { x: 130, y: 100 }, playerAttacked: true }), null);
  assert.equal(classifyEncounter({ player: P('right'), monster: { x: 85, y: 100 }, playerAttacked: true }), 'enemy');
});

test('contact from behind means the monster moves first', () => {
  assert.equal(classifyEncounter({ player: P('down'), monster: { x: 100, y: 88 }, playerAttacked: false }), 'enemy');
  assert.equal(classifyEncounter({ player: P('left'), monster: { x: 112, y: 100 }, playerAttacked: false }), 'enemy');
});

test('side or front contact without an attack is neutral', () => {
  assert.equal(classifyEncounter({ player: P('down'), monster: { x: 112, y: 100 }, playerAttacked: false }), null);
  assert.equal(classifyEncounter({ player: P('down'), monster: { x: 100, y: 112 }, playerAttacked: false }), null);
});

test('gatherPack takes same-pack monsters within 64 px, max 3', () => {
  const m = (id, packId, x, y, alive = true) => ({ id, packId, x, y, alive });
  const all = [m('a', 'rats', 0, 0), m('b', 'rats', 30, 0), m('c', 'rats', 0, 40), m('d', 'rats', 20, 20),
    m('e', 'slime', 5, 5), m('f', 'rats', 200, 0), m('g', 'rats', 10, 0, false)];
  const pack = gatherPack(all, all[0]);
  assert.equal(pack[0].id, 'a');
  assert.equal(pack.length, 3);
  assert.ok(pack.every((x) => x.packId === 'rats' && x.alive));
  assert.ok(!pack.some((x) => x.id === 'f'));
});

import { shouldChase } from '../src/world/encounter.js';
const area = { x: 10, y: 10, w: 4, h: 4 }; // tiles 10..13 -> px 160..224

test('monsters chase only when the player is close AND near their home area', () => {
  assert.equal(shouldChase({ area, player: { x: 190, y: 190 }, monster: { x: 200, y: 200 } }), true);
  // player 2 tiles outside the area (inside the 2-tile leash)
  assert.equal(shouldChase({ area, player: { x: 236, y: 200 }, monster: { x: 220, y: 200 } }), true);
  // player beyond the leash: monster gives up even though it is close
  assert.equal(shouldChase({ area, player: { x: 270, y: 200 }, monster: { x: 260, y: 200 } }), false);
  // inside the area but too far away to notice
  assert.equal(shouldChase({ area, player: { x: 162, y: 162 }, monster: { x: 222, y: 222 } }), false);
});
