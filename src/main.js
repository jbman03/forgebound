import { BootScene } from './scenes/BootScene.js';
import { WorldScene } from './scenes/WorldScene.js';
import { BattleScene } from './scenes/BattleScene.js';
import { G } from './game.js';
import { newGameState } from '../rules/save.js';

class DevTitle extends Phaser.Scene { // temporary until Task 11
  constructor() { super('Title'); }
  create() { G.state = newGameState({ name: 'Tester', classId: 'warrior', seed: 7 }); this.scene.start('World'); }
}

window.__game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: 480, height: 270, pixelArt: true, backgroundColor: '#0b0d14',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  scene: [BootScene, DevTitle, WorldScene, BattleScene],
});
window.__G = G;
