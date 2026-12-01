# Ranked 1v1 (gemini/ranked/)

The Ranked page with online play, standalone on top of `gemini/screens`. Open `/gemini/ranked/` with the server in `Stickbound/server` running.

## What it does

- **Find Match:** online 1v1, each side a squad of 2 with tag swap, best of 3. Players are paired by rating; the search widens from ±100 by 40 per second waited (up to ±800).
- **Practice vs Bot:** offered after 8 s in the queue, from the PRACTICE button and when the server cannot be reached. The bot is the AI rival nearest your rating, marked "(AI)". No rating change; win 700 XP + 250 coins, loss 200 XP + 50 coins.
- **Friend Room:** 5-letter code or invite link, unranked, pays like Local 2P. Rematch swaps sides. On CrazyGames it uses the SDK rooms and invites.
- **Ladder:** Bronze 0, Silver 1100, Gold 1250, Platinum 1400, Diamond 1550, Champion 1700. Divisions III/II/I are 50 points wide. Start 1000.
- **Leaderboard:** 25 AI rivals (always marked AI), real online players from the server (tick = verified CrazyGames user) and you.
- **Seasons:** UTC months, season 1 = November 2026. At a new season the rating moves halfway back to 1000 and you get `100 + 120 × tier` coins if you played that season. No loot boxes, nothing to buy.

## How online works

Lockstep over the server: both games run the same deterministic fight (seeded RNG, 60 Hz) and only exchange key presses. The server picks an input delay from the ping (2 to 9 frames). Every 60 frames both games send a state hash; a mismatch ends the match as a no contest. Both players must report the same winner.

Known limits:
- No rollback, so a high ping means more input delay.
- The free Render server sleeps; the first connect can take up to a minute.
- Everyone is a guest until `GAME_ID` is set on the server.
- Online uses a levelled-down stat curve (`rankedLv`: level 50 is about 15% stronger than level 1) so grinding does not decide matches.

## Files

| File | What |
|---|---|
| `ranked.ts` | Page, overlays (connect, queue, found, room, join, error, season, help) and the result screen. `installRanked()`. |
| `net.ts` | Server address, WebSocket client (`Net`), match link for `play.ts` (`Link`). |
| `rating.ts` | Elo, tiers, divisions, seasons, AI rivals. Same numbers as `server/lib/rating.mjs`. |
| `record.ts` | Season record in localStorage `ek.ranked`. |
| `cg.ts` | CrazyGames SDK calls (user, token, rooms, invites). Loads the SDK only on CrazyGames or with `?cg=1`. |
| `ranked.test.ts` | Unit tests. `shots.mjs` = two-window end-to-end test and screenshots. |

Server address order: `?server=` (localhost pages only), then `VITE_RANKED_SERVER` at build time, then `ws://localhost:8787/ws` on localhost. With none of these the page offers Practice only.

## Shared files changed in gemini/screens

- `fight.ts`: seeded `simRandom()` / `seedSim()`; damage rolls and effect seeds use it.
- `moves.ts`: `rnd` uses `simRandom()`.
- `nav.ts`: `Match.net`, `Match.practice`, `NetSquad`, `NetLink`.
- `save.ts`: new tiers (`TIER_MIN`, `tierOf`), start rating 1000.
- `play.ts`: online tick, state hash, Escape → forfeit prompt, names and levels from the link, net/practice results.

## Merge step

Call `installRanked()` from `gemini/screens/main.ts` (after the pages are registered), the same way `installRoad()` is meant to be added.

## Test

```
cd Stickbound/server && npm start                    # terminal 1
cd Stickbound && npx vite --port 5390 --strictPort   # terminal 2
npx vitest run gemini/ranked server
$env:RANKED_URL='http://localhost:5390/gemini/ranked/'; node gemini/ranked/shots.mjs
```
