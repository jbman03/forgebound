// Skill unlocks (by primary level) and ranks (bought with skill points).
// Ranks go to 5, then one higher every ten levels from 60, so there is always something to put points into.
export const MAX_RANK = 10;
export const rankCap = (level) => Math.min(MAX_RANK, 5 + Math.max(0, Math.floor((level - 50) / 10)));

export const unlockedSkills = (cls, level, skillsById) =>
  cls.skills.map((id) => skillsById[id]).filter((s) => s && s.unlock <= level);

export const rankOf = (state, id) => (state.skillRanks && state.skillRanks[id]) || 1;

export function rankUp(state, id, cls, skillsById) {
  const skill = skillsById[id];
  if (!skill || !cls.skills.includes(id)) throw new Error('not a skill of this class');
  if (skill.unlock > state.level) throw new Error('skill is locked');
  const rank = rankOf(state, id);
  if (rank >= rankCap(state.level)) throw new Error('skill is at max rank for your level');
  if (!(state.skillPoints > 0)) throw new Error('no skill points');
  return { ...state, skillPoints: state.skillPoints - 1, skillRanks: { ...(state.skillRanks || {}), [id]: rank + 1 } };
}
