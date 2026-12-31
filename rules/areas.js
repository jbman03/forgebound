// Worlds are built like classic stage games: a town, then areas 1-1, 1-2, 1-3. Each area runs left to right,
// gets harder section by section, and ends at a locked gate held by a guardian. Every third area hides a rift.
// Maps are generated here from a definition and a seed, so new worlds are mostly data. Pure rules: no Phaser, no DOM.
import { createRng } from './rng.js';
import { rollAffixes } from './crafting.js';
import { worldOpen } from './worlds.js';
import { parseSquad } from './squads.js';

export const TOWN = 'millbrook';
export const TOWNS = [{ id: 'millbrook', name: 'Millbrook', world: 1 }, { id: 'thornhollow', name: 'Thornhollow', world: 2 }];
export const isTown = (id) => TOWNS.some((t) => t.id === id);
// World number of any area or town id: '2-1', '2-R' and 'thornhollow' are all world 2.
export const worldOf = (id) => TOWNS.find((t) => t.id === id)?.world || +(areaOf(id)?.parent || id)[0] || 1;
export const townOf = (id) => TOWNS.find((t) => t.world === worldOf(id)).id;
// Tile ids: 0 grass, 1 flowers, 2 path, 3 water, 4 tree, 7 bridge, 9 rock, 11 tent, 12 campfire, 13 tall grass, 15 stone wall, 16 dark floor, 17 dark rubble
// Ashwood: 18 ash, 19 ash tufts, 20 embers, 21 ash path, 22 burnt tree, 23 ember tree, 24 kiln, 25 slate roof, 26 stone house, 27 door, 28 sign, 29 ash rock, 30 black water
export const BLOCKING = [3, 4, 5, 6, 8, 9, 11, 12, 14, 15, 22, 23, 24, 25, 26, 28, 29, 30];
export const PATHS = [2, 7, 21];
const GREEN = { ground: 0, deco: [1, 13], path: 2, solid: 4, clutter: [9, 4], water: 3, tent: 11, fire: 12 };
const ASH = { ground: 18, deco: [20, 19], path: 21, solid: 22, clutter: [29, 23], water: 30, tent: 24, fire: 24 };
const DARK = { ground: 16, deco: [17, 17], path: 16, solid: 15, clutter: [15, 15] };

export const AREAS = [
  { id: '1-1', name: 'The Barley Fields', levels: [1, 3], seed: 1101, width: 78, next: '1-2', theme: 'field',
    squads: [['field_rat', 'field_rat field_rat'], ['field_rat field_rat', 'field_rat field_rat'], ['meadow_slime field_rat', 'meadow_slime field_rat field_rat']],
    guardian: ['barley_king', 'field_rat'], nodes: { flax: 4, copper_ore: 4, greenwood: 3 },
    text: 'Open farmland full of rats. A fat old rat with a crown of straw guards the far gate.' },
  { id: '1-2', name: 'The River Crossing', levels: [3, 5], seed: 1202, width: 86, next: '1-3', theme: 'river',
    squads: [['meadow_slime', 'meadow_slime meadow_slime'], ['thicket_spider', 'meadow_slime thicket_spider'], ['thicket_spider meadow_slime', 'thicket_spider thicket_spider']],
    guardian: ['mother_mire', 'meadow_slime'], nodes: { flax: 3, copper_ore: 3, greenwood: 5 },
    text: 'Two bridges and a lot of slime. Something huge has settled in front of the gate.' },
  { id: '1-3', name: 'The Bandit Road', levels: [5, 8], seed: 1303, width: 92, next: null, theme: 'camp', rift: '1-R',
    squads: [['bandit_scout', 'thicket_spider bandit_scout'], ['bandit_scout', 'bandit_scout bandit_scout'], ['bandit_scout thicket_spider', 'bandit_scout bandit_scout']],
    guardian: ['grask'], nodes: { flax: 2, copper_ore: 5, greenwood: 3 },
    text: 'The bandits hold this road for Grask One-Eye, who waits at the end. A rift gate is hidden somewhere off the path.' },
  { id: '1-R', name: 'Rift: The Hollow Below', levels: [7, 10], width: 60, next: null, theme: 'rift', isRift: true, parent: '1-3',
    squads: [['rift_bat rift_bat', 'rift_shade rift_bat'], ['rift_bat rift_shade', 'rift_shade rift_bat']],
    guardian: ['vorl'], nodes: { copper_ore: 3 },
    text: 'Optional and hard. The layout changes every visit. Its keeper always drops a chest with Rare or better gear.' },
  { id: '2-1', name: 'The Smoldering Wood', levels: [10, 13], seed: 3101, width: 88, next: '2-2', theme: 'field', pal: 'ash',
    squads: [['ash_wolf | ash_wolf', 'ash_wolf ash_wolf | ash_wolf'], ['ash_wolf ember_moth | ash_wolf', 'ash_wolf ash_wolf | ember_moth'], ['ash_wolf ember_moth | ash_wolf', 'ash_wolf ash_wolf | ember_moth']],
    guardian: ['cinderjaw', 'ash_wolf'], nodes: { emberwood: 5, blackiron_ore: 3, flax: 3 },
    text: 'The forest is burning from underneath. The wolves have been pushed out of their dens, and the biggest one has stopped running.' },
  { id: '2-2', name: 'Blackwater Webs', levels: [13, 16], seed: 3202, width: 92, next: '2-3', theme: 'river', pal: 'ash',
    squads: [['cinder_spider | ember_moth', 'cinder_spider ember_moth | cinder_spider'], ['cinder_spider cinder_spider | ember_moth', 'cinder_spider coalback | ember_moth'], ['cinder_spider coalback | cinder_spider', 'cinder_spider coalback | ember_moth']],
    guardian: ['smolder_queen', 'cinder_spider'], nodes: { emberwood: 4, blackiron_ore: 4, flax: 3 },
    text: 'Creeks run black with ash here, and the webs between the trees glow at the edges. Something keeps them lit.' },
  { id: '2-3', name: 'The Charcoal Kilns', levels: [16, 19], seed: 3303, width: 98, next: null, theme: 'camp', pal: 'ash', rift: '2-R',
    squads: [['order_hood | coalback', 'order_hood coalback | order_hood'], ['order_hood order_hood | coalback', 'order_hood ember_moth | coalback'], ['order_hood coalback | order_hood', 'order_hood coalback | ember_moth']],
    guardian: ['brask'], nodes: { emberwood: 5, blackiron_ore: 5 },
    text: 'The Order of the Broken Anvil burns charcoal day and night. Foreman Brask counts every sack. A rift gate is hidden somewhere off the path.' },
  { id: '2-R', name: 'Rift: The Burning Below', levels: [18, 21], width: 64, next: null, theme: 'rift', isRift: true, parent: '2-3', tier: 3,
    squads: [['rift_cinder rift_cinder | rift_shade', 'rift_cinder rift_shade | rift_cinder'], ['rift_cinder rift_shade | rift_cinder', 'rift_cinder rift_shade | rift_shade']],
    guardian: ['vorl_ember'], nodes: { blackiron_ore: 4 },
    text: 'Optional and hard. Vorl is here too, somehow. He always drops a chest with Rare or better World 2 gear.' },
];
// One secret per world: a rustling bush in one of its areas hides a hollow. Its keeper is one level above that
// area's guardian. After it is beaten, the bush moves somewhere else in the world.
export const SECRETS = [
  { id: 'S-1', parent: '1-1', levels: [1, 4], seed: 2101, squads: [['field_rat field_rat'], ['meadow_slime field_rat']], guardian: ['mimic_small'], tier: 1 },
  { id: 'S-2', parent: '1-2', levels: [3, 6], seed: 2202, squads: [['meadow_slime meadow_slime'], ['thicket_spider meadow_slime']], guardian: ['mimic_hungry'], tier: 2 },
  { id: 'S-3', parent: '1-3', levels: [5, 9], seed: 2303, squads: [['thicket_spider thicket_spider'], ['bandit_scout thicket_spider']], guardian: ['mimic_ancient'], tier: 2 },
  { id: 'S-4', parent: '2-1', levels: [10, 14], seed: 4101, squads: [['ash_wolf | ash_wolf'], ['ash_wolf ember_moth | ember_moth']], guardian: ['mimic_scorched'], tier: 3, pal: 'ash' },
  { id: 'S-5', parent: '2-2', levels: [13, 17], seed: 4202, squads: [['cinder_spider | ember_moth'], ['cinder_spider ember_moth | cinder_spider']], guardian: ['mimic_ironbound'], tier: 3, pal: 'ash' },
  { id: 'S-6', parent: '2-3', levels: [16, 20], seed: 4303, squads: [['cinder_spider ember_moth | cinder_spider'], ['order_hood coalback | ember_moth']], guardian: ['mimic_hoard'], tier: 3, pal: 'ash' },
].map((s) => ({ name: 'The Hidden Hollow', width: 46, next: null, theme: 'hollow', isSecret: true, nodes: s.pal === 'ash' ? { emberwood: 2, blackiron_ore: 1 } : { flax: 2, copper_ore: 1 }, ...s }));
export const mobsOf = (area) => [...new Set(area.squads.flat().flatMap((q) => { const { core, extra } = parseSquad(q); return [...core, ...extra]; }))];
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
  const P = rift ? DARK : def.pal === 'ash' ? ASH : GREEN, path = def.theme === 'hollow' ? P.deco[0] : P.path, solid = P.solid, g = new Array(W * H).fill(P.ground);
  const get = (x, y) => g[y * W + x], set = (x, y, t) => { if (x >= 0 && y >= 0 && x < W && y < H) g[y * W + x] = t; };
  for (let i = 0; i < W * 3; i++) set(rng.int(0, W - 1), rng.int(0, H - 1), rift ? 17 : P.deco[rng.chance(0.5) ? 0 : 1]);

  // winding road: gentle steps, always inside the middle of the map
  const road = []; let y = 10, goal = 10;
  for (let x = 0; x < W; x++) {
    if (x % 9 === 5 && x < W - 18) goal = rng.int(5, H - 6);
    if (x % 2 === 0 && y !== goal) y += Math.sign(goal - y);
    road.push(y);
  }
  const arenaX = W - 15, n = def.squads.length, len = (arenaX - 6) / n, onRoad = (x, yy, pad = 1) => Math.abs(yy - road[x]) <= pad;

  // clutter, never on the road or in the arena
  for (let i = 0; i < W * 0.9; i++) {
    const cx = rng.int(6, arenaX - 2), cy = rng.int(2, H - 3), t = rift ? 15 : P.clutter[rng.chance(0.25) ? 0 : 1];
    for (let k = 0; k < 4; k++) { const x = cx + rng.int(-1, 1), yy = cy + rng.int(-1, 1); if (!onRoad(x, yy, 2)) set(x, yy, t); }
  }
  for (let x = 0; x < W; x++) for (let d = -1; d <= 1; d++) set(x, road[x] + d, path);

  // section breaks: a tree line (or a river with a bridge) with one way through
  for (let s = 1; s <= n; s++) {
    const bx = s === n ? arenaX : Math.round(6 + s * len), river = def.theme === 'river' && s < n;
    for (let yy = 0; yy < H; yy++) for (let dx = 0; dx < (river ? 3 : 2); dx++) {
      const gap = Math.abs(yy - road[bx]) <= 1;
      set(bx + dx, yy, gap ? (river ? 7 : path) : river ? P.water : solid);
    }
    for (let dx = -2; dx < 5; dx++) for (let d = -1; d <= 1; d++) if (![P.water, 7].includes(get(bx + dx, road[bx] + d))) set(bx + dx, road[bx] + d, path);
  }
  // guardian's arena
  for (let x = arenaX + 2; x < W - 2; x++) for (let yy = 3; yy < H - 3; yy++) set(x, yy, path);
  if (def.theme === 'camp') for (const [x, yy] of [[4, 4], [9, 4], [4, 15], [9, 15]]) set(arenaX + x, yy, P.tent);
  if (def.theme === 'camp') for (let s = 1; s < n; s++) { const x = Math.round(6 + (s + 0.5) * len); set(x, road[x] - 3, P.tent); set(x + 3, road[x + 3] - 3, P.fire); }
  // borders
  for (let x = 0; x < W; x++) for (const yy of [0, 1, H - 2, H - 1]) set(x, yy, solid);
  for (let yy = 0; yy < H; yy++) for (const x of [0, W - 2, W - 1]) set(x, yy, rift ? 15 : x === 0 ? solid : 15);
  const startY = road[1], endY = road[W - 3]; set(W - 2, endY, path);
  for (let x = 1; x < 6; x++) for (let d = -1; d <= 1; d++) set(x, startY + d, path);

  const block = new Set(BLOCKING);
  const zone = { id: def.id, name: def.name, area: true, theme: def.theme, ...(def.pal ? { pal: def.pal } : {}), levels: def.levels, width: W, height: H, tileSize: 16, layers: { ground: g, collide: g.map((t) => +block.has(t)) },
    playerStart: { x: 3, y: startY }, backGate: { x: 1, y: startY }, endGate: { x: W - 2, y: endY }, spawns: [], nodes: [] };
  const open = reachable(zone, zone.playerStart);
  g.forEach((t, k) => { if (!block.has(t) && !open.has(k)) { g[k] = solid; zone.layers.collide[k] = 1; } }); // no sealed pockets

  // squads: one roaming mid-section, a harder one right before each break
  def.squads.forEach((pair, s) => {
    const from = 6 + s * len;
    (pair.length === 1 ? [0.7] : [0.35, 0.8]).forEach((f, i) => {
      if (s === 0 && i === 0 && !rift && pair.length > 1) f = 0.5; // breathing room at the start
      const cx = Math.round(from + f * len), w = 7, h = 6, { core, extra } = parseSquad(pair[i]);
      zone.spawns.push({ packId: `s${s}_${i}`, squad: pair[i], section: s, monsterIds: [...new Set([...core, ...extra])], respawnMs: 60000,
        area: { x: Math.max(7, cx - 3), y: Math.min(H - 2 - h, Math.max(2, road[cx] - 3)), w, h } });
    });
  });
  zone.spawns.push({ packId: 'guardian', guardian: true, fixed: def.guardian, monsterIds: def.guardian, respawnMs: 300000,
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
// Each world has its own bush, and both move when either keeper falls.
export function secretSpot(state, zoneOf, world = 1) {
  const open = SECRETS.filter((s) => +s.parent[0] === world && isUnlocked(state, s.parent)); if (!open.length) return null;
  const rng = createRng(state.secretSeed + (world - 1) * 7919), def = rng.pick(open), z = zoneOf(def.parent);
  const seen = reachable(z, z.playerStart), taken = [...z.nodes, ...(z.riftGate ? [z.riftGate] : [])], path = (x, y) => PATHS.includes(z.layers.ground[y * z.width + x]);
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
  const a = areaOf(id); if (!worldOpen(state, worldOf(id))) return false; if (!a) return isTown(id);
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
