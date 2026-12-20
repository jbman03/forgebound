import { test } from 'node:test';
import assert from 'node:assert/strict';
import { TUTORIAL_STEPS, nextStep, TUTORIAL_TEXT } from '../rules/tutorial.js';

test('each event advances only its own step', () => {
  assert.equal(nextStep('move', 'moved'), 'find_rat');
  assert.equal(nextStep('move', 'battle_won'), 'move');
  assert.equal(nextStep('find_rat', 'near_monster'), 'first_strike');
  assert.equal(nextStep('first_strike', 'battle_start:player'), 'timing');
  assert.equal(nextStep('first_strike', 'battle_start:enemy'), 'first_strike');
  assert.equal(nextStep('timing', 'timing_used'), 'win');
  assert.equal(nextStep('win', 'battle_won'), 'rest');
  assert.equal(nextStep('rest', 'rested'), 'skills');
  assert.equal(nextStep('skills', 'skills_opened'), 'done');
});
test('skip jumps to done from anywhere; done never changes', () => {
  for (const s of TUTORIAL_STEPS) assert.equal(nextStep(s, 'skip'), 'done');
  assert.equal(nextStep('done', 'moved'), 'done');
});
test('a missed first strike still lets the tutorial continue after the battle', () => {
  assert.equal(nextStep('first_strike', 'battle_won'), 'rest');
  assert.equal(nextStep('timing', 'battle_won'), 'rest');
});
test('every step but done has instruction text', () => {
  for (const s of TUTORIAL_STEPS.filter((x) => x !== 'done')) assert.ok(TUTORIAL_TEXT[s].length > 10, s);
});
