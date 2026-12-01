// Player ratings, kept in memory and written to a JSON file (env DATA_DIR, default ./data). On Render's free plan
// the disk is wiped on every deploy or restart; attach a Render disk at DATA_DIR to keep ratings (README).
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';
import { START, seasonCarry } from './rating.mjs';

export class Store {
  constructor(dir, now = () => Date.now()) {
    this.dir = dir;
    this.now = now;
    /** key -> { name, rating, peak, wins, games, season, verified } */
    this.players = new Map();
    this.dirty = false;
    if (dir) {
      try {
        const raw = JSON.parse(readFileSync(join(dir, 'ratings.json'), 'utf8'));
        for (const [k, v] of Object.entries(raw.players ?? {})) this.players.set(k, v);
      } catch {
        /* first start */
      }
    }
  }
  /** the player's record for this season (a new season carries the rating halfway back to 1000) */
  get(key, season, name, claim, verified) {
    let p = this.players.get(key);
    if (!p) {
      // unknown player (new, or the server lost its data): trust the client's rating only up to Gold
      const r = Number.isFinite(claim) ? Math.max(0, Math.min(1250, Math.round(claim))) : START;
      p = { name, rating: r, peak: r, wins: 0, games: 0, season, verified };
      this.players.set(key, p);
      this.dirty = true;
    }
    if (p.season !== season) {
      p.rating = seasonCarry(p.rating);
      p.peak = p.rating;
      p.wins = 0;
      p.games = 0;
      p.season = season;
      this.dirty = true;
    }
    if (name && p.name !== name) {
      p.name = name;
      this.dirty = true;
    }
    p.verified = verified;
    return p;
  }
  record(key, rating, won) {
    const p = this.players.get(key);
    if (!p) return;
    p.rating = Math.max(0, rating);
    p.peak = Math.max(p.peak, p.rating);
    p.games++;
    if (won) p.wins++;
    this.dirty = true;
  }
  /** the season's top players who played at least one match */
  board(season, n = 50) {
    return [...this.players.values()]
      .filter((p) => p.season === season && p.games > 0)
      .sort((a, b) => b.rating - a.rating || b.wins - a.wins)
      .slice(0, n)
      .map((p) => ({ name: p.name, rating: p.rating, wins: p.wins, games: p.games, verified: !!p.verified, els: p.els ?? null }));
  }
  flush() {
    if (!this.dir || !this.dirty) return;
    mkdirSync(this.dir, { recursive: true });
    const file = join(this.dir, 'ratings.json');
    writeFileSync(`${file}.tmp`, JSON.stringify({ players: Object.fromEntries(this.players) }));
    renameSync(`${file}.tmp`, file);
    this.dirty = false;
  }
}
