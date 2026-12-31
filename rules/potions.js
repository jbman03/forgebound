// Apothecary: potions you carry into battle. Bought with gold or brewed from materials. Pure rules.
import { diffOf } from './difficulty.js';
import { pickMaterials, profLevel } from './crafting.js';

export const CARRY = 5; // of each kind
export const BREW_XP = 25;
export const potionCount = (state, id) => state.potions[id] || 0;
export const potionPrice = (p, diff) => Math.round(p.price * diff.price);
const add = (state, id, n) => ({ ...state, potions: { ...state.potions, [id]: Math.min(CARRY, potionCount(state, id) + n) } });
export const givePotions = (state, list = {}) => Object.entries(list).reduce((s, [id, n]) => add(s, id, n), state);

export function buyPotionProblem(state, p) {
  if (state.level < p.level) return `Needs level ${p.level}`;
  if (potionCount(state, p.id) >= CARRY) return `You can carry ${CARRY}`;
  return state.gold < potionPrice(p, diffOf(state)) ? 'Not enough gold' : null;
}
export function buyPotion(state, p) {
  const problem = buyPotionProblem(state, p); if (problem) throw new Error(problem);
  return { ...add(state, p.id, 1), gold: state.gold - potionPrice(p, diffOf(state)) };
}
export function brewProblem(state, p) {
  if (state.level < p.level) return `Needs level ${p.level}`;
  if (potionCount(state, p.id) >= CARRY) return `You can carry ${CARRY}`;
  return pickMaterials(state, p.needs, 'lowest') ? null : 'Not enough materials';
}
export const doubleChance = (state) => Math.min(0.5, 0.1 + 0.03 * (profLevel(state.professions.alchemy) - 1));
export function brew(state, p, rng) {
  const problem = brewProblem(state, p); if (problem) throw new Error(problem);
  const { picks } = pickMaterials(state, p.needs, 'lowest'), materials = { ...state.materials };
  for (const [id, take] of Object.entries(picks)) materials[id] = materials[id].map((n, q) => n - take[q]);
  const made = rng.chance(doubleChance(state)) ? 2 : 1;
  return { made, state: { ...add({ ...state, materials }, p.id, made), professions: { ...state.professions, alchemy: state.professions.alchemy + BREW_XP } } };
}
export function spendPotion(state, id) {
  if (potionCount(state, id) < 1) throw new Error('None left');
  return { ...state, potions: { ...state.potions, [id]: state.potions[id] - 1 } };
}
// Out of battle only healing and mana potions do anything. hp/mp of null means full.
export function drinkProblem(state, p, max) {
  if (potionCount(state, p.id) < 1) return 'None left';
  if (!p.hp && !p.mp) return 'Use it in battle';
  const hurt = p.hp && state.hp != null && state.hp < max.maxHp, tired = p.mp && state.mp != null && state.mp < max.maxMp;
  return hurt || tired ? null : `${p.hp ? 'HP' : 'MP'} is already full`;
}
export function drink(state, p, max) {
  const problem = drinkProblem(state, p, max); if (problem) throw new Error(problem);
  const s = spendPotion(state, p.id);
  if (p.hp) s.hp = Math.min(max.maxHp, s.hp + Math.round(max.maxHp * p.hp));
  if (p.mp) s.mp = Math.min(max.maxMp, s.mp + Math.round(max.maxMp * p.mp));
  return s;
}
export const potionsProblem = (v) => (v == null || typeof v !== 'object' || Array.isArray(v) || !Object.values(v).every((n) => Number.isInteger(n) && n >= 0 && n <= CARRY) ? 'potions' : null);
