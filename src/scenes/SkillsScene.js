// Skills screen: the class's skills, unlock levels, ranks, and rank-up with skill points.
import { VIEW } from '../view.js';
import { G, classOf, font, save } from '../game.js';
import { rankOf, rankUp, rankCap } from '../../rules/skills.js';
import { tutorialEvent } from '../tutorial.js';
import { button } from '../ui/button.js';

export class SkillsScene extends Phaser.Scene {
  constructor() { super('Skills'); }
  create({ from = 'World' } = {}) {
    this.from = from;
    tutorialEvent('skills_opened');
    this.draw();
    this.input.keyboard.once('keydown-ESC', () => this.close());
  }
  draw() {
    this.children.removeAll(true);
    const { width: W, height: H } = VIEW;
    const cap = rankCap(G.state.level), cls = classOf(), byId = Object.fromEntries(G.data.skills.map((s) => [s.id, s]));
    this.add.rectangle(0, 0, W, H, 0x05060a, 0.85).setOrigin(0).setInteractive();
    this.add.rectangle(W / 2, H / 2, 456, 258, 0x10131c).setStrokeStyle(2, 0xd8b45a);
    this.add.text(20, 12, `${cls.name} skills`, font({ fontSize: '12px', color: '#f2c94c' }));
    this.add.text(W - 20, 14, `${G.state.level >= 50 && cap < 10 ? `Next rank opens at level ${50 + (cap - 4) * 10}   ` : ''}Skill points: ${G.state.skillPoints || 0}`, font({ fontSize: '9px' })).setOrigin(1, 0);
    cls.skills.forEach((id, i) => {
      const s = byId[id], y = 26 + i * 19.8, locked = s.unlock > G.state.level, rank = rankOf(G.state, id);
      const col = locked ? '#6a6a70' : '#f1e6c8';
      this.add.text(20, y, `${s.name}  ${locked ? `(unlocks at level ${s.unlock})` : `Rank ${rank}/${cap}`}`, font({ fontSize: '9px', color: col }));
      this.add.text(20, y + 10, `${s.description}  ${s.mp} MP`, font({ fontSize: '7px', color: locked ? '#6a6a70' : '#c8c8d0', wordWrap: { width: 330 } }));
      const can = !locked && rank < cap && (G.state.skillPoints || 0) > 0;
      if (can) button(this, W - 60, y + 9, 84, 18, 'Rank up', () => { G.state = rankUp(G.state, id, cls, byId); save(); this.draw(); }, { size: '9px' });
    });
    button(this, W / 2, H - 14, 100, 14, 'Back', () => this.close(), { size: '10px' });
  }
  close() { this.scene.stop(); this.scene.resume(this.from); }
}
