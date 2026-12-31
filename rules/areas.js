// Worlds are built like classic stage games: a town, then areas 1-1, 1-2, 1-3. Each area runs left to right,
// gets harder section by section, and ends at a locked gate held by a guardian. Every third area hides a rift.
// Maps are generated here from a definition and a seed, so new worlds are mostly data. Pure rules: no Phaser, no DOM.
import { createRng } from './rng.js';
import { rollAffixes } from './crafting.js';

export const TOWN = 'millbrook';
// Tile ids: 0 grass, 1 flowers, 2 path, 3 water, 4 tree, 7 bridge, 9 rock, 11 tent, 12 campfire, 13 tall grass, 15 stone wall, 16 dark floor, 17 dark rubble
export const BLOCKING = [3, 4, 5, 6, 8, 9, 11, 12, 14, 15];

export const AREAS = [
  { id: '1-1', name: 'The Barley Fields', levels: [1, 3], seed: 1101, width: 78, next: '1-2', theme: 'field',
    sections: [[['field_rat'], [1, 2]], [['field_rat'], [2, 3]], [['field_rat', 'meadow_slime'], [2, 3]]],
    guardian: ['barley_king', 'field_rat'], nodes: { flax: 4, copper_ore: 4, greenwood: 3 },
    text: 'Open farmland full of rats. A fat old rat with a crown of straw guards the far gate.' },
  { id: '1-2', name: 'The River Crossing', levels: [3, 5], seed: 1202, width: 86, next: '1-3', theme: 'river',
    sections: [[['meadow_slime'], [1, 2]], [['meadow_slime', 'thicket_spider'], [1, 2]], [['thicket_spider'], [1, 2]]],
    guardian: ['mother_mire', 'meadow_slime'], nodes: { flax: 3, copper_ore: 3, greenwood: 5 },
    text: 'Two bridges and a lot of slime. Something huge has settled in front of the gate.' },
  { id: '1-3', name: 'The Bandit Road', levels: [5, 8], seed: 1303, width: 92, next: null, theme: 'camp', rift: '1-R',
    sections: [[['thicket_spider', 'bandit_scout'], [1, 1]], [['bandit_scout'], [1, 2]], [['bandit_scout'], [2, 2]]],
    guardian: ['grask'], nodes: { flax: 2, copper_ore: 5, greenwood: 3 },
    text: 'The bandits hold this road for Grask One-Eye, who waits at the end. A rift gate is hidden somewhere off the path.' },
  { id: '1-R', name: 'Rift: The Hollow Below', levels: [7, 10], width: 60, next: null, theme: 'rift', isRift: true, parent: '1-3',
    sections: [[['rift_bat'], [2, 2]], [['rift_bat', 'rift_shade'], [2, 2]]],
    guardian: ['vorl'], nodes: { copper_ore: 3 },
    text: 'Optional and hard. The layout changes every visit. Its keeper always drops a chest with Rare or better gear.' },
];
// One secret per world: a rustling bush in one of its areas hides a hollow. Its keeper is one level above that
// area's guardian. After it is beaten, the bush moves somewhere else in the world.
export const SECRETS = [
  { id: 'S-1', parent: '1-1', levels: [1, 4], seed: 2101, sections: [[['field_rat'], [2, 2]], [['meadow_slime'], [2, 2]]], guardian: ['mimic_small'], tier: 1 },
  { id: 'S-2', parent: '1-2', levels: [3, 6], seed: 2202, sections: [[['meadow_slime'], [2, 2]], [['thicket_spider'], [1, 2]]], guardian: ['mimic_hungry'], tier: 2 },
  { id: 'S-3', parent: '1-3', levels: [5, 9], seed: 2303, sections: [[['thicket_spider'], [2, 2]], [['bandit_scout'], [2, 2]]], guardian: ['mimic_ancient'], tier: 2 },
].map((s) => ({ name: 'The Hidden Hollow', width: 46, next: null, theme: 'hollow', isSecret: true, onePack: true, nodes: { flax: 2, copper_ore: 1 }, ...s }));
export const areaOf = (id) => AREAS.find((a) => a.id === id) || SECRETS.find((a) => a.id === id) || null;

const DIRS = [[1, 0], [-1, 0], [0, 1], [0, -1]];
export function reachable(zone, from) {
  const seen = new Set([from.y * zone.width + from.x]), q = [from];
  while (q.length) {
    const { x, y } = q.pop();
    for (const [dx, dy] of DIRS) {
      const nx = x + dx, ny = y + dy, k = ny * zone.width + nx;
      if (nx < 0 || ny < 0 || nx >= zone.width || ny >= zone.height || seen.has(k) || zone.layers.collide[k]) continue;
      seen.add(k); q.push({ x: nx, y: ny });
    }
  }
  return seen;
}

export function buildArea(def, seed = def.seed) {
  const W = def.width, H = 20, rng = createRng(seed), rift = def.theme === 'rift';
  const path = rift ? 16 : def.theme === 'hollow' ? 1 : 2, solid = rift ? 15 : 4, g = new Array(W * H).fill(rift ? 16 : 0);
  const get = (x, y) => g[y * W + x], set = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = t; };
  for (let i = 0; i < W * 3; i++) set(rng.int(0, W - 1), rng.int(0, H - 1), rift ? 17 : rng.chance(0.5) ? 1 : 13);

  // winding road: gentle steps, always inside the middle of the map
  const road = []; let y = 10, goal = 10;
  for (let x = 0; x < W; x++) {
    if (x % 9 === 5 && x < W - 18) goal = rng.int(5, H - 6);
    if (x % 2 === 0 && y !== goal) y += Math.sign(goal - y);
    road.push(y);
  }
  const arenaX = W - 15, n = def.sections.length, len = (arenaX - 6) / n, onRoad = (x, yy, pad = 1) => Math.abs(yy - road[x]) <= pad;

  // clutter, never on the road or in the arena
  for (let i = 0; i < W * 0.9; i++) {
    const cx = rng.int(6, arenaX - 2), cy = rng.int(2, H - 3), t = rift ? 15 : rng.chance(0.25) ? 9 : 4;
    for (let k = 0; k < 4; k++) { const x = cx + rng.int(-1, 1), yy = cy + rng.int(-1, 1); if (!onRoad(x, yy, 2)) set(x, yy, t); }
  }
  for (let x = 0; x < W; x++) for (let d = -1; d <= 1; d++) set(x, road[x] + d, path);

  // section breaks: a tree line (or a river with a bridge) with one way through
  for (let s = 1; s <= n; s++) {
    const bx = s === n ? arenaX : Math.round(6 + s * len), river = def.theme === 'river' && s < n;
    for (let yy = 0; yy < H; yy++) for (let dx = 0; dx < (river ? 3 : 2); dx++) {
      const gap = Math.abs(yy - road[bx]) <= 1;
      set(bx + dx, yy, gap ? (river ? 7 : path) : river ? 3 : solid);
    }
    for (let dx = -2; dx < 5; dx++) for (let d = -1; d <= 1; d++) if (![3, 7].includes(get(bx + dx, road[bx] + d))) set(bx + dx, road[bx] + d, path);
  }
  // guardian's arena
  for (let x = arenaX + 2; x < W - 2; x++) for (let yy = 3; yy < H - 3; yy++) set(x, yy, path);
  if (def.theme === 'camp') for (const [x, yy] of [[4, 4], [9, 4], [4, 15], [9, 15]]) set(arenaX + x, yy, 11);
  if (def.theme === 'camp') for (let s = 1; s < n; s++) { const x = Math.round(6 + (s + 0.5) * len); set(x, road[x] - 3, 11); set(x + 3, road[x + 3] - 3, 12); }
  // borders
  for (let x = 0; x < W; x++) for (const yy of [0, 1, H - 2, H - 1]) set(x, yy, solid);
  for (let yy = 0; yy < H; yy++) for (const x of [0, W - 2, W - 1]) set(x, yy, rift ? 15 : x === 0 ? 4 : 15);
  const startY = road[1], endY = road[W - 3]; set(W - 2, endY, path);
  for (let x = 1; x < 6; x++) for (let d = -1; d <= 1; d++) set(x, startY + d, path);

  const block = new Set(BLOCKING);
  const zone = { id: def.id, name: def.name, area: true, theme: def.theme, levels: def.levels, width: W, height: H, tileSize: 16, layers: { ground: g, collide: g.map((t) => +block.has(t)) },
    playerStart: { x: 3, y: startY }, backGate: { x: 1, y: startY }, endGate: { x: W - 2, y: endY }, spawns: [], nodes: [] };
  const open = reachable(zone, zone.playerStart);
  g.forEach((t, k) => { if (!block.has(t) && !open.has(k)) { g[k] = solid; zone.layers.collide[k] = 1; } }); // no sealed pockets

  // packs: one roaming mid-section, one right before each break
  def.sections.forEach(([ids, size], s) => {
    const from = 6 + s * len;
    (def.onePack ? [0.7] : [0.35, 0.8]).forEach((f, i) => {
      if (s === 0 && i === 0 && !rift && !def.onePack) f = 0.5; // breathing room at the start
      const cx = Math.round(from + f * len), w = 7, h = 6;
      zone.spawns.push({ packId: `s${s}_${i}`, monsterIds: ids, size, max: 3, respawnMs: 60000,
        area: { x: Math.max(7, cx - 3), y: Math.min(H - 2 - h, Math.max(2, road[cx] - 3)), w, h } });
    });
  });
  zone.spawns.push({ packId: 'guardian', guardian: true, fixed: def.guardian, monsterIds: def.guardian, size: [def.guardian.length, def.guardian.length], max: 3, respawnMs: 300000,
    area: { x: W - 9, y: Math.max(3, endY - 3), w: 6, h: 6 } });

  // gathering spots and the hidden rift gate go on reachable ground off the road
  const roomy = [...open].map((k) => ({ x: k % W, y: Math.floor(k / W) }))
    .filter((p) => p.x > 6 && p.x < arenaX - 1 && DIRS.every(([a, b]) => open.has((p.y + b) * W + p.x + a)));
  const far = (p, list, d) => list.every((o) => Math.hypot(o.x - p.x, o.y - p.y) >= d);
  if (def.rift) {
    const spots = roomy.filter((p) => p.x > 6 + len && p.x < arenaX - 4).sort((a, b) => Math.abs(b.y - road[b.x]) - Math.abs(a.y - road[a.x]));
    zone.riftGate = spots[0];
  }
  for (const [material, count] of Object.entries(def.nodes)) {
    const spots = roomy.filter((p) => !onRoad(p.x, p.y, 1));
    for (let i = 0, t = 0; i < count && t < 400; t++) {
      const p = rng.pick(spots);
      if (!far(p, [...zone.nodes, ...(zone.riftGate ? [zone.riftGate] : [])], 4)) continue;
      zone.nodes.push({ id: `${def.id}_${material}_${i}`, material, x: p.x, y: p.y }); i++;
    }
  }
  return zone;
}

// Where the rustling bush is right now: { area, x, y }. Locked areas are skipped so it can always be found.
export function secretSpot(state, zoneOf) {
  const rng = createRng(state.secretSeed), open = SECRETS.filter((s) => isUnlocked(state, s.parent)), def = rng.pick(open), z = zoneOf(def.parent);
  const seen = reachable(z, z.playerStart), taken = [...z.nodes, ...(z.riftGate ? [z.riftGate] : [])], path = (x, y) => [2, 7].includes(z.layers.ground[y * z.width + x]);
  const spots = [...seen].map((k) => ({ x: k % z.width, y: Math.floor(k / z.width) })).filter((p) => p.x > 14 && p.x < z.width - 18
    && DIRS.every(([a, b]) => seen.has((p.y + b) * z.width + p.x + a)) && taken.every((n) => Math.hypot(n.x - p.x, n.y - p.y) >= 3)
    && [-2, -1, 0, 1, 2].every((d) => !path(p.x, Math.min(z.height - 1, Math.max(0, p.y + d)))));
  return { def, area: def.parent, ...rng.pick(spots) };
}
// The keeper is beaten: count it and move the bush.
export const finishSecret = (state, rng) => ({ ...state, secretsFound: state.secretsFound + 1, secretOpen: false, secretSeed: rng.int(1, 1e9) });
// Loot is only sometimes gear (always the first time): Uncommon or better, capped by the difficulty.
export const SECRET_GEAR_CHANCE = 0.35;
export function secretLoot(state, recipes, maxGrade, tier, rng) {
  if (state.secretsFound > 0 && !rng.chance(SECRET_GEAR_CHANCE)) return { state, item: null };
  return openChest(state, recipes, maxGrade, rng, { tier, minGrade: state.secretsFound > 0 ? 1 : 2, luck: 0.4 });
}

// ---- progress: state.cleared is the list of areas whose guardian has fallen
export const isCleared = (state, id) => state.cleared.includes(id);
export function isUnlocked(state, id) {
  const a = areaOf(id); if (!a) return id === TOWN;
  if (a.isRift) return state.riftFound.includes(id);
  const before = AREAS.find((x) => x.next === id);
  return !before || isCleared(state, before.id);
}
export const clearArea = (state, id) => (isCleared(state, id) ? state : { ...state, cleared: [...state.cleared, id] });
export const findRift = (state, id) => (state.riftFound.includes(id) ? state : { ...state, riftFound: [...state.riftFound, id] });

// Rift chest: always gear this class can use, Rare or better, up to the difficulty's best grade.
export function openChest(state, recipes, maxGrade, rng, { tier = 2, minGrade = 2, luck = 0.3, lv = 0 } = {}) {
  const recipe = rng.pick(recipes.filter((r) => r.tier === tier && !r.unique && (!r.classId || r.classId === state.classId)));
  let grade = Math.min(minGrade, maxGrade);
  while (grade < maxGrade && rng.chance(luck)) grade++;
  const item = { id: state.nextItemId, recipe: recipe.id, grade, plus: 0, affixes: rollAffixes(grade, Math.max(recipe.level, lv), rng, state.classId), ...(lv > recipe.level ? { lv } : {}) };
  return { state: { ...state, items: [...state.items, item], nextItemId: state.nextItemId + 1 }, item };
}

// Older saves lived on the single Greenvale map. Work out what they had already earned.
export function migrateProgress(o) {
  if (o.cleared === undefined) {
    const q = o.quests || { active: {}, done: [] }, done = (id) => q.done?.includes(id);
    o.cleared = done('m5') || o.uniques?.length ? ['1-1', '1-2', '1-3'] : done('m4') || 'm4' in (q.active || {}) || 'm5' in (q.active || {}) ? ['1-1', '1-2'] : [];
  }
  if (o.riftFound === undefined) o.riftFound = [];
  if (o.riftSeed === undefined) o.riftSeed = 1;
  if (o.riftDepth === undefined) o.riftDepth = o.cleared.includes('1-R') ? 2 : 1;
  if (o.riftAt === undefined) o.riftAt = 1;
  if (o.secretSeed === undefined) o.secretSeed = 1 + ((o.rngState || 0) % 1e6);
  if (o.secretsFound === undefined) o.secretsFound = 0;
  if (o.secretOpen === undefined) o.secretOpen = false;
  if (o.subReturn === undefined) o.subReturn = null;
  for (const k of ['pos', 'respawn']) if (o[k]?.zone === 'greenvale') o[k] = { zone: TOWN, x: null, y: null };
}
export function progressProblem(o) {
  const list = (v) => Array.isArray(v) && v.every((x) => typeof x === 'string');
  return !list(o.cleared) || !list(o.riftFound) || !Number.isFinite(o.riftSeed) || !Number.isInteger(o.riftDepth) || o.riftDepth < 1 || !Number.isInteger(o.riftAt) || o.riftAt < 1 || !Number.isInteger(o.secretSeed) || o.secretSeed < 1
    || !Number.isInteger(o.secretsFound) || o.secretsFound < 0 || typeof o.secretOpen !== 'boolean'
    || !(o.subReturn === null || (Number.isFinite(o.subReturn?.x) && Number.isFinite(o.subReturn?.y))) ? 'progress' : null;
}
