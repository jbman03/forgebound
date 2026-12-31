// Runes: effects carved into gear. And the Runesmith, a second class that carves better ones. Pure rules.
import { pickMaterials } from './crafting.js';
import { worldOpen } from './worlds.js';

export const RANKS = ['I', 'II', 'III'];
const ARMOR = ['head', 'body', 'feet', 'offhand'], ANY = ['weapon', ...ARMOR, 'charm'];
// per: stat gained for each hero level, by rank. flat: fixed stat. battle: something that happens in a fight.
export const RUNES = {
  might: { name: 'Might', color: '#ff8a5c', slots: ['weapon', 'charm'], per: { power: [0.12, 0.19, 0.26] }, needs: { blackiron_ore: 2 }, text: 'More Power.' },
  keen: { name: 'Keen', color: '#ffe066', slots: ['weapon', 'charm'], flat: { crit: [0.03, 0.05, 0.08] }, needs: { wolf_pelt: 2 }, text: 'More critical hits.' },
  ember: { name: 'Ember', color: '#ff6a3c', slots: ['weapon'], battle: { burn: [0.12, 0.18, 0.25] }, needs: { ember_core: 2 }, text: 'Your hits can set enemies on fire.' },
  frost: { name: 'Frost', color: '#7ad8ff', slots: ['weapon'], battle: { slow: [0.15, 0.22, 0.3] }, needs: { spider_silk: 3 }, text: 'Your hits can slow enemies, so they act later.' },
  stone: { name: 'Stone', color: '#b8b8c8', slots: ARMOR, per: { def: [0.1, 0.14, 0.18] }, needs: { blackiron_ore: 2 }, text: 'More Defense.' },
  heart: { name: 'Heart', color: '#ff7a9a', slots: [...ARMOR, 'charm'], per: { hp: [0.7, 1, 1.3] }, needs: { emberwood: 2 }, text: 'More HP.' },
  veil: { name: 'Veil', color: '#c98aff', slots: [...ARMOR, 'charm'], per: { mdef: [0.12, 0.18, 0.24] }, needs: { spider_silk: 2 }, text: 'More Magic defense.' },
  spring: { name: 'Spring', color: '#6fb4ff', slots: ANY, per: { mp: [0.5, 0.9, 1.3] }, needs: { emberwood: 2 }, text: 'More MP.' },
  wind: { name: 'Wind', color: '#a8f0c8', slots: ['feet', 'charm'], flat: { speed: [1, 2, 3] }, needs: { wolf_pelt: 2 }, text: 'More Speed, so you act sooner and miss less.' },
  mending: { name: 'Mending', color: '#7cdb7c', slots: ['body', 'charm'], battle: { regen: [0.01, 0.015, 0.02] }, needs: { ember_core: 2 }, text: 'Recover a little HP at the start of each of your turns.' },
};
export const RUNE_IDS = Object.keys(RUNES);

// ---- the Runesmith
export const SECOND_CAP = 10, FORGED_NEEDED = 25;
export const forgedCount = (state) => Object.values(state.path.crafts).reduce((a, b) => a + b, 0);
export const trialLevel = (level) => Math.min(level, 32); // the golem stops growing here, so the trial never becomes a wall
export const isRunesmith = (state) => state.second?.id === 'runesmith';
export const trialReady = (state) => worldOpen(state, 2) && !isRunesmith(state) && forgedCount(state) >= FORGED_NEEDED;
export const becomeRunesmith = (state) => (isRunesmith(state) ? state : { ...state, second: { id: 'runesmith', level: 1, xp: 0 } });
export const secondNeed = (level) => 60 * level;
export const SECOND_XP = { battle: 15, forge: 25, carve: 20 };
export const runeLevel = (state) => (isRunesmith(state) ? state.second.level : 0);
export function gainSecond(state, amount) {
  if (!isRunesmith(state)) return { state, ups: 0 };
  let { level, xp } = state.second, ups = 0; xp += amount;
  while (level < SECOND_CAP && xp >= secondNeed(level)) { xp -= secondNeed(level); level++; ups++; }
  if (level >= SECOND_CAP) xp = 0;
  return { state: { ...state, second: { ...state.second, level, xp } }, ups };
}
export const PERKS = [
  [1, 'A second rune slot on every weapon, and the skill Rune Strike'], [2, 'Rank II runes'], [4, 'Skill: Ward Rune'], [5, 'A second rune slot on all your gear'],
  [7, 'Rank III runes'], [8, 'Skill: Rune Storm'], [10, 'All your runes grow stronger still'],
];
export const RUNE_SKILLS = [['rune_strike', 1], ['ward_rune', 4], ['rune_storm', 8]];
export const secondSkills = (state) => RUNE_SKILLS.filter(([, l]) => runeLevel(state) >= l).map(([id]) => id);
export const secondRank = (state) => 1 + Math.floor(runeLevel(state) / 3); // rune skills grow with the class
export const topRank = (state) => (runeLevel(state) >= 7 ? 3 : runeLevel(state) >= 2 ? 2 : 1);
export const slotCount = (state, recipe) => 1 + (runeLevel(state) >= (recipe.slot === 'weapon' ? 1 : 5) ? 1 : 0);
export const runeStrength = (state) => (1 + 0.01 * runeLevel(state)) * (runeLevel(state) >= SECOND_CAP ? 1.15 : 1);

// ---- what a rune gives this hero
export function runeStats(state, rune) {
  const r = RUNES[rune.id], k = runeStrength(state), out = {};
  for (const [s, v] of Object.entries(r.per || {})) out[s] = Math.max(1, Math.round(v[rune.rank - 1] * state.level * k));
  for (const [s, v] of Object.entries(r.flat || {})) out[s] = s === 'crit' ? Math.round(v[rune.rank - 1] * k * 1000) / 1000 : Math.round(v[rune.rank - 1] * k);
  return out;
}
export const runeBattle = (state, rune) => Object.fromEntries(Object.entries(RUNES[rune.id].battle || {}).map(([s, v]) => [s, Math.round(v[rune.rank - 1] * runeStrength(state) * 1000) / 1000]));
const CAP = { burn: 0.5, slow: 0.5, regen: 0.05 };
// Everything the worn runes do in battle, added together: { burn, slow, regen }.
export function runeEffects(state) {
  const out = {};
  for (const id of Object.values(state.equipped)) for (const rune of state.items.find((i) => i.id === id)?.runes || []) for (const [s, v] of Object.entries(runeBattle(state, rune))) out[s] = Math.min(CAP[s], (out[s] || 0) + v);
  return out;
}

// ---- carving. A new rune replaces whatever was in that slot.
export const runeFits = (recipe, id) => RUNES[id].slots.includes(recipe.slot);
export const carveCost = (id, rank) => ({ gold: [150, 450, 1200][rank - 1], needs: Object.fromEntries([...Object.entries(RUNES[id].needs).map(([m, n]) => [m, n * rank]), ...(rank === 3 ? [['kiln_heart', 1]] : [])]) });
export function carveProblem(state, itemId, recipesById, slot, id, rank) {
  const item = state.items.find((i) => i.id === itemId), r = item && recipesById[item.recipe];
  if (!r || !RUNES[id]) return 'No such item';
  if (!worldOpen(state, 2)) return 'Not known yet';
  if (!runeFits(r, id)) return 'Does not fit here';
  if (slot >= slotCount(state, r) || slot > (item.runes?.length || 0)) return 'No free slot';
  if (rank > topRank(state)) return isRunesmith(state) ? `Needs Runesmith level ${rank === 2 ? 2 : 7}` : 'Needs the Runesmith class';
  if (item.runes?.some((x, i) => i !== slot && x.id === id)) return 'This item already has one';
  const now = item.runes?.[slot]; if (now && now.id === id && now.rank === rank) return 'Already carved';
  const cost = carveCost(id, rank);
  if (state.gold < cost.gold) return 'Not enough gold';
  return pickMaterials(state, cost.needs, 'lowest') ? null : 'Not enough materials';
}
export function carve(state, itemId, recipesById, slot, id, rank) {
  const problem = carveProblem(state, itemId, recipesById, slot, id, rank); if (problem) throw new Error(problem);
  const cost = carveCost(id, rank), { picks } = pickMaterials(state, cost.needs, 'lowest'), materials = { ...state.materials };
  for (const [m, take] of Object.entries(picks)) materials[m] = materials[m].map((n, q) => n - take[q]);
  const items = state.items.map((i) => { if (i.id !== itemId) return i; const runes = [...(i.runes || [])]; runes[slot] = { id, rank }; return { ...i, runes }; });
  return gainSecond({ ...state, gold: state.gold - cost.gold, materials, items }, SECOND_XP.carve * rank);
}

export const runesProblem = (runes) => (runes === undefined || (Array.isArray(runes) && runes.length <= 2 && runes.every((r) => r && RUNES[r.id] && Number.isInteger(r.rank) && r.rank >= 1 && r.rank <= 3)) ? null : 'runes');
export const secondProblem = (s) => (s === null || (s && s.id === 'runesmith' && Number.isInteger(s.level) && s.level >= 1 && s.level <= SECOND_CAP && Number.isInteger(s.xp) && s.xp >= 0) ? null : 'second class');
