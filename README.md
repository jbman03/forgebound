# Forgebound

A browser fantasy RPG where you grow stronger through classes you earn and gear you forge.
Single-player, plays on phone (turned sideways) and PC.

**Play:** https://jbman03.github.io/forgebound/


## Levels to 100 (0.6.1)

- The highest level is 100. A level still takes about 11 ordinary fights past 50.
- Each class gains a skill at 60 and another at 80. Skill ranks go past 5: one more every ten levels from 60, up to 10.
- Guardians and rift keepers toughen up past level 32, because skill ranks had made them fall in two turns. Rifts go to depth 40.

## Milestone 1 — Walk Greenvale and fight
- Pick one of six classes.
- Explore Greenvale from the village of Millbrook. Monsters roam in plain sight.
- Hit a monster first for a **first strike** (you act first, +20% damage). Get caught from behind and it moves first.
- Turn-based battles: Attack, Skills, Defend, Flee. Attacks, timed skills and enemy attacks show a bar: tap in the green for a bonus. Gold is perfect: your strike can't miss, and a gold block stops critical hits.
- **Parry:** on enemy attacks, tap on the thin white line in the middle of the gold. You take no damage and strike back.
- Attacks can **miss** (faster fighters hit and dodge more) or land a **critical hit** for 1.5x damage.
- **Auto** button in battle plays your turns for you, with no tap bonuses. Playing by hand is stronger in hard fights. Timed taps can be turned off in the Menu.
- Walk into the Millbrook inn door to rest (full HP and MP). Losing a battle wakes you at the inn and costs 10% of your gold.
- The game saves on its own. Use **Export save** / **Import save** to move between phone and PC.

## Milestone 3 — Gather, forge and shop
- **Leveling:** 1,000 XP per level (highest level is 100). The Hero screen shows your level, XP and what the next level gives.
- **Gathering:** walk up to copper rocks, logs and flax and press Space (or TAKE). Monsters drop materials too.
- **FORGE:** make weapons, armor and charms. Better materials, smithing level and hammer taps give better odds of Uncommon, Rare and Epic gear. Upgrade gear to +5 with gold and materials, or salvage it.
- **Off-hand gear:** shields for Warrior, Cleric and Warden (block more), parrying daggers for Rogue (wider parry line), quivers for Ranger, spell books for Mage.
- **STORE:** spend gold on ready-made gear and materials, or sell gear you don't need.
- **APOTHECARY:** buy potions, or brew them from materials. Carry up to 5 of each. In battle, **Items** uses one and takes your turn. AUTO never spends them.
- **Grask One-Eye:** a level 8 boss north of the bandit camp. Forge good gear first.

## Milestone 4, part 1 — Quests
- A five-part story quest starts by itself and leads from the first rats to Grask One-Eye. A gold arrow points to your next goal.
- Take side quests at the **QUESTS** board in Millbrook and collect rewards there. Some raise a stat for good.

## World 1 — Town, three areas and a rift
- **Millbrook** is a safe town. The **East Gate** leads to areas **1-1**, **1-2** and **1-3**.
- Each area runs left to right and gets harder. A guardian holds the locked gate at the end; beat it to open the next area.
- A **rift** gate is hidden off the path in 1-3. It's optional, its layout changes every visit, and its keeper drops Rare or better gear.
- **Rift depths:** beating the keeper opens the next depth, about three levels harder, with higher level gear. This is where heroes grow from level 15 to 100.
- **Enemy levels:** ordinary enemies stay near 78% of your level and guardians near 115%, never below the area's own level. Rift depths have fixed levels.
- **Evolve:** at the FORGE, grow one item for the whole game: into its stronger form, then up through the grades. Weapons get new names from Epic up.
- **Lucky shelf:** three random finds at the STORE, restocked when you beat a guardian or for gold.
- **Reforge:** raise any item to your own level at the FORGE, so gear keeps up.
- Maps come from definitions in `rules/areas.js`; new worlds are mostly data.

## 0.6 — Runes and the Runesmith
- **Runes:** once World 2 is open, the forge has a Runes tab. Any hero can carve one rank I rune into each item. Ten kinds, for you and for Tess.
- **Runesmith:** a second class. Forge 25 pieces, then talk to Ysra in Thornhollow and beat her golem alone. It adds rank II and III runes, second slots and three skills, over 10 levels.
- `rules/runes.js`; items carry `runes: [{ id, rank }]`, and the save carries `second`.

## 0.5.1 — Training yard
- North-east corner of Millbrook, run by Sergeant Hale. **Drills** (strike, block, parry) give medals, and each new medal raises a stat for good. The **Arena** is endless waves that pay only for a new best. The **Dummy** never falls and counts your damage.
- `rules/training.js`, `src/scenes/TrainingScene.js`; yard fights are "special" battles in `BattleScene` that never touch your HP, gold or XP.

## 0.5 — Balance and squads
- **Leveling:** levels 1 to 5 cost 1000 XP each, then every level asks for 300 more. A level takes about 4 to 12 ordinary fights. Allies share XP.
- **Squads** (`rules/squads.js`): enemies move and fight in formation. A LEADER makes the rest hit harder and leaves them shaken when beaten first; a GUARD softens single blows at the others; a HUNTER goes for your weakest; a HEALER mends.
- `tests/pacing.test.js` holds leveling speed and fight difficulty in place.

## 0.4 — World 2, Ashwood
- **Ashwood** opens when the World 1 story is done: the town of Thornhollow, areas 2-1 to 2-3, a new rift, a second secret bush, 6 story quests and 3 side quests.
- **Teams:** Tess joins you. Up to three heroes can fight, each with their own turn, skills and gear (HERO, then Team). Allies are always your level. In the Menu, choose whether you command them or they act alone.
- **Balance:** a team meets bigger groups and tougher guardians. Going alone always stays possible.
- **New gear tier:** Blackiron and Emberwood gear from level 14, plus a unique from Foreman Brask on each difficulty.
- Code: `rules/team.js` (allies), `rules/worlds.js` (what is open), `data/allies.json`, `tools/build-thornhollow.mjs`.

## 0.3 — Story release
- **People and story:** talk to five people in Millbrook. Story scenes play after each main quest, and the **Story** tab lets you read them again.
- **Guardians** wind up before a heavy blow: defend, block, parry, or stun them to cancel it.
- **Momentum:** good taps fill a meter. When it's full, use your class's finisher (F). AUTO never builds it.
- **Elites:** rare glowing enemies with better rewards.
- **Handy buttons:** quick heal (H), wear best, reforge all, bulk salvage, battle speed, return to town, full screen, sound on or off.

## Save slots and difficulty
- Three save slots: play, export, import or delete heroes from **Heroes and save slots** on the title screen.
- Easy, Normal, Hard and **Sundered**. Each changes enemies, rewards, what the store sells, how good forged gear can get, and which unique item Grask drops. Change it any time in the Menu.

## Controls
| | PC | Phone |
| --- | --- | --- |
| Move | WASD or arrow keys | Drag on the left half of the screen |
| Attack on the map | Space or J | HIT button |
| Battle commands | Click, or keys 1-5 | Tap |
| Timed tap | Space or click | Tap anywhere |
| Gather | Space or J | TAKE button |
| Hero / gear / skills / quests / potions | C / G / K / Q / P | HERO button |
| Menu | Esc | MENU (top right) |

## Feedback
Tell Claude what felt good or bad. Export your save from the Menu if something broke, so it can be reproduced.

## Development
- No build step. `npm test` runs the rules tests (Node 22). `npm run serve` serves the game locally.
- Game rules live in `rules/` (no Phaser), screens in `src/`, content in `data/`, art in `assets/` (`tools/make-art.py`).
- Design: `docs/superpowers/specs/`. Plans: `docs/superpowers/plans/`.

## Secrets
One bush in each world hides a hollow. Look for the one that rustles when you walk by. It moves after you beat what's inside.
