/**
 * The CrazyGames SDK v3 calls online play needs (docs.crazygames.com, read 2026-11-24: sdk/game "Multiplayer
 * features", sdk/user, requirements/multiplayer). Everything is a quiet no-op off CrazyGames.
 * - user.getUser(): show the CrazyGames username in game (required); getUserToken(IN_GAME_AUTH) for the server.
 * - game.updateRoom / leftRoom: the room the player is in and whether friends can join (Join/Invite buttons).
 * - game.isInstantMultiplayer: started from the Multiplayer page, go straight into a joinable private room.
 * - game.inviteParams / addJoinRoomListener: started from, or accepting, an invite: join that room.
 * - game.inviteLink: the "copy invite link" button.
 * - game.gameplayStart / gameplayStop around fights.
 * The SDK is loaded on a crazygames domain, or anywhere with ?cg=1 (its local test mode).
 */
interface CgUser {
  username: string;
  profilePictureUrl?: string;
}
type Params = Record<string, string>;
interface CgSdk {
  init(): Promise<void>;
  environment?: string;
  game: {
    gameplayStart(): void;
    gameplayStop(): void;
    isInstantMultiplayer?: boolean;
    inviteParams?: Params | null;
    updateRoom?(o: { roomId?: string; isJoinable?: boolean; inviteParams?: Params }): void;
    leftRoom?(): void;
    inviteLink?(p: Params): string;
    addJoinRoomListener?(fn: (p: Params) => void): void;
    settings?: { disableChat?: boolean; muteAudio?: boolean };
  };
  user?: {
    isUserAccountAvailable?: boolean;
    getUser?(): Promise<CgUser | null>;
    getUserToken?(o: { signingKeyType: 'IN_GAME_AUTH' }): Promise<string>;
    addAuthListener?(fn: (u: CgUser | null) => void): void;
  };
}
const SDK_URL = 'https://sdk.crazygames.com/crazygames-sdk-v3.js';
let sdk: CgSdk | null = null;
let starting: Promise<boolean> | null = null;
let user: CgUser | null = null;
let playing = false;

export const onCrazyGames = (): boolean => /(^|\.)crazygames\./.test(location.hostname) || new URLSearchParams(location.search).get('cg') === '1';

/** loads and starts the SDK once; true when it is there */
export function cgStart(): Promise<boolean> {
  if (starting) return starting;
  starting = (async () => {
    if (!onCrazyGames()) return false;
    const w = window as unknown as { CrazyGames?: { SDK: CgSdk } };
    if (!w.CrazyGames?.SDK)
      await new Promise<void>((ok, bad) => {
        const s = document.createElement('script');
        s.src = SDK_URL;
        s.onload = () => ok();
        s.onerror = () => bad(new Error('sdk'));
        document.head.appendChild(s);
      }).catch(() => undefined);
    const s = w.CrazyGames?.SDK;
    if (!s) return false;
    try {
      await s.init();
    } catch {
      return false;
    }
    sdk = s;
    if (s.user?.isUserAccountAvailable) {
      user = (await s.user.getUser?.().catch(() => null)) ?? null;
      s.user.addAuthListener?.((u) => (user = u));
    }
    return true;
  })();
  return starting;
}
/** the logged-in CrazyGames user, or null (guest, or not on CrazyGames) */
export const cgUser = (): CgUser | null => user;
/** a fresh signed token for the server (the SDK refreshes it); null for guests */
export async function cgToken(): Promise<string | null> {
  if (!sdk?.user?.getUserToken || !user) return null;
  try {
    return await sdk.user.getUserToken({ signingKeyType: 'IN_GAME_AUTH' });
  } catch {
    return null;
  }
}
/** the player's room for the Join/Invite buttons; null: left every room */
export function cgRoom(room: { id: string; joinable: boolean; code?: string } | null): void {
  if (!sdk) return;
  if (!room) return sdk.game.leftRoom?.();
  sdk.game.updateRoom?.({ roomId: room.id, isJoinable: room.joinable, ...(room.code ? { inviteParams: { room: room.code } } : {}) });
}
export const cgInstant = (): boolean => !!sdk?.game.isInstantMultiplayer;
/** the room code this start came with (invite link or a friend's Join), or null */
export const cgInviteCode = (): string | null => sdk?.game.inviteParams?.room ?? null;
export function cgOnJoin(fn: (code: string) => void): void {
  sdk?.game.addJoinRoomListener?.((p) => p.room && fn(p.room));
}
/** a link that opens the game straight into a room: the CrazyGames link on CrazyGames, else this page ?room= */
export function inviteLink(code: string): string {
  if (sdk?.game.inviteLink) return sdk.game.inviteLink({ room: code });
  const u = new URL(location.href);
  u.search = '';
  u.searchParams.set('room', code);
  return u.toString();
}
/** gameplayStart / gameplayStop, each only once per change */
export function cgPlay(on: boolean): void {
  if (!sdk || playing === on) return;
  playing = on;
  if (on) sdk.game.gameplayStart();
  else sdk.game.gameplayStop();
}
