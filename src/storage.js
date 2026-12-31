// Browser storage for saves. Rules stay pure; this file is the only one touching localStorage.
import { serialize, deserialize, SaveError } from '../rules/save.js';

export const SAVE_KEY = 'forgebound.save.v1'; // slot 1 keeps the original key, so older saves appear there
export const SLOTS = [1, 2, 3];
const keyOf = (slot = 1) => (slot === 1 ? SAVE_KEY : `${SAVE_KEY}.slot${slot}`);

const ls = () => { try { return window.localStorage; } catch { return null; } };

export function backupRaw(raw) {
  const s = ls(); if (!s || raw == null) return null;
  for (let i = 0; i < s.length; i++) {
    const k = s.key(i);
    if (k && k.startsWith('forgebound.save.backup.') && s.getItem(k) === raw) return k; // already backed up
  }
  const key = `forgebound.save.backup.${Date.now()}`;
  try { s.setItem(key, raw); return key; } catch { return null; }
}

// -> {state} | {error, backupKey} | null (no save)
export function loadSave(opts, slot = 1) {
  const s = ls(); if (!s) return null;
  let raw; try { raw = s.getItem(keyOf(slot)); } catch { return null; }
  if (raw == null) return null;
  try { return { state: deserialize(raw, opts) }; } catch (e) {
    const reason = e instanceof SaveError ? e.reason : 'corrupt';
    return { error: reason, backupKey: backupRaw(raw) };
  }
}

export function writeSave(state, slot = 1) {
  const s = ls(); if (!s) return false;
  state.updatedAt = Date.now();
  try { s.setItem(keyOf(slot), serialize(state)); return true; } catch { return false; }
}


// Start over: keep one backup copy of the current save, then remove it.
export function eraseSave(slot = 1) {
  const s = ls(); if (!s) return;
  try { backupRaw(s.getItem(keyOf(slot))); s.removeItem(keyOf(slot)); } catch { /* ignore */ }
}
