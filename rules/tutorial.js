// Tutorial: a short guided first walk. One step at a time; any step can be skipped.
export const TUTORIAL_STEPS = ['move', 'find_rat', 'first_strike', 'timing', 'win', 'rest', 'skills', 'done'];

const ADVANCE = {
  move: { moved: 'find_rat' },
  find_rat: { near_monster: 'first_strike' },
  first_strike: { 'battle_start:player': 'timing', battle_won: 'rest' },
  timing: { timing_used: 'win', battle_won: 'rest' },
  win: { battle_won: 'rest' },
  rest: { rested: 'skills' },
  skills: { skills_opened: 'done' },
};

export function nextStep(step, event) {
  if (step === 'done') return 'done';
  if (event === 'skip') return 'done';
  return ADVANCE[step]?.[event] || step;
}

export const TUTORIAL_TEXT = {
  move: 'Walk around: WASD/arrow keys, or drag on the left side of the screen.',
  find_rat: 'Leave the village and head north-east or south-east. Field Rats roam the fields there.',
  first_strike: 'Face a monster and press HIT (or Space) before it touches you for a first strike.',
  timing: 'Attack or use a skill, then tap while the marker is in the green. Gold never misses.',
  win: 'Finish the fight. Turn on AUTO any time to let your hero fight for you.',
  rest: 'Walk back to the village inn: the door next to the sign, top-left of the village. Step on it to rest.',
  skills: 'Open MENU, then Skills, to see your skills and spend skill points.',
};
