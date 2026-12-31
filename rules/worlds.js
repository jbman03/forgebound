// Which worlds a hero has reached. Content marked "world: 2" stays out of sight until then. Pure rules.
const OPENS = { 2: 'm5' }; // main quest that opens each world
export const worldOpen = (state, world = 1) => world <= 1 || !!state.quests?.done.includes(OPENS[world]);
export const inReach = (state, list) => list.filter((x) => worldOpen(state, x.world));
