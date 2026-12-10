import { HttpClient, HttpErrorResponse } from '@angular/common/http';
import { effect, inject, Injectable, signal, untracked } from '@angular/core';
import { takeUntilDestroyed } from '@angular/core/rxjs-interop';
import { filter, firstValueFrom, fromEvent, merge, Observable, tap } from 'rxjs';

import { MOTDIT } from '../models/motdit.constants';
import {
  CachedStats,
  HistoryResponse,
  Lang,
  PostGamesResponse,
  Profile,
  QueueItem,
  StatsResponse,
  SyncResponse,
  WordLength,
} from '../models/motdit.model';
import { applySync } from '../motdit/apply-sync';
import { AppConfigService } from './app-config.service';
import { AuthService } from './auth.service';
import { ConnectivityService } from './connectivity.service';
import { SettingsService } from './settings.service';
import { StorageService } from './storage.service';

type CycleReset = Extract<QueueItem, { kind: 'cycleReset' }>;

// The largest page of GET /motdit/games
const HISTORY_PAGE_SIZE = 100;

// Architecture: 5 s, 30 s, 2 min, then 5 min at most
const RETRY_DELAYS_MS = [5_000, 30_000, 120_000, 300_000];

/**
 * Sends the queue of the signed-in player (games and list resets, in order), then downloads what
 * changed on the account and its stats (CA-77, CA-78, CA-83).
 */
@Injectable({ providedIn: 'root' })
export class SyncService {
  readonly #http = inject(HttpClient);
  readonly #config = inject(AppConfigService);
  readonly #storage = inject(StorageService);
  readonly #auth = inject(AuthService);
  readonly #online = inject(ConnectivityService).online;
  readonly #settings = inject(SettingsService);

  readonly #pending = signal(0);
  /** Games and resets not sent yet: the discreet icon. */
  readonly pending = this.#pending.asReadonly();
  readonly #synced = signal(0);
  /** Bumped after each download: screens showing account data read it again. */
  readonly synced = this.#synced.asReadonly();

  #running = false;
  #again = false;
  #failures = 0;
  #retry?: ReturnType<typeof setTimeout>;
  // The run in progress, or the last one: never rejects, #run catches its errors
  #current: Promise<void> = Promise.resolve();

  constructor() {
    // Whose queue counts follows the profile of the device
    effect(() => {
      this.#auth.session();
      untracked(() => this.count());
    });
    // Startup, sign-in, sign-in again after an expired session
    effect(() => {
      if (this.#auth.verified() && !this.#auth.sessionExpired()) {
        untracked(() => this.push());
      }
    });
    // Back online, back on the game; a session never confirmed (offline start) is checked first
    merge(
      fromEvent(window, 'online'),
      fromEvent(document, 'visibilitychange').pipe(filter(() => !document.hidden)),
    )
      .pipe(takeUntilDestroyed())
      .subscribe(() => {
        // An expired session is checked first: it may have been renewed elsewhere meanwhile
        if (this.#auth.verified() && !this.#auth.sessionExpired()) {
          this.push();
        } else if (this.#auth.signedIn()) {
          this.#auth.checkSession();
        }
      });
  }

  /** A finished game or a list reset of a signed-in player, sent at once when possible. */
  enqueue(profile: Profile, item: QueueItem): void {
    if (profile === 'guest') {
      return;
    }
    this.#storage.saveQueue(profile, [...this.#storage.queue(profile), item]);
    this.count();
    this.push();
  }

  /** Sends the queue now and waits for the attempt; never fails (sign-out, CA-81). */
  flush(): Promise<void> {
    this.push();
    return this.#current;
  }

  /** One run at a time; calls during a run start a single one at its end. */
  push(): void {
    const { profile } = this.#auth.session();
    const ready = this.#auth.verified() && !this.#auth.sessionExpired() && this.#online();
    if (profile === 'guest' || !ready) {
      return;
    }
    if (this.#running) {
      this.#again = true;
      return;
    }
    this.#running = true;
    clearTimeout(this.#retry);
    this.#current = this.#run(profile).finally(() => {
      this.#running = false;
      if (this.#again) {
        this.#again = false;
        this.push();
      }
    });
  }

  async #run(profile: Profile): Promise<void> {
    try {
      // Stops when the player signed out or switched accounts meanwhile
      while (this.#auth.session().profile === profile) {
        const [next] = this.#storage.queue(profile);
        if (!next) {
          break;
        }
        await (next.kind === 'game' ? this.#sendGames(profile) : this.#sendReset(profile, next));
      }
      if (this.#auth.session().profile === profile) {
        await this.#download(profile);
      }
      this.#failures = 0;
    } catch (error) {
      this.#retryLater(error);
    }
  }

  // Every game is in one of the three lists: all leave the queue, rejected ones stay in games (CA-89)
  async #sendGames(profile: Profile): Promise<void> {
    const games = this.#storage
      .queue(profile)
      .flatMap((item) => (item.kind === 'game' ? [item.game] : []))
      .slice(0, MOTDIT.GAMES_PER_REQUEST_MAX);
    const answer = await firstValueFrom(
      this.#http.post<PostGamesResponse>(`${this.#config.apiUrl}/motdit/games`, { games }),
    );
    const done = new Set([
      ...answer.accepted,
      ...answer.duplicates,
      ...answer.rejected.map(({ id }) => id),
    ]);
    this.#remove(profile, (item) => item.kind === 'game' && done.has(item.game.id));
  }

  async #sendReset(profile: Profile, reset: CycleReset): Promise<void> {
    const { lang, wordLength, resetAt } = reset;
    try {
      await firstValueFrom(
        this.#http.put(`${this.#config.apiUrl}/motdit/cycles/${lang}/${wordLength}`, { resetAt }),
      );
    } catch (error) {
      // A 400 will never pass (date too far in the future): it leaves the queue like a rejected game
      if (!(error instanceof HttpErrorResponse && error.status === 400)) {
        throw error;
      }
    }
    this.#remove(
      profile,
      (item) =>
        item.kind === 'cycleReset' &&
        item.lang === lang &&
        item.wordLength === wordLength &&
        item.resetAt === resetAt,
    );
  }

  async #download(profile: Profile): Promise<void> {
    const { lastServerTime } = this.#auth.session();
    const sync = await firstValueFrom(
      this.#http.get<SyncResponse>(`${this.#config.apiUrl}/motdit/sync`, {
        params: lastServerTime ? { since: lastServerTime } : {},
      }),
    );
    if (this.#auth.session().profile !== profile) {
      return;
    }
    // Read after the answer: a game finished meanwhile is in games, or in the queue for a full sync
    const data = applySync(
      { games: this.#storage.games(profile), played: this.#storage.played(profile) },
      sync,
      this.#storage.queue(profile),
    );
    this.#storage.saveGames(profile, data.games);
    this.#storage.savePlayed(profile, data.played);
    this.#auth.saveServerTime(sync.serverTime);
    await this.#loadStats(profile, sync.full);
    this.#synced.update((count) => count + 1);
  }

  // Everything, and the combination chosen at home (data model)
  async #loadStats(profile: Profile, full: boolean): Promise<void> {
    const { wordLang, wordLength } = this.#settings.prefs();
    const filters: Record<string, Record<string, string | number>> = {
      'all-all': {},
      [`${wordLang}-${wordLength}`]: { lang: wordLang, wordLength },
    };
    const stats: CachedStats = {};
    for (const [key, params] of Object.entries(filters)) {
      stats[key] = await firstValueFrom(
        this.#http.get<StatsResponse>(`${this.#config.apiUrl}/motdit/stats`, { params }),
      );
    }
    this.#saveStats(profile, stats, full);
  }

  /** Stats of a combination at the start of a game online; on an error the cached ones stay. */
  refreshStats(lang: Lang, wordLength: WordLength): void {
    const { profile } = this.#auth.session();
    if (!this.#auth.verified() || !this.#online()) {
      return;
    }
    this.#http
      .get<StatsResponse>(`${this.#config.apiUrl}/motdit/stats`, { params: { lang, wordLength } })
      .subscribe({
        next: (stats) => this.#saveStats(profile, { [`${lang}-${wordLength}`]: stats }),
        error: () => undefined,
      });
  }

  /** Stats of a filter for the statistics screen, kept for offline (CA-69). */
  stats(lang: Lang, wordLength: WordLength | 'all'): Observable<StatsResponse> {
    const { profile } = this.#auth.session();
    // Without a length, the server counts them all
    const params: Record<string, string | number> =
      wordLength === 'all' ? { lang } : { lang, wordLength };
    return this.#http
      .get<StatsResponse>(`${this.#config.apiUrl}/motdit/stats`, { params })
      .pipe(tap((stats) => this.#saveStats(profile, { [`${lang}-${wordLength}`]: stats })));
  }

  /** A page of the account history, beyond the games kept on the device (CA-67). */
  history(lang: Lang, wordLength: WordLength | 'all', page: number): Observable<HistoryResponse> {
    const params: Record<string, string | number> = { lang, page, limit: HISTORY_PAGE_SIZE };
    if (wordLength !== 'all') {
      params['wordLength'] = wordLength;
    }
    return this.#http.get<HistoryResponse>(`${this.#config.apiUrl}/motdit/games`, { params });
  }

  // Read when saving, so that stats received meanwhile stay
  #saveStats(profile: Profile, stats: CachedStats, full = false): void {
    if (this.#auth.session().profile === profile) {
      this.#storage.saveStats(profile, { ...(full ? {} : this.#storage.stats(profile)), ...stats });
    }
  }

  #remove(profile: Profile, done: (item: QueueItem) => boolean): void {
    if (this.#auth.session().profile === profile) {
      this.#storage.saveQueue(
        profile,
        this.#storage.queue(profile).filter((item) => !done(item)),
      );
      this.count();
    }
  }

  #retryLater(error: unknown): void {
    // An expired session waits for the player to sign in again
    if (error instanceof HttpErrorResponse && error.status === 401) {
      return;
    }
    const retryAfter =
      error instanceof HttpErrorResponse && error.status === 429
        ? Number(error.error?.params?.retryAfter) * 1000
        : 0;
    const delay =
      retryAfter || RETRY_DELAYS_MS[Math.min(this.#failures, RETRY_DELAYS_MS.length - 1)];
    this.#failures++;
    this.#retry = setTimeout(() => this.push(), delay);
  }

  /** Counts the queue again, after it was changed outside (reset). */
  count(): void {
    const { profile } = this.#auth.session();
    this.#pending.set(profile === 'guest' ? 0 : this.#storage.queue(profile).length);
  }
}
