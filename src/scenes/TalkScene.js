// Conversations and story scenes: portrait, name, and one line at a time. Tap to go on.
import { G, font, frame } from '../game.js';
import { button } from '../ui/button.js';

const EXTRA = { vorl: { name: 'Vorl', sprite: 'mon_vorl' }, journal: { name: "Halden's journal", sprite: 'icon_book' } };
const speaker = (id) => EXTRA[id] || G.data.story.npcs.find((n) => n.id === id);

export class TalkScene extends Phaser.Scene {
  constructor() { super('Talk'); }
  create({ from = 'World', title = '', lines }) {
    this.from = from; this.lines = lines; this.at = 0; this.done = false;
    this.add.rectangle(0, 0, 480, 270, 0x05060a, title ? 0.72 : 0.25).setOrigin(0).setInteractive();
    if (title) this.add.text(240, 60, title, font({ fontSize: '18px', color: '#f2c94c' })).setOrigin(0.5);
    this.add.rectangle(240, 212, 464, 96, 0x10131c, 0.97).setStrokeStyle(2, 0xd8b45a);
    this.add.rectangle(48, 212, 68, 80, 0x2a2f45).setStrokeStyle(1, 0xd8b45a, 0.6);
    this.face = this.add.sprite(48, 212, 'sprites', 0).setScale(4);
    this.who = this.add.text(92, 170, '', font({ fontSize: '11px', color: '#f2c94c' }));
    this.text = this.add.text(92, 187, '', font({ fontSize: '10px', lineSpacing: 3, wordWrap: { width: 366 } }));
    this.more = this.add.text(462, 250, '', font({ fontSize: '8px', color: '#a8a8b0' })).setOrigin(1, 0.5);
    if (lines.length > 1) button(this, 436, 173, 44, 15, 'Skip', () => this.close(), { size: '8px' });
    this.show();
    this.time.delayedCall(250, () => {
      this.input.on('pointerdown', () => this.next());
      for (const k of ['SPACE', 'ENTER', 'J']) this.input.keyboard.on(`keydown-${k}`, () => this.next());
      this.input.keyboard.on('keydown-ESC', () => this.close());
    });
  }
  show() {
    const l = this.lines[this.at], s = speaker(l.who);
    this.face.setFrame(frame(s.sprite)); this.who.setText(s.name); this.text.setText('');
    this.more.setText(this.at < this.lines.length - 1 ? `Tap to go on  ${this.at + 1}/${this.lines.length}` : 'Tap to close');
    this.typing?.remove(); this.shown = 0;
    this.typing = this.time.addEvent({ delay: 18, loop: true, callback: () => {
      this.shown = Math.min(l.text.length, this.shown + 2); this.text.setText(l.text.slice(0, this.shown));
      if (this.shown >= l.text.length) this.typing.remove();
    } });
  }
  next() {
    if (this.done) return;
    const l = this.lines[this.at];
    if (this.shown < l.text.length) { this.typing.remove(); this.shown = l.text.length; this.text.setText(l.text); return; } // first tap finishes the line
    if (++this.at >= this.lines.length) return this.close();
    this.show();
  }
  close() { if (this.done) return; this.done = true; this.scene.stop(); this.scene.resume(this.from, { talked: true }); }
}
