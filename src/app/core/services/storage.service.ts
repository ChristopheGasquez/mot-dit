import { Injectable } from '@angular/core';

import {
  CachedStats,
  CurrentGame,
  FinishedGame,
  Played,
  Prefs,
  Profile,
  QueueItem,
  Session,
} from '../models/motdit.model';

const SESSION_KEY = 'motdit:session';
const PREFS_KEY = 'motdit:prefs';
const ONBOARDED_KEY = 'motdit:onboarded';
const GUEST: Session = { profile: 'guest' };
// Most recent finished games kept on the device
const GAMES_KEPT = 200;

function byPlayedAt(a: FinishedGame, b: FinishedGame): number {
  return a.playedAt.localeCompare(b.playedAt);
}

@Injectable({ providedIn: 'root' })
export class StorageService {
  session(): Session {
    return this.#read<Session>(SESSION_KEY) ?? GUEST;
  }

  saveSession(session: Session): void {
    this.#write(SESSION_KEY, session);
  }

  prefs(): Partial<Prefs> {
    return this.#read<Partial<Prefs>>(PREFS_KEY) ?? {};
  }

  savePrefs(prefs: Prefs): void {
    this.#write(PREFS_KEY, prefs);
  }

  /** The rules were closed once on this device (CA-90). */
  onboarded(): boolean {
    return this.#read<boolean>(ONBOARDED_KEY) ?? false;
  }

  saveOnboarded(): void {
    this.#write(ONBOARDED_KEY, true);
  }

  current(profile: Profile): CurrentGame | null {
    return this.#read<CurrentGame>(`motdit:${profile}:current`);
  }

  saveCurrent(profile: Profile, game: CurrentGame): void {
    this.#write(`motdit:${profile}:current`, game);
  }

  /** A game being played follows the player who signs in (CA-137). */
  moveCurrent(from: Profile, to: Profile): void {
    const game = this.current(from);
    if (game) {
      this.saveCurrent(to, game);
      this.removeCurrent(from);
    }
  }

  removeCurrent(profile: Profile): void {
    this.#remove(`motdit:${profile}:current`);
  }

  games(profile: Profile): FinishedGame[] {
    return this.#read<FinishedGame[]>(`motdit:${profile}:games`) ?? [];
  }

  /** Keeps the most recent games only, by date of play. */
  addGame(profile: Profile, game: FinishedGame): void {
    this.saveGames(profile, [...this.games(profile), game]);
  }

  /** Replaces the games, the most recent kept only (sync). */
  saveGames(profile: Profile, games: FinishedGame[]): void {
    this.#write(`motdit:${profile}:games`, [...games].sort(byPlayedAt).slice(-GAMES_KEPT));
  }

  played(profile: Profile): Played {
    return this.#read<Played>(`motdit:${profile}:played`) ?? {};
  }

  savePlayed(profile: Profile, played: Played): void {
    this.#write(`motdit:${profile}:played`, played);
  }

  /** Sends waiting for the API, in order (signed-in profiles only). */
  queue(profile: Profile): QueueItem[] {
    return this.#read<QueueItem[]>(`motdit:${profile}:queue`) ?? [];
  }

  saveQueue(profile: Profile, queue: QueueItem[]): void {
    this.#write(`motdit:${profile}:queue`, queue);
  }

  /** Last stats received, by filter (signed-in profiles only). */
  stats(profile: Profile): CachedStats {
    return this.#read<CachedStats>(`motdit:${profile}:stats`) ?? {};
  }

  saveStats(profile: Profile, stats: CachedStats): void {
    this.#write(`motdit:${profile}:stats`, stats);
  }

  /** Every key of a profile (current game, games, played words, queue, stats). */
  /** Game data of a profile, the game being played aside (reset, CA-84). */
  removeGameData(profile: Profile): void {
    for (const key of ['games', 'played', 'stats', 'queue']) {
      this.#remove(`motdit:${profile}:${key}`);
    }
  }

  removeProfile(profile: Profile): void {
    try {
      const prefix = `motdit:${profile}:`;
      Object.keys(localStorage)
        .filter((key) => key.startsWith(prefix))
        .forEach((key) => localStorage.removeItem(key));
    } catch {
      // Storage blocked: nothing was kept on the device either
    }
  }

  #remove(key: string): void {
    try {
      localStorage.removeItem(key);
    } catch {
      // Blocked storage: nothing was kept
    }
  }

  #read<T>(key: string): T | null {
    try {
      const raw = localStorage.getItem(key);
      return raw === null ? null : (JSON.parse(raw) as T);
    } catch {
      return null; // blocked storage or corrupted value
    }
  }

  #write(key: string, value: unknown): void {
    try {
      localStorage.setItem(key, JSON.stringify(value));
    } catch {
      // Full or blocked storage: the app keeps going in memory
    }
  }
}
