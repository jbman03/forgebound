// Versioned game saves and portable save codes. No storage access here.
import { emptyAlloc } from './stats.js';

export const SAVE_VERSION = 1;

export class SaveError extends Error {
  constructor(reason, message) { super(message || reason); this.name = 'SaveError'; this.reason = reason; }
}

export function newGameState({ name, classId, seed, now = Date.now() }) {
  return {
    version: SAVE_VERSION, name, classId, level: 1, xp: 0, gold: 0, alloc: emptyAlloc(),
    hp: null, mp: null, // null = full
    pos: { zone: 'greenvale', x: null, y: null }, // null = zone's playerStart
    respawn: { zone: 'greenvale', x: null, y: null }, // null = zone's inn
    settings: { timedTaps: 'on' },
    rngState: seed >>> 0 || 1,
    path: { kills: {}, weapons: {}, damageTaken: 0, damageAvoided: 0 },
    createdAt: now, updatedAt: now,
  };
}

export function migrate(obj) {
  if (!obj || typeof obj !== 'object' || Array.isArray(obj) || typeof obj.version !== 'number') {
    throw new SaveError('corrupt', 'not a save');
  }
  if (obj.version > SAVE_VERSION) throw new SaveError('too_new', 'save is from a newer version');
  // future: step obj.version up to SAVE_VERSION here
  for (const k of ['name', 'classId', 'level', 'pos', 'settings', 'path']) {
    if (obj[k] == null) throw new SaveError('corrupt', `missing ${k}`);
  }
  return obj;
}

export const serialize = (state) => JSON.stringify(state);

export function deserialize(text) {
  let obj;
  try { obj = JSON.parse(text); } catch { throw new SaveError('corrupt', 'unreadable save'); }
  return migrate(obj);
}

function checksum(str) {
  let h = 0x811c9dc5;
  for (let i = 0; i < str.length; i++) { h ^= str.charCodeAt(i); h = Math.imul(h, 0x01000193) >>> 0; }
  return h.toString(16).padStart(8, '0');
}

const toB64 = (str) => {
  const bytes = new TextEncoder().encode(str);
  let bin = ''; for (const b of bytes) bin += String.fromCharCode(b);
  return btoa(bin);
};
const fromB64 = (b64) => new TextDecoder().decode(Uint8Array.from(atob(b64), (c) => c.charCodeAt(0)));

export function exportCode(state) {
  const body = toB64(serialize(state));
  return body + checksum(body);
}

export function importCode(code) {
  const c = String(code || '').trim();
  if (c.length < 9) throw new SaveError('corrupt', 'code too short');
  const body = c.slice(0, -8), sum = c.slice(-8);
  if (checksum(body) !== sum) throw new SaveError('corrupt', 'code damaged');
  let text;
  try { text = fromB64(body); } catch { throw new SaveError('corrupt', 'code damaged'); }
  return deserialize(text);
}
