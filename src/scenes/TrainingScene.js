// The training yard: drills with medals, the arena, and a practice dummy.
import { G, classOf, font, frame, save, team } from '../game.js';
import { DRILLS, DRILL_KEYS, DRILL_TAPS, MEDALS, ARENA_MAX, drillPace, drillStat, finishDrill, medalFor, waveEnemies, isGuardianWave } from '../../rules/training.js';
import { PARRY_MS } from '../../rules/timing.js';
import { blockBonus, gearTotals } from '../../rules/crafting.js';
import { button } from '../ui/button.js';
import { timingBar } from '../ui/TimingBar.js';
import { play, buzz } from '../sound.js';

const TABS = ['Drills', 'Arena', 'Dummy'], MEDAL_COLOR = ['#5a5a64', '#d08a4e', '#d5dbe6', '#f2c94c'], DIM = '#a8a8b0';

export class TrainingScene extends Phaser.Scene {
  constructor() { super('Training'); }
  create({ tab } = {}) {
    this.tab = TABS.includes(tab) ? tab : 'Drills'; this.busy = false; this.result = null;
    this.input.keyboard.on('keydown-ESC', () => this.close());
    this.draw();
  }
  close() { if (this.busy) return; save(); this.scene.stop(); this.scene.resume('World'); }
  t(x, y, s, o = {}) { return this.add.text(x, y, s, font({ fontSize: '9px', ...o })); }
  btn(x, y, w, label, fn, enabled = true) { return button(this, x, y, w, 20, label, () => { if (!this.busy) fn(); }, { enabled, size: '9px' }); }

  draw() {
    this.children.removeAll(true);
    this.add.rectangle(0, 0, 480, 270, 0x05060a, 0.85).setOrigin(0).setInteractive();
    this.add.rectangle(240, 135, 472, 262, 0x10131c).setStrokeStyle(2, 0xd8b45a);
    this.t(14, 9, 'Training Yard', { fontSize: '12px', color: '#f2c94c' });
    this.btn(438, 16, 56, 'Close', () => this.close());
    TABS.forEach((name, i) => { const b = this.btn(14 + 49 + i * 98, 38, 94, name, () => { this.tab = name; this.result = null; this.draw(); }); if (name === this.tab) { b.bg.setStrokeStyle(2, 0xf2c94c); b.t.setColor('#f2c94c'); } });
    ({ Drills: () => this.drawDrills(), Arena: () => this.drawArena(), Dummy: () => this.drawDummy() })[this.tab]();
  }

  drawDrills() {
    const s = G.state, off = s.settings.timedTaps === 'off';
    this.t(14, 56, off ? 'Drills need timed taps. Turn them on in the MENU.' : 'Ten taps each. Every new medal raises a stat for good.', { fontSize: '8px', color: off ? '#ffb38a' : DIM });
    DRILL_KEYS.forEach((key, i) => {
      const d = DRILLS[key], y = 71 + i * 60, medal = s.training.medals[key], best = s.training.best[key];
      this.add.rectangle(14, y, 452, 55, 0x1a1d29).setOrigin(0).setStrokeStyle(1, medal ? Phaser.Display.Color.HexStringToColor(MEDAL_COLOR[medal]).color : 0x3a4160);
      this.t(24, y + 6, d.name, { fontSize: '11px', color: '#f2c94c' });
      this.t(24, y + 22, d.text, { fontSize: '8px', wordWrap: { width: 250 }, lineSpacing: 1 });
      this.t(24, y + 43, `Best score: ${best || 'none yet'}`, { fontSize: '7px', color: DIM });
      [1, 2, 3].forEach((m) => {
        const x = 298 + (m - 1) * 30, got = medal >= m;
        this.add.circle(x, y + 20, 9, Phaser.Display.Color.HexStringToColor(MEDAL_COLOR[got ? m : 0]).color, got ? 1 : 0.35).setStrokeStyle(1, 0x10131c);
        this.t(x, y + 20, `${d.need[m - 1]}`, { fontSize: '7px', color: got ? '#1a1d29' : '#c8c8d0' }).setOrigin(0.5);
      });
      this.t(328, y + 38, `+1 ${drillStat(key, classOf())} each`, { fontSize: '7px', color: '#9ad08a' }).setOrigin(0.5);
      this.btn(422, y + 27, 74, medal === 3 ? 'Again' : 'Start', () => this.runDrill(key), !off);
    });
    if (this.result) this.drawResult();
  }

  drawResult() {
    const r = this.result, d = DRILLS[r.key], next = d.need[r.medal];
    this.add.rectangle(0, 0, 480, 270, 0x05060a, 0.7).setOrigin(0).setInteractive();
    this.add.rectangle(240, 135, 300, 140, 0x10131c).setStrokeStyle(2, 0xd8b45a);
    this.t(240, 82, r.medal ? `${MEDALS[r.medal]} medal!` : 'No medal this time', { fontSize: '14px', color: MEDAL_COLOR[r.medal] === MEDAL_COLOR[0] ? '#c8c8d0' : MEDAL_COLOR[r.medal] }).setOrigin(0.5);
    this.t(240, 106, `Score ${r.score} out of 100${r.record ? '   New best!' : ''}`, { fontSize: '10px' }).setOrigin(0.5);
    this.t(240, 126, r.gained ? `+${r.gained} ${r.stat} for good` : next ? `${MEDALS[r.medal + 1]} needs ${next}.` : 'Nothing left to prove.', { fontSize: '10px', color: r.gained ? '#7cdb7c' : DIM }).setOrigin(0.5);
    this.t(240, 146, r.gained && next ? `${MEDALS[r.medal + 1]} needs ${next}.` : '', { fontSize: '8px', color: DIM }).setOrigin(0.5);
    this.btn(175, 180, 110, 'Try again', () => this.runDrill(r.key)); this.btn(305, 180, 110, 'Done', () => { this.result = null; this.draw(); });
  }

  // Ten timing bars in a row against the dummy, each a little quicker.
  async runDrill(key) {
    if (this.busy) return;
    this.busy = true; this.result = null;
    this.children.removeAll(true);
    this.add.rectangle(0, 0, 480, 270, 0x05060a, 0.9).setOrigin(0).setInteractive();
    this.add.rectangle(240, 100, 260, 100, 0x4e8a34).setStrokeStyle(2, 0xd8b45a);
    const hero = this.add.sprite(300, 112, 'sprites', frame(`hero_${classOf().id}_side0`)).setScale(3).setFlipX(true), dummy = this.add.sprite(185, 108, 'sprites', frame('mon_dummy')).setScale(3);
    this.t(240, 24, DRILLS[key].name, { fontSize: '14px', color: '#f2c94c' }).setOrigin(0.5);
    const info = this.t(240, 42, 'Get ready...', { fontSize: '10px' }).setOrigin(0.5), dots = Array.from({ length: DRILL_TAPS }, (_, i) => this.add.circle(132 + i * 24, 228, 7, 0x2a2f45).setStrokeStyle(1, 0xd8b45a, 0.6));
    const wide = blockBonus(gearTotals(G.state, G.data.recipesById)).parryMs, taps = [], wait = (ms) => new Promise((ok) => this.time.delayedCall(ms, ok));
    await wait(700);
    for (let i = 0; i < DRILL_TAPS; i++) {
      const score = taps.reduce((a, g) => a + (DRILLS[key].points[g] || 0), 0);
      info.setText(`${i + 1} of ${DRILL_TAPS}     Score ${score}`);
      const g = await timingBar(this, { label: key === 'strike' ? 'Strike! Aim for GOLD' : key === 'block' ? 'Block! Aim for GOLD' : 'Parry! Hit the WHITE line', color: key === 'strike' ? 0xf2c94c : 0x7ab8ff, parryMs: key === 'parry' ? PARRY_MS + wide : 0, pace: drillPace(i) });
      taps.push(g); const pts = DRILLS[key].points[g] || 0;
      dots[i].setFillStyle(pts === 10 ? 0xf2c94c : pts ? 0x3fbf5a : 0x8a3a3a);
      const mover = key === 'strike' ? hero : dummy; this.tweens.add({ targets: mover, x: mover.x + (key === 'strike' ? -22 : 22), duration: 90, yoyo: true });
      play(pts ? (key === 'strike' ? (pts === 10 ? 'crit' : 'hit') : g === 'parry' ? 'parry' : 'block') : 'miss'); if (pts === 10) buzz(20);
      if (key === 'strike' && pts) { dummy.setTintFill(0xffffff); this.time.delayedCall(90, () => dummy.clearTint()); this.tweens.add({ targets: dummy, angle: -12, duration: 80, yoyo: true }); }
      await wait(560);
    }
    const r = finishDrill(G.state, key, taps, classOf()); G.state = r.state; save();
    if (r.gained) play('level');
    this.result = { key, ...r }; this.busy = false; this.tab = 'Drills'; this.draw();
  }

  drawArena() {
    const s = G.state, best = s.training.arena, next = Math.min(ARENA_MAX, best + 1), mates = team().length, byId = Object.fromEntries(G.data.monsters.map((m) => [m.id, m]));
    this.t(14, 58, `Best wave: ${best || 'none yet'}`, { fontSize: '14px', color: '#f2c94c' });
    this.t(14, 80, 'Waves of enemies, one after another, each a little stronger than the last. Every fifth wave is a guardian. You recover a quarter of your HP and MP between waves.', { wordWrap: { width: 446 }, lineSpacing: 3 });
    this.t(14, 122, 'Losing costs nothing. The arena gives no XP. Each new best wave pays gold and materials, and guardians pay the most.', { wordWrap: { width: 446 }, lineSpacing: 3 });
    const foes = waveEnemies(s, next, byId, mates), names = [...new Set(foes.map((f) => f.name))].map((n) => { const k = foes.filter((f) => f.name === n).length; return k > 1 ? `${k} ${n}s`.replace(/fs$/, 'ves') : n; });
    if (best < ARENA_MAX) this.t(14, 158, `To beat your best, clear wave ${next}: ${names.join(' and ')}, level ${Math.max(...foes.map((f) => f.level))}.`, { color: isGuardianWave(next) ? '#ff9a7a' : '#9ad08a', wordWrap: { width: 446 }, lineSpacing: 2 });
    else this.t(14, 158, 'You have cleared every wave there is.', { color: '#9ad08a' });
    const skip = Math.max(1, best - 2);
    this.btn(124, 216, 220, 'Start at wave 1', () => this.fight({ kind: 'arena', wave: 1 }));
    if (skip > 1) this.btn(356, 216, 220, `Start at wave ${skip}`, () => this.fight({ kind: 'arena', wave: skip }));
    this.t(14, 240, mates ? 'Your team fights with you.' : 'You fight alone here, as you are travelling alone.', { fontSize: '8px', color: DIM });
  }

  drawDummy() {
    this.add.sprite(76, 124, 'sprites', frame('mon_dummy')).setScale(5);
    this.t(150, 60, 'Practice dummy', { fontSize: '14px', color: '#f2c94c' });
    this.t(150, 82, 'Try any skill, block or parry with nothing to lose. Your HP and MP come back every turn, and the dummy never falls.\n\nIt swings back, and sometimes winds up a big blow, so you can practice your answer.\n\nIt also keeps count of your damage. Change your gear or skills, come back, and see what really hits harder.', { wordWrap: { width: 312 }, lineSpacing: 2 });
    this.btn(306, 234, 312, 'Practice', () => this.fight({ kind: 'dummy' }));
  }

  fight(special) {
    if (this.busy) return;
    this.busy = true; save(); this.scene.stop();
    this.scene.launch('Battle', { special, theme: 'field' });
  }
}
