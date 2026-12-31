// Shared game context: loaded data + the live GameState.
import { deriveStats } from '../rules/stats.js';
import { TOWN, TOWNS, areaOf, buildArea, townOf, worldOf } from '../rules/areas.js';
import { gearTotals } from '../rules/crafting.js';
import { activeAllies, joined, outfit } from '../rules/team.js';
import { writeSave } from './storage.js';

export const G = { data: null, state: null, slot: 1, bus: new Phaser.Events.EventEmitter() };

export function setData(cache) {
  const arr = (k) => cache.json.get(k);
  G.data = {
    classes: arr('classes'), monsters: arr('monsters'), skills: arr('skills'),
    materials: arr('materials'), recipes: arr('recipes'), quests: arr('quests'), potions: arr('potions'), story: arr('story'), allies: arr('allies'),
    zones: Object.fromEntries(TOWNS.map((t) => [t.id, arr(`zone_${t.id}`)])), manifest: arr('manifest'),
  };
  G.data.recipesById = Object.fromEntries(G.data.recipes.map((r) => [r.id, r]));
  G.data.materialsById = Object.fromEntries(G.data.materials.map((m) => [m.id, m]));
}

// The town comes from a file; areas are generated once and kept. Rifts are rebuilt for each visit's seed.
export function zoneFor(id) {
  const def = areaOf(id);
  if (!def) return G.data.zones[id] || G.data.zones[TOWN];
  if (def.isRift) return buildArea(def, G.state.riftSeed);
  return (G.data.zones[id] ??= buildArea(def));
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

// The town and world the hero is in right now, and who is with them.
export const homeTown = () => zoneFor(townOf(G.state.pos.zone));
export const worldNow = () => worldOf(G.state.pos.zone);
export const team = () => activeAllies(G.state, G.data.allies);
export const allAllies = () => G.data.allies.filter((a) => joined(G.state, a));
export const outfitTeam = () => { G.state = outfit(G.state, G.data.allies, G.data.recipesById); };

export const GRADE_COLOR = ['#d8d8e0', '#7cdb7c', '#6fb4ff', '#c98aff', '#ffa53c', '#ff6a8c'];
export const save = () => G.state && writeSave(G.state, G.slot);

export const frame = (name) => G.data.manifest.frames[name];

export const FONT = { fontFamily: 'monospace', fontSize: '10px', color: '#f1e6c8', resolution: 3 };
export const font = (o = {}) => ({ ...FONT, ...o });
