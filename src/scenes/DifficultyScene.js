// Pick a difficulty. Opened from character creation and from the in-game menu.
import { G, font } from '../game.js';
import { DIFFICULTIES } from '../../rules/difficulty.js';
import { GRADES } from '../../rules/crafting.js';
import { button } from '../ui/button.js';

export class DifficultyScene extends Phaser.Scene {
  constructor() { super('Difficulty'); }
  create({ from, current, owned = [], onPick }) {
    this.add.rectangle(0, 0, 480, 270, 0x05060a, 0.9).setOrigin(0).setInteractive();
    this.add.text(240, 13, 'Choose a difficulty', font({ fontSize: '13px', color: '#f2c94c' })).setOrigin(0.5);
    const close = () => { this.scene.stop(); this.scene.resume(from); };
    Object.values(DIFFICULTIES).forEach((d, i) => {
      const y = 28 + i * 53, on = d.id === current, u = G.data.recipesById[d.unique], u2 = G.data.recipesById[d.unique2], pct = (v) => `${v > 1 ? '+' : ''}${Math.round((v - 1) * 100)}%`;
      this.add.rectangle(10, y, 460, 50, on ? 0x2a2f45 : 0x10131c).setOrigin(0).setStrokeStyle(on ? 2 : 1, on ? 0xf2c94c : 0xd8b45a, on ? 1 : 0.5);
      this.add.text(18, y + 4, d.name, font({ fontSize: '12px', color: d.color }));
      this.add.text(94, y + 7, d.blurb + (d.hp === 1 ? '' : `  Enemy HP ${pct(d.hp)}, hits ${pct(d.atk)}.`), font({ fontSize: '8px' }));
      this.add.text(18, y + 21, `Store sells up to ${GRADES[d.shopMax]}. Forge makes up to ${GRADES[d.forgeMax]}. Upgrades to +${d.plusMax}.`, font({ fontSize: '8px', color: '#a8a8b0' }));
      this.add.text(18, y + 34, `Grask: ${u.name}, ${GRADES[u.grade]}${owned.includes(u.id) ? ' (FOUND)' : ''}. ${u.effectText}   World 2 boss: ${u2.name}, ${GRADES[u2.grade]}${owned.includes(u2.id) ? ' (FOUND)' : ''}.`, font({ fontSize: '7px', color: '#9ad08a' }));
      button(this, 438, y + 14, 54, 20, on ? 'Current' : 'Pick', () => { onPick(d.id); close(); }, { size: '9px' });
    });
    button(this, 240, 254, 100, 20, 'Back', close, { size: '10px' });
    this.input.keyboard.once('keydown-ESC', close);
  }
}
