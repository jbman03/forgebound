// Short sounds made in code. Each one plays only for something you can see happen; there is no background noise.
import { G } from './game.js';

let ctx = null;
export const RECIPES = {
  // [type, start Hz, end Hz, seconds, volume, delay]
  hit: [['triangle', 200, 80, 0.12, 0.5]],
  crit: [['triangle', 260, 70, 0.18, 0.6], ['square', 520, 160, 0.12, 0.12]],
  hurt: [['sine', 150, 60, 0.18, 0.6]],
  block: [['triangle', 320, 220, 0.09, 0.4], ['sine', 160, 120, 0.1, 0.3]],
  parry: [['sine', 1180, 1160, 0.3, 0.22], ['sine', 1770, 1740, 0.22, 0.12], ['triangle', 400, 300, 0.06, 0.3]],
  miss: [['sine', 420, 700, 0.09, 0.16]],
  windup: [['triangle', 90, 180, 0.55, 0.4]],
  finisher: [['triangle', 140, 420, 0.25, 0.4], ['triangle', 330, 55, 0.4, 0.6, 0.25]],
  hammer: [['sine', 880, 860, 0.25, 0.25], ['sine', 1320, 1300, 0.16, 0.12], ['triangle', 220, 120, 0.07, 0.4]],
  gather: [['triangle', 300, 420, 0.08, 0.3]],
  coin: [['sine', 880, 880, 0.06, 0.18], ['sine', 1318, 1318, 0.12, 0.18, 0.06]],
  potion: [['sine', 300, 420, 0.07, 0.25], ['sine', 380, 520, 0.07, 0.25, 0.09], ['sine', 460, 640, 0.09, 0.25, 0.18]],
  level: [['triangle', 392, 392, 0.14, 0.3], ['triangle', 494, 494, 0.14, 0.3, 0.12], ['triangle', 587, 587, 0.14, 0.3, 0.24], ['triangle', 784, 784, 0.35, 0.3, 0.36]],
  gate: [['triangle', 110, 70, 0.5, 0.5]],
};
export function voice(c, out, name, at = c.currentTime) {
  for (const [type, from, to, len, vol, delay = 0] of RECIPES[name] || []) {
    const o = c.createOscillator(), g = c.createGain(), t = at + delay;
    o.type = type; o.frequency.setValueAtTime(from, t); o.frequency.exponentialRampToValueAtTime(Math.max(20, to), t + len);
    g.gain.setValueAtTime(0.0001, t); g.gain.linearRampToValueAtTime(vol * 0.35, t + 0.006); g.gain.exponentialRampToValueAtTime(0.0001, t + len);
    o.connect(g).connect(out); o.start(t); o.stop(t + len + 0.02);
  }
}
export function play(name) {
  if (G.state?.settings.sound !== 'on') return;
  try {
    ctx ??= new (window.AudioContext || window.webkitAudioContext)();
    if (ctx.state === 'suspended') ctx.resume(); // phones allow sound only after a tap
    voice(ctx, ctx.destination, name);
  } catch { /* no sound on this device */ }
}
// A short buzz on phones that support it.
export const buzz = (ms) => { try { if (G.state?.settings.sound === 'on') navigator.vibrate?.(ms); } catch { /* ignore */ } };
