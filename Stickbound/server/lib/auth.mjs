// CrazyGames user tokens (docs.crazygames.com/sdk/user, read 2026-11-24): a JWT signed with the IN_GAME_AUTH key,
// public keys in the JWKS below (kid 'ingame-auth'). The server must check the signature, the expiry and that
// gameId matches this game (env GAME_ID). __dangerousUserId from getUser() is never trusted.
import { createPublicKey, verify } from 'node:crypto';

const JWKS_URL = 'https://userportal.crazygames.com/.well-known/jwks.json';
let keys = null;
let keysAt = 0;

async function jwks() {
  if (keys && Date.now() - keysAt < 6 * 3600_000) return keys;
  const r = await fetch(JWKS_URL);
  if (!r.ok) throw new Error(`jwks ${r.status}`);
  keys = (await r.json()).keys ?? [];
  keysAt = Date.now();
  return keys;
}

const b64 = (s) => Buffer.from(s.replace(/-/g, '+').replace(/_/g, '/'), 'base64');

/**
 * Returns { userId, username } for a valid token of this game, or null. `gameId` null: tokens are not accepted
 * (players stay guests), because a token of another game must not sign in here.
 */
export async function verifyToken(token, gameId, now = Date.now(), getKeys = jwks) {
  if (!token || !gameId || typeof token !== 'string' || token.length > 4096) return null;
  const parts = token.split('.');
  if (parts.length !== 3) return null;
  try {
    const head = JSON.parse(b64(parts[0]).toString('utf8'));
    const body = JSON.parse(b64(parts[1]).toString('utf8'));
    if (head.alg !== 'RS256') return null;
    const jwk = (await getKeys()).find((k) => k.kid === head.kid);
    if (!jwk) return null;
    const ok = verify('RSA-SHA256', Buffer.from(`${parts[0]}.${parts[1]}`), createPublicKey({ key: jwk, format: 'jwk' }), b64(parts[2]));
    if (!ok) return null;
    if (String(body.gameId) !== String(gameId)) return null;
    if (typeof body.exp === 'number' && body.exp * 1000 < now) return null;
    if (!body.userId || !body.username) return null;
    return { userId: String(body.userId), username: String(body.username) };
  } catch {
    return null;
  }
}
