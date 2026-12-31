// The training yard: drills with medals, and an endless arena. Pure rules: no Phaser, no DOM.
import { addMaterials } from './crafting.js';
import { givePotions } from './potions.js';
import { STAT_KEYS } from './stats.js';
import { toLevel, toughen } from './depths.js';
import { asLeader } from './squads.js';
import { worldOpen } from './worlds.js';

export const MEDALS = ['none', 'Bronze', 'Silver', 'Gold'];
export const DRILL_TAPS = 10;
// Points per tap, out of 10. The parry line is thin, so that drill asks for less.
export const DRILLS = {
  strike: { name: 'Strike drill', text: 'Ten swings. Stop the marker on gold for full points, green for some.', points: { perfect: 10, good: 6 }, need: [50, 70, 88] },
  block: { name: 'Block drill', text: 'Ten incoming hits, a little faster each time. Gold is a perfect block, green is a good one.', points: { perfect: 10, good: 6 }, need: [50, 70, 88] },
  parry: { name: 'Parry drill', text: 'Ten incoming hits. Only the thin white line is a parry. Gold is close, and earns a little.', points: { parry: 10, perfect: 3 }, need: [25, 45, 65] },
};
export const DRILL_KEYS = Object.keys(DRILLS);
export const emptyTraining = () => ({ medals: { strike: 0, block: 0, parry: 0 }, best: { strike: 0, block: 0, parry: 0 }, arena: 0 });
export const drillScore = (key, taps) => taps.reduce((a, g) => a + (DRILLS[key].points[g] || 0), 0);
export const medalFor = (key, score) => DRILLS[key].need.filter((n) => score >= n).length;
// Each medal raises one stat for good, once: striking your class's main stat, blocking VIT, parrying DEX.
export const drillStat = (key, cls) => ({ strike: cls.mainStats[0], block: 'VIT', parry: 'DEX' }[key]);
export function finishDrill(state, key, taps, cls) {
  const score = drillScore(key, taps), medal = medalFor(key, score), t = state.training, gained = Math.max(0, medal - t.medals[key]), stat = drillStat(key, cls);
  const training = { ...t, medals: { ...t.medals, [key]: Math.max(medal, t.medals[key]) }, best: { ...t.best, [key]: Math.max(score, t.best[key]) } };
  return { state: { ...state, training, alloc: gained ? { ...state.alloc, [stat]: state.alloc[stat] + gained } : state.alloc }, score, medal, gained, stat, record: score > t.best[key] };
}
// How much quicker the marker gets as a drill goes on.
export const drillPace = (i) => 1 + i * 0.03;

// ---- arena. Waves start below your level and climb. Every fifth is a guardian.
export const ARENA_MAX = 40, ARENA_REST = 0.25;
export const waveShare = (wave) => 0.68 + wave * 0.03;
const SQUADS = [
  { world: 1, mobs: ['meadow_slime bandit_scout', 'thicket_spider thicket_spider', 'bandit_scout meadow_slime thicket_spider', 'bandit_scout bandit_scout'], bosses: ['barley_king', 'mother_mire', 'grask'] },
  { world: 2, mobs: ['ash_wolf ash_wolf', 'cinder_spider ember_moth', 'order_hood coalback', 'order_hood ember_moth', 'cinder_spider coalback'], bosses: ['cinderjaw', 'smolder_queen', 'brask'] },
];
export const isGuardianWave = (wave) => wave % 5 === 0;
export function waveEnemies(state, wave, monstersById, allies = 0) {
  const set = SQUADS.filter((s) => worldOpen(state, s.world)).at(-1), share = waveShare(wave), fit = (id, extra = 0) => toughen(toLevel(monstersById[id], Math.max(1, Math.round(state.level * (share + extra)))), state.level);
  if (isGuardianWave(wave)) return [fit(set.bosses[(wave / 5 - 1) % set.bosses.length], 0.12)];
  const ids = set.mobs[(wave * 3 + Math.floor(wave / 5)) % set.mobs.length].split(' ');
  for (let i = 0; i < allies && ids.length < 3; i++) ids.push(ids[0]);
  return ids.map((id, i) => (i === 0 && ids.length > 1 ? asLeader(fit(id)) : fit(id)));
}
// Only a new best pays, so repeating easy waves earns nothing.
export function clearWave(state, wave) {
  if (wave <= state.training.arena) return { state, reward: null };
  const two = worldOpen(state, 2), big = isGuardianWave(wave), ids = two ? ['blackiron_ore', 'emberwood', 'ember_core'] : ['scrap_iron', 'greenwood', 'spider_silk'];
  const reward = { gold: Math.round((30 + wave * 12) * (big ? 3 : 1) * (two ? 1.6 : 1)), id: ids[wave % ids.length], qty: big ? 4 : 2, quality: big ? 2 : 1, potion: big ? 'hp2' : null };
  let s = addMaterials({ ...state, gold: state.gold + reward.gold, training: { ...state.training, arena: wave } }, [{ id: reward.id, quality: reward.quality, qty: reward.qty }]);
  if (reward.potion) s = givePotions(s, { [reward.potion]: 1 });
  return { state: s, reward };
}

export function trainingProblem(t) {
  const whole = (v, hi) => Number.isInteger(v) && v >= 0 && v <= hi;
  return t && t.medals && t.best && DRILL_KEYS.every((k) => whole(t.medals[k], 3) && whole(t.best[k], 100)) && whole(t.arena, ARENA_MAX) && STAT_KEYS.length ? null : 'training';
}
