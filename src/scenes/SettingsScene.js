// In-game menu over the world: resume, timed taps, save, export, quit.
import { VIEW } from '../view.js';
import { G, font, save, allAllies } from '../game.js';
import { exportCode } from '../../rules/save.js';
import { domPrompt, copyText } from '../ui/dom.js';
import { diffOf } from '../../rules/difficulty.js';
import { play } from '../sound.js';
import { isTown, townOf } from '../../rules/areas.js';
import { button } from '../ui/button.js';
import { startTutorial } from '../tutorial.js';

export class SettingsScene extends Phaser.Scene {
  constructor() { super('Settings'); }
  create({ from = 'World' } = {}) {
    this.from = from;
    const { width: W, height: H } = VIEW;
    this.add.rectangle(0, 0, W, H, 0x05060a, 0.78).setOrigin(0).setInteractive();
    this.add.rectangle(W / 2, H / 2, 400, 236, 0x10131c).setStrokeStyle(2, 0xd8b45a);
    this.add.text(W / 2, 32, 'Menu', font({ fontSize: '14px', color: '#f2c94c' })).setOrigin(0.5);
    const s = G.state.settings;
    let n = 0;
    const add = (label, fn) => { const i = n++, b = button(this, W / 2 + (i % 2 ? 97 : -97), 62 + Math.floor(i / 2) * 27, 184, 22, label, () => fn(b), { size: '10px' }); return b; };
    add('Resume', () => this.close());
    add('Hero, gear & materials', () => { this.scene.stop(); this.scene.launch('Town', { mode: 'hero' }); });
    add(`Skills${G.state.skillPoints ? ` (${G.state.skillPoints} pt)` : ''}`, () => { this.scene.stop(); this.scene.launch('Skills', { from: this.from }); });
    add(`Timed taps: ${s.timedTaps === 'on' ? 'On' : 'Off'}`, (b) => {
      s.timedTaps = s.timedTaps === 'on' ? 'off' : 'on'; save();
      b.setLabel(`Timed taps: ${s.timedTaps === 'on' ? 'On' : 'Off'}`);
    });
    add(`Difficulty: ${diffOf(G.state).name}`, () => {
      this.scene.stop();
      this.scene.launch('Difficulty', { from: this.from, current: G.state.difficulty, owned: G.state.uniques, onPick: (id) => { G.state.difficulty = id; save(); } });
    });
    add(`Battle speed: ${s.speed === 2 ? 'Fast' : 'Normal'}`, (b) => { s.speed = s.speed === 2 ? 1 : 2; save(); b.setLabel(`Battle speed: ${s.speed === 2 ? 'Fast' : 'Normal'}`); });
    add(`Sound: ${s.sound === 'on' ? 'On' : 'Off'}`, (b) => { s.sound = s.sound === 'on' ? 'off' : 'on'; save(); b.setLabel(`Sound: ${s.sound === 'on' ? 'On' : 'Off'}`); play('coin'); });
    if (allAllies().length) add(`Allies: ${s.allies === 'auto' ? 'Act alone' : 'You command'}`, (b) => { s.allies = s.allies === 'auto' ? 'command' : 'auto'; save(); b.setLabel(`Allies: ${s.allies === 'auto' ? 'Act alone' : 'You command'}`); });
    add('Return to town', (b) => {
      if (isTown(G.state.pos.zone)) { b.setLabel('You are in town'); return; }
      this.scene.stop(); this.scene.resume(this.from, { travel: townOf(G.state.pos.zone) });
    });
    if (this.scale.fullscreen.available) add(this.scale.isFullscreen ? 'Leave full screen' : 'Full screen', (b) => { this.scale.toggleFullscreen(); b.setLabel('Full screen'); });
    add('Save game', (b) => { b.setLabel(save() ? 'Saved' : "Couldn't save on this device"); });
    add('Export save code', async () => {
      const code = exportCode(G.state); const copied = await copyText(code);
      await domPrompt({ title: copied ? 'Save code copied.' : 'Copy this save code:', value: code, multiline: true, readonly: true, cancelText: '', okText: 'Done' });
    });
    add('Replay tutorial', () => { startTutorial(); this.scene.stop(); this.scene.stop(this.from); this.scene.start('World'); });
    add('Quit to title', () => { save(); this.scene.stop(this.from); this.scene.stop(); this.scene.start('Title'); });
    this.input.keyboard.once('keydown-ESC', () => this.close());
  }
  close() { this.scene.stop(); this.scene.resume(this.from); }
}
