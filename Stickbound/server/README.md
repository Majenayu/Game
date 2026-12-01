# Elementick online server

A small Node WebSocket server for Ranked 1v1 and friend rooms. It pairs players, relays their inputs (lockstep), checks that both games stay in sync, keeps the ratings and serves the online leaderboard. It does not run the fight itself.

Plain Node ESM, one dependency (`ws`), no build step.

## Run on this machine

```
cd Stickbound/server
npm install
npm start            # ws://localhost:8787/ws, health check at http://localhost:8787/health
# tests, from Stickbound/: npx vitest run server
```

The ranked page on localhost connects to `ws://localhost:8787/ws` by itself.

## Settings (environment variables)

| Name | Default | What it does |
|---|---|---|
| `PORT` | 8787 | Port to listen on. Render sets it. |
| `GAME_ID` | empty | Your CrazyGames game id. When set, CrazyGames user tokens are checked (RS256, CrazyGames public keys, `gameId` must match, not expired) and logged-in players play under their CrazyGames name with a tick on the board. When empty, everyone plays as a guest. |
| `ALLOWED_ORIGINS` | empty (any) | Comma list of pages allowed to connect, e.g. `https://*.crazygames.com,https://majenayu.github.io`. `*.domain` allows subdomains. Set this in production. |
| `DATA_DIR` | `./data` | Folder for `ratings.json`. |

Limits: 150 messages per second per connection, 6 connections per IP, 2 KB per message.

## Deploy on Render (free)

1. Render dashboard → New → Web Service → connect the `Majenayu/Game` repo.
2. Root Directory: `Stickbound/server`. Runtime: Node. Build command: `npm install`. Start command: `npm start`.
3. Health check path: `/health`.
4. Add the environment variables above (`GAME_ID`, `ALLOWED_ORIGINS`; `DATA_DIR` only if you add a disk).
5. Deploy. The address is `wss://<service-name>.onrender.com/ws`.
6. Build the game with that address: `VITE_RANKED_SERVER=wss://<service-name>.onrender.com/ws npm run build` (or set it in the GitHub Pages build).

`render.yaml` in this folder holds the same settings if you prefer a Blueprint.

### Things to know about the free plan

- The free service sleeps after about 15 minutes without visitors. The first player after that waits up to about a minute while it wakes; the game shows "Connecting" and waits up to 60 s.
- The free disk is wiped on every deploy and restart, so ratings reset. To keep them, add a Render Disk (paid) mounted at e.g. `/var/data` and set `DATA_DIR=/var/data`.
- One instance only. The server keeps queues and rooms in memory.

## CrazyGames

- In the CrazyGames developer portal, mark the game as multiplayer with lobby size 2.
- Friend rooms use the SDK room calls (`updateRoom`, `leftRoom`, invite links, join-room listener, instant multiplayer). See `gemini/ranked/cg.ts`.
- Check the multiplayer requirements at https://docs.crazygames.com again before submitting.

## Rules the server enforces

- The server owns the rating (Elo, K = 32, start 1000). A new player's claimed rating is capped at 1250.
- A ranked result counts only when both players report the same winner. Different reports, or a state-hash mismatch, end the match as a no contest.
- If one player reports and the other is silent for 10 s, the single report is used. A player who sends no input for 15 s, leaves, disconnects or forfeits loses.
- Seasons are UTC months. At a new season the rating moves halfway back to 1000.
- Friend-room matches are unranked.
