import { VIEW } from '../view.js';
import { font } from '../game.js';
import { button } from '../ui/button.js';

const LINES = [
  'Forgebound', '',
  'Design & development: John Bayer with Claude', '',
  'Engine: Phaser 3.90.0 (MIT License), phaser.io',
  'Art: Tiny Town and Tiny Dungeon by Kenney (kenney.nl), CC0',
  'Water, bridge, tent and campfire: original art (CC0)', '',
  'All names, places and characters are original.',
];

export class CreditsScene extends Phaser.Scene {
  constructor() { super('Credits'); }
  create() {
    const { width: W } = VIEW;
    this.add.rectangle(0, 0, W, 270, 0x10131c).setOrigin(0);
    this.add.text(W / 2, 40, LINES.join('\n'), font({ fontSize: '10px', align: 'center', lineSpacing: 4 })).setOrigin(0.5, 0);
    button(this, W / 2, 236, 120, 26, 'Back', () => this.scene.start('Title'));
  }
}
