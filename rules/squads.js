// Enemy squads: who fights together, who leads, and what each one does. Pure rules.
// A squad is written 'leader mate | extra'. The part after | joins when the hero brings an ally.
import { MAX_TEAM } from './team.js';

export const ROLES = { guard: 'GUARD', hunter: 'HUNTER', healer: 'HEALER' };
export function parseSquad(text) { const [core, extra = ''] = text.split('|').map((p) => p.trim().split(/\s+/).filter(Boolean)); return { core, extra: Array.isArray(extra) ? extra : [] }; }
export function squadIds(text, allies = 0) {
  const { core, extra } = parseSquad(text), out = [...core];
  for (let i = 0; i < allies && out.length < MAX_TEAM; i++) out.push(extra[i] || core[core.length - 1]);
  return out;
}
export const LEADER_HP = 1.2;
export const asLeader = (def) => ({ ...def, leader: true, base: { ...def.base, VIT: Math.ceil(def.base.VIT * LEADER_HP) } });

// ---- battle effects. A leader's squad hits harder while the leader stands and loses heart when they fall.
// A guard takes the edge off single-target blows aimed at the others; attacks that hit everyone go straight past it.
export const RALLY = 1.12, SHAKEN = 0.8, COVER = 0.7;
const mates = (state, c) => state.combatants.filter((x) => x.side === c.side && x.id !== c.id);
export function morale(state, c) { const lead = c.side === 'enemy' && mates(state, c).find((x) => x.leader); return !lead ? 1 : lead.hp > 0 ? RALLY : SHAKEN; }
export const guardOf = (state, c) => (c.side === 'enemy' && c.role !== 'guard' && mates(state, c).find((x) => x.role === 'guard' && x.hp > 0)) || null;
