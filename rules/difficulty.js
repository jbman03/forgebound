// Difficulty decides enemy strength, rewards, what the store sells, how far the forge can go,
// and which unique item Grask One-Eye drops. It can be changed at any time.
export const DIFFICULTIES = {
  easy: { id: 'easy', name: 'Easy', color: '#7cdb7c', hp: 0.8, atk: 0.8, xp: 1, gold: 1, price: 0.8, shopMax: 1, forgeMax: 2, plusMax: 5, unique: 'maren_coat', unique2: 'nan_shawl',
    blurb: 'Weaker enemies and a cheaper store.' },
  normal: { id: 'normal', name: 'Normal', color: '#f1e6c8', hp: 1, atk: 1, xp: 1, gold: 1, price: 1, shopMax: 1, forgeMax: 3, plusMax: 5, unique: 'grask_eye', unique2: 'brask_signet',
    blurb: 'The standard game.' },
  hard: { id: 'hard', name: 'Hard', color: '#ffb35c', hp: 1.25, atk: 1.15, xp: 1.2, gold: 1.25, price: 1, shopMax: 2, forgeMax: 4, plusMax: 7, unique: 'ogrehide_plate', unique2: 'kilnwalkers',
    blurb: 'Tougher enemies. More XP and gold.' },
  sundered: { id: 'sundered', name: 'Sundered', color: '#ff6a5c', hp: 1.6, atk: 1.3, xp: 1.5, gold: 1.6, price: 1.25, shopMax: 3, forgeMax: 5, plusMax: 10, unique: 'first_hammer', unique2: 'second_hammer',
    blurb: 'Brutal. The only way to Mythic gear.' },
};
export const DIFFICULTY_IDS = Object.keys(DIFFICULTIES);
export const diffOf = (state) => DIFFICULTIES[state.difficulty] || DIFFICULTIES.normal;

export const scaleEnemy = (stats, diff) => ({
  ...stats, maxHp: Math.round(stats.maxHp * diff.hp), atk: Math.round(stats.atk * diff.atk), matk: Math.round(stats.matk * diff.atk),
});

// Beating Grask or Brask gives this difficulty's unique item, once each. Returns { state, item } (item null if already owned).
export function claimUnique(state, monsterIds, recipesById) {
  const d = diffOf(state), id = monsterIds.includes('grask') ? d.unique : monsterIds.includes('brask') ? d.unique2 : null, r = recipesById[id];
  if (!r || state.uniques.includes(id)) return { state, item: null };
  const item = { id: state.nextItemId, recipe: id, grade: r.grade, plus: 0, affixes: [] };
  return { state: { ...state, items: [...state.items, item], nextItemId: state.nextItemId + 1, uniques: [...state.uniques, id] }, item };
}
