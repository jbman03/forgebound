// Title: new game, continue, settings, credits, export/import.
import { VIEW } from '../view.js';
import { G, font, save } from '../game.js';
import { loadSave, eraseSave } from '../storage.js';
import { exportCode, importCode } from '../../rules/save.js';
import { domPrompt, domConfirm, copyText } from '../ui/dom.js';
import { button } from '../ui/button.js';

export class TitleScene extends Phaser.Scene {
  constructor() { super('Title'); }
  create() {
    const { width: W } = VIEW;
    this.drawBackdrop();
    this.add.text(W / 2, 46, 'FORGEBOUND', font({ fontSize: '28px', color: '#f2c94c', stroke: '#3a2a10', strokeThickness: 4 })).setOrigin(0.5);
    this.add.text(W / 2, 74, 'Earn your class. Forge your legend.', font({ fontSize: '10px', color: '#d8cfb0' })).setOrigin(0.5);

    const classIds = G.data.classes.map((c) => c.id);
    const loaded = loadSave({ classIds });
    this.saved = loaded?.state || null;
    let y = 104;
    const add = (label, fn, enabled = true) => { button(this, W / 2, y, 230, 24, label, fn, { enabled }); y += 30; };
    if (this.saved) add(`Continue  (${this.saved.name}, Lv ${this.saved.level})`, () => this.continueGame());
    add('New Game', () => this.newGame());
    add('Import save', () => this.importSave());
    if (this.saved) add('Export save', () => this.exportSave());
    add('Credits', () => this.scene.start('Credits'));
    if (loaded?.error) {
      const msg = loaded.error === 'too_new' ? 'Your save is from a newer version of the game.' : "Your save couldn't be read.";
      this.add.text(W / 2, 258, `${msg}${loaded.backupKey ? ' A backup was kept.' : ''}`, font({ fontSize: '9px', color: '#ff9a8a' })).setOrigin(0.5);
    }
    this.add.text(W - 6, 262, 'v0.1 M3.1', font({ fontSize: '8px', color: '#6a6a70' })).setOrigin(1, 1);
  }

  drawBackdrop() {
    const g = this.add.graphics(), { width: W, height: H } = VIEW;
    g.fillGradientStyle(0x1a1f3a, 0x1a1f3a, 0x3a2a3a, 0x3a2a3a, 1).fillRect(0, 0, W, H);
    g.fillStyle(0x0f1222); for (let x = 0; x < W; x += 40) g.fillTriangle(x - 30, H, x + 20, 170 + ((x * 7) % 40), x + 70, H);
    g.fillStyle(0xffd27a, 0.9); for (let i = 0; i < 40; i++) g.fillRect((i * 97) % W, (i * 37) % 150, 1, 1);
  }

  continueGame() { G.state = this.saved; this.scene.start('World'); }

  newGame() {
    if (this.saved) {
      const who = `${this.saved.name} (level ${this.saved.level})`;
      domConfirm(`Start over? This erases ${who}. A backup copy is kept just in case.`, 'Erase and start over', { danger: true })
        .then((yes) => { if (yes) { eraseSave(); G.state = null; this.scene.start('Create'); } });
      return;
    }
    this.scene.start('Create');
  }

  async exportSave() {
    const code = exportCode(this.saved);
    const copied = await copyText(code);
    await domPrompt({ title: copied ? 'Save code copied. Paste it on your other device with Import save.' : 'Copy this save code:', value: code, multiline: true, readonly: true, cancelText: '', okText: 'Done' });
  }

  async importSave() {
    const code = await domPrompt({ title: 'Paste a save code', multiline: true, placeholder: 'Save code', okText: 'Import' });
    if (code == null) return;
    try {
      G.state = importCode(code, { classIds: G.data.classes.map((c) => c.id) }); save();
      this.scene.restart();
    } catch {
      await domPrompt({ title: "That code didn't work. Check it was copied completely.", input: false, cancelText: '', okText: 'OK' });
    }
  }
}
