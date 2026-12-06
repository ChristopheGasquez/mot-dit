import { TestBed } from '@angular/core/testing';
import { TranslocoTestingModule } from '@jsverse/transloco';

import fr from '../../../../../public/i18n/fr.json';
import { CurrentGame, LetterState } from '../../../core/models/motdit.model';
import { Grid } from './grid';

const GAME: CurrentGame = {
  id: 'g1',
  lang: 'fr',
  wordLength: 6,
  word: 'JARDIN',
  firstLetterGiven: true,
  guesses: [],
  input: 'J',
  elapsedMs: 0,
};

describe('Grid', () => {
  beforeEach(() => {
    TestBed.configureTestingModule({
      imports: [
        Grid,
        TranslocoTestingModule.forRoot({
          langs: { fr },
          translocoConfig: { availableLangs: ['fr'], defaultLang: 'fr' },
          preloadLangs: true,
        }),
      ],
    });
  });

  function render(
    game: Partial<CurrentGame>,
    evaluations: LetterState[][] = [],
    playing = true,
  ): HTMLElement {
    const fixture = TestBed.createComponent(Grid);
    fixture.componentRef.setInput('game', { ...GAME, ...game });
    fixture.componentRef.setInput('evaluations', evaluations);
    fixture.componentRef.setInput('playing', playing);
    fixture.detectChanges();
    return fixture.nativeElement as HTMLElement;
  }

  /** Each row as letter:state tiles. */
  function rows(grid: HTMLElement): string[][] {
    return [...grid.querySelectorAll('.grid__row')].map((row) =>
      [...row.querySelectorAll<HTMLElement>('.grid__tile')].map(
        (tile) => `${tile.textContent?.trim()}:${tile.dataset['state']}`,
      ),
    );
  }

  it('shows six rows of the word length', () => {
    const grid = render({});

    expect(rows(grid)).toHaveLength(6);
    expect(rows(grid).every((row) => row.length === 6)).toBe(true);
    expect(grid.querySelector('.grid')?.getAttribute('aria-label')).toBe(
      'Grille, 6 essais de 6 lettres',
    );
  });

  it('shows the first letter on every row not played, the cursor after the typed letters (CA-13)', () => {
    const grid = render({ input: 'JA' });

    expect(rows(grid)[0]).toEqual(['J:typed', 'A:typed', ':current', ':empty', ':empty', ':empty']);
    expect(
      rows(grid)
        .slice(1)
        .map((row) => row[0]),
    ).toEqual(Array(5).fill('J:locked'));
    expect(rows(grid)[1].slice(1)).toEqual(Array(5).fill(':empty'));
  });

  it('shows empty rows without the first letter', () => {
    const grid = render({ firstLetterGiven: false, input: '' });

    expect(rows(grid)[0][0]).toBe(':current');
    expect(rows(grid)[1]).toEqual(Array(6).fill(':empty'));
  });

  it('colors the rows played', () => {
    const grid = render({ guesses: ['TABLES'] }, [
      ['absent', 'correct', 'absent', 'absent', 'absent', 'present'],
    ]);

    expect(rows(grid)[0]).toEqual([
      'T:absent',
      'A:correct',
      'B:absent',
      'L:absent',
      'E:absent',
      'S:present',
    ]);
    expect(rows(grid)[1][0]).toBe('J:typed');
  });

  it('has no current row once the game is over', () => {
    const grid = render(
      { guesses: ['JARDIN'] },
      [['correct', 'correct', 'correct', 'correct', 'correct', 'correct']],
      false,
    );

    expect(rows(grid)[1][0]).toBe('J:locked');
    expect(rows(grid)[1][1]).toBe(':empty');
  });
});
