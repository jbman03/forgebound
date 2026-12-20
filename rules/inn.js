// Resting at an inn: full HP/MP and the inn becomes the respawn point.
export function restAtInn(state, spot) {
  return { ...state, hp: null, mp: null, respawn: { ...spot } };
}
