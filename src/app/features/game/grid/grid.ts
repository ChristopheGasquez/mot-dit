import { Component, computed, input } from '@angular/core';
import { TranslocoPipe } from '@jsverse/transloco';

import { MOTDIT } from '../../../core/models/motdit.constants';
import { CurrentGame, LetterState } from '../../../core/models/motdit.model';

type TileState = LetterState | 'empty' | 'typed' | 'current' | 'locked';

interface Tile {
  letter: string;
  state: TileState;
}

@Component({
  imports: [TranslocoPipe],
  selector: 'app-grid',
  styleUrl: './grid.scss',
  templateUrl: './grid.html',
})
export class Grid {
  readonly game = input.required<CurrentGame>();
  readonly evaluations = input.required<LetterState[][]>();
  readonly playing = input.required<boolean>();

  protected readonly tries = MOTDIT.MAX_TRIES;

  protected readonly rows = computed(() => {
    const game = this.game();
    return Array.from({ length: MOTDIT.MAX_TRIES }, (_, row): Tile[] => {
      if (row < game.guesses.length) {
        const states = this.evaluations()[row];
        return [...game.guesses[row]].map((letter, i) => ({ letter, state: states[i] }));
      }
      if (row === game.guesses.length && this.playing()) {
        return this.#currentRow(game.input, game.wordLength);
      }
      // Rows not played yet show the locked first letter (CA-13)
      return Array.from({ length: game.wordLength }, (_, i) =>
        i === 0 && game.firstLetterGiven
          ? { letter: game.word[0], state: 'locked' }
          : { letter: '', state: 'empty' },
      );
    });
  });

  #currentRow(input: string, wordLength: number): Tile[] {
    return Array.from({ length: wordLength }, (_, i) =>
      i < input.length
        ? { letter: input[i], state: 'typed' }
        : { letter: '', state: i === input.length ? 'current' : 'empty' },
    );
  }
}
