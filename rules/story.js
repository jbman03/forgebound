// Who says what, and when. Text lives in data/story.json. Pure rules.
export function holds(state, when) {
  if (!when) return true;
  const [kind, arg] = when.split(':');
  if (kind === 'done') return state.quests.done.includes(arg);
  if (kind === 'active') return arg in state.quests.active;
  if (kind === 'cleared') return state.cleared.includes(arg);
  if (kind === 'secret') return state.secretsFound >= +arg;
  if (kind === 'depth') return state.riftDepth > +arg;
  if (kind === 'level') return state.level >= +arg;
  if (kind === 'second') return state.second?.id === arg;
  if (kind === 'forged') return Object.values(state.path.crafts).reduce((a, b) => a + b, 0) >= +arg;
  return false;
}
// Lines are listed newest first; the first one that fits is what they say now.
export const lineFor = (state, npc) => npc.lines.find((l) => holds(state, l.when));
export const hasNews = (state, npc) => { const l = lineFor(state, npc); return !!l && state.talked[npc.id] !== (l.when || 'hello'); };
export const heard = (state, npc) => ({ ...state, talked: { ...state.talked, [npc.id]: lineFor(state, npc).when || 'hello' } });
export const seeScene = (state, id) => (state.scenesSeen.includes(id) ? state : { ...state, scenesSeen: [...state.scenesSeen, id] });
export const nextScene = (state, scenes) => scenes.find((s) => holds(state, s.when) && !state.scenesSeen.includes(s.id)) || null;
// Players who were already partway through see only their latest scene; the rest wait in the Story tab.
export function migrateStory(o, scenes) {
  if (o.scenesSeen === undefined) { const due = scenes.filter((s) => holds(o, s.when)).map((s) => s.id); o.scenesSeen = due.slice(0, -1); }
  if (o.talked === undefined) o.talked = {};
}
export const storyProblem = (o) => (!Array.isArray(o.scenesSeen) || !o.scenesSeen.every((s) => typeof s === 'string') || o.talked == null || typeof o.talked !== 'object' || Array.isArray(o.talked) ? 'story' : null);
