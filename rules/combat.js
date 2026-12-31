// Turn-based combat core. Pure rules: no Phaser, no DOM.
import { morale, guardOf, COVER } from './squads.js';

export class BattleOverError extends Error {
  constructor() { super('battle is over'); this.name = 'BattleOverError'; }
}

const DOTS = ['poison', 'burn', 'bleed'];
const alive = (c) => c.hp > 0;
const living = (state, side) => state.combatants.filter((c) => alive(c) && (!side || c.side === side));
export const effectiveSpeed = (c) => c.stats.speed * (c.statuses?.slow ? 0.7 : 1);
const bySpeed = (a, b) => (effectiveSpeed(b) - effectiveSpeed(a)) || (a.side === 'player' ? -1 : b.side === 'player' ? 1 : 0);
// Ranks 1 to 5 add 15% each, 6 to 10 add 8% each. Extra turns on effects stop at rank 5.
export const rankMult = (rank) => 1 + 0.15 * (Math.min(5, rank || 1) - 1) + 0.08 * Math.max(0, (rank || 1) - 5);

function roundOrder(state) {
  const all = living(state).sort(bySpeed);
  if (state.round === 1 && state.opener) {
    const first = all.filter((c) => c.side === state.opener);
    const rest = all.filter((c) => c.side !== state.opener);
    return [...first, ...rest].map((c) => c.id);
  }
  return all.map((c) => c.id);
}

// One hero (player) or a whole team (players). Allies carry their own skill ranks.
export function createBattle({ player, players = [player], enemies, opener = null, rng, skills = [], ranks = {} }) {
  if (!enemies || enemies.length < 1 || enemies.length > 3) throw new Error('a battle needs 1 to 3 enemies');
  const prep = (c) => ({ ...c, statuses: { ...(c.statuses || {}) } });
  const state = {
    combatants: [...players.map(prep), ...enemies.map(prep)],
    skills: Object.fromEntries(skills.map((s) => [s.id, s])),
    ranks: { ...(ranks || {}) },
    opener, openerUsed: false, rng,
    round: 1, order: [], turnIndex: 0, defending: {}, fled: false, turnStarted: null,
  };
  state.order = roundOrder(state);
  return state;
}

export function battleResult(state) {
  if (state.fled) return 'fled';
  if (living(state, 'player').length === 0) return 'lost';
  if (living(state, 'enemy').length === 0) return 'won';
  return 'ongoing';
}

export function currentActor(state) {
  const byId = (id) => state.combatants.find((c) => c.id === id);
  for (let guard = 0; guard < 10; guard++) {
    while (state.turnIndex < state.order.length && !alive(byId(state.order[state.turnIndex]))) state.turnIndex++;
    if (state.turnIndex < state.order.length) return byId(state.order[state.turnIndex]);
    state.round += 1;
    state.order = roundOrder(state);
    state.turnIndex = 0;
  }
  return null;
}

const turnKey = (state) => `${state.round}:${state.turnIndex}`;

function advance(state, events, actorId) {
  state.turnIndex += 1;
  state.turnStarted = null;
  const result = battleResult(state);
  if (result !== 'ongoing') events.push({ kind: 'battle_end', actorId, result });
  else currentActor(state);
}

// Start-of-turn effects for the current actor: damage/heal over time, durations, stun.
// Returns { events, canAct }. When canAct is false the turn has already been passed on.
export function startTurn(state) {
  if (battleResult(state) !== 'ongoing') throw new BattleOverError();
  const actor = currentActor(state);
  const events = [];
  if (state.turnStarted === turnKey(state)) return { events, canAct: true };
  state.turnStarted = turnKey(state);
  const st = actor.statuses;
  for (const id of Object.keys(st)) {
    const s = st[id];
    if (DOTS.includes(id)) {
      const amount = Math.max(1, Math.round(actor.stats.maxHp * s.power));
      actor.hp = Math.max(0, actor.hp - amount);
      events.push({ kind: 'status_tick', targetId: actor.id, status: id, amount });
    } else if (id === 'regen') {
      const amount = Math.min(actor.stats.maxHp - actor.hp, Math.max(1, Math.round(actor.stats.maxHp * s.power)));
      actor.hp += amount;
      events.push({ kind: 'status_tick', targetId: actor.id, status: id, amount });
    }
    if (id === 'stun') continue; // handled below
    s.turns -= 1;
    if (s.turns <= 0) { delete st[id]; events.push({ kind: 'status_off', targetId: actor.id, status: id }); }
  }
  if (actor.runes?.regen && alive(actor) && actor.hp < actor.stats.maxHp) {
    const amount = Math.min(actor.stats.maxHp - actor.hp, Math.max(1, Math.round(actor.stats.maxHp * actor.runes.regen)));
    actor.hp += amount; events.push({ kind: 'status_tick', targetId: actor.id, status: 'regen', amount });
  }
  secondWind(actor, events);
  if (!alive(actor)) {
    events.push({ kind: 'defeated', actorId: actor.id, targetId: actor.id });
    advance(state, events, actor.id);
    return { events, canAct: false };
  }
  if (st.stun) {
    delete st.stun;
    delete state.defending[actor.id];
    if (actor.charged) { actor.charged = false; events.push({ kind: 'interrupted', actorId: actor.id, targetId: actor.id }); }
    if (actor.boss) actor.stunImmune = true; // a boss must act once before it can be stunned again
    events.push({ kind: 'stunned', actorId: actor.id, targetId: actor.id });
    advance(state, events, actor.id);
    return { events, canAct: false };
  }
  actor.stunImmune = false;
  return { events, canAct: true };
}

// Chance to hit: 94% between equals, shifted by speed, never below 80% or above 98%.
export const hitChance = (attacker, target) =>
  Math.min(0.98, Math.max(0.8, 0.94 + 0.01 * (effectiveSpeed(attacker) - effectiveSpeed(target))));

export function calcDamage({ power, mult = 1, targetDef, crit = 0, rng, timingMult = 1, openerBonus = 1 }) {
  const variance = 0.9 + rng.next() * 0.2;
  const critMult = crit > 0 && rng.chance(crit) ? 1.5 : 1;
  const raw = (power * mult - targetDef * 0.5) * variance * timingMult * critMult * openerBonus;
  return Math.max(1, Math.round(raw));
}

function foesOf(state, actor) { return living(state, actor.side === 'player' ? 'enemy' : 'player'); }
// Healing goes to whoever on the actor's side needs it most.
const share = (c, k) => c[k] / Math.max(1, c.stats[k === 'hp' ? 'maxHp' : 'maxMp']);
export const neediest = (state, side, k = 'hp') => living(state, side).sort((a, b) => share(a, k) - share(b, k))[0];
function pickTarget(state, actor, targetId) {
  const foes = foesOf(state, actor);
  return foes.find((c) => c.id === targetId) || foes[0];
}

function applyStatus(state, caster, target, status, rank, events) {
  if (!status || !alive(target)) return;
  if (status.id === 'stun' && target.stunImmune) return;
  if (status.chance < 1 && !state.rng.chance(status.chance)) return;
  const turns = status.turns + Math.min(4, (rank || 1) - 1);
  const power = status.id === 'shield' ? Math.round(caster.stats.maxHp * status.power * rankMult(rank)) : status.power;
  target.statuses[status.id] = { turns, power };
  events.push({ kind: 'status_on', actorId: caster.id, targetId: target.id, status: status.id, turns });
}

// Returns false when the attack misses. edge: { sure, critBonus, noCrit } from timed taps.
export const HEAVY_MULT = 2.1;
const has = (c, effect) => !!c.effects?.includes(effect);
// Unique armor: the first killing blow of a battle leaves you standing.
function secondWind(c, events) {
  if (c.hp > 0 || c.windUsed || !has(c, 'second_wind')) return;
  c.windUsed = true; c.hp = Math.max(1, Math.round(c.stats.maxHp * 0.25));
  events.push({ kind: 'second_wind', targetId: c.id, amount: c.hp });
}

function strike(state, actor, target, { mult, kind = 'physical' }, timingMult, events, edge = {}) {
  if (edge.parry) {
    events.push({ kind: 'parry', actorId: target.id, targetId: actor.id });
    const amount = calcDamage({ power: Math.max(target.stats.atk, target.stats.matk), mult: 0.6, targetDef: actor.stats.def, rng: state.rng });
    actor.hp = Math.max(0, actor.hp - amount);
    events.push({ kind: 'damage', actorId: target.id, targetId: actor.id, amount, crit: false, counter: true });
    if (actor.hp === 0) events.push({ kind: 'defeated', actorId: target.id, targetId: actor.id });
    return false;
  }
  if (!edge.sure && !has(actor, 'true_sight') && state.rng.chance(1 - hitChance(actor, target))) {
    events.push({ kind: 'miss', actorId: actor.id, targetId: target.id });
    return false;
  }
  const crit = !edge.noCrit && state.rng.chance(actor.stats.crit + (edge.critBonus || 0));
  const openerBonus = state.opener === 'player' && actor.side === 'player' && !state.openerUsed ? 1.2 : 1;
  const magic = kind === 'magic', might = 1 + (actor.statuses.might?.power || 0);
  let amount = calcDamage({
    power: magic ? actor.stats.matk : actor.stats.atk, mult,
    targetDef: magic ? target.stats.mdef : target.stats.def,
    rng: state.rng, timingMult: timingMult * (crit ? 1.5 : 1) * might * morale(state, actor), openerBonus,
  });
  const guard = !edge.area && guardOf(state, target);
  if (guard) { amount = Math.max(1, Math.round(amount * COVER)); events.push({ kind: 'covered', actorId: guard.id, targetId: target.id }); }
  if (state.defending[target.id]) { amount = Math.max(1, Math.round(amount / 2)); delete state.defending[target.id]; }
  if (has(target, 'steadfast') && target.hp < target.stats.maxHp * 0.35) amount = Math.max(1, Math.round(amount * 0.7));
  const shield = target.statuses.shield;
  if (shield) {
    const absorbed = Math.min(shield.power, amount);
    shield.power -= absorbed; amount -= absorbed;
    events.push({ kind: 'absorbed', actorId: actor.id, targetId: target.id, amount: absorbed });
    if (shield.power <= 0) { delete target.statuses.shield; events.push({ kind: 'status_off', targetId: target.id, status: 'shield' }); }
  }
  target.hp = Math.max(0, target.hp - amount);
  events.push({ kind: 'damage', actorId: actor.id, targetId: target.id, amount, crit });
  secondWind(target, events);
  if (has(actor, 'life_steal') && amount > 0) {
    const heal = Math.min(actor.stats.maxHp - actor.hp, Math.max(1, Math.round(amount * 0.15)));
    if (heal > 0) { actor.hp += heal; events.push({ kind: 'life_steal', targetId: actor.id, amount: heal }); }
  }
  if (has(actor, 'searing') && target.hp > 0) applyStatus(state, actor, target, { id: 'burn', turns: 3, chance: 0.25, power: 0.04 }, 1, events);
  if (actor.runes && target.hp > 0) for (const [id, power, turns] of [['burn', 0.03, 2], ['slow', 0, 2]]) {
    if (actor.runes[id] && !target.statuses[id]) applyStatus(state, actor, target, { id, turns, chance: actor.runes[id], power }, 1, events);
  }
  if (has(target, 'thorns') && amount > 0) {
    const back = Math.max(1, Math.round(amount * 0.25));
    actor.hp = Math.max(0, actor.hp - back);
    events.push({ kind: 'thorns', actorId: target.id, targetId: actor.id, amount: back });
    if (actor.hp === 0) events.push({ kind: 'defeated', actorId: target.id, targetId: actor.id });
  }
  if (target.hp === 0) {
    events.push({ kind: 'defeated', actorId: actor.id, targetId: target.id });
    if (target.leader && living(state, target.side).length) events.push({ kind: 'shaken', actorId: target.id });
  }
  return true;
}

// Rune skills use whichever is higher, attack or magic.
const isMagic = (skill, actor) => skill.kind === 'magic' || (skill.kind === 'rune' && actor.stats.matk > actor.stats.atk);
export function performAction(state, action, timingMult = 1, edge = {}) {
  if (battleResult(state) !== 'ongoing') throw new BattleOverError();
  const start = startTurn(state);
  if (!start.canAct) return { state, events: start.events };
  const actor = currentActor(state);
  const events = [...start.events];
  delete state.defending[actor.id];
  actor.acts = (actor.acts || 0) + 1;
  switch (action.type) {
    case 'attack':
      strike(state, actor, pickTarget(state, actor, action.targetId), { mult: 1 }, timingMult, events, edge);
      if (has(actor, 'echo') && living(state, 'enemy').length && state.rng.chance(0.2)) { events.push({ kind: 'echo', actorId: actor.id }); strike(state, actor, pickTarget(state, actor, action.targetId), { mult: 1 }, timingMult, events, edge); }
      if (actor.side === 'player') state.openerUsed = true;
      break;
    case 'skill': {
      const skill = state.skills[action.skillId];
      if (!skill || !actor.skills.includes(skill.id)) throw new Error(`unknown skill ${action.skillId}`);
      if (actor.mp < skill.mp) throw new Error('not enough MP');
      actor.mp -= skill.mp;
      const rank = actor.side === 'player' ? (actor.ranks || state.ranks)[skill.id] || 1 : 1;
      const mult = skill.mult * rankMult(rank);
      if (skill.kind === 'heal') {
        const want = Math.round((actor.stats.matk + actor.stats.mdef) * mult * timingMult);
        const who = neediest(state, actor.side), amount = Math.min(who.stats.maxHp - who.hp, want);
        who.hp += amount;
        events.push({ kind: 'heal', actorId: actor.id, targetId: who.id, amount });
      } else if (skill.target === 'team') {
        for (const mate of living(state, actor.side)) applyStatus(state, actor, mate, skill.status, rank, events);
      } else if (skill.target === 'self') {
        applyStatus(state, actor, actor, skill.status, rank, events);
      } else {
        const targets = skill.target === 'all_enemies' ? foesOf(state, actor) : [pickTarget(state, actor, action.targetId)];
        for (const t of targets) {
          const hit = skill.mult <= 0 || strike(state, actor, t, { mult, kind: isMagic(skill, actor) ? 'magic' : 'physical' }, timingMult, events, { ...edge, area: targets.length > 1 || skill.target === 'all_enemies' });
          if (hit) applyStatus(state, actor, t, skill.status, rank, events);
        }
      }
      if (actor.side === 'player') state.openerUsed = true;
      events.push({ kind: 'skill', actorId: actor.id, skillId: skill.id });
      break;
    }
    case 'windup': // a guardian gathers itself: the next blow is a big one. Stun it, defend, block or parry.
      actor.charged = true;
      events.push({ kind: 'windup', actorId: actor.id, targetId: actor.id });
      break;
    case 'heavy':
      actor.charged = false;
      strike(state, actor, pickTarget(state, actor, action.targetId), { mult: HEAVY_MULT }, timingMult, events, edge);
      break;
    case 'finisher': { // uses the better of attack or magic, and never misses
      const t = pickTarget(state, actor, action.targetId), magic = actor.stats.matk > actor.stats.atk;
      if (strike(state, actor, t, { mult: action.mult, kind: magic ? 'magic' : 'physical' }, 1, events, { sure: true })) state.openerUsed = true;
      break;
    }
    case 'item': {
      const p = action.potion;
      events.push({ kind: 'item', actorId: actor.id, potionId: p.id });
      if (p.hp) { const w = neediest(state, actor.side), amount = Math.min(w.stats.maxHp - w.hp, Math.round(w.stats.maxHp * p.hp)); w.hp += amount; events.push({ kind: 'heal', actorId: actor.id, targetId: w.id, amount }); }
      if (p.mp) { const w = neediest(state, actor.side, 'mp'), amount = Math.min(w.stats.maxMp - w.mp, Math.round(w.stats.maxMp * p.mp)); w.mp += amount; events.push({ kind: 'mana', actorId: actor.id, targetId: w.id, amount }); }
      if (p.cure) for (const w of living(state, actor.side)) for (const id of [...DOTS, 'slow']) if (w.statuses[id]) { delete w.statuses[id]; events.push({ kind: 'status_off', targetId: w.id, status: id }); }
      if (p.status) applyStatus(state, actor, actor, p.status, 1, events);
      if (p.smoke) { if (living(state, 'enemy').some((f) => f.boss)) throw new Error("Guardians won't lose sight of you"); state.fled = true; events.push({ kind: 'flee_ok', actorId: actor.id }); }
      break;
    }
    case 'defend':
      state.defending[actor.id] = true;
      events.push({ kind: 'defend', actorId: actor.id });
      break;
    case 'flee': {
      const foes = living(state, 'enemy');
      const fastest = Math.max(...foes.map((f) => f.stats.speed));
      const chance = Math.min(0.9, Math.max(0.1, 0.5 + 0.05 * (actor.stats.speed - fastest)));
      if (!foes.some((f) => f.boss) && state.rng.next() < chance) {
        state.fled = true;
        events.push({ kind: 'flee_ok', actorId: actor.id });
      } else events.push({ kind: 'flee_fail', actorId: actor.id });
      break;
    }
    default: throw new Error(`unknown action ${action.type}`);
  }
  advance(state, events, actor.id);
  return { state, events };
}

export function chooseEnemyAction(state, rng) {
  const actor = currentActor(state), prey = foesOf(state, actor);
  // hunters go for whoever is weakest; everyone else spreads out
  const targetId = (prey.length < 2 ? prey[0] : actor.role === 'hunter' && rng.chance(0.6) ? neediest(state, prey[0].side) : rng.pick(prey)).id;
  if (actor.charged) return { type: 'heavy', targetId };
  if (actor.boss && (actor.acts || 0) % 4 === 2) return { type: 'windup' };
  const ready = actor.skills.map((id) => state.skills[id]).filter((s) => s && actor.mp >= s.mp), usable = ready.filter((s) => s.kind !== 'heal');
  const mend = ready.find((s) => s.kind === 'heal');
  if (mend && share(neediest(state, actor.side), 'hp') < 0.6 && rng.chance(0.65)) return { type: 'skill', skillId: mend.id, targetId };
  if (usable.length && rng.chance(0.3)) return { type: 'skill', skillId: rng.pick(usable).id, targetId };
  return { type: 'attack', targetId };
}

// Auto-battle (spec): heal under 40% HP if a heal is ready; otherwise the affordable skill with the best
// expected damage (all-enemy skills count every target); otherwise a basic attack.
export function chooseAutoAction(state) {
  const actor = currentActor(state);
  const foes = living(state, 'enemy').sort((a, b) => a.hp - b.hp);
  const target = foes[0];
  const usable = actor.skills.map((id) => state.skills[id]).filter((s) => s && actor.mp >= s.mp);
  const heal = usable.find((s) => s.kind === 'heal');
  if (heal && share(neediest(state, actor.side), 'hp') < 0.4) return { type: 'skill', skillId: heal.id };
  const shield = usable.find((s) => ['self', 'team'].includes(s.target) && s.status?.id === 'shield');
  if (shield && !actor.statuses.shield && actor.hp < actor.stats.maxHp * 0.6) return { type: 'skill', skillId: shield.id };
  const expected = (s) => {
    const magic = isMagic(s, actor);
    const per = Math.max(1, (magic ? actor.stats.matk : actor.stats.atk) * s.mult * rankMult((actor.ranks || state.ranks)[s.id])
      - (magic ? target.stats.mdef : target.stats.def) * 0.5);
    return per * (s.target === 'all_enemies' ? foes.length : 1);
  };
  const basic = Math.max(1, actor.stats.atk - target.stats.def * 0.5);
  const best = usable.filter((s) => s.mult > 0 && s.kind !== 'heal' && !['self', 'team'].includes(s.target))
    .map((s) => ({ s, d: expected(s) })).sort((a, b) => b.d - a.d)[0];
  if (best && best.d >= basic) return { type: 'skill', skillId: best.s.id, targetId: target.id };
  return { type: 'attack', targetId: target.id };
}
