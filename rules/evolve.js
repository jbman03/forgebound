// Evolving gear: the same item grows with you. First it is reworked into its stronger form (Copper Sword into
// Iron Longsword), then it climbs the grades. Nothing is lost: upgrades, level and bonus stats all stay. No luck involved.
import { GRADES, pickMaterials, rollAffixes, itemLevel } from './crafting.js';
import { diffOf } from './difficulty.js';
import { worldOpen } from './worlds.js';

export const FORM_PLUS = 3; // upgrades needed to change form
export const gradePlus = (grade) => grade + 2; // Common needs +2, Uncommon +3, ... Legendary +6
export const itemName = (item, recipe) => recipe.evolved?.[item.grade] || recipe.name;

// What this item can become next, or null at the very top.
export function nextEvolution(state, item, recipesById) {
  const r = recipesById[item.recipe], into = r.into && recipesById[r.into];
  if (into && worldOpen(state, into.world)) return { kind: 'form', recipe: into, grade: item.grade, plus: FORM_PLUS, level: into.level, gold: into.tier === 3 ? 240 : 60, needs: into.needs };
  if (item.grade >= GRADES.length - 1) return null;
  const g = item.grade + 1, main = Object.keys(r.needs)[0], tusks = Math.max(0, g - 2);
  return { kind: 'grade', recipe: r, grade: g, plus: gradePlus(item.grade), level: 1, gold: 60 * r.tier * g * g, needs: { [main]: 3 + g * 2, ...(tusks && main !== 'ogre_tusk' ? { ogre_tusk: tusks } : {}) } };
}
export function evolveProblem(state, item, recipesById) {
  const e = nextEvolution(state, item, recipesById);
  if (!e) return 'Fully evolved';
  if (e.kind === 'grade' && e.grade > diffOf(state).forgeMax) return `${GRADES[e.grade]} needs a harder difficulty`;
  if (item.plus < e.plus) return `Upgrade it to +${e.plus} first`;
  if (state.level < e.level) return `Needs level ${e.level}`;
  if (state.gold < e.gold) return 'Not enough gold';
  return pickMaterials(state, e.needs, 'lowest') ? null : 'Not enough materials';
}
export function evolve(state, id, recipesById, rng) {
  const item = state.items.find((i) => i.id === id), problem = item ? evolveProblem(state, item, recipesById) : 'no such item';
  if (problem) throw new Error(problem);
  const e = nextEvolution(state, item, recipesById), { picks } = pickMaterials(state, e.needs, 'lowest'), materials = { ...state.materials };
  for (const [m, take] of Object.entries(picks)) materials[m] = materials[m].map((n, q) => n - take[q]);
  const next = { ...item, recipe: e.recipe.id, grade: e.grade };
  if (e.kind === 'grade') {
    // one more bonus stat, never repeating one it already has
    const fresh = Array.from({ length: 20 }, () => rollAffixes(1, itemLevel(item, e.recipe), rng, state.classId)[0]).find((a) => !item.affixes.some((b) => b.stat === a.stat));
    if (fresh) next.affixes = [...item.affixes, fresh];
  }
  return { ...state, gold: state.gold - e.gold, materials, items: state.items.map((i) => (i.id === id ? next : i)) };
}
