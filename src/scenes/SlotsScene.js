// Save slots: up to three heroes, each with its own save.
import { G, classOf, font, frame, save } from '../game.js';
import { SLOTS, loadSave, eraseSave } from '../storage.js';
import { DIFFICULTIES } from '../../rules/difficulty.js';
import { exportCode, importCode } from '../../rules/save.js';
import { domPrompt, domConfirm, copyText } from '../ui/dom.js';
import { button } from '../ui/button.js';

const say = (title) => domPrompt({ title, input: false, cancelText: '', okText: 'OK' });

export class SlotsScene extends Phaser.Scene {
  constructor() { super('Slots'); }
  create() {
    this.classIds = G.data.classes.map((c) => c.id);
    this.add.rectangle(0, 0, 480, 270, 0x0b0d14).setOrigin(0);
    this.add.text(240, 16, 'Your heroes', font({ fontSize: '14px', color: '#f2c94c' })).setOrigin(0.5);
    SLOTS.forEach((slot, i) => this.row(slot, 34 + i * 68));
    button(this, 240, 252, 120, 22, 'Back', () => this.scene.start('Title'));
    this.input.keyboard.once('keydown-ESC', () => this.scene.start('Title'));
  }

  row(slot, y) {
    const got = loadSave({ classIds: this.classIds }, slot), s = got?.state, mid = y + 31;
    this.add.rectangle(14, y, 452, 62, 0x10131c).setOrigin(0).setStrokeStyle(1, 0xd8b45a, 0.7);
    this.add.text(22, y + 4, `Slot ${slot}`, font({ fontSize: '7px', color: '#a8a8b0' }));
    if (s) {
      const d = DIFFICULTIES[s.difficulty];
      this.add.sprite(44, mid + 6, 'sprites', frame(`hero_${s.classId}_down0`)).setScale(2);
      this.add.text(72, y + 12, s.name, font({ fontSize: '12px' }));
      this.add.text(72, y + 28, `Level ${s.level} ${classOf(s.classId).name}   ${s.gold} gold`, font({ fontSize: '9px', color: '#f2c94c' }));
      this.add.text(72, y + 42, `${d.name}`, font({ fontSize: '9px', color: d.color }));
      button(this, 276, mid, 70, 26, 'Play', () => { G.slot = slot; G.state = s; this.scene.start('World'); });
      button(this, 350, mid, 66, 26, 'Export', () => this.exportHero(s), { size: '9px' });
      button(this, 424, mid, 66, 26, 'Delete', () => this.deleteHero(slot, `${s.name} (level ${s.level})`), { size: '9px' });
      return;
    }
    if (got?.error) {
      this.add.text(22, y + 18, got.error === 'too_new' ? 'This save is from a newer version. Refresh the page.' : "This save couldn't be read. A backup was kept.", font({ fontSize: '9px', color: '#ff9a8a', wordWrap: { width: 340 } }));
      button(this, 424, mid, 66, 26, 'Delete', () => this.deleteHero(slot, 'the damaged save'), { size: '9px' });
      return;
    }
    this.add.text(72, mid, 'Empty', font({ fontSize: '11px', color: '#6a6a70' })).setOrigin(0, 0.5);
    button(this, 276, mid, 90, 26, 'New hero', () => { G.slot = slot; G.state = null; this.scene.start('Create'); }, { size: '10px' });
    button(this, 386, mid, 100, 26, 'Import save', () => this.importHero(slot), { size: '10px' });
  }

  async exportHero(s) {
    const code = exportCode(s), copied = await copyText(code);
    await domPrompt({ title: copied ? 'Save code copied. Paste it on your other device with Import save.' : 'Copy this save code:', value: code, multiline: true, readonly: true, cancelText: '', okText: 'Done' });
  }

  async deleteHero(slot, who) {
    if (!(await domConfirm(`Delete ${who} from slot ${slot}? You can't undo this in the game.`, 'Delete', { danger: true }))) return;
    eraseSave(slot); this.scene.restart();
  }

  async importHero(slot) {
    const code = await domPrompt({ title: 'Paste a save code', multiline: true, placeholder: 'Save code', okText: 'Import' });
    if (code == null) return;
    try { G.state = importCode(code, { classIds: this.classIds }); G.slot = slot; } catch { await say("That code didn't work. Check it was copied completely."); return; }
    if (!save()) await say("Couldn't save on this device.");
    this.scene.restart();
  }
}
