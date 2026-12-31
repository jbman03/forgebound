// Generates data/zones/millbrook.json, the World 1 town. Run: node tools/build-millbrook.mjs
// The areas outside town are generated at run time by rules/areas.js.
import { writeFileSync } from 'node:fs';
import { createRng } from '../rules/rng.js';
import { BLOCKING } from '../rules/areas.js';

const W = 31, H = 32, g = new Array(W * H).fill(0), rng = createRng(20261220);
const set = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = t; };
const rect = (x, y, w, h, t) => { for (let j = y; j < y + h; j++) for (let i = x; i < x + w; i++) set(i, j, t); };
for (let i = 0; i < 130; i++) set(rng.int(1, W - 2), rng.int(1, H - 2), rng.chance(0.5) ? 1 : 13);
for (let x = 0; x < W; x++) for (const y of [0, 1, H - 2, H - 1]) set(x, y, 4);
for (let y = 0; y < H; y++) for (const x of [0, 1, W - 2, W - 1]) set(x, y, x < 2 ? 4 : 15);
rect(3, 11, 17, 17, 2);
rect(5, 12, 5, 2, 6); rect(5, 14, 5, 2, 5); set(7, 15, 10); set(9, 15, 14); // inn
rect(12, 12, 4, 2, 6); rect(12, 14, 4, 1, 5); set(13, 14, 10);             // general store
rect(5, 22, 4, 2, 6); rect(5, 24, 4, 1, 5); set(6, 24, 10);               // apothecary
rect(13, 22, 5, 2, 6); rect(13, 24, 5, 1, 5); set(15, 24, 10);             // forge
for (let x = 3; x <= 19; x++) { set(x, 10, 8); set(x, 28, 8); }
rect(19, 18, 11, 2, 2); set(29, 19, 15); set(30, 18, 15); set(30, 19, 15);  // road to the east gate
rect(21, 8, 8, 5, 2); rect(25, 13, 2, 5, 2); for (let x = 21; x <= 28; x++) set(x, 7, 8); // training yard
const nodes = [['flax', 23, 6], ['flax', 26, 24], ['copper_ore', 23, 14], ['greenwood', 24, 27], ['greenwood', 10, 5]].map(([material, x, y], i) => { set(x, y, 0); return { id: `town_${material}_${i}`, material, x, y }; });
writeFileSync('data/zones/millbrook.json', JSON.stringify({
  id: 'millbrook', name: 'Millbrook', width: W, height: H, tileSize: 16,
  layers: { ground: g, collide: g.map((t) => +BLOCKING.includes(t)) },
  playerStart: { x: 11, y: 18 }, inn: { x: 7, y: 16 }, forge: { x: 15, y: 25 }, anvil: { x: 17, y: 25 }, shop: { x: 13, y: 15 }, crate: { x: 15, y: 15 },
  apothecary: { x: 6, y: 25 }, cauldron: { x: 8, y: 25 },
  training: { x: 25, y: 11 }, dummies: [{ x: 23, y: 9 }, { x: 25, y: 9 }, { x: 27, y: 9 }],
  board: { x: 9, y: 20 }, boardPost: { x: 9, y: 19 }, travel: { x: 28, y: 18 }, travelGate: { x: 29, y: 18 }, nodes, spawns: [],
}));
console.log('wrote millbrook', W, 'x', H);
