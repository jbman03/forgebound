# Forgebound

A browser fantasy RPG where you grow stronger through classes you earn and gear you forge.
Single-player, plays on phone (turned sideways) and PC.

**Play:** https://jbman03.github.io/forgebound/

## Milestone 1 — Walk Greenvale and fight
- Create a Warrior (the other five classes arrive in Milestone 2).
- Explore Greenvale from the village of Millbrook. Monsters roam in plain sight.
- Hit a monster first for a **first strike** (you act first, +20% damage). Get caught from behind and it moves first.
- Turn-based battles: Attack, Skills, Defend, Flee. Timed skills and enemy attacks show a bar: tap while the marker is in the green (gold = perfect).
- **Auto** button in battle plays your turns for you. Timed taps can be turned off in the Menu.
- Walk into the Millbrook inn door to rest (full HP and MP). Losing a battle wakes you at the inn and costs 10% of your gold.
- The game saves on its own. Use **Export save** / **Import save** to move between phone and PC.

## Controls
| | PC | Phone |
| --- | --- | --- |
| Move | WASD or arrow keys | Drag on the left half of the screen |
| Attack on the map | Space or J | HIT button |
| Battle commands | Click, or keys 1-4 | Tap |
| Timed tap | Space or click | Tap anywhere |
| Menu | Esc | MENU (top right) |

## Feedback
Tell Claude what felt good or bad. Export your save from the Menu if something broke, so it can be reproduced.

## Development
- No build step. `npm test` runs the rules tests (Node 22). `npm run serve` serves the game locally.
- Game rules live in `rules/` (no Phaser), screens in `src/`, content in `data/`, art in `assets/` (`tools/make-art.py`).
- Design: `docs/superpowers/specs/`. Plans: `docs/superpowers/plans/`.
