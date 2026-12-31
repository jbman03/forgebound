// Materials, forging, gear, upgrades and professions. Pure rules: no Phaser, no DOM.
import { STAT_KEYS } from './stats.js';
import { diffOf } from './difficulty.js';
import { worldOpen } from './worlds.js';
import { runeStats, runesProblem } from './runes.js';

export const QUALITIES = ['Crude', 'Standard', 'Fine', 'Pristine'];
export const GRADES = ['Common', 'Uncommon', 'Rare', 'Epic', 'Legendary', 'Mythic']; // how high you can go depends on difficulty
export const SLOTS = ['weapon', 'offhand', 'head', 'body', 'feet', 'charm'];
export const GRADE_MULT = [1, 1.15, 1.3, 1.5, 1.75, 2.05];
export const MAX_PLUS = 10; // the most any difficulty allows
export const BAG_LIMIT = 60;
export const PROF_CAP = 15, PROF_XP = 100;
export const NODE_RESPAWN_MS = 90000;
export const GATHER_XP = 20, CRAFT_XP = 30;
const ANVIL = { perfect: 10, good: 7, average: 5, miss: 0 };

export const emptyEquip = () => ({ weapon: null, offhand: null, head: null, body: null, feet: null, charm: null });
export const profLevel = (xp) => Math.min(PROF_CAP, 1 + Math.floor((xp || 0) / PROF_XP));
export const anvilScore = (taps) => taps.reduce((a, g) => a + (ANVIL[g] ?? 0), 0);

// ---- materials: state.materials[id] = [crude, standard, fine, pristine]
export function rollQuality(rng, bonus = 0) {
  const r = rng.next() + bonus;
  return r >= 0.97 ? 3 : r >= 0.78 ? 2 : r >= 0.35 ? 1 : 0;
}
export const haveMaterial = (state, id) => (state.materials[id] || []).reduce((a, b) => a + b, 0);
export function addMaterials(state, finds) {
  const materials = { ...state.materials };
  for (const { id, quality, qty } of finds) {
    const row = [...(materials[id] || [0, 0, 0, 0])];
    row[quality] += qty; materials[id] = row;
  }
  return { ...state, materials };
}
export function gather(state, node, rng, now) {
  const quality = rollQuality(rng, (profLevel(state.professions.gathering) - 1) * 0.02);
  const find = { id: node.material, quality, qty: rng.int(1, 2) };
  const s = addMaterials(state, [find]);
  s.professions = { ...s.professions, gathering: s.professions.gathering + GATHER_XP };
  s.nodes = { ...s.nodes, [node.id]: now + NODE_RESPAWN_MS };
  s.path = { ...s.path, gathered: s.path.gathered + find.qty };
  return { state: s, find };
}
export function nodeReady(state, id, now) {
  const wait = (state.nodes[id] || 0) - now;
  return wait <= 0 || wait > NODE_RESPAWN_MS; // a clock set backwards never locks a node
}
export function rollLoot(defs, rng) {
  const out = {};
  for (const def of defs) for (const d of def.drops || []) {
    if (!rng.chance(d.chance)) continue;
    const quality = rollQuality(rng, d.bonus || 0), key = `${d.id}:${quality}`;
    out[key] = out[key] || { id: d.id, quality, qty: 0 };
    out[key].qty += rng.int(d.qty[0], d.qty[1]);
  }
  return Object.values(out);
}

// Choose which stacks to spend. prefer: 'best' or 'lowest'. Returns null when short.
export function pickMaterials(state, needs, prefer = 'best') {
  const order = prefer === 'best' ? [3, 2, 1, 0] : [0, 1, 2, 3];
  const picks = {}; let total = 0, sum = 0;
  for (const [id, need] of Object.entries(needs)) {
    const row = state.materials[id] || [0, 0, 0, 0], take = [0, 0, 0, 0];
    let left = need;
    for (const q of order) { take[q] = Math.min(row[q], left); left -= take[q]; sum += take[q] * q; }
    if (left > 0) return null;
    picks[id] = take; total += need;
  }
  return { picks, avg: total ? sum / total : 0 };
}
function spend(state, picks) {
  const materials = { ...state.materials };
  for (const [id, take] of Object.entries(picks)) materials[id] = materials[id].map((n, q) => n - take[q]);
  return { ...state, materials };
}

// ---- forging
// Better materials, a higher smithing level and cleaner anvil taps (0-30) all raise the odds.
export function gradeChances({ avg, smithing, anvil = 15, cap = 3 }) {
  const score = avg * 12 + smithing * 2 + anvil;
  const clamp = (v, hi) => Math.min(hi, Math.max(0, v));
  const mythic = cap >= 5 ? clamp((score - 60) / 450, 0.08) : 0;
  const legendary = cap >= 4 ? clamp((score - 50) / 300, 0.14) : 0;
  const epicRoll = clamp((score - 50) / 150, 0.25), epic = cap >= 3 ? epicRoll : 0;
  const rare = clamp((score - 25) / 120, 0.45) + (cap < 3 ? epicRoll : 0);
  const uncommon = Math.min(1 - mythic - legendary - epic - rare, clamp(0.15 + score / 120, 0.6));
  return [Math.max(0, 1 - mythic - legendary - epic - rare - uncommon), uncommon, rare, epic, legendary, mythic];
}
const AFFIX_FLAT = [{ stat: 'hp', per: 6 }, { stat: 'crit', per: 0.01 }];
const NO_INT = ['warrior', 'ranger', 'rogue', 'smith']; // INT does nothing useful for them, so they never roll it
export function rollAffixes(count, level, rng, classId) {
  const pool = [...STAT_KEYS.filter((k) => k !== 'INT' || !NO_INT.includes(classId)).map((stat) => ({ stat, per: 1 })), ...AFFIX_FLAT], out = [];
  for (let i = 0; i < count; i++) {
    const a = pool.splice(rng.int(0, pool.length - 1), 1)[0];
    out.push({ stat: a.stat, value: Math.round(a.per * (1 + Math.floor(level / 4) + rng.int(0, 1)) * 100) / 100 });
  }
  return out;
}
// Gear your hero can use, plus gear for allies who have joined (recipe.ally names the scene they join in).
export const forTeam = (state, r) => !r.classId || r.classId === state.classId || (!!r.ally && state.scenesSeen.includes(r.ally));
export function craftProblem(state, recipe, prefer) {
  if (recipe.unique) return 'Cannot be forged';
  if (!worldOpen(state, recipe.world)) return 'Not known yet';
  if (!forTeam(state, recipe)) return 'Not for your class';
  if (state.level < recipe.level) return `Needs level ${recipe.level}`;
  if (state.items.length >= BAG_LIMIT) return 'Bag is full';
  if (!pickMaterials(state, recipe.needs, prefer)) return 'Not enough materials';
  return null;
}
export function craft(state, recipe, { prefer = 'best', anvil = 15, rng }) {
  const problem = craftProblem(state, recipe, prefer);
  if (problem) throw new Error(problem);
  const { picks, avg } = pickMaterials(state, recipe.needs, prefer);
  const chances = gradeChances({ avg, smithing: profLevel(state.professions.smithing), anvil, cap: diffOf(state).forgeMax });
  let r = rng.next(), grade = 0;
  for (let g = 5; g > 0; g--) { if (r < chances[g]) { grade = g; break; } r -= chances[g]; }
  const item = { id: state.nextItemId, recipe: recipe.id, grade, plus: 0, affixes: rollAffixes(grade, recipe.level, rng, recipe.classId || state.classId) };
  const s = spend(state, picks);
  s.items = [...s.items, item]; s.nextItemId += 1;
  s.professions = { ...s.professions, smithing: s.professions.smithing + CRAFT_XP * recipe.tier };
  s.path = { ...s.path, crafts: { ...s.path.crafts, [recipe.slot]: (s.path.crafts[recipe.slot] || 0) + 1 } };
  return { state: s, item };
}

// ---- gear
// Each level past a recipe's own adds this share of its stats. Stronger tiers start higher, so they climb slower.
const PER_LEVEL = { 1: 0.07, 2: 0.07, 3: 0.04 };
export function itemStats(item, recipe) {
  const per = PER_LEVEL[recipe.tier] || 0.07;
  const deep = Math.max(0, (item.lv || 0) - recipe.level); // rift gear carries its own level
  const mult = GRADE_MULT[item.grade] * (1 + 0.08 * item.plus) * (1 + per * deep), out = {};
  for (const [k, v] of Object.entries(recipe.stats)) out[k] = k === 'crit' || k === 'block' ? Math.round(v * mult * 1000) / 1000 : Math.round(v * mult);
  // Every upgrade must be visible: the main stat always rises by at least 1 per plus.
  const main = Object.keys(recipe.stats)[0];
  if (main !== 'crit') out[main] = Math.max(out[main], Math.round(recipe.stats[main] * GRADE_MULT[item.grade] * (1 + per * deep)) + item.plus);
  for (const a of item.affixes) out[a.stat] = Math.round(((out[a.stat] || 0) + a.value) * 1000) / 1000;
  return out;
}
export const itemLevel = (item, recipe) => Math.max(recipe.level, item.lv || 0);
export function gearTotals(state, recipesById) {
  const t = {};
  for (const slot of SLOTS) {
    const item = state.items.find((i) => i.id === state.equipped[slot]), recipe = item && recipesById[item.recipe];
    if (!recipe) continue;
    for (const [k, v] of Object.entries(itemStats(item, recipe))) t[k] = (t[k] || 0) + v;
    for (const rune of item.runes || []) for (const [k, v] of Object.entries(runeStats(state, rune))) t[k] = Math.round(((t[k] || 0) + v) * 1000) / 1000;
  }
  return t;
}
// Off-hand bonuses for the block bar: extra damage blocked, and a wider parry line. Both are capped.
export const blockBonus = (gear) => ({ block: Math.min(0.35, gear.block || 0), parryMs: Math.min(40, gear.parry || 0) });
export const gearEffects = (state, recipesById) =>
  SLOTS.map((s) => recipesById[state.items.find((i) => i.id === state.equipped[s])?.recipe]?.effect).filter(Boolean);
const findItem = (state, id) => {
  const item = state.items.find((i) => i.id === id);
  if (!item) throw new Error('no such item');
  return item;
};
export function equip(state, id, recipesById) {
  const r = recipesById[findItem(state, id).recipe];
  if (r.classId && r.classId !== state.classId) throw new Error('Not for your class');
  if (state.level < itemLevel(findItem(state, id), r)) throw new Error(`Needs level ${itemLevel(findItem(state, id), r)}`);
  if (wornByOther(state, id)) throw new Error('Someone else is wearing it');
  return { ...state, equipped: { ...state.equipped, [r.slot]: id } };
}
export const unequip = (state, slot) => ({ ...state, equipped: { ...state.equipped, [slot]: null } });
export const wornHere = (state, id) => Object.values(state.equipped).includes(id);
export const wornByOther = (state, id) => Object.values(state.team?.gear || {}).some((g) => Object.values(g).includes(id));
export const isEquipped = (state, id) => wornHere(state, id) || wornByOther(state, id); // by anyone on the team

export function upgradeCost(item, recipe) {
  const n = item.plus + 1;
  return { gold: 10 * n * recipe.tier, needs: { [Object.keys(recipe.needs)[0]]: Math.min(5, n) } };
}
export function upgradeProblem(state, id, recipesById) {
  const item = findItem(state, id);
  if (item.plus >= diffOf(state).plusMax) return 'Fully upgraded';
  const cost = upgradeCost(item, recipesById[item.recipe]);
  if (state.gold < cost.gold) return 'Not enough gold';
  if (!pickMaterials(state, cost.needs, 'lowest')) return 'Not enough materials';
  return null;
}
export function upgrade(state, id, recipesById) {
  const problem = upgradeProblem(state, id, recipesById);
  if (problem) throw new Error(problem);
  const item = findItem(state, id), cost = upgradeCost(item, recipesById[item.recipe]);
  const s = spend(state, pickMaterials(state, cost.needs, 'lowest').picks);
  s.gold -= cost.gold;
  s.items = s.items.map((i) => (i.id === id ? { ...i, plus: i.plus + 1 } : i));
  return s;
}
// Reforging brings an item up to your own level, uniques included.
export function reforgeCost(item, recipe, level) {
  const up = level - itemLevel(item, recipe);
  return { gold: Math.round(3 * recipe.tier * up * (1 + level / 50)), needs: { [Object.keys(recipe.needs)[0]]: Math.max(1, Math.ceil(up / 5)) } };
}
export function reforgeProblem(state, id, recipesById) {
  const item = findItem(state, id), recipe = recipesById[item.recipe];
  if (itemLevel(item, recipe) >= state.level) return 'Already at your level';
  const cost = reforgeCost(item, recipe, state.level);
  if (state.gold < cost.gold) return 'Not enough gold';
  return pickMaterials(state, cost.needs, 'lowest') ? null : 'Not enough materials';
}
export function reforge(state, id, recipesById) {
  const problem = reforgeProblem(state, id, recipesById);
  if (problem) throw new Error(problem);
  const item = findItem(state, id), cost = reforgeCost(item, recipesById[item.recipe], state.level);
  const s = spend(state, pickMaterials(state, cost.needs, 'lowest').picks);
  s.gold -= cost.gold; s.items = s.items.map((i) => (i.id === id ? { ...i, lv: state.level } : i));
  return s;
}
// Salvage returns half of each material (rounded down, at least 1 of the main one), better grade = better quality.
export function salvage(state, id, recipesById) {
  const item = findItem(state, id);
  if (recipesById[item.recipe].unique) throw new Error('Unique items cannot be salvaged');
  if (isEquipped(state, id)) throw new Error('Take it off first');
  const finds = Object.entries(recipesById[item.recipe].needs)
    .map(([mid, n], i) => ({ id: mid, quality: Math.min(2, item.grade), qty: Math.max(i === 0 ? 1 : 0, Math.floor(n / 2)) })).filter((f) => f.qty);
  const s = addMaterials(state, finds);
  s.items = s.items.filter((i) => i.id !== id);
  return { state: s, finds };
}

export const emptyCraftState = () => ({
  materials: {}, items: [], equipped: emptyEquip(), nextItemId: 1, professions: { gathering: 0, smithing: 0, alchemy: 0 }, nodes: {},
});
// Used by the save checker: returns a reason when any crafting field is damaged.
export function craftStateProblem(o) {
  const obj = (v) => v != null && typeof v === 'object' && !Array.isArray(v), whole = (v) => Number.isInteger(v) && v >= 0;
  if (!obj(o.materials) || !Object.values(o.materials).every((r) => Array.isArray(r) && r.length === 4 && r.every(whole))) return 'materials';
  if (!whole(o.nextItemId) || !Array.isArray(o.items)) return 'items';
  const ids = new Set();
  for (const i of o.items) {
    if (!obj(i) || !whole(i.id) || i.id >= o.nextItemId || ids.has(i.id) || typeof i.recipe !== 'string') return 'item';
    if (!whole(i.grade) || i.grade >= GRADES.length || !whole(i.plus) || i.plus > MAX_PLUS || !Array.isArray(i.affixes)) return 'item';
    if (i.lv !== undefined && (!whole(i.lv) || i.lv > 100)) return 'item';
    if (!i.affixes.every((a) => obj(a) && [...STAT_KEYS, 'hp', 'crit'].includes(a.stat) && Number.isFinite(a.value) && a.value >= 0)) return 'affix';
    if (runesProblem(i.runes)) return 'runes';
    ids.add(i.id);
  }
  if (!obj(o.equipped) || !SLOTS.every((s) => o.equipped[s] === null || ids.has(o.equipped[s]))) return 'equipped';
  if (!obj(o.professions) || !whole(o.professions.gathering) || !whole(o.professions.smithing) || !whole(o.professions.alchemy)) return 'professions';
  if (!obj(o.nodes) || !Object.values(o.nodes).every(Number.isFinite)) return 'nodes';
  return null;
}
