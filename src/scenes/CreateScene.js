// Character creation: name + class.
import { VIEW } from '../view.js';
import { G, font, frame, save } from '../game.js';
import { newGameState } from '../../rules/save.js';
import { cleanName, randomName } from '../../rules/names.js';
import { domPrompt, domConfirm } from '../ui/dom.js';
import { DIFFICULTIES } from '../../rules/difficulty.js';
import { button } from '../ui/button.js';

export class CreateScene extends Phaser.Scene {
  constructor() { super('Create'); }
  create() {
    const { width: W } = VIEW;
    this.add.rectangle(0, 0, W, 270, 0x10131c).setOrigin(0);
    this.add.text(W / 2, 14, 'Create your hero', font({ fontSize: '14px', color: '#f2c94c' })).setOrigin(0.5);
    this.name = '';
    this.classId = 'warrior';
    this.nameBtn = button(this, W / 2 - 15, 38, 200, 22, 'Tap to type a name', () => this.askName());
    button(this, W / 2 + 102, 38, 26, 22, '', () => {
      this.setName(randomName(this.name));
      this.tweens.killTweensOf(dice); dice.setAngle(0);
      this.tweens.add({ targets: dice, angle: 360, duration: 280, ease: 'Cubic.out' });
    });
    const dice = this.add.sprite(W / 2 + 102, 38, 'sprites', frame('icon_dice'));

    this.cards = [];
    G.data.classes.forEach((c, i) => {
      const x = 84 + (i % 3) * 156, y = 92 + Math.floor(i / 3) * 74;
      const bg = this.add.rectangle(x, y, 148, 66, c.enabled ? 0x2a2f45 : 0x171a24).setStrokeStyle(1, 0xd8b45a, c.enabled ? 0.7 : 0.25);
      this.add.sprite(x - 54, y - 4, 'sprites', frame(`hero_${c.id}_down0`)).setScale(2).setAlpha(c.enabled ? 1 : 0.45);
      this.add.text(x - 34, y - 26, c.name, font({ fontSize: '11px', color: c.enabled ? '#f1e6c8' : '#7a7a82' }));
      this.add.text(x - 34, y - 12, c.role, font({ fontSize: '8px', color: '#a8a8b0', wordWrap: { width: 104 } }));
      this.add.text(x - 34, y + 14, c.enabled ? `Main: ${c.mainStats.join(' + ')}` : 'Coming soon', font({ fontSize: '8px', color: c.enabled ? '#9ad08a' : '#7a7a82' }));
      if (c.enabled) { bg.setInteractive({ useHandCursor: true }); bg.on('pointerdown', () => this.pick(c.id)); }
      this.cards.push({ id: c.id, bg });
    });
    this.pick('warrior');
    this.difficulty = 'normal';
    const diffLabel = () => `Difficulty: ${DIFFICULTIES[this.difficulty].name}  (change)`;
    const diffBtn = button(this, W / 2, 212, 230, 20, diffLabel(), () => {
      this.scene.pause();
      this.scene.launch('Difficulty', { from: 'Create', current: this.difficulty, onPick: (id) => { this.difficulty = id; diffBtn.setLabel(diffLabel()); diffBtn.t.setColor(DIFFICULTIES[id].color); } });
    }, { size: '10px' });
    this.err = this.add.text(W / 2, 229, '', font({ fontSize: '9px', color: '#ff9a8a' })).setOrigin(0.5);
    button(this, W / 2 - 70, 246, 120, 26, 'Back', () => this.scene.start('Slots'));
    button(this, W / 2 + 70, 246, 120, 26, 'Begin', () => this.begin());
  }

  pick(id) {
    this.classId = id;
    for (const c of this.cards) c.bg.setStrokeStyle(c.id === id ? 2 : 1, c.id === id ? 0xf2c94c : 0xd8b45a, c.id === id ? 1 : 0.5);
  }

  async askName() {
    const v = await domPrompt({ title: "Your hero's name", value: this.name, placeholder: 'Up to 16 letters' });
    if (v == null) return;
    const r = cleanName(v);
    if (!r.ok) { this.err.setText(r.error); return; }
    this.setName(r.value);
  }

  setName(name) {
    this.name = name; this.err.setText('');
    this.nameBtn.setLabel(name);
  }

  begin() {
    if (!this.name) { this.err.setText('Choose a name first.'); return this.askName(); }
    G.state = newGameState({ name: this.name, classId: this.classId, difficulty: this.difficulty, seed: (Math.random() * 2 ** 32) >>> 0 });
    domConfirm('Play the short tutorial? It takes about 3 minutes and you can skip it any time.', 'Yes, show me', { cancelText: 'No thanks' })
      .then((yes) => {
        G.state.tutorial = yes ? 'active' : 'done'; G.state.tutorialStep = yes ? 'move' : 'done';
        save(); this.scene.start('World');
      });
  }
}
