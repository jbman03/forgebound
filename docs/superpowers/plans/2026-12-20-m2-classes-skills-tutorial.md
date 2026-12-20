# Forgebound M2 — Classes, Skills, Status Effects, Tutorial — Implementation Plan

> **For agentic workers:** REQUIRED SUB-SKILL: Use superpowers:subagent-driven-development or superpowers:executing-plans to implement this plan task-by-task. Steps use checkbox (`- [ ]`) syntax for tracking.

**Goal:** All six starting classes playable with ~6 skills each (unlocked by level, upgradable with skill points), status effects in battle, smarter auto-battle, and a skippable tutorial.

**Architecture:** Same split as M1: rules in `rules/` (pure, tested), content in `data/`, screens in `src/`. Skills become data with a `kind` (physical, magic, heal, buff, debuff) and optional `status`; the combat engine gains a small status system.

**Tech Stack:** Phaser 3.90.0, plain ES modules, Node 22 test runner.

**Spec:** `docs/superpowers/specs/2026-12-20-forgebound-design.md` (Classes, Leveling, Combat sections; FF8-style leveling as amended).

## Global Constraints

- Everything in M1's Global Constraints still holds.
- Skill unlock levels per class: 1, 3, 5, 8, 11, 14 (six skills). Level cap 15.
- Skill points: 1 per level gained. A skill's rank goes 1 to 3; each rank above 1 costs 1 point and adds +15% to its power (mult or heal) and lasts 1 turn longer if it applies a status.
- Damage kinds: physical uses `atk` vs `def`; magic uses `matk` vs `mdef`. Heals use `matk × mult` and never exceed max HP.
- Statuses: poison/burn/bleed deal a % of max HP at the start of the target's turn; stun skips the target's next turn; slow cuts speed 30%; shield absorbs damage until spent; regen heals a % of max HP each turn start. Each lasts N turns. A status re-applied refreshes its duration (no stacking).
- Auto-battle priority (spec): heal under 40% HP if a heal is ready, otherwise the strongest affordable damage skill, otherwise attack.
- Tutorial: skippable at the start and replayable from the Menu; never blocks play.

## Review Focus

1. A poisoned combatant dying from a status tick at the start of its turn: the battle ends correctly and the dead combatant never acts. (Task 2)
2. Stun on a combatant who has already acted this round: it skips its next turn, not two turns. (Task 2)
3. A heal at full HP or overheal: HP never exceeds max; MP is still spent. (Task 2)
4. Old M1 saves (no skill ranks or points): load with all unlocked skills at rank 1 and points equal to levels gained so far. (Task 3)
5. Tutorial on a returning player: never shown again once finished or skipped, and replay restarts cleanly without moving the hero somewhere unsafe. (Task 7)

---

### Task 1: Skill data for all classes and monsters

**Files:** Modify `data/skills.json`, `data/classes.json`, `data/monsters.json`; Test `tests/data.test.js`

**Interfaces:** `SkillDef = { id, name, kind: 'physical'|'magic'|'heal'|'buff'|'debuff', mult, mp, timed, target: 'enemy'|'self', status?: { id, turns, chance, power? }, unlock: number, description }`. `ClassDef.skills` = six skill ids in unlock order; every class `enabled: true`.

- [ ] Failing tests: every class has exactly 6 skills with unlock levels 1,3,5,8,11,14 in order; every skill id referenced by classes/monsters exists; kinds and status ids are from the allowed sets; heal/buff skills target self.
- [ ] Write the data (Warrior: Power Strike, Shield Wall, Cleave, Rending Blow (bleed), Battle Cry (regen), Earthshaker (stun); Ranger: Aimed Shot, Poison Arrow, Hunter's Mark (slow), Quick Draw, Volley, Piercing Shot; Mage: Firebolt (burn), Frost Lance (slow), Arcane Shield, Lightning, Mana Surge (heal MP→ heal), Meteor; Cleric: Smite, Heal, Bless (shield), Holy Light, Renew (regen), Judgment (stun); Rogue: Backstab, Poison Blade, Evade (shield), Hamstring (slow), Shadow Strike, Death Mark (bleed); Warden: Thorn Lash (bleed), Bark Skin (shield), Entangle (stun), Wild Growth (regen), Stone Fist, Storm Call (magic)). Monsters: spider `web_spit` (slow), bandit `dirty_blade` (poison).
- [ ] Pass; commit `feat(data): skills for all six classes`.

### Task 2: Combat kinds and status effects

**Files:** Modify `rules/combat.js`; Test `tests/combat.test.js`, new `tests/status.test.js`

**Interfaces:** Combatant gains `statuses: { [id]: { turns, power } }` (default `{}`). Events add `heal`, `status_on`, `status_tick`, `status_off`, `stunned`, `absorbed`. `performAction(state, action, timingMult, rank = 1)`. New `startTurn(state) → events` is called inside `performAction` before the actor acts and resolves ticks/stun; `currentActor` skips anyone who dies from a tick.

- [ ] Failing tests for each Global Constraint rule and Review Focus 1-3 (poison kill at turn start ends battle; stun skips exactly one turn; heal capped; shield absorbs then breaks; slow reorders next round; magic uses matk vs mdef; rank 3 = +30% power).
- [ ] Implement; pass; commit `feat(rules): skill kinds and status effects`.

### Task 3: Skill unlocks, ranks, points, save migration

**Files:** Create `rules/skills.js`; Modify `rules/leveling.js`, `rules/save.js`; Test `tests/skills.test.js`, `tests/save.test.js`

**Interfaces:** `unlockedSkills(cls, level, skillsById) → SkillDef[]`; `rankOf(state, id) → 1..3`; `rankUp(state, id, cls, skillsById) → state` (throws if locked, maxed or no points); `applyXp` adds `skillPoints += levelsGained`. GameState adds `skillRanks: {}`, `skillPoints: 0`, `tutorial: 'new'|'active'|'done'`; migrate fills defaults (`skillPoints = level - 1`, `tutorial: 'done'` for existing saves).

- [ ] Failing tests incl. Review Focus 4; implement; pass; commit `feat(rules): skill unlocks, ranks and points`.

### Task 4: Auto-battle priority and enemy skills

**Files:** Modify `rules/combat.js`; Test `tests/combat.test.js`

- [ ] Failing tests: auto heals under 40% HP when a heal is affordable; otherwise strongest damage skill by expected damage; never a locked skill; enemies use their skills ~30% of the time.
- [ ] Implement; pass; commit `feat(rules): smarter auto-battle`.

### Task 5: Battle screen for skills and statuses

**Files:** Modify `src/scenes/BattleScene.js`

- [ ] Skills sub-menu shows unlocked skills in two rows of three with MP cost and rank stars; self-target skills skip target choice; status tags (PSN, BRN, BLD, STN, SLW, SHD, RGN with turns) under each HP bar; heal numbers in green; event log lines for all new events. Manual check per class.
- [ ] Commit `feat(battle): skills and status display`.

### Task 6: All classes in creation, Skills screen in the Menu

**Files:** Modify `src/scenes/CreateScene.js`, `src/scenes/SettingsScene.js`; Create `src/scenes/SkillsScene.js`

- [ ] All six class cards selectable. Menu gains "Skills": list of the class's six skills (locked ones greyed with unlock level), rank, description, and a "Rank up" button when points are available. Manual check.
- [ ] Commit `feat(ui): all classes and Skills screen`.

### Task 7: Tutorial

**Files:** Create `rules/tutorial.js`, `src/ui/TutorialOverlay.js`; Modify `src/scenes/WorldScene.js`, `src/scenes/SettingsScene.js`, `src/scenes/CreateScene.js`; Test `tests/tutorial.test.js`

**Interfaces:** `TUTORIAL_STEPS = ['move','find_rat','first_strike','timing','win','rest','skills','done']`; `nextStep(step, event) → step` (events: `moved`, `near_monster`, `battle_start:player`, `timing_used`, `battle_won`, `rested`, `skills_opened`, `skip`).

- [ ] Failing tests: each event advances only its own step; `skip` jumps to done from anywhere; done never changes. Implement; overlay shows one short instruction at a time with a Skip button; Create offers "Play the tutorial?"; Menu has "Replay tutorial" (sets step to move, puts hero at Millbrook start). Pass; commit `feat: tutorial`.

### Task 8: Balance simulation (play-test bot, first version)

**Files:** Create `tools/sim.mjs`; Test `tests/balance.test.js`

- [ ] Failing test: a level-1 hero of each class using auto-battle beats a 2-rat pack in ≥90% of 200 seeded fights and a level-3 hero beats a Thicket Spider in ≥70%; no class wins a fight in under 2 turns on average (no one-shotting). Tune skill numbers until it passes. Commit `test: balance sim for all classes`.

### Task 9: Publish and verify

- [ ] Final whole-branch review; fix Critical/Important; merge to main; push; confirm deploy; check one fight per class in the browser at phone landscape size; version label `v0.1 M2`.
