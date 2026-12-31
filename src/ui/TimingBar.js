// Timed tap as a bar: a marker slides left to right; tap while it is in the green zone.
// The gold strip in the middle of the green zone is a perfect hit. Resolves to a grade.
import { judgeTap } from '../../rules/timing.js';

const IGNORE_MS = 350;
export const BAR = { durationMs: 1100, windowStartMs: 650, windowEndMs: 950, perfectMs: 80 };

export function timingBar(scene, { setting = 'on', label = 'Tap in the GREEN', color = 0xf2c94c, parryMs = 0, pace = 1 } = {}) {
  if (setting === 'off') return Promise.resolve('average');
  const { durationMs: D, windowStartMs: WS, windowEndMs: WE, perfectMs: PM } = BAR;
  const W = 240, H = 16, x0 = 240 - W / 2, y = 180;
  const xAt = (ms) => x0 + (W * ms) / D;
  return new Promise((resolve) => {
    const objs = [];
    const add = (o) => { o.setDepth(300); objs.push(o); return o; };
    add(scene.add.rectangle(240, y - 2, W + 12, H + 34, 0x05060a, 0.85).setStrokeStyle(1, color, 0.9));
    add(scene.add.text(240, y - 18, label, { fontFamily: 'monospace', fontSize: '9px', color: '#ffffff', resolution: 3 }).setOrigin(0.5));
    add(scene.add.rectangle(x0, y, W, H, 0x2a2f45).setOrigin(0, 0.5));
    add(scene.add.rectangle(xAt(WS), y, xAt(WE) - xAt(WS), H, 0x3fbf5a).setOrigin(0, 0.5));
    const mid = (WS + WE) / 2;
    add(scene.add.rectangle(xAt(mid - PM), y, xAt(mid + PM) - xAt(mid - PM), H, 0xf2c94c).setOrigin(0, 0.5));
    if (parryMs) add(scene.add.rectangle(xAt(mid - parryMs), y, xAt(mid + parryMs) - xAt(mid - parryMs), H, 0xffffff).setOrigin(0, 0.5)); // parry line
    const marker = add(scene.add.rectangle(x0, y, 3, H + 8, 0xffffff).setStrokeStyle(1, 0x10131c));
    const result = add(scene.add.text(240, y + 15, '', { fontFamily: 'monospace', fontSize: '10px', color: '#ffffff', resolution: 3 }).setOrigin(0.5));

    const start = scene.time.now, clock = () => (scene.time.now - start) * pace; // pace 1.2 = the marker moves 20% faster
    let interrupted = false, done = false;
    const onHide = () => { if (document.hidden) interrupted = true; };
    document.addEventListener('visibilitychange', onHide);
    const finish = (tapMs) => {
      if (done) return; done = true;
      document.removeEventListener('visibilitychange', onHide);
      scene.input.off('pointerdown', onTap); scene.input.keyboard?.off('keydown-SPACE', onTap);
      tick.remove();
      const grade = judgeTap({ tapMs, windowStartMs: WS, windowEndMs: WE, perfectMs: PM, parryMs, setting, interrupted });
      result.setText({ parry: 'PARRY!', perfect: 'PERFECT!', good: 'GOOD!', average: '', miss: 'NO BONUS' }[grade])
        .setColor({ parry: '#9ad0ff', perfect: '#f2c94c', good: '#7cff8a', average: '#ffffff', miss: '#ff7a6a' }[grade]);
      scene.tweens.add({ targets: objs, alpha: 0, duration: 250, delay: 350, onComplete: () => objs.forEach((o) => o.destroy()) });
      resolve(grade);
    };
    // Leftover taps right as the bar appears are ignored; the marker is nowhere near the green yet.
    const onTap = () => { const t = clock(); if (t > IGNORE_MS) finish(t); };
    // listen from the next frame so the tap that chose the action can't count as the timing tap
    scene.time.delayedCall(60, () => { if (!done) { scene.input.on('pointerdown', onTap); scene.input.keyboard?.on('keydown-SPACE', onTap); } });
    const tick = scene.time.addEvent({
      delay: 16, loop: true, callback: () => {
        const t = clock();
        marker.x = xAt(Math.min(t, D));
        if (t > D) finish(null);
      },
    });
  });
}
