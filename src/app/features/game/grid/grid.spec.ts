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
  // Not implemented by jsdom
  const scrollIntoView = vi.fn();

  beforeEach(() => {
    scrollIntoView.mockReset();
    Element.prototype.scrollIntoView = scrollIntoView;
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
    reveal = { revealing: false, revealed: 0 },
  ): HTMLElement {
    const fixture = TestBed.createComponent(Grid);
    fixture.componentRef.setInput('game', { ...GAME, ...game });
    fixture.componentRef.setInput('evaluations', evaluations);
    fixture.componentRef.setInput('playing', playing);
    fixture.componentRef.setInput('revealing', reveal.revealing);
    fixture.componentRef.setInput('revealed', reveal.revealed);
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

  it('turns the last guess over tile by tile while revealing (CA-07)', () => {
    const grid = render(
      { guesses: ['TABLES'] },
      [['absent', 'correct', 'absent', 'absent', 'absent', 'present']],
      true,
      { revealing: true, revealed: 2 },
    );

    expect(rows(grid)[0]).toEqual([
      'T:absent',
      'A:correct',
      'B:typed',
      'L:typed',
      'E:typed',
      'S:typed',
    ]);
    const turned = [...grid.querySelectorAll<HTMLElement>('.grid__row')[0].children].map((tile) =>
      tile.hasAttribute('data-reveal'),
    );
    expect(turned).toEqual([true, true, false, false, false, false]);
  });

  it('animates no tile outside a reveal', () => {
    const grid = render({ guesses: ['TABLES'] }, [
      ['absent', 'correct', 'absent', 'absent', 'absent', 'present'],
    ]);

    expect(grid.querySelector('[data-reveal]')).toBeNull();
  });

  it('shakes the current row only', () => {
    const fixture = TestBed.createComponent(Grid);
    fixture.componentRef.setInput('game', { ...GAME, guesses: ['TABLES'], input: 'JA' });
    fixture.componentRef.setInput('evaluations', [
      ['absent', 'correct', 'absent', 'absent', 'absent', 'present'],
    ]);
    fixture.componentRef.setInput('playing', true);
    fixture.componentRef.setInput('revealing', false);
    fixture.componentRef.setInput('revealed', 0);
    fixture.componentRef.setInput('shaking', true);
    fixture.detectChanges();

    const rows = [...(fixture.nativeElement as HTMLElement).querySelectorAll('.grid__row')];
    expect(rows.map((row) => row.classList.contains('grid__row--shake'))).toEqual([
      false,
      true,
      false,
      false,
      false,
      false,
    ]);
  });

  it('tells when the row stops shaking, not when a tile stops turning', () => {
    const fixture = TestBed.createComponent(Grid);
    fixture.componentRef.setInput('game', GAME);
    fixture.componentRef.setInput('evaluations', []);
    fixture.componentRef.setInput('playing', true);
    fixture.componentRef.setInput('revealing', false);
    fixture.componentRef.setInput('revealed', 0);
    fixture.detectChanges();
    const shaken = vi.fn();
    fixture.componentInstance.shaken.subscribe(shaken);
    const row = (fixture.nativeElement as HTMLElement).querySelector('.grid__row') as HTMLElement;

    row.querySelector('.grid__tile')?.dispatchEvent(new Event('animationend', { bubbles: true }));
    expect(shaken).not.toHaveBeenCalled();

    row.dispatchEvent(new Event('animationend', { bubbles: true }));
    expect(shaken).toHaveBeenCalledOnce();
  });

  describe('size and scroll', () => {
    function create(game: Partial<CurrentGame>) {
      const fixture = TestBed.createComponent(Grid);
      fixture.componentRef.setInput('game', { ...GAME, ...game });
      fixture.componentRef.setInput('evaluations', []);
      fixture.componentRef.setInput('playing', true);
      fixture.componentRef.setInput('revealing', false);
      fixture.componentRef.setInput('revealed', 0);
      fixture.detectChanges();
      return fixture;
    }

    it('gives the word length to the style sheet, for the size of the tiles (CA-120)', () => {
      const grid = create({}).nativeElement.querySelector('.grid') as HTMLElement;

      expect(grid.style.getPropertyValue('--length')).toBe('6');
    });

    it('brings the current row back into view after each guess (CA-121)', () => {
      const fixture = create({});
      scrollIntoView.mockClear();

      fixture.componentRef.setInput('game', { ...GAME, input: 'JA' });
      fixture.detectChanges();
      expect(scrollIntoView).not.toHaveBeenCalled();

      fixture.componentRef.setInput('game', { ...GAME, guesses: ['JOUETS'], input: 'J' });
      fixture.componentRef.setInput('evaluations', [Array(6).fill('absent')]);
      fixture.detectChanges();

      expect(scrollIntoView).toHaveBeenCalledOnce();
      expect(scrollIntoView.mock.contexts[0]).toBe(
        fixture.nativeElement.querySelectorAll('.grid__row')[1],
      );
      expect(scrollIntoView).toHaveBeenCalledWith({ block: 'nearest' });
    });
  });
});
