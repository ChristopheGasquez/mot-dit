import { computed, inject, Injectable, signal } from '@angular/core';
import { map, Observable } from 'rxjs';

import { MOTDIT } from '../models/motdit.constants';
import { CurrentGame, GameStatus, GuessError, Lang, WordLength } from '../models/motdit.model';
import { evaluate } from '../motdit/evaluate';
import { pickWord } from '../motdit/pick-word';
import { validateGuess } from '../motdit/validate-guess';
import { Dictionary, DictionaryService } from './dictionary.service';

/** The game being played: typing, guesses and their colors. */
@Injectable({ providedIn: 'root' })
export class GameService {
  readonly #dictionaries = inject(DictionaryService);
  #dictionary?: Dictionary;

  readonly #game = signal<CurrentGame | null>(null);
  readonly game = this.#game.asReadonly();

  readonly evaluations = computed(() => {
    const game = this.#game();
    return game ? game.guesses.map((guess) => evaluate(guess, game.word)) : [];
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
    if (this.status() !== 'playing' || !game || game.input.length === game.wordLength) {
      return;
    }
    this.#game.set({ ...game, input: game.input + letter });
  }

  /** Removes the last letter typed, never the locked first letter (CA-14). */
  deleteLetter(): void {
    const game = this.#game();
    if (this.status() !== 'playing' || !game || game.input.length <= this.#lockedLength(game)) {
      return;
    }
    this.#game.set({ ...game, input: game.input.slice(0, -1) });
  }

  /** Plays the current row: the reason it is refused, or null when it is played. */
  submit(): GuessError | null {
    const game = this.#game();
    if (this.status() !== 'playing' || !game || !this.#dictionary) {
      return null;
    }
    const error = validateGuess(game.input, this.#dictionary.accepted, game);
    if (!error) {
      this.#game.set({
        ...game,
        guesses: [...game.guesses, game.input],
        input: game.word.slice(0, this.#lockedLength(game)),
      });
    }
    return error;
  }

  #lockedLength(game: CurrentGame): number {
    return game.firstLetterGiven ? 1 : 0;
  }
}
