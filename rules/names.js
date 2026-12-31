// Character name rules: 1-16 characters, letters (any language), numbers and spaces.
export function cleanName(raw) {
  const value = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!value) return { ok: false, error: 'Enter a name for your hero.' };
  if ([...value].length > 16) return { ok: false, error: 'Names can be up to 16 characters.' };
  if (!/^[\p{L}\p{N} ]+$/u.test(value)) return { ok: false, error: 'Use letters, numbers and spaces only.' };
  return { ok: true, value };
}

// Random hero names. Every pairing fits the 16-letter limit and passes cleanName (see tests).
export const FIRST_NAMES = ['Aldra', 'Bram', 'Brenna', 'Cade', 'Corwyn', 'Dagna', 'Doran', 'Elsin', 'Fenn', 'Garrik', 'Hale', 'Hesta', 'Ilsa', 'Jorah', 'Kaelin', 'Lyra',
  'Maeve', 'Merrick', 'Nessa', 'Orrin', 'Perrin', 'Quill', 'Rhosyn', 'Rowan', 'Sable', 'Tamsin', 'Torvin', 'Ulric', 'Vessa', 'Wynn', 'Yara', 'Zephan'];
export const LAST_NAMES = ['Anvilson', 'Ashdown', 'Blackoak', 'Briar', 'Coldhand', 'Copper', 'Dawnward', 'Ember', 'Farrow', 'Flint', 'Greymark', 'Hammer', 'Hearth', 'Ironwood', 'Marsh',
  'Oakheart', 'Pyke', 'Ravenel', 'Slate', 'Steel', 'Stormer', 'Thorne', 'Vale', 'Wilder'];
export function randomName(previous = '', rand = Math.random) {
  const pick = (list) => list[Math.floor(rand() * list.length)];
  let name;
  do name = `${pick(FIRST_NAMES)} ${pick(LAST_NAMES)}`; while (name === previous);
  return name;
}
