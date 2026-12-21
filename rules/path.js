// Records battle events into the run's path stats. Pure: no Phaser, no DOM.
const DOT_STATUSES = ['poison', 'burn', 'bleed'];

export function recordPath(path, events, { blocked = 0, familyOf }) {
  for (const e of events) {
    const hurtsHero = e.targetId === 'hero';
    if (e.kind === 'damage' && hurtsHero) {
      path.damageTaken += e.amount;
      if (blocked) path.damageAvoided += Math.round(e.amount / (1 - blocked) - e.amount);
    } else if (e.kind === 'status_tick' && hurtsHero && DOT_STATUSES.includes(e.status)) {
      path.damageTaken += e.amount;
    } else if (e.kind === 'defeated' && !hurtsHero) {
      const fam = familyOf(e.targetId);
      path.kills[fam] = (path.kills[fam] || 0) + 1;
    }
  }
}
