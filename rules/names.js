// Character name rules: 1-16 characters, letters (any language), numbers and spaces.
export function cleanName(raw) {
  const value = String(raw ?? '').trim().replace(/\s+/g, ' ');
  if (!value) return { ok: false, error: 'Enter a name for your hero.' };
  if ([...value].length > 16) return { ok: false, error: 'Names can be up to 16 characters.' };
  if (!/^[\p{L}\p{N} ]+$/u.test(value)) return { ok: false, error: 'Use letters, numbers and spaces only.' };
  return { ok: true, value };
}
