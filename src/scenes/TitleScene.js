// Title: continue the last hero, open the save slots, credits.
import { VIEW } from '../view.js';
import { G, font } from '../game.js';
import { SLOTS, loadSave } from '../storage.js';
import { button } from '../ui/button.js';

export class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }
  create() {
    const { width: W } = VIEW;
    this.drawBackdrop();
    this.add.text(W / 2, 46, 'FORGEBOUND', font({ fontSize: '28px', color: '#f2c94c', stroke: '#3a2a10', strokeThickness: 4 })).setOrigin(0.5);
    this.add.text(W / 2, 74, 'Earn your class. Forge your legend.', font({ fontSize: '10px', color: '#d8cfb0' })).setOrigin(0.5);

    const classIds = G.data.classes.map((c) => c.id);
    const heroes = SLOTS.map((slot) => ({ slot, state: loadSave({ classIds }, slot)?.state })).filter((h) => h.state);
    const last = heroes.sort((a, b) => (b.state.updatedAt || 0) - (a.state.updatedAt || 0))[0];
    let y = 114;
    const add = (label, fn) => { button(this, W / 2, y, 250, 26, label, fn); y += 34; };
    if (last) add(`Continue  (${last.state.name}, Lv ${last.state.level})`, () => { G.slot = last.slot; G.state = last.state; this.scene.start('World'); });
    add(last ? 'Heroes and save slots' : 'Start: choose a save slot', () => this.scene.start('Slots'));
    add('Credits', () => this.scene.start('Credits'));
    this.add.text(W - 6, 262, 'v0.2.4 World 1', font({ fontSize: '8px', color: '#6a6a70' })).setOrigin(1, 1);
  }

  drawBackdrop() {
    const g = this.add.graphics(), { width: W, height: H } = VIEW;
    g.fillGradientStyle(0x1a1f3a, 0x1a1f3a, 0x3a2a3a, 0x3a2a3a, 1).fillRect(0, 0, W, H);
    g.fillStyle(0x0f1222); for (let x = 0; x < W; x += 40) g.fillTriangle(x - 30, H, x + 20, 170 + ((x * 7) % 40), x + 70, H);
    g.fillStyle(0xffd27a, 0.9); for (let i = 0; i < 40; i++) g.fillRect((i * 97) % W, (i * 37) % 150, 1, 1);
  }
}
