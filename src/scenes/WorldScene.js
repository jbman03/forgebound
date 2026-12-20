// Greenvale exploration: tile map, free movement, roaming monsters, encounters.
import { G, classOf, monsterOf, frame, save, playerHp, font } from '../game.js';
import { classifyEncounter, gatherPack, shouldChase } from '../world/encounter.js';
import { xpToNext, spendPoint, LEVEL_CAP } from '../../rules/leveling.js';
import { button } from '../ui/button.js';
import { TouchControls } from '../ui/Joystick.js';
import { createRng } from '../../rules/rng.js';
import { restAtInn } from '../../rules/inn.js';

const SPEED = 80, MON_SPEED = 32, CHASE_SPEED = 52, CHASE_RANGE = 48, RESPAWN_MS = 30000;
const BLOCKING = [3, 4, 5, 6, 8, 9, 11, 12, 14];

export class WorldScene extends Phaser.Scene {
  constructor() { super('World'); }

  create() {
    const zone = this.zone = G.data.zones[G.state.pos.zone] || G.data.zones.greenvale;
    this.rng = createRng(G.state.rngState);
    this.cameras.main.setBackgroundColor('#2e6b2a');

    // map
    const rows = [];
    for (let y = 0; y < zone.height; y++) rows.push(zone.layers.ground.slice(y * zone.width, (y + 1) * zone.width));
    const map = this.make.tilemap({ data: rows, tileWidth: 16, tileHeight: 16 });
    const tiles = map.addTilesetImage('tiles', 'tiles', 16, 16, 0, 0);
    this.layer = map.createLayer(0, tiles, 0, 0);
    this.layer.setCollision(BLOCKING);
    this.physics.world.setBounds(0, 0, zone.width * 16, zone.height * 16);

    // player
    const cls = classOf();
    this.heroKey = `hero_${cls.id}`;
    this.makeAnims(this.heroKey);
    const start = G.state.pos.x != null ? G.state.pos : { x: zone.playerStart.x * 16 + 8, y: zone.playerStart.y * 16 + 8 };
    this.player = this.physics.add.sprite(start.x, start.y, 'sprites', frame(`${this.heroKey}_down0`));
    this.player.body.setSize(10, 7).setOffset(3, 9);
    this.player.setCollideWorldBounds(true).setDepth(10);
    this.facing = 'down';
    this.physics.add.collider(this.player, this.layer);
    this.cameras.main.startFollow(this.player, true, 0.15, 0.15).setBounds(0, 0, zone.width * 16, zone.height * 16).setRoundPixels(true);

    // monsters
    this.monsters = [];
    this.monGroup = this.physics.add.group();
    zone.spawns.forEach((sp) => this.spawnPack(sp));
    this.physics.add.collider(this.monGroup, this.layer);
    this.physics.add.overlap(this.player, this.monGroup, (_p, m) => this.onContact(m.getData('mon')));

    // input
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,J,ESC');
    this.keys.SPACE.on('down', () => this.attack());
    this.keys.J.on('down', () => this.attack());
    this.keys.ESC.on('down', () => this.openMenu());
    this.touch = new TouchControls(this, { onAction: () => this.attack() });
    this.lastAttackAt = -9999;
    this.safeUntil = this.time.now + 1500;

    this.buildHud();
    this.time.addEvent({ delay: 10000, loop: true, callback: () => this.autosave() });
    const onResume = (_s, data) => this.onBattleEnd(data);
    this.events.on('resume', onResume);
    this.events.once('shutdown', () => {
      this.autosave();
      this.events.off('resume', onResume);
      this.input.keyboard.removeAllKeys(true);
      this.touch.destroy();
    });
    this.zoneBanner(zone.name);
  }

  makeAnims(key) {
    for (const d of ['down', 'up', 'side']) {
      const k = `${key}_walk_${d}`;
      if (this.anims.exists(k)) continue;
      this.anims.create({ key: k, frames: [0, 1].map((i) => ({ key: 'sprites', frame: frame(`${key}_${d}${i}`) })), frameRate: 6, repeat: -1 });
    }
  }

  monAnim(sprite) {
    const k = `${sprite}_idle`;
    if (!this.anims.exists(k)) this.anims.create({ key: k, frames: [0, 1].map((i) => ({ key: 'sprites', frame: frame(`${sprite}${i}`) })), frameRate: 2, repeat: -1 });
    return k;
  }

  randomOpenTile(area) {
    const z = this.zone;
    for (let t = 0; t < 60; t++) {
      const x = area.x + this.rng.int(0, area.w - 1), y = area.y + this.rng.int(0, area.h - 1);
      if (!z.layers.collide[y * z.width + x]) return { x: x * 16 + 8, y: y * 16 + 8 };
    }
    return { x: (area.x + area.w / 2) * 16, y: (area.y + area.h / 2) * 16 };
  }

  spawnPack(sp) {
    const n = Math.min(sp.max, this.rng.int(sp.size[0], sp.size[1]));
    const center = this.randomOpenTile(sp.area);
    for (let i = 0; i < n; i++) {
      const def = monsterOf(this.rng.pick(sp.monsterIds));
      const p = i === 0 ? center : { x: center.x + this.rng.int(-14, 14), y: center.y + this.rng.int(-14, 14) };
      const s = this.monGroup.create(p.x, p.y, 'sprites', frame(def.sprite));
      s.body.setSize(12, 8).setOffset(2, 8);
      s.play(this.monAnim(def.sprite)).setDepth(9);
      const mon = { id: `${sp.packId}_${i}_${this.time.now}`, packId: sp.packId, def, sprite: s, alive: true, spawn: sp, nextTurn: 0,
        get x() { return s.x; }, get y() { return s.y; } };
      s.setData('mon', mon);
      this.monsters.push(mon);
    }
  }

  buildHud() {
    const hud = this.hud = this.add.container(0, 0).setScrollFactor(0).setDepth(200);
    hud.add(this.add.rectangle(4, 4, 168, 38, 0x000000, 0.55).setOrigin(0));
    this.hudName = this.add.text(8, 5, '', font()); hud.add(this.hudName);
    this.hudGold = this.add.text(168, 6, '', font({ fontSize: '8px', color: '#f2c94c' })).setOrigin(1, 0); hud.add(this.hudGold);
    const bar = (y, h, back, color, label) => {
      hud.add(this.add.text(8, y - 2, label, font({ fontSize: '6px', color: '#a8a8b0' })));
      hud.add(this.add.rectangle(22, y, 80, h, back).setOrigin(0));
      const r = this.add.rectangle(22, y, 80, h, color).setOrigin(0); hud.add(r);
      const t = this.add.text(106, y - 2, '', font({ fontSize: '6px', color: '#d8cfb0' })); hud.add(t);
      return { r, t };
    };
    this.hpBar = bar(19, 4, 0x3a0d0d, 0xd84a3a, 'HP');
    this.mpBar = bar(26, 3, 0x0d1a3a, 0x4a8ce6, 'MP');
    this.xpBar = bar(33, 3, 0x2a2410, 0xf2c94c, 'XP');
    const menu = this.add.text(this.scale.gameSize.width - 6, 6, 'MENU', font({ backgroundColor: '#00000088', padding: { x: 4, y: 2 } }))
      .setOrigin(1, 0).setScrollFactor(0).setDepth(201).setInteractive({ useHandCursor: true });
    menu.on('pointerdown', (p) => { p.event?.stopPropagation?.(); this.menuTapped = true; this.openMenu(); });
    this.refreshHud();
  }

  refreshHud() {
    const h = playerHp();
    this.hudName.setText(`${G.state.name}  Lv ${G.state.level}`);
    this.hudGold.setText(`${G.state.gold}g`);
    this.hpBar.r.width = Math.max(0, 80 * (h.hp / h.maxHp)); this.hpBar.t.setText(`${h.hp}/${h.maxHp}`);
    this.mpBar.r.width = Math.max(0, 80 * (h.mp / h.maxMp)); this.mpBar.t.setText(`${h.mp}/${h.maxMp}`);
    const need = xpToNext(G.state.level), max = G.state.level >= LEVEL_CAP;
    this.xpBar.r.width = max ? 80 : 80 * Math.min(1, G.state.xp / need);
    this.xpBar.t.setText(max ? 'MAX' : `${G.state.xp}/${need}`);
    if (G.state.unspent > 0 && !this.pointPanel && !this.inBattle) this.showPointPanel();
  }

  // Level-up: choose where the free stat point goes (pauses movement while open).
  showPointPanel() {
    const { width: W } = this.scale.gameSize, cx = W / 2, cy = 135;
    const objs = []; const keep = (o) => { o.setScrollFactor(0).setDepth(300); objs.push(o); return o; };
    this.pointPanel = { destroy: () => objs.forEach((o) => o.destroy()) };
    this.player.setVelocity(0, 0);
    keep(this.add.rectangle(cx, cy, 300, 96, 0x10131c, 0.96).setStrokeStyle(2, 0xd8b45a));
    const title = keep(this.add.text(cx, cy - 34, '', font({ fontSize: '11px', color: '#f2c94c' })).setOrigin(0.5));
    keep(this.add.text(cx, cy - 18, 'Pick a stat for your free point', font({ fontSize: '8px', color: '#a8a8b0' })).setOrigin(0.5));
    const tips = { STR: 'Attack', DEX: 'Speed, crit', INT: 'Magic', WIS: 'Mana, magic def', VIT: 'HP, defense' };
    const draw = () => title.setText(`Level ${G.state.level}!  Points to spend: ${G.state.unspent}`);
    Object.keys(tips).forEach((k, i) => {
      const x = cx - 116 + i * 58;
      const b = button(this, x, cy + 10, 52, 26, k, () => {
        G.state = spendPoint(G.state, k); save(); this.refreshHudOnly();
        if (G.state.unspent > 0) draw(); else { this.pointPanel.destroy(); this.pointPanel = null; }
      });
      keep(b.bg); keep(b.t).setDepth(301);
      keep(this.add.text(x, cy + 30, tips[k], font({ fontSize: '7px', color: '#a8a8b0' })).setOrigin(0.5));
    });
    draw();
  }

  refreshHudOnly() { const p = G.state.unspent; G.state.unspent = 0; this.refreshHud(); G.state.unspent = p; }

  zoneBanner(text, y = 40) {
    const t = this.add.text(this.scale.gameSize.width / 2, y, text, font({ fontSize: '14px', backgroundColor: '#00000099', padding: { x: 8, y: 4 } }))
      .setOrigin(0.5).setScrollFactor(0).setDepth(210);
    this.tweens.add({ targets: t, alpha: 0, delay: 1800, duration: 700, onComplete: () => t.destroy() });
  }

  openMenu() {
    if (this.scene.isActive('Settings')) return;
    this.autosave();
    this.scene.pause();
    this.scene.launch('Settings', { from: 'World' });
  }

  attack() {
    if (!this.scene.isActive() || this.inBattle || this.time.now < this.safeUntil) return;
    this.lastAttackAt = this.time.now;
    const dir = { up: [0, -1], down: [0, 1], left: [-1, 0], right: [1, 0] }[this.facing];
    const sx = this.player.x + dir[0] * 10, sy = this.player.y + dir[1] * 10;
    const slash = this.add.graphics().setDepth(11);
    slash.lineStyle(2, 0xffffff, 0.9).beginPath();
    slash.arc(sx, sy, 7, Math.atan2(dir[1], dir[0]) - 1.1, Math.atan2(dir[1], dir[0]) + 1.1).strokePath();
    this.tweens.add({ targets: slash, alpha: 0, duration: 160, onComplete: () => slash.destroy() });
    for (const m of this.monsters) {
      if (!m.alive) continue;
      if (classifyEncounter({ player: { x: this.player.x, y: this.player.y, facing: this.facing }, monster: m, playerAttacked: true }) === 'player') {
        return this.startBattle(m, 'player');
      }
    }
  }

  onContact(mon) {
    if (!mon || !mon.alive || this.time.now < this.safeUntil || this.inBattle) return;
    const attacked = this.time.now - this.lastAttackAt < 250;
    const opener = classifyEncounter({ player: { x: this.player.x, y: this.player.y, facing: this.facing }, monster: mon, playerAttacked: attacked });
    this.startBattle(mon, opener);
  }

  startBattle(mon, opener) {
    if (this.inBattle) return;
    this.inBattle = true;
    const pack = gatherPack(this.monsters, mon);
    this.pendingPack = pack;
    this.player.setVelocity(0, 0);
    this.monGroup.setVelocity(0, 0);
    this.cameras.main.flash(180, 255, 255, 255);
    this.time.delayedCall(200, () => {
      this.scene.pause();
      this.scene.launch('Battle', { enemies: pack.map((m) => m.def), opener });
    });
  }

  onBattleEnd(data) {
    if (!data || !this.inBattle) return;
    this.inBattle = false;
    const pack = this.pendingPack || [];
    this.pendingPack = null;
    if (data.result === 'won') {
      for (const m of pack) {
        m.alive = false; m.sprite.disableBody(true, true);
        this.time.delayedCall(RESPAWN_MS, () => this.respawn(m));
      }
    } else if (data.result === 'lost') {
      const r = G.state.respawn.x != null ? G.state.respawn : { x: this.zone.inn.x * 16 + 8, y: this.zone.inn.y * 16 + 8 };
      this.player.setPosition(r.x, r.y);
      this.cameras.main.fadeIn(600);
    }
    this.safeUntil = this.time.now + 1500;
    this.refreshHud();
    this.autosave();
  }

  respawn(m) {
    const p = this.randomOpenTile(m.spawn.area);
    m.alive = true; m.sprite.enableBody(true, p.x, p.y, true, true);
  }

  autosave() {
    if (!this.player) return;
    G.state.pos = { zone: this.zone.id, x: Math.round(this.player.x), y: Math.round(this.player.y) };
    G.state.rngState = this.rng.state();
    save();
  }

  checkInn() {
    const inn = { x: this.zone.inn.x * 16 + 8, y: this.zone.inn.y * 16 + 8 };
    const near = Math.hypot(this.player.x - inn.x, this.player.y - inn.y) < 10;
    if (near && !this.atInn) {
      Object.assign(G.state, restAtInn(G.state, { zone: this.zone.id, x: inn.x, y: inn.y }));
      this.refreshHud(); this.autosave();
      this.zoneBanner('You rest at the inn. HP and MP restored.', 66);
    }
    this.atInn = near;
  }

  update(time) {
    if (this.inBattle) return;
    if (this.pointPanel) { this.player.setVelocity(0, 0); this.monGroup.setVelocity(0, 0); return; }
    this.checkInn();
    const k = this.keys, t = this.touch.vec;
    let vx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let vy = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    if (!vx && !vy && (t.x || t.y)) { vx = t.x; vy = t.y; }
    const len = Math.hypot(vx, vy);
    if (len > 1) { vx /= len; vy /= len; }
    this.player.setVelocity(vx * SPEED, vy * SPEED);
    if (len > 0.1) {
      this.facing = Math.abs(vx) > Math.abs(vy) ? (vx > 0 ? 'right' : 'left') : (vy > 0 ? 'down' : 'up');
      const d = this.facing === 'left' || this.facing === 'right' ? 'side' : this.facing;
      this.player.setFlipX(this.facing === 'left');
      this.player.anims.play(`${this.heroKey}_walk_${d}`, true);
    } else {
      this.player.anims.stop();
      const d = this.facing === 'left' || this.facing === 'right' ? 'side' : this.facing;
      this.player.setFrame(frame(`${this.heroKey}_${d}0`));
    }

    for (const m of this.monsters) {
      if (!m.alive) continue;
      const s = m.sprite;
      const a = m.spawn.area, inArea = s.x > a.x * 16 && s.x < (a.x + a.w) * 16 && s.y > a.y * 16 && s.y < (a.y + a.h) * 16;
      if (time > this.safeUntil && shouldChase({ area: a, player: this.player, monster: s, range: CHASE_RANGE })) {
        this.physics.moveToObject(s, this.player, CHASE_SPEED);
      } else if (!inArea) {
        this.physics.moveTo(s, (a.x + a.w / 2) * 16, (a.y + a.h / 2) * 16, MON_SPEED);
      } else if (time > m.nextTurn) {
        m.nextTurn = time + 900 + this.rng.int(0, 1400);
        if (this.rng.chance(0.35)) s.setVelocity(0, 0);
        else { const ang = this.rng.next() * Math.PI * 2; s.setVelocity(Math.cos(ang) * MON_SPEED, Math.sin(ang) * MON_SPEED); }
      }
      s.setFlipX(s.body.velocity.x < 0);
    }
  }
}
