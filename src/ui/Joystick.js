// Touch joystick (left half of the screen) + an action button. Fixed to the camera.
import { VIEW, ZOOM } from '../view.js';
export class TouchControls {
  constructor(scene, { onAction }) {
    this.scene = scene; this.vec = { x: 0, y: 0 }; this.pointerId = null;
    const { width, height } = VIEW;
    this.base = scene.add.circle(60, height - 60, 28, 0xffffff, 0.12).setScrollFactor(0).setDepth(100).setVisible(false);
    this.knob = scene.add.circle(60, height - 60, 12, 0xffffff, 0.3).setScrollFactor(0).setDepth(101).setVisible(false);
    this.btn = scene.add.circle(width - 44, height - 50, 22, 0xd8b45a, 0.35).setScrollFactor(0).setDepth(100).setVisible(false)
      .setInteractive();
    this.btnLabel = scene.add.text(width - 44, height - 50, 'HIT', { fontFamily: 'monospace', fontSize: '10px', color: '#fff', resolution: 3 })
      .setOrigin(0.5).setScrollFactor(0).setDepth(101).setVisible(false);
    this.btn.on('pointerdown', (p) => { p.event?.stopPropagation?.(); onAction(); });
    scene.input.addPointer(2);
    const down = (p) => {
      if (p.wasTouch) this.show(true);
      if (!p.wasTouch || this.pointerId !== null || p.x / ZOOM > width / 2) return;
      this.pointerId = p.id; this.base.setPosition(p.x / ZOOM, p.y / ZOOM); this.knob.setPosition(p.x / ZOOM, p.y / ZOOM);
    };
    const move = (p) => {
      if (p.id !== this.pointerId) return;
      const dx = p.x / ZOOM - this.base.x, dy = p.y / ZOOM - this.base.y, d = Math.hypot(dx, dy), max = 24;
      const k = d > max ? max / d : 1;
      this.knob.setPosition(this.base.x + dx * k, this.base.y + dy * k);
      this.vec = d < 4 ? { x: 0, y: 0 } : { x: dx / Math.max(d, max), y: dy / Math.max(d, max) };
    };
    const end = (p) => { if (p.id !== this.pointerId) return; this.pointerId = null; this.vec = { x: 0, y: 0 }; this.knob.setPosition(this.base.x, this.base.y); };
    scene.input.on('pointerdown', down); scene.input.on('pointermove', move);
    scene.input.on('pointerup', end); scene.input.on('pointerupoutside', end);
    this.destroy = () => {
      scene.input.off('pointerdown', down); scene.input.off('pointermove', move);
      scene.input.off('pointerup', end); scene.input.off('pointerupoutside', end);
    };
    if (scene.sys.game.device.input.touch) this.show(true);
  }
  show(v) { [this.base, this.knob, this.btn, this.btnLabel].forEach((o) => o.setVisible(v)); }
}
