// One window for the hero sheet, gear, materials, the forge and the general store.
import { G, classOf, playerStats, frame, font, save, GRADE_COLOR, homeTown, worldNow, team, allAllies } from '../game.js';
import { deriveStats } from '../../rules/stats.js';
import { createRng } from '../../rules/rng.js';
import { xpToNext, LEVEL_CAP } from '../../rules/leveling.js';
import * as C from '../../rules/crafting.js';
import * as S from '../../rules/shop.js';
import { inReach, worldOpen } from '../../rules/worlds.js';
import { viewAs, withView, allyStats, allySkills, allyRank, bench } from '../../rules/team.js';
import { AREAS, mobsOf, TOWNS, isTown, areaOf, isCleared, isUnlocked } from '../../rules/areas.js';
import { depthLevels, depthOf, recommendedDepth, paced, SECTION_SHARE } from '../../rules/depths.js';
import { evolve, evolveProblem, nextEvolution, itemName } from '../../rules/evolve.js';
import { shelfItems, buyShelf, payRestock, restockCost } from '../../rules/shelf.js';
import { wearBest, wornBehind, reforgeAll, reforgeAllCost, junk, salvageJunk } from '../../rules/tidy.js';
import { bestStats, suits } from '../../rules/advice.js';
import * as R from '../../rules/runes.js';
import { play } from '../sound.js';
import * as P from '../../rules/potions.js';
import * as Q from '../../rules/quests.js';
import { diffOf } from '../../rules/difficulty.js';
import { button } from '../ui/button.js';
import { timingBar } from '../ui/TimingBar.js';

const TABS = { hero: ['Hero', 'Gear', 'Potions', 'Materials', 'Quests', 'Story'], apothecary: ['Buy potions', 'Brew', 'Potions'], board: ['Quests'], travel: ['World 1', 'World 2'], rift: ['Rift'], forge: ['Forge', 'Gear', 'Evolve', 'Materials', 'Guide'], shop: ['Buy gear', 'Lucky shelf', 'Buy materials', 'Sell'], runesmith: ['Runesmith', 'Runes'] };
const title = (mode) => ({ hero: 'Hero', forge: `${homeTown().name} Forge`, shop: 'General Store', apothecary: 'Apothecary', board: `${homeTown().name} Quest Board`, travel: 'Where to?', rift: 'Rift Gate', runesmith: 'Ysra the Runesmith' }[mode]);
const tabsOf = (mode) => (mode === 'forge' && worldOpen(G.state, 2) ? ['Forge', 'Gear', 'Evolve', 'Runes', 'Materials', 'Guide'] : mode === 'hero' && allAllies().length ? ['Hero', 'Team', ...TABS.hero.slice(1)] : TABS[mode]);
const LABEL = { power: 'Power', def: 'Defense', mdef: 'Magic def', hp: 'HP', mp: 'MP', speed: 'Speed', crit: 'Crit', block: 'Block', parry: 'ms parry' };
const PAGE = 9, LX = 14, RX = 214, DIM = '#a8a8b0';

const statText = (st) => Object.entries(st).map(([k, v]) => `+${k === 'crit' || k === 'block' ? `${Math.round(v * 100)}%` : v} ${LABEL[k] || k}`).join('  ');

export const goalText = (q) => {
  const g = q.goal, mon = G.data.monsters.find((m) => m.id === g.monster);
  return { kill: () => `Defeat ${g.n > 1 ? `${g.n} ` : ''}${g.n > 1 ? `${mon?.name}s`.replace(/fs$/, 'ves') : mon?.name}`, bring: () => `Bring ${g.n} ${G.data.materialsById[g.material]?.name}`,
    wear: () => (g.slots.length > 1 ? `Wear gear: ${g.slots.join(', ')}` : `Forge or buy a ${g.slots[0]}, then wear it`), craft: () => `Forge an ${['', 'Uncommon', 'Rare', 'Epic'][g.grade]} or better item`, upgrade: () => `Upgrade any gear to +${g.plus}`, secret: () => 'Find what is hiding behind the rustling bush', clear: () => `Beat the guardian of area ${g.area}`, reach: () => `Travel to ${TOWNS.find((t) => t.id === g.zone).name}` }[g.type]();
};

export class TownScene extends Phaser.Scene {
  constructor() { super('Town'); }

  create({ mode = 'hero', tab } = {}) {
    this.mode = mode; this.tab = tab || (mode === 'travel' ? `World ${worldOpen(G.state, 2) ? Q.mainQuest(G.state, G.data.quests)?.world || worldNow() : 1}` : tabsOf(mode)[0]); this.who = null;
    this.sel = null; this.page = 0; this.prefer = 'best'; this.msg = ''; this.busy = false; this.armed = null; this.result = null; this.levels = 0; this.runeSlot = 0; this.runeId = null; this.runeRank = 1;
    this.depth = 0;
    this.rng = createRng((G.state.rngState ^ Date.now()) >>> 0);
    this.input.keyboard.on('keydown-ESC', () => this.close());
    this.draw();
  }

  close() {
    if (this.busy) return;
    save(); this.scene.stop(); this.scene.resume('World', { townLevels: this.levels });
  }

  t(x, y, s, o = {}) { return this.add.text(x, y, s, font({ fontSize: '9px', ...o })); }
  btn(x, y, w, label, fn, enabled = true) { return button(this, x, y, w, 20, label, () => { if (!this.busy) fn(); }, { enabled, size: '9px' }); }
  // Run a rules change; a refused one shows its reason instead of breaking the screen.
  act(fn) {
    this.bad = false;
    try { fn(); save(); } catch (e) { this.msg = e.message; this.bad = true; }
    this.armed = null; this.draw();
  }
  title(item) { return `${itemName(item, G.data.recipesById[item.recipe])}${item.lv ? ` Lv${item.lv}` : ''}${item.plus ? ` +${item.plus}` : ''}`; }

  draw() {
    this.children.removeAll(true);
    this.add.rectangle(0, 0, 480, 270, 0x05060a, 0.85).setOrigin(0).setInteractive();
    this.add.rectangle(240, 135, 472, 262, 0x10131c).setStrokeStyle(2, 0xd8b45a);
    this.t(LX, 9, title(this.mode), { fontSize: '12px', color: '#f2c94c' });
    this.t(400, 11, `${G.state.gold} gold`, { color: '#f2c94c' }).setOrigin(1, 0);
    this.btn(438, 16, 56, 'Close', () => this.close());
    const tw = Math.min(98, 452 / tabsOf(this.mode).length);
    tabsOf(this.mode).forEach((name, i) => {
      const b = this.btn(LX + tw / 2 + i * tw, 38, tw - 4, name, () => { this.tab = name; this.sel = null; this.page = 0; this.msg = ''; this.armed = null; this.draw(); });
      if (name === this.tab) { b.bg.setStrokeStyle(2, 0xf2c94c); b.t.setColor('#f2c94c'); }
    });
    ({ Hero: () => this.drawHero(), Gear: () => this.drawGear(), Materials: () => this.drawMaterials(), Forge: () => this.drawForge(), Quests: () => this.drawQuests(), Story: () => this.drawStory(), Team: () => this.drawTeam(), 'World 1': () => this.drawTravel(1), 'World 2': () => this.drawTravel(2), Rift: () => this.drawRift(), Evolve: () => this.drawEvolve(), Guide: () => this.drawGuide(), Runes: () => this.drawRunes(), Runesmith: () => this.drawRunesmith(), 'Lucky shelf': () => this.drawShelf(), 'Buy potions': () => this.drawPotions('buy'), Brew: () => this.drawPotions('brew'), Potions: () => this.drawPotions('bag'),
      'Buy gear': () => this.drawBuyGear(), 'Buy materials': () => this.drawBuyMaterials(), Sell: () => this.drawGear() })[this.tab]();
    if (this.msg) this.t(RX, this.tab === 'Gear' && this.mode === 'forge' ? 211 : 250, this.msg, { color: this.bad ? '#ffb38a' : '#9ad08a' }).setOrigin(0, 0.5);
    if (this.result) this.drawResult();
  }

  // Left-hand list. rows: [{ key, icon, text, color }]
  list(rows, empty) {
    const swap = this.tab === 'Gear' && allAllies().length > 0, per = this.tab === 'Gear' ? (swap ? 5 : 6) : PAGE; // the Gear tab keeps room for its one-tap buttons
    if (!rows.length) { this.t(LX, 60, empty, { color: DIM, wordWrap: { width: 185 } }); return null; }
    if (!rows.some((r) => r.key === this.sel)) this.sel = rows[0].key;
    const pages = Math.ceil(rows.length / per); this.page = Math.min(this.page, pages - 1);
    rows.slice(this.page * per, (this.page + 1) * per).forEach((r, i) => {
      const y = (swap ? 82 : 62) + i * 20, on = r.key === this.sel;
      const bg = this.add.rectangle(LX, y, 190, 19, on ? 0x3a4160 : 0x1a1d29).setOrigin(0, 0.5).setInteractive({ useHandCursor: true });
      if (on) bg.setStrokeStyle(1, 0xf2c94c);
      bg.on('pointerdown', () => { if (this.busy || this.result) return; this.sel = r.key; this.msg = ''; this.armed = null; this.draw(); });
      if (r.icon) this.add.sprite(LX + 10, y, 'sprites', frame(`icon_${r.icon}`));
      this.t(LX + 21, y, r.text, { fontSize: '8px', color: r.color }).setOrigin(0, 0.5);
    });
    if (pages > 1) {
      this.btn(LX + 24, 250, 46, 'Prev', () => { this.page = (this.page + pages - 1) % pages; this.draw(); });
      this.t(LX + 95, 250, `${this.page + 1} / ${pages}`, { color: DIM }).setOrigin(0.5);
      this.btn(LX + 166, 250, 46, 'Next', () => { this.page = (this.page + 1) % pages; this.draw(); });
    }
    return this.sel;
  }

  drawHero() {
    const s = G.state, cls = classOf(), full = playerStats(), bare = deriveStats(cls, s.level, s.alloc), max = s.level >= LEVEL_CAP;
    this.add.sprite(46, 92, 'sprites', frame(`hero_${cls.id}_down0`)).setScale(3.5);
    this.t(86, 60, s.name, { fontSize: '12px' });
    if (R.isRunesmith(s)) this.t(276, 63, `Runesmith ${s.second.level}`, { fontSize: '8px', color: '#7af0f8' }).setOrigin(1, 0);
    this.t(86, 76, `Level ${s.level} ${cls.name}`, { fontSize: '14px', color: '#f2c94c' });
    this.add.rectangle(86, 102, 190, 12, 0x2a2410).setOrigin(0, 0.5).setStrokeStyle(1, 0x8a7a4a);
    this.add.rectangle(86, 102, 190 * (max ? 1 : Math.min(1, s.xp / xpToNext(s.level))), 12, 0xf2c94c).setOrigin(0, 0.5);
    this.t(86, 111, max ? 'Highest level in this version' : `${s.xp} / ${xpToNext(s.level)} XP.  ${xpToNext(s.level) - s.xp} to go.`);
    const next = cls.skills.map((id) => G.data.skills.find((k) => k.id === id)).find((k) => k.unlock > s.level);
    this.t(14, 132, max ? '' : `Next level: ${cls.mainStats.map((m) => `+1 ${m}`).join(', ')}, more HP, a full heal and 1 skill point.`, { fontSize: '8px', color: '#9ad08a', wordWrap: { width: 270 } });
    this.t(14, 156, next ? `Next skill: ${next.name} at level ${next.unlock}.` : 'All skills learned.', { fontSize: '8px', color: '#9ad08a' });
    this.t(14, 176, `Gathering level ${C.profLevel(s.professions.gathering)}: better quality finds`, { fontSize: '8px' });
    this.t(14, 189, `Smithing level ${C.profLevel(s.professions.smithing)}: better forging odds.  Alchemy level ${C.profLevel(s.professions.alchemy)}`, { fontSize: '8px' });
    this.t(14, 204, `Difficulty: ${diffOf(s).name}   (change it in the Menu)`, { fontSize: '8px', color: diffOf(s).color });
    this.btn(74, 230, 120, `Skills${s.skillPoints ? ` (${s.skillPoints} to spend)` : ''}`, () => { save(); this.scene.stop(); this.scene.launch('Skills', { from: 'World' }); });
    if (s.items.some((i) => C.isEquipped(s, i.id) && C.itemLevel(i, G.data.recipesById[i.recipe]) < s.level - 2)) this.t(14, 248, 'Your gear is behind your level. Reforge it at the FORGE (Gear tab).', { fontSize: '8px', color: '#ffb35c' });
    this.t(300, 60, 'Stats', { color: '#f2c94c' }); this.t(466, 60, 'from gear', { fontSize: '8px', color: DIM }).setOrigin(1, 0);
    const rows = [['Max HP', 'maxHp'], ['Max MP', 'maxMp'], ['Attack', 'atk'], ['Magic', 'matk'], ['Defense', 'def'], ['Magic def', 'mdef'], ['Speed', 'speed'], ['Crit', 'crit']];
    const guard = C.blockBonus(C.gearTotals(s, G.data.recipesById));
    if (guard.block) this.t(300, 224, `Good blocks stop ${Math.round(guard.block * 100)}% more`, { fontSize: '8px', color: '#7cdb7c' });
    if (guard.parryMs) this.t(300, 224, `Parry line ${Math.round((guard.parryMs / 35) * 100)}% wider`, { fontSize: '8px', color: '#7cdb7c' });
    rows.forEach(([label, k], i) => {
      const y = 78 + i * 18, pct = (v) => (k === 'crit' ? `${Math.round(v * 1000) / 10}%` : `${v}`), d = full[k] - bare[k];
      this.t(300, y, label); this.t(412, y, pct(full[k])).setOrigin(1, 0);
      if (d > 0.0001) this.t(466, y, `+${pct(d)}`, { color: '#7cdb7c' }).setOrigin(1, 0);
    });
  }

  // One screen for buying, brewing and drinking.
  drawPotions(mode) {
    const s = G.state, stats = playerStats(), diff = diffOf(s);
    const rows = G.data.potions.filter((p) => mode !== 'bag' || P.potionCount(s, p.id) > 0);
    const why = (p) => (mode === 'buy' ? P.buyPotionProblem(s, p) : mode === 'brew' ? P.brewProblem(s, p) : P.drinkProblem(s, p, stats));
    const id = this.list(rows.map((p) => ({ key: p.id, icon: p.icon, text: `${p.name}  x${P.potionCount(s, p.id)}`, color: why(p) ? '#8a8a92' : '#f1e6c8' })), 'No potions. Buy or brew some at the APOTHECARY, in town.');
    if (id == null) return;
    const p = G.data.potions.find((x) => x.id === id), problem = why(p);
    this.t(RX, 58, p.name, { fontSize: '12px', color: '#f2c94c' });
    this.t(RX, 76, p.text, { wordWrap: { width: 252 } });
    this.t(RX, 102, `You have ${P.potionCount(s, p.id)} of ${P.CARRY}.${p.level > 1 ? `  Needs level ${p.level}.` : ''}`, { fontSize: '8px', color: DIM });
    if (mode === 'brew') {
      this.needsText(p.needs, RX, 122);
      this.t(RX, 164, `Alchemy level ${C.profLevel(s.professions.alchemy)}: ${Math.round(P.doubleChance(s) * 100)}% chance to make two.\nUses your lowest quality materials.`, { fontSize: '8px', color: DIM });
    }
    if (mode === 'bag') this.t(RX, 122, 'Healing and mana potions work here too. In battle, open Items; using one takes your turn.', { fontSize: '8px', color: DIM, wordWrap: { width: 252 } });
    const label = { buy: `Buy: ${P.potionPrice(p, diff)} gold`, brew: 'Brew', bag: 'Drink' }[mode];
    this.btn(RX + 126, 228, 252, problem ? `${label} (${problem.toLowerCase()})` : label, () => this.act(() => {
      play(mode === 'buy' ? 'coin' : 'potion');
      if (mode === 'buy') { G.state = P.buyPotion(G.state, p); this.msg = `Bought 1 ${p.name}.`; }
      if (mode === 'brew') { const x = P.brew(G.state, p, this.rng); G.state = x.state; this.msg = x.made > 1 ? `Lucky! Made 2 of ${p.name}.` : `Made 1 ${p.name}.`; }
      if (mode === 'bag') { G.state = P.drink(G.state, p, stats); this.msg = 'You feel better.'; }
    }), !problem);
  }

  // Every scene you have seen, to read again.
  drawStory() {
    const seen = G.data.story.scenes.filter((x) => G.state.scenesSeen.includes(x.id));
    const id = this.list(seen.map((x) => ({ key: x.id, text: x.title, color: '#f1e6c8' })), 'The story starts in Millbrook.');
    if (id == null) return;
    const sc = seen.find((x) => x.id === id);
    this.t(RX, 58, sc.title, { fontSize: '12px', color: '#f2c94c' });
    this.t(RX, 78, sc.lines[0].text, { wordWrap: { width: 252 }, lineSpacing: 2, color: '#c8c8d0' });
    this.t(RX, 190, 'Talk to people in town too. They have new things to say as the story moves.', { fontSize: '8px', color: DIM, wordWrap: { width: 252 } });
    this.btn(RX + 126, 228, 252, 'Watch again', () => { this.scene.pause(); this.scene.launch('Talk', { from: 'Town', title: sc.title, lines: sc.lines }); });
  }

  ally() { return allAllies().find((a) => a.id === this.who) || null; }
  view() { return viewAs(G.state, this.ally()); }
  setView(v) { G.state = withView(G.state, this.ally(), v); }

  drawTeam() {
    const s = G.state, byId = G.data.recipesById, skills = Object.fromEntries(G.data.skills.map((x) => [x.id, x])), going = team().map((a) => a.id);
    const id = this.list(allAllies().map((a) => ({ key: a.id, icon: a.icon, text: `${a.name}  Lv ${s.level}  ${going.includes(a.id) ? 'WITH YOU' : 'RESTING'}`, color: going.includes(a.id) ? '#7cdb7c' : '#a8a8b0' })), '');
    const a = allAllies().find((x) => x.id === id), st = allyStats(s, a, byId), rank = allyRank(s.level);
    this.add.sprite(46, 130, 'sprites', frame(a.sprite)).setScale(4);
    this.t(84, 104, a.text, { fontSize: '8px', wordWrap: { width: 122 }, lineSpacing: 1 });
    this.t(LX, 176, 'Allies are always your level and start every fight rested. More of you means more enemies, and tougher guardians.', { fontSize: '8px', color: DIM, wordWrap: { width: 190 }, lineSpacing: 1 });
    this.btn(LX + 95, 228, 190, going.includes(id) ? `Ask ${a.name} to rest` : `Bring ${a.name} along`, () => this.act(() => { G.state = bench(G.state, id); }));
    this.t(RX, 56, a.name, { fontSize: '12px', color: '#f2c94c' }); this.t(RX + 44, 59, a.role, { fontSize: '8px', color: DIM });
    [['HP', st.maxHp], ['MP', st.maxMp], ['Attack', st.atk], ['Defense', st.def], ['Magic def', st.mdef], ['Speed', st.speed]].forEach(([l, v], i) => this.t(RX + (i % 3) * 86, 74 + Math.floor(i / 3) * 12, `${l} ${v}`, { fontSize: '8px' }));
    this.t(RX, 100, `Skills (rank ${rank}, grows with your level)`, { fontSize: '8px', color: '#f2c94c' });
    const known = allySkills(a, s.level, skills).map((x) => x.id);
    a.skills.forEach((k, i) => { const x = skills[k], on = known.includes(k); this.t(RX, 113 + i * 14, `${x.name}${on ? '' : ` (level ${x.unlock})`}: ${x.description}`, { fontSize: '7px', color: on ? '#f1e6c8' : '#6a6a70', wordWrap: { width: 252 } }); });
    this.btn(RX + 126, 228, 252, `${a.name}'s gear`, () => { this.who = a.id; this.tab = 'Gear'; this.sel = null; this.page = 0; this.draw(); });
  }

  // Bonus stats in green when they help this class, grey when they don't.
  bonusLine(item, classId, x, y, center = false) {
    if (!item.affixes.length) return;
    const parts = [['Bonus:', DIM], ...item.affixes.map((a) => [statText({ [a.stat]: a.value }), suits(classId, a.stat) ? '#7cdb7c' : '#8a8a92'])];
    const made = []; let w = 0;
    for (const [text, color] of parts) { const t = this.t(x + w, y, text, { fontSize: '8px', color }); made.push(t); w += t.width + 7; }
    if (center) made.forEach((t) => { t.x -= (w - 7) / 2; });
  }

  // How forging works, using this hero's own numbers.
  drawGuide() {
    const s = G.state, cls = classOf(), smithing = C.profLevel(s.professions.smithing), cap = diffOf(s).forgeMax, gold = '#f2c94c';
    this.t(LX, 56, '1. Forge: this decides the grade', { color: gold });
    this.t(LX, 69, `Three things raise your odds: hitting the center on all three hammer taps, better quality materials, and your Smithing level (now ${smithing}). Forging anything raises Smithing.`, { fontSize: '8px', wordWrap: { width: 214 }, lineSpacing: 1 });
    this.t(LX, 116, 'Your odds with Standard materials', { fontSize: '8px', color: DIM });
    const names = C.GRADES.slice(0, cap + 1), col = 150 / names.length;
    names.forEach((g, i) => this.t(LX + 66 + i * col, 128, ['Com', 'Unc', 'Rare', 'Epic', 'Leg', 'Myth'][i], { fontSize: '7px', color: GRADE_COLOR[i] }));
    [['All missed', 0], ['Average', 15], ['All perfect', 30]].forEach(([label, anvil], r) => {
      this.t(LX, 140 + r * 12, label, { fontSize: '8px' });
      C.gradeChances({ avg: 1, smithing, anvil, cap }).slice(0, cap + 1).forEach((p, i) => this.t(LX + 66 + i * col, 140 + r * 12, `${p > 0 && p < 0.01 ? '<1' : Math.round(p * 100)}%`, { fontSize: '8px', color: p > 0 ? GRADE_COLOR[i] : '#5a5a64' }));
    });
    this.t(LX, 182, `${diffOf(s).name} difficulty can reach ${C.GRADES[cap]}.`, { fontSize: '8px', color: diffOf(s).color });
    this.t(LX, 200, 'Tip: use Best quality for gear you will keep, and Lowest quality when you only want to raise Smithing.', { fontSize: '8px', color: '#9ad08a', wordWrap: { width: 214 }, lineSpacing: 1 });
    const X = 244, W = 222;
    this.t(X, 56, '2. Then make it stronger', { color: gold });
    this.t(X, 69, 'Upgrade: about 8% stronger each time.\nReforge: brings it up to your level.\nEvolve: raises the grade, with no luck needed.\nA Common item can become your best one.', { fontSize: '8px', lineSpacing: 2, wordWrap: { width: W } });
    this.t(X, 126, `3. What helps a ${cls.name}`, { color: gold });
    const off = G.data.recipes.find((r) => r.slot === 'offhand' && r.classId === cls.id);
    const full = { STR: 'STR', DEX: 'DEX', INT: 'INT', WIS: 'WIS', VIT: 'VIT', crit: 'Crit' };
    this.t(X, 139, `Each grade adds one random bonus stat.\nBest for you: ${bestStats(cls.id).map((k) => full[k]).join(', ')} and HP.`, { fontSize: '8px', lineSpacing: 2, wordWrap: { width: W } });
    this.t(X, 166, 'Good bonuses are green', { fontSize: '8px', color: '#7cdb7c' }); this.t(X + 114, 166, 'and the rest are grey.', { fontSize: '8px', color: '#8a8a92' });
    this.t(X, 184, `Your off-hand gives: ${Object.keys(off.stats).map((k) => ({ def: 'defense', hp: 'HP', block: 'stronger blocks', power: 'Power', parry: 'easier parries', speed: 'speed', crit: 'crit', mp: 'MP', mdef: 'magic defense' }[k])).join(', ')}.`, { fontSize: '8px', wordWrap: { width: W }, lineSpacing: 1 });
    this.t(X, 210, 'Helmets, armor, boots and charms are the same for every class.', { fontSize: '8px', color: DIM, wordWrap: { width: W }, lineSpacing: 1 });
  }

  drawEvolve() {
    const byId = G.data.recipesById, s = G.state;
    const items = s.items.filter((i) => byId[i.recipe]).sort((a, b) => C.isEquipped(s, b.id) - C.isEquipped(s, a.id) || C.SLOTS.indexOf(byId[a.recipe].slot) - C.SLOTS.indexOf(byId[b.recipe].slot));
    const id = this.list(items.map((i) => ({ key: i.id, icon: byId[i.recipe].icon, text: `${this.title(i)}${C.isEquipped(s, i.id) ? '  (worn)' : ''}`, color: evolveProblem(s, i, byId) ? '#8a8a92' : GRADE_COLOR[i.grade] })), 'No gear yet. Forge or buy something, then come back to evolve it.');
    if (id == null) return;
    const item = s.items.find((i) => i.id === id), r = byId[item.recipe], e = nextEvolution(s, item, byId), problem = evolveProblem(s, item, byId);
    this.t(RX, 58, this.title(item), { fontSize: '12px', color: GRADE_COLOR[item.grade] });
    this.t(RX, 74, statText(C.itemStats(item, r)), { fontSize: '8px', wordWrap: { width: 252 } });
    if (!e) { this.t(RX, 104, 'Fully evolved. There is nothing stronger.', { color: '#f2c94c' }); return; }
    const after = { ...item, recipe: e.recipe.id, grade: e.grade };
    this.t(RX, 98, 'evolves into', { fontSize: '8px', color: DIM });
    this.t(RX, 110, `${C.GRADES[e.grade]} ${itemName(after, e.recipe)}`, { fontSize: '12px', color: GRADE_COLOR[e.grade] });
    this.t(RX, 126, `${statText(C.itemStats(after, e.recipe))}${e.kind === 'grade' ? '  and 1 new bonus' : ''}`, { fontSize: '8px', color: '#9ad08a', wordWrap: { width: 252 } });
    this.t(RX, 150, `Upgraded to +${e.plus}: ${item.plus >= e.plus ? 'yes' : `not yet (+${item.plus})`}`, { fontSize: '8px', color: item.plus >= e.plus ? '#9ad08a' : '#ff9a8a' });
    this.t(RX, 163, `Cost: ${e.gold} gold`, { color: s.gold >= e.gold ? '#9ad08a' : '#ff9a8a' }); this.needsText(e.needs, RX + 110, 163);
    this.t(RX, 204, 'It keeps its upgrades, level and bonus stats.', { fontSize: '8px', color: DIM });
    this.btn(RX + 126, 228, 252, problem || 'Evolve', () => this.act(() => { play('level'); G.state = evolve(G.state, id, byId, this.rng); this.result = { ...G.state.items.find((i) => i.id === id), evolved: true }; }), !problem);
  }

  // What a rune does for this hero, in words.
  runeText(rune) {
    const pct = (v) => `${Math.round(v * 1000) / 10}%`, b = R.runeBattle(G.state, rune);
    return [statText(R.runeStats(G.state, rune)), b.burn && `${pct(b.burn)} chance to burn`, b.slow && `${pct(b.slow)} chance to slow`, b.regen && `${pct(b.regen)} of max HP back each turn`].filter(Boolean).join('  ');
  }

  drawRunes() {
    const s = G.state, byId = G.data.recipesById;
    const items = s.items.filter((i) => byId[i.recipe]).sort((a, b) => C.isEquipped(s, b.id) - C.isEquipped(s, a.id) || C.SLOTS.indexOf(byId[a.recipe].slot) - C.SLOTS.indexOf(byId[b.recipe].slot));
    const id = this.list(items.map((i) => ({ key: i.id, icon: byId[i.recipe].icon, text: `${this.title(i)}${C.isEquipped(s, i.id) ? '  (worn)' : ''}${i.runes?.length ? `  *${i.runes.length}` : ''}`, color: GRADE_COLOR[i.grade] })), 'No gear yet. Forge something first, then carve a rune into it.');
    if (id == null) return;
    const item = s.items.find((i) => i.id === id), r = byId[item.recipe], n = R.slotCount(s, r), runes = item.runes || [];
    this.runeSlot = Math.min(this.runeSlot, n - 1, runes.length);
    this.t(RX, 54, this.title(item), { fontSize: '11px', color: GRADE_COLOR[item.grade] });
    const mark = (b, on) => { if (on) { b.bg.setFillStyle(0xf2c94c).setStrokeStyle(1, 0xffe9a8).off('pointerover').off('pointerout'); b.t.setColor('#1a1d29').setFontStyle('bold'); } };
    [0, 1].forEach((k) => {
      const x = runes[k], locked = k >= n, label = locked ? `Slot 2: Runesmith ${r.slot === 'weapon' ? 1 : 5}` : `Slot ${k + 1}: ${x ? `${R.RUNES[x.id].name} ${R.RANKS[x.rank - 1]}` : 'empty'}`;
      mark(this.btn(RX + 62 + k * 128, 80, 124, label, () => { this.runeSlot = k; this.msg = ''; this.draw(); }, !locked && k <= runes.length), !locked && k === this.runeSlot);
    });
    const fits = R.RUNE_IDS.filter((x) => R.runeFits(r, x)); if (!fits.includes(this.runeId)) this.runeId = runes[this.runeSlot]?.id || fits[0];
    fits.forEach((x, i) => {
      const b = this.btn(RX + 41 + (i % 3) * 85, 103 + Math.floor(i / 3) * 22, 82, R.RUNES[x].name, () => { this.runeId = x; this.msg = ''; this.draw(); });
      b.t.setColor(R.RUNES[x].color); if (x === this.runeId) b.bg.setStrokeStyle(2, 0xf2c94c);
    });
    const def = R.RUNES[this.runeId], rune = { id: this.runeId, rank: this.runeRank }, cost = R.carveCost(this.runeId, this.runeRank), problem = R.carveProblem(s, id, byId, this.runeSlot, this.runeId, this.runeRank), old = runes[this.runeSlot];
    this.t(RX, 168, 'Rank:', { fontSize: '8px', color: DIM }).setOrigin(0, 0.5);
    [1, 2, 3].forEach((k) => mark(this.btn(RX + 58 + (k - 1) * 48, 168, 44, R.RANKS[k - 1], () => { this.runeRank = k; this.msg = ''; this.draw(); }), k === this.runeRank));
    this.t(RX, 182, `${def.name}: ${def.text}  ${this.runeText(rune)}`, { fontSize: '8px', color: '#9ad08a', wordWrap: { width: 252 }, lineSpacing: 1 });
    this.t(RX, 206, `${cost.gold} gold`, { fontSize: '8px', color: s.gold >= cost.gold ? '#9ad08a' : '#ff9a8a' });
    Object.entries(cost.needs).forEach(([m, k], i) => { const have = C.haveMaterial(s, m); this.t(RX + 58 + i * 100, 206, `${G.data.materialsById[m].name} ${have}/${k}`, { fontSize: '8px', color: have >= k ? '#9ad08a' : '#ff9a8a' }); });
    const go = () => { const x = R.carve(G.state, id, byId, this.runeSlot, this.runeId, this.runeRank); G.state = x.state; play('hammer'); if (x.ups) play('level'); this.msg = x.ups ? `Carved! Runesmith level ${x.state.second.level}!` : 'Carved!'; };
    if (problem) this.btn(RX + 126, 228, 252, problem, () => {}, false);
    else if (old) this.confirmBtn(RX + 126, 228, 252, 'carve', `Replace ${R.RUNES[old.id].name} ${R.RANKS[old.rank - 1]}`, go);
    else this.btn(RX + 126, 228, 252, 'Carve it', () => this.act(go));
  }

  drawRunesmith() {
    const s = G.state, on = R.isRunesmith(s), lv = R.runeLevel(s), made = R.forgedCount(s), CY = '#7af0f8';
    this.add.sprite(44, 88, 'sprites', frame(on ? 'npc_ysra' : 'mon_golem')).setScale(3.5);
    if (on) {
      const max = lv >= R.SECOND_CAP, need = R.secondNeed(lv);
      this.t(84, 60, `Runesmith level ${lv}`, { fontSize: '14px', color: CY });
      this.add.rectangle(84, 86, 190, 10, 0x10262a).setOrigin(0, 0.5).setStrokeStyle(1, 0x4a8a90); this.add.rectangle(84, 86, 190 * (max ? 1 : s.second.xp / need), 10, 0x7af0f8).setOrigin(0, 0.5);
      this.t(84, 95, max ? 'Highest level' : `${s.second.xp} / ${need}`, { fontSize: '8px' });
      this.t(290, 60, 'You earn it by winning battles, forging gear and carving runes. Higher ranks earn more.', { fontSize: '8px', color: DIM, wordWrap: { width: 176 }, lineSpacing: 2 });
      this.t(84, 108, `Your runes are ${Math.round((R.runeStrength(s) - 1) * 100)}% stronger than an ordinary smith's.`, { fontSize: '8px', color: '#9ad08a' });
    } else {
      this.t(84, 60, 'A second class', { fontSize: '14px', color: CY });
      this.t(84, 80, 'You stay what you are and learn a second trade on top: stronger runes, more rune slots, and three new skills in battle.', { fontSize: '8px', wordWrap: { width: 380 }, lineSpacing: 2 });
      this.t(84, 106, `Gear forged: ${Math.min(made, R.FORGED_NEEDED)} / ${R.FORGED_NEEDED}`, { color: made >= R.FORGED_NEEDED ? '#9ad08a' : '#ffb35c' });
    }
    R.PERKS.forEach(([l, text], i) => { this.t(LX, 128 + i * 13, `Level ${l}`, { fontSize: '8px', color: lv >= l ? CY : '#7a7a84' }); this.t(LX + 52, 128 + i * 13, text, { fontSize: '8px', color: lv >= l ? '#f1e6c8' : '#8a8a92' }); });
    if (!on) {
      this.t(292, 146, 'The trial: beat The Unfinished, a golem, on your own. No allies and no potions. You can try as often as you like.', { fontSize: '8px', color: '#ffe9a8', wordWrap: { width: 174 }, lineSpacing: 2 });
      this.btn(240, 236, 300, R.trialReady(s) ? 'Begin the trial' : `Forge ${R.FORGED_NEEDED - made} more to begin the trial`, () => { save(); this.scene.stop(); this.scene.launch('Battle', { special: { kind: 'trial' }, theme: 'ash' }); }, R.trialReady(s));
    } else this.btn(240, 236, 300, 'Carve runes', () => { this.tab = 'Runes'; this.sel = null; this.page = 0; this.msg = ''; this.draw(); });
  }

  drawShelf() {
    const byId = G.data.recipesById, cost = restockCost(G.state);
    this.t(LX, 57, 'Three random finds. Beat any guardian for a free restock.', { fontSize: '8px', color: DIM });
    shelfItems(G.state, G.data.recipes).forEach((x, i) => {
      const y = 70 + i * 50, r = byId[x.item.recipe], low = G.state.level < x.level;
      this.add.rectangle(LX, y, 452, 46, 0x1a1d29).setOrigin(0).setStrokeStyle(1, Phaser.Display.Color.HexStringToColor(GRADE_COLOR[x.item.grade]).color, x.sold ? 0.2 : 0.9);
      if (x.sold) { this.t(240, y + 23, 'SOLD', { color: '#6a6a70' }).setOrigin(0.5); return; }
      this.add.sprite(LX + 20, y + 23, 'sprites', frame(`icon_${r.icon}`)).setScale(1.6);
      this.t(LX + 42, y + 5, `${C.GRADES[x.item.grade]} ${this.title(x.item)}`, { color: GRADE_COLOR[x.item.grade] });
      this.t(LX + 42, y + 18, statText(C.itemStats({ ...x.item, affixes: [] }, r)), { fontSize: '8px', wordWrap: { width: 300 } });
      this.bonusLine(x.item, G.state.classId, LX + 42, y + 31);
      this.btn(410, y + 23, 100, `${x.price} gold`, () => this.act(() => { const b = buyShelf(G.state, G.data.recipes, i); G.state = b.state; this.result = low ? null : b.item; this.msg = 'Bought!'; }), G.state.gold >= x.price);
    });
    this.btn(109, 246, 190, `Restock now: ${cost} gold`, () => this.act(() => { G.state = payRestock(G.state, this.rng); this.msg = 'New finds!'; }), G.state.gold >= cost);
  }

  drawRift() {
    const s = G.state, a = areaOf(this.rift || `${worldNow()}-R`), max = depthOf(s, a.id); this.depth = Math.min(max, this.depth || recommendedDepth(s, a.id, a.levels[1]));
    const d = this.depth, [lo, hi] = depthLevels(a.levels, d), step = (n) => { this.depth = Math.min(max, Math.max(1, d + n)); this.draw(); };
    this.t(240, 66, a.name.replace('Rift: ', ''), { fontSize: '13px', color: '#7af0c8' }).setOrigin(0.5);
    this.btn(110, 98, 60, '- 5', () => step(-5), d > 1); this.btn(168, 98, 46, '- 1', () => step(-1), d > 1);
    this.t(240, 98, `Depth ${d}`, { fontSize: '14px', color: '#f2c94c' }).setOrigin(0.5);
    this.btn(312, 98, 46, '+ 1', () => step(1), d < max); this.btn(370, 98, 60, '+ 5', () => step(5), d < max);
    this.t(240, 122, `Enemies are level ${lo} to ${hi}. You are level ${s.level}.`, { color: s.level + 2 < hi ? '#ff9a8a' : '#9ad08a' }).setOrigin(0.5);
    this.t(240, 160, `The keeper always drops gear that is Rare or better, and deeper rifts drop\nhigher level gear. Beat depth ${max} to open depth ${max + 1}.\n\nThe layout changes every visit. If you lose, you wake up at the inn.`, { fontSize: '8px', align: 'center', lineSpacing: 3 }).setOrigin(0.5);
    this.btn(160, 224, 150, 'Not yet', () => this.close());
    this.btn(320, 224, 150, 'Enter the rift', () => { s.riftAt = d; s.riftSeed = 1 + Math.floor(Math.random() * 1e9); save(); this.scene.stop(); this.scene.resume('World', { travel: a.id }); });
  }

  drawTravel(world) {
    const s = G.state, town = TOWNS.find((t) => t.world === world);
    if (!worldOpen(s, world)) { this.t(240, 130, 'World 2, Ashwood, opens when you finish the World 1 story:\nbeat Grask One-Eye and collect the reward at the QUESTS board.', { align: 'center', lineSpacing: 4, color: DIM }).setOrigin(0.5); return; }
    const shown = AREAS.filter((a) => +a.id[0] === world && (!a.isRift || isUnlocked(s, a.id)));
    if (this.sel == null) this.sel = (shown.find((a) => !a.isRift && isUnlocked(s, a.id) && !isCleared(s, a.id)) || shown[0]).id; // start on the next one to beat
    const tag = (a) => (!isUnlocked(s, a.id) ? 'LOCKED' : isCleared(s, a.id) ? 'CLEARED' : a.isRift ? 'FOUND' : 'OPEN');
    const color = { LOCKED: '#6a6a70', CLEARED: '#7cdb7c', OPEN: '#f2c94c', FOUND: '#7af0c8' };
    const elsewhere = town.id !== G.state.pos.zone;
    const id = this.list([...(elsewhere ? [{ key: town.id, text: `${town.name}  TOWN`, color: '#f1e6c8' }] : []), ...shown.map((a) => ({ key: a.id, text: `${a.isRift ? '' : `${a.id}  `}${a.name}  ${tag(a)}`, color: color[tag(a)] }))], '');
    if (world === 2) this.t(LX, 72 + (shown.length + 1) * 20, 'World 3: Ironreach is still being built.', { fontSize: '8px', color: DIM });
    if (isTown(id)) {
      this.t(RX, 58, town.name, { fontSize: '12px', color: '#f2c94c' }); this.t(RX, 78, world === 2 ? 'A charcoal town in the burning forest of Ashwood. It has an inn, a forge, a store and an apothecary.' : 'Home. The inn, the forge, the store and everyone who worries about you.', { wordWrap: { width: 252 }, lineSpacing: 2 });
      this.btn(RX + 126, 228, 252, `Go to ${town.name}`, () => { save(); this.scene.stop(); this.scene.resume('World', { travel: id }); }); return;
    }
    const a = areaOf(id), open = isUnlocked(s, id), plainBoss = G.data.monsters.find((m) => m.id === a.guardian[0]), boss = a.isRift ? plainBoss : paced(plainBoss, s.level);
    this.t(RX, 58, a.isRift ? a.name : `Area ${a.id}: ${a.name}`, { fontSize: '11px', color: '#f2c94c' });
    const mobs = a.isRift ? a.levels : mobsOf(a).flatMap((m) => [SECTION_SHARE[0], SECTION_SHARE[2]].map((k) => paced(G.data.monsters.find((x) => x.id === m), s.level, k).level)), lo = Math.min(...mobs), hi = Math.max(...mobs);
    this.t(RX, 74, `Enemies: level ${lo}${hi > lo ? ` to ${hi}` : ''}.  You are level ${s.level}.`, { fontSize: '8px', color: s.level < lo ? '#ff9a8a' : DIM });
    this.t(RX, 92, a.text, { wordWrap: { width: 252 }, lineSpacing: 2 });
    this.t(RX, 150, `Guardian: ${boss.name}, level ${boss.level}`, { color: '#ffb35c' });
    if (!open) this.t(RX, 170, 'Beat the guardian of the area before this one to open it.', { fontSize: '8px', color: '#ff9a8a', wordWrap: { width: 252 } });
    this.btn(RX + 126, 228, 252, open ? `Go to ${a.isRift ? 'the rift' : a.id}` : 'Locked', () => {
      if (a.isRift) { this.mode = 'rift'; this.tab = 'Rift'; this.rift = a.id; this.sel = null; this.depth = 0; this.draw(); return; }
      save(); this.scene.stop(); this.scene.resume('World', { travel: a.id });
    }, open);
  }

  drawQuests() {
    const s = G.state, atBoard = this.mode === 'board', state = (q) => (Q.isDone(s, q.id) ? 'done' : !Q.isActive(s, q.id) ? 'new' : Q.questProgress(s, q).ready ? 'ready' : 'active');
    const order = { ready: 0, active: 1, new: 2, done: 3 }, color = { ready: '#7cdb7c', active: '#f1e6c8', new: '#f2c94c', done: '#6a6a70' };
    const rows = inReach(s, G.data.quests).filter((q) => (q.main ? Q.isActive(s, q.id) || Q.isDone(s, q.id) : (atBoard && (q.world || 1) === worldNow()) || Q.isActive(s, q.id) || Q.isDone(s, q.id)))
      .sort((a, b) => order[state(a)] - order[state(b)] || !!b.main - !!a.main);
    const tag = (q) => ({ ready: 'DONE!', active: `${Q.questProgress(s, q).n}/${q.goal.n}`, new: 'NEW', done: 'finished' }[state(q)]);
    const id = this.list(rows.map((q) => ({ key: q.id, text: `${q.main && state(q) !== 'done' ? 'STORY: ' : ''}${q.name}  ${tag(q)}`, color: color[state(q)] })), 'No quests right now.');
    const q = G.data.quests.find((x) => x.id === id); if (!q) return;
    const st = state(q);
    this.t(RX, 58, q.name, { fontSize: '12px', color: '#f2c94c' });
    this.t(RX, 74, `${q.main ? 'Story quest' : 'Side quest'}, best at level ${q.level} or higher`, { fontSize: '8px', color: DIM });
    this.t(RX, 90, st === 'done' ? q.after : q.text, { wordWrap: { width: 252 }, lineSpacing: 2 });
    if (st === 'done') return;
    this.t(RX, 156, `Goal: ${goalText(q)}  (${Q.questProgress(s, q).n}/${q.goal.n})`, { color: st === 'ready' ? '#7cdb7c' : '#f1e6c8', wordWrap: { width: 252 } });
    this.t(RX, 182, `Reward: ${Q.rewardText(q.reward, G.data.materialsById, G.data.potions)}`, { fontSize: '8px', color: '#9ad08a', wordWrap: { width: 252 } });
    if (!atBoard) { this.t(RX, 226, st === 'ready' ? 'Finished! Collect your reward at any QUESTS board.' : 'New quests are on the QUESTS board in town.', { fontSize: '8px', color: DIM, wordWrap: { width: 252 } }); return; }
    if (st === 'new') this.btn(RX + 126, 228, 252, 'Accept quest', () => this.act(() => { G.state = Q.acceptQuest(G.state, q); this.msg = 'Quest accepted.'; }));
    else this.btn(RX + 126, 228, 252, st === 'ready' ? 'Collect reward' : 'Not finished yet', () => this.act(() => {
      const r = Q.turnIn(G.state, q, G.data.quests, classOf()); G.state = r.state; this.levels += r.levelsGained; this.sel = q.id;
      this.msg = r.levelsGained ? `LEVEL UP! You are level ${G.state.level}.` : 'Reward collected!';
    }), st === 'ready');
  }

  drawMaterials() {
    this.t(LX, 58, 'Material', { color: '#f2c94c' });
    C.QUALITIES.forEach((q, i) => this.t(166 + i * 48, 58, q, { fontSize: '8px', color: GRADE_COLOR[i] }).setOrigin(1, 0));
    const mats = inReach(G.state, G.data.materials), gap = Math.min(20, 178 / mats.length);
    mats.forEach((m, r) => {
      const y = 76 + r * gap, row = G.state.materials[m.id] || [0, 0, 0, 0];
      this.t(LX, y, m.name);
      row.forEach((n, i) => this.t(166 + i * 48, y, `${n}`, { color: n ? GRADE_COLOR[i] : '#4a4a55' }).setOrigin(1, 0));
      this.t(326, y, m.source, { fontSize: '7px', color: DIM, wordWrap: { width: 142 } });
    });
  }

  needsText(needs, x, y) {
    Object.entries(needs).forEach(([id, n], i) => {
      const have = C.haveMaterial(G.state, id);
      this.t(x, y + i * 12, `${G.data.materialsById[id].name}  ${have}/${n}`, { color: have >= n ? '#9ad08a' : '#ff9a8a' });
    });
    return y + Object.keys(needs).length * 12;
  }
  worn(slot) { return G.state.items.find((i) => i.id === (this.tab === 'Gear' ? this.view() : G.state).equipped[slot]); }
  wornLine(slot, y, except, fontSize = '8px') {
    const w = this.worn(slot);
    if (w && w.id === except) return;
    this.t(RX, y, w ? `Wearing: ${this.title(w)}  ${statText(C.itemStats(w, G.data.recipesById[w.recipe]))}` : 'Wearing: nothing in this slot', { fontSize, color: DIM, wordWrap: { width: 252 } });
  }

  drawForge() {
    const mine = inReach(G.state, G.data.recipes).filter((r) => !r.unique && C.forTeam(G.state, r)).sort((a, b) => (worldOpen(G.state, 2) ? b.tier - a.tier : a.tier - b.tier));
    const id = this.list(mine.map((r) => ({ key: r.id, icon: r.icon, text: `${r.name}  Lv ${r.level}${r.ally ? '  (Tess)' : ''}`, color: C.craftProblem(G.state, r, this.prefer) ? '#8a8a92' : '#f1e6c8' })), '');
    const r = G.data.recipesById[id];
    this.t(RX, 58, r.name, { fontSize: '12px', color: '#f2c94c' });
    this.t(RX, 74, `${r.slot === 'offhand' ? 'off-hand' : r.slot}, level ${r.level}.  ${statText(r.stats)}`, { fontSize: '8px' });
    this.wornLine(r.slot, 86);
    const y = this.needsText(r.needs, RX, 112);
    // Both choices are always on screen; the one in use is filled gold.
    this.t(RX, y + 14, 'Spend:', { fontSize: '8px', color: DIM }).setOrigin(0, 0.5);
    [['best', 'Best quality'], ['lowest', 'Lowest quality']].forEach(([key, label], i) => {
      const on = this.prefer === key, b = this.btn(RX + 86 + i * 112, y + 14, 106, label, () => { this.prefer = key; this.draw(); });
      if (on) { b.bg.setFillStyle(0xf2c94c).setStrokeStyle(1, 0xffe9a8).off('pointerover').off('pointerout'); b.t.setColor('#1a1d29').setFontStyle('bold'); }
    });
    const pick = C.pickMaterials(G.state, r.needs, this.prefer), problem = C.craftProblem(G.state, r, this.prefer);
    if (pick) {
      const ch = C.gradeChances({ avg: pick.avg, smithing: C.profLevel(G.state.professions.smithing), cap: diffOf(G.state).forgeMax }).slice(0, diffOf(G.state).forgeMax + 1), w = 256 / ch.length;
      this.t(RX, y + 29, 'Odds with average hammering:', { fontSize: '8px', color: DIM });
      ch.forEach((p, i) => this.t(RX + i * w, y + 41, `${C.GRADES[i]}\n${p > 0 && p < 0.01 ? '<1' : Math.round(p * 100)}%`, { fontSize: ch.length > 4 ? '7px' : '8px', color: GRADE_COLOR[i] }));
    }
    this.btn(RX + 126, 228, 252, problem || 'Forge it', () => this.forge(r), !problem);
  }

  async forge(recipe) {
    if (this.busy) return;
    this.busy = true; this.msg = '';
    const setting = G.state.settings.timedTaps, taps = [];
    try {
      for (let i = 1; i <= 3; i++) {
        taps.push(await timingBar(this, { setting, label: `Hammer strike ${i} of 3: tap in the GREEN`, color: 0xff9a3c })); play('hammer');
        if (setting !== 'off') await new Promise((ok) => this.time.delayedCall(650, ok));
      }
      const { state, item } = C.craft(G.state, recipe, { prefer: this.prefer, anvil: C.anvilScore(taps), rng: this.rng });
      const up = R.gainSecond(Q.questCraft(state, G.data.quests, item), R.SECOND_XP.forge * recipe.tier);
      G.state = up.state; save(); this.result = item; if (up.ups) { play('level'); this.msg = `Runesmith level ${up.state.second.level}!`; }
    } catch (e) { this.msg = e.message; this.bad = true; }
    this.busy = false; this.draw();
  }

  drawResult() {
    const item = this.result, r = G.data.recipesById[item.recipe], done = () => { this.result = null; this.draw(); };
    this.add.rectangle(0, 0, 480, 270, 0x05060a, 0.7).setOrigin(0).setInteractive();
    this.add.rectangle(240, 135, 300, 140, 0x10131c).setStrokeStyle(2, Phaser.Display.Color.HexStringToColor(GRADE_COLOR[item.grade]).color);
    this.add.sprite(240, 88, 'sprites', frame(`icon_${r.icon}`)).setScale(2);
    this.t(240, 116, `${item.evolved ? 'EVOLVED: ' : ''}${C.GRADES[item.grade]} ${itemName(item, r)}`, { fontSize: '13px', color: GRADE_COLOR[item.grade] }).setOrigin(0.5);
    this.t(240, 138, statText(C.itemStats({ ...item, affixes: [] }, r)), { align: 'center', wordWrap: { width: 280 } }).setOrigin(0.5);
    this.bonusLine(item, r.classId || G.state.classId, 240, 153, true);
    if (C.isEquipped(G.state, item.id)) { this.btn(240, 184, 110, 'Great!', done); return; }
    const forAlly = allAllies().find((a) => a.classId === r.classId);
    this.btn(175, 184, 110, forAlly ? `Give to ${forAlly.name}` : 'Wear it', () => { this.result = null; this.act(() => { G.state = withView(G.state, forAlly, C.equip(viewAs(G.state, forAlly), item.id, G.data.recipesById)); }); });
    this.btn(305, 184, 110, 'Keep in bag', done);
  }

  drawGear() {
    const selling = this.tab === 'Sell', byId = G.data.recipesById;
    const v = selling ? G.state : this.view(), me = this.ally(), mates = allAllies();
    if (!selling && mates.length) { const all = [null, ...mates.map((a) => a.id)]; this.btn(LX + 95, 60, 190, `Gear for: ${me ? me.name : G.state.name}   (tap to switch)`, () => { this.who = all[(all.indexOf(this.who) + 1) % all.length]; this.sel = null; this.page = 0; this.msg = ''; this.draw(); }); }
    const fits = (i) => { const r = byId[i.recipe]; return selling || C.wornHere(v, i.id) || (!C.wornByOther(v, i.id) && (!me || !r.classId || r.classId === me.classId)); };
    const items = G.state.items.filter((i) => byId[i.recipe] && fits(i) && !(selling && (byId[i.recipe].unique || C.isEquipped(G.state, i.id))))
      .sort((a, b) => C.wornHere(v, b.id) - C.wornHere(v, a.id) || C.SLOTS.indexOf(byId[a.recipe].slot) - C.SLOTS.indexOf(byId[b.recipe].slot) || b.id - a.id);
    const id = this.list(items.map((i) => ({ key: i.id, icon: byId[i.recipe].icon, text: `${this.title(i)}${C.wornHere(v, i.id) ? '  (worn)' : ''}`, color: GRADE_COLOR[i.grade] })),
      selling ? 'Nothing to sell. Unique items and gear you are wearing are not listed.' : 'No gear yet. Forge some at the FORGE, or buy some at the STORE, both in town.');
    if (!selling && items.length) { // one-tap helpers under the list
      const low = this.mode === 'forge' ? wornBehind(G.state, byId).length : 0, trash = junk(G.state, byId).length;
      this.btn(LX + 95, 184, 190, me ? `Give ${me.name} the best spare gear` : 'Wear my best gear', () => this.act(() => { const x = wearBest(this.view(), byId); this.setView(x.state); this.msg = x.changed ? `Changed ${x.changed} item${x.changed > 1 ? 's' : ''}.` : 'Already wearing the best.'; }));
      if (low) this.btn(LX + 95, 206, 190, `Reforge all worn: ${reforgeAllCost(G.state, byId)} gold`, () => this.act(() => { const x = reforgeAll(G.state, byId); G.state = x.state; this.msg = `Reforged ${x.done}.${x.left ? ` ${x.left} need more gold or materials.` : ''}`; }));
      if (this.mode === 'forge' && trash) this.confirmBtn(LX + 95, 228, 190, 'junk', `Salvage ${trash} spare Common/Uncommon`, () => { G.state = salvageJunk(G.state, byId); this.msg = `Salvaged ${trash}.`; });
    }
    if (id == null) return;
    const item = G.state.items.find((i) => i.id === id), r = byId[item.recipe], on = C.wornHere(v, id), wrong = !me && r.classId && r.classId !== G.state.classId;
    this.t(RX, 58, this.title(item), { fontSize: '12px', color: GRADE_COLOR[item.grade] });
    this.t(RX, 74, `${C.GRADES[item.grade]} ${r.slot === 'offhand' ? 'off-hand' : r.slot}, level ${C.itemLevel(item, r)}`, { fontSize: '8px', color: DIM });
    if (item.runes?.length) this.t(466, 74, item.runes.map((x) => `${R.RUNES[x.id].name} ${R.RANKS[x.rank - 1]}`).join(', '), { fontSize: '8px', color: '#7af0f8' }).setOrigin(1, 0);
    this.t(RX, 87, statText(C.itemStats({ ...item, affixes: [] }, r)), { fontSize: '8px', wordWrap: { width: 252 } });
    this.bonusLine(item, v.classId, RX, 100);
    if (r.unique) this.t(RX, item.affixes.length ? 111 : 104, `UNIQUE: ${r.effectText}`, { fontSize: '8px', color: '#ffa53c', wordWrap: { width: 252 } });
    this.wornLine(r.slot, r.unique ? 121 : 113, id, r.unique ? '7px' : '8px');
    if (selling) {
      this.confirmBtn(RX + 126, 228, 252, 'sell', `Sell for ${S.sellPrice(item, r)} gold`, () => { G.state = S.sell(G.state, id, byId); });
      return;
    }
    const low = G.state.level < C.itemLevel(item, r);
    this.btn(RX + 60, 148, 120, on ? 'Take off' : wrong ? 'Only for an ally' : low ? `Needs level ${C.itemLevel(item, r)}` : 'Wear it', () => this.act(() => { const w = this.view(); this.setView(on ? C.unequip(w, r.slot) : C.equip(w, id, byId)); }), !wrong && (on || !low));
    if (this.mode !== 'forge') { this.t(RX, 170, 'Upgrade, reforge or salvage gear at the FORGE.', { fontSize: '8px', color: DIM }); return; }
    if (!on && !r.unique) this.confirmBtn(RX + 192, 148, 120, 'salvage', 'Salvage', () => { const x = C.salvage(G.state, id, byId); G.state = x.state; this.msg = `Got ${x.finds.map((f) => `${f.qty} ${G.data.materialsById[f.id].name}`).join(', ')}`; });
    const rp = C.reforgeProblem(G.state, id, byId);
    if (rp !== 'Already at your level') {
      const rc = C.reforgeCost(item, r, G.state.level), [mid, n] = Object.entries(rc.needs)[0];
      this.btn(RX + 126, 251, 252, `Reforge to level ${G.state.level}: ${rc.gold} gold, ${n} ${G.data.materialsById[mid].name}`, () => this.act(() => { G.state = C.reforge(G.state, id, byId); this.msg = `Reforged to level ${G.state.level}!`; }), !rp);
    } else this.t(RX, 246, 'This item is at your level.', { fontSize: '8px', color: '#9ad08a' });
    if (item.plus >= diffOf(G.state).plusMax) { this.t(RX, 172, `Fully upgraded for ${diffOf(G.state).name} (+${item.plus}).`, { color: '#f2c94c' }); return; }
    const cost = C.upgradeCost(item, r), problem = C.upgradeProblem(G.state, id, byId);
    this.t(RX, 168, `Upgrade to +${item.plus + 1}:  ${statText(C.itemStats({ ...item, plus: item.plus + 1 }, r))}`, { fontSize: '8px', wordWrap: { width: 252 } });
    this.t(RX, 192, `Cost: ${cost.gold} gold`, { color: G.state.gold >= cost.gold ? '#9ad08a' : '#ff9a8a' }); this.needsText(cost.needs, RX + 110, 192);
    this.btn(RX + 126, 228, 252, problem || `Upgrade to +${item.plus + 1}`, () => this.act(() => { G.state = C.upgrade(G.state, id, byId); this.msg = 'Upgraded!'; }), !problem);
  }

  // Selling and salvaging can't be undone, so they take a second tap.
  confirmBtn(x, y, w, key, label, fn) {
    this.btn(x, y, w, this.armed === key ? 'Tap again to confirm' : label, () => { if (this.armed === key) this.act(fn); else { this.armed = key; this.draw(); } });
  }

  drawBuyGear() {
    const rows = S.shopRecipes(G.data.recipes, G.state.classId, G.state).sort((a, b) => (worldOpen(G.state, 2) ? b.tier - a.tier : a.tier - b.tier));
    const id = this.list(rows.map((r) => ({ key: r.id, icon: r.icon, text: `${r.name}  Lv ${r.level}`, color: G.state.gold >= S.gearPrice(r, 0, diffOf(G.state)) ? '#f1e6c8' : '#8a8a92' })), '');
    const r = G.data.recipesById[id];
    this.t(RX, 58, r.name, { fontSize: '12px', color: '#f2c94c' });
    this.t(RX, 74, `${r.slot === 'offhand' ? 'off-hand' : r.slot}, needs level ${r.level}`, { fontSize: '8px', color: DIM });
    this.t(RX, 87, statText(r.stats));
    this.wornLine(r.slot, 104);
    const diff = diffOf(G.state);
    this.t(RX, 126, `Each grade is stronger and adds a bonus stat.\nThe forge can reach ${C.GRADES[diff.forgeMax]} on ${diff.name}.`, { fontSize: '8px', color: DIM, wordWrap: { width: 256 } });
    C.GRADES.slice(0, diff.shopMax + 1).forEach((_, g) => {
      const why = S.buyGearProblem(G.state, r, g);
      this.btn(RX + 126, 164 + g * 23, 252, `${C.GRADES[g]}: ${S.gearPrice(r, g, diff)} gold${why ? ` (${why.toLowerCase()})` : ''}`, () => this.act(() => {
        const x = S.buyGear(G.state, r, g, this.rng); G.state = x.state; this.result = G.state.level >= r.level ? x.item : null; this.msg = `Bought ${r.name}.`;
      }), !why);
    });
  }

  drawBuyMaterials() {
    this.t(LX, 58, 'Material', { color: '#f2c94c' }); this.t(150, 58, 'You have', { fontSize: '8px', color: DIM }).setOrigin(0.5, 0);
    const goods = S.shopMaterials(G.data.materials, G.state), gap = Math.min(24, 178 / goods.length);
    goods.forEach((m, i) => {
      const y = 82 + i * gap;
      this.t(LX, y, m.name).setOrigin(0, 0.5); this.t(150, y, `${C.haveMaterial(G.state, m.id)}`).setOrigin(0.5);
      S.SHOP_QUALITIES.forEach((q, k) => {
        const p = S.materialPrice(m, q, diffOf(G.state));
        this.btn(248 + k * 138, y, 130, `${C.QUALITIES[q]}: ${p} gold`, () => this.act(() => { G.state = S.buyMaterial(G.state, m, q); this.msg = `Bought 1 ${C.QUALITIES[q]} ${m.name}.`; }), G.state.gold >= p);
      });
    });
  }
}
