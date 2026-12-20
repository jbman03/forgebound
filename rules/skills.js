// Skill unlocks (by primary level) and ranks (bought with skill points).
export const MAX_RANK = 3;

export const unlockedSkills = (cls, level, skillsById) =>
  cls.skills.map((id) => skillsById[id]).filter((s) => s && s.unlock <= level);

export const rankOf = (state, id) => (state.skillRanks && state.skillRanks[id]) || 1;

export function rankUp(state, id, cls, skillsById) {
  const skill = skillsById[id];
  if (!skill || !cls.skills.includes(id)) throw new Error('not a skill of this class');
  if (skill.unlock > state.level) throw new Error('skill is locked');
  const rank = rankOf(state, id);
  if (rank >= MAX_RANK) throw new Error('skill is at max rank');
  if (!(state.skillPoints > 0)) throw new Error('no skill points');
  return { ...state, skillPoints: state.skillPoints - 1, skillRanks: { ...(state.skillRanks || {}), [id]: rank + 1 } };
}
