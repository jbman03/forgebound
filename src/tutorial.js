// Tutorial progress lives in the save. Screens report events; the World overlay listens.
import { G, save } from './game.js';
import { nextStep } from '../rules/tutorial.js';

export function tutorialEvent(event) {
  if (!G.state || G.state.tutorial !== 'active') return;
  const step = G.state.tutorialStep || 'move';
  const next = nextStep(step, event);
  if (next === step) return;
  G.state.tutorialStep = next;
  if (next === 'done') G.state.tutorial = 'done';
  save();
  G.bus.emit('tutorial', next);
}

export function startTutorial() {
  G.state.tutorial = 'active'; G.state.tutorialStep = 'move';
  G.state.pos = { zone: 'greenvale', x: null, y: null };
  G.tutorialReset = true; // World's shutdown autosave must not write the old spot back
  save();
}
