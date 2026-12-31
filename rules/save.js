import { rankCap } from './skills.js';
import { TUTORIAL_STEPS } from './tutorial.js';
// Versioned game saves and portable save codes. No storage access here.
import { emptyAlloc } from './stats.js';
import { DIFFICULTY_IDS } from './difficulty.js';
import { TOWN, migrateProgress, progressProblem } from './areas.js';
import { newShelf, shelfProblem } from './shelf.js';
import { migrateStory, storyProblem } from './story.js';
import { potionsProblem } from './potions.js';
import { secondProblem } from './runes.js';
import { emptyTraining, trainingProblem } from './training.js';
import { emptyTeam, teamProblem } from './team.js';
import { emptyQuests, questsProblem, resumeStory } from './quests.js';
import { emptyCraftState, craftStateProblem } from './crafting.js';

export const SAVE_VERSION = 1;
// Story scenes in order, needed to place older saves in the story (checked against data/story.json by a test).
export const SCENE_KEYS = [{ id: 'start' }, ...['m1', 'm2', 'm3', 'c1', 'c2', 'm4', 'm5'].map((id) => ({ id, when: `done:${id}` })), { id: 'tess_joins', when: 'done:m5' }, ...['a1', 'a2', 'a3', 'a4', 'a5', 'a6'].map((id) => ({ id, when: `done:${id}` })), { id: 'runesmith', when: 'second:runesmith' }, ...[['rift1', 1], ['rift5', 5], ['rift10', 10]].map(([id, d]) => ({ id, when: `depth:${d}` }))];

export class SaveError extends Error {
  constructor(reason, message) { super(message || reason); this.name = 'SaveError'; this.reason = reason; }
}

export function newGameState({ name, classId, seed, difficulty = 'normal', now = Date.now() }) {
  return {
    version: SAVE_VERSION, name, classId, level: 1, xp: 0, gold: 0, alloc: emptyAlloc(), unspent: 0, skillPoints: 0, skillRanks: {}, tutorial: 'new', tutorialStep: 'move',
    hp: null, mp: null, // null = full
    pos: { zone: TOWN, x: null, y: null }, // null = zone's playerStart
    respawn: { zone: TOWN, x: null, y: null }, // null = zone's inn
    settings: { timedTaps: 'on', sound: 'on', speed: 1, allies: 'command' },
    rngState: seed >>> 0 || 1,
    path: { kills: {}, weapons: {}, damageTaken: 0, damageAvoided: 0, crafts: {}, gathered: 0 },
    ...emptyCraftState(), quests: emptyQuests(), difficulty, uniques: [], cleared: [], riftFound: [], riftSeed: 1, riftDepth: 1, riftAt: 1, secretSeed: 1 + ((seed >>> 0) % 1e6), secretsFound: 0, secretOpen: false, subReturn: null, scenesSeen: [], talked: {}, team: emptyTeam(), depths: {}, training: emptyTraining(), second: null, potions: { hp1: 2 }, shelf: newShelf((seed >>> 0) || 1, 1),
    createdAt: now, updatedAt: now,
  };
}

const isObj = (v) => v != null && typeof v === 'object' && !Array.isArray(v);
const isNum = (v, min = -Infinity) => typeof v === 'number' && Number.isFinite(v) && v >= min;
const isSpot = (p) => isObj(p) && typeof p.zone === 'string' && (p.x === null || isNum(p.x)) && (p.y === null || isNum(p.y));

// Every field the game reads is checked here, so a damaged save goes to the "couldn't be read" path
// instead of crashing later. `classIds` (optional) is the list of known classes.
function validate(o, classIds) {
  const bad = (why) => { throw new SaveError('corrupt', why); };
  if (!Number.isInteger(o.version) || o.version < 1) bad('version');
  if (typeof o.name !== 'string' || !o.name) bad('name');
  if (typeof o.classId !== 'string' || (classIds && !classIds.includes(o.classId))) bad('classId');
  if (!Number.isInteger(o.level) || o.level < 1) bad('level');
  if (!isNum(o.xp, 0) || !isNum(o.gold, 0)) bad('xp/gold');
  if (!isObj(o.alloc) || !['STR', 'DEX', 'INT', 'WIS', 'VIT'].every((k) => isNum(o.alloc[k], 0))) bad('alloc');
  if (!Number.isInteger(o.unspent) || o.unspent < 0) bad('unspent');
  if (!Number.isInteger(o.skillPoints) || o.skillPoints < 0 || !isObj(o.skillRanks)) bad('skills');
  if (!Object.values(o.skillRanks).every((r) => Number.isInteger(r) && r >= 1 && r <= rankCap(o.level))) bad('skillRanks');
  if (!['new', 'active', 'done'].includes(o.tutorial)) bad('tutorial');
  if (!TUTORIAL_STEPS.includes(o.tutorialStep)) bad('tutorialStep');
  if (!(o.hp === null || isNum(o.hp, 0)) || !(o.mp === null || isNum(o.mp, 0))) bad('hp/mp');
  if (!isSpot(o.pos) || !isSpot(o.respawn)) bad('pos');
  if (!isObj(o.settings) || !['on', 'off'].includes(o.settings.timedTaps) || !['on', 'off'].includes(o.settings.sound) || ![1, 2].includes(o.settings.speed) || !['command', 'auto'].includes(o.settings.allies)) bad('settings');
  if (storyProblem(o)) bad('story');
  if (!isNum(o.rngState, 0)) bad('rngState');
  const p = o.path;
  if (!isObj(p) || !isObj(p.kills) || !isObj(p.weapons) || !isNum(p.damageTaken, 0) || !isNum(p.damageAvoided, 0)
    || !isObj(p.crafts) || !isNum(p.gathered, 0)) bad('path');
  const craftBad = craftStateProblem(o); if (craftBad) bad(craftBad);
  const teamBad = teamProblem(o); if (teamBad) bad(teamBad);
  if (!isObj(o.depths) || !Object.values(o.depths).every((n) => Number.isInteger(n) && n >= 1)) bad('depths');
  if (secondProblem(o.second)) bad('second');
  if (trainingProblem(o.training)) bad('training');
  if (questsProblem(o.quests)) bad('quests');
  if (!DIFFICULTY_IDS.includes(o.difficulty)) bad('difficulty');
  if (!Array.isArray(o.uniques) || !o.uniques.every((u) => typeof u === 'string')) bad('uniques');
  if (progressProblem(o)) bad('progress');
  if (potionsProblem(o.potions)) bad('potions');
  if (shelfProblem(o.shelf)) bad('shelf');
}

export function migrate(obj, { classIds } = {}) {
  if (!isObj(obj) || typeof obj.version !== 'number') throw new SaveError('corrupt', 'not a save');
  if (obj.version > SAVE_VERSION) throw new SaveError('too_new', 'save is from a newer version');
  // future: step obj.version up to SAVE_VERSION here
  if (obj.unspent === undefined) obj.unspent = 0; // added after the first M1 build
  if (obj.skillPoints === undefined && Number.isInteger(obj.level)) obj.skillPoints = obj.level - 1; // M2
  if (obj.skillRanks === undefined) obj.skillRanks = {};
  if (obj.tutorial === undefined) obj.tutorial = 'done'; // existing players skip the new tutorial
  if (obj.tutorialStep === undefined) obj.tutorialStep = obj.tutorial === 'active' ? 'move' : 'done';
  for (const [k, v] of Object.entries(emptyCraftState())) if (obj[k] === undefined) obj[k] = v; // M3
  if (obj.quests === undefined) obj.quests = emptyQuests(); // M4
  if (obj.difficulty === undefined) obj.difficulty = 'normal';
  if (obj.uniques === undefined) obj.uniques = [];
  migrateProgress(obj);
  if (isObj(obj.equipped) && obj.equipped.offhand === undefined) obj.equipped.offhand = null;
  migrateStory(obj, SCENE_KEYS);
  if (isObj(obj.settings)) { obj.settings.sound ??= 'on'; obj.settings.speed ??= 1; obj.settings.allies ??= 'command'; }
  if (obj.team === undefined) obj.team = emptyTeam(); // World 2
  if (obj.depths === undefined) obj.depths = {};
  if (obj.second === undefined) obj.second = null;
  if (obj.training === undefined) obj.training = emptyTraining();
  resumeStory(obj.quests);
  if (obj.shelf === undefined && Number.isInteger(obj.level)) obj.shelf = newShelf(1 + ((obj.rngState || 0) % 1e6), Math.max(1, obj.level));
  if (obj.potions === undefined) obj.potions = { hp1: 2 };
  if (isObj(obj.professions) && obj.professions.alchemy === undefined) obj.professions.alchemy = 0;
  if (isObj(obj.path) && obj.path.crafts === undefined) obj.path.crafts = {};
  if (isObj(obj.path) && obj.path.gathered === undefined) obj.path.gathered = 0;
  validate(obj, classIds);
  return obj;
}

export const serialize = (state) => JSON.stringify(state);

export function deserialize(text, opts) {
  let obj;
  try { obj = JSON.parse(text); } catch { throw new SaveError('corrupt', 'unreadable save'); }
  return migrate(obj, opts);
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

export function importCode(code, opts) {
  const c = String(code || '').trim();
  if (c.length < 9) throw new SaveError('corrupt', 'code too short');
  const body = c.slice(0, -8), sum = c.slice(-8);
  if (checksum(body) !== sum) throw new SaveError('corrupt', 'code damaged');
  let text;
  try { text = fromB64(body); } catch { throw new SaveError('corrupt', 'code damaged'); }
  return deserialize(text, opts);
}
