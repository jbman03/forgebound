// Quests: one main story chain (starts by itself) plus side quests taken from the board. Pure rules.
import { addMaterials, haveMaterial, pickMaterials } from './crafting.js';
import { givePotions } from './potions.js';
import { applyXp } from './leveling.js';
import { STAT_KEYS } from './stats.js';

export const emptyQuests = () => ({ active: { m1: 0 }, done: [] });
export const isActive = (state, id) => id in state.quests.active;
export const isDone = (state, id) => state.quests.done.includes(id);
export const mainQuest = (state, all) => all.find((q) => q.main && isActive(state, q.id)) || null;

// How far along: { n, need, ready }. Kills and crafts are counted; the rest is read from what you own.
export function questProgress(state, q) {
  const g = q.goal; let n = state.quests.active[q.id] || 0;
  if (g.type === 'wear') n = g.slots.filter((s) => state.equipped[s] !== null).length;
  if (g.type === 'bring') n = haveMaterial(state, g.material);
  if (g.type === 'clear') n = state.cleared.includes(g.area) ? 1 : 0;
  if (g.type === 'secret') n = state.secretsFound;
  if (g.type === 'upgrade') n = state.items.some((i) => i.plus >= g.plus) ? 1 : 0;
  n = Math.min(n, g.n);
  return { n, need: g.n, ready: isActive(state, q.id) && n >= g.n };
}
function count(state, all, match) {
  const active = { ...state.quests.active };
  for (const q of all) if (q.id in active) active[q.id] = Math.min(q.goal.n, active[q.id] + match(q.goal));
  return { ...state, quests: { ...state.quests, active } };
}
export const questKills = (state, all, monsterIds) =>
  count(state, all, (g) => (g.type === 'kill' ? monsterIds.filter((id) => id === g.monster).length : 0));
export const questReach = (state, all, zone) => count(state, all, (g) => (g.type === 'reach' && g.zone === zone ? 1 : 0));
export const questCraft = (state, all, item) => count(state, all, (g) => (g.type === 'craft' && item.grade >= g.grade ? 1 : 0));

export function acceptQuest(state, q) {
  if (q.main || isActive(state, q.id) || isDone(state, q.id)) throw new Error('Quest not available');
  return { ...state, quests: { ...state.quests, active: { ...state.quests.active, [q.id]: 0 } } };
}
export function turnIn(state, q, all, cls) {
  if (!questProgress(state, q).ready) throw new Error('Not finished yet');
  let s = { ...state, alloc: { ...state.alloc } };
  if (q.goal.type === 'bring') {
    const { picks } = pickMaterials(s, { [q.goal.material]: q.goal.n }, 'lowest');
    s.materials = { ...s.materials, [q.goal.material]: s.materials[q.goal.material].map((n, i) => n - picks[q.goal.material][i]) };
  }
  const active = { ...s.quests.active }; delete active[q.id];
  if (q.main) { const next = all.filter((x) => x.main)[all.filter((x) => x.main).indexOf(q) + 1]; if (next) active[next.id] = 0; }
  s.quests = { active, done: [...s.quests.done, q.id] };
  const r = q.reward;
  s.gold += r.gold || 0;
  for (const [k, v] of Object.entries(r.stat || {})) s.alloc[k] += v;
  if (r.materials) s = addMaterials(s, Object.entries(r.materials).map(([id, qty]) => ({ id, quality: 1, qty })));
  s = givePotions(s, r.potions);
  const up = applyXp(s, cls, r.xp || 0);
  up.state.skillPoints += r.skillPoints || 0;
  return up; // { state, levelsGained }
}

// Heroes who finished World 1 before World 2 existed pick the story up where it stopped.
export function resumeStory(quests, first = 'a1', after = 'm5') {
  if (quests?.done?.includes?.(after) && !quests.done.includes(first) && !(first in quests.active)) quests.active[first] = 0;
}
export function questsProblem(q) {
  const obj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
  if (!obj(q) || !obj(q.active) || !Object.values(q.active).every((n) => Number.isInteger(n) && n >= 0)) return 'quests';
  if (!Array.isArray(q.done) || !q.done.every((d) => typeof d === 'string')) return 'quests';
  return null;
}
export const rewardText = (r, materials = {}, potions = []) => [
  r.xp && `${r.xp} XP`, r.gold && `${r.gold} gold`, r.skillPoints && `${r.skillPoints} skill point${r.skillPoints > 1 ? 's' : ''}`,
  ...STAT_KEYS.filter((k) => r.stat?.[k]).map((k) => `+${r.stat[k]} ${k} for good`),
  ...Object.entries(r.materials || {}).map(([id, n]) => `${n} ${materials[id]?.name || id}`),
  ...Object.entries(r.potions || {}).map(([id, n]) => `${n} ${potions.find((p) => p.id === id)?.name || id}${n > 1 ? 's' : ''}`)].filter(Boolean).join(', ');
