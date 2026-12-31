// Shared game context: loaded data + the live GameState.
import { deriveStats } from '../rules/stats.js';
import { gearTotals } from '../rules/crafting.js';
import { writeSave } from './storage.js';

export const G = { data: null, state: null, slot: 1, bus: new Phaser.Events.EventEmitter() };

export function setData(cache) {
  const arr = (k) => cache.json.get(k);
  G.data = {
    classes: arr('classes'), monsters: arr('monsters'), skills: arr('skills'),
    materials: arr('materials'), recipes: arr('recipes'), quests: arr('quests'),
    zones: { greenvale: arr('zone_greenvale') }, manifest: arr('manifest'),
  };
  G.data.recipesById = Object.fromEntries(G.data.recipes.map((r) => [r.id, r]));
  G.data.materialsById = Object.fromEntries(G.data.materials.map((m) => [m.id, m]));
}

export const classOf = (id = G.state.classId) => G.data.classes.find((c) => c.id === id);
export const monsterOf = (id) => G.data.monsters.find((m) => m.id === id);
export const playerStats = () => deriveStats(classOf(), G.state.level, G.state.alloc, gearTotals(G.state, G.data.recipesById));

export function playerHp() {
  const s = playerStats();
  if (G.state.hp == null || G.state.hp > s.maxHp) G.state.hp = s.maxHp;
  if (G.state.mp == null || G.state.mp > s.maxMp) G.state.mp = s.maxMp;
  return { hp: G.state.hp, mp: G.state.mp, maxHp: s.maxHp, maxMp: s.maxMp };
}

export const GRADE_COLOR = ['#d8d8e0', '#7cdb7c', '#6fb4ff', '#c98aff', '#ffa53c', '#ff6a8c'];
export const save = () => G.state && writeSave(G.state, G.slot);

export const frame = (name) => G.data.manifest.frames[name];

export const FONT = { fontFamily: 'monospace', fontSize: '10px', color: '#f1e6c8', resolution: 3 };
export const font = (o = {}) => ({ ...FONT, ...o });
