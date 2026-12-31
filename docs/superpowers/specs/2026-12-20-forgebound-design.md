# Forgebound — Design (approved 2026-12-20)

Full living version: https://claude.ai/artifact/CxpLef3M7Dv8hxC8wcXSbg (this file is the repo copy).

## Intent
Single-player, top-down pixel-art fantasy RPG in the browser (phone + PC), hosted on GitHub Pages
(jbman03/forgebound). Power comes from classes you earn and gear you forge. Systems inspired by
Overgeared and Solo Leveling; tone Lord of the Rings / D&D; all names, world and story original.
Built single-player first, structured to become online later without a rewrite.

## Goals / non-goals / anti-goals
- Goals: playable build ASAP then feedback cycles; primary class + condition-locked secondary class with
  separate levels; crafting where material grade drives gear grade and crafted can beat drops; zoned world
  with towns, main story, side quests that buff levels; farming always worthwhile incl. auto-battle/auto-farm;
  good on phone (landscape, touch) and PC (keyboard/mouse).
- Non-goals now: multiplayer/accounts/servers, voice/cutscenes/original music, monetization.
- Anti-goals: spreadsheet feel; grind wall on main story; pay-to-win/pressure timers; copying Overgeared or
  Solo Leveling names/characters/story; clumsy on phone.

## World
Aldmere, six zones: Greenvale 1–10 (Millbrook), Ashwood 8–18 (Thornhollow), Ironreach 15–30 (Dunmorrow),
Saltmarsh 25–40 (Gullhaven), Emberwaste 35–55 (Cinderhold), The Hollow Crown 50+ (Varnhal ruins).
Material tiers T1 Copper/Linen/Rough Hide … T6 Starsilver/Voidsilk. Hub towns: smith, shop, quest board,
inn (save/rest), class trainer. Next zone opens after previous zone's last main quest; under-level warning,
never a block. Premise: the Sundering ended the Age of Forges; rifts open; legacies seed Legendary classes.

**Changed 2026-12-30 with John:** each zone is now a "world" built like classic stage games: a town plus areas N-1, N-2, N-3 that run left
to right, each ending in a guardian and a locked gate, the last one a boss. Every third area hides an optional rift sublevel with the best loot.
Top-down view stays (no jumping). Greenvale is World 1; Ashwood is World 2.

## Classes
Tiers: Common (start) → Advanced (lvl 25 branch, offered by Path tracker) → Rare/Epic (secondary, conditions +
trial) → Legendary (inherited, long chain + trial) → Mythic (one per playthrough, locks the others).
Starting: Warrior (STR,VIT), Ranger (DEX,WIS), Mage (INT,WIS), Cleric (WIS,VIT), Rogue (DEX,STR), Warden (VIT,WIS).
Stats STR DEX INT WIS VIT. Leveling is FF8-style (changed 2026-12-20 after play-testing): every level costs a flat 1000 XP and
adds +1 to the class's two main stats automatically, no free points; most power comes from forged gear and earned classes.
Monsters stay tied to their zone level (no level scaling), so farming still makes you stronger.
Path tracker counts weapon types, damage types, kills by family, damage taken/avoided, healing, crafts by type,
gathering, quest choices — from the very first build.
Secondary: hidden conditions, hint rumors, hidden quest → one-time trial (retry after inn rest); one held at a time;
swapping keeps stored level. First: Runesmith (Rare): primary 10+, craft 25 items, Old Forge Journal (Ashwood) →
trial The Cold Anvil; rune slot, bonus-stat chance on crafts, smith NPCs treat you as master.

## Leveling
Primary (cap 15 in v0.1, 100 final), Secondary (10 / 100), Professions Gathering/Smithing/Leatherworking/Alchemy (15/100).
Secondary level adds 40% of a primary level's stat points. Side quests: big XP + permanent stat point, skill point or
unique item. Monster XP shrinks only when monster is 8+ levels below player. Daily training: +1 permanent stat point,
no penalty for missing. ~6 skills per class by level 15.

## Combat
Map: top-down 16×16 tiles, free movement (virtual joystick / WASD+arrows), visible roaming monsters, no random
encounters. Hitting a monster first = first strike: act first, +20% damage on opening move. Caught from behind =
monster moves first. Same-pack monsters join, max 3 enemies.
Battle: side view, turn order by speed. Attack, Skills (mana/stamina), Item, Defend, Flee. Timed taps: a sliding marker on a bar with a green zone (gold perfect strip) — replaced the ring after play-testing,
+25% (perfect +40%); defensive tap blocks 30%. Toggle off in settings = steady average result. Status: poison, burn,
bleed, stun, slow, shield, regen. Defeat: back to last inn, full HP, lose 10% carried gold; never items or XP.
Auto-battle: editable priority list; average timing result. Auto-farm: cleared areas only, 60% XP/drop rate, offline
cap 8 hours, stops if losing too often, report on return.

## Items / crafting
10 slots. Item level = required level. Grades Common, Uncommon, Rare, Epic, Legendary, Mythic; +1 affix per grade above
Common; Legendary/Mythic unique effect. Material tier (zone) + quality Crude/Standard/Fine/Pristine. Recipes from
trainers/world/bosses; 3-tap anvil mini-game (skippable = average). Grade roll from quality, profession level, mini-game,
class bonuses. Crafted can roll an extra affix drops never have. Salvage; upgrade +1..+10.

## Quests / rifts
3–5 main quests per zone. Side: hunt, gather (monster drops or area-only finds), deliver/craft to grade, hidden.
Rifts E–S, fixed spots, reshuffle daily, 3–5 floors + boss, randomized rooms, 1 Rift Shard to enter, no daily limit.

## v0.1 and milestones
v0.1: title/new/continue/settings; Millbrook, Greenvale, Ashwood, small Thornhollow; ~12 monsters + 2 area bosses + 1 rift
boss; 6 classes ~6 skills to lvl 15; ~7 main + ~12 side quests incl. Runesmith; 4 professions T1–T2, grades to Epic;
first strike, timed taps, status, auto-battle, auto-farm incl. offline; Path tracker; one E-rank rift; daily training;
autosave + inn save on device + export/import code; touch + keyboard/mouse; feedback button copying save + note.
Done: live at jbman03.github.io/forgebound; rules tests pass; play-test bots run every class through main story and
Runesmith unlock, blocking issues fixed.
Milestones pushed as ready: M1 walk Greenvale and fight; M2 classes, skills, leveling; M3 gathering and crafting;
M4 quests, rift, Runesmith, auto-farm (= v0.1).

## Tech
Phaser 3 (vendored, no build step), plain JS modules, GitHub Pages serves repo root. Data in `data/` JSON. Rules in
`rules/` with no Phaser imports (server-runnable, testable). Maps: Tiled JSON (M1 may use a hand-authored grid JSON).
Art: free CC0 and CC-BY 16×16 packs with a credits screen; battle reuses character sprites enlarged, side-facing.
Saves: browser storage + export/import code, versioned format. Tests: Node built-in test runner, GitHub Actions on push.
Build: Claude builds v0.1 directly, kept in John's repo; Teddy's Builder takes later small pieces (monsters, items,
quests as data) once its swarm is running.
