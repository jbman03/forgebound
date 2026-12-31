import { BootScene } from './scenes/BootScene.js';
import { TitleScene } from './scenes/TitleScene.js';
import { CreateScene } from './scenes/CreateScene.js';
import { WorldScene } from './scenes/WorldScene.js';
import { BattleScene } from './scenes/BattleScene.js';
import { SettingsScene } from './scenes/SettingsScene.js';
import { CreditsScene } from './scenes/CreditsScene.js';
import { SkillsScene } from './scenes/SkillsScene.js';
import { TownScene } from './scenes/TownScene.js';
import { SlotsScene } from './scenes/SlotsScene.js';
import { DifficultyScene } from './scenes/DifficultyScene.js';
import { TalkScene } from './scenes/TalkScene.js';
import { TrainingScene } from './scenes/TrainingScene.js';
import { useView, VIEW, ZOOM } from './view.js';
import { G } from './game.js';

const game = new Phaser.Game({
  type: Phaser.AUTO, parent: 'game', width: VIEW.width * ZOOM, height: VIEW.height * ZOOM, pixelArt: true, backgroundColor: '#0b0d14',
  scale: { mode: Phaser.Scale.FIT, autoCenter: Phaser.Scale.CENTER_BOTH },
  physics: { default: 'arcade', arcade: { debug: false } },
  input: { activePointers: 3 },
  scene: [BootScene, TitleScene, CreateScene, WorldScene, BattleScene, SettingsScene, CreditsScene, SkillsScene, TownScene, SlotsScene, DifficultyScene, TalkScene, TrainingScene].map(useView),
});

// Portrait guard: on touch screens held upright, show a prompt and pause the game.
const rotate = document.getElementById('rotate');
const coarse = window.matchMedia('(pointer: coarse)');
function checkOrientation() {
  const portrait = coarse.matches && window.innerHeight > window.innerWidth;
  rotate.classList.toggle('show', portrait);
  if (portrait && !game.isPaused) game.pause();
  else if (!portrait && game.isPaused) game.resume();
}
window.addEventListener('resize', checkOrientation);
window.addEventListener('orientationchange', checkOrientation);
game.events.once('ready', checkOrientation);

window.__game = game; // handy for testing from the console
window.__G = G;
