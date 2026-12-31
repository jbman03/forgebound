// Turn-based battle screen: side view, commands, timed taps, auto-battle, results.
import { G, classOf, playerStats, playerHp, frame, save, font, GRADE_COLOR, team, homeTown } from '../game.js';
import { deriveStats } from '../../rules/stats.js';
import { createRng } from '../../rules/rng.js';
import { createBattle, currentActor, performAction, chooseEnemyAction, chooseAutoAction, battleResult, startTurn } from '../../rules/combat.js';
import { allyFighter, scaleGuardian } from '../../rules/team.js';
import { unlockedSkills, rankOf } from '../../rules/skills.js';
import { attackMult, blockFraction, attackEdge, blockEdge, PARRY_MS } from '../../rules/timing.js';
import { xpFromKill, teamShare, defeatPenalty } from '../../rules/rewards.js';
import { waveEnemies, clearWave, ARENA_REST, ARENA_MAX } from '../../rules/training.js';
import { paced } from '../../rules/depths.js';
import { runeEffects, secondSkills, secondRank, becomeRunesmith, trialLevel, gainSecond, SECOND_XP } from '../../rules/runes.js';
import { button } from '../ui/button.js';
import { ROLES } from '../../rules/squads.js';
import { applyXp, LEVEL_CAP, xpToNext } from '../../rules/leveling.js';
import { questKills } from '../../rules/quests.js';
import { restock } from '../../rules/shelf.js';
import { clearDepth } from '../../rules/depths.js';
import { openChest, secretLoot, finishSecret, areaOf } from '../../rules/areas.js';
import { potionCount, spendPotion } from '../../rules/potions.js';
import { addMomentum, MOMENTUM_MAX, FINISHER_MULT } from '../../rules/momentum.js';
import { play, buzz } from '../sound.js';
import { diffOf, scaleEnemy, claimUnique } from '../../rules/difficulty.js';
import { gearEffects, gearTotals, blockBonus, rollLoot, addMaterials, QUALITIES } from '../../rules/crafting.js';
import { timingBar } from '../ui/TimingBar.js';
import { tutorialEvent } from '../tutorial.js';
import { recordPath } from '../../rules/path.js';

const W = 480, H = 270, SCALE = 3;
const STATUS_TAG = { poison: 'PSN', burn: 'BRN', bleed: 'BLD', stun: 'STN', slow: 'SLW', shield: 'SHD', regen: 'RGN', might: 'MGT' };
const STATUS_NAME = { poison: 'poisoned', burn: 'burning', bleed: 'bleeding', stun: 'stunned', slow: 'slowed', shield: 'shielded', regen: 'regenerating', might: 'filled with strength' };
const WEAPON = { warrior: 'sword', ranger: 'bow', mage: 'staff', cleric: 'mace', rogue: 'dagger', warden: 'spear' };

export class BattleScene extends Phaser.Scene {
  constructor() { super('Battle'); }

  // special: a fight that is not part of the world. { kind: 'dummy' }, { kind: 'arena', wave, hp, mp, auto } or { kind: 'trial' }.
  // Nothing in it touches your HP, gold or XP, except what the arena pays for a new best.
  init(data) {
    this.theme = data.theme; this.opener = data.opener || null; this.special = data.special || null; this.tally = { last: 0, best: 0, total: 0, turns: 0 };
    this.enemyDefs = this.special ? this.specialEnemies() : data.enemies;
  }
  specialEnemies() {
    const byId = Object.fromEntries(G.data.monsters.map((m) => [m.id, m]));
    if (this.special.kind === 'arena') return waveEnemies(G.state, this.special.wave, byId, team().length);
    if (this.special.kind === 'trial') return [paced(byId.unfinished, trialLevel(G.state.level))];
    const like = paced(byId[G.state.level >= 15 ? 'order_hood' : 'bandit_scout'], G.state.level); // as sturdy as an ordinary enemy at your level
    return [{ ...like, id: 'dummy', name: 'Dummy', boss: true, family: 'dummy', skills: [], sprite: 'mon_dummy', dummy: true }];
  }

  create() {
    this.rng = createRng((G.state.rngState ^ Math.floor(this.time.now)) >>> 0);
    this.auto = !!this.special?.auto; this.ended = false;
    this.busy = true; // nobody can act until the first turn is handed out
    this.time.timeScale = this.tweens.timeScale = G.state.settings.speed === 2 ? 1.9 : 1;
    this.momentum = 0;
    this.pending = null; this.resolving = false; this.openedAt = 0;
    this.drawBackdrop();

    const cls = classOf(), stats = playerStats(), h = this.special ? { hp: Math.round(stats.maxHp * (this.special.hp ?? 1)), mp: Math.round(stats.maxMp * (this.special.mp ?? 1)) } : playerHp();
    const allies = this.allies = this.special?.kind === 'trial' ? [] : team(), size = 1 + allies.length;
    const counts = {};
    const enemies = this.enemyDefs.map((def, i) => {
      counts[def.id] = (counts[def.id] || 0) + 1;
      const base = scaleEnemy(deriveStats(def, def.level), diffOf(G.state)), st = def.dummy ? { ...base, maxHp: 30 * Math.max(stats.atk, stats.matk) } : def.boss ? scaleGuardian(base, size) : base;
      return { id: `e${i}`, name: def.name, side: 'enemy', boss: !!def.boss, role: def.role, leader: !!def.leader, level: def.level, stats: st, hp: st.maxHp, mp: st.maxMp, skills: def.skills || [], def };
    });
    for (const e of enemies) if (counts[e.def.id] > 1) e.name += ' ' + 'ABC'[enemies.filter((x) => x.def.id === e.def.id).indexOf(e)];
    this.skillsById = Object.fromEntries(G.data.skills.map((x) => [x.id, x]));
    const known = unlockedSkills(cls, G.state.level, this.skillsById).map((x) => x.id), extra = secondSkills(G.state); // the second class adds its own
    const player = { id: 'hero', name: G.state.name, side: 'player', level: G.state.level, stats, hp: h.hp, mp: h.mp, skills: [...known, ...extra], effects: gearEffects(G.state, G.data.recipesById), runes: runeEffects(G.state), finisher: cls.finisher };
    if (player.effects.includes('kindled')) this.momentum = MOMENTUM_MAX / 2;
    this.battle = createBattle({ players: [player, ...allies.map((a) => allyFighter(G.state, a, G.data.recipesById, this.skillsById))], enemies, opener: this.opener, rng: this.rng, skills: G.data.skills, ranks: { ...(G.state.skillRanks || {}), ...Object.fromEntries(extra.map((id) => [id, secondRank(G.state)])) } });

    // sprites
    this.views = {};
    const ex = [130, 80, 175], ey = [140, 110, 110];
    enemies.forEach((e, i) => {
      const s = this.add.sprite(ex[i], ey[i] + (enemies.length === 1 ? 10 : 0), 'sprites', frame(e.def.sprite)).setScale(e.boss ? SCALE * 1.5 : SCALE).setDepth(e.boss ? 1 : 0).setInteractive({ useHandCursor: true });
      s.on('pointerdown', () => this.setTarget(e.id));
      if (e.def.elite) s.setTint(e.def.eliteColor);
      this.views[e.id] = { sprite: s, ...this.makeBar(s.x, s.y - (e.boss ? 46 : 34), e.name) };
      const job = [e.leader && 'LEADER', !e.boss && size + enemies.length > 2 && ROLES[e.role]].filter(Boolean).join(' '); // who does what, so you can choose who to hit first
      if (job) this.views[e.id].job = this.add.text(s.x, s.y - 53, job, font({ fontSize: '7px', color: e.leader ? '#ffb35c' : '#9ad0ff', stroke: '#10131c', strokeThickness: 2 })).setOrigin(0.5).setDepth(5);
    });
    allies.forEach((a, i) => {
      const x = 414, y = i ? 172 : 104;
      this.views[a.id] = { sprite: this.add.sprite(x, y, 'sprites', frame(a.sprite)).setScale(2.6).setFlipX(true).setDepth(i ? 2 : 0), ...this.makeBar(x, y - 30, a.name, true) };
    });
    this.turnMark = this.add.triangle(0, 0, 0, 0, 8, 0, 4, 6, 0x7cff8a).setDepth(50).setVisible(false);
    const hx = allies.length ? 326 : 360; // make room when you are not alone
    const ps = this.add.sprite(hx, 140, 'sprites', frame(`hero_${cls.id}_side0`)).setScale(SCALE).setFlipX(true);
    const worn = G.data.recipesById[G.state.items.find((i) => i.id === G.state.equipped.weapon)?.recipe];
    const wornItem = G.state.items.find((i) => i.id === G.state.equipped.weapon);
    if (worn && wornItem.grade >= 3) { // evolved weapons glow
      const glow = this.add.circle(hx - 29, 144, 15, Phaser.Display.Color.HexStringToColor(GRADE_COLOR[wornItem.grade]).color, 0.35);
      this.tweens.add({ targets: glow, scale: 1.25, alpha: 0.15, duration: 800, yoyo: true, repeat: -1 });
    }
    if (worn) this.add.sprite(hx - 29, 146, 'sprites', frame(`icon_${worn.icon}`)).setScale(2).setAngle(-35); // the weapon you forged
    const off = G.data.recipesById[G.state.items.find((i) => i.id === G.state.equipped.offhand)?.recipe];
    if (off) this.add.sprite(hx + 24, 154, 'sprites', frame(`icon_${off.icon}`)).setScale(2).setDepth(1);
    this.guard = blockBonus(gearTotals(G.state, G.data.recipesById));
    this.views.hero = { sprite: ps, ...this.makeBar(hx, 106, G.state.name, true) };
    this.targetMark = this.add.triangle(0, 0, 0, 0, 8, 0, 4, 6, 0xf2c94c).setDepth(50);
    this.setTarget(enemies[0].id);

    this.log = this.add.text(W / 2, 14, '', font({ fontSize: '10px', align: 'center', backgroundColor: '#00000088', padding: { x: 6, y: 3 }, wordWrap: { width: 310 } })).setOrigin(0.5, 0);
    this.buildMenu();
    this.refresh();

    if (this.special?.kind === 'dummy') this.tallyText = this.add.text(W / 2, 40, '', font({ fontSize: '9px', align: 'center', color: '#ffe9a8', stroke: '#10131c', strokeThickness: 3, lineSpacing: 2 })).setOrigin(0.5, 0);
    const intro = this.special?.kind === 'arena' ? `Wave ${this.special.wave}!` : this.special?.kind === 'trial' ? 'The Unfinished turns to look at you.' : this.special ? 'Hit it as hard as you like.' : this.opener === 'player' ? 'First strike! You move first.' : this.opener === 'enemy' ? 'Ambushed! They move first.' : 'A battle begins.';
    this.say(intro);
    this.queueStep(700);
  }

  drawBackdrop() {
    const g = this.add.graphics();
    if (this.theme === 'rift') {
      g.fillGradientStyle(0x0c0a18, 0x0c0a18, 0x2a2350, 0x2a2350, 1).fillRect(0, 0, W, 120);
      g.fillStyle(0x2b2844).fillRect(0, 120, W, 80); g.fillStyle(0x3a3560); for (let i = 0; i < 40; i++) g.fillRect((i * 53) % W, 125 + ((i * 29) % 70), 4, 2);
      g.fillStyle(0x7af0c8, 0.5); for (let i = 0; i < 26; i++) g.fillRect((i * 83) % W, (i * 41) % 112, 2, 2);
      g.fillStyle(0x10131c, 1).fillRect(0, 198, W, 72); g.lineStyle(1, 0xd8b45a, 0.6).lineBetween(0, 198, W, 198);
      return;
    }
    if (this.theme === 'ash') {
      g.fillGradientStyle(0x3a2230, 0x3a2230, 0xd8683a, 0xd8683a, 1).fillRect(0, 0, W, 120);
      g.fillStyle(0x4a4248).fillRect(0, 120, W, 80); g.fillStyle(0x5c5258); for (let i = 0; i < 40; i++) g.fillRect((i * 53) % W, 125 + ((i * 29) % 70), 4, 2);
      g.fillStyle(0x241a22); for (let x = 0; x < W; x += 22) g.fillTriangle(x, 122, x + 11, 82 + ((x * 7) % 18), x + 22, 122);
      g.fillStyle(0xffa53c, 0.8); for (let i = 0; i < 22; i++) g.fillRect((i * 97) % W, 120 + ((i * 37) % 74), 2, 2);
      g.fillStyle(0x10131c, 1).fillRect(0, 198, W, 72); g.lineStyle(1, 0xd8b45a, 0.6).lineBetween(0, 198, W, 198);
      return;
    }
    g.fillGradientStyle(0x6fa8dc, 0x6fa8dc, 0xbcd9f0, 0xbcd9f0, 1).fillRect(0, 0, W, 120);
    g.fillStyle(0x4e8a34).fillRect(0, 120, W, 80);
    g.fillStyle(0x3f7a2a);
    for (let i = 0; i < 40; i++) g.fillRect((i * 53) % W, 125 + ((i * 29) % 70), 3, 2);
    g.fillStyle(0x2e6b2a); for (let x = 0; x < W; x += 24) g.fillCircle(x + 12, 118, 14);
    g.fillStyle(0x10131c, 1).fillRect(0, 198, W, 72);
    g.lineStyle(1, 0xd8b45a, 0.6).lineBetween(0, 198, W, 198);
  }

  makeBar(x, y, name, isPlayer = false) {
    const label = this.add.text(x, y - 10, name, font({ fontSize: '9px' })).setOrigin(0.5);
    const track = this.add.rectangle(x - 22, y, 44, 4, 0x3a0d0d).setOrigin(0, 0.5);
    const hp = this.add.rectangle(x - 22, y, 44, 4, 0xd84a3a).setOrigin(0, 0.5);
    let mp = null;
    if (isPlayer) { this.add.rectangle(x - 22, y + 5, 44, 3, 0x0d1a3a).setOrigin(0, 0.5); mp = this.add.rectangle(x - 22, y + 5, 44, 3, 0x4a8ce6).setOrigin(0, 0.5); }
    const num = isPlayer ? this.add.text(x + 26, y + 1, '', font({ fontSize: '8px' })).setOrigin(0, 0.5) : null;
    const tags = this.add.text(x, y + (isPlayer ? 9 : 5), '', font({ fontSize: '7px', color: '#f2c94c', backgroundColor: '#10131ccc', padding: { x: 2, y: 0 } })).setOrigin(0.5, 0).setDepth(5);
    return { label, hp, mp, num, track, tags };
  }

  buildMenu() {
    this.menu = this.add.container(0, 0);
    const mk = (i, text, fn) => {
      const x = 10 + i * 93, y = 212;
      const bg = this.add.rectangle(x, y, 88, 44, 0x2a2f45).setOrigin(0).setStrokeStyle(1, 0xd8b45a, 0.7).setInteractive({ useHandCursor: true });
      const t = this.add.text(x + 44, y + 22, text, font({ fontSize: '12px' })).setOrigin(0.5);
      bg.on('pointerdown', () => { if (this.canAct()) fn(); });
      bg.on('pointerover', () => bg.setFillStyle(0x3a4160)); bg.on('pointerout', () => bg.setFillStyle(0x2a2f45));
      this.menu.add([bg, t]);
      return { bg, t };
    };
    this.cmd = {
      attack: mk(0, 'Attack', () => this.playerAct({ type: 'attack' })),
      skills: mk(1, 'Skills', () => this.openSkills()),
      items: mk(2, 'Items', () => this.openItems()),
      defend: mk(3, 'Defend', () => this.playerAct({ type: 'defend' })),
      flee: mk(4, this.special ? 'Stop' : 'Flee', () => this.leaveFight()),
    };
    // momentum: fill it with good taps, then spend it all on one finisher
    this.moBack = this.add.rectangle(10, 188, 120, 9, 0x10131c, 0.8).setOrigin(0, 0.5).setStrokeStyle(1, 0xd8b45a, 0.6).setDepth(6);
    this.moBar = this.add.rectangle(11, 188, 0, 7, 0xf2c94c).setOrigin(0, 0.5).setDepth(6);
    this.moBar.width = 118 * (this.momentum / MOMENTUM_MAX);
    this.moText = this.add.text(12, 178, 'Momentum', font({ fontSize: '7px', stroke: '#10131c', strokeThickness: 2 })).setOrigin(0, 0.5).setDepth(6);
    this.finBg = this.add.rectangle(200, 186, 128, 20, 0x5a3a12).setStrokeStyle(2, 0xf2c94c).setDepth(7).setVisible(false).setInteractive({ useHandCursor: true });
    this.finText = this.add.text(200, 186, `${classOf().finisher}!`, font({ fontSize: '10px', color: '#ffe9a8' })).setOrigin(0.5).setDepth(7).setVisible(false);
    this.finBg.on('pointerdown', () => this.useFinisher()); this.input.keyboard.on('keydown-F', () => this.useFinisher());
    this.skillMenu = this.add.container(0, 0).setVisible(false);
    const autoBg = this.add.rectangle(W - 8, 8, 58, 18, 0x2a2f45).setOrigin(1, 0).setStrokeStyle(1, 0xd8b45a, 0.7).setInteractive({ useHandCursor: true });
    this.autoTxt = this.add.text(W - 37, 17, `AUTO: ${this.auto ? 'ON' : 'OFF'}`, font({ fontSize: '8px' })).setOrigin(0.5);
    autoBg.on('pointerdown', (p) => { p.event?.stopPropagation?.(); this.auto = !this.auto; this.autoTxt.setText(`AUTO: ${this.auto ? 'ON' : 'OFF'}`); if (this.auto && !this.busy && !this.resolving) { this.showMain(); this.step(); } });
    this.input.keyboard.on('keydown-ONE', () => this.canAct() && this.playerAct({ type: 'attack' }));
    this.input.keyboard.on('keydown-TWO', () => this.canAct() && this.openSkills());
    this.input.keyboard.on('keydown-THREE', () => this.canAct() && this.openItems());
    this.input.keyboard.on('keydown-FOUR', () => this.canAct() && this.playerAct({ type: 'defend' }));
    this.input.keyboard.on('keydown-FIVE', () => this.canAct() && this.leaveFight());
  }

  leaveFight() { if (this.special) this.finish(true); else this.playerAct({ type: 'flee' }); }

  // Whose turn it is on your side (the hero when nobody else).
  me() { const a = currentActor(this.battle); return a?.side === 'player' ? a : this.c('hero'); }
  mine(id) { return this.c(id).side === 'player'; }

  eliteTint(def) { return def.eliteColor; }

  gain(grade) {
    if (this.auto) return;
    this.momentum = addMomentum(this.momentum, grade);
    this.moBar.width = 118 * (this.momentum / MOMENTUM_MAX);
  }

  useFinisher() {
    if (this.momentum < MOMENTUM_MAX || !this.canAct()) return;
    this.showMain();
    this.playerAct({ type: 'finisher', mult: FINISHER_MULT });
    this.momentum = 0; this.moBar.width = 0;
  }

  openSkills(page = 0) {
    const hero = this.me(), mates = this.battle.combatants.filter((c) => c.side === 'player' && c.hp > 0);
    this.skillMenu.removeAll(true);
    const list = hero.skills.map((id) => this.skillsById[id]).filter(Boolean);
    const stars = (id) => { const r = hero.ranks ? hero.ranks[id] : this.battle.ranks[id] || rankOf(G.state, id); return r > 5 ? `R${r}` : '*'.repeat(r); };
    const paged = list.length > 9, shown = paged ? list.slice(page * 8, page * 8 + 8) : list; // more than one screen of skills
    const entries = [...shown.map((sk) => ({ text: `${sk.name}\n${stars(sk.id)}  ${sk.mp} MP`, ok: hero.mp >= sk.mp && !(sk.kind === 'heal' && mates.every((m) => m.hp >= m.stats.maxHp)), fn: () => this.playerAct({ type: 'skill', skillId: sk.id }) })),
      ...(paged ? [{ text: page ? 'Earlier skills' : 'More skills', ok: true, stay: true, fn: () => this.openSkills(page ? 0 : 1) }] : []),
      { text: 'Back', ok: true, fn: () => this.showMain() }];
    entries.forEach((e, i) => {
      const x = 5 + (i % 5) * 94, y = 203 + Math.floor(i / 5) * 33;
      const bg = this.add.rectangle(x, y, 91, 30, e.ok ? 0x2a2f45 : 0x1a1d29).setOrigin(0).setStrokeStyle(1, 0xd8b45a, 0.7).setInteractive({ useHandCursor: true });
      const t = this.add.text(x + 45, y + 15, e.text, font({ fontSize: '7px', align: 'center', color: e.ok ? '#f1e6c8' : '#6a6a70' })).setOrigin(0.5); if (t.width > 87) t.setScale(87 / t.width);
      bg.on('pointerdown', () => { if (e.ok && !this.busy) { if (!e.stay) this.showMain(); e.fn(); } });
      this.skillMenu.add([bg, t]);
    });
    this.menu.setVisible(false); this.skillMenu.setVisible(true);
  }

  // Using an item takes your turn. AUTO never spends your potions.
  openItems() {
    if (this.special) { this.say('Save your potions for real fights.'); return; }
    const hero = this.me(), mates = this.battle.combatants.filter((c) => c.side === 'player' && c.hp > 0), boss = this.battle.combatants.some((c) => c.boss);
    this.skillMenu.removeAll(true);
    const useful = (p) => (p.hp ? mates.some((m) => m.hp < m.stats.maxHp) : p.mp ? mates.some((m) => m.mp < m.stats.maxMp) : p.cure ? ['poison', 'burn', 'bleed', 'slow'].some((s) => mates.some((m) => m.statuses[s])) : p.smoke ? !boss : !hero.statuses[p.status.id]);
    const list = G.data.potions.filter((p) => potionCount(G.state, p.id) > 0);
    const entries = [...list.map((p) => ({ p, text: `${p.name}\nx${potionCount(G.state, p.id)}`, ok: useful(p), fn: () => this.playerAct({ type: 'item', potion: p }) })), { text: 'Back', ok: true, fn: () => this.showMain() }];
    if (!list.length) this.say('No items. Buy or brew potions at the APOTHECARY in town.');
    entries.forEach((e, i) => {
      const x = 5 + (i % 5) * 94, y = 203 + Math.floor(i / 5) * 33;
      const bg = this.add.rectangle(x, y, 91, 30, e.ok ? 0x2a2f45 : 0x1a1d29).setOrigin(0).setStrokeStyle(1, 0xd8b45a, 0.7).setInteractive({ useHandCursor: true });
      const t = this.add.text(x + (e.p ? 54 : 45), y + 15, e.text, font({ fontSize: '7px', align: 'center', color: e.ok ? '#f1e6c8' : '#6a6a70', wordWrap: { width: 72 } })).setOrigin(0.5);
      bg.on('pointerdown', () => { if (e.ok && !this.busy) { this.showMain(); e.fn(); } });
      this.skillMenu.add([bg, t]);
      if (e.p) this.skillMenu.add(this.add.sprite(x + 10, y + 15, 'sprites', frame(`icon_${e.p.icon}`)).setAlpha(e.ok ? 1 : 0.4));
    });
    this.menu.setVisible(false); this.skillMenu.setVisible(true);
  }

  showMain() { this.skillMenu.setVisible(false); this.menu.setVisible(true); }

  c(id) { return this.battle.combatants.find((x) => x.id === id); }

  setTarget(id) {
    if (!this.c(id) || this.c(id).hp <= 0) return;
    this.target = id;
    const s = this.views[id].sprite;
    this.targetMark.setPosition(s.x, s.y - (this.c(id).boss ? 64 : this.views[id].job ? 62 : 52));
  }

  say(t) { this.log.setText(t); }

  refresh() {
    for (const cb of this.battle.combatants) {
      const v = this.views[cb.id];
      v.hp.width = 44 * (cb.hp / cb.stats.maxHp);
      if (v.mp) v.mp.width = 44 * (cb.mp / cb.stats.maxMp);
      if (v.num) v.num.setText(cb.stats.maxHp > 999 ? `${cb.hp}\n/${cb.stats.maxHp}` : `${cb.hp}/${cb.stats.maxHp}`); // four digits need two lines
      const tagText = cb.hp > 0 ? Object.entries(cb.statuses || {}).map(([k, x]) => `${STATUS_TAG[k]}${k === 'stun' ? '' : x.turns}`).join(' ') : '';
      v.tags.setText(tagText).setVisible(tagText !== '');
    }
    const hero = this.me();
    const anySkill = hero.skills.some((id) => (this.skillsById[id]?.mp ?? 99) <= hero.mp);
    this.cmd.skills.t.setColor(anySkill ? '#f1e6c8' : '#6a6a70');
    this.menu.setAlpha(this.busy || this.auto ? 0.45 : 1);
    const v = this.views[hero.id], up = !this.busy && !this.ended && this.allies.length > 0; this.turnMark.setVisible(up); if (up) this.turnMark.setPosition(v.label.x, v.label.y - 10);
    this.finText.setText(`${hero.finisher}!`);
    const ready = this.momentum >= MOMENTUM_MAX && !this.busy && !this.auto;
    this.finBg.setVisible(ready); this.finText.setVisible(ready);
  }

  // There is only ever one next step. Queuing another replaces it, so turns can never run on top of each other.
  queueStep(ms) {
    this.pending?.remove();
    this.pending = this.time.delayedCall(ms, () => { this.pending = null; this.step(); });
  }

  // True when a tap on the command menu should count: it is your turn, and the menu has been up a moment,
  // so a tap meant for the block bar can't pick a command by accident.
  canAct() {
    return !this.busy && !this.auto && !this.ended && !this.resolving && currentActor(this.battle)?.side === 'player' && this.time.now - this.openedAt > 250;
  }

  async step() {
    if (this.ended || this.resolving) return;
    if (battleResult(this.battle) !== 'ongoing') return this.finish();
    const actor = currentActor(this.battle);
    const start = startTurn(this.battle);
    if (start.events.length) { this.trackPath(actor, { type: 'start' }, start.events); this.showEvents(actor, { type: 'start' }, start.events); this.refresh(); }
    if (!start.canAct || battleResult(this.battle) !== 'ongoing') { this.busy = true; this.queueStep(700); return; }
    if (actor.side === 'player') {
      this.busy = false; this.openedAt = this.time.now; this.refresh();
      if (this.auto || (actor.id !== 'hero' && G.state.settings.allies === 'auto')) { this.busy = true; this.refresh(); this.time.delayedCall(350, () => this.resolve(chooseAutoAction(this.battle), 'auto')); }
      else this.say(/(Your|'s) turn\.$/.test(this.log.text) ? this.log.text : `${this.log.text}  ${actor.id === 'hero' ? 'Your turn.' : `${actor.name}'s turn.`}`);
    } else {
      this.busy = true; this.refresh();
      this.time.delayedCall(450, () => this.resolve(chooseEnemyAction(this.battle, this.rng)));
    }
  }

  playerAct(action) {
    if (!this.canAct()) return;
    const sk = action.type === 'skill' ? this.skillsById[action.skillId] : null;
    if (action.type === 'attack' || action.type === 'finisher' || (sk && sk.target === 'enemy')) {
      if (!this.c(this.target) || this.c(this.target).hp <= 0) this.setTarget(this.battle.combatants.find((x) => x.side === 'enemy' && x.hp > 0).id);
      action.targetId = this.target;
    }
    this.busy = true; this.refresh();
    this.resolve(action);
  }

  async resolve(action, forcedGrade) {
    if (this.resolving || this.ended) return;
    this.resolving = true;
    try { await this.playOut(action, forcedGrade); } catch (e) {
      console.error(e); // never leave a battle stuck
      this.resolving = false; this.queueStep(300);
    }
  }

  async playOut(action, forcedGrade) {
    const actor = currentActor(this.battle);
    const setting = G.state.settings.timedTaps;
    const alone = actor.side === 'player' && actor.id !== 'hero' && G.state.settings.allies === 'auto';
    let timing = 1, edge = {};
    const skill = action.type === 'skill' ? this.skillsById[action.skillId] : null;
    if (actor.side === 'player' && (skill?.timed || action.type === 'attack')) {
      const grade = forcedGrade || await timingBar(this, { setting, label: 'GREEN hits harder, GOLD never misses', color: 0xf2c94c });
      timing = attackMult(grade); edge = attackEdge(grade); if (!alone) this.gain(grade);
      if (!this.auto) tutorialEvent('timing_used');
    } else if (actor.side === 'enemy' && (action.type === 'attack' || action.type === 'heavy' || (skill && skill.mult > 0 && skill.kind !== 'heal'))) {
      const prey = this.allies.length ? (skill?.target === 'all_enemies' ? ' on everyone' : ` ${action.type === 'heavy' || skill ? 'on ' : ''}${this.c(action.targetId).name}`) : '';
      this.say(action.type === 'heavy' ? `${actor.name} brings it down${prey}!` : skill ? `${actor.name} uses ${skill.name}${prey}!` : `${actor.name} attacks${prey}!`);
      if (this.allies.length && skill?.target !== 'all_enemies') { const s = this.views[action.targetId].sprite; this.tweens.add({ targets: s, alpha: 0.45, duration: 110, yoyo: true, repeat: 1 }); }
      const guard = action.targetId === 'hero' || skill?.target === 'all_enemies' ? this.guard : { block: 0, parryMs: 0 };
      if (action.type === 'heavy') this.views[actor.id].sprite.clearTint();
      const grade = this.auto ? 'auto' : await timingBar(this, { setting, label: 'GREEN blocks, WHITE parries', color: 0x7ab8ff, parryMs: PARRY_MS + guard.parryMs });
      // a shield adds to every block you time well; AUTO and missed taps still block nothing
      this.gain(grade);
      const cut = blockFraction(grade) > 0 ? Math.min(1, blockFraction(grade) + guard.block) : 0;
      timing = 1 - cut; edge = blockEdge(grade);
      this.blocked = edge.parry ? 0 : cut;
    }
    if (action.type === 'item') { G.state = spendPotion(G.state, action.potion.id); }
    if (actor.side === 'player') { if (action.type !== 'item') this.lunge(this.views[actor.id].sprite, -18); }
    else this.lunge(this.views[actor.id].sprite, 18);

    const { events } = performAction(this.battle, action, timing, edge);
    this.trackPath(actor, action, events);
    this.showEvents(actor, action, events);
    this.refresh();
    if (this.special?.kind === 'dummy') this.practise(actor, events);
    this.resolving = false;
    this.queueStep(650);
  }

  lunge(sprite, dx) { this.tweens.add({ targets: sprite, x: sprite.x + dx, duration: 90, yoyo: true }); }

  showEvents(actor, action, events) {
    const lines = [];
    const skill = action.type === 'skill' ? this.skillsById[action.skillId] : null;
    const name = (id) => this.c(id).name;
    if (skill && !events.some((e) => e.kind === 'damage' || e.kind === 'miss')) lines.push(`${actor.name} uses ${skill.name}.`);
    for (const e of events) {
      const v = e.targetId ? this.views[e.targetId] : null;
      if (e.kind === 'damage') {
        const mine = !this.mine(e.targetId);
        play(action.type === 'finisher' && !e.counter ? 'finisher' : e.crit ? 'crit' : mine ? 'hit' : this.blocked ? 'block' : 'hurt');
        if (!mine) buzz(e.crit ? 60 : 25);
        if (e.crit) { this.floatText(v.sprite.x, v.sprite.y - 36, 'CRITICAL!', '#f2c94c'); this.cameras.main.shake(140, 0.006); lines.push('Critical hit!'); }
        this.floatText(v.sprite.x, v.sprite.y - 20, `${e.amount}`, e.crit ? '#f2c94c' : this.mine(e.targetId) ? '#ff7a6a' : '#ffffff');
        v.sprite.setTintFill(0xffffff); this.time.delayedCall(90, () => { if (!this.scene.isActive()) return; v.sprite.clearTint(); const c = this.c(e.targetId); if (c.charged) v.sprite.setTint(0xff8a5c); else if (c.def?.elite) v.sprite.setTint(this.eliteTint(c.def)); });
        if (e.counter) lines.push(`${name(e.actorId)} strikes back for ${e.amount}!`);
        else if (action.type === 'finisher') lines.push(`${actor.finisher}! ${name(e.targetId)} takes ${e.amount}!`);
        else lines.push(skill ? `${actor.name} uses ${skill.name} on ${name(e.targetId)} for ${e.amount}.` : `${actor.name} hits ${name(e.targetId)} for ${e.amount}.`);
      } else if (e.kind === 'miss') {
        this.floatText(v.sprite.x, v.sprite.y - 20, 'MISS', '#a8b4c8'); play('miss');
        this.tweens.add({ targets: v.sprite, x: v.sprite.x + (this.mine(e.targetId) ? 14 : -14), duration: 110, yoyo: true });
        lines.push(`${actor.name} misses ${name(e.targetId)}!`);
      } else if (e.kind === 'covered') {
        const g = this.views[e.actorId].sprite; this.floatText(g.x, g.y - 6, 'GUARDS', '#9ad0ff');
      } else if (e.kind === 'shaken') {
        lines.push('Their leader is down, and the rest lose heart!');
        this.battle.combatants.filter((x) => x.side === 'enemy' && x.hp > 0).forEach((x) => { const s = this.views[x.id].sprite; this.floatText(s.x, s.y - 30, 'SHAKEN', '#a8b4c8'); });
      } else if (e.kind === 'echo') {
        lines.push('It strikes again!');
      } else if (e.kind === 'heal') {
        this.floatText(v.sprite.x, v.sprite.y - 20, `+${e.amount}`, '#7cff8a');
        lines.push(`${name(e.targetId)} recovers ${e.amount} HP.`);
      } else if (e.kind === 'windup') {
        v.sprite.setTint(0xff8a5c); this.floatText(v.sprite.x, v.sprite.y - 44, 'GATHERING STRENGTH', '#ff9a5c'); play('windup');
        this.tweens.add({ targets: v.sprite, y: v.sprite.y - 6, duration: 260, yoyo: true });
        lines.push(`${name(e.targetId)} winds up a huge blow! Defend, block, parry or stun it.`);
      } else if (e.kind === 'interrupted') {
        v.sprite.clearTint(); this.floatText(v.sprite.x, v.sprite.y - 44, 'INTERRUPTED!', '#7cff8a');
        lines.push(`${name(e.targetId)} loses its grip!`);
      } else if (e.kind === 'item') {
        play('potion');
        lines.push(`${actor.name} uses ${G.data.potions.find((p) => p.id === e.potionId).name}.`);
      } else if (e.kind === 'mana') {
        this.floatText(v.sprite.x, v.sprite.y - 20, `+${e.amount} MP`, '#7ab8ff');
        lines.push(`${name(e.targetId)} recovers ${e.amount} MP.`);
      } else if (e.kind === 'parry') {
        play('parry'); buzz(15);
        const me = this.views[e.actorId].sprite;
        this.floatText(me.x, me.y - 36, 'PARRY!', '#9ad0ff'); this.lunge(me, -22); this.cameras.main.flash(90, 154, 208, 255);
        lines.push(`${name(e.actorId)} parries!`);
      } else if (e.kind === 'life_steal') {
        this.floatText(v.sprite.x, v.sprite.y - 20, `+${e.amount}`, '#7cff8a');
      } else if (e.kind === 'thorns') {
        this.floatText(v.sprite.x, v.sprite.y - 4, `${e.amount}`, '#ffa53c');
        lines.push(`${name(e.targetId)} takes ${e.amount} from the thorns.`);
      } else if (e.kind === 'second_wind') {
        this.floatText(v.sprite.x, v.sprite.y - 36, 'SECOND WIND!', '#7cff8a');
        lines.push(`${name(e.targetId)} refuses to fall!`);
      } else if (e.kind === 'absorbed') {
        this.floatText(v.sprite.x, v.sprite.y + 6, `${e.amount} blocked`, '#9ad0ff');
      } else if (e.kind === 'status_on') {
        lines.push(`${name(e.targetId)} is ${STATUS_NAME[e.status]}.`);
      } else if (e.kind === 'status_tick') {
        const heal = e.status === 'regen';
        this.floatText(v.sprite.x, v.sprite.y - 20, `${heal ? '+' : ''}${e.amount}`, heal ? '#7cff8a' : '#c48aff');
        lines.push(heal ? `${name(e.targetId)} regenerates ${e.amount} HP.` : `${name(e.targetId)} takes ${e.amount} from ${e.status}.`);
      } else if (e.kind === 'stunned') {
        lines.push(`${name(e.targetId)} is stunned and can't act!`);
      } else if (e.kind === 'defeated') {
        if (this.mine(e.targetId)) this.tweens.add({ targets: v.sprite, alpha: 0.35, angle: 90, duration: 400 }); // your side can be helped up afterwards
        else this.tweens.add({ targets: [v.sprite, v.label, v.hp, v.track, v.tags, v.job].filter(Boolean), alpha: 0, duration: 400 });
        lines.push(`${name(e.targetId)} falls!`);
        if (e.targetId === this.target) { const next = this.battle.combatants.find((x) => x.side === 'enemy' && x.hp > 0); if (next) this.setTarget(next.id); else this.targetMark.setVisible(false); }
      } else if (e.kind === 'defend') lines.push(`${actor.name} braces for the next hit.`);
      else if (e.kind === 'flee_ok') lines.push('You got away!');
      else if (e.kind === 'flee_fail') lines.push(this.battle.combatants.some((x) => x.boss) ? "You can't run from this fight!" : "Couldn't get away!");
    }
    if (lines.length) this.say(lines.join(' '));
  }

  floatText(x, y, text, color) {
    const t = this.add.text(x, y, text, font({ fontSize: '14px', color, stroke: '#000', strokeThickness: 3 })).setOrigin(0.5).setDepth(200);
    this.tweens.add({ targets: t, y: y - 18, alpha: 0, duration: 800, onComplete: () => t.destroy() });
  }

  // The dummy: count what each of your turns did, then put everyone back on their feet.
  practise(actor, events) {
    const dealt = events.filter((e) => e.targetId && !this.mine(e.targetId) && ['damage', 'thorns', 'status_tick'].includes(e.kind)).reduce((a, e) => a + (e.amount || 0), 0), t = this.tally;
    if (actor.side === 'player') { t.turns++; t.last = dealt; } t.total += dealt; t.best = Math.max(t.best, dealt);
    this.tallyText.setText(`Last ${t.last}   Best ${t.best}\nAverage per turn ${Math.round(t.total / Math.max(1, t.turns))}`);
    this.time.delayedCall(420, () => { if (this.ended) return; for (const c of this.battle.combatants) { c.hp = c.stats.maxHp; if (c.side === 'player') c.mp = c.stats.maxMp; } this.refresh(); });
  }

  trackPath(actor, action, events) {
    if (this.special) { this.blocked = 0; return; }
    const p = G.state.path;
    if (actor.id === 'hero' && (action.type === 'attack' || action.type === 'skill')) {
      const w = WEAPON[G.state.classId] || 'unarmed'; p.weapons[w] = (p.weapons[w] || 0) + 1;
    }
    recordPath(p, events.filter((e) => !e.targetId || e.targetId === 'hero' || !this.mine(e.targetId)), { blocked: this.blocked, familyOf: (id) => this.c(id).def.family });
    this.blocked = 0;
  }

  // Results of a yard fight: buttons instead of tap-to-continue.
  finishSpecial(stopped) {
    const sp = this.special, hero = this.c('hero'), won = !stopped && battleResult(this.battle) === 'won', t = this.tally;
    let title, body, next = null;
    if (sp.kind === 'dummy') { title = 'Good practice'; body = t.turns ? `Best turn: ${t.best} damage\nAverage: ${Math.round(t.total / t.turns)} damage per turn, over ${t.turns} turns` : 'Come back any time.'; }
    else if (sp.kind === 'trial') {
      if (won) { G.state = becomeRunesmith(G.state); save(); play('level'); }
      title = won ? 'You are a Runesmith!' : stopped ? 'You step back' : 'Not yet'; body = won ? 'Your second class. You have a new skill, Rune Strike, and a second rune slot on every weapon.' : 'The golem goes back to standing very still. Nothing lost. Try again whenever you like.';
    } else if (won) {
      const r = clearWave(G.state, sp.wave); G.state = r.state; save(); if (r.reward) play('level');
      title = `Wave ${sp.wave} cleared!`;
      body = r.reward ? `New best!  +${r.reward.gold} gold, ${r.reward.qty} ${QUALITIES[r.reward.quality]} ${G.data.materialsById[r.reward.id].name}${r.reward.potion ? `, 1 ${G.data.potions.find((p) => p.id === r.reward.potion).name}` : ''}` : `Your best is wave ${G.state.training.arena}.`;
      const up = (v, max) => Math.min(1, Math.max(v / max, ARENA_REST) + ARENA_REST);
      if (sp.wave < ARENA_MAX) next = { ...sp, wave: sp.wave + 1, hp: up(hero.hp, hero.stats.maxHp), mp: up(hero.mp, hero.stats.maxMp), auto: this.auto };
    } else { title = stopped ? 'You step out' : 'Knocked down'; body = `You reached wave ${sp.wave}. Your best is ${G.state.training.arena || 'still to come'}.\nNothing lost.`; }
    this.log.setVisible(false); this.time.timeScale = this.tweens.timeScale = 1;
    this.time.delayedCall(700, () => { // a moment's pause, so taps from the fight don't press a button
      this.add.rectangle(W / 2, 110, 300, 120, 0x10131c, 0.96).setStrokeStyle(2, 0xd8b45a).setDepth(400);
      this.add.text(W / 2, 70, title, font({ fontSize: '14px', color: '#f2c94c' })).setOrigin(0.5).setDepth(401);
      this.add.text(W / 2, 102, body, font({ fontSize: '9px', align: 'center', lineSpacing: 4, wordWrap: { width: 280 } })).setOrigin(0.5).setDepth(401);
      const b = (x, w, label, fn) => { const k = button(this, x, 148, w, 24, label, fn, { size: '10px' }); k.bg.setDepth(401); k.t.setDepth(402); };
      const leave = () => { this.scene.stop(); this.scene.resume('World', sp.kind === 'trial' ? {} : { training: sp.kind === 'arena' ? 'Arena' : 'Dummy' }); };
      if (next) { b(170, 126, `Wave ${next.wave}`, () => this.scene.restart({ special: next, theme: this.theme })); b(310, 126, 'Leave', leave); } else b(W / 2, 140, sp.kind === 'trial' ? 'Continue' : 'Back to the yard', leave);
    });
  }

  finish(stopped = false) {
    if (this.ended) return;
    this.ended = true; this.busy = true; this.pending?.remove(); this.refresh();
    if (this.special) { this.finishSpecial(stopped); return; }
    const result = battleResult(this.battle), hero = this.c('hero');
    // Someone from your team who fell is helped up with a quarter of their HP.
    if (hero.hp <= 0 && result !== 'lost') hero.hp = Math.max(1, Math.round(hero.stats.maxHp * 0.25));
    let title, body, xpFrom = null, loot = [], ups = 0, unique = null;
    const diff = diffOf(G.state);
    if (result === 'won') {
      const xp = Math.round(diff.xp * teamShare(this.allies.length, this.enemyDefs.some((d) => d.boss)) * this.enemyDefs.reduce((a, d) => a + xpFromKill(d.xp, d.level, G.state.level), 0));
      const gold = Math.round(diff.gold * this.enemyDefs.reduce((a, d) => a + this.rng.int(d.gold[0], d.gold[1]), 0));
      G.state.gold += gold; G.state.hp = hero.hp; G.state.mp = hero.mp;
      loot = rollLoot(this.enemyDefs, this.rng);
      G.state = questKills(addMaterials(G.state, loot), G.data.quests, this.enemyDefs.map((d) => d.id));
      const won = claimUnique(G.state, this.enemyDefs.map((d) => d.id), G.data.recipesById);
      G.state = won.state; unique = won.item && { ...G.data.recipesById[won.item.recipe], tag: 'UNIQUE' };
      const TAGS = ['', 'UNCOMMON', 'RARE', 'EPIC', 'LEGENDARY', 'MYTHIC'];
      if (this.enemyDefs.some((d) => d.secret)) {
        const c = secretLoot(G.state, G.data.recipes, diff.forgeMax, areaOf(G.state.pos.zone)?.tier || 1, this.rng);
        G.state = finishSecret(c.state, this.rng);
        if (c.item) unique = { ...G.data.recipesById[c.item.recipe], grade: c.item.grade, tag: TAGS[c.item.grade] };
      }
      if (this.enemyDefs.some((d) => d.chest)) {
        const c = openChest(G.state, G.data.recipes, diff.forgeMax, this.rng, { tier: areaOf(G.state.pos.zone)?.tier || 2, lv: Math.min(G.state.level, Math.max(...this.enemyDefs.map((d) => d.level))) });
        G.state = clearDepth(c.state, G.state.pos.zone); unique = { ...G.data.recipesById[c.item.recipe], grade: c.item.grade, tag: `${TAGS[c.item.grade]}${c.item.lv ? ` LV ${c.item.lv}` : ''}` };
      }
      if (this.enemyDefs.some((d) => d.boss)) G.state = restock(G.state, this.rng); // new finds at the store
      xpFrom = G.state.xp / xpToNext(G.state.level);
      const r = applyXp(G.state, classOf(), xp);
      const second = gainSecond(r.state, SECOND_XP.battle * (this.enemyDefs.some((d) => d.boss) ? 3 : 1));
      G.state = second.state; ups = r.levelsGained;
      if (second.ups) { play('level'); this.add.text(W / 2, 196, `Runesmith level ${G.state.second.level}!`, font({ fontSize: '11px', color: '#7af0f8', stroke: '#10131c', strokeThickness: 3 })).setOrigin(0.5).setDepth(401); }
      title = r.levelsGained ? `LEVEL UP!  Level ${G.state.level}` : 'Victory!';
      const gains = classOf().mainStats.map((m) => `+${r.levelsGained} ${m}`).join(', ');
      body = `+${xp} XP   +${gold} gold${r.levelsGained ? `\n${gains}. HP and MP fully restored.` : ''}`;
    } else if (result === 'lost') {
      const lost = defeatPenalty(G.state.gold);
      G.state.gold -= lost; G.state.hp = null; G.state.mp = null;
      title = 'Defeated'; body = `You wake at the ${homeTown().name} inn.${lost ? ` Lost ${lost} gold.` : ''}`;
    } else {
      G.state.hp = hero.hp; G.state.mp = hero.mp;
      title = 'Escaped'; body = 'You got away.';
    }
    if (ups) play('level');
    G.state.rngState = this.rng.state();
    save();
    const panel = this.add.container(W / 2, 110).setDepth(400);
    this.log.setVisible(false);
    const won = result === 'won';
    panel.add(this.add.rectangle(0, 0, 290, won ? 156 : 104, 0x10131c, 0.96).setStrokeStyle(2, 0xd8b45a));
    if (won) this.addWinDetails(panel, xpFrom, ups, loot, unique);
    panel.add(this.add.text(0, won ? -62 : -34, title, font({ fontSize: '14px', color: '#f2c94c' })).setOrigin(0.5));
    panel.add(this.add.text(0, won ? -37 : 0, body, font({ fontSize: '10px', align: 'center', lineSpacing: 3, wordWrap: { width: 250 } })).setOrigin(0.5));
    panel.add(this.add.text(0, won ? 67 : 38, 'Tap or press Enter to continue', font({ fontSize: '9px', color: '#a8a8b0' })).setOrigin(0.5));
    // Someone still tapping from the fight shouldn't dismiss the results: wait, then need a fresh, separate tap.
    let lastTap = this.time.now;
    this.input.on('pointerdown', () => { const gap = this.time.now - lastTap; lastTap = this.time.now; if (this.leave && gap > 400) this.leave(); });
    this.leave = null;
    this.time.delayedCall(900, () => {
      const go = () => {
        this.leave = null; this.scene.stop(); this.scene.resume('World', { result, levels: ups }); };
      this.leave = go;
      this.input.keyboard.once('keydown-ENTER', go); // not Space: it is the world's attack key
    });
  }

  // XP bar that fills in front of you, plus what dropped.
  addWinDetails(panel, from, ups, loot, unique) {
    const max = G.state.level >= LEVEL_CAP, w = 220;
    panel.add(this.add.rectangle(-w / 2, -8, w, 9, 0x2a2410).setOrigin(0, 0.5).setStrokeStyle(1, 0x8a7a4a));
    const bar = this.add.rectangle(-w / 2, -8, w * Math.min(1, from), 9, 0xf2c94c).setOrigin(0, 0.5); panel.add(bar);
    panel.add(this.add.text(0, 6, max ? `Level ${G.state.level} (highest in this version)` : `Level ${G.state.level}:  ${G.state.xp} / ${xpToNext(G.state.level)} XP to level ${G.state.level + 1}`, font({ fontSize: '9px', color: '#f2c94c' })).setOrigin(0.5));
    const fill = (left) => {
      const last = left === 0;
      this.tweens.add({ targets: bar, width: last ? w * (max ? 1 : G.state.xp / xpToNext(G.state.level)) : w, duration: 500, onComplete: () => {
        if (last) return;
        this.cameras.main.flash(220, 242, 201, 76); bar.width = 0; fill(left - 1);
      } });
    };
    fill(ups);
    const byId = G.data.materialsById;
    const text = loot.length ? `Found: ${loot.map((l) => `${l.qty} ${QUALITIES[l.quality]} ${byId[l.id].name}`).join(', ')}` : 'No materials dropped.';
    if (!unique && G.state.secretsFound && this.enemyDefs.some((d) => d.secret)) panel.add(this.add.text(0, 54, 'No gear inside this time. The bush will move, so look again.', font({ fontSize: '8px', color: '#a8a8b0' })).setOrigin(0.5));
    if (unique) panel.add(this.add.text(0, 52, `${unique.tag}: ${unique.name}! ${this.sys.game.device.input.touch ? 'Wear it from HERO.' : 'Press G to wear it.'}`, font({ fontSize: '9px', color: GRADE_COLOR[unique.grade] })).setOrigin(0.5));
    panel.add(this.add.text(0, unique ? 27 : 34, text, font({ fontSize: '9px', align: 'center', color: '#9ad08a', wordWrap: { width: 266 } })).setOrigin(0.5));
  }
}
