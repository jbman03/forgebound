// Loads data and art, then hands off to the title screen.
import { VIEW } from '../view.js';
import { setData, font } from '../game.js';

export class BootScene extends Phaser.Scene {
  constructor() { super('Boot'); }
  preload() {
    const { width, height } = VIEW;
    const bar = this.add.rectangle(width / 2 - 80, height / 2, 0, 6, 0xd8b45a).setOrigin(0, 0.5);
    this.add.text(width / 2, height / 2 - 16, 'Forgebound', font({ fontSize: '16px' })).setOrigin(0.5);
    this.load.on('progress', (v) => { bar.width = 160 * v; });
    for (const k of ['classes', 'monsters', 'skills', 'materials', 'recipes', 'quests', 'potions', 'story', 'allies']) this.load.json(k, `data/${k}.json`);
    this.load.json('zone_millbrook', 'data/zones/millbrook.json');
    this.load.json('zone_thornhollow', 'data/zones/thornhollow.json');
    this.load.json('manifest', 'assets/manifest.json');
    this.load.image('tiles', 'assets/tiles.png');
    this.load.spritesheet('sprites', 'assets/sprites.png', { frameWidth: 16, frameHeight: 16 });
  }
  create() {
    setData(this.cache);
    this.scene.start(this.registry.get('startScene') || 'Title');
  }
}
