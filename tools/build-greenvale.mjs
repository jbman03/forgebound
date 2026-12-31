// Generates data/zones/greenvale.json. Run: node tools/build-greenvale.mjs
// Logical tile ids (mapped to art frames by assets/manifest.json):
// 0 grass, 1 flowers, 2 dirt path, 3 water, 4 tree, 5 wall, 6 roof, 7 bridge,
// 8 fence, 9 rock, 10 door, 11 tent, 12 campfire, 13 tall grass, 14 inn sign
import { writeFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';

const W = 64, H = 40;
const BLOCK = new Set([3, 4, 5, 6, 8, 9, 11, 12, 14]);
const g = new Array(W * H).fill(0);
const rng = createRng(20261220);
const set = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = t; };
const get = (x, y) => g[y * W + x];
const rect = (x, y, w, h, t) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, t); };

// scatter flowers and tall grass
for (let i = 0; i < 260; i++) set(rng.int(1, W - 2), rng.int(1, H - 2), rng.chance(0.5) ? 1 : 13);
// border trees
for (let x = 0; x < W; x++) { set(x, 0, 4); set(x, H - 1, 4); if (rng.chance(0.6)) set(x, 1, 4); if (rng.chance(0.6)) set(x, H - 2, 4); }
for (let y = 0; y < H; y++) { set(0, y, 4); set(W - 1, y, 4); if (rng.chance(0.6)) set(1, y, 4); if (rng.chance(0.6)) set(W - 2, y, 4); }

// Millbrook village (west)
rect(3, 11, 17, 17, 2);            // plaza dirt
rect(5, 12, 5, 2, 6); rect(5, 14, 5, 2, 5); set(7, 15, 10); set(9, 15, 14); // inn
rect(12, 12, 4, 2, 6); rect(12, 14, 4, 1, 5); set(13, 14, 10);                 // general store
rect(5, 22, 4, 2, 6); rect(5, 24, 4, 1, 5);                                   // house
rect(13, 22, 5, 2, 6); rect(13, 24, 5, 1, 5);                                 // smithy
set(15, 24, 10);
for (let x = 3; x <= 19; x++) { if (x !== 11 && x !== 12) { set(x, 10, 8); set(x, 28, 8); } }
// roads east to the bridges
rect(19, 18, 11, 2, 2); for (let x = 33; x < 40; x++) { set(x, 18, 2); set(x, 19, 2); }
for (let x = 20; x < 30; x++) { set(x, 10, 2); set(x, 11, 2); }
rect(19, 10, 2, 9, 2);

// river with two bridges
for (let y = 0; y < H; y++) { const wob = Math.round(Math.sin(y / 5) * 1.5); rect(30 + wob, y, 3, 1, 3); }
for (const by of [10, 18, 28]) { for (let x = 27; x < 36; x++) if (get(x, by) === 3) { set(x, by, 7); set(x, by + 1, 7); } }
rect(19, 28, 11, 2, 2); rect(19, 18, 2, 12, 2);
for (let x = 33; x < 50; x++) { if (get(x, 28) !== 7) set(x, 28, 2); if (get(x, 29) !== 7) set(x, 29, 2); }

// tree clusters and rocks east of the river
for (let i = 0; i < 22; i++) {
  const cx = rng.int(36, 60), cy = rng.int(3, 24);
  for (let k = 0; k < 5; k++) { const x = cx + rng.int(-1, 1), y = cy + rng.int(-1, 1); if ([0, 1, 13].includes(get(x, y))) set(x, y, 4); }
}
for (let i = 0; i < 30; i++) { const x = rng.int(22, 61), y = rng.int(3, 37); if ([0, 1, 13].includes(get(x, y))) set(x, y, 9); }

// bandit camp (east)
rect(50, 27, 11, 9, 2);
set(52, 28, 11); set(57, 28, 11); set(52, 33, 11); set(58, 33, 11); set(55, 31, 12);

// keep roads and plaza clear
const clear = (x, y, w, h) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) if (get(i, j) === 9 || get(i, j) === 4) set(i, j, 2); };
clear(19, 18, 11, 2); clear(19, 28, 30, 2); clear(20, 10, 16, 2);

// clearing north of the bandit camp for the ogre, with a way in
rect(53, 21, 6, 5, 2); rect(55, 26, 2, 1, 2);
// gathering spots: open tiles outside the village, spread out
const nodes = [];
const node = (material, n, x0, y0, x1, y1) => {
  for (let i = 0, t = 0; i < n && t < 500; t++) {
    const x = rng.int(x0, x1), y = rng.int(y0, y1);
    if (![0, 1, 13].includes(get(x, y)) || nodes.some((o) => Math.hypot(o.x - x, o.y - y) < 4)) continue;
    if ([[1, 0], [-1, 0], [0, 1], [0, -1]].some(([a, b]) => BLOCK.has(get(x + a, y + b)))) continue;
    nodes.push({ id: `${material}_${nodes.length}`, material, x, y }); i++;
  }
};
node('copper_ore', 3, 21, 12, 28, 27); node('greenwood', 3, 3, 30, 27, 36); node('flax', 3, 4, 2, 27, 9);
node('copper_ore', 3, 36, 12, 60, 26); node('greenwood', 3, 36, 3, 60, 26); node('flax', 3, 34, 22, 49, 36);
const collide = g.map((t) => (BLOCK.has(t) ? 1 : 0));
const zone = {
  id: 'greenvale', name: 'Greenvale', levels: [1, 10], width: W, height: H, tileSize: 16,
  layers: { ground: g, collide },
  playerStart: { x: 11, y: 18 },
  inn: { x: 7, y: 16 },
  forge: { x: 15, y: 25 }, anvil: { x: 17, y: 25 },
  board: { x: 9, y: 20 }, boardPost: { x: 9, y: 19 },
  shop: { x: 13, y: 15 }, crate: { x: 15, y: 15 },
  nodes,
  spawns: [
    { packId: 'rats_north', monsterIds: ['field_rat'], area: { x: 21, y: 3, w: 7, h: 6 }, size: [2, 3], max: 3 },
    { packId: 'rats_south', monsterIds: ['field_rat'], area: { x: 21, y: 31, w: 7, h: 6 }, size: [2, 3], max: 3 },
    { packId: 'slimes_river', monsterIds: ['meadow_slime'], area: { x: 35, y: 4, w: 8, h: 8 }, size: [1, 2], max: 2 },
    { packId: 'slimes_ford', monsterIds: ['meadow_slime', 'field_rat'], area: { x: 35, y: 31, w: 8, h: 6 }, size: [1, 2], max: 2 },
    { packId: 'spider_glade', monsterIds: ['thicket_spider'], area: { x: 40, y: 16, w: 8, h: 8 }, size: [1, 1], max: 1 },
    { packId: 'spider_ridge', monsterIds: ['thicket_spider'], area: { x: 50, y: 6, w: 8, h: 8 }, size: [1, 1], max: 1 },
    { packId: 'bandit_camp', monsterIds: ['bandit_scout'], area: { x: 51, y: 29, w: 9, h: 6 }, size: [2, 2], max: 2 },
    { packId: 'grask', monsterIds: ['grask'], area: { x: 53, y: 21, w: 6, h: 5 }, size: [1, 1], max: 1, respawnMs: 300000 },
  ],
};
writeFileSync('data/zones/greenvale.json', JSON.stringify(zone));
console.log('wrote greenvale', W, 'x', H);
