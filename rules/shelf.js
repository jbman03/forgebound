// The lucky shelf: three random finds at your level. It restocks free when you beat a guardian, or for gold.
import { createRng } from './rng.js';
import { rollAffixes, BAG_LIMIT } from './crafting.js';
import { diffOf } from './difficulty.js';
import { worldOpen } from './worlds.js';

export const SHELF_ODDS = [0, 0.45, 0.35, 0.14, 0.05, 0.01]; // Common to Mythic
const PRICE = { 1: [40, 80, 160, 340, 700, 1500], 2: [160, 300, 600, 1300, 2800, 6000], 3: [420, 700, 1300, 2800, 6000, 12000] };
export const newShelf = (seed, level) => ({ seed: seed >>> 0 || 1, lv: level, bought: [] });
export const restock = (state, rng) => ({ ...state, shelf: newShelf(rng.int(1, 1e9), state.level) });
export const restockCost = (state) => Math.round((30 + 6 * state.level) * diffOf(state).price);

export function shelfItems(state, recipes) {
  const { seed, lv, bought } = state.shelf, rng = createRng(seed), cap = diffOf(state).forgeMax, tier = lv >= 15 && worldOpen(state, 2) ? 3 : lv >= 5 ? 2 : 1;
  const pool = recipes.filter((r) => r.tier === tier && !r.unique && (!r.classId || r.classId === state.classId)), out = [];
  for (let slot = 0; slot < 3; slot++) {
    const recipe = pool.splice(rng.int(0, pool.length - 1), 1)[0];
    let roll = rng.next(), grade = 1;
    for (let g = 5; g > 1; g--) { if (roll < SHELF_ODDS[g]) { grade = g; break; } roll -= SHELF_ODDS[g]; }
    grade = Math.min(grade, cap);
    const level = Math.max(recipe.level, lv), affixes = rollAffixes(grade, level, rng, state.classId);
    const price = Math.round(PRICE[tier][grade] * (1 + 0.04 * Math.max(0, level - recipe.level)) * diffOf(state).price);
    out.push({ slot, sold: bought.includes(slot), price, level, item: { recipe: recipe.id, grade, plus: 0, affixes, ...(level > recipe.level ? { lv: level } : {}) } });
  }
  return out;
}
export function buyShelf(state, recipes, slot) {
  const s = shelfItems(state, recipes)[slot];
  if (!s || s.sold) throw new Error('Already sold');
  if (state.items.length >= BAG_LIMIT) throw new Error('Bag is full');
  if (state.gold < s.price) throw new Error('Not enough gold');
  const item = { id: state.nextItemId, ...s.item };
  return { item, state: { ...state, gold: state.gold - s.price, items: [...state.items, item], nextItemId: state.nextItemId + 1, shelf: { ...state.shelf, bought: [...state.shelf.bought, slot] } } };
}
export function payRestock(state, rng) {
  const cost = restockCost(state); if (state.gold < cost) throw new Error('Not enough gold');
  return restock({ ...state, gold: state.gold - cost }, rng);
}
export const shelfProblem = (s) => (!s || !Number.isInteger(s.seed) || s.seed < 1 || !Number.isInteger(s.lv) || s.lv < 1 || !Array.isArray(s.bought) || !s.bought.every((n) => [0, 1, 2].includes(n)) ? 'shelf' : null);
