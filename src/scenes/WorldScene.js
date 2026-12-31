// Town and area exploration: tile map, free movement, roaming monsters, gates, encounters.
import { VIEW, ZOOM } from '../view.js';
import { G, zoneFor, classOf, monsterOf, frame, save, playerHp, font, team, outfitTeam } from '../game.js';
import { classifyEncounter, gatherPack, shouldChase } from '../world/encounter.js';
import { xpToNext, LEVEL_CAP } from '../../rules/leveling.js';
import { gather, nodeReady, QUALITIES } from '../../rules/crafting.js';
import { diffOf } from '../../rules/difficulty.js';
import { BLOCKING, TOWN, TOWNS, isTown, townOf, worldOf, areaOf, isCleared, clearArea, findRift, secretSpot } from '../../rules/areas.js';
import { rollElite, asElite } from '../../rules/elites.js';
import { lineFor, hasNews, heard, nextScene, seeScene } from '../../rules/story.js';
import { drink, drinkProblem, potionCount } from '../../rules/potions.js';
import { play } from '../sound.js';
import { worldOpen, inReach } from '../../rules/worlds.js';
import { squadIds, asLeader } from '../../rules/squads.js';
import { atDepth, paced, depthOf, SECTION_SHARE } from '../../rules/depths.js';
import { TouchControls } from '../ui/Joystick.js';
import { createRng } from '../../rules/rng.js';
import { restAtInn } from '../../rules/inn.js';
import { TutorialOverlay } from '../ui/TutorialOverlay.js';
import { mainQuest, questReach, questProgress, isActive, isDone } from '../../rules/quests.js';
import { goalText } from './TownScene.js';
import { tutorialEvent } from '../tutorial.js';

const SPEED = 80, MON_SPEED = 32, CHASE_SPEED = 52, CHASE_RANGE = 48, RESPAWN_MS = 30000;

export class WorldScene extends Phaser.Scene {
  constructor() { super('World'); }

  create() {
    // The scene object is reused each time the map opens: drop anything left from the last visit.
    this.qText = this.arrow = this.boardMark = this.nodeTip = this.banner = this.nearNode = this.atPlace = this.readySeen = this.pendingPack = null;
    this.inBattle = false; this.atInn = false;
    if (G.tutorialReset) { G.tutorialReset = false; G.state.pos = { zone: TOWN, x: null, y: null }; }
    const zone = this.zone = zoneFor(G.state.pos.zone);
    this.world_ = worldOf(zone.id); this.town = zoneFor(townOf(zone.id));
    outfitTeam(); if (isTown(zone.id)) G.state = questReach(G.state, G.data.quests, zone.id);
    this.area = areaOf(zone.id); this.emptied = !!this.area?.isSecret && !G.state.secretOpen; // beaten already: nothing left inside
    this.bush = null; this.leaving = false; this.gateAsk = false;
    this.rng = createRng(G.state.rngState);
    this.cameras.main.setBackgroundColor(zone.theme === 'rift' ? '#14121f' : zone.pal === 'ash' ? '#3a3438' : '#2e6b2a');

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
    this.cameras.main.setOrigin(0, 0); // zoom from the corner so fixed HUD items keep their grid positions
    this.layer.skipCull = true;
    this.followPlayer(true);

    this.buildFollowers();
    this.buildPlaces();
    this.buildPeople();
    this.buildGates();
    this.buildSecret();

    // monsters
    this.monsters = [];
    this.monGroup = this.physics.add.group();
    if (!this.emptied) zone.spawns.forEach((sp) => this.spawnPack(sp));
    this.physics.add.collider(this.monGroup, this.layer);
    this.physics.add.overlap(this.player, this.monGroup, (_p, m) => this.onContact(m.getData('mon')));

    // input
    this.keys = this.input.keyboard.addKeys('W,A,S,D,UP,DOWN,LEFT,RIGHT,SPACE,J,ESC,C,G,K,Q,P,H');
    this.keys.SPACE.on('down', () => this.attack());
    this.keys.J.on('down', () => this.attack());
    this.keys.C.on('down', () => this.openTown('hero'));
    this.keys.G.on('down', () => this.openTown('hero', 'Gear'));
    this.keys.P.on('down', () => this.openTown('hero', 'Potions'));
    this.keys.H.on('down', () => this.quickHeal());
    this.keys.Q.on('down', () => this.openTown('hero', 'Quests'));
    this.keys.K.on('down', () => this.openSkills());
    this.keys.ESC.on('down', () => this.openMenu());
    this.touch = new TouchControls(this, { onAction: () => this.attack() });
    this.lastAttackAt = -9999;
    this.safeUntil = this.time.now + 1500; this.storyAfter = this.time.now + 1600;

    this.buildHud();
    this.tutorial = new TutorialOverlay(this);
    this.startPos = { x: this.player.x, y: this.player.y };
    this.time.addEvent({ delay: 10000, loop: true, callback: () => this.autosave() });
    const onResume = (_s, data) => { this.keys && this.input.keyboard.resetKeys(); this.refreshHud(); if (data?.townLevels) { this.levelUpFx(); play('level'); } if (data?.travel) { this.travelTo(data.travel); return; } if (data?.talked && this.afterTalk) { const m = this.afterTalk; this.afterTalk = null; this.time.delayedCall(60, () => this.openTown(m)); return; } if (data?.training) { this.time.delayedCall(60, () => this.openTown('training', data.training)); return; } this.onBattleEnd(data); };
    this.events.on('resume', onResume);
    this.events.on('resume', () => { // someone new, or a changed line-up
      if (this.leaving || this.lineup === team().map((a) => a.id).join()) return;
      this.followers.forEach((f) => f.sprite.destroy()); this.buildFollowers();
      if (this.joinedNow) { this.zoneBanner(`${G.data.allies.find((a) => a.id === this.joinedNow).name.toUpperCase()} JOINS YOUR TEAM!\nSee HERO, then Team.`, 90); play('level'); this.joinedNow = null; }
    });
    this.events.once('shutdown', () => {
      this.autosave();
      this.events.off('resume');
      this.input.keyboard.removeAllKeys(true);
      this.touch.destroy();
    });
    this.zoneBanner(this.area ? (this.area.isRift ? `${zone.name}\nDepth ${G.state.riftAt}` : this.area.isSecret ? zone.name : `Area ${zone.id}\n${zone.name}`) : zone.name);
  }

  followPlayer(snap = false) {
    const cam = this.cameras.main, z = this.zone, k = snap ? 1 : 0.15;
    const goal = (v, half, max) => Math.min(Math.max(v - half, 0), max - half * 2);
    const x = goal(this.player.x, VIEW.width / 2, z.width * 16), y = goal(this.player.y, VIEW.height / 2, z.height * 16);
    this.cam = snap || !this.cam ? { x, y } : { x: this.cam.x + (x - this.cam.x) * k, y: this.cam.y + (y - this.cam.y) * k };
    cam.setScroll(Math.round(this.cam.x * ZOOM) / ZOOM, Math.round(this.cam.y * ZOOM) / ZOOM);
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
    const ids = sp.fixed || squadIds(sp.squad, team().length), n = ids.length; // allies draw a bigger squad
    const center = sp.guardian ? { x: (sp.area.x + sp.area.w / 2) * 16, y: (sp.area.y + sp.area.h / 2) * 16 } : this.randomOpenTile(sp.area);
    for (let i = 0; i < n; i++) {
      const plain = monsterOf(ids[i]), leads = !sp.guardian && i === 0 && n > 1, elite = sp.guardian || i > 0 ? null : rollElite(plain, G.state.level, this.rng);
      const def = this.fit(plain, sp, elite, leads);
      const p = i === 0 ? center : { x: center.x + this.rng.int(-14, 14), y: center.y + this.rng.int(-14, 14) };
      const s = this.monGroup.create(p.x, p.y, 'sprites', frame(def.sprite));
      s.body.setSize(12, 8).setOffset(2, 8);
      s.play(this.monAnim(def.sprite)).setDepth(9);
      if (elite) s.setTint(def.eliteColor).setScale(1.15);
      const mon = { plain, elite, leads, slot: i, id: `${sp.packId}_${i}_${this.time.now}`, packId: sp.packId, def, sprite: s, alive: true, spawn: sp, nextTurn: 0,
        get x() { return s.x; }, get y() { return s.y; } };
      if (def.boss || elite) { if (def.boss) s.setScale(1.5); mon.label = this.add.text(s.x, s.y - 12, `${def.name}  Lv ${def.level}`, font({ fontSize: '7px', color: elite ? '#ffe08a' : '#ff9a7a', stroke: '#000', strokeThickness: 2 })).setOrigin(0.5, 1).setDepth(12); }
      else if (i === 0) mon.label = this.add.text(s.x, s.y - 12, `Lv ${def.level}${n > 1 ? `  x${n}` : ''}`, font({ fontSize: '7px', color: '#e8e0c8', stroke: '#000', strokeThickness: 2 })).setOrigin(0.5, 1).setDepth(12);
      s.setData('mon', mon);
      this.monsters.push(mon);
    }
  }

  // A monster as this hero meets it here: level, elite kind, and whether it leads its squad.
  fit(plain, sp, elite, leads) {
    const d = asElite(this.area?.isRift ? atDepth(plain, G.state.riftAt) : paced(plain, G.state.level, SECTION_SHARE[sp.section]), elite);
    return leads ? asLeader(d) : d;
  }

  buildHud() {
    const hud = this.hud = this.add.container(0, 0).setScrollFactor(0).setDepth(200);
    hud.add(this.add.rectangle(4, 4, 184, 54, 0x000000, 0.55).setOrigin(0));
    this.hudLevel = this.add.text(8, 4, '', font({ fontSize: '14px', color: '#f2c94c' })); hud.add(this.hudLevel);
    this.hudName = this.add.text(56, 7, '', font()); hud.add(this.hudName);
    this.hudDiff = this.add.text(184, 18, '', font({ fontSize: '7px' })).setOrigin(1, 0); hud.add(this.hudDiff);
    this.hudGold = this.add.text(184, 8, '', font({ fontSize: '8px', color: '#f2c94c' })).setOrigin(1, 0); hud.add(this.hudGold);
    const bar = (y, h, back, color, label) => {
      hud.add(this.add.text(8, y - 2, label, font({ fontSize: '7px', color: '#a8a8b0' })));
      hud.add(this.add.rectangle(22, y, 80, h, back).setOrigin(0));
      const r = this.add.rectangle(22, y, 80, h, color).setOrigin(0); hud.add(r);
      const t = this.add.text(106, y - 2, '', font({ fontSize: '8px', color: '#d8cfb0' })); hud.add(t);
      return { r, t };
    };
    this.hpBar = bar(25, 5, 0x3a0d0d, 0xd84a3a, 'HP');
    this.mpBar = bar(34, 4, 0x0d1a3a, 0x4a8ce6, 'MP');
    this.xpBar = bar(44, 8, 0x2a2410, 0xf2c94c, 'XP');
    const menu = this.add.text(VIEW.width - 6, 6, 'MENU', font({ backgroundColor: '#00000088', padding: { x: 4, y: 2 } }))
      .setOrigin(1, 0).setScrollFactor(0).setDepth(201).setInteractive({ useHandCursor: true });
    menu.on('pointerdown', (p) => { p.event?.stopPropagation?.(); this.menuTapped = true; this.openMenu(); });
    this.pts = this.add.text(VIEW.width - 48, 6, 'HERO', font({ backgroundColor: '#00000088', color: '#f2c94c', padding: { x: 4, y: 2 } }))
      .setOrigin(1, 0).setScrollFactor(0).setDepth(201).setInteractive({ useHandCursor: true });
    this.pts.on('pointerdown', (p) => { p.event?.stopPropagation?.(); this.openTown('hero'); });
    // quick heal: one tap on the map
    this.healBtn = this.add.text(VIEW.width - 6, 26, '', font({ fontSize: '9px', color: '#ff9a8a', backgroundColor: '#00000088', padding: { x: 4, y: 3 } })).setOrigin(1, 0).setScrollFactor(0).setDepth(201).setInteractive({ useHandCursor: true });
    this.healBtn.on('pointerdown', (p) => { p.event?.stopPropagation?.(); this.quickHeal(); });
    if (!this.sys.game.device.input.touch) this.add.text(VIEW.width - 6, 24, 'C hero  G gear  K skills  Q quests  P potions  H heal', font({ fontSize: '7px', color: '#e8e0c8', stroke: '#000', strokeThickness: 2 })).setOrigin(1, 0).setScrollFactor(0).setDepth(201);
    this.refreshHud();
  }

  refreshHud() {
    const h = playerHp();
    this.refreshQuest();
    this.hudName.setText(G.state.name);
    this.hudLevel.setText(`Lv ${G.state.level}`);
    const heals = potionCount(G.state, 'hp1') + potionCount(G.state, 'hp2');
    this.healBtn?.setText(`HEAL x${heals}`).setVisible(this.sys.game.device.input.touch && heals > 0 && h.hp < h.maxHp);
    this.pts?.setText(G.state.skillPoints ? `HERO (${G.state.skillPoints})` : 'HERO');
    this.hudDiff.setText(diffOf(G.state).name).setColor(diffOf(G.state).color);
    this.hudGold.setText(`${G.state.gold}g`);
    this.hpBar.r.width = Math.max(0, 80 * (h.hp / h.maxHp)); this.hpBar.t.setText(`${h.hp}/${h.maxHp}`);
    this.mpBar.r.width = Math.max(0, 80 * (h.mp / h.maxMp)); this.mpBar.t.setText(`${h.mp}/${h.maxMp}`);
    const need = xpToNext(G.state.level), max = G.state.level >= LEVEL_CAP;
    this.xpBar.r.width = max ? 80 : 80 * Math.min(1, G.state.xp / need);
    this.xpBar.t.setText(max ? 'MAX' : `${G.state.xp}/${need} XP`);
  }

  // The story quest is always on screen, with a gold arrow pointing at where to go next.
  refreshQuest() {
    if (!this.qText) {
      this.qText = this.add.text(6, 62, '', font({ fontSize: '8px', color: '#f2c94c', backgroundColor: '#0000008c', padding: { x: 4, y: 3 }, lineSpacing: 2 })).setScrollFactor(0).setDepth(201).setInteractive({ useHandCursor: true });
      this.qText.on('pointerdown', (p) => { p.event?.stopPropagation?.(); this.openTown('hero', 'Quests'); });
      this.arrow = this.add.triangle(0, 0, 0, 0, 0, 10, 9, 5, 0xf2c94c).setStrokeStyle(1, 0x3a2a10).setDepth(13).setVisible(false);
    }
    const all = inReach(G.state, G.data.quests), active = all.filter((q) => isActive(G.state, q.id)), main = mainQuest(G.state, all);
    const line = (q) => { const p = questProgress(G.state, q); return p.ready ? `${q.name}: done! Go to QUESTS board` : `${goalText(q)}  ${p.n}/${p.need}`; };
    const shown = [main, ...active.filter((q) => !q.main).sort((a, b) => questProgress(G.state, b).ready - questProgress(G.state, a).ready)].filter(Boolean).slice(0, 3);
    this.qText.setText(shown.map(line).join('\n')).setVisible(shown.length > 0);
    const ready = active.filter((q) => questProgress(G.state, q).ready).map((q) => q.id);
    if (this.readySeen) for (const id of ready) if (!this.readySeen.includes(id)) this.zoneBanner(`Quest done: ${all.find((q) => q.id === id).name}. Return to the QUESTS board!`, 200);
    this.readySeen = ready;
    this.boardMark?.setVisible(ready.length > 0 || all.some((q) => !q.main && (q.world || 1) === this.world_ && !isActive(G.state, q.id) && !isDone(G.state, q.id)));
    this.boardMark?.setColor(ready.length ? '#7cff8a' : '#f2c94c');
    this.questGoal = main || shown[0] || null;
  }

  questTarget() {
    const q = this.questGoal, z = this.zone; if (!q) return null;
    const at = (p) => ({ x: p.x * 16 + 8, y: p.y * 16 + 8 }), near = (list) => list.sort((a, b) => Math.hypot(a.x - this.player.x, a.y - this.player.y) - Math.hypot(b.x - this.player.x, b.y - this.player.y))[0];
    const area = this.area, away = area ? at(z.backGate) : at(z.travelGate), ready = questProgress(G.state, q).ready;
    if (ready) return area ? away : at(z.board);
    if (['wear', 'craft', 'upgrade'].includes(q.goal.type)) return area ? away : at(z.forge);
    if (q.goal.type === 'reach') return away;
    if (q.goal.type === 'secret') return null; // it's a secret
    if (q.goal.type === 'clear') return area?.id === q.goal.area || (area && this.gateOpen && area.next) ? at(z.endGate) : away;
    const here = z.spawns.some((s) => s.monsterIds.includes(q.goal.monster)) || (q.goal.type === 'bring' && z.nodes.some((n) => n.material === q.goal.material));
    if (!here) return area && area.next && this.gateOpen ? at(z.endGate) : away;
    if (q.goal.type === 'kill') {
      const live = this.monsters.filter((m) => m.alive && m.def.id === q.goal.monster).map((m) => ({ x: m.x, y: m.y }));
      return near(live) || near(z.spawns.filter((s) => s.monsterIds.includes(q.goal.monster)).map((s) => ({ x: (s.area.x + s.area.w / 2) * 16, y: (s.area.y + s.area.h / 2) * 16 })));
    }
    if (q.goal.type === 'bring') return near(this.nodes.filter((n) => n.material === q.goal.material && n.sprite.visible).map((n) => ({ x: n.tx, y: n.ty }))) || null;
    return null;
  }

  pointArrow() {
    const t = this.questTarget(), d = t && Math.hypot(t.x - this.player.x, t.y - this.player.y);
    this.arrow.setVisible(!!t && d > 36);
    if (!t || d <= 36) return;
    const a = Math.atan2(t.y - this.player.y, t.x - this.player.x), r = 22 + Math.sin(this.time.now / 200) * 2;
    this.arrow.setPosition(this.player.x + Math.cos(a) * r, this.player.y + Math.sin(a) * r).setRotation(a);
  }

  zoneBanner(text, y = 40) {
    this.banner?.destroy();
    const t = this.banner = this.add.text(VIEW.width / 2, y, text, font({ fontSize: '12px', align: 'center', backgroundColor: '#000000bb', padding: { x: 8, y: 4 }, wordWrap: { width: 330 } }))
      .setOrigin(0.5).setScrollFactor(0).setDepth(210);
    this.tweens.add({ targets: t, alpha: 0, delay: 1800, duration: 700, onComplete: () => t.destroy() });
  }

  openTown(mode, tab) {
    if (this.inBattle || !this.scene.isActive()) return;
    this.player.setVelocity(0, 0);
    this.autosave();
    this.scene.pause();
    this.scene.launch(mode === 'training' ? 'Training' : 'Town', { mode, tab });
  }

  openSkills() {
    if (this.inBattle || !this.scene.isActive()) return;
    this.autosave(); this.scene.pause(); this.scene.launch('Skills', { from: 'World' });
  }

  // Townspeople. A gold mark means they have something new to say.
  buildPeople() {
    this.people = []; this.nearNpc = null;
    if (!isTown(this.zone.id)) return;
    for (const who of G.data.story.npcs) {
      // someone travelling with you is wherever you are resting
      const away = who.also && worldOf(who.also.town) === this.world_ && G.state.scenesSeen.includes(`${who.id}_joins`) ? who.also : who, n = { ...who, x: away.x, y: away.y };
      if ((away.town || TOWN) !== this.zone.id) continue;
      const x = n.x * 16 + 8, y = n.y * 16 + 8, sprite = this.add.sprite(x, y, 'sprites', frame(n.sprite)).setDepth(9).setScale(n.scale || 1);
      this.tweens.add({ targets: sprite, y: y - 1, duration: 700 + n.x * 13, yoyo: true, repeat: -1 });
      this.people.push({ ...n, px: x, py: y, sprite, mark: this.add.text(x, y - 12, '...', font({ fontSize: '10px', color: '#f2c94c', stroke: '#000', strokeThickness: 3 })).setOrigin(0.5, 1).setDepth(12) });
    }
  }

  talk(npc) {
    const l = lineFor(G.state, npc);
    G.state = heard(G.state, npc);
    this.afterTalk = npc.id === 'ysra' ? 'runesmith' : null;
    this.player.setVelocity(0, 0); this.autosave(); this.scene.pause();
    this.scene.launch('Talk', { lines: l.text.map((text) => ({ who: npc.id, text })) });
  }

  // Story scenes play in town, one at a time, when nothing else is going on.
  checkStory() {
    if (!isTown(this.zone.id) || this.leaving || this.inBattle || G.state.tutorial === 'active' || this.time.now < this.storyAfter) return false;
    const s = nextScene(G.state, G.data.story.scenes); if (!s) return false;
    G.state = seeScene(G.state, s.id); outfitTeam();
    if (s.id.endsWith('_joins')) this.joinedNow = s.id.replace('_joins', '');
    this.player.setVelocity(0, 0); this.autosave(); this.scene.pause();
    this.scene.launch('Talk', { title: s.title, lines: s.lines });
    this.storyAfter = this.time.now + 800;
    return true;
  }

  quickHeal() {
    if (this.inBattle || this.leaving || !this.scene.isActive()) return;
    const max = playerHp(), have = ['hp1', 'hp2'].filter((id) => potionCount(G.state, id) > 0), pick = have.map((id) => G.data.potions.find((p) => p.id === id))[0];
    if (!pick) return this.floatText(this.player.x, this.player.y, 'No healing potions', '#ff9a8a');
    const why = drinkProblem(G.state, pick, max); if (why) return this.floatText(this.player.x, this.player.y, why, '#a8a8b0');
    G.state = drink(G.state, pick, max); play('potion'); this.refreshHud(); this.floatText(this.player.x, this.player.y, `${pick.name}`, '#7cff8a');
  }

  // Allies walk a few steps behind you. In town they have their own spot, where you can talk to them.
  buildFollowers() {
    this.lineup = team().map((a) => a.id).join();
    this.trail = []; this.followers = (isTown(this.zone.id) ? [] : team()).map((a, i) => ({ id: a.id, gap: 11 * (i + 1), sprite: this.add.sprite(this.player.x - 12 * (i + 1), this.player.y, 'sprites', frame(a.sprite)).setDepth(9.5) }));
  }
  moveFollowers(moving) {
    if (moving) { this.trail.unshift({ x: this.player.x, y: this.player.y }); this.trail.length = Math.min(this.trail.length, 60); }
    for (const f of this.followers) {
      const p = this.trail[Math.min(f.gap, this.trail.length - 1)]; if (!p || this.trail.length <= f.gap) continue;
      if (Math.abs(p.x - f.sprite.x) > 0.3) f.sprite.setFlipX(p.x < f.sprite.x);
      f.sprite.setPosition(p.x, p.y - (moving && Math.floor(this.time.now / 130) % 2 ? 1 : 0));
    }
  }

  // Forge, store and gathering spots.
  buildPlaces() {
    const z = this.zone, at = (p) => ({ x: p.x * 16 + 8, y: p.y * 16 + 8 });
    this.nodes = z.nodes.map((n) => ({ ...n, tx: at(n).x, ty: at(n).y, sprite: this.add.sprite(at(n).x, at(n).y, 'sprites', frame(`node_${n.material}`)).setDepth(8) }));
    this.places = [];
    if (!z.forge) return;
    const sign = (p, text) => this.add.text(at(p).x, at(p).y - 26, text, font({ fontSize: '7px', stroke: '#000', strokeThickness: 2 })).setOrigin(0.5).setDepth(12);
    this.add.sprite(at(z.anvil).x, at(z.anvil).y, 'sprites', frame('anvil')).setDepth(5);
    this.add.sprite(at(z.crate).x, at(z.crate).y, 'sprites', frame('crate')).setDepth(5);
    this.add.sprite(at(z.boardPost).x, at(z.boardPost).y, 'sprites', frame('board')).setDepth(5);
    sign(z.board, 'QUESTS').setY(at(z.boardPost).y - 12);
    this.boardMark = this.add.text(at(z.boardPost).x, at(z.boardPost).y - 24, '!', font({ fontSize: '14px', stroke: '#000', strokeThickness: 3 })).setOrigin(0.5).setDepth(12);
    this.add.sprite(at(z.cauldron).x, at(z.cauldron).y, 'sprites', frame('cauldron')).setDepth(5);
    sign(z.apothecary, 'APOTHECARY');
    sign(z.forge, 'FORGE'); sign(z.shop, 'STORE'); sign(z.inn, 'INN');
    this.places = [{ mode: 'forge', ...at(z.forge) }, { mode: 'shop', ...at(z.shop) }, { mode: 'board', ...at(z.board) }, { mode: 'travel', ...at(z.travel) }, { mode: 'apothecary', ...at(z.apothecary) }];
    if (z.training) {
      for (const d of z.dummies) this.add.sprite(at(d).x, at(d).y, 'sprites', frame('mon_dummy')).setDepth(5);
      sign({ x: 25, y: z.dummies[0].y }, 'TRAINING').setY(at(z.dummies[0]).y - 14);
      this.places.push({ mode: 'training', ...at(z.training) });
    }
  }

  checkPlaces() {
    const near = this.places.find((p) => Math.hypot(this.player.x - p.x, this.player.y - p.y) < 10) || null;
    if (near && this.atPlace !== near) { this.atPlace = near; this.openTown(near.mode); return; }
    this.atPlace = near;
    const now = Date.now();
    for (const n of this.nodes) n.sprite.setVisible(nodeReady(G.state, n.id, now));
    this.nearNode = this.nodes.find((n) => n.sprite.visible && Math.hypot(this.player.x - n.tx, this.player.y - n.ty) < 20) || null;
    this.nearBush = !!this.bush && Math.hypot(this.player.x - this.bush.x, this.player.y - this.bush.y) < 22;
    if (this.nearBush) this.nearNode = null;
    this.nearNpc = this.people.find((p) => Math.hypot(this.player.x - p.px, this.player.y - p.py) < 20) || null;
    for (const p of this.people) p.mark.setVisible(p === this.nearNpc || hasNews(G.state, p)).setText(p === this.nearNpc ? p.name : '...').setFontSize(p === this.nearNpc ? 8 : 12);
    if (this.nearNpc) this.nearNode = null;
    this.touch.btnLabel.setText(this.nearNpc ? 'TALK' : this.nearBush ? 'LOOK' : this.nearNode ? 'TAKE' : 'HIT');
    if ((this.nearNode || this.nearBush) && !this.nodeTip) this.nodeTip = this.add.text(0, 0, '', font({ fontSize: '7px', stroke: '#000', strokeThickness: 2 })).setOrigin(0.5).setDepth(12);
    this.nodeTip?.setVisible(!!this.nearNode || this.nearBush);
    if (this.nearBush) this.nodeTip.setText(`Something moved... ${this.sys.game.device.input.touch ? 'LOOK' : 'Space'}`).setPosition(this.bush.x, this.bush.y - 13);
    if (this.nearNode) this.nodeTip.setText(`${G.data.materialsById[this.nearNode.material].name}: ${this.sys.game.device.input.touch ? 'TAKE' : 'Space'}`).setPosition(this.nearNode.tx, this.nearNode.ty - 13);
  }

  tryGather() {
    if (this.nearNpc && !this.leaving) { this.talk(this.nearNpc); return true; }
    if (this.nearBush && !this.leaving) { this.enterSecret(); return true; }
    const n = this.nearNode;
    if (!n || !nodeReady(G.state, n.id, Date.now())) return false;
    const first = G.state.path.gathered === 0;
    const { state, find } = gather(G.state, n, this.rng, Date.now());
    G.state = state;
    this.nearNode = null;
    this.refreshQuest();
    this.floatText(n.tx, n.ty, `+${find.qty} ${QUALITIES[find.quality]} ${G.data.materialsById[find.id].name}`, '#9ad08a');
    play('gather');
    if (first) this.zoneBanner('Take materials to the FORGE in town to make gear.', 72);
    this.autosave();
    return true;
  }

  floatText(x, y, text, color) {
    const t = this.add.text(x, y - 8, text, font({ fontSize: '9px', color, stroke: '#000', strokeThickness: 3 })).setOrigin(0.5).setDepth(205);
    this.tweens.add({ targets: t, y: y - 32, alpha: 0, delay: 500, duration: 900, onComplete: () => t.destroy() });
  }

  levelUpFx() {
    this.zoneBanner(`LEVEL UP!  You are level ${G.state.level}`, 78);
    const ring = this.add.circle(this.player.x, this.player.y, 6).setStrokeStyle(3, 0xf2c94c).setDepth(11);
    this.tweens.add({ targets: ring, scale: 6, alpha: 0, duration: 900, onComplete: () => ring.destroy() });
    if (G.state.skillPoints) this.time.delayedCall(2600, () => this.zoneBanner(`${G.state.skillPoints} skill point${G.state.skillPoints > 1 ? 's' : ''} to spend: open HERO`, 78));
  }

  openMenu() {
    if (this.scene.isActive('Settings')) return;
    this.autosave();
    this.scene.pause();
    this.scene.launch('Settings', { from: 'World' });
  }

  attack() {
    if (!this.scene.isActive() || this.inBattle || this.tryGather() || this.time.now < this.safeUntil) return;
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
    tutorialEvent(`battle_start:${opener || 'none'}`);
    const pack = gatherPack(this.monsters, mon, 400).sort((a, b) => a.slot - b.slot); // the whole squad joins in, leader first
    for (const m of pack) m.def = this.fit(m.plain, m.spawn, m.elite, m.leads); // you may have leveled since they appeared
    this.pendingPack = pack;
    this.player.setVelocity(0, 0);
    this.monGroup.setVelocity(0, 0);
    this.cameras.main.flash(180, 255, 255, 255);
    this.time.delayedCall(200, () => {
      this.scene.pause();
      this.scene.launch('Battle', { enemies: pack.map((m) => m.def), opener, theme: this.zone.theme === 'rift' ? 'rift' : this.zone.pal || this.zone.theme });
    });
  }

  onBattleEnd(data) {
    if (!data || !this.inBattle) return;
    this.inBattle = false;
    const pack = this.pendingPack || [];
    this.pendingPack = null;
    if (data.levels) this.levelUpFx(data.levels);
    if (data.result === 'won') {
      tutorialEvent('battle_won');
      for (const m of pack) {
        m.alive = false; m.sprite.disableBody(true, true); m.label?.setVisible(false);
        if (this.area?.isSecret) continue;
        this.time.delayedCall(m.spawn.respawnMs || RESPAWN_MS, () => this.respawn(m));
      }
      if (pack[0]?.spawn.guardian) this.openGate();
    } else if (data.result === 'lost') {
      const inn = this.town.inn;
      this.travelTo(this.town.id, { x: inn.x * 16 + 8, y: inn.y * 16 + 8 });
      return;
    }
    this.safeUntil = this.time.now + 1500;
    this.refreshHud();
    this.autosave();
  }

  leaderOf(m) { return this.monsters.filter((x) => x.packId === m.packId && x.alive).sort((a, b) => a.slot - b.slot)[0] || null; }
  postOf(m, lead) {
    const back = lead.sprite.flipX ? 1 : -1, row = this.monsters.filter((x) => x.packId === m.packId && x.alive && x.slot < m.slot).length;
    return { x: lead.x + back * 13, y: lead.y + (row % 2 ? -9 : 9) };
  }

  respawn(m) {
    const lead = this.leaderOf(m); if (lead && lead !== m && Math.hypot(lead.x - this.player.x, lead.y - this.player.y) >= 60) { m.alive = true; m.sprite.enableBody(true, lead.x, lead.y, true, true); return; }
    let p = this.randomOpenTile(m.spawn.area);
    for (let i = 0; i < 20 && Math.hypot(p.x - this.player.x, p.y - this.player.y) < 60; i++) p = this.randomOpenTile(m.spawn.area); // never on top of the player
    m.alive = true; m.sprite.enableBody(true, p.x, p.y, true, true); m.label?.setVisible(true);
  }

  autosave() {
    if (G.tutorialReset || this.leaving || !this.player) return;
    G.state.pos = { zone: this.zone.id, x: Math.round(this.player.x), y: Math.round(this.player.y) };
    G.state.rngState = this.rng.state();
    save();
  }

  // Leave this map. The new one opens fresh, with its monsters back.
  travelTo(id, at = null) {
    if (this.leaving) return;
    this.autosave();
    this.leaving = true;
    G.state.rngState = this.rng.state();
    G.state.pos = { zone: id, x: at ? Math.round(at.x) : null, y: at ? Math.round(at.y) : null };
    save();
    this.player.setVelocity(0, 0); this.monGroup.setVelocity(0, 0);
    this.cameras.main.fadeOut(180);
    this.time.delayedCall(200, () => this.scene.restart());
  }

  at(p) { return { x: p.x * 16 + 8, y: p.y * 16 + 8 }; }

  buildGates() {
    const z = this.zone, put = (p, key) => this.add.sprite(this.at(p).x, this.at(p).y, 'sprites', frame(key)).setDepth(7);
    const sign = (p, text, dy = -13) => this.add.text(this.at(p).x, this.at(p).y + dy, text, font({ fontSize: '7px', align: 'center', stroke: '#000', strokeThickness: 2 })).setOrigin(0.5, 1).setDepth(12);
    if (z.travelGate) { put(z.travelGate, 'gate_open'); sign(z.travelGate, z.id === TOWN ? 'EAST GATE' : 'GATE').setX(this.at(z.travelGate).x - 14); }
    if (!this.area) return;
    put(z.backGate, 'gate_open'); sign(z.backGate, this.sub() ? 'LEAVE' : 'TOWN').setX(this.at(z.backGate).x + 4);
    const open = this.emptied || (!this.sub() && isCleared(G.state, z.id));
    this.endGate = put(z.endGate, open ? 'gate_open' : 'gate_closed');
    this.endSign = sign(z.endGate, open ? this.nextName() : 'LOCKED').setX(this.at(z.endGate).x - 6);
    this.gateOpen = open;
    const e = this.at(z.endGate);
    this.gateWall = this.physics.add.staticImage(e.x, e.y, 'sprites', frame('gate_closed')).setVisible(false);
    this.gateWall.body.enable = !open;
    this.physics.add.collider(this.player, this.gateWall);
    if (z.riftGate) { this.riftSprite = put(z.riftGate, 'rift_gate'); sign(z.riftGate, 'RIFT').setColor('#7af0c8'); this.tweens.add({ targets: this.riftSprite, alpha: 0.55, duration: 900, yoyo: true, repeat: -1 }); }
  }

  sub() { return this.area.isRift || this.area.isSecret; }

  // The bush only stirs when you are near, so you have to be curious.
  buildSecret() {
    if (!this.area || this.sub()) return;
    const s = secretSpot(G.state, zoneFor, this.world_);
    if (s?.area !== this.area.id) return;
    const p = this.at(s), sprite = this.add.sprite(p.x, p.y, 'sprites', frame('secret_bush')).setDepth(8);
    this.bush = { ...p, def: s.def, sprite };
    this.time.addEvent({ delay: 1100, loop: true, callback: () => {
      if (!this.scene.isActive() || Math.hypot(this.player.x - p.x, this.player.y - p.y) > 170) return;
      this.tweens.add({ targets: sprite, angle: { from: -11, to: 11 }, duration: 70, yoyo: true, repeat: 3, onComplete: () => sprite.setAngle(0) });
      for (let i = 0; i < 5; i++) { const l = this.add.rectangle(p.x - 6 + i * 3, p.y - 4, 3, 3, i % 2 ? 0xffd1e8 : 0xc8f08a).setDepth(9); this.tweens.add({ targets: l, y: p.y - 18, x: l.x + (i - 2) * 6, alpha: 0, duration: 800, onComplete: () => l.destroy() }); }
    } });
  }

  enterSecret() {
    G.state.secretOpen = true;
    G.state.subReturn = { x: Math.round(this.player.x), y: Math.round(this.player.y) };
    this.travelTo(this.bush.def.id);
  }

  // The last gate of a world leads to the next world's town once the story opens it.
  beyond() { const t = TOWNS.find((x) => x.world === this.world_ + 1); return t && worldOpen(G.state, t.world) ? zoneFor(t.id) : this.town; }
  nextName() { return this.sub() ? 'EXIT' : this.area.next || (this.beyond() === this.town ? 'TOWN' : this.beyond().name); }

  openGate() {
    const first = !this.area.isSecret && !isCleared(G.state, this.area.id);
    if (!this.area.isSecret) G.state = clearArea(G.state, this.area.id);
    play('gate');
    this.gateOpen = true; this.gateWall.body.enable = false;
    this.endGate.setFrame(frame('gate_open')); this.endSign.setText(this.nextName());
    const text = this.area.isSecret ? 'The hollow is quiet. The way out is open.' : this.area.isRift ? `The rift is quiet. The way out is open.${depthOf(G.state, this.area.id) > G.state.riftAt ? `\nDepth ${G.state.riftAt + 1} is unlocked!` : ''}`
      : !this.area.next ? (first ? `WORLD ${this.world_} CLEARED!\nTell the QUESTS board in ${this.town.name}.` : 'The gate is open.')
        : first ? `AREA ${this.area.id} CLEARED!\nThe gate to ${this.area.next} is open.` : 'The gate is open.';
    this.time.delayedCall(this.banner?.active ? 2600 : 0, () => { if (!this.leaving) this.zoneBanner(text, 100); });
  }

  checkGates() {
    const z = this.zone, near = (p, d = 13) => p && Math.hypot(this.player.x - this.at(p).x, this.player.y - this.at(p).y) < d;
    if (!this.area || this.leaving) return;
    const parent = () => { if (this.area.isSecret) return this.travelTo(this.area.parent, G.state.subReturn); const p = zoneFor(this.area.parent).riftGate; this.travelTo(this.area.parent, { x: p.x * 16 + 8, y: p.y * 16 + 28 }); };
    const home = (t = this.town) => this.travelTo(t.id, this.at({ x: t.travel.x - 2, y: t.travel.y }));
    if (near(z.backGate, 11)) return this.sub() ? parent() : home();
    if (this.gateOpen && near(z.endGate)) return this.sub() ? parent() : this.area.next ? this.travelTo(this.area.next) : home(this.beyond());
    const atRift = near(z.riftGate);
    if (atRift && !this.gateAsk) this.askRift();
    if (!atRift) this.gateAsk = false;
  }

  askRift() {
    this.gateAsk = true;
    G.state = findRift(G.state, this.area.rift);
    this.openTown('rift');
  }

  checkInn() {
    if (!this.zone.inn) return;
    const inn = { x: this.zone.inn.x * 16 + 8, y: this.zone.inn.y * 16 + 8 };
    const near = Math.hypot(this.player.x - inn.x, this.player.y - inn.y) < 10;
    if (near && !this.atInn) {
      Object.assign(G.state, restAtInn(G.state, { zone: this.zone.id, x: inn.x, y: inn.y }));
      this.refreshHud(); this.autosave();
      this.zoneBanner('You rest at the inn. HP and MP restored.', 66);
      tutorialEvent('rested');
    }
    this.atInn = near;
  }

  update(time) {
    if (this.leaving) return;
    this.followPlayer();
    if (this.inBattle) return;
    this.checkInn();
    this.checkPlaces();
    this.checkGates();
    if (this.leaving || !this.scene.isActive() || this.checkStory()) return;
    this.pointArrow();
    if (G.state.tutorial === 'active') {
      if (Math.hypot(this.player.x - this.startPos.x, this.player.y - this.startPos.y) > 32) tutorialEvent('moved');
      if (this.monsters.some((m) => m.alive && Math.hypot(m.x - this.player.x, m.y - this.player.y) < 72)) tutorialEvent('near_monster');
    }
    const k = this.keys, t = this.touch.vec;
    let vx = (k.D.isDown || k.RIGHT.isDown ? 1 : 0) - (k.A.isDown || k.LEFT.isDown ? 1 : 0);
    let vy = (k.S.isDown || k.DOWN.isDown ? 1 : 0) - (k.W.isDown || k.UP.isDown ? 1 : 0);
    if (!vx && !vy && (t.x || t.y)) { vx = t.x; vy = t.y; }
    const len = Math.hypot(vx, vy);
    if (len > 1) { vx /= len; vy /= len; }
    this.player.setVelocity(vx * SPEED, vy * SPEED);
    this.moveFollowers(len > 0.1);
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

    const seen = new Set(); // one of them notices you: the whole squad comes
    if (time > this.safeUntil) for (const m of this.monsters) if (m.alive && shouldChase({ area: m.spawn.area, player: this.player, monster: m.sprite, range: CHASE_RANGE })) seen.add(m.packId);
    for (const m of this.monsters) {
      if (!m.alive) continue;
      const s = m.sprite;
      const a = m.spawn.area, inArea = s.x > a.x * 16 && s.x < (a.x + a.w) * 16 && s.y > a.y * 16 && s.y < (a.y + a.h) * 16;
      const lead = this.leaderOf(m), post = lead && lead !== m && this.postOf(m, lead);
      if (seen.has(m.packId)) {
        this.physics.moveToObject(s, this.player, CHASE_SPEED);
      } else if (post) { // keep formation behind the leader
        const d = Math.hypot(post.x - s.x, post.y - s.y);
        if (d > 3) this.physics.moveTo(s, post.x, post.y, Math.min(CHASE_SPEED, 14 + d * 3)); else s.setVelocity(0, 0);
      } else if (!inArea) {
        this.physics.moveTo(s, (a.x + a.w / 2) * 16, (a.y + a.h / 2) * 16, MON_SPEED);
      } else if (time > m.nextTurn) {
        m.nextTurn = time + 900 + this.rng.int(0, 1400);
        if (this.rng.chance(0.35)) s.setVelocity(0, 0);
        else { const ang = this.rng.next() * Math.PI * 2; s.setVelocity(Math.cos(ang) * MON_SPEED, Math.sin(ang) * MON_SPEED); }
      }
      s.setFlipX(s.body.velocity.x < 0);
      m.label?.setPosition(s.x, s.y - 12);
    }
  }
}
