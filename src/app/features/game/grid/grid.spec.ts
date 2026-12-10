import { LiveAnnouncer } from '@angular/cdk/a11y';
import { TestBed } from '@angular/core/testing';
import { TranslocoService, TranslocoTestingModule } from '@jsverse/transloco';

import en from '../../../../../public/i18n/en.json';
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
          langs: { fr, en },
          translocoConfig: { availableLangs: ['fr', 'en'], defaultLang: 'fr' },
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

  describe('screen reader (CA-108)', () => {
    const PLAYED = { guesses: ['JOUEUR', 'JARRET'], input: 'J' };
    const EVALUATIONS: LetterState[][] = [
      ['correct', 'absent', 'absent', 'absent', 'absent', 'present'],
      ['correct', 'correct', 'correct', 'absent', 'absent', 'absent'],
    ];

    function labels(grid: HTMLElement): (string | null)[] {
      return [...grid.querySelectorAll('.grid__row')].map((row) => row.getAttribute('aria-label'));
    }

    function hidden(grid: HTMLElement): boolean[] {
      return [...grid.querySelectorAll('.grid__row')].map((row) => row.hasAttribute('aria-hidden'));
    }

    it('reads each row played as one sentence, the colors included', () => {
      const grid = render(PLAYED, EVALUATIONS);

      expect(labels(grid).slice(0, 2)).toEqual([
        'Essai 1 : J bien placée, O absente, U absente, E absente, U absente, R mal placée',
        'Essai 2 : J bien placée, A bien placée, R bien placée, R absente, E absente, T absente',
      ]);
      expect(grid.querySelector('.grid__row')?.getAttribute('role')).toBe('img');
    });

    it('reads the current row letter by letter and hides the rows to come', () => {
      const grid = render(PLAYED, EVALUATIONS);

      expect(labels(grid)[2]).toBeNull();
      expect(grid.querySelectorAll('.grid__row')[2].getAttribute('role')).toBeNull();
      expect(hidden(grid)).toEqual([false, false, false, true, true, true]);
    });

    it('hides every row not played once the game is over', () => {
      expect(hidden(render(PLAYED, EVALUATIONS, false))).toEqual([
        false,
        false,
        true,
        true,
        true,
        true,
      ]);
    });

    it('follows the language of the texts', () => {
      const fixture = TestBed.createComponent(Grid);
      fixture.componentRef.setInput('game', { ...GAME, ...PLAYED });
      fixture.componentRef.setInput('evaluations', EVALUATIONS);
      fixture.componentRef.setInput('playing', true);
      fixture.componentRef.setInput('revealing', false);
      fixture.componentRef.setInput('revealed', 0);
      fixture.detectChanges();

      TestBed.inject(TranslocoService).setActiveLang('en');
      fixture.detectChanges();

      expect(labels(fixture.nativeElement as HTMLElement)[0]).toBe(
        'Try 1: J correct, O not in the word, U not in the word, E not in the word, ' +
          'U not in the word, R in the word, wrong spot',
      );
    });

    it('announces the guess once, when its last tile turns over, not while typing', () => {
      const announce = vi.spyOn(TestBed.inject(LiveAnnouncer), 'announce').mockResolvedValue();
      const fixture = TestBed.createComponent(Grid);
      const set = (game: Partial<CurrentGame>, revealing: boolean, revealed: number) => {
        fixture.componentRef.setInput('game', { ...GAME, ...game });
        fixture.componentRef.setInput('evaluations', EVALUATIONS.slice(0, game.guesses?.length));
        fixture.componentRef.setInput('playing', true);
        fixture.componentRef.setInput('revealing', revealing);
        fixture.componentRef.setInput('revealed', revealed);
        fixture.detectChanges();
      };

      set({ guesses: [], input: 'JOUEU' }, false, 0);
      set({ guesses: ['JOUEUR'], input: 'J' }, true, 5);
      expect(announce).not.toHaveBeenCalled();

      set({ guesses: ['JOUEUR'], input: 'J' }, true, 6);
      // A letter typed while the last tile turns over
      set({ guesses: ['JOUEUR'], input: 'JA' }, true, 6);
      set({ guesses: ['JOUEUR'], input: 'JA' }, false, 0);
      set({ guesses: ['JOUEUR'], input: 'JAR' }, false, 0);

      expect(announce).toHaveBeenCalledTimes(1);
      expect(announce).toHaveBeenCalledWith(
        'Essai 1 : J bien placée, O absente, U absente, E absente, U absente, R mal placée',
      );
    });
  });
});
