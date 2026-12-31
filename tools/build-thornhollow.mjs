// Generates data/zones/thornhollow.json, the World 2 town. Run: node tools/build-thornhollow.mjs
import { writeFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { BLOCKING } from '../rules/areas.js';

const W = 31, H = 30, g = new Array(W * H).fill(18), rng = createRng(20261231);
const set = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = t; };
const rect = (x, y, w, h, t) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, t); };
for (let i = 0; i < 150; i++) set(rng.int(1, W - 2), rng.int(1, H - 2), rng.chance(0.3) ? 20 : 19);
for (let x = 0; x < W; x++) for (const y of [0, 1, H - 2, H - 1]) set(x, y, 22);
for (let y = 0; y < H; y++) for (const x of [0, 1, W - 2, W - 1]) set(x, y, x < 2 ? 22 : 15);
rect(3, 11, 21, 9, 21); rect(4, 20, 7, 6, 21);
rect(4, 7, 6, 2, 25); rect(4, 9, 6, 2, 26); set(6, 10, 27); set(8, 10, 28);  // inn
rect(12, 7, 4, 2, 25); rect(12, 9, 4, 1, 26); set(13, 9, 27); rect(12, 10, 4, 1, 21); // store
rect(18, 7, 5, 2, 25); rect(18, 9, 5, 1, 26); set(20, 9, 27); rect(18, 10, 5, 1, 21); // forge
rect(4, 20, 4, 2, 25); rect(4, 22, 4, 1, 26); set(5, 22, 27);                // apothecary
for (const [x, y] of [[13, 23], [16, 25], [19, 22]]) set(x, y, 24);           // cold town kilns
for (const [x, y] of [[4, 4], [11, 4], [17, 4], [24, 5], [26, 10], [24, 24], [27, 25], [22, 26]]) set(x, y, 23);
rect(24, 16, 6, 2, 21); set(29, 17, 15); set(30, 16, 15); set(30, 17, 15);
const nodes = [['emberwood', 25, 12], ['emberwood', 15, 21], ['blackiron_ore', 26, 21], ['flax', 9, 4], ['flax', 21, 25]].map(([material, x, y], i) => { set(x, y, 18); return { id: `thorn_${material}_${i}`, material, x, y }; });
writeFileSync('data/zones/thornhollow.json', JSON.stringify({
  id: 'thornhollow', name: 'Thornhollow', pal: 'ash', width: W, height: H, tileSize: 16,
  layers: { ground: g, collide: g.map((t) => +BLOCKING.includes(t)) },
  playerStart: { x: 26, y: 17 }, inn: { x: 6, y: 11 }, forge: { x: 20, y: 10 }, anvil: { x: 22, y: 10 }, shop: { x: 13, y: 10 }, crate: { x: 15, y: 10 },
  apothecary: { x: 5, y: 23 }, cauldron: { x: 7, y: 23 },
  board: { x: 13, y: 15 }, boardPost: { x: 13, y: 14 }, travel: { x: 28, y: 16 }, travelGate: { x: 29, y: 16 }, nodes, spawns: [],
}));
console.log('wrote thornhollow', W, 'x', H);
