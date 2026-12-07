import { computed, effect, inject, Injectable, signal, untracked } from '@angular/core';
import { catchError, EMPTY, map, Observable, Subscription, take, tap, timer } from 'rxjs';

import { MOTDIT } from '../models/motdit.constants';
import {
  Combo,
  CurrentGame,
  FinishedGame,
  GameResult,
  GameStatus,
  GuessError,
  Lang,
  Profile,
  WordLength,
} from '../models/motdit.model';
import { accountTotals, AccountTotals } from '../motdit/account-totals';
import { evaluate } from '../motdit/evaluate';
import { keyboardState } from '../motdit/keyboard-state';
import { pickWord } from '../motdit/pick-word';
import { score } from '../motdit/score';
import { validateGuess } from '../motdit/validate-guess';
import { AuthService } from './auth.service';
import { Dictionary, DictionaryService } from './dictionary.service';
import { SettingsService } from './settings.service';
import { StorageService } from './storage.service';
import { SyncService } from './sync.service';

/** Time between two tiles of a guess turning over; also the duration of the CSS animation. */
export const REVEAL_STEP_MS = 300;

/** The game being played: typing, guesses and their colors. */
@Injectable({ providedIn: 'root' })
export class GameService {
  readonly #auth = inject(AuthService);
  readonly #dictionaries = inject(DictionaryService);
  readonly #settings = inject(SettingsService);
  readonly #storage = inject(StorageService);
  readonly #sync = inject(SyncService);
  #dictionary?: Dictionary;
  #reveal?: Subscription;

  readonly #game = signal<CurrentGame | null>(null);
  readonly game = this.#game.asReadonly();
  // performance.now() when the clock last started, null while it is stopped
  #since: number | null = null;

  readonly #finished = signal<FinishedGame | null>(null);
  /** The game just over, kept on the device: what the end window shows. */
  readonly finished = this.#finished.asReadonly();

  readonly #totals = signal<AccountTotals | null>(null);
  /** Total and record of the game just over; null for a guest (CA-46, CA-47, CA-48). */
  readonly totals = this.#totals.asReadonly();

  readonly #revealing = signal(false);
  /** While the last guess turns over, the game ignores any input (CA-19). */
  readonly revealing = this.#revealing.asReadonly();
  readonly #revealed = signal(0);
  /** Tiles of the last guess already turned over, while revealing. */
  readonly revealed = this.#revealed.asReadonly();

  readonly evaluations = computed(() => {
    const game = this.#game();
    return game ? game.guesses.map((guess) => evaluate(guess, game.word)) : [];
  });

  /** Key colors: the last guess counts once all its tiles have turned over (CA-07). */
  readonly keyboard = computed(() => {
    const guesses = this.#game()?.guesses ?? [];
    const shown = this.#revealing() ? guesses.slice(0, -1) : guesses;
    return keyboardState(shown, this.evaluations());
  });

  readonly status = computed<GameStatus | null>(() => {
    const game = this.#game();
    if (!game) {
      return null;
    }
    // An abandoned game is over without a winning or a sixth guess
    const finished = this.#finished();
    if (finished?.id === game.id) {
      return finished.result;
    }
    if (game.guesses.at(-1) === game.word) {
      return 'won';
    }
    return game.guesses.length === MOTDIT.MAX_TRIES ? 'lost' : 'playing';
  });

  constructor() {
    // The game being played survives a closed app or a reload (CA-36)
    this.#restore(this.#profile());
    // …and follows the profile of the device: an account that leaves takes its game along (CA-134)
    let profile = this.#profile();
    effect(() => {
      const next = this.#auth.session().profile;
      if (next !== profile) {
        profile = next;
        untracked(() => this.#switchTo(next));
      }
    });
  }

  #switchTo(profile: Profile): void {
    const saved = this.#storage.current(profile);
    // A guest who signs in keeps playing the same game, moved to the account (CA-137)
    if (saved?.id === this.#game()?.id) {
      return;
    }
    this.#reveal?.unsubscribe();
    this.#revealing.set(false);
    this.#since = null;
    this.#finished.set(null);
    this.#totals.set(null);
    this.#game.set(null);
    this.#dictionary = undefined;
    this.#restore(profile);
  }

  #restore(profile: Profile): void {
    const saved = this.#storage.current(profile);
    if (saved) {
      this.#game.set(saved);
      // Needed for the next guesses; already on the device (service worker)
      this.#dictionaries
        .get(saved.lang, saved.wordLength)
        .pipe(
          tap((dictionary) => (this.#dictionary ??= dictionary)),
          catchError(() => EMPTY),
        )
        .subscribe();
    }
  }

  start(lang: Lang, wordLength: WordLength, firstLetterGiven: boolean): Observable<void> {
    return this.#dictionaries.get(lang, wordLength).pipe(
      map((dictionary) => {
        this.#dictionary = dictionary;
        this.#reveal?.unsubscribe();
        this.#revealing.set(false);
        // The clock starts when the grid shows (CA-40)
        this.#since = null;
        this.#finished.set(null);
        this.#totals.set(null);
        // What the record of this game will compare to (data model)
        this.#sync.refreshStats(lang, wordLength);
        const word = this.#draw(lang, wordLength, dictionary.solutions);
        this.#update({
          id: crypto.randomUUID(),
          lang,
          wordLength,
          word,
          firstLetterGiven,
          guesses: [],
          input: firstLetterGiven ? word[0] : '',
          elapsedMs: 0,
        });
      }),
    );
  }

  /**
   * A new game in the same language and length, at once on the game screen (CA-38); the first
   * letter follows the setting, changed for the next game (CA-100).
   */
  replay(): Observable<void> {
    const game = this.#game();
    if (!game) {
      return EMPTY;
    }
    // The game screen stays: the clock starts here, not when it shows
    return this.start(game.lang, game.wordLength, this.#settings.prefs().firstLetterGiven).pipe(
      tap(() => this.resume()),
    );
  }

  /** A letter A to Z; ignored when the row is full (CA-15) or the game is over. */
  typeLetter(letter: string): void {
    const game = this.#game();
    if (!this.#accepts(game) || game.input.length === game.wordLength) {
      return;
    }
    this.#update({ ...game, input: game.input + letter });
  }

  /** Removes the last letter typed, never the locked first letter (CA-14). */
  deleteLetter(): void {
    const game = this.#game();
    if (!this.#accepts(game) || game.input.length <= this.#lockedLength(game)) {
      return;
    }
    this.#update({ ...game, input: game.input.slice(0, -1) });
  }

  /** Plays the current row: the reason it is refused, or null when it is played. */
  submit(): GuessError | null {
    const game = this.#game();
    if (!this.#accepts(game) || !this.#dictionary) {
      return null;
    }
    const error = validateGuess(game.input, this.#dictionary.accepted, game);
    if (!error) {
      const next = {
        ...game,
        guesses: [...game.guesses, game.input],
        input: game.word.slice(0, this.#lockedLength(game)),
      };
      this.#update(next);
      const status = this.status();
      if (status === 'won' || status === 'lost') {
        this.pause();
        this.#finish({ ...next, elapsedMs: this.elapsedMs() }, status);
      }
      this.#revealGuess(game.wordLength);
    }
    return error;
  }

  /** The game is lost, its word revealed and played (CA-32). */
  abandon(): void {
    const game = this.#game();
    if (!this.#accepts(game)) {
      return;
    }
    this.pause();
    this.#finish({ ...game, elapsedMs: this.elapsedMs() }, 'abandoned');
  }

  /** A game without any guess is dropped: it does not count, its word stays free (CA-34). */
  cancel(): void {
    this.#since = null;
    this.#game.set(null);
    this.#storage.removeCurrent(this.#profile());
  }

  /** Displayed time: counted only while the game shows and goes on (CA-40, CA-41). */
  elapsedMs(): number {
    const counted = this.#game()?.elapsedMs ?? 0;
    return this.#since === null ? counted : counted + performance.now() - this.#since;
  }

  /** Starts the clock once the game shows again. */
  resume(): void {
    if (this.#since === null && this.status() === 'playing') {
      this.#since = performance.now();
    }
  }

  /** Stops the clock and keeps the time counted: game hidden or over. */
  pause(): void {
    const game = this.#game();
    if (game && this.#since !== null) {
      const elapsedMs = this.elapsedMs();
      this.#since = null;
      this.#update({ ...game, elapsedMs });
    }
  }

  // Words played are left out; once all are, the cycle starts again without a word (CA-54)
  #draw(lang: Lang, wordLength: WordLength, solutions: readonly string[]): string {
    const profile = this.#profile();
    const played = this.#storage.played(profile);
    const combo: Combo = `${lang}-${wordLength}`;
    const { word, cycleEnded } = pickWord(solutions, new Set(played[combo]?.words), Math.random);
    if (cycleEnded) {
      const reset = { resetAt: new Date().toISOString(), words: [] };
      this.#storage.savePlayed(profile, { ...played, [combo]: reset });
      this.#sync.enqueue(profile, { kind: 'cycleReset', lang, wordLength, resetAt: reset.resetAt });
    }
    return word;
  }

  /** A word is played once revealed: the game joins the games and its word the played ones. */
  #finish(game: CurrentGame, result: GameResult): void {
    const profile = this.#profile();
    const durationSeconds = Math.min(
      Math.floor(game.elapsedMs / 1000),
      MOTDIT.DURATION_SECONDS_MAX,
    );
    const finished: FinishedGame = {
      id: game.id,
      lang: game.lang,
      wordLength: game.wordLength,
      word: game.word,
      result,
      guesses: game.guesses,
      firstLetterGiven: game.firstLetterGiven,
      durationSeconds,
      score: score({ ...game, result, durationSeconds }),
      scoreVersion: MOTDIT.SCORE_VERSION,
      fromGuest: profile === 'guest',
      playedAt: new Date().toISOString(),
    };
    this.#storage.addGame(profile, finished);
    this.#storage.removeCurrent(profile);
    const played = this.#storage.played(profile);
    const combo: Combo = `${game.lang}-${game.wordLength}`;
    const current = played[combo] ?? { resetAt: null, words: [] };
    this.#storage.savePlayed(profile, {
      ...played,
      [combo]: { ...current, words: [...current.words, game.word] },
    });
    this.#finished.set(finished);
    this.#sync.enqueue(profile, { kind: 'game', game: finished });
    this.#totals.set(
      profile === 'guest'
        ? null
        : accountTotals(finished, this.#storage.stats(profile), this.#storage.queue(profile)),
    );
  }

  // Tile i turns over at i steps; the reveal ends once the last one has turned
  #revealGuess(wordLength: number): void {
    this.#revealed.set(0);
    this.#revealing.set(true);
    this.#reveal = timer(0, REVEAL_STEP_MS)
      .pipe(
        take(wordLength + 1),
        tap((step) =>
          step < wordLength ? this.#revealed.set(step + 1) : this.#revealing.set(false),
        ),
      )
      .subscribe();
  }

  #accepts(game: CurrentGame | null): game is CurrentGame {
    return !!game && this.status() === 'playing' && !this.#revealing();
  }

  /** Every change of the game is saved at once: a key typed then the app closed is kept. */
  #update(game: CurrentGame): void {
    this.#game.set(game);
    // The displayed time, so that a game killed without pagehide resumes close to it
    this.#storage.saveCurrent(this.#profile(), { ...game, elapsedMs: this.elapsedMs() });
  }

  #profile(): Profile {
    return this.#auth.session().profile;
  }

  #lockedLength(game: CurrentGame): number {
    return game.firstLetterGiven ? 1 : 0;
  }
}
