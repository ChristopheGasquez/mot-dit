import { LiveAnnouncer } from '@angular/cdk/a11y';
import {
  afterRenderEffect,
  Component,
  computed,
  effect,
  ElementRef,
  inject,
  input,
  output,
  untracked,
  viewChildren,
} from '@angular/core';
import { toSignal } from '@angular/core/rxjs-interop';
import { TranslocoPipe, TranslocoService } from '@jsverse/transloco';

import { MOTDIT } from '../../../core/models/motdit.constants';
import { CurrentGame, LetterState } from '../../../core/models/motdit.model';

type TileState = LetterState | 'empty' | 'typed' | 'current' | 'locked';

const LETTER_LABEL: Record<LetterState, string> = {
  correct: 'game.a11y.letterCorrect',
  present: 'game.a11y.letterPresent',
  absent: 'game.a11y.letterAbsent',
};

interface Tile {
  letter: string;
  state: TileState;
  reveal?: boolean;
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
  readonly revealing = input.required<boolean>();
  readonly revealed = input.required<number>();
  readonly shaking = input(false);
  /** The current row has stopped shaking. */
  readonly shaken = output();

  readonly #announcer = inject(LiveAnnouncer);
  readonly #transloco = inject(TranslocoService);
  // Follows the language of the texts, once its file is loaded
  readonly #translation = toSignal(this.#transloco.selectTranslation());

  // Signal queries cannot be ES private
  private readonly rowElements = viewChildren<ElementRef<HTMLElement>>('row');
  // Changes at each guess only, not at each key
  readonly #currentRow = computed(() => this.game().guesses.length);

  protected readonly tries = MOTDIT.MAX_TRIES;

  protected readonly rows = computed(() => {
    const game = this.game();
    return Array.from({ length: MOTDIT.MAX_TRIES }, (_, row): Tile[] => {
      if (row < game.guesses.length) {
        const states = this.evaluations()[row];
        // The last guess turns over tile by tile (CA-07)
        const turning = this.revealing() && row === game.guesses.length - 1;
        return [...game.guesses[row]].map((letter, i) =>
          turning && i >= this.revealed()
            ? { letter, state: 'typed' }
            : { letter, state: states[i], reveal: turning },
        );
      }
      if (row === game.guesses.length && this.playing()) {
        return this.#rowOfInput(game.input, game.wordLength);
      }
      // Rows not played yet show the locked first letter (CA-13)
      return Array.from({ length: game.wordLength }, (_, i) =>
        i === 0 && game.firstLetterGiven
          ? { letter: game.word[0], state: 'locked' }
          : { letter: '', state: 'empty' },
      );
    });
  });

  /** "Try 3: M correct, A misplaced, T absent…" for each row played (CA-108). */
  protected readonly labels = computed(() => {
    this.#translation();
    const evaluations = this.evaluations();
    return this.game().guesses.map((guess, row) =>
      this.#transloco.translate('game.a11y.attempt', {
        number: row + 1,
        letters: [...guess]
          .map((letter, i) =>
            this.#transloco.translate(LETTER_LABEL[evaluations[row][i]], { letter }),
          )
          .join(', '),
      }),
    );
  });

  // The row announced once, when its last tile turns over
  readonly #turned = computed(() =>
    this.revealing() && this.revealed() === this.game().wordLength ? this.game().guesses.length : 0,
  );

  constructor() {
    effect(() => {
      const row = this.#turned();
      if (row) {
        untracked(() => void this.#announcer.announce(this.labels()[row - 1]));
      }
    });

    // On a short screen the grid scrolls: the current row comes back into view after each guess
    // (CA-121)
    afterRenderEffect(() => {
      this.rowElements()[this.#currentRow()]?.nativeElement.scrollIntoView({ block: 'nearest' });
    });
  }

  #rowOfInput(input: string, wordLength: number): Tile[] {
    return Array.from({ length: wordLength }, (_, i) =>
      i < input.length
        ? { letter: input[i], state: 'typed' }
        : { letter: '', state: i === input.length ? 'current' : 'empty' },
    );
  }

  protected onAnimationEnd(event: AnimationEvent): void {
    // Tiles turning over bubble up here too
    if (event.target === event.currentTarget) {
      this.shaken.emit();
    }
  }
}
