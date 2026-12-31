// Millbrook general store: what gold buys, and what the shopkeeper pays. Pure rules.
import { DIFFICULTIES, diffOf } from './difficulty.js';
import { worldOpen } from './worlds.js';
import { addMaterials, rollAffixes, BAG_LIMIT, isEquipped } from './crafting.js';

const GEAR_PRICE = { 1: [40, 90, 200, 420], 2: [160, 340, 700, 1500], 3: [420, 900, 1900, 4000] }; // Common to Epic; difficulty decides how many are on sale
const SELL_PRICE = { 1: [8, 14, 22, 32, 50, 80], 2: [20, 36, 60, 90, 140, 220], 3: [50, 90, 150, 230, 360, 560] }; // by grade
export const SHOP_QUALITIES = [1, 2]; // Standard and Fine

export const gearPrice = (recipe, grade, diff = DIFFICULTIES.normal) => Math.round(GEAR_PRICE[recipe.tier][grade] * diff.price);
export const materialPrice = (mat, quality, diff = DIFFICULTIES.normal) => Math.round(mat.price * (quality === 2 ? 2.5 : 1) * diff.price);
export const sellPrice = (item, recipe) => SELL_PRICE[recipe.tier][item.grade];
export const shopRecipes = (recipes, classId, state) => recipes.filter((r) => !r.notSold && (!r.world || (state && worldOpen(state, r.world))) && (!r.classId || r.classId === classId));
export const shopMaterials = (materials, state) => materials.filter((m) => m.price && (!m.world || (state && worldOpen(state, m.world))));

export function buyGearProblem(state, recipe, grade) {
  if (recipe.notSold || !worldOpen(state, recipe.world) || !(grade in GEAR_PRICE[recipe.tier]) || grade > diffOf(state).shopMax) return 'Not sold here';
  if (state.items.length >= BAG_LIMIT) return 'Bag is full';
  if (state.gold < gearPrice(recipe, grade, diffOf(state))) return 'Not enough gold';
  return null;
}
export function buyGear(state, recipe, grade, rng) {
  const problem = buyGearProblem(state, recipe, grade);
  if (problem) throw new Error(problem);
  const item = { id: state.nextItemId, recipe: recipe.id, grade, plus: 0, affixes: rollAffixes(grade, recipe.level, rng, state.classId) };
  return { state: { ...state, gold: state.gold - gearPrice(recipe, grade, diffOf(state)), items: [...state.items, item], nextItemId: state.nextItemId + 1 }, item };
}
export function buyMaterial(state, mat, quality) {
  if (!mat.price || !SHOP_QUALITIES.includes(quality)) throw new Error('Not sold here');
  const cost = materialPrice(mat, quality, diffOf(state));
  if (state.gold < cost) throw new Error('Not enough gold');
  return { ...addMaterials(state, [{ id: mat.id, quality, qty: 1 }]), gold: state.gold - cost };
}
export function sell(state, id, recipesById) {
  const item = state.items.find((i) => i.id === id);
  if (!item) throw new Error('no such item');
  if (recipesById[item.recipe].unique) throw new Error('Unique items cannot be sold');
  if (isEquipped(state, id)) throw new Error('Take it off first');
  return { ...state, gold: state.gold + sellPrice(item, recipesById[item.recipe]), items: state.items.filter((i) => i.id !== id) };
}
