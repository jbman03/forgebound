// Shrinking-ring timed tap. Resolves to 'perfect' | 'good' | 'average' | 'miss'.
import { judgeTap } from '../../rules/timing.js';

const DURATION = 900, WIN_START = 600, WIN_END = 900, GRACE = 120;

export function timingRing(scene, x, y, { setting = 'on', color = 0xf2c94c, label = 'TAP!' } = {}) {
  if (setting === 'off') return Promise.resolve('average');
  return new Promise((resolve) => {
    const start = scene.time.now;
    let interrupted = false, done = false;
    const target = scene.add.circle(x, y, 10).setStrokeStyle(2, 0xffffff, 0.9).setDepth(300);
    const ring = scene.add.circle(x, y, 40).setStrokeStyle(3, color, 1).setDepth(301);
    const txt = scene.add.text(x, y + 50, label, { fontFamily: 'monospace', fontSize: '10px', color: '#fff', resolution: 4 })
      .setOrigin(0.5).setDepth(302);
    const onHide = () => { if (document.hidden) interrupted = true; };
    document.addEventListener('visibilitychange', onHide);
    const finish = (tapMs) => {
      if (done) return; done = true;
      document.removeEventListener('visibilitychange', onHide);
      scene.input.off('pointerdown', onTap);
      scene.input.keyboard?.off('keydown-SPACE', onTap);
      tick.remove();
      const grade = judgeTap({ tapMs, windowStartMs: WIN_START, windowEndMs: WIN_END, setting, interrupted });
      const word = { perfect: 'PERFECT!', good: 'GOOD', average: '', miss: 'MISS' }[grade];
      txt.setText(word);
      scene.tweens.add({ targets: [target, ring, txt], alpha: 0, duration: 250, delay: 150, onComplete: () => { target.destroy(); ring.destroy(); txt.destroy(); } });
      resolve(grade);
    };
    const onTap = () => finish(scene.time.now - start);
    // listen from the next frame so the tap that chose the action can't count as the timing tap
    scene.time.delayedCall(60, () => {
      if (done) return;
      scene.input.on('pointerdown', onTap);
      scene.input.keyboard?.on('keydown-SPACE', onTap);
    });
    const tick = scene.time.addEvent({
      delay: 16, loop: true, callback: () => {
        const t = scene.time.now - start;
        ring.setRadius(Math.max(10, 40 - (30 * t) / DURATION));
        ring.setStrokeStyle(3, t >= WIN_START && t <= WIN_END ? 0x7cff8a : color, 1);
        if (t > WIN_END + GRACE) finish(null);
      },
    });
  });
}
