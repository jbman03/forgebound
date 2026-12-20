# Forgebound M1 — Walk Greenvale and Fight — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** A live, playable first slice at jbman03.github.io/forgebound: make a Warrior, walk Greenvale, see roaming monsters, start fights (with first strike / caught from behind), win or lose turn-based battles with timed taps and auto-battle, and have progress autosave.

**Architecture:** Phaser 3 scenes in `src/` draw and take input only. All game rules (random numbers, stats, combat, rewards, timing, saves) live in `rules/` as pure ES modules with no Phaser imports, tested with Node's test runner. Content lives in `data/*.json`.

**Tech Stack:** Phaser 3.90.0 (vendored at `vendor/phaser.min.js`), plain ES modules, no build step, Node 22 `node --test`, GitHub Actions (tests + Pages deploy).

**Spec:** `docs/superpowers/specs/2026-12-20-forgebound-design.md`

## Global Constraints

- No build step: `index.html` loads `vendor/phaser.min.js` then `src/main.js` as `type="module"`; GitHub Pages serves the repo root.
- `rules/` files never import Phaser or touch `window`, `document` or `localStorage`.
- All randomness in rules goes through `createRng(seed)`; tests use fixed seeds.
- Tiles are 16×16; game canvas 480×270 logical pixels, scaled with `Phaser.Scale.FIT`, pixelArt true.
- First strike: player acts first and deals +20% damage on the opening move. Caught from behind: monster acts first.
- Max 3 enemies per battle (same pack).
- Timed tap: good +25%, perfect +40%; defensive tap blocks 30%. Timed taps off (setting) = average: +15% attack, 15% block.
- Defeat: respawn at Millbrook inn with full HP, lose 10% of carried gold (floored); never items or XP.
- Monster XP shrinks only when the monster is 8+ levels below the player.
- Art: free CC0 or CC-BY only, every pack listed in `CREDITS.md` and the in-game credits screen. Original names only (nothing from Overgeared or Solo Leveling).
- Save format is versioned (`SAVE_VERSION = 1`).

## Review Focus

1. A corrupt or older save in storage: the title screen says the save couldn't be read, keeps a backup copy, and offers a new game; it never crashes or silently wipes it. (Task 6)
2. The last enemy dies on the player's hit, or the player hits 0 HP mid-round: the battle ends at once and no further actions run. (Task 4)
3. Very high defense or very low attack: damage is always at least 1, never 0 or negative; healing never pushes HP over max. (Task 4)
4. The tab is hidden or the phone locks while a timing ring is open: the tap resolves as the average result, never an automatic miss. (Task 5)
5. Phone held in portrait: a "rotate your phone" overlay shows and the game pauses; resizing never stretches pixels unevenly. (Task 11, manual check in Task 12)

---

### Task 1: Project scaffold, tests and deploy pipeline

**Files:**
- Create: `package.json`, `index.html`, `src/main.js`, `vendor/phaser.min.js`, `tests/data.test.js`, `.github/workflows/test.yml`, `.github/workflows/pages.yml`, `README.md`, `CREDITS.md`, `.gitignore`

**Interfaces:**
- Produces: `npm test` runs `node --test tests/`; `src/main.js` exports nothing and boots `new Phaser.Game(config)` with an empty `BootScene` placeholder.

- [ ] **Step 1:** `package.json` with `"type": "module"`, `"scripts": {"test": "node --test tests/", "serve": "npx http-server -c-1 ."}`, no runtime dependencies.
- [ ] **Step 2:** Vendor Phaser: `npm pack phaser@3.90.0`, copy `package/dist/phaser.min.js` to `vendor/`, record version and MIT license in `CREDITS.md`.
- [ ] **Step 3:** Write `tests/data.test.js`: `test('every data/*.json file parses', …)` walks `data/` recursively and asserts `JSON.parse` succeeds for each file (passes trivially with an empty `data/` holding `data/.keep`).
- [ ] **Step 4:** Run `npm test` → PASS.
- [ ] **Step 5:** `index.html` (viewport meta with `width=device-width, initial-scale=1, user-scalable=no`, black background, no margins), `src/main.js` booting a placeholder scene that draws "Forgebound" text.
- [ ] **Step 6:** `test.yml` runs `npm test` on push and PR (Node 22). `pages.yml` deploys the repo root with `actions/upload-pages-artifact` + `actions/deploy-pages` on push to `main`, only after tests pass.
- [ ] **Step 7:** Serve locally and load in a browser: the text shows with no console errors.
- [ ] **Step 8:** Commit `chore: scaffold Forgebound with Phaser, tests and Pages deploy`.

### Task 2: Seeded random numbers

**Files:** Create `rules/rng.js`; Test `tests/rng.test.js`

**Interfaces:**
- Produces: `createRng(seed: number) → { next(): number /* [0,1) */, int(min: number, max: number): number /* inclusive */, chance(p: number): boolean, pick<T>(arr: T[]): T, state(): number }` and `createRng.fromState(state: number)`.

- [ ] **Step 1: Failing tests:** `same seed gives same sequence` (two rngs with seed 42, first 5 `next()` equal); `int stays in range` (10,000 calls of `int(1,6)` all in 1..6, every value seen); `fromState resumes` (`fromState(r.state())` continues r's sequence).
- [ ] **Step 2:** Run → FAIL (module not found).
- [ ] **Step 3:** Implement with mulberry32.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat(rules): seeded rng`.

### Task 3: Class data and stat derivation

**Files:** Create `data/classes.json`, `rules/stats.js`; Test `tests/stats.test.js`

**Interfaces:**
- Consumes: `data/classes.json` (passed in, never imported by path inside rules).
- Produces: `deriveStats(cls: ClassDef, level: number, alloc: {STR,DEX,INT,WIS,VIT}) → {maxHp, maxMp, atk, matk, def, mdef, speed, crit}`; `levelUpStats(cls, alloc, freeStat: string) → alloc` (adds 2 to the class's two main stats as 1 each, 1 to `freeStat`).
- `ClassDef = { id, name, mainStats: [string, string], base: {STR,DEX,INT,WIS,VIT}, skills: string[], enabled: boolean }`.

- [ ] **Step 1: Data:** all six starting classes with `mainStats` from the spec (Warrior STR,VIT; Ranger DEX,WIS; Mage INT,WIS; Cleric WIS,VIT; Rogue DEX,STR; Warden VIT,WIS). Base stats sum to 30 per class with main stats at 8 each. Only Warrior has `enabled: true` and `skills: ["power_strike"]` in M1.
- [ ] **Step 2: Failing tests:** `warrior level 1 stats` asserts the formulas below for Warrior's base; `levelUpStats adds 3 points` (sum rises by exactly 3, main stats +1 each, free stat +1); `crit is capped at 0.5`.
- [ ] **Step 3:** Implement: `maxHp = 40 + VIT*8 + level*6`, `maxMp = 20 + INT*5 + WIS*3`, `atk = STR*2 + level`, `matk = INT*2 + level`, `def = round(VIT*1.5)`, `mdef = round(WIS*1.5)`, `speed = DEX`, `crit = min(0.5, 0.05 + DEX*0.004)`.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat(rules): class data and stats`.

### Task 4: Turn-based combat core

**Files:** Create `rules/combat.js`, `data/skills.json`; Test `tests/combat.test.js`

**Interfaces:**
- Consumes: `createRng` (Task 2), `deriveStats` (Task 3).
- Produces:
  - `createBattle({ player: Combatant, enemies: Combatant[], opener: 'player'|'enemy'|null, rng }) → BattleState` (throws if enemies.length is 0 or > 3).
  - `Combatant = { id, name, side: 'player'|'enemy', level, stats, hp, mp, skills: string[], boss?: boolean }`.
  - `currentActor(state) → Combatant`; `performAction(state, action: Action, timingMult = 1) → { state, events: Event[] }`.
  - `Action = { type: 'attack'|'skill'|'defend'|'flee', skillId?, targetId? }`; `Event = { kind: 'damage'|'miss'|'crit'|'defend'|'flee_ok'|'flee_fail'|'defeated'|'battle_end', actorId, targetId?, amount?, result? }`.
  - `chooseEnemyAction(state, rng) → Action`; `chooseAutoAction(state) → Action` (strongest ready skill with enough MP, else attack; target = lowest HP enemy).
  - `battleResult(state) → 'ongoing'|'won'|'lost'|'fled'`.
  - `calcDamage({ power, mult, targetDef, crit, rng, timingMult, openerBonus }) → number`.
- `data/skills.json`: `power_strike` = mult 1.6, mp 6, timed: true.

- [ ] **Step 1: Failing tests:**
  - `turn order by speed`: faster combatant acts first when `opener` is null; ties go to the player.
  - `player opener acts first with +20%`: same seed, opener 'player' first hit = round(normal × 1.2) vs opener null.
  - `enemy opener acts first`: `currentActor` is an enemy at round start.
  - `damage is at least 1` against def 999.
  - `battle stops when last enemy dies` (Review Focus 2): one enemy at 1 HP, player attacks, `battleResult` is 'won', and `performAction` afterwards throws `BattleOverError`.
  - `battle stops at player 0 HP`: result 'lost', no further events.
  - `defend halves the next hit taken`.
  - `flee`: chance = clamp(0.5 + 0.05 × (playerSpeed − fastestEnemySpeed), 0.1, 0.9); with a boss present flee always fails with event `flee_fail`.
  - `skill needs MP`: chooseAutoAction never picks a skill the player can't afford.
- [ ] **Step 2:** Run → FAIL.
- [ ] **Step 3:** Implement. Damage = `max(1, round((power × mult − targetDef × 0.5) × variance × timingMult × critMult × openerBonus))` with variance from `rng.next()` mapped to 0.9–1.1, critMult 1.5 when `rng.chance(crit)`, openerBonus 1.2 only on the player's first action when opener is 'player'. Round = every living combatant acts once in speed order.
- [ ] **Step 4:** Run → PASS. **Step 5:** Commit `feat(rules): turn-based combat core`.

### Task 5: Timing judgment

**Files:** Create `rules/timing.js`; Test `tests/timing.test.js`

**Interfaces:**
- Produces: `judgeTap({ tapMs: number|null, windowStartMs, windowEndMs, perfectMs = 80, setting: 'on'|'off', interrupted = false }) → 'perfect'|'good'|'average'|'miss'`; `attackMult(grade) → 1.4|1.25|1.15|1`; `blockFraction(grade) → 0.3|0.3|0.15|0` (perfect, good, average, miss).

- [ ] **Step 1: Failing tests:** tap within ±80 ms of window center = perfect; inside the window = good; outside or null = miss; `setting 'off'` = average for any tap; `interrupted: true` (tab hidden, Review Focus 4) = average, never miss; multipliers and block fractions as listed.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat(rules): timing judgment`.

### Task 6: Rewards and saves

**Files:** Create `rules/rewards.js`, `rules/save.js`; Test `tests/rewards.test.js`, `tests/save.test.js`

**Interfaces:**
- Produces:
  - `xpFromKill(baseXp, monsterLevel, playerLevel) → number`: full when gap = playerLevel − monsterLevel < 8; from gap 8 on, × max(0.1, 1 − 0.15 × (gap − 7)), rounded, min 1.
  - `defeatPenalty(gold) → number` = floor(gold × 0.1).
  - `SAVE_VERSION = 1`; `newGameState({ name, classId, seed }) → GameState`; `serialize(GameState) → string`; `deserialize(string) → GameState` (throws `SaveError` with `.reason` 'corrupt'|'too_new'); `migrate(obj) → GameState`; `exportCode(GameState) → string` (base64 of JSON + 8-char checksum); `importCode(string) → GameState` (throws `SaveError` 'corrupt' on a bad checksum).
  - `GameState = { version, name, classId, level, xp, gold, alloc, hp, mp, pos: {zone, x, y}, respawn: {zone, x, y}, settings: {timedTaps: 'on'|'off'}, rngState, path: {kills:{}, weapons:{}, damageTaken:0, damageAvoided:0} , createdAt, updatedAt }` (the `path` counters are the Path tracker's start).

- [ ] **Step 1: Failing tests:** xp gap 7 full, gap 8 = 85%, gap 20 = 10%; penalty on 0, 9 and 125 gold (0, 0, 12); serialize/deserialize round trip; `deserialize('{oops')` throws 'corrupt'; version 99 throws 'too_new'; export/import round trip; one changed character in a code throws 'corrupt'.
- [ ] **Step 2:** FAIL. **Step 3:** Implement. **Step 4:** PASS. **Step 5:** Commit `feat(rules): rewards and versioned saves`.

### Task 7: Greenvale content

**Files:** Create `data/monsters.json`, `data/zones/greenvale.json`, `tools/build-greenvale.mjs`; Test add to `tests/data.test.js`

**Interfaces:**
- Produces: `MonsterDef = { id, name, family, level, base: {STR,DEX,INT,WIS,VIT}, xp, gold: [min,max], skills: [], sprite }`. Zone file: `{ id, name, width, height, tileSize: 16, layers: { ground: number[], collide: number[] }, playerStart: {x,y}, inn: {x,y}, spawns: [{ packId, monsterIds: string[], area: {x,y,w,h}, max }] }` (tile coordinates).
- Monsters: Field Rat (beast, lvl 1), Meadow Slime (ooze, 2), Thornback Boar (beast, 4), Bandit Scout (humanoid, 5). Packs: rats in 2–3, slimes in 1–2, boars alone, scouts in 2.

- [ ] **Step 1: Failing test:** `greenvale is valid`: layers length = width × height; playerStart, inn and every spawn area are inside bounds and on non-colliding tiles; every spawn's monsterIds exist in monsters.json; no pack `max` above 3.
- [ ] **Step 2:** FAIL. **Step 3:** `tools/build-greenvale.mjs` generates a 64×40 map (Millbrook square with inn in the west, river with two bridges, fields, a bandit camp in the east) and writes the zone JSON; commit both script and output. **Step 4:** PASS. **Step 5:** Commit `feat(data): Greenvale monsters and map`.

### Task 8: Art and credits

**Files:** Create `assets/tiles.png`, `assets/characters.png`, `assets/monsters.png`, `assets/ui.png`, `assets/manifest.json`; Modify `CREDITS.md`

**Interfaces:**
- Produces: `assets/manifest.json` = `{ tiles: {key, frameW:16, frameH:16, file}, sheets: [...], frames: { "<sprite id>": index } }` so scenes look sprites up by the ids used in data.

- [ ] **Step 1:** Get CC0 16×16 packs (Kenney "Tiny Town" and "Tiny Dungeon" first choice) through an allowed source. If none can be fetched, generate original placeholder pixel art with a script in `tools/` and note that in `CREDITS.md`.
- [ ] **Step 2:** Extend `tests/data.test.js`: every `sprite` in monsters.json and the Warrior's sprite exists in `manifest.frames`.
- [ ] **Step 3:** Run → PASS. **Step 4:** Commit `feat(assets): tiles, sprites and credits`.

### Task 9: World scene — map, movement, roaming monsters, encounters

**Files:** Create `src/scenes/WorldScene.js`, `src/ui/Joystick.js`, `src/world/encounter.js`; Test `tests/encounter.test.js`

**Interfaces:**
- Consumes: zone JSON (Task 7), manifest (Task 8), GameState (Task 6).
- Produces: `classifyEncounter({ player: {x,y,facing}, monster: {x,y}, playerAttacked: boolean }) → 'player'|'enemy'|null` (pure, in `src/world/encounter.js`, no Phaser): 'player' if the attack button was pressed with the monster within 20 px in front; 'enemy' if contact comes from the half-plane behind the player's facing; else null. `gatherPack(monsters, hit, radius = 64) → Monster[]` returns the hit monster plus same-`packId` monsters within radius, max 3. Starts `BattleScene` with `{ enemies, opener }`.

- [ ] **Step 1: Failing tests:** front attack → 'player'; contact from behind → 'enemy'; side contact → null; `gatherPack` never returns more than 3 and only same packId.
- [ ] **Step 2:** FAIL. **Step 3:** Implement the pure functions, then the scene: tilemap from layers, collision, player moves 80 px/s (WASD/arrows; touch joystick bottom-left, attack button bottom-right), camera follow, monsters wander inside their spawn area and chase within 48 px, respawn 30 s after defeat, attack swing animation. Autosave position every 10 s and on scene change.
- [ ] **Step 4:** PASS, then manual check in a browser: walk, collide, start all three encounter types. **Step 5:** Commit `feat(world): Greenvale exploration and encounters`.

### Task 10: Battle scene

**Files:** Create `src/scenes/BattleScene.js`, `src/ui/TimingRing.js`

**Interfaces:**
- Consumes: `createBattle`, `performAction`, `chooseEnemyAction`, `chooseAutoAction`, `battleResult` (Task 4); `judgeTap`, `attackMult`, `blockFraction` (Task 5); `xpFromKill`, `defeatPenalty` (Task 6).
- Produces: on end, writes XP, gold, HP, `path` counters to GameState, saves, and returns to WorldScene (won/fled: same spot; lost: `respawn` point, full HP, gold − penalty).

- [ ] **Step 1:** Layout: enemies left, player right (sprites ×3, side-facing), HP/MP bars, command menu (Attack, Skills, Defend, Flee) sized for thumbs (≥ 44 px), damage numbers, event log line.
- [ ] **Step 2:** Timing ring on timed skills and on enemy attacks: ring shrinks over 900 ms toward the target; pass `interrupted: true` if `document.hidden` turned true during the window.
- [ ] **Step 3:** Auto toggle button: when on, each player turn uses `chooseAutoAction` and the 'average' grade.
- [ ] **Step 4:** Results panel (XP, gold) or defeat panel ("You wake at the Millbrook inn. Lost N gold.").
- [ ] **Step 5:** Manual check: win, lose, flee, perfect tap, hidden-tab tap, auto-battle a full fight. **Step 6:** Commit `feat(battle): turn-based battles with timed taps and auto`.

### Task 11: Title, character creation, settings, credits, portrait guard

**Files:** Create `src/scenes/TitleScene.js`, `src/scenes/CreateScene.js`, `src/scenes/SettingsScene.js`, `src/scenes/CreditsScene.js`, `src/storage.js`; Modify `src/main.js`

**Interfaces:**
- Produces: `src/storage.js`: `loadSave() → {state}|{error: 'corrupt'|'too_new', backupKey}|null`, `writeSave(state)`, `backupRaw()`; keys `forgebound.save.v1` and `forgebound.save.backup.<timestamp>`.

- [ ] **Step 1:** Title: New Game, Continue (only with a readable save), Settings, Credits, Export save, Import save. An unreadable save shows "Your save couldn't be read. A backup was kept." and offers New Game (Review Focus 1).
- [ ] **Step 2:** Create: name (1–16 chars, letters, numbers, spaces), class cards for all six; only Warrior selectable, others labeled "Arrives in the next update".
- [ ] **Step 3:** Settings: timed taps on/off, saved in GameState.
- [ ] **Step 4:** Portrait guard in `main.js`: when height > width, show a "Turn your phone sideways" overlay and pause active scenes (Review Focus 5).
- [ ] **Step 5:** Manual check of each path, including pasting a bad import code. **Step 6:** Commit `feat(ui): title, creation, settings, credits`.

### Task 12: Publish and verify M1

**Files:** Modify `README.md` (how to play, controls, how to send feedback)

- [ ] **Step 1:** Create the public repo `jbman03/forgebound` (with John's go-ahead), push `main`, set Pages source to GitHub Actions.
- [ ] **Step 2:** Confirm both workflows go green and the site is live at https://jbman03.github.io/forgebound/.
- [ ] **Step 3:** Open the live site in a browser at 1280×720 and at a phone landscape size (844×390): new game → walk → three encounter types → win → lose → reload → Continue. Check portrait overlay at 390×844. No console errors.
- [ ] **Step 4:** Commit `docs: M1 readme` and tag `m1`.
