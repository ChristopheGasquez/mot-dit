import { computed, inject, Injectable, signal } from '@angular/core';
import { map, Observable, Subscription, take, tap, timer } from 'rxjs';

import { MOTDIT } from '../models/motdit.constants';
import { CurrentGame, GameStatus, GuessError, Lang, WordLength } from '../models/motdit.model';
import { evaluate } from '../motdit/evaluate';
import { keyboardState } from '../motdit/keyboard-state';
import { pickWord } from '../motdit/pick-word';
import { validateGuess } from '../motdit/validate-guess';
import { Dictionary, DictionaryService } from './dictionary.service';

/** Time between two tiles of a guess turning over; also the duration of the CSS animation. */
export const REVEAL_STEP_MS = 300;

/** The game being played: typing, guesses and their colors. */
@Injectable({ providedIn: 'root' })
export class GameService {
  readonly #dictionaries = inject(DictionaryService);
  #dictionary?: Dictionary;
  #reveal?: Subscription;

  readonly #game = signal<CurrentGame | null>(null);
  readonly game = this.#game.asReadonly();
  // performance.now() when the clock last started, null while it is stopped
  #since: number | null = null;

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
    if (game.guesses.at(-1) === game.word) {
      return 'won';
    }
    return game.guesses.length === MOTDIT.MAX_TRIES ? 'lost' : 'playing';
  });

  start(lang: Lang, wordLength: WordLength, firstLetterGiven: boolean): Observable<void> {
    return this.#dictionaries.get(lang, wordLength).pipe(
      map((dictionary) => {
        this.#dictionary = dictionary;
        this.#reveal?.unsubscribe();
        this.#revealing.set(false);
        // The clock starts when the grid shows (CA-40)
        this.#since = null;
        // Played words are tracked with the end of the game (MD-110)
        const { word } = pickWord(dictionary.solutions, new Set(), Math.random);
        this.#game.set({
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

  /** A letter A to Z; ignored when the row is full (CA-15) or the game is over. */
  typeLetter(letter: string): void {
    const game = this.#game();
    if (!this.#accepts(game) || game.input.length === game.wordLength) {
      return;
    }
    this.#game.set({ ...game, input: game.input + letter });
  }

  /** Removes the last letter typed, never the locked first letter (CA-14). */
  deleteLetter(): void {
    const game = this.#game();
    if (!this.#accepts(game) || game.input.length <= this.#lockedLength(game)) {
      return;
    }
    this.#game.set({ ...game, input: game.input.slice(0, -1) });
  }

  /** Plays the current row: the reason it is refused, or null when it is played. */
  submit(): GuessError | null {
    const game = this.#game();
    if (!this.#accepts(game) || !this.#dictionary) {
      return null;
    }
    const error = validateGuess(game.input, this.#dictionary.accepted, game);
    if (!error) {
      this.#game.set({
        ...game,
        guesses: [...game.guesses, game.input],
        input: game.word.slice(0, this.#lockedLength(game)),
      });
      if (this.status() !== 'playing') {
        this.pause();
      }
      this.#revealGuess(game.wordLength);
    }
    return error;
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
      this.#game.set({ ...game, elapsedMs: this.elapsedMs() });
      this.#since = null;
    }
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

  #lockedLength(game: CurrentGame): number {
    return game.firstLetterGiven ? 1 : 0;
  }
}
