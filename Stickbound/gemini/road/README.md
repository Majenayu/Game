# gemini/road/: Champion Road (standalone, ready to merge)

The single-player ladder of Elementick, laid out after the owner's mock-up `gemini/extra/champion-road-map.png`.
It runs on top of the `gemini/screens` app and does not edit any file there.

## Open it

1. `npx vite --port 5190 --strictPort` (cwd `Stickbound/`)
2. http://localhost:5190/gemini/road/

Checks: `npx vitest run gemini/road`, `npx tsc -p gemini/road/tsconfig.json --noEmit`, `node gemini/road/shots.mjs` (14 screenshots into `shots/`, needs the 5190 server).
`npx vite-node gemini/road/table.ts` prints the table below from the data.

## Design

- **Setting:** the Grand Circuit of Brightvale. The player starts at the Rooftop Gym and climbs 8 districts to the Summit.
- **Structure:** 8 districts × 5 champions (4 champions, then the district boss), then Null: 41 fights. Fights unlock one at a time in order. Beaten fights can be replayed.
- **Levels:** champion `i` (0-based) is Lv `i + 1`; Null is Lv 45. AI strength rises from 0.70 to 1.00 along the road, bosses get +0.05, Null 1.15.
- **Arena:** each district fights in its element's arena. The Observatory champions use their own element's arena. Null fights in the shadow arena.
- **Null** copies the first element on the BEATS wheel that beats the player's hero, and the card says which before the fight.
- **Rewards:** every win gives the normal match reward (500 coins, 1500 XP). The first win over a champion adds a bonus. Each boss also gives a fixed chest. Rematches give the match reward only.
- **Chests have fixed contents,** listed on the card before the fight. There is no random roll and nothing is bought.
- **Story:** a premise on the first visit, a line from each champion before and after the fight, one "district cleared" scene per district, and an ending choice after Null: *Take the crown* (title "Champion of Brightvale") or *Offer a rematch* (title "Null's Rival").

## The 41 champions

Coins and XP are the first-win bonus, including the chest coins (on top of the match reward).

| # | Champion | Role | District | Element | Lv | AI | Coins | XP | Chest |
| --- | --- | --- | --- | --- | --- | --- | --- | --- | --- |
| 1 | Cinder Cass | Furnace Apprentice | Molten Foundry | fire | 1 | 0.70 | 100 | 200 |  |
| 2 | Rivet Rosa | Crane Crew Chief | Molten Foundry | earth | 2 | 0.71 | 120 | 220 |  |
| 3 | Smelt Sami | Slag Runner | Molten Foundry | fire | 3 | 0.72 | 140 | 230 |  |
| 4 | Pip and Pyra | Spark Twins | Molten Foundry | fire | 4 | 0.72 | 160 | 250 |  |
| 5 | Forgemaster Hale (boss) | Lord of the Foundry | Molten Foundry | fire | 5 | 0.78 | 900 | 960 | Bronze: 500 coins, Foundry Visor, title Foundry Breaker |
| 6 | Dock Dory | Deckhand | Hydro Dock | water | 6 | 0.74 | 200 | 280 |  |
| 7 | Captain Brine | Tugboat Captain | Hydro Dock | water | 7 | 0.75 | 220 | 290 |  |
| 8 | Volta Marsh | Searchlight Tech | Hydro Dock | lightning | 8 | 0.75 | 240 | 310 |  |
| 9 | Splash Kade | Harbor Diver | Hydro Dock | water | 9 | 0.76 | 260 | 320 |  |
| 10 | Admiral Marina Vex (boss) | Queen of the Docks | Hydro Dock | water | 10 | 0.82 | 1125 | 1160 | Bronze: 600 coins, Harbor Bandana, title Dock Boss |
| 11 | Fern Odell | Gardener | Verdant Dome | leaf | 11 | 0.78 | 300 | 350 |  |
| 12 | Sola Reyes | Grow-Light Tech | Verdant Dome | light | 12 | 0.78 | 320 | 370 |  |
| 13 | Moss Mabel | Root Doctor | Verdant Dome | leaf | 13 | 0.79 | 340 | 380 |  |
| 14 | Thistle | Thorn Sprinter | Verdant Dome | leaf | 14 | 0.80 | 360 | 400 |  |
| 15 | Elder Bramble (boss) | Warden of the Dome | Verdant Dome | leaf | 15 | 0.86 | 1450 | 1360 | Silver: 800 coins, Bloom Scarf, title Garden Guardian |
| 16 | Frost Fizz | Lab Intern | Cryo Lab | ice | 16 | 0.82 | 400 | 430 |  |
| 17 | Zephyr Lin | Cooling Fan Tech | Cryo Lab | wind | 17 | 0.82 | 420 | 440 |  |
| 18 | Doctor Rimesley | Cold Scientist | Cryo Lab | ice | 18 | 0.83 | 440 | 460 |  |
| 19 | Glacia Moon | Snow Skater | Cryo Lab | ice | 19 | 0.84 | 460 | 470 |  |
| 20 | Professor Frostmere (boss) | Head of the Cryo Lab | Cryo Lab | ice | 20 | 0.90 | 1675 | 1560 | Silver: 900 coins, Frost Goggles, title Frost Breaker |
| 21 | Pebble Pax | Rock Thrower | Rune Quarry | earth | 21 | 0.85 | 500 | 500 |  |
| 22 | Hux Heavy | Boulder Lifter | Rune Quarry | gravity | 22 | 0.86 | 520 | 520 |  |
| 23 | Sandy Rourke | Dust Runner | Rune Quarry | earth | 23 | 0.87 | 540 | 530 |  |
| 24 | Rune Sisters | Rune Carvers | Rune Quarry | earth | 24 | 0.88 | 560 | 550 |  |
| 25 | Stone Warden Gorran (boss) | Keeper of the Quarry | Rune Quarry | earth | 25 | 0.93 | 2000 | 1760 | Gold: 1100 coins, Rune Pads, title Stone Mover |
| 26 | Kit Tallow | Rail Runner | Skyrail Heights | wind | 26 | 0.89 | 600 | 580 |  |
| 27 | Tick Tamsin | Rail Timekeeper | Skyrail Heights | time | 27 | 0.90 | 620 | 590 |  |
| 28 | Gusty Mae | Cloud Surfer | Skyrail Heights | wind | 28 | 0.91 | 640 | 610 |  |
| 29 | Captain Vela | Sky Pilot | Skyrail Heights | wind | 29 | 0.92 | 660 | 620 |  |
| 30 | Stormqueen Aira (boss) | Ruler of the Heights | Skyrail Heights | wind | 30 | 0.97 | 2225 | 1960 | Gold: 1200 coins, Gale Cape, title Sky Rider |
| 31 | Volt Kid | Spark Rookie | Lightning Spire | lightning | 31 | 0.93 | 700 | 650 |  |
| 32 | Dyno Ray | Power Plant Boss | Lightning Spire | lightning | 32 | 0.94 | 720 | 670 |  |
| 33 | Rainy Rhea | Storm Chaser | Lightning Spire | water | 33 | 0.95 | 740 | 680 |  |
| 34 | Arc Duo | Blink Brothers | Lightning Spire | lightning | 34 | 0.95 | 760 | 700 |  |
| 35 | Highlord Tesca (boss) | Master of the Spire | Lightning Spire | lightning | 35 | 1.01 | 2650 | 2160 | Crystal: 1500 coins, Volt Trail, title Spire Climber |
| 36 | Lumen Ada | Star Watcher | Starfall Observatory | light | 36 | 0.97 | 800 | 730 |  |
| 37 | Spin Sasha | Moon Spinner | Starfall Observatory | gravity | 37 | 0.98 | 820 | 740 |  |
| 38 | Professor Hourne | Clock Keeper | Starfall Observatory | time | 38 | 0.98 | 840 | 760 |  |
| 39 | Duchess Vantor | Lady of the Well | Starfall Observatory | gravity | 39 | 0.99 | 860 | 770 |  |
| 40 | Grand Marshal Oda (boss) | Keeper of the Circuit | Starfall Observatory | time | 40 | 1.05 | 2975 | 2360 | Crystal: 1700 coins, Starfall Halo, title Star Reader |
| 41 | Null (boss) | The Unbeaten | The Summit | copies | 45 | 1.15 | 4500 | 3000 | Legendary: 3000 coins, Null Aura, title of the chosen ending |

**Totals for a full first clear (bonus only):** 34,860 coins, 31,880 XP, 9 cosmetics, 9 titles.
Adding the match reward for 41 wins gives 20,500 coins and 61,500 XP more.

## Files

| File | What it holds |
| --- | --- |
| `data.ts` | Districts, champions, chests, story text and the level, AI, reward and unlock rules. Pure data, no DOM. |
| `state.ts` | Progress: champions beaten = `profile.road`; titles, ending, story seen and the pending fight in localStorage `ek.road`. |
| `mapart.ts` | The map drawn in code, laid out after `gemini/extra/champion-road-map.png`: neon city with billboards, large floating islands (each baked once into a lit and a dim canvas), the Summit vortex, glowing energy roads (gold up to the next fight, violet beyond, faint violet when locked). |
| `road.ts` | Map page, champion card, story panel, ending choice, results page, `installRoad()`. |
| `main.ts`, `boot.ts`, `index.html` | Standalone entry (opens on `?page=road`). |
| `road.test.ts` | Structure, rising levels and AI, rewards, unlocks, Null's element, banned words. |
| `shots.mjs`, `table.ts` | Screenshot script and table printer. |

## Merge into the main app

1. In `gemini/screens/main.ts`, `import { installRoad } from '../road/road'` and call `installRoad()` before the first page is drawn. This replaces `pages.road` and wraps `pages.victory` so road fights show the road results.
2. Delete `gemini/road/main.ts`, `boot.ts` and `index.html`.
3. When the screens move into `src/`, replace the 40-champion list in `src/content/champions.ts` with `CHAMPIONS` from `data.ts` (same count, same order rule), and feed `levelOf`/`aiOf` into `championFight.ts`.
4. Move the `ek.road` fields into the main save version when the save format is next bumped.

## Known limits

- Depends on the `gemini/screens` files (committed by the other session). Re-check the imports if those files change.
- The cosmetics are names and icons only; the dress-up drawing does not exist yet.
- The Summit spire runs off the top edge of the map on purpose, as in the mock-up.
