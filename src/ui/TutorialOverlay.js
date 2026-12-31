// One short instruction at a time, under the HUD, with a Skip button.
import { VIEW } from '../view.js';
import { G, font } from '../game.js';
import { TUTORIAL_TEXT } from '../../rules/tutorial.js';
import { tutorialEvent } from '../tutorial.js';

export class TutorialOverlay {
  constructor(scene) {
    this.scene = scene;
    const { width: W, height: H } = VIEW;
    const Y = H - 30;
    this.box = scene.add.rectangle(W / 2, Y, 300, 34, 0x10131c, 0.92).setStrokeStyle(1, 0xf2c94c, 0.9).setScrollFactor(0).setDepth(220);
    this.title = scene.add.text(W / 2 - 142, Y - 14, 'TUTORIAL', font({ fontSize: '7px', color: '#f2c94c' })).setScrollFactor(0).setDepth(221);
    this.text = scene.add.text(W / 2 - 142, Y - 5, '', font({ fontSize: '8px', wordWrap: { width: 240 } })).setScrollFactor(0).setDepth(221);
    this.skip = scene.add.text(W / 2 + 142, Y - 14, 'SKIP', font({ fontSize: '8px', color: '#a8a8b0', backgroundColor: '#2a2f45', padding: { x: 3, y: 1 } }))
      .setOrigin(1, 0).setScrollFactor(0).setDepth(222).setInteractive({ useHandCursor: true });
    this.skip.on('pointerdown', (p) => { p.event?.stopPropagation?.(); tutorialEvent('skip'); });
    this.onStep = (step) => this.show(step);
    G.bus.on('tutorial', this.onStep);
    scene.events.once('shutdown', () => G.bus.off('tutorial', this.onStep));
    this.show(G.state.tutorial === 'active' ? G.state.tutorialStep || 'move' : 'done');
  }
  show(step) {
    const on = step !== 'done';
    [this.box, this.title, this.text, this.skip].forEach((o) => o.setVisible(on));
    if (on) this.text.setText(TUTORIAL_TEXT[step]);
    else if (G.state.tutorial === 'done' && this.wasOn) this.scene.zoneBanner('Tutorial complete. Good hunting!', 66);
    this.wasOn = on;
  }
}
