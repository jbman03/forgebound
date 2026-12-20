// A thumb-sized text button.
import { font } from '../game.js';

export function button(scene, x, y, w, h, label, onClick, { enabled = true, size = '11px' } = {}) {
  const bg = scene.add.rectangle(x, y, w, h, enabled ? 0x2a2f45 : 0x1a1d29).setStrokeStyle(1, 0xd8b45a, enabled ? 0.8 : 0.3);
  const t = scene.add.text(x, y, label, font({ fontSize: size, color: enabled ? '#f1e6c8' : '#6a6a70' })).setOrigin(0.5);
  if (enabled) {
    bg.setInteractive({ useHandCursor: true });
    bg.on('pointerover', () => bg.setFillStyle(0x3a4160));
    bg.on('pointerout', () => bg.setFillStyle(0x2a2f45));
    bg.on('pointerdown', (p) => { p.event?.stopPropagation?.(); onClick(); });
  }
  return { bg, t, setLabel: (s) => t.setText(s) };
}
