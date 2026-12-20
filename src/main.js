import { BootScene } from './scenes/BootScene.js';
import { WorldScene } from './scenes/WorldScene.js';
import { G } from './game.js';
import { newGameState } from '../rules/save.js';

class DevBattle extends Phaser.Scene { // temporary until Task 10
  constructor() { super('Battle'); }
  create(d) { this.time.delayedCall(50, () => { this.scene.stop(); window.__G.lastBattle = { opener: d.opener, n: d.enemies.length }; this.scene.resume('World', { result: 'won' }); }); }
}
class DevTitle extends Phaser.Scene { // temporary until Task 11
  constructor() { super('Title'); }
  create() { G.state = newGameState({ name: 'Tester', classId: 'warrior', seed: 7 }); this.scene.start('World'); }
}

window.__game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: 480, height: 270, pixelArt: true, backgroundColor: '#0b0d14',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [BootScene, DevTitle, WorldScene, DevBattle],
});
window.__G = G;
