// Turn-based combat core. Pure rules: no Phaser, no DOM.
export class BattleOverError extends Error {
  constructor() { super('battle is over'); this.name = 'BattleOverError'; }
}

const alive = (c) => c.hp > 0;
const living = (state, side) => state.combatants.filter((c) => alive(c) && (!side || c.side === side));
const bySpeed = (a, b) => (b.stats.speed - a.stats.speed) || (a.side === 'player' ? -1 : b.side === 'player' ? 1 : 0);

function roundOrder(state) {
  const all = living(state).sort(bySpeed);
  if (state.round === 1 && state.opener) {
    const first = all.filter((c) => c.side === state.opener);
    const rest = all.filter((c) => c.side !== state.opener);
    return [...first, ...rest].map((c) => c.id);
  }
  return all.map((c) => c.id);
}

export function createBattle({ player, enemies, opener = null, rng, skills = [] }) {
  if (!enemies || enemies.length < 1 || enemies.length > 3) throw new Error('a battle needs 1 to 3 enemies');
  const state = {
    combatants: [{ ...player }, ...enemies.map((e) => ({ ...e }))],
    skills: Object.fromEntries(skills.map((s) => [s.id, s])),
    opener, openerUsed: false, rng,
    round: 1, order: [], turnIndex: 0, defending: {}, fled: false,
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
  while (state.turnIndex < state.order.length && !alive(byId(state.order[state.turnIndex]))) state.turnIndex++;
  if (state.turnIndex >= state.order.length) {
    state.round += 1;
    state.order = roundOrder(state);
    state.turnIndex = 0;
  }
  return byId(state.order[state.turnIndex]);
}

export function calcDamage({ power, mult = 1, targetDef, crit = 0, rng, timingMult = 1, openerBonus = 1 }) {
  const variance = 0.9 + rng.next() * 0.2;
  const critMult = rng.chance(crit) ? 1.5 : 1;
  const raw = (power * mult - targetDef * 0.5) * variance * timingMult * critMult * openerBonus;
  return Math.max(1, Math.round(raw));
}

function pickTarget(state, actor, targetId) {
  const foes = living(state, actor.side === 'player' ? 'enemy' : 'player');
  return foes.find((c) => c.id === targetId) || foes[0];
}

function strike(state, actor, target, mult, timingMult, events) {
  const openerBonus = state.opener === 'player' && actor.side === 'player' && !state.openerUsed ? 1.2 : 1;
  if (actor.side === 'player') state.openerUsed = true;
  let amount = calcDamage({ power: actor.stats.atk, mult, targetDef: target.stats.def, crit: actor.stats.crit, rng: state.rng, timingMult, openerBonus });
  if (state.defending[target.id]) { amount = Math.max(1, Math.round(amount / 2)); delete state.defending[target.id]; }
  target.hp = Math.max(0, target.hp - amount);
  events.push({ kind: 'damage', actorId: actor.id, targetId: target.id, amount });
  if (target.hp === 0) events.push({ kind: 'defeated', actorId: actor.id, targetId: target.id });
}

export function performAction(state, action, timingMult = 1) {
  if (battleResult(state) !== 'ongoing') throw new BattleOverError();
  const actor = currentActor(state);
  const events = [];
  delete state.defending[actor.id];
  switch (action.type) {
    case 'attack':
      strike(state, actor, pickTarget(state, actor, action.targetId), 1, timingMult, events);
      break;
    case 'skill': {
      const skill = state.skills[action.skillId];
      if (!skill || !actor.skills.includes(skill.id)) throw new Error(`unknown skill ${action.skillId}`);
      if (actor.mp < skill.mp) throw new Error('not enough MP');
      actor.mp -= skill.mp;
      strike(state, actor, pickTarget(state, actor, action.targetId), skill.mult, timingMult, events);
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
  state.turnIndex += 1;
  const result = battleResult(state);
  if (result !== 'ongoing') events.push({ kind: 'battle_end', actorId: actor.id, result });
  else currentActor(state); // roll into the next round eagerly
  return { state, events };
}

export function chooseEnemyAction(state, rng) {
  const actor = currentActor(state);
  const usable = actor.skills.map((id) => state.skills[id]).filter((s) => s && actor.mp >= s.mp);
  if (usable.length && rng.chance(0.3)) return { type: 'skill', skillId: rng.pick(usable).id, targetId: pickTarget(state, actor).id };
  return { type: 'attack', targetId: pickTarget(state, actor).id };
}

export function chooseAutoAction(state) {
  const actor = currentActor(state);
  const foes = living(state, 'enemy').sort((a, b) => a.hp - b.hp);
  const targetId = foes[0].id;
  const usable = actor.skills.map((id) => state.skills[id]).filter((s) => s && actor.mp >= s.mp).sort((a, b) => b.mult - a.mult);
  if (usable.length) return { type: 'skill', skillId: usable[0].id, targetId };
  return { type: 'attack', targetId };
}
